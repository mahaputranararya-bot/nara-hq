// Player (and later AI) orders. The UI never changes the state directly: it queues orders with
// queueOrder(), and tick() applies them at the start of the next day, in the order they came.
// Money effects follow at the next monthly update (design §3.9.4).

import { LINE_BY_ID, RULES, TAX_NAMES, type TaxId } from './defs';
import { cancelProject, canStartProject, startProject } from './economy/projects';
import type { GameState } from './state';
import { clamp } from './util';
import { canChangeLaw, changeLaw } from './politics/laws';
import { chooseEventOption } from './politics/events';
import { addCardNow, chooseDeskOption } from './desk';
import { budgetSupport, checkText, hasParliament, lawSupport, offerDeal, PARTY_RULES, partyName, reformParliament, type ParliamentCheck } from './politics/parties';
import { lawGateReason } from './politics/laws';
import { ensureStage3 } from './politics/stage3';
import { cancelReform, previewReform, startReform } from './politics/depth';
import { dayToDate } from './calendar';
import { LAW_BY_ID } from './politics/data';
import { applyMilitaryOrder, type MilitaryOrder } from './military/orders';
import { applyDiplomacyOrder, type DiplomacyOrder } from './diplomacy/orders';
import { applyResearchOrder, type ResearchOrder } from './research';
import { applyNavAirOrder, type NavAirOrder } from './navair';
import { applyResourceOrder, type ResourceOrder } from './resources';
import { applyMissileOrder, type MissileOrder } from './missiles';

export type Order =
  // Rework 6b: `deal` = parliament's support was bought by a Desk deal (skips the parliament check).
  | { kind: 'set_tax'; country: string; tax: TaxId; rate: number; deal?: boolean }
  /** Discretionary line: share of GDP in %. */
  | { kind: 'set_line'; country: string; line: string; share: number; deal?: boolean }
  /** Entitlement line: pension/benefit level 0.5–1.5, or fuel subsidy share 0–0.6. */
  | { kind: 'set_entitlement'; country: string; line: string; setting: number; deal?: boolean }
  | { kind: 'start_project'; country: string; type: string; province: number }
  | { kind: 'cancel_project'; country: string; projectId: number }
  | { kind: 'set_autopilot'; country: string; on: boolean }
  /** Stage 3: change a law to a level (index into laws.json levels). */
  | { kind: 'set_law'; country: string; law: string; level: number; deal?: boolean }
  /** Rework 6a: start a constitutional reform toward a neighbouring government type, or call it off. */
  | { kind: 'reform_government'; country: string; target: string; deal?: boolean }
  | { kind: 'cancel_reform'; country: string }
  /** Stage 3: the player's answer to a pending event. */
  | { kind: 'choose_event_option'; country: string; uid: number; option: string }
  /** Rework item 2: the player's answer to a Desk card. */
  | { kind: 'choose_desk_option'; country: string; uid: number; option: string }
  /** Stage 4: recruit, move, justify/declare war, peace (military/orders.ts). */
  | MilitaryOrder
  /** Stage 5: relations, proposals, treaties, sanctions (diplomacy/orders.ts). */
  | DiplomacyOrder
  /** Stage 6: start, queue or remove a technology (research/index.ts). */
  | ResearchOrder
  /** Stage 6: fleets and air wings (navair/index.ts). */
  | NavAirOrder
  /** Stage 6: export ban / export tax per resource (resources/index.ts). */
  | ResourceOrder
  /** Rework item 9: strikes, missile plant mix, nuclear alert (missiles/index.ts). */
  | MissileOrder;

/** Rework 11: an optional listener told when an order is queued (the UI plays the confirm chime). It never
 * changes the game state; with no listener (tests, AI) nothing happens. */
let orderListener: ((order: Order) => void) | null = null;
export function setOrderListener(fn: ((order: Order) => void) | null): void {
  orderListener = fn;
}

export function queueOrder(state: GameState, order: Order): void {
  state.orders.push(order);
  if (orderListener) {
    try {
      orderListener(order);
    } catch {
      /* a listener never breaks the game */
    }
  }
}

/** Discretionary slider range (design §3.9): 0 … max(3 × start, start + 1) % GDP. */
export function lineMaxShare(share0: number): number {
  return Math.max(3 * share0, share0 + 1);
}

function reject(state: GameState, country: string, text: string): void {
  pushEvent(state, { day: state.day, country, kind: 'order_rejected', text });
}

export function pushEvent(state: GameState, e: GameState['events'][number]): void {
  state.events.push(e);
  const max = RULES.coderAdditions.eventsMax;
  if (state.events.length > max) state.events.splice(0, state.events.length - max);
  // Elections and leader changes are also kept in a longer political history (the Politics panel).
  if (state.politics && (e.kind === 'election' || e.kind === 'leader_change')) {
    const news = (state.politics.news ??= []);
    const seq = (state.politics.newsSeq = Math.max(state.politics.newsSeq ?? 0, news.length) + 1);
    news.push({ day: e.day, country: e.country, kind: e.kind, text: e.text, seq });
    if (news.length > NEWS_MAX) news.splice(0, news.length - NEWS_MAX);
  }
}

export const NEWS_MAX = 120;

/**
 * Rework 6b: parliament. In democracies with parties, law changes need more than half of the seats (constitution
 * laws two thirds) and big budget changes need the coalition's majority (thresholds: politics-depth.json
 * parties.budgetThreshold). Returns the reason when blocked; for the player a "make a deal" Desk card is added
 * when one more party could tip the vote.
 */
export function parliamentGate(state: GameState, o: Order): string | null {
  if (!(o.kind === 'set_law' || o.kind === 'set_tax' || o.kind === 'set_line' || o.kind === 'set_entitlement' || o.kind === 'reform_government')) return null;
  if ((o as { deal?: boolean }).deal) return null;
  const c = state.countries[o.country];
  const pol = c?.pol;
  const econ = c?.econ;
  if (!pol || !econ || !hasParliament(pol)) return null;
  const T = PARTY_RULES.budgetThreshold;
  let chk: ParliamentCheck | null = null;
  let what = '';
  let except: string | null = null;
  switch (o.kind) {
    case 'set_law': {
      const def = LAW_BY_ID[o.law];
      if (!def || !def.levels[o.level] || pol.laws?.[o.law]?.level === o.level) return null;
      chk = lawSupport(pol, o.law, o.level);
      what = `${def.name}: ${def.levels[o.level].name}`;
      except = o.law;
      break;
    }
    case 'set_tax': {
      const t = econ.taxes[o.tax];
      if (!t || !Number.isFinite(o.rate) || Math.abs(o.rate - t.rate) < T.taxPoints) return null;
      chk = budgetSupport(pol);
      what = `${TAX_NAMES[o.tax]} ${t.rate.toFixed(0)}% → ${o.rate.toFixed(0)}%`;
      break;
    }
    case 'set_line': {
      const l = econ.lines[o.line];
      if (!l || !Number.isFinite(o.share) || Math.abs(o.share - l.share) < Math.max(T.lineMinShare, T.lineRelative * l.share)) return null;
      chk = budgetSupport(pol);
      what = `${LINE_BY_ID[o.line]?.name ?? o.line} budget ${l.share.toFixed(2)}% → ${o.share.toFixed(2)}% of GDP`;
      break;
    }
    case 'set_entitlement': {
      const l = econ.lines[o.line];
      if (!l || !Number.isFinite(o.setting) || Math.abs(o.setting - l.setting) < T.entitlement) return null;
      chk = budgetSupport(pol);
      what = `${LINE_BY_ID[o.line]?.name ?? o.line} ${l.setting.toFixed(2)} → ${o.setting.toFixed(2)}`;
      break;
    }
    case 'reform_government':
      chk = reformParliament(pol, o.target);
      what = 'the constitutional reform';
      break;
  }
  if (!chk || chk.ok) return null;
  const why = checkText(chk, what);
  const isPlayer = o.country === state.player && !c.autopilot;
  if (isPlayer && chk.dealParty) {
    const d = dayToDate(state.day);
    const mi = (d.year - 2025) * 12 + d.month - 1;
    if (offerDeal(state, pol, chk, o, what, except, (law, lv) => !lawGateReason(pol, law, lv), mi)) {
      if (addCardNow(state, 'desk_parliament_deal')) {
        const p = pol.parties!.list.find((x) => x.id === chk!.dealParty)!;
        return `${why}. ${partyName(p)} could tip it: see the deal on the Desk`;
      }
      pol.parties!.deal = null;
    }
  }
  return chk.dealParty ? `${why}. The Desk is full, so no deal can be offered now` : `${why}. No single party can tip it`;
}

/** Applies one order. Returns null when applied, or the reason it was rejected. */
export function applyOrder(state: GameState, o: Order): string | null {
  const c = state.countries[o.country];
  const econ = c?.econ;
  if (!c || !econ) return `${o.country}: no simulated economy`;
  const blocked = o.kind !== 'reform_government' ? parliamentGate(state, o) : null;
  if (blocked) return blocked;
  switch (o.kind) {
    case 'set_tax': {
      const r = RULES.economy.taxes[o.tax];
      if (!r || !Number.isFinite(o.rate)) return 'Unknown tax or bad rate';
      econ.taxes[o.tax].rate = clamp(o.rate, r.min, r.max);
      return null;
    }
    case 'set_line': {
      const line = econ.lines[o.line];
      if (!line || LINE_BY_ID[o.line]?.kind !== 'discretionary' || !Number.isFinite(o.share)) return 'Not a discretionary budget line';
      line.share = line.setting = clamp(o.share, 0, lineMaxShare(line.share0));
      return null;
    }
    case 'set_entitlement': {
      const line = econ.lines[o.line];
      const def = LINE_BY_ID[o.line];
      if (!line || def?.kind !== 'entitlement' || !def.setting || !Number.isFinite(o.setting)) return 'Not an entitlement line';
      line.setting = clamp(o.setting, def.setting.min, def.setting.max);
      return null;
    }
    case 'start_project': {
      const why = canStartProject(state, o.country, o.type, o.province);
      if (why) return why;
      startProject(state, o.country, o.type, o.province);
      return null;
    }
    case 'cancel_project': {
      const p = state.projects.find((x) => x.id === o.projectId);
      if (!p || p.country !== o.country || p.status === 'cancelled') return 'No such project';
      cancelProject(state, p);
      return null;
    }
    case 'set_autopilot':
      c.autopilot = o.on;
      return null;
    case 'reform_government': {
      ensureStage3(state);
      // Other checks first (their reasons matter more); then the 2/3 vote, which may offer a deal.
      const pv = previewReform(state, o.country, o.target, true);
      if (!pv) return 'No politics for this country';
      if (!pv.allowed) return pv.reasons[0];
      const blockedReform = parliamentGate(state, o);
      if (blockedReform) return blockedReform;
      return startReform(state, o.country, o.target, true);
    }
    case 'cancel_reform':
      return cancelReform(state, o.country);
    case 'set_law': {
      ensureStage3(state);
      const d = dayToDate(state.day);
      const mi = (d.year - 2025) * 12 + d.month - 1;
      const why = canChangeLaw(state, o.country, o.law, o.level, mi);
      if (why) return why;
      changeLaw(state, o.country, c.pol!, o.law, o.level, mi);
      pushEvent(state, { day: state.day, country: o.country, kind: 'law_changed', text: `Law changed: ${LAW_BY_ID[o.law].name} -> ${LAW_BY_ID[o.law].levels[o.level].name}` });
      return null;
    }
    case 'choose_event_option':
      return chooseEventOption(state, o.country, o.uid, o.option);
    case 'choose_desk_option':
      return chooseDeskOption(state, o.country, o.uid, o.option);
    case 'improve_relations':
    case 'propose':
    case 'end_treaty':
    case 'impose_sanctions':
    case 'lift_sanctions':
      return applyDiplomacyOrder(state, o);
    case 'research':
      return applyResearchOrder(state, o);
    case 'move_fleet':
    case 'fleet_port':
    case 'air_mission':
    case 'rebase_wing':
    case 'build_fleet':
    case 'build_wing':
    case 'close_strait':
      return applyNavAirOrder(state, o);
    case 'launch_strike':
    case 'set_missile_mix':
    case 'nuclear_alert':
      return applyMissileOrder(state, o);
    case 'set_trade_policy':
    case 'build_site':
      return applyResourceOrder(state, o);
    default:
      return applyMilitaryOrder(state, o);
  }
}

/** Applies and clears the queue. Rejected orders become events with the reason. */
export function applyOrders(state: GameState): void {
  if (state.orders.length === 0) return;
  const orders = state.orders;
  state.orders = [];
  for (const o of orders) {
    const why = applyOrder(state, o);
    if (why) reject(state, o.country, `${o.kind === 'set_tax' ? TAX_NAMES[o.tax] : o.kind}: ${why}`);
  }
}
