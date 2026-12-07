// Regional projects (design §3.10): cost, rules, daily build progress, opening effects, payments.

import { PROJECT_BY_ID, PROJECT_RULES, INDICATOR_IDS, type IndicatorId } from '../defs';
import { pushEvent } from '../orders';
import { nextFloat, seedRng } from '../rng';
import type { GameState } from '../state';
import { clamp, hashSeeds, hashString } from '../util';
import { projectPayment } from './budget';
import type { EconomyState, ProjectSim } from './types';
import { addMine, hasDeposit } from '../resources';

const DAYS_PER_MONTH = 365.25 / 12;

export function priceLevel(econ: EconomyState): number {
  return 0.3 + 0.7 * Math.min(1, econ.gdp / econ.pop / 40000);
}

/** Cost without overrun (US$), §3.10.2. */
export function projectCost(state: GameState, country: string, type: string, province: number): number {
  const def = PROJECT_BY_ID[type];
  const econ = state.countries[country].econ!;
  if (def.baseCostBn === null) return 0.02 * econ.gdp0; // new capital: 2% of GDP at the start
  const pg = state.provinces[province].econ?.gdp ?? 0;
  const sf = clamp(Math.sqrt(pg / 50e9), 0.3, 3.0);
  return def.baseCostBn * 1e9 * priceLevel(econ) * sf;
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
  if (prov.owner !== country || prov.controller !== country) return 'You must own and control the province';
  if (pe.warZone) return 'War zone: no building while fighting goes on';
  const active = state.projects.filter((p) => p.country === country && p.status !== 'cancelled');
  const building = active.filter((p) => p.status === 'building');
  if (building.filter((p) => p.province === province).length >= PROJECT_RULES.maxUnderConstructionPerProvince)
    return 'Already 3 projects under construction in this province';
  if (building.length >= nationalCapacity(econ)) return `National limit reached (${nationalCapacity(econ)} under construction)`;
  const r = def.requirements;
  if (r.countries && !r.countries.includes(country)) return 'Not available to this country';
  if (r.provinceNames && !r.provinceNames.includes(pe.name)) return `Only in ${r.provinceNames[0]}`;
  if (r.oncePerGame && state.projects.some((p) => p.country === country && p.type === type)) return 'Only once per game';
  if (r.coastal && !pe.coastal) return 'Needs a coastal province';
  if (r.onePerProvince && active.some((p) => p.type === type && p.province === province)) return 'Only one per province';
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

/** Starts a project (no checks; use canStartProject first). `progress` > 0 for projects already under way. */
export function startProject(state: GameState, country: string, type: string, province: number, progress = 0): ProjectSim {
  const def = PROJECT_BY_ID[type];
  const econ = state.countries[country].econ!;
  const id = state.nextProjectId++;
  const cost = projectCost(state, country, type, province);
  const rng = seedRng(hashSeeds(state.seed, id, hashString(country), 4));
  const overrun = nextFloat(rng) * 0.4 * (1 - econ.efficiency);
  const totalCost = cost * (1 + overrun);
  const buildDays = Math.round(def.buildMonths * DAYS_PER_MONTH);
  const daysBuilt = Math.round(progress * buildDays);
  const paid = progress * totalCost;
  const monthsLeft = Math.max(1, Math.round(def.buildMonths * (1 - progress)));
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
    gainPerYear: 0,
    repeat: 1,
    indicatorBonus: {},
    approvalMonthsLeft: 0,
  };
  state.projects.push(p);
  if (progress === 0)
    pushEvent(state, { day: state.day, country, kind: 'project_started', text: `${def.name} started in ${state.provinces[province].econ?.name}`, projectId: id });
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
  const repeat = Math.pow(0.5, pe.finished[p.type] ?? 0);
  pe.finished[p.type] = (pe.finished[p.type] ?? 0) + 1;
  p.repeat = repeat;
  // 1. GDP gain, arriving over 24 months (§3.10.3).
  const gap = clamp(1.3 - pe.infra / 10, 0.4, 1.2);
  p.gainPerYear = p.cost * def.yield * gap * repeat;
  if (pe.gdp > 0) {
    const months = PROJECT_RULES.gainRampMonths;
    pe.ramps.push({ projectId: p.id, factor: 1 + p.gainPerYear / pe.gdp / months, monthsLeft: months });
  }
  // 2. Infrastructure points, instant.
  const pts = def.infraPoints * repeat;
  if (pts) {
    pe.projectInfra += pts;
    pe.infra = clamp(pe.infra + pts, 1, 10);
  }
  // 3. National indicator bonus.
  for (const [k, v] of Object.entries(def.indicatorBonus) as [IndicatorId, number][]) {
    if (!INDICATOR_IDS.includes(k)) continue;
    const b = Math.min(4, ((v * p.cost) / (0.001 * econ.gdp)) * repeat);
    p.indicatorBonus[k] = b;
    econ.indicators[k].bonus += b;
  }
  // 4. Approval, fading over 24 months (politics reads approvalMonthsLeft).
  p.approvalMonthsLeft = PROJECT_RULES.approvalFadeMonths;
  // Specials.
  const sp = def.special;
  if (sp?.naturalUnemploymentPts) econ.zonesUnemployment = Math.max(sp.naturalUnemploymentCapAllZones ?? -0.5, econ.zonesUnemployment + sp.naturalUnemploymentPts * repeat);
  if (sp?.depositOutput) addMine(state, p.province, sp.depositOutput * repeat);
  if (sp?.movesCapital) {
    econ.capitalProvince = p.province;
    pushEvent(state, { day: state.day, country: p.country, kind: 'capital_moved', text: `The capital moves to ${pe.name}`, projectId: p.id });
  }
  pushEvent(state, { day: state.day, country: p.country, kind: 'project_opened', text: `${def.name} opened in ${pe.name}`, projectId: p.id });
}

function removeOpenEffects(state: GameState, p: ProjectSim): void {
  const econ = state.countries[p.country]?.econ;
  const pe = state.provinces[p.province].econ;
  const def = PROJECT_BY_ID[p.type];
  if (!econ || !pe) return;
  for (const [k, b] of Object.entries(p.indicatorBonus) as [IndicatorId, number][]) econ.indicators[k].bonus -= b;
  p.indicatorBonus = {};
  pe.projectInfra -= def.infraPoints * p.repeat;
  pe.ramps = pe.ramps.filter((r) => r.projectId !== p.id);
  p.approvalMonthsLeft = 0;
  if (def.special?.depositOutput) addMine(state, p.province, -def.special.depositOutput * p.repeat);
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
