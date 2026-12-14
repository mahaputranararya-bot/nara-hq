// Rework 8 (design §5): what the player sees of a war. Battle reports with a "why" list, battles in
// progress (attack arrows with a %), the front line (pairs of provinces held by enemies), per-war
// casualties, the weekly sea/air balance and the monthly War bulletin numbers.
import type { GameState } from '../state';
import { activeWars, enemyMap, friendSet } from './map';
import { MIL, TERRAIN, UNITS } from './rules';
import type { BattleReport, Division, Fight, Terrain, WarMil } from './types';
import { regionFE, regionOf, shareOf } from '../navair/air';
import { homeZones, zoneStatus } from '../navair';
import { strikeBalance } from '../missiles';

export interface WhyInput {
  terrain: Terrain;
  fort: number;
  /** Defenders dug in (most of them). */
  dugIn: boolean;
  /** Defending their own country's soil. */
  home: boolean;
  /** Average supply 0–1 per side. */
  attSup: number;
  defSup: number;
  /** Air share of the attacker over the battle (0.5 = even, or no aircraft). */
  attAirShare: number;
  naval: boolean;
  divisions: [number, number];
}

/**
 * The reasons a battle went the way it did (§5.4), biggest effect first, at most 4. Every line is a fact
 * with its number, e.g. "hills: attack −25%", "attacker supply 45%".
 */
export function battleWhy(x: WhyInput): string[] {
  const out: { t: string; w: number }[] = [];
  const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
  const ta = TERRAIN[x.terrain]?.attack ?? 0;
  if (ta !== 0) out.push({ t: `${x.terrain}: attack ${pct(ta)}`, w: Math.abs(ta) });
  if (x.fort > 0) out.push({ t: `forts level ${x.fort}: defence ${pct(MIL.fortPerLevel * x.fort)}`, w: MIL.fortPerLevel * x.fort });
  if (x.dugIn) out.push({ t: `defenders dug in: defence ${pct(MIL.digInBonus)}`, w: MIL.digInBonus });
  if (x.home) out.push({ t: `defending home soil: defence ${pct(MIL.homeDefence)}`, w: MIL.homeDefence });
  if (x.attSup < 0.9) out.push({ t: `attacker supply ${Math.round(x.attSup * 100)}%`, w: 1 - x.attSup });
  if (x.defSup < 0.9) out.push({ t: `defender supply ${Math.round(x.defSup * 100)}%`, w: 1 - x.defSup });
  if (Math.abs(x.attAirShare - 0.5) >= 0.05) {
    const mod = 0.25 * (2 * x.attAirShare - 1);
    out.push({ t: `attacker air share ${Math.round(x.attAirShare * 100)}% (${pct(mod)} attack)`, w: Math.abs(mod) });
  }
  if (x.naval) out.push({ t: `attack from the sea: ${pct(MIL.navalCrossing)}`, w: Math.abs(MIL.navalCrossing) });
  const [a, d] = x.divisions;
  const ratio = a / Math.max(1, d);
  if (ratio >= 1.5 || ratio <= 0.67) out.push({ t: `${a} attacking vs ${d} defending divisions`, w: Math.min(1, Math.abs(Math.log(ratio))) });
  out.sort((p, q) => q.w - p.w || p.t.localeCompare(q.t));
  return out.slice(0, 4).map((o) => o.t);
}

/** Adds casualties to the war(s) a country fights in (the first active war it is in). */
export function addWarLoss(state: GameState, c: string, n: number): void {
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended) continue;
    if (m.sideA.includes(c)) m.lossA = (m.lossA ?? 0) + n;
    else if (m.sideB.includes(c)) m.lossB = (m.lossB ?? 0) + n;
    else continue;
    return;
  }
}

/** A day of battle at province p: starts or updates its Fight record. */
export function noteFight(state: GameState, p: number, attackers: Division[], defenders: Division[], attLoss: number, defLoss: number, org0: number): Fight {
  const mil = state.military!;
  const fights = (mil.fights ??= {});
  const org = defenders.reduce((s, d) => s + d.org, 0);
  let f = fights[p];
  if (!f) f = fights[p] = { start: state.day, att: attackers[0].country, def: defenders[0].country, divs: [0, 0], loss: [0, 0], org0, org, from: [] };
  f.divs = [Math.max(f.divs[0], attackers.length), Math.max(f.divs[1], defenders.length)];
  f.loss = [f.loss[0] + attLoss, f.loss[1] + defLoss];
  f.org = org;
  f.org0 = Math.max(f.org0, org);
  for (const d of attackers) if (d.prov !== p && !f.from.includes(d.prov)) f.from.push(d.prov);
  return f;
}

/** Writes the battle report of a finished fight (or a short one when there is no record). */
export function reportBattle(state: GameState, p: number, winner: string, loser: string, why: string[]): BattleReport {
  const mil = state.military!;
  const f = mil.fights?.[p];
  const log = (mil.log ??= []);
  mil.logSeq = (mil.logSeq ?? 0) + 1;
  const r: BattleReport = { seq: mil.logSeq, day: state.day, prov: p, winner, loser, why };
  if (f) {
    r.attacker = f.att;
    r.defender = f.def;
    r.divisions = [f.divs[0], f.divs[1]];
    r.losses = [Math.round(f.loss[0]), Math.round(f.loss[1])];
    r.result = winner === f.att || friendSet(state, f.att).has(winner) ? 'attacker' : 'defender';
    r.days = state.day - f.start + 1;
    delete mil.fights![p];
  }
  log.push(r);
  if (log.length > 60) log.splice(0, log.length - 60);
  return r;
}

/** Fights with no battle today are over without a result (attack called off): drop them. */
export function pruneFights(state: GameState, foughtToday: Set<number>): void {
  const f = state.military?.fights;
  if (!f) return;
  for (const k of Object.keys(f)) if (!foughtToday.has(Number(k))) delete f[k];
}

/**
 * The front line: pairs [p, q] (p < q) of land neighbours held by enemies in an active war. Only for wars
 * that include `c` when given.
 */
export function frontPairs(state: GameState, c?: string): [number, number][] {
  const mil = state.military;
  if (!mil) return [];
  const enemyOf = enemyMap(state);
  let mine: Set<string> | null = null;
  if (c) {
    mine = new Set<string>();
    for (const { mil: m } of activeWars(state)) if (m.sideA.includes(c) || m.sideB.includes(c)) for (const x of [...m.sideA, ...m.sideB]) mine.add(x);
  }
  const out: [number, number][] = [];
  for (let p = 0; p < state.provinces.length; p++) {
    const a = state.provinces[p].controller;
    const en = enemyOf.get(a);
    if (!en || (mine && !mine.has(a))) continue;
    for (const [q, , sea] of mil.map.nb[p] ?? []) {
      if (sea || q <= p) continue;
      if (en.has(state.provinces[q].controller)) out.push([p, q]);
    }
  }
  return out;
}

export interface AttackArrow {
  from: number;
  to: number;
  country: string;
  /** 0–1: the march to the border, then the defenders' broken organisation. */
  progress: number;
  battle: boolean;
}

/** Attacks in progress: divisions heading into enemy-held land (one arrow per from → to). */
export function attackArrows(state: GameState): AttackArrow[] {
  const mil = state.military;
  if (!mil) return [];
  const enemyOf = enemyMap(state);
  const by = new Map<string, AttackArrow>();
  for (const d of mil.divisions) {
    if (d.path.length === 0) continue;
    const to = d.path[0];
    const en = enemyOf.get(d.country);
    if (!en || !en.has(state.provinces[to]?.controller)) continue;
    const e = mil.map.nb[d.prov]?.find((x) => x[0] === to);
    if (!e) continue;
    const f = mil.fights?.[to];
    const battle = !!f && d.prog >= e[1];
    const march = Math.min(1, d.prog / Math.max(1, e[1]));
    const progress = battle ? Math.max(0, Math.min(1, 1 - f!.org / Math.max(1e-6, f!.org0))) : march;
    const k = `${d.prov}|${to}`;
    const a = by.get(k);
    if (!a) by.set(k, { from: d.prov, to, country: d.country, progress, battle });
    else if (battle && !a.battle) by.set(k, { ...a, progress, battle });
    else a.progress = Math.max(a.progress, progress);
  }
  return [...by.values()].sort((a, b) => a.from - b.from || a.to - b.to);
}

/** Sea/air balance of side A (−1…1): average of (sea share − 0.5) × 2 on both leaders' home seas and the air share over the front. */
export function seaAirBalance(state: GameState, m: WarMil): number {
  const nav = state.navair;
  if (!nav) return 0;
  const a = m.sideA[0];
  const parts: number[] = [];
  const zones = new Set([...homeZones(state, m.sideA[0]), ...homeZones(state, m.sideB[0])]);
  let sea = 0;
  let nSea = 0;
  for (const z of [...zones].sort((x, y) => x - y)) {
    const s = zoneStatus(state, a, z);
    if (s.status === 'none') continue;
    sea += (s.share - 0.5) * 2;
    nSea++;
  }
  if (nSea > 0) parts.push(sea / nSea);
  if (nav.provRegion) {
    const regions = new Set<number>();
    const side = new Set([...m.sideA, ...m.sideB]);
    for (const [p, q] of frontPairs(state)) {
      if (!side.has(state.provinces[p].controller) || !side.has(state.provinces[q].controller)) continue;
      regions.add(regionOf(state, p));
      regions.add(regionOf(state, q));
    }
    regions.delete(-1);
    if (regions.size) {
      let air = 0;
      for (const r of regions) air += (shareOf(regionFE(state, a, r)) - 0.5) * 2;
      parts.push(air / regions.size);
    }
  }
  // Rework 9: missile strike balance (damage dealt by each side) counts in the same part.
  const sb = strikeBalance(m);
  if (sb !== null) parts.push(sb);
  return parts.length ? parts.reduce((s, v) => s + v, 0) / parts.length : 0;
}

/** Weekly: refresh every active war's sea/air balance. */
export function refreshSeaAir(state: GameState): void {
  for (const { mil: m } of activeWars(state)) m.seaAir = seaAirBalance(state, m);
}

/** Soldiers a division stands for (report helper). */
export function soldiersOf(d: Division): number {
  return d.str * UNITS[d.type].soldiers;
}
