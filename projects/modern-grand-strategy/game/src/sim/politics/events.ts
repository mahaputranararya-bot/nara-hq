// Events engine (events.md): monthly triggers, mean time to happen, cooldowns, yearly limits,
// player choices (pending until an order arrives) and AI choices by weight. Historical events fire
// on their date when the game setting is on.

import { addProvinceInfra } from '../economy/infra';
import { GROUP_IDS, INDICATOR_IDS, LINE_BY_ID, RULES, TAX_IDS, type GroupId, type IndicatorId, type TaxId } from '../defs';
import type { PoliticsState } from '../economy/types';
import { lineMaxShare, pushEvent } from '../orders';
import { nextFloat, seedRng, type RngState } from '../rng';
import type { GameState } from '../state';
import { clamp, hashSeeds } from '../util';
import { checkCondition } from './conditions';
import { EVENTS, EVENT_BY_ID, type EventDef, type EventOption } from './data';
import { setLeader } from './elections';
import { addMod } from './mods';
import type { EventMemory, PendingEvent } from './types';
import { nameInList } from '../provinceNames';

const SAME_CATEGORY_MONTHS = 3;
const DEFAULT_COOLDOWN = 24;
const PLAYER_DEADLINE_DAYS = 30;

export function emptyMemory(year: number): EventMemory {
  return { last: {}, lastCategory: {}, year, count: 0, flags: [], relations: [] };
}

/** Monthly chance from mean time to happen: p = 1 − 0.5^(1/MTTH). */
export function monthlyChance(mtth: number): number {
  return 1 - Math.pow(0.5, 1 / Math.max(0.1, mtth));
}

export function effectiveMtth(state: GameState, id: string, e: EventDef, year: number): number {
  let m = e.mtthMonths;
  for (const mod of e.mtthModifiers ?? []) if (checkCondition(state, id, mod.if, year)) m *= mod.factor;
  return m;
}

/** Rework item 2b (design v0.3 §1.5): the player's events come this much sooner (MTTH × factor), so a
 * normal year has about 3-8 of them (the cap is 8, §1.6). AI countries keep the base timing. */
export const PLAYER_MTTH_FACTOR = 0.35;

function isPlayer(state: GameState, id: string): boolean {
  return id === state.player && !state.countries[id].autopilot;
}

/** Events that could fire this month for the country (trigger true, not on cooldown), shortest MTTH first. */
export function eligibleEvents(state: GameState, id: string, pol: PoliticsState, mi: number, year: number): { e: EventDef; mtth: number }[] {
  const mem = pol.ev!;
  const out: { e: EventDef; mtth: number }[] = [];
  for (const e of EVENTS) {
    if (e.historical) continue;
    const last = mem.last[e.id];
    if (last !== undefined && (e.oncePerGame || mi - last < (e.cooldownMonths ?? DEFAULT_COOLDOWN))) continue;
    const lc = mem.lastCategory[e.category];
    if (lc !== undefined && mi - lc < SAME_CATEGORY_MONTHS) continue;
    if (!checkCondition(state, id, e.trigger, year)) continue;
    out.push({ e, mtth: effectiveMtth(state, id, e, year) });
  }
  out.sort((a, b) => a.mtth - b.mtth || a.e.id.localeCompare(b.e.id));
  return out;
}

/** Runs on the 1st: at most one event per country per month, within the yearly limit. */
export function eventsMonthly(state: GameState, id: string, pol: PoliticsState, mi: number, year: number, rng: RngState): EventDef | null {
  const mem = (pol.ev ??= emptyMemory(year));
  if (mem.year !== year) {
    mem.year = year;
    mem.count = 0;
  }
  const settings = state.politics!.settings;
  const max = isPlayer(state, id) ? settings.maxEventsPlayer : settings.maxEventsAi;
  if (mem.count >= max) return null;
  if (state.politics!.pending.some((p) => p.country === id)) return null;
  const f = isPlayer(state, id) ? PLAYER_MTTH_FACTOR : 1;
  for (const { e, mtth } of eligibleEvents(state, id, pol, mi, year)) {
    if (nextFloat(rng) >= monthlyChance(mtth * f)) continue;
    mem.count += 1;
    mem.last[e.id] = mi;
    mem.lastCategory[e.category] = mi;
    state.politics!.stats.events += 1;
    fireEvent(state, id, pol, e, rng);
    return e;
  }
  return null;
}

/** Picks the province, then either waits for the player's choice or lets the AI choose. */
export function fireEvent(state: GameState, id: string, pol: PoliticsState, e: EventDef, rng: RngState): void {
  const province = pickProvince(state, id, e, rng);
  const pname = province !== null ? (state.provinces[province].econ?.name ?? '') : '';
  const text = e.text.replace(/\{province\}/g, pname);
  if (isPlayer(state, id)) {
    const wp = state.politics!;
    wp.pending.push({
      uid: wp.nextUid++,
      country: id,
      event: e.id,
      title: e.title,
      text,
      province,
      day: state.day,
      deadline: state.day + PLAYER_DEADLINE_DAYS,
      options: e.options.map((o) => ({ id: o.id, text: o.text })),
    });
    pushEvent(state, { day: state.day, country: id, kind: 'event_pending', text: `${e.title}: your decision is needed.` });
    return;
  }
  const opt = aiChoice(state, id, e, rng);
  applyOption(state, id, pol, e, opt, province);
}

export function aiChoice(state: GameState, id: string, e: EventDef, rng: RngState | null): EventOption {
  const year = 2025 + Math.floor(state.day / 365.25);
  const w = e.options.map((o) => {
    let v = o.aiWeight;
    for (const m of o.aiModifiers ?? []) if (checkCondition(state, id, m.if, year)) v *= m.factor;
    return Math.max(0, v);
  });
  const total = w.reduce((a, b) => a + b, 0);
  if (!rng || total <= 0) return e.options[w.indexOf(Math.max(...w))];
  let r = nextFloat(rng) * total;
  for (let i = 0; i < w.length; i++) {
    r -= w[i];
    if (r < 0) return e.options[i];
  }
  return e.options[e.options.length - 1];
}

function pickProvince(state: GameState, id: string, e: EventDef, rng: RngState): number | null {
  const t = e.province;
  if (!t) return null;
  const econ = state.countries[id].econ!;
  let list = econ.provinces.filter((i) => state.provinces[i].econ);
  const pe = (i: number) => state.provinces[i].econ!;
  if (typeof t === 'object') list = list.filter((i) => nameInList(pe(i).name, t.names));
  else if (t === 'random_coastal') list = list.filter((i) => pe(i).coastal);
  else if (t === 'random_rural') list = list.filter((i) => pe(i).urban < 0.5);
  else if (t === 'capital' || t === 'largest_city') {
    // No capital province in the data yet: the province with the most city dwellers stands in.
    if (t === 'capital' && econ.capitalProvince !== null) return econ.capitalProvince;
    let best: number | null = null;
    for (const i of list) if (best === null || pe(i).pop * pe(i).urban > pe(best).pop * pe(best).urban) best = i;
    return best;
  }
  if (list.length === 0) list = econ.provinces.filter((i) => state.provinces[i].econ);
  if (list.length === 0) return null;
  if (typeof t === 'object') return list[Math.floor(nextFloat(rng) * list.length)];
  let total = 0;
  for (const i of list) total += pe(i).pop;
  let r = nextFloat(rng) * total;
  for (const i of list) {
    r -= pe(i).pop;
    if (r < 0) return i;
  }
  return list[list.length - 1];
}

/** Rework 6a: events whose options run engine code (coup, revolution), keyed by event id. */
export const SPECIAL_HANDLERS: Record<string, (state: GameState, id: string, optionId: string) => void> = {};

/** Applies one option's effects (events.md §7) with the engine's ids. */
export function applyOption(state: GameState, id: string, pol: PoliticsState, e: EventDef, o: EventOption, province: number | null, labelPrefix = 'Event'): void {
  const econ = state.countries[id].econ!;
  const fx = o.effects;
  const fade = o.fadeMonths ?? 12;
  const label = `${labelPrefix}: ${e.title}`;
  for (const [g, v] of Object.entries(fx.mood ?? {})) if (GROUP_IDS.includes(g as GroupId)) addMod(pol, `event_${e.id}`, label, g as GroupId, v ?? 0, fade);
  if (fx.stability) addMod(pol, `event_${e.id}`, label, 'stability', fx.stability, fade);
  if (fx.growth) econ.growth.cycle += fx.growth;
  if (fx.inflation) econ.inflation.shockEvent = (econ.inflation.shockEvent ?? 0) + fx.inflation;
  if (fx.unemployment) {
    const U = RULES.economy.unemployment;
    econ.unemployment.value = clamp(econ.unemployment.value + fx.unemployment, U.min, U.max);
  }
  if (fx.costPctGdp) econ.eventCost = (econ.eventCost ?? 0) + (fx.costPctGdp / 100) * econ.gdp;
  for (const [lid, pct] of Object.entries(fx.lines ?? {})) {
    const l = econ.lines[lid];
    const def = LINE_BY_ID[lid];
    if (!l || !def) continue;
    const f = 1 + pct / 100;
    if (def.kind === 'discretionary') l.share = l.setting = clamp(l.setting * f, 0, lineMaxShare(l.share0));
    else if (def.setting) l.setting = clamp(l.setting * f, def.setting.min, def.setting.max);
  }
  for (const [t, pts] of Object.entries(fx.taxes ?? {})) {
    if (!TAX_IDS.includes(t as TaxId)) continue;
    const r = RULES.economy.taxes[t as TaxId];
    econ.taxes[t as TaxId].rate = clamp(econ.taxes[t as TaxId].rate + (pts ?? 0), r.min, r.max);
  }
  for (const [k, v] of Object.entries(fx.indicators ?? {})) {
    // Infrastructure is rebuilt from the provinces every month, so a direct change only lasts until then.
    if (!INDICATOR_IDS.includes(k as IndicatorId)) continue;
    const ind = econ.indicators[k as IndicatorId];
    ind.value = clamp(ind.value + (v ?? 0), 0, 100);
  }
  if (fx.province && province !== null) {
    const p = state.provinces[province].econ;
    if (p) {
      if (fx.province.infra) addProvinceInfra(p, fx.province.infra);
      if (fx.province.gdpPct) {
        // One province's loss or gain is capped at 1% of national GDP (small and one-province countries).
        const d = clamp(p.gdp * (fx.province.gdpPct / 100), -0.01 * econ.gdp, 0.01 * econ.gdp);
        p.gdp += d;
        econ.gdp += d; // national GDP stays the sum of its provinces
      }
    }
  }
  for (const [type, dp] of Object.entries(fx.projectProgress ?? {})) {
    const proj = state.projects.find((p) => p.country === id && p.type === type && p.status === 'building');
    if (!proj) continue;
    proj.daysBuilt = clamp(Math.round(proj.daysBuilt + dp * proj.buildDays), 0, proj.buildDays - 1);
    proj.progress = proj.daysBuilt / proj.buildDays;
  }
  const mem = (pol.ev ??= emptyMemory(2025));
  for (const r of fx.relations ?? []) {
    mem.relations.push({ with: r.with, change: r.change });
    if (mem.relations.length > 20) mem.relations.shift();
  }
  if (fx.setFlag && !mem.flags.includes(fx.setFlag)) mem.flags.push(fx.setFlag);
  if (fx.clearFlag) mem.flags = mem.flags.filter((f) => f !== fx.clearFlag);
  if (fx.leader !== undefined && fx.leader !== '$leader') setLeader(state, id, pol, fx.leader ?? { name: null, title: null, party: null }, e.title);
  if (fx.newLeader) setLeader(state, id, pol, { name: null, title: null, party: null }, e.title);
  const name = econ.name;
  pushEvent(state, { day: state.day, country: id, kind: 'event', text: `${name}: ${e.title} - "${o.text}".` });
  SPECIAL_HANDLERS[e.id]?.(state, id, o.id);
}

/** The player's answer (an order). Returns the reason when it cannot be applied. */
export function chooseEventOption(state: GameState, country: string, uid: number, optionId: string): string | null {
  const wp = state.politics;
  const i = wp?.pending.findIndex((p) => p.uid === uid && p.country === country) ?? -1;
  if (!wp || i < 0) return 'No such event waiting';
  const p = wp.pending[i];
  const e = EVENT_BY_ID[p.event];
  const o = e?.options.find((x) => x.id === optionId);
  const pol = state.countries[country]?.pol;
  if (!e || !o || !pol) return 'No such option';
  wp.pending.splice(i, 1);
  applyOption(state, country, pol, e, o, p.province);
  return null;
}

/** Every day: ignored player events take the highest-weight option after 30 days; historical events on their date. */
export function eventsDaily(state: GameState, year: number, month: number, day: number): void {
  const wp = state.politics!;
  for (const p of [...wp.pending]) {
    if (state.day < p.deadline) continue;
    const e = EVENT_BY_ID[p.event];
    const pol = state.countries[p.country]?.pol;
    wp.pending = wp.pending.filter((x) => x.uid !== p.uid);
    if (e && pol) applyOption(state, p.country, pol, e, aiChoice(state, p.country, e, null), p.province);
  }
  if (!wp.settings.historicalEvents) return;
  const today = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  for (const e of EVENTS) {
    if (!e.historical || wp.historicalDone.includes(e.id) || !e.trigger.date) continue;
    if (today < historicalDay(e.trigger.date, e.datePrecision)) continue;
    wp.historicalDone.push(e.id);
    for (const id of e.trigger.countries ?? []) {
      const pol = state.countries[id]?.pol;
      if (!pol) continue;
      // Historical events do not count towards the yearly limits (events.md §5).
      const monthOnly = e.datePrecision === 'month';
      const seq0 = wp.newsSeq ?? 0;
      if (isPlayer(state, id)) {
        fireEvent(state, id, pol, e, seedRng(hashSeeds(state.seed, state.day, 17)));
        const p = wp.pending.find((x) => x.country === id && x.event === e.id);
        if (p && monthOnly) p.monthOnly = true;
      } else {
        applyOption(state, id, pol, e, aiChoice(state, id, e, null), null);
        if (monthOnly) {
          for (const n of wp.news ?? []) if ((n.seq ?? 0) > seq0 && n.country === id) n.monthOnly = true;
          if (pol.leader && pol.leader.since === state.day) pol.leader.monthOnly = true;
        }
      }
    }
  }
}

/** 'YYYY-MM' fires on the last day of that month; 'YYYY-MM-DD' on that day. */
export function historicalDay(date: string, precision?: string): string {
  if (date.length === 10 && precision !== 'month') return date;
  const [y, m] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, '0')}-${last}`;
}

export type { PendingEvent };
