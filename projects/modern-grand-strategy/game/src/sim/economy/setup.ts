// Builds the Stage 2 starting state from the scenario data (design §3.3–§3.12).
// Every missing figure uses the labelled fallback of the design and is listed in `estimated`.

import {
  GROUP_IDS,
  INDICATOR_IDS,
  LINES,
  LINE_RULES,
  PROJECTS,
  RULES,
  TAX_IDS,
  incomeGroupFor,
  type GroupId,
  type IncomeGroup,
  type IndicatorId,
  type TaxId,
} from '../defs';
import type { EconomyScenarioInput, ProvinceScenarioInput } from '../input';
import type { GameState, ScenarioInput } from '../state';
import { clamp } from '../util';
import { computeBudget, effectiveSpending } from './budget';
import { startProject } from './projects';
import { kindRecord, setupInfraKinds } from './infra';
import type { EconomyState, IndicatorState, LineState, ProvinceEconomy, TaxState } from './types';
import { setupPolitics } from '../politics/approval';
import { nameInList } from '../provinceNames';

const E = RULES.economy;
const CA = RULES.coderAdditions;

function num(x: number | null | undefined): x is number {
  return typeof x === 'number' && Number.isFinite(x);
}

function pick(value: number | null | undefined, fallback: number, field: string, est: string[]): number {
  if (num(value)) return value;
  est.push(field);
  return fallback;
}

export function setupEconomy(state: GameState, input: ScenarioInput): void {
  const oil = num(input.world?.oilPrice) ? input.world!.oilPrice! : E.oil.start;
  state.world = { oil, oil0: oil, oilPrev: oil };

  // Province economies first (countries need their sums).
  const byOwner = new Map<string, number[]>();
  input.provinces.forEach((p, i) => {
    const list = byOwner.get(p.owner) ?? [];
    list.push(i);
    byOwner.set(p.owner, list);
  });

  const ids = Object.keys(state.countries).sort();
  const inputById = new Map(input.countries.map((c) => [c.id, c.econ]));
  for (const id of ids) {
    const ei = inputById.get(id);
    const provs = byOwner.get(id) ?? [];
    if (!ei || provs.length === 0) continue;
    const econ = setupCountry(state, id, ei, provs, input.provinces.map((p) => p.econ));
    if (!econ) continue;
    state.countries[id].econ = econ;
  }

  // Wars (§3.11).
  for (const w of input.wars ?? []) {
    state.wars.push({ id: w.id, name: w.name ?? w.id, participants: w.participants.map((p) => ({ ...p })) });
    for (const p of w.participants) {
      const econ = state.countries[p.country]?.econ;
      if (econ && !econ.wars.some((x) => x.id === w.id)) econ.wars.push({ id: w.id, kind: p.kind });
    }
    for (const z of w.warZones ?? []) {
      const econ = state.countries[z.country]?.econ;
      if (!econ) continue;
      for (const i of econ.provinces) {
        const pe = state.provinces[i].econ;
        if (pe && nameInList(pe.name, z.provinces)) pe.warZone = true;
      }
    }
  }
  for (const id of ids) {
    const econ = state.countries[id].econ;
    if (!econ) continue;
    applyWarStart(econ);
  }

  // Rework 3a: split each province's infrastructure into the five kinds (needs the national indicators).
  setupInfraKinds(state, true);

  // Projects that start under construction (Nusantara), before the budget baseline is taken.
  const progress = input.options?.nusantaraProgress ?? CA.nusantaraStartProgress;
  for (const def of PROJECTS) {
    const sp = def.special?.startsInProgress;
    if (!sp) continue;
    const econ = state.countries[sp.country]?.econ;
    if (!econ) continue;
    const names = def.requirements.provinceNames ?? [];
    const prov = econ.provinces.find((i) => nameInList(state.provinces[i].econ?.name ?? '', names));
    if (prov === undefined) continue;
    startProject(state, sp.country, def.id, prov, progress);
  }

  // Budget baseline: line money, effective spending X₀ and politics.
  for (const id of ids) {
    const c = state.countries[id];
    if (!c.econ) continue;
    computeBudget(state, id, c.econ);
    const ppp = c.econ.gdp / c.econ.pop;
    for (const k of INDICATOR_IDS) {
      const ind = c.econ.indicators[k];
      const x = effectiveSpending(c.econ, k);
      ind.x0 = Math.max(x, 0.001 * ppp * c.econ.efficiency0, 1e-9);
      ind.x = x;
    }
    c.econ.intelX0 = Math.max(effectiveSpending(c.econ, 'intel'), 0.001 * ppp * c.econ.efficiency0, 1e-9);
    c.econ.intelX = c.econ.intelX0;
    c.econ.vocX0 = Math.max(effectiveSpending(c.econ, 'vocational'), 0.001 * ppp * c.econ.efficiency0, 1e-9);
    c.econ.vocX = c.econ.vocX0;
    const ci = inputById.get(id);
    c.pol = setupPolitics(c.econ, ci?.govType ?? null, num(ci?.politicalStability) ? ci!.politicalStability! : 0);
    c.history = { t: [], gdp: [], growth: [], inflation: [], unemployment: [], deficit: [], debt: [], approval: [], stability: [], groups: Object.fromEntries(GROUP_IDS.map((g) => [g, []])) as unknown as Record<GroupId, number[]> };
  }
}

function setupProvinces(
  state: GameState,
  provs: number[],
  inputs: (ProvinceScenarioInput | undefined)[],
  gdp: number,
  pop: number,
): void {
  // Population: data shares, else area shares; scaled to the national total.
  let popSum = 0;
  let areaSum = 0;
  for (const i of provs) {
    popSum += Math.max(0, inputs[i]?.population ?? 0);
    areaSum += Math.max(0, inputs[i]?.areaKm2 ?? 0);
  }
  const pops = provs.map((i) => {
    if (popSum > 0) return (Math.max(0, inputs[i]?.population ?? 0) / popSum) * pop;
    if (areaSum > 0) return (Math.max(0, inputs[i]?.areaKm2 ?? 0) / areaSum) * pop;
    return pop / provs.length;
  });
  // GDP: data where known; the rest of the national figure spread by population; then scaled exactly.
  let known = 0;
  let unknownPop = 0;
  provs.forEach((i, j) => {
    const g = inputs[i]?.gdpUsd;
    if (num(g) && g >= 0) known += g;
    else unknownPop += pops[j];
  });
  const rest = Math.max(0, gdp - known);
  let gdps = provs.map((i, j) => {
    const g = inputs[i]?.gdpUsd;
    if (num(g) && g >= 0) return g;
    return unknownPop > 0 ? (pops[j] / unknownPop) * rest : 0;
  });
  let gsum = gdps.reduce((a, b) => a + b, 0);
  if (gsum <= 0) {
    gdps = pops.map((p) => (pop > 0 ? (p / pop) * gdp : gdp / provs.length));
    gsum = gdp;
  }
  gdps = gdps.map((g) => (g / gsum) * gdp);

  provs.forEach((i, j) => {
    const pi = inputs[i] ?? {};
    const est = [...(pi.estimated ?? [])];
    const urban = clamp(num(pi.urbanShare) ? pi.urbanShare : 0.5, 0, 1);
    let infra: number;
    if (num(pi.infrastructure)) infra = pi.infrastructure;
    else {
      const ppp = pops[j] > 0 ? gdps[j] / pops[j] : 1000;
      infra = 1.2 * Math.log(Math.max(1, ppp) / 300) + 2 * urban;
      est.push('infrastructure');
    }
    infra = clamp(infra, 1, 10);
    const pe: ProvinceEconomy = {
      name: pi.name ?? `Province ${i}`,
      areaKm2: num(pi.areaKm2) ? pi.areaKm2 : 0,
      gdp: gdps[j],
      gdp0: gdps[j],
      pop: pops[j],
      pop0: pops[j],
      urban,
      infra,
      infra0: infra,
      coastal: !!pi.coastal,
      warZone: false,
      warDamage: 0,
      projectInfra: 0,
      finished: {},
      kinds: kindRecord(infra),
      cond: kindRecord(1),
      buildings: {},
      ramps: [],
      growth: 0,
      growthTerms: [],
      estimated: est,
    };
    state.provinces[i].econ = pe;
  });
}

function setupCountry(
  state: GameState,
  id: string,
  d: EconomyScenarioInput,
  provs: number[],
  provInputs: (ProvinceScenarioInput | undefined)[],
): EconomyState | null {
  const est: string[] = [...(d.estimated ?? [])];
  let pop = d.population ?? null;
  if (!num(pop) || pop <= 0) {
    // Sum of provinces, if the data has them.
    const s = provs.reduce((a, i) => a + Math.max(0, provInputs[i]?.population ?? 0), 0);
    if (s <= 0) return null; // not simulated (design §3.3)
    pop = s;
    est.push('population');
  }
  let gdp = d.gdpUsd ?? null;
  if (!num(gdp) || gdp <= 0) {
    gdp = pop * E.missingGdpPlaceholderPerPerson;
    est.push('gdp');
  }
  const ig: IncomeGroup = incomeGroupFor(gdp / pop);
  setupProvinces(state, provs, provInputs, gdp, pop);
  const landlocked = !provs.some((i) => state.provinces[i].econ?.coastal);

  const g0 = pick(d.gdpGrowthPct, 1.5 + 4 * (1 - Math.min(1, gdp / pop / 50000)), 'gdpGrowth', est);
  const infl0 = clamp(pick(d.inflationPct, RULES.economy.inflation.cbGoal[ig], 'inflation', est), E.inflation.min, E.inflation.max);
  const u0 = clamp(pick(d.unemploymentPct, CA.defaultUnemploymentPct, 'unemployment', est), E.unemployment.min, E.unemployment.max);
  const popGrowth = pick(d.popGrowthPct, CA.defaultPopGrowthPct[ig], 'popGrowth', est);

  // ---- Revenue R₀ and its split (§3.3, §3.3.2) ----
  let R0: number;
  if (num(d.govRevenuePctGdp) && d.govRevenuePctGdp > 0) R0 = d.govRevenuePctGdp;
  else if (num(d.taxRevenuePctGdp) && d.taxRevenuePctGdp > 0) {
    R0 = d.taxRevenuePctGdp * 1.3;
    est.push('revenue');
  } else {
    R0 = E.revenueDefaultsPctGdp[ig];
    est.push('revenue');
  }
  let S0: number;
  if (num(d.govSpendingPctGdp) && d.govSpendingPctGdp > 0) S0 = d.govSpendingPctGdp;
  else {
    const deficit = num(d.govBalancePctGdp) ? clamp(-d.govBalancePctGdp, 0, 10) : 3;
    S0 = R0 + deficit;
    est.push('spending');
  }
  const D = E.revenueShareDefaults;
  const shareIncome = pick(d.taxIncomePctRevenue, D.incomeTaxes[ig], 'taxIncomeShare', est) / 100;
  const shareGoods = pick(d.taxGoodsPctRevenue, D.goodsServices[ig], 'taxGoodsShare', est) / 100;
  const shareTrade = pick(d.taxTradePctRevenue, D.trade[ig], 'taxTradeShare', est) / 100;
  const shareSocial = pick(d.socialContribPctRevenue, D.social[ig], 'socialShare', est) / 100;
  const personal = clamp(pick(d.personalIncomeTaxShare, E.personalShareOfIncomeTaxes[ig], 'personalIncomeTaxShare', est), 0, 1);
  const rents = pick(d.resourceRentsPctGdp, 0, 'resourceRents', est);
  // All in % GDP.
  let parts = {
    income: Math.max(0, shareIncome * personal * R0),
    corporate: Math.max(0, shareIncome * (1 - personal) * R0),
    vat: Math.max(0, shareGoods * R0),
    tariffs: Math.max(0, shareTrade * R0),
    social: Math.max(0, shareSocial * R0),
    resource: Math.max(0, E.resourceRentStateShare * rents),
  };
  const known = Object.values(parts).reduce((a, b) => a + b, 0);
  if (known > E.maxKnownRevenueShare * R0) {
    const f = (E.maxKnownRevenueShare * R0) / known;
    parts = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v * f])) as typeof parts;
  }
  let other = R0 - Object.values(parts).reduce((a, b) => a + b, 0);

  // ---- Taxes: calibrate k (§3.3.1) ----
  const taxes = {} as Record<TaxId, TaxState>;
  for (const t of TAX_IDS) {
    const r = E.taxes[t];
    let rate = d.taxRates?.[t];
    if (!num(rate)) {
      rate = r.defaultRate[ig];
      est.push(`tax_${t}`);
    }
    rate = clamp(rate, r.min, r.max);
    const startRev = parts[t];
    const lafferAt = (rate / 100) * (1 - rate / r.tMax);
    let k: number;
    if (rate <= 0 || lafferAt <= 0) {
      k = r.defaultK;
      other += startRev; // revenue with no rate to raise it counts as "other"
      parts[t] = 0;
    } else {
      k = startRev / 100 / lafferAt;
      const kMax = CA.kMax[t];
      if (k > kMax) {
        other += startRev - kMax * lafferAt * 100;
        parts[t] = kMax * lafferAt * 100;
        k = kMax;
      }
      if (k <= 0) k = r.defaultK * 0.1;
    }
    taxes[t] = { rate, rate0: rate, k, rateAtLastUpdate: rate };
  }
  other = Math.max(0, other);

  // ---- Debt and interest (§3.3.3) ----
  const B0 = Math.max(0, pick(d.govDebtPctGdp, CA.defaultDebtPctGdp[ig], 'debt', est));
  let i0: number;
  if (num(d.interestPctRevenue) && d.interestPctRevenue > 0 && B0 > 0) i0 = ((d.interestPctRevenue / 100) * R0 * 100) / B0;
  else {
    i0 = E.interestDefaultPct[ig];
    est.push('interestRate');
  }
  if (B0 > 0) {
    const maxInt = Math.min(E.interestMaxShareOfRevenue * R0, CA.maxInterestShareOfSpending * S0);
    if ((B0 * i0) / 100 > maxInt) i0 = (maxInt * 100) / B0;
  }
  i0 = Math.max(0.1, i0);
  const interestPct = (B0 * i0) / 100;

  // ---- Ministries: starting split (§3.9.2) ----
  const M = Math.max(0.5, S0 - interestPct);
  const real: Record<string, number> = {};
  const groupSplit = (ids: string[], total: number) => {
    let w = ids.map((l) => LINES.find((x) => x.id === l)!.defaults[ig]);
    if (landlocked && ids.includes('def_navy')) {
      const navy = ids.indexOf('def_navy');
      w[0] += w[navy];
      w[navy] = 0;
    }
    const s = w.reduce((a, b) => a + b, 0) || 1;
    w = w.map((x) => x / s);
    ids.forEach((l, j) => (real[l] = total * w[j]));
  };
  if (num(d.militarySpendPctGdp) && d.militarySpendPctGdp >= 0)
    groupSplit(['def_army', 'def_navy', 'def_air', 'def_procurement'], d.militarySpendPctGdp);
  if (num(d.healthSpendPctGdp) && d.healthSpendPctGdp >= 0)
    groupSplit(['health_hospitals', 'health_public', 'health_insurance'], d.healthSpendPctGdp);
  if (num(d.educationSpendPctGdp) && d.educationSpendPctGdp >= 0)
    groupSplit(['edu_schools', 'edu_universities', 'edu_vocational'], d.educationSpendPctGdp);
  if (num(d.rndSpendPctGdp) && d.rndSpendPctGdp >= 0) groupSplit(['sci_research', 'sci_tech', 'sci_space'], 0.3 * d.rndSpendPctGdp);
  if (num(d.fuelSubsidyPctGdp) && d.fuelSubsidyPctGdp >= 0) real.en_fuel_subsidy = d.fuelSubsidyPctGdp;
  for (const [l, v] of Object.entries(d.lineSharesPctGdp ?? {})) if (num(v) && v >= 0 && LINES.some((x) => x.id === l)) real[l] = v;
  let realSum = Object.values(real).reduce((a, b) => a + b, 0);
  const maxReal = (1 - LINE_RULES.minLeftForOtherLines) * M; // safety rule: some money left for the other lines
  if (realSum > maxReal) {
    const f = maxReal / realSum;
    for (const k of Object.keys(real)) real[k] *= f;
    realSum = maxReal;
  }
  const unknown = LINES.filter((l) => !(l.id in real));
  const unknownW = unknown.reduce((a, l) => a + (landlocked && l.id === 'def_navy' ? 0 : l.defaults[ig]), 0) || 1;
  const left = M - realSum;
  const lines: Record<string, LineState> = {};
  let fuelBill = 3.2;
  for (const l of LINES) {
    const isReal = l.id in real;
    let share0 = isReal ? real[l.id] : ((landlocked && l.id === 'def_navy' ? 0 : l.defaults[ig]) / unknownW) * left;
    share0 = Math.max(0, share0);
    let setting = share0;
    if (l.kind === 'entitlement') {
      if (l.id === 'en_fuel_subsidy') {
        fuelBill = Math.max(3.2, 2 * share0);
        setting = share0 / fuelBill;
      } else setting = 1;
    }
    lines[l.id] = {
      id: l.id,
      ministry: l.ministry,
      kind: l.kind,
      share0,
      share: share0,
      setting,
      setting0: setting,
      ref: setting,
      estimated: !isReal,
      money: 0,
      projectPay: 0,
      beyond: 0,
      general: 0,
    };
  }

  // ---- Indicators (§3.9.3) ----
  const ppp = gdp / pop;
  const ps = pick(d.politicalStability, 0, 'politicalStability', est);
  const ge = pick(d.govEffectiveness, 0, 'govEffectiveness', est);
  const cc = pick(d.controlOfCorruption, 0, 'controlOfCorruption', est);
  const provGdp = provs.reduce((a, i) => a + state.provinces[i].econ!.gdp, 0) || 1;
  const infraAvg = provs.reduce((a, i) => a + state.provinces[i].econ!.infra * state.provinces[i].econ!.gdp, 0) / provGdp;
  const starts: Record<IndicatorId, number> = {
    health: num(d.lifeExpectancy) ? clamp((d.lifeExpectancy - 45) * 2.5, 5, 95) : 50,
    education: clamp(20 + 15 * Math.log(ppp / 1000), 10, 90),
    infrastructure: 10 * infraAvg,
    energy_security: clamp(35 + 35 * Math.min(1, ppp / 30000) + (rents >= 5 ? 10 : 0), 10, 90),
    food_security: num(d.povertyPct) ? clamp(90 - d.povertyPct, 20, 95) : { high: 90, upper_middle: 80, lower_middle: 65, low: 50 }[ig],
    public_order: clamp(50 + 20 * ps, 5, 95),
    clean_government: clamp(50 + 20 * cc, 5, 95),
    military_readiness: 50,
    diplomacy: 50,
  };
  const indicators = {} as Record<IndicatorId, IndicatorState>;
  for (const k of INDICATOR_IDS)
    indicators[k] = { value: starts[k], start: starts[k], x: 0, x0: 1, target: starts[k], bonus: 0, terms: [] };
  const geIndex = clamp(50 + 20 * ge, 0, 100);
  const efficiency0 = clamp(0.5 + (0.25 * (starts.clean_government + geIndex)) / 100, 0.5, 1);

  // ---- Population structure (§3.3.7, §3.4.1) ----
  const old = num(d.age65PlusPct) ? d.age65PlusPct / 100 : (est.push('age65'), E.ageing.oldShareDefault[ig]);
  const adultShare = num(d.age0to14Pct) ? clamp(1 - d.age0to14Pct / 100, 0.4, 0.95) : RULES.groupSizes.adultShareDefault[ig];
  const farmShare = num(d.agricultureEmploymentPct) ? clamp(d.agricultureEmploymentPct / 100, 0, 0.95) : RULES.groupSizes.farmJobsShareDefault[ig];
  const urban = num(d.urbanPct) ? d.urbanPct / 100 : provs.reduce((a, i) => a + state.provinces[i].econ!.urban * state.provinces[i].econ!.pop, 0) / pop;

  const trendStart = clamp(g0, E.growth.trendStartMin, E.growth.trendStartMax);
  const R = (p: number) => (p / 100) * gdp; // % GDP -> US$ per year

  const econ: EconomyState = {
    name: d.name ?? id,
    incomeGroup: ig,
    estimated: est,
    provinces: [...provs],
    landlocked,
    capitalProvince: null,
    gdp,
    gdp0: gdp,
    gdpYearStart: gdp,
    lastYearGrowth: null,
    pop,
    pop0: pop,
    popGrowth,
    urban,
    old,
    old0: old,
    oldRise: E.ageing.oldShareRisePtsPerYear[ig] / 100,
    adultShare,
    farmShare,
    armedForces: num(d.armedForces) ? d.armedForces : null,
    taxes,
    rev0: { tariffs: R(parts.tariffs), social: R(parts.social), resource: R(parts.resource), other: R(other) },
    revenue: { income: 0, corporate: 0, vat: 0, tariffs: 0, social: 0, resource: 0, other: 0, total: 0 },
    collection: 1,
    lines,
    fuelBill,
    pumpIndex: 1 - lines.en_fuel_subsidy.setting,
    spending: { lines: 0, beyond: 0, interest: 0, total: 0, byMinistry: {} },
    debt: (B0 / 100) * gdp,
    debtRatio: B0,
    debtRatio0: B0,
    interestRate: i0,
    interestRate0: i0,
    interestRateNew: i0,
    deficit: 0,
    deficitPct: S0 - R0,
    deficitPct0: S0 - R0,
    deficitHistory: Array(12).fill(S0 - R0),
    lastDebt: { start: 0, afterInflation: 0, deficit: 0, end: 0 },
    growth: {
      trend: trendStart,
      cycle: 0,
      demand: 0,
      corp: 0,
      services: 0,
      stability: 0,
      war: 0,
      g: trendStart,
      actual: trendStart,
      start: trendStart,
      // Start-of-game breakdown, so the first monthly report compares like with like.
      terms: [{ key: 'trend', label: 'Trend', value: trendStart }],
    },
    inflation: {
      value: infl0,
      start: infl0,
      core: infl0,
      shock: 0,
      shockVat: 0,
      shockFuel: 0,
      anchor: infl0,
      goal: E.inflation.cbGoal[ig],
      terms: [{ key: 'core', label: 'Core inflation', value: infl0 }],
    },
    unemployment: { value: u0, start: u0, natural: u0, terms: [{ key: 'natural', label: 'Natural rate', value: u0 }] },
    indicators,
    research: { points: 0, perMonth: 0 },
    efficiency: efficiency0,
    efficiency0,
    govEffectivenessIndex: geIndex,
    intelX0: 1,
    intelX: 1,
    vocX0: 1,
    vocX: 1,
    zonesUnemployment: 0,
    wars: [],
    autopilotTarget: Math.max(E.autopilot.deficitTarget, S0 - R0),
  };
  return econ;
}

/** War effects present at the start: g_war is inside the starting growth (§3.3.4, §3.11). */
function applyWarStart(econ: EconomyState): void {
  const w = warGrowth(econ);
  econ.growth.war = w;
  econ.growth.trend = econ.growth.start - w;
  econ.growth.g = econ.growth.start;
  econ.inflation.goal = RULES.economy.inflation.cbGoal[econ.incomeGroup] + (warOnOwnSoil(econ) ? E.war.inflationGoalExtra : 0);
}

export function warGrowth(econ: EconomyState): number {
  let s = 0;
  for (const w of econ.wars) s += E.war[w.kind];
  return Math.max(E.war.maxTotal, s);
}

export function warOnOwnSoil(econ: EconomyState): boolean {
  return econ.wars.some((w) => w.kind === 'own_soil' || w.kind === 'civil');
}
