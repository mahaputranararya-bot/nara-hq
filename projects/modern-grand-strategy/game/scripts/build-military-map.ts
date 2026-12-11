// Builds public/data/military-map.json for the Stage 4 land war (design §3.6) from the processed
// province map (public/data/provinces.topo.json) and countries.json. No internet needed:
//   npx tsx scripts/build-military-map.ts
//
// - Land adjacency: two provinces are neighbours when they share a border arc in the topology.
// - Sea links: provinces on different land masses whose coasts are within SEA_KM of each other
//   (Java–Sumatra, Java–Bali, Britain–France ...). Fighting across them has a naval-crossing penalty.
//   A country's land masses still cut off from each other are joined by their shortest crossings up to
//   SEA_FAR_KM (Java–Kalimantan, Sulawesi ...).
// - Terrain: ESTIMATED from latitude, population density, urban share and short lists of mountainous
//   and hilly countries/provinces (the data has no elevation). Every value is marked estimated.
// - Capital province: the province containing the capital point of countries.json.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../public/data/', import.meta.url));
const SEA_KM = 60;
const SEA_FAR_KM = 350;
/** Coasts on different land masses within this distance get a sea link (nearest first, capped). */
const SEA_LINK_KM = 250;
/** Per province: at most this many sea links in total and per other country (crossings ≤ SEA_KM always kept). */
const SEA_CAP = 6;
const SEA_CAP_PER_COUNTRY = 2;
/** A country with no foreign link at all gets its nearest foreign crossing up to this far. */
const SEA_LONELY_KM = 600;

interface Props {
  id: number;
  name: string;
  owner: string;
  area: number;
  lx: number;
  ly: number;
  population?: number;
  urbanShare?: number;
  coastal?: boolean;
  /** Rework 4b: the admin-1 unit a fair-set part was cut from ("Western Australia (Perth)" -> "Western Australia"). */
  splitOf?: string;
}
interface Geom {
  type: string;
  arcs: number[][] | number[][][];
  properties: Props;
}
const topo = JSON.parse(readFileSync(dir + 'provinces.topo.json', 'utf8')) as {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: [number, number][][];
  objects: { provinces: { geometries: Geom[] } };
};
const countries = JSON.parse(readFileSync(dir + 'countries.json', 'utf8')) as {
  countries: { id: string; capital: { lon: number; lat: number } | null }[];
};
const geoms = topo.objects.provinces.geometries;
const N = geoms.length;
const props = geoms.map((g) => g.properties);

// Decode arcs (quantized, delta-encoded) to lon/lat.
const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;
const arcs: [number, number][][] = topo.arcs.map((a) => {
  let x = 0;
  let y = 0;
  return a.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return [x * sx + tx, y * sy + ty] as [number, number];
  });
});

/** Rings (lists of arc refs) of a geometry. */
function rings(g: Geom): number[][] {
  if (g.type === 'Polygon') return g.arcs as number[][];
  if (g.type === 'MultiPolygon') return (g.arcs as number[][][]).flat();
  return [];
}
const arcId = (r: number) => (r < 0 ? ~r : r);

// 1. Land adjacency from shared arcs.
const arcOwners = new Map<number, number[]>();
geoms.forEach((g, i) => {
  for (const ring of rings(g))
    for (const r of ring) {
      const a = arcId(r);
      const list = arcOwners.get(a) ?? [];
      if (!list.includes(i)) list.push(i);
      arcOwners.set(a, list);
    }
});
const adj: Set<number>[] = Array.from({ length: N }, () => new Set<number>());
for (const owners of arcOwners.values())
  for (const a of owners) for (const b of owners) if (a !== b) adj[a].add(b);

// Curated straits and short crossings between provinces on the SAME land mass (the land route is long):
// Gibraltar, Bab-el-Mandeb, Hormuz, Tiran, Otranto. Added as sea links.
const STRAITS: [string, string][] = [
  ['Andalucía', 'Tangier-Tetouan'],
  ["Ta'izz", 'Djibouti'],
  ['Lahij', 'Djibouti'],
  ['Hormozgan', 'Musandam'],
  ['South Sinai', 'Tabuk'],
  ['Apulia', 'Vlorë'],
];
/**
 * Rework 4b: all provinces that stand for a named admin-1 unit in the fair set: the province itself, the
 * parts cut from it ("Texas (Houston)"), or a light merge that includes it ("Vlorë–Gjirokastër").
 */
const namesOf = (p: Props) => [p.name, ...(p.splitOf ? [p.splitOf] : []), ...p.name.split('–')];
const findAll = (x: string) => props.map((p, i) => (namesOf(p).includes(x) ? i : -1)).filter((i) => i >= 0);
/** The closest pair of provinces standing for units x and y (or [-1, -1]). */
function closestPair(x: string, y: string): [number, number] {
  let out: [number, number] = [-1, -1];
  let bestD = Infinity;
  for (const a of findAll(x))
    for (const b of findAll(y)) {
      const d = Math.hypot(props[a].lx - props[b].lx, props[a].ly - props[b].ly);
      if (d < bestD) ((bestD = d), (out = [a, b]));
    }
  return out;
}
// Fixed links the shapes miss: the Kerch Strait bridge (road and rail since 2018–2019) counts as land.
const EXTRA_LAND: [string, string][] = [['Crimea', 'Krasnodar Krai']];
for (const [x, y] of EXTRA_LAND) {
  const [a, b] = closestPair(x, y);
  if (a >= 0 && b >= 0) (adj[a].add(b), adj[b].add(a));
}

// Land masses (connected components of the land graph).
const comp = new Array<number>(N).fill(-1);
let nComp = 0;
for (let s = 0; s < N; s++) {
  if (comp[s] >= 0) continue;
  const stack = [s];
  comp[s] = nComp;
  while (stack.length) {
    const v = stack.pop()!;
    for (const w of adj[v]) if (comp[w] < 0) ((comp[w] = nComp), stack.push(w));
  }
  nComp++;
}

// 2. Sea links: boundary points in a 0.5° grid.
const R = 6371;
function km(a: [number, number], b: [number, number]): number {
  const toR = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toR;
  const dLon = (b[0] - a[0]) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toR) * Math.cos(b[1] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
const pts: [number, number][][] = geoms.map((g) => {
  const out: [number, number][] = [];
  for (const ring of rings(g)) for (const r of ring) for (const p of arcs[arcId(r)]) out.push(p);
  return out;
});
const CELL = 0.5;
const grid = new Map<string, { p: number; pt: [number, number] }[]>();
const key = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
pts.forEach((list, p) => {
  for (let k = 0; k < list.length; k += 2) {
    const pt = list[k];
    const kk = key(pt[0], pt[1]);
    const cell = grid.get(kk) ?? [];
    cell.push({ p, pt });
    grid.set(kk, cell);
  }
});
const best = new Map<string, number>(); // "a,b" (a<b) -> km
function nearPairs(maxKm: number, accept: (a: number, b: number) => boolean): void {
  const span = Math.ceil(maxKm / 111 / CELL) + 1;
  for (const [kk, cell] of grid) {
    const [cx, cy] = kk.split(',').map(Number);
    for (let dx = -span; dx <= span; dx++)
      for (let dy = -span; dy <= span; dy++) {
        const other = grid.get(`${cx + dx},${cy + dy}`);
        if (!other) continue;
        for (const u of cell)
          for (const v of other) {
            if (u.p >= v.p || !accept(u.p, v.p)) continue;
            const d = km(u.pt, v.pt);
            if (d > maxKm) continue;
            const k2 = `${u.p},${v.p}`;
            if (!(best.get(k2)! <= d)) best.set(k2, d);
          }
      }
  }
}
// Every pair of coasts on different land masses within SEA_LINK_KM, nearest first, capped per province
// and per (province, other country). Crossings ≤ SEA_KM are always kept.
nearPairs(SEA_LINK_KM, (a, b) => comp[a] !== comp[b]);
// Beyond SEA_KM both provinces must touch the sea (no inland provinces linked across the water).
for (const [k2, d] of best) {
  const [a, b] = k2.split(',').map(Number);
  if (d > SEA_KM && (props[a].coastal === false || props[b].coastal === false)) best.delete(k2);
}
const seaMap = new Map<string, number>();
const nSea = new Array<number>(N).fill(0);
const nSeaTo = new Map<string, number>();
const addSea = (k2: string, d: number, force: boolean): boolean => {
  if (seaMap.has(k2)) return false;
  const [a, b] = k2.split(',').map(Number);
  const ka = `${a}>${props[b].owner}`;
  const kb = `${b}>${props[a].owner}`;
  if (!force && (nSea[a] >= SEA_CAP || nSea[b] >= SEA_CAP || (nSeaTo.get(ka) ?? 0) >= SEA_CAP_PER_COUNTRY || (nSeaTo.get(kb) ?? 0) >= SEA_CAP_PER_COUNTRY)) return false;
  seaMap.set(k2, d);
  nSea[a]++;
  nSea[b]++;
  nSeaTo.set(ka, (nSeaTo.get(ka) ?? 0) + 1);
  nSeaTo.set(kb, (nSeaTo.get(kb) ?? 0) + 1);
  return true;
};
const byDist = (m: Map<string, number>) => [...m].sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1));
for (const [k2, d] of byDist(best)) addSea(k2, d, d <= SEA_KM);
for (const [x, y] of STRAITS) {
  const [a, b] = closestPair(x, y);
  if (a < 0 || b < 0) {
    console.warn('strait not found', x, y);
    continue;
  }
  const d = km([props[a].lx, -props[a].ly], [props[b].lx, -props[b].ly]);
  addSea(a < b ? `${a},${b}` : `${b},${a}`, d, true);
}
// Same-owner land masses still cut off from each other (e.g. Java and Kalimantan): join them with the
// shortest crossings up to SEA_FAR_KM (union-find over the owner's land masses, nearest first).
best.clear();
nearPairs(SEA_FAR_KM, (a, b) => comp[a] !== comp[b] && props[a].owner === props[b].owner);
const uf = Array.from({ length: nComp }, (_, i) => i);
const find = (x: number): number => (uf[x] === x ? x : (uf[x] = find(uf[x])));
for (const k2 of seaMap.keys()) {
  const [a, b] = k2.split(',').map(Number);
  if (props[a].owner === props[b].owner) uf[find(comp[a])] = find(comp[b]);
}
for (const [k2, d] of byDist(best)) {
  const [a, b] = k2.split(',').map(Number);
  const ra = find(comp[a]);
  const rb = find(comp[b]);
  if (ra === rb) continue;
  uf[ra] = rb;
  addSea(k2, d, true);
}
// Countries with no link at all to a foreign province (small island states): nearest crossing ≤ SEA_LONELY_KM.
const foreignLinked = new Set<string>();
for (let a = 0; a < N; a++) for (const b of adj[a]) if (props[a].owner !== props[b].owner) foreignLinked.add(props[a].owner);
for (const k2 of seaMap.keys()) {
  const [a, b] = k2.split(',').map(Number);
  if (props[a].owner !== props[b].owner) (foreignLinked.add(props[a].owner), foreignLinked.add(props[b].owner));
}
const lonely = new Set(props.map((p) => p.owner).filter((o) => !foreignLinked.has(o)));
best.clear();
nearPairs(SEA_LONELY_KM, (a, b) => props[a].owner !== props[b].owner && (lonely.has(props[a].owner) || lonely.has(props[b].owner)));
for (const [k2, d] of byDist(best)) {
  const [a, b] = k2.split(',').map(Number);
  const o = lonely.has(props[a].owner) ? props[a].owner : props[b].owner;
  if (!lonely.has(o)) continue;
  addSea(k2, d, true);
  lonely.delete(o);
  const o2 = props[a].owner === o ? props[b].owner : props[a].owner;
  lonely.delete(o2);
}
const stillLonely = [...new Set(props.map((p) => p.owner))].filter((o) => !foreignLinked.has(o) && ![...seaMap.keys()].some((k2) => k2.split(',').map(Number).some((i) => props[i].owner === o)));
const sea: [number, number, number][] = [...seaMap]
  .map(([k2, d]) => {
    const [a, b] = k2.split(',').map(Number);
    return [a, b, Math.round(d)] as [number, number, number];
  })
  .sort((x, y) => x[0] - y[0] || x[1] - y[1]);

// 3. Terrain (estimated).
const MOUNTAIN_COUNTRIES = new Set(['NPL', 'BTN', 'AFG', 'TJK', 'KGZ', 'CHE', 'AND', 'LIE', 'LSO', 'ARM', 'GEO', 'AUT', 'SMR']);
const HILL_COUNTRIES = new Set(['ITA', 'GRC', 'TUR', 'IRN', 'ETH', 'ERI', 'KOR', 'PRK', 'JPN', 'NOR', 'ALB', 'MNE', 'BIH', 'MKD', 'SRB', 'XKX', 'KOS', 'SVN', 'SVK', 'CZE', 'LBN', 'SYR', 'JOR', 'YEM', 'MAR', 'RWA', 'BDI', 'TWN', 'PHL', 'LAO', 'VNM', 'ECU', 'COL', 'GTM', 'HND', 'SLV', 'NIC', 'CRI', 'PAN', 'MEX', 'ESP', 'PRT', 'BGR', 'ROU', 'AZE', 'UZB', 'KAZ', 'MNG', 'IRQ', 'PAK', 'NZL', 'ZWE', 'MWI', 'KEN', 'UGA', 'TZA', 'MDG', 'PNG', 'TLS', 'FJI', 'CYP', 'MLT', 'ISL', 'MKD', 'DOM', 'HTI', 'JAM', 'LKA']);
const MOUNTAIN_PROVINCES = new Set(['Xizang', 'Tibet', 'Qinghai', 'Ladakh', 'Jammu and Kashmir', 'Himachal Pradesh', 'Uttarakhand', 'Sikkim', 'Arunachal Pradesh', 'Gilgit-Baltistan', 'Khyber Pakhtunkhwa', 'Colorado', 'Wyoming', 'Montana', 'Idaho', 'Utah', 'Tyrol', 'Valais', 'Graubünden', 'Aosta Valley', 'Valle d\'Aosta', 'Trentino-South Tyrol', 'Cusco', 'Puno', 'La Paz', 'Potosí', 'Oruro', 'Huancavelica', 'Ayacucho', 'Pasco', 'Apurímac', 'Jujuy', 'Mendoza', 'Papua Highlands', 'Highland Papua', 'Yunnan', 'Sichuan', 'Chechnya', 'Dagestan', 'Kabardino-Balkaria', 'North Ossetia–Alania', 'Gorno-Badakhshan', 'Badakhshan', 'Balochistan', 'Chin State', 'Kachin State', 'Shan State']);
const MARSH_PROVINCES = new Set(['Volyn', 'Rivne', 'Gomel', 'Brest', 'Pinsk', 'Sudd', 'Jonglei', 'Unity', 'Upper Nile', 'Delta', 'Bayelsa', 'Ayeyarwady', 'Barisal', 'Khulna', 'Pantanal']);
const terrain: string[] = props.map((p, i) => {
  const lat = -p.ly;
  const lon = p.lx;
  const dens = (p.population ?? 0) / Math.max(1, p.area);
  const urban = p.urbanShare ?? 0;
  if (dens >= 1000 || (urban >= 0.9 && p.area < 3000)) return 'urban';
  if (namesOf(p).some((n) => MARSH_PROVINCES.has(n))) return 'marsh';
  if (namesOf(p).some((n) => MOUNTAIN_PROVINCES.has(n)) || MOUNTAIN_COUNTRIES.has(p.owner)) return 'mountains';
  const alat = Math.abs(lat);
  if ((alat >= 15 && alat <= 35 && dens < 15) || (lat >= 38 && lat <= 48 && lon >= 90 && lon <= 115 && dens < 10)) return 'desert';
  if (alat < 12 && dens < 120) return 'jungle';
  if (alat >= 50 && dens < 15) return 'forest';
  if (HILL_COUNTRIES.has(p.owner)) return 'hills';
  void i;
  return 'plains';
});

// 4. Capital provinces (point in polygon; else the nearest label of the same owner).
function inRing(pt: [number, number], ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function ringPoints(ring: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const r of ring) {
    const a = arcs[arcId(r)];
    const seq = r < 0 ? [...a].reverse() : a;
    out.push(...seq);
  }
  return out;
}
const capitals: Record<string, number> = {};
for (const c of countries.countries) {
  const own = props.map((_p, i) => i).filter((i) => props[i].owner === c.id);
  if (own.length === 0) continue;
  let found = -1;
  if (c.capital) {
    const pt: [number, number] = [c.capital.lon, c.capital.lat];
    for (const i of own) {
      const g = geoms[i];
      const polys = g.type === 'Polygon' ? [g.arcs as number[][]] : (g.arcs as number[][][]);
      let hit = false;
      for (const poly of polys) {
        if (!inRing(pt, ringPoints(poly[0]))) continue;
        if (poly.slice(1).some((h) => inRing(pt, ringPoints(h)))) continue;
        hit = true;
      }
      if (hit) {
        found = i;
        break;
      }
    }
    if (found < 0) found = own.reduce((b, i) => (km([props[i].lx, -props[i].ly], pt) < km([props[b].lx, -props[b].ly], pt) ? i : b), own[0]);
  } else found = own.reduce((b, i) => ((props[i].population ?? 0) > (props[b].population ?? 0) ? i : b), own[0]);
  capitals[c.id] = found;
}

const out = {
  _about:
    'Stage 4 land-war map (design §3.6). adj = land neighbours (shared borders). sea = [a, b, km] naval crossings: coasts on different land masses ≤ ' +
    SEA_LINK_KM +
    ' km (nearest first, max ' + SEA_CAP + ' per province and ' + SEA_CAP_PER_COUNTRY + ' per province and other country; ≤ ' + SEA_KM + ' km always), curated straits (Gibraltar, Bab-el-Mandeb, Hormuz, Tiran, Otranto), a country\'s islands joined by their shortest crossings ≤ ' +
    SEA_FAR_KM +
    ' km, and countries with no foreign link joined to their nearest neighbour ≤ ' + SEA_LONELY_KM + ' km. terrain is ESTIMATED from latitude, density, urban share and short country/province lists (no elevation data). capitals = province holding the capital point. Built by scripts/build-military-map.ts.',
  terrainEstimated: true,
  adj: adj.map((s) => [...s].sort((a, b) => a - b)),
  sea,
  terrain,
  lon: props.map((p) => Math.round(p.lx * 100) / 100),
  lat: props.map((p) => Math.round(-p.ly * 100) / 100),
  capitals,
};
writeFileSync(dir + 'military-map.json', JSON.stringify(out));
const counts: Record<string, number> = {};
for (const t of terrain) counts[t] = (counts[t] ?? 0) + 1;
const isolated = adj.filter((s, i) => s.size === 0 && !sea.some(([a, b]) => a === i || b === i)).length;
console.log(`provinces ${N}, land edges ${adj.reduce((s, x) => s + x.size, 0) / 2}, land masses ${nComp}, sea links ${sea.length}, no links ${isolated}, capitals ${Object.keys(capitals).length}`);
console.log('terrain', counts);
console.log('countries with no foreign link (remote):', stillLonely.join(' ') || 'none');
