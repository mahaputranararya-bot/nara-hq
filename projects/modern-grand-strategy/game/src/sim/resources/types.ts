// Stage 6 step 3: resources and trade state. Plain JSON so it saves with the game.
// Arrays "per resource" follow RES_IDS (oil, gas, coal, iron, minerals, food, chips).
import type { Term } from '../util';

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
  /** Bit per resource: the player was told about a shortage. */
  warned?: number;
}

export interface ResNewsItem {
  seq: number;
  day: number;
  country: string;
  resource: string;
  kind: 'ban' | 'lift' | 'tariff' | 'shortage' | 'deal' | 'lift_sanctions';
  text: string;
  ai: boolean;
}

export interface ResourcesState {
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
  /** Mines and wells: extra output share per province (0.2 per mine). */
  mine: Record<string, number>;
  countries: Record<string, CountryRes>;
  news: ResNewsItem[];
  newsSeq: number;
  /** Oil and gas rents (% GDP, World Bank) used for countries not in the table. */
  rents: Record<string, [number, number]>;
  /** Owner of each province on the day resources started (deposits belong to the land, shares of that owner's output). */
  owner0: string[];
}
