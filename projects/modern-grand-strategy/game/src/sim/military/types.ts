// Stage 4 land war state (design §3.6, §3.11). Plain JSON so it saves with the game.

export type Terrain = 'plains' | 'hills' | 'mountains' | 'forest' | 'jungle' | 'desert' | 'marsh' | 'urban';
export type UnitType = 'infantry' | 'mechanised' | 'armour' | 'artillery' | 'special_forces';
/** 'ceasefire' (Stage 5): the war ends on the current lines; occupied land stays occupied, owners unchanged. */
export type PeaceDeal = 'white_peace' | 'take_occupied' | 'reparations' | 'ceasefire';
export type WarReason = 'claim' | 'threat' | 'ally_request';

/** The static map (scripts/build-military-map.ts → public/data/military-map.json). */
export interface MilitaryMapInput {
  adj: number[][];
  /** [a, b, km] naval crossings. */
  sea: [number, number, number][];
  terrain: string[];
  lon: number[];
  lat: number[];
  capitals: Record<string, number>;
  /** Rework 7a: real sea areas (public/data/sea-areas.json), loaded next to the war map. */
  seaAreas?: SeaAreasInput;
  /** Rework 7c: air regions (public/data/air-regions.json), loaded next to the war map. */
  airRegions?: AirRegionsInput;
}

/** Rework 7c: the air-region file (scripts/build-air-regions.ts). */
export interface AirRegionsInput {
  regions: { id: string; name: string; country: string; provs: number[]; km2: number; lon: number; lat: number }[];
  /** Province → region index. */
  provRegion: number[];
}

/** Rework 7a: the sea-area file (scripts/build-sea-areas.ts). */
export interface SeaAreasInput {
  areas: { id: string; name: string; kind: 'sea' | 'ocean' | 'strait' | 'canal'; lon: number; lat: number; km2: number; closed?: boolean; links: [number, number][]; coast: number[] }[];
  /** Coastal province → its main area. */
  provArea: Record<string, number>;
  /** War-map sea crossing "a|b" → the area it crosses. */
  linkArea: Record<string, number>;
  /** Outer rings per area in map units (UI only). */
  shapes?: [number, number][][][];
}

/** The map as kept in the state: land + sea neighbours in one list (sea marked). */
export interface MilMap {
  /** Neighbours per province: [province, km, sea ? 1 : 0]. */
  nb: [number, number, number][][];
  terrain: Terrain[];
  capitals: Record<string, number>;
}

export interface Division {
  id: number;
  country: string;
  type: UnitType;
  /** Province it stands in. */
  prov: number;
  /** 0–1 of full size. */
  str: number;
  org: number;
  /** Equipment level 0–1. */
  eq: number;
  /** Provinces still to walk through (path[0] = next). */
  path: number[];
  /** km walked towards path[0]. */
  prog: number;
  /** Days without moving (dig-in). */
  dig: number;
  /** Days in a battle in a row (for tests and the UI). */
  fighting: number;
}

export interface Recruiting {
  country: string;
  type: UnitType;
  prov: number;
  daysLeft: number;
  /** Paid each month from the defence procurement line, US$. */
  payPerMonth: number;
  monthsToPay: number;
  built?: boolean;
}

export interface CountryMil {
  /** Recruitable people not in service now. */
  manpower: number;
  /** Price of one "cost unit" a month, US$ (calibrated so the starting army costs the starting defence lines). */
  unitPrice: number;
  /** Fixed quality from defence spending per soldier (estimated), 0.6–1.5. */
  quality: number;
  /** Defence money / army upkeep (last month). */
  funding: number;
  /** Divisions at the start (Stage 6 step 6: caps how far a computer-run country grows its army at war). */
  div0?: number;
  /** Casualties this month and in total (soldiers). */
  lossesMonth: number;
  lossesTotal: number;
  /** Rework 6d: own provinces held by others / others' provinces we hold, last month (military loyalty from war). */
  held?: number;
  taken?: number;
  /** Recruitment instalments booked this month (US$). */
  pay: number;
  /** Reparations: monthly payment (US$, + = pays, − = receives) and months left. */
  reparations: { other: string; perMonth: number; monthsLeft: number }[];
  /** Tax share lost / gained through occupation at the start (neutral start). */
  occLoss0: number;
  occGain0?: number;
  /** Player only: idle divisions defend threatened provinces on their own (undefined = on). */
  autoDefend?: boolean;
  /** Rework 8: player only, "generals advance": the army fights the war on its own like the AI (attacks and
   * offensives on the war goals); undefined = on, false = hold (only auto-defend, if that is on). */
  generals?: boolean;
}

export interface Justification {
  country: string;
  target: string;
  reason: WarReason;
  startDay: number;
  readyDay: number;
}

export interface WarMil {
  /** Side A attacks (declared), side B defends. War leaders are sideA[0] and sideB[0]. */
  sideA: string[];
  sideB: string[];
  startDay: number;
  /** Provinces each side may attack. 'all' = any province of the other side. */
  goalsA: number[] | 'all';
  goalsB: number[] | 'all';
  battlesA: number;
  battlesB: number;
  justified: boolean;
  /** Share of divisions a country sends to this war's fronts (overrides the AI default). */
  commit?: Record<string, number>;
  /** Occupation part of the score at the start (starting wars count only changes since 1 Jan 2025). */
  scoreOffset?: number;
  ended?: { day: number; deal: PeaceDeal; winner: 'A' | 'B' | null };
  /** Rework 8: casualties in this war per side (soldiers). */
  lossA?: number;
  lossB?: number;
  /** Rework 8: sea/air balance of side A (−1…1), refreshed weekly. */
  seaAir?: number;
  /** Rework 9: strike damage points dealt by side A / side B (war score sea/air part). */
  strikeA?: number;
  strikeB?: number;
  /** Rework 8: the score formula of §5.2 is used (scoreOffset is the goals part at the start). */
  v8?: boolean;
  /** Rework 8: war score of side A on the 1st of each month (oldest first, capped at 120). */
  hist?: number[];
  /** Rework 8: monthly snapshots for the War bulletin (provinces of the other side held by A / by B, losses), last 13. */
  snap?: { heldA: number; heldB: number; lossA: number; lossB: number }[];
}

/** Rework 8 (design §5.4): one finished battle, kept for toasts and the War panel. */
export interface BattleReport {
  seq: number;
  day: number;
  prov: number;
  winner: string;
  loser: string;
  attacker?: string;
  defender?: string;
  /** Divisions [attacker, defender] (largest count during the battle). */
  divisions?: [number, number];
  /** Soldiers lost [attacker, defender]. */
  losses?: [number, number];
  result?: 'attacker' | 'defender';
  days?: number;
  why?: string[];
}

/** Rework 8: a battle still going on in a province. */
export interface Fight {
  start: number;
  att: string;
  def: string;
  divs: [number, number];
  loss: [number, number];
  /** Defenders' organisation at the start and now (attack progress = 1 − now / start). */
  org0: number;
  org: number;
  /** Provinces the attackers come from. */
  from: number[];
}

export interface Offer {
  uid: number;
  kind: 'peace' | 'call_to_arms';
  war: string;
  from: string;
  to: string;
  deal?: PeaceDeal;
  /** Who would gain from the deal (the side of the country that keeps provinces / gets paid). */
  winner?: 'A' | 'B' | null;
  day: number;
}

export interface OccupationInfo {
  /** 0–100. */
  resistance: number;
  since: number;
}

export interface MilitaryState {
  map: MilMap;
  divisions: Division[];
  nextDivId: number;
  recruiting: Recruiting[];
  countries: Record<string, CountryMil>;
  /** Relations changes from the base (alliances, blocs), "A|B" with A < B. Base: see relations.ts. */
  relMod: Record<string, number>;
  /** Military alliances and defence pacts (from blocs.json), and other blocs, as member lists. */
  alliances: { id: string; military: boolean; members: string[]; since?: number }[];
  justifications: Justification[];
  offers: Offer[];
  nextOfferUid: number;
  /** Per occupied province (index as string). */
  occupation: Record<string, OccupationInfo>;
  /** Fortification level 0–3 per province (sparse). */
  forts: Record<string, number>;
  /** World tension 0–100 (rises when a nuclear-armed state is pushed hard). */
  tension: number;
  /** Supply per country per province, refreshed weekly for countries at war (sparse). */
  supply: Record<string, Record<string, number>>;
  /** Totals for reports and tests. */
  stats: { battles: number; captures: number; peaceDeals: number };
  /** Recent battle results for the UI (newest last, capped at 60). Rework 8: full battle reports. */
  log?: BattleReport[];
  /** Rework 8: battles going on, per province (index as string). */
  fights?: Record<string, Fight>;
  logSeq?: number;
}
