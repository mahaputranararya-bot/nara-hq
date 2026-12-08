// Stage 5 AI nations (design §3.8): war weariness and peace, rare and sensible war declarations,
// reactions to wars, sanctions, trade deals, alliance seeking, relation efforts and budget steering.
// Every decision uses a random stream derived from the seed, the day and the country (deterministic).
import { lineMaxShare } from '../orders';
import { NUCLEAR } from '../military/rules';
import { refreshSupply, occupiedTaxLoss } from '../military/setup';
import { activeWars } from '../military/map';
import { CLOSE_UNIONS, declareWar, holderSide, militaryAllies, proposePeace, scoreFor, startJustification, atWarWith, treatyBar } from '../military/war';
import { nextFloat, seedRng, type RngState } from '../rng';
import type { GameState } from '../state';
import { hashSeeds, hashString } from '../util';
import { diploLog, nameOf, personality, wearyOf } from './hooks';
import { powerOf, POWER_FLOOR } from './power';
import { enemiesOf, evaluateProposal, effortSlots, imposeSanctions, inMilWar, liftSanctions, propose, startEffort } from './proposals';
import { changeRelationValue, dealCount, freeDemocracy, pairKey, relationValue, relationWithoutSanctions, sanction, tradeDeal } from './relations';
import { DIPLO } from './rules';

export const isAi = (state: GameState, c: string) => c !== state.player || !!state.countries[c]?.autopilot;

function rng(state: GameState, c: string, k: number): RngState {
  return seedRng(hashSeeds(state.seed, state.day, state.countries[c]?.aiSeed ?? hashString(c), k));
}

export function mainScore(state: GameState, c: string): number {
  const pol = state.countries[c]?.pol;
  if (!pol) return 50;
  return pol.democracy ? pol.approval : pol.stability;
}

function aiCountries(state: GameState): string[] {
  return Object.keys(state.countries)
    .filter((c) => state.countries[c].econ && state.countries[c].pol && isAi(state, c))
    .sort();
}

function worldGdp(state: GameState): number {
  let w = 0;
  for (const c of Object.values(state.countries)) w += c.econ?.gdp ?? 0;
  return Math.max(1, w);
}

// ---------------------------------------------------------------- war weariness and peace

/** Monthly: every country at war gets wearier (time, casualties, occupied land, low support). */
export function wearinessMonthly(state: GameState): void {
  const d = state.diplomacy!;
  const P = DIPLO.peace;
  for (const { id, mil: m } of activeWars(state)) {
    for (const c of [...m.sideA, ...m.sideB]) {
      const cd = d.countries[c];
      const econ = state.countries[c]?.econ;
      if (!cd || !econ) continue;
      const losses = state.military?.countries[c]?.lossesMonth ?? 0;
      // Stage 6 step 6 (B10): a collapsing economy (blockade, war damage) and a hopeless fight against a far
      // stronger side also wear a country down, so a small island at war with a superpower asks for peace.
      const mine = m.sideA.includes(c) ? m.sideA : m.sideB;
      const theirs = m.sideA.includes(c) ? m.sideB : m.sideA;
      const pw = (l: string[]) => l.reduce((s, x) => s + powerOf(state, x), 0);
      const outmatched = pw(theirs) >= P.outmatchedRatio * Math.max(POWER_FLOOR, pw(mine));
      const slump = Math.min(P.economyWearinessMax, Math.max(0, -(econ.growth?.g ?? 0) - P.economyWearinessFrom) * P.economyWeariness);
      const add =
        1 +
        Math.min(P.casualtyWeariness * (losses / Math.max(1, econ.pop)), P.casualtyWearinessMax) +
        P.occupiedWeariness * occupiedTaxLoss(state, c) +
        (mainScore(state, c) < 30 ? P.lowScoreWeariness : 0) +
        slump +
        (outmatched ? P.outmatchedWeariness : 0);
      cd.weariness[id] = (cd.weariness[id] ?? 0) + add;
    }
  }
}

/** AI war leaders: a clear winner demands the land it holds; a weary side offers a ceasefire (or white peace). */
export function aiPeace(state: GameState): void {
  for (const { id, mil: m } of activeWars(state)) {
    for (const side of ['A', 'B'] as const) {
      if (m.ended) break;
      const L = side === 'A' ? m.sideA[0] : m.sideB[0];
      if (!L || !isAi(state, L)) continue;
      const s = scoreFor(state, m, L);
      const holder = holderSide(state, m);
      const days = state.day - m.startDay;
      if (s >= DIPLO.peace.winDemandScore && days >= DIPLO.peace.winDemandDays && holder === side) proposePeace(state, id, L, 'take_occupied', side);
      else if (wearyOf(state, L, m)) proposePeace(state, id, L, holder === null ? 'white_peace' : 'ceasefire', holder);
      // A forgotten war (nobody holds land, no real fighting): offer white peace every six months.
      else if (holder === null && days >= DIPLO.peace.stalemateDays && Math.abs(s) <= DIPLO.peace.stalemateScore && days % DIPLO.peace.stalemateDays < 31)
        proposePeace(state, id, L, 'white_peace', null);
    }
  }
}

// ---------------------------------------------------------------- rivalries

/** Border incidents, spy scandals, harsh words: rivals' relations dip now and then and fade back (1 point a month). */
export function rivalIncidents(state: GameState): void {
  const d = state.diplomacy!;
  const R = DIPLO.rel;
  for (const k of Object.keys(d.fixed).sort()) {
    if (!d.fixed[k].some((f) => f.kind === 'rivalry')) continue;
    const r = seedRng(hashSeeds(state.seed, state.day, hashString(k), 91));
    if (nextFloat(r) >= R.incidentChance) continue;
    const [a, b] = k.split('|');
    if (enemiesOf(state, a).includes(b)) continue;
    const v = R.incidentMin + (R.incidentMax - R.incidentMin) * nextFloat(r);
    changeRelationValue(state, a, b, -v);
    diploLog(state, 'incident', a, b, `Incident between ${nameOf(state, a)} and ${nameOf(state, b)} (relations −${v.toFixed(0)})`, true);
  }
}

// ---------------------------------------------------------------- war declarations

export interface WarCheck {
  ok: boolean;
  why: string;
  ratio: number;
}

/** Would an AI attack on t make sense for c? (§3.8: bad relations, power ratio > 1.8, no nuclear or stronger protection) */
export function warCheck(state: GameState, c: string, t: string): WarCheck {
  const W = DIPLO.war;
  const no = (why: string, ratio = 0): WarCheck => ({ ok: false, why, ratio });
  if (!state.countries[t]?.econ) return no('Unknown country');
  if (NUCLEAR.includes(t)) return no('Nuclear deterrence');
  if (relationValue(state, c, t) > W.relationMax) return no('Relations not bad enough');
  const myAllies = militaryAllies(state, c);
  if (myAllies.includes(t) || treatyBar(state, c, t)) return no('Ally or fellow union member');
  const d = state.diplomacy!;
  if (d.truces.some((x) => x.until > state.day && ((x.a === c && x.b === t) || (x.a === t && x.b === c)))) return no('Truce after the last war');
  const joiners = militaryAllies(state, t).filter((a) => a !== c && !myAllies.includes(a) && state.countries[a]?.econ);
  const nuc = joiners.find((a) => NUCLEAR.includes(a));
  if (nuc) return no(`Protected by a nuclear-armed ally (${nameOf(state, nuc)})`);
  // A close union (EU) with a nuclear-armed member protects every member.
  for (const al of state.military?.alliances ?? []) {
    if (!CLOSE_UNIONS.includes(al.id) || !al.members.includes(t) || al.members.includes(c)) continue;
    const n = al.members.find((x) => NUCLEAR.includes(x) && state.countries[x]?.econ);
    if (n) return no(`Protected by a nuclear-armed ${al.id} member (${nameOf(state, n)})`);
  }
  // Informal great-power protection (partners in data/diplomacy.json).
  for (const [k, list] of Object.entries(d.fixed)) {
    const [x, y] = k.split('|');
    const other = x === t ? y : y === t ? x : null;
    if (!other || other === c) continue;
    if (!list.some((f) => f.kind === 'partner' && f.value >= W.partnerDeterMin)) continue;
    if ((NUCLEAR.includes(other) || powerOf(state, other) >= powerOf(state, c)) && relationValue(state, other, c) < 50) return no(`Protected by ${nameOf(state, other)}`);
  }
  let def = powerOf(state, t);
  // A human ally may decline the call to arms, so the AI counts less of its army (call to arms can happen naturally).
  for (const a of joiners) def += (isAi(state, a) ? W.allyShare : W.playerAllyShare) * powerOf(state, a);
  const ratio = powerOf(state, c) / Math.max(POWER_FLOOR, def);
  if (ratio <= W.powerRatio) return no('Not strong enough', ratio);
  return { ok: true, why: 'Weaker hostile neighbour', ratio };
}

function canStartWars(state: GameState, c: string): boolean {
  const econ = state.countries[c].econ!;
  const pol = state.countries[c].pol!;
  if (econ.wars.length > 0) return false; // already fighting (incl. civil wars)
  return pol.stability >= DIPLO.war.minStability && mainScore(state, c) >= DIPLO.war.minMainScore && econ.deficitPct <= DIPLO.war.maxDeficitPct;
}

/** Monthly: AI countries build justifications (rarely) and declare when ready and it still makes sense. */
export function aiWars(state: GameState): void {
  const d = state.diplomacy!;
  const mil = state.military!;
  const W = DIPLO.war;
  mil.justifications = mil.justifications.filter((j) => state.day <= j.readyDay + W.justificationExpiryDays);
  if (mil.tension > W.maxTension || state.day < W.firstWarDay - 90) return;
  for (const c of aiCountries(state)) {
    const j = mil.justifications.find((x) => x.country === c);
    if (j) {
      if (state.day < j.readyDay || state.day < W.firstWarDay || state.day - d.lastAiWarDay < W.worldCooldownDays) continue;
      if (!canStartWars(state, c) || atWarWith(state, c, j.target) || !warCheck(state, c, j.target).ok) continue;
      const id = declareWar(state, c, j.target);
      refreshSupply(state);
      d.lastAiWarDay = state.day;
      d.stats.aiWars++;
      d.aiWars.push({ day: state.day, a: c, b: j.target, war: id, justified: true });
      diploLog(state, 'war_declared', c, j.target, `${nameOf(state, c)} declares war on ${nameOf(state, j.target)}`, true);
      continue;
    }
    if (!canStartWars(state, c)) continue;
    const pers = personality(state, c);
    const p = W.justifyChance * pers.aggression * (freeDemocracy(state, c) ? W.democracyFactor : 1) * (NUCLEAR.includes(c) ? W.greatPowerFactor : 1) * (1 - W.cautionWeight * pers.caution);
    const r = rng(state, c, 51);
    if (nextFloat(r) >= p) continue;
    // Free democracies only go after an old rival; others pick among weaker hostile neighbours at random
    // (weighted by how hostile they are), so the same war does not come up every game.
    const dem = freeDemocracy(state, c);
    const pool: { t: string; w: number }[] = [];
    for (const t of d.neighbours[c] ?? []) {
      if (dem && !(d.fixed[pairKey(c, t)] ?? []).some((f) => f.kind === 'rivalry')) continue;
      if (!warCheck(state, c, t).ok) continue;
      pool.push({ t, w: Math.max(1, -relationValue(state, c, t) - 40) });
    }
    if (!pool.length) continue;
    let roll = nextFloat(r) * pool.reduce((a, x) => a + x.w, 0);
    let best = pool[pool.length - 1].t;
    for (const x of pool) if ((roll -= x.w) < 0) ((best = x.t), (roll = Infinity));
    const claim = (d.fixed[pairKey(c, best)] ?? []).some((f) => f.kind === 'rivalry');
    startJustification(state, c, best, claim ? 'claim' : 'threat');
  }
}

/** Friends of a country that was just attacked sanction the attacker (more likely for an unjustified war). */
export function aiReactToWars(state: GameState): void {
  const d = state.diplomacy!;
  const world = worldGdp(state);
  const reacted = (d.reacted ??= []);
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended || m.scoreOffset !== undefined || reacted.includes(w.id)) continue; // starting wars have a score offset
    reacted.push(w.id);
    const attacker = m.sideA[0];
    const victim = m.sideB[0];
    if (!attacker || !victim) continue;
    // Bloc partners of the victim (EU, military alliances) react together: relations drop, most sanction.
    const blocs = (state.military?.alliances ?? []).filter((al) => (al.military || CLOSE_UNIONS.includes(al.id)) && al.members.includes(victim) && !al.members.includes(attacker));
    const partners = new Set<string>();
    for (const al of blocs) for (const x of al.members) if (x !== victim) partners.add(x);
    for (const x of [...partners].sort()) {
      if (m.sideA.includes(x) || m.sideB.includes(x) || !state.countries[x]?.econ) continue;
      changeRelationValue(state, x, attacker, DIPLO.war.blocReactRelation);
      if (!isAi(state, x) || sanction(state, x, attacker) || militaryAllies(state, x).includes(attacker)) continue;
      if (nextFloat(rng(state, x, hashString(w.id) ^ 7)) < DIPLO.war.blocReactChance) imposeSanctions(state, x, attacker, true);
    }
    for (const x of aiCountries(state)) {
      if (partners.has(x) || m.sideA.includes(x) || m.sideB.includes(x) || sanction(state, x, attacker)) continue;
      if ((state.countries[x].econ!.gdp ?? 0) / world < DIPLO.ai.reactGdpShare) continue;
      if (relationValue(state, x, victim) < 40 || relationValue(state, x, attacker) >= 10 || militaryAllies(state, x).includes(attacker)) continue;
      const p = (m.justified ? 0.3 : 0.7) * (freeDemocracy(state, x) ? 1 : 0.4);
      if (nextFloat(rng(state, x, hashString(w.id))) < p) imposeSanctions(state, x, attacker, true);
    }
  }
  if (reacted.length > 100) reacted.splice(0, reacted.length - 100);
}

// ---------------------------------------------------------------- sanctions, trade, alliances

export function aiSanctions(state: GameState): void {
  const d = state.diplomacy!;
  const world = worldGdp(state);
  for (const c of aiCountries(state)) {
    const r = rng(state, c, 61);
    // Lift sanctions that no longer fit the relationship.
    for (const s of d.sanctions.filter((x) => x.by === c)) {
      if (enemiesOf(state, c).includes(s.target)) continue;
      const rel = relationWithoutSanctions(state, c, s.target);
      const fits = s.start ? rel >= DIPLO.ai.liftStartRelation : state.day - s.since >= DIPLO.ai.liftAfterDays && rel >= DIPLO.ai.liftRelation && !inMilWar(state, s.target);
      if (fits && nextFloat(r) < DIPLO.ai.liftChance) liftSanctions(state, c, s.target, true);
    }
    // New sanctions: only big economies, only on very hostile countries.
    if (state.countries[c].econ!.gdp / world < DIPLO.ai.sanctionGdpShare) continue;
    if (nextFloat(r) >= DIPLO.ai.sanctionChance) continue;
    let worst: string | null = null;
    let worstRel = DIPLO.ai.sanctionRelation;
    const pool = new Set(d.neighbours[c] ?? []);
    for (const k of Object.keys(d.fixed)) {
      const [x, y] = k.split('|');
      if (x === c) pool.add(y);
      if (y === c) pool.add(x);
    }
    for (const t of [...pool].sort()) {
      if (!state.countries[t]?.econ || sanction(state, c, t) || militaryAllies(state, c).includes(t) || enemiesOf(state, c).includes(t)) continue;
      const rel = relationWithoutSanctions(state, c, t);
      if (rel <= worstRel) ((worst = t), (worstRel = rel));
    }
    if (worst) imposeSanctions(state, c, worst, true);
  }
}

export function aiTrade(state: GameState): void {
  const d = state.diplomacy!;
  const big = Object.keys(state.countries)
    .filter((c) => state.countries[c].econ)
    .sort((a, b) => state.countries[b].econ!.gdp - state.countries[a].econ!.gdp || a.localeCompare(b))
    .slice(0, 25);
  for (const c of aiCountries(state)) {
    if (dealCount(state, c) >= DIPLO.ai.maxDeals) continue;
    if (nextFloat(rng(state, c, 71)) >= DIPLO.ai.tradeChance) continue;
    let best: string | null = null;
    let bestScore = -Infinity;
    for (const x of [...new Set([...(d.neighbours[c] ?? []), ...big])].sort()) {
      if (x === c || !isAi(state, x) || !state.countries[x]?.econ || tradeDeal(state, c, x)) continue;
      // Members of a single market (EU) already trade freely.
      if ((state.military?.alliances ?? []).some((al) => CLOSE_UNIONS.includes(al.id) && al.members.includes(c) && al.members.includes(x))) continue;
      if (dealCount(state, x) >= DIPLO.ai.maxDeals || relationValue(state, c, x) < DIPLO.ai.tradeMinRelation) continue;
      const theirs = evaluateProposal(state, c, x, 'trade_deal');
      const ours = evaluateProposal(state, x, c, 'trade_deal');
      if (!theirs.accept || !ours.accept) continue;
      if (theirs.score + ours.score > bestScore) ((best = x), (bestScore = theirs.score + ours.score));
    }
    if (best) propose(state, c, best, 'trade_deal', true);
  }
}

/** Threatened countries without allies look for a defence pact (or work on relations with a protector first). */
export function aiAlliances(state: GameState): void {
  const d = state.diplomacy!;
  for (const c of aiCountries(state)) {
    const cd = d.countries[c];
    const foe = cd?.threatFrom;
    if (!cd || !foe || cd.threat < DIPLO.ai.allianceThreat || relationValue(state, c, foe) >= 0) continue;
    if (militaryAllies(state, c).length > 0 || inMilWar(state, c)) continue;
    if (nextFloat(rng(state, c, 81)) >= DIPLO.ai.allianceChance) continue;
    let best: string | null = null;
    let bestScore = -Infinity;
    let courted: string | null = null;
    let courtedPower = 0;
    // Stage 6 step 6 (B11): a defence pact needs closeness: a partner in the region (neighbours, or their
    // neighbours, not counting the rival), or a power with global reach that is already a close friend (Israel–USA).
    // Far-away pairs like Taiwan–India or Ethiopia–India no longer sign pacts.
    const region = new Set<string>();
    for (const n of d.neighbours[c] ?? []) {
      if (n === foe) continue;
      region.add(n);
      for (const m of d.neighbours[n] ?? []) if (m !== foe) region.add(m);
    }
    for (const x of Object.keys(state.countries).sort()) {
      if (x === c || x === foe || !isAi(state, x) || !state.countries[x].econ) continue;
      if (!region.has(x) && !(DIPLO.ai.globalPowers.includes(x) && relationValue(state, c, x) >= DIPLO.ai.farPactRelation)) continue;
      if (inMilWar(state, x) || militaryAllies(state, x).includes(foe) || powerOf(state, x) < 0.5 * powerOf(state, foe)) continue;
      const rel = relationValue(state, c, x);
      if (rel >= DIPLO.ai.allianceMinRelation) {
        const ev = evaluateProposal(state, c, x, 'alliance');
        if (ev.accept && ev.score > bestScore) ((best = x), (bestScore = ev.score));
      } else if (rel >= 10 && powerOf(state, x) > courtedPower) ((courted = x), (courtedPower = powerOf(state, x)));
    }
    if (best) propose(state, c, best, 'alliance', true);
    else if (courted && !d.efforts.some((e) => e.country === c && e.target === courted) && d.efforts.filter((e) => e.country === c).length < effortSlots(state, c)) startEffort(state, c, courted);
  }
  // AI efforts end after two years or once relations are good.
  d.efforts = d.efforts.filter((e) => !isAi(state, e.country) || (state.day - e.since < 730 && relationValue(state, e.country, e.target) < 60));
}

// ---------------------------------------------------------------- budget and tax steering

/** Quarterly, after the autopilot: defence up when at war or threatened, back down when calm; small tax moves. */
export function aiBudget(state: GameState, month: number): void {
  if ((month - 1) % 3 !== 0) return;
  const d = state.diplomacy!;
  const B = DIPLO.budget;
  for (const c of aiCountries(state)) {
    const econ = state.countries[c].econ!;
    const cd = d.countries[c];
    if (!cd) continue;
    const atWar = inMilWar(state, c);
    const threatened = cd.threat >= B.threatLevel && !!cd.threatFrom && relationValue(state, c, cd.threatFrom) < 0;
    const goal = atWar ? B.warDefenceMax : threatened ? B.threatDefenceMax : 1;
    const h = econ.deficitHistory;
    const d3 = h.length >= 3 ? (h[h.length - 1] + h[h.length - 2] + h[h.length - 3]) / 3 : econ.deficitPct;
    const target = econ.autopilotTarget;
    for (const id of ['def_army', 'def_procurement']) {
      const l = econ.lines[id];
      if (!l || l.share0 <= 0) continue;
      const cur = l.share / l.share0;
      let next = cur;
      if (goal > 1 && cur < goal && (atWar || d3 <= target + 2)) next = Math.min(goal, cur + B.stepUp);
      else if (cur > goal && !atWar) next = Math.max(goal, cur - B.stepDown);
      if (next !== cur) l.share = l.setting = Math.min(lineMaxShare(l.share0), next * l.share0);
    }
    // Unpopular government with room in the budget: a small VAT cut.
    const vat = econ.taxes.vat;
    if (mainScore(state, c) < B.popularityScore && d3 < target - 0.5 && vat.rate > 0 && vat.rate - B.vatCut >= vat.rate0 - B.vatFloorBelowStart) vat.rate -= B.vatCut;
    // Debt crisis with a deficit still too high: businesses pay a bit more.
    const corp = econ.taxes.corporate;
    if (econ.debtRatio > B.debtCrisis && d3 > target && corp.rate > 0 && corp.rate + B.corpStep <= corp.rate0 + B.corpMaxAboveStart) corp.rate += B.corpStep;
  }
}

