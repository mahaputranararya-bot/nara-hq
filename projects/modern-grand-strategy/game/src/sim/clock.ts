// Real time -> game days. Pure and testable: the UI calls clockStep() every frame with the
// milliseconds that passed, and runs tick() as many times as it returns.

export type Speed = 1 | 2 | 3 | 4 | 5;

/** Game days per real second for speeds 1-5. */
export const DAYS_PER_SECOND: Record<Speed, number> = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 };

/** Never run more than this many days in one frame (stops a slow laptop from freezing). */
export const MAX_DAYS_PER_FRAME = 4;

export interface ClockState {
  paused: boolean;
  speed: Speed;
  /** Fraction of a day carried over to the next frame. */
  carry: number;
}

export function createClock(): ClockState {
  return { paused: true, speed: 1, carry: 0 };
}

/** Returns how many days should be simulated for `elapsedMs` of real time. Mutates `clock.carry`. */
export function clockStep(clock: ClockState, elapsedMs: number): number {
  if (clock.paused || elapsedMs <= 0) return 0;
  // Ignore huge gaps (e.g. the browser tab was in the background).
  const ms = Math.min(elapsedMs, 250);
  clock.carry += (ms / 1000) * DAYS_PER_SECOND[clock.speed];
  let days = Math.floor(clock.carry);
  clock.carry -= days;
  if (days > MAX_DAYS_PER_FRAME) days = MAX_DAYS_PER_FRAME;
  return days;
}
