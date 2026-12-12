// Rework 5b (design v0.3 §3.2–3.5): resource sites. Output comes from real map points (oil and gas fields,
// mines, farm belts in data/sites.json) instead of province deposit shares.
//
// - Extraction (§3.3): output = level × rate × quality × transport factor × power factor × condition (× the
//   depletion slowdown below 20% of the start reserve). The base rate is calibrated per site at the start, so
//   each site starts at its data output and each country's site output = its national output in resources.json.
// - Depletion (§3.4): each month the reserve falls by what the site produced; a news line at 10 years left.
// - Surveys (§3.5): a Survey office finds hidden sites in its province and the neighbours.
// - Building on a site: one level at a time through the project engine (order `build_site`, preview `previewSite`).
// - AI: replaces declining output and builds on new finds (aiSitesMonthly).
// Countries or resources without sites (chips; producers estimated from rents) keep the old province-share rule.
import sitesJson from '../../../data/sites.json';
import type { GameState } from '../state';
import { clamp, hashSeeds, hashString } from '../util';
import { nextFloat, seedRng } from '../rng';
import { pushEvent } from '../orders';
import { RES_INDEX, RES_RULES, RESOURCES, type ResourceId } from './data';
import type { SiteState } from './types';
import { effectiveKind } from '../economy/infra';
import { levelStep, nationalCapacity, startProject } from '../economy/projects';
import { RULES } from '../defs';

export interface SiteDef {
  id: string;
  resource: ResourceId;
  mineral?: string;
  name: string;
  named: boolean;
  lon: number;
  lat: number;
  province: number;
  provinceName: string;
  country: string;
  offshore?: boolean;
  reserve: number | null;
  lifeYears: number | null;
  quality: number;
  discovered: boolean;
  startLevel: number;
  share: number;
  output: number;
  locationEstimated: boolean;
}

export const SITES: SiteDef[] = (sitesJson as unknown as { sites: SiteDef[] }).sites;
export const SITE_INDEX: Map<string, number> = new Map(SITES.map((s, i) => [s.id, i]));
export const SITE_UNITS = (sitesJson as unknown as { units: Record<string, { output: string; reserve: string; icon: string }> }).units;

/** Game rules of the sites (design v0.3 §3.3–3.5; capex and build times are game estimates). */
export const SITE_RULES = {
  maxLevel: 5,
  /** Slowdown starts below this share of the start reserve (§3.4). */
  slowShare: 0.2,
  warnYears: 10,
  /** Survey chance: base + per digital level, halved for each earlier survey of the same site (§3.5). */
  surveyBase: 0.4,
  surveyPerDigital: 0.05,
  /** Cost of one level = years of the added output's value at start prices × level step ÷ quality (min $30 M). */
  capexYears: { oil: 1.5, gas: 1.5, coal: 2, iron: 2, minerals: 2.5, food: 1.5, chips: 3 } as Record<ResourceId, number>,
  buildMonths: { oil: 24, gas: 30, coal: 24, iron: 30, minerals: 30, food: 12, chips: 36 } as Record<ResourceId, number>,
  minCost: 30e6,
  upkeepPct: 3,
  /** AI: looks every 6 months; builds when output fell below 98% of the start, the price index is above 1.15, or it found a new site. */
  aiEveryMonths: 6,
  aiDecline: 0.98,
  aiPrice: 1.15,
  aiChance: 0.5,
  aiMaxCostShareGdp: 0.01,
  aiMinYearsLeft: 15,
};

/** Building names per resource (the project type is always `mine`). */
export const SITE_BUILDING: Record<ResourceId, string> = { oil: 'Oil wells', gas: 'Gas wells', coal: 'Coal mine', iron: 'Iron mine', minerals: 'Mine', food: 'Farmland', chips: 'Fab' };

const ri = (s: SiteDef) => RES_INDEX[s.resource];
const OIL = RES_INDEX.oil;
const unitValue = (r: number) => RESOURCES[r].valuePerUnitBn * 1e9;
/** Units a year of one unit of national output (oil is counted in barrels a day). */
export const perYear = (r: number) => (r === OIL ? 365 : 1);
const needsPower = (r: ResourceId) => r === 'coal' || r === 'iron' || r === 'minerals';
const FOOD = RES_INDEX.food;

/**
 * Rework 5d: the old capacity trend (`res.cap`, e.g. minerals +5% a year) no longer grows site output: mines and
 * fields change only through levels, depletion, new finds and new building. Farmland keeps the trend (crop yields
 * rise with farming methods; food sites cannot be upgraded), and so does output without sites (chips, producers
 * estimated from rents). Returns the multiplier that site output gets in the market (1 for mines and fields).
 */
export function siteCapFactor(state: GameState, r: number): number {
  return r === FOOD ? (state.resources?.cap[r] ?? 1) : 1;
}

/** (country|resource) pairs that have discovered sites in the data: their production comes from sites. */
const SITED = new Set(SITES.filter((s) => s.discovered && s.share > 0).map((s) => `${s.country}|${ri(s)}`));
export function sited(country: string, r: number): boolean {
  return SITED.has(`${country}|${r}`);
}

/** Sites by province (static). */
const BY_PROVINCE = new Map<number, number[]>();
SITES.forEach((s, i) => {
  if (!BY_PROVINCE.has(s.province)) BY_PROVINCE.set(s.province, []);
  BY_PROVINCE.get(s.province)!.push(i);
});
export function sitesIn(prov: number): number[] {
  return BY_PROVINCE.get(prov) ?? [];
}

function priceRatioOf(state: GameState, r: number): number {
  if (r === OIL) return state.world.oil / state.world.oil0;
  return state.resources?.idx[r] ?? 1;
}

// ---------------------------------------------------------------- output

/** Transport and power factors of the site's province (§3.3). */
export function siteFactors(state: GameState, i: number): { tf: number; pf: number } {
  const def = SITES[i];
  const pe = state.provinces[def.province]?.econ;
  const tr = pe?.kinds ? effectiveKind(pe, 'transport') : 5;
  const pw = pe?.kinds ? effectiveKind(pe, 'power') : 5;
  return { tf: 0.6 + 0.04 * clamp(tr, 0, 10), pf: needsPower(def.resource) ? 0.7 + 0.03 * clamp(pw, 0, 10) : 1 };
}

/** Depletion slowdown (1 above 20% of the start reserve, then reserve ÷ 20% of the start). */
export function depletionFactor(s: SiteState): number {
  if (s.reserve == null || !s.startReserve) return 1;
  return clamp(s.reserve / (SITE_RULES.slowShare * s.startReserve), 0, 1);
}

/** Output of one level at this site now (national output unit), before war and market. */
export function levelOutput(state: GameState, i: number): number {
  const s = state.resources!.sites![i];
  const { tf, pf } = siteFactors(state, i);
  return s.rate * s.quality * tf * pf * s.condition * depletionFactor(s);
}

/** Site output (national output unit: oil million barrels a day, others a year) before war and market effects. */
export function siteOutput(state: GameState, i: number, level?: number): number {
  const s = state.resources?.sites?.[i];
  if (!s || !s.discovered) return 0;
  const L = level ?? s.level;
  return L > 0 ? L * levelOutput(state, i) : 0;
}

/** Occupied land and war zones produce less (existing rule, §3.8). */
export function warFactor(state: GameState, prov: number, owner0: string): number {
  const p = state.provinces[prov];
  const R = RES_RULES;
  let f = 1;
  if (p.controller !== owner0) f *= R.occupiedOutput;
  if (p.econ?.warZone) f *= R.warZoneOutput;
  return f;
}

/** Output reaching the market now (with war, capacity trend and price response), in units a year-equivalent. */
export function siteMarketOutput(state: GameState, i: number): number {
  const res = state.resources!;
  const def = SITES[i];
  const r = ri(def);
  const ps = Math.pow(res.idx[r], RESOURCES[r].elasticity.supply);
  return siteOutput(state, i) * warFactor(state, def.province, res.owner0[def.province]) * siteCapFactor(state, r) * ps;
}

/** Years until the site runs out at today's output (null = no reserve or not producing). */
export function yearsLeft(state: GameState, i: number, level?: number): number | null {
  const s = state.resources?.sites?.[i];
  if (!s || s.reserve == null) return null;
  const out = siteOutput(state, i, level) * perYear(ri(SITES[i]));
  if (out <= 0) return null;
  return s.reserve / out;
}

/** Adds site output by controller into `out` (per resource). */
export function addSiteProduction(state: GameState, out: Record<string, number[]>, zeros: () => number[]): void {
  const res = state.resources!;
  const sites = res.sites;
  if (!sites) return;
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];
    if (!s.discovered || s.level <= 0) continue;
    const def = SITES[i];
    const ctrl = state.provinces[def.province]?.controller;
    if (!ctrl || !res.countries[ctrl]) continue;
    // The market multiplies (k + raw) by the capacity trend; site output must not grow with it (5d), so it is
    // divided here (food keeps the trend: siteCapFactor).
    const r = ri(def);
    const v = (siteOutput(state, i) * warFactor(state, def.province, res.owner0[def.province]) * siteCapFactor(state, r)) / Math.max(1e-9, res.cap[r]);
    if (v > 0) (out[ctrl] ??= zeros())[r] += v;
  }
}

// ---------------------------------------------------------------- setup and migration

/** Builds the site list in the state; the base rate is calibrated so each site's start output = its data output. */
export function setupSites(state: GameState): void {
  const res = state.resources!;
  const sites: SiteState[] = SITES.map((d) => ({
    id: d.id,
    level: d.discovered ? d.startLevel : 0,
    reserve: d.reserve,
    startReserve: d.reserve,
    quality: d.quality,
    discovered: d.discovered,
    condition: 1,
    rate: 0,
    surveys: 0,
  }));
  res.sites = sites;
  // Discovered: rate = output ÷ (level × quality × transport × power).
  const ratio = new Map<string, number[]>();
  const world = new Map<number, number[]>();
  SITES.forEach((d, i) => {
    if (!d.discovered || d.startLevel <= 0) return;
    const { tf, pf } = siteFactors(state, i);
    sites[i].rate = d.output / (d.startLevel * d.quality * tf * pf);
    if (d.reserve) {
      const k = `${d.country}|${d.resource}`;
      const x = sites[i].rate / d.reserve;
      (ratio.get(k) ?? ratio.set(k, []).get(k)!).push(x);
      (world.get(ri(d)) ?? world.set(ri(d), []).get(ri(d))!).push(x);
    }
  });
  const median = (a: number[]) => {
    const b = [...a].sort((x, y) => x - y);
    return b.length ? b[Math.floor(b.length / 2)] : 0;
  };
  // Hidden: the rate per unit of reserve of the country's own sites of that resource (world median if none),
  // so a find at the usual level lasts about as long as the country's usual field.
  SITES.forEach((d, i) => {
    if (d.discovered && d.startLevel > 0) return;
    const m = median(ratio.get(`${d.country}|${d.resource}`) ?? world.get(ri(d)) ?? []);
    sites[i].rate = (d.reserve ?? 0) * m;
  });
}

// ---------------------------------------------------------------- monthly: depletion and warnings

/** Each month: reserves fall by what each site produced; a news line when a site has 10 years left. */
export function sitesMonthly(state: GameState): void {
  const res = state.resources;
  const sites = res?.sites;
  if (!res || !sites) return;
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];
    if (s.reserve == null || !s.discovered || s.level <= 0) continue;
    const def = SITES[i];
    const r = ri(def);
    const monthly = (siteMarketOutput(state, i) * perYear(r)) / 12;
    s.reserve = Math.max(0, s.reserve - monthly);
    const yl = monthly > 0 ? s.reserve / (monthly * 12) : null;
    if (yl !== null && yl < SITE_RULES.warnYears && !s.warned) {
      s.warned = true;
      const owner = state.provinces[def.province].owner;
      if (owner === state.player) {
        const text = `${def.name} (${RESOURCES[r].name.toLowerCase()}, ${def.provinceName}) has about ${Math.max(1, Math.round(yl))} years left at today's output`;
        siteNews(state, owner, def.resource, 'site_low', text);
      }
    }
  }
}

function siteNews(state: GameState, country: string, resource: ResourceId, kind: 'site_low' | 'site_found', text: string): void {
  const res = state.resources!;
  res.newsSeq += 1;
  res.news.push({ seq: res.newsSeq, day: state.day, country, resource, kind, text, ai: country !== state.player });
  if (res.news.length > 60) res.news.splice(0, res.news.length - 60);
  if (country === state.player) pushEvent(state, { day: state.day, country, kind: 'trade', text });
}

// ---------------------------------------------------------------- surveys (§3.5)

/** Chance that a survey with this digital level finds a hidden site surveyed `before` times already. */
export function surveyChance(digital: number, before: number): number {
  return clamp(SITE_RULES.surveyBase + SITE_RULES.surveyPerDigital * clamp(digital, 0, 10), 0, 1) * Math.pow(0.5, before);
}

/** Hidden sites a survey in `province` can find: that province and its land neighbours, on the country's own land. */
export function surveyTargets(state: GameState, country: string, province: number): number[] {
  const sites = state.resources?.sites;
  if (!sites) return [];
  const provs = [province];
  for (const [q, , sea] of state.military?.map?.nb[province] ?? []) if (!sea) provs.push(q);
  const out: number[] = [];
  for (const p of provs) {
    if (state.provinces[p]?.owner !== country) continue;
    for (const i of sitesIn(p)) if (!sites[i].discovered) out.push(i);
  }
  return out.sort((a, b) => a - b);
}

/** Runs one survey (a Survey office level opening). Returns the sites found. */
export function runSurvey(state: GameState, country: string, province: number): number[] {
  const sites = state.resources?.sites;
  const pe = state.provinces[province]?.econ;
  if (!sites || !pe) return [];
  const digital = pe.kinds ? effectiveKind(pe, 'digital') : 0;
  const found: number[] = [];
  for (const i of surveyTargets(state, country, province)) {
    const s = sites[i];
    const p = surveyChance(digital, s.surveys);
    s.surveys += 1;
    const rng = seedRng(hashSeeds(state.seed, state.day, hashString(s.id), 77));
    if (nextFloat(rng) >= p) continue;
    s.discovered = true;
    s.level = 0;
    s.foundDay = state.day;
    found.push(i);
    const def = SITES[i];
    const yl = s.reserve != null && s.rate > 0 ? s.reserve / (levelOutput(state, i) * perYear(ri(def))) : null;
    const text = `Survey found ${def.name.replace(/ prospect$/, '')} (${RESOURCES[ri(def)].name.toLowerCase()}) in ${def.provinceName}${yl ? `: about ${Math.round(yl)} years of output for a level-1 ${SITE_BUILDING[def.resource].toLowerCase()}` : ''}`;
    siteNews(state, country, def.resource, 'site_found', text);
  }
  if (!found.length && country === state.player)
    pushEvent(state, { day: state.day, country, kind: 'trade', text: `Survey in ${pe.name} finished: nothing new found${surveyTargets(state, country, province).length ? ' this time' : ' (no prospects left nearby)'}` });
  return found;
}

// ---------------------------------------------------------------- building on a site (§3.3, §3.10)

/** Cost of building level `level` on a site (US$, without overrun). */
export function siteCost(state: GameState, i: number, level?: number): number {
  const s = state.resources!.sites![i];
  const def = SITES[i];
  const r = ri(def);
  const L = level ?? s.level + 1;
  const added = s.rate * s.quality * siteFactors(state, i).tf * siteFactors(state, i).pf * unitValue(r);
  return Math.max(SITE_RULES.minCost, (SITE_RULES.capexYears[def.resource] * added * levelStep(L)) / s.quality);
}

/** Why the country cannot build the next level on this site (null = it can). */
export function canBuildSite(state: GameState, country: string, i: number): string | null {
  const s = state.resources?.sites?.[i];
  const def = SITES[i];
  if (!s || !def) return 'No such site';
  const prov = state.provinces[def.province];
  const econ = state.countries[country]?.econ;
  if (!econ || !prov?.econ) return 'No such province';
  if (!s.discovered) return 'Not discovered yet (a survey can find it)';
  if (def.resource === 'food') return 'Farmland grows with irrigation dams and farm policy, not site building';
  if (prov.owner !== country || prov.controller !== country) return 'You must own and control the province';
  if (prov.econ.warZone) return 'War zone: no building while fighting goes on';
  if (s.level >= SITE_RULES.maxLevel) return `Already at the top level (${SITE_RULES.maxLevel})`;
  if (s.reserve != null && s.startReserve && s.reserve < 0.05 * s.startReserve) return 'Almost empty: not worth building more';
  if (state.projects.some((p) => p.site === def.id && p.status === 'building')) return 'Already building the next level here';
  const building = state.projects.filter((p) => p.country === country && p.status === 'building').length;
  if (building >= nationalCapacity(econ)) return `National limit reached (${nationalCapacity(econ)} under construction)`;
  return null;
}

/** The best site in a province to build on (most output per dollar), or -1. Food sites are left out. */
export function bestSiteIn(state: GameState, country: string, province: number): number {
  let best = -1;
  let bs = -1;
  for (const i of sitesIn(province)) {
    const s = state.resources?.sites?.[i];
    if (!s?.discovered || SITES[i].resource === 'food') continue;
    const ok = canBuildSite(state, country, i) === null;
    const score = (ok ? 10 : 0) + levelOutput(state, i) * unitValue(ri(SITES[i])) / Math.max(1, siteCost(state, i));
    if (score > bs) ((bs = score), (best = i));
  }
  return best;
}

export interface SitePreview {
  site: string;
  index: number;
  name: string;
  building: string;
  resource: ResourceId;
  province: number;
  provinceName: string;
  level: number;
  toLevel: number;
  blocked: string | null;
  cost: number;
  buildMonths: number;
  upkeepPerYear: number;
  /** Output now and after (national output unit, e.g. oil million barrels a day) and the unit's name. */
  outputNow: number;
  outputAfter: number;
  unit: string;
  /** Value of the extra output a year at today's price, and the state's share of it (US$). */
  valuePerYear: number;
  revenuePerYear: number;
  yearsLeftNow: number | null;
  yearsLeftAfter: number | null;
  reserve: number | null;
  startReserve: number | null;
  quality: number;
  paybackYears: number | null;
}

/** Full preview of building the next level on a site (for the site panel of item 5c). */
export function previewSite(state: GameState, country: string, i: number): SitePreview | null {
  const s = state.resources?.sites?.[i];
  const def = SITES[i];
  const econ = state.countries[country]?.econ;
  if (!s || !def || !econ) return null;
  const r = ri(def);
  const to = Math.min(SITE_RULES.maxLevel, s.level + 1);
  const cost = siteCost(state, i, to);
  const now = siteOutput(state, i);
  const after = siteOutput(state, i, to);
  const value = (after - now) * unitValue(r) * priceRatioOf(state, r);
  const revenue = value * stateShare(state, country);
  return {
    site: def.id,
    index: i,
    name: def.name,
    building: SITE_BUILDING[def.resource],
    resource: def.resource,
    province: def.province,
    provinceName: state.provinces[def.province]?.econ?.name ?? def.provinceName,
    level: s.level,
    toLevel: to,
    blocked: canBuildSite(state, country, i),
    cost,
    buildMonths: SITE_RULES.buildMonths[def.resource],
    upkeepPerYear: (SITE_RULES.upkeepPct / 100) * cost,
    outputNow: now,
    outputAfter: after,
    unit: RESOURCES[r].unit,
    valuePerYear: value,
    revenuePerYear: revenue,
    yearsLeftNow: yearsLeft(state, i),
    yearsLeftAfter: yearsLeft(state, i, to),
    reserve: s.reserve,
    startReserve: s.startReserve,
    quality: s.quality,
    paybackYears: revenue - (SITE_RULES.upkeepPct / 100) * cost > 0 ? cost / (revenue - (SITE_RULES.upkeepPct / 100) * cost) : null,
  };
}

/** State's share of resource export value (royalties and taxes), from the start budget; 35% rent share if unknown. */
function stateShare(state: GameState, country: string): number {
  const cr = state.resources?.countries[country];
  const econ = state.countries[country]?.econ;
  if (!cr || !econ) return 0;
  let w0 = 0;
  for (let r = 0; r < RESOURCES.length; r++) if (RESOURCES[r].extractive) w0 += cr.sold0[r] * unitValue(r);
  return w0 > 0 && econ.rev0.resource > 0 ? clamp(econ.rev0.resource / w0, 0, 1) : RULES.economy.resourceRentStateShare * 0.5;
}

/** Starts the next level on a site (no checks; use canBuildSite first). */
export function startSiteProject(state: GameState, country: string, i: number) {
  const s = state.resources!.sites![i];
  const def = SITES[i];
  const level = s.level + 1;
  return startProject(state, country, 'mine', def.province, 0, { site: def.id, level, cost: siteCost(state, i, level), months: SITE_RULES.buildMonths[def.resource], name: SITE_BUILDING[def.resource] });
}

/** A site project opened (or was undone, `delta` −1). */
export function setSiteLevel(state: GameState, siteId: string, level: number): void {
  const i = SITE_INDEX.get(siteId);
  const s = i === undefined ? undefined : state.resources?.sites?.[i];
  if (!s) return;
  s.level = clamp(level, 0, SITE_RULES.maxLevel);
}

// ---------------------------------------------------------------- AI (documented rule)

/**
 * Computer-run countries look at their sites every 6 months (staggered). For each resource they have sites of,
 * they build one level on their best site (most output per dollar, at least 15 years left after) when: output
 * fell below 98% of the start (replacing old fields), the world price index is above 1.15, or a survey found a
 * site not yet built. One site project at a time, cost under 1% of GDP, budget and war checks as for buildings,
 * and a 50% chance each time so countries do not all move together.
 */
export function aiSitesMonthly(state: GameState, mi: number): void {
  const res = state.resources;
  const sites = res?.sites;
  if (!res || !sites) return;
  const byCountry = new Map<string, number[]>();
  sites.forEach((s, i) => {
    if (!s.discovered || SITES[i].resource === 'food') return;
    const o = state.provinces[SITES[i].province].owner;
    (byCountry.get(o) ?? byCountry.set(o, []).get(o)!).push(i);
  });
  const busy = new Map<string, number>();
  for (const p of state.projects) if (p.site && p.status === 'building') busy.set(p.country, (busy.get(p.country) ?? 0) + 1);
  // Rework 5d: when a resource of the country is dear (price above +25%) it looks every 3 months and may run up to
  // three site projects at once (one per resource) (the capacity trend is gone, so prices are the signal to invest).
  const dearOf = (list: number[]) => list.some((i) => priceRatioOf(state, ri(SITES[i])) > 1.25);
  for (const c of [...byCountry.keys()].sort()) {
    if (c === state.player && !state.countries[c]?.autopilot) continue;
    const econ = state.countries[c]?.econ;
    if (!econ) continue;
    const hot = dearOf(byCountry.get(c)!);
    if ((busy.get(c) ?? 0) >= (hot ? 3 : 1)) continue;
    if ((hashString(c) + mi) % (hot ? 3 : SITE_RULES.aiEveryMonths) !== 0) continue;
    if (econ.deficitPct > Math.max(5, econ.deficitPct0 + 1.5) || econ.debtRatio > Math.max(110, econ.debtRatio0 + 15)) continue;
    const list = byCountry.get(c)!;
    const cr = res.countries[c];
    // Rework 5d: the best site per resource (output value at today's price per dollar), then the best few overall.
    const cands: { i: number; score: number }[] = [];
    for (let r = 0; r < RESOURCES.length; r++) {
      const mine = list.filter((i) => ri(SITES[i]) === r);
      if (!mine.length) continue;
      if (state.projects.some((p) => p.site && p.status === 'building' && p.country === c && ri(SITES[SITE_INDEX.get(p.site) ?? 0]) === r)) continue;
      let total = 0;
      for (const i of mine) total += siteOutput(state, i);
      const declining = cr && cr.prod0[r] > 0 && sited(c, r) && total < SITE_RULES.aiDecline * cr.prod0[r];
      const dear = priceRatioOf(state, r) > SITE_RULES.aiPrice;
      const fresh = mine.some((i) => sites[i].level === 0);
      if (!declining && !dear && !fresh) continue;
      let best = -1;
      let bs = 0;
      for (const i of mine) {
        if (canBuildSite(state, c, i)) continue;
        const yl = yearsLeft(state, i, sites[i].level + 1);
        // A dear resource is worth a shorter-lived or costlier level (10 years, 2% of GDP).
        if (yl !== null && yl < (dear ? 10 : SITE_RULES.aiMinYearsLeft)) continue;
        const cost = siteCost(state, i);
        if (cost > SITE_RULES.aiMaxCostShareGdp * (dear ? 2 : 1) * econ.gdp) continue;
        const score = ((levelOutput(state, i) * unitValue(r) * priceRatioOf(state, r)) / cost) * (sites[i].level === 0 ? 1.5 : 1);
        if (score > bs) ((bs = score), (best = i));
      }
      if (best >= 0) cands.push({ i: best, score: bs });
    }
    cands.sort((a, b) => b.score - a.score);
    const rng = seedRng(hashSeeds(state.seed, mi, hashString(c), 55));
    let room = (hot ? 3 : 1) - (busy.get(c) ?? 0);
    for (const { i } of cands) {
      if (room <= 0) break;
      // With the capacity trend gone, high prices are the main reason to build: the chance rises with the price
      // of the site's resource (50% at the start price, 90% at +40% or more).
      const dearness = priceRatioOf(state, ri(SITES[i])) - 1;
      if (nextFloat(rng) >= clamp(SITE_RULES.aiChance + dearness, SITE_RULES.aiChance, 0.9)) continue;
      if (canBuildSite(state, c, i)) continue;
      startSiteProject(state, c, i);
      room -= 1;
    }
  }
}
