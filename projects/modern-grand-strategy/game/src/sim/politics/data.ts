// Stage 3 data files: elections, laws and events (game/data). Explicit imports so the engine also
// runs outside Vite (tests, tsx scripts).

import electionsJson from '../../../data/elections.json';
import lawsJson from '../../../data/laws.json';
import disastersJson from '../../../data/events/disasters.json';
import economyJson from '../../../data/events/economy.json';
import societyJson from '../../../data/events/society.json';
import indonesiaJson from '../../../data/events/indonesia.json';
import historicalJson from '../../../data/events/historical.json';
import politicsJson from '../../../data/events/politics.json';
import type { GroupId, IndicatorId, TaxId } from '../defs';

/** Condition object shared by event triggers, MTTH / AI modifiers and law start rules (events.md §3). */
export type Range = { below?: number; above?: number };
export interface Condition {
  countries?: string[];
  notCountries?: string[];
  regions?: string[];
  democracy?: boolean;
  govTypes?: string[];
  incomeGroups?: string[];
  coastal?: boolean;
  atWar?: boolean;
  minYear?: number;
  maxYear?: number;
  date?: string;
  approval?: Range;
  stability?: Range;
  support?: Range;
  growth?: Range;
  inflation?: Range;
  unemployment?: Range;
  deficitPct?: Range;
  debtPct?: Range;
  oil?: Range;
  resourceRentsPct?: Range;
  indicators?: Partial<Record<IndicatorId, Range>>;
  groups?: Partial<Record<GroupId, Range>>;
  lineCut?: { line: string; belowRefPct: number };
  taxAboveStart?: Partial<Record<TaxId, number>>;
  flags?: string[];
  notFlags?: string[];
  minPopulation?: number;
  projectUnderConstruction?: string;
  /** true = only in the month of mudik, the week before Eid al-Fitr (data/eid.json, approximate). */
  eidMonth?: boolean;
}

export interface EventEffects {
  mood?: Partial<Record<GroupId, number>>;
  stability?: number;
  growth?: number;
  inflation?: number;
  unemployment?: number;
  costPctGdp?: number;
  lines?: Record<string, number>;
  taxes?: Partial<Record<TaxId, number>>;
  indicators?: Partial<Record<IndicatorId, number>>;
  province?: { infra?: number; gdpPct?: number };
  projectProgress?: Record<string, number>;
  relations?: { with: string; change: number }[];
  setFlag?: string;
  clearFlag?: string;
  leader?: { name: string | null; title: string | null; party: string | null } | null | '$leader';
  newLeader?: boolean;
}

export interface EventOption {
  id: string;
  text: string;
  aiWeight: number;
  aiModifiers?: { if: Condition; factor: number }[];
  fadeMonths?: number;
  effects: EventEffects;
}

export type ProvinceTarget = 'random' | 'random_coastal' | 'random_rural' | 'capital' | 'largest_city' | { names: string[] };

export interface EventDef {
  id: string;
  title: string;
  text: string;
  category: string;
  trigger: Condition;
  mtthMonths: number;
  mtthModifiers?: { if: Condition; factor: number }[];
  cooldownMonths?: number;
  oncePerGame?: boolean;
  province?: ProvinceTarget;
  options: EventOption[];
  historical: boolean;
  datePrecision?: 'day' | 'month';
  leader?: EventEffects['leader'];
  file: string;
}

interface RawFile {
  events: Record<string, unknown>[];
  templates?: Record<string, Record<string, unknown>>;
}

export const EVENT_FILES: Record<string, RawFile> = {
  disasters: disastersJson as unknown as RawFile,
  economy: economyJson as unknown as RawFile,
  society: societyJson as unknown as RawFile,
  indonesia: indonesiaJson as unknown as RawFile,
  historical: historicalJson as unknown as RawFile,
  politics: politicsJson as unknown as RawFile,
};

/** Expands templates (historical.json) and tags each event with its file. */
export function loadEvents(files: Record<string, RawFile> = EVENT_FILES): EventDef[] {
  const out: EventDef[] = [];
  for (const [file, f] of Object.entries(files)) {
    for (const raw of f.events) {
      let e = { ...raw } as Record<string, unknown>;
      if (typeof e.template === 'string') {
        const t = f.templates?.[e.template];
        if (!t) throw new Error(`${String(e.id)}: unknown template ${e.template}`);
        const leader = e.leader ?? null;
        const opts = JSON.parse(JSON.stringify(t.options ?? [])) as EventOption[];
        for (const o of opts) if (o.effects.leader === '$leader') o.effects.leader = leader as EventEffects['leader'];
        e = { ...t, ...e, options: opts };
      }
      out.push({ ...(e as unknown as EventDef), historical: file === 'historical', file });
    }
  }
  return out;
}

export const EVENTS: EventDef[] = loadEvents();
export const EVENT_BY_ID: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

export interface LawLevel {
  id: string;
  name: string;
  effects: {
    mood?: Partial<Record<GroupId, number>>;
    stability?: number;
    growth?: number;
    indicators?: Partial<Record<IndicatorId, number>>;
    unemployment?: number;
    inflation?: number;
    pensionCostPct?: number;
  };
}

export interface LawDef {
  id: string;
  name: string;
  description: string;
  phaseMonths: number;
  /** Rework 6b: one of the five constitution laws (2/3 of parliament; levels gated by government type). */
  constitution?: boolean;
  cooldownMonths: number;
  changeCost: { stability?: number; mood?: Partial<Record<GroupId, number>> };
  levels: LawLevel[];
  start: { default: number; rules?: { if: Condition; level: number }[]; countries?: Record<string, number> };
}

interface LawsFile {
  changeFadeMonths: number;
  effectKeys: Record<string, string>;
  laws: LawDef[];
}
export const LAWS_FILE = lawsJson as unknown as LawsFile;
export const LAWS: LawDef[] = LAWS_FILE.laws;
export const LAW_BY_ID: Record<string, LawDef> = Object.fromEntries(LAWS.map((l) => [l.id, l]));

export interface ElectionsFile {
  rules: {
    incumbentMid: number;
    incumbentScale: number;
    honeymoonTarget: number;
    honeymoonShare: number;
    honeymoonFadeMonths: number;
    postponeWhenWarKinds: string[];
    postponeMonths: number;
  };
  countries: Record<string, { region: string; termYears?: number; next?: string; estimated?: boolean; parties?: string[]; opposition?: string; competitive?: boolean }>;
}
export const ELECTIONS = electionsJson as unknown as ElectionsFile;
