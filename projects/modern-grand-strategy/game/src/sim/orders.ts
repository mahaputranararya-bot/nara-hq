// Player (and later AI) orders. The UI never changes the state directly: it queues orders with
// queueOrder(), and tick() applies them at the start of the next day, in the order they came.
// Money effects follow at the next monthly update (design §3.9.4).

import { LINE_BY_ID, RULES, TAX_NAMES, type TaxId } from './defs';
import { cancelProject, canStartProject, startProject } from './economy/projects';
import type { GameState } from './state';
import { clamp } from './util';
import { canChangeLaw, changeLaw } from './politics/laws';
import { chooseEventOption } from './politics/events';
import { chooseDeskOption } from './desk';
import { ensureStage3 } from './politics/stage3';
import { cancelReform, startReform } from './politics/depth';
import { dayToDate } from './calendar';
import { LAW_BY_ID } from './politics/data';
import { applyMilitaryOrder, type MilitaryOrder } from './military/orders';
import { applyDiplomacyOrder, type DiplomacyOrder } from './diplomacy/orders';
import { applyResearchOrder, type ResearchOrder } from './research';
import { applyNavAirOrder, type NavAirOrder } from './navair';
import { applyResourceOrder, type ResourceOrder } from './resources';

export type Order =
  | { kind: 'set_tax'; country: string; tax: TaxId; rate: number }
  /** Discretionary line: share of GDP in %. */
  | { kind: 'set_line'; country: string; line: string; share: number }
  /** Entitlement line: pension/benefit level 0.5–1.5, or fuel subsidy share 0–0.6. */
  | { kind: 'set_entitlement'; country: string; line: string; setting: number }
  | { kind: 'start_project'; country: string; type: string; province: number }
  | { kind: 'cancel_project'; country: string; projectId: number }
  | { kind: 'set_autopilot'; country: string; on: boolean }
  /** Stage 3: change a law to a level (index into laws.json levels). */
  | { kind: 'set_law'; country: string; law: string; level: number }
  /** Rework 6a: start a constitutional reform toward a neighbouring government type, or call it off. */
  | { kind: 'reform_government'; country: string; target: string }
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
  | ResourceOrder;

export function queueOrder(state: GameState, order: Order): void {
  state.orders.push(order);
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

/** Applies one order. Returns null when applied, or the reason it was rejected. */
export function applyOrder(state: GameState, o: Order): string | null {
  const c = state.countries[o.country];
  const econ = c?.econ;
  if (!c || !econ) return `${o.country}: no simulated economy`;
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
    case 'reform_government':
      ensureStage3(state);
      return startReform(state, o.country, o.target);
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
      return applyNavAirOrder(state, o);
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
