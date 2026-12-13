// Stage 6 step 3: resources and trade (design §3.3.8 oil price, §3.5 trade; status.md decisions 74+).
//
// Seven key resources. Each country produces (from its provinces: deposits where the data names them, the rest
// spread over the country) and uses (grows with its economy). Surplus countries export to deficit ones,
// preferring trade-deal partners, neighbours, the EU single market and friends; sanctions (either way) and
// wars block trade, blockades cut sea trade, export bans keep the surplus at home. One world price per resource
// follows world demand against the supply that can reach the market, so anything that removes supply (war,
// sanctions that strand exports, blockades, bans) raises prices for everyone. The oil price = its random walk
// (§3.3.8) × the oil index, so the old oil price stays consistent. Effects are measured against 1 Jan 2025
// (neutral start): export earnings (prices × volumes) and processing at home move GDP, shortages hurt growth,
// approval, stability and land combat (fuel), food prices feed inflation, resource revenue uses real volumes.
import type { GameState } from '../state';
import { clamp, hashSeeds, hashString, pushTerm, type Term } from '../util';
import { nextFloat, seedRng } from '../rng';
import { pushEvent } from '../orders';
import { PROXY_USE_FACTOR, RES_BY_ID, RES_IDS, RES_INDEX, RES_RULES, RESOURCES, type ResourceId } from './data';
import type { CountryRes, ResNewsItem, ResourcesState, ShortWhy } from './types';
import { changeRelationValue, sanction, tradeDeal } from '../diplomacy/relations';
import { evaluateProposal, liftSanctions, propose } from '../diplomacy/proposals';
import { DIPLO } from '../diplomacy/rules';
import { RULES } from '../defs';
import { nameMatches } from '../provinceNames';
import { chainsMonthly } from './chains';
import { SEA, tradeRoutes } from '../navair';
import { addSiteProduction, siteCapFactor, canBuildSite, sited, sitesIn, siteOutput, sitesMonthly, setupSites, startSiteProject, warFactor, SITES, SITE_INDEX } from './sites';

export * from './data';
export * from './sites';
export * from './chains';
export type * from './types';

const R = RES_RULES;
const NR = RES_IDS.length;
const OIL = RES_INDEX.oil;
const FOOD = RES_INDEX.food;
const GAS = RES_INDEX.gas;
const MAX_NEWS = 60;
const HIST_MAX = 240;

export type ResourceOrder =
  | { kind: 'set_trade_policy'; country: string; resource: ResourceId; ban?: boolean; tariff?: number }
  /** Rework 5b: build the next extraction level on a site (data/sites.json id). */
  | { kind: 'build_site'; country: string; site: string };
export const RESOURCE_ORDER_KINDS = ['set_trade_policy', 'build_site'] as const;

const zeros = () => new Array(NR).fill(0) as number[];
const unitValue = (r: number) => RESOURCES[r].valuePerUnitBn * 1e9;
const isAi = (state: GameState, c: string) => c !== state.player || !!state.countries[c]?.autopilot;
const nameOf = (state: GameState, c: string) => state.countries[c]?.econ?.name ?? c;

/** Price of a resource relative to the start (oil: the real oil price ÷ its start, so both stay in step). */
export function priceRatio(state: GameState, r: number): number {
  const res = state.resources;
  if (!res) return 1;
  if (r === OIL) return state.world.oil / state.world.oil0;
  return res.idx[r];
}

/** Price in the resource's own unit (oil $/barrel, coal $/t, index resources 100 = start). */
export function priceNow(state: GameState, r: number): number {
  return RESOURCES[r].price0 * priceRatio(state, r);
}

// ---------------------------------------------------------------- province shares (static, cached)

interface Geo {
  /** Per resource: share of the start owner's production in each province. */
  share: Float64Array[];
  /** Per resource: share named in the data (deposit) for each province (0 = spread at country level). */
  listed: Float64Array[];
  owner0: string[];
}
const geoCache = new WeakMap<object, Geo>();

function geo(state: GameState): Geo {
  const res = state.resources!;
  const key = res as object;
  const g = geoCache.get(key);
  if (g) return g;
  const owner0 = res.owner0;
  const n = state.provinces.length;
  const byOwner = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const o = owner0[i];
    if (!byOwner.has(o)) byOwner.set(o, []);
    byOwner.get(o)!.push(i);
  }
  const share: Float64Array[] = [];
  const listed: Float64Array[] = [];
  for (const def of RESOURCES) {
    const sh = new Float64Array(n);
    const ls = new Float64Array(n);
    for (const [c, provs] of byOwner) {
      const named = def.provinces[c] ?? {};
      // The rest of the output: rural people (food, minerals, energy) or the economy (chips).
      const w = provs.map((i) => {
        const pe = state.provinces[i].econ;
        if (!pe) return 0;
        return def.id === 'chips' ? pe.gdp0 : pe.pop0 * (1 - pe.urban) + 1e-6 * pe.areaKm2;
      });
      let used = 0;
      for (const [unit, v] of Object.entries(named)) {
        if (!v) continue;
        // Rework 4b: a unit named in the data may be cut into parts (fair set): its share is spread over
        // the parts by the same weights as the rest.
        const parts = provs.map((i, j) => [i, j] as const).filter(([i]) => nameMatches(state.provinces[i].econ?.name ?? '', unit));
        if (parts.length === 0) continue;
        const pw = parts.reduce((a, [, j]) => a + w[j], 0);
        for (const [i, j] of parts) {
          const x = pw > 0 ? (v * w[j]) / pw : v / parts.length;
          ls[i] += x;
          sh[i] += x;
        }
        used += v;
      }
      const rest = Math.max(0, 1 - used);
      if (rest <= 0) continue;
      const sum = w.reduce((a, b) => a + b, 0);
      provs.forEach((i, j) => (sh[i] += sum > 0 ? (rest * w[j]) / sum : rest / provs.length));
    }
    share.push(sh);
    listed.push(ls);
  }
  const out = { share, listed, owner0 };
  geoCache.set(key, out);
  return out;
}

/** Output factor of a province: occupied land and war zones produce less; old-save mines add output. */
function provFactor(state: GameState, i: number, owner0: string): number {
  return warFactor(state, i, owner0) * (1 + (state.resources!.mine?.[i] ?? 0));
}

/** Does this start owner's output of resource r come from sites (true) or from province shares (fallback)? */
function fromSites(state: GameState, owner0: string, r: number): boolean {
  return !!state.resources!.sites && sited(owner0, r);
}

/**
 * Raw production by controller (units a year, before capacity and price), per resource.
 * Rework 5b: sites produce for the country that controls their province. The old province-share rule stays only
 * as the fallback for (country, resource) pairs without sites in the data: chips (made in fabs) and producers
 * estimated from oil/gas rents or food estimates. `legacy` = the old rule for everything (old-save migration).
 */
function rawProduction(state: GameState, legacy = false): Record<string, number[]> {
  const res = state.resources!;
  const g = geo(state);
  const out: Record<string, number[]> = {};
  const n = state.provinces.length;
  for (let i = 0; i < n; i++) {
    const o = g.owner0[i];
    const base = res.countries[o]?.prod0;
    if (!base) continue;
    const ctrl = state.provinces[i].controller;
    if (!res.countries[ctrl]) continue;
    let f = -1;
    for (let r = 0; r < NR; r++) {
      if (!base[r]) continue;
      if (!legacy && fromSites(state, o, r)) continue;
      const s = g.share[r][i];
      if (!s) continue;
      if (f < 0) f = provFactor(state, i, o);
      (out[ctrl] ??= zeros())[r] += base[r] * s * f;
    }
  }
  if (!legacy) addSiteProduction(state, out, zeros);
  return out;
}

// ---------------------------------------------------------------- setup

function emptyCountry(): CountryRes {
  return {
    k: zeros(),
    prod0: zeros(),
    dem0: zeros(),
    prod: zeros(),
    dem: zeros(),
    imp: zeros(),
    exp: zeros(),
    sold: zeros(),
    sold0: zeros(),
    short: zeros(),
    short0: zeros(),
    unsold: zeros(),
    ban: zeros(),
    tariff: zeros(),
    banDay: zeros().map(() => -1),
    from: RES_IDS.map(() => []),
    to: RES_IDS.map(() => []),
    why: RES_IDS.map(() => null),
    net0: 0,
    net: 0,
    lvl: 0,
    proc: 0,
    growth: 0,
    terms: [],
    mood: 0,
    stab: 0,
    mil: 1,
    duties: 0,
  };
}

/**
 * Starts resources and trade. `rents` = oil and gas rents (% GDP) by country, used to estimate the output of
 * producers not named in the data table.
 */
export function setupResources(state: GameState, rents: Record<string, [number, number]> = {}): void {
  const ids = Object.keys(state.countries)
    .filter((c) => state.countries[c].econ)
    .sort();
  const res: ResourcesState = {
    idx: new Array(NR).fill(1),
    cap: new Array(NR).fill(1),
    ratio0: new Array(NR).fill(1),
    prev: new Array(NR).fill(1),
    walk: state.world.oil,
    worldProd: zeros(),
    worldDem: zeros(),
    worldShort: zeros(),
    hist: RES_IDS.map(() => []),
    histT: [],
    countries: {},
    news: [],
    newsSeq: 0,
    rents: {},
    owner0: state.provinces.map((p) => p.owner),
  };
  for (const c of ids) if (rents[c]) res.rents[c] = rents[c];
  state.resources = res;
  for (const c of ids) res.countries[c] = emptyCountry();
  // Production and use from the data; estimates for the rest of the world.
  RESOURCES.forEach((def, r) => {
    const listedUse: string[] = [];
    let useSum = 0;
    let gdpSum = 0;
    for (const c of ids) {
      const econ = state.countries[c].econ!;
      const cr = res.countries[c];
      const p = def.production[c];
      if (p !== undefined) cr.prod0[r] = p;
      else if (def.id === 'oil' || def.id === 'gas') {
        const rent = (res.rents[c]?.[def.id === 'oil' ? 0 : 1] ?? 0) / 100;
        // Rents are about half of the value of the output (game estimate).
        cr.prod0[r] = (2 * rent * econ.gdp0) / unitValue(r);
      }
      const u = def.use[c];
      if (u !== undefined) {
        cr.dem0[r] = u;
        listedUse.push(c);
        useSum += u;
        gdpSum += Math.pow(econ.gdp0 / 1e9, 0.85);
      }
    }
    const a = gdpSum > 0 ? useSum / gdpSum : 0;
    for (const c of ids) {
      if (def.use[c] !== undefined) continue;
      const econ = state.countries[c].econ!;
      const cr = res.countries[c];
      if (def.id === 'food') {
        const ppp = econ.gdp0 / Math.max(1, econ.pop0);
        cr.dem0[r] = (econ.pop0 * (0.2 + 0.35 * Math.min(1, ppp / 40000))) / 1e6;
        // Farming countries grow most of their own grain (game estimate).
        if (def.production[c] === undefined) cr.prod0[r] = cr.dem0[r] * clamp(0.3 + econ.farmShare / 0.6, 0.2, 1.05);
      } else cr.dem0[r] = a * PROXY_USE_FACTOR[def.id] * Math.pow(econ.gdp0 / 1e9, 0.85);
    }
    // Balance the world: total use = total production at the start.
    let P = 0;
    let D = 0;
    for (const c of ids) ((P += res.countries[c].prod0[r]), (D += res.countries[c].dem0[r]));
    const f = D > 0 ? P / D : 1;
    for (const c of ids) res.countries[c].dem0[r] *= f;
  });
  // Rework 5b: resource sites (base rates calibrated so each site starts at its data output).
  setupSites(state);
  // Calibration: production at the start equals the data (occupied land and war zones already inside it).
  const raw = rawProduction(state);
  for (const c of ids) {
    const cr = res.countries[c];
    const rw = raw[c] ?? zeros();
    for (let r = 0; r < NR; r++) cr.k[r] = cr.prod0[r] - rw[r];
  }
  // Two passes at the start prices: the first finds exports nobody can buy (sanctions in force), the second
  // fixes the start balance so 1 January 2025 is neutral.
  computeTrade(state, true);
  for (let r = 0; r < NR; r++) {
    let S = 0;
    let D = 0;
    for (const c of ids) {
      const cr = res.countries[c];
      S += cr.prod[r] * (1 - cr.unsold[r]);
      D += cr.dem[r];
    }
    res.ratio0[r] = S > 0 ? D / S : 1;
  }
  computeTrade(state, true);
  for (const c of ids) {
    const cr = res.countries[c];
    cr.short0 = [...cr.short];
    cr.sold0 = [...cr.sold];
    cr.net0 = cr.net = netValue(state, cr);
    // B6: countries with no resource-rent data (e.g. Venezuela) showed $0 state resource revenue while exporting
    // oil. Move an estimate (state share of rents ≈ half the export value) out of "other" revenue, so the total
    // and the start budget stay the same.
    const econ = state.countries[c].econ!;
    if (econ.rev0.resource <= 0) {
      let xv = 0;
      for (let r = 0; r < NR; r++) if (RESOURCES[r].extractive) xv += cr.exp[r] * unitValue(r);
      const est = Math.min(0.6 * econ.rev0.other, RULES.economy.resourceRentStateShare * 0.5 * xv);
      if (est > 0) ((econ.rev0.resource = est), (econ.rev0.other -= est));
    }
  }
  recordHistory(state, 0);
  for (const c of ids) applyEffects(state, c, true);
}

/** Production per country before capacity and price: k + raw (tests: `legacy` = the old province-share rule). */
export function baseProduction(state: GameState, legacy = false): Record<string, number[]> {
  const raw = rawProduction(state, legacy);
  const out: Record<string, number[]> = {};
  for (const [c, cr] of Object.entries(state.resources!.countries)) out[c] = cr.k.map((k, r) => k + (raw[c]?.[r] ?? 0));
  return out;
}

/** Saves from before this step: resources and trade start from the loaded date (that day is neutral). */
export function ensureResources(state: GameState, rents: Record<string, [number, number]> = {}): void {
  if (!state.resources) setupResources(state, rents);
  else ensureSites(state);
}

/**
 * Rework 5b: saves from before resource sites. Sites start at their data levels and reserves, and the
 * calibration `k` takes the difference, so production on the loaded day is unchanged (old mines included).
 */
export function ensureSites(state: GameState): void {
  const res = state.resources;
  if (!res || res.sites) return;
  const old = rawProduction(state, true);
  setupSites(state);
  res.mine = {};
  const now = rawProduction(state);
  for (const [c, cr] of Object.entries(res.countries)) {
    const a = old[c] ?? zeros();
    const b = now[c] ?? zeros();
    for (let r = 0; r < NR; r++) cr.k[r] += a[r] - b[r];
  }
  delete res.mine;
}

// ---------------------------------------------------------------- the trade step

interface Mats {
  n: number;
  ix: Map<string, number>;
  ids: string[];
  blockSanction: Uint8Array;
  blockWar: Uint8Array;
  deal: Uint8Array;
  nb: Uint8Array;
  union: Uint8Array;
  rel: Float32Array;
  blk: Float64Array;
}

const landCache = new WeakMap<object, [string, string][]>();
/** Countries with a land border (trade by road, rail and pipeline is not stopped by a naval blockade). */
function landPairs(state: GameState): [string, string][] {
  const map = state.military?.map;
  if (!map) return [];
  let v = landCache.get(map);
  if (v) return v;
  const set = new Set<string>();
  state.provinces.forEach((p, i) => {
    for (const [q, , sea] of map.nb[i] ?? []) {
      if (sea) continue;
      const o = state.provinces[q]?.owner;
      if (o && o !== p.owner) set.add(p.owner < o ? `${p.owner}|${o}` : `${o}|${p.owner}`);
    }
  });
  v = [...set].sort().map((k) => k.split('|') as [string, string]);
  landCache.set(map, v);
  return v;
}

function buildMats(state: GameState, ids: string[]): Mats {
  const n = ids.length;
  const ix = new Map(ids.map((c, i) => [c, i]));
  const m: Mats = {
    n,
    ix,
    ids,
    blockSanction: new Uint8Array(n * n),
    blockWar: new Uint8Array(n * n),
    deal: new Uint8Array(n * n),
    nb: new Uint8Array(n * n),
    union: new Uint8Array(n * n),
    rel: new Float32Array(n * n),
    blk: new Float64Array(n),
  };
  const set = (arr: Uint8Array | Float32Array, a: string, b: string, v: number, add = false) => {
    const i = ix.get(a);
    const j = ix.get(b);
    if (i === undefined || j === undefined) return;
    if (add) ((arr[i * n + j] += v), (arr[j * n + i] += v));
    else ((arr[i * n + j] = v), (arr[j * n + i] = v));
  };
  const d = state.diplomacy;
  if (d) {
    for (const s of d.sanctions) set(m.blockSanction, s.by, s.target, 1);
    for (const t of d.tradeDeals) set(m.deal, t.a, t.b, 1);
    for (const [k, list] of Object.entries(d.fixed)) {
      const [a, b] = k.split('|');
      let v = 0;
      for (const x of list) v += x.value;
      set(m.rel, a, b, v, true);
    }
  }
  for (const [a, b] of landPairs(state)) set(m.nb, a, b, 1);
  for (const w of state.wars) {
    const ml = w.mil;
    if (!ml || ml.ended) continue;
    for (const a of ml.sideA) for (const b of ml.sideB) set(m.blockWar, a, b, 1);
  }
  const mil = state.military;
  if (mil) {
    for (const [k, v] of Object.entries(mil.relMod)) {
      const [a, b] = k.split('|');
      set(m.rel, a, b, v, true);
    }
    const eu = mil.alliances.find((x) => x.id === 'EU')?.members ?? [];
    for (const a of eu) for (const b of eu) if (a < b) set(m.union, a, b, 1);
  }
  const nav = state.navair;
  if (nav) for (const [c, cn] of Object.entries(nav.countries)) if (ix.has(c)) m.blk[ix.get(c)!] = clamp(Math.max(0, cn.blockade - cn.blockade0), 0, 1);
  return m;
}

/** Production and demand at the current prices; trade flows; shortages. `start` = at the start prices. */
function computeTrade(state: GameState, start = false): void {
  const res = state.resources!;
  const ids = Object.keys(res.countries)
    .filter((c) => state.countries[c]?.econ)
    .sort();
  const m = buildMats(state, ids);
  const raw = rawProduction(state);
  const n = ids.length;
  const W = R.weights;
  const routes = start ? null : tradeRoutes(state, ids);
  for (let r = 0; r < NR; r++) {
    const def = RESOURCES[r];
    const idx = start ? 1 : res.idx[r];
    const ps = Math.pow(idx, def.elasticity.supply);
    const pd = Math.pow(idx, -def.elasticity.demand);
    const prod = new Float64Array(n);
    const dem = new Float64Array(n);
    const avail = new Float64Array(n);
    const banned = new Float64Array(n);
    const need = new Float64Array(n);
    for (let a = 0; a < n; a++) {
      const c = ids[a];
      const cr = res.countries[c];
      const econ = state.countries[c].econ!;
      prod[a] = Math.max(0, (cr.k[r] + (raw[c]?.[r] ?? 0)) * res.cap[r] * ps);
      const yr = econ.gdp / Math.max(1, econ.gdp0);
      const grow = def.id === 'food' ? (econ.pop / Math.max(1, econ.pop0)) * Math.pow(econ.gdp / econ.pop / (econ.gdp0 / econ.pop0), def.incomeElasticity) : Math.pow(yr, def.incomeElasticity);
      dem[a] = cr.dem0[r] * (Number.isFinite(grow) ? grow : 1) * pd;
      // Under an export ban nobody opens new mines for ore that cannot be sold: output stays at most at the start level.
      if (cr.ban[r]) prod[a] = Math.min(prod[a], Math.max(dem[a], cr.prod0[r]));
      const surplus = Math.max(0, prod[a] - dem[a]);
      if (cr.ban[r]) banned[a] = surplus;
      else avail[a] = surplus;
      need[a] = Math.max(0, dem[a] - prod[a]);
    }
    const E: number[] = [];
    const I: number[] = [];
    for (let a = 0; a < n; a++) {
      if (avail[a] > 1e-9) E.push(a);
      if (need[a] > 1e-9) I.push(a);
    }
    const nE = E.length;
    const nI = I.length;
    const w = new Float64Array(nE * nI);
    const sea = new Uint8Array(nE * nI);
    let totAvail = 0;
    let totBanned = 0;
    for (let a = 0; a < n; a++) ((totAvail += avail[a]), (totBanned += banned[a]));
    const whyOf: (ShortWhy | null)[] = new Array(nI).fill(null);
    // Rework 7a: closed straits. A sea flow that must pass a strait shut for it takes the long way round
    // (less wanted, and the extra distance raises the price) or, with no way round, cannot get through.
    const extra = new Float64Array(nE * nI);
    for (let y = 0; y < nI; y++) {
      const i = I[y];
      const why: ShortWhy = { sanctions: 0, war: 0, blockade: 0, bans: 0, tight: 0 };
      for (let x = 0; x < nE; x++) {
        const e = E[x];
        const k = e * n + i;
        if (m.blockWar[k]) {
          why.war += avail[e];
          continue;
        }
        if (m.blockSanction[k]) {
          why.sanctions += avail[e];
          continue;
        }
        const route = routes && !m.nb[k] ? routes(ids[e], ids[i]) : null;
        if (route && !Number.isFinite(route.km)) {
          why.blockade += avail[e];
          continue;
        }
        const cr = res.countries[ids[e]];
        let v = 1 + W.tradeDeal * m.deal[k] + W.neighbour * m.nb[k] + W.union * m.union[k] + (W.relationPer100 * clamp(m.rel[k], -100, 100)) / 100;
        v = Math.max(W.minWeight, v) * Math.pow(1 - cr.tariff[r] / 100, 2);
        if (route && route.km > route.km0) {
          v *= Math.pow(route.km0 / route.km, SEA.rerouteWeightPow);
          extra[x * nI + y] = route.km / Math.max(1, route.km0) - 1;
        }
        w[x * nI + y] = v;
        if (!m.nb[k]) {
          sea[x * nI + y] = 1;
          const b = 1 - (1 - m.blk[e]) * (1 - m.blk[i]);
          why.blockade += avail[e] * b;
        }
      }
      const denom = totAvail + totBanned;
      if (denom > 0) {
        why.sanctions /= denom;
        why.war /= denom;
        why.blockade /= denom;
        why.bans = totBanned / denom;
      }
      whyOf[y] = why;
    }
    // Market pressure first: exporters that everybody wants become "dearer" (lambda up), so buyers with other
    // options turn to sellers few others can buy from (e.g. China and India buy the Russian oil the EU will not).
    const lam = new Float64Array(nE).fill(1);
    const reqP = new Float64Array(nE);
    for (let it = 0; it < R.pressureRounds; it++) {
      reqP.fill(0);
      for (let y = 0; y < nI; y++) {
        let D = 0;
        for (let x = 0; x < nE; x++) {
          const v = w[x * nI + y];
          if (v) D += (avail[E[x]] * v) / lam[x];
        }
        if (D <= 0) continue;
        const ny = need[I[y]];
        for (let x = 0; x < nE; x++) {
          const v = w[x * nI + y];
          if (v) reqP[x] += (ny * avail[E[x]] * v) / lam[x] / D;
        }
      }
      for (let x = 0; x < nE; x++) lam[x] *= clamp(Math.pow(Math.max(1e-9, reqP[x]) / avail[E[x]], 0.7), 0.5, 2);
    }
    for (let x = 0; x < nE; x++) for (let y = 0; y < nI; y++) w[x * nI + y] /= lam[x];
    // Proportional fitting: importers ask exporters in proportion to capacity × preference; exporters
    // that are asked for too much scale down; the rest is asked again in the next round.
    const capRem = new Float64Array(nE);
    const seaCap = new Float64Array(nE);
    for (let x = 0; x < nE; x++) ((capRem[x] = avail[E[x]]), (seaCap[x] = avail[E[x]] * (1 - m.blk[E[x]])));
    const needRem = new Float64Array(nI);
    const seaNeed = new Float64Array(nI);
    for (let y = 0; y < nI; y++) ((needRem[y] = need[I[y]]), (seaNeed[y] = need[I[y]] * (1 - m.blk[I[y]])));
    const flow = new Float64Array(nE * nI);
    const offer = new Float64Array(nE * nI);
    const req = new Float64Array(nE);
    const reqSea = new Float64Array(nE);
    for (let round = 0; round < R.allocationRounds; round++) {
      offer.fill(0);
      req.fill(0);
      reqSea.fill(0);
      let any = false;
      for (let y = 0; y < nI; y++) {
        if (needRem[y] <= 1e-9) continue;
        let Dn = 0;
        let Ds = 0;
        for (let x = 0; x < nE; x++) {
          const v = w[x * nI + y];
          if (!v || capRem[x] <= 1e-12) continue;
          if (sea[x * nI + y]) Ds += Math.min(capRem[x], seaCap[x]) * v;
          else Dn += capRem[x] * v;
        }
        if (Dn + Ds <= 0) continue;
        let wantN = Dn > 0 ? (needRem[y] * Dn) / (Dn + Ds) : 0;
        let wantS = needRem[y] - wantN;
        if (wantS > seaNeed[y]) {
          if (Dn > 0) wantN = Math.min(needRem[y], wantN + wantS - seaNeed[y]);
          wantS = Math.max(0, seaNeed[y]);
        }
        if (Ds <= 0) wantS = 0;
        for (let x = 0; x < nE; x++) {
          const v = w[x * nI + y];
          if (!v || capRem[x] <= 1e-12) continue;
          const k = x * nI + y;
          let o: number;
          if (sea[k]) {
            o = (wantS * Math.min(capRem[x], seaCap[x]) * v) / Ds;
            reqSea[x] += o;
          } else o = (wantN * capRem[x] * v) / Dn;
          offer[k] = o;
          req[x] += o;
          any = true;
        }
      }
      if (!any) break;
      for (let x = 0; x < nE; x++) {
        if (req[x] <= 0) continue;
        const sS = reqSea[x] > 0 ? Math.min(1, seaCap[x] / reqSea[x]) : 1;
        const tot = req[x] - reqSea[x] + reqSea[x] * sS;
        const s = tot > 0 ? Math.min(1, capRem[x] / tot) : 1;
        for (let y = 0; y < nI; y++) {
          const k = x * nI + y;
          const o = offer[k];
          if (!o) continue;
          const acc = o * (sea[k] ? sS * s : s);
          flow[k] += acc;
          capRem[x] -= acc;
          needRem[y] -= acc;
          if (sea[k]) ((seaCap[x] -= acc), (seaNeed[y] -= acc));
        }
      }
    }
    // Results.
    const imp = new Float64Array(n);
    const exp = new Float64Array(n);
    let fSum = 0;
    let fExtra = 0;
    for (let x = 0; x < nE; x++)
      for (let y = 0; y < nI; y++) {
        const f = flow[x * nI + y];
        if (f > 0) ((exp[E[x]] += f), (imp[I[y]] += f), (fSum += f), (fExtra += f * extra[x * nI + y]));
      }
    // Rework 7a: average extra sea distance of the traded volume (freight cost, feeds the price).
    if (routes || res.detour) (res.detour ??= zeros())[r] = fSum > 0 ? fExtra / fSum : 0;
    let wp = 0;
    let wd = 0;
    let unmet = 0;
    for (let a = 0; a < n; a++) {
      const cr = res.countries[ids[a]];
      cr.prod[r] = prod[a];
      cr.dem[r] = dem[a];
      cr.imp[r] = imp[a];
      cr.exp[r] = exp[a];
      const home = Math.min(prod[a], dem[a]);
      cr.sold[r] = home + exp[a];
      cr.unsold[r] = prod[a] > 0 ? clamp((prod[a] - cr.sold[r]) / prod[a], 0, 1) : 0;
      const miss = Math.max(0, dem[a] - home - imp[a]);
      cr.short[r] = dem[a] > 0 ? clamp(miss / dem[a], 0, 1) : 0;
      cr.why[r] = null;
      cr.from[r] = [];
      cr.to[r] = [];
      wp += prod[a];
      wd += dem[a];
      unmet += miss;
    }
    res.worldProd[r] = wp;
    res.worldDem[r] = wd;
    res.worldShort[r] = wd > 0 ? unmet / wd : 0;
    for (let y = 0; y < nI; y++) {
      const cr = res.countries[ids[I[y]]];
      const why = whyOf[y];
      if (why) why.tight = res.worldShort[r];
      cr.why[r] = why;
      const list: [string, number][] = [];
      for (let x = 0; x < nE; x++) {
        const f = flow[x * nI + y];
        if (f > 1e-9) list.push([ids[E[x]], f]);
      }
      list.sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0]));
      cr.from[r] = list.slice(0, 3).map(([c, v]) => [c, round4(v)]);
    }
    for (let x = 0; x < nE; x++) {
      const cr = res.countries[ids[E[x]]];
      const list: [string, number][] = [];
      for (let y = 0; y < nI; y++) {
        const f = flow[x * nI + y];
        if (f > 1e-9) list.push([ids[I[y]], f]);
      }
      list.sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0]));
      cr.to[r] = list.slice(0, 3).map(([c, v]) => [c, round4(v)]);
    }
  }
}

const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

/**
 * Net resource position (US$ a year) at today's prices: what we sell minus what we need. Imports that do not
 * arrive (a shortage) do not count as a saving: shortages are handled separately.
 */
function netValue(state: GameState, cr: CountryRes): number {
  let v = 0;
  for (let r = 0; r < NR; r++) v += (cr.sold[r] - cr.dem[r]) * unitValue(r) * priceRatio(state, r);
  return v;
}

// ---------------------------------------------------------------- prices

function updatePrices(state: GameState): void {
  const res = state.resources!;
  const ids = Object.keys(res.countries).filter((c) => state.countries[c]?.econ);
  const raw = rawProduction(state);
  res.prev = [...res.idx];
  for (let r = 0; r < NR; r++) {
    const def = RESOURCES[r];
    // Capacity: a slow trend plus investment when prices are high (less when low).
    res.cap[r] *= 1 + (def.trendPerYear + R.investmentPerYear * (res.idx[r] - 1)) / 12;
    let S = 0;
    let D = 0;
    for (const c of ids) {
      const cr = res.countries[c];
      const econ = state.countries[c].econ!;
      let p = Math.max(0, (cr.k[r] + (raw[c]?.[r] ?? 0)) * res.cap[r]);
      const grow = def.id === 'food' ? (econ.pop / Math.max(1, econ.pop0)) * Math.pow(econ.gdp / econ.pop / (econ.gdp0 / econ.pop0), def.incomeElasticity) : Math.pow(econ.gdp / Math.max(1, econ.gdp0), def.incomeElasticity);
      const d = cr.dem0[r] * (Number.isFinite(grow) ? grow : 1);
      D += d;
      // Stage 6 step 6 fix (B1): under an export ban only home use reaches anyone. Counting the banned country's
      // growing capacity × its old sold share made world supply look bigger every year, so the price fell while
      // the real shortage grew. Other output that cannot reach anyone (stranded exports) does not count either.
      if (cr.ban[r]) p = Math.min(p, d);
      else p *= 1 - cr.unsold[r];
      S += p;
    }
    const e = def.elasticity.supply + def.elasticity.demand;
    // Demand that went unmet last month (buyers who could not get it) also pushes the price up, so a world shortage
    // and a falling price can never go together (B1).
    const unmet = 1 + clamp(res.worldShort[r] ?? 0, 0, 1);
    // Rework 7a: freight cost of trade taking the long way round a closed strait.
    const freight = 1 + SEA.detourPrice * (res.detour?.[r] ?? 0);
    const target = S > 0 ? clamp(Math.pow((D * unmet) / S / res.ratio0[r], 1 / e) * freight, R.priceMin, R.priceMax) : R.priceMax;
    res.idx[r] = clamp(res.idx[r] + (target - res.idx[r]) * R.priceMovePerMonth, R.priceMin, R.priceMax);
  }
}

function recordHistory(state: GameState, mi: number): void {
  const res = state.resources!;
  for (let r = 0; r < NR; r++) {
    res.hist[r].push(Math.round(priceRatio(state, r) * 1e4) / 1e4);
    if (res.hist[r].length > HIST_MAX) res.hist[r].shift();
  }
  res.histT.push(mi);
  if (res.histT.length > HIST_MAX) res.histT.shift();
}

// ---------------------------------------------------------------- effects

/** Dependence on a resource (0–1): what the country uses, by value, against its GDP. */
export function dependence(state: GameState, c: string, r: number): number {
  const cr = state.resources?.countries[c];
  const econ = state.countries[c]?.econ;
  if (!cr || !econ || econ.gdp <= 0) return 0;
  return clamp((cr.dem[r] * unitValue(r) * priceRatio(state, r)) / econ.gdp / RESOURCES[r].dependenceRef, 0, 1);
}

function applyEffects(state: GameState, c: string, start = false): void {
  const res = state.resources!;
  const cr = res.countries[c];
  const econ = state.countries[c]?.econ;
  if (!cr || !econ) return;
  const Y = Math.max(1, econ.gdp);
  // 1. Export earnings: prices and volumes (terms of trade), as a level of GDP that arrives over a few months.
  cr.net = netValue(state, cr);
  const tot = start ? 0 : (R.termsOfTradeLevel * (cr.net - cr.net0)) / Y;
  const lvlOld = cr.lvl;
  cr.lvl += (tot - cr.lvl) / R.levelSmoothMonths;
  // 2. Processing at home: banned ore and iron is turned into products by new smelters (slowly).
  let bannedValue = 0;
  for (const id of R.processingResources) {
    const r = RES_INDEX[id];
    // Valued at the start price: the value smelters add does not follow the ore price.
    if (cr.ban[r]) bannedValue += Math.max(0, Math.min(cr.prod[r], cr.prod0[r]) - cr.dem[r]) * unitValue(r);
  }
  const procOld = cr.proc;
  cr.proc += ((R.processingShare * bannedValue) / Y - cr.proc) / R.processingMonths;
  // 3. Shortages (more than at the start).
  const terms: Term[] = [];
  pushTerm(terms, 'exports', 'Resource export earnings (prices and volumes)', 1200 * (cr.lvl - lvlOld));
  pushTerm(terms, 'processing', 'Processing at home (export bans)', 1200 * (cr.proc - procOld));
  // Rework 5d: value added by refineries, smelters and steel mills (a level of GDP, set in chainsMonthly).
  const ch = cr.chain;
  if (ch && !start) {
    pushTerm(terms, 'chains', 'Refineries, smelters and steel mills (value added)', 1200 * (ch.lvl - (ch.lvlPrev ?? 0)));
    ch.lvlPrev = ch.lvl;
  }
  let drag = 0;
  const extra = zeros();
  for (let r = 0; r < NR; r++) {
    extra[r] = Math.max(0, cr.short[r] - cr.short0[r]);
    // Rework 5d: fuel refined from home crude covers part of the oil use, so shortages hurt less.
    if (r === OIL && cr.chain) extra[r] *= 1 - cr.chain.fuelCover;
    if (extra[r] <= 0) continue;
    const v = RESOURCES[r].shortageGrowth * dependence(state, c, r) * extra[r];
    drag += v;
  }
  const scale = drag > R.shortageGrowthCap ? R.shortageGrowthCap / drag : 1;
  for (let r = 0; r < NR; r++) {
    if (extra[r] <= 0) continue;
    pushTerm(terms, `short_${RES_IDS[r]}`, `${RESOURCES[r].name} shortage`, -RESOURCES[r].shortageGrowth * dependence(state, c, r) * extra[r] * scale);
  }
  let g = 0;
  for (const t of terms) g += t.value;
  cr.growth = clamp(g, R.growthMin, R.growthMax);
  cr.terms = terms;
  const energy = 0.6 * extra[OIL] + 0.4 * extra[GAS];
  cr.mood = -R.moodFood * extra[FOOD] - R.moodEnergy * energy;
  cr.stab = -R.stabilityFood * extra[FOOD] - R.stabilityEnergy * energy;
  cr.mil = Math.max(R.militaryMin, 1 - R.militaryOilShortage * extra[OIL]);
  let duties = 0;
  for (let r = 0; r < NR; r++) duties += (cr.tariff[r] / 100) * cr.exp[r] * unitValue(r) * priceRatio(state, r);
  cr.duties = duties;
  // Food prices feed inflation (bigger share of the shopping basket in poorer countries).
  const fs = R.foodInflationShare[econ.incomeGroup] ?? 0.2;
  const foodShock = start ? 0 : fs * R.foodInflationPassThrough * (res.idx[FOOD] / Math.max(1e-9, res.prev[FOOD]) - 1) * 100;
  econ.res = { growth: cr.growth, terms, mood: cr.mood, stab: cr.stab, mil: cr.mil, duties, foodShock, jobs: cr.chain?.jobs ?? 0, chainTax: cr.chain?.tax ?? 0 };
}

/** Resource revenue (US$ a year) with real volumes and prices; null = use the old oil-only rule. */
export function resourceRevenueYear(state: GameState, c: string): number | null {
  const res = state.resources;
  const cr = res?.countries[c];
  const econ = state.countries[c]?.econ;
  if (!cr || !econ) return null;
  let w0 = 0;
  let now = 0;
  for (let r = 0; r < NR; r++) {
    if (!RESOURCES[r].extractive) continue;
    const v0 = cr.sold0[r] * unitValue(r);
    if (v0 <= 0) continue;
    w0 += v0;
    now += v0 * (cr.sold[r] / cr.sold0[r]) * (0.4 + 0.6 * priceRatio(state, r));
  }
  if (w0 <= 0) return null;
  return (econ.rev0.resource * now) / w0;
}

// ---------------------------------------------------------------- the monthly step

/**
 * The 1st of each month, inside the economy step (before the countries): oil walk -> prices -> trade -> effects.
 * `walkNext` is the oil price's own random walk for this month (§3.3.8); `forcedOil` is a test hook.
 */
export function resourcesMonthly(state: GameState, mi: number, walkNext: number, forcedOil?: number): void {
  const res = state.resources;
  if (!res) return;
  res.walk = walkNext;
  updatePrices(state);
  const O = RULES.economy.oil;
  state.world.oil = forcedOil ?? clamp(res.walk * res.idx[OIL], O.min, O.max);
  computeTrade(state);
  // Rework 5b: reserves fall by what each site produced this month (§3.4).
  sitesMonthly(state);
  // Rework 5d: processing plants take their input (home first, then imports) and add value.
  chainsMonthly(state);
  recordHistory(state, mi);
  for (const c of Object.keys(res.countries).sort()) applyEffects(state, c);
  aiResources(state);
  playerNews(state);
}

function news(state: GameState, item: Omit<ResNewsItem, 'seq'>): void {
  const res = state.resources!;
  res.newsSeq += 1;
  res.news.push({ ...item, seq: res.newsSeq });
  if (res.news.length > MAX_NEWS) res.news.splice(0, res.news.length - MAX_NEWS);
}

/** Toasts for the player: a new shortage. */
function playerNews(state: GameState): void {
  const p = state.player;
  const cr = p ? state.resources!.countries[p] : undefined;
  if (!p || !cr) return;
  for (let r = 0; r < NR; r++) {
    const extra = cr.short[r] - cr.short0[r];
    const flag = extra >= 0.05;
    const was = (cr.warned ?? 0) & (1 << r);
    if (flag && !was) {
      cr.warned = (cr.warned ?? 0) | (1 << r);
      const text = `${RESOURCES[r].name} shortage: ${Math.round(cr.short[r] * 100)}% of what we need is missing`;
      news(state, { day: state.day, country: p, resource: RES_IDS[r], kind: 'shortage', text, ai: false });
      pushEvent(state, { day: state.day, country: p, kind: 'trade', text });
    } else if (!flag && was && extra < 0.02) cr.warned = (cr.warned ?? 0) & ~(1 << r);
  }
}

// ---------------------------------------------------------------- policy (orders, AI)

/** Sets an export ban / tariff. Buyers who lose supply because of a new ban think less of us. */
export function setPolicy(state: GameState, c: string, r: number, ban: boolean | undefined, tariff: number | undefined, ai: boolean): string | null {
  const res = state.resources;
  const cr = res?.countries[c];
  if (!res || !cr) return 'Resources and trade are off';
  const def = RESOURCES[r];
  if (ban !== undefined && !!cr.ban[r] !== ban) {
    cr.ban[r] = ban ? 1 : 0;
    if (ban) {
      cr.banDay[r] = state.day;
      for (const [buyer, amt] of cr.to[r]) {
        const bi = res.countries[buyer];
        if (!bi || bi.dem[r] <= 0) continue;
        const share = amt / bi.dem[r];
        changeRelationValue(state, c, buyer, -Math.min(R.banRelationHitMax, 2 + 20 * share));
      }
    }
    const text = ban ? `${nameOf(state, c)} bans ${def.name.toLowerCase()} exports` : `${nameOf(state, c)} lifts its ban on ${def.name.toLowerCase()} exports`;
    news(state, { day: state.day, country: c, resource: def.id, kind: ban ? 'ban' : 'lift', text, ai });
  }
  if (tariff !== undefined && Number.isFinite(tariff)) {
    const t = clamp(Math.round(tariff), 0, R.tariffMax);
    if (t !== cr.tariff[r]) {
      cr.tariff[r] = t;
      news(state, { day: state.day, country: c, resource: def.id, kind: 'tariff', text: `${nameOf(state, c)}: export tax on ${def.name.toLowerCase()} ${t}%`, ai });
    }
  }
  return null;
}

export function applyResourceOrder(state: GameState, o: ResourceOrder): string | null {
  if (o.kind === 'build_site') {
    const i = SITE_INDEX.get(o.site);
    if (i === undefined || !state.resources?.sites) return 'No such site';
    const why = canBuildSite(state, o.country, i);
    if (why) return why;
    startSiteProject(state, o.country, i);
    return null;
  }
  const r = RES_INDEX[o.resource];
  if (r === undefined) return 'Unknown resource';
  return setPolicy(state, o.country, r, o.ban, o.tariff, false);
}

function rngFor(state: GameState, c: string, k: number) {
  return seedRng(hashSeeds(state.seed, state.day, state.countries[c]?.aiSeed ?? hashString(c), k));
}

/** Computer-run countries: food export bans in a price spike, trade deals with suppliers, lifting sanctions that starve them. */
export function aiResources(state: GameState): void {
  const res = state.resources!;
  const A = R.ai;
  for (const c of Object.keys(res.countries).sort()) {
    if (!isAi(state, c) || !state.countries[c].econ) continue;
    const cr = res.countries[c];
    const econ = state.countries[c].econ!;
    // 1. Food export bans when grain prices spike (like the rice and wheat bans of 2008 and 2022–23).
    if (cr.ban[FOOD]) {
      const months = (state.day - cr.banDay[FOOD]) / 30.4;
      if (res.idx[FOOD] < A.liftBanPrice && months >= A.minBanMonths && nextFloat(rngFor(state, c, 93)) < A.liftChance) setPolicy(state, c, FOOD, false, undefined, true);
    } else if (res.idx[FOOD] >= A.foodBanPrice && cr.exp[FOOD] > 0 && econ.incomeGroup !== 'high' && nextFloat(rngFor(state, c, 92)) < A.foodBanChance) {
      setPolicy(state, c, FOOD, true, undefined, true);
    }
    // Other bans (none chosen by the AI) are lifted when prices are back to normal.
    for (let r = 0; r < NR; r++) {
      if (r === FOOD || !cr.ban[r]) continue;
      if (res.idx[r] < A.liftBanPrice && nextFloat(rngFor(state, c, 94 + r)) < A.liftChance / 3) setPolicy(state, c, r, false, undefined, true);
    }
    const d = state.diplomacy;
    if (!d) continue;
    // 2. A new shortage: look for a trade deal with a supplier we can still buy from.
    let worst = -1;
    let worstExtra = 0;
    for (let r = 0; r < NR; r++) {
      // Only shortages that matter for this economy (tiny users of a resource do not chase deals).
      const extra = (cr.short[r] - cr.short0[r]) * (r === FOOD ? 1 : dependence(state, c, r));
      if (extra > worstExtra) ((worst = r), (worstExtra = extra));
    }
    if (worst < 0 || worstExtra < A.dealShortage) continue;
    if (nextFloat(rngFor(state, c, 101)) < A.dealChance) {
      const cands = Object.keys(res.countries)
        .filter((x) => x !== c && res.countries[x].exp[worst] > 0 && !res.countries[x].ban[worst] && !tradeDeal(state, c, x) && !sanction(state, c, x) && !sanction(state, x, c) && isAi(state, x))
        .sort((a, b) => res.countries[b].exp[worst] - res.countries[a].exp[worst] || a.localeCompare(b))
        .slice(0, 3);
      for (const x of cands) {
        if (d.tradeDeals.filter((t) => t.a === c || t.b === c).length >= DIPLO.ai.maxDeals) break;
        const theirs = evaluateProposal(state, c, x, 'trade_deal');
        if (!theirs.accept) continue;
        propose(state, c, x, 'trade_deal', true);
        news(state, { day: state.day, country: c, resource: RES_IDS[worst], kind: 'deal', text: `${nameOf(state, c)} signs a trade deal with ${nameOf(state, x)} to buy ${RESOURCES[worst].name.toLowerCase()}`, ai: true });
        break;
      }
    }
    // 3. Our own sanctions starve us of something vital: lift them (not on an enemy at war).
    if ((worst === OIL || worst === FOOD || worst === GAS) && worstExtra >= A.liftSanctionShortage && nextFloat(rngFor(state, c, 103)) < A.liftSanctionChance) {
      const mine = d.sanctions.filter((s) => s.by === c && res.countries[s.target]?.exp[worst] === 0 && (res.countries[s.target]?.prod[worst] ?? 0) > (res.countries[s.target]?.dem[worst] ?? 0) * 1.1);
      const enemies = new Set<string>();
      for (const w of state.wars) if (w.mil && !w.mil.ended) for (const [a, b] of [[w.mil.sideA, w.mil.sideB], [w.mil.sideB, w.mil.sideA]]) if (a.includes(c)) b.forEach((x) => enemies.add(x));
      const s = mine.filter((x) => !enemies.has(x.target)).sort((a, b) => (res.countries[b.target].prod[worst] ?? 0) - (res.countries[a.target].prod[worst] ?? 0))[0];
      if (s && !liftSanctions(state, c, s.target, true)) news(state, { day: state.day, country: c, resource: RES_IDS[worst], kind: 'lift_sanctions', text: `${nameOf(state, c)} lifts sanctions on ${nameOf(state, s.target)} to get ${RESOURCES[worst].name.toLowerCase()}`, ai: true });
    }
  }
}

// ---------------------------------------------------------------- helpers for projects and screens

/**
 * Deposits of a province: per resource, its share of the start owner's national output and the output now.
 * Rework 5b: from the province's sites where the country has sites (`listed` = a discovered site here); the old
 * province shares only for the fallback pairs (chips, producers without sites).
 */
export function provinceDeposits(state: GameState, prov: number): { r: number; share: number; listed: boolean; units: number }[] {
  const res = state.resources;
  if (!res) return [];
  const g = geo(state);
  const o = g.owner0[prov];
  const base = res.countries[o]?.prod0;
  if (!base) return [];
  const out: { r: number; share: number; listed: boolean; units: number }[] = [];
  const here = res.sites ? sitesIn(prov).filter((i) => res.sites![i].discovered) : [];
  for (let r = 0; r < NR; r++) {
    if (fromSites(state, o, r)) {
      const mine = here.filter((i) => RES_INDEX[SITES[i].resource] === r);
      if (!mine.length) continue;
      let u = 0;
      for (const i of mine) u += siteOutput(state, i);
      out.push({ r, share: base[r] > 0 ? u / base[r] : 0, listed: true, units: u * warFactor(state, prov, o) * siteCapFactor(state, r) });
      continue;
    }
    const s = g.share[r][prov];
    if (!s || !base[r]) continue;
    out.push({ r, share: s, listed: g.listed[r][prov] > 0, units: base[r] * s * provFactor(state, prov, o) * res.cap[r] });
  }
  return out.sort((a, b) => b.units * unitValue(b.r) - a.units * unitValue(a.r));
}

/** A mine or wells project needs a discovered oil, gas, coal, iron or mineral site in the province. */
export function hasDeposit(state: GameState, prov: number): boolean {
  const res = state.resources;
  if (!res?.sites) return false;
  return sitesIn(prov).some((i) => res.sites![i].discovered && RESOURCES[RES_INDEX[SITES[i].resource]].extractive && SITES[i].resource !== 'food');
}

/** The main resource of a province for the map mode: named deposit (strong) or the country's main product (faint). */
export function provinceMainResource(state: GameState, prov: number): { r: number; listed: boolean } | null {
  const d = provinceDeposits(state, prov);
  if (!d.length) return null;
  const listed = d.filter((x) => x.listed && RESOURCES[x.r].extractive);
  if (listed.length) return { r: listed[0].r, listed: true };
  const chips = d.find((x) => RESOURCES[x.r].id === 'chips' && x.listed);
  if (chips) return { r: chips.r, listed: true };
  return null;
}

/** A country's biggest net export by value (or null). */
export function mainExport(state: GameState, c: string): number | null {
  const cr = state.resources?.countries[c];
  if (!cr) return null;
  let best = -1;
  let bv = 0;
  for (let r = 0; r < NR; r++) {
    const v = cr.exp[r] * unitValue(r);
    if (v > bv) ((bv = v), (best = r));
  }
  return best >= 0 ? best : null;
}

export { unitValue as resourceUnitValue, RES_BY_ID as RESOURCE_BY_ID };
