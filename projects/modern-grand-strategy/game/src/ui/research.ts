// Stage 6 Research panel (key N): research points with a "why", the current research with progress and
// the expected date, the queue, and the tech tree by branch and tier (costs, prerequisites, effects).
// The UI only reads the state; every action is a 'research' order (applied the next game day).

import { dateToDay, dayToDate, formatDateP, queueOrder, research, type GameState } from '../sim';
import { escapeHtml } from './format';
import type { SidePanel } from './panels';

const R = research;
type BranchId = (typeof R.BRANCHES)[number]['id'];

export interface ResearchPanelHooks {
  toast(text: string, bad?: boolean): void;
  openBudget(): void;
}

const TIER_NAMES: Record<number, string> = { 1: 'Tier 1 · widely used today', 2: 'Tier 2 · advanced', 3: 'Tier 3 · cutting edge', 4: 'Tier 4 · future' };

/** "Mar 2026": the 1st of the month `months` monthly updates from now (research finishes on the 1st). */
export function etaLabel(day: number, months: number | null): string {
  if (months === null) return 'never at 0 RP';
  const d = dayToDate(day);
  let m = d.month - 1 + months;
  const y = d.year + Math.floor(m / 12);
  m = (m % 12) + 1;
  const at = dateToDay({ year: y, month: m, day: 1 });
  return `${formatDateP(dayToDate(at), true)} (${months} month${months === 1 ? '' : 's'})`;
}

const whyIcon = (tip: string, cls = '') => `<span class="why ${cls}" tabindex="0" aria-label="Details">?<span class="why-tip">${tip}</span></span>`;

/** The "why RP is X" tooltip. */
export function rpWhyHtml(state: GameState, c: string): string {
  const econ = state.countries[c].econ!;
  const b = R.rpBreakdown(econ);
  const bn = (v: number) => `$${(v / 1e9).toFixed(v >= 1e10 ? 1 : 2)} bn`;
  const rows = b.lines
    .map((l) => `<div class="tip-row"><span>${escapeHtml(l.name)} <span class="muted">${bn(l.money)} × ${l.weight}</span></span><b>${bn(l.money * l.weight)}</b></div>`)
    .join('');
  return `<div class="tip-k">Why ${b.total.toFixed(1)} RP a month</div>
    <div class="muted">Budget lines that count (money a month × weight):</div>${rows}
    <div class="tip-row"><span>Research spending counted</span><b>${bn(b.counted)}</b></div>
    <div class="tip-row"><span>× budget efficiency ${b.efficiency.toFixed(2)}</span><b>${bn(b.effective)}</b></div>
    <div class="tip-row"><span>30 × (${(b.effective / 1e9).toFixed(2)})<sup>0.4</sup></span><b>${b.base.toFixed(1)} RP</b></div>
    ${b.bonus ? `<div class="tip-row"><span>Technology bonus</span><b>+${Math.round(b.bonus * 100)}%</b></div>` : ''}
    <div class="tip-row tip-total"><span class="tip-k">Research points a month</span><b>${b.total.toFixed(1)}</b></div>
    <div class="muted">Doubling research spending gives about +32% RP (each extra dollar helps a little less). Raise Research grants or Technology programmes in the Budget.</div>`;
}

/** Tooltip with a tech's text, effects, prerequisites and cost. */
export function techTipHtml(state: GameState, c: string, id: string): string {
  const t = R.TECH_BY_ID[id];
  const fx = R.effectLines(t.effects)
    .map((x) => `<div class="${x.good ? 'good' : 'bad'}">${escapeHtml(x.text)}</div>`)
    .join('');
  const base = R.baseCost(t);
  const cost = R.techCost(state, id);
  const share = Math.round((state.research?.share[id] ?? 0) * 100);
  const pre = t.prereqs.length ? t.prereqs.map((p) => `${escapeHtml(R.TECH_BY_ID[p].name)}${R.hasTech(state, c, p) ? ' (done)' : ''}`).join(', ') : 'none';
  return `<div class="tip-k">${escapeHtml(t.name)}</div><div>${escapeHtml(t.text)}</div>
    <div class="tip-k rs-tip-h">Effects when researched</div>${fx}
    ${t.unlocks ? `<div class="muted">${escapeHtml(t.unlocks)}</div>` : ''}
    <div class="tip-k rs-tip-h">Cost</div><div>${cost} RP${cost < base ? ` (base ${base}, −${Math.round((1 - cost / base) * 100)}% catch-up: countries with ${share}% of world GDP have it)` : ` (${share}% of world GDP has it)`}</div>
    <div>Needs: ${pre}</div>
    <div class="muted">Countries that had a tech in 2025 already count it in their numbers; effects apply to techs you gain in the game.</div>`;
}

type Status = 'done' | 'start' | 'current' | 'queued' | 'ready' | 'locked';

export interface TechRow {
  id: string;
  name: string;
  status: Status;
  cost: number;
  base: number;
  months: number | null;
  /** Missing prerequisites (names). */
  needs: string[];
  progress: number;
  queuePos: number;
  pending: boolean;
  short: string;
}

function shortEffect(id: string): string {
  const lines = R.effectLines(R.TECH_BY_ID[id].effects).map((x) => x.text.replace(/ points a year$/, '').replace(/ \(.*\)$/, ''));
  return lines.slice(0, 2).join(' · ') + (lines.length > 2 ? ' …' : '');
}

/** Rows of one branch, for the UI and tests. */
export function techRows(state: GameState, c: string, branch: BranchId): TechRow[] {
  const cr = state.research!.countries[c];
  const pendingIds = new Set(state.orders.filter((o) => o.kind === 'research' && o.country === c).map((o) => (o as { tech: string }).tech));
  return R.TECHS.filter((t) => t.branch === branch)
    .sort((a, b) => a.tier - b.tier || R.TECH_INDEX[a.id] - R.TECH_INDEX[b.id])
    .map((t) => {
      const day = cr.done[t.id];
      const qi = cr.queue.indexOf(t.id);
      const status: Status = day !== undefined ? (day < 0 ? 'start' : 'done') : cr.current === t.id ? 'current' : qi >= 0 ? 'queued' : R.canResearchNow(state, c, t.id) ? 'ready' : 'locked';
      const cost = R.techCost(state, t.id);
      return {
        id: t.id,
        name: t.name,
        status,
        cost,
        base: R.baseCost(t),
        months: status === 'done' || status === 'start' ? null : status === 'current' || status === 'queued' ? R.queueEta(state, c, t.id) : R.monthsLeft(state, c, t.id),
        needs: R.missingPrereqs(state, c, t.id).map((p) => R.TECH_BY_ID[p].name),
        progress: Math.min(1, (cr.partial[t.id] ?? 0) / Math.max(1, cost)),
        queuePos: qi + 1,
        pending: pendingIds.has(t.id),
        short: shortEffect(t.id),
      };
    });
}

/** B3: nothing is being researched and nothing is queued, while some tech could be started (rail reminder). */
export function researchIdle(state: GameState, c: string): boolean {
  const cr = state.research?.countries[c];
  if (!cr || cr.current || cr.queue.length > 0) return false;
  if (state.orders.some((o) => o.kind === 'research' && o.country === c && o.action !== 'remove')) return false;
  return R.TECHS.some((t) => R.canResearchNow(state, c, t.id));
}

/** B4: the branch the panel opens on: the tech being researched, else the first branch with something to start. */
export function openBranch(state: GameState, c: string): BranchId {
  const cr = state.research?.countries[c];
  const cur = cr?.current ? R.TECH_BY_ID[cr.current] : undefined;
  if (cur) return cur.branch;
  for (const b of R.BRANCHES) if (R.TECHS.some((t) => t.branch === b.id && R.canResearchNow(state, c, t.id))) return b.id;
  return 'economy';
}

export class ResearchPanel implements SidePanel {
  readonly id = 'research';
  private branch: BranchId = 'economy';
  private top!: HTMLElement;
  private tabs!: HTMLElement;
  private list!: HTMLElement;
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
    private readonly hooks: ResearchPanelHooks,
  ) {
    if (!state.research || !state.research.countries[country]) {
      host.innerHTML = '<div class="sp-head"><div class="panel-title">Research</div><div class="panel-sub">Research is not enabled in this game (start a new game from the menu).</div></div>';
      return;
    }
    host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Research</div>
        <div class="panel-sub">Pick technologies to research. Research points (RP) come from your science and university budget; techs much of the world already has are cheaper.</div></div>
      <div data-rs-top></div>
      <div class="sp-sec">Technologies</div>
      <div class="rs-tabs" role="tablist" data-rs-tabs></div>
      <div data-rs-list></div>`;
    this.branch = openBranch(state, country);
    this.top = host.querySelector<HTMLElement>('[data-rs-top]')!;
    this.tabs = host.querySelector<HTMLElement>('[data-rs-tabs]')!;
    this.list = host.querySelector<HTMLElement>('[data-rs-list]')!;
    this.tabs.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-branch]');
      if (!b) return;
      this.branch = b.dataset.branch as BranchId;
      this.renderTabs();
      this.renderList();
    });
    host.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (el) this.act(el.dataset.act as 'start' | 'queue' | 'remove', el.dataset.tech!);
      if ((e.target as HTMLElement).closest('[data-open-budget]')) this.hooks.openBudget();
    });
    this.update();
  }

  private act(action: 'start' | 'queue' | 'remove', tech: string) {
    const name = R.TECH_BY_ID[tech]?.name ?? tech;
    const why = action === 'remove' ? null : R.researchWhyNot(this.state, this.country, tech);
    if (why) return this.hooks.toast(`${name}: ${why}`, true);
    const missing = R.missingPrereqs(this.state, this.country, tech);
    queueOrder(this.state, { kind: 'research', country: this.country, tech, action });
    const pre = missing.length && action !== 'remove' ? ` (after ${missing.length} prerequisite${missing.length > 1 ? 's' : ''})` : '';
    this.hooks.toast(action === 'start' ? `Research: ${name}${pre}` : action === 'queue' ? `Queued: ${name}${pre}` : `Removed: ${name}`);
    this.update();
  }

  update() {
    if (!this.state.research || !this.top) return;
    this.renderTop();
    this.renderTabs();
    this.renderList();
  }

  private renderTop() {
    const { state, country: c } = this;
    const cr = state.research!.countries[c];
    const econ = state.countries[c].econ!;
    const rp = cr.rp || R.rpBreakdown(econ).total;
    const owned = Object.keys(cr.done).length;
    const gained = Object.values(cr.done).filter((d) => d >= 0).length;
    const pending = state.orders.some((o) => o.kind === 'research' && o.country === c);
    const cur = cr.current;
    let curHtml: string;
    if (cur) {
      const cost = R.techCost(state, cur);
      const done = cr.partial[cur] ?? 0;
      const pct = Math.min(100, (done / Math.max(1, cost)) * 100);
      curHtml = `<div class="rs-current">
        <div class="rs-cur-head"><span class="stat-label">Researching</span>${whyIcon(techTipHtml(state, c, cur), 'rs-why')}</div>
        <div class="rs-cur-name">${escapeHtml(R.TECH_BY_ID[cur].name)}</div>
        <div class="bar" title="${Math.round(done)} of ${cost} RP"><i style="width:${pct.toFixed(1)}%"></i></div>
        <div class="rs-cur-sub"><span>${Math.round(done)} / ${cost} RP</span><span>Ready ${escapeHtml(etaLabel(state.day, R.queueEta(state, c, cur)))}</span></div>
        <button class="link-btn" data-act="remove" data-tech="${cur}">Stop (progress is kept)</button>
      </div>`;
    } else
      curHtml = `<div class="rs-current rs-idle"><div class="stat-label">Researching</div><div class="rs-cur-name">Nothing${pending ? ' (your choice starts tomorrow)' : ''}</div>
        <div class="rs-cur-sub"><span>${cr.bank > 0 ? `${Math.round(cr.bank)} RP saved (max ${R.RESEARCH_RULES.bankMonths} months)` : 'Unused RP are saved for up to 6 months.'}</span></div>
        <div class="muted rs-hint">Pick a technology below: "Research" starts it now, "Queue" adds it after the others.</div></div>`;
    const queue = cr.queue.length
      ? `<div class="sp-sec">Queue</div><div class="rs-queue">${cr.queue
          .map(
            (q, i) =>
              `<div class="rs-q"><span class="rs-q-n">${i + 1}</span><span class="rs-q-name">${escapeHtml(R.TECH_BY_ID[q]?.name ?? q)}</span><span class="muted rs-q-eta">${escapeHtml(etaLabel(state.day, R.queueEta(state, c, q)))}</span><button class="rs-x" data-act="remove" data-tech="${q}" title="Remove from the queue" aria-label="Remove">×</button></div>`,
          )
          .join('')}</div>`
      : '';
    this.top.toggleAttribute('data-rs-pending', pending);
    this.top.innerHTML = `
      <div class="totals totals-3">
        <div class="tot dp-tot rs-rp"><div class="stat-label">RP a month ${whyIcon(rpWhyHtml(state, c))}</div><div class="tot-v">${rp.toFixed(1)}</div><div class="stat-sub">research points · <button class="link-btn rs-budget" data-open-budget>Budget</button></div></div>
        <div class="tot"><div class="stat-label">Technologies</div><div class="tot-v">${owned} / ${R.TECHS.length}</div><div class="stat-sub">${gained} new in this game</div></div>
        <div class="tot"><div class="stat-label">Tech growth</div><div class="tot-v">${econ.tech && econ.tech.growth ? `+${econ.tech.growth.toFixed(2)}` : '0'}</div><div class="stat-sub">growth points a year</div></div>
      </div>
      ${curHtml}${queue}`;
  }

  private renderTabs() {
    const { state, country: c } = this;
    const cr = state.research!.countries[c];
    this.tabs.innerHTML = R.BRANCHES.map((b) => {
      const all = R.TECHS.filter((t) => t.branch === b.id);
      const have = all.filter((t) => cr.done[t.id] !== undefined).length;
      return `<button class="mode-btn ${b.id === this.branch ? 'on' : ''}" data-branch="${b.id}" role="tab" aria-selected="${b.id === this.branch}" title="${escapeHtml(b.name)}: ${have} of ${all.length} researched">${escapeHtml(b.short)} <span class="rs-tab-n">${have}/${all.length}</span></button>`;
    }).join('');
  }

  private renderList() {
    const { state, country: c } = this;
    const rows = techRows(state, c, this.branch);
    const scroll = this.host.scrollTop;
    let html = '';
    let tier = 0;
    for (const r of rows) {
      const t = R.TECH_BY_ID[r.id];
      if (t.tier !== tier) {
        tier = t.tier;
        html += `<div class="rs-tier">${TIER_NAMES[tier]}</div>`;
      }
      const status =
        r.status === 'start'
          ? '<span class="dl rs-st-done">Had in 2025</span>'
          : r.status === 'done'
            ? '<span class="dl rs-st-done">Researched</span>'
            : r.status === 'current'
              ? '<span class="dl rs-st-cur">Researching</span>'
              : r.status === 'queued'
                ? `<span class="dl rs-st-q">Queued ${r.queuePos}</span>`
                : r.pending
                  ? '<span class="pending">Ordered</span>'
                  : '';
      const owned = r.status === 'done' || r.status === 'start';
      const costHtml = owned
        ? ''
        : `<div class="rs-cost"><b>${r.cost} RP</b>${r.cost < r.base ? `<span class="good">−${Math.round((1 - r.cost / r.base) * 100)}%</span>` : ''}<span class="muted">${r.months === null ? '—' : `${r.months} mo`}</span></div>`;
      const acts =
        owned || r.status === 'current'
          ? ''
          : `<div class="rs-acts">${r.status === 'queued' ? `<button class="btn btn-small" data-act="start" data-tech="${r.id}" title="Research this now (the current one keeps its progress)">Now</button><button class="btn btn-small" data-act="remove" data-tech="${r.id}" title="Remove from the queue">Drop</button>` : `<button class="btn btn-small btn-primary" data-act="start" data-tech="${r.id}" title="${r.needs.length ? `Researches ${r.needs.length} prerequisite${r.needs.length > 1 ? 's' : ''} first` : 'Start now'}">Research</button><button class="btn btn-small" data-act="queue" data-tech="${r.id}" title="Add to the end of the queue">Queue</button>`}</div>`;
      const needs = r.needs.length ? `<div class="rs-needs">Needs: ${r.needs.map(escapeHtml).join(', ')}</div>` : '';
      const bar = r.status === 'current' || (r.progress > 0 && !owned) ? `<div class="bar rs-bar"><i style="width:${(r.progress * 100).toFixed(1)}%"></i></div>` : '';
      html += `<div class="rs-tech rs-${r.status}" data-tech-row="${r.id}">
        <div class="rs-main"><div class="rs-name">${escapeHtml(r.name)} ${whyIcon(techTipHtml(state, c, r.id), 'rs-why')} ${status}</div>
          <div class="rs-fx">${escapeHtml(r.short)}</div>${needs}${bar}</div>
        ${costHtml}${acts}</div>`;
    }
    this.list.innerHTML = html;
    this.host.scrollTop = scroll;
  }
}
