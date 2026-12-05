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
}
