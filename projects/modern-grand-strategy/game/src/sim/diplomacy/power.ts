// Military power and threat (design §3.8): threat from a neighbour = their power / ours × (1.5 if relations < 0, else 0.5).
import { UNITS } from '../military/rules';
import type { GameState } from '../state';
import { relationValue } from './relations';

/** Abstract power of every country's army: (attack + defence) / 2 × strength × equipment × quality. */
export function computePowers(state: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  const mil = state.military;
  if (!mil) return out;
  for (const d of mil.divisions) {
    const u = UNITS[d.type];
    const q = mil.countries[d.country]?.quality ?? 1;
    out[d.country] = (out[d.country] ?? 0) + ((u.attack + u.defence) / 2) * d.str * (0.3 + 0.7 * d.eq) * q;
  }
  return out;
}

/** Power as of the last monthly update (0 when unknown). */
export function powerOf(state: GameState, c: string): number {
  return state.diplomacy?.countries[c]?.power ?? 0;
}

/** Floor for the divisor, about one infantry division: countries without an army are not infinitely threatened. */
export const POWER_FLOOR = 10;

export function threatScore(state: GameState, c: string, from: string): number {
  // Allies (military alliance or defence pact) do not threaten each other (Stage 5 fix).
  if ((state.military?.alliances ?? []).some((a) => a.military && a.members.includes(c) && a.members.includes(from))) return 0;
  return (powerOf(state, from) / Math.max(POWER_FLOOR, powerOf(state, c))) * (relationValue(state, c, from) < 0 ? 1.5 : 0.5);
}

/** Countries linked by land or by a sea link of the war map. */
export function buildNeighbours(state: GameState): Record<string, string[]> {
  const out: Record<string, Set<string>> = {};
  const map = state.military?.map;
  if (!map) return {};
  state.provinces.forEach((p, i) => {
    for (const [q] of map.nb[i] ?? []) {
      const o = state.provinces[q]?.owner;
      if (!o || o === p.owner) continue;
      (out[p.owner] ??= new Set()).add(o);
    }
  });
  const res: Record<string, string[]> = {};
  for (const k of Object.keys(out).sort()) res[k] = [...out[k]].sort();
  return res;
}

/** Monthly: power and the highest neighbour threat of every country. */
export function updatePowerAndThreats(state: GameState): void {
  const d = state.diplomacy!;
  const p = computePowers(state);
  for (const c of Object.keys(d.countries)) d.countries[c].power = p[c] ?? 0;
  for (const c of Object.keys(d.countries).sort()) {
    let best = 0;
    let from: string | null = null;
    for (const n of d.neighbours[c] ?? []) {
      const t = threatScore(state, c, n);
      if (t > best) ((best = t), (from = n));
    }
    d.countries[c].threat = best;
    d.countries[c].threatFrom = from;
  }
}
