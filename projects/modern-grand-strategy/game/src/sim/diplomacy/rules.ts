// Stage 5 numbers (design §3.5, §3.8). Where the design is silent the values are Games CEO
// estimates, listed in status.md "Decisions to review".

export const DIPLO = {
  /** Relation parts (points). */
  rel: {
    /** Both democracies / both not / one of each. */
    govBothDemocracies: 10,
    govBothAutocracies: 5,
    govMixed: -5,
    /** A trade deal, reached gradually over tradeRampDays. */
    tradeDeal: 15,
    tradeRampDays: 365,
    /** Sanctions (each direction), reached over sanctionRampDays. */
    sanctions: -25,
    sanctionRampDays: 90,
    atWar: -60,
    sharedEnemy: 15,
    /** One-off changes (fading 1 point a month, §3.5). */
    justifyHit: -10,
    imposeSanctionsHit: -15,
    endAllianceHit: -20,
    endTradeHit: -10,
    newAllianceBoost: 5,
    /** Bloc part of a defence pact made in the game, reached over newPactRampDays (start pacts: 60). */
    newPact: 30,
    newPactRampDays: 365,
    /** Lasting part while one holds the other's land outside a war (frozen conflict). */
    occupiedLand: -30,
    /** Ending a pact: extra hit with the partner's other allies. */
    endAllianceAlliesHit: -10,
    /** Border incidents between rivals: monthly chance per rival pair and size (fades 1 point a month). */
    incidentChance: 0.04,
    incidentMin: 10,
    incidentMax: 25,
  },
  /** Improve relations: points a month at diplomacy indicator 50; slots; cap on the fading part. */
  effort: { gain: 3, cap: 40, slotsBase: 2, slotsPerDiplomacy: 25 },
  /** Economy (§3.5): growth points and tariff revenue. */
  econ: {
    tradePerDeal: 0.2,
    tradeMax: 1,
    /** A deal's gain scales with the partner's size: min(1, sizeFactor × partner GDP / own GDP). */
    tradeSizeFactor: 4,
    tradeTariffCut: 0.03,
    sanctionTargetPts: 4,
    sanctionTargetMax: 4,
    sanctionCostPts: 0.1,
    sanctionCostSize: 3,
    sanctionCostMax: 0.5,
    sanctionRampDays: 180,
    /** Share of the target's tariff revenue lost per unit of (sanctioning GDP / world GDP). */
    sanctionTariffCut: 0.5,
  },
  /** AI war decisions (§3.8). */
  war: {
    relationMax: -40,
    powerRatio: 1.8,
    /** Share of a defensive ally's power counted (they send part of their army). */
    allyShare: 0.5,
    partnerDeterMin: 25,
    /** No AI country starts a war before this day (two years after 1 Jan 2025); justifications start 90 days earlier. */
    firstWarDay: 730,
    /** Nuclear-armed great powers rarely start wars of conquest. */
    greatPowerFactor: 0.25,
    /** The AI counts a human player's army at this share when the player is the target's ally (they may decline the call). */
    playerAllyShare: 0.25,
    /** Bloc partners of an attacked member (EU, military alliances): relations hit and chance to sanction the attacker. */
    blocReactRelation: -20,
    blocReactChance: 0.8,
    /** Monthly chance to start a justification = justifyChance × aggression (× democracyFactor). */
    justifyChance: 0.05,
    /** Cautious leaders hold back: the chance is multiplied by (1 − cautionWeight × caution). */
    cautionWeight: 0.9,
    democracyFactor: 0.25,
    worldCooldownDays: 365,
    truceDays: 1825,
    minStability: 25,
    minMainScore: 30,
    maxDeficitPct: 8,
    justificationExpiryDays: 365,
    maxTension: 40,
  },
  /** AI peace decisions. */
  peace: {
    /** A war where nobody holds land and the score stays near 0: the AI offers white peace after this many days. */
    stalemateDays: 180,
    stalemateScore: 5,
    wearyBase: 48,
    wearyPerAggression: 36,
    winDemandScore: 50,
    winDemandDays: 180,
    casualtyWeariness: 2000,
    casualtyWearinessMax: 3,
    occupiedWeariness: 3,
    lowScoreWeariness: 1,
    /** Stage 6 step 6 (B10): weariness a month per growth point below −economyWearinessFrom (capped), and when the
     *  other side's army is at least outmatchedRatio × ours (est.). */
    economyWearinessFrom: 3,
    economyWeariness: 0.25,
    economyWearinessMax: 2,
    outmatchedRatio: 4,
    outmatchedWeariness: 2,
  },
  /** Other AI diplomacy. */
  ai: {
    /** Stage 6 step 6 (B11): a far-away defence pact partner must be a power with global reach (permanent UN Security
     *  Council members) with at least this relation. */
    farPactRelation: 50,
    globalPowers: ['USA', 'RUS', 'CHN', 'GBR', 'FRA'] as string[],
    tradeChance: 0.004,
    maxDeals: 4,
    tradeMinRelation: 25,
    allianceChance: 0.03,
    allianceThreat: 1.5,
    allianceMinRelation: 50,
    sanctionGdpShare: 0.01,
    sanctionRelation: -70,
    sanctionChance: 0.03,
    reactGdpShare: 0.005,
    liftChance: 0.1,
    /** Sanctions in force at the start are part of wider regimes: lifted only when relations (without them) reach this. */
    liftStartRelation: 20,
    /** Sanctions imposed during the game are lifted (after liftAfterDays) once relations without them are back above this. */
    liftRelation: -40,
    liftAfterDays: 730,
    effortChance: 0.05,
    /** AI countries counter-sanction a sanctioner at least this share of their size. */
    counterSanctionSize: 0.3,
  },
  /** AI budget steering (quarterly, after the autopilot). */
  budget: {
    warDefenceMax: 1.5,
    threatDefenceMax: 1.25,
    threatLevel: 1.5,
    calmLevel: 0.5,
    stepUp: 0.1,
    stepDown: 0.05,
    popularityScore: 35,
    vatCut: 0.5,
    vatFloorBelowStart: 2,
    debtCrisis: 120,
    corpStep: 0.5,
    corpMaxAboveStart: 5,
  },
  /** Defence pacts (Stage 5 fix): relations needed, missing-reason and open-war-case penalties, protection credit. */
  pact: { minRelation: 50, lowRelation: -30, noReason: -25, warCase: -20, protectionMax: 25 },
  answersMax: 40,
  logMax: 200,
};
