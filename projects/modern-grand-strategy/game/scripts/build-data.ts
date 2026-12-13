// Daulat data pipeline.
//
// Downloads raw public data, processes it and writes the small files the game loads:
//   public/data/provinces.topo.json  province shapes (TopoJSON, shared borders) + province figures
//                                    (population, GDP, urban share, coast, infrastructure)
//   public/data/countries.json       countries: names, colours, economy numbers, tax rates,
//                                    leaders, blocs, wars at the start
//   public/data/meta.json            sources, licences, counts, build date
//
// Usage:  npm run data            (uses cached downloads in scripts/.cache)
//         npm run data -- --refresh   (downloads everything again)
// Needs curl and unzip. The first run downloads ~0.7 GB of grids (GHSL population, Kummu GDP)
// and takes ~10 minutes; the grid results are cached in scripts/.cache (never committed).
// Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1 so Node's fetch uses it.

import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, rename, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as topojsonClient from 'topojson-client';
import type { Topology, GeometryCollection, MultiPolygon } from 'topojson-specification';
import polylabel from 'polylabel';
// mapshaper ships CommonJS without types.
// @ts-expect-error no type declarations
import mapshaper from 'mapshaper';
import { lineLengthKm, multiPolygonAreaKm2, pointInRings, type Polygon, type Ring } from './lib/geo';
import { readBand, unitStatsFromGrids, type UnitRasterStats } from './lib/raster';
import { CoastIndex, coastKmPerUnit, coastLines } from './lib/coast';
import { oecdRates, parseCsv, parseWikiTaxTable, parseWikiVatTables, type RatePoint } from './lib/taxes';
import { groupEntity, mergeLight, targetProvinceCount, type Adjacency, type Unit } from './lib/merge';
import { PROTECTED_ENTITIES, PROTECTED_NAMES } from './build-fair-split';
import { project } from '../src/map/projection';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, 'scripts', '.cache');
const REFRESH = process.argv.includes('--refresh');
/**
 * Rework item 4a/4b: the fairer province set (split very large units, merge very light ones; design
 * v0.3 §8) from scripts/.cache/admin1_fair.geojson (made by build-fair-split.ts) is the live set since
 * item 4b and goes to public/data/. `--legacy` builds the old Natural Earth admin-1 set into data/legacy/
 * (for comparison only; the game no longer reads it). `--fair` is accepted and means the default.
 */
const FAIR = !process.argv.includes('--legacy');
const OUT = FAIR ? path.join(ROOT, 'public', 'data') : path.join(ROOT, 'data', 'legacy');

/** Simplification: percentage of points kept by mapshaper (Visvalingam, weighted). */
const SIMPLIFY_PERCENT = 12;
/** Fair set (item 4c): a fixed simplification interval (metres) instead of 12% of all points, so that
 *  extra points in the cut lines do not change how every other province is simplified (3,279 m is what
 *  12% gave on the 4b set: 128,234 vs 128,235 points). */
const SIMPLIFY_INTERVAL_M = 3279;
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
  coastline: NE_BASE + 'ne_10m_coastline.geojson',
  // GHSL GHS-POP R2023A, epoch 2025, 30 arc-seconds, WGS84 (EU JRC, CC BY 4.0).
  ghslZip:
    'https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_POP_GLOBE_R2023A/GHS_POP_E2025_GLOBE_R2023A_4326_30ss/V1-0/GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.zip',
  ghslTif: 'GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.tif',
  // Kummu, Kosonen & Masoumzadeh Sayyar, gridded GDP per capita (PPP) 1990-2024, Zenodo v4 (CC BY 4.0).
  kummuGdppc: 'https://zenodo.org/records/18429133/files/rast_adm2_gdp_perCapita_1990_2024.tif?download=1',
  kummuMeta: 'https://zenodo.org/records/18429133/files/adm1_metaData.csv?download=1',
  // OECD Corporate Tax Statistics and Tax Database (CC BY 4.0).
  oecdCit: 'https://sdmx.oecd.org/public/rest/data/OECD.CTP.TPS,DSD_TAX_CIT@DF_CIT,/all?startPeriod=2022&endPeriod=2025&format=csvfilewithlabels',
  oecdPit: 'https://sdmx.oecd.org/public/rest/data/OECD.CTP.TPS,DSD_TAX_PIT@DF_PIT_TOP_EARN_THRESH,/all?startPeriod=2022&endPeriod=2025&format=csvfilewithlabels',
  // IMF Fossil Fuel Subsidies Data: 2023 Update (Black et al.), via the IMF Climate Change Indicators Dashboard.
  // Brent crude spot price (U.S. Energy Information Administration, public domain), via FRED.
  brent: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DCOILBRENTEU&cosd=2024-01-01&coed=2024-12-31',
  imfSubsidies:
    "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Indicator%2015%20Fossil%20Fuel%20Subsidies/FeatureServer/0/query?where=Unit%3D%27Percent%20of%20GDP%27%20AND%20CTS_Code%20IN%20(%27ECGFTE%27,%27ECGFTEP%27)&outFields=ISO3,CTS_Code,F2021,F2022,F2023,F2024&returnGeometry=false&resultRecordCount=2000&f=json",
  worldBankCountries: 'https://api.worldbank.org/v2/country?format=json&per_page=400',
};
/** Kummu raster band for this year (bands are 1990…2024). */
const KUMMU_YEAR = 2024;
/** Wikipedia revisions as they stood on the game's start date (facts known on 1 January 2025). */
const WIKI_AS_OF = '2025-01-01T00:00:00Z';
/**
 * The "Value-added tax" article is read as of 20 January 2025: edits on 8 January 2025 corrected a
 * dozen out-of-date standard rates (with citations) for rates already in force on 1 January 2025
 * (e.g. India 18%, Angola 14%, Sri Lanka 18%, Venezuela 16%).
 */
const WIKI_VAT_AS_OF = '2025-01-20T00:00:00Z';
const WIKI_TAX_PAGES = { list: 'List_of_countries_by_tax_rates', vat: 'Value-added_tax' };
/** OECD tax rates: latest year up to this one (rates in force in 2025, the game's first year). */
const TAX_MAX_YEAR = 2025;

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
  // Stage 2 additions.
  healthSpendPctGdp: 'SH.XPD.GHED.GD.ZS', // domestic general government health spending
  educationSpendPctGdp: 'SE.XPD.TOTL.GD.ZS', // government spending on education
  rndSpendPctGdp: 'GB.XPD.RSDV.GD.ZS', // research and development (all sectors)
  taxIncomePctRevenue: 'GC.TAX.YPKG.RV.ZS', // taxes on income, profits and capital gains
  taxGoodsPctRevenue: 'GC.TAX.GSRV.RV.ZS', // taxes on goods and services
  taxTradePctRevenue: 'GC.TAX.INTT.RV.ZS', // taxes on international trade
  socialContribPctRevenue: 'GC.REV.SOCL.ZS', // social contributions
  otherTaxPctRevenue: 'GC.TAX.OTHR.RV.ZS',
  resourceRentsPctGdp: 'NY.GDP.TOTL.RT.ZS',
  oilRentsPctGdp: 'NY.GDP.PETR.RT.ZS',
  gasRentsPctGdp: 'NY.GDP.NGAS.RT.ZS',
  gini: 'SI.POV.GINI',
  povertyPct: 'SI.POV.DDAY', // share of people below $3.00 a day (2021 PPP)
  lifeExpectancy: 'SP.DYN.LE00.IN',
  urbanPct: 'SP.URB.TOTL.IN.ZS',
  exportsPctGdp: 'NE.EXP.GNFS.ZS',
  importsPctGdp: 'NE.IMP.GNFS.ZS',
  popGrowthPct: 'SP.POP.GROW',
  age65PlusPct: 'SP.POP.65UP.TO.ZS',
  age0to14Pct: 'SP.POP.0014.TO.ZS',
  interestPctRevenue: 'GC.XPN.INTP.RV.ZS', // interest payments, % of revenue
  agricultureEmploymentPct: 'SL.AGR.EMPL.ZS', // employment in agriculture, % of employment (ILO modelled)
};
/** Worldwide Governance Indicators (World Bank API source 3), estimate on a -2.5…+2.5 scale. */
const WGI_INDICATORS: Record<string, string> = {
  govEffectiveness: 'GOV_WGI_GE.EST',
  controlOfCorruption: 'GOV_WGI_CC.EST',
  politicalStability: 'GOV_WGI_PV.EST',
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
  await mkdir(path.dirname(target), { recursive: true });
  console.log(`  downloading ${url}`);
  const hasCurl = spawnSync('curl', ['--version'], { stdio: 'ignore' }).status === 0;
  const tmp = target + '.part';
  let lastErr: unknown;
  // The World Bank API sometimes answers with a 502 error page; retry with growing pauses.
  for (let attempt = 1; attempt <= 7; attempt++) {
    try {
      if (hasCurl) {
        // Wikipedia asks API clients to name themselves; the World Bank API stalls on unknown agents.
        const agent = url.includes('wikipedia.org') ? ['-A', 'game-data-pipeline/1.0 (data build script)'] : [];
        const r = spawnSync('curl', ['-sS', '-f', '-L', '--retry', '2', '-m', '600', ...agent, '-o', tmp, url], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`curl failed (${r.status}): ${r.stderr.trim()}`);
      } else {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
        await writeFile(tmp, Buffer.from(await res.arrayBuffer()));
      }
      if (file.endsWith('.json')) JSON.parse(await readFile(tmp, 'utf8')); // throws on an HTML error page
      await rename(tmp, target);
      return target;
    } catch (err) {
      lastErr = err;
      console.warn(`  attempt ${attempt} failed: ${String(err).slice(0, 200)}`);
      await new Promise((r) => setTimeout(r, 3000 * 2 ** (attempt - 1)));
    }
  }
  throw lastErr;
}

/** Wikipedia page wikitext as it stood at `asOf` (MediaWiki API). */
async function wikiRevision(title: string, asOf: string): Promise<{ revid: number; timestamp: string; text: string; url: string }> {
  const url =
    'https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvlimit=1&rvdir=older&rvprop=ids%7Ctimestamp%7Ccontent&rvslots=main&format=json&formatversion=2' +
    `&titles=${encodeURIComponent(title)}&rvstart=${encodeURIComponent(asOf)}`;
  const file = await download(url, `wiki_${title}_${asOf.slice(0, 10)}.json`);
  const page = (await readJson<any>(file)).query.pages[0];
  const rev = page.revisions[0];
  return { revid: rev.revid, timestamp: rev.timestamp, text: rev.slots.main.content, url: `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(title)}&oldid=${rev.revid}` };
}

interface Point {
  value: number;
  year: number;
  source: 'World Bank' | 'IMF';
}

/**
 * World Bank bulk downloads (CSV inside a zip): all World Development Indicators, and the Worldwide
 * Governance Indicators. Used instead of the per-indicator API, which often answers with 502 errors.
 */
const WB_BULK = {
  wdi: { url: 'https://databankfiles.worldbank.org/public/ddpext_download/WDI_CSV.zip', file: 'wdi/WDI_CSV.zip', csv: 'WDICSV.csv' },
  wgi: { url: 'https://databankfiles.worldbank.org/public/ddpext_download/WGI_CSV.zip', file: 'wdi/WGI_CSV.zip', csv: 'WGICSV.csv' },
};

/** Latest non-null value (2015–2024) per ISO3 code for each requested indicator code. */
async function worldBankBulk(which: keyof typeof WB_BULK, codes: string[]): Promise<Map<string, Map<string, Point>>> {
  const b = WB_BULK[which];
  const zip = await download(b.url, b.file);
  const r = spawnSync('unzip', ['-p', zip, b.csv], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`unzip ${b.csv} failed: ${r.stderr}`);
  const lines = r.stdout.replace(/^\uFEFF/, '').split('\n');
  const header = Object.keys(parseCsv(lines[0] + '\n' + lines[1] + '\n')[0]);
  const wanted = new Set(codes);
  const out = new Map<string, Map<string, Point>>(codes.map((c) => [c, new Map()]));
  for (let k = 1; k < lines.length; k++) {
    const line = lines[k];
    // Cheap filter before parsing: the indicator code is the 4th column.
    let hit = false;
    for (const c of wanted) if (line.includes(`"${c}"`) || line.includes(`,${c},`)) hit = true;
    if (!hit) continue;
    const row = parseCsv(lines[0] + '\n' + line + '\n')[0];
    const code = row['Indicator Code'];
    if (!wanted.has(code)) continue;
    let best: Point | undefined;
    for (const h of header) {
      const year = Number(h);
      if (!Number.isInteger(year) || year < MIN_DATA_YEAR || year > MAX_DATA_YEAR || row[h] === '' || row[h] === undefined) continue;
      if (!best || year > best.year) best = { value: Number(row[h]), year, source: 'World Bank' };
    }
    if (best) out.get(code)!.set(row['Country Code'], best);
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
// Grid statistics (slow: ~10 minutes, cached)

/** GHSL + Kummu statistics per admin-1 unit, cached by unit list and settings. */
async function gridStatsForUnits(adm1Codes: string[], unitPolys: Polygon[][]): Promise<UnitRasterStats> {
  // Fair set: cut parts change shape without changing codes (item 4c), so their outlines are part of the key.
  const partShapes = FAIR ? `_${hash(JSON.stringify(adm1Codes.map((c, i) => (c.includes('~') ? unitPolys[i] : 0))))}` : '';
  const key = `${SIMPLIFY_PERCENT}_${adm1Codes.length}_${hash(adm1Codes.join(','))}_${KUMMU_YEAR}${partShapes}`;
  const cacheFile = path.join(CACHE, `grid_stats_${key}.json`);
  if (!REFRESH && existsSync(cacheFile)) return readJson<UnitRasterStats>(cacheFile);

  const zip = await download(SOURCES.ghslZip, 'ghsl/GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.zip');
  const tif = path.join(CACHE, 'ghsl', SOURCES.ghslTif);
  if (REFRESH || !existsSync(tif)) {
    const r = spawnSync('unzip', ['-o', '-j', zip, SOURCES.ghslTif, '-d', path.dirname(tif)], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`unzip failed: ${r.stderr}`);
  }
  const kummuTif = await download(SOURCES.kummuGdppc, 'kummu/rast_adm2_gdp_perCapita_1990_2024.tif');
  const band = KUMMU_YEAR - 1990;
  const gdppc = await readBand(kummuTif, band);
  const stats = await unitStatsFromGrids(tif, unitPolys, gdppc, (s) => console.log(s));
  const t = stats.totals;
  console.log(
    `  grid population ${(t.gridPop / 1e9).toFixed(3)} bn; inside shapes ${((t.assignedPop - t.nearestPop) / t.gridPop * 100).toFixed(2)}%,` +
      ` nearest-shape ${(t.nearestPop / t.gridPop * 100).toFixed(2)}%, unassigned ${(t.unassignedPop / t.gridPop * 100).toFixed(3)}%; ${t.urbanClusters} urban clusters`,
  );
  await writeFile(cacheFile, JSON.stringify(stats));
  return stats;
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  await mkdir(OUT, { recursive: true });

  const rules = await readJson(path.join(ROOT, 'data', 'world-rules.json'));
  const leadersFile = await readJson(path.join(ROOT, 'data', 'leaders.json'));
  const blocsFile = await readJson(path.join(ROOT, 'data', 'blocs.json'));

  console.log('1/9 Downloading Natural Earth…');
  const admin1File = FAIR ? path.join(CACHE, 'admin1_fair.geojson') : await download(SOURCES.admin1, 'ne_10m_admin_1_states_provinces.geojson');
  if (FAIR && !existsSync(admin1File)) throw new Error('Run `npx tsx scripts/build-fair-split.ts` first.');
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

  console.log('2/9 Downloading economy data (World Bank, WGI, IMF, OECD, Wikipedia)…');
  const wb: Record<string, Map<string, Point>> = {};
  const wdi = await worldBankBulk('wdi', Object.values(WB_INDICATORS));
  for (const [field, code] of Object.entries(WB_INDICATORS)) wb[field] = wdi.get(code)!;
  const wgi = await worldBankBulk('wgi', Object.values(WGI_INDICATORS));
  for (const [field, code] of Object.entries(WGI_INDICATORS)) wb[field] = wgi.get(code)!;
  for (const [field, m] of Object.entries(wb)) if (m.size < 50) throw new Error(`World Bank ${field}: only ${m.size} countries`);
  const imf: Record<string, Map<string, Point>> = {};
  for (const [field, { code, scale }] of Object.entries(IMF_INDICATORS)) {
    try {
      imf[field] = await imfIndicator(code, scale);
    } catch (err) {
      console.warn(`  IMF ${code} unavailable: ${String(err)}`);
      imf[field] = new Map();
    }
  }
  // Population growth gap fill from IMF population (e.g. Taiwan): growth of the latest year.
  imf.popGrowthPct = new Map();
  {
    const lp = await readJson<any>(await download('https://www.imf.org/external/datamapper/api/v1/LP', 'imf_LP.json'));
    for (const [iso, series] of Object.entries<Record<string, number | null>>(lp?.values?.LP ?? {})) {
      for (let y = MAX_DATA_YEAR; y > MIN_DATA_YEAR; y--) {
        const a = series[String(y)];
        const b = series[String(y - 1)];
        if (a && b) {
          imf.popGrowthPct.set(iso, { value: (a / b - 1) * 100, year: y, source: 'IMF' });
          break;
        }
      }
    }
  }
  const wbCode = (id: string) => rules.worldBankCodes[id] ?? id;
  // World Bank income groups (July 2024 classification is what the API served on the start date;
  // the API now serves the newest one, so the date is recorded in meta).
  const wbCountries = (await readJson<any[]>(await download(SOURCES.worldBankCountries, 'wb_countries.json')))[1] as any[];
  const incomeGroup = new Map<string, string>(
    wbCountries.filter((c) => c.incomeLevel?.id && c.incomeLevel.id !== 'NA').map((c) => [c.id as string, c.incomeLevel.value as string]),
  );

  // Tax rates.
  const oecdCit = oecdRates(
    await readFile(await download(SOURCES.oecdCit, 'oecd_cit.csv'), 'utf8'),
    (r) => r.MEASURE === 'CIT_C' && r.TARGETING === 'ST',
    TAX_MAX_YEAR,
  );
  // A 0% top income-tax rate in the OECD file is a placeholder for a year not yet filled in (no
  // OECD country has a 0% top rate), so those rows are skipped and the year before is used.
  const oecdPit = oecdRates(
    await readFile(await download(SOURCES.oecdPit, 'oecd_pit.csv'), 'utf8'),
    (r) => r.MEASURE === 'TS_PIT' && Number(r.OBS_VALUE) > 0,
    TAX_MAX_YEAR,
  );
  const wikiList = await wikiRevision(WIKI_TAX_PAGES.list, WIKI_AS_OF);
  const wikiVat = await wikiRevision(WIKI_TAX_PAGES.vat, WIKI_VAT_AS_OF);
  const wikiTaxRows = parseWikiTaxTable(wikiList.text);
  const wikiVatRows = parseWikiVatTables(wikiVat.text);
  const taxOverrides = await readJson(path.join(ROOT, 'data', 'tax-overrides.json'));

  // Fossil fuel subsidies (explicit, % of GDP) from the IMF 2023 update.
  const subsidyJson = await readJson<any>(await download(SOURCES.imfSubsidies, 'imf_fossil_fuel_subsidies_2023.json'));
  const subsidies = new Map<string, { total?: Record<string, number | null>; petroleum?: Record<string, number | null> }>();
  for (const f of subsidyJson.features ?? []) {
    const a = f.attributes;
    const entry = subsidies.get(a.ISO3) ?? {};
    const years = { 2021: a.F2021, 2022: a.F2022, 2023: a.F2023, 2024: a.F2024 };
    if (a.CTS_Code === 'ECGFTE') entry.total = years;
    if (a.CTS_Code === 'ECGFTEP') entry.petroleum = years;
    subsidies.set(a.ISO3, entry);
  }
  if (subsidies.size < 150) throw new Error(`IMF subsidies: only ${subsidies.size} countries`);

  console.log(`3/9 Simplifying admin-1 shapes with mapshaper (${SIMPLIFY_PERCENT}% of points)…`);
  const topoPath = path.join(CACHE, FAIR ? `admin1_fair_simplified_i${SIMPLIFY_INTERVAL_M}.topo.json` : `admin1_simplified_${SIMPLIFY_PERCENT}.topo.json`);
  if (REFRESH || !existsSync(topoPath)) {
    const excludeExpr = Object.keys(excluded)
      .map((c) => `adm0_a3 != '${c}'`)
      .join(' && ');
    await mapshaper.runCommands(
      [
        `-i "${admin1File}" name=units`,
        `-filter "${excludeExpr}"`,
        `-filter-fields adm1_code,name,name_en,type_en,region,adm0_a3,iso_3166_2,latitude,longitude${FAIR ? ',split_of' : ''}`,
        // Fair set: clean the cut parts first (removes slivers along the cut lines), or simplification
        // cannot repair the crossings and keeps nearly every point.
        ...(FAIR ? ['-clean'] : []),
        FAIR ? `-simplify interval=${SIMPLIFY_INTERVAL_M} weighted keep-shapes` : `-simplify ${SIMPLIFY_PERCENT}% weighted keep-shapes`,
        `-clean`,
        `-o "${topoPath}" format=topojson no-quantization`,
      ].join(' '),
    );
  }
  const topo = await readJson<Topology>(topoPath);
  const unitsObj = topo.objects.units as GeometryCollection<any>;
  const geoms = unitsObj.geometries.filter((g) => g.type === 'Polygon' || g.type === 'MultiPolygon');
  console.log(`  ${geoms.length} admin-1 units, ${topo.arcs.length} arcs`);

  console.log('4/9 Building units and neighbours…');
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
  const capitalUnits = new Set<number>();
  for (const pl of places) {
    const [x, y] = pl.geometry.coordinates;
    const pop = pl.properties.pop_max ?? 0;
    for (let i = 0; i < units.length; i++) {
      const b = unitBBox[i];
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (!unitPolys[i].some((poly) => pointInRings(x, y, poly as Ring[]))) continue;
      if (pl.properties.adm0cap === 1) capitalUnits.add(i);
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

  console.log('4b/9 Coast: outer borders that lie on the Natural Earth coastline…');
  const exteriorArcs: number[][] = units.map(() => []);
  for (const [a, owners] of arcOwners) if (owners.length === 1) exteriorArcs[owners[0]].push(a);
  const coastIndex = new CoastIndex(coastLines(await readJson(await download(SOURCES.coastline, 'ne_10m_coastline.geojson'))));
  const unitCoastKm = coastKmPerUnit(exteriorArcs, topo.arcs as number[][][], coastIndex);

  console.log('4c/9 Grid statistics per unit (GHSL population 2025, Kummu GDP per person, urban clusters)…');
  const unitGrid = await gridStatsForUnits(geoms.map((g) => g.properties.adm1_code), unitPolys);

  console.log('5/9 Merging units into provinces…');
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
    /** Fair set: the admin-1 unit this province is a part of (official figures are shared out by grid population). */
    splitOf?: string;
  }
  const provinces: Prov[] = [];
  const lightMerges: { entity: string; into: string; from: string; result: string }[] = [];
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
    let groups = groupEntity(units, ids, adjacency, target, rules.regionRenames[entity] ?? {});
    if (FAIR && !PROTECTED_ENTITIES.has(entity) && groups.length > 1) {
      const isProtected = (u: number) =>
        capitalUnits.has(u) || overrides.has(geoms[u].properties.adm1_code) || PROTECTED_NAMES.has(`${entity}|${units[u].name}`) || !!geoms[u].properties.split_of;
      const r = mergeLight(units, groups, adjacency, unitGrid.pop, isProtected);
      groups = r.groups;
      for (const m of r.merges) lightMerges.push({ entity, ...m });
    }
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
      const splitOf = g.units.length === 1 ? (geoms[g.units[0]].properties.split_of as string | undefined) : undefined;
      provinces.push({ units: g.units, name: g.name, region: g.region, entity, owner, controller, areaKm2: g.areaKm2, note, splitOf });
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
  if (FAIR) {
    console.log(`  fair set: ${lightMerges.length} light merges`);
    await writeFile(
      path.join(ROOT, 'data', 'fair', 'merge-log.json'),
      JSON.stringify({ _about: 'Rework item 4a: very light provinces (weight < 1.2) joined to a land neighbour (scripts/lib/merge.ts mergeLight).', merges: lightMerges }, null, 1),
    );
  }

  console.log('6/9 Building province topology…');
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
    if (p.splitOf) props.splitOf = p.splitOf;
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

  console.log('7/9 Building country table…');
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

  // ----- Tax rates: match Wikipedia table names to game countries -----
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/^the /, '')
      .replace(/[^a-z]/g, '');
  const nameToId = new Map<string, string>();
  for (const [ent, gid] of homeIds) {
    const a = admin0ByNe.get(ent) ?? {};
    for (const n of [rules.names[gid], rules.shortNames[gid], a.NAME, a.NAME_EN, a.NAME_LONG, a.ADMIN, a.FORMAL_EN, a.NAME_SORT, a.NAME_ALT, a.BRK_NAME, a.GEOUNIT])
      if (typeof n === 'string' && n) nameToId.set(norm(n), gid);
  }
  for (const [alias, gid] of Object.entries<string>(taxOverrides.nameAliases ?? {})) nameToId.set(norm(alias), gid);
  const wikiListById = new Map<string, (typeof wikiTaxRows)[number]>();
  for (const r of wikiTaxRows) {
    const gid = nameToId.get(norm(r.name));
    if (gid && !wikiListById.has(gid)) wikiListById.set(gid, r);
  }
  const wikiVatById = new Map<string, { rate: number | null; vatFree: boolean; raw: string }>();
  for (const [n, v] of wikiVatRows) {
    const gid = nameToId.get(norm(n));
    if (gid && !wikiVatById.has(gid)) wikiVatById.set(gid, v);
  }
  const wikiListSource = `Wikipedia, "List of countries by tax rates" (revision of ${wikiList.timestamp.slice(0, 10)})`;
  const wikiVatSource = `Wikipedia, "Value-added tax" (revision of ${wikiVat.timestamp.slice(0, 10)})`;
  type TaxEntry = { rate: number | null; year: number | null; source: string | null; url: string | null; quality: 'official' | 'secondary' | 'estimated'; estimated: boolean; note?: string };
  const okRate = (v: number | null | undefined, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
  const fromOecd = (p: RatePoint | undefined, what: string, url: string): TaxEntry | null =>
    p ? { rate: round(p.rate, 2), year: p.year, source: `OECD ${what}`, url, quality: 'official', estimated: false } : null;
  const droppedTaxNotes = new Map<string, string>();
  /** Sourced rates only (estimates are filled in after all countries are known). */
  const sourcedTaxRates = (id: string): Record<'vat' | 'incomeTop' | 'corporate', TaxEntry | null> => {
    const w = wikiListById.get(id);
    const v = wikiVatById.get(id);
    const corporate =
      fromOecd(oecdCit.get(id), 'Corporate Tax Statistics (combined statutory corporate income tax rate)', 'https://www.oecd.org/en/data/datasets/corporate-tax-statistics-database.html') ??
      (w && okRate(w.corporate, 60) ? { rate: w.corporate, year: 2024, source: wikiListSource, url: wikiList.url, quality: 'secondary' as const, estimated: false } : null);
    const incomeTop =
      fromOecd(oecdPit.get(id), 'Tax Database (top statutory personal income tax rate, central + sub-central)', 'https://www.oecd.org/en/data/datasets/oecd-tax-database.html') ??
      (w && okRate(w.incomeTop, 70) ? { rate: w.incomeTop, year: 2024, source: wikiListSource, url: wikiList.url, quality: 'secondary' as const, estimated: false } : null);
    let vat: TaxEntry | null = null;
    if (v && okRate(v.rate, 40) && !v.vatFree) {
      vat = { rate: v.rate, year: 2024, source: wikiVatSource, url: wikiVat.url, quality: 'secondary', estimated: false };
      if (w && okRate(w.vat, 40) && Math.abs(w.vat - v.rate) > 0.5) vat.note = `Wikipedia tables differ: "Value-added tax" says ${v.rate}%, "List of countries by tax rates" says ${w.vat}%.`;
    } else if (w && okRate(w.vat, 40)) {
      vat = { rate: w.vat, year: 2024, source: wikiListSource, url: wikiList.url, quality: 'secondary', estimated: false };
      if (v?.vatFree && w.vat > 0) vat.note = 'Listed as VAT-free in "Value-added tax"; this is the sales/consumption tax rate from the tax-rates list.';
    } else if (v?.vatFree) {
      vat = { rate: 0, year: 2024, source: wikiVatSource, url: wikiVat.url, quality: 'secondary', estimated: false, note: 'Listed as a VAT-free country.' };
    }
    const out = { vat, incomeTop, corporate };
    // Hand-checked corrections (each with its own source) from data/tax-overrides.json.
    // drop=true discards a sourced value that is wrong (the gap is then filled with an estimate).
    for (const [k, o] of Object.entries<any>(taxOverrides.overrides?.[id] ?? {})) {
      if (k.startsWith('_')) continue;
      if (o.drop) {
        (out as any)[k] = null;
        droppedTaxNotes.set(`${id}.${k}`, o.note);
        continue;
      }
      (out as any)[k] = { rate: o.rate, year: o.year ?? 2025, source: o.source, url: o.url ?? null, quality: o.estimated ? 'estimated' : 'secondary', estimated: !!o.estimated, note: o.note };
    }
    return out;
  };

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
    const fields = new Set([...Object.keys(WB_INDICATORS), ...Object.keys(WGI_INDICATORS), ...Object.keys(IMF_INDICATORS), 'popGrowthPct']);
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
    for (const field of fields) {
      if (economy[field] !== null || nullReasons[field]) continue;
      const isWgi = field in WGI_INDICATORS;
      nullReasons[field] =
        wbCode(id) === 'TWN' && !isWgi
          ? 'The World Bank does not publish figures for Taiwan; no other open source used.'
          : `Not reported for ${MIN_DATA_YEAR}–${MAX_DATA_YEAR} by the ${isWgi ? 'Worldwide Governance Indicators' : 'World Bank' + (field in IMF_INDICATORS ? ' or IMF' : '')}.`;
    }
    const taxRates = sourcedTaxRates(id);
    const sub = subsidies.get(wbCode(id)) ?? subsidies.get(id);
    const fuelSubsidy =
      sub?.total && sub.total[2024] !== null && sub.total[2024] !== undefined
        ? {
            explicitPctGdp: round(sub.total[2024]!, 2),
            petroleumPctGdp: sub.petroleum?.[2024] != null ? round(sub.petroleum[2024]!, 2) : null,
            explicitPctGdp2022: sub.total[2022] != null ? round(sub.total[2022]!, 2) : null,
            year: 2024,
            source: 'IMF Fossil Fuel Subsidies Data: 2023 Update (2024 value is an IMF projection)',
            estimated: false,
          }
        : {
            explicitPctGdp: null,
            petroleumPctGdp: null,
            explicitPctGdp2022: null,
            year: null,
            source: null,
            estimated: false,
            reason: 'Not covered by the IMF fossil fuel subsidies dataset (2023 update).',
          };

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
      incomeGroup: incomeGroup.get(wbCode(id)) ?? null,
      taxRates,
      fuelSubsidy,
    };
  });

  console.log('8/9 Tax-rate estimates for gaps, province population/GDP/urban/coast/infrastructure…');
  // Fill missing tax rates with the median of sourced rates in the same World Bank income group.
  const taxCounts: Record<string, Record<string, number>> = {};
  for (const kind of ['vat', 'incomeTop', 'corporate'] as const) {
    const byGroup = new Map<string, number[]>();
    for (const c of countries) {
      const t = c.taxRates[kind];
      if (!t || t.rate === null) continue;
      const g = c.incomeGroup ?? 'all';
      byGroup.set(g, [...(byGroup.get(g) ?? []), t.rate]);
      byGroup.set('all', [...(byGroup.get('all') ?? []), t.rate]);
    }
    const median = (xs: number[]) => {
      const s = [...xs].sort((a, b) => a - b);
      return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
    };
    taxCounts[kind] = { official: 0, secondary: 0, estimated: 0 };
    for (const c of countries) {
      if (!c.taxRates[kind]) {
        const g = c.incomeGroup && (byGroup.get(c.incomeGroup)?.length ?? 0) >= 5 ? c.incomeGroup : 'all';
        c.taxRates[kind] = {
          rate: round(median(byGroup.get(g)!), 1),
          year: null,
          source: null,
          url: null,
          quality: 'estimated',
          estimated: true,
          note:
            (droppedTaxNotes.has(`${c.id}.${kind}`) ? droppedTaxNotes.get(`${c.id}.${kind}`) + ' ' : 'No sourced rate found; ') +
            `median of ${g === 'all' ? 'all countries' : `${g} countries`} with a sourced rate.`,
        };
      }
      taxCounts[kind][c.taxRates[kind]!.quality]++;
    }
  }

  // Kummu metadata: countries with reported sub-national GDP (others are modelled from national data).
  const kummuMeta = parseCsv(await readFile(await download(SOURCES.kummuMeta, 'kummu/adm1_metaData.csv'), 'utf8'));
  const kummuSubnational = new Set(kummuMeta.filter((r) => r.YearRanges && r.YearRanges !== 'NA').map((r) => r.iso3));
  const countryById = new Map(countries.map((c) => [c.id, c]));
  const provGhsl = provinces.map((p) => p.units.reduce((s, u) => s + unitGrid.pop[u], 0));
  const ghslOf = (id: string) => countryById.get(id)!.provinces.reduce((s, i) => s + provGhsl[i], 0);
  // Split a World Bank figure that also covers a breakaway territory (rules.populationSplits).
  for (const [child, parent] of Object.entries<string>(rules.populationSplits ?? {})) {
    if (child.startsWith('_')) continue;
    const c = countryById.get(child)!;
    const pc = countryById.get(parent)!;
    const total = pc.economy.population as number | null;
    if (total === null) continue;
    const share = ghslOf(child) / (ghslOf(child) + ghslOf(parent));
    const childPop = Math.round(total * share);
    c.economy.population = childPop;
    pc.economy.population = total - childPop;
    for (const [x, how] of [
      [c, `Share of the World Bank figure for ${pc.name} (which covers both) by GHSL 2025 grid population.`],
      [pc, `World Bank figure minus ${c.name}'s share (by GHSL 2025 grid population); the World Bank figure covers both.`],
    ] as const) {
      x.dataSources.population = 'World Bank + GHSL';
      x.dataYears.population = pc.dataYears.population!;
      delete x.nullReasons.population;
      (x as any).populationNote = how;
    }
    const mi = missing.indexOf(`${child} population`);
    if (mi >= 0) missing.splice(mi, 1);
  }
  // Countries with no population figure at all (e.g. Western Sahara) use the GHSL grid sum.
  const popOverrides: Record<string, any> = rules.populationOverrides ?? {};
  for (const c of countries) {
    if (c.economy.population !== null) continue;
    const ov = popOverrides[c.id];
    if (ov) {
      c.economy.population = ov.population;
      c.dataYears.population = ov.year;
      c.dataSources.population = ov.source;
      (c as any).populationNote = ov.note;
    } else {
      c.economy.population = Math.round(ghslOf(c.id));
      c.dataYears.population = 2025;
      c.dataSources.population = 'GHSL';
      const extra = rules.populationNotes?.[c.id];
      (c as any).populationNote = `Sum of the GHSL 2025 population grid inside this territory (no World Bank or IMF figure).${extra ? ' ' + extra : ''}`;
    }
    delete c.nullReasons.population;
    const mi = missing.indexOf(`${c.id} population`);
    if (mi >= 0) missing.splice(mi, 1);
  }

  // Official province populations that replace the grid shares for a whole country.
  const officialPop: Record<string, any> = await readJson(path.join(ROOT, 'data', 'province-population.json'));
  const provStats = {
    gdpBasis: { subnational: 0, modelled: 0, population: 0, national: 0, none: 0 },
    populationBasis: { grid: 0, official: 0, area: 0, national: 0 },
    zeroPop: [] as string[],
    coastal: 0,
  };
  for (const c of countries) {
    const ids = c.provinces;
    const target = c.economy.population as number;
    const ghslTotal = ids.reduce((s, i) => s + provGhsl[i], 0);
    // Population: GHSL shares scaled to the national figure. A country whose grid sum is 0 (tiny
    // islands below the grid's resolution) spreads its figure by area.
    // Countries in data/province-population.json use their official figures instead (same scaling).
    const areaTotal = ids.reduce((s, i) => s + provinces[i].areaKm2, 0);
    const official = officialPop[c.id] as { provinces: Record<string, number> } | undefined;
    let popBasis: 'grid' | 'official' | 'area' | 'national' = ids.length === 1 ? 'national' : ghslTotal > 0 ? 'grid' : 'area';
    let pops = ids.map((i) => (ghslTotal > 0 ? (provGhsl[i] / ghslTotal) * target : (provinces[i].areaKm2 / areaTotal) * target));
    if (official) {
      // Fair set: a unit cut into parts shares its official figure by grid population.
      const keyOf = (i: number) => provinces[i].splitOf ?? provinces[i].name;
      const ghslByKey = new Map<string, number>();
      for (const i of ids) ghslByKey.set(keyOf(i), (ghslByKey.get(keyOf(i)) ?? 0) + provGhsl[i]);
      const vals = ids.map((i) => {
        const v = official.provinces[keyOf(i)];
        return typeof v === 'number' && provinces[i].splitOf ? (v * provGhsl[i]) / Math.max(1, ghslByKey.get(keyOf(i))!) : v;
      });
      const bad = ids.filter((_, k) => typeof vals[k] !== 'number').map((i) => provinces[i].name);
      if (bad.length || Object.keys(official.provinces).length !== ghslByKey.size)
        throw new Error(`province-population.json ${c.id}: names do not match the game's provinces (missing: ${bad.join(', ') || 'none'})`);
      const sum = vals.reduce((a, b) => a + b, 0);
      pops = vals.map((v) => (v / sum) * target);
      popBasis = 'official';
    }
    // GDP: Kummu GDP-per-person-weighted population shares, applied to the national GDP.
    const gdpPpp = ids.map((i) => provinces[i].units.reduce((s, u) => s + unitGrid.gdpPpp[u], 0));
    const popG = ids.map((i) => provinces[i].units.reduce((s, u) => s + unitGrid.popWithGdp[u], 0));
    const countryPpp = gdpPpp.reduce((a, b) => a + b, 0) / Math.max(1, popG.reduce((a, b) => a + b, 0));
    // With official populations, GDP = Kummu GDP per person x official population.
    const filled = ids.map((i, k) => {
      const own = popG[k] > 0 ? gdpPpp[k] / popG[k] : countryPpp;
      if (popBasis === 'official') return pops[k] * (own || 1);
      return gdpPpp[k] + Math.max(0, provGhsl[i] - popG[k]) * (own || 1);
    });
    const filledTotal = filled.reduce((a, b) => a + b, 0);
    const gdp = c.economy.gdpUsd as number | null;
    ids.forEach((i, k) => {
      const props = provGeoms[i].properties as Record<string, unknown>;
      const p = provinces[i];
      const est: string[] = ['infrastructure'];
      const reasons: Record<string, string> = {};
      const pop = Math.round(pops[k]);
      props.population = pop;
      props.populationBasis = popBasis;
      provStats.populationBasis[popBasis]++;
      if (popBasis === 'area') est.push('population');
      if (pop === 0) {
        reasons.population =
          'Nobody recorded here on the GHSL 2025 population grid (1 km cells): the place is uninhabited, or has only a few residents, staff or troops.';
        provStats.zeroPop.push(`${c.id}:${p.name}`);
      }
      // GDP basis.
      const iso = (admin0ByNe.get(p.entity)?.ISO_A3 as string) ?? c.id;
      let basis: 'subnational' | 'modelled' | 'population' | 'national';
      if (ids.length === 1) basis = 'national';
      else if (popG[k] > 0.5 * provGhsl[i] && countryPpp > 0) basis = kummuSubnational.has(iso) || kummuSubnational.has(c.id) ? 'subnational' : 'modelled';
      else basis = 'population';
      if (gdp === null) {
        props.gdpUsd = null;
        reasons.gdpUsd = `No national GDP figure for ${c.name} to share out.`;
        provStats.gdpBasis.none++;
      } else {
        const share = filledTotal > 0 ? filled[k] / filledTotal : pops[k] / target;
        props.gdpUsd = Math.round(gdp * share);
        props.gdpBasis = basis;
        if (basis === 'population') est.push('gdpUsd');
        provStats.gdpBasis[basis]++;
      }
      // Urban share (people living in urban clusters).
      const ghsl = provGhsl[i];
      const urban = ghsl > 0 ? p.units.reduce((s, u) => s + unitGrid.urbanPop[u], 0) / ghsl : 0;
      props.urbanShare = round(Math.min(1, urban), 3);
      // Coast.
      const coastKm = p.units.reduce((s, u) => s + unitCoastKm[u], 0);
      props.coastal = coastKm >= 1;
      props.coastKm = Math.round(coastKm);
      if (props.coastal) provStats.coastal++;
      // Infrastructure 1–10 (estimated): GDP per person (PPP where the grid has it) and urban share.
      const ppp = popG[k] > 0 ? gdpPpp[k] / popG[k] : null;
      const nominal = gdp !== null && pop > 0 ? (props.gdpUsd as number) / pop : null;
      const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
      const gdpScore = ppp ? clamp01((Math.log10(ppp) - 3) / 2) : nominal ? clamp01((Math.log10(nominal) - 2.6) / 2.3) : 0;
      props.infrastructure = Math.max(1, Math.min(10, Math.round(1 + 9 * (0.65 * gdpScore + 0.35 * urban))));
      props.estimated = est;
      if (Object.keys(reasons).length) props.nullReasons = reasons;
    });
  }

  // World figures at the start: Brent oil price on the last trading day of 2024.
  const brentRows = parseCsv(await readFile(await download(SOURCES.brent, 'brent_2024.csv'), 'utf8'))
    .map((r) => ({ date: r.observation_date, v: Number(r.DCOILBRENTEU) }))
    .filter((r) => r.date && r.v > 0 && Number.isFinite(r.v));
  const brentLast = brentRows[brentRows.length - 1];
  const avg = (xs: number[]) => round(xs.reduce((a, b) => a + b, 0) / xs.length, 2);
  if (!brentLast || brentLast.date < '2024-12-20') throw new Error('Brent price for late December 2024 missing');
  const world = {
    oilPrice: {
      brentUsdPerBarrel: brentLast.v,
      date: brentLast.date,
      decemberAverage: avg(brentRows.filter((r) => r.date.startsWith('2024-12')).map((r) => r.v)),
      average2024: avg(brentRows.map((r) => r.v)),
      source: 'U.S. Energy Information Administration, Europe Brent spot price FOB (daily), via FRED series DCOILBRENTEU',
      url: 'https://fred.stlouisfed.org/series/DCOILBRENTEU',
      licence: 'Public domain (U.S. government data); credit EIA',
    },
  };

  // Wars going on at the start (data/wars.json): check the sides are real countries.
  const warsFile = await readJson(path.join(ROOT, 'data', 'wars.json'));
  for (const w of warsFile.wars) {
    for (const side of [...w.sideA, ...w.sideB]) if (!countryById.has(side)) throw new Error(`wars.json ${w.id}: unknown country ${side}`);
    if (w.internal && w.sideA.length !== 1) throw new Error(`wars.json ${w.id}: an internal war has one country`);
    for (const pt of w.participants ?? []) {
      if (!countryById.has(pt.country)) throw new Error(`wars.json ${w.id}: unknown participant ${pt.country}`);
      if (!['own_soil', 'civil', 'abroad'].includes(pt.kind)) throw new Error(`wars.json ${w.id}: bad kind ${pt.kind}`);
    }
    for (const z of w.warZones ?? []) {
      const names = new Set(countryById.get(z.country)!.provinces.map((i: number) => provinces[i].name));
      for (const n of z.provinces) if (!names.has(n)) throw new Error(`wars.json ${w.id}: ${z.country} has no province "${n}"`);
    }
  }

  // Write outputs.
  await writeFile(path.join(OUT, 'provinces.topo.json'), JSON.stringify(quantized));
  await writeFile(
    path.join(OUT, 'countries.json'),
    JSON.stringify({ as_of: '2025-01-01', world, countries, blocs: blocs.map((b) => ({ ...b })), wars: warsFile.wars }),
  );
  const named = countries.filter((c) => c.leader.name).length;
  const meta = {
    builtAt: new Date().toISOString(),
    startDate: '2025-01-01',
    counts: { countries: countries.length, provinces: provinces.length, admin1Units: units.length, leadersNamed: named, leadersUnnamed: countries.length - named },
    settings: { simplifyPercent: SIMPLIFY_PERCENT, provinceK: PROVINCE_K, dataYears: `${MIN_DATA_YEAR}-${MAX_DATA_YEAR} (latest available)` },
    missing,
    provinceData: {
      population:
        "GHSL GHS-POP 2025 grid summed inside each province, scaled so each country adds up to its national figure (World Bank 2024 for most). populationBasis: 'grid' = GHSL shares; 'official' = official province figures from data/province-population.json, scaled the same way; 'area' = tiny islands below the grid's resolution, spread by area (estimated); 'national' = the country is a single province.",
      populationOfficial: Object.fromEntries(
        Object.entries(officialPop)
          .filter(([k]) => !k.startsWith('_'))
          .map(([k, v]: [string, any]) => [k, { date: v.date, source: v.source, url: v.url, licence: v.licence, why: v.why }]),
      ),
      gdpUsd: "Province share of national GDP from Kummu et al. GDP per person (PPP, 2024) x population (GHSL, or the official figures where populationBasis is 'official'), applied to the World Bank nominal GDP. gdpBasis: 'subnational' = the country reports regional GDP; 'modelled' = Kummu downscaled national data; 'population' = no GDP grid data, population share used (estimated); 'national' = the country is a single province.",
      urbanShare: 'Share of people living in urban clusters on the GHSL grid (cells with at least 300 people per km2 that together hold at least 5,000 people).',
      coastal: 'Outer border runs along the Natural Earth 1:10m coastline for at least 1 km (Caspian Sea counts; other lakes do not).',
      infrastructure: 'ESTIMATED 1-10 score: 1 + 9 x (0.65 x GDP-per-person score + 0.35 x urban share); GDP score = (log10(PPP GDP per person) - 3) / 2, clamped to 0-1.',
      counts: provStats,
    },
    taxRateCounts: taxCounts,
    sources: [
      { name: 'Natural Earth (admin-1 states/provinces, admin-0 countries, populated places, coastline, 1:10m)', url: 'https://www.naturalearthdata.com/', licence: 'Public domain' },
      { name: 'Natural Earth 1:10m marine polygons (geography_marine_polys: seas, gulfs, bays, straits, oceans), rework 7a sea areas', url: 'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-geography-marine-polys/', licence: 'Public domain', note: 'Shapes of the 211 sea areas in sea-areas.json (built on a 0.2 degree grid by scripts/build-sea-areas.ts); ocean parts, strait discs and links are our own method.' },
      { name: 'World Bank Open Data (World Development Indicators)', url: 'https://data.worldbank.org/', licence: 'CC BY 4.0', note: 'Military indicators originally from SIPRI (spending) and IISS (armed forces); health spending from WHO GHED; education and R&D spending from UNESCO UIS; tax structure from IMF GFS; life expectancy, urban %, ages 65+ from UN.' },
      { name: 'Worldwide Governance Indicators (World Bank)', url: 'https://www.worldbank.org/en/publication/worldwide-governance-indicators', licence: 'CC BY 4.0' },
      { name: 'IMF World Economic Outlook (DataMapper API)', url: 'https://www.imf.org/external/datamapper', licence: 'IMF Copyright and Usage terms (free use with attribution; commercial reuse needs permission)' },
      { name: 'IMF Fossil Fuel Subsidies Data: 2023 Update (Black, Liu, Parry, Vernon), via the IMF Climate Change Indicators Dashboard', url: 'https://climatedata.imf.org/datasets/d48cfd2124954fb0900cef95f2db2724', licence: 'IMF Copyright and Usage terms (free use with attribution; commercial reuse needs permission)' },
      ...(FAIR
        ? [
            {
              name: 'geoBoundaries gbOpen ADM2 (Runfola et al. 2020, PLoS ONE 15(4): e0231866): cut lines inside split provinces in 20 countries; original sources ABS (AUS), US Census TIGER (USA), StatCan (CAN), BPS (IDN), IBGE (BRA), NASG (CHN), BKG (DEU), GRID3 (NGA), World Bank (MEX), OCHA and national offices (others); list in data/fair/cut-sources.json',
              url: 'https://www.geoboundaries.org/',
              licence: 'per country: CC BY 4.0 / CC BY 3.0 (IGO) / public domain / ODC PDDL / Open Government Licence Canada 2.0 / DL-DE-BY 2.0 (no share-alike sources used)',
            },
          ]
        : []),
      { name: 'Wikidata: names and coordinates of oil and gas fields and coal, iron and critical-mineral mines (resource sites, data/sites.json; snapshot in data/site-sources/)', url: 'https://www.wikidata.org/', licence: 'CC0 1.0 (public domain; credit optional)' },
      { name: 'GHSL GHS-POP R2023A, epoch 2025, 30 arc-seconds (European Commission, Joint Research Centre)', url: 'https://human-settlement.emergency.copernicus.eu/download.php?ds=pop', licence: 'CC BY 4.0' },
      { name: 'Kummu, Kosonen & Masoumzadeh Sayyar: gridded GDP per capita (PPP) 1990-2024, Zenodo record 18429133 (Scientific Data 12:178, 2025)', url: 'https://zenodo.org/records/18429133', licence: 'CC BY 4.0' },
      { name: 'OECD Corporate Tax Statistics and OECD Tax Database (top personal income tax rate)', url: 'https://www.oecd.org/en/data/datasets/corporate-tax-statistics-database.html', licence: 'CC BY 4.0' },
      { name: `Wikipedia: "List of countries by tax rates" (revision of ${wikiList.timestamp.slice(0, 10)}) and "Value-added tax" (revision of ${wikiVat.timestamp.slice(0, 10)})`, url: wikiList.url, licence: 'CC BY-SA 4.0' },
      { name: 'Hand-checked tax rates (data/tax-overrides.json): Wikipedia, PwC Worldwide Tax Summaries (facts only; PwC text is not openly licensed, such values are marked estimated unless an open source agrees), Kiribati VAT Act 2013 (PacLII), OECD', url: 'game/data/tax-overrides.json', licence: 'Per entry' },
      { name: 'BPS (Statistics Indonesia) mid-2024 province populations, via Wikipedia "Provinces of Indonesia"', url: 'https://en.wikipedia.org/w/index.php?title=Provinces_of_Indonesia&oldid=1305628751', licence: 'Figures from BPS; Wikipedia table CC BY-SA 4.0' },
      { name: 'U.S. Energy Information Administration, Brent spot price (via FRED, series DCOILBRENTEU)', url: 'https://fred.stlouisfed.org/series/DCOILBRENTEU', licence: 'Public domain (U.S. government); credit EIA' },
      { name: 'Leaders (checked against Wikipedia), blocs, territory rules and wars at the start', url: 'game/data/', licence: 'Compiled by the project team; each checked leader and war has its own source URL' },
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
