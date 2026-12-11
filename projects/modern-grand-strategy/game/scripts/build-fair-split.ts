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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, 'scripts', '.cache');
const OUT_DIR = path.join(ROOT, 'data', 'fair');

export const SPLIT_WEIGHT = 9;
export const PART_WEIGHT = 6;
export const MAX_PARTS = 6;
const BIN_DEG = 0.1;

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
    for (const r of rects) {
      const minX = r.i0 === 0 ? b.x0 - margin : b.x0 + r.i0 * b.bin;
      const maxX = r.i1 === b.nx ? b.x0 + b.nx * b.bin + margin : b.x0 + r.i1 * b.bin;
      const maxY = r.j0 === 0 ? b.y0 + margin : b.y0 - r.j0 * b.bin;
      const minY = r.j1 === b.ny ? b.y0 - b.ny * b.bin - margin : b.y0 - r.j1 * b.bin;
      const out = await mapshaper.applyCommands(`-i in.json -clip bbox=${minX},${minY},${maxX},${maxY} -o out.json format=geojson`, {
        'in.json': { type: 'FeatureCollection', features: [src] },
      });
      const fc = JSON.parse(String(out['out.json']));
      const f = fc.features?.[0];
      if (!f?.geometry) continue;
      const polys: Polygon[] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      const area = multiPolygonAreaKm2(polys);
      let pop = 0;
      for (let j = r.j0; j < r.j1; j++) for (let i = r.i0; i < r.i1; i++) pop += b.pop[j * b.nx + i];
      // Biggest listed place inside this part.
      let city: { name: string; pop: number } | null = null;
      for (const pl of places) {
        const [x, y] = pl.geometry.coordinates;
        if (x < minX || x >= maxX || y < minY || y >= maxY) continue;
        const pp = pl.properties.pop_max ?? 0;
        if (city && pp <= city.pop) continue;
        if (polys.some((poly) => pointInRings(x, y, poly as Ring[]))) city = { name: pl.properties.name, pop: pp };
      }
      const cx = (Math.max(minX, b.x0) + Math.min(maxX, b.x0 + b.nx * b.bin)) / 2;
      const cy = (Math.min(maxY, b.y0) + Math.max(minY, b.y0 - b.ny * b.bin)) / 2;
      parts.push({ f, area, pop, city, dir: compass(cx - unitCx, cy - unitCy), bbox: [minX, minY, maxX, maxY].map((v) => Math.round(v * 100) / 100) });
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
  console.log(`wrote ${features.length} features (${raw.features.length} before), ${plan.length} units split`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
