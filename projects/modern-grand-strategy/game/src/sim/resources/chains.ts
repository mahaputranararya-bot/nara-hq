// Rework 5d (design v0.3 §3.6): simple production chains. A processing building turns raw output into a
// processed good worth more:
//
//   Oil refinery: crude oil → fuel ×1.6     Smelter: mineral ore → refined metal ×3.0
//   Steel mill: iron ore (+ coking coal) → steel ×2.5     (Chip factory: chips, its own resource, unchanged)
//
// - Input rule: a plant of level L needs L × its input a month. All plants of one kind in a country share one
//   pool: home output first, then imports at the world price (an import costs 10% extra on top). Imports reach
//   only as far as the market lets them (the country's unmet share of that resource: sanctions, blockades,
//   wars, bans). No input → the plant idles (shown in red in the UI).
// - Value: the plant's value added a year = processed value (× the multiplier) − the input bought, at today's
//   world price. It is a lasting level of GDP (arrives over 6 months, like export earnings) and the state takes
//   its tax share. Processing jobs: −0.05 unemployment points per fed level (national cap −0.5).
// - Industry use: home steel cuts building costs (up to 10% when home steel is worth 0.5% of GDP); home fuel
//   (refined from home crude) covers part of the oil use, so oil shortages hurt less.
// - Simplification (game rule): the raw input is not taken out of the world market (raw exports stay as they
//   are); only the value added is booked. Numbers are game estimates, not real plant data.
import type { GameState } from '../state';
import { clamp } from '../util';
import { RES_INDEX, RESOURCES, type ResourceId } from './data';

export interface ChainDef {
  building: string;
  input: ResourceId;
  /** Second input as a share of the main input's value (steel: coking coal). */
  extra?: { r: ResourceId; share: number };
  product: string;
  /** Short words for the processed good ("refined metal"). */
  good: string;
  mult: number;
  /** Raw input a level uses, US$ billions a year at the start price. */
  inputBnPerLevel: number;
}

export const CHAINS: ChainDef[] = [
  { building: 'refinery', input: 'oil', product: 'Fuel (petrol, diesel, jet fuel)', good: 'fuel', mult: 1.6, inputBnPerLevel: 1.0 },
  { building: 'smelter', input: 'minerals', product: 'Refined metal (nickel, copper, aluminium)', good: 'refined metal', mult: 3.0, inputBnPerLevel: 0.15 },
  { building: 'steel_mill', input: 'iron', extra: { r: 'coal', share: 0.4 }, product: 'Steel', good: 'steel', mult: 2.5, inputBnPerLevel: 0.5 },
];
export const CHAIN_BY_BUILDING: Record<string, ChainDef> = Object.fromEntries(CHAINS.map((c) => [c.building, c]));
/** The chain that takes a raw resource (for "this nickel can go to a smelter: ×3 value"). */
export const CHAIN_BY_INPUT: Partial<Record<ResourceId, ChainDef>> = Object.fromEntries(CHAINS.map((c) => [c.input, c]));

export const CHAIN_RULES = {
  importExtra: 0.1,
  /** Value added → GDP level: months to arrive. */
  smoothMonths: 6,
  /** State's tax share of the value added (company tax, royalties; game estimate). */
  taxShare: 0.15,
  jobsPerLevel: -0.05,
  jobsCap: -0.5,
  steelCutMax: 0.1,
  /** Home steel worth this share of GDP gives the full cost cut. */
  steelFullShareGdp: 0.005,
  /** Below this fed share a plant counts as idle (Desk card, red in the UI). */
  idleBelow: 0.5,
  /** Desk "buy through middlemen": imports count as fully available, at 25% extra, for this many days. */
  helpDays: 365,
  helpExtra: 0.25,
};

export interface ChainPlant {
  building: string;
  /** Total levels in the country (open plants). */
  levels: number;
  /** Input needed, from home, from imports (units a year, national unit). */
  need: number;
  home: number;
  imported: number;
  /** Share of the need that was met (0–1). */
  fed: number;
  /** Processed value and value added a year (US$). */
  value: number;
  added: number;
}

export interface ChainCountry {
  plants: ChainPlant[];
  /** Value added a year (US$) and its smoothed level (share of GDP). */
  added: number;
  lvl: number;
  /** Level already booked as growth (the growth term is the monthly change). */
  lvlPrev?: number;
  jobs: number;
  steelCut: number;
  /** Share of oil use covered by fuel refined from home crude (0–1). */
  fuelCover: number;
  tax: number;
  /** Day until which the Desk's import help runs, per building. */
  help?: Record<string, number>;
}

const unitValue = (r: number) => RESOURCES[r].valuePerUnitBn * 1e9;
function priceRatio(state: GameState, r: number): number {
  if (r === RES_INDEX.oil) return state.world.oil / state.world.oil0;
  return state.resources?.idx[r] ?? 1;
}

/** Levels of a processing building a country has open (sum over its provinces). */
export function chainLevels(state: GameState, country: string, building: string): number {
  let L = 0;
  for (const i of state.countries[country]?.econ?.provinces ?? []) {
    const p = state.provinces[i];
    if (p.controller !== country) continue;
    L += p.econ?.buildings?.[building] ?? 0;
  }
  return L;
}

/** Input per level, units a year in the resource's national unit. */
export function inputPerLevel(def: ChainDef): number {
  return (def.inputBnPerLevel * 1e9) / unitValue(RES_INDEX[def.input]);
}

/**
 * Feeds one chain for a country with `levels` levels (also used by the preview with one more level).
 * Home output first, then imports as far as the market allows.
 */
export function feedChain(state: GameState, country: string, def: ChainDef, levels: number): ChainPlant {
  const cr = state.resources?.countries[country];
  const r = RES_INDEX[def.input];
  const need = levels * inputPerLevel(def);
  const out: ChainPlant = { building: def.building, levels, need, home: 0, imported: 0, fed: levels > 0 ? 0 : 1, value: 0, added: 0 };
  if (!cr || levels <= 0) return out;
  const help = (cr.chain?.help?.[def.building] ?? -1) >= state.day;
  const one = (x: number, n: number) => {
    const home = Math.min(n, Math.max(0, cr.prod[x]));
    const avail = help ? 1 : clamp(1 - (cr.short[x] ?? 0), 0, 1);
    return { home, imported: (n - home) * avail };
  };
  const a = one(r, need);
  let fed = need > 0 ? (a.home + a.imported) / need : 1;
  let extraCost = 0;
  if (def.extra) {
    const x = RES_INDEX[def.extra.r];
    const n2 = (def.extra.share * need * unitValue(r)) / unitValue(x);
    const b = one(x, n2);
    const f2 = n2 > 0 ? (b.home + b.imported) / n2 : 1;
    fed = Math.min(fed, f2);
    extraCost = n2 * fed * unitValue(x) * priceRatio(state, x);
  }
  // Inputs used in proportion to the fed share (a plant short of coal also leaves ore unused).
  const scale = need > 0 && a.home + a.imported > 0 ? (fed * need) / (a.home + a.imported) : 0;
  out.home = a.home * scale;
  out.imported = a.imported * scale;
  out.fed = fed;
  const pr = unitValue(r) * priceRatio(state, r);
  const used = out.home + out.imported;
  out.value = used * pr * def.mult;
  const premium = CHAIN_RULES.importExtra + (help ? CHAIN_RULES.helpExtra : 0);
  out.added = Math.max(0, out.value - used * pr - out.imported * pr * premium - extraCost);
  return out;
}

/** Monthly (after trade): feeds every chain of every country and sets the effects read by applyEffects. */
export function chainsMonthly(state: GameState): void {
  const res = state.resources;
  if (!res) return;
  for (const c of Object.keys(res.countries).sort()) {
    const cr = res.countries[c];
    const econ = state.countries[c]?.econ;
    if (!econ) continue;
    const old = cr.chain;
    const plants: ChainPlant[] = [];
    let added = 0;
    let L = 0;
    let steelValue = 0;
    let homeFuel = 0;
    for (const def of CHAINS) {
      const levels = chainLevels(state, c, def.building);
      if (!levels) continue;
      const p = feedChain(state, c, def, levels);
      plants.push(p);
      added += p.added;
      L += levels * p.fed;
      if (def.building === 'steel_mill') steelValue += p.value;
      if (def.building === 'refinery') homeFuel += p.home;
    }
    if (!plants.length && !old) continue;
    const Y = Math.max(1, econ.gdp);
    const lvl0 = old?.lvl ?? 0;
    const oilUse = cr.dem[RES_INDEX.oil];
    cr.chain = {
      plants,
      added,
      lvl: lvl0 + (added / Y - lvl0) / CHAIN_RULES.smoothMonths,
      jobs: Math.max(CHAIN_RULES.jobsCap, CHAIN_RULES.jobsPerLevel * L),
      steelCut: CHAIN_RULES.steelCutMax * clamp(steelValue / (CHAIN_RULES.steelFullShareGdp * Y), 0, 1),
      fuelCover: oilUse > 0 ? clamp(homeFuel / oilUse, 0, 1) : 0,
      tax: CHAIN_RULES.taxShare * added,
      lvlPrev: old?.lvlPrev ?? 0,
      help: old?.help,
    };
  }
}

/** The country's plant of a chain this month (null = none built). */
export function chainPlant(state: GameState, country: string, building: string): ChainPlant | null {
  return state.resources?.countries[country]?.chain?.plants.find((p) => p.building === building) ?? null;
}

/** Building cost multiplier from home steel (1 = no cut). */
export function steelCostFactor(state: GameState, country: string): number {
  return 1 - (state.resources?.countries[country]?.chain?.steelCut ?? 0);
}

export interface ChainPreview {
  def: ChainDef;
  levels: number;
  /** Now and with one more level. */
  now: ChainPlant;
  after: ChainPlant;
  /** Extra value added a year, its tax, jobs (unemployment points). */
  addedPerYear: number;
  taxPerYear: number;
  jobs: number;
  /** Share of the extra input that comes from home output. */
  homeShare: number;
  inputName: string;
}

/** What one more level of a processing building would do for the country (for the Build card). */
export function previewChain(state: GameState, country: string, building: string): ChainPreview | null {
  const def = CHAIN_BY_BUILDING[building];
  if (!def || !state.resources?.countries[country]) return null;
  const levels = chainLevels(state, country, building);
  const now = feedChain(state, country, def, levels);
  const after = feedChain(state, country, def, levels + 1);
  const added = after.added - now.added;
  const dh = after.home - now.home;
  const du = after.home + after.imported - (now.home + now.imported);
  const L0 = levels * now.fed;
  const L1 = (levels + 1) * after.fed;
  const jobsOld = Math.max(CHAIN_RULES.jobsCap, CHAIN_RULES.jobsPerLevel * L0);
  const jobsNew = Math.max(CHAIN_RULES.jobsCap, CHAIN_RULES.jobsPerLevel * L1);
  return {
    def,
    levels,
    now,
    after,
    addedPerYear: added,
    taxPerYear: CHAIN_RULES.taxShare * added,
    jobs: jobsNew - jobsOld,
    homeShare: du > 0 ? clamp(dh / du, 0, 1) : 0,
    inputName: RESOURCES[RES_INDEX[def.input]].name.toLowerCase(),
  };
}
