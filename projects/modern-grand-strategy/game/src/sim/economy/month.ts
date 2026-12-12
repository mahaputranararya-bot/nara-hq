// The monthly update (1st of each month settles the month that ended), design §3.3–§3.12.
// Fixed order per country: efficiency -> budget -> deficit and debt -> interest -> indicators ->
// growth -> provinces -> inflation -> unemployment -> ageing -> politics -> history.

import { GROUP_IDS, INDICATOR_BY_ID, INDICATOR_IDS, RULES, TAX_NAMES } from '../defs';
import { updateGroupSizes, politicsMonthly } from '../politics/approval';
import { nextFloat, seedRng } from '../rng';
import type { CountrySim, GameState } from '../state';
import { clamp, hashSeeds, monthlyFactor, pushTerm, smoothLn, type Term } from '../util';
import { computeBudget, effectiveSpending } from './budget';
import { runAutopilot } from './autopilot';
import { projectsMonthly } from './projects';
import { maintenanceMonth, recomputeInfra } from './infra';
import { aiBuildMonthly, aiChainsMonthly } from './buildings';
import { warGrowth } from './setup';
import type { EconomyState } from './types';
import { baseResearchPoints } from '../research';
import { aiSitesMonthly, resourcesMonthly } from '../resources';

const E = RULES.economy;

/** Test hooks: force the month's random draws (used for the worked example, design §3.15). */
export interface MonthHooks {
  oil?: number;
  cycle?: Record<string, number>;
}

/** Months since 1 Jan 2025 for a date on the 1st of a month. */
export function monthIndex(year: number, month: number): number {
  return (year - 2025) * 12 + month - 1;
}

export function stepMonth(state: GameState, year: number, month: number, hooks?: MonthHooks): void {
  const mi = monthIndex(year, month);
  // World oil price (§3.3.8): its own random stream per month (step 2).
  const w = state.world;
  w.oilPrev = w.oil;
  if (state.resources) {
    // Stage 6 step 3: the same random walk, times the oil index from world supply and demand.
    const r = seedRng(hashSeeds(state.seed, mi, 2));
    const o = E.oil;
    const walk = state.resources.walk;
    const ln = Math.log(walk) + o.pull * (Math.log(o.longRun) - Math.log(walk)) + (nextFloat(r) * 2 - 1) * o.shock;
    resourcesMonthly(state, mi, clamp(Math.exp(ln), o.min, o.max), hooks?.oil);
  } else if (hooks?.oil !== undefined) w.oil = hooks.oil;
  else {
    const r = seedRng(hashSeeds(state.seed, mi, 2));
    const o = E.oil;
    const ln = Math.log(w.oil) + o.pull * (Math.log(o.longRun) - Math.log(w.oil)) + (nextFloat(r) * 2 - 1) * o.shock;
    w.oil = clamp(Math.exp(ln), o.min, o.max);
  }

  const ids = Object.keys(state.countries).sort();
  for (const id of ids) {
    const c = state.countries[id];
    if (c.econ && c.pol) countryMonth(state, id, c, mi, hooks);
  }
  projectsMonthly(state);
  aiBuildMonthly(state, mi);
  // Rework 5b: AI countries build on their resource sites (rule in resources/sites.ts).
  aiSitesMonthly(state, mi);
  // Rework 5d: AI processing plants (when they have raw output) and survey offices.
  aiChainsMonthly(state, mi);

  if (month === 1) {
    for (const id of ids) {
      const c = state.countries[id];
      if (!c.econ || !c.pol) continue;
      c.econ.lastYearGrowth = (c.econ.gdp / c.econ.gdpYearStart - 1) * 100;
      c.econ.gdpYearStart = c.econ.gdp;
      updateGroupSizes(c.econ, c.pol);
    }
  }
  if ((month - 1) % E.autopilot.everyMonths === 0) {
    for (const id of ids) {
      const c = state.countries[id];
      if (c.econ && (c.autopilot || id !== state.player)) runAutopilot(state, id, c.econ, mi);
    }
  }
}

function countryMonth(state: GameState, id: string, c: CountrySim, mi: number, hooks?: MonthHooks): void {
  const econ = c.econ!;
  const pol = c.pol!;
  const ind = econ.indicators;

  // Efficiency and tax collection (§3.9.3, §3.3.1).
  const tech = econ.tech;
  econ.efficiency = clamp(0.5 + (0.25 * (ind.clean_government.value + econ.govEffectivenessIndex)) / 100 + (tech?.efficiency ?? 0), 0.5, 1);
  econ.collection = 1 + 0.5 * (econ.efficiency - econ.efficiency0) + 0.002 * (pol.stability - pol.stability0);

  // Budget, deficit, debt (§3.3.3).
  computeBudget(state, id, econ);
  // Stage 3: one-off event costs (negative = one-off income) are booked this month.
  econ.spending.events = econ.eventCost ?? 0;
  econ.spending.byMinistry.events = econ.spending.events;
  econ.spending.total += econ.spending.events;
  econ.eventCost = 0;
  const lawFx = pol.lawFx;
  const Y = econ.gdp;
  econ.deficit = econ.spending.total - econ.revenue.total;
  econ.deficitPct = ((econ.deficit * 12) / Y) * 100;
  const piC = Math.min(econ.inflation.value, E.debtErosionInflationCap);
  const start = econ.debt;
  const after = start / Math.pow(1 + piC / 100, 1 / 12);
  econ.debt = after + econ.deficit;
  econ.lastDebt = { start, afterInflation: after, deficit: econ.deficit, end: econ.debt };
  const B = (econ.debt / Y) * 100;
  const piC0 = Math.min(econ.inflation.start, E.debtErosionInflationCap);
  econ.interestRateNew = Math.max(0.5, econ.interestRate0 + 0.04 * Math.max(0, B - econ.debtRatio0 - 10) + 0.4 * (piC - piC0));
  econ.interestRate += (econ.interestRateNew - econ.interestRate) / E.interestAvgMoveMonths;

  // Indicators (§3.9.3). Infrastructure's value comes from the provinces (below).
  for (const k of INDICATOR_IDS) {
    const s = ind[k];
    const rule = INDICATOR_BY_ID[k];
    s.x = effectiveSpending(econ, k);
    const spend = rule.c * smoothLn(s.x, s.x0);
    const law = lawFx?.indicators[k] ?? 0;
    const techK = tech?.indicators[k] ?? 0;
    s.target = clamp(s.start + spend + s.bonus + law + techK, 0, 100);
    s.terms = [{ key: 'start', label: 'Start', value: s.start }];
    pushTerm(s.terms, 'spending', 'Spending vs start', spend);
    pushTerm(s.terms, 'projects', 'Projects', s.bonus);
    pushTerm(s.terms, 'laws', 'Laws in force', law);
    pushTerm(s.terms, 'tech', 'New technologies', techK);
    if (k !== 'infrastructure') s.value = clamp(s.value + (s.target - s.value) / rule.delayMonths, 0, 100);
  }
  econ.intelX = effectiveSpending(econ, 'intel');
  econ.vocX = effectiveSpending(econ, 'vocational');
  // Research points (§3.7): from the budget, plus the research bonus of techs gained in the game (Stage 6).
  econ.research.perMonth = baseResearchPoints(econ) * (1 + (tech?.research ?? 0));
  econ.research.points += econ.research.perMonth;

  // Growth (§3.3.4).
  const G = E.growth;
  const gr = econ.growth;
  const ppp = econ.gdp / econ.pop;
  const gPot = 1.5 + 4 * (1 - Math.min(1, ppp / 50000));
  gr.trend += ((gPot - gr.trend) * G.trendToPotentialPerYear) / 12;
  if (hooks?.cycle?.[id] !== undefined) gr.cycle = hooks.cycle[id];
  else {
    const r = seedRng(hashSeeds(state.seed, mi, c.aiSeed, 3));
    gr.cycle = G.cycleDecay * gr.cycle + (nextFloat(r) * 2 - 1) * G.cycleShock;
  }
  const dBar = econ.deficitHistory.reduce((a, b) => a + b, 0) / econ.deficitHistory.length;
  gr.demand = clamp(G.demandCoef * (econ.deficitPct - dBar), -G.demandCap, G.demandCap);
  const ct = E.taxes.corporate;
  const corpTarget = (ct.growthPerPt ?? -0.05) * (econ.taxes.corporate.rate - econ.taxes.corporate.rate0);
  gr.corp += (corpTarget - gr.corp) / (ct.growthDelayMonths ?? 12);
  let services = 0;
  for (const k of INDICATOR_IDS) services += INDICATOR_BY_ID[k].growthWeight * (ind[k].value - ind[k].start);
  gr.services = clamp(services, -RULES.indicatorRules.servicesGrowthCap, RULES.indicatorRules.servicesGrowthCap);
  gr.stability = clamp(G.stabilityCoef * (pol.stability - pol.stability0), G.stabilityMin, G.stabilityMax);
  gr.war = warGrowth(econ);
  gr.laws = lawFx?.growth ?? 0;
  const diplo = econ.diplo?.growth ?? 0;
  if (econ.diplo) gr.diplo = diplo;
  const techG = tech?.growth ?? 0;
  if (tech) gr.tech = techG;
  const navG = econ.navair?.growth ?? 0;
  if (econ.navair) gr.navair = navG;
  const resG = econ.res?.growth ?? 0;
  if (econ.res) gr.res = resG;
  gr.g = clamp(gr.trend + gr.cycle + gr.demand + gr.corp + gr.services + gr.stability + gr.war + gr.laws + diplo + techG + navG + resG, G.clampMin, G.clampMax);
  econ.deficitHistory.push(econ.deficitPct);
  if (econ.deficitHistory.length > 12) econ.deficitHistory.shift();

  // Provinces (§3.10.1, §3.3.7) and national sums.
  const gdpOld = econ.gdp;
  provincesMonth(state, id, econ);
  const actual = (Math.pow(econ.gdp / gdpOld, 12) - 1) * 100;
  gr.actual = actual;
  const terms: Term[] = [];
  pushTerm(terms, 'trend', 'Trend', gr.trend);
  pushTerm(terms, 'cycle', 'Business cycle', gr.cycle);
  pushTerm(terms, 'demand', 'Government spending boost / squeeze', gr.demand);
  pushTerm(terms, 'corp', 'Corporate tax', gr.corp);
  pushTerm(terms, 'services', 'Public services', gr.services);
  pushTerm(terms, 'stability', 'Stability', gr.stability);
  pushTerm(terms, 'war', 'Active war', gr.war);
  pushTerm(terms, 'laws', 'Laws in force', gr.laws);
  pushTerm(terms, 'diplo', 'Trade deals and sanctions', diplo);
  pushTerm(terms, 'tech', 'New technologies', techG);
  pushTerm(terms, 'navair', 'Naval blockade and bombing', navG);
  pushTerm(terms, 'res', 'Resources and trade', resG);
  pushTerm(terms, 'provinces', 'Provinces and projects', actual - gr.g);
  gr.terms = terms;

  // Inflation (§3.3.5).
  const I = E.inflation;
  const inf = econ.inflation;
  inf.anchor += I.anchorMove * (inf.goal - inf.anchor);
  const gap = gr.g - gr.trend - gr.war;
  const target = inf.anchor + I.gapCoef * gap + I.deficitCoef * (econ.deficitPct - econ.deficitPct0) + (lawFx?.inflation ?? 0) + (tech?.inflation ?? 0);
  inf.core += (target - inf.core) / I.coreMoveMonths;
  const vat = econ.taxes.vat;
  const vatShock = (E.taxes.vat.inflationShockPerPt ?? 0.6) * (vat.rate - vat.rateAtLastUpdate);
  for (const t of Object.values(econ.taxes)) t.rateAtLastUpdate = t.rate;
  const q = (1 - econ.lines.en_fuel_subsidy.setting) * (state.world.oil / state.world.oil0);
  const fuelShock = econ.pumpIndex > 0 ? I.fuelPassThrough * (q / econ.pumpIndex - 1) : 0;
  econ.pumpIndex = q;
  inf.shockVat = I.shockDecay * inf.shockVat + vatShock;
  inf.shockFuel = I.shockDecay * inf.shockFuel + fuelShock;
  inf.shockEvent = I.shockDecay * (inf.shockEvent ?? 0);
  if (econ.res || inf.shockFood !== undefined) inf.shockFood = I.shockDecay * (inf.shockFood ?? 0) + (econ.res?.foodShock ?? 0);
  inf.shock = inf.shockVat + inf.shockFuel + inf.shockEvent + (inf.shockFood ?? 0);
  inf.value = clamp(inf.core + inf.shock, I.min, I.max);
  inf.terms = [];
  pushTerm(inf.terms, 'core', 'Core inflation', inf.core);
  pushTerm(inf.terms, 'vat', `${TAX_NAMES.vat} changes`, inf.shockVat);
  pushTerm(inf.terms, 'fuel', 'Fuel price changes', inf.shockFuel);
  pushTerm(inf.terms, 'events', 'Events', inf.shockEvent);
  pushTerm(inf.terms, 'food', 'World grain prices', inf.shockFood ?? 0);

  // Unemployment (§3.3.6).
  const U = E.unemployment;
  const un = econ.unemployment;
  const voc = -U.vocationalLogCoef * smoothLn(econ.vocX, econ.vocX0);
  un.natural += (un.start + voc + econ.zonesUnemployment + (econ.res?.jobs ?? 0) + (lawFx?.unemployment ?? 0) + (tech?.unemployment ?? 0) - un.natural) / U.naturalMoveMonths;
  const uTarget = un.natural - U.gapCoef * gap;
  un.value = clamp(un.value + (uTarget - un.value) / U.moveMonths, U.min, U.max);
  un.terms = [];
  pushTerm(un.terms, 'natural', 'Natural rate', un.natural);
  pushTerm(un.terms, 'gap', 'Economy running hot / cold', un.value - un.natural);

  // Ageing.
  econ.old += econ.oldRise / 12;

  econ.debtRatio = (econ.debt / econ.gdp) * 100;

  politicsMonthly(state, id, econ, pol);

  // History.
  const h = c.history!;
  h.t.push(mi);
  h.gdp.push(econ.gdp);
  h.growth.push(gr.actual);
  h.inflation.push(inf.value);
  h.unemployment.push(un.value);
  h.deficit.push(econ.deficitPct);
  h.debt.push(econ.debtRatio);
  h.approval.push(pol.approval);
  h.stability.push(pol.stability);
  for (const g of GROUP_IDS) h.groups[g].push(pol.groups[g].approval);
  const max = RULES.coderAdditions.historyMaxMonths;
  if (h.t.length > max) {
    const cut = (arr: number[]) => arr.splice(0, arr.length - max);
    for (const [k, v] of Object.entries(h)) if (k !== 'groups') cut(v as number[]);
    for (const g of GROUP_IDS) cut(h.groups[g]);
  }
}

function provincesMonth(state: GameState, id: string, econ: EconomyState): void {
  const P = E.province;
  const provs = econ.provinces.map((i) => state.provinces[i].econ!);
  const g = econ.growth.g;
  const natPpp = econ.gdp / econ.pop;
  const reg = econ.lines.adm_regional;
  const transfer = reg.share0 > 0 ? clamp(reg.share / reg.share0, 0, P.transferRatioMax) : 1;
  const raw = provs.map((p) => {
    const ppp = p.pop > 0 ? p.gdp / p.pop : natPpp;
    const catchUp = Math.min(P.catchUpMax, P.catchUpCoef * Math.max(0, 1 - ppp / natPpp) * transfer);
    return { infra: P.infraCoef * p.infra, urban: P.urbanCoefPerPct * p.urban * 100, catchUp };
  });
  let avg = 0;
  provs.forEach((p, j) => (avg += (raw[j].infra + raw[j].urban + raw[j].catchUp) * p.gdp));
  avg /= econ.gdp;

  // Rework 3a (design v0.3 §2.4): the budget no longer lifts infrastructure; it pays maintenance, and
  // underfunded kinds lose condition. Province infrastructure = average of the five effective kinds.
  const infraInd = econ.indicators.infrastructure;
  maintenanceMonth(state, id, econ);
  const W = E.war;
  let gdpSum = 0;
  provs.forEach((p, j) => {
    const r = raw[j];
    const m = r.infra + r.urban + r.catchUp - avg;
    let f = monthlyFactor(g + m);
    const terms: Term[] = [];
    pushTerm(terms, 'national', 'National growth', g);
    pushTerm(terms, 'infra', 'Infrastructure', r.infra);
    pushTerm(terms, 'urban', 'Cities', r.urban);
    pushTerm(terms, 'catchUp', 'Catch-up', r.catchUp);
    pushTerm(terms, 'balance', 'Balance', -avg);
    for (const ramp of p.ramps) {
      f *= ramp.factor;
      pushTerm(terms, `project_${ramp.projectId}`, 'Project opening', (Math.pow(ramp.factor, 12) - 1) * 100);
      ramp.monthsLeft -= 1;
    }
    p.ramps = p.ramps.filter((x) => x.monthsLeft > 0);
    const old = p.gdp;
    p.gdp = old * f;
    p.growth = old > 0 ? (Math.pow(p.gdp / old, 12) - 1) * 100 : 0;
    p.growthTerms = terms;
    gdpSum += p.gdp;
    if (p.warZone) p.warDamage = Math.min(W.zoneInfraMaxLoss, p.warDamage + W.zoneInfraLossPerMonth);
    recomputeInfra(p);
  });
  econ.gdp = gdpSum;

  // Population: national rate, people move towards cities; provinces always add up.
  const newPop = econ.pop * monthlyFactor(econ.popGrowth);
  let urbanNat = 0;
  for (const p of provs) urbanNat += p.urban * p.pop;
  urbanNat /= Math.max(1, econ.pop);
  let s = 0;
  const pops = provs.map((p) => {
    const v = p.pop * monthlyFactor(econ.popGrowth + P.migrationCoef * (p.urban - urbanNat));
    s += v;
    return v;
  });
  provs.forEach((p, j) => (p.pop = s > 0 ? (pops[j] / s) * newPop : newPop / provs.length));
  econ.pop = newPop;

  let infraW = 0;
  for (const p of provs) infraW += p.infra * p.gdp;
  infraInd.value = clamp((10 * infraW) / Math.max(1e-9, econ.gdp), 0, 100);
}

