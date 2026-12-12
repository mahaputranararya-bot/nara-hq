// Data-driven definitions for Stage 2: ministries and budget lines (design Appendix A), regional
// projects (Appendix B) and constants (Appendix C). The JSON files live in game/data/.

import ministriesJson from '../../data/ministries.json';
import projectsJson from '../../data/buildings.json';
import rulesJson from '../../data/economy-rules.json';

export type IncomeGroup = 'high' | 'upper_middle' | 'lower_middle' | 'low';
export const INCOME_GROUPS: IncomeGroup[] = ['high', 'upper_middle', 'lower_middle', 'low'];

export type GroupId = 'workers' | 'business' | 'farmers' | 'youth' | 'retirees' | 'military';
export const GROUP_IDS: GroupId[] = ['workers', 'business', 'farmers', 'youth', 'retirees', 'military'];

export type IndicatorId =
  | 'health'
  | 'education'
  | 'infrastructure'
  | 'energy_security'
  | 'food_security'
  | 'public_order'
  | 'clean_government'
  | 'military_readiness'
  | 'diplomacy';

export type TaxId = 'income' | 'corporate' | 'vat';
export const TAX_IDS: TaxId[] = ['income', 'corporate', 'vat'];

export interface LineDef {
  id: string;
  name: string;
  description: string;
  kind: 'discretionary' | 'entitlement';
  capital: boolean;
  feeds: Record<string, number>;
  likes: Partial<Record<GroupId, number>>;
  defaults: Record<IncomeGroup, number>;
  special?: string;
  setting?: { id: string; name: string; min: number; max: number; start: number | string };
  /** Filled in by this module. */
  ministry: string;
}

export interface MinistryDef {
  id: string;
  name: string;
  description: string;
  lines: LineDef[];
}

export interface ProjectRequirements {
  coastal?: boolean;
  onePerProvince?: boolean;
  minAreaKm2?: number;
  minNationalGdpBn?: number;
  minStability?: number;
  onePerCountryUnderConstruction?: boolean;
  minPopulation?: number;
  minUrbanShare?: number;
  maxUrbanShare?: number;
  minProvinceInfra?: number;
  countries?: string[];
  provinceNames?: string[];
  oncePerGame?: boolean;
  /** Stage 6 step 3: needs a named oil, gas, coal, iron or mineral deposit in the province. */
  deposit?: boolean;
  /** Rework 3a: minimum built level of infrastructure kinds in the province. */
  minKind?: Partial<Record<InfraKind, number>>;
  /** Rework 3a: a technology the country must have (only checked when research is on). */
  tech?: string;
}

/** The five infrastructure kinds (design v0.3 §2.2). */
export type InfraKind = 'transport' | 'power' | 'water' | 'digital' | 'social';

export interface ProjectDef {
  id: string;
  name: string;
  /** UI group: transport, power, water, digital, social, industry, resource, military, special. */
  category: string;
  /** Infrastructure kind its levels add to ('all' = every kind, null = none). */
  kind: InfraKind | 'all' | null;
  /** Highest level (1–5). */
  maxLevel: number;
  /** Effects that arrive with later rework items (shown in the preview as "later"). */
  later?: string;
  paidFrom: string;
  baseCostBn: number | null;
  costRule?: string;
  buildMonths: number;
  upkeepPctPerYear: number;
  yield: number;
  infraPoints: number;
  indicatorBonus: Partial<Record<IndicatorId, number>>;
  special?: {
    researchShareOfUpkeep?: number;
    naturalUnemploymentPts?: number;
    naturalUnemploymentCapAllZones?: number;
    movesCapital?: boolean;
    /** Stage 6 step 3 (until rework 5b): extra output share for the province's deposits. No longer used. */
    depositOutput?: number;
    /** Rework 5b: builds a level on the province's best resource site. */
    site?: boolean;
    /** Rework 5b: each opened level runs a survey for hidden sites (design v0.3 §3.5). */
    survey?: boolean;
    /** Rework 5d: a processing plant in a production chain (resources/chains.ts). */
    chain?: boolean;
    startsInProgress?: { country: string; progress: number; progressNote?: string };
  };
  approval: Partial<Record<GroupId, number>>;
  requirements: ProjectRequirements;
}

interface GroupRule {
  id: GroupId;
  name: string;
  voice: { democracy: number; nonDemocracy: number };
  w: Record<string, number>;
}

interface IndicatorRule {
  id: IndicatorId;
  c: number;
  delayMonths: number;
  growthWeight: number;
}

type ByGroup = Record<IncomeGroup, number>;

/** The parts of economy-rules.json the engine reads (Appendix C plus the coder additions). */
export interface Rules {
  groups: GroupRule[];
  groupSizes: {
    adultShareDefault: ByGroup;
    youthShareOfAdults: ByGroup;
    farmJobsShareDefault: ByGroup;
    businessShareOfW: number;
  };
  approvalRules: {
    start: number;
    monthlyMove: number;
    targetMin: number;
    targetMax: number;
    goodNewsFactor: number;
    improvementCapPts: number;
    budgetLineUnit: number;
    budgetLineSmoothing: number;
    budgetLineChangeMin: number;
    budgetLineChangeMax: number;
    refFollowMonths: number;
    habitFollowMonths: number;
    budgetTotalCapPerGroup: number;
    warDefenceCutMultiplierForMilitary: number;
  };
  nonDemocracyGovTypes: string[];
  stability: {
    monthlyMove: number;
    democracy: { approval: number; publicOrder: number };
    nonDemocracy: { support: number; publicOrder: number; militaryReadiness: number; intelLog: number };
    rentierCushion?: { minRentsPct: number; fullRentsPct: number; maxShare: number };
    warnUnrest: number;
    warnCrisis: number;
  };
  indicators: IndicatorRule[];
  indicatorRules: { servicesGrowthCap: number };
  economy: {
    incomeGroupThresholdsUsd: { lower_middle: number; upper_middle: number; high: number };
    taxes: Record<
      TaxId,
      {
        min: number;
        max: number;
        tMax: number;
        defaultRate: ByGroup;
        defaultK: number;
        growthPerPt?: number;
        growthDelayMonths?: number;
        inflationShockPerPt?: number;
      }
    >;
    personalShareOfIncomeTaxes: ByGroup;
    revenueShareDefaults: { incomeTaxes: ByGroup; goodsServices: ByGroup; trade: ByGroup; social: ByGroup };
    resourceRentStateShare: number;
    maxKnownRevenueShare: number;
    revenueDefaultsPctGdp: ByGroup;
    interestDefaultPct: ByGroup;
    interestMaxShareOfRevenue: number;
    interestAvgMoveMonths: number;
    debtErosionInflationCap: number;
    growth: {
      trendStartMin: number;
      trendStartMax: number;
      trendToPotentialPerYear: number;
      cycleDecay: number;
      cycleShock: number;
      demandCoef: number;
      demandCap: number;
      stabilityCoef: number;
      stabilityMin: number;
      stabilityMax: number;
      clampMin: number;
      clampMax: number;
    };
    war: {
      own_soil: number;
      civil: number;
      abroad: number;
      maxTotal: number;
      inflationGoalExtra: number;
      zoneInfraLossPerMonth: number;
      zoneInfraMaxLoss: number;
    };
    inflation: {
      cbGoal: ByGroup;
      anchorMove: number;
      gapCoef: number;
      deficitCoef: number;
      coreMoveMonths: number;
      shockDecay: number;
      fuelPassThrough: number;
      min: number;
      max: number;
    };
    unemployment: {
      gapCoef: number;
      moveMonths: number;
      naturalMoveMonths: number;
      vocationalLogCoef: number;
      min: number;
      max: number;
    };
    ageing: { oldShareDefault: ByGroup; oldShareRisePtsPerYear: ByGroup };
    oil: { start: number; longRun: number; pull: number; shock: number; min: number; max: number };
    province: {
      infraCoef: number;
      urbanCoefPerPct: number;
      catchUpCoef: number;
      catchUpMax: number;
      transferRatioMax: number;
      migrationCoef: number;
      infraMoveMonths: number;
    };
    autopilot: {
      everyMonths: number;
      deficitTarget: number;
      glidePtsPerYear: number;
      deadband: number;
      maxFixPerQuarter: number;
      cutShare: number;
      vatStepMax: number;
      vatMax: number;
      incomeTaxMax: number;
      giveBackBelow: number;
      giveBackPerQuarter: number;
    };
    missingGdpPlaceholderPerPerson: number;
  };
  coderAdditions: {
    defaultDebtPctGdp: ByGroup;
    defaultUnemploymentPct: number;
    defaultMilitaryGroupShare: number;
    defaultPopGrowthPct: ByGroup;
    minWorkersShare: number;
    maxInterestShareOfSpending: number;
    zeroStartSmoothing: { discretionaryPctGdp: number; fuelShare: number };
    kMax: Record<TaxId, number>;
    nusantaraStartProgress: number;
    warAutopilotSpeed: number;
    historyMaxMonths: number;
    eventsMax: number;
  };
}

interface MinistriesFile {
  ministries: (Omit<MinistryDef, 'lines'> & { lines: Omit<LineDef, 'ministry'>[] })[];
  lineRules: { minLeftForOtherLines: number; autopilotMinShareOfStart: number };
}

interface ProjectsFile {
  formulas: { gainRampMonths: number; approvalFadeMonths: number; approvalCapPerGroup: number; maxUnderConstructionPerProvince: number };
  levelStep: number[];
  slots: { base: number; perMillionPeople: number; perAreaKm2: number; max: number };
  kinds: InfraKind[];
  kindNames: Record<InfraKind, string>;
  maintenance: { lines: Record<InfraKind, string[]>; stockShare: number; decayPerMonth: number; recoverPerMonth: number; warnBelow: number; minCondition: number };
  projects: ProjectDef[];
  globalRequirements: { ownedAndControlled: boolean; notWarZone: boolean };
}

const mFile = ministriesJson as unknown as MinistriesFile;
const pFile = projectsJson as unknown as ProjectsFile;

export const RULES = rulesJson as unknown as Rules;
export const LINE_RULES = mFile.lineRules;
export const PROJECT_RULES = pFile.formulas;
/** Rework 3a: building rules (levels, slots, kinds, maintenance). */
export const BUILDING_RULES = { levelStep: pFile.levelStep, slots: pFile.slots, kindNames: pFile.kindNames, maintenance: pFile.maintenance };
export const INFRA_KINDS: InfraKind[] = pFile.kinds;

export const MINISTRIES: MinistryDef[] = mFile.ministries.map((m) => ({
  ...m,
  lines: m.lines.map((l) => ({ ...l, ministry: m.id })),
}));
export const LINES: LineDef[] = MINISTRIES.flatMap((m) => m.lines);
export const LINE_BY_ID: Record<string, LineDef> = Object.fromEntries(LINES.map((l) => [l.id, l]));

export const PROJECTS: ProjectDef[] = pFile.projects;
export const PROJECT_BY_ID: Record<string, ProjectDef> = Object.fromEntries(PROJECTS.map((p) => [p.id, p]));

export const INDICATOR_RULES = RULES.indicators;
export const INDICATOR_IDS: IndicatorId[] = RULES.indicators.map((i) => i.id);
export const INDICATOR_BY_ID = Object.fromEntries(RULES.indicators.map((i) => [i.id, i])) as Record<IndicatorId, IndicatorRule>;
export const GROUP_RULES = Object.fromEntries(RULES.groups.map((g) => [g.id, g])) as Record<GroupId, GroupRule>;

export const INDICATOR_NAMES: Record<IndicatorId, string> = {
  health: 'Health',
  education: 'Education',
  infrastructure: 'Infrastructure',
  energy_security: 'Energy security',
  food_security: 'Food security',
  public_order: 'Public order',
  clean_government: 'Clean government',
  military_readiness: 'Military readiness',
  diplomacy: 'Diplomacy',
};

export const TAX_NAMES: Record<TaxId, string> = { income: 'Income tax', corporate: 'Corporate tax', vat: 'VAT / sales tax' };

export function incomeGroupFor(gdpPerPerson: number): IncomeGroup {
  const t = RULES.economy.incomeGroupThresholdsUsd;
  if (gdpPerPerson >= t.high) return 'high';
  if (gdpPerPerson >= t.upper_middle) return 'upper_middle';
  if (gdpPerPerson >= t.lower_middle) return 'lower_middle';
  return 'low';
}
