// Regional projects (design §3.10): cost, rules, daily build progress, opening effects, payments.

import { BUILDING_RULES, PROJECT_BY_ID, PROJECT_RULES, INDICATOR_IDS, type IndicatorId } from '../defs';
import { pushEvent } from '../orders';
import { nextFloat, seedRng } from '../rng';
import type { GameState } from '../state';
import { clamp, hashSeeds, hashString } from '../util';
import { projectPayment } from './budget';
import type { EconomyState, ProjectSim } from './types';
import { steelCostFactor } from '../resources/chains';
import { bestSiteIn, canBuildSite, hasDeposit, runSurvey, setSiteLevel, startSiteProject, SITE_INDEX, SITES } from '../resources';
import { hasTech } from '../research';
import { TECH_BY_ID } from '../research/data';
import { addKindPoints, provinceSlots, usedSlotTypes } from './infra';
import { nameInList } from '../provinceNames';

const DAYS_PER_MONTH = 365.25 / 12;

export function priceLevel(econ: EconomyState): number {
  return 0.3 + 0.7 * Math.min(1, econ.gdp / econ.pop / 40000);
}

/** Finished level of a building type in a province (0 = none). */
export function buildingLevel(state: GameState, type: string, province: number): number {
  return state.provinces[province]?.econ?.buildings?.[type] ?? 0;
}

/** The level the next build of this type would make (finished level + 1). */
export function nextLevel(state: GameState, type: string, province: number): number {
  return buildingLevel(state, type, province) + 1;
}

/** Level step of design v0.3 §2.3: 1.0, 1.2, 1.5, 1.9, 2.4 for levels 1–5. */
export function levelStep(level: number): number {
  const L = BUILDING_RULES.levelStep;
  return L[clamp(level, 1, L.length) - 1];
}

/** Cost without overrun (US$), §3.10.2 × level step (v0.3 §2.3). `level` defaults to the next level. */
export function projectCost(state: GameState, country: string, type: string, province: number, level?: number): number {
  const def = PROJECT_BY_ID[type];
  const econ = state.countries[country].econ!;
  if (def.baseCostBn === null) return 0.02 * econ.gdp0; // new capital: 2% of GDP at the start
  const pg = state.provinces[province].econ?.gdp ?? 0;
  const sf = clamp(Math.sqrt(pg / 50e9), 0.3, 3.0);
  // Rework 5d: home-made steel cuts building costs (up to 10%).
  return def.baseCostBn * 1e9 * priceLevel(econ) * sf * levelStep(level ?? nextLevel(state, type, province)) * steelCostFactor(state, country);
}

/** Gap factor of the GDP gain: low infrastructure of the building's kind gains more (§3.10.3). */
export function gapFactor(state: GameState, type: string, province: number): number {
  const pe = state.provinces[province].econ;
  if (!pe) return 1;
  const kind = PROJECT_BY_ID[type]?.kind;
  // Rework 3c: the built level, not level × condition, so letting a kind wear out does not make new
  // buildings look more profitable (repairs come from maintenance, not new levels).
  const lvl = kind && kind !== 'all' && pe.kinds ? pe.kinds[kind] : pe.infra;
  return clamp(1.3 - lvl / 10, 0.3, 1.2);
}

/** Rework 3c: buildings already adding to an indicator make the next one count for less (10 points of
 * existing bonus = half effect), so stacking many hospitals or schools has diminishing returns. */
export const INDICATOR_HALF_AT = 10;

/** Lasting national indicator points from one opening: v × cost ÷ 0.1% of GDP, at most 4, with diminishing returns. */
export function indicatorGain(econ: EconomyState, k: IndicatorId, v: number, cost: number): number {
  const raw = Math.min(4, (v * cost) / (0.001 * econ.gdp));
  const have = Math.max(0, econ.indicators[k].bonus);
  return raw > 0 ? (raw * INDICATOR_HALF_AT) / (INDICATOR_HALF_AT + have) : raw;
}

export function nationalCapacity(econ: EconomyState): number {
  return Math.min(15, 3 + Math.floor(econ.gdp / 250e9));
}

/** Why a project cannot start (null = allowed). Used by orders and by the UI to grey out types. */
export function canStartProject(state: GameState, country: string, type: string, province: number): string | null {
  const def = PROJECT_BY_ID[type];
  if (!def) return 'Unknown project type';
  const c = state.countries[country];
  const econ = c?.econ;
  const prov = state.provinces[province];
  const pe = prov?.econ;
  if (!econ || !prov || !pe) return 'No such province';
  // Rework 5b: "Mine or oil/gas wells" builds the next level on the province's best resource site.
  if (def.special?.site) {
    if (!state.resources) return 'Resources and trade are off in this game';
    const i = bestSiteIn(state, country, province);
    if (i < 0) return 'No known oil, gas, coal, iron or mineral site here (a survey office can find new ones)';
    return canBuildSite(state, country, i);
  }
  if (prov.owner !== country || prov.controller !== country) return 'You must own and control the province';
  if (pe.warZone) return 'War zone: no building while fighting goes on';
  const active = state.projects.filter((p) => p.country === country && p.status !== 'cancelled');
  const building = active.filter((p) => p.status === 'building');
  // Rework 3a: levels, slots, infrastructure kinds and technology (design v0.3 §2.3).
  const level = (pe.buildings?.[type] ?? 0) + 1;
  if (building.some((p) => p.type === type && p.province === province)) return 'Already building the next level here';
  if (level > (def.maxLevel ?? 5)) return def.maxLevel === 1 ? 'Already built here' : `Already at the top level (${def.maxLevel})`;
  if (level === 1 && pe.buildings && usedSlotTypes(state, country, province).size >= provinceSlots(pe)) return `No free building slot (${provinceSlots(pe)} used)`;
  if (building.filter((p) => p.province === province).length >= PROJECT_RULES.maxUnderConstructionPerProvince)
    return 'Already 3 projects under construction in this province';
  if (building.length >= nationalCapacity(econ)) return `National limit reached (${nationalCapacity(econ)} under construction)`;
  const r = def.requirements;
  if (r.countries && !r.countries.includes(country)) return 'Not available to this country';
  if (r.provinceNames && !nameInList(pe.name, r.provinceNames)) return `Only in ${r.provinceNames[0]}`;
  if (r.oncePerGame && state.projects.some((p) => p.country === country && p.type === type)) return 'Only once per game';
  if (r.coastal && !pe.coastal) return 'Needs a coastal province';
  if (r.onePerProvince && active.some((p) => p.type === type && p.province === province)) return 'Only one per province';
  if (r.minKind && pe.kinds)
    for (const [k, v] of Object.entries(r.minKind) as [keyof typeof pe.kinds, number][])
      if (pe.kinds[k] < v) return `Needs ${BUILDING_RULES.kindNames[k].toLowerCase()} infrastructure of at least ${v} here`;
  if (r.tech && state.research && !hasTech(state, country, r.tech)) return `Needs the technology "${techName(r.tech)}"`;
  if (r.minAreaKm2 && pe.areaKm2 < r.minAreaKm2) return `Needs a province of at least ${r.minAreaKm2.toLocaleString('en')} km²`;
  if (r.minNationalGdpBn && econ.gdp < r.minNationalGdpBn * 1e9) return `Needs a national GDP of at least $${r.minNationalGdpBn} bn`;
  if (r.minStability && (c.pol?.stability ?? 0) < r.minStability) return `Needs stability of at least ${r.minStability}`;
  if (r.onePerCountryUnderConstruction && building.some((p) => p.type === type)) return 'One under construction at a time';
  if (r.minPopulation && pe.pop < r.minPopulation) return `Needs a population of at least ${r.minPopulation.toLocaleString('en')}`;
  if (r.minUrbanShare !== undefined && pe.urban < r.minUrbanShare) return `Needs an urban share of at least ${Math.round(r.minUrbanShare * 100)}%`;
  if (r.maxUrbanShare !== undefined && pe.urban >= r.maxUrbanShare) return `Needs an urban share below ${Math.round(r.maxUrbanShare * 100)}%`;
  if (r.minProvinceInfra && pe.infra < r.minProvinceInfra) return `Needs province infrastructure of at least ${r.minProvinceInfra}`;
  if (r.deposit && !state.resources) return 'Resources and trade are off in this game';
  if (r.deposit && !hasDeposit(state, province)) return 'No known oil, gas, coal, iron or mineral deposit here (province data only for the main producers)';
  return null;
}

/** Rework 5b: a project on a resource site (its own level, cost, build time and name). */
export interface SiteProjectOpts {
  site: string;
  level: number;
  cost: number;
  months: number;
  name: string;
}

/** Starts a project (no checks; use canStartProject first). `progress` > 0 for projects already under way. */
export function startProject(state: GameState, country: string, type: string, province: number, progress = 0, site?: SiteProjectOpts): ProjectSim {
  const def = PROJECT_BY_ID[type];
  if (def.special?.site && !site && state.resources?.sites) {
    const i = bestSiteIn(state, country, province);
    if (i >= 0) return startSiteProject(state, country, i);
  }
  const econ = state.countries[country].econ!;
  const id = state.nextProjectId++;
  const level = site?.level ?? nextLevel(state, type, province);
  const cost = site?.cost ?? projectCost(state, country, type, province, level);
  const rng = seedRng(hashSeeds(state.seed, id, hashString(country), 4));
  const overrun = nextFloat(rng) * 0.4 * (1 - econ.efficiency);
  const totalCost = cost * (1 + overrun);
  const months = site?.months ?? def.buildMonths;
  const buildDays = Math.round(months * DAYS_PER_MONTH);
  const daysBuilt = Math.round(progress * buildDays);
  const paid = progress * totalCost;
  const monthsLeft = Math.max(1, Math.round(months * (1 - progress)));
  const p: ProjectSim = {
    id,
    type,
    country,
    province,
    status: 'building',
    startDay: state.day - daysBuilt,
    buildDays,
    daysBuilt,
    progress: daysBuilt / buildDays,
    cost,
    overrun,
    totalCost,
    paid,
    monthlyPay: (totalCost - paid) / monthsLeft,
    upkeepPerYear: (def.upkeepPctPerYear / 100) * cost,
    openedDay: null,
    level,
    gainPerYear: 0,
    repeat: 1,
    indicatorBonus: {},
    approvalMonthsLeft: 0,
  };
  if (site) ((p.site = site.site), (p.upkeepPerYear = (def.upkeepPctPerYear / 100) * cost));
  state.projects.push(p);
  if (progress === 0 && newsFor(state, country))
    pushEvent(state, { day: state.day, country, kind: 'project_started', text: `${site ? `${site.name} level ${level} (${siteName(site.site)})` : buildingLabel(def.name, def.maxLevel, level)} started in ${state.provinces[province].econ?.name}`, projectId: id });
  return p;
}

export function cancelProject(state: GameState, p: ProjectSim): void {
  // Money already spent is lost; an open project stops its effects and upkeep.
  if (p.status === 'open') removeOpenEffects(state, p);
  p.status = 'cancelled';
  pushEvent(state, { day: state.day, country: p.country, kind: 'project_cancelled', text: `${PROJECT_BY_ID[p.type].name} cancelled`, projectId: p.id });
}

/** Daily: build progress, and opening when done. */
export function projectsDaily(state: GameState): void {
  for (const p of state.projects) {
    if (p.status !== 'building') continue;
    p.daysBuilt += 1;
    p.progress = Math.min(1, p.daysBuilt / p.buildDays);
    if (p.daysBuilt >= p.buildDays) openProject(state, p);
  }
}

function openProject(state: GameState, p: ProjectSim): void {
  const def = PROJECT_BY_ID[p.type];
  const econ = state.countries[p.country]?.econ;
  const pe = state.provinces[p.province].econ;
  p.status = 'open';
  p.openedDay = state.day;
  p.progress = 1;
  if (!econ || !pe) return;
  // Rework 3a: each level is its own build; the level step and the kind's gap replace the old "repeat" rule.
  const repeat = 1;
  pe.finished[p.type] = (pe.finished[p.type] ?? 0) + 1;
  // Rework 5b: a site project raises the site's level; sites do not use building slots (the site is its own place).
  if (p.site) setSiteLevel(state, p.site, p.level);
  else pe.buildings[p.type] = Math.max(pe.buildings[p.type] ?? 0, p.level ?? 1);
  p.repeat = repeat;
  // 1. GDP gain, arriving over 24 months (§3.10.3).
  const gap = gapFactor(state, p.type, p.province);
  p.gainPerYear = gdpGain(p.cost * def.yield * gap * repeat, pe.gdp);
  if (pe.gdp > 0) {
    const months = PROJECT_RULES.gainRampMonths;
    pe.ramps.push({ projectId: p.id, factor: 1 + p.gainPerYear / pe.gdp / months, monthsLeft: months });
  }
  // 2. Infrastructure points to the building's kind, instant (province infra = average of the five kinds).
  const pts = def.infraPoints * repeat;
  if (pts && def.kind) {
    pe.projectInfra += pts;
    addKindPoints(pe, def.kind, pts);
  }
  // 3. National indicator bonus.
  for (const [k, v] of Object.entries(def.indicatorBonus) as [IndicatorId, number][]) {
    if (!INDICATOR_IDS.includes(k)) continue;
    const b = indicatorGain(econ, k, v * repeat, p.cost);
    p.indicatorBonus[k] = b;
    econ.indicators[k].bonus += b;
  }
  // 4. Approval, fading over 24 months (politics reads approvalMonthsLeft).
  p.approvalMonthsLeft = PROJECT_RULES.approvalFadeMonths;
  // Specials.
  const sp = def.special;
  if (sp?.naturalUnemploymentPts) econ.zonesUnemployment = Math.max(sp.naturalUnemploymentCapAllZones ?? -0.5, econ.zonesUnemployment + sp.naturalUnemploymentPts * repeat);
  if (sp?.survey) runSurvey(state, p.country, p.province);
  if (sp?.movesCapital) {
    econ.capitalProvince = p.province;
    pushEvent(state, { day: state.day, country: p.country, kind: 'capital_moved', text: `The capital moves to ${pe.name}`, projectId: p.id });
  }
  if (newsFor(state, p.country)) pushEvent(state, { day: state.day, country: p.country, kind: 'project_opened', text: `${p.site ? `${siteName(p.site)} level ${p.level}` : buildingLabel(def.name, def.maxLevel, p.level ?? 1)} opened in ${pe.name}`, projectId: p.id });
}

function removeOpenEffects(state: GameState, p: ProjectSim): void {
  const econ = state.countries[p.country]?.econ;
  const pe = state.provinces[p.province].econ;
  const def = PROJECT_BY_ID[p.type];
  if (!econ || !pe) return;
  for (const [k, b] of Object.entries(p.indicatorBonus) as [IndicatorId, number][]) econ.indicators[k].bonus -= b;
  p.indicatorBonus = {};
  pe.projectInfra -= def.infraPoints * p.repeat;
  if (def.kind && def.infraPoints) addKindPoints(pe, def.kind, -def.infraPoints * p.repeat);
  if (p.site) setSiteLevel(state, p.site, (p.level ?? 1) - 1);
  else {
    if ((pe.buildings[p.type] ?? 0) >= (p.level ?? 1)) pe.buildings[p.type] = (p.level ?? 1) - 1;
    if (!pe.buildings[p.type]) delete pe.buildings[p.type];
  }
  pe.ramps = pe.ramps.filter((r) => r.projectId !== p.id);
  p.approvalMonthsLeft = 0;
}

/** Monthly: book the payments computed by the budget, count down approval fades. */
export function projectsMonthly(state: GameState): void {
  for (const p of state.projects) {
    if (p.status === 'cancelled') continue;
    if (!state.countries[p.country]?.econ) continue;
    p.paid += projectPayment(p).build;
    if (p.approvalMonthsLeft > 0) p.approvalMonthsLeft -= 1;
  }
}

/** "Railway level 2" (or just the name for one-level buildings). */
export function buildingLabel(name: string, maxLevel: number | undefined, level: number): string {
  return (maxLevel ?? 5) > 1 ? `${name} level ${level}` : name;
}

function siteName(id: string): string {
  const i = SITE_INDEX.get(id);
  return i === undefined ? id : SITES[i].name;
}

function techName(id: string): string {
  return TECH_BY_ID[id]?.name ?? id;
}

/** AI buildings make no news (they would crowd the player's event list); the player's always do. */
function newsFor(state: GameState, country: string): boolean {
  return !state.player || country === state.player;
}

/** GDP gain a year of one opening: cost × yield × gap, at most 10% of the province's GDP (tiny provinces). */
export function gdpGain(raw: number, provinceGdp: number): number {
  return Math.min(raw, GAIN_CAP_SHARE * Math.max(0, provinceGdp));
}
export const GAIN_CAP_SHARE = 0.1;
