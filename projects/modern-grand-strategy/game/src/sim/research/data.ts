// Stage 6 research: the tech tree from data/research.json (design §3.7), its types and effect texts.
import researchJson from '../../../data/research.json';
import { INDICATOR_NAMES, GROUP_RULES, type GroupId, type IndicatorId } from '../defs';

export type BranchId = 'economy' | 'energy' | 'society' | 'digital' | 'land' | 'navy_air';

/** What a tech does once researched (all optional, see the note at the top of research.json). */
export interface TechEffects {
  growth?: number;
  indicators?: Partial<Record<IndicatorId, number>>;
  efficiency?: number;
  stability?: number;
  mood?: Partial<Record<GroupId, number>>;
  unemployment?: number;
  inflation?: number;
  research?: number;
  attack?: number;
  defence?: number;
  naval?: number;
}

export interface TechDef {
  id: string;
  name: string;
  branch: BranchId;
  tier: 1 | 2 | 3 | 4;
  prereqs: string[];
  text: string;
  start: { ppp?: number; rp?: number; countries?: string[] };
  effects: TechEffects;
  /** Optional base cost (else the tier cost). */
  cost?: number;
  /** What it will be needed for in a later step (navy and air). */
  unlocks?: string;
}

export interface ResearchRules {
  tierCost: Record<string, number>;
  rpFormula: string;
  rpCoef: number;
  rpExponent: number;
  catchUpMax: number;
  catchUpFullShare: number;
  bankMonths: number;
  queueMax: number;
  caps: { growth: number; research: number; attack: number; defence: number; naval: number; efficiency: number; indicator: number; mood: number; stability: number };
}

interface ResearchFile {
  rules: ResearchRules;
  branches: { id: BranchId; name: string; short: string }[];
  techs: TechDef[];
}

const FILE = researchJson as unknown as ResearchFile;
export const RESEARCH_RULES = FILE.rules;
export const BRANCHES = FILE.branches;
export const TECHS: TechDef[] = FILE.techs;
export const TECH_BY_ID: Record<string, TechDef> = Object.fromEntries(TECHS.map((t) => [t.id, t]));
export const TECH_INDEX: Record<string, number> = Object.fromEntries(TECHS.map((t, i) => [t.id, i]));

export function baseCost(t: TechDef): number {
  return t.cost ?? RESEARCH_RULES.tierCost[String(t.tier)] ?? 400;
}

/** All prerequisites (direct and indirect) of a tech, in an order that can be researched (prerequisites first). */
export function prereqChain(id: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const visit = (x: string) => {
    for (const p of TECH_BY_ID[x]?.prereqs ?? []) {
      if (seen.has(p)) continue;
      seen.add(p);
      visit(p);
      out.push(p);
    }
  };
  visit(id);
  return out;
}

/** Techs that need `id` (directly). */
export function dependentsOf(id: string): string[] {
  return TECHS.filter((t) => t.prereqs.includes(id)).map((t) => t.id);
}

const pctTxt = (v: number) => `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
const numTxt = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d).replace(/\.0+$/, '')}`;

/** Plain-language effect lines, e.g. "GDP growth +0.05 points a year". */
export function effectLines(e: TechEffects): { text: string; good: boolean }[] {
  const out: { text: string; good: boolean }[] = [];
  if (e.growth) out.push({ text: `GDP growth ${numTxt(e.growth, 2)} points a year`, good: e.growth > 0 });
  for (const [k, v] of Object.entries(e.indicators ?? {})) if (v) out.push({ text: `${INDICATOR_NAMES[k as IndicatorId] ?? k} ${numTxt(v)}`, good: v > 0 });
  if (e.efficiency) out.push({ text: `Budget efficiency ${numTxt(e.efficiency * 100, 1)} points (more of each dollar arrives)`, good: e.efficiency > 0 });
  if (e.stability) out.push({ text: `Stability ${numTxt(e.stability)}`, good: e.stability > 0 });
  for (const [g, v] of Object.entries(e.mood ?? {})) if (v) out.push({ text: `${GROUP_RULES[g as GroupId]?.name ?? g} approval ${numTxt(v)}`, good: v > 0 });
  if (e.unemployment) out.push({ text: `Unemployment ${numTxt(e.unemployment)} points (jobs replaced)`, good: e.unemployment < 0 });
  if (e.inflation) out.push({ text: `Inflation ${numTxt(e.inflation)} points`, good: e.inflation < 0 });
  if (e.research) out.push({ text: `Research points ${pctTxt(e.research)}`, good: e.research > 0 });
  if (e.attack) out.push({ text: `Division attack ${pctTxt(e.attack)}`, good: e.attack > 0 });
  if (e.defence) out.push({ text: `Division defence ${pctTxt(e.defence)}`, good: e.defence > 0 });
  if (e.naval) out.push({ text: `Sea-crossing attack penalty ${pctTxt(-e.naval)} (of the penalty)`, good: e.naval > 0 });
  return out;
}
