// Stage 6 navy and air force (design §3.6): fleets in sea zones, air wings at air bases, naval supremacy,
// landings and sea supply that need it, blockades, air superiority over each country's airspace (a land
// combat bonus), strikes, upkeep and building from the Navy / Air force / Procurement budget lines, techs,
// and the AI. Runs only when the scenario option `navy` is on (new games from the menu, loaded older saves).
// Deterministic: random numbers only from hashes of the seed, day and ids.

import { nextFloat, seedRng } from '../rng';
import type { GameState } from '../state';
import { clamp, hashSeeds } from '../util';
import { activeWars, capitalOf, enemyMap, friendSet } from '../military/map';
import { UNITS } from '../military/rules';
import type { MilitaryMapInput } from '../military/types';
import { pushEvent } from '../orders';
import { changeRelationValue } from '../diplomacy/relations';
import { startTechs } from '../research';
import { AD_TECH, AIR_TECH, FORWARD, NAV, NAVAL_TECH, NO_JETS_Q, NO_PATROL_Q, SEA, ordinal } from './rules';
import type { AirMission, AirWing, CountryNavAir, Fleet, NavAirState, NavLogEntry, SeaZone } from './types';
import { buildZones, kmBetween, millerToLat } from './zones';
import { airAi, navalAi } from './ai';
import { hasGraph, provAreas, routeTable, seaDistances, seaPath, straitAllowed, type RouteInfo } from './sea';
import { RESOURCES } from '../resources/data';
import { assignWingRegions, pickRegion, regionCover as regionCoverOf, regionFE, regionInRange, regionMissionBlock, regionOf, regionOwner, regionsOf, setupAirRegions, shareOf, wingRegionNow } from './air';

export * from './types';
export { NAV, NAVAL_TECH, AIR_TECH, AD_TECH, SEA } from './rules';
export * from './sea';
export { ZONE_LIST, kmBetween } from './zones';
export { landingZones } from './ai';
export * from './air';

export type NavAirOrder =
  | { kind: 'move_fleet'; country: string; fleet: number; zone: number }
  | { kind: 'fleet_port'; country: string; fleet: number; port: boolean }
  | { kind: 'air_mission'; country: string; wing: number; mission: AirMission; target?: string | null; zone?: number; region?: number }
  | { kind: 'rebase_wing'; country: string; wing: number; province: number }
  | { kind: 'build_fleet'; country: string; zone: number }
  | { kind: 'build_wing'; country: string; province: number }
  /** Rework 7a: close (or open) a strait / canal you rule. */
  | { kind: 'close_strait'; country: string; zone: number; close: boolean };

export const NAVAIR_ORDER_KINDS = ['move_fleet', 'fleet_port', 'air_mission', 'rebase_wing', 'build_fleet', 'build_wing', 'close_strait'];

// ---------------------------------------------------------------- caches (pure functions of the state)

interface WarCache {
  key: string;
  enemies: Map<string, Set<string>>;
  friends: Map<string, Set<string>>;
}
const warCache = new WeakMap<GameState, WarCache>();

function warKey(state: GameState): string {
  let k = `${state.day}`;
  for (const w of state.wars) if (w.mil && !w.mil.ended) k += `|${w.id}:${w.mil.sideA.length}:${w.mil.sideB.length}`;
  return k;
}

function wc(state: GameState): WarCache {
  const key = warKey(state);
  let c = warCache.get(state);
  if (!c || c.key !== key) {
    c = { key, enemies: enemyMap(state), friends: new Map() };
    warCache.set(state, c);
  }
  return c;
}

export function enemiesOf(state: GameState, c: string): Set<string> {
  return wc(state).enemies.get(c) ?? EMPTY;
}
const EMPTY = new Set<string>();

export function friendsOf(state: GameState, c: string): Set<string> {
  const w = wc(state);
  let s = w.friends.get(c);
  if (!s) w.friends.set(c, (s = friendSet(state, c)));
  return s;
}

const techCache = new WeakMap<GameState, Map<string, Set<string>>>();
/** Has the country got this tech (research on: its list; research off: the 2025 start list)? */
export function hasTech(state: GameState, c: string, t: string): boolean {
  const r = state.research?.countries[c];
  if (r) return r.done[t] !== undefined;
  let m = techCache.get(state);
  if (!m) techCache.set(state, (m = new Map()));
  let s = m.get(c);
  if (!s) m.set(c, (s = new Set(startTechs(state, c))));
  return s.has(t);
}

const rangeCache = new WeakMap<NavAirState, Map<string, number>>();
/** Shortest distance (km) from a province to any province of a country. */
function kmToCountry(state: GameState, from: number, c: string): number {
  const nav = state.navair!;
  let m = rangeCache.get(nav);
  if (!m) rangeCache.set(nav, (m = new Map()));
  const k = `${from}|${c}`;
  const hit = m.get(k);
  if (hit !== undefined) return hit;
  let best = Infinity;
  const provs = state.countries[c]?.econ?.provinces ?? state.provinces.map((p, i) => (p.owner === c ? i : -1)).filter((i) => i >= 0);
  for (const p of provs) best = Math.min(best, kmBetween(nav.plon[from], nav.plat[from], nav.plon[p], nav.plat[p]));
  m.set(k, best);
  return best;
}

export function zoneKm(state: GameState, a: number, b: number): number {
  const z = state.navair!.zones;
  return kmBetween(z[a].lon, z[a].lat, z[b].lon, z[b].lat);
}

export function travelDays(state: GameState, a: number, b: number): number {
  if (a === b) return 0;
  const nav = state.navair!;
  if (hasGraph(nav)) {
    const p = seaPath(nav, a, b);
    if (!p) return Infinity;
    return Math.max(1, Math.ceil((p.km * SEA.graphDetour) / NAV.fleetKmPerDay));
  }
  return Math.max(1, Math.ceil((zoneKm(state, a, b) * NAV.detour) / NAV.fleetKmPerDay));
}

// ---------------------------------------------------------------- setup

function emptyCountry(): CountryNavAir {
  return { navyPrice: 0, airPrice: 0, navyFunding: 1, airFunding: 1, navyQ: 1, airQ: 1, range: NAV.rangeKm, adCut: 0, ad: 0, navyPool: 0, airPool: 0, blockade: 0, blockade0: 0, bombed: 0, pay: 0, navy0: 0, air0: 0 };
}

/** Zones of a country's coast, biggest coastal economy first. */
export function homeZones(state: GameState, c: string): number[] {
  return [...homeZoneGdp(state, c).entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([z]) => z);
}

/** Coastal economy of a country per zone (a province on several seas counts fully for its main sea, half for others). */
export function homeZoneGdp(state: GameState, c: string): Map<number, number> {
  const nav = state.navair!;
  const gdp = new Map<number, number>();
  const pa = provAreas(nav);
  for (const p of state.countries[c]?.econ?.provinces ?? []) {
    const zs = pa.get(p);
    if (!zs) continue;
    // Rework 7a: a province on several seas counts for each (its main sea first).
    for (const z of zs) gdp.set(z, (gdp.get(z) ?? 0) + ((state.provinces[p].econ?.gdp ?? 0) + 1) * (z === nav.provZone[p] ? 1 : 0.5));
  }
  return gdp;
}

/** Air bases: the capital, then held border and coastal provinces with the biggest economies. */
export function airBases(state: GameState, c: string): number[] {
  const mil = state.military!;
  const cap = capitalOf(state, c);
  const held = (state.countries[c]?.econ?.provinces ?? []).filter((i) => state.provinces[i].controller === c);
  const rest = held
    .filter((i) => i !== cap && (mil.map.nb[i].some(([q, , sea]) => !sea && state.provinces[q].owner !== c) || state.provinces[i].econ?.coastal))
    .sort((a, b) => (state.provinces[b].econ?.gdp ?? 0) - (state.provinces[a].econ?.gdp ?? 0) || a - b);
  const out = cap !== null && state.provinces[cap]?.controller === c ? [cap, ...rest] : rest.length ? rest : held.slice(0, 1);
  return out.slice(0, 4);
}

function newFleet(state: GameState, c: string, zone: number, str: number): Fleet {
  const nav = state.navair!;
  const n = nav.fleets.filter((f) => f.country === c).length + 1;
  const r = state.countries[c]?.econ?.indicators.military_readiness.value ?? 50;
  const f: Fleet = { id: nav.nextId++, country: c, name: `${ordinal(n)} Fleet`, zone, home: zone, to: zone, days: 0, str, eq: r / 100, org: 1, port: false, fighting: 0 };
  // Names stay unique after losses.
  while (nav.fleets.some((x) => x.country === c && x.name === f.name)) f.name = `${ordinal(Number.parseInt(f.name) + 1)} Fleet`;
  nav.fleets.push(f);
  return f;
}

function newWing(state: GameState, c: string, base: number, str: number): AirWing {
  const nav = state.navair!;
  const n = nav.wings.filter((w) => w.country === c).length + 1;
  const r = state.countries[c]?.econ?.indicators.military_readiness.value ?? 50;
  const w: AirWing = { id: nav.nextId++, country: c, name: `${ordinal(n)} Air Wing`, base, str, eq: r / 100, mission: 'defend', target: null, zone: -1, fighting: 0, region: regionOf(state, base) };
  while (nav.wings.some((x) => x.country === c && x.name === w.name)) w.name = `${ordinal(Number.parseInt(w.name) + 1)} Air Wing`;
  nav.wings.push(w);
  return w;
}

/** Start strength in points (US$ billions a year of the line, capped by a GDP share). */
function startPoints(state: GameState, c: string, line: 'def_navy' | 'def_air'): { points: number; money: number } {
  const econ = state.countries[c].econ!;
  const share = econ.lines[line]?.share0 ?? 0;
  const money = ((share / 100) * econ.gdp0) / 12;
  const cap = line === 'def_navy' ? NAV.navyCapPctGdp : NAV.airCapPctGdp;
  const points = (Math.min(share, cap) / 100) * (econ.gdp0 / 1e9);
  return { points, money };
}

export function setupNavAir(state: GameState, mapIn: MilitaryMapInput): void {
  if (!state.military) return;
  const coastal = state.provinces.map((p) => !!p.econ?.coastal);
  // Real latitudes (the war map keeps the projected y).
  const lat = mapIn.lat.map(millerToLat);
  const { zones, linkZone, provZone } = mapIn.seaAreas ? zonesFromAreas(mapIn.seaAreas, coastal) : buildZones({ ...mapIn, lat }, coastal);
  const nav: NavAirState = {
    zones,
    linkZone,
    provZone,
    plon: state.provinces.map((_, i) => Math.round((mapIn.lon[i] ?? 0) * 100) / 100),
    plat: state.provinces.map((_, i) => Math.round((lat[i] ?? 0) * 100) / 100),
    fleets: [],
    wings: [],
    builds: [],
    nextId: 1,
    countries: {},
    zp: {},
    ap: {},
    log: [],
    logSeq: 0,
    stats: { navalBattles: 0, landingsBlocked: 0, airDays: 0, strikes: 0 },
  };
  state.navair = nav;
  setupAirRegions(state, mapIn);
  const zoneIdx = new Map(zones.map((z, i) => [z.id, i]));
  for (const c of Object.keys(state.countries).sort()) {
    const econ = state.countries[c].econ;
    if (!econ || !state.military.countries[c]) continue;
    const cn = emptyCountry();
    nav.countries[c] = cn;
    const navy = startPoints(state, c, 'def_navy');
    const homes = homeZones(state, c);
    if (homes.length && navy.points >= NAV.minPoints) {
      const n = clamp(Math.ceil(Math.sqrt(navy.points)), 1, NAV.maxFleets);
      const fwd = (FORWARD[c] ?? []).map((ids) => ids.map((id) => zoneIdx.get(id)).find((z) => z !== undefined)).filter((z): z is number => z !== undefined);
      const nHome = Math.max(1, n - fwd.length);
      // Rework 7a: fleets start in open seas, not inside a strait or canal (unless the country has nothing else).
      // Main bases sit on bigger seas: small gulfs (under 150,000 km²) count a third of their coast economy.
      const sc = homeZoneGdp(state, c);
      const score = (z: number) => (sc.get(z) ?? 0) * ((zones[z].km2 ?? 1e9) >= 150_000 ? 1 : 0.35);
      const open = homes.filter((z) => zones[z].kind !== 'strait' && zones[z].kind !== 'canal').sort((a, b) => score(b) - score(a) || a - b);
      const starts = open.length ? open : homes;
      for (let k = 0; k < n; k++) {
        const z = k < nHome ? starts[k % starts.length] : fwd[k - nHome];
        newFleet(state, c, z, navy.points / n);
      }
      cn.navyPrice = navy.money / navy.points;
      cn.navy0 = navy.points;
    } else cn.navyPrice = navy.points > 0 ? navy.money / navy.points : 1e9 / 12;
    const air = startPoints(state, c, 'def_air');
    const bases = airBases(state, c);
    if (bases.length && air.points >= NAV.minPoints) {
      const n = clamp(Math.ceil(Math.sqrt(air.points)), 1, NAV.maxWings);
      for (let k = 0; k < n; k++) newWing(state, c, bases[k % bases.length], air.points / n);
      cn.airPrice = air.money / air.points;
      cn.air0 = air.points;
    } else cn.airPrice = air.points > 0 ? air.money / air.points : 1e9 / 12;
  }
  for (const c of Object.keys(nav.countries)) refreshQuality(state, c);
  refreshPower(state);
  navalAi(state);
  airAi(state);
  refreshPower(state);
  for (const c of Object.keys(nav.countries)) {
    const cn = nav.countries[c];
    cn.blockade = cn.blockade0 = blockadeShare(state, c);
  }
}

/** Rework 7a: zones from the real sea-area file. */
export function zonesFromAreas(sa: NonNullable<MilitaryMapInput['seaAreas']>, coastal: boolean[]): { zones: SeaZone[]; linkZone: Record<string, number>; provZone: Record<string, number> } {
  const zones: SeaZone[] = sa.areas.map((a) => ({
    id: a.id,
    name: a.name,
    lon: a.lon,
    lat: a.lat,
    ...(a.closed ? { closed: true } : {}),
    kind: a.kind,
    km2: a.km2,
    links: a.links.map(([b, km]) => [b, km] as [number, number]),
    coast: a.coast.filter((p) => p < coastal.length),
  }));
  const provZone: Record<string, number> = {};
  for (const [p, z] of Object.entries(sa.provArea)) if (Number(p) < coastal.length) provZone[p] = z;
  return { zones, linkZone: { ...sa.linkArea }, provZone };
}

/**
 * Rework 7a: saves from before real sea areas (circle zones). The zones are replaced by the sea areas; fleets,
 * wings on naval patrol and fleet builds move to the area nearest their old zone centre. Returns true if changed.
 */
export function migrateSeaAreas(state: GameState, mapIn: MilitaryMapInput | undefined): boolean {
  const nav = state.navair;
  if (!nav || !mapIn?.seaAreas || hasGraph(nav)) return false;
  const coastal = state.provinces.map((p) => !!p.econ?.coastal);
  const { zones, linkZone, provZone } = zonesFromAreas(mapIn.seaAreas, coastal);
  const old = nav.zones;
  const map = old.map((z) => {
    // The new area with the old zone's name, else the nearest area centre (closed seas stay closed seas).
    const same = zones.findIndex((n) => n.name === z.name);
    if (same >= 0) return same;
    let best = 0;
    let bd = Infinity;
    zones.forEach((n, i) => {
      if (!!n.closed !== !!z.closed) return;
      const d = kmBetween(z.lon, z.lat, n.lon, n.lat);
      if (d < bd) ((bd = d), (best = i));
    });
    return best;
  });
  const m = (z: number) => (z >= 0 && z < map.length ? map[z] : z);
  nav.zones = zones;
  nav.linkZone = linkZone;
  nav.provZone = provZone;
  for (const f of nav.fleets) {
    f.zone = m(f.zone);
    f.home = m(f.home);
    f.to = m(f.to);
    if (f.days > 0) sailTo(state, f, f.to);
    delete f.path;
  }
  for (const w of nav.wings) if (w.zone >= 0) w.zone = m(w.zone);
  for (const b of nav.builds) if (b.kind === 'fleet') b.where = m(b.where);
  nav.closed = {};
  refreshPower(state);
  return true;
}

/** Saves from before Stage 6 step 2: navy and air start from the loaded date. */
export function ensureNavAir(state: GameState, mapIn: MilitaryMapInput | undefined): void {
  if (!state.navair && state.military && mapIn) setupNavAir(state, mapIn);
}

/**
 * Rework 7c: saves from before air regions (version 3-6). Regions are added; defending wings guard their base's
 * region, offensive wings take the hottest front region of their target in range. Returns true if changed.
 */
export function migrateAirRegions(state: GameState, mapIn: MilitaryMapInput | undefined): boolean {
  const nav = state.navair;
  if (!nav || nav.provRegion) return false;
  setupAirRegions(state, mapIn);
  assignWingRegions(state);
  refreshPower(state);
  return true;
}

// ---------------------------------------------------------------- quality, power, supremacy

function refreshQuality(state: GameState, c: string): void {
  const cn = state.navair!.countries[c];
  const econ = state.countries[c]?.econ;
  if (!cn || !econ) return;
  let nq = 1;
  for (const [t, v] of Object.entries(NAVAL_TECH)) if (hasTech(state, c, t)) nq += v;
  if (!hasTech(state, c, 'a_patrol')) nq *= NO_PATROL_Q;
  let aq = 1;
  for (const [t, v] of Object.entries(AIR_TECH)) if (hasTech(state, c, t)) aq += v;
  if (!hasTech(state, c, 'a_jets')) aq *= NO_JETS_Q;
  let cut = 0;
  for (const [t, v] of Object.entries(AD_TECH)) if (hasTech(state, c, t)) cut += v;
  cn.navyQ = nq;
  cn.airQ = aq;
  cn.adCut = cut;
  cn.range = NAV.rangeKm * (hasTech(state, c, 'a_tankers') ? NAV.tankerRange : 1);
  const armyBn = ((econ.lines.def_army.general + econ.lines.def_procurement.general) * 12) / 1e9;
  cn.ad = NAV.adPerBn * armyBn * (1 + cut);
}

export function fleetPower(state: GameState, f: Fleet): number {
  return f.str * f.eq * (state.navair!.countries[f.country]?.navyQ ?? 1);
}

export function wingPower(state: GameState, w: AirWing): number {
  return w.str * w.eq * (state.navair!.countries[w.country]?.airQ ?? 1);
}

/** Can this wing fly this mission from its base (range; carriers carry it to coasts of zones where its fleets are)? */
export function wingInRange(state: GameState, w: AirWing, mission: AirMission, target: string | null, zone: number): boolean {
  const nav = state.navair!;
  const cn = nav.countries[w.country];
  const range = cn?.range ?? NAV.rangeKm;
  const carriers = hasTech(state, w.country, 'a_carriers');
  const fleetZones = carriers ? new Set(nav.fleets.filter((f) => f.country === w.country && f.days === 0 && !f.port).map((f) => f.zone)) : EMPTY_N;
  if (mission === 'defend') return true;
  if (mission === 'naval') {
    if (zone < 0 || zone >= nav.zones.length) return false;
    const z = nav.zones[zone];
    return kmBetween(nav.plon[w.base], nav.plat[w.base], z.lon, z.lat) <= range || fleetZones.has(zone);
  }
  if (!target || !state.countries[target]) return false;
  // Rework 7c: any region of the target in range (from the base or a carrier group on its coast).
  if (state.navair!.provRegion) return regionsOf(state, target).some((r) => regionInRange(state, w, r));
  if (kmToCountry(state, w.base, target) <= range) return true;
  // Carrier aviation: a fleet in a zone on the target's coast.
  for (const z of fleetZones) if (nav.zones[z].coast.some((p) => state.provinces[p].owner === target)) return true;
  return false;
}
const EMPTY_N = new Set<number>();

/** The airspace a wing works over now (null = none, e.g. an offensive mission with no war or out of range). */
function wingAirspace(state: GameState, w: AirWing): string | null {
  if (w.mission === 'defend') return state.provinces[w.base]?.owner ?? null;
  if (w.mission === 'naval') return null;
  if (!w.target || !enemiesOf(state, w.country).has(w.target)) return state.provinces[w.base]?.owner ?? null;
  return w.target;
}

/** Naval power per zone and air power per airspace (daily). */
export function refreshPower(state: GameState): void {
  const nav = state.navair!;
  const zp: Record<string, Record<string, number>> = {};
  const ap: Record<string, Record<string, number>> = {};
  const ar: Record<string, Record<string, number>> = {};
  for (const f of nav.fleets) {
    if (f.days > 0 || f.port || f.str <= 0) continue;
    const z = (zp[f.zone] ??= {});
    z[f.country] = (z[f.country] ?? 0) + fleetPower(state, f);
  }
  for (const w of nav.wings) {
    const p = wingPower(state, w);
    if (p <= 0) continue;
    if (w.mission === 'naval') {
      if (w.zone >= 0 && wingInRange(state, w, 'naval', null, w.zone)) {
        const z = (zp[w.zone] ??= {});
        z[w.country] = (z[w.country] ?? 0) + p * NAV.airAtSea;
      }
      continue;
    }
    if (nav.provRegion) {
      // Rework 7c: air power per region; the country figure is the sum of its regions.
      const r = wingRegionNow(state, w);
      if (r < 0) continue;
      const a = (ar[r] ??= {});
      a[w.country] = (a[w.country] ?? 0) + p;
      const o = regionOwner(state, r);
      const b = (ap[o] ??= {});
      b[w.country] = (b[w.country] ?? 0) + p;
      continue;
    }
    const x = wingAirspace(state, w);
    if (!x) continue;
    if (x !== state.provinces[w.base]?.owner && !wingInRange(state, w, w.mission, x, -1)) continue;
    const a = (ap[x] ??= {});
    a[w.country] = (a[w.country] ?? 0) + p;
  }
  nav.zp = zp;
  nav.ap = ap;
  if (nav.provRegion) nav.ar = ar;
}

export type ZoneStatus = 'none' | 'ours' | 'contested' | 'enemy' | 'free';

/** Naval situation for country c in a zone: our side's and the enemy side's power, our share and the status. */
export function zoneStatus(state: GameState, c: string, zone: number): { F: number; E: number; share: number; status: ZoneStatus } {
  const z = state.navair?.zp[zone];
  if (!z) return { F: 0, E: 0, share: 0.5, status: 'none' };
  const fr = friendsOf(state, c);
  const en = enemiesOf(state, c);
  let F = 0;
  let E = 0;
  for (const [k, v] of Object.entries(z)) {
    if (fr.has(k)) F += v;
    else if (en.has(k)) E += v;
  }
  if (F + E <= 0) return { F, E, share: 0.5, status: 'none' };
  const share = F / (F + E);
  const status: ZoneStatus = E <= 0 ? 'free' : share >= NAV.supremacyShare ? 'ours' : share <= NAV.enemySupremacyShare ? 'enemy' : 'contested';
  return { F, E, share, status };
}

export function seaZoneOf(state: GameState, a: number, b: number): number {
  const z = state.navair?.linkZone[a < b ? `${a}|${b}` : `${b}|${a}`];
  return z ?? -1;
}

/** A sea crossing is closed to country c when the enemy has naval supremacy in its zone. */
export function seaBlocked(state: GameState, c: string, a: number, b: number): boolean {
  if (!state.navair) return false;
  const z = seaZoneOf(state, a, b);
  if (z < 0) return false;
  return zoneStatus(state, c, z).status === 'enemy';
}

/** Landing support: share of the sea-crossing penalty removed by our naval supremacy. */
export function landingSupport(state: GameState, c: string, a: number, b: number): number {
  if (!state.navair) return 0;
  const z = seaZoneOf(state, a, b);
  if (z < 0) return 0;
  const s = zoneStatus(state, c, z);
  return s.F > 0 && (s.status === 'ours' || s.status === 'free') ? NAV.landingSupport : 0;
}

/**
 * Air superiority share of c's side (0.5 = nobody flies or even). Rework 7c: over an air region (a number), or
 * over a whole country (a country id: all its regions added up).
 */
export function airShare(state: GameState, c: string, airspace: string | number): number {
  const nav = state.navair;
  if (!nav) return 0.5;
  if (nav.provRegion) {
    if (typeof airspace === 'number') return shareOf(regionFE(state, c, airspace));
    let F = 0;
    let E = 0;
    for (const r of regionsOf(state, airspace)) {
      const x = regionFE(state, c, r);
      F += x.F;
      E += x.E;
    }
    return shareOf({ F, E });
  }
  if (typeof airspace === 'number') return 0.5;
  const a = nav.ap[airspace];
  if (!a) return 0.5;
  const fr = friendsOf(state, c);
  const en = enemiesOf(state, c);
  let F = 0;
  let E = 0;
  for (const [k, v] of Object.entries(a)) {
    if (fr.has(k)) F += v;
    else if (en.has(k)) E += v;
  }
  // Ground air defence of the airspace's owner shoots down part of the other side's air power.
  const owner = nav.countries[airspace];
  if (owner) {
    if (fr.has(airspace)) E = Math.max(0, E * (1 - owner.adCut) - owner.ad);
    else if (en.has(airspace)) F = Math.max(0, F * (1 - owner.adCut) - owner.ad);
  }
  if (F + E <= 0) return 0.5;
  return F / (F + E);
}

/** Land combat multiplier for country c fighting in province p (air superiority over the province's country). */
export function airCombatMod(state: GameState, c: string, p: number): number {
  if (!state.navair) return 1;
  const owner = state.provinces[p]?.owner;
  if (!owner) return 1;
  // Rework 7c: the share over the battle's own air region.
  const s = state.navair.provRegion ? airShare(state, c, regionOf(state, p)) : airShare(state, c, owner);
  return 1 + NAV.airBonus * (2 * s - 1);
}

// ---------------------------------------------------------------- daily

function log(state: GameState, e: Omit<NavLogEntry, 'seq' | 'day'>): void {
  const nav = state.navair!;
  nav.logSeq += 1;
  nav.log.push({ ...e, seq: nav.logSeq, day: state.day });
  if (nav.log.length > 60) nav.log.splice(0, nav.log.length - 60);
}

export function logLandingBlocked(state: GameState, c: string, prov: number): void {
  const nav = state.navair;
  if (!nav) return;
  nav.stats.landingsBlocked++;
  const ctrl = state.provinces[prov]?.controller ?? '';
  log(state, { kind: 'landing_blocked', where: prov, winner: ctrl, loser: c });
}

function creditWar(state: GameState, winner: string, loser: string): void {
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended) continue;
    if (m.sideA.includes(winner) && m.sideB.includes(loser)) m.battlesA++;
    else if (m.sideB.includes(winner) && m.sideA.includes(loser)) m.battlesB++;
    else continue;
    break;
  }
}

/** Nearest zone on the country's coast without enemy supremacy (where a beaten fleet goes), or −1. */
function safeHarbour(state: GameState, f: Fleet): number {
  const homes = homeZones(state, f.country);
  const ok = homes.filter((z) => z !== f.zone && zoneStatus(state, f.country, z).E <= 0 && !(state.navair!.zones[z].closed !== state.navair!.zones[f.zone].closed));
  if (ok.length === 0) return -1;
  return ok.reduce((b, z) => (zoneKm(state, f.zone, z) < zoneKm(state, f.zone, b) ? z : b), ok[0]);
}

export function sailTo(state: GameState, f: Fleet, z: number): void {
  if (z === f.zone && f.days === 0) return;
  const nav = state.navair!;
  const from = f.zone;
  if (hasGraph(nav)) {
    // Rework 7a: sail along the area graph; each area on the way is reached after its share of the time.
    const p = seaPath(nav, from, z);
    if (!p) return;
    const total = Math.max(1, Math.ceil((p.km * SEA.graphDetour) / NAV.fleetKmPerDay));
    let acc = 0;
    f.path = [];
    for (let k = 1; k < p.path.length; k++) {
      acc += p.legs[k - 1];
      f.path.push([p.path[k], Math.max(0, total - Math.round((acc / Math.max(1, p.km)) * total))]);
    }
    f.to = z;
    f.days = from === z ? 0 : total;
    f.d0 = f.days;
    delete f.pz;
    if (f.days === 0) ((f.zone = z), delete f.path);
  } else {
    f.to = z;
    f.days = travelDays(state, from, z);
    if (f.days === 0) f.zone = z;
  }
  f.port = false;
  f.fighting = 0;
}

export function navairDaily(state: GameState): void {
  const nav = state.navair;
  if (!nav || !state.military) return;
  // Builds finish.
  if (nav.builds.length) {
    for (const b of nav.builds) {
      if (b.done) continue;
      b.daysLeft -= 1;
      if (b.daysLeft > 0) continue;
      b.done = true;
      let name = '';
      if (b.kind === 'fleet') name = newFleet(state, b.country, b.where, b.str).name;
      else {
        const base = state.provinces[b.where]?.controller === b.country ? b.where : (airBases(state, b.country)[0] ?? -1);
        if (base >= 0) name = newWing(state, b.country, base, b.str).name;
      }
      if (name && b.country === state.player) pushEvent(state, { day: state.day, country: b.country, kind: 'war', text: `${name} is ready` });
    }
    nav.builds = nav.builds.filter((b) => !b.done || b.monthsToPay > 0);
  }
  // Fleets sail.
  for (const f of nav.fleets) {
    if (f.days <= 0) continue;
    f.days -= 1;
    // Rework 7a: the fleet moves area by area along its path.
    while (f.path?.length && f.days <= f.path[0][1]) {
      const [z, d] = f.path.shift()!;
      f.pz = f.zone;
      f.zone = z;
      f.d0 = d;
    }
    if (f.days === 0) {
      f.zone = f.to;
      delete f.path;
      delete f.d0;
      delete f.pz;
    }
  }
  // Wings whose base was lost fly to a held base (none: the wing is lost).
  for (const w of nav.wings) {
    if (friendsOf(state, w.country).has(state.provinces[w.base]?.controller)) continue;
    const b = airBases(state, w.country)[0];
    if (b === undefined) w.str = 0;
    else {
      w.base = b;
      if (w.mission === 'defend') w.region = regionOf(state, b);
    }
  }
  if (state.day % 7 === 0) {
    navalAi(state);
    airAi(state);
  }
  refreshPower(state);
  if (nav.closed && Object.keys(nav.closed).length) checkStraits(state);
  if (activeWars(state).length === 0) {
    for (const f of nav.fleets) if (f.org < 1) ((f.org = Math.min(1, f.org + NAV.orgRecovery)), (f.fighting = 0));
    nav.wings = nav.wings.filter((w) => w.str > 0);
    return;
  }
  navalBattles(state);
  airWar(state);
  nav.fleets = nav.fleets.filter((f) => f.str > 0.005);
  nav.wings = nav.wings.filter((w) => w.str > 0.005);
  refreshPower(state);
}

function navalBattles(state: GameState): void {
  const nav = state.navair!;
  const broken: Fleet[] = [];
  for (const f of nav.fleets) {
    if (f.days > 0 || f.port) {
      f.fighting = 0;
      continue;
    }
    const s = zoneStatus(state, f.country, f.zone);
    if (s.E <= 0) {
      f.fighting = 0;
      f.org = Math.min(1, f.org + NAV.orgRecovery);
      continue;
    }
    const ratio = s.E / (s.F + s.E);
    const rnd = 0.9 + 0.2 * nextFloat(seedRng(hashSeeds(state.seed, state.day, f.id, 53)));
    f.org = Math.max(0, f.org - NAV.navalOrgLoss * ratio * rnd);
    f.str = Math.max(0, f.str - NAV.navalStrLoss * ratio * rnd * f.str);
    f.fighting += 1;
    if (f.fighting === 1) nav.stats.navalBattles++;
    if (f.org <= NAV.orgBreak) broken.push(f);
  }
  for (const f of broken) {
    // The strongest enemy in the zone wins the battle.
    const z = nav.zp[f.zone] ?? {};
    const en = enemiesOf(state, f.country);
    const winner = Object.entries(z)
      .filter(([k]) => en.has(k))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
    if (winner) {
      log(state, { kind: 'naval_battle', where: f.zone, winner, loser: f.country });
      creditWar(state, winner, f.country);
      if (state.military) state.military.stats.battles++;
    }
    const to = f.home !== f.zone && zoneStatus(state, f.country, f.home).E <= 0 ? f.home : safeHarbour(state, f);
    if (to >= 0) sailTo(state, f, to);
    else f.port = true;
    f.fighting = 0;
  }
}

function airWar(state: GameState): void {
  const nav = state.navair!;
  const mil = state.military!;
  if (nav.provRegion) return airWarRegions(state);
  // Air combat and air-defence losses.
  const strike = new Map<string, Map<string, number>>(); // airspace -> country -> strike power
  for (const w of nav.wings) {
    if (w.mission === 'naval') continue;
    const x = wingAirspace(state, w);
    if (!x) continue;
    const a = nav.ap[x];
    if (!a || !(w.country in a)) continue;
    const fr = friendsOf(state, w.country);
    const en = enemiesOf(state, w.country);
    let F = 0;
    let E = 0;
    for (const [k, v] of Object.entries(a)) {
      if (fr.has(k)) F += v;
      else if (en.has(k)) E += v;
    }
    const overEnemy = en.has(x);
    const owner = nav.countries[x];
    let loss = 0;
    if (E > 0) loss += NAV.airStrLoss * (E / (F + E));
    if (overEnemy && owner) loss += NAV.adAttrition * (0.5 + owner.adCut);
    if (loss > 0) {
      w.str = Math.max(0, w.str * (1 - loss));
      w.fighting += 1;
      nav.stats.airDays++;
    } else w.fighting = 0;
    if (w.mission === 'strike' && overEnemy) {
      const m = strike.get(x) ?? strike.set(x, new Map()).get(x)!;
      m.set(w.country, (m.get(w.country) ?? 0) + wingPower(state, w));
    }
  }
  if (strike.size === 0) return;
  // Strikes: enemy divisions at the front inside the airspace lose organisation.
  const byOwner = new Map<string, typeof mil.divisions>();
  for (const d of mil.divisions) {
    const o = state.provinces[d.prov].owner;
    if (strike.has(o)) (byOwner.get(o) ?? byOwner.set(o, []).get(o)!).push(d);
  }
  for (const x of [...strike.keys()].sort()) {
    for (const [c, pw] of [...strike.get(x)!.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const s = airShare(state, c, x);
      const en = enemiesOf(state, c);
      const fr = friendsOf(state, c);
      const targets = (byOwner.get(x) ?? []).filter((d) => en.has(d.country) && (d.fighting > 0 || mil.map.nb[d.prov].some(([q]) => fr.has(state.provinces[q].controller))));
      if (targets.length === 0) continue;
      const hit = Math.min(NAV.strikeOrgCap, (NAV.strikeOrg * pw * s) / Math.max(3, targets.length));
      for (const d of targets) {
        d.org = Math.max(0, d.org - hit);
        d.str = Math.max(0.01, d.str - (hit * 0.0005 * UNITS[d.type].org) / 60);
      }
      nav.stats.strikes++;
    }
  }
}

/** Rework 7c: air combat region by region; ground support (strike) hits enemy divisions inside the region. */
function airWarRegions(state: GameState): void {
  const nav = state.navair!;
  const mil = state.military!;
  const strike = new Map<number, Map<string, number>>(); // region -> country -> strike power
  for (const w of nav.wings) {
    if (w.mission === 'naval') continue;
    const r = wingRegionNow(state, w);
    if (r < 0) continue;
    const a = nav.ar?.[r];
    if (!a || !(w.country in a)) continue;
    const fr = friendsOf(state, w.country);
    const en = enemiesOf(state, w.country);
    let F = 0;
    let E = 0;
    for (const [k, v] of Object.entries(a)) {
      if (fr.has(k)) F += v;
      else if (en.has(k)) E += v;
    }
    const o = regionOwner(state, r);
    const overEnemy = en.has(o);
    const owner = nav.countries[o];
    let loss = 0;
    if (E > 0) loss += NAV.airStrLoss * (E / (F + E));
    if (overEnemy && owner) loss += NAV.adAttrition * (0.5 + owner.adCut + regionCoverOf(state, r));
    if (loss > 0) {
      w.str = Math.max(0, w.str * (1 - loss));
      w.fighting += 1;
      nav.stats.airDays++;
    } else w.fighting = 0;
    if (w.mission === 'strike' && en.size) {
      const m = strike.get(r) ?? strike.set(r, new Map()).get(r)!;
      m.set(w.country, (m.get(w.country) ?? 0) + wingPower(state, w));
    }
  }
  if (strike.size === 0) return;
  const byRegion = new Map<number, typeof mil.divisions>();
  for (const d of mil.divisions) {
    const r = regionOf(state, d.prov);
    if (strike.has(r)) (byRegion.get(r) ?? byRegion.set(r, []).get(r)!).push(d);
  }
  for (const r of [...strike.keys()].sort((a, b) => a - b)) {
    for (const [c, pw] of [...strike.get(r)!.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const s = airShare(state, c, r);
      const en = enemiesOf(state, c);
      const fr = friendsOf(state, c);
      const targets = (byRegion.get(r) ?? []).filter((d) => en.has(d.country) && (d.fighting > 0 || mil.map.nb[d.prov].some(([q]) => fr.has(state.provinces[q].controller))));
      if (targets.length === 0) continue;
      const hit = Math.min(NAV.strikeOrgCap, (NAV.strikeOrg * pw * s) / Math.max(3, targets.length));
      for (const d of targets) {
        d.org = Math.max(0, d.org - hit);
        d.str = Math.max(0.01, d.str - (hit * 0.0005 * UNITS[d.type].org) / 60);
      }
      nav.stats.strikes++;
    }
  }
}

// ---------------------------------------------------------------- straits (rework 7a)

/** Why country c cannot close this strait now (null = it can): a strait or canal on its coast that it rules at sea. */
export function canCloseStrait(state: GameState, c: string, zone: number): string | null {
  const nav = state.navair;
  const z = nav?.zones[zone];
  if (!nav || !z) return 'No such sea area';
  if (z.kind !== 'strait' && z.kind !== 'canal') return `${z.name} is open sea, not a strait`;
  if (nav.closed?.[zone]) return `${z.name} is already closed`;
  if (!z.coast.some((p) => state.provinces[p]?.controller === c)) return `You hold no coast on ${z.name}`;
  const own = nav.fleets.some((f) => f.country === c && f.zone === zone && f.days === 0 && !f.port && f.str > 0);
  if (!own) return `You need a fleet in ${z.name}`;
  const s = zoneStatus(state, c, zone);
  if (s.status !== 'ours' && s.status !== 'free') return `You need naval supremacy in ${z.name} (60% of the power there)`;
  return null;
}

function setStrait(state: GameState, zone: number, by: string | null): void {
  const nav = state.navair!;
  nav.closed ??= {};
  const name = nav.zones[zone].name;
  const who = (c: string) => state.countries[c]?.econ?.name ?? c;
  if (by) {
    nav.closed[zone] = by;
    pushEvent(state, { day: state.day, country: by, kind: 'war', text: `${who(by)} closes the ${name} to shipping` });
  } else {
    const was = nav.closed[zone];
    delete nav.closed[zone];
    if (was) pushEvent(state, { day: state.day, country: was, kind: 'war', text: `The ${name} is open to shipping again` });
  }
}

/** Daily: a closed strait opens again when the closer no longer rules it (lost its fleet, supremacy or coast). */
function checkStraits(state: GameState): void {
  const nav = state.navair!;
  for (const [k, c] of Object.entries(nav.closed ?? {})) {
    const zone = Number(k);
    const z = nav.zones[zone];
    const own = nav.fleets.some((f) => f.country === c && f.zone === zone && f.days === 0 && !f.port && f.str > 0);
    const s = zoneStatus(state, c, zone);
    const coast = z.coast.some((p) => state.provinces[p]?.controller === c);
    if (!own || !coast || (s.status !== 'ours' && s.status !== 'free')) setStrait(state, zone, null);
  }
}

/** Is a closed strait shut for trade between countries a and b? (The closer's friends still pass.) */
export function straitShutFor(state: GameState, zone: number, a: string, b: string): boolean {
  const by = state.navair?.closed?.[zone];
  if (!by) return false;
  return !straitAllowed(friendsOf(state, by), a, b);
}

/**
 * Rework 7a: sea routes for trade with today's closed straits (null = nothing closed). For a pair (exporter,
 * buyer) it gives the direct km and today's km (Infinity = the flow cannot get through).
 */
export function tradeRoutes(state: GameState, exporters: string[]): ((a: string, b: string) => RouteInfo | null) | null {
  const nav = state.navair;
  if (!nav || !hasGraph(nav) || !nav.closed || !Object.keys(nav.closed).length) return null;
  const memo = new Map<string, number[]>();
  const areasOf = (c: string) => memo.get(c) ?? memo.set(c, homeZones(state, c)).get(c)!;
  return routeTable(nav, exporters, areasOf, (z, a, b) => straitShutFor(state, z, a, b));
}

/** Rework 7b: Dijkstra results per exporter and set of shut straits, kept for one game day (paths for the map and panels). */
const djCache = new WeakMap<NavAirState, { key: string; dj: Map<string, { dist: Float64Array; prev: Int32Array }>; zones: Map<string, number[]> }>();
function djFor(state: GameState): { dj: Map<string, { dist: Float64Array; prev: Int32Array }>; zones: Map<string, number[]> } {
  const nav = state.navair!;
  const key = `${state.day}|${JSON.stringify(nav.closed ?? {})}|${state.wars.length}`;
  let c = djCache.get(nav);
  if (!c || c.key !== key) djCache.set(nav, (c = { key, dj: new Map(), zones: new Map() }));
  return c;
}

/** Rework 7a: the shortest sea-area path a trade flow from a to b takes today (for the map; [] = none / by land). */
export function tradePath(state: GameState, a: string, b: string, ignoreClosed = false): number[] {
  const nav = state.navair;
  if (!nav || !hasGraph(nav)) return [];
  const cache = djFor(state);
  const zonesOf = (c: string) => cache.zones.get(c) ?? cache.zones.set(c, homeZones(state, c)).get(c)!;
  const fa = zonesOf(a);
  const fb = zonesOf(b);
  if (!fa.length || !fb.length) return [];
  const shutList = ignoreClosed ? [] : Object.keys(nav.closed ?? {}).map(Number).filter((z) => straitShutFor(state, z, a, b));
  const shut = new Set(shutList);
  const k = `${a}|${shutList.join(',')}`;
  let d = cache.dj.get(k);
  if (!d) cache.dj.set(k, (d = seaDistances(nav, fa.filter((z) => !shut.has(z)), (z) => shut.has(z))));
  const { dist, prev } = d;
  let end = -1;
  for (const z of fb) if (!shut.has(z) && (end < 0 || dist[z] < dist[end])) end = z;
  if (end < 0 || !Number.isFinite(dist[end])) return [];
  const path = [end];
  while (prev[path[0]] >= 0) path.unshift(prev[path[0]]);
  return path;
}

const landCache = new WeakMap<object, Set<string>>();
/** Countries that share a land border (their trade goes by land, not by sea). */
export function landNeighbours(state: GameState): Set<string> {
  const map = state.military?.map;
  if (!map) return new Set();
  let v = landCache.get(map);
  if (v) return v;
  v = new Set();
  state.provinces.forEach((p, i) => {
    for (const [q, , sea] of map.nb[i] ?? []) {
      if (sea) continue;
      const o = state.provinces[q]?.owner;
      if (o && o !== p.owner) v!.add(p.owner < o ? `${p.owner}|${o}` : `${o}|${p.owner}`);
    }
  });
  landCache.set(map, v);
  return v;
}

/** Rework 7b: a main trade flow by sea (exporter a → buyer b, resource r, units a year, US$ a year) and its area path. */
export interface SeaFlow {
  a: string;
  b: string;
  r: number;
  amt: number;
  value: number;
  path: number[];
}

const flowCache = new WeakMap<NavAirState, { key: string; flows: SeaFlow[] }>();
/** Rework 7b: every main sea trade flow (each exporter's top buyers per resource) with today's path; cached per day. */
export function seaFlows(state: GameState): SeaFlow[] {
  const nav = state.navair;
  const res = state.resources;
  if (!nav || !res || !hasGraph(nav)) return [];
  const key = `${state.day}|${JSON.stringify(nav.closed ?? {})}|${state.wars.length}`;
  const hit = flowCache.get(nav);
  if (hit && hit.key === key) return hit.flows;
  const land = landNeighbours(state);
  const flows: SeaFlow[] = [];
  for (const a of Object.keys(res.countries).sort()) {
    const cr = res.countries[a];
    for (let r = 0; r < RESOURCES.length; r++) {
      const val = RESOURCES[r].valuePerUnitBn * 1e9 * (RESOURCES[r].id === 'oil' ? state.world.oil / state.world.oil0 : (res.idx[r] ?? 1));
      for (const [b, amt] of cr.to[r] ?? []) {
        if (amt <= 0 || land.has(a < b ? `${a}|${b}` : `${b}|${a}`)) continue;
        const path = tradePath(state, a, b);
        if (path.length < 2) continue;
        flows.push({ a, b, r, amt, value: amt * val, path });
      }
    }
  }
  flows.sort((x, y) => y.value - x.value);
  flowCache.set(nav, { key, flows });
  return flows;
}

/** Rework 7b: what closing a strait would do, before you do it. */
export interface StraitPreview {
  /** Why it cannot be closed now (null = it can). */
  why: string | null;
  /** Flows that pass it today, and those of them that would be shut (the closer's friends still pass). */
  through: SeaFlow[];
  shut: { f: SeaFlow; km0: number; km: number }[];
  /** Value a year of shut flows that go the long way round / that stop. */
  rerouted: number;
  cut: number;
  /** Per resource: rough rise of the world price target from longer shipping (share), and share of world trade cut. */
  price: { r: number; freight: number; cutShare: number }[];
  /** Countries that would be angry, with the relations change. */
  anger: [string, number][];
}

const impactCache = new WeakMap<NavAirState, Map<string, StraitPreview>>();
/** Rework 7b: what a closed strait is doing now (the trade it shuts out), measured like the preview; cached per day. */
export function straitImpact(state: GameState, zone: number): StraitPreview | null {
  const nav = state.navair;
  const by = nav?.closed?.[zone];
  if (!nav || !by) return null;
  let m = impactCache.get(nav);
  if (!m) impactCache.set(nav, (m = new Map()));
  const key = `${zone}|${state.day}|${by}`;
  const hit = m.get(key);
  if (hit) return hit;
  delete nav.closed![zone];
  let out: StraitPreview;
  try {
    out = straitPreview(state, by, zone);
  } finally {
    nav.closed ??= {};
    nav.closed[zone] = by;
  }
  m.set(key, out);
  return out;
}

/** Rework 7b: preview of closing a strait by country c (used by the panel and to apply the relations cost). */
export function straitPreview(state: GameState, c: string, zone: number): StraitPreview {
  const nav = state.navair!;
  const why = canCloseStrait(state, c, zone);
  const all = seaFlows(state);
  const through = all.filter((f) => f.path.includes(zone));
  const fr = friendsOf(state, c);
  const shutFlows = through.filter((f) => !straitAllowed(fr, f.a, f.b));
  const out: StraitPreview = { why, through, shut: [], rerouted: 0, cut: 0, price: [], anger: [] };
  if (!shutFlows.length) return out;
  // Pretend it is closed for a moment to measure the long way round.
  const was = nav.closed?.[zone];
  nav.closed ??= {};
  nav.closed[zone] = c;
  try {
    const exporters = [...new Set(shutFlows.map((f) => f.a))];
    const routes = tradeRoutes(state, exporters);
    for (const f of shutFlows) {
      const ri = routes?.(f.a, f.b);
      const km0 = ri?.km0 ?? 0;
      const km = ri ? ri.km : Infinity;
      out.shut.push({ f, km0, km });
      if (Number.isFinite(km)) out.rerouted += f.value;
      else out.cut += f.value;
    }
  } finally {
    if (was === undefined) delete nav.closed[zone];
    else nav.closed[zone] = was;
    if (!Object.keys(nav.closed).length) delete nav.closed;
  }
  const res = state.resources!;
  for (let r = 0; r < RESOURCES.length; r++) {
    let world = 0;
    for (const cr of Object.values(res.countries)) world += cr.exp[r] ?? 0;
    if (world <= 0) continue;
    let extra = 0;
    let cut = 0;
    for (const s of out.shut) {
      if (s.f.r !== r) continue;
      if (!Number.isFinite(s.km)) cut += s.f.amt;
      else extra += s.f.amt * Math.max(0, s.km / Math.max(1, s.km0) - 1);
    }
    if (extra <= 0 && cut <= 0) continue;
    out.price.push({ r, freight: (SEA.detourPrice * extra) / world, cutShare: cut / world });
  }
  out.price.sort((x, y) => y.freight + y.cutShare - (x.freight + x.cutShare));
  const anger = new Map<string, number>();
  for (const s of out.shut) {
    const hit = Number.isFinite(s.km) ? SEA.closeRelation : SEA.closeRelationCut;
    for (const x of [s.f.a, s.f.b]) if (x !== c && !fr.has(x)) anger.set(x, Math.min(anger.get(x) ?? 0, hit));
  }
  out.anger = [...anger.entries()].sort((x, y) => x[1] - y[1] || x[0].localeCompare(y[0]));
  return out;
}

// ---------------------------------------------------------------- monthly

/** Share of the country's coastal economy in zones where the enemy has naval supremacy. */
export function blockadeShare(state: GameState, c: string): number {
  const nav = state.navair!;
  const econ = state.countries[c]?.econ;
  if (!econ || enemiesOf(state, c).size === 0) return 0;
  let all = 0;
  let cut = 0;
  const pa = provAreas(nav);
  for (const p of econ.provinces) {
    const zs = pa.get(p);
    if (!zs || state.provinces[p].controller !== c) continue;
    const g = state.provinces[p].econ?.gdp ?? 0;
    all += g;
    // Rework 7a: a province on several seas is cut off by the share of its seas the enemy rules.
    let e = 0;
    for (const z of zs) if (zoneStatus(state, c, z).status === 'enemy') e++;
    cut += (g * e) / zs.length;
  }
  return all > 0 ? cut / all : 0;
}

/** How hard the country is bombed (0–1): enemy strike power over it against its own air force and air defence. */
export function bombingLevel(state: GameState, c: string): number {
  const nav = state.navair!;
  const cn = nav.countries[c];
  if (!cn) return 0;
  const en = enemiesOf(state, c);
  if (en.size === 0) return 0;
  let strike = 0;
  if (nav.provRegion) {
    // Rework 7c: ground-support wings over c's regions.
    for (const w of nav.wings) if (w.mission === 'strike' && en.has(w.country) && regionOwner(state, wingRegionNow(state, w)) === c) strike += wingPower(state, w);
  } else for (const w of nav.wings) if (w.mission === 'strike' && w.target === c && en.has(w.country) && wingInRange(state, w, 'strike', c, -1)) strike += wingPower(state, w);
  strike = Math.max(0, strike * (1 - cn.adCut) - cn.ad);
  if (strike <= 0) return 0;
  const own = nav.ap[c]?.[c] ?? 0;
  return clamp(strike / (strike + own + 5), 0, 1);
}

export function navairMonthly(state: GameState): void {
  const nav = state.navair;
  const mil = state.military;
  if (!nav || !mil) return;
  for (const c of Object.keys(nav.countries).sort()) {
    const cn = nav.countries[c];
    const econ = state.countries[c]?.econ;
    if (!econ) continue;
    refreshQuality(state, c);
    const readiness = econ.indicators.military_readiness.value;
    const fleets = nav.fleets.filter((f) => f.country === c);
    const wings = nav.wings.filter((w) => w.country === c);
    // Upkeep, readiness, building with spare money, shrinking when underfunded.
    const step = (units: { str: number; eq: number }[], money: number, price: number, buildMonths: number): { funding: number; pool: number } => {
      const total = units.reduce((s, u) => s + u.str, 0);
      const upkeep = total * price;
      const funding = upkeep > 0 ? money / upkeep : money > 0 ? 9.99 : 1;
      const eqT = clamp((readiness / 100) * Math.min(1.2, funding), 0.05, 1);
      for (const u of units) u.eq += (eqT - u.eq) / 3;
      let pool = 0;
      if (price > 0 && money > upkeep) {
        const add = (money - upkeep) / (price * buildMonths);
        if (total > 0) for (const u of units) u.str += (add * u.str) / total;
        else pool = add;
      } else if (funding < 0.9) {
        const f = NAV.shrinkPerMonth * (1 - funding / 0.9);
        for (const u of units) u.str *= 1 - f;
      }
      return { funding: Math.min(9.99, funding), pool };
    };
    const n = step(fleets, econ.lines.def_navy?.general ?? 0, cn.navyPrice, NAV.navyBuildMonths);
    cn.navyFunding = n.funding;
    cn.navyPool += n.pool;
    const a = step(wings, econ.lines.def_air?.general ?? 0, cn.airPrice, NAV.airBuildMonths);
    cn.airFunding = a.funding;
    cn.airPool += a.pool;
    // A navy / air force that lost everything rebuilds from spare money.
    const homes = homeZones(state, c);
    if (fleets.length === 0 && homes.length && cn.navyPool >= Math.max(NAV.minPoints, 0.1 * cn.navy0)) {
      newFleet(state, c, homes[0], cn.navyPool);
      cn.navyPool = 0;
    }
    const bases = airBases(state, c);
    if (wings.length === 0 && bases.length && cn.airPool >= Math.max(NAV.minPoints, 0.1 * cn.air0)) {
      newWing(state, c, bases[0], cn.airPool);
      cn.airPool = 0;
    }
    // New fleets / wings: instalments from the Procurement line.
    cn.pay = 0;
    for (const b of nav.builds) {
      if (b.country !== c || b.monthsToPay <= 0) continue;
      cn.pay += b.payPerMonth;
      b.monthsToPay -= 1;
    }
    if (cn.pay > 0 && econ.mil) econ.mil.pay += cn.pay;
    // Blockade and bombing slow the economy (relative to the start).
    cn.blockade = blockadeShare(state, c);
    cn.bombed = bombingLevel(state, c);
    const extra = Math.max(0, cn.blockade - cn.blockade0);
    const growth = -NAV.blockadeGrowth * extra - NAV.bombGrowth * cn.bombed;
    econ.navair = { growth, tariffFactor: 1 - NAV.blockadeTariff * extra, blockade: cn.blockade, bombed: cn.bombed };
  }
  nav.builds = nav.builds.filter((b) => !b.done || b.monthsToPay > 0);
}

// ---------------------------------------------------------------- orders

/** Size and cost of a new fleet / wing. */
export function buildQuote(state: GameState, c: string, kind: 'fleet' | 'wing'): { str: number; cost: number; months: number } | null {
  const nav = state.navair;
  const cn = nav?.countries[c];
  if (!nav || !cn) return null;
  const total = kind === 'fleet' ? nav.fleets.filter((f) => f.country === c).reduce((s, f) => s + f.str, 0) : nav.wings.filter((w) => w.country === c).reduce((s, w) => s + w.str, 0);
  const base = kind === 'fleet' ? cn.navy0 : cn.air0;
  const str = Math.max(NAV.minPoints, NAV.newShare * Math.max(total, 0.5 * base, 0.2));
  const price = kind === 'fleet' ? cn.navyPrice : cn.airPrice;
  const months = kind === 'fleet' ? NAV.newFleetMonths : NAV.newWingMonths;
  const cost = (kind === 'fleet' ? NAV.newFleetCostMonths : NAV.newWingCostMonths) * str * price;
  return { str, cost, months };
}

function zoneName(state: GameState, z: number): string {
  return state.navair?.zones[z]?.name ?? 'that sea';
}

export function applyNavAirOrder(state: GameState, o: NavAirOrder): string | null {
  const nav = state.navair;
  if (!nav) return 'The navy and air force are not enabled in this game';
  switch (o.kind) {
    case 'move_fleet': {
      const f = nav.fleets.find((x) => x.id === o.fleet);
      if (!f || f.country !== o.country) return 'No such fleet';
      const z = nav.zones[o.zone];
      if (!z) return 'No such sea zone';
      const from = f.days > 0 ? f.to : f.zone;
      if (!!z.closed !== !!nav.zones[from].closed || (z.closed && from !== o.zone)) return `${z.closed ? z.name : nav.zones[from].name} is a closed sea: fleets cannot sail in or out`;
      if (f.days > 0 && hasGraph(nav)) {
        // Rework 7a: turn around from the area it is passing now.
        f.days = 0;
        delete f.path;
        sailTo(state, f, o.zone);
      } else if (f.days > 0) {
        // Turn around: sail on from where it is now (approximately: from the zone it left).
        f.to = o.zone;
        f.days = travelDays(state, f.zone, o.zone);
        if (f.days === 0) f.zone = o.zone;
      } else sailTo(state, f, o.zone);
      return null;
    }
    case 'fleet_port': {
      const f = nav.fleets.find((x) => x.id === o.fleet);
      if (!f || f.country !== o.country) return 'No such fleet';
      if (o.port && !homeZones(state, o.country).includes(f.zone)) return 'A fleet can only stay in port on your own coast';
      f.port = o.port;
      return null;
    }
    case 'air_mission': {
      const w = nav.wings.find((x) => x.id === o.wing);
      if (!w || w.country !== o.country) return 'No such air wing';
      const target = o.target ?? null;
      const zone = o.zone ?? -1;
      if (nav.provRegion && o.mission !== 'naval') {
        // Rework 7c: missions over one air region (given, or picked from the target country).
        let r = o.region ?? -1;
        if (r < 0 && o.mission !== 'defend') {
          if (!target || !enemiesOf(state, o.country).has(target)) return 'Air superiority and strikes only over a country you are at war with';
          r = pickRegion(state, w, target);
          if (r < 0) return `Out of range: ${w.name} can fly ${Math.round(nav.countries[o.country]?.range ?? NAV.rangeKm)} km from its base`;
        }
        if (r < 0) r = regionOf(state, w.base);
        const why = regionMissionBlock(state, o.country, o.mission, r);
        if (why) return why;
        if (!regionInRange(state, w, r)) return `Out of range: ${nav.regions![r].name} is too far from ${w.name}'s base`;
        w.mission = o.mission;
        w.region = r;
        w.target = o.mission === 'defend' ? null : regionOwner(state, r);
        w.zone = -1;
        return null;
      }
      if (o.mission === 'superiority' || o.mission === 'strike') {
        if (!target || !enemiesOf(state, o.country).has(target)) return 'Air superiority and strikes only over a country you are at war with';
        if (!wingInRange(state, w, o.mission, target, -1)) return `Out of range: ${w.name} can fly ${Math.round(nav.countries[o.country]?.range ?? NAV.rangeKm)} km from its base`;
      } else if (o.mission === 'naval') {
        if (!nav.zones[zone]) return 'No such sea zone';
        if (!wingInRange(state, w, 'naval', null, zone)) return `Out of range: ${zoneName(state, zone)} is too far from ${w.name}'s base`;
      }
      w.mission = o.mission;
      w.target = o.mission === 'superiority' || o.mission === 'strike' ? target : null;
      w.zone = o.mission === 'naval' ? zone : -1;
      return null;
    }
    case 'rebase_wing': {
      const w = nav.wings.find((x) => x.id === o.wing);
      if (!w || w.country !== o.country) return 'No such air wing';
      const p = state.provinces[o.province];
      if (!p || !friendsOf(state, o.country).has(p.controller) || !friendsOf(state, o.country).has(p.owner)) return 'Air bases only in provinces you or your allies hold';
      w.base = o.province;
      if (w.mission === 'defend') w.region = regionOf(state, o.province);
      else if (w.mission !== 'naval' && nav.provRegion && w.region !== undefined && w.region >= 0 && !regionInRange(state, w, w.region))
        ((w.mission = 'defend'), (w.target = null), (w.region = regionOf(state, o.province)));
      if (w.mission !== 'defend' && !wingInRange(state, w, w.mission, w.target, w.zone)) ((w.mission = 'defend'), (w.target = null), (w.zone = -1), (w.region = regionOf(state, o.province)));
      return null;
    }
    case 'build_fleet': {
      if (!homeZones(state, o.country).includes(o.zone)) return 'New fleets are built in a sea zone on your own coast';
      const q = buildQuote(state, o.country, 'fleet')!;
      nav.builds.push({ country: o.country, kind: 'fleet', where: o.zone, str: q.str, daysLeft: q.months * 30, payPerMonth: q.cost / q.months, monthsToPay: q.months });
      return null;
    }
    case 'close_strait': {
      const why = o.close ? canCloseStrait(state, o.country, o.zone) : nav.closed?.[o.zone] === o.country ? null : 'You have not closed this strait';
      if (why) return why;
      // Rework 7b: countries whose trade is shut think less of the closer.
      if (o.close) for (const [x, d] of straitPreview(state, o.country, o.zone).anger) changeRelationValue(state, o.country, x, d);
      setStrait(state, o.zone, o.close ? o.country : null);
      return null;
    }
    case 'build_wing': {
      const p = state.provinces[o.province];
      if (!p || p.owner !== o.country || p.controller !== o.country) return 'New air wings are based in a province you own and hold';
      const q = buildQuote(state, o.country, 'wing')!;
      nav.builds.push({ country: o.country, kind: 'wing', where: o.province, str: q.str, daysLeft: q.months * 30, payPerMonth: q.cost / q.months, monthsToPay: q.months });
      return null;
    }
  }
}

