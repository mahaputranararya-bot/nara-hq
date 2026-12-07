// The province graph, sides at war, supply and paths (design §3.6).
import type { GameState } from '../state';
import { MIL } from './rules';
import { seaBlocked } from '../navair';
import type { MilitaryMapInput, MilMap, Terrain, WarMil } from './types';

const TERRAINS: Terrain[] = ['plains', 'hills', 'mountains', 'forest', 'jungle', 'desert', 'marsh', 'urban'];

function km(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Land + sea neighbours with travel distances (km between label points; sea: gap + both halves). */
export function buildMilMap(m: MilitaryMapInput, nProvinces: number): MilMap {
  const nb: [number, number, number][][] = Array.from({ length: nProvinces }, () => []);
  const dist = (a: number, b: number) => Math.max(20, Math.round(km(m.lon[a], m.lat[a], m.lon[b], m.lat[b])));
  for (let a = 0; a < Math.min(nProvinces, m.adj.length); a++) for (const b of m.adj[a]) if (b < nProvinces) nb[a].push([b, dist(a, b), 0]);
  for (const [a, b] of m.sea) {
    if (a >= nProvinces || b >= nProvinces) continue;
    const d = dist(a, b);
    nb[a].push([b, d, 1]);
    nb[b].push([a, d, 1]);
  }
  const terrain = Array.from({ length: nProvinces }, (_, i) => (TERRAINS.includes(m.terrain[i] as Terrain) ? (m.terrain[i] as Terrain) : 'plains'));
  return { nb, terrain, capitals: { ...m.capitals } };
}

export function activeWars(state: GameState): { id: string; mil: WarMil }[] {
  const out: { id: string; mil: WarMil }[] = [];
  for (const w of state.wars) if (w.mil && !w.mil.ended) out.push({ id: w.id, mil: w.mil });
  return out;
}

/** Enemies of each country in active wars (rebuilt when wars change; cheap). */
export function enemyMap(state: GameState): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    let s = m.get(a);
    if (!s) m.set(a, (s = new Set()));
    s.add(b);
  };
  for (const { mil } of activeWars(state))
    for (const a of mil.sideA)
      for (const b of mil.sideB) {
        add(a, b);
        add(b, a);
      }
  return m;
}

/** Co-belligerents (same side in an active war) plus the country itself. */
export function friendSet(state: GameState, c: string): Set<string> {
  const s = new Set([c]);
  for (const { mil } of activeWars(state)) {
    if (mil.sideA.includes(c)) for (const x of mil.sideA) s.add(x);
    if (mil.sideB.includes(c)) for (const x of mil.sideB) s.add(x);
  }
  return s;
}

export function capitalOf(state: GameState, c: string): number | null {
  const econ = state.countries[c]?.econ;
  if (econ?.capitalProvince != null) return econ.capitalProvince;
  const cap = state.military?.map.capitals[c];
  return cap ?? null;
}

/**
 * Supply of country c in every province it can reach (§3.6): 1 at the capital, multiplied each step
 * by 1 − supplyLossPer100Km × (km / 100) × (11 − infrastructure) / 10 (sea steps × seaHopFactor), through provinces held by
 * c or its co-belligerents; enemy-held neighbours get enemyProvinceSupply of the best adjacent value.
 * Floor supplyFloor everywhere else. Returned as province index -> 0–1.
 */
export function computeSupply(state: GameState, c: string): Map<number, number> {
  const mil = state.military!;
  const out = new Map<number, number>();
  const cap = capitalOf(state, c);
  if (cap === null) return out;
  const friends = friendSet(state, c);
  const enemies = enemyMap(state).get(c) ?? new Set<string>();
  const capCtrl = state.provinces[cap]?.controller;
  // A lost capital: supply starts from the best-held province of the owner instead.
  let start = cap;
  if (!friends.has(capCtrl)) {
    const own = state.countries[c]?.econ?.provinces.filter((i) => state.provinces[i].controller === c) ?? [];
    if (own.length === 0) return out;
    start = own.reduce((b, i) => ((state.provinces[i].econ?.gdp ?? 0) > (state.provinces[b].econ?.gdp ?? 0) ? i : b), own[0]);
  }
  // Best-first search on the product (Dijkstra on −log).
  const best = new Map<number, number>([[start, 1]]);
  const heap: [number, number][] = [[1, start]];
  while (heap.length) {
    let bi = 0;
    for (let i = 1; i < heap.length; i++) if (heap[i][0] > heap[bi][0]) bi = i;
    const [v, p] = heap[bi];
    heap[bi] = heap[heap.length - 1];
    heap.pop();
    if (v < (best.get(p) ?? 0)) continue;
    out.set(p, v);
    for (const [q, km, sea] of mil.map.nb[p]) {
      // Stage 6: no supply across a sea where the enemy has naval supremacy.
      if (sea && state.navair && seaBlocked(state, c, p, q)) continue;
      const ctrl = state.provinces[q].controller;
      if (!friends.has(ctrl)) {
        if (enemies.has(ctrl)) {
          const e = v * MIL.enemyProvinceSupply;
          if (e > (out.get(q) ?? 0) && !best.has(q)) out.set(q, Math.max(out.get(q) ?? 0, e));
        }
        continue;
      }
      const infra = state.provinces[q].econ?.infra ?? 5;
      const hop = Math.max(0.5, 1 - (MIL.supplyLossPer100Km * (km / 100) * (11 - infra)) / 10);
      const nv = v * hop * (sea ? MIL.seaHopFactor : 1);
      if (nv > (best.get(q) ?? 0)) {
        best.set(q, nv);
        heap.push([nv, q]);
      }
    }
  }
  return out;
}

/** Shortest path (fewest steps) from a to b for country c; enemy provinces only as the last step. Returns steps after a. */
export function findPath(state: GameState, c: string, a: number, b: number): number[] | null {
  if (a === b) return [];
  const mil = state.military!;
  const friends = friendSet(state, c);
  const enemies = enemyMap(state).get(c) ?? new Set<string>();
  const prev = new Map<number, number>([[a, -1]]);
  const queue = [a];
  for (let qi = 0; qi < queue.length; qi++) {
    const p = queue[qi];
    for (const [q, , sea] of mil.map.nb[p]) {
      if (prev.has(q)) continue;
      if (sea && state.navair && seaBlocked(state, c, p, q)) continue;
      const ctrl = state.provinces[q].controller;
      const isEnemy = enemies.has(ctrl);
      if (!friends.has(ctrl) && !(isEnemy && q === b)) continue;
      prev.set(q, p);
      if (q === b) {
        const path: number[] = [];
        for (let x = b; x !== a; x = prev.get(x)!) path.push(x);
        return path.reverse();
      }
      if (!isEnemy) queue.push(q);
    }
  }
  return null;
}

export function edge(map: MilMap, a: number, b: number): [number, number, number] | undefined {
  return map.nb[a].find((e) => e[0] === b);
}
