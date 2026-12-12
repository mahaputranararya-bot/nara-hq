// Rework 3a (design v0.3 §2): the building system on top of the project engine.
// - previewBuilding(): every number of the full preview card (§2.5), computed with the real game formulas.
// - aiBuildMonthly(): AI countries build sensibly (cheap, high-return buildings where a kind is weak).
// - migrateBuildings(): old saves get the five kinds, building levels and project levels.

import { BUILDING_RULES, GROUP_RULES, INDICATOR_IDS, INDICATOR_NAMES, INFRA_KINDS, LINE_BY_ID, PROJECT_BY_ID, PROJECT_RULES, PROJECTS, RULES, type GroupId, type IndicatorId, type InfraKind } from '../defs';
import { MIL } from '../military/rules';
import { nextFloat, seedRng } from '../rng';
import type { GameState } from '../state';
import { clamp, hashSeeds, hashString } from '../util';
import { TECH_BY_ID } from '../research/data';
import { hasTech } from '../research';
import { previewChain, CHAIN_BY_BUILDING, CHAIN_RULES, chainLevels, feedChain, type ChainPreview } from '../resources/chains';
import { sitesIn as sitesInProv, siteOutput as siteOutputOf, SITES as SITES_OF } from '../resources/sites';
import { bestSiteIn, hasDeposit, previewSite, RES_INDEX, RES_RULES, RESOURCES, surveyChance, surveyTargets, type SitePreview } from '../resources';
import { effectiveKind, provinceInfraFromKinds, provinceSlots, setupInfraKinds, usedSlotTypes } from './infra';
import { buildingLabel, canStartProject, gapFactor, nationalCapacity, nextLevel, projectCost, startProject, gdpGain, indicatorGain } from './projects';
import type { ProvinceEconomy } from './types';

export interface PreviewEffect {
  /** What changes, e.g. "Province GDP". */
  label: string;
  /** The change in words and numbers, e.g. "+$1.24 bn a year (+0.50% of West Java)". */
  text: string;
  /** Raw change (for sorting and tests). */
  value: number;
  /** 1 good, −1 bad, 0 neutral. */
  tone: 1 | -1 | 0;
  /** Arrives with a later rework item (shown greyed). */
  later?: boolean;
}

export interface BuildingPreview {
  type: string;
  name: string;
  /** "Railway level 2". */
  title: string;
  level: number;
  maxLevel: number;
  category: string;
  kind: InfraKind | 'all' | null;
  province: number;
  provinceName: string;
  /** null = can build now; otherwise the reason it cannot. */
  blocked: string | null;
  /** Cost without overrun, the worst overrun share, and the cost with it (US$). */
  cost: number;
  overrunMax: number;
  costMax: number;
  buildMonths: number;
  monthlyPay: number;
  paidFrom: { line: string; name: string; monthly: number; free: number; extraBorrowing: number };
  upkeepPerYear: number;
  upkeepPct: number;
  gdpGainPerYear: number;
  gdpGainPctOfProvince: number;
  rampMonths: number;
  kindFrom: number | null;
  kindTo: number | null;
  infraFrom: number;
  infraTo: number;
  effects: PreviewEffect[];
  paybackGdpYears: number | null;
  paybackTaxYears: number | null;
  /** Rework 3c: tax it brings, tax minus upkeep, interest the same money would save, and what it improves besides GDP. */
  value: { taxPerYear: number; netBudgetPerYear: number; interestSavedPerYear: number; welfare: string[] };
  slots: { used: number; total: number; usesNew: boolean };
  needs: { text: string; ok: boolean }[];
}

function money(v: number): string {
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '';
  if (a >= 1e12) return `${s}$${(a / 1e12).toFixed(2)} tn`;
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)} bn`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(0)} M`;
  return `${s}$${(a / 1e3).toFixed(0)} k`;
}
const signed = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;

/** Full preview of building the next level of `type` in `province` (design v0.3 §2.5). */
export function previewBuilding(state: GameState, country: string, type: string, province: number): BuildingPreview | null {
  const def = PROJECT_BY_ID[type];
  const econ = state.countries[country]?.econ;
  const pe = state.provinces[province]?.econ;
  if (!def || !econ || !pe) return null;
  let level = Math.min(nextLevel(state, type, province), def.maxLevel ?? 5);
  let cost = projectCost(state, country, type, province, level);
  let buildMonthsSite: number | null = null;
  // Rework 5b: a mine or wells costs what its site costs.
  let site: SitePreview | null = null;
  if (def.special?.site && state.resources?.sites) {
    const i = bestSiteIn(state, country, province);
    site = i >= 0 ? previewSite(state, country, i) : null;
    if (site) ((cost = site.cost), (level = site.toLevel), (buildMonthsSite = site.buildMonths));
  }
  const overrunMax = 0.4 * (1 - econ.efficiency);
  const buildMonths = buildMonthsSite ?? def.buildMonths;
  const monthlyPay = cost / buildMonths;
  const line = econ.lines[def.paidFrom];
  const lineMonthly = line?.money ?? 0;
  const free = Math.max(0, lineMonthly - (line?.projectPay ?? 0));
  const upkeepPerYear = (def.upkeepPctPerYear / 100) * cost;

  // GDP gain (§3.10.3, gap by kind).
  const gap = gapFactor(state, type, province);
  // Rework 5b: a site's GDP gain is the export-earnings rule of resources (share of the extra output's value).
  // Rework 5d: a processing plant's GDP gain is its value added (production chain).
  const chain: ChainPreview | null = def.special?.chain && state.resources ? previewChain(state, country, type) : null;
  const gain = site ? RES_RULES.termsOfTradeLevel * Math.max(0, site.valuePerYear) : chain ? chain.addedPerYear : gdpGain(cost * def.yield * gap, pe.gdp);
  const capped = !site && !chain && gain < cost * def.yield * gap - 1;
  const effects: PreviewEffect[] = [];
  if (chain) {
    const c = chain;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    effects.push({ label: 'National GDP', text: `+${money(gain)} a year of value added (${c.def.good} worth ×${c.def.mult} its ${c.inputName})`, value: gain, tone: gain > 0 ? 1 : 0 });
    effects.push({ label: 'Chain', text: `${c.inputName} → ${c.def.product}: ×${c.def.mult} value`, value: c.def.mult, tone: 0 });
    effects.push({ label: 'Input', text: `${money(c.def.inputBnPerLevel * 1e9)} of ${c.inputName} a year per level; ${c.homeShare >= 0.999 ? 'all from home output' : `${pct(c.homeShare)} from home output, the rest imported at the world price (+${Math.round(CHAIN_RULES.importExtra * 100)}%)`}${c.def.extra ? ` (+ coking coal worth ${Math.round(c.def.extra.share * 100)}%)` : ''}`, value: c.homeShare, tone: c.homeShare > 0.5 ? 1 : 0 });
    effects.push(c.after.fed < CHAIN_RULES.idleBelow
      ? { label: 'Supply', text: `IDLE: only ${pct(c.after.fed)} of the input can be found (home output too small and imports blocked)`, value: c.after.fed, tone: -1 }
      : { label: 'Supply', text: `${pct(c.after.fed)} of the input found${c.levels ? ` (your ${c.levels} level${c.levels > 1 ? 's' : ''} now: ${pct(c.now.fed)} fed)` : ''}`, value: c.after.fed, tone: 1 });
    if (type === 'steel_mill') effects.push({ label: 'Building costs', text: `home steel cuts the cost of all buildings by up to ${Math.round(CHAIN_RULES.steelCutMax * 100)}% (now −${((state.resources?.countries[country]?.chain?.steelCut ?? 0) * 100).toFixed(1)}%)`, value: 0, tone: 1 });
    if (type === 'refinery') effects.push({ label: 'Fuel', text: `fuel from home crude covers part of your oil use, so oil shortages hurt less (now ${Math.round((state.resources?.countries[country]?.chain?.fuelCover ?? 0) * 100)}% covered)`, value: 0, tone: 1 });
    if (c.jobs < 0) effects.push({ label: 'Unemployment', text: `${signed(c.jobs, 2)} pts (processing jobs; national cap −${Math.abs(CHAIN_RULES.jobsCap)})`, value: c.jobs, tone: 1 });
  } else if (site) effects.push({ label: 'National GDP', text: `+${money(gain)} a year (${Math.round(RES_RULES.termsOfTradeLevel * 100)}% of the extra output's value: more exports or fewer imports)`, value: gain, tone: gain > 0 ? 1 : 0 });
  else effects.push({ label: 'Province GDP', text: `${gain >= 0 ? '+' : ''}${money(gain)} a year (${signed((gain / Math.max(1, pe.gdp)) * 100, 2)}% of ${pe.name}), arriving over ${PROJECT_RULES.gainRampMonths} months${capped ? ' (capped at 10% of the province)' : ''}`, value: gain, tone: gain > 0 ? 1 : 0 });

  // Infrastructure kind and province infrastructure.
  const kind = def.kind;
  let kindFrom: number | null = null;
  let kindTo: number | null = null;
  const infraFrom = provinceInfraFromKinds(pe); // same formula as infraTo (pe.infra is last month's)
  let infraTo = pe.infra;
  if (kind && def.infraPoints) {
    const sim: ProvinceEconomy = { ...pe, kinds: { ...pe.kinds } };
    const ks = kind === 'all' ? INFRA_KINDS : [kind];
    for (const k of ks) sim.kinds[k] = clamp(sim.kinds[k] + def.infraPoints, 0, 10);
    infraTo = provinceInfraFromKinds(sim);
    if (kind !== 'all') {
      kindFrom = pe.kinds[kind];
      kindTo = sim.kinds[kind];
      effects.push({ label: BUILDING_RULES.kindNames[kind], text: `${kindFrom.toFixed(1)} → ${kindTo.toFixed(1)} (${signed(kindTo - kindFrom)})${pe.cond[kind] < 0.995 ? `, condition ${Math.round(pe.cond[kind] * 100)}%` : ''}`, value: kindTo - kindFrom, tone: 1 });
    } else effects.push({ label: 'All five kinds', text: `${signed(def.infraPoints)} each`, value: def.infraPoints, tone: 1 });
    effects.push({ label: 'Province infrastructure', text: `${infraFrom.toFixed(2)} → ${infraTo.toFixed(2)} of 10`, value: infraTo - infraFrom, tone: 1 });
    const P = RULES.economy.province;
    const dg = P.infraCoef * (infraTo - infraFrom);
    if (Math.abs(dg) >= 0.005) effects.push({ label: 'Province growth', text: `${signed(dg, 2)} pts a year (better infrastructure)`, value: dg, tone: 1 });
    if (kind === 'transport' || kind === 'all') {
      const capFrom = MIL.supplyCapBase + MIL.supplyCapPerInfra * infraFrom;
      const capTo = MIL.supplyCapBase + MIL.supplyCapPerInfra * infraTo;
      effects.push({ label: 'Army supply', text: `supply limit ${capFrom.toFixed(1)} → ${capTo.toFixed(1)} divisions here (${signed(((capTo - capFrom) / capFrom) * 100, 0)}%), less supply loss through ${pe.name}`, value: capTo - capFrom, tone: 1 });
    }
  }

  // National indicators (permanent).
  for (const [k, v] of Object.entries(def.indicatorBonus) as [IndicatorId, number][]) {
    if (!INDICATOR_IDS.includes(k) || !v) continue;
    const b = indicatorGain(econ, k, v, cost);
    const raw = Math.min(4, (v * cost) / (0.001 * econ.gdp));
    const less = b > 0 && b < raw * 0.95 ? ` (${Math.round((b / raw) * 100)}% of full: earlier buildings already add ${econ.indicators[k].bonus.toFixed(1)})` : '';
    effects.push({ label: INDICATOR_NAMES[k], text: `${signed(b, 2)} index points (national, lasting)${less}`, value: b, tone: b > 0 ? 1 : -1 });
  }
  // Approval by group, fading.
  for (const [g, v] of Object.entries(def.approval) as [GroupId, number][]) {
    if (!v) continue;
    effects.push({ label: `${GROUP_RULES[g].name} approval`, text: `${signed(v)} on opening, fading over ${PROJECT_RULES.approvalFadeMonths} months`, value: v, tone: v > 0 ? 1 : -1 });
  }
  const sp = def.special;
  if (sp?.naturalUnemploymentPts) {
    const room = Math.max(0, econ.zonesUnemployment - (sp.naturalUnemploymentCapAllZones ?? -0.5));
    const d = -Math.min(room, Math.abs(sp.naturalUnemploymentPts));
    effects.push({ label: 'Unemployment', text: d < 0 ? `${signed(d, 2)} pts (natural rate, lasting)` : 'no further effect (national cap of all zones reached)', value: d, tone: d < 0 ? 1 : 0 });
  }
  // Rework 5b: a mine or wells builds on the province's best site; a survey office looks for hidden sites.
  if (sp?.site && site) {
    const sv = site;
    {
      const u = RESOURCES[RES_INDEX[sv.resource]].unit;
      const yl = (v: number | null) => (v === null ? 'no limit' : `${Math.round(v)} years`);
      effects.push({ label: 'Site', text: `${sv.building} level ${sv.level} → ${sv.toLevel} at ${sv.name}`, value: sv.toLevel, tone: 0 });
      effects.push({ label: 'Resource output', text: `${sv.outputNow.toPrecision(3)} → ${sv.outputAfter.toPrecision(3)} ${u} (+${money(sv.valuePerYear)} a year at today's price)`, value: sv.outputAfter - sv.outputNow, tone: 1 });
      effects.push({ label: 'Years left', text: `${yl(sv.yearsLeftNow)} → ${yl(sv.yearsLeftAfter)} at the new output`, value: 0, tone: 0 });
      effects.push({ label: 'State revenue', text: `+${money(sv.revenuePerYear)} a year (royalties and taxes)`, value: sv.revenuePerYear, tone: 1 });
    }
  }
  if (sp?.survey && state.resources?.sites) {
    const n = surveyTargets(state, country, province).length;
    const dig = pe.kinds ? effectiveKind(pe, 'digital') : 0;
    effects.push({ label: 'Survey', text: n ? `${n} unexplored prospect${n === 1 ? '' : 's'} in ${pe.name} and next door; each found with ${Math.round(surveyChance(dig, 0) * 100)}% chance (less on repeat surveys)` : 'no known prospects nearby (may still find nothing)', value: n, tone: n ? 1 : 0 });
  }
  if (sp?.movesCapital) effects.push({ label: 'Capital', text: `the capital moves to ${pe.name}`, value: 0, tone: 0 });
  if (def.later) effects.push({ label: 'Later', text: def.later, value: 0, tone: 0, later: true });
  effects.push({ label: 'Upkeep', text: `${money(upkeepPerYear)} a year (${def.upkeepPctPerYear}% of cost) from the ${LINE_BY_ID[def.paidFrom]?.name ?? def.paidFrom} line`, value: -upkeepPerYear, tone: -1 });

  // Payback.
  const taxShare = econ.gdp > 0 ? (econ.revenue.total * 12) / econ.gdp : 0;
  const paybackGdpYears = gain > 0 ? cost / gain : null;
  const taxGain = (site ? site.revenuePerYear : chain ? chain.taxPerYear : gain * taxShare) - upkeepPerYear;
  const paybackTaxYears = taxGain > 0 ? cost / taxGain : null;
  // Rework 3c: the budget side in plain numbers, and what the same money would save if not spent.
  const welfare = effects.filter((e) => e.tone > 0 && (/ index points/.test(e.text) || / approval$/.test(e.label) || e.label === 'Unemployment')).map((e) => e.label);
  const value = {
    taxPerYear: site ? site.revenuePerYear : chain ? chain.taxPerYear : gain * taxShare,
    netBudgetPerYear: taxGain,
    interestSavedPerYear: (cost * Math.max(0.5, econ.interestRateNew)) / 100,
    welfare,
  };

  // Slots and needs.
  const usedSet = usedSlotTypes(state, country, province);
  const usesNew = !usedSet.has(type);
  const total = provinceSlots(pe);
  const needs: { text: string; ok: boolean }[] = [];
  const r = def.requirements;
  needs.push({ text: `free slot (${usedSet.size} / ${total} used)`, ok: !usesNew || usedSet.size < total });
  for (const [k, v] of Object.entries(r.minKind ?? {}) as [InfraKind, number][])
    needs.push({ text: `${BUILDING_RULES.kindNames[k].toLowerCase()} ≥ ${v} (now ${pe.kinds[k].toFixed(1)})`, ok: pe.kinds[k] >= v });
  if (r.tech) needs.push({ text: `technology "${TECH_BY_ID[r.tech]?.name ?? r.tech}"`, ok: !state.research || hasTech(state, country, r.tech) });
  if (r.coastal) needs.push({ text: 'coastal province', ok: pe.coastal });
  if (r.deposit) needs.push({ text: 'a known deposit here', ok: !!state.resources && hasDeposit(state, province) });
  if (r.minPopulation) needs.push({ text: `population ≥ ${r.minPopulation.toLocaleString('en')}`, ok: pe.pop >= r.minPopulation });
  if (r.minAreaKm2) needs.push({ text: `area ≥ ${r.minAreaKm2.toLocaleString('en')} km²`, ok: pe.areaKm2 >= r.minAreaKm2 });
  if (r.minNationalGdpBn) needs.push({ text: `national GDP ≥ $${r.minNationalGdpBn} bn`, ok: econ.gdp >= r.minNationalGdpBn * 1e9 });
  if (r.minStability) needs.push({ text: `stability ≥ ${r.minStability}`, ok: (state.countries[country].pol?.stability ?? 0) >= r.minStability });
  const building = state.projects.filter((p) => p.country === country && p.status === 'building').length;
  needs.push({ text: `national building limit (${building} / ${nationalCapacity(econ)} under construction)`, ok: building < nationalCapacity(econ) });

  return {
    type,
    name: def.name,
    title: buildingLabel(def.name, def.maxLevel, level),
    level,
    maxLevel: def.maxLevel ?? 5,
    category: def.category,
    kind,
    province,
    provinceName: pe.name,
    blocked: canStartProject(state, country, type, province),
    cost,
    overrunMax,
    costMax: cost * (1 + overrunMax),
    buildMonths,
    monthlyPay,
    paidFrom: { line: def.paidFrom, name: LINE_BY_ID[def.paidFrom]?.name ?? def.paidFrom, monthly: lineMonthly, free, extraBorrowing: Math.max(0, monthlyPay - free) },
    upkeepPerYear,
    upkeepPct: def.upkeepPctPerYear,
    gdpGainPerYear: gain,
    gdpGainPctOfProvince: (gain / Math.max(1, pe.gdp)) * 100,
    rampMonths: PROJECT_RULES.gainRampMonths,
    kindFrom,
    kindTo,
    infraFrom,
    infraTo,
    effects,
    paybackGdpYears,
    paybackTaxYears,
    value,
    slots: { used: usedSet.size, total, usesNew },
    needs,
  };
}

/** "+$20 M tax − $93 M upkeep = −$73 M a year; saving the money instead: $145 M less interest a year". */
export function valueText(p: BuildingPreview): string {
  const v = p.value;
  return `+${money(v.taxPerYear)} tax − ${money(p.upkeepPerYear)} upkeep = ${v.netBudgetPerYear >= 0 ? '+' : ''}${money(v.netBudgetPerYear)} a year; not building saves ${money(v.interestSavedPerYear)} interest a year`;
}

/** Plain-text preview card (for tests, logs and the old Projects panel tooltip). */
export function previewText(p: BuildingPreview): string {
  const yrs = (v: number | null) => (v === null ? 'never' : `~${v.toFixed(1)} years`);
  return [
    `${p.title.toUpperCase()} → ${p.provinceName}`,
    `Cost: ${money(p.cost)} (paid ${money(p.monthlyPay)} a month for ${p.buildMonths} months; overrun 0–${Math.round(p.overrunMax * 100)}%)`,
    `Paid from: ${p.paidFrom.name} line (${money(p.paidFrom.monthly)} a month; ${money(p.paidFrom.free)} free) → ${p.paidFrom.extraBorrowing > 0 ? `${money(p.paidFrom.extraBorrowing)} extra borrowing a month` : 'no extra borrowing'}`,
    ...p.effects.map((e) => `${e.label}: ${e.text}`),
    `Payback: GDP ${yrs(p.paybackGdpYears)} · tax revenue ${yrs(p.paybackTaxYears)}`,
    `Budget: ${valueText(p)}`,
    `Needs: ${p.needs.map((n) => `${n.text} ${n.ok ? 'OK' : 'MISSING'}`).join(', ')}`,
  ].join('\n');
}

// ---------------------------------------------------------------- AI

const AI_CATEGORIES = new Set(['transport', 'power', 'water', 'digital', 'social', 'industry']);

/**
 * AI countries consider one building every 4 months (staggered by country), when the budget allows it:
 * deficit under 5% of GDP (or 1.5 points over its usual deficit), debt under 110% (or 15 over its start), no fighting on their soil, and under a third of the
 * national limit under construction. They pick the best GDP return per dollar in a few provinces (the
 * richest and the least built), preferring kinds that are weak there. Military and resource buildings
 * are left to later items.
 */
export function aiBuildMonthly(state: GameState, mi: number): void {
  const ids = Object.keys(state.countries).sort();
  const byCountry = new Map<string, number>();
  for (const p of state.projects) if (p.status === 'building') byCountry.set(p.country, (byCountry.get(p.country) ?? 0) + 1);
  for (const id of ids) {
    if (id === state.player) continue;
    const econ = state.countries[id].econ;
    if (!econ || !econ.provinces.length) continue;
    if ((hashString(id) + mi) % 4 !== 0) continue;
    // Rework 3c: "can afford it" is judged against the country's own usual deficit (big spenders such as the
    // USA start above 5% and would otherwise never build).
    if (econ.deficitPct > Math.max(5, econ.deficitPct0 + 1.5) || econ.debtRatio > Math.max(110, econ.debtRatio0 + 15)) continue;
    if (econ.wars.length && econ.provinces.some((i) => state.provinces[i].econ?.warZone)) continue;
    const cap = Math.max(1, Math.floor(nationalCapacity(econ) / 3));
    if ((byCountry.get(id) ?? 0) >= cap) continue;
    const provs = econ.provinces.filter((i) => state.provinces[i].econ && state.provinces[i].controller === id);
    if (!provs.length) continue;
    const rich = [...provs].sort((a, b) => state.provinces[b].econ!.gdp - state.provinces[a].econ!.gdp).slice(0, 3);
    const weak = [...provs].sort((a, b) => state.provinces[a].econ!.infra - state.provinces[b].econ!.infra).slice(0, 2);
    const cands = [...new Set([...rich, ...weak])];
    const rng = seedRng(hashSeeds(state.seed, mi, hashString(id), 9));
    // Rework 3c: variety. Each one of a type the country already has (anywhere) makes it less attractive.
    const have = new Map<string, number>();
    for (const p of state.projects) if (p.country === id && p.status !== 'cancelled') have.set(p.type, (have.get(p.type) ?? 0) + 1);
    let best: { type: string; prov: number; score: number } | null = null;
    for (const prov of cands) {
      const pe = state.provinces[prov].econ!;
      for (const def of PROJECTS) {
        if (!AI_CATEGORIES.has(def.category) || def.baseCostBn === null || def.special?.chain) continue;
        const kind = def.kind;
        const weakKind = kind && kind !== 'all' ? clamp(1 + (5 - effectiveKind(pe, kind)) / 10, 0.7, 1.5) : 1;
        const lvl = pe.buildings[def.id] ?? 0;
        const score = def.yield * gapFactor(state, def.id, prov) * weakKind * Math.pow(0.85, lvl) * Math.pow(0.7, have.get(def.id) ?? 0) * (0.9 + 0.2 * nextFloat(rng));
        if (best && score <= best.score) continue;
        const cost = projectCost(state, id, def.id, prov);
        if (cost > 0.004 * econ.gdp || cost > 0.15 * pe.gdp) continue;
        if (canStartProject(state, id, def.id, prov)) continue;
        best = { type: def.id, prov, score };
      }
    }
    if (best) {
      startProject(state, id, best.type, best.prov);
      byCountry.set(id, (byCountry.get(id) ?? 0) + 1);
    }
  }
}

/**
 * Rework 5d: AI processing plants and surveys, every 6 months per country (staggered, budget checks as above).
 * - Processing: a country that produces raw input for a chain (oil, mineral ore, iron ore) builds one level of
 *   the matching plant when its plants would be fed at least 80% (mostly from home output: home output covers the
 *   new need), at most up to the level where its plants would use half its own output, in the province with the
 *   most of that output nearby (its biggest site's province, else its richest province). Cost under 0.4% of GDP.
 * - Surveys: a country with resource sites builds a survey office (one level) in the province of its biggest
 *   mine or field with a 25% chance each time, when no survey is under way.
 */
export function aiChainsMonthly(state: GameState, mi: number): void {
  const res = state.resources;
  if (!res?.sites) return;
  for (const id of Object.keys(state.countries).sort()) {
    if (id === state.player && !state.countries[id].autopilot) continue;
    const econ = state.countries[id].econ;
    const cr = res.countries[id];
    if (!econ || !cr || !econ.provinces.length) continue;
    if ((hashString(id) + mi + 3) % 6 !== 0) continue;
    if (econ.deficitPct > Math.max(5, econ.deficitPct0 + 1.5) || econ.debtRatio > Math.max(110, econ.debtRatio0 + 15)) continue;
    if (econ.wars.length && econ.provinces.some((i) => state.provinces[i].econ?.warZone)) continue;
    const building = state.projects.filter((p) => p.country === id && p.status === 'building');
    if (building.length >= Math.max(1, Math.floor(nationalCapacity(econ) / 2))) continue;
    const rng = seedRng(hashSeeds(state.seed, mi, hashString(id), 31));
    // Biggest own site per resource (by output) → its province.
    const bigSite = (r: number): number => {
      let best = -1;
      let bv = 0;
      for (const i of econ.provinces) {
        if (state.provinces[i].controller !== id) continue;
        for (const s of sitesInProv(i)) {
          if (RES_INDEX[SITES_OF[s].resource] !== r) continue;
          const v = siteOutputOf(state, s);
          if (v > bv) ((bv = v), (best = i));
        }
      }
      return best;
    };
    let done = false;
    for (const type of Object.keys(CHAIN_BY_BUILDING)) {
      if (done || building.some((p) => p.type === type)) continue;
      const def = CHAIN_BY_BUILDING[type];
      const r = RES_INDEX[def.input];
      if (!(cr.prod[r] > 0)) continue;
      const L = chainLevels(state, id, type);
      const next = feedChain(state, id, def, L + 1);
      if (next.fed < 0.8 || next.home < 0.5 * next.need || next.need > 0.5 * cr.prod[r]) continue;
      const prov = bigSite(r);
      if (prov < 0) continue;
      if (nextFloat(rng) >= 0.5) continue;
      if (projectCost(state, id, type, prov) > 0.004 * econ.gdp) continue;
      if (canStartProject(state, id, type, prov)) continue;
      startProject(state, id, type, prov);
      done = true;
    }
    if (done || building.some((p) => p.type === 'survey_office')) continue;
    if (nextFloat(rng) >= 0.25) continue;
    let best = -1;
    let bv = 0;
    for (const i of econ.provinces) {
      if (state.provinces[i].controller !== id) continue;
      for (const s of sitesInProv(i)) {
        if (SITES_OF[s].resource === 'food' || !res.sites[s].discovered) continue;
        const v = siteOutputOf(state, s) * RESOURCES[RES_INDEX[SITES_OF[s].resource]].valuePerUnitBn;
        if (v > bv) ((bv = v), (best = i));
      }
    }
    if (best < 0 || canStartProject(state, id, 'survey_office', best)) continue;
    startProject(state, id, 'survey_office', best);
  }
}

// ---------------------------------------------------------------- old saves

/** Brings a state from before rework 3a up to date (safe to call on a new state). */
export function migrateBuildings(state: GameState): void {
  for (const p of state.projects) {
    if (typeof p.level !== 'number') p.level = 1;
    const pe = state.provinces[p.province]?.econ;
    if (!pe) continue;
    pe.buildings ??= {};
    // Old finished projects become level-1 buildings (design v0.3 §2.8).
    if (p.status === 'open' && !pe.buildings[p.type]) pe.buildings[p.type] = 1;
  }
  setupInfraKinds(state);
  for (const pr of state.provinces) {
    const pe = pr.econ;
    if (!pe) continue;
    pe.buildings ??= {};
    pe.cond ??= { transport: 1, power: 1, water: 1, digital: 1, social: 1 };
  }
}

/** Buildings by province for one country (for reports and the UI). */
export function countryBuildings(state: GameState, country: string): { province: number; type: string; level: number }[] {
  const out: { province: number; type: string; level: number }[] = [];
  for (const i of state.countries[country]?.econ?.provinces ?? [])
    for (const [type, level] of Object.entries(state.provinces[i].econ?.buildings ?? {})) if (level > 0) out.push({ province: i, type, level });
  return out;
}
