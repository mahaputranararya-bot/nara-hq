// One simulation step = one game day.
//
// Stage 1 only moves the calendar forward. Later stages add systems here, in a fixed order
// (economy -> politics -> diplomacy -> military -> AI), each one getting the same seeded RNG,
// so a game with the same seed and the same player orders always plays out the same way.

import { dayToDate, type GameDate } from './calendar';
import { nextU32 } from './rng';
import type { GameState } from './state';

export interface TickResult {
  date: GameDate;
  newMonth: boolean;
  newYear: boolean;
}

/** Advances the state by one day. Mutates `state` in place and returns what happened. */
export function tick(state: GameState): TickResult {
  state.day += 1;
  const date = dayToDate(state.day);
  // Advance the random stream once per day so later systems stay in step across saves.
  nextU32(state.rng);
  return { date, newMonth: date.day === 1, newYear: date.day === 1 && date.month === 1 };
}

/** Runs `days` ticks and returns the last result (or null if days is 0). */
export function runDays(state: GameState, days: number): TickResult | null {
  let last: TickResult | null = null;
  for (let i = 0; i < days; i++) last = tick(state);
  return last;
}
