// Elections in democracies (design §3.16): schedule from data, incumbent win chance
// 1 / (1 + e^(−(A − 48)/6)), new leader + stated policy shift + honeymoon when the incumbent loses.
// Non-democracies have no elections (they get unrest / regime-crisis events instead, events/politics.json).

import { GROUP_IDS } from '../defs';
import type { PoliticsState } from '../economy/types';
import { pushEvent } from '../orders';
import { nextFloat, type RngState } from '../rng';
import type { GameState } from '../state';
import { ELECTIONS, LAWS, LAW_BY_ID } from './data';
import { changeLaw, lawGateReason } from './laws';
import { addMod } from './mods';
import type { ElectionState, Leader } from './types';
import { electionNews, newGovernmentLaws, partyElection, partyName, rulingParty } from './parties';

const R = ELECTIONS.rules;
const MONARCH = /\b(King|Queen|Emir|Sultan|Prince|Grand Duke|Monarch|Captains? Regent)\b/i;

export function incumbentWinChance(approval: number): number {
  return 1 / (1 + Math.exp(-(approval - R.incumbentMid) / R.incumbentScale));
}

/** 'YYYY-MM' -> month index (0 = Jan 2025). */
export function monthOf(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  return (y - 2025) * 12 + (m - 1);
}

export function setupElection(id: string, democracy: boolean): ElectionState | null {
  const d = ELECTIONS.countries[id];
  if (!democracy || !d?.next || !d.termYears) return null;
  return { termMonths: d.termYears * 12, next: monthOf(d.next), estimated: d.estimated !== false, parties: d.parties, held: 0, lost: 0 };
}

function shortTitle(title: string): string {
  return title.replace(/^Acting\s+/i, '').replace(/\s*\(.*\)$/, '');
}

/** Replaces the leader and logs it. */
export function setLeader(state: GameState, id: string, pol: PoliticsState, l: { name: string | null; title: string | null; party: string | null; estimated?: boolean }, why: string): void {
  const name = state.countries[id].econ?.name ?? id;
  const title = l.title ?? pol.leader?.title ?? 'Leader';
  // Unknown winner: "President (PDI-P)" when the party is known, else "New President of Indonesia".
  // Rework 6b: neutral party names already have brackets: "Prime Minister from Party A (centre-left)".
  const leaderName = l.name ?? (l.party ? (l.party.includes('(') ? `${shortTitle(title)} from ${l.party}` : `${shortTitle(title)} (${l.party})`) : `New ${shortTitle(title)} of ${name}`);
  const leader: Leader = { name: leaderName, title, party: l.party, since: state.day, ...(l.estimated ? { estimated: true } : {}) };
  pol.leader = leader;
  if (state.politics) state.politics.stats.leaderChanges += 1;
  pushEvent(state, { day: state.day, country: id, kind: 'leader_change', text: leaderNews(name, leader, why) });
}

/** "Ghana: John Mahama takes office." (+ the reason, unless it only repeats "Ghana: new President"). */
export function leaderNews(country: string, l: { name: string; party: string | null }, why: string): string {
  const who = l.party && !l.name.includes(l.party) ? `${l.name} (${l.party})` : l.name; // 6d: no "from Party C (...) (Party C (...))"
  const verb = /\band\b|&/.test(l.name) ? 'take' : 'takes'; // "Denise Bronzetti and Italo Righi take office"
  const reason = why.startsWith(`${country}:`) ? '' : ` ${why}`;
  return `${country}: ${who} ${verb} office.${reason}`;
}

/** Generic name for the side that wins when the government loses (by system of government). */
export function genericOpposition(govType: string | null | undefined): string {
  return govType === 'presidential' || govType === 'semi_presidential' ? 'Opposition alliance' : 'Opposition coalition';
}

/** Months 0.., runs on the 1st. Returns true when an election was held. */
export function electionsMonthly(state: GameState, id: string, pol: PoliticsState, mi: number, rng: RngState): boolean {
  const el = pol.election;
  if (!el || !pol.democracy || mi < el.next) return false;
  const econ = state.countries[id].econ!;
  const name = econ.name;
  if (econ.wars.some((w) => R.postponeWhenWarKinds.includes(w.kind))) {
    el.next = mi + R.postponeMonths;
    pushEvent(state, { day: state.day, country: id, kind: 'election', text: `${name}: the election is postponed for a year because of the war.` });
    return false;
  }
  el.next = mi + el.termMonths;
  el.held += 1;
  if (state.politics) state.politics.stats.elections += 1;
  const data = ELECTIONS.countries[id];
  if (pol.parties && pol.gov) return partiesElection(state, id, pol, mi, rng, (el.competitive ?? data?.competitive) !== false);
  if ((el.competitive ?? data?.competitive) === false) {
    // Electoral autocracy: the vote is held, but it is not a free contest (the ruling side always wins).
    pushEvent(state, { day: state.day, country: id, kind: 'election', text: `${name}: the ruling side wins an election that was not a free contest.` });
    return true;
  }
  const p = incumbentWinChance(pol.approval);
  const won = nextFloat(rng) < p;
  const pct = Math.round(p * 100);
  if (won) {
    pushEvent(state, { day: state.day, country: id, kind: 'election', text: `${name}: the government wins the election (approval ${pol.approval.toFixed(0)}, chance was ${pct}%).` });
    return true;
  }
  el.lost += 1;
  const old = pol.leader;
  // Known two-party systems hand over to the other party; then the known main opposition party
  // (estimate); otherwise a generic opposition by system of government.
  const known = el.parties?.find((x) => x !== old?.party);
  const opp = data?.opposition && data.opposition !== old?.party ? data.opposition : undefined;
  const party = known ?? opp ?? genericOpposition(pol.govType);
  const shift = policyShift(state, id, pol, mi, rng);
  // Elections choose the government: where the listed leader is a monarch, the winner is Prime Minister.
  const title = old?.title && !MONARCH.test(old.title) ? old.title : 'Prime Minister';
  setLeader(state, id, pol, { name: null, title, party, estimated: !known }, `The government lost the election (chance was ${pct}%). ${shift}`);
  honeymoon(pol);
  return true;
}

/**
 * Rework 6b: elections with parties. The largest party leads the government. When the ruling party changes,
 * the leader changes (named after the party), the new government brings up to 2 law steps toward its own
 * position (applied for computer-run countries, promised for the player) and gets a honeymoon.
 */
function partiesElection(state: GameState, id: string, pol: PoliticsState, mi: number, rng: RngState, free: boolean): boolean {
  const el = pol.election!;
  const name = state.countries[id].econ!.name;
  const r = partyElection(pol, mi, rng, free);
  if (!free) {
    pushEvent(state, { day: state.day, country: id, kind: 'election', text: `${name}: the ruling side wins an election that was not a free contest.` });
    return true;
  }
  electionNews(state, id, pol, r);
  if (!r.changed) return true;
  el.lost += 1;
  const party = rulingParty(pol)!;
  const isPlayer = id === state.player && !state.countries[id].autopilot;
  const steps = newGovernmentLaws(pol, party, mi, (law, lv) => !lawGateReason(pol, law, lv));
  if (!isPlayer) for (const x of steps) changeLaw(state, id, pol, x.law, x.to, mi);
  const prog = steps.map((x) => `${LAW_BY_ID[x.law].name} -> ${LAW_BY_ID[x.law].levels[x.to].name}`).join('; ');
  const shift = prog ? `New programme: ${prog}${isPlayer ? ' (promised; your choice)' : ''}.` : 'The new government promises a fresh start.';
  const old = pol.leader;
  const title = old?.title && !MONARCH.test(old.title) ? old.title : 'Prime Minister';
  setLeader(state, id, pol, { name: null, title, party: partyName(party), estimated: true }, `The government lost the election to ${partyName(party)}. ${shift}`);
  honeymoon(pol);
  return true;
}

/** Approval moves most of the way to 55 at once, and a fading bonus holds the target near it for a while. */
export function honeymoon(pol: PoliticsState): void {
  const h = R.honeymoonTarget;
  let target = 0;
  for (const g of GROUP_IDS) {
    const gs = pol.groups[g];
    gs.approval += (h - gs.approval) * R.honeymoonShare;
    target += gs.weight * gs.target;
  }
  const lift = Math.max(0, Math.min(10, h - target));
  for (const g of GROUP_IDS) addMod(pol, 'honeymoon', 'New government (honeymoon)', g, lift, R.honeymoonFadeMonths);
  pol.approval = GROUP_IDS.reduce((s, g) => s + pol.groups[g].weight * pol.groups[g].approval, 0);
}

/**
 * The new government's stated policy shift: one law moves one level (one of the 3 most popular moves). Applied for computer-run countries; for the player it is only stated (the player
 * decides). Returns the sentence for the news.
 */
export function policyShift(state: GameState, id: string, pol: PoliticsState, mi: number, rng: RngState): string {
  // Candidates: every law one level up or down, scored by how much the public would like it
  // (approval-weighted group mood change). The new government picks one of the 3 most popular.
  const options: { law: string; to: number; name: string; lawName: string; score: number }[] = [];
  for (const def of LAWS) {
    const s = pol.laws?.[def.id];
    if (!s || mi < s.lockedUntil || def.id === 'religion_state') continue;
    const now = def.levels[s.level].effects;
    for (const to of [s.level - 1, s.level + 1]) {
      if (to < 0 || to >= def.levels.length || lawGateReason(pol, def.id, to)) continue;
      const next = def.levels[to].effects;
      let score = 0.3 * ((next.stability ?? 0) - (now.stability ?? 0));
      for (const g of GROUP_IDS) score += pol.groups[g].weight * ((next.mood?.[g] ?? 0) - (now.mood?.[g] ?? 0));
      options.push({ law: def.id, to, name: def.levels[to].name, lawName: def.name, score });
    }
  }
  const top = options.filter((o) => o.score > 0).sort((a, b) => b.score - a.score || a.law.localeCompare(b.law)).slice(0, 3);
  if (top.length === 0) return 'The new government promises a fresh start.';
  const pick = top[Math.floor(nextFloat(rng) * top.length)];
  const isPlayer = id === state.player && !state.countries[id].autopilot;
  if (!isPlayer) changeLaw(state, id, pol, pick.law, pick.to, mi);
  return `New policy: ${pick.lawName} -> ${pick.name}${isPlayer ? ' (promised; your choice)' : ''}.`;
}
