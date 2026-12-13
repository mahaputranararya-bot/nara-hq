// Rework 7a: real sea areas. Builds public/data/sea-areas.json from
//   - Natural Earth 10m marine polygons (public domain; scripts/.cache/ne_10m_geography_marine_polys.geojson,
//     fetched from raw.githubusercontent.com/nvkelso/natural-earth-vector when missing),
//   - the game's province shapes (public/data/provinces.topo.json, the land mask and the coasts),
//   - the war map's sea crossings (public/data/military-map.json), which each get the sea area they cross.
//   npx tsx scripts/build-sea-areas.ts
//
// Method (deterministic, no randomness):
// 1. A 0.2° grid of the world (60°S–84°N). Cells whose centre is inside a province are land; the rest is sea.
//    Sea pieces smaller than MIN_COMPONENT cells or with no named sea in them (lakes inside provinces) are dropped.
// 2. Every sea cell takes the smallest named Natural Earth sea it lies in (seas, gulfs, bays, straits, channels,
//    oceans). Named pieces smaller than MERGE_KM2 are dissolved; cells with no name take the nearest named
//    cell of the same sea piece (breadth-first growth), so the areas cover the whole sea.
// 3. Straits / chokepoints (the STRAITS list, real ones only) are small special areas: a disc around the
//    narrows (plus the Natural Earth strait polygon of that name). Each one is linked to the seas at its two
//    ends even where the 0.2° grid is too coarse to see the water (Bosporus, Suez, Panama, Kerch ...).
// 4. Big areas (> SPLIT_KM2) are split into parts of similar size by k-means on the sphere (seeded by
//    farthest points, fixed order), named with plain compass words: "North Pacific (west)".
// 5. Links: areas whose cells touch, plus the strait links. Distance = great-circle km between area centres.
// 6. Coasts: a coastal province joins every area that touches its outline (the cell under each outline point
//    and its 4 neighbours), so a province can sit on several seas. Main area = the one it touches most.
// 7. Shapes: the cell outline of each area, simplified (Douglas-Peucker, SIMPLIFY_DEG), in map units
//    (x = longitude, y = Miller y, as the game draws). Holes are dropped (land is drawn on top).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { projectY } from '../src/map/projection';

const DIR = fileURLToPath(new URL('../public/data/', import.meta.url));
const CACHE = fileURLToPath(new URL('./.cache/', import.meta.url));
const NE_FILE = CACHE + 'ne_10m_geography_marine_polys.geojson';
const NE_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_geography_marine_polys.geojson';

const RES = 0.2;
const LAT0 = 84;
const LAT1 = -60;
const W = Math.round(360 / RES);
const H = Math.round((LAT0 - LAT1) / RES);
const MIN_COMPONENT = 25;
const MERGE_KM2 = 40_000;
const SPLIT_KM2 = 4_000_000;
const TARGET_PART_KM2 = 3_000_000;
const SIMPLIFY_DEG = 0.12;
/** Small named seas kept as their own areas (real, separate basins). */
const KEEP_SMALL = new Set(['Sea of Azov', 'Sea of Marmara', 'Gulf of Finland', 'Gulf of Riga']);
const CLASSES = new Set(['sea', 'gulf', 'bay', 'strait', 'channel', 'ocean', 'sound']);
const R_EARTH = 6371;

interface Strait {
  id: string;
  name: string;
  kind: 'strait' | 'canal';
  /** Disc centres [lon, lat] and radius (km). */
  at: [number, number][];
  r: number;
  /** Natural Earth polygons that belong to it. */
  ne?: string[];
  /** Points in the seas at its two ends (it is linked to the areas there). */
  ends: [number, number][];
}

// Real chokepoints (positions from standard atlases; radius just covers the narrows on a 0.2° grid).
const STRAITS: Strait[] = [
  { id: 'malacca', name: 'Strait of Malacca', kind: 'strait', at: [[101.0, 2.6], [103.8, 1.2]], r: 60, ne: ['Strait of Malacca', 'Strait of Singapore'], ends: [[97.0, 6.0], [104.6, 1.6]] },
  { id: 'sunda', name: 'Sunda Strait', kind: 'strait', at: [[105.8, -6.0]], r: 45, ends: [[106.3, -5.5], [105.2, -6.8]] },
  { id: 'lombok', name: 'Lombok Strait', kind: 'strait', at: [[115.75, -8.6]], r: 40, ends: [[115.8, -7.9], [115.7, -9.3]] },
  { id: 'hormuz', name: 'Strait of Hormuz', kind: 'strait', at: [[56.4, 26.45]], r: 55, ends: [[55.3, 26.2], [57.2, 25.6]] },
  { id: 'bab_el_mandeb', name: 'Bab-el-Mandeb', kind: 'strait', at: [[43.35, 12.65]], r: 45, ne: ['Bab el Mandeb'], ends: [[42.6, 13.8], [44.2, 12.1]] },
  { id: 'suez', name: 'Suez Canal', kind: 'canal', at: [[32.3, 31.35], [32.55, 29.85]], r: 30, ends: [[32.4, 31.8], [33.0, 29.2]] },
  { id: 'bosporus', name: 'Bosporus', kind: 'strait', at: [[29.05, 41.15]], r: 28, ne: ['Bosporus'], ends: [[29.4, 41.5], [28.8, 40.8]] },
  { id: 'dardanelles', name: 'Dardanelles', kind: 'strait', at: [[26.4, 40.2]], r: 32, ne: ['Dardanelles'], ends: [[27.3, 40.7], [25.8, 39.9]] },
  { id: 'kerch', name: 'Kerch Strait', kind: 'strait', at: [[36.55, 45.25]], r: 30, ends: [[36.8, 45.7], [36.6, 44.8]] },
  { id: 'gibraltar', name: 'Strait of Gibraltar', kind: 'strait', at: [[-5.6, 35.95]], r: 40, ne: ['Strait of Gibraltar'], ends: [[-6.9, 36.0], [-4.4, 36.2]] },
  { id: 'dover', name: 'Strait of Dover', kind: 'strait', at: [[1.45, 51.0]], r: 35, ends: [[0.4, 50.4], [2.4, 51.7]] },
  { id: 'danish', name: 'Danish Straits', kind: 'strait', at: [[12.7, 55.9], [10.9, 55.4]], r: 35, ne: ['Øresund'], ends: [[11.3, 56.9], [12.9, 54.8]] },
  { id: 'panama', name: 'Panama Canal', kind: 'canal', at: [[-79.85, 9.45], [-79.55, 8.85]], r: 28, ends: [[-79.9, 9.8], [-79.4, 8.5]] },
  { id: 'taiwan', name: 'Taiwan Strait', kind: 'strait', at: [[119.5, 24.3]], r: 70, ne: ['Taiwan Strait'], ends: [[121.2, 26.6], [118.0, 22.6]] },
  { id: 'otranto', name: 'Strait of Otranto', kind: 'strait', at: [[19.0, 40.3]], r: 40, ends: [[18.7, 41.2], [19.0, 39.4]] },
];

// ---------------------------------------------------------------- helpers

const RAD = Math.PI / 180;
const rowLat = (r: number) => LAT0 - (r + 0.5) * RES;
const colLon = (c: number) => -180 + (c + 0.5) * RES;
const cellOf = (lon: number, lat: number): [number, number] => [Math.min(W - 1, Math.max(0, Math.floor((lon + 180) / RES))), Math.min(H - 1, Math.max(0, Math.floor((LAT0 - lat) / RES)))];
const cellKm2 = (r: number) => (RES * RAD * R_EARTH) ** 2 * Math.cos(rowLat(r) * RAD);
function km(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const h = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** 4-neighbours (longitude wraps). */
function nb4(i: number): number[] {
  const r = Math.floor(i / W);
  const c = i % W;
  const out = [r * W + ((c + 1) % W), r * W + ((c + W - 1) % W)];
  if (r > 0) out.push(i - W);
  if (r < H - 1) out.push(i + W);
  return out;
}

/** Even-odd scanline fill of one polygon (rings in lon/lat) on the grid: calls set(cell) for every cell centre inside. */
function fillPolygon(rings: number[][][], set: (i: number) => void): void {
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const ring of rings) for (const p of ring) ((minLat = Math.min(minLat, p[1])), (maxLat = Math.max(maxLat, p[1])));
  const r0 = Math.max(0, Math.floor((LAT0 - maxLat) / RES));
  const r1 = Math.min(H - 1, Math.ceil((LAT0 - minLat) / RES));
  for (let r = r0; r <= r1; r++) {
    const y = rowLat(r);
    const xs: number[] = [];
    for (const ring of rings)
      for (let k = 0, n = ring.length, j = n - 1; k < n; j = k++) {
        const [x1, y1] = ring[j];
        const [x2, y2] = ring[k];
        if (y1 > y !== y2 > y) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k] + 180) / RES - 0.5));
      const c1 = Math.min(W - 1, Math.floor((xs[k + 1] + 180) / RES - 0.5));
      for (let c = c0; c <= c1; c++) set(r * W + c);
    }
  }
}

function polygonsOf(geom: { type: string; coordinates: any }): number[][][][] {
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}

// ---------------------------------------------------------------- inputs

async function loadNe(): Promise<any> {
  if (!existsSync(NE_FILE)) {
    console.log('fetching', NE_URL);
    const res = await fetch(NE_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(NE_FILE, await res.text());
  }
  return JSON.parse(readFileSync(NE_FILE, 'utf8'));
}

interface Topo {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: [number, number][][];
  objects: { provinces: { geometries: { type: string; arcs: any; properties: { id: number; name: string; owner: string; coastal?: boolean } }[] } };
}

async function main() {
  const topo = JSON.parse(readFileSync(DIR + 'provinces.topo.json', 'utf8')) as Topo;
  const mil = JSON.parse(readFileSync(DIR + 'military-map.json', 'utf8')) as { sea: [number, number, number][]; lon: number[]; lat: number[] };
  const ne = await loadNe();
  const [sx, sy] = topo.transform.scale;
  const [tx, ty] = topo.transform.translate;
  const arcs = topo.arcs.map((a) => {
    let x = 0;
    let y = 0;
    return a.map(([dx, dy]) => ((x += dx), (y += dy), [x * sx + tx, y * sy + ty]));
  });
  const ringOf = (refs: number[]) => {
    const out: number[][] = [];
    for (const r of refs) {
      const pts = r < 0 ? [...arcs[~r]].reverse() : arcs[r];
      out.push(...(out.length ? pts.slice(1) : pts));
    }
    return out;
  };
  const geoms = topo.objects.provinces.geometries;
  const provPolys: number[][][][][] = geoms.map((g) => (g.type === 'Polygon' ? [g.arcs.map(ringOf)] : g.type === 'MultiPolygon' ? g.arcs.map((p: number[][]) => p.map(ringOf)) : []));

  // 1. Land mask.
  const N = W * H;
  const land = new Uint8Array(N);
  const landProv = new Int32Array(N).fill(-1);
  provPolys.forEach((polys, p) => {
    for (const poly of polys) fillPolygon(poly, (i) => ((land[i] = 1), (landProv[i] = p)));
  });
  const countries = JSON.parse(readFileSync(DIR + 'countries.json', 'utf8')) as { countries: { id: string; name: string }[] };
  const cname = new Map(countries.countries.map((c) => [c.id, c.name]));

  // Sea pieces (connected components).
  const comp = new Int32Array(N).fill(-1);
  const compSize: number[] = [];
  for (let i = 0; i < N; i++) {
    if (land[i] || comp[i] >= 0) continue;
    const id = compSize.length;
    let n = 0;
    const q = [i];
    comp[i] = id;
    while (q.length) {
      const x = q.pop()!;
      n++;
      for (const y of nb4(x)) if (!land[y] && comp[y] < 0) ((comp[y] = id), q.push(y));
    }
    compSize.push(n);
  }

  // 2. Named seas: smallest polygon wins (fill largest first).
  const feats = (ne.features as any[])
    .filter((f) => CLASSES.has(f.properties.featurecla) && f.properties.name)
    .map((f) => ({ name: String(f.properties.name).replace(/\s+/g, ' ').trim(), cla: f.properties.featurecla as string, polys: polygonsOf(f.geometry), cells: 0 }));
  const featArea = feats.map((f) => {
    let a = 0;
    for (const p of f.polys) fillPolygon(p, (i) => (a += land[i] ? 0 : cellKm2(Math.floor(i / W))));
    return a;
  });
  const order = feats.map((_, k) => k).sort((a, b) => featArea[b] - featArea[a] || feats[a].name.localeCompare(feats[b].name));
  const named = new Int32Array(N).fill(-1);
  for (const k of order) for (const p of feats[k].polys) fillPolygon(p, (i) => !land[i] && (named[i] = k));
  // Keep sea pieces with a named sea in them (drops lakes inside provinces), or large ones.
  const compNamed = new Uint8Array(compSize.length);
  for (let i = 0; i < N; i++) if (named[i] >= 0 && comp[i] >= 0) compNamed[comp[i]] = 1;
  const keepComp = compSize.map((n, k) => n >= MIN_COMPONENT && (compNamed[k] === 1 || n >= 2000));
  const sea = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (!land[i] && keepComp[comp[i]]) sea[i] = 1;

  // Straits claim their discs and Natural Earth polygons.
  const straitCell = new Int32Array(N).fill(-1);
  STRAITS.forEach((s, k) => {
    const neIds = new Set((s.ne ?? []).map((n) => feats.findIndex((f) => f.name === n)).filter((x) => x >= 0));
    for (let i = 0; i < N; i++) {
      if (!sea[i]) continue;
      if (neIds.has(named[i])) straitCell[i] = k;
    }
    for (const [lon, lat] of s.at) {
      const dr = Math.ceil(s.r / (RES * 111)) + 1;
      const [c0, r0] = cellOf(lon, lat);
      const dc = Math.ceil(dr / Math.max(0.2, Math.cos(lat * RAD)));
      for (let r = r0 - dr; r <= r0 + dr; r++)
        for (let c = c0 - dc; c <= c0 + dc; c++) {
          if (r < 0 || r >= H) continue;
          const i = r * W + ((c + W) % W);
          if (sea[i] && km(lon, lat, colLon((c + W) % W), rowLat(r)) <= s.r) straitCell[i] = k;
        }
    }
  });

  // Dissolve small named pieces (by their cells left after straits); then grow names over unnamed cells.
  const cnt = new Map<number, number>();
  for (let i = 0; i < N; i++) if (sea[i] && straitCell[i] < 0 && named[i] >= 0) cnt.set(named[i], (cnt.get(named[i]) ?? 0) + cellKm2(Math.floor(i / W)));
  const label = new Int32Array(N).fill(-1); // area seed: feature index, or 100000 + strait index
  for (let i = 0; i < N; i++) {
    if (!sea[i]) continue;
    if (straitCell[i] >= 0) label[i] = 100000 + straitCell[i];
    else if (named[i] >= 0 && ((cnt.get(named[i]) ?? 0) >= MERGE_KM2 || KEEP_SMALL.has(feats[named[i]].name))) label[i] = named[i];
  }
  // Breadth-first growth of non-strait labels (straits stay small).
  {
    let front: number[] = [];
    for (let i = 0; i < N; i++) if (label[i] >= 0 && label[i] < 100000) front.push(i);
    while (front.length) {
      const next: number[] = [];
      for (const x of front)
        for (const y of nb4(x))
          if (sea[y] && label[y] < 0) {
            label[y] = label[x];
            next.push(y);
          }
      front = next;
    }
    // Sea pieces with only a strait in them (none expected) or nothing: give them to the nearest label later.
    for (let i = 0; i < N; i++) if (sea[i] && label[i] < 0) sea[i] = 0;
  }

  // 3. Areas from labels.
  interface Area {
    id: string;
    name: string;
    kind: 'sea' | 'ocean' | 'strait' | 'canal';
    cells: number[];
  }
  const areas: Area[] = [];
  const byLabel = new Map<number, number[]>();
  for (let i = 0; i < N; i++) if (sea[i]) (byLabel.get(label[i]) ?? byLabel.set(label[i], []).get(label[i])!).push(i);
  const slug = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
  const pretty = (n: string) => n.replace(/\b([A-Z])([A-Z]+)\b/g, (_, a, b) => a + b.toLowerCase());
  for (const lab of [...byLabel.keys()].sort((a, b) => a - b)) {
    const cells = byLabel.get(lab)!;
    if (lab >= 100000) {
      const s = STRAITS[lab - 100000];
      areas.push({ id: s.id, name: s.name, kind: s.kind, cells });
    } else {
      const f = feats[lab];
      const name = pretty(f.name);
      areas.push({ id: slug(name), name, kind: f.cla === 'ocean' ? 'ocean' : 'sea', cells });
    }
  }

  // 4. Split big areas by k-means on the unit sphere.
  const vec = (i: number) => {
    const lat = rowLat(Math.floor(i / W)) * RAD;
    const lon = colLon(i % W) * RAD;
    return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  };
  const centreOf = (cells: number[]): [number, number] => {
    let X = 0;
    let Y = 0;
    let Z = 0;
    for (const i of cells) {
      const w = cellKm2(Math.floor(i / W));
      const [x, y, z] = vec(i);
      ((X += x * w), (Y += y * w), (Z += z * w));
    }
    return [Math.atan2(Y, X) / RAD, Math.atan2(Z, Math.hypot(X, Y)) / RAD];
  };
  const kmOf = (cells: number[]) => cells.reduce((s, i) => s + cellKm2(Math.floor(i / W)), 0);
  const out: Area[] = [];
  for (const a of areas) {
    const total = kmOf(a.cells);
    if (a.kind === 'strait' || a.kind === 'canal' || total <= SPLIT_KM2) {
      out.push(a);
      continue;
    }
    const k = Math.max(2, Math.round(total / TARGET_PART_KM2));
    const V = a.cells.map(vec);
    const wts = a.cells.map((i) => cellKm2(Math.floor(i / W)));
    // Farthest-point seeds from the first cell.
    const seeds: number[][] = [V[0]];
    const dmin = V.map((v) => 2 - (v[0] * V[0][0] + v[1] * V[0][1] + v[2] * V[0][2]));
    while (seeds.length < k) {
      let best = 0;
      for (let j = 1; j < V.length; j++) if (dmin[j] > dmin[best]) best = j;
      seeds.push(V[best]);
      for (let j = 0; j < V.length; j++) dmin[j] = Math.min(dmin[j], 2 - (V[j][0] * V[best][0] + V[j][1] * V[best][1] + V[j][2] * V[best][2]));
    }
    const asg = new Int32Array(V.length);
    for (let it = 0; it < 30; it++) {
      for (let j = 0; j < V.length; j++) {
        let b = 0;
        let bd = -Infinity;
        for (let s = 0; s < k; s++) {
          const d = V[j][0] * seeds[s][0] + V[j][1] * seeds[s][1] + V[j][2] * seeds[s][2];
          if (d > bd) ((bd = d), (b = s));
        }
        asg[j] = b;
      }
      const acc = Array.from({ length: k }, () => [0, 0, 0]);
      for (let j = 0; j < V.length; j++) for (let d = 0; d < 3; d++) acc[asg[j]][d] += V[j][d] * wts[j];
      for (let s = 0; s < k; s++) {
        const n = Math.hypot(...acc[s]) || 1;
        seeds[s] = acc[s].map((x) => x / n);
      }
    }
    // Keep each part connected: stray pieces go to the part they touch most.
    const pos = new Map(a.cells.map((c, j) => [c, j]));
    for (let pass = 0; pass < 3; pass++) {
      const seen = new Uint8Array(V.length);
      const pieces: { part: number; idx: number[] }[] = [];
      for (let j = 0; j < V.length; j++) {
        if (seen[j]) continue;
        const idx = [j];
        seen[j] = 1;
        for (let q = 0; q < idx.length; q++)
          for (const y of nb4(a.cells[idx[q]])) {
            const jy = pos.get(y);
            if (jy !== undefined && !seen[jy] && asg[jy] === asg[j]) ((seen[jy] = 1), idx.push(jy));
          }
        pieces.push({ part: asg[j], idx });
      }
      const biggest = new Map<number, number>();
      for (const p of pieces) biggest.set(p.part, Math.max(biggest.get(p.part) ?? 0, p.idx.length));
      for (const p of pieces) {
        if (p.idx.length === biggest.get(p.part)) continue;
        const touch = new Map<number, number>();
        for (const j of p.idx)
          for (const y of nb4(a.cells[j])) {
            const jy = pos.get(y);
            if (jy !== undefined && asg[jy] !== p.part) touch.set(asg[jy], (touch.get(asg[jy]) ?? 0) + 1);
          }
        const to = [...touch.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]?.[0];
        if (to !== undefined) for (const j of p.idx) asg[j] = to;
      }
    }
    const parts = Array.from({ length: k }, () => [] as number[]);
    for (let j = 0; j < V.length; j++) parts[asg[j]].push(a.cells[j]);
    const [clon, clat] = centreOf(a.cells);
    const base = a.name.replace(/ Ocean$/i, '');
    // Plain names: "off <country>" for parts with a coast (the country with the most coast cells),
    // otherwise a compass word from the part's position in the ocean.
    const named2: { cells: number[]; name: string; lon: number }[] = [];
    for (const cells of parts.filter((p) => p.length)) {
      const [plon, plat] = centreOf(cells);
      const own = new Map<string, number>();
      for (const i of cells)
        for (const j of nb4(i)) {
          const p = landProv[j];
          if (p >= 0) {
            const o = geoms[p].properties.owner;
            own.set(o, (own.get(o) ?? 0) + 1);
          }
        }
      const top = [...own.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0];
      let dlon = plon - clon;
      if (dlon > 180) dlon -= 360;
      if (dlon < -180) dlon += 360;
      const dx = dlon * Math.cos(((plat + clat) / 2) * RAD);
      const dy = plat - clat;
      const ns = dy > 6 ? 'north' : dy < -6 ? 'south' : '';
      const ew = dx > 10 ? 'east' : dx < -10 ? 'west' : '';
      const dir = ns && ew ? `${ns}-${ew}` : ns || ew || 'central';
      const where = top && top[1] >= 8 ? `off ${cname.get(top[0]) ?? top[0]}` : dir;
      named2.push({ cells, name: `${base} (${where})`, lon: plon });
    }
    const used = new Map<string, number>();
    for (const p of named2) used.set(p.name, (used.get(p.name) ?? 0) + 1);
    const seenN = new Map<string, number>();
    for (const p of named2.sort((x, y) => x.lon - y.lon || x.cells[0] - y.cells[0])) {
      let name = p.name;
      if ((used.get(name) ?? 0) > 1) {
        const n = (seenN.get(name) ?? 0) + 1;
        seenN.set(name, n);
        name = name.replace(/\)$/, ` ${n})`);
      }
      out.push({ id: slug(name), name, kind: a.kind, cells: p.cells });
    }
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  // Unique ids.
  const ids = new Map<string, number>();
  for (const a of out) {
    const n = (ids.get(a.id) ?? 0) + 1;
    ids.set(a.id, n);
    if (n > 1) a.id = `${a.id}_${n}`;
  }
  const areaOf = new Int32Array(N).fill(-1);
  out.forEach((a, k) => {
    for (const i of a.cells) areaOf[i] = k;
  });

  // 5. Links.
  const touch = out.map(() => new Map<number, number>());
  /** Where two areas meet: sum of the unit vectors of their touching cells (for link distances). */
  const border = new Map<string, number[]>();
  for (let i = 0; i < N; i++) {
    const a = areaOf[i];
    if (a < 0) continue;
    for (const j of nb4(i)) {
      const b = areaOf[j];
      if (b >= 0 && b !== a) {
        touch[a].set(b, (touch[a].get(b) ?? 0) + 1);
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        const v = vec(i);
        const acc = border.get(key) ?? border.set(key, [0, 0, 0]).get(key)!;
        for (let d = 0; d < 3; d++) acc[d] += v[d];
      }
    }
  }
  /** Nearest sea cell to a point (spiral search). */
  const nearestSea = (lon: number, lat: number, maxR = 40): number => {
    const [c0, r0] = cellOf(lon, lat);
    let best = -1;
    let bd = Infinity;
    for (let rad = 0; rad <= maxR; rad++) {
      for (let r = r0 - rad; r <= r0 + rad; r++)
        for (let c = c0 - rad; c <= c0 + rad; c++) {
          if (r < 0 || r >= H || (Math.abs(r - r0) !== rad && Math.abs(c - c0) !== rad)) continue;
          const i = r * W + ((c + W) % W);
          if (areaOf[i] < 0) continue;
          const d = km(lon, lat, colLon((c + W) % W), rowLat(r));
          if (d < bd) ((bd = d), (best = i));
        }
      if (best >= 0 && rad > 1) break;
    }
    return best;
  };
  const sIdx = new Map(out.map((a, k) => [a.id, k]));
  const endAreas: number[] = [];
  for (const s of STRAITS) {
    const k = sIdx.get(s.id);
    if (k === undefined) throw new Error(`strait ${s.id} has no water on the grid`);
    for (const [lon, lat] of s.ends) {
      // The end point's area, not counting the strait itself.
      const save = out[k].cells;
      for (const i of save) areaOf[i] = -1;
      const c = nearestSea(lon, lat);
      for (const i of save) areaOf[i] = k;
      if (c < 0) throw new Error(`strait ${s.id}: no sea near ${lon},${lat}`);
      const b = areaOf[c];
      const key = k < b ? `${k}|${b}` : `${b}|${k}`;
      if (!border.has(key)) border.set(key, vec(c));
      touch[k].set(b, Math.max(1, touch[k].get(b) ?? 0));
      touch[b].set(k, Math.max(1, touch[b].get(k) ?? 0));
      endAreas.push(b);
    }
    // The seas at the two ends meet only through the strait: cells that touch beside the disc on the grid
    // (the narrows are wider than the real channel) do not count as a direct link.
    const [e0, e1] = endAreas.splice(0);
    if (e0 !== e1) {
      touch[e0].delete(e1);
      touch[e1].delete(e0);
    }
  }
  // Canals and the narrowest straits: the seas at the two ends do not touch directly on the grid through them.
  const centres = out.map((a) => {
    const [lon, lat] = centreOf(a.cells);
    // Label point inside the area: the cell nearest the centre.
    let best = a.cells[0];
    let bd = Infinity;
    for (const i of a.cells) {
      const d = km(lon, lat, colLon(i % W), rowLat(Math.floor(i / W)));
      if (d < bd) ((bd = d), (best = i));
    }
    return bd < 150 ? [lon, lat] : [colLon(best % W), rowLat(Math.floor(best / W))];
  });

  // 6. Coasts of provinces.
  const coastHits = geoms.map(() => new Map<number, number>());
  geoms.forEach((g, p) => {
    if (!g.properties.coastal) return;
    const hits = coastHits[p];
    const look = (rad: number) => {
      for (const poly of provPolys[p])
        for (const ring of poly)
          for (const [lon, lat] of ring) {
            const [c0, r0] = cellOf(lon, lat);
            for (let dr = -rad; dr <= rad; dr++)
              for (let dc = -rad; dc <= rad; dc++) {
                if (rad === 1 && Math.abs(dr) + Math.abs(dc) > 1) continue;
                const r = r0 + dr;
                if (r < 0 || r >= H) continue;
                const a = areaOf[r * W + ((c0 + dc + W) % W)];
                if (a >= 0) hits.set(a, (hits.get(a) ?? 0) + 1);
              }
          }
    };
    look(1);
    if (hits.size === 0) look(3);
    if (hits.size === 0) look(8);
    if (hits.size === 0) {
      // A coast on a lake only (Toronto on Lake Ontario): ships reach the sea down the river or canal. Great
      // Lakes ports join the Gulf of Saint Lawrence; others the sea nearest their label point.
      const lp = provPolys[p][0]?.[0]?.[0] ?? [0, 0];
      const greatLakes = lp[0] > -93 && lp[0] < -75 && lp[1] > 41 && lp[1] < 50;
      const c = greatLakes ? nearestSea(-62.5, 48.5) : nearestSea(lp[0], lp[1], 120);
      if (c >= 0) hits.set(areaOf[c], 1);
    }
    // Tiny bits of a far sea next to one outline point are noise when the province has a real coast elsewhere.
    const tot = [...hits.values()].reduce((s, v) => s + v, 0);
    for (const [a, v] of [...hits.entries()]) if (hits.size > 1 && v < 2 && v / tot < 0.02) hits.delete(a);
  });
  const noCoast = geoms.filter((g, p) => g.properties.coastal && coastHits[p].size === 0).map((g) => g.properties.name);

  // War-map sea crossings: the area they cross.
  const linkArea: Record<string, number> = {};
  const millerToLat = (y: number) => (2.5 * Math.atan(Math.exp((y * RAD) / 1.25)) - 0.625 * Math.PI) / RAD;
  const plat = mil.lat.map(millerToLat);
  for (const [a, b] of mil.sea) {
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    const A = coastHits[a];
    const B = coastHits[b];
    const common = [...A.keys()].filter((z) => B.has(z));
    let lb = mil.lon[b];
    if (Math.abs(lb - mil.lon[a]) > 180) lb += lb < mil.lon[a] ? 360 : -360;
    let mlon = (mil.lon[a] + lb) / 2;
    if (mlon > 180) mlon -= 360;
    if (mlon < -180) mlon += 360;
    const mlat = (plat[a] + plat[b]) / 2;
    const far = km(mil.lon[a], plat[a], mil.lon[b], plat[b]) > 1500;
    const c = far ? -1 : nearestSea(mlon, mlat, 25);
    let z = c >= 0 ? areaOf[c] : -1;
    if (common.length && !common.includes(z)) {
      // The sea both coasts share, the one they touch most.
      z = common.sort((x, y) => A.get(y)! + B.get(y)! - (A.get(x)! + B.get(x)!) || x - y)[0];
    }
    if (z < 0) {
      const all = [...A.keys(), ...B.keys()];
      z = all.length ? all[0] : 0;
    }
    linkArea[key] = z;
  }

  /** Link distance: from one centre to where the areas meet, then to the other centre (big areas are crossed, not jumped). */
  const linkKm = (a: number, b: number): number => {
    const v = border.get(a < b ? `${a}|${b}` : `${b}|${a}`);
    if (!v) return Math.round(km(centres[a][0], centres[a][1], centres[b][0], centres[b][1]));
    const lon = Math.atan2(v[1], v[0]) / RAD;
    const lat = Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD;
    return Math.round(km(centres[a][0], centres[a][1], lon, lat) + km(lon, lat, centres[b][0], centres[b][1]));
  };

  // 7. Shapes: trace the cell outline of each area, simplify, project.
  function trace(cells: number[]): number[][][] {
    const set = new Set(cells);
    // Directed edges with the area on the left (counter-clockwise in lon/lat), grid vertex ids = r * (W + 1) + c.
    const next = new Map<number, number[]>();
    const V = (r: number, c: number) => r * (W + 1) + c;
    const add = (a: number, b: number) => (next.get(a) ?? next.set(a, []).get(a)!).push(b);
    for (const i of cells) {
      const r = Math.floor(i / W);
      const c = i % W;
      // Neighbours without wrap (the outline is cut at ±180).
      if (r === 0 || !set.has(i - W)) add(V(r, c + 1), V(r, c)); // top edge, east -> west
      if (r === H - 1 || !set.has(i + W)) add(V(r + 1, c), V(r + 1, c + 1)); // bottom, west -> east
      if (c === 0 || !set.has(i - 1)) add(V(r, c), V(r + 1, c)); // west edge, north -> south
      if (c === W - 1 || !set.has(i + 1)) add(V(r + 1, c + 1), V(r, c + 1)); // east edge, south -> north
    }
    const rings: number[][][] = [];
    for (const start of [...next.keys()].sort((a, b) => a - b)) {
      while ((next.get(start)?.length ?? 0) > 0) {
        const ring: number[][] = [];
        let v = start;
        do {
          const list = next.get(v)!;
          const w = list.shift()!;
          ring.push([-180 + (v % (W + 1)) * RES, LAT0 - Math.floor(v / (W + 1)) * RES]);
          v = w;
        } while (v !== start && (next.get(v)?.length ?? 0) > 0);
        rings.push(ring);
      }
    }
    return rings;
  }
  function dp(pts: number[][], tol: number): number[][] {
    if (pts.length < 4) return pts;
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const stack: [number, number][] = [[0, pts.length - 1]];
    while (stack.length) {
      const [s, e] = stack.pop()!;
      let best = -1;
      let bd = tol;
      const [x1, y1] = pts[s];
      const [x2, y2] = pts[e];
      const L = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
      for (let k = s + 1; k < e; k++) {
        const d = Math.abs((x2 - x1) * (y1 - pts[k][1]) - (x1 - pts[k][0]) * (y2 - y1)) / L;
        if (d > bd) ((bd = d), (best = k));
      }
      if (best >= 0) {
        keep[best] = 1;
        stack.push([s, best], [best, e]);
      }
    }
    return pts.filter((_, k) => keep[k]);
  }
  const ringArea = (r: number[][]) => {
    let s = 0;
    for (let k = 0, j = r.length - 1; k < r.length; j = k++) s += (r[j][0] - r[k][0]) * (r[j][1] + r[k][1]);
    return s / 2;
  };
  let points = 0;
  const shapes = out.map((a) => {
    const rings = trace(a.cells)
      .filter((r) => ringArea(r) < 0 === ringArea(r) < 0 && Math.abs(ringArea(r)) > 0)
      .map((r) => ({ r, s: ringArea(r) }));
    // Outer rings: the orientation with the area on the left (counter-clockwise, positive area in lon/lat with this formula's sign).
    const outerSign = Math.sign(rings.reduce((s, x) => s + x.s, 0)) || 1;
    const outer = rings.filter((x) => Math.sign(x.s) === outerSign && Math.abs(x.s) >= RES * RES * 2);
    return outer.map(({ r }) => {
      // Cut the closed ring open at its first point for simplification, then close it again.
      const tol = a.kind === 'strait' || a.kind === 'canal' ? SIMPLIFY_DEG / 3 : SIMPLIFY_DEG;
      // A closed ring: cut it at the point farthest from the first one and simplify both halves.
      let m = 0;
      for (let k = 1; k < r.length; k++) if (Math.hypot(r[k][0] - r[0][0], r[k][1] - r[0][1]) > Math.hypot(r[m][0] - r[0][0], r[m][1] - r[0][1])) m = k;
      const simp = m > 0 ? [...dp(r.slice(0, m + 1), tol).slice(0, -1), ...dp([...r.slice(m), r[0]], tol).slice(0, -1)] : r;
      points += simp.length;
      return simp.map(([lon, lat]) => [Math.round(lon * 100) / 100, Math.round(projectY(lat) * 100) / 100]);
    });
  });

  // Output.
  const coast = out.map(() => [] as number[]);
  const provArea: Record<string, number> = {};
  geoms.forEach((_, p) => {
    const h = coastHits[p];
    if (!h.size) return;
    for (const a of h.keys()) coast[a].push(p);
    provArea[p] = [...h.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0];
  });
  const result = {
    _about:
      'Rework 7a sea areas. Shapes from Natural Earth 10m marine polygons (public domain) on a 0.2° grid of sea cells (land = the game provinces), small named pieces dissolved into their neighbours, big oceans split by k-means into parts with compass names, plus real straits and canals as small special areas. links = [area, km between centres] (cells touch, or the two ends of a strait). coast = coastal provinces that touch the area (outline points). provArea = main area of each coastal province. linkArea = area of each war-map sea crossing "a|b". shapes = outer rings in map units (x = lon, y = Miller y). Built by scripts/build-sea-areas.ts.',
    source: 'Natural Earth 10m geography_marine_polys (public domain), naturalearthdata.com',
    areas: out.map((a, k) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      lon: Math.round(centres[k][0] * 100) / 100,
      lat: Math.round(centres[k][1] * 100) / 100,
      km2: Math.round(kmOf(a.cells) / 1000) * 1000,
      ...(a.id === 'caspian_sea' ? { closed: true } : {}),
      links: [...touch[k].keys()].sort((x, y) => x - y).map((b) => [b, linkKm(k, b)]),
      coast: coast[k].sort((x, y) => x - y),
    })),
    provArea,
    linkArea,
    shapes,
  };
  writeFileSync(DIR + 'sea-areas.json', JSON.stringify(result));
  const sizes = out.map((a) => kmOf(a.cells)).sort((x, y) => x - y);
  console.log(`areas ${out.length} (straits ${out.filter((a) => a.kind !== 'sea' && a.kind !== 'ocean').length}), shape points ${points}, file ${(JSON.stringify(result).length / 1024).toFixed(0)} KB`);
  console.log(`area km2: min ${sizes[0].toFixed(0)}, median ${sizes[sizes.length >> 1].toFixed(0)}, max ${sizes[sizes.length - 1].toFixed(0)}`);
  console.log(`coastal provinces with no sea area: ${noCoast.length}`, noCoast.slice(0, 20).join(', '));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
