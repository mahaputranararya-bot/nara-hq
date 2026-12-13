// Military orders (player and AI): recruit, move, justify, declare, peace, answer offers.
import type { GameState } from '../state';
import { findPath } from './map';
import { MIL, UNIT_TYPES, UNITS } from './rules';
import { refreshSupply } from './setup';
import type { PeaceDeal, UnitType, WarReason } from './types';
import { answerOffer, canDeclare, canJustify, declareWar, offerPeace, startJustification } from './war';

export type MilitaryOrder =
  | { kind: 'recruit'; country: string; unit: UnitType; province: number }
  | { kind: 'move_division'; country: string; division: number; province: number }
  | { kind: 'justify_war'; country: string; target: string; reason: WarReason }
  | { kind: 'declare_war'; country: string; target: string }
  | { kind: 'offer_peace'; country: string; war: string; deal: PeaceDeal }
  | { kind: 'answer_offer'; country: string; uid: number; accept: boolean }
  | { kind: 'set_auto_defend'; country: string; on: boolean }
  | { kind: 'set_generals'; country: string; on: boolean };

/** Starts recruiting a division (takes months, costs money and manpower). Returns the reason if not possible. */
export function recruit(state: GameState, c: string, unit: UnitType, prov: number): string | null {
  const mil = state.military;
  if (!mil) return 'War is not enabled in this game';
  const cm = mil.countries[c];
  if (!cm || !UNIT_TYPES.includes(unit)) return 'Unknown unit type';
  const p = state.provinces[prov];
  if (!p || p.owner !== c || p.controller !== c) return 'Recruit only in a province you own and hold';
  const u = UNITS[unit];
  if (cm.manpower < u.soldiers) return `Not enough manpower (${Math.floor(cm.manpower).toLocaleString('en')} available, ${u.soldiers.toLocaleString('en')} needed)`;
  cm.manpower -= u.soldiers;
  const total = MIL.recruitCostMonths * u.cost * cm.unitPrice;
  mil.recruiting.push({ country: c, type: unit, prov, daysLeft: u.recruitMonths * 30, payPerMonth: total / u.recruitMonths, monthsToPay: u.recruitMonths });
  return null;
}

export function applyMilitaryOrder(state: GameState, o: MilitaryOrder): string | null {
  const mil = state.military;
  if (!mil) return 'War is not enabled in this game';
  switch (o.kind) {
    case 'recruit':
      return recruit(state, o.country, o.unit, o.province);
    case 'move_division': {
      const d = mil.divisions.find((x) => x.id === o.division);
      if (!d || d.country !== o.country) return 'No such division';
      const path = findPath(state, o.country, d.prov, o.province);
      if (!path) return 'No route (only through your own or allied land, or into an enemy province next to it)';
      d.path = path;
      d.prog = 0;
      return null;
    }
    case 'justify_war': {
      const why = canJustify(state, o.country, o.target, o.reason);
      if (why) return why;
      startJustification(state, o.country, o.target, o.reason);
      return null;
    }
    case 'declare_war': {
      const why = canDeclare(state, o.country, o.target);
      if (why) return why;
      declareWar(state, o.country, o.target);
      refreshSupply(state);
      return null;
    }
    case 'offer_peace':
      return offerPeace(state, o.war, o.country, o.deal);
    case 'answer_offer':
      return answerOffer(state, o.country, o.uid, o.accept);
    case 'set_auto_defend': {
      const cm = mil.countries[o.country];
      if (!cm) return 'Unknown country';
      cm.autoDefend = o.on;
      return null;
    }
    case 'set_generals': {
      const cm = mil.countries[o.country];
      if (!cm) return 'Unknown country';
      cm.generals = o.on;
      return null;
    }
  }
}

