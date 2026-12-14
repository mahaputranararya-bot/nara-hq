// The game state: everything the simulation needs, as plain JSON-friendly data.
// The map and UI only read this; they never change it directly (they send orders instead).

import { seedRng, nextU32, type RngState } from './rng';
import type { EconomyScenarioInput, ProvinceScenarioInput, ScenarioOptions, WarScenarioInput, WorldScenarioInput } from './input';
import type {
  EconomyState,
  HistoryState,
  PoliticsState,
  ProjectSim,
  ProvinceEconomy,
  SimEvent,
  WorldSim,
} from './economy/types';
import type { Order } from './orders';
import { setupEconomy } from './economy/setup';
import { setupStage3 } from './politics/stage3';
import type { WorldPolitics } from './politics/types';
import type { MilitaryMapInput, MilitaryState, WarMil } from './military/types';
import { setupMilitary } from './military/setup';
import { setupDiplomacy } from './diplomacy';
import type { DiplomacyState } from './diplomacy/types';
import { setupResearch, type ResearchState } from './research';
import { setupNavAir } from './navair';
import type { NavAirState } from './navair/types';
import { setupResources } from './resources';
import type { ResourcesState } from './resources/types';
import type { DeskState } from './desk';
import { setupMissiles, type MissileState } from './missiles';

export interface CountrySim {
  id: string;
  /** Per-country random seed (business cycle; AI personality in Stage 5). */
  aiSeed: number;
  /** Autopilot for this country even if it is the player's (§3.12 "just watch" mode). */
  autopilot: boolean;
  /** Missing when the country's economy is not simulated (no population data). */
  econ?: EconomyState;
  pol?: PoliticsState;
  history?: HistoryState;
}

export interface ProvinceSim {
  owner: string;
  /** Who holds it right now (different from owner when occupied, e.g. Crimea). */
  controller: string;
  /** Missing when the owner's economy is not simulated. */
  econ?: ProvinceEconomy;
}

export interface WarSim {
  id: string;
  name: string;
  participants: { country: string; kind: 'own_soil' | 'civil' | 'abroad' }[];
  /** Stage 4: sides, goals, battles and the ending (missing for wars that are economic only). */
  mil?: WarMil;
}

export interface GameState {
  version: 2;
  seed: number;
  rng: RngState;
  /** Days since the start date (day 0 = 1 January 2025). */
  day: number;
  player: string | null;
  countries: Record<string, CountrySim>;
  provinces: ProvinceSim[];
  world: WorldSim;
  wars: WarSim[];
  projects: ProjectSim[];
  nextProjectId: number;
  /** Orders waiting to be applied at the start of the next tick. */
  orders: Order[];
  /** Recent messages (newest last, capped). */
  events: SimEvent[];
  /** Stage 3 politics (elections, laws, events). Missing in older saves: filled in on the next update. */
  politics?: WorldPolitics;
  /** Stage 4 land war (missing when the scenario has no war map). */
  military?: MilitaryState;
  /** Stage 5 diplomacy (relations parts, trade deals, sanctions, AI decisions). Missing = off. */
  diplomacy?: DiplomacyState;
  /** Stage 6 research (tech tree, research points). Missing = off. */
  research?: ResearchState;
  /** Stage 6 navy and air force (fleets, air wings, sea zones). Missing = off. */
  navair?: NavAirState;
  /** Stage 6 resources and trade (production, prices, flows, export policy). Missing = off. */
  resources?: ResourcesState;
  /** Rework item 2: the player's Desk of decision cards (design v0.3 §1.3). Missing = filled in on the 1st. */
  desk?: DeskState;
  /** Rework item 9: missile stocks, strike damage and reports (design v0.3 §6). Missing = off (old saves get it on load). */
  missiles?: MissileState;
}

/** The data needed to start a game. Only ids and owners are required; everything else is optional. */
export interface ScenarioInput {
  countries: { id: string; econ?: EconomyScenarioInput; leader?: { name: string | null; title: string | null; party: string | null } | null }[];
  provinces: { owner: string; controller?: string; econ?: ProvinceScenarioInput }[];
  wars?: WarScenarioInput[];
  world?: WorldScenarioInput;
  options?: ScenarioOptions;
  /** Stage 4: the war map (adjacency, terrain, capitals). Without it there is no land war. */
  military?: MilitaryMapInput;
  /** Alliances and blocs (military ones can join defensive wars). */
  blocs?: { id: string; type: string; members: string[] }[];
}

export function createInitialState(input: ScenarioInput, seed: number, player: string | null = null): GameState {
  const rng = seedRng(seed);
  const countries: Record<string, CountrySim> = {};
  // Sorted so the result does not depend on the order of the data file.
  for (const c of [...input.countries].sort((a, b) => a.id.localeCompare(b.id))) {
    countries[c.id] = { id: c.id, aiSeed: nextU32(rng), autopilot: false };
  }
  const state: GameState = {
    version: 2,
    seed,
    rng,
    day: 0,
    player,
    countries,
    provinces: input.provinces.map((p) => ({ owner: p.owner, controller: p.controller ?? p.owner })),
    world: { oil: 75, oil0: 75, oilPrev: 75 },
    wars: [],
    projects: [],
    nextProjectId: 1,
    orders: [],
    events: [],
  };
  setupEconomy(state, input);
  setupStage3(state, input);
  setupMilitary(state, input);
  if (input.options?.diplomacy) setupDiplomacy(state);
  if (input.options?.research) setupResearch(state);
  if (input.options?.navy && input.military) setupNavAir(state, input.military);
  if (input.options?.resources) setupResources(state, rentsFromInput(input));
  if (input.options?.navy && input.military) setupMissiles(state);
  return state;
}

/** Oil and gas rents (% GDP) from the scenario, for producers not named in data/resources.json. */
export function rentsFromInput(input: ScenarioInput): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  for (const c of input.countries) {
    const o = c.econ?.oilRentsPctGdp ?? 0;
    const g = c.econ?.gasRentsPctGdp ?? 0;
    if (o > 0 || g > 0) out[c.id] = [o, g];
  }
  return out;
}
