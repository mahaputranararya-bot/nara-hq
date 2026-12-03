// Project Sovereign data pipeline.
//
// Downloads raw public data, processes it and writes the small files the game loads:
//   public/data/provinces.topo.json  province shapes (TopoJSON, shared borders)
//   public/data/countries.json       countries: names, colours, economy numbers, leaders, blocs
//   public/data/meta.json            sources, licences, counts, build date
//
// Usage:  npm run data            (uses cached downloads in scripts/.cache)
//         npm run data -- --refresh   (downloads everything again)
// Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1 so Node's fetch uses it.

import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as topojsonClient from 'topojson-client';
import type { Topology, GeometryCollection, MultiPolygon } from 'topojson-specification';
import polylabel from 'polylabel';
// mapshaper ships CommonJS without types.
// @ts-expect-error no type declarations
import mapshaper from 'mapshaper';
import { lineLengthKm, multiPolygonAreaKm2, pointInRings, type Polygon, type Ring } from './lib/geo';
import { groupEntity, targetProvinceCount, type Adjacency, type Unit } from './lib/merge';
import { project } from '../src/map/projection';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, 'scripts', '.cache');
const OUT = path.join(ROOT, 'public', 'data');
const REFRESH = process.argv.includes('--refresh');

/** Simplification: percentage of points kept by mapshaper (Visvalingam, weighted). */
const SIMPLIFY_PERCENT = 12;
/** Province target multiplier, tuned so the world has roughly 2,000 provinces. */
const PROVINCE_K = 0.8;
/** Latest data year that counts as "known on 1 January 2025". */
const MAX_DATA_YEAR = 2024;
const MIN_DATA_YEAR = 2015;

const NE_BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const SOURCES = {
  admin1: NE_BASE + 'ne_10m_admin_1_states_provinces.geojson',
  admin0: NE_BASE + 'ne_10m_admin_0_countries.geojson',
  places: NE_BASE + 'ne_10m_populated_places_simple.geojson',
};

const WB_INDICATORS: Record<string, string> = {
  population: 'SP.POP.TOTL',
  gdpUsd: 'NY.GDP.MKTP.CD',
  gdpPerCapitaUsd: 'NY.GDP.PCAP.CD',
  gdpGrowthPct: 'NY.GDP.MKTP.KD.ZG',
  inflationPct: 'FP.CPI.TOTL.ZG',
  unemploymentPct: 'SL.UEM.TOTL.ZS',
  militarySpendPctGdp: 'MS.MIL.XPND.GD.ZS',
  armedForces: 'MS.MIL.TOTL.P1',
  taxRevenuePctGdp: 'GC.TAX.TOTL.GD.ZS',
  govDebtPctGdp: 'GC.DOD.TOTL.GD.ZS',
};
// IMF World Economic Outlook (DataMapper API). Used to fill gaps (e.g. Taiwan) and for
// government revenue/spending/debt, which the World Bank covers poorly.
const IMF_INDICATORS: Record<string, { code: string; scale: number }> = {
  population: { code: 'LP', scale: 1e6 },
  gdpUsd: { code: 'NGDPD', scale: 1e9 },
  gdpPerCapitaUsd: { code: 'NGDPDPC', scale: 1 },
  gdpGrowthPct: { code: 'NGDP_RPCH', scale: 1 },
  inflationPct: { code: 'PCPIPCH', scale: 1 },
  unemploymentPct: { code: 'LUR', scale: 1 },
  govDebtPctGdp: { code: 'GGXWDG_NGDP', scale: 1 },
  govRevenuePctGdp: { code: 'rev', scale: 1 },
  govSpendingPctGdp: { code: 'exp', scale: 1 },
  govBalancePctGdp: { code: 'GGXCNL_NGDP', scale: 1 },
};
/** Which source wins for each field when both have a value. */
const PREFER_IMF = new Set(['govDebtPctGdp', 'govRevenuePctGdp', 'govSpendingPctGdp', 'govBalancePctGdp']);
/** Dependent territories smaller than this become a single province. */
const SMALL_TERRITORY_KM2 = 50000;
/** Countries smaller than this (city-states, small islands) become a single province. */
const SMALL_COUNTRY_KM2 = 2000;

// ---------------------------------------------------------------------------------------------
// Helpers

async function readJson<T = any>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, 'utf8')) as T;
}

/**
 * Downloads a URL into the cache (skipped if already cached). Uses curl when it is installed
 * (some servers, such as the IMF API, only answer common clients), otherwise Node's fetch.
 */
async function download(url: string, file: string): Promise<string> {
  const target = path.join(CACHE, file);
  if (!REFRESH && existsSync(target)) return target;
  console.log(`  downloading ${url}`);
  const hasCurl = spawnSync('curl', ['--version'], { stdio: 'ignore' }).status === 0;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      if (hasCurl) {
        const r = spawnSync('curl', ['-sS', '-f', '-L', '--retry', '2', '-o', target, url], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`curl failed (${r.status}): ${r.stderr.trim()}`);
      } else {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
        await writeFile(target, await res.text());
      }
      return target;
    } catch (err) {
      lastErr = err;
      console.warn(`  attempt ${attempt} failed: ${String(err)}`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
  throw lastErr;
}

interface Point {
  value: number;
  year: number;
  source: 'World Bank' | 'IMF';
}

/** Latest non-null value per ISO3 code from a World Bank indicator. */
async function worldBankIndicator(code: string): Promise<Map<string, Point>> {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=20000&date=${MIN_DATA_YEAR}:${MAX_DATA_YEAR}`;
  const file = await download(url, `wb_${code}.json`);
  const json = await readJson<any[]>(file);
  const rows: any[] = json[1] ?? [];
  const out = new Map<string, Point>();
  for (const r of rows) {
    if (r.value === null || r.value === undefined || !r.countryiso3code) continue;
    const year = Number(r.date);
    const prev = out.get(r.countryiso3code);
    if (!prev || year > prev.year) out.set(r.countryiso3code, { value: r.value, year, source: 'World Bank' });
  }
  return out;
}

async function imfIndicator(code: string, scale: number): Promise<Map<string, Point>> {
  const file = await download(`https://www.imf.org/external/datamapper/api/v1/${code}`, `imf_${code}.json`);
  const json = await readJson<any>(file);
  const byCountry: Record<string, Record<string, number | null>> = json?.values?.[code] ?? {};
  const out = new Map<string, Point>();
  for (const [iso, series] of Object.entries(byCountry)) {
    let best: Point | undefined;
    for (const [y, v] of Object.entries(series)) {
      const year = Number(y);
      if (v === null || year > MAX_DATA_YEAR || year < MIN_DATA_YEAR) continue;
      if (!best || year > best.year) best = { value: v * scale, year, source: 'IMF' };
    }
    if (best) out.set(iso, best);
  }
  return out;
}

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** Deterministic string hash (FNV-1a) for colour jitter. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// Our own palette (hue, saturation, lightness): muted atlas tones.
const PALETTE: [number, number, number][] = [
  [8, 0.42, 0.56], // brick
  [32, 0.5, 0.58], // ochre
  [48, 0.45, 0.6], // sand
  [78, 0.32, 0.52], // olive
  [125, 0.26, 0.5], // sage
  [165, 0.32, 0.45], // teal
  [195, 0.38, 0.52], // steel blue
  [222, 0.32, 0.58], // periwinkle
  [262, 0.26, 0.58], // lavender
  [312, 0.24, 0.55], // plum
  [345, 0.36, 0.6], // rose
  [20, 0.24, 0.42], // umber
];

// ---------------------------------------------------------------------------------------------

async function main() {
  await mkdir(CACHE, { recursive: true });
  await mkdir(OUT, { recursive: true });

  const rules = await readJson(path.join(ROOT, 'data', 'world-rules.json'));
  const leadersFile = await readJson(path.join(ROOT, 'data', 'leaders.json'));
  const blocsFile = await readJson(path.join(ROOT, 'data', 'blocs.json'));

  console.log('1/7 Downloading Natural Earth…');
  const admin1File = await download(SOURCES.admin1, 'ne_10m_admin_1_states_provinces.geojson');
  const admin0File = await download(SOURCES.admin0, 'ne_10m_admin_0_countries.geojson');
  const placesFile = await download(SOURCES.places, 'ne_10m_populated_places_simple.geojson');

  // ----- Countries (game IDs) -----
  const admin0 = await readJson(admin0File);
  const excluded: Record<string, string> = rules.excluded;
  const dependencies: Record<string, string> = Object.fromEntries(
    Object.entries(rules.dependencies).filter(([k]) => !k.startsWith('_')) as [string, string][],
  );
  const neToId = (ne: string): string => {
    const o = rules.idOverrides[ne];
    if (o) return o;
    const f = admin0.features.find((x: any) => x.properties.ADM0_A3 === ne);
    const iso = f?.properties.ISO_A3_EH;
    return iso && iso !== '-99' ? iso : ne;
  };
  const admin0ByNe = new Map<string, any>(admin0.features.map((f: any) => [f.properties.ADM0_A3, f.properties]));

  console.log('2/7 Downloading economy data (World Bank, IMF)…');
  const wb: Record<string, Map<string, Point>> = {};
  for (const [field, code] of Object.entries(WB_INDICATORS)) wb[field] = await worldBankIndicator(code);
  const imf: Record<string, Map<string, Point>> = {};
  for (const [field, { code, scale }] of Object.entries(IMF_INDICATORS)) {
    try {
      imf[field] = await imfIndicator(code, scale);
    } catch (err) {
      console.warn(`  IMF ${code} unavailable: ${String(err)}`);
      imf[field] = new Map();
    }
  }
  const wbCode = (id: string) => rules.worldBankCodes[id] ?? id;

  console.log(`3/7 Simplifying admin-1 shapes with mapshaper (${SIMPLIFY_PERCENT}% of points)…`);
  const topoPath = path.join(CACHE, `admin1_simplified_${SIMPLIFY_PERCENT}.topo.json`);
  if (REFRESH || !existsSync(topoPath)) {
    const excludeExpr = Object.keys(excluded)
      .map((c) => `adm0_a3 != '${c}'`)
      .join(' && ');
    await mapshaper.runCommands(
      [
        `-i "${admin1File}" name=units`,
        `-filter "${excludeExpr}"`,
        `-filter-fields adm1_code,name,name_en,type_en,region,adm0_a3,iso_3166_2,latitude,longitude`,
        `-simplify ${SIMPLIFY_PERCENT}% weighted keep-shapes`,
        `-clean`,
        `-o "${topoPath}" format=topojson no-quantization`,
      ].join(' '),
    );
  }
  const topo = await readJson<Topology>(topoPath);
  const unitsObj = topo.objects.units as GeometryCollection<any>;
  const geoms = unitsObj.geometries.filter((g) => g.type === 'Polygon' || g.type === 'MultiPolygon');
  console.log(`  ${geoms.length} admin-1 units, ${topo.arcs.length} arcs`);

  console.log('4/7 Building units and neighbours…');
  const overrides = new Map<string, any>(rules.provinceOverrides.map((o: any) => [o.adm1_code, o]));
  const nameOverrides: Record<string, string> = rules.provinceNames ?? {};
  const places = (await readJson(placesFile)).features as any[];
  const units: Unit[] = [];
  const unitPolys: Polygon[][] = [];
  const unitBBox: [number, number, number, number][] = [];
  geoms.forEach((g, i) => {
    const p = g.properties;
    const ov = overrides.get(p.adm1_code);
    const feat = topojsonClient.feature(topo, g as any) as any;
    const polys: Polygon[] = feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates;
    unitPolys.push(polys);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity; // prettier-ignore
    for (const poly of polys)
      for (const [x, y] of poly[0]) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    unitBBox.push([minX, minY, maxX, maxY]);
    units.push({
      index: i,
      entity: ov?.entity ?? p.adm0_a3,
      region: ov?.region ?? p.region ?? null,
      name: ov?.name ?? nameOverrides[p.adm1_code] ?? p.name_en ?? p.name ?? 'Unnamed',
      areaKm2: multiPolygonAreaKm2(polys),
      centroid: [p.longitude ?? (minX + maxX) / 2, p.latitude ?? (minY + maxY) / 2],
      biggestCityPop: 0,
    });
  });
  // Biggest city per unit (used to name merged provinces and shown in the info panel).
  const biggestCity: ({ name: string; pop: number } | null)[] = units.map(() => null);
  for (const pl of places) {
    const [x, y] = pl.geometry.coordinates;
    const pop = pl.properties.pop_max ?? 0;
    for (let i = 0; i < units.length; i++) {
      const b = unitBBox[i];
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (!unitPolys[i].some((poly) => pointInRings(x, y, poly as Ring[]))) continue;
      if (pop > units[i].biggestCityPop) {
        units[i].biggestCityPop = pop;
        biggestCity[i] = { name: pl.properties.name, pop };
      }
      break;
    }
  }
  // Neighbours via shared arcs.
  const arcOwners = new Map<number, number[]>();
  const walkArcs = (arcs: any, fn: (a: number) => void) => {
    if (typeof arcs === 'number') fn(arcs < 0 ? ~arcs : arcs);
    else for (const a of arcs) walkArcs(a, fn);
  };
  geoms.forEach((g: any, i) =>
    walkArcs(g.arcs, (a) => {
      const list = arcOwners.get(a) ?? [];
      if (!list.includes(i)) list.push(i);
      arcOwners.set(a, list);
    }),
  );
  const adjacency: Adjacency = new Map();
  for (const [a, owners] of arcOwners) {
    if (owners.length < 2) continue;
    const km = lineLengthKm(topo.arcs[a] as number[][]);
    for (const u of owners)
      for (const v of owners) {
        if (u === v) continue;
        if (!adjacency.has(u)) adjacency.set(u, new Map());
        const m = adjacency.get(u)!;
        m.set(v, (m.get(v) ?? 0) + km);
      }
  }

  console.log('5/7 Merging units into provinces…');
  const byEntity = new Map<string, number[]>();
  units.forEach((u) => {
    if (!byEntity.has(u.entity)) byEntity.set(u.entity, []);
    byEntity.get(u.entity)!.push(u.index);
  });
  interface Prov {
    units: number[];
    name: string;
    region: string | null;
    entity: string;
    owner: string;
    controller: string;
    areaKm2: number;
    note?: string;
  }
  const provinces: Prov[] = [];
  for (const [entity, ids] of [...byEntity.entries()].sort()) {
    const area = ids.reduce((s, i) => s + units[i].areaKm2, 0);
    const id = neToId(entity);
    const pop = wb.population.get(wbCode(id))?.value ?? imf.population.get(id)?.value ?? 0;
    const owner = dependencies[entity] ?? neToId(entity);
    const isDependency = entity in dependencies;
    const target =
      (isDependency && area < SMALL_TERRITORY_KM2) || area < SMALL_COUNTRY_KM2
        ? 1
        : targetProvinceCount(area, pop / 1e6, PROVINCE_K);
    const groups = groupEntity(units, ids, adjacency, target, rules.regionRenames[entity] ?? {});
    const entityName: string = admin0ByNe.get(entity)?.NAME_EN ?? admin0ByNe.get(entity)?.ADMIN ?? entity;
    if (groups.length === 1 && (ids.length > 1 || isDependency)) groups[0].name = isDependency ? entityName : (rules.names[owner] ?? entityName);
    if (isDependency && groups.length > 1) for (const g of groups) g.name = `${g.name} (${entityName})`;
    for (const g of groups) {
      // Province overrides (e.g. Crimea: owner Ukraine, controller Russia).
      let controller = owner;
      let note: string | undefined;
      for (const u of g.units) {
        const ov = overrides.get(geoms[u].properties.adm1_code);
        if (ov) {
          controller = ov.controller ?? controller;
          note = ov.note;
        }
      }
      provinces.push({ units: g.units, name: g.name, region: g.region, entity, owner, controller, areaKm2: g.areaKm2, note });
    }
  }
  // Make province names unique inside each country (e.g. "Kyiv" region vs "Kyiv" city).
  const byOwnerName = new Map<string, Prov[]>();
  for (const p of provinces) {
    const k = p.owner + '|' + p.name;
    if (!byOwnerName.has(k)) byOwnerName.set(k, []);
    byOwnerName.get(k)!.push(p);
  }
  const taken = new Set(provinces.map((p) => p.owner + '|' + p.name));
  for (const [, list] of byOwnerName) {
    if (list.length < 2) continue;
    for (const p of list.slice(1)) {
      const props = geoms[p.units[0]].properties;
      const candidates = [props.name, props.type_en ? `${p.name} (${props.type_en})` : null].filter(Boolean) as string[];
      let chosen = candidates.find((c) => !taken.has(p.owner + '|' + c));
      for (let n = 2; !chosen; n++) if (!taken.has(`${p.owner}|${p.name} (${n})`)) chosen = `${p.name} (${n})`;
      p.name = chosen;
      taken.add(p.owner + '|' + chosen);
    }
  }
  console.log(`  ${provinces.length} provinces`);

  console.log('6/7 Building province topology…');
  const provGeoms: any[] = provinces.map((p, i) => {
    const merged = topojsonClient.mergeArcs(topo, p.units.map((u) => geoms[u]) as any) as MultiPolygon;
    // Largest city inside the province.
    let city: { name: string; pop: number } | null = null;
    for (const u of p.units) if (biggestCity[u] && (!city || biggestCity[u]!.pop > city.pop)) city = biggestCity[u];
    // Label point = pole of inaccessibility of the biggest polygon (in projected space).
    const feat = topojsonClient.feature(topo, merged as any) as any;
    const polys: Polygon[] = feat.geometry.coordinates;
    let bestPoly = polys[0];
    let bestArea = -1;
    for (const poly of polys) {
      const a = multiPolygonAreaKm2([poly]);
      if (a > bestArea) {
        bestArea = a;
        bestPoly = poly;
      }
    }
    const projected = bestPoly.map((ring) => ring.map(([x, y]) => project(x, y)));
    const lp = polylabel(projected, 0.05);
    const props: Record<string, unknown> = {
      id: i,
      name: p.name,
      owner: p.owner,
      area: Math.round(p.areaKm2),
      lx: round(lp[0], 3),
      ly: round(lp[1], 3),
    };
    if (p.controller !== p.owner) props.controller = p.controller;
    if (p.region && p.region !== p.name) props.region = p.region;
    if (p.entity !== p.owner && admin0ByNe.get(p.entity)) props.territory = admin0ByNe.get(p.entity).NAME_EN ?? admin0ByNe.get(p.entity).ADMIN;
    if (city) props.city = city.name;
    if (city) props.cityPop = city.pop;
    if (p.note) props.note = p.note;
    const types = new Set(p.units.map((u) => geoms[u].properties.type_en).filter(Boolean));
    if (p.units.length === 1 && types.size === 1) props.type = [...types][0];
    else props.type = 'Region';
    props.parts = p.units.length;
    return { type: merged.type, arcs: merged.arcs, properties: props };
  });

  // Prune arcs no longer used (interior borders of merged provinces) and renumber.
  const used = new Map<number, number>();
  const newArcs: number[][][] = [];
  const remap = (arcs: any): any => {
    if (typeof arcs === 'number') {
      const idx = arcs < 0 ? ~arcs : arcs;
      let n = used.get(idx);
      if (n === undefined) {
        n = newArcs.length;
        used.set(idx, n);
        newArcs.push(topo.arcs[idx] as number[][]);
      }
      return arcs < 0 ? ~n : n;
    }
    return arcs.map(remap);
  };
  for (const g of provGeoms) g.arcs = remap(g.arcs);
  const provTopo: Topology = {
    type: 'Topology',
    arcs: newArcs as any,
    objects: { provinces: { type: 'GeometryCollection', geometries: provGeoms } as any },
  };
  const quantized = topojsonClient.quantize(provTopo as any, 1e5) as Topology;
  let points = 0;
  for (const a of quantized.arcs) points += a.length;
  console.log(`  ${newArcs.length} arcs, ${points} points after pruning`);

  console.log('7/7 Building country table…');
  // Country adjacency for colouring (land borders between provinces of different owners).
  const ownerOfUnit = new Map<number, string>();
  provinces.forEach((p) => p.units.forEach((u) => ownerOfUnit.set(u, p.owner)));
  const countryNeighbours = new Map<string, Set<string>>();
  for (const [u, nb] of adjacency)
    for (const v of nb.keys()) {
      const a = ownerOfUnit.get(u)!;
      const b = ownerOfUnit.get(v)!;
      if (a === b) continue;
      if (!countryNeighbours.has(a)) countryNeighbours.set(a, new Set());
      countryNeighbours.get(a)!.add(b);
    }

  const countryIds = [...new Set(provinces.map((p) => p.owner))].sort();
  // Greedy colouring, most-connected first; pick the least-used allowed colour.
  const colourIndex = new Map<string, number>();
  const usage = PALETTE.map(() => 0);
  const order = [...countryIds].sort(
    (a, b) => (countryNeighbours.get(b)?.size ?? 0) - (countryNeighbours.get(a)?.size ?? 0) || a.localeCompare(b),
  );
  for (const id of order) {
    const banned = new Set([...(countryNeighbours.get(id) ?? [])].map((n) => colourIndex.get(n)).filter((x) => x !== undefined));
    let best = -1;
    for (let c = 0; c < PALETTE.length; c++) {
      if (banned.has(c)) continue;
      // Tie-break with a hash so similar countries do not all get colour 0.
      if (best === -1 || usage[c] < usage[best] || (usage[c] === usage[best] && (hash(id + c) & 7) < (hash(id + best) & 7))) best = c;
    }
    if (best === -1) best = hash(id) % PALETTE.length;
    colourIndex.set(id, best);
    usage[best]++;
  }

  const leaders: Record<string, any> = leadersFile.leaders;
  const blocs: any[] = blocsFile.blocs;
  const statusNotes: Record<string, string> = rules.status;
  const capitals = new Map<string, { name: string; lon: number; lat: number; pop: number }>();
  for (const pl of places) {
    const pp = pl.properties;
    if (pp.adm0cap !== 1 && pp.featurecla !== 'Admin-0 capital') continue;
    if (dependencies[pp.adm0_a3]) continue;
    const id = neToId(pp.adm0_a3);
    const prev = capitals.get(id);
    const isMain = pp.featurecla === 'Admin-0 capital';
    if (!prev || (isMain && pp.pop_max > prev.pop)) {
      capitals.set(id, { name: pp.name, lon: pl.geometry.coordinates[0], lat: pl.geometry.coordinates[1], pop: isMain ? pp.pop_max : -1 });
    }
  }

  /** Label point and size (map units) for a set of admin-1 units: pole of inaccessibility of the biggest polygon. */
  const labelFor = (unitIds: number[], text: string) => {
    const merged = topojsonClient.merge(topo, unitIds.map((u) => geoms[u]) as any) as any;
    const polys: Polygon[] = merged.type === 'Polygon' ? [merged.coordinates] : merged.coordinates;
    let best = polys[0];
    let bestArea = -1;
    for (const poly of polys) {
      const a = multiPolygonAreaKm2([poly]);
      if (a > bestArea) {
        bestArea = a;
        best = poly;
      }
    }
    const projected = best.map((ring) => ring.map(([x, y]) => project(x, y)));
    const lp = polylabel(projected, 0.05);
    let bx0 = Infinity, bx1 = -Infinity; // prettier-ignore
    for (const [x] of projected[0]) {
      if (x < bx0) bx0 = x;
      if (x > bx1) bx1 = x;
    }
    // Fit the name inside the shape's width, capped by how "thick" the shape is.
    const width = bx1 - bx0;
    const size = Math.max(0.15, Math.min(lp.distance * 1.1, (width * 0.85) / Math.max(3, text.length * 0.62)));
    return { x: round(lp[0], 3), y: round(lp[1], 3), size: round(size, 3) };
  };

  // Every non-territory Natural Earth unit must map to its own game country.
  const homeIds = new Map<string, string>();
  for (const ent of byEntity.keys()) {
    if (ent in dependencies) continue;
    const gid = neToId(ent);
    if (homeIds.has(gid)) throw new Error(`Two map units map to country ${gid}: ${homeIds.get(gid)} and ${ent}`);
    homeIds.set(gid, ent);
  }

  const missing: string[] = [];
  const countries = countryIds.map((id) => {
    const provs = provinces.map((p, i) => ({ p, i })).filter(({ p }) => p.owner === id);
    const homeEntity = provs.find(({ p }) => !(p.entity in dependencies))?.p.entity ?? provs[0].p.entity;
    const a0 = admin0ByNe.get(homeEntity) ?? {};
    const name: string = rules.names[id] ?? a0.NAME_EN ?? a0.ADMIN ?? id;
    const shortName: string = rules.shortNames[id] ?? (a0.NAME && a0.NAME.length < name.length ? a0.NAME : name);

    // Economy: World Bank first, IMF as fallback (IMF first for government finance).
    const includes: string[] = [];
    const ownEntities = [...new Set(provs.map(({ p }) => p.entity))];
    const economy: Record<string, number | null> = {};
    const years: Record<string, number> = {};
    const sources: Record<string, string> = {};
    const nullReasons: Record<string, string> = {};
    const fields = new Set([...Object.keys(WB_INDICATORS), ...Object.keys(IMF_INDICATORS)]);
    for (const field of fields) {
      const w = wb[field]?.get(wbCode(id));
      const m = imf[field]?.get(id);
      let pick: Point | undefined = PREFER_IMF.has(field) ? (m ?? w) : (w ?? m);
      economy[field] = pick ? pick.value : null;
      if (pick) {
        years[field] = pick.year;
        sources[field] = pick.source;
      }
    }
    // Add population/GDP of dependent territories that have their own statistics
    // (e.g. Hong Kong for China, Puerto Rico for the United States, Greenland for Denmark).
    for (const ent of ownEntities) {
      if (ent === homeEntity) continue;
      // A territory's own statistics code (Natural Earth gives some tiny territories their parent's
      // code, e.g. Ashmore and Cartier Islands -> AUS; those must not be counted twice).
      const depA0 = admin0ByNe.get(ent) ?? {};
      const depId = [depA0.ISO_A3, depA0.WB_A3].find((c: string) => c && c !== '-99' && c !== id && c !== wbCode(id));
      if (!depId) continue;
      const depPop = wb.population.get(depId) ?? imf.population.get(depId);
      const depGdp = wb.gdpUsd.get(depId) ?? imf.gdpUsd.get(depId);
      if (depPop && economy.population !== null) economy.population = (economy.population as number) + depPop.value;
      if (depGdp && economy.gdpUsd !== null) economy.gdpUsd = (economy.gdpUsd as number) + depGdp.value;
      if (depPop || depGdp) includes.push(depA0.NAME_EN ?? ent);
    }
    if (economy.population !== null && economy.gdpUsd !== null && includes.length)
      economy.gdpPerCapitaUsd = (economy.gdpUsd as number) / (economy.population as number);
    for (const field of ['population', 'gdpUsd'] as const) {
      if (economy[field] === null) {
        nullReasons[field] = `No ${field === 'population' ? 'population' : 'GDP'} figure for ${MIN_DATA_YEAR}–${MAX_DATA_YEAR} from the World Bank or IMF for this ${statusNotes[id] ? 'disputed/partly recognised territory' : 'country'}.`;
        missing.push(`${id} ${field}`);
      }
    }

    const leaderEntry = leaders[id] ?? {
      name: null,
      title: `Head of government of ${name}`,
      party: null,
      government: null,
      govType: null,
      verified: false,
      as_of: '2025',
    };
    // Country label on the home landmass (not on overseas territories such as Greenland).
    const homeUnits = provs.filter(({ p }) => p.entity === homeEntity).flatMap(({ p }) => p.units);
    const label = labelFor(homeUnits, shortName);
    const totalArea = provs.reduce((sum, { p }) => sum + p.areaKm2, 0);
    // Big territories get their own (smaller) label, e.g. "Greenland".
    const extraLabels = ownEntities
      .filter((ent) => ent !== homeEntity)
      .map((ent) => ({ ent, units: provs.filter(({ p }) => p.entity === ent).flatMap(({ p }) => p.units) }))
      .filter(({ units: us }) => us.reduce((sum, u) => sum + units[u].areaKm2, 0) > 50000)
      .map(({ ent, units: us }) => {
        const text = admin0ByNe.get(ent)?.NAME_EN ?? ent;
        const l = labelFor(us, text);
        return { text, x: l.x, y: l.y, size: round(l.size * 0.75, 3) };
      });

    const [h, s, l] = PALETTE[colourIndex.get(id)!];
    const j = hash(id);
    const colour = hslToHex((h + ((j % 13) - 6) + 360) % 360, Math.min(0.7, s + (((j >> 4) % 7) - 3) * 0.015), l + (((j >> 8) % 9) - 4) * 0.012);

    return {
      id,
      name,
      shortName,
      colour,
      capital: capitals.get(id) ? { name: capitals.get(id)!.name, lon: round(capitals.get(id)!.lon, 3), lat: round(capitals.get(id)!.lat, 3) } : null,
      label,
      extraLabels,
      areaKm2: Math.round(totalArea),
      provinces: provs.map(({ i }) => i),
      neighbours: [...(countryNeighbours.get(id) ?? [])].sort(),
      status: statusNotes[id] ?? null,
      leader: leaderEntry,
      blocs: blocs.filter((b) => b.members.includes(id)).map((b) => b.id),
      economy: Object.fromEntries(
        Object.entries(economy).map(([k, v]) => [k, v === null ? null : k === 'population' || k === 'armedForces' ? Math.round(v) : round(v, k === 'gdpUsd' ? 0 : 2)]),
      ),
      dataYears: years,
      dataSources: sources,
      nullReasons,
      includes,
    };
  });

  // Write outputs.
  await writeFile(path.join(OUT, 'provinces.topo.json'), JSON.stringify(quantized));
  await writeFile(
    path.join(OUT, 'countries.json'),
    JSON.stringify({ as_of: '2025-01-01', countries, blocs: blocs.map((b) => ({ ...b })) }),
  );
  const named = countries.filter((c) => c.leader.name).length;
  const meta = {
    builtAt: new Date().toISOString(),
    startDate: '2025-01-01',
    counts: { countries: countries.length, provinces: provinces.length, admin1Units: units.length, leadersNamed: named, leadersUnnamed: countries.length - named },
    settings: { simplifyPercent: SIMPLIFY_PERCENT, provinceK: PROVINCE_K, dataYears: `${MIN_DATA_YEAR}-${MAX_DATA_YEAR} (latest available)` },
    missing,
    sources: [
      { name: 'Natural Earth (admin-1 states/provinces, admin-0 countries, populated places, 1:10m)', url: 'https://www.naturalearthdata.com/', licence: 'Public domain' },
      { name: 'World Bank Open Data (World Development Indicators)', url: 'https://data.worldbank.org/', licence: 'CC BY 4.0', note: 'Military indicators originally from SIPRI (spending) and IISS (armed forces).' },
      { name: 'IMF World Economic Outlook (DataMapper API)', url: 'https://www.imf.org/external/datamapper', licence: 'IMF Copyright and Usage terms (free use with attribution)' },
      { name: 'Leaders, blocs and territory rules', url: 'game/data/', licence: 'Compiled by the project team; unverified, as of 1 January 2025' },
    ],
  };
  await writeFile(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));

  let total = 0;
  for (const f of ['provinces.topo.json', 'countries.json', 'meta.json']) {
    const s = (await stat(path.join(OUT, f))).size;
    total += s;
    console.log(`  ${f}: ${(s / 1024 / 1024).toFixed(2)} MB`);
  }
  console.log(`  total ${(total / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  countries ${countries.length}, provinces ${provinces.length}, leaders named ${named}, unnamed ${countries.length - named}`);
  if (missing.length) console.log(`  missing GDP/population: ${missing.join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
