// What the simulation needs to start a game. Every economy field is optional: when a figure is
// missing, the engine uses the labelled fallbacks of design.md §3.3–§3.14 and lists the field in
// the country's `estimated` list. `src/sim/scenario.ts` builds this from the processed data files.

import type { TaxId } from './defs';

export interface EconomyScenarioInput {
  name?: string;
  /** Government type from the leaders data (decides approval vs stability as the main score). */
  govType?: string | null;
  /** Gini index (World Bank), for small faction position adjustments (rework 6a). */
  gini?: number | null;
  population?: number | null;
  gdpUsd?: number | null;
  gdpGrowthPct?: number | null;
  inflationPct?: number | null;
  unemploymentPct?: number | null;
  popGrowthPct?: number | null;

  govRevenuePctGdp?: number | null;
  govSpendingPctGdp?: number | null;
  govBalancePctGdp?: number | null;
  govDebtPctGdp?: number | null;
  taxRevenuePctGdp?: number | null;
  /** Interest payments, % of government revenue. */
  interestPctRevenue?: number | null;

  /** Tax structure, % of revenue. */
  taxIncomePctRevenue?: number | null;
  taxGoodsPctRevenue?: number | null;
  taxTradePctRevenue?: number | null;
  socialContribPctRevenue?: number | null;
  /** Personal share of income taxes, 0–1 (rest is corporate). */
  personalIncomeTaxShare?: number | null;
  resourceRentsPctGdp?: number | null;
  /** Oil and gas rents, % GDP (World Bank), for resource output estimates (Stage 6 step 3). */
  oilRentsPctGdp?: number | null;
  gasRentsPctGdp?: number | null;
  /** Real headline rates in %. */
  taxRates?: Partial<Record<TaxId, number | null>>;

  militarySpendPctGdp?: number | null;
  healthSpendPctGdp?: number | null;
  educationSpendPctGdp?: number | null;
  rndSpendPctGdp?: number | null;
  fuelSubsidyPctGdp?: number | null;
  /** Any other budget line with a sourced figure, % of GDP, by line id. */
  lineSharesPctGdp?: Record<string, number>;

  lifeExpectancy?: number | null;
  povertyPct?: number | null;
  urbanPct?: number | null;
  age65PlusPct?: number | null;
  age0to14Pct?: number | null;
  agricultureEmploymentPct?: number | null;
  armedForces?: number | null;

  /** Worldwide Governance Indicators, −2.5…+2.5. */
  politicalStability?: number | null;
  govEffectiveness?: number | null;
  controlOfCorruption?: number | null;

  /** Fields the data itself marks as estimates (shown as "estimated" in game). */
  estimated?: string[];
}

export interface ProvinceScenarioInput {
  name?: string;
  areaKm2?: number | null;
  population?: number | null;
  gdpUsd?: number | null;
  /** 0–1. */
  urbanShare?: number | null;
  /** 1–10. */
  infrastructure?: number | null;
  coastal?: boolean | null;
  estimated?: string[];
}

export type WarKind = 'own_soil' | 'civil' | 'abroad';

export interface WarScenarioInput {
  id: string;
  name?: string;
  participants: { country: string; kind: WarKind }[];
  /** Province names (as in the data) with fighting at the start. */
  warZones?: { country: string; provinces: string[] }[];
  sideA?: string[];
  sideB?: string[];
  internal?: boolean;
}

export interface WorldScenarioInput {
  /** Brent, US$ per barrel, at the start. */
  oilPrice?: number | null;
}

export interface ScenarioOptions {
  /** Starting progress of projects that begin under construction (Nusantara). Default from the rules file. */
  nusantaraProgress?: number;
  /** Stage 3 elections, laws and events (default on). */
  politics?: boolean;
  /** Real 2025 leader changes as events (default off). */
  historicalEvents?: boolean;
  /** Stage 4 land war (default on when the scenario has the war map). */
  military?: boolean;
  /** Stage 5 diplomacy + AI nations (needs the war map). Off unless set: new games from the menu switch it on. */
  diplomacy?: boolean;
  /** Stage 6 research (tech tree). Off unless set: new games from the menu switch it on. */
  research?: boolean;
  /** Stage 6 navy and air force (needs the war map). Off unless set: new games from the menu switch it on. */
  navy?: boolean;
  /** Stage 6 resources and trade. Off unless set: new games from the menu switch it on. */
  resources?: boolean;
}
