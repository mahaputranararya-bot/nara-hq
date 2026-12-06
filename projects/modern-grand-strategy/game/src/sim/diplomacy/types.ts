// Stage 5 diplomacy state (design §3.5, §3.8). Plain JSON so it saves with the game.
import type { Term } from '../util';

export type ProposalKind = 'alliance' | 'trade_deal' | 'lift_sanctions';

/** A bilateral trade deal (a < b). */
export interface TradeDeal {
  a: string;
  b: string;
  since: number;
}

/** Sanctions of one country on another. `start` = in force on 1 January 2025 (neutral start). */
export interface Sanction {
  by: string;
  target: string;
  since: number;
  start?: boolean;
}

/** An ongoing effort to improve relations (envoys, visits). */
export interface Effort {
  country: string;
  target: string;
  since: number;
}

/** A fixed relation part from the start data (rivalry or informal security partner). */
export interface FixedRelation {
  value: number;
  label: string;
  kind: 'rivalry' | 'partner';
}

/** The answer to a proposal, with the "why" breakdown the UI can show. */
export interface DiploAnswer {
  uid: number;
  day: number;
  from: string;
  to: string;
  kind: ProposalKind;
  accepted: boolean;
  score: number;
  terms: Term[];
}

export type DiploLogKind =
  | 'justify'
  | 'war_declared'
  | 'peace'
  | 'alliance'
  | 'alliance_ended'
  | 'trade_deal'
  | 'trade_deal_ended'
  | 'sanctions'
  | 'sanctions_lifted'
  | 'incident';

export interface DiploLogItem {
  seq: number;
  day: number;
  kind: DiploLogKind;
  a: string;
  b: string;
  text: string;
  /** true when a computer-run country decided it. */
  ai: boolean;
}

/** Per-country numbers refreshed every month (for the AI, reports and the UI). */
export interface CountryDiplo {
  /** Military power (abstract points from divisions, strength, equipment and quality). */
  power: number;
  /** Highest threat score from a neighbour (§3.8) and who it comes from. */
  threat: number;
  threatFrom: string | null;
  /** War weariness per war id (grows each month at war). */
  weariness: Record<string, number>;
  /** Start values of the sanctions effects (so 1 January 2025 stays neutral). */
  sanctionHit0: number;
  sanctionCost0: number;
  sanctionShare0: number;
}

export interface DiplomacyState {
  /** Countries linked by land or a short sea crossing (from the war map). */
  neighbours: Record<string, string[]>;
  /** Rivalries and partners from data/diplomacy.json, by pair key "A|B". */
  fixed: Record<string, FixedRelation[]>;
  tradeDeals: TradeDeal[];
  sanctions: Sanction[];
  efforts: Effort[];
  /** No AI war between these two until `until` (after a peace). */
  truces: { a: string; b: string; until: number }[];
  countries: Record<string, CountryDiplo>;
  answers: DiploAnswer[];
  nextUid: number;
  log: DiploLogItem[];
  logSeq: number;
  /** Day of the last war an AI country declared (world cooldown). */
  lastAiWarDay: number;
  /** Wars declared by AI countries (for reports and tests). */
  aiWars: { day: number; a: string; b: string; war: string; justified: boolean }[];
  stats: { aiWars: number; peaceDeals: number; alliances: number; tradeDeals: number; sanctions: number; justifications: number };
  /** Wars the AI already reacted to (sanctions on the attacker). */
  reacted?: string[];
  /** Bumped on every change of deals/sanctions (cache key). */
  rev: number;
}
