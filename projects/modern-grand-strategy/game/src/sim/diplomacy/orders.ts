// Player (and test) orders for diplomacy (design §3.5). War justification stays the Stage 4 order `justify_war`.
import type { GameState } from '../state';
import { endAlliance, endTradeDeal, imposeSanctions, liftSanctions, propose, proposalWhyNot, startEffort, stopEffort } from './proposals';
import type { ProposalKind } from './types';

export type DiplomacyOrder =
  /** Send diplomats to improve relations (on) or call them back (off). */
  | { kind: 'improve_relations'; country: string; target: string; on: boolean }
  /** Ask another country for a defence pact, a trade deal, or to lift its sanctions on you. The answer comes with a "why". */
  | { kind: 'propose'; country: string; target: string; proposal: ProposalKind }
  | { kind: 'end_treaty'; country: string; target: string; treaty: 'alliance' | 'trade_deal' }
  | { kind: 'impose_sanctions'; country: string; target: string }
  | { kind: 'lift_sanctions'; country: string; target: string };

export const DIPLOMACY_ORDER_KINDS = ['improve_relations', 'propose', 'end_treaty', 'impose_sanctions', 'lift_sanctions'] as const;

export function applyDiplomacyOrder(state: GameState, o: DiplomacyOrder): string | null {
  if (!state.diplomacy || !state.military) return 'Diplomacy is not enabled in this game';
  if (o.target === o.country) return 'Not with yourself';
  if (!state.countries[o.target]?.econ) return 'Unknown country';
  const ai = o.country !== state.player;
  switch (o.kind) {
    case 'improve_relations':
      return o.on ? startEffort(state, o.country, o.target) : stopEffort(state, o.country, o.target);
    case 'propose': {
      const why = proposalWhyNot(state, o.country, o.target, o.proposal);
      if (why) return why;
      propose(state, o.country, o.target, o.proposal, ai);
      return null;
    }
    case 'end_treaty':
      return o.treaty === 'alliance' ? endAlliance(state, o.country, o.target, ai) : endTradeDeal(state, o.country, o.target, ai);
    case 'impose_sanctions':
      return imposeSanctions(state, o.country, o.target, ai);
    case 'lift_sanctions':
      return liftSanctions(state, o.country, o.target, ai);
  }
}
