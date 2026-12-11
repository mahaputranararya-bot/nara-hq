// Rework item 4a (fairer provinces), step 1: split very large admin-1 units.
//
// Rule (design v0.3 §8.2): weight = √(area / 10,000 km²) + 2 × √(population in millions).
// A unit with weight > 9 is cut into n = ceil(weight ÷ 6) parts (at most 6).
//
// How the cut works: the unit's GHSL 2025 population and land area are added up in 0.1° bins,
// then the unit is cut in two along its longer side where the two halves have weights closest to
// their share of the parts, and again inside each half (a k-d split), so every part is a
// rectangle of the unit. Each part is cut out of the full-detail Natural Earth shape with
// mapshaper (-clip bbox), so borders with neighbours stay exactly the same.
// Each part is named after the biggest Natural Earth populated place inside it,
// e.g. "Western Australia (Perth)"; a part with no listed place gets a compass name.
//
// Needs the caches of `npm run data` (simplified admin-1 shapes, grid statistics, GHSL grid).
// Writes:  scripts/.cache/admin1_fair.geojson   (Natural Earth admin-1 with the parts; not committed)
//          data/fair/split-plan.json            (which units were cut, how, and the part names)
// Then:    npx tsx scripts/build-data.ts          (builds the live province set into public/data/)

import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as topojsonClient from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
// @ts-expect-error no type declarations
import mapshaper from 'mapshaper';
import { multiPolygonAreaKm2, pointInRings, type Polygon, type Ring } from './lib/geo';
import { unitBinsFromGrid, type UnitBins } from './lib/raster';
import { adm2In, bboxOf, centreOf, hashString, loadAdm2, mosaicSeeds, polysOf, voronoiMosaic, wobble, type Adm2Source } from './lib/districts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, 'scripts', '.cache');
const OUT_DIR = path.join(ROOT, 'data', 'fair');

export const SPLIT_WEIGHT = 9;
export const PART_WEIGHT = 6;
export const MAX_PARTS = 6;
const BIN_DEG = 0.1;
/** Rework item 4c (WIP, not live yet): `--organic` cuts along admin-2 districts / a Voronoi mosaic instead of rectangles. */
const ORGANIC = process.argv.includes('--organic');

/** Provinces that must not change without a Games CEO check (design §8.2 rule 3): war fronts, Crimea, new capital. */
export const PROTECTED_ENTITIES = new Set(['UKR', 'PSE', 'ISR']);
export const PROTECTED_NAMES = new Set(['RUS|Belgorod', 'RUS|Kursk', 'RUS|Bryansk', 'RUS|Rostov', 'RUS|Voronezh', 'IDN|East Kalimantan']);

export function provinceWeight(areaKm2: number, pop: number): number {
  return Math.sqrt(Math.max(0, areaKm2) / 10000) + 2 * Math.sqrt(Math.max(0, pop) / 1e6);
}

interface Rect {
  i0: number;
  i1: number;
  j0: number;
  j1: number;
}

/** k-d split of the bins into `n` rectangles of similar weight. */
function kdSplit(b: UnitBins, n: number): Rect[] {
  const sumRect = (r: Rect) => {
    let a = 0;
    let p = 0;
    for (let j = r.j0; j < r.j1; j++)
      for (let i = r.i0; i < r.i1; i++) {
        a += b.area[j * b.nx + i];
        p += b.pop[j * b.nx + i];
      }
    return provinceWeight(a, p);
  };
  const tight = (r: Rect): Rect => {
    let i0 = r.i1, i1 = r.i0, j0 = r.j1, j1 = r.j0; // prettier-ignore
    for (let j = r.j0; j < r.j1; j++)
      for (let i = r.i0; i < r.i1; i++)
        if (b.area[j * b.nx + i] > 0) {
          i0 = Math.min(i0, i);
          i1 = Math.max(i1, i + 1);
          j0 = Math.min(j0, j);
          j1 = Math.max(j1, j + 1);
        }
    return i1 > i0 ? { i0, i1, j0, j1 } : r;
  };
  const go = (outer: Rect, k: number): Rect[] => {
    if (k <= 1) return [outer];
    const t = tight(outer);
    const k1 = Math.floor(k / 2);
    const k2 = k - k1;
    const midLat = b.y0 - ((t.j0 + t.j1) / 2) * b.bin;
    const wKm = (t.i1 - t.i0) * Math.cos((midLat * Math.PI) / 180);
    const hKm = t.j1 - t.j0;
    const alongX = wKm >= hKm;
    const lo = alongX ? t.i0 : t.j0;
    const hi = alongX ? t.i1 : t.j1;
    let best = -1;
    let bestScore = Infinity;
    for (let c = lo + 1; c < hi; c++) {
      const A = alongX ? { ...outer, i1: c } : { ...outer, j1: c };
      const B = alongX ? { ...outer, i0: c } : { ...outer, j0: c };
      const s = Math.abs(sumRect(A) / k1 - sumRect(B) / k2);
      if (s < bestScore) {
        bestScore = s;
        best = c;
      }
    }
    if (best < 0) return [outer];
    const A = alongX ? { ...outer, i1: best } : { ...outer, j1: best };
    const B = alongX ? { ...outer, i0: best } : { ...outer, j0: best };
    return [...go(A, k1), ...go(B, k2)];
  };
  return go({ i0: 0, i1: b.nx, j0: 0, j1: b.ny }, n);
}

const COMPASS = ['East', 'North-east', 'North', 'North-west', 'West', 'South-west', 'South', 'South-east'];
function compass(dx: number, dy: number): string {
  if (Math.hypot(dx, dy) < 1e-9) return 'Centre';
  const a = Math.atan2(dy, dx);
  return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const rules = JSON.parse(await readFile(path.join(ROOT, 'data', 'world-rules.json'), 'utf8'));
  const topo = JSON.parse(await readFile(path.join(CACHE, 'admin1_simplified_12.topo.json'), 'utf8')) as Topology;
  const geoms = (topo.objects.units as GeometryCollection<any>).geometries.filter((g) => g.type === 'Polygon' || g.type === 'MultiPolygon');
  const statsFile = readdirSync(CACHE).find((f) => f.startsWith(`grid_stats_12_${geoms.length}_`));
  if (!statsFile) throw new Error('Run `npm run data` first (grid statistics cache missing).');
  const grid = JSON.parse(await readFile(path.join(CACHE, statsFile), 'utf8'));
  const overrides = new Map<string, any>(rules.provinceOverrides.map((o: any) => [o.adm1_code, o]));
  const dependencies: Record<string, string> = rules.dependencies;

  // 1. Which units to split.
  const cands: { gi: number; code: string; entity: string; name: string; area: number; pop: number; w: number; n: number; polys: Polygon[] }[] = [];
  geoms.forEach((g, gi) => {
    const p = g.properties;
    const ov = overrides.get(p.adm1_code);
    const entity: string = ov?.entity ?? p.adm0_a3;
    const name: string = ov?.name ?? rules.provinceNames?.[p.adm1_code] ?? p.name_en ?? p.name ?? 'Unnamed';
    const feat = topojsonClient.feature(topo, g as any) as any;
    const polys: Polygon[] = feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates;
    const area = multiPolygonAreaKm2(polys);
    const pop = grid.pop[gi];
    const w = provinceWeight(area, pop);
    if (w <= SPLIT_WEIGHT || ov || PROTECTED_ENTITIES.has(entity) || PROTECTED_NAMES.has(`${entity}|${name}`)) return;
    if (entity in dependencies && area < 50000) return;
    cands.push({ gi, code: p.adm1_code, entity, name, area, pop, w, n: Math.min(MAX_PARTS, Math.ceil(w / PART_WEIGHT)), polys });
  });
  console.log(`${cands.length} units over weight ${SPLIT_WEIGHT}; ${cands.reduce((s, c) => s + c.n, 0)} parts`);

  // 2. Population/area bins from the GHSL grid (one pass, ~1-3 minutes).
  const tif = path.join(CACHE, 'ghsl', 'GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.tif');
  if (!existsSync(tif)) throw new Error('GHSL grid missing; run `npm run data` first.');
  const bins = await unitBinsFromGrid(tif, cands.map((c) => c.polys), BIN_DEG, console.log);

  // 3. Cut rectangles, clip the full-detail shapes, name the parts.
  const raw = JSON.parse(await readFile(path.join(CACHE, 'ne_10m_admin_1_states_provinces.geojson'), 'utf8'));
  const rawByCode = new Map<string, any>(raw.features.map((f: any) => [f.properties.adm1_code, f]));
  const places = JSON.parse(await readFile(path.join(CACHE, 'ne_10m_populated_places_simple.geojson'), 'utf8')).features as any[];
  const replaced = new Map<string, any[]>();
  const plan: any[] = [];
  const adm2 = new Map<string, Adm2Source>();
  const methods: Record<string, number> = { adm2: 0, mosaic: 0, rect: 0 };
  const oldPlan = existsSync(path.join(OUT_DIR, 'split-plan.json')) ? JSON.parse(await readFile(path.join(OUT_DIR, 'split-plan.json'), 'utf8')) : null;
  const oldNames = new Map<string, string[]>((oldPlan?.plan ?? []).map((u: any) => [u.adm1_code, u.parts.map((q: any) => q.name)]));
  const renamed: string[] = [];
  const rectPolysHas = (polys: Polygon[], x: number, y: number) => polys.some((poly) => pointInRings(x, y, poly as Ring[]));
  for (let k = 0; k < cands.length; k++) {
    const c = cands[k];
    const b = bins[k];
    const rects = kdSplit(b, c.n);
    const src = rawByCode.get(c.code);
    if (!src) throw new Error(`raw feature ${c.code} missing`);
    const parts: any[] = [];
    const margin = 2;
    const unitCx = b.x0 + (b.nx / 2) * b.bin;
    const unitCy = b.y0 - (b.ny / 2) * b.bin;
    const fullBox = [b.x0 - margin, b.y0 - b.ny * b.bin - margin, b.x0 + b.nx * b.bin + margin, b.y0 + margin];
    const rectOf = (x: number, y: number) => {
      const i = Math.min(b.nx - 1e-6, Math.max(0, (x - b.x0) / b.bin));
      const j = Math.min(b.ny - 1e-6, Math.max(0, (b.y0 - y) / b.bin));
      const k = rects.findIndex((r) => i >= r.i0 && i < r.i1 && j >= r.j0 && j < r.j1);
      return k < 0 ? 0 : k;
    };
    const inUnit = (x: number, y: number) => {
      const i = Math.floor((x - b.x0) / b.bin);
      const j = Math.floor((b.y0 - y) / b.bin);
      return i >= 0 && j >= 0 && i < b.nx && j < b.ny && b.area[j * b.nx + i] > 0;
    };
    // Districts: real admin-2 borders where the licence allows, else a wobbly Voronoi mosaic.
    if (ORGANIC && !adm2.has(c.entity)) adm2.set(c.entity, await loadAdm2(c.entity, CACHE, console.log));
    const gb = adm2.get(c.entity) ?? { iso: c.entity, ok: false, licence: "", source: "", year: "", features: [] };
    const seed = hashString(c.code);
    // The biggest listed place of each rectangle (the part's name) keeps its district in that part.
    const rectBox = (r: Rect) => [
      r.i0 === 0 ? b.x0 - margin : b.x0 + r.i0 * b.bin,
      r.j1 === b.ny ? b.y0 - b.ny * b.bin - margin : b.y0 - r.j1 * b.bin,
      r.i1 === b.nx ? b.x0 + b.nx * b.bin + margin : b.x0 + r.i1 * b.bin,
      r.j0 === 0 ? b.y0 + margin : b.y0 - r.j0 * b.bin,
    ];
    const anchors = rects.map((r) => {
      const [minX, minY, maxX, maxY] = rectBox(r);
      let best: { x: number; y: number; pop: number } | null = null;
      for (const pl of places) {
        const [x, y] = pl.geometry.coordinates;
        const pp = pl.properties.pop_max ?? 0;
        if (x >= minX && x < maxX && y >= minY && y < maxY && (!best || pp > best.pop) && rectPolysHas(c.polys, x, y)) best = { x, y, pop: pp };
      }
      return best;
    });
    const group = (districts: Polygon[][], bend: boolean) => {
      const span = Math.max(fullBox[2] - fullBox[0], fullBox[3] - fullBox[1]) / Math.sqrt(c.n);
      const wob = wobble(seed, span);
      const gs = districts.map((d) => {
        const [x, y] = centreOf(d);
        const [dx, dy] = bend ? wob(x, y) : [0, 0];
        return rectOf(x + dx, y + dy);
      });
      anchors.forEach((a, k) => {
        if (!a) return;
        const di = districts.findIndex((d) => d.some((poly) => pointInRings(a.x, a.y, poly as Ring[])));
        if (di >= 0) gs[di] = k;
      });
      return gs;
    };
    // Mosaic: the wobble makes groups uneven, so hand border cells from heavy groups to lighter
    // neighbours (anchor cells stay) until no part is more than 8% above the mean weight.
    const balanceMosaic = (districts: Polygon[][], gs: number[]) => {
      const seeds = mosaicSeeds.get(districts)!;
      const kx = Math.cos((((fullBox[1] + fullBox[3]) / 2) * Math.PI) / 180);
      const nearest = (x: number, y: number) => {
        let bi = 0, bd = Infinity; // prettier-ignore
        for (let i = 0; i < seeds.length; i++) {
          const d = ((seeds[i][0] - x) * kx) ** 2 + (seeds[i][1] - y) ** 2;
          if (d < bd) { bd = d; bi = i; } // prettier-ignore
        }
        return bi;
      };
      const cA = new Float64Array(districts.length);
      const cP = new Float64Array(districts.length);
      for (let j = 0; j < b.ny; j++)
        for (let i = 0; i < b.nx; i++) {
          const a = b.area[j * b.nx + i];
          if (!a) continue;
          const n = nearest(b.x0 + (i + 0.5) * b.bin, b.y0 - (j + 0.5) * b.bin);
          cA[n] += a;
          cP[n] += b.pop[j * b.nx + i];
        }
      // neighbours: cells whose seeds are close (jittered grid spacing)
      const sp = Math.sqrt(((fullBox[2] - fullBox[0]) * kx * (fullBox[3] - fullBox[1])) / districts.length);
      const nb = seeds.map((p, i) => seeds.map((q, j) => (j !== i && Math.hypot((p[0] - q[0]) * kx, p[1] - q[1]) < 1.6 * sp ? j : -1)).filter((j) => j >= 0));
      const fixed = new Set<number>();
      anchors.forEach((a) => a && fixed.add(nearest(a.x, a.y)));
      const g = gs.slice();
      const wOf = () => rects.map((_, k) => {
        let a = 0, p = 0; // prettier-ignore
        g.forEach((gk, i) => { if (gk === k) { a += cA[i]; p += cP[i]; } }); // prettier-ignore
        return provinceWeight(a, p);
      });
      for (let it = 0; it < 400; it++) {
        const w = wOf();
        const mean = w.reduce((x, y) => x + y, 0) / w.length;
        const hk = w.indexOf(Math.max(...w));
        if (w[hk] <= mean * 1.08) break;
        // best move: a cell of hk with land, next to a lighter group, that lowers the max
        let best = -1, bestTo = -1, bestScore = w[hk]; // prettier-ignore
        for (let i = 0; i < g.length; i++) {
          if (g[i] !== hk || fixed.has(i) || !cA[i]) continue;
          for (const j of nb[i]) {
            const to = g[j];
            if (to === hk || w[to] >= w[hk]) continue;
            // keep hk connected: the cell must touch another hk cell on at most... (simple rule: it has a neighbour outside hk)
            const g2 = g.slice();
            g2[i] = to;
            let a1 = 0, p1 = 0, a2 = 0, p2 = 0; // prettier-ignore
            g2.forEach((gk, c) => { if (gk === hk) { a1 += cA[c]; p1 += cP[c]; } else if (gk === to) { a2 += cA[c]; p2 += cP[c]; } }); // prettier-ignore
            const score = Math.max(provinceWeight(a1, p1), provinceWeight(a2, p2));
            if (score < bestScore - 1e-6) { bestScore = score; best = i; bestTo = to; } // prettier-ignore
          }
        }
        if (best < 0) break;
        g[best] = bestTo;
      }
      return g;
    };
    const allUsed = (districts: Polygon[][], groups: number[]) =>
      rects.every((_, k) => districts.some((d, di) => groups[di] === k && inUnit(...centreOf(d))));
    const rectCut = async () => {
      const out: any[] = [];
      for (const r of rects) {
        const [minX, minY, maxX, maxY] = rectBox(r);
        const o = await mapshaper.applyCommands(`-i in.json -clip bbox=${minX},${minY},${maxX},${maxY} -o out.json format=geojson`, { 'in.json': { type: 'FeatureCollection', features: [src] } });
        out.push(JSON.parse(String(o['out.json'])).features?.[0]?.geometry ?? null);
      }
      return out;
    };
    const districtCut = async (method: 'adm2' | 'mosaic'): Promise<any[] | null> => {
      let districts: Polygon[][];
      let groups: number[];
      if (method === 'adm2') {
        if (!gb.ok) return null;
        districts = adm2In(gb, fullBox);
        groups = group(districts, false);
        if (districts.length < c.n * 3 || !allUsed(districts, groups)) return null;
      } else {
        districts = voronoiMosaic(fullBox, 320, seed);
        groups = group(districts, true);
        if (!allUsed(districts, groups)) groups = group(districts, false);
        groups = balanceMosaic(districts, groups);
      }
      const distFc = {
        type: 'FeatureCollection',
        features: districts.map((d, di) => ({ type: 'Feature', properties: { g: groups[di] }, geometry: { type: 'MultiPolygon', coordinates: d } })),
      };
      const clipOut = await mapshaper.applyCommands(`-i d.json snap -dissolve g ${method === 'adm2' ? '-buffer 3km' : ''} -o c.json format=geojson`, { 'd.json': distFc });
      const clips = new Map<number, any>();
      for (const f of JSON.parse(String(clipOut['c.json'])).features) clips.set(f.properties.g, f);
      if (method === 'adm2') {
        // The 3 km buffer only fills gaps along the outer border (geoBoundaries vs Natural Earth lines);
        // it must not eat a neighbouring group (small city districts such as the City of Sydney).
        const plainOut = await mapshaper.applyCommands('-i d.json snap -dissolve g -o c.json format=geojson', { 'd.json': distFc });
        const plain = JSON.parse(String(plainOut['c.json'])).features as any[];
        for (const [g, f] of [...clips]) {
          const others = { type: 'FeatureCollection', features: plain.filter((o) => o.properties.g !== g) };
          if (!others.features.length) continue;
          const e = await mapshaper.applyCommands('-i a.json -erase b.json -o o.json format=geojson', { 'a.json': { type: 'FeatureCollection', features: [f] }, 'b.json': others });
          const ef = JSON.parse(String(e['o.json'])).features?.[0];
          if (ef?.geometry) clips.set(g, ef);
        }
      }
      let rem: any = { type: 'FeatureCollection', features: [src] };
      const out: any[] = [];
      for (let k = 0; k < rects.length; k++) {
        if (k === rects.length - 1) {
          out.push(rem.features?.[0]?.geometry ?? null);
          break;
        }
        const clip = clips.get(k);
        if (!clip) return null;
        const cfc = { type: 'FeatureCollection', features: [clip] };
        const a = await mapshaper.applyCommands('-i r.json -clip c.json -o o.json format=geojson', { 'r.json': rem, 'c.json': cfc });
        const e = await mapshaper.applyCommands('-i r.json -erase c.json -o o.json format=geojson', { 'r.json': rem, 'c.json': cfc });
        out.push(JSON.parse(String(a['o.json'])).features?.[0]?.geometry ?? null);
        rem = JSON.parse(String(e['o.json']));
      }
      // Every part must keep real land (at least 3% of the unit), or this cut is not used.
      const ok = out.every((g) => g && multiPolygonAreaKm2(polysOf(g)) >= 0.03 * c.area);
      return ok ? out : null;
    };
    let method: 'adm2' | 'mosaic' | 'rect' = 'rect';
    let geomsOut: any[] | null = null;
    if (ORGANIC) {
      for (const m of ['adm2', 'mosaic'] as const) {
        geomsOut = await districtCut(m);
        if (geomsOut) {
          method = m;
          break;
        }
        if (m === 'adm2' && gb.ok) console.log(`  ${c.name}: admin-2 cut left a part without land, using the mosaic`);
      }
    }
    if (!geomsOut) {
      if (ORGANIC) console.log(`  ${c.name}: organic cuts failed, straight cuts kept`);
      geomsOut = await rectCut();
    }
    methods[method]++;
    // People per part: GHSL bins by bin centre.
    const partPolys = geomsOut.map((g) => polysOf(g));
    const partBoxes = partPolys.map((ps) => (ps.length ? bboxOf(ps) : [0, 0, -1, -1]));
    const partPop = new Array(rects.length).fill(0);
    for (let j = 0; j < b.ny; j++)
      for (let i = 0; i < b.nx; i++) {
        const v = b.pop[j * b.nx + i];
        if (!v) continue;
        const x = b.x0 + (i + 0.5) * b.bin;
        const y = b.y0 - (j + 0.5) * b.bin;
        let k = partPolys.findIndex((ps, pk) => x >= partBoxes[pk][0] && x <= partBoxes[pk][2] && y >= partBoxes[pk][1] && y <= partBoxes[pk][3] && ps.some((poly) => pointInRings(x, y, poly as Ring[])));
        if (k < 0) k = rectOf(x, y);
        partPop[k] += v;
      }
    for (let k = 0; k < rects.length; k++) {
      const r = rects[k];
      const polys = partPolys[k];
      if (!polys.length) continue;
      const minX = r.i0 === 0 ? b.x0 - margin : b.x0 + r.i0 * b.bin;
      const maxX = r.i1 === b.nx ? b.x0 + b.nx * b.bin + margin : b.x0 + r.i1 * b.bin;
      const maxY = r.j0 === 0 ? b.y0 + margin : b.y0 - r.j0 * b.bin;
      const minY = r.j1 === b.ny ? b.y0 - b.ny * b.bin - margin : b.y0 - r.j1 * b.bin;
      const area = multiPolygonAreaKm2(polys);
      // Name: the biggest listed place of the old rectangle if it is still inside, else the biggest inside the new part.
      let oldCity: { name: string; pop: number; x: number; y: number } | null = null;
      let city: { name: string; pop: number } | null = null;
      const pb = partBoxes[k];
      for (const pl of places) {
        const [x, y] = pl.geometry.coordinates;
        const pp = pl.properties.pop_max ?? 0;
        if (x >= minX && x < maxX && y >= minY && y < maxY && (!oldCity || pp > oldCity.pop) && rectPolysHas(c.polys, x, y)) oldCity = { name: pl.properties.name, pop: pp, x, y };
        if (x < pb[0] || x > pb[2] || y < pb[1] || y > pb[3]) continue;
        if (city && pp <= city.pop) continue;
        if (polys.some((poly) => pointInRings(x, y, poly as Ring[]))) city = { name: pl.properties.name, pop: pp };
      }
      // Keep the old name unless the old city now lies inside another part (e.g. a coastal city just outside the full-detail shape).
      const inOther = (x: number, y: number) => partPolys.some((ps, pk) => pk !== k && ps.some((poly) => pointInRings(x, y, poly as Ring[])));
      if (oldCity && !inOther(oldCity.x, oldCity.y)) city = { name: oldCity.name, pop: oldCity.pop };
      else if (oldCity?.name !== city?.name) renamed.push(`${c.name}: ${oldCity?.name ?? '(compass)'} -> ${city?.name ?? '(compass)'}`);
      const cx = (Math.max(minX, b.x0) + Math.min(maxX, b.x0 + b.nx * b.bin)) / 2;
      const cy = (Math.min(maxY, b.y0) + Math.max(minY, b.y0 - b.ny * b.bin)) / 2;
      parts.push({ f: { geometry: geomsOut[k] }, area, pop: partPop[k], city, method, dir: compass(cx - unitCx, cy - unitCy), bbox: pb.map((v) => Math.round(v * 100) / 100) });
    }
    // Names: biggest city, else compass; make unique inside the unit.
    const used = new Set<string>();
    parts.forEach((p, pi) => {
      let label = p.city?.name ?? p.dir;
      if (used.has(label) || label === c.name) label = p.dir;
      if (used.has(label)) label = `${p.dir} ${pi + 1}`;
      used.add(label);
      p.name = `${c.name} (${label})`;
    });
    // Item 4c: names are pinned to the live set (same part index = same id and name), so saves, tests and data keep working.
    const pinned = oldNames.get(c.code);
    // ...unless a pinned name's city now lies in another part of the unit: then the whole unit takes the new names.
    const placeIn = (label: string, polys: Polygon[]) =>
      places.some((pl: any) => pl.properties.name === label && polys.some((poly) => pointInRings(pl.geometry.coordinates[0], pl.geometry.coordinates[1], poly as Ring[])));
    const misnamed =
      !!pinned &&
      pinned.some((nm, pi) => {
        const label = /\(([^)]+)\)$/.exec(nm)?.[1] ?? '';
        const own = polysOf(parts[pi]?.f.geometry);
        return !placeIn(label, own) && parts.some((q, qi) => qi !== pi && placeIn(label, polysOf(q.f.geometry)));
      });
    if (misnamed) renamed.push(`RENAMED ${c.name}: ${pinned!.join(', ')} -> ${parts.map((p) => p.name).join(', ')}`);
    if (pinned && pinned.length === parts.length && !misnamed)
      parts.forEach((p, pi) => {
        if (p.name !== pinned[pi]) renamed.push(`${p.name} kept as ${pinned[pi]}`);
        p.name = pinned[pi];
      });
    replaced.set(
      c.code,
      parts.map((p, pi) => ({
        type: 'Feature',
        geometry: p.f.geometry,
        properties: {
          ...src.properties,
          adm1_code: `${c.code}~${pi + 1}`,
          name: p.name,
          name_en: p.name,
          latitude: null,
          longitude: null,
          split_of: c.name,
        },
      })),
    );
    plan.push({
      adm1_code: c.code,
      entity: c.entity,
      name: c.name,
      areaKm2: Math.round(c.area),
      population: Math.round(c.pop),
      weight: Math.round(c.w * 10) / 10,
      parts: parts.map((p) => ({
        name: p.name,
        areaKm2: Math.round(p.area),
        population: Math.round(p.pop),
        weight: Math.round(provinceWeight(p.area, p.pop) * 10) / 10,
        namedAfter: p.city ? 'city' : 'compass',
        cut: p.method,
        bbox: p.bbox,
      })),
    });
  }
  const features: any[] = [];
  for (const f of raw.features) {
    const rep = replaced.get(f.properties.adm1_code);
    if (rep) features.push(...rep);
    else features.push(f);
  }
  await writeFile(path.join(CACHE, 'admin1_fair.geojson'), JSON.stringify({ type: 'FeatureCollection', features }));
  await writeFile(
    path.join(OUT_DIR, 'split-plan.json'),
    JSON.stringify(
      {
        _about:
          'Rework item 4a: Natural Earth admin-1 units with weight = sqrt(area/10,000 km2) + 2 x sqrt(population millions) above 9, cut into ceil(weight/6) parts (max 6) by a k-d split of GHSL 2025 population and area in 0.1-degree bins. Written by scripts/build-fair-split.ts.',
        units: plan.length,
        parts: plan.reduce((s, p) => s + p.parts.length, 0),
        plan,
      },
      null,
      1,
    ),
  );
  console.log(`cut lines: ${methods.adm2} units along geoBoundaries admin-2, ${methods.mosaic} along a Voronoi mosaic`);
  console.log(`name differences pinned to the old name (${renamed.length}): ${renamed.join('; ')}`);
  const licences = [...adm2.values()].map((s) => ({ iso: s.iso, used: s.ok, licence: s.licence, source: s.source, year: s.year }));
  if (ORGANIC) await writeFile(path.join(OUT_DIR, 'cut-sources.json'), JSON.stringify({ _about: 'Rework item 4c: admin-2 sources per country for the cut lines of split provinces (geoBoundaries gbOpen, simplified). used=false: licence not reusable without share-alike (or no data), Voronoi mosaic instead.', methods, licences }, null, 1));
  console.log(`wrote ${features.length} features (${raw.features.length} before), ${plan.length} units split`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
