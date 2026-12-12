// Revenue, budget lines, project payments, interest and spending for one month (design §3.3.1–§3.3.3,
// §3.9, §3.10.4). computeBudget() only computes; the monthly step books the results.

import { LINE_BY_ID, PROJECT_BY_ID, RULES, TAX_IDS, type IndicatorId, type TaxId } from '../defs';
import type { GameState } from '../state';
import type { EconomyState, ProjectSim } from './types';
import { resourceRevenueYear } from '../resources';

const E = RULES.economy;

/** Yearly revenue (US$) of one tax at a given rate, with the current base and collection. */
export function taxRevenueYear(econ: EconomyState, tax: TaxId, rate: number): number {
  const t = econ.taxes[tax];
  const tMax = E.taxes[tax].tMax;
  const laffer = (rate / 100) * (1 - rate / tMax);
  let base = 1;
  if (tax === 'income') base = (100 - econ.unemployment.value) / (100 - econ.unemployment.start);
  return t.k * econ.gdp * laffer * base * econ.collection;
}

/** What each project pays this month (build instalment + upkeep), US$. */
export function projectPayment(p: ProjectSim): { build: number; upkeep: number } {
  if (p.status === 'cancelled') return { build: 0, upkeep: 0 };
  const build = Math.max(0, Math.min(p.monthlyPay, p.totalCost - p.paid));
  const upkeep = p.status === 'open' ? p.upkeepPerYear / 12 : 0;
  return { build, upkeep };
}

/** Cost of an entitlement line in % GDP (§3.9.5). */
export function entitlementShare(state: GameState, econ: EconomyState, id: string): number {
  const l = econ.lines[id];
  if (id === 'en_fuel_subsidy') return econ.fuelBill * l.setting * (state.world.oil / state.world.oil0);
  if (id === 'soc_pensions') return l.share0 * l.setting * (econ.old / econ.old0) * (1 + (econ.lawPensionPct ?? 0) / 100);
  if (id === 'soc_unemployment') return l.share0 * l.setting * (econ.unemployment.value / econ.unemployment.start);
  return l.share;
}

export function computeBudget(state: GameState, countryId: string, econ: EconomyState): void {
  const Y = econ.gdp;
  const m = Y / 12;

  // Revenue (§3.3.1, §3.3.2).
  const r = econ.revenue;
  for (const t of TAX_IDS) r[t] = taxRevenueYear(econ, t, econ.taxes[t].rate) / 12;
  const gdpRatio = Y / econ.gdp0;
  const jobs = (100 - econ.unemployment.value) / (100 - econ.unemployment.start);
  r.tariffs = (econ.rev0.tariffs * gdpRatio * (econ.diplo?.tariffFactor ?? 1) * (econ.navair?.tariffFactor ?? 1) + (econ.res?.duties ?? 0)) / 12;
  r.social = (econ.rev0.social * gdpRatio * jobs) / 12;
  // Stage 6 step 3: real volumes sold and each resource's price; before that (or with no extractive output) the oil price only.
  r.resource = ((resourceRevenueYear(state, countryId) ?? econ.rev0.resource * (0.4 + (0.6 * state.world.oil) / state.world.oil0)) + (econ.res?.chainTax ?? 0)) / 12;
  r.other = (econ.rev0.other * gdpRatio) / 12;
  // Stage 4: occupied provinces pay little tax (relative to the start, so the start stays neutral).
  const mt = econ.mil;
  if (mt) {
    const keep = 1 - mt.taxLost;
    r.income *= keep;
    r.corporate *= keep;
    r.vat *= keep;
    r.social *= keep;
    r.other += mt.taxGain;
  }
  r.total = r.income + r.corporate + r.vat + r.tariffs + r.social + r.resource + r.other;

  // Lines.
  for (const l of Object.values(econ.lines)) {
    if (l.kind === 'entitlement') l.share = entitlementShare(state, econ, l.id);
    l.money = (l.share / 100) * m;
    l.projectPay = 0;
  }
  for (const p of state.projects) {
    if (p.country !== countryId || p.status === 'cancelled') continue;
    const pay = projectPayment(p);
    const line = econ.lines[PROJECT_BY_ID[p.type].paidFrom];
    if (line) line.projectPay += pay.build + pay.upkeep;
  }
  if (econ.mil?.pay) econ.lines.def_procurement.projectPay += econ.mil.pay;
  const s = econ.spending;
  s.lines = 0;
  s.beyond = 0;
  s.byMinistry = {};
  for (const l of Object.values(econ.lines)) {
    l.general = Math.max(0, l.money - l.projectPay);
    l.beyond = Math.max(0, l.projectPay - l.money);
    s.lines += l.money;
    s.beyond += l.beyond;
    s.byMinistry[l.ministry] = (s.byMinistry[l.ministry] ?? 0) + l.money + l.beyond;
  }
  s.interest = (econ.debt * econ.interestRate) / 100 / 12;
  s.byMinistry.debt_interest = s.interest;
  s.total = s.lines + s.beyond + s.interest;
}

/**
 * Effective spending (US$ per person per year, §3.9.3) for an indicator, or for the special feeds:
 * 'research', 'intel' (intelligence, stability of non-democracies) and 'vocational' (natural unemployment).
 */
export function effectiveSpending(econ: EconomyState, k: IndicatorId | 'research' | 'intel' | 'vocational'): number {
  let sum = 0;
  if (k === 'intel') sum = econ.lines.int_intel.general;
  else if (k === 'vocational') sum = econ.lines.edu_vocational.general;
  else
    for (const l of Object.values(econ.lines)) {
      const w = LINE_BY_ID[l.id].feeds[k];
      if (w) sum += w * l.general;
    }
  return (econ.efficiency * sum * 12) / Math.max(1, econ.pop);
}
