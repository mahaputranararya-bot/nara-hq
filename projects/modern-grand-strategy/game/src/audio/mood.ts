// Rework item 11 (design v0.3 §10): which music mood fits the game now, when music may change, and the
// rate limiter that keeps effects from piling up at fast speeds. Pure functions (unit-tested).

export type Mood = 'menu' | 'peace' | 'tension' | 'war' | 'crisis';

export interface MoodInput {
  /** The player's country is in at least one war. */
  atWar: boolean;
  /** Stability 0-100 (Crisis below 25). */
  stability: number;
  /** World tension 0-100 (Tension above 40). */
  tension: number;
  /** Someone is building a case for war against the player. */
  justifiedAgainst: boolean;
}

/** §10.2: War first, then Crisis (stability < 25), then Tension (world tension > 40 or a justification against you), else Peace. */
export function selectMood(i: MoodInput): Mood {
  if (i.atWar) return 'war';
  if (i.stability < 25) return 'crisis';
  if (i.tension > 40 || i.justifiedAgainst) return 'tension';
  return 'peace';
}

/** Reads the mood input from a game state (loose types so the audio code does not depend on the sim). */
export function moodInputFrom(state: any, player: string): MoodInput {
  const c = state?.countries?.[player];
  const mil = state?.military;
  return {
    atWar: (c?.econ?.wars?.length ?? 0) > 0,
    stability: c?.pol?.stability ?? 50,
    tension: mil?.tension ?? 0,
    justifiedAgainst: (mil?.justifications ?? []).some((j: any) => j?.target === player),
  };
}

/**
 * What the music player should do: keep the current phrase going, switch at the end of the phrase,
 * or switch now (with the 4 s crossfade). It switches now only when the mood becomes War, or when
 * moving between the main menu and a game (a new screen).
 */
export function musicStep(current: Mood | null, wanted: Mood): 'keep' | 'at_phrase_end' | 'now' {
  if (current === wanted) return 'keep';
  if (current === null) return 'now';
  if (wanted === 'war' || wanted === 'menu' || current === 'menu') return 'now';
  return 'at_phrase_end';
}

export type Cue =
  | 'click'
  | 'confirm'
  | 'desk'
  | 'desk_urgent'
  | 'page'
  | 'building'
  | 'battle_won'
  | 'battle_lost'
  | 'strike'
  | 'sting_election'
  | 'sting_upheaval';

/** Cues that share a timer (one battle sound per few seconds, won or lost). */
const GROUP: Partial<Record<Cue, string>> = { battle_won: 'battle', battle_lost: 'battle', desk_urgent: 'desk', sting_election: 'sting', sting_upheaval: 'sting' };

/** Shortest gap (real milliseconds) between two sounds of the same kind. */
export const MIN_GAP_MS: Record<string, number> = {
  click: 70,
  confirm: 350,
  desk: 1500,
  page: 2000,
  building: 2500,
  battle: 5000,
  strike: 4000,
  sting: 3000,
};

/** Most important first: when several cues come in one update, the big news is heard. */
export const PRIORITY: Cue[] = ['sting_upheaval', 'sting_election', 'strike', 'battle_lost', 'battle_won', 'desk_urgent', 'building', 'desk', 'page', 'confirm', 'click'];

export function sortCues(cues: Cue[]): Cue[] {
  return [...new Set(cues)].sort((a, b) => PRIORITY.indexOf(a) - PRIORITY.indexOf(b));
}

/**
 * Rate limiter: each kind has its own minimum gap, and at most `maxEvents` news sounds (everything but
 * clicks) play in any `windowMs`. A click right after another sound is skipped (the button already made one).
 */
export class RateLimiter {
  private last = new Map<string, number>();
  private recent: number[] = [];
  private lastAny = -Infinity;
  constructor(
    private readonly windowMs = 2000,
    private readonly maxEvents = 3,
  ) {}

  allow(cue: Cue, now: number): boolean {
    const key = GROUP[cue] ?? cue;
    const gap = MIN_GAP_MS[key] ?? 500;
    if (now - (this.last.get(key) ?? -Infinity) < gap) return false;
    if (cue === 'click') {
      if (now - this.lastAny < 150) return false;
    } else {
      this.recent = this.recent.filter((t) => now - t < this.windowMs);
      if (this.recent.length >= this.maxEvents) return false;
      this.recent.push(now);
    }
    this.last.set(key, now);
    this.lastAny = now;
    return true;
  }
}

/** Small seeded random numbers (mulberry32), so the music varies but repeats for the same seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mixSeed(a: number, b: number): number {
  let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
