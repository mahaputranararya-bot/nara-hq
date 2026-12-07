// Stage 6 step 3: key resources from data/resources.json (production, use, province shares, game rules).
import resourcesJson from '../../../data/resources.json';

export type ResourceId = 'oil' | 'gas' | 'coal' | 'iron' | 'minerals' | 'food' | 'chips';

export interface ResourceDef {
  id: ResourceId;
  name: string;
  unit: string;
  short: string;
  /** Start price in its own unit (oil: $ per barrel; index resources: 100). */
  price0: number;
  priceUnit: string;
  /** US$ billions a year that one unit of production is worth at the start price. */
  valuePerUnitBn: number;
  elasticity: { supply: number; demand: number };
  incomeElasticity: number;
  trendPerYear: number;
  /** Growth points lost at a 100% shortage for a fully dependent country, and the dependence reference (use value ÷ GDP). */
  shortageGrowth: number;
  dependenceRef: number;
  extractive: boolean;
  sources: string;
  production: Record<string, number>;
  use: Record<string, number>;
  provinces: Record<string, Record<string, number>>;
}

export interface ResourceRules {
  priceMovePerMonth: number;
  priceMin: number;
  priceMax: number;
  investmentPerYear: number;
  allocationRounds: number;
  pressureRounds: number;
  weights: { tradeDeal: number; neighbour: number; union: number; relationPer100: number; minWeight: number };
  occupiedOutput: number;
  warZoneOutput: number;
  termsOfTradeLevel: number;
  levelSmoothMonths: number;
  processingShare: number;
  processingMonths: number;
  processingResources: ResourceId[];
  shortageGrowthCap: number;
  growthMin: number;
  growthMax: number;
  moodFood: number;
  moodEnergy: number;
  stabilityFood: number;
  stabilityEnergy: number;
  militaryOilShortage: number;
  militaryMin: number;
  foodInflationShare: Record<string, number>;
  foodInflationPassThrough: number;
  tariffMax: number;
  banRelationHitMax: number;
  ai: {
    foodBanPrice: number;
    foodBanChance: number;
    liftBanPrice: number;
    liftChance: number;
    minBanMonths: number;
    dealShortage: number;
    dealChance: number;
    liftSanctionShortage: number;
    liftSanctionChance: number;
  };
}

interface ResourcesFile {
  resources: ResourceDef[];
  rules: ResourceRules;
}

const FILE = resourcesJson as unknown as ResourcesFile;
export const RESOURCES: ResourceDef[] = FILE.resources;
export const RES_IDS: ResourceId[] = RESOURCES.map((r) => r.id);
export const RES_BY_ID = Object.fromEntries(RESOURCES.map((r) => [r.id, r])) as Record<ResourceId, ResourceDef>;
export const RES_RULES: ResourceRules = FILE.rules;
export const RES_INDEX = Object.fromEntries(RES_IDS.map((r, i) => [r, i])) as Record<ResourceId, number>;

/** Use of a country NOT in the data table, relative to GDP^0.85 of the listed users (game estimate). */
export const PROXY_USE_FACTOR: Record<ResourceId, number> = { oil: 1, gas: 0.4, coal: 0.05, iron: 0.05, minerals: 0.05, food: 1, chips: 0.3 };

/** Colours for the Resources map mode and the panel (one per resource). */
export const RES_COLOURS: Record<ResourceId, number> = {
  oil: 0xf0a030,
  gas: 0x4f9fd6,
  coal: 0x9a8f86,
  iron: 0xc0503c,
  minerals: 0x4fc9a0,
  food: 0xb8d85a,
  chips: 0xa77fe0,
};
