// Rework item 5a: resource SITES (design v0.3 §3.2, §3.4, §3.9). Data only; the engine does not read it yet (item 5b).
//
//   npx tsx scripts/build-sites.ts           -> game/data/sites.json from the committed Wikidata snapshot
//   npx tsx scripts/build-sites.ts --fetch   -> first refreshes data/site-sources/wikidata-*.json (needs curl + network)
//
// Inputs: data/resources.json (national output per resource and the named province shares),
// public/data/provinces.topo.json (the 2,711 provinces; lon/lat), data/site-sources/wikidata-{fields,mines}.json
// (named oil/gas fields and coal/iron/nickel/lithium/cobalt/rare-earth/graphite mines with coordinates; Wikidata, CC0).
// Method and every estimate: data-notes.md §11.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as topojsonClient from 'topojson-client';
import { nameMatches } from '../src/sim/provinceNames';

const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(GAME, 'data/site-sources');
const OUT = path.join(GAME, 'data/sites.json');

// ---------------------------------------------------------------- Wikidata snapshot
const QUERY_FILTERS = `
  OPTIONAL { ?x wdt:P17 ?c . ?c wdt:P298 ?iso . }
  OPTIONAL { { ?x wdt:P576 ?end } UNION { ?x wdt:P3999 ?end } UNION { ?x wdt:P582 ?end } }
  OPTIONAL { ?x wdt:P5817 ?st }
  ?x wikibase:sitelinks ?links .
  OPTIONAL { ?x schema:description ?desc . FILTER(LANG(?desc)="en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,ru,es,fr,de,pt,zh,ar,id,nl,no". }`;
const SELECT = `SELECT ?x ?xLabel ?co ?links (SAMPLE(?desc) AS ?description) (GROUP_CONCAT(DISTINCT ?iso;separator="|") AS ?isos)
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cls),"entity/");separator="|") AS ?classes) (SAMPLE(?end) AS ?closed)
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?st),"entity/");separator="|") AS ?state)`;
const QUERIES: Record<string, string> = {
  fields: `${SELECT} WHERE {
  VALUES ?cls { wd:Q211748 wd:Q1349255 wd:Q4291415 wd:Q12132769 }
  ?x wdt:P31 ?cls ; wdt:P625 ?co .${QUERY_FILTERS}
} GROUP BY ?x ?xLabel ?co ?links`,
  mines: `${SELECT} (GROUP_CONCAT(DISTINCT STRAFTER(STR(?p),"entity/");separator="|") AS ?products) WHERE {
  { VALUES ?p { wd:Q24489 wd:Q156267 wd:Q732607 wd:Q48969047 wd:Q183319 wd:Q191552 wd:Q677 wd:Q4319652 wd:Q744 wd:Q12120060 wd:Q568 wd:Q12110813 wd:Q740 wd:Q190444 wd:Q5309 }
    ?x wdt:P1056 ?p . ?x wdt:P31/wdt:P279* wd:Q820477 . }
  UNION { VALUES ?cls0 { wd:Q959309 wd:Q16659620 wd:Q7028289 } ?x wdt:P31 ?cls0 . }
  ?x wdt:P625 ?co .
  OPTIONAL { ?x wdt:P31 ?cls . }${QUERY_FILTERS}
} GROUP BY ?x ?xLabel ?co ?links`,
};

interface WdItem { qid: string; name: string; lon: number; lat: number; isos: string[]; classes: string[]; products: string[]; links: number; desc: string; closed: boolean; state: string[] }

function fetchSnapshot(): void {
  mkdirSync(SRC_DIR, { recursive: true });
  for (const [key, q] of Object.entries(QUERIES)) {
    const r = spawnSync('curl', ['-sS', '-f', '-m', '300', '-A', 'game-data-pipeline/1.0 (data build script)', '-H', 'Accept: application/sparql-results+json',
      '--data-urlencode', `query=${q}`, 'https://query.wikidata.org/sparql'], { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`Wikidata ${key}: ${r.stderr}`);
    const rows = JSON.parse(r.stdout).results.bindings as any[];
    const items: WdItem[] = [];
    for (const b of rows) {
      const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(b.co.value);
      if (!m) continue;
      const v = (k: string) => (b[k]?.value ?? '') as string;
      const split = (k: string) => v(k).split('|').filter(Boolean).sort();
      items.push({ qid: v('x').split('/').pop()!, name: v('xLabel'), lon: +(+m[1]).toFixed(4), lat: +(+m[2]).toFixed(4), isos: split('isos'),
        classes: split('classes'), products: split('products'), links: +v('links') || 0, desc: v('description'), closed: !!v('closed'), state: split('state') });
    }
    items.sort((a, b) => a.qid.localeCompare(b.qid, 'en', { numeric: true }));
    const dedup = items.filter((x, i) => i === 0 || items[i - 1].qid !== x.qid || items[i - 1].lon !== x.lon);
    writeFileSync(path.join(SRC_DIR, `wikidata-${key}.json`), JSON.stringify({
      source: 'Wikidata (https://www.wikidata.org), CC0 1.0', retrieved: new Date().toISOString().slice(0, 10), query: q, items: dedup }, null, 0));
    console.log(`  wikidata ${key}: ${dedup.length} items`);
  }
}

// ---------------------------------------------------------------- helpers
/** Deterministic 0..1 hash of a string (FNV-1a). */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000003) / 1000003;
}
const round = (x: number, d = 4) => { const f = 10 ** d; return Math.round(x * f) / f; };
const sig = (x: number) => (x === 0 ? 0 : +x.toPrecision(4));

type Ring = number[][];
interface Prov { id: number; name: string; owner: string; lx: number; lat: number; area: number; rural: number; polys: Ring[][]; bbox: [number, number, number, number] }

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inProv(p: Prov, x: number, y: number): boolean {
  if (x < p.bbox[0] || x > p.bbox[2] || y < p.bbox[1] || y > p.bbox[3]) return false;
  return p.polys.some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h)));
}
/** Distance in km from a point to the nearest vertex of a province (good enough for "nearest coast province"). */
function distKm(p: Prov, lon: number, lat: number): number {
  let best = Infinity;
  const k = Math.cos((lat * Math.PI) / 180);
  for (const poly of p.polys) for (const [x, y] of poly[0]) {
    const d = ((x - lon) * k) ** 2 + (y - lat) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best) * 111.2;
}

// ---------------------------------------------------------------- main
const FETCH = process.argv.includes('--fetch');
if (FETCH) fetchSnapshot();

const resourcesJson = JSON.parse(readFileSync(path.join(GAME, 'data/resources.json'), 'utf8'));
const topo = JSON.parse(readFileSync(path.join(GAME, 'public/data/provinces.topo.json'), 'utf8'));
const geoms = topo.objects.provinces.geometries as any[];
const provs: Prov[] = geoms.map((g) => {
  const f = topojsonClient.feature(topo, g) as any;
  const polys: Ring[][] = f.geometry ? (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) : [];
  const bbox: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of polys) for (const [x, y] of poly[0]) {
    bbox[0] = Math.min(bbox[0], x); bbox[1] = Math.min(bbox[1], y); bbox[2] = Math.max(bbox[2], x); bbox[3] = Math.max(bbox[3], y);
  }
  const pr = g.properties;
  return { id: pr.id, name: pr.name, owner: pr.owner, lx: pr.lx, lat: -pr.ly, area: pr.area, rural: pr.population * (1 - (pr.urbanShare ?? 0.5)), polys, bbox };
});
const byOwner = new Map<string, Prov[]>();
for (const p of provs) (byOwner.get(p.owner) ?? byOwner.set(p.owner, []).get(p.owner)!).push(p);

/** Province holding a point; else the nearest province of the hinted country within 400 km (offshore fields). */
function locate(lon: number, lat: number, hint: string[]): { prov: Prov; offshore: boolean; km: number } | null {
  for (const p of provs) if (inProv(p, lon, lat)) return { prov: p, offshore: false, km: 0 };
  let best: Prov | null = null, bestD = Infinity;
  for (const iso of hint) for (const p of byOwner.get(iso) ?? []) {
    const d = distKm(p, lon, lat);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best && bestD <= 400 ? { prov: best, offshore: true, km: Math.round(bestD) } : null;
}
/** Seeded point inside a province (rejection sampling in its box); the label point if none is found. */
function pointIn(p: Prov, key: string): [number, number] {
  for (let i = 0; i < 400; i++) {
    const x = p.bbox[0] + hash01(`${key}x${i}`) * (p.bbox[2] - p.bbox[0]);
    const y = p.bbox[1] + hash01(`${key}y${i}`) * (p.bbox[3] - p.bbox[1]);
    const rx = round(x, 3), ry = round(y, 3); // test the rounded point that is written out
    if (inProv(p, rx, ry)) return [rx, ry];
  }
  return [p.lx, p.lat];
}

const SITE_RES = ['oil', 'gas', 'coal', 'iron', 'minerals', 'food'] as const;
type SiteRes = (typeof SITE_RES)[number];
/** Stock unit of a reserve and the factor from the resource's yearly unit (oil is a daily rate). */
const STOCK: Record<SiteRes, { unit: string; perYear: number; life: number | null }> = {
  oil: { unit: 'million barrels', perYear: 365, life: 45 },
  gas: { unit: 'billion cubic metres', perYear: 1, life: 50 },
  coal: { unit: 'million tonnes', perYear: 1, life: 70 },
  iron: { unit: 'million tonnes of ore', perYear: 1, life: 55 },
  minerals: { unit: 'US$ billion of output at 2024 prices', perYear: 1, life: 35 },
  food: { unit: 'farmland (renewable, no reserve)', perYear: 1, life: null },
};
const ICON: Record<SiteRes, string> = { oil: 'well', gas: 'well', coal: 'mine', iron: 'mine', minerals: 'mine', food: 'farm' };
const KIND_WORD: Record<SiteRes, string> = { oil: 'oil area', gas: 'gas area', coal: 'coal area', iron: 'iron ore area', minerals: 'mining area', food: 'farmland' };

const COAL = ['Q24489', 'Q156267', 'Q732607', 'Q48969047', 'Q183319'];
const IRON = ['Q191552', 'Q677'];
const MINERAL: Record<string, string> = { Q4319652: 'nickel', Q744: 'nickel', Q12120060: 'lithium', Q568: 'lithium', Q12110813: 'cobalt', Q740: 'cobalt', Q190444: 'rare earths', Q5309: 'graphite' };
const NOT_PRODUCING = /\b(abandoned|former|formerly|museum|heritage|historic|historical|disused|closed|defunct|ex-|crater|town|village|lake|mountain|island|settlement|neighbourhood|neighborhood|hamlet|memorial|park|ruin|ruins|archaeolog|proposed|planned|undeveloped)\b/i;
const IN_USE = 'Q55654238';
/** Items that pass the filters but are not producing sites today (checked by hand, reason given). */
const EXCLUDE: Record<string, string> = {};
const EXCLUDE_NAMES: Record<string, string> = {
  'Zollern II/IV Colliery': 'closed 1966, now an industrial museum (LWL)',
  'Prosperity Well No. 7': 'a single historic well (Dammam No. 7, 1938), not a field',
  'Indonesia DSO Export': 'an export activity, not a site',
  Spindletop: 'historic 1901 field; tiny output today',
  'Gongo Soco': 'historic mine; operations suspended (2016)',
};

interface Cand { qid: string; name: string; lon: number; lat: number; prov: Prov; offshore: boolean; km: number; links: number; mineral?: string }

function load(key: string): WdItem[] {
  return JSON.parse(readFileSync(path.join(SRC_DIR, `wikidata-${key}.json`), 'utf8')).items;
}
const dropped: Record<string, number> = { closedOrNotProducing: 0, noName: 0, notLocated: 0 };
const cands = new Map<string, Cand[]>(); // `${res}:${iso}`
function addCand(res: SiteRes, it: WdItem, mineral?: string) {
  if (it.closed || (it.state.length && !it.state.includes(IN_USE)) || NOT_PRODUCING.test(it.desc)) { dropped.closedOrNotProducing++; return; }
  if (!it.name || /^Q\d+$/.test(it.name)) { dropped.noName++; return; }
  if (EXCLUDE[it.qid] || EXCLUDE_NAMES[it.name]) { dropped.closedOrNotProducing++; return; }
  const loc = locate(it.lon, it.lat, it.isos);
  if (!loc) { dropped.notLocated++; return; }
  const k = `${res}:${loc.prov.owner}`;
  const list = cands.get(k) ?? cands.set(k, []).get(k)!;
  if (list.some((c) => c.qid === it.qid)) return;
  list.push({ qid: it.qid, name: it.name, lon: it.lon, lat: it.lat, prov: loc.prov, offshore: loc.offshore, km: loc.km, links: it.links, mineral });
}
const fields = load('fields'), mines = load('mines');
for (const it of fields) {
  const gas = it.classes.includes('Q1349255');
  const both = it.classes.includes('Q4291415') || it.classes.includes('Q12132769') || /gas/i.test(it.name + ' ' + it.desc);
  if (it.classes.includes('Q211748') || (both && !gas)) addCand('oil', it);
  if (gas || both) addCand('gas', it);
}
for (const it of mines) {
  const has = (ids: string[]) => it.products.some((p) => ids.includes(p));
  if (has(COAL) || it.classes.includes('Q959309')) addCand('coal', it);
  if (has(IRON) || it.classes.includes('Q16659620')) addCand('iron', it);
  const min = it.products.map((p) => MINERAL[p]).find(Boolean) ?? (it.classes.includes('Q7028289') ? 'nickel' : undefined);
  if (min) addCand('minerals', it, min);
}

// ---------------------------------------------------------------- discovered sites
interface Site {
  id: string; resource: SiteRes; mineral?: string; name: string; named: boolean; wikidata?: string;
  lon: number; lat: number; province: number; provinceName: string; country: string; offshore?: boolean;
  reserve: number | null; reserveEstimated: boolean; lifeYears: number | null; quality: number; qualityEstimated: true;
  discovered: boolean; startLevel: number; share: number; output: number; locationEstimated: boolean;
}
const sites: Site[] = [];
const resDefs = new Map<string, any>(resourcesJson.resources.map((r: any) => [r.id, r]));

/** How many discovered sites a country gets for a resource: more for big producers (sqrt of world share). */
function siteCount(res: SiteRes, share: number): number {
  const k = res === 'food' ? 22 : 34;
  return Math.max(1, Math.min(res === 'food' ? 12 : 24, Math.round(k * Math.sqrt(share))));
}

for (const res of SITE_RES) {
  const def = resDefs.get(res);
  const prod: Record<string, number> = def.production;
  const world = Object.values(prod).reduce((a, b) => a + b, 0);
  const named: Record<string, Record<string, number>> = def.provinces ?? {};
  for (const [iso, out] of Object.entries(prod).sort()) {
    if (!(out > 0)) continue;
    const owned = byOwner.get(iso);
    if (!owned?.length) { console.warn(`  no provinces for ${iso} (${res})`); continue; }
    const n = siteCount(res, out / world);
    const groups = Object.entries(named[iso] ?? {}).map(([name, sh]) => ({ name, sh, provs: owned.filter((p) => nameMatches(p.name, name)) }))
      .filter((g) => g.provs.length);
    const chosen: { c?: Cand; prov: Prov; weight: number }[] = [];
    if (res !== 'food') {
      // Named fields/mines, most-documented first (Wikidata sitelinks as a rough size signal), at most n.
      const list = (cands.get(`${res}:${iso}`) ?? []).slice().sort((a, b) => b.links - a.links || a.qid.localeCompare(b.qid));
      // Keep at least one candidate in every named province group first, then fill by notability.
      const picked = new Set<string>();
      for (const g of groups) {
        const c = list.find((x) => g.provs.includes(x.prov) && !picked.has(x.qid));
        if (c && picked.size < n) picked.add(c.qid);
      }
      for (const c of list) { if (picked.size >= n) break; picked.add(c.qid); }
      for (const c of list) if (picked.has(c.qid)) chosen.push({ c, prov: c.prov, weight: 1 + 0.2 * Math.log1p(c.links) });
      // Named province groups without a named site get an area site (estimated location).
      for (const g of groups) {
        if (g.sh < 0.02 || chosen.some((x) => g.provs.includes(x.prov))) continue;
        const prov = g.provs.slice().sort((a, b) => b.area - a.area || a.id - b.id)[0];
        chosen.push({ prov, weight: 1 });
      }
      // Nothing known at all: area sites in the most rural provinces (the game's old spreading rule).
      if (!chosen.length) {
        const m = out / world > 0.01 ? 3 : out / world > 0.002 ? 2 : 1;
        for (const prov of owned.slice().sort((a, b) => b.rural - a.rural || a.id - b.id).slice(0, m)) chosen.push({ prov, weight: 1 });
      }
    } else {
      // Farmland: the provinces with the most rural people (no named sites; renewable).
      for (const prov of owned.slice().sort((a, b) => b.rural - a.rural || a.id - b.id).slice(0, n)) chosen.push({ prov, weight: Math.max(1, prov.rural) });
    }
    // Shares: named province groups keep their resources.json share; the rest goes to sites elsewhere.
    const share = new Array(chosen.length).fill(0);
    let left = 1;
    const inGroup = chosen.map(() => false);
    for (const g of groups) {
      const idx = chosen.map((x, i) => (g.provs.includes(x.prov) && !inGroup[i] ? i : -1)).filter((i) => i >= 0);
      if (!idx.length) continue;
      const w = idx.reduce((a, i) => a + chosen[i].weight, 0);
      for (const i of idx) { share[i] += (g.sh * chosen[i].weight) / w; inGroup[i] = true; }
      left -= g.sh;
    }
    left = Math.max(0, left);
    const rest = chosen.map((_, i) => i).filter((i) => !inGroup[i]);
    // Named groups may already add up to ~1: sites outside them still get a small share (2% each, at most 20%).
    const floor = Math.min(0.2, 0.02 * rest.length);
    if (rest.length && left < floor) {
      for (let i = 0; i < share.length; i++) share[i] *= (1 - floor) / Math.max(1e-9, 1 - left);
      left = floor;
    }
    const pool = rest.length ? rest : chosen.map((_, i) => i);
    const w = pool.reduce((a, i) => a + chosen[i].weight, 0);
    for (const i of pool) share[i] += (left * chosen[i].weight) / w;
    const tot = share.reduce((a, b) => a + b, 0);
    chosen.forEach((x, i) => {
      const sh = share[i] / tot;
      const key = x.c ? x.c.qid : `${res}-${iso}-${x.prov.id}`;
      const [lon, lat] = x.c ? [x.c.lon, x.c.lat] : pointIn(x.prov, key);
      sites.push({
        id: '', resource: res, ...(x.c?.mineral ? { mineral: x.c.mineral } : {}),
        name: x.c ? x.c.name : `${x.prov.name} ${KIND_WORD[res]}`, named: !!x.c, ...(x.c ? { wikidata: x.c.qid } : {}),
        lon, lat, province: x.prov.id, provinceName: x.prov.name, country: iso, ...(x.c?.offshore ? { offshore: true } : {}),
        reserve: null, reserveEstimated: true, lifeYears: null, quality: 1, qualityEstimated: true,
        discovered: true, startLevel: 1, share: sh, output: out * sh, locationEstimated: !x.c,
      });
    });
  }
}
// Make each country+resource share list add up to exactly 1 after rounding.
{
  const groups = new Map<string, Site[]>();
  for (const s of sites) (groups.get(`${s.resource}:${s.country}`) ?? groups.set(`${s.resource}:${s.country}`, []).get(`${s.resource}:${s.country}`)!).push(s);
  for (const list of groups.values()) {
    for (const s of list) s.share = round(s.share, 6);
    const big = list.reduce((a, b) => (b.share > a.share ? b : a));
    big.share = round(big.share + 1 - list.reduce((a, b) => a + b.share, 0), 6);
  }
}

// Reserve, life, quality, level (all game estimates; design §3.4: most big sites 30-80 years, some small ones 10-20).
for (const res of SITE_RES) {
  const list = sites.filter((s) => s.resource === res);
  const maxOut = Math.max(...list.map((s) => s.output));
  for (const s of list) {
    const key = `${res}:${s.country}:${s.province}:${s.name}`;
    const size = Math.sqrt(s.output / maxOut); // 0..1
    s.startLevel = Math.max(1, Math.min(5, 1 + Math.round(4 * size)));
    s.quality = round(Math.max(0.6, Math.min(1.4, 0.75 + 0.35 * hash01(key + 'q') + 0.3 * size)), 2);
    const base = STOCK[res].life;
    if (base != null) {
      // Life factor 0.3..1.6; the smallest third of sites in a country lean shorter so a few run dry in play.
      const countrySites = list.filter((x) => x.country === s.country).sort((a, b) => a.output - b.output);
      const small = countrySites.length >= 3 && countrySites.indexOf(s) < countrySites.length / 3;
      const f = (small ? 0.3 : 0.6) + (small ? 0.6 : 1.0) * hash01(key + 'l');
      s.lifeYears = Math.round(base * f);
      s.reserve = sig(s.output * STOCK[res].perYear * s.lifeYears);
    }
    s.output = sig(s.output);
  }
}

// ---------------------------------------------------------------- hidden sites (~300)
// Rule: hidden sites lie in provinces that already have a discovered site of the same resource, or in the
// other provinces of a named resources.json province group; picked with chance ~ the country's world share
// (sqrt), never for farmland. Their size is a fraction of the country's median discovered site.
const HIDDEN_TOTAL = 300;
const hidden: Site[] = [];
{
  const extractive = SITE_RES.filter((r) => r !== 'food');
  const perRes = new Map(extractive.map((r) => [r, sites.filter((s) => s.resource === r).length]));
  const totalDisc = [...perRes.values()].reduce((a, b) => a + b, 0);
  for (const res of extractive) {
    const want = Math.round((HIDDEN_TOTAL * perRes.get(res)!) / totalDisc);
    const def = resDefs.get(res);
    const named: Record<string, Record<string, number>> = def.provinces ?? {};
    const pool: { prov: Prov; iso: string; w: number }[] = [];
    const seen = new Set<number>();
    const countries = [...new Set(sites.filter((s) => s.resource === res).map((s) => s.country))];
    const world = Object.values(def.production as Record<string, number>).reduce((a, b) => a + b, 0);
    for (const iso of countries) {
      const w = Math.sqrt(def.production[iso] / world);
      const ids = new Set(sites.filter((s) => s.resource === res && s.country === iso).map((s) => s.province));
      for (const name of Object.keys(named[iso] ?? {})) for (const p of byOwner.get(iso) ?? []) if (nameMatches(p.name, name)) ids.add(p.id);
      const fresh = [...ids].filter((id) => !seen.has(id));
      // The country weight is shared by its provinces, so countries with many provinces do not get more prospects.
      for (const id of fresh) { seen.add(id); pool.push({ prov: provs[id], iso, w: w / fresh.length }); }
    }
    const wsum = pool.reduce((a, b) => a + b.w, 0);
    for (let k = 0; k < want; k++) {
      let r = hash01(`${res}hidden${k}`) * wsum, i = 0;
      while (i < pool.length - 1 && (r -= pool[i].w) > 0) i++;
      const { prov, iso } = pool[i];
      const disc = sites.filter((s) => s.resource === res && s.country === iso).map((s) => s.reserve ?? 0).sort((a, b) => a - b);
      const median = disc[Math.floor(disc.length / 2)] || 0;
      const key = `${res}:hidden:${k}`;
      const [lon, lat] = pointIn(prov, key);
      const n = hidden.filter((h) => h.resource === res && h.province === prov.id).length + 1;
      hidden.push({
        id: '', resource: res, name: `${prov.name} ${KIND_WORD[res]} prospect${n > 1 ? ` ${n}` : ''}`, named: false,
        lon, lat, province: prov.id, provinceName: prov.name, country: iso,
        reserve: sig(median * (0.2 + 0.8 * hash01(key + 'r'))), reserveEstimated: true, lifeYears: null,
        quality: round(0.6 + 0.6 * hash01(key + 'q'), 2), qualityEstimated: true,
        discovered: false, startLevel: 0, share: 0, output: 0, locationEstimated: true,
      });
    }
  }
}

// ---------------------------------------------------------------- ids, output
const all = [...sites, ...hidden].sort((a, b) =>
  SITE_RES.indexOf(a.resource) - SITE_RES.indexOf(b.resource) || a.country.localeCompare(b.country) || Number(b.discovered) - Number(a.discovered) || b.share - a.share || a.name.localeCompare(b.name));
const counters = new Map<string, number>();
for (const s of all) {
  const k = `${s.resource}-${s.country}`;
  const n = (counters.get(k) ?? 0) + 1;
  counters.set(k, n);
  s.id = `${s.resource}-${s.country.toLowerCase()}-${String(n).padStart(2, '0')}`;
}
const count = (f: (s: Site) => boolean) => all.filter(f).length;
const out = {
  version: 1,
  about: 'Daulat rework item 5a: resource sites (design v0.3 §3). Discovered sites split each country\'s real output in resources.json (shares add to 1 per country and resource), so the start stays neutral. Named sites are real oil/gas fields and mines from Wikidata (CC0) with their coordinates; "area" sites (named "<province> oil area" etc.) mark provinces with known production but no named site in the source and sit at a seeded point inside that province (location estimated). Reserves = site output x an estimated reserve life (all estimated); quality and start level are game estimates. Hidden sites are prospects for surveys, placed by a documented rule. Method: data-notes.md §11. Built by scripts/build-sites.ts.',
  built: new Date().toISOString().slice(0, 10),
  sources: ['Wikidata (CC0 1.0): oil/gas fields and mines with coordinates (snapshot in data/site-sources/)', 'data/resources.json (national output, named province shares)', 'public/data/provinces.topo.json (Natural Earth based provinces, point-in-polygon)'],
  units: Object.fromEntries(SITE_RES.map((r) => [r, { output: resDefs.get(r).unit, reserve: STOCK[r].unit, icon: ICON[r] }])),
  rules: {
    shareSum: 'share adds to 1 per country and resource over discovered sites; output = share x national output (resource unit)',
    reserve: 'reserve = output x (oil: 365 days) x lifeYears; lifeYears = typical reserve life (oil 45, gas 50, coal 70, iron 55, minerals 35) x 0.6-1.6, smallest third of a country\'s sites 0.3-0.9; food has no reserve',
    startLevel: '1 + round(4 x sqrt(site output / biggest site output of that resource)), 1-5; hidden sites 0',
    quality: '0.75 + 0.35 x seeded hash + 0.3 x size, limited to 0.6-1.4 (estimated)',
    hidden: 'about 300, in provinces that already have a discovered site of that resource or lie in a named province group of resources.json; a country is chosen with weight sqrt(its world share), then one of its provinces evenly; reserve 0.2-1.0 x the country\'s median discovered reserve',
  },
  counts: {
    discovered: count((s) => s.discovered), hidden: count((s) => !s.discovered), named: count((s) => s.named),
    byResource: Object.fromEntries(SITE_RES.map((r) => [r, { discovered: count((s) => s.resource === r && s.discovered), hidden: count((s) => s.resource === r && !s.discovered), named: count((s) => s.resource === r && s.named) }])),
    droppedFromSource: dropped,
  },
  sites: all.map((s) => ({ ...s, share: s.share, output: s.output })),
};
writeFileSync(OUT, JSON.stringify(out, null, 0).replace(/\{"id":/g, '\n{"id":') + '\n');
console.log(`sites.json: ${out.counts.discovered} discovered (${out.counts.named} named), ${out.counts.hidden} hidden`);
console.log(JSON.stringify(out.counts.byResource), JSON.stringify(dropped));
