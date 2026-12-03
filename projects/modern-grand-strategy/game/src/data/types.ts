// Types for the processed data files in public/data (written by scripts/build-data.ts).

export type GovType =
  | 'presidential'
  | 'semi_presidential'
  | 'parliamentary'
  | 'constitutional_monarchy'
  | 'absolute_monarchy'
  | 'one_party'
  | 'military'
  | 'theocracy'
  | 'transitional'
  | 'directorial';

export interface Leader {
  name: string | null;
  title: string;
  party: string | null;
  government: string | null;
  govType: GovType | null;
  verified: boolean;
  as_of: string;
  note?: string;
  /** Where the entry was checked (Wikipedia article URL). */
  source?: string;
  sources?: string[];
  /** Date the entry was checked (YYYY-MM-DD). */
  checked?: string;
}

export interface Economy {
  population: number | null;
  gdpUsd: number | null;
  gdpPerCapitaUsd: number | null;
  gdpGrowthPct: number | null;
  inflationPct: number | null;
  unemploymentPct: number | null;
  militarySpendPctGdp: number | null;
  armedForces: number | null;
  taxRevenuePctGdp: number | null;
  govDebtPctGdp: number | null;
  govRevenuePctGdp: number | null;
  govSpendingPctGdp: number | null;
  govBalancePctGdp: number | null;
  // Stage 2 (World Bank WDI unless noted). Shares of revenue are % of general/central government revenue.
  healthSpendPctGdp?: number | null;
  educationSpendPctGdp?: number | null;
  rndSpendPctGdp?: number | null;
  taxIncomePctRevenue?: number | null;
  taxGoodsPctRevenue?: number | null;
  taxTradePctRevenue?: number | null;
  socialContribPctRevenue?: number | null;
  otherTaxPctRevenue?: number | null;
  resourceRentsPctGdp?: number | null;
  oilRentsPctGdp?: number | null;
  gasRentsPctGdp?: number | null;
  gini?: number | null;
  /** % of people below $3.00 a day (2021 PPP). */
  povertyPct?: number | null;
  lifeExpectancy?: number | null;
  urbanPct?: number | null;
  exportsPctGdp?: number | null;
  importsPctGdp?: number | null;
  popGrowthPct?: number | null;
  age65PlusPct?: number | null;
  age0to14Pct?: number | null;
  /** Interest payments, % of government revenue. */
  interestPctRevenue?: number | null;
  /** Employment in agriculture, % of all employment (ILO modelled estimate). */
  agricultureEmploymentPct?: number | null;
  /** Worldwide Governance Indicators, estimate on a -2.5…+2.5 scale. */
  govEffectiveness?: number | null;
  controlOfCorruption?: number | null;
  politicalStability?: number | null;
}

export interface TaxRate {
  /** Percent. */
  rate: number | null;
  year: number | null;
  source: string | null;
  url: string | null;
  /** official = OECD; secondary = Wikipedia table on 1 Jan 2025; estimated = income-group median. */
  quality: 'official' | 'secondary' | 'estimated';
  estimated: boolean;
  note?: string;
}

export interface FuelSubsidy {
  /** Explicit fossil fuel subsidies, % of GDP (IMF; 2024 value is an IMF projection made in 2023). */
  explicitPctGdp: number | null;
  petroleumPctGdp: number | null;
  explicitPctGdp2022: number | null;
  year: number | null;
  source: string | null;
  estimated: boolean;
  reason?: string;
}

export interface War {
  id: string;
  name: string;
  sideA: string[];
  sideB: string[];
  /** Civil war inside one country (sideA has that one country). */
  internal: boolean;
  start: string;
  description: string;
  factions?: string[];
  sideNotes?: Record<string, string>;
  alsoInvolved?: { country: string; role: string }[];
  /** How each fighting country is involved (game classification, see design §3.11). */
  participants?: { country: string; kind: 'own_soil' | 'civil' | 'abroad'; note?: string }[];
  /** Provinces with fighting on 1 January 2025 (optional; game province names). */
  warZones?: { country: string; provinces: string[] }[];
  warZonesNote?: string;
  source: string;
  verified: boolean;
}

export interface CountryData {
  id: string;
  name: string;
  shortName: string;
  colour: string;
  capital: { name: string; lon: number; lat: number } | null;
  label: { x: number; y: number; size: number };
  /** Extra labels for big overseas territories (e.g. Greenland for Denmark). */
  extraLabels: { text: string; x: number; y: number; size: number }[];
  areaKm2: number;
  provinces: number[];
  neighbours: string[];
  status: string | null;
  leader: Leader;
  blocs: string[];
  economy: Economy;
  dataYears: Partial<Record<keyof Economy, number>>;
  dataSources: Partial<Record<keyof Economy, string>>;
  nullReasons: Partial<Record<keyof Economy, string>>;
  includes: string[];
  /** World Bank income group (e.g. "Upper middle income"). */
  incomeGroup?: string | null;
  taxRates?: { vat: TaxRate; incomeTop: TaxRate; corporate: TaxRate };
  fuelSubsidy?: FuelSubsidy;
  /** How the population figure was made when it is not a plain World Bank number. */
  populationNote?: string;
}

export interface Bloc {
  id: string;
  name: string;
  fullName: string;
  type: string;
  members: string[];
  note?: string;
}

export interface ProvinceProps {
  id: number;
  name: string;
  owner: string;
  controller?: string;
  area: number;
  lx: number;
  ly: number;
  type: string;
  parts: number;
  region?: string;
  territory?: string;
  city?: string;
  cityPop?: number;
  note?: string;
  /** Stage 2 province figures (see meta.provinceData for methods). */
  population?: number;
  /** 'grid' = GHSL shares, 'official' = official province figures, 'area' = spread by area (estimated), 'national' = one-province country. */
  populationBasis?: 'grid' | 'official' | 'area' | 'national';
  gdpUsd?: number | null;
  gdpBasis?: 'subnational' | 'modelled' | 'population' | 'national';
  /** 0–1, people living in urban clusters. */
  urbanShare?: number;
  /** Has a sea (or Caspian) coast; ports need this. */
  coastal?: boolean;
  coastKm?: number;
  /** 1–10, always estimated. */
  infrastructure?: number;
  /** Names of the fields above that are estimates. */
  estimated?: string[];
  nullReasons?: Record<string, string>;
}

export interface WorldStart {
  oilPrice: {
    brentUsdPerBarrel: number;
    date: string;
    decemberAverage: number;
    average2024: number;
    source: string;
    url: string;
    licence: string;
  };
}

export interface CountriesFile {
  as_of: string;
  /** World figures at the start (oil price). */
  world?: WorldStart;
  countries: CountryData[];
  blocs: Bloc[];
  /** Wars going on at the start (from data/wars.json). */
  wars?: War[];
}

export interface MetaFile {
  builtAt: string;
  startDate: string;
  counts: { countries: number; provinces: number; admin1Units: number; leadersNamed: number; leadersUnnamed: number };
  sources: { name: string; url: string; licence: string; note?: string }[];
  missing: string[];
  provinceData?: Record<string, unknown>;
  taxRateCounts?: Record<string, Record<string, number>>;
}
