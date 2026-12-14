// Rework 9: small helpers used by the air war and the land AI (no imports from the rest of missiles/, so no cycles).
import type { GameState } from '../state';
import { enemyMap } from '../military/map';
import { NUCLEAR } from '../military/rules';

/** §6.6 deterrence line: the AI stops advancing when its side holds this share of a nuclear power's land. */
export const DETERRENCE_LINE = 0.2;

/** Air-defence level of a province after strike damage. */
export function adLevel(state: GameState, p: number): number {
  const l = state.provinces[p]?.econ?.buildings?.air_defence ?? 0;
  if (!l) return 0;
  return l * (1 - (state.missiles?.dmg[`${p}:air_defence`] ?? 0));
}

/** Share of a nuclear power's land held by its enemies (the §6.6 deterrence line is 20%). */
export function heldShareOf(state: GameState, n: string): number {
  let tot = 0;
  let held = 0;
  const en = enemyMap(state).get(n);
  for (const p of state.provinces) {
    if (p.owner !== n) continue;
    tot++;
    if (p.controller !== n && en?.has(p.controller)) held++;
  }
  return tot ? held / tot : 0;
}

const lineCache = new WeakMap<GameState, { day: number; m: Map<string, boolean> }>();
/** §6.6: may an AI army still advance into this nuclear power's land? */
export function pastDeterrenceLine(state: GameState, owner: string): boolean {
  if (!NUCLEAR.includes(owner)) return false;
  let h = lineCache.get(state);
  if (!h || h.day !== state.day) lineCache.set(state, (h = { day: state.day, m: new Map() }));
  let v = h.m.get(owner);
  if (v === undefined) h.m.set(owner, (v = heldShareOf(state, owner) >= DETERRENCE_LINE));
  return v;
}

