// UI helpers that sit between the panels and the simulation. No DOM here, so they can be tested.
// Every player action becomes an order in the sim's queue (applied at the start of the next day);
// the panels show the "pending" value (the last queued order) until it is applied.

import {
  GROUP_IDS,
  GROUP_RULES,
  INDICATOR_BY_ID,
  INDICATOR_NAMES,
  LINE_BY_ID,
  PROJECTS,
  previewBuilding,
  previewText,
  RULES,
  TAX_IDS,
  canStartProject,
  projectCost,
  queueOrder,
  taxRevenueYear,
  type GameState,
  type GroupId,
  type IndicatorId,
  type Order,
  type TaxId,
} from '../sim';
import { clamp, smoothLn } from '../sim/util';
import { lineMaxShare } from '../sim/orders';

/** Orders that set the same thing replace each other, so dragging a slider does not pile up orders. */
function orderKey(o: Order): string | null {
  switch (o.kind) {
    case 'set_tax':
      return `tax:${o.country}:${o.tax}`;
    case 'set_line':
    case 'set_entitlement':
      return `line:${o.country}:${o.line}`;
    case 'set_autopilot':
      return `auto:${o.country}`;
    case 'set_law':
      return `law:${o.country}:${o.law}`;
    case 'choose_event_option':
      return `event:${o.country}:${o.uid}`;
    case 'choose_desk_option':
      return `desk:${o.country}:${o.uid}`;
    default:
      return null;
  }
}

/** Queues an order (replacing a waiting order for the same setting). */
export function sendOrder(state: GameState, order: Order): void {
  const key = orderKey(order);
  if (key) state.orders = state.orders.filter((o) => orderKey(o) !== key);
  else if (order.kind === 'start_project' && isStartQueued(state, order.country, order.type, order.province)) return;
  queueOrder(state, order);
}

export function isStartQueued(state: GameState, country: string, type: string, province: number): boolean {
  return state.orders.some((o) => o.kind === 'start_project' && o.country === country && o.type === type && o.province === province);
}

export function isCancelQueued(state: GameState, country: string, projectId: number): boolean {
  return state.orders.some((o) => o.kind === 'cancel_project' && o.country === country && o.projectId === projectId);
}

// ---------------------------------------------------------------- pending values

/** Autopilot on/off for this country, including a waiting order. */
export function pendingAutopilot(state: GameState, country: string): boolean {
  for (let i = state.orders.length - 1; i >= 0; i--) {
    const o = state.orders[i];
    if (o.kind === 'set_autopilot' && o.country === country) return o.on;
  }
  return state.countries[country].autopilot;
}

export function pendingTax(state: GameState, country: string, tax: TaxId): number {
  for (let i = state.orders.length - 1; i >= 0; i--) {
    const o = state.orders[i];
    if (o.kind === 'set_tax' && o.country === country && o.tax === tax) {
      const r = RULES.economy.taxes[tax];
      return clamp(o.rate, r.min, r.max);
    }
  }
  return state.countries[country].econ!.taxes[tax].rate;
}

/** Discretionary: share % GDP. Entitlement: the policy setting. */
export function pendingLine(state: GameState, country: string, line: string): number {
  const l = state.countries[country].econ!.lines[line];
  for (let i = state.orders.length - 1; i >= 0; i--) {
    const o = state.orders[i];
    if (o.kind === 'set_line' && o.country === country && o.line === line) return clamp(o.share, 0, lineMaxShare(l.share0));
    if (o.kind === 'set_entitlement' && o.country === country && o.line === line) {
      const s = LINE_BY_ID[line].setting!;
      return clamp(o.setting, s.min, s.max);
    }
  }
  return l.kind === 'discretionary' ? l.share : l.setting;
}

/** Slider range for a line (share % GDP, or the policy setting). */
export function lineRange(state: GameState, country: string, line: string): { min: number; max: number } {
  const l = state.countries[country].econ!.lines[line];
  if (l.kind === 'discretionary') return { min: 0, max: lineMaxShare(l.share0) };
  const s = LINE_BY_ID[line].setting!;
  return { min: s.min, max: s.max };
}

/** Cost of a line in % GDP with the pending setting (entitlement cost scales with the setting). */
export function pendingLineShare(state: GameState, country: string, line: string): number {
  const l = state.countries[country].econ!.lines[line];
  const v = pendingLine(state, country, line);
  if (l.kind === 'discretionary') return v;
  return l.setting > 0 ? (l.share * v) / l.setting : l.share;
}

// ---------------------------------------------------------------- live totals

export interface BudgetPreview {
  /** Monthly, US$. */
  revenue: number;
  lines: number;
  interest: number;
  /** Projects paid beyond their line last month (borrowed). */
  beyond: number;
  spending: number;
  deficit: number;
  deficitPct: number;
  /** Debt ratio in 12 months if nothing changes (simple forecast). */
  debtIn12: number;
  interestShareOfRevenue: number;
}

export function budgetPreview(state: GameState, country: string): BudgetPreview {
  const e = state.countries[country].econ!;
  let revenue = e.revenue.total - e.revenue.income - e.revenue.corporate - e.revenue.vat;
  for (const t of TAX_IDS) revenue += taxRevenueYear(e, t, pendingTax(state, country, t)) / 12;
  let linesPct = 0;
  for (const id of Object.keys(e.lines)) linesPct += pendingLineShare(state, country, id);
  const lines = (linesPct / 100) * (e.gdp / 12);
  const interest = (e.debt * e.interestRate) / 100 / 12;
  const beyond = e.spending.beyond;
  const spending = lines + interest + beyond;
  const deficit = spending - revenue;
  const deficitPct = (deficit * 12 * 100) / e.gdp;
  // Nominal GDP grows with real growth plus inflation; the deficit adds to the debt.
  const nominal = (1 + e.growth.actual / 100) * (1 + e.inflation.value / 100);
  const debtIn12 = ((e.debt + deficit * 12) / (e.gdp * nominal)) * 100;
  return {
    revenue,
    lines,
    interest,
    beyond,
    spending,
    deficit,
    deficitPct,
    debtIn12,
    interestShareOfRevenue: revenue > 0 ? interest / revenue : 0,
  };
}

// ---------------------------------------------------------------- projected effect of a line

export interface LineEffect {
  /** Indicator target changes (points), biggest first. */
  indicators: { id: IndicatorId; name: string; delta: number }[];
  /** Approval changes by group (points, rough, before the per-group cap), biggest first. */
  groups: { id: GroupId; name: string; delta: number }[];
}

/** Rough projected effect of moving a line from its current value to the pending value (design §3.9.4). */
export function lineEffect(state: GameState, country: string, line: string): LineEffect {
  const e = state.countries[country].econ!;
  const l = e.lines[line];
  const def = LINE_BY_ID[line];
  const newShare = pendingLineShare(state, country, line);
  const dShare = newShare - l.share;
  const indicators: LineEffect['indicators'] = [];
  for (const [k, w] of Object.entries(def.feeds)) {
    const rule = INDICATOR_BY_ID[k as IndicatorId];
    if (!rule || !w) continue;
    const ind = e.indicators[k as IndicatorId];
    const dx = (e.efficiency * w * (dShare / 100) * e.gdp) / Math.max(1, e.pop);
    const x1 = Math.max(0, ind.x + dx);
    const delta = rule.c * (smoothLn(x1, ind.x0) - smoothLn(ind.x, ind.x0));
    if (Math.abs(delta) >= 0.05) indicators.push({ id: k as IndicatorId, name: INDICATOR_NAMES[k as IndicatorId], delta });
  }
  indicators.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const A = RULES.approvalRules;
  const CA = RULES.coderAdditions;
  let sm = 0.05 * l.setting0;
  if (sm <= 0) sm = 0.05 * (line === 'en_fuel_subsidy' ? CA.zeroStartSmoothing.fuelShare : CA.zeroStartSmoothing.discretionaryPctGdp);
  const cOf = (setting: number) => clamp(Math.log((setting + sm) / (l.ref + sm)), A.budgetLineChangeMin, A.budgetLineChangeMax);
  const newSetting = pendingLine(state, country, line);
  const dc = cOf(newSetting) - cOf(l.setting);
  const groups: LineEffect['groups'] = [];
  for (const g of GROUP_IDS) {
    const like = def.likes[g];
    if (!like) continue;
    let v = A.budgetLineUnit * like * dc;
    if (v > 0) v *= A.goodNewsFactor;
    if (Math.abs(v) >= 0.05) groups.push({ id: g, name: GROUP_RULES[g].name, delta: v });
  }
  groups.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return { indicators, groups };
}

// ---------------------------------------------------------------- projects

export interface ProjectOption {
  type: string;
  name: string;
  category: string;
  cost: number;
  buildMonths: number;
  upkeepPerYear: number;
  /** null = can start; otherwise the reason it cannot. */
  blocked: string | null;
  queued: boolean;
  /** Rework 3a: the level this build makes, and the short and full preview (design v0.3 §2.5). */
  level: number;
  summary: string;
  previewText: string;
}

export function projectOptions(state: GameState, country: string, province: number): ProjectOption[] {
  const out: ProjectOption[] = [];
  for (const def of PROJECTS) {
    const r = def.requirements;
    // Country-only projects (e.g. Nusantara) are hidden for everyone else.
    if (r.countries && !r.countries.includes(country)) continue;
    const blocked = canStartProject(state, country, def.id, province);
    const cost = state.provinces[province]?.econ ? projectCost(state, country, def.id, province) : 0;
    const pv = previewBuilding(state, country, def.id, province);
    const short = pv ? pv.effects.filter((e) => !e.later && e.label !== 'Upkeep').slice(0, 3).map((e) => `${e.label} ${e.text.split(' (')[0].replace(/, arriving.*$/, '')}`) : [];
    out.push({
      type: def.id,
      name: pv?.title ?? def.name,
      level: pv?.level ?? 1,
      summary: short.join(' · '),
      previewText: pv ? previewText(pv) : '',
      category: def.category,
      cost,
      buildMonths: def.buildMonths,
      upkeepPerYear: (def.upkeepPctPerYear / 100) * cost,
      blocked,
      queued: isStartQueued(state, country, def.id, province),
    });
  }
  return out;
}

export function orderStartProject(state: GameState, country: string, type: string, province: number): string | null {
  const why = canStartProject(state, country, type, province);
  if (why) return why;
  sendOrder(state, { kind: 'start_project', country, type, province });
  return null;
}

export function orderCancelProject(state: GameState, country: string, projectId: number): void {
  if (!isCancelQueued(state, country, projectId)) sendOrder(state, { kind: 'cancel_project', country, projectId });
}
