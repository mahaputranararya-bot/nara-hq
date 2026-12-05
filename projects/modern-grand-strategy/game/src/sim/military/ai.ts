// Simple AI at war (brief for Stage 4): defend first (divisions to fronts by threat), then attack weak
// provinces; recruit while money allows; ask for peace below a war score of −40. AI countries never
// declare new wars in Stage 4.
import type { GameState } from '../state';
import { attackPower, defencePower, fighterOf, isProtectedCapital } from './combat';
import { activeWars, capitalOf, enemyMap, friendSet } from './map';
import { MIL, UNITS } from './rules';
import { costUnits } from './setup';
import type { Division, WarMil } from './types';
import { offerPeace, scoreFor } from './war';
import { recruit } from './orders';

function isAi(state: GameState, c: string): boolean {
  return c !== state.player || !!state.countries[c]?.autopilot;
}

/** Share of a country's divisions it sends to its fronts. */
function commitShare(wars: WarMil[], c: string, state: GameState): number {
  let s = 0;
  for (const m of wars) {
    const own = m.commit?.[c];
    if (own !== undefined) {
      s = Math.max(s, own);
      continue;
    }
    const leader = m.sideA[0] === c || m.sideB[0] === c;
    const defending = m.sideB.includes(c) || (state.countries[c]?.econ?.wars.some((w) => w.kind === 'own_soil') ?? false);
    s = Math.max(s, !leader ? 0.25 : defending ? MIL.aiCommitDefending : MIL.aiCommitAbroad);
  }
  return s;
}

export function aiDaily(state: GameState): void {
  const mil = state.military!;
  const wars = activeWars(state);
  if (wars.length === 0) return;
  const enemyOf = enemyMap(state);
  const byProv = new Map<number, Division[]>();
  for (const d of mil.divisions) {
    const l = byProv.get(d.prov);
    if (l) l.push(d);
    else byProv.set(d.prov, [d]);
  }
  for (const c of [...enemyOf.keys()].sort()) {
    if (!isAi(state, c)) continue;
    const myWars = wars.filter((w) => w.mil.sideA.includes(c) || w.mil.sideB.includes(c)).map((w) => w.mil);
    aiCountry(state, c, enemyOf.get(c)!, friendSet(state, c), myWars, byProv);
  }
}

function aiCountry(state: GameState, c: string, enemies: Set<string>, friends: Set<string>, wars: WarMil[], byProv: Map<number, Division[]>): void {
  const mil = state.military!;
  const map = mil.map;
  const mine = mil.divisions.filter((d) => d.country === c);
  if (mine.length === 0) return;
  const ctrl = (p: number) => state.provinces[p].controller;
  const enemyPower = (p: number) => {
    let s = 0;
    for (const d of byProv.get(p) ?? []) if (enemies.has(d.country)) s += UNITS[d.type].attack * d.str;
    return s;
  };
  // Goals: provinces this country may attack.
  const goals = new Set<number>();
  let anyAll = false;
  for (const m of wars) {
    const g = m.sideA.includes(c) ? m.goalsA : m.goalsB;
    if (g === 'all') anyAll = true;
    else for (const p of g) goals.add(p);
  }
  const mayAttack = (q: number) => {
    if (!enemies.has(ctrl(q)) || isProtectedCapital(state, q)) return false;
    return anyAll || goals.has(q) || friends.has(state.provinces[q].owner);
  };

  // Fronts: friendly-held provinces next to (or holding) enemies.
  const fronts: { p: number; w: number }[] = [];
  const seen = new Set<number>();
  for (const d of mil.divisions) {
    if (!enemies.has(d.country)) continue;
    for (const p of [d.prov, ...map.nb[d.prov].map((e) => e[0])]) {
      if (seen.has(p) || !friends.has(ctrl(p))) continue;
      seen.add(p);
    }
  }
  for (let p = 0; p < state.provinces.length; p++) {
    if (seen.has(p) || !friends.has(ctrl(p))) continue;
    if (map.nb[p].some(([q]) => mayAttack(q))) seen.add(p);
  }
  for (const p of [...seen].sort((a, b) => a - b)) {
    let t = enemyPower(p) * 2;
    for (const [q] of map.nb[p]) t += enemyPower(q);
    const ownOrAlly = ctrl(p) === c || state.provinces[p].owner === c;
    fronts.push({ p, w: (ownOrAlly ? 1 : 0.3) + t / 20 });
  }
  if (fronts.length === 0) return;

  // 1. Defend: send committed divisions to fronts in proportion to threat.
  const n = Math.ceil(mine.length * commitShare(wars, c, state));
  const frontSet = new Set(fronts.map((f) => f.p));
  const atFront = mine.filter((d) => frontSet.has(d.prov) || (d.path.length > 0 && frontSet.has(d.path[d.path.length - 1])));
  let toSend = n - atFront.length;
  if (toSend > 0) {
    const totalW = fronts.reduce((s, f) => s + f.w, 0);
    const deficit = new Map<number, number>();
    for (const f of fronts) {
      const have = atFront.filter((d) => d.prov === f.p || d.path[d.path.length - 1] === f.p).length;
      const want = Math.round((n * f.w) / totalW);
      if (want > have) deficit.set(f.p, want - have);
    }
    // Multi-source BFS from fronts with a deficit through friendly land.
    const root = new Map<number, number>();
    const parent = new Map<number, number>();
    const queue: number[] = [];
    for (const p of [...deficit.keys()].sort((a, b) => a - b)) (root.set(p, p), parent.set(p, -1), queue.push(p));
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      for (const [q] of map.nb[p]) {
        if (root.has(q) || !friends.has(ctrl(q))) continue;
        root.set(q, root.get(p)!);
        parent.set(q, p);
        queue.push(q);
      }
    }
    const cap = capitalOf(state, c);
    const idle = mine
      .filter((d) => d.path.length === 0 && !frontSet.has(d.prov) && root.has(d.prov) && d.fighting === 0)
      .filter((d) => !(d.prov === cap && mine.filter((x) => x.prov === cap).length <= 1))
      .filter((d) => !(mil.occupation[d.prov] && (byProv.get(d.prov) ?? []).filter((x) => x.country === c).length <= 1));
    const order = new Map<number, number>(queue.map((p, i) => [p, i]));
    idle.sort((a, b) => order.get(a.prov)! - order.get(b.prov)! || a.id - b.id);
    for (const d of idle) {
      if (toSend <= 0) break;
      const r = root.get(d.prov)!;
      const left = deficit.get(r) ?? 0;
      if (left <= 0) continue;
      const path: number[] = [];
      for (let x = parent.get(d.prov)!; x !== -1 && x !== undefined; x = parent.get(x)!) path.push(x);
      d.path = path;
      d.prog = 0;
      deficit.set(r, left - 1);
      toSend--;
    }
  }

  // 2. Attack weak neighbouring provinces from the fronts.
  for (const f of fronts) {
    const here = (byProv.get(f.p) ?? []).filter((d) => d.country === c && d.path.length === 0 && d.fighting === 0 && d.org > 0.7 * UNITS[d.type].org * 0.5);
    if (here.length === 0) continue;
    const threatened = map.nb[f.p].filter(([q]) => enemyPower(q) > 0).length;
    let best = -1;
    let bestRatio = 0;
    let bestAtt: Division[] = [];
    for (const [q, , sea] of map.nb[f.p]) {
      if (!mayAttack(q)) continue;
      const defs = (byProv.get(q) ?? []).filter((d) => enemies.has(d.country));
      const att = threatened > 1 || (threatened === 1 && enemyPower(q) === 0) ? here.slice(0, Math.max(1, here.length - 1)) : here;
      const nAtt = att.length;
      const A = att.reduce((s, d) => s + attackPower(fighterOf(state, d, nAtt, !!sea), map.terrain[q]), 0);
      const D = defs.reduce((s, d) => s + defencePower({ ...fighterOf(state, d, defs.length), dig: MIL.digInDays }, mil.forts[q] ?? 0), 0);
      const ratio = D <= 0 ? 99 : A / D;
      if (ratio > bestRatio) ((bestRatio = ratio), (best = q), (bestAtt = D <= 0 ? att.slice(0, 1) : att));
    }
    if (best >= 0 && bestRatio >= MIL.aiAttackRatio) for (const d of bestAtt) ((d.path = [best]), (d.prog = 0));
  }
}

/** Monthly: recruit while manpower and money allow; ask for peace when losing badly. */
export function aiMonthly(state: GameState): void {
  const mil = state.military!;
  for (const { id, mil: m } of activeWars(state)) {
    for (const side of ['A', 'B'] as const) {
      const leader = side === 'A' ? m.sideA[0] : m.sideB[0];
      if (!leader || !isAi(state, leader)) continue;
      if (scoreFor(state, m, leader) < MIL.aiPeaceBelow) {
        const other = side === 'A' ? m.sideB : m.sideA;
        const occupied = state.provinces.some((p) => p.owner !== p.controller && other.includes(p.controller) && (side === 'A' ? m.sideA : m.sideB).includes(p.owner));
        offerPeace(state, id, leader, occupied ? 'take_occupied' : 'reparations');
        if (m.ended) break;
      }
    }
  }
  const atWar = new Set<string>();
  for (const { mil: m } of activeWars(state)) for (const c of [...m.sideA, ...m.sideB]) atWar.add(c);
  for (const c of [...atWar].sort()) {
    if (!isAi(state, c)) continue;
    const leads = activeWars(state).some(({ mil: m }) => m.sideA[0] === c || m.sideB[0] === c);
    if (!leads && !state.countries[c]?.econ?.wars.some((w) => w.kind === 'own_soil')) continue;
    const cm = mil.countries[c];
    const cap = capitalOf(state, c);
    if (!cm || cap === null || state.provinces[cap].controller !== c) continue;
    for (let k = 0; k < 2; k++) {
      const units = costUnits(state, c);
      const fundAfter = (cm.funding * units) / (units + UNITS.infantry.cost);
      if (fundAfter < MIL.aiRecruitMinFunding || cm.manpower < UNITS.infantry.soldiers * 2) break;
      if (recruit(state, c, 'infantry', cap)) break;
    }
  }
}
