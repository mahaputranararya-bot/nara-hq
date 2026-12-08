// Stage 5 diplomacy screens: the Diplomacy panel (R), the diplomacy card for another country (in the
// province panel), the Diplomacy map mode and the warning before a war without justification.
// The UI only reads the state; every action is an order in the queue (applied the next game day).

import type { WorldData } from '../data/world';
import { dayToDate, formatDate, queueOrder, type GameState, type Order, type ProposalKind, type Term, type WarReason } from '../sim';
import { effortGain, effortSlots, enemiesOf, evaluateProposal, pactId, proposalWhyNot } from '../sim/diplomacy/proposals';
import { heldProvinces, pairKey, relationTerms, relationValue, sanction, tradeDeal } from '../sim/diplomacy/relations';
import { DIPLO } from '../sim/diplomacy/rules';
import { MIL } from '../sim/military/rules';
import { atWarWith, canJustify, militaryAllies, treatyBar } from '../sim/military/war';
import { escapeHtml } from './format';
import type { SidePanel } from './panels';

const nameOf = (world: WorldData, id: string) => world.countryById.get(id)?.name ?? id;
const dateOf = (day: number) => formatDate(dayToDate(day));
/** "+12", "−7", "0" (rounded, never "−0"). */
export function signed(v: number): string {
  const r = Math.round(v);
  return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : '0';
}
const signed1 = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;

export const REASON_NAMES: Record<WarReason, string> = { claim: 'Claim on their land', threat: 'They threaten us', ally_request: 'An ally asked for help' };

// ---------------------------------------------------------------- colours

function lerp(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
const REL_NEG = 0xc8392c;
const REL_MID = 0x4b5561;
const REL_POS = 0x3fae62;

/** Red (−100) → grey (0) → green (+100). */
export function relationColour(v: number): number {
  const t = Math.max(-1, Math.min(1, v / 100));
  return t < 0 ? lerp(REL_MID, REL_NEG, -t) : lerp(REL_MID, REL_POS, t);
}
export const hexCss = (n: number) => '#' + n.toString(16).padStart(6, '0');
export const REL_RAMP_CSS = `linear-gradient(90deg, ${hexCss(REL_NEG)}, ${hexCss(REL_MID)}, ${hexCss(REL_POS)})`;

/** Fixed colours of the Diplomacy map mode. */
export const DIPLO_COLOURS = { you: 0xe7c26d, ally: 0x3f7fd0, war: 0x6e1414, sanctions: 0x9b6ad8, trade: 0x2fb5a8 };

export function relationWord(v: number): string {
  return v <= -60 ? 'Hostile' : v <= -20 ? 'Unfriendly' : v < 20 ? 'Neutral' : v < 60 ? 'Friendly' : 'Close';
}

/** Province colours (by owner) and stripes for the Diplomacy map mode. */
export function diplomacyColours(state: GameState, player: string): { fill: (number | null)[]; stripes: (number | null)[] } {
  const allies = new Set(militaryAllies(state, player));
  const enemies = new Set(enemiesOf(state, player));
  const cache = new Map<string, { f: number | null; s: number | null }>();
  const of = (o: string) => {
    let v = cache.get(o);
    if (v) return v;
    if (!state.countries[o]?.econ) v = { f: null, s: null };
    else if (o === player) v = { f: DIPLO_COLOURS.you, s: null };
    else {
      const f = enemies.has(o) ? DIPLO_COLOURS.war : allies.has(o) ? DIPLO_COLOURS.ally : relationColour(relationValue(state, player, o));
      const s = sanction(state, player, o) || sanction(state, o, player) ? DIPLO_COLOURS.sanctions : tradeDeal(state, player, o) ? DIPLO_COLOURS.trade : null;
      v = { f, s };
    }
    cache.set(o, v);
    return v;
  };
  const fill: (number | null)[] = [];
  const stripes: (number | null)[] = [];
  for (const p of state.provinces) {
    const v = of(p.owner);
    fill.push(v.f);
    stripes.push(v.s);
  }
  return { fill, stripes };
}

export function diplomacyLegendHtml(): string {
  const key = (c: number, t: string) => `<span class="lg-key"><i style="background:${hexCss(c)}"></i>${t}</span>`;
  return `<span class="lg-name">Relations with you</span><span class="lg-group"><span>−100</span><i class="lg-ramp" style="background:${REL_RAMP_CSS}"></i><span>+100</span></span>
    ${key(DIPLO_COLOURS.you, 'You')}${key(DIPLO_COLOURS.ally, 'Allies')}${key(DIPLO_COLOURS.war, 'At war')}
    <span class="lg-key"><i class="lg-stripe-s"></i>Sanctions</span><span class="lg-key"><i class="lg-stripe-t"></i>Trade deal</span>`;
}

// ---------------------------------------------------------------- small pieces

/** A "why" breakdown tooltip: every part and the total. */
export function termsTipHtml(terms: Term[], totalLabel: string, total: number): string {
  const rows = terms.length ? terms.map((t) => `<div class="tip-row"><span>${escapeHtml(t.label)}</span><b>${signed(t.value)}</b></div>`).join('') : '<div class="muted">Nothing yet.</div>';
  return `${rows}<div class="tip-row tip-total"><span class="tip-k">${escapeHtml(totalLabel)}</span><b>${signed(total)}</b></div>`;
}

const whyIcon = (tip: string) => `<span class="why" tabindex="0" aria-label="Why">?<span class="why-tip">${tip}</span></span>`;

export function relChip(v: number): string {
  return `<b class="rel-chip" style="background:${hexCss(relationColour(v))}">${signed(v)}</b>`;
}

const PROPOSAL_NAMES: Record<ProposalKind, string> = { alliance: 'a defence pact', trade_deal: 'a trade deal', lift_sanctions: 'lifting their sanctions' };

/** The latest answer `to` gave the player (with the why). */
function lastAnswer(state: GameState, c: string, t?: string) {
  const a = state.diplomacy?.answers ?? [];
  for (let i = a.length - 1; i >= 0; i--) if (a[i].from === c && (!t || a[i].to === t)) return a[i];
  return undefined;
}

function answerHtml(world: WorldData, ans: NonNullable<ReturnType<typeof lastAnswer>>): string {
  return `<div class="dp-ans ${ans.accepted ? 'yes' : 'no'}"><span><span class="muted">${escapeHtml(dateOf(ans.day))}</span> ${escapeHtml(nameOf(world, ans.to))} <b class="${ans.accepted ? 'good' : 'bad'}">${ans.accepted ? 'accepted' : 'refused'}</b> ${PROPOSAL_NAMES[ans.kind]}</span>${whyIcon(
    `<div class="tip-k">Why ${ans.accepted ? 'yes' : 'no'} (${ans.kind === 'alliance' ? 'yes above 0' : 'yes from 0 up'})</div>${termsTipHtml(ans.terms, 'Their score', ans.score)}`,
  )}</div>`;
}

const queuedOrder = (state: GameState, c: string, t: string, kinds: Order['kind'][]) =>
  state.orders.some((o) => o.country === c && kinds.includes(o.kind) && (o as { target?: string }).target === t);

const gdp = (state: GameState, c: string) => state.countries[c]?.econ?.gdp ?? 0;

// ---------------------------------------------------------------- the country card

export interface DiploAction {
  id: string;
  label: string;
  /** Why the button is disabled (null = it can be used). */
  disabled: string | null;
  hint: string;
  /** HTML tooltip ("why" of the expected answer). */
  tip?: string;
  queued: boolean;
  danger?: boolean;
  /** The answer they would give now (proposals). */
  likely?: boolean;
}

/** Every action the player can take towards `t`, with the reason when it is not possible. */
export function diploActions(state: GameState, world: WorldData, c: string, t: string): DiploAction[] {
  const d = state.diplomacy!;
  const mil = state.military!;
  const out: DiploAction[] = [];
  const war = !!atWarWith(state, c, t);
  const allies = militaryAllies(state, c);
  const nm = nameOf(world, t);

  // Diplomats.
  const effort = d.efforts.find((e) => e.country === c && e.target === t);
  const used = d.efforts.filter((e) => e.country === c).length;
  const slots = effortSlots(state, c);
  const gain = effortGain(state, c);
  if (effort)
    out.push({
      id: 'stop_improve',
      label: 'Recall diplomats',
      disabled: null,
      hint:
        (mil.relMod[pairKey(c, t)] ?? 0) >= DIPLO.effort.cap - 1e-9
          ? `At the maximum (+${DIPLO.effort.cap} from diplomats): they add nothing more here, so recall them for another country.`
          : `Working since ${dateOf(effort.since)}: +${gain.toFixed(1)} a month (up to +${DIPLO.effort.cap}).`,
      queued: queuedOrder(state, c, t, ['improve_relations']) });
  else
    out.push({
      id: 'improve',
      label: 'Improve relations',
      disabled: war ? 'You are at war with them.' : used >= slots ? `All ${slots} of your diplomats are busy: recall some first (Diplomacy panel).` : null,
      hint: `Send diplomats: +${gain.toFixed(1)} a month, up to +${DIPLO.effort.cap} (it fades 1 a month after). ${used} of ${slots} diplomats busy.`,
      queued: queuedOrder(state, c, t, ['improve_relations']),
    });

  // Proposals: they answer with a score and its "why" (the same rule the AI uses).
  const kinds: ProposalKind[] = ['alliance', 'trade_deal'];
  if (sanction(state, t, c)) kinds.push('lift_sanctions');
  const labels: Record<ProposalKind, string> = { alliance: 'Propose defence pact', trade_deal: 'Propose trade deal', lift_sanctions: 'Ask to lift their sanctions' };
  const what: Record<ProposalKind, string> = {
    alliance: 'Each defends the other if attacked.',
    trade_deal: `Up to +${DIPLO.econ.tradePerDeal} growth for both (less with a small partner), relations +${DIPLO.rel.tradeDeal} over a year.`,
    lift_sanctions: 'Their sanctions on you end.',
  };
  for (const k of kinds) {
    const whyNot = war ? 'You are at war with them: make peace first.' : proposalWhyNot(state, c, t, k);
    const a: DiploAction = { id: `propose_${k}`, label: labels[k], disabled: whyNot, hint: what[k], queued: state.orders.some((o) => o.kind === 'propose' && o.country === c && o.target === t && o.proposal === k) };
    if (!whyNot) {
      const ev = evaluateProposal(state, c, t, k);
      a.likely = ev.accept;
      a.tip = `<div class="tip-k">How ${escapeHtml(nm)} judges it now (${k === 'alliance' ? 'yes above 0' : 'yes from 0 up'})</div>${termsTipHtml(ev.terms, 'Their score', ev.score)}`;
      a.hint = `${ev.accept ? 'They would say yes' : 'They would say no'} (${signed(ev.score)}). ${what[k]}`;
    }
    out.push(a);
  }

  // Sanctions.
  const ours = sanction(state, c, t);
  if (ours) out.push({ id: 'lift', label: 'Lift our sanctions', disabled: null, hint: ours.start ? 'In force since before 2025 (part of an international regime).' : `In force since ${dateOf(ours.since)}.`, queued: queuedOrder(state, c, t, ['lift_sanctions']) });
  else {
    const back = gdp(state, t) >= DIPLO.ai.counterSanctionSize * gdp(state, c) && !allies.includes(t);
    out.push({
      id: 'sanction',
      label: 'Impose sanctions',
      disabled: allies.includes(t) ? 'You cannot sanction an ally.' : null,
      hint: `Relations ${signed(DIPLO.rel.imposeSanctionsHit)} now and ${signed(DIPLO.rel.sanctions)} over 3 months; ends any trade deal; their growth falls, yours a little.${back ? ` They are big enough to sanction you back (their economy is ${Math.round((100 * gdp(state, t)) / Math.max(1, gdp(state, c)))}% the size of yours), which would also cut your growth.` : ''}`,
      queued: queuedOrder(state, c, t, ['impose_sanctions']),
      danger: back,
    });
  }

  // War: justification, then declaration.
  const j = mil.justifications.find((x) => x.country === c && x.target === t);
  const ready = !!j && j.readyDay <= state.day;
  if (j)
    out.push({
      id: 'justify',
      label: 'Justify war',
      disabled: ready ? `Justification ready: it expires ${dateOf(j.readyDay + DIPLO.war.justificationExpiryDays)} if not used.` : `Already justifying: ready in ${j.readyDay - state.day} days.`,
      hint: '',
      queued: false,
    });
  else {
    const why = canJustify(state, c, t, 'claim');
    out.push({ id: 'justify', label: 'Justify war', disabled: why ? `${why}.` : null, hint: `Takes ${MIL.justifyDays} days; relations with them ${signed(DIPLO.rel.justifyHit)}. A justified war costs much less.`, queued: queuedOrder(state, c, t, ['justify_war']) });
  }
  out.push({
    id: 'declare',
    label: ready ? 'Declare war' : 'Declare war…',
    disabled: war ? 'Already at war.' : treatyBar(state, c, t) ? `${treatyBar(state, c, t)}.` : null,
    hint: ready
      ? `Justified: approval ${signed(MIL.declareApproval.justified)}, relations ${signed(MIL.declareRelations.everyoneJustified)} with every country (${signed(MIL.declareRelations.everyoneJustified + MIL.declareRelations.targetFriends)} with their friends).`
      : `No justification: approval ${signed(MIL.declareApproval.unjustified)}, stability ${signed(MIL.declareStability.unjustified)}. You will see all the costs before it is sent.`,
    queued: queuedOrder(state, c, t, ['declare_war']),
    danger: true,
  });

  // Ending treaties.
  const pact = mil.alliances.some((a) => a.id === pactId(c, t));
  if (pact) out.push({ id: 'end_alliance', label: 'End defence pact', disabled: null, hint: `Relations ${signed(DIPLO.rel.endAllianceHit)}. They no longer defend you.`, queued: queuedOrder(state, c, t, ['end_treaty']) });
  else if (allies.includes(t)) out.push({ id: 'end_alliance', label: 'Leave alliance', disabled: 'Alliances from the start (like NATO) cannot be left in this version.', hint: '', queued: false });
  if (tradeDeal(state, c, t)) out.push({ id: 'end_trade', label: 'End trade deal', disabled: null, hint: `Relations ${signed(DIPLO.rel.endTradeHit)}; the growth from the deal goes.`, queued: queuedOrder(state, c, t, ['end_treaty']) });
  return out;
}

/** Treaties and other links between the player and `t` (one line each). */
function linksHtml(state: GameState, world: WorldData, c: string, t: string): string {
  const mil = state.military!;
  const nm = escapeHtml(nameOf(world, t));
  const lines: string[] = [];
  const blocs = mil.alliances.filter((a) => a.members.includes(c) && a.members.includes(t));
  const pact = blocs.find((a) => a.id === pactId(c, t));
  if (pact) lines.push('<span class="dl dl-ally">Defence pact</span> made in the game');
  const mBlocs = blocs.filter((a) => a.military && a !== pact).map((a) => escapeHtml(world.blocById.get(a.id)?.name ?? a.id));
  const oBlocs = blocs.filter((a) => !a.military).map((a) => escapeHtml(world.blocById.get(a.id)?.name ?? a.id));
  if (mBlocs.length) lines.push(`<span class="dl dl-ally">Allies</span> ${mBlocs.join(', ')}`);
  if (oBlocs.length) lines.push(`<span class="dl">Blocs</span> ${oBlocs.join(', ')}`);
  const deal = tradeDeal(state, c, t);
  if (deal) lines.push(`<span class="dl dl-trade">Trade deal</span> since ${escapeHtml(dateOf(deal.since))}`);
  const s1 = sanction(state, c, t);
  const s2 = sanction(state, t, c);
  if (s1) lines.push(`<span class="dl dl-sanc">Your sanctions</span> on ${nm}`);
  if (s2) lines.push(`<span class="dl dl-sanc">Their sanctions</span> on you`);
  if (atWarWith(state, c, t)) lines.push('<span class="dl dl-war">At war</span>');
  else {
    // After a ceasefire: a frozen conflict while land stays occupied.
    const theyHold = heldProvinces(state, t, c);
    const weHold = heldProvinces(state, c, t);
    const cf = [...state.wars].reverse().find((w) => w.mil?.ended?.deal === 'ceasefire' && [...w.mil.sideA, ...w.mil.sideB].includes(c) && [...w.mil.sideA, ...w.mil.sideB].includes(t));
    if (cf || theyHold || weHold) {
      const parts: string[] = [];
      if (cf?.mil?.ended) parts.push(`ceasefire since ${escapeHtml(dateOf(cf.mil.ended.day))}`);
      if (theyHold) parts.push(`they hold ${theyHold} of your province${theyHold === 1 ? '' : 's'}`);
      if (weHold) parts.push(`you hold ${weHold} of theirs`);
      lines.push(`<span class="dl dl-war">Frozen conflict</span> ${parts.join(' · ')}`);
    }
  }
  const eff = state.diplomacy!.efforts.find((e) => e.country === c && e.target === t);
  if (eff) lines.push(`<span class="dl">Diplomats</span> working since ${escapeHtml(dateOf(eff.since))}`);
  for (const [who, whom, mine] of [
    [c, t, true],
    [t, c, false],
  ] as const) {
    const j = mil.justifications.find((x) => x.country === who && x.target === whom);
    if (!j) continue;
    const done = Math.min(1, (state.day - j.startDay) / Math.max(1, j.readyDay - j.startDay));
    lines.push(
      `<div class="just-row"><span class="${mine ? '' : 'bad'}">${mine ? 'Your case for war' : `${nm}'s case for war on you`}</span><div class="ws-bar prog"><i style="width:${Math.round(done * 100)}%"></i></div><b>${done >= 1 ? 'Ready' : `${Math.max(0, j.readyDay - state.day)} days`}</b></div>`,
    );
  }
  return lines.length ? lines.map((l) => (l.startsWith('<div') ? l : `<div class="dc-line">${l}</div>`)).join('') : '<div class="muted dc-line">No treaties between you.</div>';
}

export function diploCardHtml(state: GameState, world: WorldData, c: string, t: string, reason: WarReason): string {
  if (!state.diplomacy || !state.military || !state.countries[t]?.econ || t === c) return '';
  const v = relationValue(state, c, t);
  const terms = relationTerms(state, c, t);
  const nm = escapeHtml(nameOf(world, t));
  const ans = lastAnswer(state, c, t);
  // Every answer from that day (a pact and a trade deal proposed together both show).
  const answers = ans ? (state.diplomacy.answers ?? []).filter((a) => a.from === c && a.to === t && a.day === ans.day) : [];
  const acts = diploActions(state, world, c, t);
  const row = (a: DiploAction) => {
    const btn = a.queued
      ? `<span class="pending">${a.id.startsWith('propose_') ? 'Sent: the answer comes when the game runs' : 'Ordered: happens when the game runs'}</span>`
      : `<button class="btn btn-small${a.danger ? ' btn-danger' : ''}" data-dact="${a.id}" ${a.disabled ? `disabled title="${escapeHtml(a.disabled)}"` : ''}>${escapeHtml(a.label)}</button>`;
    const likely = a.likely === undefined ? '' : `<i class="${a.likely ? 'good' : 'bad'}">${a.likely ? 'Yes' : 'No'}</i>`;
    const reasonSel =
      a.id === 'justify' && !a.disabled && !a.queued
        ? `<select data-dreason aria-label="Reason">${(Object.keys(REASON_NAMES) as WarReason[]).map((r) => `<option value="${r}" ${r === reason ? 'selected' : ''}>${REASON_NAMES[r]}</option>`).join('')}</select>`
        : '';
    const text = a.disabled ? `<span class="dact-why">${escapeHtml(a.disabled)}</span>` : `${likely}${escapeHtml(a.hint)}${a.tip ? whyIcon(a.tip) : ''}`;
    return `<div class="dact${a.disabled ? ' off' : ''}" data-act-row="${a.id}">${btn}<div class="dact-hint">${reasonSel}${text}</div></div>`;
  };
  return `<div class="sp-sec">Diplomacy with ${nm}</div>
    <div class="dc-rel">
      <b class="rel-big" style="color:${hexCss(lerp(relationColour(v), 0xffffff, 0.35))}">${signed(v)}</b>
      <span class="dc-word">${relationWord(v)} ${whyIcon(`<div class="tip-k">Why relations are ${signed(v)}</div>${termsTipHtml(terms, 'Relations (−100 to +100)', v)}`)}</span>
      <div class="ws-bar dc-bar"><i style="left:${50 + v / 2}%"></i></div>
    </div>
    <div class="dc-links">${linksHtml(state, world, c, t)}</div>
    ${answers.map((a) => answerHtml(world, a)).join('')}
    <div class="dc-acts">${acts.map(row).join('')}</div>`;
}

export interface DiploHooks {
  toast: (text: string, bad?: boolean) => void;
  /** Opens the warning before a war without justification. */
  confirmDeclare: (target: string) => void;
  /** Redraw the card (and the panel) after an order was queued. */
  refresh: () => void;
  reason: () => WarReason;
  setReason: (r: WarReason) => void;
}

export function wireDiploCard(host: HTMLElement, state: GameState, world: WorldData, c: string, t: string, hooks: DiploHooks): void {
  host.querySelector<HTMLSelectElement>('[data-dreason]')?.addEventListener('change', (e) => hooks.setReason((e.target as HTMLSelectElement).value as WarReason));
  const nm = nameOf(world, t);
  host.querySelectorAll<HTMLButtonElement>('[data-dact]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.dact!;
      const send = (o: Order, text: string) => {
        queueOrder(state, o);
        hooks.toast(text);
      };
      if (id === 'improve') send({ kind: 'improve_relations', country: c, target: t, on: true }, `Diplomats sent to ${nm}.`);
      else if (id === 'stop_improve') send({ kind: 'improve_relations', country: c, target: t, on: false }, `Diplomats recalled from ${nm}.`);
      else if (id.startsWith('propose_')) send({ kind: 'propose', country: c, target: t, proposal: id.slice(8) as ProposalKind }, `Proposal sent to ${nm}: the answer comes when the game runs.`);
      else if (id === 'sanction') send({ kind: 'impose_sanctions', country: c, target: t }, `Sanctions on ${nm} ordered.`);
      else if (id === 'lift') send({ kind: 'lift_sanctions', country: c, target: t }, `Our sanctions on ${nm} will be lifted.`);
      else if (id === 'justify') send({ kind: 'justify_war', country: c, target: t, reason: hooks.reason() }, `Justifying a war on ${nm}: ready in ${MIL.justifyDays} days.`);
      else if (id === 'end_alliance') send({ kind: 'end_treaty', country: c, target: t, treaty: 'alliance' }, `Defence pact with ${nm} will end.`);
      else if (id === 'end_trade') send({ kind: 'end_treaty', country: c, target: t, treaty: 'trade_deal' }, `Trade deal with ${nm} will end.`);
      else if (id === 'declare') {
        const ready = state.military!.justifications.some((j) => j.country === c && j.target === t && j.readyDay <= state.day);
        if (!ready) return hooks.confirmDeclare(t);
        send({ kind: 'declare_war', country: c, target: t }, `War on ${nm} declared: it starts when the game runs.`);
      }
      hooks.refresh();
    }),
  );
}

// ---------------------------------------------------------------- war without justification

export function declareWarnHtml(state: GameState, world: WorldData, c: string, t: string): string {
  const nm = escapeHtml(nameOf(world, t));
  const allies = militaryAllies(state, c);
  const theirAllies = militaryAllies(state, t).filter((a) => a !== c && !allies.includes(a));
  const rel = relationValue(state, c, t);
  const j = state.military?.justifications.find((x) => x.country === c && x.target === t);
  const costs = [
    `Approval ${signed(MIL.declareApproval.unjustified)} with every group for 12 months (a justified war: ${signed(MIL.declareApproval.justified)}).`,
    `Stability ${signed(MIL.declareStability.unjustified)} for 12 months.`,
    `Relations ${signed(MIL.declareRelations.everyone)} with every country${theirAllies.length ? ` and ${signed(MIL.declareRelations.targetAllies)} more with ${nm}'s allies` : ''} (now ${signed(rel)} with ${nm}).`,
    theirAllies.length
      ? `${nm}'s allies will join the war: ${theirAllies.slice(0, 8).map((a) => escapeHtml(nameOf(world, a))).join(', ')}${theirAllies.length > 8 ? ` and ${theirAllies.length - 8} more` : ''}.`
      : 'No defence pacts will pull others in.',
    'Friends of theirs may put sanctions on you, and world tension rises.',
  ];
  return `<div class="ev-dialog declare-dialog" role="dialog" aria-label="Declare war without justification">
    <div class="stat-label">Warning · no justification</div>
    <div class="ev-title">Declare war on ${nm}?</div>
    <p class="ev-text">${j ? `Your justification is not ready yet (${j.readyDay - state.day} days left).` : `You have no justification for a war on ${nm}.`} Without one, the war costs much more:</p>
    <ul class="declare-list">${costs.map((x) => `<li>${x}</li>`).join('')}</ul>
    <div class="ev-foot"><span class="muted">${j ? 'Waiting until it is ready makes the war much cheaper.' : `Justifying first takes ${MIL.justifyDays} days.`}</span>
      <span class="rp-btns"><button class="btn btn-small" data-cancel-declare>Cancel</button><button class="btn btn-small btn-danger" data-confirm-declare>Declare war anyway</button></span></div>
  </div>`;
}

// ---------------------------------------------------------------- the Diplomacy panel

export type RelSort = 'high' | 'low' | 'name';
export type RelFilter = 'all' | 'neighbours' | 'treaties' | 'hostile';

export interface RelRow {
  id: string;
  name: string;
  rel: number;
  tags: { t: string; cls: string }[];
}

export function relationRows(state: GameState, world: WorldData, c: string, sort: RelSort, filter: RelFilter, search: string): RelRow[] {
  const d = state.diplomacy!;
  const allies = new Set(militaryAllies(state, c));
  const enemies = new Set(enemiesOf(state, c));
  const near = new Set(d.neighbours[c] ?? []);
  const efforts = new Set(d.efforts.filter((e) => e.country === c).map((e) => e.target));
  const q = search.trim().toLowerCase();
  const rows: RelRow[] = [];
  for (const id of Object.keys(state.countries)) {
    if (id === c || !state.countries[id].econ) continue;
    const name = nameOf(world, id);
    if (q && !name.toLowerCase().includes(q)) continue;
    const tags: RelRow['tags'] = [];
    if (enemies.has(id)) tags.push({ t: 'War', cls: 'dl-war' });
    if (allies.has(id)) tags.push({ t: state.military!.alliances.some((a) => a.id === pactId(c, id)) ? 'Pact' : 'Ally', cls: 'dl-ally' });
    if (tradeDeal(state, c, id)) tags.push({ t: 'Trade', cls: 'dl-trade' });
    if (sanction(state, c, id)) tags.push({ t: 'Sanctioned', cls: 'dl-sanc' });
    if (sanction(state, id, c)) tags.push({ t: 'Sanctions you', cls: 'dl-sanc' });
    if (efforts.has(id)) tags.push({ t: 'Diplomats', cls: '' });
    const treaty = tags.length > 0;
    const rel = relationValue(state, c, id);
    if (filter === 'neighbours' && !near.has(id)) continue;
    if (filter === 'treaties' && !treaty) continue;
    if (filter === 'hostile' && rel > -20) continue;
    rows.push({ id, name, rel, tags });
  }
  rows.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'high' ? b.rel - a.rel || a.name.localeCompare(b.name) : a.rel - b.rel || a.name.localeCompare(b.name)));
  return rows;
}

export interface DiploPanelHooks {
  openCountry: (c: string) => void;
  toast: (text: string, bad?: boolean) => void;
}

const NEWS_KINDS_ALL = new Set(['justify', 'war_declared', 'peace', 'alliance', 'alliance_ended', 'trade_deal', 'trade_deal_ended', 'sanctions', 'sanctions_lifted', 'incident']);

export class DiplomacyPanel implements SidePanel {
  readonly id = 'diplomacy';
  private sort: RelSort = 'high';
  private filter: RelFilter = 'all';
  private search = '';
  private mineOnly = false;
  private top!: HTMLElement;
  private list!: HTMLElement;
  private rest!: HTMLElement;
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
    private readonly world: WorldData,
    private readonly hooks: DiploPanelHooks,
  ) {
    if (!state.diplomacy || !state.military) {
      host.innerHTML = '<div class="sp-head"><div class="panel-title">Diplomacy</div><div class="panel-sub">Diplomacy is not enabled in this game (start a new game from the menu).</div></div>';
      return;
    }
    host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Diplomacy</div>
        <div class="panel-sub">Relations, treaties, sanctions and news. Click a country on the map (or below) to act.</div></div>
      <div data-dp-top></div>
      <div class="sp-sec">Relations with you</div>
      <div class="dp-controls">
        <div class="dp-sort" role="group" aria-label="Sort">
          <button class="mode-btn" data-sort="high" title="Best relations first">Best</button>
          <button class="mode-btn" data-sort="low" title="Worst relations first">Worst</button>
          <button class="mode-btn" data-sort="name" title="By name">A–Z</button>
        </div>
        <select data-filter aria-label="Show">
          <option value="all">All countries</option><option value="neighbours">Neighbours</option><option value="treaties">Treaties and sanctions</option><option value="hostile">Unfriendly (−20 or less)</option>
        </select>
        <input class="dp-search" data-search type="search" placeholder="Find a country" aria-label="Find a country" />
      </div>
      <div class="dp-list" data-dp-list></div>
      <div data-dp-rest></div>`;
    const q = <T extends HTMLElement>(s: string) => host.querySelector<T>(s)!;
    this.top = q('[data-dp-top]');
    this.list = q('[data-dp-list]');
    this.rest = q('[data-dp-rest]');
    host.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach((b) =>
      b.addEventListener('click', () => {
        this.sort = b.dataset.sort as RelSort;
        this.list.scrollTop = 0;
        this.renderList();
      }),
    );
    q<HTMLSelectElement>('[data-filter]').addEventListener('change', (e) => {
      this.filter = (e.target as HTMLSelectElement).value as RelFilter;
      this.list.scrollTop = 0;
      this.renderList();
    });
    q<HTMLInputElement>('[data-search]').addEventListener('input', (e) => {
      this.search = (e.target as HTMLInputElement).value;
      this.renderList();
    });
    this.list.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-open-country]');
      if (b) this.hooks.openCountry(b.dataset.openCountry!);
    });
    this.rest.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const open = el.closest<HTMLElement>('[data-open-country]');
      const stop = el.closest<HTMLElement>('[data-stop-effort]');
      if (stop) {
        queueOrder(this.state, { kind: 'improve_relations', country: this.country, target: stop.dataset.stopEffort!, on: false });
        this.hooks.toast(`Diplomats recalled from ${nameOf(this.world, stop.dataset.stopEffort!)}.`);
        stop.replaceWith(Object.assign(document.createElement('span'), { className: 'pending', textContent: 'Recalled' }));
      } else if (open) this.hooks.openCountry(open.dataset.openCountry!);
    });
    this.rest.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.matches('[data-dp-mine]')) {
        this.mineOnly = el.checked;
        this.renderRest();
      }
    });
    this.update();
  }

  update() {
    if (!this.state.diplomacy || !this.top) return;
    this.renderTop();
    this.renderList();
    this.renderRest();
  }

  private renderTop() {
    const { state, country: c, world } = this;
    const d = state.diplomacy!;
    const e = state.countries[c].econ!;
    const used = d.efforts.filter((x) => x.country === c).length;
    const slots = effortSlots(state, c);
    const deals = d.tradeDeals.filter((t) => t.a === c || t.b === c).length;
    const g = e.diplo?.growth ?? 0;
    const answers = (d.answers ?? []).filter((a) => a.from === c).slice(-4).reverse();
    this.top.innerHTML = `
      <div class="totals totals-3">
        <div class="tot" title="Diplomats improving relations now / how many you have (a better diplomacy indicator gives more)"><div class="stat-label">Diplomats</div><div class="tot-v">${used} / ${slots}</div><div class="stat-sub">+${effortGain(state, c).toFixed(1)} a month each</div></div>
        <div class="tot" title="Trade deals in force"><div class="stat-label">Trade deals</div><div class="tot-v">${deals}</div><div class="stat-sub">max effect +${DIPLO.econ.tradeMax}</div></div>
        <div class="tot dp-tot" title="Growth effect of trade deals and sanctions"><div class="stat-label">Growth ${whyIcon(`<div class="tip-k">Trade deals and sanctions (growth points)</div>${(e.diplo?.terms ?? []).map((t) => `<div class="tip-row"><span>${escapeHtml(t.label)}</span><b>${signed1(t.value)}</b></div>`).join('') || '<div class="muted">No effect yet.</div>'}`)}</div><div class="tot-v ${g > 0.05 ? 'good' : g < -0.05 ? 'bad' : ''}">${signed1(g)}</div><div class="stat-sub">points a year</div></div>
      </div>
      ${answers.length ? `<div class="sp-sec">Answers to your proposals</div>${answers.map((a) => answerHtml(world, a)).join('')}` : ''}`;
  }

  private renderList() {
    const { state, country: c, world } = this;
    this.host.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach((b) => b.classList.toggle('on', b.dataset.sort === this.sort));
    const rows = relationRows(state, world, c, this.sort, this.filter, this.search);
    const scroll = this.list.scrollTop;
    this.list.innerHTML = rows.length
      ? rows
          .map(
            (r) =>
              `<button class="dp-row" data-open-country="${r.id}" title="Open ${escapeHtml(r.name)}"><span class="dp-name">${escapeHtml(r.name)}</span><span class="dp-tags">${r.tags.map((t) => `<span class="dl ${t.cls}">${t.t}</span>`).join('')}</span>${relChip(r.rel)}</button>`,
          )
          .join('')
      : '<div class="muted dp-empty">No country matches.</div>';
    this.list.scrollTop = scroll;
  }

  private renderRest() {
    const { state, country: c, world } = this;
    const d = state.diplomacy!;
    const mil = state.military!;
    const link = (x: string) => `<button class="link-btn" data-open-country="${x}">${escapeHtml(nameOf(world, x))}</button>`;
    const list = (xs: string[], empty: string) => (xs.length ? xs.map(link).join(', ') : `<span class="muted">${empty}</span>`);
    const allies = militaryAllies(state, c);
    const pacts = allies.filter((a) => mil.alliances.some((x) => x.id === pactId(c, a)));
    const blocs = mil.alliances.filter((a) => !a.id.startsWith('PACT_') && a.members.includes(c)).map((a) => escapeHtml(this.world.blocById.get(a.id)?.name ?? a.id) + (a.military ? ' (military)' : ''));
    const deals = d.tradeDeals.filter((t) => t.a === c || t.b === c).map((t) => (t.a === c ? t.b : t.a));
    const ours = d.sanctions.filter((s) => s.by === c).map((s) => s.target);
    const onUs = d.sanctions.filter((s) => s.target === c).map((s) => s.by);
    const efforts = d.efforts.filter((e) => e.country === c);
    const myJ = mil.justifications.filter((j) => j.country === c);
    const onMe = mil.justifications.filter((j) => j.target === c);
    const jrow = (j: (typeof myJ)[number], who: string, mine: boolean) => {
      const done = Math.min(1, (state.day - j.startDay) / Math.max(1, j.readyDay - j.startDay));
      return `<div class="just-row"><span>${mine ? '' : '<b class="bad">Against you:</b> '}${link(who)} <span class="muted">(${escapeHtml(REASON_NAMES[j.reason] ?? j.reason)})</span></span><div class="ws-bar prog"><i style="width:${Math.round(done * 100)}%"></i></div><b>${done >= 1 ? 'Ready' : `${Math.max(0, j.readyDay - state.day)} days`}</b></div>`;
    };
    const news = [...d.log].reverse().filter((n) => NEWS_KINDS_ALL.has(n.kind) && (!this.mineOnly || n.a === c || n.b === c)).slice(0, 30);
    this.rest.innerHTML = `
      <div class="sp-sec">Your treaties</div>
      <div class="dp-treaty"><span class="dl dl-ally">Allies</span> ${list(allies, 'No military allies.')}</div>
      ${pacts.length ? `<div class="dp-treaty"><span class="dl dl-ally">Defence pacts</span> ${list(pacts, '')}</div>` : ''}
      <div class="dp-treaty"><span class="dl">Blocs</span> ${blocs.length ? blocs.join(', ') : '<span class="muted">None.</span>'}</div>
      <div class="dp-treaty"><span class="dl dl-trade">Trade deals</span> ${list(deals, 'None yet.')}</div>
      <div class="dp-treaty"><span class="dl dl-sanc">Your sanctions on</span> ${list(ours, 'Nobody.')}</div>
      <div class="dp-treaty"><span class="dl dl-sanc">Sanctions on you from</span> ${list(onUs, 'Nobody.')}</div>
      <div class="sp-sec">Diplomats at work</div>
      ${
        efforts.length
          ? efforts.map((e) => `<div class="dp-effort"><span>${link(e.target)} ${relChip(relationValue(state, c, e.target))}</span><button class="btn btn-small" data-stop-effort="${e.target}">Recall</button></div>`).join('')
          : '<div class="muted">None. Use "Improve relations" on a country\'s card.</div>'
      }
      <div class="sp-sec">War justifications</div>
      ${myJ.length || onMe.length ? [...myJ.map((j) => jrow(j, j.target, true)), ...onMe.map((j) => jrow(j, j.country, false))].join('') : '<div class="muted">None.</div>'}
      <div class="sp-sec pol-hist-head">World diplomacy news <label class="check"><input type="checkbox" data-dp-mine ${this.mineOnly ? 'checked' : ''}/> Only about you</label></div>
      <div class="dp-news">${
        news.length
          ? news.map((n) => `<div class="pol-news${n.a === c || n.b === c ? ' mine' : ''} k-${n.kind}"><span class="muted">${escapeHtml(dateOf(n.day))}</span> ${escapeHtml(n.text)}</div>`).join('')
          : '<div class="muted">No news yet: AI countries act on the 1st of each month.</div>'
      }</div>`;
  }
}

/** Diplomacy news worth the world ticker (AI wars, peace and ceasefires, pacts, sanctions). */
export function tickerDiploNews(state: GameState): { day: number; text: string } | null {
  const log = state.diplomacy?.log ?? [];
  for (let i = log.length - 1; i >= 0; i--) {
    const n = log[i];
    if (['war_declared', 'peace', 'alliance', 'sanctions'].includes(n.kind)) return { day: n.day, text: n.text };
  }
  return null;
}
