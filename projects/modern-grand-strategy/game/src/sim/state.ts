// The game state: everything the simulation needs, as plain JSON-friendly data.
// The map and UI only read this; they never change it directly (they send orders instead).

import { seedRng, nextU32, type RngState } from './rng';

export interface CountrySim {
  id: string;
  /** Per-country random seed, reserved for AI personality in Stage 5. */
  aiSeed: number;
}

export interface ProvinceSim {
  owner: string;
  /** Who holds it right now (different from owner when occupied, e.g. Crimea). */
  controller: string;
}

export interface GameState {
  version: 1;
  seed: number;
  rng: RngState;
  /** Days since the start date (day 0 = 1 January 2025). */
  day: number;
  player: string | null;
  countries: Record<string, CountrySim>;
  provinces: ProvinceSim[];
}

/** The minimal data needed to start a game (taken from the processed data files). */
export interface ScenarioInput {
  countries: { id: string }[];
  provinces: { owner: string; controller?: string }[];
}

export function createInitialState(input: ScenarioInput, seed: number, player: string | null = null): GameState {
  const rng = seedRng(seed);
  const countries: Record<string, CountrySim> = {};
  // Sorted so the result does not depend on the order of the data file.
  for (const c of [...input.countries].sort((a, b) => a.id.localeCompare(b.id))) {
    countries[c.id] = { id: c.id, aiSeed: nextU32(rng) };
  }
  return {
    version: 1,
    seed,
    rng,
    day: 0,
    player,
    countries,
    provinces: input.provinces.map((p) => ({ owner: p.owner, controller: p.controller ?? p.owner })),
  };
}
