// Relations, war declaration, war score and peace (design §3.5, §3.6).
import { RULES } from '../defs';
import { warOnOwnSoil } from '../economy/setup';
import { pushEvent } from '../orders';
import { addMod } from '../politics/mods';
import type { GroupId } from '../defs';
import { GROUP_IDS } from '../defs';
import type { GameState, WarSim } from '../state';
import { clamp } from '../util';
import { capitalOf, findPath, friendSet } from './map';
import { MIL } from './rules';
import type { PeaceDeal, WarMil, WarReason } from './types';
import { baseRelation, changeRelationValue, relationValue } from '../diplomacy/relations';
import { onJustificationStarted, onWarEnded, wearyOf } from '../diplomacy/hooks';

// ---- relations (design §3.5; Stage 5 parts live in diplomacy/relations.ts) ----

export { baseRelation };

export function relation(state: GameState, a: string, b: string): number {
  return relationValue(state, a, b);
}

export function changeRelation(state: GameState, a: string, b: string, delta: number): void {
  changeRelationValue(state, a, b, delta);
}

export function relationsMonthly(state: GameState): void {
  const r = state.military!.relMod;
  for (const k of Object.keys(r)) {
    const v = r[k];
    const nv = Math.abs(v) <= MIL.relationsDriftPerMonth ? 0 : v - Math.sign(v) * MIL.relationsDriftPerMonth;
    if (nv === 0) delete r[k];
    else r[k] = nv;
  }
}

/** Military allies (shared military alliance or defence pact). */
export function militaryAllies(state: GameState, c: string): string[] {
  const out = new Set<string>();
  for (const al of state.military?.alliances ?? []) if (al.military && al.members.includes(c)) for (const m of al.members) if (m !== c) out.add(m);
  return [...out].sort();
}

// ---- war declaration ----

export function atWarWith(state: GameState, a: string, b: string): WarSim | undefined {
  return state.wars.find((w) => w.mil && !w.mil.ended && ((w.mil.sideA.includes(a) && w.mil.sideB.includes(b)) || (w.mil.sideB.includes(a) && w.mil.sideA.includes(b))));
}

/** Unions so close that members cannot go to war with each other (they are not military alliances). */
export const CLOSE_UNIONS = ['EU'];

/** A treaty that rules out a war between c and t (defence pact, military alliance, EU), or null. Stage 5 fix. */
export function treatyBar(state: GameState, c: string, t: string): string | null {
  for (const al of state.military?.alliances ?? []) {
    if (!al.members.includes(c) || !al.members.includes(t)) continue;
    if (al.id.startsWith('PACT_')) return 'You have a defence pact with them: end the pact first';
    if (al.military) return `You are allies (${al.id}): you cannot attack an ally`;
    if (CLOSE_UNIONS.includes(al.id)) return `You are both in the ${al.id}: members do not attack each other`;
  }
  return null;
}

/** A truce after a peace between the two (the AI keeps it, and so must the player before building a new case). */
export function truceWith(state: GameState, a: string, b: string): number | null {
  const t = state.diplomacy?.truces.find((x) => x.until > state.day && ((x.a === a && x.b === b) || (x.a === b && x.b === a)));
  return t ? t.until : null;
}

export function canJustify(state: GameState, c: string, target: string, reason: WarReason): string | null {
  if (!state.military) return 'War is not enabled in this game';
  if (c === target) return 'Cannot justify a war on yourself';
  if (!state.countries[target]?.econ) return 'Unknown country';
  if (!['claim', 'threat', 'ally_request'].includes(reason)) return 'A justification needs a reason (claim, threat or ally request)';
  if (atWarWith(state, c, target)) return 'Already at war';
  const bar = treatyBar(state, c, target);
  if (bar) return bar;
  if (truceWith(state, c, target) !== null) return 'Truce after your last war with them (5 years): no new case for war yet';
  if (state.military.justifications.some((j) => j.country === c && j.target === target)) return 'Already justifying';
  return null;
}

export function startJustification(state: GameState, c: string, target: string, reason: WarReason): void {
  state.military!.justifications.push({ country: c, target, reason, startDay: state.day, readyDay: state.day + MIL.justifyDays });
  onJustificationStarted(state, c, target);
}

export function canDeclare(state: GameState, c: string, target: string): string | null {
  if (!state.military) return 'War is not enabled in this game';
  if (c === target) return 'Cannot declare war on yourself';
  if (!state.countries[target]?.econ || !state.countries[c]?.econ) return 'Unknown country';
  if (atWarWith(state, c, target)) return 'Already at war';
  return treatyBar(state, c, target);
}

function setWarKind(state: GameState, c: string, warId: string, kind: 'own_soil' | 'abroad'): void {
  const econ = state.countries[c]?.econ;
  if (!econ) return;
  if (!econ.wars.some((w) => w.id === warId)) econ.wars.push({ id: warId, kind });
  refreshInflationGoal(state, c);
}

export function refreshInflationGoal(state: GameState, c: string): void {
  const econ = state.countries[c]?.econ;
  if (!econ) return;
  econ.inflation.goal = RULES.economy.inflation.cbGoal[econ.incomeGroup] + (warOnOwnSoil(econ) ? RULES.economy.war.inflationGoalExtra : 0);
}

function allGroups(state: GameState, c: string, key: string, label: string, value: number, months: number): void {
  const pol = state.countries[c]?.pol;
  if (!pol) return;
  for (const g of GROUP_IDS as GroupId[]) addMod(pol, key, label, g, value, months);
}

/** Declares war (§3.5): costs, relations, the new war, and defensive allies joining. Returns the war id. */
export function declareWar(state: GameState, c: string, target: string): string {
  const mil = state.military!;
  const ji = mil.justifications.findIndex((j) => j.country === c && j.target === target && j.readyDay <= state.day);
  const justified = ji >= 0;
  if (justified) mil.justifications.splice(ji, 1);
  mil.justifications = mil.justifications.filter((j) => !(j.country === c && j.target === target));
  allGroups(state, c, 'war_declared', justified ? 'Declared a justified war' : 'Declared war without justification', justified ? MIL.declareApproval.justified : MIL.declareApproval.unjustified, 12);
  const st = justified ? MIL.declareStability.justified : MIL.declareStability.unjustified;
  if (st !== 0 && state.countries[c].pol) addMod(state.countries[c].pol!, 'war_declared', 'Declared war without justification', 'stability', st, 12);
  const targetAllies = militaryAllies(state, target);
  const R = MIL.declareRelations;
  for (const other of Object.keys(state.countries).sort()) {
    if (other === c) continue;
    const friend = justified && other !== target && !targetAllies.includes(other) && relation(state, other, target) >= R.friendLevel;
    changeRelation(state, c, other, justified ? R.everyoneJustified + (friend ? R.targetFriends : 0) : R.everyone);
  }
  for (const a of targetAllies) if (a !== c) changeRelation(state, c, a, MIL.declareRelations.targetAllies);

  const id = `war-${state.day}-${c}-${target}`;
  const name = `${state.countries[c].econ?.name ?? c}–${state.countries[target].econ?.name ?? target} war`;
  const wm: WarMil = { sideA: [c], sideB: [target], startDay: state.day, goalsA: 'all', goalsB: 'all', battlesA: 0, battlesB: 0, justified, v8: true, lossA: 0, lossB: 0, hist: [] };
  state.wars.push({ id, name, participants: [{ country: c, kind: 'abroad' }, { country: target, kind: 'own_soil' }], mil: wm });
  setWarKind(state, c, id, 'abroad');
  setWarKind(state, target, id, 'own_soil');
  pushEvent(state, { day: state.day, country: c, kind: 'war', text: `${name} declared${justified ? '' : ' (no justification)'}` });

  // Defensive allies (military alliances and defence pacts) of the target join; the player is asked.
  for (const a of targetAllies) {
    if (a === c || militaryAllies(state, c).includes(a) || !state.countries[a]?.econ) continue;
    if (a === state.player) {
      mil.offers.push({ uid: mil.nextOfferUid++, kind: 'call_to_arms', war: id, from: target, to: a, day: state.day });
      pushEvent(state, { day: state.day, country: a, kind: 'war', text: `Call to arms: ${state.countries[target].econ?.name ?? target} asks you to join the ${name}. Answer in the War panel (W).` });
      continue;
    }
    joinWar(state, id, a, 'B');
  }
  return id;
}

export function joinWar(state: GameState, warId: string, c: string, side: 'A' | 'B'): void {
  const w = state.wars.find((x) => x.id === warId);
  if (!w?.mil || w.mil.ended) return;
  const list = side === 'A' ? w.mil.sideA : w.mil.sideB;
  if (w.mil.sideA.includes(c) || w.mil.sideB.includes(c)) return;
  list.push(c);
  w.participants.push({ country: c, kind: 'abroad' });
  setWarKind(state, c, warId, 'abroad');
  pushEvent(state, { day: state.day, country: c, kind: 'war', text: `${state.countries[c].econ?.name ?? c} joins the ${w.name}` });
}

// ---- war score ----

/** Occupied GDP share of `losers`' provinces held by `winners`, 0–1. */
export function occupiedShare(state: GameState, losers: string[], winners: string[]): number {
  let tot = 0;
  let occ = 0;
  for (const p of state.provinces) {
    if (!losers.includes(p.owner)) continue;
    const g = p.econ?.gdp ?? 0;
    tot += g;
    if (winners.includes(p.controller)) occ += g;
  }
  return tot > 0 ? occ / tot : 0;
}

/** Rework 8 (design §5.2): the four parts of a war score, side A positive. */
export interface ScoreParts {
  goals: number;
  battles: number;
  casualties: number;
  seaAir: number;
  total: number;
}

export interface ScoreInput {
  /** Value of our war goals that we hold, and the value of all our war goals. */
  ourHeld: number;
  ourTotal: number;
  /** Value of their war goals (our land) that they hold, and the value of all their goals. */
  theirHeld: number;
  theirTotal: number;
  won: number;
  lost: number;
  theirLoss: number;
  ourLoss: number;
  /** Sea/air balance −1…1. */
  seaAir: number;
  /** Goals part at the start (starting wars count only changes since 1 Jan 2025). */
  offset?: number;
}

/**
 * The §5.2 formula: 50 × goals held (ours − theirs, each as a share of that side's goal value) + 20 × battle
 * balance + 15 × casualty balance + 15 × sea/air balance, clamped to −100…100. Worked example = +44.
 */
export function scoreFormula(x: ScoreInput): ScoreParts {
  const goals = 50 * ((x.ourTotal > 0 ? x.ourHeld / x.ourTotal : 0) - (x.theirTotal > 0 ? x.theirHeld / x.theirTotal : 0)) - (x.offset ?? 0);
  const battles = (20 * (x.won - x.lost)) / Math.max(5, x.won + x.lost);
  const casualties = x.theirLoss + x.ourLoss > 0 ? (15 * (x.theirLoss - x.ourLoss)) / (x.theirLoss + x.ourLoss) : 0;
  const seaAir = 15 * clamp(x.seaAir, -1, 1);
  return { goals, battles, casualties, seaAir, total: clamp(goals + battles + casualties + seaAir, -100, 100) };
}

/** Goal provinces of a side: its list, or every province owned by the other side ('all'). */
export function goalProvinces(state: GameState, m: WarMil, side: 'A' | 'B'): number[] {
  const g = side === 'A' ? m.goalsA : m.goalsB;
  if (g !== 'all') return g;
  const other = side === 'A' ? m.sideB : m.sideA;
  const out: number[] = [];
  for (let i = 0; i < state.provinces.length; i++) if (other.includes(state.provinces[i].owner)) out.push(i);
  return out;
}

/** Goal value of a province (its GDP; at least a small floor so empty land still counts). */
export function goalValue(state: GameState, p: number): number {
  return Math.max(1e8, state.provinces[p].econ?.gdp ?? 0);
}

function goalSums(state: GameState, m: WarMil, side: 'A' | 'B'): { held: number; total: number } {
  const mine = side === 'A' ? m.sideA : m.sideB;
  let held = 0;
  let total = 0;
  for (const p of goalProvinces(state, m, side)) {
    const v = goalValue(state, p);
    total += v;
    if (mine.includes(state.provinces[p].controller)) held += v;
  }
  return { held, total };
}

/** The four parts of side A's war score (§5.2). */
export function warScoreParts(state: GameState, m: WarMil): ScoreParts {
  const a = goalSums(state, m, 'A');
  const b = goalSums(state, m, 'B');
  return scoreFormula({
    ourHeld: a.held,
    ourTotal: a.total,
    theirHeld: b.held,
    theirTotal: b.total,
    won: m.battlesA,
    lost: m.battlesB,
    theirLoss: m.lossB ?? 0,
    ourLoss: m.lossA ?? 0,
    seaAir: m.seaAir ?? 0,
    offset: m.scoreOffset ?? 0,
  });
}

/** Goals part without the offset (used to set the offset of starting wars and old saves). */
export function goalsPartRaw(state: GameState, m: WarMil): number {
  return warScoreParts(state, { ...m, scoreOffset: 0 }).goals;
}

/** War score of side A (−100…100); side B has the opposite. Rework 8: the §5.2 formula. */
export function warScore(state: GameState, m: WarMil): number {
  if (!m.v8) {
    // Old saves: the starting offset was on the old scale; re-base the goals part on today's lines.
    m.v8 = true;
    if (m.scoreOffset !== undefined) m.scoreOffset = goalsPartRaw(state, m);
  }
  return warScoreParts(state, m).total;
}

/** Land share counted the way the score counts it (50 points = all of the other side's economy). */
export const LAND_POINTS = 50;

export function scoreFor(state: GameState, m: WarMil, c: string): number {
  const s = warScore(state, m);
  return m.sideA.includes(c) ? s : -s;
}

/** Points a deal costs the side that gives (0 for white peace). */
export function dealValue(state: GameState, m: WarMil, deal: PeaceDeal, winner: 'A' | 'B'): number {
  if (deal === 'white_peace') return 0;
  if (deal === 'reparations') return 10;
  const losers = winner === 'A' ? m.sideB : m.sideA;
  const winners = winner === 'A' ? m.sideA : m.sideB;
  // A ceasefire freezes the lines without handing land over for good: it counts half (Stage 5).
  return (deal === 'ceasefire' ? 0.5 : 1) * LAND_POINTS * occupiedShare(state, losers, winners);
}

/** The side that holds more of the other side's economy (null when nobody holds enemy land). */
export function holderSide(state: GameState, m: WarMil): 'A' | 'B' | null {
  const a = occupiedShare(state, m.sideB, m.sideA);
  const b = occupiedShare(state, m.sideA, m.sideB);
  if (a <= 0 && b <= 0) return null;
  return a >= b ? 'A' : 'B';
}

/** Would an AI country accept this deal? (§3.6, Stage 5 fix: war score, land held, weariness and war length). */
export function aiAccepts(state: GameState, m: WarMil, c: string, deal: PeaceDeal, winner: 'A' | 'B' | null): boolean {
  const s = scoreFor(state, m, c);
  const mySide = m.sideA.includes(c) ? 'A' : 'B';
  const mine = mySide === 'A' ? m.sideA : m.sideB;
  const theirs = mySide === 'A' ? m.sideB : m.sideA;
  // Stage 5: a war-weary country settles for less (see diplomacy/ai.ts).
  const weary = wearyOf(state, c, m);
  const young = state.day - m.startDay < MIL.peaceMinDays;
  // Land on both sides as held today (incl. land held since before 1 Jan 2025, like Crimea).
  const iHold = LAND_POINTS * occupiedShare(state, theirs, mine);
  const theyHold = LAND_POINTS * occupiedShare(state, mine, theirs);
  if (deal === 'white_peace' || winner === null) {
    const giveBack = iHold - theyHold;
    if (giveBack > 0) {
      // Handing back land we hold: only when clearly losing (weariness helps, but never in the first months).
      if (weary) return -s >= Math.max(10, 0.5 * giveBack);
      return young ? -s >= 50 : -s >= Math.max(25, 0.8 * giveBack);
    }
    // We gain land back or nothing changes: the attacker does not give up a fresh war it is not losing.
    if (young && m.scoreOffset === undefined && m.sideA[0] === c && giveBack === 0) return s <= -10;
    return s <= 25 || (weary && s <= 50);
  }
  if (deal === 'ceasefire' && winner === mySide) {
    // Lines frozen with us holding more: fine when tired, or when the war has dragged on and is not going our way.
    if (weary) return true;
    return young ? s <= -25 : s < 0;
  }
  if (winner === mySide) return true;
  // Any deal but a ceasefire also hands back the land we hold.
  const v = dealValue(state, m, deal, winner) + (deal === 'ceasefire' ? 0 : iHold);
  return -s >= 0.8 * v || (weary && -s >= 0.4 * v - 10);
}

// ---- peace ----

/** Moves a province to a new owner (economy lists and sums). */
export function transferProvince(state: GameState, p: number, newOwner: string): void {
  const prov = state.provinces[p];
  const old = prov.owner;
  if (old === newOwner) return;
  const eo = state.countries[old]?.econ;
  const en = state.countries[newOwner]?.econ;
  if (eo && en && prov.econ) {
    eo.provinces = eo.provinces.filter((i) => i !== p);
    en.provinces.push(p);
    en.provinces.sort((a, b) => a - b);
    eo.gdp -= prov.econ.gdp;
    eo.pop -= prov.econ.pop;
    en.gdp += prov.econ.gdp;
    en.pop += prov.econ.pop;
  } else if (eo || en) return; // only move provinces between simulated economies
  prov.owner = newOwner;
  prov.controller = newOwner;
  delete state.military!.occupation[p];
}

export function endWar(state: GameState, warId: string, deal: PeaceDeal, winner: 'A' | 'B' | null): void {
  const mil = state.military!;
  const w = state.wars.find((x) => x.id === warId);
  if (!w?.mil || w.mil.ended) return;
  const m = w.mil;
  const all = [...m.sideA, ...m.sideB];
  for (let p = 0; p < state.provinces.length; p++) {
    const prov = state.provinces[p];
    if (!all.includes(prov.owner) || prov.controller === prov.owner || !all.includes(prov.controller)) continue;
    const ownerSide = m.sideA.includes(prov.owner) ? 'A' : 'B';
    const ctrlSide = m.sideA.includes(prov.controller) ? 'A' : 'B';
    if (ownerSide === ctrlSide) continue;
    // A ceasefire freezes the lines: occupied land stays occupied (owner unchanged), like Crimea at the start.
    if (deal === 'ceasefire') continue;
    if (deal === 'take_occupied' && winner === ctrlSide && !(state.provinces[p].owner === state.provinces[p].controller)) {
      const ownerEcon = state.countries[prov.owner]?.econ;
      // Never take a country's last province.
      if (ownerEcon && ownerEcon.provinces.length <= 1) prov.controller = prov.owner;
      else transferProvince(state, p, prov.controller);
    } else prov.controller = prov.owner;
    if (prov.controller === prov.owner) delete mil.occupation[p];
  }
  if (deal === 'reparations' && winner) {
    const payer = winner === 'A' ? m.sideB[0] : m.sideA[0];
    const payee = winner === 'A' ? m.sideA[0] : m.sideB[0];
    const gdp = state.countries[payer]?.econ?.gdp ?? 0;
    const per = (MIL.reparationsShareGdp * gdp) / 12;
    mil.countries[payer]?.reparations.push({ other: payee, perMonth: per, monthsLeft: MIL.reparationsMonths });
    mil.countries[payee]?.reparations.push({ other: payer, perMonth: -per, monthsLeft: MIL.reparationsMonths });
  }
  m.ended = { day: state.day, deal, winner };
  onWarEnded(state, w, deal);
  mil.stats.peaceDeals++;
  mil.offers = mil.offers.filter((o) => o.war !== warId);
  for (const c of all) {
    const econ = state.countries[c]?.econ;
    if (!econ) continue;
    econ.wars = econ.wars.filter((x) => x.id !== warId);
    refreshInflationGoal(state, c);
    if (econ.wars.length === 0) for (const i of econ.provinces) if (state.provinces[i].econ) state.provinces[i].econ!.warZone = false;
  }
  // Divisions left in foreign land walk home, or are brought back to the capital.
  for (const d of mil.divisions) {
    if (friendSet(state, d.country).has(state.provinces[d.prov].controller)) continue;
    const cap = capitalOf(state, d.country);
    const path = cap !== null ? findPath(state, d.country, d.prov, cap) : null;
    if (cap !== null && !path) {
      d.prov = cap;
      d.path = [];
    } else if (path) d.path = path;
    d.prog = 0;
  }
  const names: Record<PeaceDeal, string> = { white_peace: 'white peace', take_occupied: 'occupied provinces handed over', reparations: 'reparations', ceasefire: 'ceasefire on the current lines' };
  pushEvent(state, { day: state.day, country: m.sideA[0], kind: 'war', text: `Peace: ${w.name} ends (${names[deal]})` });
}

/** An offer of peace from country `from` (its side's leader) for a war. AI answers at once; the player gets an offer. */
export function offerPeace(state: GameState, warId: string, from: string, deal: PeaceDeal): string | null {
  const w = state.wars.find((x) => x.id === warId);
  const m = w?.mil;
  if (!m || m.ended) return 'No such war';
  if (!m.sideA.includes(from) && !m.sideB.includes(from)) return 'Not in this war';
  const fromSide = m.sideA.includes(from) ? 'A' : 'B';
  // White peace: nobody wins. Take/reparations: the offering side gives if it is losing, else demands.
  const s = scoreFor(state, m, from);
  const other = fromSide === 'A' ? 'B' : 'A';
  const winner: 'A' | 'B' | null = deal === 'white_peace' ? null : deal === 'ceasefire' ? holderSide(state, m) : s < 0 ? other : fromSide;
  return proposePeace(state, warId, from, deal, winner);
}

/** Sends a peace deal with a given winner to the other side's leader (AI answers at once; the player gets an offer). */
export function proposePeace(state: GameState, warId: string, from: string, deal: PeaceDeal, winner: 'A' | 'B' | null): string | null {
  const w = state.wars.find((x) => x.id === warId);
  const m = w?.mil;
  if (!m || m.ended) return 'No such war';
  const fromSide = m.sideA.includes(from) ? 'A' : 'B';
  const to = fromSide === 'A' ? m.sideB[0] : m.sideA[0];
  if (to === state.player && !state.countries[to]?.autopilot) {
    const mil = state.military!;
    if (mil.offers.some((o) => o.war === warId && o.kind === 'peace' && o.to === to)) return 'An offer is already waiting';
    mil.offers.push({ uid: mil.nextOfferUid++, kind: 'peace', war: warId, from, to, deal, winner, day: state.day });
    pushEvent(state, { day: state.day, country: to, kind: 'war', text: `Peace offer: ${state.countries[from]?.econ?.name ?? from} offers ${deal.replace('_', ' ')} in the ${w!.name}. Answer in the War panel (W).` });
    return null;
  }
  if (!aiAccepts(state, m, to, deal, winner)) return `${state.countries[to]?.econ?.name ?? to} refuses`;
  endWar(state, warId, deal, winner);
  return null;
}

export function answerOffer(state: GameState, c: string, uid: number, accept: boolean): string | null {
  const mil = state.military;
  const o = mil?.offers.find((x) => x.uid === uid && x.to === c);
  if (!mil || !o) return 'No such offer';
  mil.offers = mil.offers.filter((x) => x !== o);
  if (o.kind === 'call_to_arms') {
    if (accept) joinWar(state, o.war, c, 'B');
    else changeRelation(state, c, o.from, -30);
    return null;
  }
  if (accept) endWar(state, o.war, o.deal ?? 'white_peace', o.winner ?? null);
  return null;
}
