// Stage 3 politics screens: the event popup, the Laws panel (key L), the Politics panel (key G), the
// election result popup and the world news ticker. Helpers at the top have no DOM, so they can be
// tested. Every player action is an order (sendOrder): choose_event_option and set_law.

import {
  EVENT_BY_ID,
  GROUP_IDS,
  GROUP_RULES,
  INDICATOR_NAMES,
  LAWS,
  LAW_BY_ID,
  LINE_BY_ID,
  TAX_NAMES,
  dayToDate,
  formatDate,
  formatDateP,
  incumbentWinChance,
  type GameState,
  type GroupId,
  type IndicatorId,
  type PendingEvent,
  type TaxId,
} from '../sim';
import { LAWS_FILE } from '../sim/politics/data';
import { coalitionSeats, partyName } from '../sim/politics/parties';
import { GOV_TYPE } from '../sim/politics/depth';
import { compassDots, compassSvg, factionsHtml, govTypeHtml, historyHtml, lawGate, lawGateHtml, parliamentHtml, strainHtml, typeName } from './politicsDepth';
import { deskWaiting } from './desk';
import type { PartiesState } from '../sim/politics/types';
import { sendOrder } from './actions';
import { escapeHtml } from './format';
import type { SidePanel } from './panels';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Month index (0 = Jan 2025) of a game day. */
export function monthIndex(day: number): number {
  const d = dayToDate(day);
  return (d.year - 2025) * 12 + d.month - 1;
}

export function monthLabel(mi: number): string {
  return `${MONTHS[((mi % 12) + 12) % 12]} ${2025 + Math.floor(mi / 12)}`;
}

const num = (v: number, d = 1) => {
  const r = Math.abs(v) >= 10 || Number.isInteger(v) ? Math.abs(v).toFixed(0) : Math.abs(v).toFixed(d);
  return `${v >= 0 ? '+' : '−'}${r}`;
};
const humanise = (k: string) => k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');
const groupName = (g: string) => (GROUP_RULES[g as GroupId]?.name ?? humanise(g)).replace(' & security', '');

/** One short phrase per effect, e.g. ["Workers +3", "Deficit +0.2% GDP (once)"]. Works for event and law effects. */
export function effectParts(fx: Record<string, unknown> | undefined): string[] {
  if (!fx) return [];
  const out: string[] = [];
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v !== 0 ? v : null);
  for (const [g, v] of Object.entries((fx.mood ?? {}) as Record<string, number>)) if (n(v)) out.push(`${groupName(g)} ${num(v)}`);
  if (n(fx.stability)) out.push(`Stability ${num(fx.stability as number)}`);
  if (n(fx.growth)) out.push(`Growth ${num(fx.growth as number)} pts`);
  if (n(fx.inflation)) out.push(`Inflation ${num(fx.inflation as number)} pts`);
  if (n(fx.unemployment)) out.push(`Unemployment ${num(fx.unemployment as number)} pts`);
  if (n(fx.costPctGdp)) out.push(`Deficit ${num(fx.costPctGdp as number, 2)}% GDP (once)`);
  if (n(fx.pensionCostPct)) out.push(`Pension cost ${num(fx.pensionCostPct as number)}%`);
  for (const [k, v] of Object.entries((fx.indicators ?? {}) as Record<string, number>)) if (n(v)) out.push(`${INDICATOR_NAMES[k as IndicatorId] ?? humanise(k)} ${num(v)}`);
  for (const [k, v] of Object.entries((fx.lines ?? {}) as Record<string, number>)) if (n(v)) out.push(`${LINE_BY_ID[k]?.name ?? humanise(k)} budget ${num(v, 0)}%`);
  for (const [k, v] of Object.entries((fx.taxes ?? {}) as Record<string, number>)) if (n(v)) out.push(`${TAX_NAMES[k as TaxId] ?? humanise(k)} ${num(v)} pts`);
  const prov = fx.province as { infra?: number; gdpPct?: number } | undefined;
  if (prov && n(prov.infra)) out.push(`Province infrastructure ${num(prov.infra!)}`);
  if (prov && n(prov.gdpPct)) out.push(`Province GDP ${num(prov.gdpPct!)}%`);
  for (const [k, v] of Object.entries((fx.projectProgress ?? {}) as Record<string, number>)) if (n(v)) out.push(`${humanise(k)} progress ${num(v * 100, 0)}%`);
  if (Array.isArray(fx.relations) && fx.relations.length) out.push('Relations change');
  if (fx.newLeader || (fx.leader && fx.leader !== '$leader')) out.push('New leader');
  return out;
}

// ---------------------------------------------------------------- events

export interface EventOptionView {
  id: string;
  text: string;
  effects: string[];
  fadeMonths: number;
  /** Has mood or stability effects (they fade). */
  fades: boolean;
}

/** The player's oldest event still waiting for an answer (null when none, or when the answer is queued). */
export function playerPendingEvent(state: GameState, player: string): PendingEvent | null {
  const answered = new Set(state.orders.filter((o) => o.kind === 'choose_event_option').map((o) => (o as { uid: number }).uid));
  return state.politics?.pending.find((p) => p.country === player && !answered.has(p.uid)) ?? null;
}

export function eventOptions(p: PendingEvent): EventOptionView[] {
  const def = EVENT_BY_ID[p.event];
  return p.options.map((o) => {
    const d = def?.options.find((x) => x.id === o.id);
    return { id: o.id, text: o.text, effects: effectParts(d?.effects as Record<string, unknown> | undefined), fadeMonths: d?.fadeMonths ?? 12, fades: !!(d?.effects.stability || Object.keys(d?.effects.mood ?? {}).length) };
  });
}

export function chooseEvent(state: GameState, player: string, uid: number, option: string): void {
  sendOrder(state, { kind: 'choose_event_option', country: player, uid, option });
}

export function eventPopupHtml(state: GameState, p: PendingEvent): string {
  const days = Math.max(0, p.deadline - state.day);
  const where = p.province !== null ? state.provinces[p.province]?.econ?.name : null;
  return `<div class="ev-dialog" role="dialog" aria-label="${escapeHtml(p.title)}">
    <div class="stat-label">Event · ${escapeHtml(formatDateP(dayToDate(p.day), p.monthOnly))}${where ? ` · ${escapeHtml(where)}` : ''}</div>
    <div class="ev-title">${escapeHtml(p.title)}</div>
    <p class="ev-text">${escapeHtml(p.text)}</p>
    <div class="ev-opts">${eventOptions(p)
      .map(
        (o) => `<button class="ev-opt" data-option="${escapeHtml(o.id)}"><b>${escapeHtml(o.text)}</b>
          <span>${o.effects.length ? escapeHtml(o.effects.join(', ')) : 'No direct effect'}${o.fades ? ` <i>(mood fades over ${o.fadeMonths} months)</i>` : ''}</span></button>`,
      )
      .join('')}</div>
    <div class="ev-foot"><span class="muted">If you do not decide within ${days} days, your advisers choose.</span><button class="btn btn-ghost btn-small" data-later>Decide later</button></div>
  </div>`;
}

// ---------------------------------------------------------------- laws

export interface LawOptionView {
  level: number;
  name: string;
  effects: string[];
}

export interface LawView {
  id: string;
  name: string;
  description: string;
  level: number;
  levelName: string;
  /** Still phasing in: from-level name and progress 0–1. */
  phasing: { from: string; progress: number; monthsLeft: number } | null;
  lockedMonths: number;
  queuedLevel: number | null;
  phaseMonths: number;
  cooldownMonths: number;
  /** One-off cost of a change (fades over changeFadeMonths). */
  cost: string[];
  options: LawOptionView[];
}

function diff(a: Record<string, unknown> = {}, b: Record<string, unknown> = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k];
    const y = b[k];
    if (typeof x === 'object' || typeof y === 'object') out[k] = diff((x ?? {}) as Record<string, unknown>, (y ?? {}) as Record<string, unknown>);
    else out[k] = ((x as number) ?? 0) - ((y as number) ?? 0);
  }
  return out;
}

export function lawViews(state: GameState, country: string): LawView[] {
  const pol = state.countries[country]?.pol;
  if (!pol?.laws) return [];
  const mi = monthIndex(state.day);
  return LAWS.map((def) => {
    const s = pol.laws![def.id];
    const queued = state.orders.find((o) => o.kind === 'set_law' && o.country === country && o.law === def.id) as { level: number } | undefined;
    const cur = def.levels[s.level];
    const left = s.progress < 1 ? Math.ceil((1 - s.progress) * def.phaseMonths - 1e-9) : 0;
    return {
      id: def.id,
      name: def.name,
      description: def.description,
      level: s.level,
      levelName: cur.name,
      phasing: s.progress < 1 ? { from: def.levels[s.from].name, progress: s.progress, monthsLeft: left } : null,
      lockedMonths: Math.max(0, s.lockedUntil - mi),
      queuedLevel: queued ? queued.level : null,
      phaseMonths: def.phaseMonths,
      cooldownMonths: def.cooldownMonths,
      cost: effectParts(def.changeCost as Record<string, unknown>),
      options: def.levels
        .map((lv, i) => ({ level: i, name: lv.name, effects: effectParts(diff(lv.effects, cur.effects)) }))
        .filter((o) => o.level !== s.level),
    };
  });
}

export function orderLaw(state: GameState, country: string, law: string, level: number): void {
  sendOrder(state, { kind: 'set_law', country, law, level });
}

export class LawsPanel implements SidePanel {
  readonly id = 'laws';
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
  ) {
    this.update();
  }

  update() {
    const scroll = this.host.scrollTop;
    const open = new Set([...this.host.querySelectorAll<HTMLDetailsElement>('details[data-law]')].filter((d) => d.open).map((d) => d.dataset.law));
    const laws = lawViews(this.state, this.country);
    this.host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Laws</div>
        <div class="panel-sub">A change costs some stability and mood at once (fading over ${LAWS_FILE.changeFadeMonths} months), phases in slowly, then is locked for a while. Effects are compared with the current level.</div></div>
      ${this.groupsHtml(laws, open)}`;
    this.host.scrollTop = scroll;
    this.host.querySelectorAll<HTMLButtonElement>('[data-set-law]').forEach((b) =>
      b.addEventListener('click', () => {
        orderLaw(this.state, this.country, b.dataset.setLaw!, Number(b.dataset.level));
        this.update();
      }),
    );
  }

  private groupsHtml(laws: LawView[], open: Set<string | undefined>): string {
    const pol = this.state.countries[this.country]?.pol;
    const type = pol?.gov ? typeName(pol.gov.type) : null;
    const ps = pol?.parties && pol.democracy ? pol.parties : null;
    const con = laws.filter((l) => LAW_BY_ID[l.id]?.constitution);
    const rest = laws.filter((l) => !LAW_BY_ID[l.id]?.constitution);
    const note = `${type ? `Your ${escapeHtml(type.toLowerCase())} allows only some levels (✗ = change the government type first, in Politics).` : ''} ${ps ? 'Constitution laws need two thirds of parliament; other laws more than half.' : 'There is no parliament vote.'}`;
    return `<div class="sp-sec">Constitution</div><div class="muted law-note">${note}</div>${con.map((l) => this.lawHtml(l, open.has(l.id))).join('')}
      <div class="sp-sec">Other laws</div>${rest.map((l) => this.lawHtml(l, open.has(l.id))).join('')}`;
  }

  private lawHtml(l: LawView, open: boolean): string {
    const status = l.queuedLevel !== null
      ? `<span class="pending">Ordered: ${escapeHtml(LAW_BY_ID[l.id].levels[l.queuedLevel].name)}</span>`
      : l.lockedMonths > 0
        ? `<span class="law-lock" title="Changed recently">Locked ${l.lockedMonths} mo</span>`
        : '';
    return `<details class="law" data-law="${l.id}" ${open ? 'open' : ''}>
      <summary><span class="law-name">${escapeHtml(l.name)}</span><span class="law-level">${escapeHtml(l.levelName)}</span>${status}</summary>
      ${l.phasing ? `<div class="law-phase"><span>Phasing in from ${escapeHtml(l.phasing.from)}: ${Math.round(l.phasing.progress * 100)}% · ${l.phasing.monthsLeft} mo left</span><div class="bar"><i style="width:${Math.round(l.phasing.progress * 100)}%"></i></div></div>` : ''}
      <div class="law-body">
        <div class="muted">${escapeHtml(l.description)} Phase-in ${l.phaseMonths} months, then locked ${l.cooldownMonths} months.</div>
        <div class="law-cost">Cost of a change: ${escapeHtml(l.cost.join(', ') || 'none')}, plus groups who lose feel it at once.</div>
        ${l.options
          .map((o) => {
            const g = lawGate(this.state, this.country, l.id, o.level);
            const busy = l.lockedMonths > 0 || l.queuedLevel !== null;
            const blocked = !!g.typeBlock || (!!g.parl && !g.parl.ok && !g.dealParty);
            const deal = !!g.parl && !g.parl.ok && !!g.dealParty;
            return `<div class="law-opt${blocked ? ' blocked' : ''}"><div><b>${escapeHtml(o.name)}</b><span>${escapeHtml(o.effects.join(', ') || 'No lasting effect')}</span><span class="law-gate">${lawGateHtml(g)}</span></div>
            <button class="btn btn-small" data-set-law="${l.id}" data-level="${o.level}" ${busy || blocked ? 'disabled' : ''} title="${deal ? 'Not enough votes: asking puts a deal on your Desk' : ''}">${deal ? 'Make a deal' : 'Change'}</button></div>`;
          })
          .join('')}
      </div>
    </details>`;
  }
}

// ---------------------------------------------------------------- politics overview

const GOV_NAMES: Record<string, string> = {
  presidential: 'Presidential republic',
  semi_presidential: 'Semi-presidential republic',
  parliamentary: 'Parliamentary republic',
  constitutional_monarchy: 'Constitutional monarchy',
  absolute_monarchy: 'Absolute monarchy',
  one_party: 'One-party state',
};

export interface PoliticsView {
  govType: string;
  democracy: boolean;
  leader: { name: string; title: string; party: string | null; since: string };
  main: { label: string; value: number };
  election: { date: string; monthsLeft: number; estimated: boolean; chance: number } | null;
  groups: { id: GroupId; name: string; value: number }[];
  history: { date: string; text: string; mine: boolean; kind: string }[];
}

export function politicsView(state: GameState, country: string, names: (id: string) => string = (id) => id): PoliticsView | null {
  const pol = state.countries[country]?.pol;
  if (!pol?.leader) return null;
  const mi = monthIndex(state.day);
  const el = pol.election;
  const news = [...(state.politics?.news ?? [])].reverse().slice(0, 40);
  return {
    govType: GOV_NAMES[pol.govType ?? ''] ?? (pol.govType ? humanise(pol.govType) : 'Unknown'),
    democracy: pol.democracy,
    leader: { name: pol.leader.name, title: pol.leader.title, party: pol.leader.party ? `${pol.leader.party}${pol.leader.estimated ? ' (estimated)' : ''}` : null, since: formatDateP(dayToDate(pol.leader.since), pol.leader.monthOnly) },
    main: pol.democracy ? { label: 'Approval', value: pol.approval } : { label: 'Stability', value: pol.stability },
    election: el && pol.democracy ? { date: monthLabel(el.next), monthsLeft: Math.max(0, el.next - mi), estimated: el.estimated, chance: incumbentWinChance(pol.approval) } : null,
    groups: GROUP_IDS.map((g) => ({ id: g, name: GROUP_RULES[g].name, value: pol.groups[g].approval })),
    history: news.map((n) => ({ date: formatDateP(dayToDate(n.day), n.monthOnly), text: n.text.startsWith(names(n.country)) ? n.text : `${names(n.country)}: ${n.text}`, mine: n.country === country, kind: n.kind })),
  };
}

export interface PoliticsHooks {
  openPanel?: (id: 'laws' | 'desk') => void;
}

type PolTab = 'ideology' | 'government' | 'parliament' | 'factions' | 'history';

export class PoliticsPanel implements SidePanel {
  readonly id = 'politics';
  private mineOnly = false;
  private tab: PolTab = 'ideology';
  private openReform: string | null = null;
  private hoverDot = -1;
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
    private readonly names: (id: string) => string,
    private readonly hooks: PoliticsHooks = {},
  ) {
    this.update();
  }

  /** Opens a tab (and optionally a reform preview); used by the smoke script and the "How to change" links. */
  show(tab: PolTab, reform: string | null = null) {
    this.tab = tab;
    if (reform) this.openReform = reform;
    this.host.scrollTop = 0;
    this.update();
  }

  update() {
    const v = politicsView(this.state, this.country, this.names);
    if (!v) {
      this.host.innerHTML = '<div class="sp-head"><div class="panel-title">Politics</div><div class="panel-sub">No political data for this country.</div></div>';
      return;
    }
    const scroll = this.host.scrollTop;
    const pol = this.state.countries[this.country]!.pol!;
    const gov = pol.gov;
    const cls = (x: number) => (x < 35 ? 'bad' : x >= 55 ? 'good' : '');
    const el = v.election;
    const ps = pol.parties && pol.democracy ? pol.parties : null;
    const coSeats = ps ? coalitionSeats(ps) : 0;
    const tabs: [PolTab, string][] = [
      ['ideology', 'Ideology'],
      ['government', 'Government'],
      ['parliament', 'Parliament'],
      ['factions', 'Factions'],
      ['history', 'History'],
    ];
    if (!gov && this.tab !== 'history') this.tab = 'history';
    const queued = (this.state.orders.find((o) => o.kind === 'reform_government' && o.country === this.country) as { target: string } | undefined)?.target ?? null;
    let body = '';
    if (this.tab === 'ideology' && gov) {
      const dots = compassDots(this.state, this.country);
      const hd = dots[this.hoverDot];
      body = `<div class="pc">${compassSvg(dots)}
        <div class="pc-tip" data-pc-tip>${hd ? escapeHtml(hd.tip) : 'Point at a dot to see who it is. <b>G</b> = your government (the average of your laws), <b>S</b> = society (the factions, weighted by power), circles = factions, squares = parties.'}</div>
        <div class="pc-legend"><span><i class="lg-g"></i>Government</span><span><i class="lg-s"></i>Society</span><span><i class="lg-f"></i>Factions</span>${ps ? '<span><i class="lg-p"></i>Parties</span>' : ''}</div></div>
        ${strainHtml(this.state, this.country)}
        <div class="pg-how-box"><div class="sp-sec">How to change your ideology</div>
          <ol>
            <li><b>Change laws</b> to move the <b>G</b> dot. Each law level sits somewhere on the compass. <button class="btn btn-ghost btn-small" data-goto-laws>Open Laws (L)</button></li>
            <li><b>Change the government type</b> (a reform, ${escapeHtml(GOV_TYPE[gov.type]?.reform ?? 'medium')} here). It changes who has power, which moves <b>S</b>, and which laws are allowed. <button class="btn btn-ghost btn-small" data-goto-tab="government">See reforms</button></li>
            ${ps ? '<li><b>Elections</b> change the ruling party, not the type. A new ruling party brings its own law plans.</li>' : ''}
            <li>If things go badly: <b>mass protests</b> (low stability and an angry big faction) or a <b>coup</b> (an unhappy army) can change it for you.</li>
          </ol></div>`;
    } else if (this.tab === 'government' && gov) {
      body = `<div class="sp-sec">${escapeHtml(typeName(gov.type))}</div>${govTypeHtml(this.state, this.country, this.openReform, queued)}`;
    } else if (this.tab === 'parliament') {
      body = parliamentHtml(this.state, this.country, el ? { date: el.date, monthsLeft: el.monthsLeft } : null);
    } else if (this.tab === 'factions' && gov) {
      const onDesk = new Set(deskWaiting(this.state, this.country).map((c) => c.def));
      body = factionsHtml(this.state, this.country, monthIndex(this.state.day), onDesk);
    } else {
      const hist = v.history.filter((h) => !this.mineOnly || h.mine);
      body = `<div class="sp-sec">Changes of government and ruling party</div>${historyHtml(this.state, this.country, (d) => formatDateP(dayToDate(d), true))}
      <div class="sp-sec pol-hist-head">Political news <label class="check"><input type="checkbox" data-mine ${this.mineOnly ? 'checked' : ''}/> Only my country</label></div>
      <div class="pol-hist">${
        hist.length
          ? hist.map((h) => `<div class="pol-news${h.mine ? ' mine' : ''}"><span class="muted">${escapeHtml(h.date)}</span> ${escapeHtml(h.text)}</div>`).join('')
          : '<div class="muted">No elections or leader changes yet.</div>'
      }</div>`;
    }
    this.host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Politics</div><div class="panel-sub">${escapeHtml(gov ? typeName(gov.type) : v.govType)}${gov?.reform ? ` · reform to ${escapeHtml(typeName(gov.reform.target))} under way` : ''}</div></div>
      <div class="pol-leader"><div class="stat-label">${escapeHtml(v.leader.title)}</div><b>${escapeHtml(v.leader.name)}</b>
        <span class="muted">${escapeHtml(v.leader.party ?? 'No party listed')} · in office since ${escapeHtml(v.leader.since)}</span></div>
      <div class="totals totals-3">
        <div class="tot"><div class="stat-label">${v.main.label}</div><div class="tot-v ${cls(v.main.value)}">${v.main.value.toFixed(1)}</div><div class="stat-sub">main score, 0–100</div></div>
        ${
          el
            ? `<div class="tot" title="${el.estimated ? 'Estimated date (term length by government type)' : 'Scheduled date'}"><div class="stat-label">Next election</div><div class="tot-v">${escapeHtml(el.date)}</div><div class="stat-sub">${el.monthsLeft === 0 ? 'this month' : `in ${el.monthsLeft} months`}${el.estimated ? ' (est.)' : ''}</div></div>
               ${
                 ps
                   ? `<div class="tot" title="Seats of the ruling party and its partners. Laws and big budget changes need more than half; constitution laws and reforms two thirds."><div class="stat-label">Coalition seats</div><div class="tot-v ${coSeats > ps.seats / 2 ? 'good' : 'bad'}">${coSeats} / ${ps.seats}</div><div class="stat-sub">${Math.round((100 * coSeats) / ps.seats)}%</div></div>`
                   : `<div class="tot" title="Chance the government wins if the vote were today (depends on approval)"><div class="stat-label">Win chance</div><div class="tot-v ${cls(el.chance * 100)}">${Math.round(el.chance * 100)}%</div><div class="stat-sub">if held today</div></div>`
               }`
            : `<div class="tot"><div class="stat-label">Elections</div><div class="tot-v">None</div><div class="stat-sub">${escapeHtml(gov ? (GOV_TYPE[gov.type]?.elections === 'none' ? 'not under this type' : 'no date known') : 'no date known')}</div></div><div class="tot" title="Yearly chance of a coup now"><div class="stat-label">Coup risk</div><div class="tot-v ${(gov?.coupChance ?? 0) * 12 > 0.05 ? 'bad' : ''}">${gov ? `${((gov.coupChance ?? 0) * 1200).toFixed(gov.coupChance * 1200 < 10 ? 1 : 0)}%` : '–'}</div><div class="stat-sub">a year</div></div>`
        }
      </div>
      <div class="pol-tabs">${tabs.map(([id, label]) => `<button class="pill${this.tab === id ? ' active' : ''}" data-pol-tab="${id}">${label}</button>`).join('')}</div>
      <div class="pol-body" data-pol-body="${this.tab}">${body}</div>`;
    this.host.scrollTop = scroll;
    this.wire();
  }

  private wire() {
    const h = this.host;
    h.querySelectorAll<HTMLButtonElement>('[data-pol-tab]').forEach((b) => b.addEventListener('click', () => this.show(b.dataset.polTab as PolTab)));
    h.querySelectorAll<HTMLButtonElement>('[data-goto-tab]').forEach((b) => b.addEventListener('click', () => this.show(b.dataset.gotoTab as PolTab)));
    h.querySelector('[data-goto-laws]')?.addEventListener('click', () => this.hooks.openPanel?.('laws'));
    h.querySelectorAll('[data-open-desk]').forEach((b) => b.addEventListener('click', () => this.hooks.openPanel?.('desk')));
    h.querySelector<HTMLInputElement>('[data-mine]')?.addEventListener('change', (e) => {
      this.mineOnly = (e.target as HTMLInputElement).checked;
      this.update();
    });
    const tip = h.querySelector<HTMLElement>('[data-pc-tip]');
    const dots = tip ? compassDots(this.state, this.country) : [];
    h.querySelectorAll<SVGGElement>('[data-dot]').forEach((g) => {
      const on = () => {
        this.hoverDot = Number(g.dataset.dot);
        if (tip) tip.textContent = dots[this.hoverDot]?.tip ?? '';
        h.querySelectorAll('.pc-dot.hl').forEach((x) => x.classList.remove('hl'));
        g.classList.add('hl');
      };
      g.addEventListener('mouseenter', on);
      g.addEventListener('focus', on);
    });
    h.querySelectorAll<HTMLButtonElement>('[data-reform-open]').forEach((b) =>
      b.addEventListener('click', () => {
        const t = b.dataset.reformOpen!;
        this.openReform = this.openReform === t ? null : t;
        this.update();
      }),
    );
    h.querySelectorAll<HTMLButtonElement>('[data-reform]').forEach((b) =>
      b.addEventListener('click', () => {
        sendOrder(this.state, { kind: 'reform_government', country: this.country, target: b.dataset.reform! });
        this.update();
      }),
    );
    h.querySelector('[data-cancel-reform]')?.addEventListener('click', () => {
      sendOrder(this.state, { kind: 'cancel_reform', country: this.country });
      this.update();
    });
  }
}

/** Rework 6b: a simple seat bar and party list (the full compass view is 6c). */
export function partiesHtml(ps: PartiesState): string {
  const bar = ps.list
    .map((p) => `<i title="${escapeHtml(partyName(p))}: ${p.seats} seats" style="display:inline-block;height:100%;width:${((100 * p.seats) / ps.seats).toFixed(2)}%;background:${p.colour};${ps.coalition.includes(p.id) ? '' : 'opacity:0.45;'}"></i>`)
    .join('');
  const rows = ps.list
    .map((p) => {
      const tag = p.id === ps.ruling ? 'ruling' : ps.coalition.includes(p.id) ? 'partner' : 'opposition';
      return `<div class="pol-party" data-party="${p.id}" style="display:flex;gap:6px;align-items:center;font-size:12px"><span style="width:10px;height:10px;border-radius:2px;background:${p.colour};flex:none"></span><span style="flex:1">${escapeHtml(partyName(p))} <span class="muted">${tag}</span></span><b>${p.share.toFixed(1)}%</b><span class="muted" style="width:56px;text-align:right">${p.seats} seats</span></div>`;
    })
    .join('');
  return `<div class="sp-sec">Parliament</div><div class="pol-seats" style="height:10px;border-radius:3px;overflow:hidden;display:flex;margin:2px 0 6px">${bar}</div><div class="pol-parties">${rows}</div>`;
}

// ---------------------------------------------------------------- election results and world news

export interface ElectionResult {
  won: boolean;
  postponed: boolean;
  text: string;
  date: string;
}

/** Sequence number of the newest news item (0 when none). Old saves without `seq` count by position. */
export function lastNewsSeq(news: { seq?: number }[]): number {
  return news.length ? (news[news.length - 1].seq ?? news.length) : 0;
}

/**
 * News items added after `seenSeq` (by their monotonic seq, so this keeps working once the list is
 * capped and its length stops growing). Items from old saves without `seq` are treated as seen.
 */
export function newsSince<T extends { seq?: number }>(news: T[], seenSeq: number): T[] {
  return news.filter((n) => n.seq !== undefined && n.seq > seenSeq);
}

/** Classifies a news item about the player's country (null when it is not an election result). */
export function electionResult(n: { day: number; kind: string; text: string }): ElectionResult | null {
  const date = formatDate(dayToDate(n.day));
  if (n.kind === 'election') return { won: !/postponed|lost the election/.test(n.text), postponed: /postponed/.test(n.text), text: n.text, date };
  if (n.kind === 'leader_change' && /lost the election/.test(n.text)) return { won: false, postponed: false, text: n.text, date };
  return null;
}

export function electionPopupHtml(r: ElectionResult, leader: { name: string; title: string; party: string | null }, country: string): string {
  const head = r.postponed ? 'Election postponed' : r.won ? 'You won the election' : 'You lost the election';
  const sub = r.postponed
    ? 'The vote is delayed by a year.'
    : r.won
      ? `${leader.name} stays in office.`
      : `${leader.party && !leader.name.includes(`(${leader.party})`) ? `${leader.name} (${leader.party})` : leader.name} is the new ${leader.title}. You keep playing ${country} as the new government.`;
  return `<div class="ev-dialog el-dialog ${r.won ? 'won' : 'lost'}" role="dialog" aria-label="${head}">
    <div class="stat-label">Election · ${escapeHtml(country)} · ${escapeHtml(r.date)}</div>
    <div class="ev-title">${head}</div>
    <p class="ev-text"><b>${escapeHtml(sub)}</b></p>
    <p class="ev-text muted">${escapeHtml(r.text)}</p>
    <div class="ev-foot"><span></span><button class="btn btn-primary btn-small" data-close-election>Continue</button></div>
  </div>`;
}

// ---------------------------------------------------------------- game over (rework 6c)

/** "1 year 3 months" from a number of days. */
export function playedText(days: number): string {
  const months = Math.max(0, Math.round(days / 30.44));
  if (months === 0) return 'less than a month';
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [y ? `${y} year${y > 1 ? 's' : ''}` : '', m || !y ? `${m} month${m === 1 ? '' : 's'}` : ''].filter(Boolean);
  return parts.join(' ');
}

export function gameOverHtml(state: GameState, go: { country: string; day: number; reason: string }, country: string, newLeader: string | null, canRestart: boolean): string {
  const pol = state.countries[go.country]?.pol;
  const type = pol?.gov ? typeName(pol.gov.type) : null;
  const changes = pol?.gov?.history.length ?? 0;
  return `<div class="ev-dialog go-dialog" role="dialog" aria-label="Game over">
    <div class="stat-label">Game over · ${escapeHtml(country)} · ${escapeHtml(formatDate(dayToDate(go.day)))}</div>
    <div class="ev-title">You left power</div>
    <p class="ev-text"><b>${escapeHtml(go.reason)}</b> The officers now run ${escapeHtml(country)}${type ? ` as a ${escapeHtml(type.toLowerCase())}` : ''}. The country carries on without you.${newLeader ? ` New leader: ${escapeHtml(newLeader)}.` : ''}</p>
    <dl class="bp-grid go-grid">
      <dt>You played</dt><dd>${escapeHtml(playedText(go.day))} (1 Jan 2025 to ${escapeHtml(formatDate(dayToDate(go.day)))})</dd>
      <dt>Changes of type</dt><dd>${changes}</dd>
      ${pol ? `<dt>At the end</dt><dd>Stability ${pol.stability.toFixed(0)}, approval ${pol.approval.toFixed(0)}</dd>` : ''}
    </dl>
    <div class="ev-foot"><button class="btn btn-ghost btn-small" data-go-watch title="Close this and watch the world go on (you cannot give orders)">Keep watching</button>
      <span>${canRestart ? `<button class="btn btn-small" data-go-restart>Start again as ${escapeHtml(country)}</button> ` : ''}<button class="btn btn-primary btn-small" data-go-menu>Back to the main menu</button></span></div>
  </div>`;
}
