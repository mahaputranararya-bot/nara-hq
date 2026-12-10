// Rework item 2b: the two auto-slow triggers that are not Desk cards or new wars (design v0.3 §1.2):
// an election 30 days away, and a battle starting near the capital. Pure, so tests can check them.

import { dateToDay } from '../sim/calendar';
import type { GameState } from '../sim';
import { capitalOf, friendSet } from '../sim/military/map';
import { battleProvinces } from './military';

/** Days ahead at which a coming election slows the game. */
export const ELECTION_WARN_DAYS = 30;
/** "Near the capital": the capital or a province up to this many steps away. */
export const CAPITAL_STEPS = 2;

/** Month index of the player's next election when it is at most 30 days away (else null). */
export function electionSoon(state: GameState, id: string): number | null {
  const pol = state.countries[id]?.pol;
  const el = pol?.election;
  if (!el || !pol.democracy) return null;
  const day = dateToDay({ year: 2025 + Math.floor(el.next / 12), month: (el.next % 12) + 1, day: 1 });
  const left = day - state.day;
  return left >= 0 && left <= ELECTION_WARN_DAYS ? el.next : null;
}

/** Provinces within CAPITAL_STEPS land/sea steps of the country's capital (the capital included). */
export function nearCapital(state: GameState, id: string): Set<number> {
  const out = new Set<number>();
  const cap = capitalOf(state, id);
  const nb = state.military?.map.nb;
  if (cap === null || !nb) return out;
  let ring = [cap];
  out.add(cap);
  for (let s = 0; s < CAPITAL_STEPS; s++) {
    const next: number[] = [];
    for (const p of ring) for (const [q] of nb[p] ?? []) if (!out.has(q)) (out.add(q), next.push(q));
    ring = next;
  }
  return out;
}

/** Battle provinces near the capital where the player's side is fighting. */
export function battlesNearCapital(state: GameState, id: string): number[] {
  const near = nearCapital(state, id);
  if (near.size === 0) return [];
  const friends = friendSet(state, id);
  const fighting = new Set<number>();
  for (const d of state.military?.divisions ?? []) if (d.fighting > 0 && friends.has(d.country)) fighting.add(d.path.length > 0 ? d.path[0] : d.prov);
  // A battle may also be an enemy attacking an undefended-looking province held by a friend.
  for (const p of battleProvinces(state)) if (friends.has(state.provinces[p]?.controller ?? '')) fighting.add(p);
  return [...fighting].filter((p) => near.has(p));
}
