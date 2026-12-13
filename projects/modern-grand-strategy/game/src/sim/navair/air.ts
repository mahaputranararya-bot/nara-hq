// Rework 7c: air regions (design v0.3 §7.3). The sky is split into regions (groups of touching provinces of one
// country, public/data/air-regions.json). Air wings work over one region at a time; air power and the air share
// are counted per region, and a land battle gets the ±25% air bonus from its own region's share. Air-defence
// sites (buildings) cover provinces inside a region (§6.4). Wings fly from their base up to their range
// (airbase buildings add range); carriers act as moving bases in the sea areas on the region's coast.

import type { GameState } from '../state';
import type { MilitaryMapInput } from '../military/types';
import type { AirRegion, AirWing, NavAirState } from './types';
import { NAV } from './rules';
import { enemiesOf, friendsOf, hasTech, wingPower } from './index';
import { kmBetween } from './zones';

export const AIR = {
  /** Range bonus per level of an airbase building at the wing's base (share of the range). */
  airbaseRange: 0.1,
  /** Air-defence site: covers its province this much per level, its land neighbours half of it (1 − Π(1 − c)). */
  siteCover: 0.6,
  siteCoverNb: 0.3,
  /** Enemy air power over a region is cut by this × the region's average air-defence cover. */
  coverCut: 0.5,
  /** Ground air-defence points of a country are spread over its regions: each region gets ad × min(1, this ÷ regions). */
  adRegions: 1,
  /** AI: send wings to fight over a front region until our side's share there reaches this (then strike). */
  aiStrikeShare: 0.65,
};

/** Sets the air regions of a game (the file, or one region per country without it). */
export function setupAirRegions(state: GameState, mapIn: MilitaryMapInput | undefined): void {
  const nav = state.navair!;
  const n = state.provinces.length;
  const file = mapIn?.airRegions;
  if (file && file.provRegion.length === n) {
    nav.regions = file.regions.map((r) => ({ id: r.id, name: r.name, country: r.country, provs: r.provs.slice(), km2: r.km2, lon: r.lon, lat: r.lat }));
    nav.provRegion = file.provRegion.slice();
  } else {
    // Fallback: each country is one air region.
    const by = new Map<string, number[]>();
    state.provinces.forEach((p, i) => (by.get(p.owner) ?? by.set(p.owner, []).get(p.owner)!).push(i));
    nav.regions = [];
    nav.provRegion = new Array(n).fill(-1);
    for (const c of [...by.keys()].sort()) {
      const provs = by.get(c)!;
      const k = nav.regions.length;
      for (const p of provs) nav.provRegion[p] = k;
      const km2 = provs.reduce((s, p) => s + (state.provinces[p].econ?.areaKm2 ?? 0), 0);
      const lon = provs.reduce((s, p) => s + nav.plon[p], 0) / provs.length;
      const lat = provs.reduce((s, p) => s + nav.plat[p], 0) / provs.length;
      nav.regions.push({ id: c.toLowerCase(), name: c, country: c, provs, km2, lon, lat });
    }
  }
  nav.ar = {};
}

export function regionOf(state: GameState, p: number): number {
  return state.navair?.provRegion?.[p] ?? -1;
}

/** Who holds the region's sky on the ground: the owner of its main province. */
export function regionOwner(state: GameState, r: number): string {
  const reg = state.navair?.regions?.[r];
  if (!reg) return '';
  return state.provinces[reg.provs[0]]?.owner ?? reg.country;
}

const byCountryCache = new WeakMap<NavAirState, { day: number; m: Map<string, number[]> }>();
/** Regions whose main province a country owns (today). */
export function regionsOf(state: GameState, c: string): number[] {
  const nav = state.navair!;
  let hit = byCountryCache.get(nav);
  if (!hit || hit.day !== state.day) {
    const m = new Map<string, number[]>();
    (nav.regions ?? []).forEach((_, r) => {
      const o = regionOwner(state, r);
      (m.get(o) ?? m.set(o, []).get(o)!).push(r);
    });
    byCountryCache.set(nav, (hit = { day: state.day, m }));
  }
  return hit.m.get(c) ?? [];
}

const kmCache = new WeakMap<NavAirState, Map<number, number>>();
/** Shortest distance (km) from a province (a base) to any province of the region. */
export function kmToRegion(state: GameState, from: number, r: number): number {
  const nav = state.navair!;
  let m = kmCache.get(nav);
  if (!m) kmCache.set(nav, (m = new Map()));
  const key = from * 4096 + r;
  const hit = m.get(key);
  if (hit !== undefined) return hit;
  let best = Infinity;
  for (const p of nav.regions?.[r]?.provs ?? []) best = Math.min(best, kmBetween(nav.plon[from], nav.plat[from], nav.plon[p], nav.plat[p]));
  m.set(key, best);
  return best;
}

/** Range of a wing from its base: the country's range plus airbase levels there. */
export function wingRange(state: GameState, w: AirWing): number {
  const base = state.navair!.countries[w.country]?.range ?? NAV.rangeKm;
  const lvl = state.provinces[w.base]?.econ?.buildings?.airbase ?? 0;
  return base * (1 + AIR.airbaseRange * lvl);
}

/** Can this wing reach the region: from its base, or from a carrier group in a sea area on the region's coast? */
export function regionInRange(state: GameState, w: AirWing, r: number): boolean {
  const nav = state.navair!;
  const reg = nav.regions?.[r];
  if (!reg) return false;
  if (kmToRegion(state, w.base, r) <= wingRange(state, w)) return true;
  return carrierReach(state, w.country, r);
}

/** A carrier group (own fleet at sea, not sailing, carrier tech) in a sea area that touches the region. */
export function carrierReach(state: GameState, c: string, r: number): boolean {
  const nav = state.navair!;
  if (!hasTech(state, c, 'a_carriers')) return false;
  const reg = nav.regions?.[r];
  if (!reg) return false;
  for (const f of nav.fleets) {
    if (f.country !== c || f.days > 0 || f.port) continue;
    const coast = nav.zones[f.zone]?.coast;
    if (coast && reg.provs.some((p) => binHas(coast, p))) return true;
  }
  return false;
}

function binHas(a: number[], x: number): boolean {
  let lo = 0;
  let hi = a.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] === x) return true;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

/** Why a wing of country c may not fly this mission over region r (null = it may). Range is checked apart. */
export function regionMissionBlock(state: GameState, c: string, mission: 'defend' | 'superiority' | 'strike', r: number): string | null {
  const reg = state.navair?.regions?.[r];
  if (!reg) return 'No such air region';
  const o = regionOwner(state, r);
  const fr = friendsOf(state, c);
  if (mission === 'defend') return fr.has(o) ? null : 'Wings only defend your own or an ally’s sky';
  const en = enemiesOf(state, c);
  if (en.size === 0) return 'Air superiority and ground support only in a war';
  if (en.has(o)) return null;
  // Over your own (or an ally's) land: only where the enemy fights (occupied provinces or the front).
  if (fr.has(o) && frontScore(state, c).has(r)) return null;
  return fr.has(o) ? 'No enemy in that region: use Defend there' : 'Air superiority and ground support only over a country you are at war with';
}

const frontCache = new WeakMap<NavAirState, Map<string, { day: number; m: Map<number, number> }>>();
/**
 * Front regions for country c: regions with a province held by one side next to a province held by the other,
 * scored by those contacts plus battles there (higher = hotter front).
 */
export function frontScore(state: GameState, c: string): Map<number, number> {
  const nav = state.navair!;
  let per = frontCache.get(nav);
  if (!per) frontCache.set(nav, (per = new Map()));
  const hit = per.get(c);
  if (hit && hit.day === state.day) return hit.m;
  const m = new Map<number, number>();
  const en = enemiesOf(state, c);
  const mil = state.military;
  if (en.size && mil && nav.provRegion) {
    const fr = friendsOf(state, c);
    const add = (p: number, v: number) => {
      const r = nav.provRegion![p];
      if (r >= 0) m.set(r, (m.get(r) ?? 0) + v);
    };
    state.provinces.forEach((p, i) => {
      if (!en.has(p.controller)) return;
      for (const [q, , sea] of mil.map.nb[i]) {
        if (sea || !fr.has(state.provinces[q].controller)) continue;
        add(i, 1);
        add(q, 1);
      }
    });
    for (const d of mil.divisions) if (d.fighting > 0 && (fr.has(d.country) || en.has(d.country))) add(d.prov, 0.5);
  }
  per.set(c, { day: state.day, m });
  return m;
}

/** Best region of a target country for a wing: the hottest front in range, else the nearest in range (−1 = none). */
export function pickRegion(state: GameState, w: AirWing, target: string): number {
  const front = frontScore(state, w.country);
  const cand = regionsOf(state, target).filter((r) => regionInRange(state, w, r));
  if (!cand.length) return -1;
  cand.sort((a, b) => (front.get(b) ?? 0) - (front.get(a) ?? 0) || kmToRegion(state, w.base, a) - kmToRegion(state, w.base, b) || a - b);
  return cand[0];
}

const coverCache = new WeakMap<NavAirState, { day: number; m: Map<number, number> }>();
/** Average air-defence cover (0–1) of the region's provinces from air-defence sites of the province's holder. */
export function regionCover(state: GameState, r: number): number {
  const nav = state.navair!;
  let hit = coverCache.get(nav);
  if (!hit || hit.day !== state.day) coverCache.set(nav, (hit = { day: state.day, m: new Map() }));
  const got = hit.m.get(r);
  if (got !== undefined) return got;
  const reg = nav.regions?.[r];
  let sum = 0;
  if (reg) for (const p of reg.provs) sum += provinceCover(state, p);
  const v = reg && reg.provs.length ? sum / reg.provs.length : 0;
  hit.m.set(r, v);
  return v;
}

/** Air-defence cover of one province (§6.4): own sites 60% a level, neighbours' sites 30% a level, 1 − Π(1 − c). */
export function provinceCover(state: GameState, p: number): number {
  const holder = state.provinces[p]?.controller;
  let miss = Math.pow(1 - AIR.siteCover, state.provinces[p]?.econ?.buildings?.air_defence ?? 0);
  for (const [q, , sea] of state.military?.map.nb[p] ?? []) {
    if (sea || state.provinces[q].controller !== holder) continue;
    const l = state.provinces[q].econ?.buildings?.air_defence ?? 0;
    if (l) miss *= Math.pow(1 - AIR.siteCoverNb, l);
  }
  return 1 - miss;
}

/** Our side's (F) and the enemy side's (E) air power over a region after air defence, for country c (extra = more of ours). */
export function regionFE(state: GameState, c: string, r: number, extra = 0): { F: number; E: number } {
  const nav = state.navair!;
  const a = nav.ar?.[r] ?? (extra > 0 ? {} : undefined);
  if (!a) return { F: 0, E: 0 };
  const fr = friendsOf(state, c);
  const en = enemiesOf(state, c);
  let F = extra;
  let E = 0;
  for (const [k, v] of Object.entries(a)) {
    if (fr.has(k)) F += v;
    else if (en.has(k)) E += v;
  }
  // Ground air defence of the region's owner shoots down part of the other side's air power.
  const o = regionOwner(state, r);
  const owner = nav.countries[o];
  if (owner && (F > 0 || E > 0)) {
    const cut = 1 - (1 - owner.adCut) * (1 - AIR.coverCut * regionCover(state, r));
    const ad = owner.ad * Math.min(1, AIR.adRegions / Math.max(1, regionsOf(state, o).length));
    if (fr.has(o)) E = Math.max(0, E * (1 - cut) - ad);
    else if (en.has(o)) F = Math.max(0, F * (1 - cut) - ad);
  }
  return { F, E };
}

/** Wings of each side over a region (for the region panel). */
export function wingsOver(state: GameState, r: number): AirWing[] {
  const nav = state.navair!;
  return nav.wings.filter((w) => w.mission !== 'naval' && wingRegionNow(state, w) === r);
}

/** The region a wing works over now (−1 = none: naval patrol). Wings without a valid region guard their base's. */
export function wingRegionNow(state: GameState, w: AirWing): number {
  if (w.mission === 'naval') return -1;
  const home = regionOf(state, w.base);
  const r = w.region ?? -1;
  if (w.mission === 'defend') return r >= 0 && !regionMissionBlock(state, w.country, 'defend', r) && regionInRange(state, w, r) ? r : home;
  if (r >= 0 && !regionMissionBlock(state, w.country, w.mission, r) && regionInRange(state, w, r)) return r;
  // An offensive wing without a usable region (old saves, the war ended, out of range): pick from its target.
  if (w.target && enemiesOf(state, w.country).has(w.target)) {
    const p = pickRegion(state, w, w.target);
    if (p >= 0) {
      w.region = p;
      return p;
    }
  }
  return home;
}

/** Expected share for c's side over region r if this wing joined (preview). */
export function previewShare(state: GameState, c: string, w: AirWing, r: number): { now: number; after: number } {
  const nav = state.navair!;
  const now = shareOf(regionFE(state, c, r));
  const cur = wingRegionNow(state, w);
  const p = wingPower(state, w);
  const a = (nav.ar ??= {});
  const saved = JSON.stringify([a[r] ?? null, a[cur] ?? null]);
  if (cur !== r) {
    const ar = (a[r] ??= {});
    ar[w.country] = (ar[w.country] ?? 0) + p;
    if (cur >= 0 && a[cur]) a[cur][w.country] = Math.max(0, (a[cur][w.country] ?? 0) - p);
  }
  const after = shareOf(regionFE(state, c, r));
  const [sr, sc] = JSON.parse(saved);
  if (sr) a[r] = sr;
  else delete a[r];
  if (cur >= 0 && cur !== r) {
    if (sc) a[cur] = sc;
    else delete a[cur];
  }
  return { now, after };
}

export function shareOf({ F, E }: { F: number; E: number }): number {
  return F + E <= 0 ? 0.5 : F / (F + E);
}

/** For migration of saves: each wing gets its region (defence: its base's; offensive: picked from its target). */
export function assignWingRegions(state: GameState): void {
  for (const w of state.navair!.wings) {
    if (w.mission === 'naval') continue;
    if (w.mission === 'defend') w.region = regionOf(state, w.base);
    else w.region = w.target ? pickRegion(state, w, w.target) : -1;
  }
}

export type { AirRegion };
