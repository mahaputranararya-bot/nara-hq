// Stage 3 politics state (design §3.16): leader, elections, laws, fading "mood" terms and events.
// Plain JSON-friendly data, saved with the game. Every field is optional on PoliticsState so saves
// made before Stage 3 still load (politics/stage3.ts fills them in on the first update).

import type { GroupId, IndicatorId } from '../defs';

export interface Leader {
  name: string;
  title: string;
  party: string | null;
  /** Game day they took office (0 = at the start). */
  since: number;
  /** The party (or the name) is our estimate, not real data. */
  estimated?: boolean;
  /** The real date is only known to the month (historical events): show "May 2025". */
  monthOnly?: boolean;
}

export interface ElectionState {
  termMonths: number;
  /** Month index (0 = Jan 2025) of the next election. */
  next: number;
  /** Term or date is a default, not a real schedule. */
  estimated: boolean;
  /** Two main parties when known (the loser hands over to the other). */
  parties?: string[];
  held: number;
  lost: number;
  /** Rework 6a: set when the government type changed (false = the ruling side always wins). Missing = elections.json. */
  competitive?: boolean;
}

/** A fading term on a group's approval target (or on the stability target). Fades in a straight line. */
export interface MoodMod {
  key: string;
  label: string;
  target: GroupId | 'stability';
  value: number;
  months: number;
  left: number;
}

export interface LawState {
  level: number;
  /** Level before the last change, and how far the change has phased in (0–1). */
  from: number;
  progress: number;
  /** The country's starting level: effects are measured against it (neutral start). */
  start: number;
  /** Month index until which the law cannot be changed again. */
  lockedUntil: number;
}

/** Summed effects of all laws now in force, relative to the starting levels. */
export interface LawEffects {
  mood: Partial<Record<GroupId, number>>;
  stability: number;
  growth: number;
  indicators: Partial<Record<IndicatorId, number>>;
  unemployment: number;
  inflation: number;
  pensionCostPct: number;
}

export interface EventMemory {
  /** event id -> month index it last fired. */
  last: Record<string, number>;
  /** category -> month index it last fired. */
  lastCategory: Record<string, number>;
  year: number;
  count: number;
  flags: string[];
  /** Stage 5 placeholder: stored, ignored until diplomacy exists. */
  relations: { with: string; change: number }[];
}

export interface PoliticsExtra {
  govType?: string | null;
  region?: string;
  resourceRents?: number;
  leader?: Leader;
  election?: ElectionState | null;
  laws?: Record<string, LawState>;
  lawFx?: LawEffects;
  mods?: MoodMod[];
  ev?: EventMemory;
  /** Rework 6a: government type, factions, ideology positions, reform, coups and revolutions. */
  gov?: GovState;
  /** Rework 6b: parties and parliament (null = no parties: no elections under this type; missing = older save). */
  parties?: PartiesState | null;
}

/** Rework 6b: one party. */
export interface Party {
  id: string;
  /** "A", "B"... (left to right on the economy axis). */
  letter: string;
  /** Neutral name, e.g. "Party A (centre-left)". */
  name: string;
  /** Real party name when Nara decides on real names (politics-depth.json parties.realNames). */
  realName: string | null;
  colour: string;
  /** Position [economy, authority], -100..100. */
  pos: [number, number];
  /** Core vote (%), updated after each election. */
  base: number;
  /** Vote share now (%, all parties sum to 100). */
  share: number;
  seats: number;
}

/** A change parliament blocked, waiting for a deal with one more party (Desk card). */
export interface PartyDeal {
  party: string;
  /** The blocked order (re-sent with deal: true when the deal is accepted). */
  order: unknown;
  what: string;
  support: number;
  needed: number;
  /** Law step the party asks for (option 2), if any. */
  law: { id: string; to: number } | null;
  /** The faction closest to the party (its voters get the programme). */
  faction: GroupId;
  day: number;
}

export interface PartiesState {
  list: Party[];
  /** Ruling party id. */
  ruling: string;
  /** Ruling party + partners (holds > 50% of seats after an election when it can). */
  coalition: string[];
  /** Month index the ruling party took power. */
  since: number;
  /** Elections the ruling party has won in a row since taking power. */
  terms: number;
  /** Seats in parliament. */
  seats: number;
  /** Times the ruling party changed by election. */
  changes: number;
  /** Target type of a reform the long-ruling party proposes (Desk card), if any. */
  reformOffer?: string | null;
  deal?: PartyDeal | null;
}

/** A fading term on a faction's loyalty (rework 6a). */
export interface LoyaltyTerm {
  key: string;
  label: string;
  value: number;
  months: number;
  left: number;
}

export interface FactionDemandState {
  id: string;
  /** Month index it started and ends. */
  since: number;
  until: number;
  /** The player saw it as a Desk card (only then does ignoring it cost loyalty). */
  carded?: boolean;
}

export interface FactionState {
  /** Share of power (0-1, all factions sum to 1). */
  power: number;
  /** 0-100: the group's approval plus fading terms. */
  loyalty: number;
  terms: LoyaltyTerm[];
  demand: FactionDemandState | null;
  /** Month index of the next demand. */
  nextDemand: number;
  lastDemand?: string;
  /** Position [economy, authority], -100..100. */
  pos: [number, number];
}

export interface ReformState {
  target: string;
  /** Month index it started. */
  start: number;
  months: number;
  done: number;
  /** Started by conceding to a revolution (no checks, no cancel). */
  forced?: boolean;
}

export interface GovChange {
  day: number;
  kind: 'reform' | 'coup' | 'revolution';
  from: string;
  to: string;
}

export interface GovState {
  /** Government type id (data/politics-depth.json govTypes). */
  type: string;
  /** The country has a monarch (monarchy types allowed). */
  monarch: boolean;
  factions: Record<GroupId, FactionState>;
  govPos: [number, number];
  socPos: [number, number];
  strain: number;
  /** Strain at the start (the stability term is measured against it). */
  strain0: number;
  /** Months in a row with stability under the revolution line. */
  lowStab: number;
  reform: ReformState | null;
  coupUntil: number;
  revoUntil: number;
  /** Faction behind the revolution waiting for the player's answer. */
  revoFaction?: GroupId;
  /** Rework 6d: talks with the protest leaders (road 3 "negotiate"): their terms wait on the Desk. */
  protestDeal?: { faction: GroupId; law: { id: string; to: number } | null; day: number; carded?: boolean } | null;
  /** Monthly coup chance last computed (for the UI and tests). */
  coupChance: number;
  history: GovChange[];
}

export interface DepthStats {
  coupAttempts: number;
  coups: number;
  revolutions: number;
  reforms: number;
  typeChanges: number;
  log: { day: number; country: string; kind: 'reform' | 'coup' | 'coup_failed' | 'revolution' | 'revolution_crushed' | 'revolution_deal' | 'revolution_concede' | 'revolution_talks_failed'; from: string; to: string }[];
  /** The player fled after a coup: the country now runs on autopilot (game over screen in 6c). */
  gameOver?: { country: string; day: number; reason: string };
}

export interface PendingEvent {
  uid: number;
  country: string;
  event: string;
  title: string;
  text: string;
  province: number | null;
  day: number;
  /** After this day the option with the highest AI weight is taken. */
  deadline: number;
  options: { id: string; text: string }[];
  /** The player chose "Decide later": shown as the badge, not a popup (kept in saves). */
  deferred?: boolean;
  /** Historical event with a month-only date. */
  monthOnly?: boolean;
}

export interface PoliticsSettings {
  /** Elections, laws and events run. */
  enabled: boolean;
  /** Real 2025 leader changes (events.md §9). Off by default. */
  historicalEvents: boolean;
  maxEventsPlayer: number;
  maxEventsAi: number;
}

/** One political news item. `seq` = 1, 2, 3… in the order added (never reused, even after the cap trims old items). */
export interface NewsItem {
  day: number;
  country: string;
  kind: 'election' | 'leader_change';
  text: string;
  seq?: number;
  /** Historical event with a month-only date: show "May 2025", not the day it fired. */
  monthOnly?: boolean;
}

export interface WorldPolitics {
  settings: PoliticsSettings;
  pending: PendingEvent[];
  nextUid: number;
  /** Historical events already handled. */
  historicalDone: string[];
  /** Counters for tests and the dev report. */
  stats: { elections: number; leaderChanges: number; events: number };
  /** Political history (elections and leader changes, worldwide), newest last, capped. Missing in early Stage 3 saves. */
  news?: NewsItem[];
  /** Number of news items ever added (monotonic; the list itself is capped). Missing in early saves. */
  newsSeq?: number;
  /** Rework 6a: counters of coups, revolutions and type changes worldwide. Missing in older saves. */
  depth?: DepthStats;
}
