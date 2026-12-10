// Monthly report (design §3.13): key numbers, the biggest changes and why, projects and warnings.
// Pure functions: a snapshot of the player's numbers (with their "why" terms) is taken each month,
// and the report compares the new month with the last snapshot.

import { GROUP_IDS, GROUP_RULES, PROJECT_BY_ID, INFRA_KINDS, BUILDING_RULES, type GameState, type Term } from '../sim';

interface Metric {
  key: string;
  label: string;
  value: number;
  /** Normal monthly change (design §3.13 scores changes by this). */
  unit: number;
  /** 'pts' for percentages / scores, '' for plain. */
  suffix: string;
  terms: Term[];
  /** Label for the part of the change the shown terms do not explain. */
  rest?: string;
}

export interface Snapshot {
  day: number;
  metrics: Metric[];
  revenue: number;
  spending: number;
  /** Desk totals at the snapshot (rework item 2b): the report shows what happened since. */
  deskDecided?: number;
  deskDefaulted?: number;
}

/** Group approval and stability move a part of the way to their target each month, so their terms
 * (which describe the target) do not cover the whole change: the rest is earlier changes catching up. */
const SINKING_IN = 'earlier changes sinking in';

export function takeSnapshot(state: GameState, country: string): Snapshot {
  const c = state.countries[country];
  const e = c.econ!;
  const p = c.pol!;
  const metrics: Metric[] = [
    p.democracy
      ? {
          key: 'approval',
          label: 'Approval',
          value: p.approval,
          unit: 1,
          suffix: '',
          // National approval = the weighted group approvals (built here so month 1 has a breakdown too).
          terms: GROUP_IDS.map((g) => ({ key: g, label: GROUP_RULES[g].name, value: p.groups[g].weight * p.groups[g].approval })),
          rest: 'other groups',
        }
      : { key: 'stability', label: 'Stability', value: p.stability, unit: 1, suffix: '', terms: p.stabilityTerms, rest: SINKING_IN },
    ...GROUP_IDS.map((g) => ({
      key: `group_${g}`,
      label: `${GROUP_RULES[g].name} approval`,
      value: p.groups[g].approval,
      unit: 2,
      suffix: '',
      terms: p.groups[g].terms,
      rest: SINKING_IN,
    })),
    { key: 'growth', label: 'Growth', value: e.growth.actual, unit: 0.3, suffix: ' pts', terms: e.growth.terms },
    { key: 'inflation', label: 'Inflation', value: e.inflation.value, unit: 0.3, suffix: ' pts', terms: e.inflation.terms },
    { key: 'unemployment', label: 'Unemployment', value: e.unemployment.value, unit: 0.1, suffix: ' pts', terms: e.unemployment.terms },
    { key: 'deficit', label: 'Deficit', value: e.deficitPct, unit: 0.5, suffix: ' pts', terms: [] },
    { key: 'debt', label: 'Debt', value: e.debtRatio, unit: 0.5, suffix: ' pts', terms: [] },
  ];
  return {
    day: state.day,
    metrics: metrics.map((m) => ({ ...m, terms: m.terms.map((t) => ({ ...t })) })),
    revenue: e.revenue.total,
    spending: e.spending.total,
    deskDecided: state.desk?.stats.decided ?? 0,
    deskDefaulted: state.desk?.stats.defaulted ?? 0,
  };
}

export interface ReportChange {
  label: string;
  delta: number;
  suffix: string;
  why: { label: string; delta: number }[];
}

export interface KeyNumber {
  label: string;
  value: string;
  month: number | null;
  year: number | null;
  /** Unit for the changes ('%', ' pts', or '' ). */
  unit: string;
  /** true when a rise is good news (colours the change). */
  upIsGood: boolean | null;
}

export interface MonthlyReport {
  mainLabel: string;
  main: number;
  mainDelta: number;
  groups: { name: string; value: number; delta: number }[];
  keys: KeyNumber[];
  changes: ReportChange[];
  /** Buildings (design v0.3 §1.4): started / finished / cancelled this month, then those under construction. */
  projects: string[];
  /** Rework item 2b: Desk decisions since the last report (yours and the ones that defaulted). */
  desk: { decided: number; defaulted: number; waiting: number; lines: { text: string; auto: boolean }[] };
  /** Rework item 2b: Factions (for now the approval groups): biggest moves and open group demands. */
  factions: string[];
  warnings: string[];
}

function termDiff(now: Term[], before: Term[]): { label: string; delta: number }[] {
  const map = new Map<string, { label: string; delta: number }>();
  for (const t of now) map.set(t.key, { label: t.label, delta: t.value });
  for (const t of before) {
    const m = map.get(t.key);
    if (m) m.delta -= t.value;
    else map.set(t.key, { label: t.label, delta: -t.value });
  }
  return [...map.values()].filter((d) => Math.abs(d.delta) >= 0.05).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

/** Value n months ago from the history (null when not recorded yet). */
function ago(arr: number[], n: number): number | null {
  const i = arr.length - 1 - n;
  return i >= 0 ? arr[i] : null;
}

export function buildReport(state: GameState, country: string, prev: Snapshot): MonthlyReport {
  const c = state.countries[country];
  const e = c.econ!;
  const p = c.pol!;
  const h = c.history!;
  const now = takeSnapshot(state, country);
  const prevByKey = new Map(prev.metrics.map((m) => [m.key, m]));

  const changes: (ReportChange & { score: number })[] = [];
  for (const m of now.metrics) {
    const b = prevByKey.get(m.key);
    if (!b) continue;
    const delta = m.value - b.value;
    const score = Math.abs(delta) / m.unit;
    if (score < 1) continue;
    let why = termDiff(m.terms, b.terms).slice(0, 2);
    // The shown terms must add up to the change: whatever is left (smaller terms, slow adjustment
    // towards the target, limits) goes in an "other" line.
    const rest = delta - why.reduce((a, w) => a + w.delta, 0);
    if (Math.abs(rest) >= 0.05) why.push({ label: m.rest ?? 'other', delta: rest });
    if (m.key === 'deficit') {
      const dr = ((now.revenue - prev.revenue) * 1200) / e.gdp;
      const ds = ((now.spending - prev.spending) * 1200) / e.gdp;
      why = [
        { label: 'spending', delta: ds },
        { label: 'revenue', delta: -dr },
      ].filter((x) => Math.abs(x.delta) >= 0.05);
      const rest = delta - why.reduce((a, w) => a + w.delta, 0);
      if (Math.abs(rest) >= 0.05) why.push({ label: 'GDP growth and other', delta: rest });
    }
    changes.push({ label: m.label, delta, suffix: m.suffix, why, score });
  }
  changes.sort((a, b) => b.score - a.score);

  const pct = (v: number) => `${v.toFixed(1)}%`;
  const delta = (arr: number[], n: number) => {
    const v = ago(arr, n);
    return v === null ? null : arr[arr.length - 1] - v;
  };
  const gdpChange = (n: number) => {
    const v = ago(h.gdp, n);
    return v === null || v === 0 ? null : (h.gdp[h.gdp.length - 1] / v - 1) * 100;
  };
  const keys: KeyNumber[] = [
    { label: 'GDP', value: money(e.gdp), month: gdpChange(1), year: gdpChange(12), unit: '%', upIsGood: true },
    { label: 'Growth (annual rate)', value: pct(e.growth.actual), month: delta(h.growth, 1), year: delta(h.growth, 12), unit: ' pts', upIsGood: true },
    { label: 'Inflation', value: pct(e.inflation.value), month: delta(h.inflation, 1), year: delta(h.inflation, 12), unit: ' pts', upIsGood: false },
    { label: 'Unemployment', value: pct(e.unemployment.value), month: delta(h.unemployment, 1), year: delta(h.unemployment, 12), unit: ' pts', upIsGood: false },
    { label: 'Deficit (% GDP)', value: pct(e.deficitPct), month: delta(h.deficit, 1), year: delta(h.deficit, 12), unit: ' pts', upIsGood: false },
    { label: 'Debt (% GDP)', value: pct(e.debtRatio), month: delta(h.debt, 1), year: delta(h.debt, 12), unit: ' pts', upIsGood: false },
    { label: 'Revenue this month', value: money(e.revenue.total), month: null, year: null, unit: '', upIsGood: null },
    { label: 'Spending this month', value: money(e.spending.total), month: null, year: null, unit: '', upIsGood: null },
    {
      label: 'Oil price',
      value: `$${state.world.oil.toFixed(0)} / barrel`,
      month: state.world.oil - state.world.oilPrev,
      year: null,
      unit: '$',
      upIsGood: null,
    },
  ];

  const projects: string[] = [];
  for (const ev of state.events) {
    if (ev.country !== country || ev.day <= prev.day) continue;
    if (ev.kind === 'project_started' || ev.kind === 'project_opened' || ev.kind === 'project_cancelled' || ev.kind === 'capital_moved' || ev.kind === 'order_rejected')
      projects.push(ev.text);
  }
  const building = state.projects.filter((x) => x.country === country && x.status === 'building');
  for (const x of building.slice(0, 4))
    projects.push(`${PROJECT_BY_ID[x.type].name}, ${state.provinces[x.province].econ?.name ?? ''}: ${Math.round(x.progress * 100)}% built`);
  if (building.length > 4) projects.push(`…and ${building.length - 4} more under construction`);
  if (e.spending.beyond > 0) projects.push(`Projects beyond budget this month: ${money(e.spending.beyond)} borrowed`);
  // Rework 3c (design v0.3 §1.4): under-maintained kinds (funding below 100%) and worn provinces (below 60%).
  for (const k of INFRA_KINDS) {
    const m = e.maint?.[k];
    if (!m) continue;
    let worst = 1;
    let where = '';
    let worn = 0;
    for (const i of e.provinces) {
      const c = state.provinces[i].econ?.cond?.[k] ?? 1;
      if (c < BUILDING_RULES.maintenance.warnBelow) worn += 1;
      if (c < worst) {
        worst = c;
        where = state.provinces[i].econ?.name ?? '';
      }
    }
    if (m.f >= 0.999) {
      if (worn) projects.push(`Recovering: ${BUILDING_RULES.kindNames[k].toLowerCase()} fully funded, ${worn} province${worn > 1 ? 's' : ''} still below 60% (worst ${where} ${Math.round(worst * 100)}%, +2% a month)`);
      continue;
    }
    projects.push(`Under-maintained: ${BUILDING_RULES.kindNames[k].toLowerCase()} funded ${Math.round(m.f * 100)}% (worst ${where} ${Math.round(worst * 100)}%${worn ? `, ${worn} province${worn > 1 ? 's' : ''} below 60%` : ''})`);
  }

  // Desk (design v0.3 §1.4): decisions since the last report, from the running totals (a choice made on
  // the 1st is logged with that day, so days alone cannot tell which report it belongs to).
  const st = state.desk?.stats;
  const decided = Math.max(0, (st?.decided ?? 0) - (prev.deskDecided ?? st?.decided ?? 0));
  const defaulted = Math.max(0, (st?.defaulted ?? 0) - (prev.deskDefaulted ?? st?.defaulted ?? 0));
  const recent = decided + defaulted > 0 ? (state.desk?.log ?? []).slice(-(decided + defaulted)) : [];
  const desk = {
    decided,
    defaulted,
    waiting: state.player === country ? (state.desk?.cards.length ?? 0) : 0,
    lines: recent.slice(-5).map((l) => ({ text: `${l.title}: ${l.choice}`, auto: l.auto })),
  };

  // Factions: until item 6 adds real factions, these are the approval groups. Biggest moves first,
  // then the group demands waiting on the Desk.
  const factions: string[] = [];
  const moves = GROUP_IDS.map((g) => ({ g, d: p.groups[g].approval - (prevByKey.get(`group_${g}`)?.value ?? p.groups[g].approval) }))
    .filter((x) => Math.abs(x.d) >= 0.5)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  for (const { g, d } of moves.slice(0, 3)) {
    const why = termDiff(p.groups[g].terms, prevByKey.get(`group_${g}`)?.terms ?? []).filter((t) => Math.abs(t.delta) >= 0.3)[0];
    factions.push(`${GROUP_RULES[g].name}: ${p.groups[g].approval.toFixed(0)} (${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)})${why ? `, mainly ${why.label}` : ''}`);
  }
  if (state.player === country)
    for (const c of state.desk?.cards ?? []) if (c.source === 'faction') factions.push(`Demand waiting on your Desk: ${c.title} (${Math.max(0, c.deadline - state.day)} days left)`);

  const warnings: string[] = [];
  const main = p.democracy ? p.approval : p.stability;
  if (e.deficitPct > 6) warnings.push(`Deficit is ${pct(e.deficitPct)} of GDP (above 6%)`);
  const d12 = ago(h.debt, 12);
  if (d12 !== null && e.debtRatio - d12 > 5) warnings.push(`Debt rose ${(e.debtRatio - d12).toFixed(1)} pts in 12 months`);
  if (e.inflation.value > 10 || e.inflation.value > e.inflation.start + 5) warnings.push(`Inflation is high: ${pct(e.inflation.value)}`);
  if (main < 35) warnings.push(`${p.democracy ? 'Approval' : 'Stability'} is below 35`);
  for (const g of GROUP_IDS) if (p.groups[g].approval < 30) warnings.push(`${GROUP_RULES[g].name} are angry (${p.groups[g].approval.toFixed(0)})`);
  if (e.revenue.total > 0 && e.spending.interest / e.revenue.total > 0.25) warnings.push('Interest is eating your budget (above 25% of revenue)');
  if (p.democracy && p.stability < 30) warnings.push(`Stability is below 30 (${p.stability.toFixed(0)})`);

  const prevMain = prevByKey.get(p.democracy ? 'approval' : 'stability')?.value ?? main;
  return {
    mainLabel: p.democracy ? 'Approval' : 'Stability',
    main,
    mainDelta: main - prevMain,
    groups: GROUP_IDS.map((g) => ({
      name: GROUP_RULES[g].name,
      value: p.groups[g].approval,
      delta: p.groups[g].approval - (prevByKey.get(`group_${g}`)?.value ?? p.groups[g].approval),
    })),
    keys,
    changes: changes.slice(0, 5).map(({ score: _s, ...rest }) => rest),
    projects,
    desk,
    factions,
    warnings,
  };
}

export function money(n: number): string {
  const a = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (a >= 1e12) return `${s}$${(a / 1e12).toFixed(2)} trillion`;
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(a >= 1e11 ? 0 : 1)} billion`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(0)} million`;
  return `${s}$${Math.round(a).toLocaleString('en-US')}`;
}
