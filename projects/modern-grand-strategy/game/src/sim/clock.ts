// Real time -> game days. Pure and testable: the UI calls clockStep() every frame with the
// milliseconds that passed, and runs tick() as many times as it returns.

export type Speed = 1 | 2 | 3 | 4 | 5;

/**
 * Game days per real second for speeds 1-5 (design v0.3 §1.2). Speed 2 is the normal speed: 4 real
 * seconds a day, about 2 minutes a month and 24 minutes a year. Speed 5 (skip) is ~30 s a year.
 */
export const DAYS_PER_SECOND: Record<Speed, number> = { 1: 1 / 6, 2: 1 / 4, 3: 1, 4: 4, 5: 12 };

/** The speed a new game starts at (normal). */
export const DEFAULT_SPEED: Speed = 2;

/** Short names shown on the speed buttons' tooltips. */
export const SPEED_NAMES: Record<Speed, string> = { 1: 'slow, 6 s a day', 2: 'normal, 4 s a day', 3: 'fast, 1 day a second', 4: '4 days a second', 5: 'skip, 12 days a second' };

/** Never run more than this many days in one frame (stops a slow laptop from freezing). */
export const MAX_DAYS_PER_FRAME = 4;

export interface ClockState {
  paused: boolean;
  speed: Speed;
  /** Fraction of a day carried over to the next frame. */
  carry: number;
}

export function createClock(): ClockState {
  return { paused: true, speed: DEFAULT_SPEED, carry: 0 };
}

/** Returns how many days should be simulated for `elapsedMs` of real time. Mutates `clock.carry`. */
export function clockStep(clock: ClockState, elapsedMs: number): number {
  if (clock.paused || elapsedMs <= 0) return 0;
  // Ignore huge gaps (e.g. the browser tab was in the background).
  const ms = Math.min(elapsedMs, 250);
  clock.carry += (ms / 1000) * DAYS_PER_SECOND[clock.speed];
  // The tiny margin stops float sums like 0.9999999 from losing a day at slow speeds.
  let days = Math.floor(clock.carry + 1e-9);
  clock.carry -= days;
  if (days > MAX_DAYS_PER_FRAME) days = MAX_DAYS_PER_FRAME;
  return days;
}
