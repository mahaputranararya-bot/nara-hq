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
}

export interface CountriesFile {
  as_of: string;
  countries: CountryData[];
  blocs: Bloc[];
}

export interface MetaFile {
  builtAt: string;
  startDate: string;
  counts: { countries: number; provinces: number; admin1Units: number; leadersNamed: number; leadersUnnamed: number };
  sources: { name: string; url: string; licence: string; note?: string }[];
  missing: string[];
}
