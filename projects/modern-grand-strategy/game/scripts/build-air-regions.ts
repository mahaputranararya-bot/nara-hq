// Rework 7c: air regions (design v0.3 §7.3). Builds public/data/air-regions.json from
//   - the game's provinces (public/data/provinces.topo.json: owner, area, people, names),
//   - the war map (public/data/military-map.json: land neighbours, short sea crossings, label points),
//   - countries.json (country names for one-region countries).
//   npx tsx scripts/build-air-regions.ts
//
// Method (deterministic, no randomness):
// 1. Each country's provinces are split into pieces that touch: land neighbours, or a sea crossing of at most
//    SEA_KM (islands close to each other fly as one sky; Kaliningrad or Hawaii stay their own region).
// 2. A piece gets k = max(ceil(n / MAX_PROVS), round(area / TARGET_KM2)) regions (1 for small pieces).
// 3. Seeds: the most populous province, then the province farthest from all seeds (fixed order); a few rounds
//    of area-weighted k-means move them to the middle of their part.
// 4. Growth: the lightest region (share of area + share of provinces) that can still grow (fewer than MAX_PROVS provinces, an unassigned neighbour)
//    takes its unassigned neighbour nearest its seed; a new region starts when none can grow.
// 5. Clean-up: a region under MIN_KM2 joins its smallest touching region of the same country when the result
//    stays within MAX_PROVS provinces and MAX_KM2.
// 6. Names: the country (one region), the territory (a whole territory), else the main (most populous) province.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../public/data/', import.meta.url));

export const MAX_PROVS = 8;
export const TARGET_KM2 = 450_000;
export const MIN_KM2 = 150_000;
export const MAX_KM2 = 600_000;
const SEA_KM = 400;

interface P {
  id: number;
  name: string;
  owner: string;
  area: number;
  population: number;
  territory?: string;
}

const topo = JSON.parse(readFileSync(DIR + 'provinces.topo.json', 'utf8'));
const provs: P[] = topo.objects.provinces.geometries.map((g: { properties: P }) => g.properties);
const mm = JSON.parse(readFileSync(DIR + 'military-map.json', 'utf8')) as { adj: number[][]; sea: [number, number, number][]; lon: number[]; lat: number[] };
const countries = JSON.parse(readFileSync(DIR + 'countries.json', 'utf8')) as { countries: { id: string; name: string }[] };
const cname = new Map(countries.countries.map((c) => [c.id, c.name]));
const N = provs.length;

function km(a: number, b: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((mm.lat[b] - mm.lat[a]) * r) / 2) ** 2 + Math.cos(mm.lat[a] * r) * Math.cos(mm.lat[b] * r) * Math.sin(((mm.lon[b] - mm.lon[a]) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Touching: land neighbours or short sea crossings, same owner.
const nb: number[][] = Array.from({ length: N }, () => []);
const link = (a: number, b: number) => {
  if (a === b || provs[a].owner !== provs[b].owner) return;
  if (!nb[a].includes(b)) nb[a].push(b);
  if (!nb[b].includes(a)) nb[b].push(a);
};
for (let a = 0; a < N; a++) for (const b of mm.adj[a] ?? []) link(a, b);
for (const [a, b, d] of mm.sea) if (d <= SEA_KM) link(a, b);
for (const l of nb) l.sort((x, y) => x - y);

const regions: number[][] = [];
const owners = [...new Set(provs.map((p) => p.owner))].sort();
for (const c of owners) {
  const mine = provs.filter((p) => p.owner === c).map((p) => p.id);
  const seen = new Set<number>();
  const local: number[][] = [];
  for (const s of mine) {
    if (seen.has(s)) continue;
    const comp: number[] = [];
    const q = [s];
    seen.add(s);
    while (q.length) {
      const x = q.shift()!;
      comp.push(x);
      for (const y of nb[x]) if (!seen.has(y)) (seen.add(y), q.push(y));
    }
    local.push(...splitComponent(comp.sort((a, b) => a - b)));
  }
  // Clean-up: small regions join a touching neighbour.
  for (let changed = true; changed; ) {
    changed = false;
    const of = new Map<number, number>();
    local.forEach((r, k) => r.forEach((p) => of.set(p, k)));
    const area = (r: number[]) => r.reduce((s, p) => s + provs[p].area, 0);
    const order = local.map((_, k) => k).sort((a, b) => area(local[a]) - area(local[b]) || a - b);
    for (const k of order) {
      if (!local[k].length || area(local[k]) >= MIN_KM2) continue;
      const cand = [...new Set(local[k].flatMap((p) => nb[p].map((q) => of.get(q)!)).filter((j) => j !== k))]
        .filter((j) => local[j].length + local[k].length <= MAX_PROVS && area(local[j]) + area(local[k]) <= MAX_KM2)
        .sort((a, b) => area(local[a]) - area(local[b]) || a - b);
      if (!cand.length) continue;
      local[cand[0]].push(...local[k]);
      local[k] = [];
      changed = true;
      break;
    }
    if (changed) for (let k = local.length - 1; k >= 0; k--) if (!local[k].length) local.splice(k, 1);
  }
  regions.push(...local);
}

function splitComponent(comp: number[]): number[][] {
  const A = comp.reduce((s, p) => s + provs[p].area, 0);
  const k = Math.min(comp.length, Math.max(1, Math.ceil(comp.length / MAX_PROVS), comp.length <= MAX_PROVS && A <= MAX_KM2 ? 1 : Math.round(A / TARGET_KM2)));
  if (k === 1 && comp.length <= MAX_PROVS) return [comp];
  // Seeds: most populous, then farthest points.
  const byPop = comp.slice().sort((a, b) => provs[b].population - provs[a].population || a - b);
  let seeds = [byPop[0]];
  while (seeds.length < k) {
    let best = -1;
    let bd = -1;
    for (const p of comp) {
      if (seeds.includes(p)) continue;
      const d = Math.min(...seeds.map((s) => km(s, p)));
      if (d > bd) ((bd = d), (best = p));
    }
    seeds.push(best);
  }
  // Area-weighted k-means (centres snapped to a member province).
  for (let it = 0; it < 6; it++) {
    const groups: number[][] = seeds.map(() => []);
    for (const p of comp) {
      let bi = 0;
      let bd = Infinity;
      seeds.forEach((s, i) => {
        const d = km(s, p);
        if (d < bd) ((bd = d), (bi = i));
      });
      groups[bi].push(p);
    }
    seeds = groups.map((g, i) => {
      if (!g.length) return seeds[i];
      const w = g.reduce((s, p) => s + provs[p].area, 0) || 1;
      const lon = g.reduce((s, p) => s + mm.lon[p] * provs[p].area, 0) / w;
      const lat = g.reduce((s, p) => s + mm.lat[p] * provs[p].area, 0) / w;
      let best = g[0];
      let bd = Infinity;
      for (const p of g) {
        const d = (mm.lon[p] - lon) ** 2 + (mm.lat[p] - lat) ** 2;
        if (d < bd) ((bd = d), (best = p));
      }
      return best;
    });
    seeds = [...new Set(seeds)];
  }
  // Balanced growth.
  const owner = new Map<number, number>();
  const out: number[][] = [];
  const areas: number[] = [];
  const seedOf: number[] = [];
  const start = (s: number) => {
    owner.set(s, out.length);
    out.push([s]);
    areas.push(provs[s].area);
    seedOf.push(s);
  };
  for (const s of seeds) start(s);
  while (owner.size < comp.length) {
    let grew = false;
    // Load = share of the piece's area plus share of its provinces, so regions even out in both (dense Java
    // gets three regions of about 6 provinces, not 8 + 8 + 2).
    const load = (i: number) => areas[i] / A + out[i].length / comp.length;
    const order = out.map((_, i) => i).sort((a, b) => load(a) - load(b) || a - b);
    for (const i of order) {
      if (out[i].length >= MAX_PROVS) continue;
      let best = -1;
      let bd = Infinity;
      for (const p of out[i]) for (const q of nb[p]) if (!owner.has(q)) {
        const d = km(seedOf[i], q);
        if (d < bd || (d === bd && q < best)) ((bd = d), (best = q));
      }
      if (best < 0) continue;
      owner.set(best, i);
      out[i].push(best);
      areas[i] += provs[best].area;
      grew = true;
      break;
    }
    if (!grew) {
      // Every region next to the rest is full: start a new one at the free province with most taken neighbours.
      const free = comp.filter((p) => !owner.has(p));
      free.sort((a, b) => nb[b].filter((q) => owner.has(q)).length - nb[a].filter((q) => owner.has(q)).length || provs[b].population - provs[a].population || a - b);
      start(free[0]);
    }
  }
  return out;
}

// Order members: main (most populous) first; regions ordered by country then main province id.
for (const r of regions) r.sort((a, b) => provs[b].population - provs[a].population || a - b);
regions.sort((a, b) => provs[a[0]].owner.localeCompare(provs[b[0]].owner) || a[0] - b[0]);

const perCountry = new Map<string, number>();
for (const r of regions) perCountry.set(provs[r[0]].owner, (perCountry.get(provs[r[0]].owner) ?? 0) + 1);
const terrCount = new Map<string, number>();
for (const p of provs) if (p.territory) terrCount.set(p.territory, (terrCount.get(p.territory) ?? 0) + 1);

const provRegion = new Array<number>(N).fill(-1);
const used = new Map<string, number>();
const out = regions.map((r, i) => {
  for (const p of r) provRegion[p] = i;
  const c = provs[r[0]].owner;
  const km2 = Math.round(r.reduce((s, p) => s + provs[p].area, 0));
  const t = provs[r[0]].territory;
  let name: string;
  if (perCountry.get(c) === 1) name = cname.get(c) ?? provs[r[0]].name;
  else if (t && terrCount.get(t) === r.length && r.every((p) => provs[p].territory === t)) name = t;
  else name = provs[r[0]].name === 'Unnamed' ? `${cname.get(c) ?? c} (islands)` : provs[r[0]].name;
  const key = `${c}|${name}`;
  used.set(key, (used.get(key) ?? 0) + 1);
  const w = km2 || 1;
  const lon = r.reduce((s, p) => s + mm.lon[p] * (provs[p].area || 1), 0) / r.reduce((s, p) => s + (provs[p].area || 1), 0);
  const lat = r.reduce((s, p) => s + mm.lat[p] * (provs[p].area || 1), 0) / r.reduce((s, p) => s + (provs[p].area || 1), 0);
  void w;
  return { id: `${c.toLowerCase()}_${r[0]}`, name, country: c, provs: r, km2, lon: Math.round(lon * 100) / 100, lat: Math.round(lat * 100) / 100 };
});
// Same name twice in a country (rare): add "(2)".
const seen = new Map<string, number>();
for (const r of out) {
  const key = `${r.country}|${r.name}`;
  if ((used.get(key) ?? 0) < 2) continue;
  const n = (seen.get(key) ?? 0) + 1;
  seen.set(key, n);
  if (n > 1) r.name = `${r.name} (${n})`;
}

const sizes = out.map((r) => r.km2).sort((a, b) => a - b);
const multi = out.filter((r) => (perCountry.get(r.country) ?? 0) > 1);
const inRange = multi.filter((r) => r.km2 >= MIN_KM2 && r.km2 <= MAX_KM2).length;
console.log(`${out.length} air regions; ${perCountry.size} countries; one-region countries ${[...perCountry.values()].filter((v) => v === 1).length}`);
console.log(`median ${sizes[sizes.length >> 1]} km², max ${sizes[sizes.length - 1]}; multi-region countries: ${inRange}/${multi.length} regions in ${MIN_KM2}-${MAX_KM2} km²; max provinces ${Math.max(...out.map((r) => r.provs.length))}`);

writeFileSync(
  DIR + 'air-regions.json',
  JSON.stringify({
    _about:
      'Rework 7c air regions (design v0.3 §7.3). Each country\'s provinces grouped into touching regions (land neighbours or sea crossings up to 400 km) of about 150,000-600,000 km², at most 8 provinces; small countries are one region. provs = province ids, main (most populous) first; lon/lat = area-weighted centre. Built by scripts/build-air-regions.ts (deterministic).',
    regions: out,
    provRegion,
  }),
);
