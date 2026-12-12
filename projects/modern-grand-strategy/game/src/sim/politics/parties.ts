// Rework 6b (design v0.3 §4.6, §4.4 point 2): parties, vote shares, seats, coalitions and the parliament checks.
//  - Countries with elections (and the limited parties of dominant-party systems and religious-led republics) get
//    2-6 parties with neutral names ("Party A (centre-left)") placed from the country's factions; the ruling party
//    sits at the government's position. Same parties every game (seeded by the country id).
//  - Vote share each month: a core vote plus each faction's votes split by closeness; groups unhappy with the
//    government move votes away from the ruling coalition. Seats are proportional.
//  - Elections: the largest party leads the government (it may change the ruling party), and a new ruling party
//    brings a short list of law changes toward its position.
//  - Parliament checks: laws and big budget changes need > 50% of seats, constitution laws and type reforms 2/3.
//    Short of that: blocked with the reason, and a "make a deal" Desk card when one more party can tip it.
// Rules: data/politics-depth.json "parties" (read directly here, so this file loads before depth.ts in a cycle).

import depthJson from '../../../data/politics-depth.json';
import { GROUP_IDS, type GroupId } from '../defs';
import type { PoliticsState } from '../economy/types';
import { pushEvent } from '../orders';
import { nextFloat, seedRng, type RngState } from '../rng';
import type { GameState } from '../state';
import { clamp, hashSeeds, hashString } from '../util';
import { groupSizes } from './approval';
import { LAWS, LAW_BY_ID } from './data';
import type { Party, PartiesState } from './types';
import type { GovTypeDef, PartiesRules } from './depth';

const J = depthJson as unknown as {
  parties: PartiesRules;
  govTypes: GovTypeDef[];
  constitution: { laws: string[]; allowed: Record<string, Record<string, number[]>> };
  lawPositions: Record<string, unknown> & { axisStretch: number };
};
export const PARTY_RULES: PartiesRules = J.parties;
const P = PARTY_RULES;
const TYPE = (t: string) => J.govTypes.find((x) => x.id === t);
export const CONSTITUTION_LAWS: string[] = J.constitution.laws;

export function isConstitutionLaw(law: string): boolean {
  return CONSTITUTION_LAWS.includes(law);
}

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** "left" ... "right" from the economy position. */
export function partyLabel(econ: number): string {
  for (const [lim, lab] of P.labels) if (econ < lim) return lab;
  return P.labels[P.labels.length - 1][1];
}

export function partyName(p: Pick<Party, 'name' | 'realName'>): string {
  return p.realName ?? p.name;
}

/** Which party rules decide this type: free elections, limited (dominant / religious) or none (no parties). */
export function partyKind(type: string): 'free' | 'dominant_party' | 'religious_republic' | null {
  const t = TYPE(type);
  if (!t) return null;
  if (t.elections === 'free') return 'free';
  if (type === 'dominant_party' || type === 'religious_republic') return type;
  return null;
}

/** The country has a working parliament for the checks (democracies with parties). */
export function hasParliament(pol: PoliticsState): boolean {
  return !!pol.parties && pol.democracy && !!pol.gov && (partyKind(pol.gov.type) === 'free' || pol.gov.type === 'dominant_party');
}

// ---------------------------------------------------------------- generation

function partyCount(kind: 'free' | 'dominant_party' | 'religious_republic', twoParty: boolean, rng: RngState): number {
  if (kind !== 'free') return P.count[kind];
  if (twoParty) return P.count.twoParty;
  const [lo, hi] = P.count.free;
  return lo + Math.floor(nextFloat(rng) * (hi - lo + 1));
}

/** Pushes `p` away from the nearest of `taken` until it is at least minGap from all (deterministic). */
function spread(p: [number, number], taken: [number, number][], rng: RngState): [number, number] {
  let q: [number, number] = [p[0], p[1]];
  for (let k = 0; k < 12; k++) {
    let near: [number, number] | null = null;
    let nd = Infinity;
    for (const t of taken) {
      const d = dist(q, t);
      if (d < nd) (nd = d), (near = t);
    }
    if (!near || nd >= P.minGap) break;
    let dx = q[0] - near[0];
    let dy = q[1] - near[1];
    if (Math.hypot(dx, dy) < 1e-6) {
      const a = nextFloat(rng) * Math.PI * 2;
      dx = Math.cos(a);
      dy = Math.sin(a);
    }
    const n = Math.hypot(dx, dy);
    q = [clamp(near[0] + (dx / n) * (P.minGap + 1), -95, 95), clamp(near[1] + (dy / n) * (P.minGap + 1), -95, 95)];
  }
  return q;
}

/**
 * Builds the parties of a country from its factions and its government (the ruling party = the government's
 * position). Returns null when the type has no parties.
 */
export function generateParties(state: GameState, id: string, pol: PoliticsState): PartiesState | null {
  const gov = pol.gov;
  if (!gov) return null;
  const kind = partyKind(gov.type);
  if (!kind) return null;
  const rng = seedRng(hashSeeds(hashString(id), 0x6b));
  const n = partyCount(kind, P.twoPartyCountries.includes(id), rng);
  const sizes = groupSizes(state.countries[id].econ!);
  const ruling: [number, number] = [clamp(gov.govPos[0], -95, 95), clamp(gov.govPos[1], -95, 95)];
  const pos: [number, number][] = [ruling];
  // Candidates: factions by voter size (blended a little toward society), then the mirror of the government.
  const cands: [number, number][] = [...GROUP_IDS]
    .sort((a, b) => sizes[b] - sizes[a] || a.localeCompare(b))
    .map((g) => {
      const f = gov.factions[g].pos;
      return [0.7 * f[0] + 0.3 * gov.socPos[0] + (nextFloat(rng) - 0.5) * 16, 0.7 * f[1] + 0.3 * gov.socPos[1] + (nextFloat(rng) - 0.5) * 16] as [number, number];
    });
  cands.push([-ruling[0], ruling[1] * 0.5], [ruling[0] * 0.3, -ruling[1]]);
  for (const c of cands) {
    if (pos.length >= n) break;
    pos.push(spread(c, pos, rng));
  }
  while (pos.length < n) pos.push(spread([(nextFloat(rng) - 0.5) * 120, (nextFloat(rng) - 0.5) * 120], pos, rng));
  // Letters left to right on the economy axis.
  const order = pos.map((p, i) => ({ p, i })).sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1] || a.i - b.i);
  const real = P.realNames[id] ?? [];
  const rulingBase = P.rulingBase[kind] ?? 34;
  const list: Party[] = order.map((o, k) => {
    const letter = String.fromCharCode(65 + k);
    return {
      id: `p${letter}`,
      letter,
      name: `Party ${letter} (${partyLabel(o.p[0])}${o.p[1] >= 20 ? ', order' : o.p[1] <= -20 ? ', open' : ''})`,
      realName: real[k] ?? null,
      colour: P.colours[Math.min(P.colours.length - 1, Math.floor((k * P.colours.length) / Math.max(1, n)))],
      pos: [Math.round(o.p[0]), Math.round(o.p[1])],
      base: o.i === 0 ? rulingBase : (100 - rulingBase) / Math.max(1, n - 1),
      share: 0,
      seats: 0,
    };
  });
  const rulingId = list[order.findIndex((o) => o.i === 0)].id;
  const ps: PartiesState = { list, ruling: rulingId, coalition: [rulingId], since: 0, terms: 0, seats: P.seats, changes: 0, reformOffer: null, deal: null };
  // Start: the ruling party won the last election, so it starts as the largest party (rulingBase, at least
  // 100/n + 4); the others share the rest by their closeness vote, flattened until none is within 2 points of
  // it. The core vote (base) is then solved so that this month's target equals these shares.
  const bw = baseWeight(gov.type);
  for (const p of list) p.base = 0;
  const close = targetShares(state, id, pol, ps, 0);
  const R = Math.max(rulingBase, 100 / n + 4);
  const others = list.filter((p) => p.id !== rulingId);
  const sc = others.reduce((a, p) => a + close[p.id], 0) || 1;
  let sh = others.map((p) => ((100 - R) * close[p.id]) / sc);
  for (let k = 0; k < 20 && Math.max(...sh) > R - 2; k++) sh = sh.map((x) => 0.5 * x + 0.5 * ((100 - R) / others.length));
  const want: Record<string, number> = { [rulingId]: R };
  others.forEach((p, i) => (want[p.id] = sh[i]));
  const f0 = approvalFactor(pol.approval);
  for (const p of list) {
    p.base = Math.max(1, (want[p.id] - (1 - bw) * close[p.id]) / bw) / (p.id === rulingId ? f0 : 1);
    p.share = want[p.id];
  }
  normalise(list);
  allocateSeats(ps);
  formCoalition(ps);
  return ps;
}

/** Called by setupGov and after a type change. */
export function setupParties(state: GameState, id: string, pol: PoliticsState): void {
  pol.parties = generateParties(state, id, pol);
}

// ---------------------------------------------------------------- shares and seats

function baseWeight(type: string): number {
  return partyKind(type) === 'free' ? P.baseWeight : 0.85;
}

/** Vote share each party would have now (sums to 100). */
export function targetShares(state: GameState, id: string, pol: PoliticsState, ps: PartiesState, bwOverride?: number): Record<string, number> {
  const gov = pol.gov!;
  const sizes = groupSizes(state.countries[id].econ!);
  const bw = bwOverride ?? baseWeight(gov.type);
  const v: Record<string, number> = {};
  // Core vote: the coalition keeps less of it when overall approval is low (and gains when high).
  const f = approvalFactor(pol.approval);
  const baseSum = ps.list.reduce((s, p) => s + p.base, 0) || 1;
  for (const p of ps.list) v[p.id] = (bw * 100 * p.base * (ps.coalition.includes(p.id) ? f : 1)) / baseSum;
  for (const g of GROUP_IDS) {
    const appr = clamp(pol.groups[g].approval / P.approvalScale, P.approvalMin, P.approvalMax);
    const w = ps.list.map((p) => Math.exp(-dist(p.pos, gov.factions[g].pos) / P.closeness) * (ps.coalition.includes(p.id) ? appr : 1));
    const sw = w.reduce((a, b) => a + b, 0) || 1;
    ps.list.forEach((p, i) => (v[p.id] += ((1 - bw) * 100 * sizes[g] * w[i]) / sw));
  }
  const s = Object.values(v).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(v)) v[k] = (100 * v[k]) / s;
  return v;
}

/** (approval / 50)^1.5, between 0.4 and 1.5. */
export function approvalFactor(approval: number): number {
  return clamp(Math.pow(Math.max(0, approval) / P.approvalScale, 1.5), 0.4, 1.5);
}

function normalise(list: Party[]): void {
  const s = list.reduce((a, p) => a + Math.max(0, p.share), 0) || 1;
  for (const p of list) p.share = (100 * Math.max(0, p.share)) / s;
}

/** Seats proportional to vote share (largest remainder). */
export function allocateSeats(ps: PartiesState): void {
  const quota = ps.list.map((p) => (p.share / 100) * ps.seats);
  ps.list.forEach((p, i) => (p.seats = Math.floor(quota[i])));
  let left = ps.seats - ps.list.reduce((a, p) => a + p.seats, 0);
  const order = ps.list.map((_p, i) => ({ i, r: quota[i] - Math.floor(quota[i]) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) ps.list[order[k].i].seats += 1;
}

/** Ruling party + its nearest parties until the coalition holds more than half of the seats. */
export function formCoalition(ps: PartiesState): void {
  const r = ps.list.find((p) => p.id === ps.ruling)!;
  const others = ps.list.filter((p) => p.id !== r.id).sort((a, b) => dist(a.pos, r.pos) - dist(b.pos, r.pos) || a.id.localeCompare(b.id));
  ps.coalition = [r.id];
  let seats = r.seats;
  for (const p of others) {
    if (seats > ps.seats * P.majority) break;
    ps.coalition.push(p.id);
    seats += p.seats;
  }
}

export function coalitionSeats(ps: PartiesState): number {
  return ps.list.filter((p) => ps.coalition.includes(p.id)).reduce((a, p) => a + p.seats, 0);
}

export function rulingParty(pol: PoliticsState): Party | null {
  return pol.parties?.list.find((p) => p.id === pol.parties!.ruling) ?? null;
}

/** Monthly: shares move a third of the way toward their target; seats follow. */
export function partiesMonthly(state: GameState, id: string, pol: PoliticsState): void {
  const ps = pol.parties;
  if (!ps || !pol.gov) return;
  const t = targetShares(state, id, pol, ps);
  for (const p of ps.list) p.share += P.follow * (t[p.id] - p.share);
  normalise(ps.list);
  allocateSeats(ps);
}

// ---------------------------------------------------------------- elections

/** Roughly normal (mean 0, sd 1) from three uniform draws. */
function gauss(rng: RngState): number {
  return (nextFloat(rng) + nextFloat(rng) + nextFloat(rng) - 1.5) * 2;
}

export interface PartyElectionResult {
  winner: string;
  changed: boolean;
  votes: Record<string, number>;
}

/** Votes with a random swing; the largest party leads the next government. `free` = false: the ruling party always wins. */
export function partyElection(pol: PoliticsState, mi: number, rng: RngState, free: boolean): PartyElectionResult {
  const ps = pol.parties!;
  const votes: Record<string, number> = {};
  for (const p of ps.list) votes[p.id] = p.share * (free ? Math.exp(P.swing * gauss(rng)) : 1);
  const s = Object.values(votes).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(votes)) votes[k] = (100 * votes[k]) / s;
  let winner = ps.ruling;
  if (free) for (const p of ps.list) if (votes[p.id] > votes[winner] + 1e-9) winner = p.id;
  for (const p of ps.list) {
    p.share = votes[p.id];
    p.base = 0.5 * p.base + 0.5 * votes[p.id];
  }
  allocateSeats(ps);
  const changed = winner !== ps.ruling;
  if (changed) {
    ps.ruling = winner;
    ps.since = mi;
    ps.terms = 0;
    ps.changes += 1;
  } else ps.terms += 1;
  formCoalition(ps);
  // A party in power for 2 terms with a big majority may offer a reform card (player only; design §4.4 point 2).
  const r = rulingParty(pol)!;
  ps.reformOffer = null;
  if (!changed && ps.terms >= P.reformOffer.terms && coalitionSeats(ps) >= P.reformOffer.seatShare * ps.seats) ps.reformOffer = reformTargetFor(pol, r);
  return { winner, changed, votes };
}

/** The neighbouring type whose typical authority is nearest the party's (no interim, monarchy types only with a monarch). */
export function reformTargetFor(pol: PoliticsState, party: Party): string | null {
  const gov = pol.gov!;
  const n = (depthJson as unknown as { neighbours: Record<string, string[] | string> }).neighbours[gov.type];
  const list = (Array.isArray(n) ? n : []).filter((t) => t !== 'interim' && (!TYPE(t)?.monarchy || gov.monarch));
  let best: string | null = null;
  let bd = Infinity;
  for (const t of list) {
    const d = Math.abs((TYPE(t)?.authority ?? 0) - party.pos[1]);
    if (d < bd) (bd = d), (best = t);
  }
  return best;
}

/** One law level's position, stretched like the government position (axes the law moves only). */
function lawPos(law: string, level: number): [number, number] | null {
  const arr = J.lawPositions[law] as [number, number][] | undefined;
  if (!arr?.[level]) return null;
  return [arr[level][0] * J.lawPositions.axisStretch, arr[level][1] * J.lawPositions.axisStretch];
}

/** How far a law level sits from a party, on the axes the law moves. */
function lawDistance(law: string, level: number, pos: [number, number]): number {
  const arr = J.lawPositions[law] as [number, number][] | undefined;
  const p = lawPos(law, level);
  if (!arr || !p) return 0;
  let d = 0;
  for (const k of [0, 1]) if (arr.some((x) => x[k] !== 0)) d += (p[k] - pos[k]) ** 2;
  return Math.sqrt(d);
}

/**
 * The new government's programme: up to 2 law steps that bring the laws closest to its position (ordinary laws
 * only, unlocked and allowed). Returns the steps; `apply` changes them (computer-run countries).
 */
export function newGovernmentLaws(pol: PoliticsState, party: Party, mi: number, allowed: (law: string, level: number) => boolean): { law: string; to: number; gain: number }[] {
  const out: { law: string; to: number; gain: number }[] = [];
  for (const def of LAWS) {
    const s = pol.laws?.[def.id];
    if (!s || isConstitutionLaw(def.id) || def.id === 'religion_state' || mi < s.lockedUntil) continue;
    const now = lawDistance(def.id, s.level, party.pos);
    for (const to of [s.level - 1, s.level + 1]) {
      if (to < 0 || to >= def.levels.length || !allowed(def.id, to)) continue;
      const gain = now - lawDistance(def.id, to, party.pos);
      if (gain > 5) out.push({ law: def.id, to, gain });
    }
  }
  out.sort((a, b) => b.gain - a.gain || a.law.localeCompare(b.law));
  const seen = new Set<string>();
  return out.filter((x) => !seen.has(x.law) && seen.add(x.law)).slice(0, P.newGovernmentLaws);
}

// ---------------------------------------------------------------- parliament checks

export interface ParliamentCheck {
  /** Share of seats backing it (0-1) and the share needed. */
  support: number;
  needed: number;
  ok: boolean;
  parties: { id: string; name: string; seats: number; supports: boolean; coalition: boolean }[];
  /** The smallest party not backing it that would tip the vote (deal card), or null. */
  dealParty: string | null;
}

function check(ps: PartiesState, needed: number, supports: (p: Party, inCoalition: boolean) => boolean): ParliamentCheck {
  const parties = ps.list.map((p) => {
    const co = ps.coalition.includes(p.id);
    return { id: p.id, name: partyName(p), seats: p.seats, supports: p.id === ps.ruling || supports(p, co), coalition: co };
  });
  const seats = parties.reduce((a, p) => a + (p.supports ? p.seats : 0), 0);
  const support = seats / ps.seats;
  // Two thirds is exact (200 of 300 is enough); a majority is more than half.
  const passes = (x: number) => (needed > 0.6 ? 3 * x >= 2 * ps.seats : x > needed * ps.seats);
  const ok = passes(seats);
  let dealParty: string | null = null;
  if (!ok) {
    const tip = parties
      .filter((p) => !p.supports)
      .filter((p) => passes(seats + p.seats))
      .sort((a, b) => a.seats - b.seats || a.id.localeCompare(b.id));
    dealParty = tip[0]?.id ?? null;
  }
  return { support, needed, ok, parties, dealParty };
}

/** Support for a law change: the ruling party backs it; partners unless it moves far from them; others if it moves toward them. */
export function lawSupport(pol: PoliticsState, law: string, to: number): ParliamentCheck | null {
  const ps = pol.parties;
  const s = pol.laws?.[law];
  if (!ps || !s || !hasParliament(pol) || !LAW_BY_ID[law]) return null;
  const needed = isConstitutionLaw(law) ? P.supermajority : P.majority;
  return check(ps, needed, (p, co) => {
    const d = lawDistance(law, to, p.pos) - lawDistance(law, s.level, p.pos);
    return co ? d <= P.partnerMaxDistance : d < 0;
  });
}

/** Support for a big budget change: the coalition. */
export function budgetSupport(pol: PoliticsState): ParliamentCheck | null {
  const ps = pol.parties;
  if (!ps || !hasParliament(pol)) return null;
  return check(ps, P.majority, (_p, co) => co);
}

/** Support for a change of government type (2/3): partners unless the target is far more authoritarian/open than they like; others if it moves toward them. */
export function reformParliament(pol: PoliticsState, target: string): ParliamentCheck | null {
  const ps = pol.parties;
  if (!ps || !hasParliament(pol)) return null;
  const now = TYPE(pol.gov!.type)?.authority ?? 0;
  const to = TYPE(target)?.authority ?? 0;
  return check(ps, P.supermajority, (p, co) => {
    const d = Math.abs(to - p.pos[1]) - Math.abs(now - p.pos[1]);
    return co ? d <= P.partnerMaxDistance : d < 0;
  });
}

export function checkText(c: ParliamentCheck, what: string): string {
  const pct = Math.round(c.support * 100);
  const need = c.needed > 0.6 ? 'two thirds' : 'more than half';
  return `Parliament: only ${pct}% of seats back ${what} (${need} needed)`;
}

/** Faction nearest a party (its voters get the deal programme). */
export function nearestFaction(pol: PoliticsState, party: Party): GroupId {
  let best: GroupId = 'workers';
  let bd = Infinity;
  for (const g of GROUP_IDS) {
    const d = dist(pol.gov!.factions[g].pos, party.pos);
    if (d < bd) (bd = d), (best = g);
  }
  return best;
}

/** A law step the deal party asks for in return (toward its position, ordinary law, not the blocked law). */
export function dealLawFor(pol: PoliticsState, party: Party, mi: number, except: string | null, allowed: (law: string, level: number) => boolean): { id: string; to: number } | null {
  const l = newGovernmentLaws(pol, party, mi, (law, lv) => law !== except && allowed(law, lv))[0];
  return l ? { id: l.law, to: l.to } : null;
}

/** Records the blocked change as a deal waiting on the Desk (player). */
export function offerDeal(state: GameState, pol: PoliticsState, c: ParliamentCheck, order: unknown, what: string, except: string | null, allowed: (law: string, level: number) => boolean, mi: number): boolean {
  const ps = pol.parties;
  if (!ps || !c.dealParty) return false;
  const party = ps.list.find((p) => p.id === c.dealParty)!;
  ps.deal = { party: party.id, order, what, support: c.support, needed: c.needed, law: dealLawFor(pol, party, mi, except, allowed), faction: nearestFaction(pol, party), day: state.day };
  return true;
}

export function electionNews(state: GameState, id: string, pol: PoliticsState, r: PartyElectionResult): void {
  const ps = pol.parties!;
  const name = state.countries[id].econ!.name;
  const w = ps.list.find((p) => p.id === r.winner)!;
  const co = coalitionSeats(ps);
  const partners = ps.coalition.length > 1 ? ` with ${ps.coalition.length - 1} partner${ps.coalition.length > 2 ? 's' : ''}` : '';
  pushEvent(state, {
    day: state.day,
    country: id,
    kind: 'election',
    text: `${name}: ${r.changed ? 'the government lost the election' : 'the government wins the election'}. ${partyName(w)} ${r.changed ? 'wins' : 'stays in power'} with ${r.votes[r.winner].toFixed(0)}% of the vote; its coalition${partners} holds ${co} of ${ps.seats} seats.`,
  });
}
