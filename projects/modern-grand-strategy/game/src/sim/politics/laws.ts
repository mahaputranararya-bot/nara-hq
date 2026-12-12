// Laws and policies (design §3.16): start levels, changes (an order), phase-in, cooldown, effects.

import { GROUP_IDS, INDICATOR_IDS, type GroupId } from '../defs';
import type { PoliticsState } from '../economy/types';
import type { GameState } from '../state';
import { checkCondition } from './conditions';
import { LAWS, LAWS_FILE, LAW_BY_ID, type LawLevel } from './data';
import { addMod } from './mods';
import { DEPTH, GOV_TYPE } from './depth';
import type { LawEffects, LawState } from './types';

/** Start level: country list (estimated) > first matching rule > default. */
export function startLevel(state: GameState, id: string, lawId: string, year = 2025): number {
  const def = LAW_BY_ID[lawId];
  const byCountry = def.start.countries?.[id];
  if (byCountry !== undefined) return byCountry;
  for (const r of def.start.rules ?? []) if (checkCondition(state, id, r.if, year)) return r.level;
  return def.start.default;
}

export function setupLaws(state: GameState, id: string): Record<string, LawState> {
  const out: Record<string, LawState> = {};
  for (const l of LAWS) {
    const lv = startLevel(state, id, l.id);
    out[l.id] = { level: lv, from: lv, progress: 1, start: lv, lockedUntil: 0 };
  }
  return out;
}

export function emptyLawEffects(): LawEffects {
  return { mood: {}, stability: 0, growth: 0, indicators: {}, unemployment: 0, inflation: 0, pensionCostPct: 0 };
}

/** Adds `f ×` a level's effects to the sum. */
function addLevel(sum: LawEffects, lv: LawLevel, f: number): void {
  const e = lv.effects;
  for (const [g, v] of Object.entries(e.mood ?? {})) sum.mood[g as GroupId] = (sum.mood[g as GroupId] ?? 0) + f * (v ?? 0);
  for (const [k, v] of Object.entries(e.indicators ?? {}))
    sum.indicators[k as keyof LawEffects['indicators']] = (sum.indicators[k as keyof LawEffects['indicators']] ?? 0) + f * (v ?? 0);
  sum.stability += f * (e.stability ?? 0);
  sum.growth += f * (e.growth ?? 0);
  sum.unemployment += f * (e.unemployment ?? 0);
  sum.inflation += f * (e.inflation ?? 0);
  sum.pensionCostPct += f * (e.pensionCostPct ?? 0);
}

/** Effects of all laws now in force, relative to the starting levels, with phase-in blending. */
export function lawEffects(laws: Record<string, LawState>): LawEffects {
  const sum = emptyLawEffects();
  for (const [id, s] of Object.entries(laws)) {
    const def = LAW_BY_ID[id];
    if (!def) continue;
    addLevel(sum, def.levels[s.level], s.progress);
    addLevel(sum, def.levels[s.from], 1 - s.progress);
    addLevel(sum, def.levels[s.start], -1);
  }
  return sum;
}

/** Why a law change is not allowed (null = allowed). */
export function canChangeLaw(state: GameState, id: string, lawId: string, level: number, mi: number): string | null {
  const pol = state.countries[id]?.pol;
  const def = LAW_BY_ID[lawId];
  if (!pol?.laws || !def) return 'Unknown law';
  if (!Number.isInteger(level) || level < 0 || level >= def.levels.length) return 'No such level';
  const s = pol.laws[lawId];
  if (s.level === level) return 'Already at that level';
  if (mi < s.lockedUntil) return `Changed recently: locked for ${s.lockedUntil - mi} more months`;
  return lawGateReason(pol, lawId, level);
}

/** Rework 6a: levels the government type does not allow (politics-depth.json lawGates). */
export function lawGateReason(pol: PoliticsState, lawId: string, level: number): string | null {
  const type = pol.gov?.type;
  const gates = type ? DEPTH.lawGates[type] : undefined;
  if (!type || !gates || typeof gates === 'string') return null;
  const allowed = gates[lawId];
  if (!allowed || allowed.includes(level)) return null;
  return `Not allowed under a ${(GOV_TYPE[type]?.name ?? type).toLowerCase()}`;
}

/** Starts a change: phase-in, one-off cost, losers feel it twice at first, then a cooldown. */
export function changeLaw(state: GameState, id: string, pol: PoliticsState, lawId: string, level: number, mi: number): void {
  const def = LAW_BY_ID[lawId];
  const s = pol.laws![lawId];
  // A change during a phase-in starts from the blended level that is nearest.
  s.from = s.progress >= 0.5 ? s.level : s.from;
  s.level = level;
  s.progress = 0;
  s.lockedUntil = mi + def.cooldownMonths;
  const fade = LAWS_FILE.changeFadeMonths;
  const label = `Law change: ${def.name}`;
  const cc = def.changeCost;
  if (cc.stability) addMod(pol, `law_${lawId}`, label, 'stability', cc.stability, fade);
  const before = def.levels[s.from].effects.mood ?? {};
  const after = def.levels[level].effects.mood ?? {};
  for (const g of GROUP_IDS) {
    const loss = Math.min(0, (after[g] ?? 0) - (before[g] ?? 0));
    const v = loss + (cc.mood?.[g] ?? 0);
    if (v) addMod(pol, `law_${lawId}`, label, g, v, fade);
  }
  pushLawFx(state, id, pol);
}

/** Monthly phase-in. */
export function lawsMonthly(state: GameState, id: string, pol: PoliticsState): void {
  let moved = false;
  for (const [lid, s] of Object.entries(pol.laws ?? {})) {
    if (s.progress >= 1) continue;
    s.progress = Math.min(1, s.progress + 1 / Math.max(1, LAW_BY_ID[lid]?.phaseMonths ?? 1));
    if (s.progress >= 1) s.from = s.level;
    moved = true;
  }
  if (moved || !pol.lawFx) pushLawFx(state, id, pol);
}

/** Stores the summed effects where the economy reads them. */
export function pushLawFx(state: GameState, id: string, pol: PoliticsState): void {
  pol.lawFx = lawEffects(pol.laws ?? {});
  const econ = state.countries[id].econ;
  if (econ) econ.lawPensionPct = pol.lawFx.pensionCostPct;
  for (const k of Object.keys(pol.lawFx.indicators)) if (!INDICATOR_IDS.includes(k as never)) delete pol.lawFx.indicators[k as never];
}
