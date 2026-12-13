// Daily movement and combat (design §3.6).
import { nextFloat, seedRng, type RngState } from '../rng';
import type { GameState } from '../state';
import { hashSeeds } from '../util';
import { capitalOf, edge, enemyMap, friendSet } from './map';
import { MIL, NUCLEAR, TERRAIN, UNITS } from './rules';
import type { Division, Terrain, UnitType } from './types';
import { airCombatMod, landingSupport, logLandingBlocked, seaBlocked } from '../navair';
import { addWarLoss, battleWhy, noteFight, pruneFights, reportBattle } from './battles';

/** One side's unit in a battle (a division seen by the combat maths). */
export interface Fighter {
  type: UnitType;
  str: number;
  org: number;
  eq: number;
  /** Supply 0–1. */
  sup: number;
  /** Country quality (estimated, 0.6–1.5). */
  q: number;
  dig: number;
  /** Attacking across a sea link. */
  naval?: boolean;
  /** Defending its own country's soil. */
  home?: boolean;
  /** Stage 6 tech multipliers (1 = none) and the share of the sea-crossing penalty removed. */
  atk?: number;
  dfn?: number;
  navalCut?: number;
}

export interface BattleMods {
  terrain: Terrain;
  /** Fortification level of the province (0–3). */
  fort: number;
}

export function attackPower(f: Fighter, terrain: Terrain): number {
  const u = UNITS[f.type];
  return u.attack * f.str * f.eq * f.sup * (f.org / u.org) * f.q * (f.atk ?? 1) * (1 + TERRAIN[terrain].attack) * (f.naval ? 1 + MIL.navalCrossing * (1 - (f.navalCut ?? 0)) : 1);
}

export function defencePower(f: Fighter, fort: number): number {
  const u = UNITS[f.type];
  return u.defence * f.str * f.eq * f.sup * (f.org / u.org) * f.q * (f.dfn ?? 1) * (f.dig >= MIL.digInDays ? 1 + MIL.digInBonus : 1) * (1 + MIL.fortPerLevel * fort) * (f.home ? 1 + MIL.homeDefence : 1);
}

/**
 * One day of battle. Mutates org and str of every fighter; returns soldiers lost by each side.
 * Damage dealt = power × random 0.9–1.1 (design §3.6); each enemy unit loses organisation and
 * strength in proportion to the damage per unit of strength it faces.
 */
export function battleDay(att: Fighter[], def: Fighter[], mods: BattleMods, rng: RngState): { attLoss: number; defLoss: number } {
  let A = 0;
  for (const f of att) A += attackPower(f, mods.terrain);
  let D = 0;
  for (const f of def) D += defencePower(f, mods.fort);
  A *= 1 - MIL.randomSpread + 2 * MIL.randomSpread * nextFloat(rng);
  D *= 1 - MIL.randomSpread + 2 * MIL.randomSpread * nextFloat(rng);
  const sa = Math.max(0.5, att.reduce((s, f) => s + f.str, 0));
  const sd = Math.max(0.5, def.reduce((s, f) => s + f.str, 0));
  const hit = (side: Fighter[], dmg: number) => {
    let lost = 0;
    for (const f of side) {
      f.org = Math.max(0, f.org - MIL.orgLossPerDamage * dmg);
      const ds = Math.min(f.str, MIL.strLossPerDamage * dmg * f.str);
      f.str -= ds;
      lost += ds * UNITS[f.type].soldiers;
    }
    return lost;
  };
  const defLoss = hit(def, A / sd);
  const attLoss = hit(att, D / sa);
  return { attLoss, defLoss };
}

/** A battle fought until one side breaks (organisation 0); used by tests and the UI preview. */
export function simulateBattle(att: Fighter[], def: Fighter[], mods: BattleMods, seed = 1, maxDays = 120): { winner: 'attacker' | 'defender'; days: number } {
  const rng = seedRng(seed);
  for (let d = 1; d <= maxDays; d++) {
    battleDay(att, def, mods, rng);
    if (def.every((f) => f.org <= 0.5 || f.str <= 0.01)) return { winner: 'attacker', days: d };
    if (att.every((f) => f.org <= 0.5 || f.str <= 0.01)) return { winner: 'defender', days: d };
  }
  return { winner: 'defender', days: maxDays };
}

// ---- state-level helpers ----

export function orgCap(state: GameState, d: Division): number {
  const r = state.countries[d.country]?.econ?.indicators.military_readiness.value ?? 50;
  return UNITS[d.type].org * (0.5 + r / 200);
}

export function supplyAt(state: GameState, c: string, p: number): number {
  return state.military!.supply[c]?.[p] ?? MIL.supplyFloor;
}

export function fighterOf(state: GameState, d: Division, stack: number, naval = false): Fighter {
  const mil = state.military!;
  const infra = state.provinces[d.prov].econ?.infra ?? 5;
  const cap = MIL.supplyCapBase + MIL.supplyCapPerInfra * infra;
  const sup = Math.max(MIL.supplyFloor, supplyAt(state, d.country, d.prov)) * Math.min(1, cap / Math.max(1, stack));
  const f: Fighter = { type: d.type, str: d.str, org: d.org, eq: d.eq, sup, q: mil.countries[d.country]?.quality ?? 1, dig: d.dig, naval, home: state.provinces[d.prov].owner === d.country };
  const fx = state.countries[d.country]?.econ?.tech;
  if (fx) {
    if (fx.attack) f.atk = 1 + fx.attack;
    if (fx.defence) f.dfn = 1 + fx.defence;
    if (fx.naval) f.navalCut = fx.naval;
  }
  // Stage 6 step 3: a fuel shortage slows tanks, trucks and aircraft.
  const fuel = state.countries[d.country]?.econ?.res?.mil ?? 1;
  if (fuel < 1) {
    f.atk = (f.atk ?? 1) * fuel;
    f.dfn = (f.dfn ?? 1) * (0.5 + 0.5 * fuel);
  }
  return f;
}

/** Changes who holds a province (occupation or liberation), with the bookkeeping. */
export function setController(state: GameState, p: number, ctrl: string): void {
  const mil = state.military!;
  const prov = state.provinces[p];
  if (prov.controller === ctrl) return;
  prov.controller = ctrl;
  if (prov.econ) prov.econ.warZone = true;
  if (ctrl === prov.owner) delete mil.occupation[p];
  else mil.occupation[p] = { resistance: MIL.resistanceStart, since: state.day };
  mil.stats.captures++;
}

/** Who takes a province a division of country c enters: the owner if it is on c's side, else c. */
export function captor(state: GameState, c: string, p: number): string {
  const owner = state.provinces[p].owner;
  if (friendSet(state, c).has(owner)) return owner;
  // Allies take provinces for their side's war leader.
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended) continue;
    if (m.sideA.includes(c) && m.sideB.includes(owner)) return m.sideA[0];
    if (m.sideB.includes(c) && m.sideA.includes(owner)) return m.sideB[0];
  }
  return c;
}

export function isProtectedCapital(state: GameState, p: number): boolean {
  const owner = state.provinces[p].owner;
  return NUCLEAR.includes(owner) && capitalOf(state, owner) === p;
}

function addLoss(state: GameState, c: string, n: number): void {
  const cm = state.military!.countries[c];
  if (!cm) return;
  cm.lossesMonth += n;
  cm.lossesTotal += n;
  addWarLoss(state, c, n);
}

/** Retreat to a neighbouring province held by its side without enemies; destroyed if none. Returns false if destroyed. */
function retreat(state: GameState, d: Division, enemies: Set<string>, byProv: Map<number, Division[]>): boolean {
  const mil = state.military!;
  const friends = friendSet(state, d.country);
  let best = -1;
  let bestScore = -Infinity;
  for (const [q] of mil.map.nb[d.prov]) {
    if (!friends.has(state.provinces[q].controller)) continue;
    if ((byProv.get(q) ?? []).some((x) => enemies.has(x.country))) continue;
    const s = supplyAt(state, d.country, q) - q * 1e-9;
    if (s > bestScore) ((bestScore = s), (best = q));
  }
  d.path = [];
  d.prog = 0;
  d.dig = 0;
  d.fighting = 0;
  if (best < 0) {
    addLoss(state, d.country, d.str * UNITS[d.type].soldiers);
    d.str = 0;
    return false;
  }
  move(byProv, d, best);
  return true;
}

function move(byProv: Map<number, Division[]>, d: Division, to: number): void {
  const from = byProv.get(d.prov);
  if (from) {
    const i = from.indexOf(d);
    if (i >= 0) from.splice(i, 1);
  }
  d.prov = to;
  const list = byProv.get(to);
  if (list) list.push(d);
  else byProv.set(to, [d]);
}

function creditBattle(state: GameState, winner: string, loser: string, prov: number, why: string[] = []): void {
  // Rework 8: a full battle report (toasts, the War panel); not used by the simulation.
  reportBattle(state, prov, winner, loser, why);
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended) continue;
    if (m.sideA.includes(winner) && m.sideB.includes(loser)) m.battlesA++;
    else if (m.sideB.includes(winner) && m.sideA.includes(loser)) m.battlesB++;
    else continue;
    break;
  }
  state.military!.stats.battles++;
}

function convoySpeed(convoys: Map<string, number>, d: Division): number {
  return Math.min(UNITS[d.type].speed, convoys.get(`${d.country}|${d.prov}|${d.path[0]}`) ?? Infinity);
}

/** One day: movement, battles, captures, organisation recovery. */
export function combatDaily(state: GameState): void {
  const mil = state.military!;
  const enemyOf = enemyMap(state);
  const byProv = new Map<number, Division[]>();
  for (const d of mil.divisions) {
    const l = byProv.get(d.prov);
    if (l) l.push(d);
    else byProv.set(d.prov, [d]);
  }
  const hostileIn = (c: string, p: number) => {
    const en = enemyOf.get(c);
    return !!en && (byProv.get(p) ?? []).some((x) => en.has(x.country) && x.str > 0);
  };
  const inBattle = new Set<number>();
  // Landing convoys: slowest speed per (country, from, to) among divisions still at sea on that link.
  const convoys = new Map<string, number>();
  for (const d of mil.divisions) {
    if (d.path.length === 0) continue;
    const e = edge(mil.map, d.prov, d.path[0]);
    if (!e?.[2] || d.prog >= e[1]) continue;
    const k = `${d.country}|${d.prov}|${d.path[0]}`;
    convoys.set(k, Math.min(convoys.get(k) ?? Infinity, UNITS[d.type].speed));
  }

  // 1. Movement.
  for (const d of mil.divisions) {
    if (d.path.length === 0) continue;
    const next = d.path[0];
    const e = edge(mil.map, d.prov, next);
    const en = enemyOf.get(d.country) ?? new Set<string>();
    const ctrl = state.provinces[next]?.controller;
    const friends = friendSet(state, d.country);
    if (!e || !(friends.has(ctrl) || en.has(ctrl)) || (en.has(ctrl) && isProtectedCapital(state, next))) {
      d.path = [];
      d.prog = 0;
      continue;
    }
    // Stage 6: a sea crossing needs the enemy NOT to have naval supremacy on that route.
    if (e[2] && state.navair && seaBlocked(state, d.country, d.prov, next)) {
      if (en.has(ctrl)) logLandingBlocked(state, d.country, next);
      d.path = [];
      d.prog = 0;
      continue;
    }
    d.dig = 0;
    if (d.prog < e[1]) {
      // Sea: ships carry divisions fast between friendly ports; a landing on enemy-held coast is slow, unless our
      // navy rules the route (Stage 6 step 6, B10).
      const landing = !!e[2] && en.has(ctrl);
      const seaF = e[2] ? (landing ? (state.navair && landingSupport(state, d.country, d.prov, next) > 0 ? MIL.seaLandingSupportedSpeed : MIL.seaLandingSpeed) : MIL.seaTransportSpeed) : 1;
      // A landing force sails as one convoy at the pace of its slowest division, so it lands together
      // instead of one division at a time (B10).
      const speed = landing ? convoySpeed(convoys, d) : UNITS[d.type].speed;
      d.prog += speed * TERRAIN[mil.map.terrain[next]].speed * seaF;
      if (d.prog < e[1]) continue;
    }
    if (hostileIn(d.country, next)) continue; // waits at the border: battle below
    move(byProv, d, next);
    d.path.shift();
    d.prog = 0;
    if (en.has(state.provinces[next].controller)) setController(state, next, captor(state, d.country, next));
  }

  // 2. Battles: provinces with attackers at the border or inside.
  const sites = new Map<number, Division[]>();
  for (const d of mil.divisions) {
    const en = enemyOf.get(d.country);
    if (!en || d.str <= 0) continue;
    let site = -1;
    if (d.path.length > 0) {
      const e = edge(mil.map, d.prov, d.path[0]);
      if (e && d.prog >= e[1] && hostileIn(d.country, d.path[0])) site = d.path[0];
    }
    if (site < 0 && en.has(state.provinces[d.prov].controller)) site = d.prov; // inside an enemy-held province
    if (site < 0) continue;
    const l = sites.get(site);
    if (l) l.push(d);
    else sites.set(site, [d]);
  }
  const fought = new Set<number>();
  for (const p of [...sites.keys()].sort((a, b) => a - b)) {
    const attackers = sites.get(p)!.filter((d) => d.str > 0);
    if (attackers.length === 0) continue;
    const ctrl = state.provinces[p].controller;
    const ctrlFriends = friendSet(state, ctrl);
    const attEnemies = enemyOf.get(attackers[0].country) ?? new Set<string>();
    const defenders = (byProv.get(p) ?? []).filter((d) => d.str > 0 && ctrlFriends.has(d.country) && attEnemies.has(d.country));
    if (defenders.length === 0) {
      if (!isProtectedCapital(state, p)) {
        for (const d of attackers) {
          if (d.prov !== p) {
            move(byProv, d, p);
            d.path.shift();
            d.prog = 0;
          }
        }
        setController(state, p, captor(state, attackers[0].country, p));
      }
      continue;
    }
    const terrain = mil.map.terrain[p];
    // Forts serve the province's owner and its allies, not an occupier.
    const fort = friendSet(state, state.provinces[p].owner).has(defenders[0].country) ? (mil.forts[p] ?? 0) : 0;
    // Stage 6: air superiority over the province's country (both sides), naval support for landings.
    const attAir = state.navair ? airCombatMod(state, attackers[0].country, p) : 1;
    const defAir = state.navair ? airCombatMod(state, defenders[0].country, p) : 1;
    const attF = attackers.map((d) => {
      const e = d.prov === p ? undefined : edge(mil.map, d.prov, p);
      const f = fighterOf(state, d, (byProv.get(d.prov) ?? []).filter((x) => x.country === d.country).length, !!e?.[2]);
      if (attAir !== 1) f.atk = (f.atk ?? 1) * attAir;
      if (e?.[2] && state.navair) f.navalCut = Math.min(1, (f.navalCut ?? 0) + landingSupport(state, d.country, d.prov, p));
      return f;
    });
    const defF = defenders.map((d) => {
      const f = fighterOf(state, d, defenders.length);
      if (defAir !== 1) f.dfn = (f.dfn ?? 1) * defAir;
      return f;
    });
    const rng = seedRng(hashSeeds(state.seed, state.day, p, 41));
    const org0 = defenders.reduce((s, d) => s + d.org, 0);
    const { attLoss, defLoss } = battleDay(attF, defF, { terrain, fort }, rng);
    fought.add(p);
    attackers.forEach((d, i) => ((d.org = attF[i].org), (d.str = attF[i].str), (d.fighting += 1), inBattle.add(d.id)));
    defenders.forEach((d, i) => ((d.org = defF[i].org), (d.str = defF[i].str), (d.fighting += 1), inBattle.add(d.id)));
    // Losses split by strength share.
    const share = (list: Division[], loss: number) => {
      const tot = list.reduce((s, d) => s + d.str + 1e-9, 0);
      for (const d of list) addLoss(state, d.country, (loss * (d.str + 1e-9)) / tot);
    };
    share(attackers, attLoss);
    share(defenders, defLoss);
    noteFight(state, p, attackers, defenders, attLoss, defLoss, org0);
    const avg = (fs: Fighter[], k: 'sup') => fs.reduce((t, f) => t + f[k], 0) / Math.max(1, fs.length);
    const whyNow = () =>
      battleWhy({
        terrain,
        fort,
        dugIn: defF.filter((f) => f.dig >= MIL.digInDays).length * 2 > defF.length,
        home: !!defF[0]?.home,
        attSup: avg(attF, 'sup'),
        defSup: avg(defF, 'sup'),
        attAirShare: state.navair ? ((attAir - 1) / 0.25 + 1) / 2 : 0.5,
        naval: attF.some((f) => f.naval),
        divisions: [mil.fights?.[p]?.divs[0] ?? attackers.length, mil.fights?.[p]?.divs[1] ?? defenders.length],
      });

    const defBroken = defenders.filter((d) => d.org <= 0.5 || d.str <= 0.02);
    const attBroken = attackers.filter((d) => d.org <= 0.5 || d.str <= 0.02);
    for (const d of attBroken) {
      if (d.prov === p) retreat(state, d, enemyOf.get(d.country) ?? new Set(), byProv);
      else ((d.path = []), (d.prog = 0), (d.fighting = 0));
    }
    for (const d of defBroken) retreat(state, d, enemyOf.get(d.country) ?? new Set(), byProv);
    const defLeft = defenders.filter((d) => !defBroken.includes(d));
    const attLeft = attackers.filter((d) => !attBroken.includes(d));
    if (defLeft.length === 0 && attLeft.length > 0) {
      creditBattle(state, attLeft[0].country, defenders[0].country, p, whyNow());
      if (!isProtectedCapital(state, p)) {
        for (const d of attLeft) {
          if (d.prov !== p) {
            move(byProv, d, p);
            d.path.shift();
            d.prog = 0;
          }
        }
        setController(state, p, captor(state, attLeft[0].country, p));
      }
    } else if (attLeft.length === 0) creditBattle(state, defenders[0].country, attackers[0].country, p, whyNow());
  }
  pruneFights(state, fought);

  // Front attrition: divisions with enemy divisions next door (or in the same province) lose a little each day.
  for (const d of mil.divisions) {
    const en = enemyOf.get(d.country);
    if (!en || d.str <= 0) continue;
    if (!hostileIn(d.country, d.prov) && !mil.map.nb[d.prov].some(([q]) => hostileIn(d.country, q))) continue;
    const ds = Math.min(d.str, MIL.frontAttrition * d.str);
    d.str -= ds;
    addLoss(state, d.country, ds * UNITS[d.type].soldiers);
  }

  // 3. Remove destroyed divisions; recover organisation; dig in.
  mil.divisions = mil.divisions.filter((d) => d.str > 0.005);
  for (const d of mil.divisions) {
    if (inBattle.has(d.id)) continue;
    d.fighting = 0;
    if (d.path.length === 0) d.dig += 1;
    const cap = orgCap(state, d);
    if (d.org < cap) d.org = Math.min(cap, d.org + MIL.orgRecoveryPerDay * Math.max(MIL.supplyFloor, supplyAt(state, d.country, d.prov)));
  }
}
