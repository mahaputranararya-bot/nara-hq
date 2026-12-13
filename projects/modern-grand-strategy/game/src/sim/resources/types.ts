// Stage 6 step 3: resources and trade state. Plain JSON so it saves with the game.
// Arrays "per resource" follow RES_IDS (oil, gas, coal, iron, minerals, food, chips).
import type { Term } from '../util';
import type { ChainCountry } from './chains';

/** Why an importer cannot buy from part of the world's export supply (shares of that supply, 0–1). */
export interface ShortWhy {
  sanctions: number;
  war: number;
  blockade: number;
  bans: number;
  /** Share of the world's demand that went unmet (tight market). */
  tight: number;
}

export interface CountryRes {
  /** Calibration so the start matches the data (production per unit of raw province output). */
  k: number[];
  /** Production in the data (units a year) and the start use after balancing the world. */
  prod0: number[];
  dem0: number[];
  /** This month (units a year): production, demand, imports, exports, production sold (home + exports). */
  prod: number[];
  dem: number[];
  imp: number[];
  exp: number[];
  sold: number[];
  sold0: number[];
  /** Unmet share of demand (0–1) now and at the start (the start is neutral). */
  short: number[];
  short0: number[];
  /** Share of production that found no buyer (export bans, sanctions, blockades). */
  unsold: number[];
  /** Policy: export ban (0/1) and export tariff in % per resource; day of the last ban. */
  ban: number[];
  tariff: number[];
  banDay: number[];
  /** Top 3 partners per resource: [country, units a year]. */
  from: [string, number][][];
  to: [string, number][][];
  why: (ShortWhy | null)[];
  /** Net resource export value at the start (US$ a year), the smoothed level effect and processing at home (shares of GDP). */
  net0: number;
  net: number;
  lvl: number;
  proc: number;
  /** Effects this month. */
  growth: number;
  terms: Term[];
  /** Approval change (all groups) and stability change from shortages. */
  mood: number;
  stab: number;
  /** Land combat factor from fuel shortages (1 = none). */
  mil: number;
  /** Export duties this month (US$ a year). */
  duties: number;
  /** Rework 5d: production chains this month (processing plants, value added, jobs, steel and fuel). */
  chain?: ChainCountry;
  /** Bit per resource: the player was told about a shortage. */
  warned?: number;
}

export interface ResNewsItem {
  seq: number;
  day: number;
  country: string;
  resource: string;
  kind: 'ban' | 'lift' | 'tariff' | 'shortage' | 'deal' | 'lift_sanctions' | 'site_low' | 'site_found';
  text: string;
  ai: boolean;
}

export interface ResourcesState {
  /** Rework 7a: average extra sea distance (share) of traded volume per resource, from closed straits. */
  detour?: number[];
  /** World price index per resource (1 = start price). */
  idx: number[];
  /** Last month's index (for food price inflation). */
  prev: number[];
  /** Capacity multiplier per resource (trend + investment when prices are high). */
  cap: number[];
  /** World demand ÷ available supply at the start (the start price is neutral). */
  ratio0: number[];
  /** The oil price's own random walk (US$); the oil price = walk × oil index. */
  walk: number;
  /** World production, demand and unmet demand this month (units a year). */
  worldProd: number[];
  worldDem: number[];
  worldShort: number[];
  /** Monthly price index history (oldest first) and the month index of each entry. */
  hist: number[][];
  histT: number[];
  /** Before rework 5b: mines and wells as extra output share per province (0.2 per mine). Old saves only; folded into `k` on load. */
  mine?: Record<string, number>;
  /** Rework 5b: resource sites, same order as data/sites.json (SITES). Missing = an old save before migration. */
  sites?: SiteState[];
  countries: Record<string, CountryRes>;
  news: ResNewsItem[];
  newsSeq: number;
  /** Oil and gas rents (% GDP, World Bank) used for countries not in the table. */
  rents: Record<string, [number, number]>;
  /** Owner of each province on the day resources started (deposits belong to the land, shares of that owner's output). */
  owner0: string[];
}

/** Rework 5b: the changing part of one resource site (the fixed part is SITES[i] from data/sites.json). */
export interface SiteState {
  id: string;
  /** Extraction level 0–5 (0 = found but not built). */
  level: number;
  /** Reserve left and at the start, in the resource's reserve unit (null = food, no reserve). */
  reserve: number | null;
  startReserve: number | null;
  /** 0.6–1.4: how cheap the site is to work (higher = more output per level, lower cost). */
  quality: number;
  discovered: boolean;
  /** 0–1: damage (strikes, item 9); 1 for now. */
  condition: number;
  /** Base rate: output of one level at quality 1 and full transport and power (calibrated at the start). */
  rate: number;
  /** Times a survey looked for it (each halves the next chance). */
  surveys: number;
  /** The "10 years left" warning was given. */
  warned?: boolean;
  /** Day a survey found it. */
  foundDay?: number;
  /** Rework 5d: Desk cards already shown about this site (each once). */
  deskCards?: string[];
}
