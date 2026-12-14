// Rework item 9 (design v0.3 §6): missiles and strikes.
//
// - Four missile types (§6.2) with ESTIMATED starting stocks (from the procurement budget and techs; real
//   stock numbers are secret, so none are used) and missile plants that build a chosen mix (§6.3).
// - Interception (§6.4): air-defence cover of a province 1 − Π(1 − c) (own sites 60% a level, neighbours 30%),
//   daily capacity 10 per site level; stopped = min(n, capacity left) × cover × type factor.
// - Damage (§6.5) on buildings / infrastructure / sites / divisions / air bases / fleets; strikes on cities
//   add civilian harm (rally in the target country, relations with everyone).
// - Nuclear deterrence (§6.6): capitals of nuclear powers are never occupied (military/combat.ts), the AI
//   stops at the deterrence line (20% of a nuclear power's land), strikes on their capitals raise world
//   tension, and a nuclear alert once per war. No nuclear use is ever modelled.
// - AI strikes once a week per warring country, AI builds air defence at war; strike damage counts in the
//   war score's sea/air part.
// Deterministic: no random numbers at all (the preview is exactly what happens if nothing changes first).

import type { GameState } from '../state';
import { clamp, hashSeeds } from '../util';
import { activeWars, capitalOf, enemyMap, friendSet } from '../military/map';
import { NUCLEAR, UNITS } from '../military/rules';
import type { WarMil } from '../military/types';
import { pushEvent } from '../orders';
import { changeRelationValue } from '../diplomacy/relations';
import { hasTech } from '../navair';
import { kmBetween } from '../navair/zones';
import { addMod } from '../politics/mods';
import { SITES, sitesIn } from '../resources/sites';
import { canStartProject, startProject } from '../economy/projects';
import { BUILDING_RULES, PROJECT_BY_ID } from '../defs';
import type { InfraKind } from '../defs';

export type MType = 'drone' | 'cruise' | 'srbm' | 'lrbm';
export const MTYPES: MType[] = ['drone', 'cruise', 'srbm', 'lrbm'];
export type Mix = 'drone' | 'cruise' | 'ballistic';

/** §6.2 (game values): range km, cost each at price level 1 (US$ M), damage, interception factor (§6.4). */
export const MISSILE: Record<MType, { name: string; short: string; range: number; costM: number; damage: number; stopFactor: number; note: string }> = {
  drone: { name: 'Strike drone', short: 'Drones', range: 1500, costM: 0.05, damage: 1, stopFactor: 0.9, note: 'cheap, slow, easy to stop' },
  cruise: { name: 'Cruise missile', short: 'Cruise', range: 1500, costM: 1.5, damage: 4, stopFactor: 0.6, note: 'flies low, harder to see' },
  srbm: { name: 'Short-range ballistic', short: 'Short ballistic', range: 500, costM: 1.0, damage: 4, stopFactor: 0.5, note: 'fast' },
  lrbm: { name: 'Medium/long-range ballistic', short: 'Long ballistic', range: 3500, costM: 5, damage: 6, stopFactor: 0.3, note: 'very hard to stop' },
};

export const MSL = {
  /** §6.4: cover per air-defence site level in its own province / in land neighbours (same holder). */
  siteCover: 0.6,
  siteCoverNb: 0.3,
  /** §6.4: incoming missiles a site level can engage per day (neighbours' sites count half). */
  capPerLevel: 10,
  /** Fleets defend themselves: cover and daily capacity per fleet. */
  fleetCover: 0.5,
  fleetCap: 10,
  /** §6.3: per plant level a month. */
  perLevel: { drone: 20, cruise: 4, ballistic: 2 } as Record<Mix, number>,
  /** §6.5: per damage point. */
  buildingCond: 0.02,
  siteCut: 0.02,
  siteMonths: 3,
  divOrg: 0.03,
  divStr: 0.005,
  fleetStr: 0.01,
  wingStr: 0.01,
  /** Troops in the field are spread out: at most this many damage points per division per strike. */
  divMaxPoints: 2,
  /** Repair of damaged buildings without an infrastructure kind (share a month; the §2.4 rate). */
  repairPerMonth: 0.02,
  /** Lowest condition strikes can push a kind, a building or a site to. */
  minCond: 0.1,
  /** §6.5 civilian harm: relations −2 per hit on a city, ×2 (so −4), with every country not on the attacker's side; at most this per strike. */
  cityRelPerHit: 4,
  cityRelCap: 30,
  /** Rally: target country +5 stability for 6 months (refreshed, not stacked). */
  rallyStability: 5,
  rallyMonths: 6,
  /** §6.6 strike on a nuclear power's capital, nuclear alert. */
  nukeCapTension: 20,
  nukeCapRel: -15,
  alertWeariness: 15,
  alertTension: 25,
  alertRel: -20,
  /** §6.6 deterrence line: the AI stops advancing when its side holds this share of a nuclear power's land. */
  deterrenceLine: 0.2,
  /** AI: strike every this many days (offset per country); salvo = this share of the stock of the type. */
  aiEveryDays: 7,
  aiSalvoShare: 0.05,
  aiSalvoMax: 60,
  /** Estimated starting stocks per US$1 billion a year of procurement (with the tech). */
  startPerBn: { drone: 40, cruise: 6, srbm: 3, lrbm: 1 } as Record<MType, number>,
  /** Estimated starting missile plant levels: one per this much procurement (US$ bn a year), max 5. */
  plantPerBn: 10,
  /** Strike reports kept. */
  logMax: 80,
};

/** Countries with a ballistic missile programme besides the nuclear powers (estimated list; medium/long range also needs it). */
export const BALLISTIC_PROGRAMMES = [...NUCLEAR, 'IRN'];

export interface MissileCountry {
  /** Stock of each type. The starting numbers are estimated. */
  stock: Record<MType, number>;
  /** What the plants build. */
  mix: Mix;
  /** Built last month. */
  made: number;
  /** Wars in which this country declared a nuclear alert. */
  alerts?: string[];
}

export type TargetKind = 'city' | 'power' | 'transport' | 'building' | 'site' | 'troops' | 'airbase' | 'fleet';

export interface StrikeTarget {
  kind: TargetKind;
  /** Province (for a fleet: its sea area). */
  prov: number;
  /** Building id, site index or fleet id. */
  ref?: string | number;
}

export interface StrikeReport {
  seq: number;
  day: number;
  by: string;
  target: string;
  t: StrikeTarget;
  label: string;
  type: MType;
  n: number;
  stopped: number;
  hits: number;
  dmg: number;
  /** What happened, in words. */
  result: string;
  civ: number;
}

export interface MissileState {
  countries: Record<string, MissileCountry>;
  /** Damage 0–1 of buildings without an infrastructure kind, key "province:building". */
  dmg: Record<string, number>;
  /** Site index → condition regained a month (the cut lasts 3 months). */
  siteRec: Record<string, number>;
  /** Interceptions used today per province ("z" + area for fleets). */
  used: Record<string, number>;
  usedDay: number;
  log: StrikeReport[];
  seq: number;
}

export type MissileOrder =
  | { kind: 'launch_strike'; country: string; target: StrikeTarget; type: MType; n: number }
  | { kind: 'set_missile_mix'; country: string; mix: Mix }
  | { kind: 'nuclear_alert'; country: string; war: string };
export const MISSILE_ORDER_KINDS = ['launch_strike', 'set_missile_mix', 'nuclear_alert'];

export { adLevel, heldShareOf, pastDeterrenceLine, DETERRENCE_LINE } from './damage';
import { adLevel, heldShareOf } from './damage';

// ---------------------------------------------------------------- setup

function procurementBn(state: GameState, c: string): number {
  const e = state.countries[c]?.econ;
  if (!e) return 0;
  return ((e.lines.def_procurement?.share ?? 0) * e.gdp) / 100 / 1e9;
}

/** Can this country use / build the type (§6.2 tech gating; ballistic also needs chips, see chipFactor)? */
export function canUse(state: GameState, c: string, t: MType): boolean {
  if (!hasTech(state, c, 'l_drones')) return t === 'srbm' && BALLISTIC_PROGRAMMES.includes(c);
  if (t === 'drone' || t === 'cruise') return true;
  if (t === 'srbm') return true;
  return hasTech(state, c, 'a_hypersonic') || BALLISTIC_PROGRAMMES.includes(c);
}

/** Chips for ballistic missiles: 1 − the chip shortage (home fabs or imports both count). */
export function chipFactor(state: GameState, c: string): number {
  const cr = state.resources?.countries[c];
  if (!cr) return 1;
  return clamp(1 - (cr.short[6] ?? 0), 0, 1);
}

function provsByPop(state: GameState, c: string): number[] {
  const e = state.countries[c]?.econ;
  if (!e) return [];
  return e.provinces.filter((p) => state.provinces[p].controller === c).sort((a, b) => (state.provinces[b].econ?.pop ?? 0) - (state.provinces[a].econ?.pop ?? 0) || a - b);
}

/** New games and old saves: stocks (estimated), plants and air-defence sites (estimated, see status.md run 23). */
export function setupMissiles(state: GameState): void {
  const ms: MissileState = { countries: {}, dmg: {}, siteRec: {}, used: {}, usedDay: -1, log: [], seq: 0 };
  state.missiles = ms;
  for (const c of Object.keys(state.countries).sort()) {
    const e = state.countries[c].econ;
    if (!e) continue;
    const bn = procurementBn(state, c);
    const stock = { drone: 0, cruise: 0, srbm: 0, lrbm: 0 } as Record<MType, number>;
    for (const t of MTYPES) if (canUse(state, c, t)) stock[t] = Math.round(bn * MSL.startPerBn[t]);
    ms.countries[c] = { stock, mix: 'drone', made: 0 };
    const byPop = provsByPop(state, c);
    const cap = capitalOf(state, c);
    const order = cap != null && byPop.includes(cap) ? [cap, ...byPop.filter((p) => p !== cap)] : byPop;
    // Estimated air-defence sites: about one level per ground air-defence point (Stage 6 budget estimate),
    // the capital gets 2 (3 from 8 levels), then the biggest cities one each.
    if (hasTech(state, c, 'l_air_defence') && order.length) {
      const ad = state.navair?.countries[c]?.ad ?? bn / 4;
      let left = clamp(Math.round(ad), 1, 24);
      for (const p of order) {
        if (left <= 0) break;
        const pe = state.provinces[p].econ!;
        if (pe.buildings.air_defence) continue;
        const l = p === order[0] ? Math.min(left, left >= 8 ? 3 : 2) : 1;
        pe.buildings.air_defence = l;
        left -= l;
      }
    }
    // Estimated missile plants: one level per US$10 bn a year of procurement (max 5), in the capital region
    // (the capital province, best defended).
    const plants = clamp(Math.floor(bn / MSL.plantPerBn), 0, 5);
    if (plants > 0 && hasTech(state, c, 'l_drones') && order.length) {
      const p = order[0];
      const pe = state.provinces[p].econ!;
      if (!pe.buildings.missile_plant) pe.buildings.missile_plant = plants;
    }
  }
}

export function ensureMissiles(state: GameState): void {
  if (!state.missiles && state.military && state.navair) setupMissiles(state);
}

// ---------------------------------------------------------------- defence

/** §6.4 cover 0–1 of a province from its own sites (60% a level) and its land neighbours' (30%), same holder. */
export function coverOf(state: GameState, p: number): number {
  const holder = state.provinces[p]?.controller;
  let miss = Math.pow(1 - MSL.siteCover, adLevel(state, p));
  for (const [q, , sea] of state.military?.map.nb[p] ?? []) {
    if (sea || state.provinces[q].controller !== holder) continue;
    const l = adLevel(state, q);
    if (l) miss *= Math.pow(1 - MSL.siteCoverNb, l);
  }
  return 1 - miss;
}

/** §6.4 daily capacity of a province: 10 per site level here, 5 per level next door (same holder). */
export function capacityOf(state: GameState, p: number): number {
  const holder = state.provinces[p]?.controller;
  let cap = MSL.capPerLevel * adLevel(state, p);
  for (const [q, , sea] of state.military?.map.nb[p] ?? []) if (!sea && state.provinces[q].controller === holder) cap += (MSL.capPerLevel / 2) * adLevel(state, q);
  return Math.round(cap);
}

/** The §6.4 formula: stopped = min(n, capacity) × cover × type factor (rounded), hits = n − stopped. */
export function interception(n: number, capacity: number, cover: number, t: MType): { stopped: number; hits: number } {
  const stopped = Math.min(n, Math.round(Math.min(n, Math.max(0, capacity)) * cover * MISSILE[t].stopFactor));
  return { stopped, hits: n - stopped };
}

function usedKey(t: StrikeTarget): string {
  return t.kind === 'fleet' ? `z${t.prov}` : String(t.prov);
}

function usedToday(state: GameState, key: string): number {
  const ms = state.missiles!;
  if (ms.usedDay !== state.day) return 0;
  return ms.used[key] ?? 0;
}

// ---------------------------------------------------------------- targets

/** Who is hit by a strike on this target (the holder of the province, or the fleet's country). */
export function targetOwner(state: GameState, t: StrikeTarget): string | null {
  if (t.kind === 'fleet') return state.navair?.fleets.find((f) => f.id === t.ref)?.country ?? null;
  return state.provinces[t.prov]?.controller ?? null;
}

const KIND_OF: Record<string, InfraKind | null> = {};
function buildingKind(id: string): InfraKind | null {
  if (!(id in KIND_OF)) KIND_OF[id] = (PROJECT_BY_ID[id]?.kind as InfraKind | null | undefined) ?? null;
  return KIND_OF[id];
}

export function buildingName(id: string): string {
  return PROJECT_BY_ID[id]?.name ?? id;
}

function provName(state: GameState, p: number): string {
  return state.provinces[p]?.econ?.name ?? `province ${p}`;
}

export function targetLabel(state: GameState, t: StrikeTarget): string {
  const pn = provName(state, t.prov);
  switch (t.kind) {
    case 'city':
      return `${pn} (city)`;
    case 'power':
      return `Power grid and plants, ${pn}`;
    case 'transport':
      return `Rail, roads and ports, ${pn}`;
    case 'building':
      return `${buildingName(String(t.ref))}, ${pn}`;
    case 'site':
      return `${SITES[Number(t.ref)]?.name ?? 'Site'}, ${pn}`;
    case 'troops':
      return `Troops in ${pn}`;
    case 'airbase':
      return `Air base, ${pn}`;
    case 'fleet': {
      const f = state.navair?.fleets.find((x) => x.id === t.ref);
      return `${f?.name ?? 'Fleet'} (${state.navair?.zones[t.prov]?.name ?? 'at sea'})`;
    }
  }
}

/** Every target in a province (or the fleets in a sea area) that country c could strike. */
export function targetsIn(state: GameState, c: string, prov: number): StrikeTarget[] {
  const out: StrikeTarget[] = [];
  const p = state.provinces[prov];
  const pe = p?.econ;
  if (!p || p.controller === c) return out;
  out.push({ kind: 'troops', prov });
  if (pe) {
    for (const id of Object.keys(pe.buildings).sort()) if (pe.buildings[id] > 0) out.push({ kind: 'building', prov, ref: id });
    out.push({ kind: 'power', prov }, { kind: 'transport', prov });
  }
  if (state.resources?.sites) for (const i of sitesIn(prov)) if (state.resources.sites[i]?.level > 0) out.push({ kind: 'site', prov, ref: i });
  if (state.navair?.wings.some((w) => w.base === prov && w.country === p.controller)) out.push({ kind: 'airbase', prov });
  if (pe) out.push({ kind: 'city', prov });
  return out;
}

export function fleetTargets(state: GameState, c: string): StrikeTarget[] {
  const en = enemyMap(state).get(c);
  if (!en || !state.navair) return [];
  return state.navair.fleets.filter((f) => en.has(f.country) && f.days === 0).map((f) => ({ kind: 'fleet' as const, prov: f.zone, ref: f.id }));
}

/** Distance (km) from the target to the nearest province c holds, or to one of its fleets at sea (cruise and drones). */
export function rangeTo(state: GameState, c: string, t: StrikeTarget, type: MType): number {
  const nav = state.navair;
  if (!nav) return Infinity;
  const [lon, lat] = t.kind === 'fleet' ? [nav.zones[t.prov]?.lon ?? 0, nav.zones[t.prov]?.lat ?? 0] : [nav.plon[t.prov], nav.plat[t.prov]];
  let best = Infinity;
  for (const p of heldBy(state, c)) best = Math.min(best, kmBetween(lon, lat, nav.plon[p], nav.plat[p]));
  if (type === 'cruise' || type === 'drone')
    for (const f of nav.fleets) if (f.country === c && f.days === 0 && !f.port) best = Math.min(best, kmBetween(lon, lat, nav.zones[f.zone].lon, nav.zones[f.zone].lat));
  return best;
}

const heldCache = new WeakMap<GameState, { day: number; m: Map<string, number[]> }>();
function heldBy(state: GameState, c: string): number[] {
  let h = heldCache.get(state);
  if (!h || h.day !== state.day) heldCache.set(state, (h = { day: state.day, m: new Map() }));
  let l = h.m.get(c);
  if (!l) {
    l = [];
    for (let i = 0; i < state.provinces.length; i++) if (state.provinces[i].controller === c) l.push(i);
    h.m.set(c, l);
  }
  return l;
}

/** Is a province the capital of a nuclear power? */
export function nuclearCapital(state: GameState, p: number): boolean {
  const o = state.provinces[p]?.owner;
  return !!o && NUCLEAR.includes(o) && capitalOf(state, o) === p;
}

// ---------------------------------------------------------------- preview

export interface StrikePreview {
  ok: boolean;
  why: string | null;
  label: string;
  owner: string | null;
  km: number;
  cover: number;
  capacity: number;
  stopped: number;
  hits: number;
  dmg: number;
  /** Expected damage in words. */
  effect: string;
  /** Diplomatic cost in words (empty = none). */
  diplo: string[];
  city: boolean;
}

function coverFor(state: GameState, t: StrikeTarget): { cover: number; capacity: number } {
  if (t.kind === 'fleet') return { cover: MSL.fleetCover, capacity: MSL.fleetCap - usedToday(state, usedKey(t)) };
  return { cover: coverOf(state, t.prov), capacity: capacityOf(state, t.prov) - usedToday(state, usedKey(t)) };
}

/** Expected result of a salvo (§6.1: how many get through, expected damage, diplomatic cost). */
export function previewStrike(state: GameState, c: string, t: StrikeTarget, type: MType, n: number): StrikePreview {
  const owner = targetOwner(state, t);
  const label = targetLabel(state, t);
  const base: StrikePreview = { ok: false, why: null, label, owner, km: 0, cover: 0, capacity: 0, stopped: 0, hits: 0, dmg: 0, effect: '', diplo: [], city: t.kind === 'city' };
  const ms = state.missiles?.countries[c];
  if (!ms) return { ...base, why: 'Missiles are not part of this game' };
  if (!owner) return { ...base, why: 'No target there' };
  if (!enemyMap(state).get(c)?.has(owner)) return { ...base, why: 'You can only strike countries you are at war with' };
  if (!canUse(state, c, type)) return { ...base, why: `${MISSILE[type].name}s need research (${type === 'lrbm' ? 'Hypersonic missiles' : 'Combat drones'})` };
  n = Math.floor(n);
  if (n < 1) return { ...base, why: 'Pick a salvo of at least 1' };
  if (ms.stock[type] < n) return { ...base, why: `Only ${ms.stock[type]} ${MISSILE[type].short.toLowerCase()} in stock` };
  const km = rangeTo(state, c, t, type);
  if (km > MISSILE[type].range) return { ...base, km, why: `Out of range: ${Math.round(km)} km (range ${MISSILE[type].range.toLocaleString('en-US')} km)` };
  const { cover, capacity } = coverFor(state, t);
  const { stopped, hits } = interception(n, capacity, cover, type);
  const dmg = hits * MISSILE[type].damage;
  const diplo: string[] = [];
  if (t.kind === 'city') {
    diplo.push(`Civilian harm: relations −${Math.min(MSL.cityRelCap, MSL.cityRelPerHit * hits)} with every country not on your side`);
    diplo.push(`${state.countries[owner]?.econ?.name ?? owner} rallies: stability +${MSL.rallyStability} for ${MSL.rallyMonths} months`);
  }
  if (nuclearCapital(state, t.prov) && t.kind !== 'fleet') diplo.push(`Strike on a nuclear power's capital: world tension +${MSL.nukeCapTension}, relations ${MSL.nukeCapRel} with everyone`);
  return { ...base, ok: true, km, cover, capacity: Math.max(0, capacity), stopped, hits, dmg, effect: effectText(state, t, dmg), diplo };
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

function effectText(state: GameState, t: StrikeTarget, dmg: number): string {
  if (dmg <= 0) return 'No damage';
  const pe = state.provinces[t.prov]?.econ;
  switch (t.kind) {
    case 'city':
      return `Homes and services hit: social and transport condition −${pct(Math.min(0.9, dmg * 0.01))}`;
    case 'power':
    case 'transport': {
      const k = t.kind as InfraKind;
      const c0 = pe?.cond[k] ?? 1;
      return `${BUILDING_RULES.kindNames[k]} condition ${pct(c0)} → ${pct(Math.max(MSL.minCond, c0 - kindPer(pe, k) * dmg))}`;
    }
    case 'building': {
      const id = String(t.ref);
      const k = buildingKind(id);
      if (k) {
        const c0 = pe?.cond[k] ?? 1;
        return `${BUILDING_RULES.kindNames[k]} condition ${pct(c0)} → ${pct(Math.max(MSL.minCond, c0 - kindPer(pe, k) * dmg))}`;
      }
      const d0 = state.missiles?.dmg[`${t.prov}:${id}`] ?? 0;
      const d1 = Math.min(1 - MSL.minCond, d0 + bldPer(state, t.prov, id) * dmg);
      return `${buildingName(id)} condition ${pct(1 - d0)} → ${pct(1 - d1)}${id === 'air_defence' ? ' (less cover)' : id === 'missile_plant' ? ' (builds less)' : ''}`;
    }
    case 'site': {
      const s = state.resources?.sites?.[Number(t.ref)];
      const c0 = s?.condition ?? 1;
      return `Output ${pct(c0)} → ${pct(Math.max(MSL.minCond, c0 - MSL.siteCut * dmg))} for ${MSL.siteMonths} months`;
    }
    case 'troops': {
      const n = targetDivs(state, t).length;
      if (!n) return 'No troops there now';
      return `${n} division${n === 1 ? '' : 's'}: organisation −${pct(MSL.divOrg * Math.min(MSL.divMaxPoints, dmg / n))}, strength −${pct(MSL.divStr * Math.min(MSL.divMaxPoints, dmg / n))} each`;
    }
    case 'airbase': {
      const n = targetWings(state, t).length;
      return n ? `${n} air wing${n === 1 ? '' : 's'}: strength −${pct(Math.min(0.9, (MSL.wingStr * dmg) / n))} each` : 'No aircraft there now';
    }
    case 'fleet':
      return `Fleet strength −${pct(Math.min(0.9, MSL.fleetStr * dmg))}`;
  }
}

function targetDivs(state: GameState, t: StrikeTarget) {
  const holder = state.provinces[t.prov]?.controller;
  const fr = friendSet(state, holder);
  return (state.military?.divisions ?? []).filter((d) => d.prov === t.prov && fr.has(d.country));
}
function targetWings(state: GameState, t: StrikeTarget) {
  const holder = state.provinces[t.prov]?.controller;
  return (state.navair?.wings ?? []).filter((w) => w.base === t.prov && w.country === holder);
}

/**
 * §6.5 "condition −2% a point", spread over the size of what is hit (run 23 choice): an infrastructure kind
 * loses 2% × 5 ÷ its level (level 5 or less: the full 2%; level 10: 1%), a building 2% ÷ its level.
 */
export function kindPer(pe: { kinds: Record<InfraKind, number> } | undefined, k: InfraKind): number {
  return (MSL.buildingCond * 5) / Math.max(5, pe?.kinds[k] ?? 5);
}
export function bldPer(state: GameState, p: number, id: string): number {
  return MSL.buildingCond / Math.max(1, state.provinces[p]?.econ?.buildings?.[id] ?? 1);
}

// ---------------------------------------------------------------- launch

function warBetween(state: GameState, a: string, b: string): { id: string; mil: WarMil; aSide: 'A' | 'B' } | null {
  for (const w of activeWars(state)) {
    if (w.mil.sideA.includes(a) && w.mil.sideB.includes(b)) return { ...w, aSide: 'A' };
    if (w.mil.sideB.includes(a) && w.mil.sideA.includes(b)) return { ...w, aSide: 'B' };
  }
  return null;
}

/** Launch a salvo now. Returns the report, or a reason it could not be launched. */
export function launchStrike(state: GameState, c: string, t: StrikeTarget, type: MType, n: number): StrikeReport | string {
  const pv = previewStrike(state, c, t, type, n);
  if (!pv.ok) return pv.why ?? 'Cannot strike';
  const ms = state.missiles!;
  n = Math.floor(n);
  ms.countries[c].stock[type] -= n;
  if (ms.usedDay !== state.day) ((ms.used = {}), (ms.usedDay = state.day));
  const key = usedKey(t);
  ms.used[key] = (ms.used[key] ?? 0) + Math.min(n, pv.capacity);
  const owner = pv.owner!;
  applyDamage(state, t, pv.dmg);
  let civ = 0;
  if (t.kind === 'city' && pv.hits > 0) {
    civ = pv.hits;
    const fr = friendSet(state, c);
    const rel = -Math.min(MSL.cityRelCap, MSL.cityRelPerHit * pv.hits);
    for (const x of Object.keys(state.countries).sort()) if (!fr.has(x) && state.countries[x].econ) changeRelationValue(state, c, x, rel);
    const pol = state.countries[owner]?.pol;
    if (pol && !(pol.mods ?? []).some((m) => m.key === 'missile_rally' && m.left > MSL.rallyMonths / 2)) {
      if (pol.mods) pol.mods = pol.mods.filter((m) => m.key !== 'missile_rally');
      addMod(pol, 'missile_rally', 'Rally after missile strikes on our cities', 'stability', MSL.rallyStability, MSL.rallyMonths);
    }
  }
  if (t.kind !== 'fleet' && nuclearCapital(state, t.prov)) {
    if (state.military) state.military.tension = Math.min(100, state.military.tension + MSL.nukeCapTension);
    for (const x of Object.keys(state.countries).sort()) if (x !== c && state.countries[x].econ) changeRelationValue(state, c, x, MSL.nukeCapRel);
  }
  const w = warBetween(state, c, owner);
  if (w) {
    if (w.aSide === 'A') w.mil.strikeA = (w.mil.strikeA ?? 0) + pv.dmg;
    else w.mil.strikeB = (w.mil.strikeB ?? 0) + pv.dmg;
  }
  ms.seq += 1;
  const rep: StrikeReport = { seq: ms.seq, day: state.day, by: c, target: owner, t, label: pv.label, type, n, stopped: pv.stopped, hits: pv.hits, dmg: pv.dmg, result: pv.effect, civ };
  ms.log.push(rep);
  if (ms.log.length > MSL.logMax) ms.log.splice(0, ms.log.length - MSL.logMax);
  return rep;
}

/** §6.5: apply `dmg` damage points to a target. */
export function applyDamage(state: GameState, t: StrikeTarget, dmg: number): void {
  if (dmg <= 0) return;
  const ms = state.missiles!;
  const pe = state.provinces[t.prov]?.econ;
  const cut = (k: InfraKind, per: number) => {
    if (pe) pe.cond[k] = Math.max(MSL.minCond, Math.min(pe.cond[k], 1) - per * dmg);
  };
  switch (t.kind) {
    case 'city':
      cut('social', 0.01);
      cut('transport', 0.01);
      return;
    case 'power':
    case 'transport':
      return cut(t.kind, kindPer(pe, t.kind));
    case 'building': {
      const id = String(t.ref);
      const k = buildingKind(id);
      if (k) return cut(k, kindPer(pe, k));
      const key = `${t.prov}:${id}`;
      ms.dmg[key] = Math.min(1 - MSL.minCond, (ms.dmg[key] ?? 0) + bldPer(state, t.prov, id) * dmg);
      return;
    }
    case 'site': {
      const s = state.resources?.sites?.[Number(t.ref)];
      if (!s) return;
      s.condition = Math.max(MSL.minCond, s.condition - MSL.siteCut * dmg);
      ms.siteRec[String(t.ref)] = (1 - s.condition) / MSL.siteMonths;
      return;
    }
    case 'troops': {
      const divs = targetDivs(state, t);
      if (!divs.length) return;
      const per = Math.min(MSL.divMaxPoints, dmg / divs.length);
      for (const d of divs) {
        d.org = Math.max(0, d.org - MSL.divOrg * per * UNITS[d.type].org);
        d.str = Math.max(0.05, d.str - MSL.divStr * per);
      }
      return;
    }
    case 'airbase': {
      const ws = targetWings(state, t);
      if (!ws.length) return;
      const per = dmg / ws.length;
      for (const w of ws) w.str = Math.max(0.05, w.str * (1 - Math.min(0.9, MSL.wingStr * per)));
      return;
    }
    case 'fleet': {
      const f = state.navair?.fleets.find((x) => x.id === t.ref);
      if (f) f.str = Math.max(0.05, f.str * (1 - Math.min(0.9, MSL.fleetStr * dmg)));
      return;
    }
  }
}

// ---------------------------------------------------------------- production

/** Plant levels (after strike damage) of a country. */
export function plantLevels(state: GameState, c: string): number {
  let L = 0;
  for (const p of state.countries[c]?.econ?.provinces ?? []) {
    const l = state.provinces[p].econ?.buildings?.missile_plant ?? 0;
    if (l && state.provinces[p].controller === c) L += l * (1 - (state.missiles?.dmg[`${p}:missile_plant`] ?? 0));
  }
  return L;
}

/** What the plants make a month with this mix: type and count (ballistic: long range when allowed, chips needed). */
export function monthlyOutput(state: GameState, c: string, mix: Mix): { type: MType; n: number; why: string | null } {
  const L = plantLevels(state, c);
  const fund = clamp(state.military?.countries[c]?.funding ?? 1, 0, 1);
  if (mix === 'ballistic') {
    const type: MType = canUse(state, c, 'lrbm') ? 'lrbm' : 'srbm';
    if (!canUse(state, c, type)) return { type, n: 0, why: 'Needs research (Combat drones)' };
    const chips = chipFactor(state, c);
    return { type, n: Math.floor(L * MSL.perLevel.ballistic * fund * chips), why: chips < 0.99 ? `Chips short: ${Math.round(chips * 100)}% of the output` : null };
  }
  if (!canUse(state, c, mix)) return { type: mix, n: 0, why: 'Needs research (Combat drones)' };
  return { type: mix, n: Math.floor(L * MSL.perLevel[mix] * fund), why: null };
}

// ---------------------------------------------------------------- AI

function aiTargets(state: GameState, c: string, en: Set<string>): { t: StrikeTarget; score: number }[] {
  const out: { t: StrikeTarget; score: number }[] = [];
  const mil = state.military!;
  const cand = new Set<number>();
  // Front provinces (enemy-held neighbours of ours), the enemies' biggest cities and their plants / AD sites.
  for (const p of heldBy(state, c)) for (const [q] of mil.map.nb[p]) if (en.has(state.provinces[q].controller)) cand.add(q);
  for (const e of [...en].sort()) {
    const big = provsByPop(state, e).slice(0, 8);
    for (const p of big) cand.add(p);
    for (const p of state.countries[e]?.econ?.provinces ?? []) {
      const b = state.provinces[p].econ?.buildings;
      if (b && (b.air_defence || b.missile_plant) && en.has(state.provinces[p].controller)) cand.add(p);
    }
  }
  const front = new Set<number>();
  for (const p of heldBy(state, c)) for (const [q] of mil.map.nb[p]) front.add(q);
  for (const p of [...cand].sort((a, b) => a - b)) {
    const pr = state.provinces[p];
    if (!en.has(pr.controller) || nuclearCapital(state, p)) continue;
    const pe = pr.econ;
    const cov = coverOf(state, p);
    const f = 1 - 0.5 * cov;
    if (pe?.buildings.air_defence) out.push({ t: { kind: 'building', prov: p, ref: 'air_defence' }, score: (front.has(p) ? 40 : 15) * adLevel(state, p) * f + 5 });
    if (pe?.buildings.missile_plant) out.push({ t: { kind: 'building', prov: p, ref: 'missile_plant' }, score: 30 * plantLvlAt(state, p) * f });
    if (pe) {
      const own = state.countries[pr.controller]?.econ;
      const w = own && own.gdp > 0 ? Math.sqrt(pe.gdp / own.gdp) : 0;
      out.push({ t: { kind: 'power', prov: p }, score: 40 * w * (pe.cond.power - MSL.minCond) * f });
    }
    if (front.has(p)) {
      const divs = mil.divisions.filter((d) => d.prov === p && en.has(d.country)).length;
      if (divs) out.push({ t: { kind: 'troops', prov: p }, score: 1.5 * Math.min(divs, 6) * f });
    }
    if (state.resources?.sites) for (const i of sitesIn(p)) if (state.resources.sites[i].level > 0) out.push({ t: { kind: 'site', prov: p, ref: i }, score: 12 * (state.resources.sites[i].condition - MSL.minCond) * f });
  }
  for (const t of fleetTargets(state, c)) {
    const fl = state.navair!.fleets.find((x) => x.id === t.ref)!;
    out.push({ t, score: 3 * fl.str * (1 - 0.5 * MSL.fleetCover) });
  }
  return out.filter((x) => x.score > 1).sort((a, b) => b.score - a.score);
}

function plantLvlAt(state: GameState, p: number): number {
  return (state.provinces[p].econ?.buildings?.missile_plant ?? 0) * (1 - (state.missiles?.dmg[`${p}:missile_plant`] ?? 0));
}

/** AI: one salvo at the best target in range (most stocked type that reaches it). */
export function aiStrike(state: GameState, c: string): StrikeReport | null {
  const ms = state.missiles?.countries[c];
  const en = enemyMap(state).get(c);
  if (!ms || !en || !en.size) return null;
  const types = MTYPES.filter((t) => ms.stock[t] >= 3).sort((a, b) => ms.stock[b] * MISSILE[b].damage - ms.stock[a] * MISSILE[a].damage || MTYPES.indexOf(a) - MTYPES.indexOf(b));
  if (!types.length) return null;
  const targets = aiTargets(state, c, en).slice(0, 12);
  for (const { t } of targets) {
    for (const type of types) {
      const n = Math.max(3, Math.min(MSL.aiSalvoMax, Math.round(ms.stock[type] * MSL.aiSalvoShare)));
      const pv = previewStrike(state, c, t, type, Math.min(n, ms.stock[type]));
      if (!pv.ok || pv.hits <= 0) continue;
      const r = launchStrike(state, c, t, type, Math.min(n, ms.stock[type]));
      return typeof r === 'string' ? null : r;
    }
  }
  return null;
}

// ---------------------------------------------------------------- daily / monthly

export function missilesDaily(state: GameState): void {
  const ms = state.missiles;
  if (!ms || !state.military) return;
  if (ms.usedDay !== state.day) ((ms.used = {}), (ms.usedDay = state.day));
  const wars = activeWars(state);
  if (!wars.length) return;
  const seen = new Set<string>();
  for (const { mil } of wars)
    for (const c of [...mil.sideA, ...mil.sideB]) {
      if (seen.has(c) || c === state.player || !state.countries[c]?.econ) continue;
      seen.add(c);
      if ((state.day + (hashSeeds(state.seed, c.charCodeAt(0) * 31 + c.charCodeAt(1) * 7 + c.charCodeAt(2)) % MSL.aiEveryDays)) % MSL.aiEveryDays !== 0) continue;
      aiStrike(state, c);
    }
}

export function missilesMonthly(state: GameState): void {
  const ms = state.missiles;
  if (!ms) return;
  // Production (§6.3), paid from the procurement line (scaled by military funding).
  for (const c of Object.keys(ms.countries).sort()) {
    const mc = ms.countries[c];
    if (c !== state.player) mc.mix = aiMix(state, c);
    const out = monthlyOutput(state, c, mc.mix);
    mc.made = out.n;
    mc.stock[out.type] += out.n;
  }
  // Repairs: damaged buildings 2% a month; sites get their output back over 3 months.
  for (const k of Object.keys(ms.dmg)) {
    const v = ms.dmg[k] - MSL.repairPerMonth;
    if (v <= 0) delete ms.dmg[k];
    else ms.dmg[k] = v;
  }
  const sites = state.resources?.sites;
  for (const k of Object.keys(ms.siteRec)) {
    const s = sites?.[Number(k)];
    if (!s) {
      delete ms.siteRec[k];
      continue;
    }
    s.condition = Math.min(1, s.condition + ms.siteRec[k]);
    if (s.condition >= 0.999) ((s.condition = 1), delete ms.siteRec[k]);
  }
  aiAirDefence(state);
  aiNuclearAlert(state);
}

function aiMix(state: GameState, c: string): Mix {
  const m = state.day >= 0 ? Math.floor(state.day / 30) % 3 : 0;
  const order: Mix[] = ['drone', 'cruise', 'ballistic'];
  const pick = order[m];
  return pick === 'ballistic' && chipFactor(state, c) < 0.5 ? 'cruise' : pick;
}

/** AI at war builds air defence: one site at a time, where enemy strikes landed most in the last 90 days, else the capital. */
function aiAirDefence(state: GameState): void {
  const ms = state.missiles!;
  const seen = new Set<string>();
  for (const { mil } of activeWars(state))
    for (const c of [...mil.sideA, ...mil.sideB]) {
      if (seen.has(c) || c === state.player) continue;
      seen.add(c);
      if (state.projects.some((p) => p.country === c && p.type === 'air_defence' && p.status === 'building')) continue;
      const hits = new Map<number, number>();
      for (const r of ms.log) if (r.target === c && r.t.kind !== 'fleet' && state.day - r.day <= 90) hits.set(r.t.prov, (hits.get(r.t.prov) ?? 0) + r.hits);
      const cap = capitalOf(state, c);
      const order = [...hits.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([p]) => p);
      if (cap != null) order.push(cap);
      for (const p of order) {
        if (state.provinces[p].controller !== c) continue;
        if (canStartProject(state, c, 'air_defence', p)) continue;
        startProject(state, c, 'air_defence', p);
        break;
      }
    }
}

/** §6.6: a nuclear power at war that has lost 20% of its land declares a nuclear alert (once per war). */
function aiNuclearAlert(state: GameState): void {
  for (const { id, mil } of activeWars(state))
    for (const c of [mil.sideA[0], mil.sideB[0]]) {
      if (c === state.player || !NUCLEAR.includes(c)) continue;
      if (heldShareOf(state, c) >= MSL.deterrenceLine) nuclearAlert(state, c, id);
    }
}

export function canAlert(state: GameState, c: string, warId: string): string | null {
  if (!NUCLEAR.includes(c)) return 'Only nuclear-armed countries can declare a nuclear alert';
  const w = activeWars(state).find((x) => x.id === warId);
  if (!w || !(w.mil.sideA.includes(c) || w.mil.sideB.includes(c))) return 'Not at war';
  if (state.missiles?.countries[c]?.alerts?.includes(warId)) return 'Already declared in this war';
  return null;
}

/** §6.6 nuclear alert: enemy war weariness +15, world tension +25, relations −20 with everyone. No nuclear use. */
export function nuclearAlert(state: GameState, c: string, warId: string): string | null {
  const why = canAlert(state, c, warId);
  if (why) return why;
  const mc = state.missiles!.countries[c];
  (mc.alerts ??= []).push(warId);
  const w = activeWars(state).find((x) => x.id === warId)!;
  const enemies = w.mil.sideA.includes(c) ? w.mil.sideB : w.mil.sideA;
  const d = state.diplomacy;
  if (d) for (const e of enemies) if (d.countries[e]) d.countries[e].weariness[warId] = (d.countries[e].weariness[warId] ?? 0) + MSL.alertWeariness;
  if (state.military) state.military.tension = Math.min(100, state.military.tension + MSL.alertTension);
  for (const x of Object.keys(state.countries).sort()) if (x !== c && state.countries[x].econ) changeRelationValue(state, c, x, MSL.alertRel);
  pushEvent(state, { day: state.day, country: c, kind: 'war', text: `${state.countries[c].econ?.name ?? c} declares a nuclear alert. World tension rises sharply.` });
  return null;
}

// ---------------------------------------------------------------- orders

export function applyMissileOrder(state: GameState, o: MissileOrder): string | null {
  ensureMissiles(state);
  const ms = state.missiles;
  if (!ms?.countries[o.country]) return 'Missiles are not part of this game';
  if (o.kind === 'set_missile_mix') {
    ms.countries[o.country].mix = o.mix;
    return null;
  }
  if (o.kind === 'nuclear_alert') return nuclearAlert(state, o.country, o.war);
  const r = launchStrike(state, o.country, o.target, o.type, o.n);
  return typeof r === 'string' ? r : null;
}

/** Strike balance of side A (−1…1) for the war score's sea/air part (null = no strikes yet). */
export function strikeBalance(m: WarMil): number | null {
  const a = m.strikeA ?? 0;
  const b = m.strikeB ?? 0;
  if (a + b <= 0) return null;
  return (a - b) / Math.max(50, a + b);
}

/** Rework 9 UI: the best targets for country c (the AI's own list), those some missile in stock can reach. */
export function suggestTargets(state: GameState, c: string, limit = 8): StrikeTarget[] {
  const ms = state.missiles?.countries[c];
  const en = enemyMap(state).get(c);
  if (!ms || !en || !en.size || !state.military) return [];
  const types = MTYPES.filter((t) => ms.stock[t] > 0 && canUse(state, c, t));
  const reach = types.length ? Math.max(...types.map((t) => MISSILE[t].range)) : 0;
  const out: StrikeTarget[] = [];
  for (const { t } of aiTargets(state, c, en)) {
    if (out.length >= limit) break;
    if (out.some((x) => x.kind === t.kind && x.prov === t.prov && x.ref === t.ref)) continue;
    if (rangeTo(state, c, t, 'cruise') <= reach || rangeTo(state, c, t, 'lrbm') <= reach) out.push(t);
  }
  return out;
}

export function targetKey(t: StrikeTarget): string {
  return `${t.kind}|${t.prov}|${t.ref ?? ''}`;
}

export function parseTargetKey(k: string): StrikeTarget {
  const [kind, prov, ref] = k.split('|');
  const t: StrikeTarget = { kind: kind as TargetKind, prov: Number(prov) };
  if (ref !== '') t.ref = kind === 'site' || kind === 'fleet' ? Number(ref) : ref;
  return t;
}
