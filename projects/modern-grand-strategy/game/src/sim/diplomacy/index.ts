// Stage 5 diplomacy + AI nations (design §3.5, §3.8): setup, the monthly step, public helpers.
// Runs only when the game has the war map and the scenario option `diplomacy` is on (new games from the menu).
import diplomacyJson from '../../../data/diplomacy.json';
import type { GameState } from '../state';
import { aiAlliances, aiBudget, aiPeace, aiReactToWars, aiSanctions, aiTrade, aiWars, rivalIncidents, wearinessMonthly } from './ai';
import { updateDiploEconomy } from './economy';
import { effortsMonthly } from './proposals';
import { buildNeighbours, updatePowerAndThreats } from './power';
import { pairKey } from './relations';
import type { DiplomacyState, FixedRelation } from './types';

interface DiplomacyFile {
  rivalries: { a: string; b: string; value: number; why: string }[];
  partners: { a: string; b: string; value: number; why: string }[];
  sanctions: { target: string; by: string[]; why: string }[];
}
export const DIPLOMACY_DATA = diplomacyJson as unknown as DiplomacyFile;

function ensureCountries(state: GameState): void {
  const d = state.diplomacy!;
  for (const c of Object.keys(state.countries).sort())
    if (state.countries[c].econ && !d.countries[c]) d.countries[c] = { power: 0, threat: 0, threatFrom: null, weariness: {}, sanctionHit0: 0, sanctionCost0: 0, sanctionShare0: 0 };
}

export function setupDiplomacy(state: GameState): void {
  const mil = state.military;
  if (!mil) return;
  const has = (c: string) => !!state.countries[c]?.econ;
  const fixed: Record<string, FixedRelation[]> = {};
  const add = (a: string, b: string, value: number, label: string, kind: FixedRelation['kind']) => {
    if (!has(a) || !has(b) || a === b || value === 0) return;
    (fixed[pairKey(a, b)] ??= []).push({ value, label, kind });
  };
  for (const r of DIPLOMACY_DATA.rivalries) add(r.a, r.b, r.value, `Rivalry: ${r.why}`, 'rivalry');
  for (const p of DIPLOMACY_DATA.partners) add(p.a, p.b, p.value, `Partners: ${p.why}`, 'partner');
  const eu = mil.alliances.find((x) => x.id === 'EU')?.members ?? [];
  const sanctions: DiplomacyState['sanctions'] = [];
  for (const s of DIPLOMACY_DATA.sanctions) {
    const by = new Set<string>();
    for (const x of s.by) for (const y of x === 'EU' ? eu : [x]) by.add(y);
    for (const x of [...by].sort()) if (has(x) && has(s.target) && x !== s.target) sanctions.push({ by: x, target: s.target, since: 0, start: true });
  }
  state.diplomacy = {
    neighbours: buildNeighbours(state),
    fixed,
    tradeDeals: [],
    sanctions,
    efforts: [],
    truces: [],
    countries: {},
    answers: [],
    nextUid: 1,
    log: [],
    logSeq: 0,
    lastAiWarDay: -100000,
    aiWars: [],
    stats: { aiWars: 0, peaceDeals: 0, alliances: 0, tradeDeals: 0, sanctions: 0, justifications: 0 },
    reacted: [],
    rev: 1,
  };
  ensureCountries(state);
  updatePowerAndThreats(state);
  updateDiploEconomy(state, true);
}

/** Saves from before Stage 5 (with the war map): switch diplomacy on from the loaded date. */
export function ensureDiplomacy(state: GameState): void {
  if (state.military && !state.diplomacy) setupDiplomacy(state);
}

/** The 1st of each month, after the economy and before the war's monthly step. */
export function diplomacyMonthly(state: GameState, month: number): void {
  if (!state.diplomacy || !state.military) return;
  ensureCountries(state);
  updatePowerAndThreats(state);
  effortsMonthly(state);
  rivalIncidents(state);
  wearinessMonthly(state);
  aiPeace(state);
  aiReactToWars(state);
  aiWars(state);
  aiSanctions(state);
  aiTrade(state);
  aiAlliances(state);
  aiBudget(state, month);
  updateDiploEconomy(state);
}

export { relationValue as relation, relationTerms, structuralTerms, tradeDeal, sanction, dealCount, pairKey } from './relations';
export { evaluateProposal, proposalWhyNot, effortSlots, effortGain, pactId, enemiesOf, inMilWar } from './proposals';
export { warCheck, mainScore, isAi } from './ai';
export { personality, wearyOf, wearyLimit } from './hooks';
export { powerOf, threatScore } from './power';
export { DIPLO } from './rules';
export { applyDiplomacyOrder, DIPLOMACY_ORDER_KINDS, type DiplomacyOrder } from './orders';
