// One simulation step = one game day.
//
// Fixed order each day: player orders -> random stream -> project build progress -> (on the 1st)
// the monthly economy and politics update. Every system uses the seeded RNG (or a stream derived
// from the seed), so a game with the same seed and the same orders always plays out the same way.

import { dayToDate, type GameDate } from './calendar';
import { stepMonth, type MonthHooks } from './economy/month';
import { projectsDaily } from './economy/projects';
import { applyOrders } from './orders';
import { nextU32 } from './rng';
import type { GameState } from './state';
import { stage3Daily, stage3Monthly } from './politics/stage3';
import { monthIndex } from './economy/month';
import { militaryDaily, militaryMonthly } from './military';
import { diplomacyMonthly } from './diplomacy';
import { researchMonthly } from './research';
import { navairDaily, navairMonthly } from './navair';
import { deskDaily } from './desk';
import { missilesDaily, missilesMonthly } from './missiles';

export interface TickResult {
  date: GameDate;
  newMonth: boolean;
  newYear: boolean;
}

/** Advances the state by one day. Mutates `state` in place and returns what happened. */
export function tick(state: GameState, hooks?: MonthHooks): TickResult {
  applyOrders(state);
  state.day += 1;
  const date = dayToDate(state.day);
  // Advance the random stream once per day so later systems stay in step across saves.
  nextU32(state.rng);
  projectsDaily(state);
  const newMonth = date.day === 1;
  if (newMonth) {
    stepMonth(state, date.year, date.month, hooks);
    researchMonthly(state);
    diplomacyMonthly(state, date.month);
    militaryMonthly(state);
    navairMonthly(state);
    missilesMonthly(state);
    stage3Monthly(state, date.year, monthIndex(date.year, date.month));
  }
  navairDaily(state);
  missilesDaily(state);
  militaryDaily(state);
  stage3Daily(state, date.year, date.month, date.day);
  deskDaily(state);
  return { date, newMonth, newYear: newMonth && date.month === 1 };
}

/** Runs `days` ticks and returns the last result (or null if days is 0). */
export function runDays(state: GameState, days: number): TickResult | null {
  let last: TickResult | null = null;
  for (let i = 0; i < days; i++) last = tick(state);
  return last;
}
