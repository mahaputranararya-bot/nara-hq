// Treaties, sanctions, relation efforts and the answer to a proposal with its "why" (design §3.5).
import { pushEvent } from '../orders';
import { militaryAllies } from '../military/war';
import { NUCLEAR } from '../military/rules';
import type { GameState } from '../state';
import { pushTerm, sumTerms, type Term } from '../util';
import { diploLog, nameOf } from './hooks';
import { powerOf, POWER_FLOOR } from './power';
import { changeRelationValue, dealCount, freeDemocracy, pairKey, relationValue, relationWithoutSanctions, sanction, tradeDeal } from './relations';
import { DIPLO } from './rules';
import type { DiploAnswer, ProposalKind } from './types';

const gdp = (state: GameState, c: string) => state.countries[c]?.econ?.gdp ?? 0;

export const pactId = (a: string, b: string) => (a < b ? `PACT_${a}_${b}` : `PACT_${b}_${a}`);

/** Is c fighting a war with fronts right now? */
export function inMilWar(state: GameState, c: string): boolean {
  return state.wars.some((w) => w.mil && !w.mil.ended && (w.mil.sideA.includes(c) || w.mil.sideB.includes(c)));
}

/** Enemies of c in active wars. */
export function enemiesOf(state: GameState, c: string): string[] {
  const out = new Set<string>();
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended) continue;
    if (m.sideA.includes(c)) m.sideB.forEach((x) => out.add(x));
    if (m.sideB.includes(c)) m.sideA.forEach((x) => out.add(x));
  }
  return [...out].sort();
}

/** Why a proposal cannot even be made (null = it can). */
export function proposalWhyNot(state: GameState, from: string, to: string, kind: ProposalKind): string | null {
  if (!state.diplomacy || !state.military) return 'Diplomacy is not enabled in this game';
  if (from === to) return 'Not with yourself';
  if (!state.countries[to]?.econ || !state.countries[from]?.econ) return 'Unknown country';
  if (to === state.player && !state.countries[to].autopilot) return 'Proposals to the player are not supported yet';
  if (!['alliance', 'trade_deal', 'lift_sanctions'].includes(kind)) return 'Unknown proposal';
  if (kind === 'alliance' && militaryAllies(state, from).includes(to)) return 'Already allies';
  if (kind === 'trade_deal' && tradeDeal(state, from, to)) return 'A trade deal already exists';
  if (kind === 'lift_sanctions' && !sanction(state, to, from)) return `${nameOf(state, to)} has no sanctions on you`;
  return null;
}

/** How `to` judges a proposal from `from`: terms that add up to the score; accepted when score ≥ 0. */
export function evaluateProposal(state: GameState, from: string, to: string, kind: ProposalKind): { accept: boolean; score: number; terms: Term[] } {
  const terms: Term[] = [];
  const rel = relationValue(state, to, from);
  const d = state.diplomacy!;
  if (kind === 'alliance') {
    const P = DIPLO.pact;
    pushTerm(terms, 'relations', 'Relations with you', rel / 2);
    if (rel < P.minRelation) pushTerm(terms, 'friendship', `Relations below +${P.minRelation}: not close enough for a pact`, P.lowRelation);
    pushTerm(terms, 'commitment', 'A defence pact is a big commitment', -25);
    if (inMilWar(state, from)) pushTerm(terms, 'their_wars', 'You are at war (we would be pulled in)', -50);
    const cases = (state.military?.justifications ?? []).filter((j) => j.country === from);
    if (cases.length) pushTerm(terms, 'war_case', `You are building a case for war on ${nameOf(state, cases[0].target)}`, P.warCase);
    // Our own main threat: a partner strong enough to stand up to it protects us.
    const myFoe = d.countries[to]?.threatFrom;
    const protects =
      !!myFoe && myFoe !== from && relationValue(state, to, myFoe) < 0 && relationValue(state, from, myFoe) < 0 && powerOf(state, from) >= 0.5 * powerOf(state, myFoe);
    // The worst rival we would have to face for you, or a rival we share.
    let risk = 0;
    let riskWho = '';
    let shared = 0;
    for (const n of d.neighbours[from] ?? []) {
      if (n === to || relationValue(state, from, n) >= 0 || powerOf(state, n) <= 0) continue;
      // Nobody wants to be pulled into a war with a nuclear-armed state, rival or not.
      const nuclear = NUCLEAR.includes(n);
      if ((!nuclear && relationValue(state, to, n) <= -30) || n === myFoe) {
        shared = 15;
        continue;
      }
      const r = nuclear ? 40 : Math.min(30, (20 * powerOf(state, n)) / Math.max(POWER_FLOOR, powerOf(state, to)));
      if (r > risk) ((risk = r), (riskWho = n));
    }
    // Your rival is our friend: we would not want to fight them.
    const foe = d.countries[from]?.threatFrom;
    if (foe && foe !== to && relationValue(state, from, foe) < 0 && relationValue(state, to, foe) >= 20) pushTerm(terms, 'their_rival_friend', `We are on good terms with ${nameOf(state, foe)}`, -20);
    if (risk > 0) pushTerm(terms, 'risk', `${NUCLEAR.includes(riskWho) ? 'Risk of war with nuclear-armed' : 'We would have to face'} ${nameOf(state, riskWho)}`, -risk);
    const sharedBloc = (state.military?.alliances ?? []).some((a) => !a.id.startsWith('PACT_') && a.members.includes(to) && a.members.includes(from));
    const near = (d.neighbours[to] ?? []).includes(from) || sharedBloc;
    if (!near) pushTerm(terms, 'distance', 'Far from us (no border, no shared bloc)', -15);
    pushTerm(terms, 'shared_rival', 'We share a rival', shared);
    if (protects && myFoe) pushTerm(terms, 'protection', `You would protect us from ${nameOf(state, myFoe)}`, Math.min(P.protectionMax, (20 * powerOf(state, from)) / Math.max(POWER_FLOOR, powerOf(state, myFoe))));
    // A pact needs a reason: a shared threat, a shared bloc or an old partnership.
    const partner = (d.fixed[pairKey(from, to)] ?? []).some((f) => f.kind === 'partner');
    if (!shared && !sharedBloc && !partner && !protects) pushTerm(terms, 'no_reason', 'No shared threat, bloc or partnership', P.noReason);
    pushTerm(terms, 'strength', 'Your army adds to our strength', Math.min(15, (10 * powerOf(state, from)) / Math.max(POWER_FLOOR, powerOf(state, to))));
    const dem = freeDemocracy(state, from) === freeDemocracy(state, to);
    pushTerm(terms, 'government', dem ? 'Similar government' : 'Different kind of government', dem ? 5 : -5);
    const pacts = (state.military?.alliances ?? []).filter((a) => a.id.startsWith('PACT_') && a.members.includes(to)).length;
    pushTerm(terms, 'pacts', 'We already have defence pacts', -5 * pacts);
  } else if (kind === 'trade_deal') {
    pushTerm(terms, 'relations', 'Relations with you', rel / 3);
    pushTerm(terms, 'market', 'Access to your market', 10 * Math.min(1, (4 * gdp(state, from)) / Math.max(1, gdp(state, to))));
    pushTerm(terms, 'competition', 'Competition for our businesses', -5);
    if (sanction(state, from, to) || sanction(state, to, from)) pushTerm(terms, 'sanctions', 'Sanctions between us', -100);
    if (enemiesOf(state, to).includes(from)) pushTerm(terms, 'war', 'We are at war', -100);
    if (dealCount(state, to) >= 6) pushTerm(terms, 'many', 'We already have many trade deals', -10);
  } else {
    const s = sanction(state, to, from)!;
    pushTerm(terms, 'relations', 'Relations with you (without the sanctions)', relationWithoutSanctions(state, to, from) / 2);
    if (s?.start) pushTerm(terms, 'regime', 'Part of an international sanctions regime', -20);
    else if (s && state.day - s.since < 365) pushTerm(terms, 'recent', 'We imposed them less than a year ago', -20);
    const friendsHit = enemiesOf(state, from).filter((x) => relationValue(state, to, x) >= 40);
    if (friendsHit.length) pushTerm(terms, 'their_wars', `You are at war with our friend ${nameOf(state, friendsHit[0])}`, -40);
    pushTerm(terms, 'cost', 'Sanctions cost us trade', 5);
  }
  const score = sumTerms(terms);
  // A defence pact needs a clearly positive score (Stage 5 fix); other proposals pass from 0.
  return { accept: kind === 'alliance' ? score > 0 : score >= 0, score, terms };
}

/** Makes a proposal: `to` answers at once; an accepted one comes into force. Returns the answer. */
export function propose(state: GameState, from: string, to: string, kind: ProposalKind, ai: boolean): DiploAnswer {
  const d = state.diplomacy!;
  const ev = evaluateProposal(state, from, to, kind);
  const ans: DiploAnswer = { uid: d.nextUid++, day: state.day, from, to, kind, accepted: ev.accept, score: ev.score, terms: ev.terms };
  if (!ai) {
    d.answers.push(ans);
    if (d.answers.length > DIPLO.answersMax) d.answers.splice(0, d.answers.length - DIPLO.answersMax);
    const what = { alliance: 'a defence pact', trade_deal: 'a trade deal', lift_sanctions: 'lifting their sanctions' }[kind];
    pushEvent(state, { day: state.day, country: from, kind: 'diplomacy', text: `${nameOf(state, to)} ${ev.accept ? 'accepts' : 'refuses'} ${what} (${ev.score >= 0 ? '+' : ''}${ev.score.toFixed(0)})` });
  }
  if (ev.accept) {
    if (kind === 'alliance') formAlliance(state, from, to, ai);
    else if (kind === 'trade_deal') signTradeDeal(state, from, to, ai);
    else liftSanctions(state, to, from, ai);
  }
  return ans;
}

export function formAlliance(state: GameState, a: string, b: string, ai: boolean): void {
  const mil = state.military!;
  const id = pactId(a, b);
  if (mil.alliances.some((x) => x.id === id)) return;
  mil.alliances.push({ id, military: true, members: [a, b].sort(), since: state.day });
  changeRelationValue(state, a, b, DIPLO.rel.newAllianceBoost);
  state.diplomacy!.stats.alliances++;
  state.diplomacy!.rev++;
  diploLog(state, 'alliance', a, b, `${nameOf(state, a)} and ${nameOf(state, b)} sign a defence pact`, ai);
}

/** Ends a defence pact made during the game (blocs from the start data cannot be left in this version). */
export function endAlliance(state: GameState, a: string, b: string, ai: boolean): string | null {
  const mil = state.military!;
  const id = pactId(a, b);
  if (!mil.alliances.some((x) => x.id === id)) return 'No defence pact to end (alliances from the start, like NATO, cannot be left yet)';
  mil.alliances = mil.alliances.filter((x) => x.id !== id);
  changeRelationValue(state, a, b, DIPLO.rel.endAllianceHit);
  // Breaking a promise also worries the partner's other allies.
  for (const x of militaryAllies(state, b)) if (x !== a) changeRelationValue(state, a, x, DIPLO.rel.endAllianceAlliesHit);
  state.diplomacy!.rev++;
  diploLog(state, 'alliance_ended', a, b, `${nameOf(state, a)} ends its defence pact with ${nameOf(state, b)}`, ai);
  return null;
}

export function signTradeDeal(state: GameState, a: string, b: string, ai: boolean): void {
  const d = state.diplomacy!;
  if (tradeDeal(state, a, b)) return;
  const [x, y] = [a, b].sort();
  d.tradeDeals.push({ a: x, b: y, since: state.day });
  d.rev++;
  d.stats.tradeDeals++;
  diploLog(state, 'trade_deal', a, b, `${nameOf(state, a)} and ${nameOf(state, b)} sign a trade deal`, ai);
}

export function endTradeDeal(state: GameState, a: string, b: string, ai: boolean): string | null {
  const d = state.diplomacy!;
  const t = tradeDeal(state, a, b);
  if (!t) return 'No trade deal to end';
  d.tradeDeals = d.tradeDeals.filter((x) => x !== t);
  d.rev++;
  changeRelationValue(state, a, b, DIPLO.rel.endTradeHit);
  diploLog(state, 'trade_deal_ended', a, b, `${nameOf(state, a)} ends its trade deal with ${nameOf(state, b)}`, ai);
  return null;
}

export function imposeSanctions(state: GameState, by: string, target: string, ai: boolean): string | null {
  const d = state.diplomacy!;
  if (by === target) return 'Not on yourself';
  if (!state.countries[target]?.econ) return 'Unknown country';
  if (sanction(state, by, target)) return 'Sanctions already in force';
  if (militaryAllies(state, by).includes(target)) return 'You cannot sanction an ally';
  // Sanctions end any trade deal between the two.
  const t = tradeDeal(state, by, target);
  if (t) d.tradeDeals = d.tradeDeals.filter((x) => x !== t);
  d.sanctions.push({ by, target, since: state.day });
  d.rev++;
  d.stats.sanctions++;
  changeRelationValue(state, by, target, DIPLO.rel.imposeSanctionsHit);
  diploLog(state, 'sanctions', by, target, `${nameOf(state, by)} imposes sanctions on ${nameOf(state, target)}`, ai);
  if (!ai || target === state.player) pushEvent(state, { day: state.day, country: target === state.player ? target : by, kind: 'diplomacy', text: `${nameOf(state, by)} imposes sanctions on ${nameOf(state, target)}` });
  // A computer-run target of similar size answers with its own sanctions.
  const targetAi = target !== state.player || !!state.countries[target]?.autopilot;
  if (targetAi && !sanction(state, target, by) && gdp(state, target) >= DIPLO.ai.counterSanctionSize * gdp(state, by) && !militaryAllies(state, target).includes(by)) {
    imposeSanctions(state, target, by, true);
  }
  return null;
}

export function liftSanctions(state: GameState, by: string, target: string, ai: boolean): string | null {
  const d = state.diplomacy!;
  const s = sanction(state, by, target);
  if (!s) return 'No sanctions to lift';
  d.sanctions = d.sanctions.filter((x) => x !== s);
  d.rev++;
  diploLog(state, 'sanctions_lifted', by, target, `${nameOf(state, by)} lifts its sanctions on ${nameOf(state, target)}`, ai);
  return null;
}

/** How many relation efforts a country can run at once (more with a better diplomacy indicator, §3.5). */
export function effortSlots(state: GameState, c: string): number {
  const v = state.countries[c]?.econ?.indicators.diplomacy?.value ?? 50;
  return DIPLO.effort.slotsBase + Math.floor(v / DIPLO.effort.slotsPerDiplomacy);
}

/** Relation points an effort adds each month (before the 1-point fade). */
export function effortGain(state: GameState, c: string): number {
  const v = state.countries[c]?.econ?.indicators.diplomacy?.value ?? 50;
  return DIPLO.effort.gain * (0.5 + v / 100);
}

export function startEffort(state: GameState, c: string, target: string): string | null {
  const d = state.diplomacy!;
  if (c === target) return 'Not with yourself';
  if (!state.countries[target]?.econ) return 'Unknown country';
  if (d.efforts.some((e) => e.country === c && e.target === target)) return 'Already improving relations';
  if (enemiesOf(state, c).includes(target)) return 'You are at war with them';
  const n = d.efforts.filter((e) => e.country === c).length;
  if (n >= effortSlots(state, c)) return `All ${effortSlots(state, c)} diplomats are busy (a better diplomacy indicator gives more)`;
  d.efforts.push({ country: c, target, since: state.day });
  return null;
}

export function stopEffort(state: GameState, c: string, target: string): string | null {
  const d = state.diplomacy!;
  const before = d.efforts.length;
  d.efforts = d.efforts.filter((e) => !(e.country === c && e.target === target));
  return d.efforts.length === before ? 'No such effort' : null;
}

/** Monthly: efforts raise the fading part of relations, up to a cap. */
export function effortsMonthly(state: GameState): void {
  const d = state.diplomacy!;
  const mil = state.military!;
  d.efforts = d.efforts.filter((e) => !enemiesOf(state, e.country).includes(e.target));
  for (const e of d.efforts) {
    const k = pairKey(e.country, e.target);
    const cur = mil.relMod[k] ?? 0;
    if (cur >= DIPLO.effort.cap) continue;
    changeRelationValue(state, e.country, e.target, Math.min(effortGain(state, e.country), DIPLO.effort.cap - cur));
  }
}
