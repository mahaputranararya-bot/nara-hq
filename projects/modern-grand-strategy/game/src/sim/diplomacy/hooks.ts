// Small Stage 5 hooks called from the war code (military/war.ts). Leaf module: no import of war.ts.
import type { WarMil, PeaceDeal } from '../military/types';
import type { GameState, WarSim } from '../state';
import { changeRelationValue } from './relations';
import { DIPLO } from './rules';
import type { DiploLogKind } from './types';

export function diploLog(state: GameState, kind: DiploLogKind, a: string, b: string, text: string, ai: boolean): void {
  const d = state.diplomacy;
  if (!d) return;
  d.log.push({ seq: ++d.logSeq, day: state.day, kind, a, b, text, ai });
  if (d.log.length > DIPLO.logMax) d.log.splice(0, d.log.length - DIPLO.logMax);
}

export const nameOf = (state: GameState, c: string) => state.countries[c]?.econ?.name ?? c;

/** The target notices a justification being built: relations drop a little (Stage 5). */
export function onJustificationStarted(state: GameState, c: string, target: string): void {
  const d = state.diplomacy;
  if (!d) return;
  changeRelationValue(state, c, target, DIPLO.rel.justifyHit);
  d.stats.justifications++;
  diploLog(state, 'justify', c, target, `${nameOf(state, c)} builds a case for war against ${nameOf(state, target)}`, c !== state.player);
}

/** After a peace: a truce between the two war leaders (no AI war between them for a while), weariness cleared. */
export function onWarEnded(state: GameState, w: WarSim, deal: PeaceDeal): void {
  const d = state.diplomacy;
  const m = w.mil;
  if (!d || !m) return;
  const a = m.sideA[0];
  const b = m.sideB[0];
  if (a && b) d.truces.push({ a, b, until: state.day + DIPLO.war.truceDays });
  d.truces = d.truces.filter((t) => t.until > state.day);
  for (const c of [...m.sideA, ...m.sideB]) if (d.countries[c]) delete d.countries[c].weariness[w.id];
  d.stats.peaceDeals++;
  diploLog(state, 'peace', a, b, `${w.name} ends (${deal.replace('_', ' ')})`, true);
}

/** Weariness limit of a country (aggressive leaders fight on longer). */
export function wearyLimit(state: GameState, c: string): number {
  return DIPLO.peace.wearyBase + DIPLO.peace.wearyPerAggression * personality(state, c).aggression;
}

/** Is country c tired of this war? (only with Stage 5 diplomacy on) */
export function wearyOf(state: GameState, c: string, m: WarMil): boolean {
  const d = state.diplomacy;
  if (!d) return false;
  const w = state.wars.find((x) => x.mil === m);
  if (!w) return false;
  return (d.countries[c]?.weariness[w.id] ?? 0) >= wearyLimit(state, c);
}

export interface Personality {
  /** 0–1, most countries low (product of two uniform numbers). */
  aggression: number;
  /** 0–1. */
  caution: number;
}

/** AI personality from the country's aiSeed (§3.8), fixed for the whole game. */
export function personality(state: GameState, c: string): Personality {
  const seed = state.countries[c]?.aiSeed ?? 0;
  const u = (k: number) => {
    let h = (seed ^ Math.imul(k, 0x9e3779b1)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return { aggression: u(1) * u(2), caution: u(3) };
}
