// Stage 6 navy and air force state (design §3.6). Plain JSON so it saves with the game.

/**
 * Rework 7c: missions work over one air region. defend = guard a region of your own (or an ally's) sky;
 * superiority = fight for the sky over a region (enemy land or your own front); strike = ground support:
 * bomb enemy divisions in the region; naval = over a sea zone.
 */
export type AirMission = 'defend' | 'superiority' | 'strike' | 'naval';

export interface SeaZone {
  id: string;
  name: string;
  lon: number;
  lat: number;
  /** Closed sea (Caspian): fleets cannot sail in or out. */
  closed?: boolean;
  /** Coastal provinces on this zone (sorted). */
  coast: number[];
  /** Rework 7a (real sea areas): 'strait' / 'canal' areas can be closed by whoever rules them. */
  kind?: 'sea' | 'ocean' | 'strait' | 'canal';
  /** Rework 7a: neighbouring areas [area index, km between centres] (fleets sail along these links). */
  links?: [number, number][];
  /** Rework 7a: size of the area (km²). */
  km2?: number;
}

export interface Fleet {
  id: number;
  country: string;
  name: string;
  /** Zone it is in (or left from, while sailing). */
  zone: number;
  /** Home zone (where it returns to repair and when outmatched). */
  home: number;
  /** Sailing: destination zone and days left (days 0 = not sailing). */
  to: number;
  days: number;
  /** Strength in ship points (1 point ≈ US$1 billion a year of navy upkeep at the start, est.). */
  str: number;
  /** Readiness / equipment 0–1 (follows funding and the readiness indicator). */
  eq: number;
  /** Organisation 0–1 (falls in battle; at 0.2 the fleet breaks off and sails home). */
  org: number;
  /** Stays in port: does not fight or count for supremacy, and cannot be attacked. */
  port: boolean;
  /** Days in a naval battle in a row. */
  fighting: number;
  /** Rework 7a: areas still to pass while sailing, [area, days left when it gets there] (last = destination). */
  path?: [number, number][];
  /** Rework 7b: days left when it entered the leg it is sailing now (for drawing it between two areas). */
  d0?: number;
  /** Rework 7b: the area it was in before this one while sailing (for drawing). */
  pz?: number;
}

export interface AirWing {
  id: number;
  country: string;
  name: string;
  /** Air base (province). */
  base: number;
  /** Strength in aircraft points (1 point ≈ US$1 billion a year of air force upkeep at the start, est.). */
  str: number;
  eq: number;
  mission: AirMission;
  /** Country whose airspace it fights over (superiority / strike): the owner of its region. */
  target: string | null;
  /** Rework 7c: air region it works over (−1 / missing = the region of its base, or picked from the target). */
  region?: number;
  /** Sea zone (naval mission), −1 = none. */
  zone: number;
  /** Days in air combat in a row. */
  fighting: number;
}

/** Rework 7c: an air region (a group of touching provinces of one country). */
export interface AirRegion {
  id: string;
  name: string;
  /** Country it was drawn for (the owner of its provinces at the start). */
  country: string;
  /** Provinces, main (most populous) first. */
  provs: number[];
  km2: number;
  lon: number;
  lat: number;
}

export interface NavBuild {
  country: string;
  kind: 'fleet' | 'wing';
  /** Zone (fleet) or province (wing). */
  where: number;
  str: number;
  daysLeft: number;
  payPerMonth: number;
  monthsToPay: number;
  done?: boolean;
}

export interface CountryNavAir {
  /** Price of one ship / aircraft point a month (US$), calibrated so the start costs the start Navy / Air force lines. */
  navyPrice: number;
  airPrice: number;
  /** Navy / Air force line money ÷ upkeep last month. */
  navyFunding: number;
  airFunding: number;
  /** Quality from techs (recomputed monthly). */
  navyQ: number;
  airQ: number;
  /** Air range in km (tankers extend it). */
  range: number;
  /** Share of enemy air power stopped by ground air defence (techs). */
  adCut: number;
  /** Ground air defence points (from the defence budget, est.). */
  ad: number;
  /** Ship / aircraft points waiting to become a new fleet / wing (no fleet left). */
  navyPool: number;
  airPool: number;
  /** Blockaded share of the coastal economy and bombing level (0–1), and their values at the start (neutral start). */
  blockade: number;
  blockade0: number;
  bombed: number;
  /** Procurement instalments for new fleets / wings this month (US$). */
  pay: number;
  /** Start strength (points), for the size of new fleets / wings. */
  navy0: number;
  air0: number;
}

export interface NavLogEntry {
  seq: number;
  day: number;
  kind: 'naval_battle' | 'landing_blocked' | 'air_battle';
  /** Zone (naval) or province (landing) or −1. */
  where: number;
  winner: string;
  loser: string;
}

export interface NavAirState {
  zones: SeaZone[];
  /** Sea link "a|b" (a < b) → zone index. */
  linkZone: Record<string, number>;
  /** Coastal province → zone index (sparse). */
  provZone: Record<string, number>;
  /** Province label points (rounded), for air ranges. */
  plon: number[];
  plat: number[];
  fleets: Fleet[];
  wings: AirWing[];
  builds: NavBuild[];
  nextId: number;
  countries: Record<string, CountryNavAir>;
  /** Naval power per zone per country (refreshed daily). */
  zp: Record<string, Record<string, number>>;
  /** Air power over each country's airspace per country (refreshed daily; rework 7c: the sum of its regions). */
  ap: Record<string, Record<string, number>>;
  /** Rework 7c: air regions, the region of each province, and air power per region per country (daily). */
  regions?: AirRegion[];
  provRegion?: number[];
  ar?: Record<string, Record<string, number>>;
  log: NavLogEntry[];
  logSeq: number;
  /** Rework 7a: closed straits / canals: area index → the country that closed it. */
  closed?: Record<string, string>;
  stats: { navalBattles: number; landingsBlocked: number; airDays: number; strikes: number };
}
