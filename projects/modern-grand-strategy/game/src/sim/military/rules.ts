// Stage 4 numbers (design §3.6, final values). Estimates made by the Games CEO are marked "est.".
import type { Terrain, UnitType } from './types';

export interface UnitDef {
  name: string;
  attack: number;
  defence: number;
  /** Maximum organisation. */
  org: number;
  /** Equipment need (supply weight). */
  equipment: number;
  /** Upkeep in cost units a month (1 = an infantry division). */
  cost: number;
  /** km a day on plains. */
  speed: number;
  soldiers: number;
  recruitMonths: number;
}

export const UNITS: Record<UnitType, UnitDef> = {
  infantry: { name: 'Infantry', attack: 10, defence: 14, org: 60, equipment: 1, cost: 1, speed: 15, soldiers: 10000, recruitMonths: 3 },
  mechanised: { name: 'Mechanised', attack: 14, defence: 16, org: 60, equipment: 1.6, cost: 1.8, speed: 25, soldiers: 10000, recruitMonths: 5 },
  armour: { name: 'Armour', attack: 22, defence: 12, org: 50, equipment: 2.5, cost: 3, speed: 22, soldiers: 10000, recruitMonths: 6 },
  artillery: { name: 'Artillery', attack: 18, defence: 8, org: 40, equipment: 1.8, cost: 1.5, speed: 12, soldiers: 10000, recruitMonths: 4 },
  special_forces: { name: 'Special forces', attack: 14, defence: 12, org: 80, equipment: 1.4, cost: 2.5, speed: 18, soldiers: 5000, recruitMonths: 6 },
};
export const UNIT_TYPES = Object.keys(UNITS) as UnitType[];

/** Attacker penalty by terrain (§3.6) and movement speed factor (est.). */
export const TERRAIN: Record<Terrain, { attack: number; speed: number }> = {
  plains: { attack: 0, speed: 1 },
  desert: { attack: -0.1, speed: 0.9 },
  hills: { attack: -0.25, speed: 0.8 },
  forest: { attack: -0.3, speed: 0.7 },
  jungle: { attack: -0.3, speed: 0.6 },
  marsh: { attack: -0.4, speed: 0.6 },
  urban: { attack: -0.4, speed: 0.8 },
  mountains: { attack: -0.5, speed: 0.5 },
};

export const MIL = {
  /** Starting divisions = armed forces / this (§3.6). */
  soldiersPerStartDivision: 15000,
  /** Manpower share of population by conscription law level: volunteers, selective, universal (§3.6). */
  manpowerShare: [0.0025, 0.01, 0.025],
  /** Manpower ready at the start (share of the cap) and refill per month (share of the cap). */
  manpowerStart: 0.25,
  manpowerRefill: 1 / 60,
  navalCrossing: -0.5,
  /** Movement speed factor on sea links: transport between friendly ports, landing on enemy-held coast (est.). */
  seaTransportSpeed: 3,
  seaLandingSpeed: 0.5,
  /** Stage 6 step 6 (B10): a landing with our naval supremacy on the route (ships carry and cover it) is this fast. */
  seaLandingSupportedSpeed: 2,
  digInDays: 5,
  digInBonus: 0.25,
  /** Defender on its own country's soil (est.). */
  homeDefence: 0.2,
  fortPerLevel: 0.15,
  randomSpread: 0.1,
  /** Organisation lost per point of enemy damage per division, and strength lost (share). */
  orgLossPerDamage: 0.5,
  strLossPerDamage: 0.0015,
  orgRecoveryPerDay: 3,
  /** Shelling and skirmishes: strength lost a day by divisions facing enemy divisions next door (est.). */
  frontAttrition: 0.001,
  /** Supply: each step of `km` away from the capital multiplies supply by 1 − this × km/100 × (11 − infra)/10. */
  supplyLossPer100Km: 0.02,
  seaHopFactor: 0.6,
  enemyProvinceSupply: 0.7,
  supplyFloor: 0.2,
  /** Divisions a province can feed: base + per infrastructure point. */
  supplyCapBase: 2,
  supplyCapPerInfra: 1,
  /** Recruitment: one-off cost = this many months of upkeep. */
  recruitCostMonths: 6,
  /** Occupation (§3.6): owner loses all tax there; the occupier gets this share. */
  occupierTaxShare: 0.1,
  resistanceStart: 20,
  resistancePerMonth: 3,
  resistancePerGarrison: 2,
  revoltAt: 90,
  /** Casualties: approval lost = this × (soldiers lost this month / population); fades over 6 months. */
  casualtyApproval: 4000,
  casualtyApprovalCap: 3,
  /** War declaration costs (§3.5). */
  justifyDays: 90,
  /** Stage 5 fix: an AI does not settle a war that started less than this many days ago unless it is losing. */
  peaceMinDays: 180,
  declareApproval: { justified: -5, unjustified: -20 },
  declareStability: { justified: 0, unjustified: -10 },
  /** Unjustified war: −30 with everyone; justified: −10 with everyone and −20 more with the target's friends (Stage 5 fix). */
  declareRelations: { everyone: -30, everyoneJustified: -10, targetFriends: -20, friendLevel: 40, targetAllies: -40 },
  relationsDriftPerMonth: 1,
  /** War score: battle part (max ±), peace threshold for the AI (§3.6, brief). */
  battleScoreMax: 20,
  /** Rework 8: on the §5.2 score (land counts 50, not 100) the AI asks below −50, or when the enemy holds this share of its economy. */
  aiPeaceBelow: -50,
  aiPeaceOccupied: 0.6,
  /** AI: attack when local power ≥ ratio × defence; share of divisions sent to an abroad war (est.). */
  aiAttackRatio: 1.5,
  /** Offensive windows (est.): one window of offensiveDays every offensiveCycleDays per side, attacking at this ratio. */
  offensiveCycleDays: 120,
  offensiveDays: 25,
  aiOffensiveRatio: 1.2,
  /** AI only advances into provinces where its supply is at least this (no deep raids; est.). */
  aiMinSupplyToAdvance: 0.25,
  aiCommitAbroad: 0.5,
  aiCommitDefending: 0.9,
  /** Player auto-defend: share of the army it may send to threatened provinces (est.). */
  autoDefendShare: 0.85,
  /** AI recruits at war while funding stays above this. */
  aiRecruitMinFunding: 0.8,
  /** Stage 6 step 6 (B10): at war a computer-run army grows to at most max(start + aiArmyGrowthMin, start × aiArmyGrowthMax)
   *  divisions (a small economy cannot field a huge army; est.). */
  aiArmyGrowthMin: 2,
  aiArmyGrowthMax: 1.5,
  offerExpiryDays: 30,
  reparationsShareGdp: 0.02,
  reparationsMonths: 60,
};

/**
 * Nuclear-armed states (abstract deterrence, §3.6): their capital province cannot be taken.
 * Source: widely reported lists (e.g. SIPRI Yearbook, Federation of American Scientists). Israel's
 * arsenal is undeclared but widely reported; North Korea has declared and tested weapons.
 */
export const NUCLEAR = ['USA', 'RUS', 'CHN', 'GBR', 'FRA', 'IND', 'PAK', 'PRK', 'ISR'];

/** Starting army mix by income group (est.): infantry, mechanised, armour, artillery. */
export const START_MIX: Record<string, [number, number, number, number]> = {
  high: [0.5, 0.2, 0.15, 0.15],
  upper_middle: [0.6, 0.15, 0.1, 0.15],
  lower_middle: [0.7, 0.1, 0.05, 0.15],
  low: [0.85, 0, 0, 0.15],
};
