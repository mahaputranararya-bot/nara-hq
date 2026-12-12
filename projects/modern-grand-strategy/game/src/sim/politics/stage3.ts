// Stage 3 politics orchestration (design §3.16): setup, the monthly step (laws phase in, mods fade,
// elections, events) and the daily step (player event deadlines, historical events).

import { seedRng } from '../rng';
import type { GameState, ScenarioInput } from '../state';
import { hashSeeds } from '../util';
import { ELECTIONS } from './data';
import { electionsMonthly, setupElection } from './elections';
import { emptyMemory, eventsDaily, eventsMonthly } from './events';
import { lawsMonthly, pushLawFx, setupLaws } from './laws';
import { decayMods } from './mods';
import { depthMonthly, ensureDepth, setupGov } from './depth';
import type { PoliticsSettings } from './types';

export const DEFAULT_SETTINGS: PoliticsSettings = { enabled: true, historicalEvents: false, maxEventsPlayer: 8, maxEventsAi: 2 };

export function setupStage3(state: GameState, input?: ScenarioInput): void {
  const o = input?.options;
  state.politics = {
    settings: { ...DEFAULT_SETTINGS, enabled: o?.politics ?? true, historicalEvents: o?.historicalEvents ?? false },
    pending: [],
    nextUid: 1,
    historicalDone: [],
    stats: { elections: 0, leaderChanges: 0, events: 0 },
    depth: { coupAttempts: 0, coups: 0, revolutions: 0, reforms: 0, typeChanges: 0, log: [] },
  };
  const byId = new Map((input?.countries ?? []).map((c) => [c.id, c]));
  for (const id of Object.keys(state.countries).sort()) {
    const ci = byId.get(id);
    setupCountry(state, id, ci?.econ?.govType ?? null, ci?.econ?.resourceRentsPctGdp ?? 0, ci?.leader ?? null, ci?.econ?.gini ?? null);
  }
}

function setupCountry(state: GameState, id: string, govType: string | null, rents: number | null, leader: ScenarioInput['countries'][number]['leader'], gini: number | null = null): void {
  const c = state.countries[id];
  const pol = c.pol;
  if (!c.econ || !pol) return;
  pol.govType = govType;
  pol.region = ELECTIONS.countries[id]?.region ?? 'Unknown';
  pol.resourceRents = rents ?? 0;
  pol.leader = { name: leader?.name ?? `Leader of ${c.econ.name}`, title: leader?.title ?? 'Leader', party: leader?.party ?? null, since: 0 };
  pol.election = setupElection(id, pol.democracy);
  pol.mods = [];
  pol.ev = emptyMemory(2025);
  pol.laws = setupLaws(state, id);
  pushLawFx(state, id, pol);
  setupGov(state, id, govType, gini);
}

/** Saves from before Stage 3: fill in what is missing (no leader names; politics on). */
export function ensureStage3(state: GameState): void {
  if (!state.politics) {
    setupStage3(state);
    return;
  }
  for (const [id, c] of Object.entries(state.countries)) if (c.econ && c.pol && !c.pol.laws) setupCountry(state, id, null, 0, null);
  ensureDepth(state);
}

/** Runs on the 1st of each month, after the economy and approval update. */
export function stage3Monthly(state: GameState, year: number, mi: number): void {
  ensureStage3(state);
  if (!state.politics!.settings.enabled) return;
  for (const id of Object.keys(state.countries).sort()) {
    const c = state.countries[id];
    const pol = c.pol;
    if (!c.econ || !pol) continue;
    decayMods(pol);
    lawsMonthly(state, id, pol);
    const rng = seedRng(hashSeeds(state.seed, mi, c.aiSeed, 11));
    electionsMonthly(state, id, pol, mi, rng);
    eventsMonthly(state, id, pol, mi, year, rng);
    depthMonthly(state, id, pol, mi);
  }
}

export function stage3Daily(state: GameState, year: number, month: number, day: number): void {
  if (!state.politics?.settings.enabled) return;
  eventsDaily(state, year, month, day);
}
