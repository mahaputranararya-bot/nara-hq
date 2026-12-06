// Stage 6 research (design §3.7): research points (RP) from the budget, one research slot plus a queue,
// a catch-up discount for techs much of the world already has, tech effects and the AI's choices.
// Runs only when the scenario option `research` is on (new games from the menu, loaded older saves).
// Deterministic: no random numbers; AI "taste" comes from a hash of the country's aiSeed.

import { GROUP_IDS, INDICATOR_IDS, LINE_BY_ID, type GroupId, type IndicatorId } from '../defs';
import type { EconomyState } from '../economy/types';
import { pushEvent } from '../orders';
import type { GameState } from '../state';
import { clamp, hashSeeds, pushTerm, type Term } from '../util';
import { RESEARCH_RULES as RR, TECHS, TECH_BY_ID, TECH_INDEX, baseCost, dependentsOf, prereqChain, type BranchId, type TechDef, type TechEffects } from './data';

export * from './data';

export interface CountryResearch {
  /** Tech id → game day it was finished (−1 = had it at the start: no effect, the 2025 numbers include it). */
  done: Record<string, number>;
  /** The tech being researched now (one slot). */
  current: string | null;
  /** RP already put into unfinished techs (kept when switching). */
  partial: Record<string, number>;
  /** Next techs, in order (the player's queue; the AI leaves it empty). */
  queue: string[];
  /** RP saved while nothing is being researched (max bankMonths × RP a month). */
  bank: number;
  /** RP gained last month. */
  rp: number;
}

export interface ResearchState {
  countries: Record<string, CountryResearch>;
  /** Tech id → share of world GDP (0–1) in countries that have it (for the catch-up discount). */
  share: Record<string, number>;
  /** Techs finished in the game, worldwide (for tests and the dev report). */
  stats: { finished: number };
}

/** Summed effects of the techs gained in the game, after the caps (stored on econ.tech). */
export interface TechFx {
  growth: number;
  indicators: Partial<Record<IndicatorId, number>>;
  efficiency: number;
  stability: number;
  mood: Partial<Record<GroupId, number>>;
  unemployment: number;
  inflation: number;
  research: number;
  attack: number;
  defence: number;
  naval: number;
}

export type ResearchOrder = { kind: 'research'; country: string; tech: string; action: 'start' | 'queue' | 'remove' };

// ---------------------------------------------------------------- research points

/** Research money that counts, US$ a month (each budget line × its research weight, Appendix A). */
export function researchLines(econ: EconomyState): { id: string; name: string; money: number; weight: number }[] {
  const out: { id: string; name: string; money: number; weight: number }[] = [];
  for (const l of Object.values(econ.lines)) {
    const w = LINE_BY_ID[l.id]?.feeds.research ?? 0;
    if (w > 0) out.push({ id: l.id, name: LINE_BY_ID[l.id].name, money: l.general, weight: w });
  }
  return out;
}

/** RP a month from the budget alone: 30 × (effective research spending, $ bn a month)^0.4 (design §3.7). */
export function baseResearchPoints(econ: EconomyState): number {
  let m = 0;
  for (const l of researchLines(econ)) m += l.weight * l.money;
  const x = Math.max(0, (econ.efficiency * m) / 1e9);
  return RR.rpCoef * Math.pow(x, RR.rpExponent);
}

/** The "why RP is X" breakdown. */
export function rpBreakdown(econ: EconomyState): { lines: { id: string; name: string; money: number; weight: number }[]; counted: number; efficiency: number; effective: number; base: number; bonus: number; total: number } {
  const lines = researchLines(econ);
  const counted = lines.reduce((s, l) => s + l.weight * l.money, 0);
  const effective = econ.efficiency * counted;
  const base = baseResearchPoints(econ);
  const bonus = econ.tech?.research ?? 0;
  return { lines, counted, efficiency: econ.efficiency, effective, base, bonus, total: base * (1 + bonus) };
}

// ---------------------------------------------------------------- setup

function startHas(t: TechDef, id: string, ppp: number, rp: number): boolean {
  const s = t.start;
  return (s.ppp !== undefined && ppp >= s.ppp) || (s.rp !== undefined && rp >= s.rp) || !!s.countries?.includes(id);
}

function emptyCountry(): CountryResearch {
  return { done: {}, current: null, partial: {}, queue: [], bank: 0, rp: 0 };
}

/** Techs each country has on 1 Jan 2025 (plus every prerequisite of those, so the tree stays consistent). */
export function startTechs(state: GameState, id: string): string[] {
  const econ = state.countries[id]?.econ;
  if (!econ) return [];
  const ppp = econ.gdp / Math.max(1, econ.pop);
  const rp = baseResearchPoints(econ);
  const have = new Set<string>();
  for (const t of TECHS) if (startHas(t, id, ppp, rp)) for (const x of [...prereqChain(t.id), t.id]) have.add(x);
  return TECHS.filter((t) => have.has(t.id)).map((t) => t.id);
}

function ensureCountries(state: GameState): void {
  const r = state.research!;
  for (const id of Object.keys(state.countries).sort()) {
    if (!state.countries[id].econ || r.countries[id]) continue;
    const cr = emptyCountry();
    for (const t of startTechs(state, id)) cr.done[t] = -1;
    cr.rp = baseResearchPoints(state.countries[id].econ!);
    r.countries[id] = cr;
  }
}

export function setupResearch(state: GameState): void {
  state.research = { countries: {}, share: {}, stats: { finished: 0 } };
  ensureCountries(state);
  updateShares(state);
  for (const id of Object.keys(state.research.countries).sort()) pushTechFx(state, id);
}

/** Saves from before Stage 6: research starts from the loaded date (start techs as on 1 Jan 2025, no progress). */
export function ensureResearch(state: GameState): void {
  if (!state.research) setupResearch(state);
}

// ---------------------------------------------------------------- costs and availability

export function updateShares(state: GameState): void {
  const r = state.research!;
  let world = 0;
  const own: Record<string, number> = {};
  for (const [id, cr] of Object.entries(r.countries)) {
    const g = state.countries[id]?.econ?.gdp ?? 0;
    world += g;
    for (const t of Object.keys(cr.done)) own[t] = (own[t] ?? 0) + g;
  }
  r.share = {};
  for (const t of TECHS) r.share[t.id] = world > 0 ? (own[t.id] ?? 0) / world : 0;
}

/** Catch-up discount 0…0.5: −50% once countries with half of world GDP have the tech, less before. */
export function catchUp(state: GameState, tech: string): number {
  const share = state.research?.share[tech] ?? 0;
  return RR.catchUpMax * clamp(share / RR.catchUpFullShare, 0, 1);
}

/** RP needed for a tech now (after the catch-up discount). */
export function techCost(state: GameState, tech: string): number {
  const t = TECH_BY_ID[tech];
  return Math.round(baseCost(t) * (1 - catchUp(state, tech)));
}

export function hasTech(state: GameState, c: string, tech: string): boolean {
  return state.research?.countries[c]?.done[tech] !== undefined;
}

/** Prerequisites not finished yet (direct and indirect, researchable order). */
export function missingPrereqs(state: GameState, c: string, tech: string): string[] {
  return prereqChain(tech).filter((p) => !hasTech(state, c, p));
}

export function canResearchNow(state: GameState, c: string, tech: string): boolean {
  const t = TECH_BY_ID[tech];
  return !!t && !hasTech(state, c, tech) && t.prereqs.every((p) => hasTech(state, c, p));
}

/** Months to finish `tech` at the current RP (counting what is already put in), or null when RP is 0. */
export function monthsLeft(state: GameState, c: string, tech: string): number | null {
  const cr = state.research?.countries[c];
  const rp = cr?.rp ?? 0;
  if (!cr || rp <= 0) return null;
  const left = Math.max(0, techCost(state, tech) - (cr.partial[tech] ?? 0));
  return Math.max(1, Math.ceil(left / rp));
}

/** Months until every tech in the current slot and the queue up to `tech` is done (null = never at 0 RP). */
export function queueEta(state: GameState, c: string, tech: string): number | null {
  const cr = state.research?.countries[c];
  if (!cr || cr.rp <= 0) return null;
  const list = [cr.current, ...cr.queue].filter((x): x is string => !!x);
  let need = -cr.bank;
  for (const x of list) {
    need += Math.max(0, techCost(state, x) - (cr.partial[x] ?? 0));
    if (x === tech) return Math.max(1, Math.ceil(need / cr.rp));
  }
  return null;
}

// ---------------------------------------------------------------- effects

export function emptyTechFx(): TechFx {
  return { growth: 0, indicators: {}, efficiency: 0, stability: 0, mood: {}, unemployment: 0, inflation: 0, research: 0, attack: 0, defence: 0, naval: 0 };
}

/** Effects of the techs gained during the game (not those held at the start), with the caps. */
export function techFx(cr: CountryResearch): TechFx {
  const fx = emptyTechFx();
  for (const [id, day] of Object.entries(cr.done)) {
    if (day < 0) continue;
    const e: TechEffects = TECH_BY_ID[id]?.effects ?? {};
    fx.growth += e.growth ?? 0;
    fx.efficiency += e.efficiency ?? 0;
    fx.stability += e.stability ?? 0;
    fx.unemployment += e.unemployment ?? 0;
    fx.inflation += e.inflation ?? 0;
    fx.research += e.research ?? 0;
    fx.attack += e.attack ?? 0;
    fx.defence += e.defence ?? 0;
    fx.naval += e.naval ?? 0;
    for (const [k, v] of Object.entries(e.indicators ?? {})) fx.indicators[k as IndicatorId] = (fx.indicators[k as IndicatorId] ?? 0) + (v ?? 0);
    for (const [g, v] of Object.entries(e.mood ?? {})) fx.mood[g as GroupId] = (fx.mood[g as GroupId] ?? 0) + (v ?? 0);
  }
  const C = RR.caps;
  fx.growth = clamp(fx.growth, -C.growth, C.growth);
  fx.efficiency = clamp(fx.efficiency, -C.efficiency, C.efficiency);
  fx.stability = clamp(fx.stability, -C.stability, C.stability);
  fx.research = clamp(fx.research, 0, C.research);
  fx.attack = clamp(fx.attack, 0, C.attack);
  fx.defence = clamp(fx.defence, 0, C.defence);
  fx.naval = clamp(fx.naval, 0, C.naval);
  for (const k of Object.keys(fx.indicators) as IndicatorId[]) {
    if (!INDICATOR_IDS.includes(k)) delete fx.indicators[k];
    else fx.indicators[k] = clamp(fx.indicators[k]!, -C.indicator, C.indicator);
  }
  for (const g of Object.keys(fx.mood) as GroupId[]) {
    if (!GROUP_IDS.includes(g)) delete fx.mood[g];
    else fx.mood[g] = clamp(fx.mood[g]!, -C.mood, C.mood);
  }
  return fx;
}

export function pushTechFx(state: GameState, id: string): void {
  const econ = state.countries[id]?.econ;
  const cr = state.research?.countries[id];
  if (econ && cr) econ.tech = techFx(cr);
}

/** Military multipliers for a country's divisions (1 = no change). */
export function techCombat(state: GameState, c: string): { attack: number; defence: number; naval: number } {
  const fx = state.countries[c]?.econ?.tech;
  return { attack: 1 + (fx?.attack ?? 0), defence: 1 + (fx?.defence ?? 0), naval: fx?.naval ?? 0 };
}

/** "Technology" term for a group's approval or for stability (approval.ts). */
export function techMoodTerms(econ: EconomyState, target: GroupId | 'stability'): Term[] {
  const terms: Term[] = [];
  const fx = econ.tech;
  if (fx) pushTerm(terms, 'tech', 'New technologies', target === 'stability' ? fx.stability : (fx.mood[target] ?? 0));
  return terms;
}

// ---------------------------------------------------------------- the AI's choice

/** How much an AI country wants a tech (higher = sooner). Deterministic. */
export function aiTechScore(state: GameState, c: string, tech: string): number {
  const t = TECH_BY_ID[tech];
  const econ = state.countries[c].econ!;
  const ind = econ.indicators;
  const threat = state.diplomacy?.countries[c]?.threat ?? 0;
  const atWar = econ.wars.length > 0 || state.wars.some((w) => !!w.mil && !w.mil.ended && (w.mil.sideA.includes(c) || w.mil.sideB.includes(c)));
  const w: Record<BranchId, number> = {
    economy: 1.2,
    digital: 1.2,
    energy: 1 + (ind.energy_security.value < 50 ? 0.4 : 0),
    society: 1 + (ind.health.value < 50 ? 0.3 : 0) + (ind.education.value < 45 ? 0.2 : 0),
    land: 0.5 + (atWar ? 1.5 : threat >= 1.5 ? 0.8 : 0),
    navy_air: 0.4 + (atWar ? 0.6 : threat >= 1.5 ? 0.4 : 0),
  };
  let v = w[t.branch];
  if (t.effects.research) v *= 1.15;
  if ((t.effects.unemployment ?? 0) > 0 && econ.unemployment.value > 10) v *= 0.7;
  // Unlocks something else the AI may want.
  v *= 1 + 0.08 * dependentsOf(tech).length;
  const taste = 0.8 + 0.4 * (hashSeeds(state.countries[c].aiSeed, TECH_INDEX[tech] + 1, 6) / 4294967296);
  return (v * taste * 100) / Math.max(1, techCost(state, tech));
}

export function aiPick(state: GameState, c: string): string | null {
  let best: string | null = null;
  let bestV = -Infinity;
  for (const t of TECHS) {
    if (!canResearchNow(state, c, t.id)) continue;
    const v = aiTechScore(state, c, t.id);
    if (v > bestV) {
      bestV = v;
      best = t.id;
    }
  }
  return best;
}

// ---------------------------------------------------------------- the monthly step

function finish(state: GameState, c: string, cr: CountryResearch, tech: string): void {
  cr.done[tech] = state.day;
  delete cr.partial[tech];
  cr.current = null;
  state.research!.stats.finished++;
  if (c === state.player) pushEvent(state, { day: state.day, country: c, kind: 'research', text: `Research finished: ${TECH_BY_ID[tech].name}` });
}

/** Takes the next tech from the queue (skipping ones already done or not possible yet). */
function nextFromQueue(state: GameState, c: string, cr: CountryResearch): string | null {
  cr.queue = cr.queue.filter((x) => TECH_BY_ID[x] && !hasTech(state, c, x));
  const i = cr.queue.findIndex((x) => canResearchNow(state, c, x));
  if (i < 0) return null;
  return cr.queue.splice(i, 1)[0];
}

/** The 1st of each month, after the economy (which computes the month's RP). */
export function researchMonthly(state: GameState): void {
  if (!state.research) return;
  ensureCountries(state);
  updateShares(state);
  const r = state.research;
  for (const c of Object.keys(r.countries).sort()) {
    const sim = state.countries[c];
    const econ = sim?.econ;
    if (!econ) continue;
    const cr = r.countries[c];
    const ai = c !== state.player || sim.autopilot;
    const rp = Number.isFinite(econ.research.perMonth) ? Math.max(0, econ.research.perMonth) : 0;
    cr.rp = rp;
    let pts = rp + cr.bank;
    cr.bank = 0;
    let changed = false;
    for (let guard = 0; guard < 12 && pts > 0; guard++) {
      if (cr.current && !canResearchNow(state, c, cr.current)) cr.current = null;
      if (!cr.current) cr.current = nextFromQueue(state, c, cr) ?? (ai ? aiPick(state, c) : null);
      if (!cr.current) break;
      const need = Math.max(0, techCost(state, cr.current) - (cr.partial[cr.current] ?? 0));
      if (pts >= need) {
        pts -= need;
        finish(state, c, cr, cr.current);
        changed = true;
      } else {
        cr.partial[cr.current] = (cr.partial[cr.current] ?? 0) + pts;
        pts = 0;
      }
    }
    if (pts > 0) cr.bank = Math.min(pts, RR.bankMonths * rp);
    if (changed || !econ.tech) pushTechFx(state, c);
  }
}

// ---------------------------------------------------------------- orders

/** Why the player cannot research `tech` (null = can, perhaps after its prerequisites). */
export function researchWhyNot(state: GameState, c: string, tech: string): string | null {
  if (!state.research) return 'Research is not enabled in this game';
  if (!TECH_BY_ID[tech]) return 'Unknown technology';
  if (hasTech(state, c, tech)) return 'Already researched';
  return null;
}

export function applyResearchOrder(state: GameState, o: ResearchOrder): string | null {
  const why = researchWhyNot(state, o.country, o.tech);
  if (o.action !== 'remove' && why) return why;
  const cr = state.research?.countries[o.country];
  if (!cr) return 'Research is not enabled in this game';
  const missing = missingPrereqs(state, o.country, o.tech);
  if (o.action === 'remove') {
    // Removing a tech also removes queued techs that need it.
    const drop = new Set<string>([o.tech]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const x of cr.queue) if (!drop.has(x) && TECH_BY_ID[x]?.prereqs.some((p) => drop.has(p))) (drop.add(x), (grew = true));
    }
    cr.queue = cr.queue.filter((x) => !drop.has(x));
    if (cr.current && drop.has(cr.current)) cr.current = null;
    return null;
  }
  const want = [...missing, o.tech];
  if (o.action === 'start') {
    const rest = cr.queue.filter((x) => !want.includes(x));
    const old = cr.current && !want.includes(cr.current) ? [cr.current] : [];
    cr.current = want[0];
    cr.queue = [...want.slice(1), ...old, ...rest];
  } else {
    const add = want.filter((x) => x !== cr.current && !cr.queue.includes(x));
    if (add.length === 0) return 'Already in the queue';
    if (cr.queue.length + add.length > RR.queueMax) return `The queue is full (max ${RR.queueMax})`;
    cr.queue.push(...add);
  }
  if (cr.queue.length > RR.queueMax) cr.queue = cr.queue.slice(0, RR.queueMax);
  return null;
}

export const RESEARCH_ORDER_KINDS = ['research'] as const;

