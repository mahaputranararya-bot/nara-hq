// Rework 7a: the sea-area graph (real sea areas from public/data/sea-areas.json). Shortest paths for fleets
// and trade, the seas of each coastal province, and the long way round when a strait is closed.
// Pure functions of the navair state; results are cached per state object (the graph never changes in a game).
import type { NavAirState } from './types';

/** True when the zones are real sea areas with links (rework 7a), not the old circle zones. */
export function hasGraph(nav: NavAirState): boolean {
  return nav.zones.length > 0 && Array.isArray(nav.zones[0].links);
}

const paCache = new WeakMap<NavAirState, Map<number, number[]>>();
/** Every sea area each coastal province touches (main area first). */
export function provAreas(nav: NavAirState): Map<number, number[]> {
  let m = paCache.get(nav);
  if (m && (m as Map<number, number[]> & { _z?: unknown })._z === nav.zones) return m;
  m = new Map();
  nav.zones.forEach((z, i) => {
    for (const p of z.coast) (m!.get(p) ?? m!.set(p, []).get(p)!).push(i);
  });
  for (const [p, list] of m) {
    const main = nav.provZone[p];
    if (main !== undefined && list.includes(main)) list.sort((a, b) => (a === main ? -1 : b === main ? 1 : a - b));
  }
  (m as Map<number, number[]> & { _z?: unknown })._z = nav.zones;
  paCache.set(nav, m);
  return m;
}

export interface SeaPath {
  /** Areas from start to end (inclusive). */
  path: number[];
  /** km of each leg. */
  legs: number[];
  km: number;
}

/** Dijkstra over the area graph from one or more sources; `skip(z)` = area cannot be entered. */
export function seaDistances(nav: NavAirState, from: number[], skip?: (z: number) => boolean): { dist: Float64Array; prev: Int32Array } {
  const n = nav.zones.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  for (const s of from) if (s >= 0 && s < n) dist[s] = 0;
  for (;;) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) ((best = dist[i]), (u = i));
    if (u < 0) break;
    done[u] = 1;
    for (const [v, km] of nav.zones[u].links ?? []) {
      if (done[v] || (skip && skip(v))) continue;
      const d = best + km;
      if (d < dist[v] || (d === dist[v] && u < prev[v])) ((dist[v] = d), (prev[v] = u));
    }
  }
  return { dist, prev };
}

const pathCache = new WeakMap<NavAirState, Map<string, SeaPath | null>>();
/** Shortest sea path between two areas (null = no way, e.g. the Caspian). */
export function seaPath(nav: NavAirState, a: number, b: number): SeaPath | null {
  let m = pathCache.get(nav);
  if (!m) pathCache.set(nav, (m = new Map()));
  const key = `${a}|${b}`;
  if (m.has(key)) return m.get(key)!;
  let out: SeaPath | null = null;
  if (a === b) out = { path: [a], legs: [], km: 0 };
  else {
    const { dist, prev } = seaDistances(nav, [a]);
    if (Number.isFinite(dist[b])) {
      const path = [b];
      while (path[0] !== a) path.unshift(prev[path[0]]);
      const legs: number[] = [];
      for (let k = 1; k < path.length; k++) legs.push(dist[path[k]] - dist[path[k - 1]]);
      out = { path, legs, km: dist[b] };
    }
  }
  m.set(key, out);
  return out;
}

const oceanCache = new WeakMap<NavAirState, number[]>();
function oceans(nav: NavAirState): number[] {
  let o = oceanCache.get(nav);
  if (!o) oceanCache.set(nav, (o = nav.zones.map((z, i) => (z.kind === 'ocean' ? i : -1)).filter((i) => i >= 0)));
  return o;
}

/** A closed strait lets a flow through when the exporter or the buyer is a friend of the closer. */
export function straitAllowed(closerFriends: Set<string>, a: string, b: string): boolean {
  return closerFriends.has(a) || closerFriends.has(b);
}

export interface RouteInfo {
  /** Shortest sea km with every strait open. */
  km0: number;
  /** Shortest sea km for this pair with today's closures (Infinity = no way). */
  km: number;
}

/**
 * Sea routes between exporters and buyers with today's strait closures. `areasOf(c)` = the country's sea areas;
 * `shut(zone, a, b)` = this closed strait is shut for the pair. Returns null when nothing is closed (no effect).
 */
export function routeTable(
  nav: NavAirState,
  exporters: string[],
  areasOf: (c: string) => number[],
  shut: (zone: number, a: string, b: string) => boolean,
): ((a: string, b: string) => RouteInfo | null) | null {
  const closed = Object.keys(nav.closed ?? {}).map(Number);
  if (!closed.length) return null;
  const open = new Map<string, Float64Array>();
  const shutDist = new Map<string, Float64Array | null>();
  const cache = new Map<string, RouteInfo | null>();
  return (a: string, b: string) => {
    const key = `${a}|${b}`;
    if (cache.has(key)) return cache.get(key)!;
    const fa = areasOf(a);
    let fb = areasOf(b);
    // A buyer with no coast gets its goods through a neighbour's port: the ship has to reach open ocean.
    if (!fb.length) fb = oceans(nav);
    let out: RouteInfo | null = null;
    if (fa.length && fb.length && exporters.includes(a)) {
      let d0 = open.get(a);
      if (!d0) open.set(a, (d0 = seaDistances(nav, fa).dist));
      const km0 = Math.min(...fb.map((z) => d0![z]));
      const blocked = closed.filter((z) => shut(z, a, b));
      if (Number.isFinite(km0) && blocked.length) {
        const bs = new Set(blocked);
        // Areas of the exporter that are themselves a shut strait cannot be used to start from.
        const starts = fa.filter((z) => !bs.has(z));
        // Rework 7b: one search per exporter and set of shut straits (was one per pair: ~2 s a month with Hormuz shut).
        const dk = `${a}|${blocked.join(',')}`;
        let d = shutDist.get(dk);
        if (d === undefined) shutDist.set(dk, (d = starts.length ? seaDistances(nav, starts, (z) => bs.has(z)).dist : null));
        const km = d ? Math.min(...fb.filter((z) => !bs.has(z)).map((z) => d[z]), Infinity) : Infinity;
        out = { km0, km };
      }
    }
    cache.set(key, out);
    return out;
  };
}
