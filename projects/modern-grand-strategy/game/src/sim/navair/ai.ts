// Stage 6 AI for fleets and air wings (weekly). Navy: in peace every fleet sails home; at war it defends home
// waters first, then covers landing routes, then blockades enemy coasts, but only where it can win (1.5× the
// enemy's power there); outmatched fleets stay in port. Air: in peace every wing guards home; at war part
// guards home when the enemy flies over it, the rest fight for air superiority over the main enemy, and
// switch to strikes once they have it.
import type { GameState } from '../state';
import { airShare, enemiesOf, fleetPower, friendsOf, homeZones, sailTo, travelDays, wingInRange, wingPower, zoneKm, zoneStatus } from './index';
import { NAV } from './rules';
import type { Fleet } from './types';

function isAi(state: GameState, c: string): boolean {
  return c !== state.player || !!state.countries[c]?.autopilot;
}

/** Zones of sea links between land our side holds and land the enemy holds (landing routes), with link counts. */
export function landingZones(state: GameState, c: string): Map<number, number> {
  const nav = state.navair!;
  const fr = friendsOf(state, c);
  const en = enemiesOf(state, c);
  const out = new Map<number, number>();
  if (en.size === 0) return out;
  for (const [k, z] of Object.entries(nav.linkZone)) {
    const bar = k.indexOf('|');
    const a = state.provinces[Number(k.slice(0, bar))].controller;
    const b = state.provinces[Number(k.slice(bar + 1))].controller;
    if ((fr.has(a) && en.has(b)) || (fr.has(b) && en.has(a))) out.set(z, (out.get(z) ?? 0) + 1);
  }
  return out;
}

export function navalAi(state: GameState): void {
  const nav = state.navair!;
  const byC = new Map<string, Fleet[]>();
  for (const f of nav.fleets) (byC.get(f.country) ?? byC.set(f.country, []).get(f.country)!).push(f);
  for (const c of [...byC.keys()].sort()) {
    if (!isAi(state, c)) continue;
    const fleets = byC.get(c)!;
    const en = enemiesOf(state, c);
    const homes = homeZones(state, c);
    if (en.size === 0) {
      for (const f of fleets) {
        f.port = false;
        if (f.days === 0 && f.zone !== f.home) sailTo(state, f, f.home);
      }
      continue;
    }
    const prio = new Map<number, number>();
    for (const z of homes) if (zoneStatus(state, c, z).E > 0) prio.set(z, 3);
    for (const z of landingZones(state, c).keys()) prio.set(z, Math.max(prio.get(z) ?? 0, 2));
    const total = fleets.reduce((s, f) => s + f.str, 0);
    for (const e of [...en].sort()) {
      for (const z of homeZones(state, e)) {
        if (prio.has(z)) continue;
        if (homes.length && Math.min(...homes.map((h) => zoneKm(state, h, z))) > 2500 && total < 30) continue;
        prio.set(z, 1);
      }
    }
    const zones = [...prio.entries()].sort((a, b) => b[1] - a[1] || zoneStatus(state, c, b[0]).E - zoneStatus(state, c, a[0]).E || a[0] - b[0]).map(([z]) => z);
    const free = fleets.filter((f) => f.org > 0.5).sort((a, b) => a.id - b.id);
    const assigned = new Map<number, number>();
    for (const z of zones) {
      const closed = !!nav.zones[z].closed;
      const cand = free.filter((f) => !assigned.has(f.id) && !!nav.zones[f.days > 0 ? f.to : f.zone].closed === closed && (!closed || f.zone === z));
      if (cand.length === 0) continue;
      const s = zoneStatus(state, c, z);
      // Our power already there from allies counts; our own fleets are re-assigned below.
      let own = 0;
      for (const f of fleets) if (f.days === 0 && !f.port && f.zone === z) own += fleetPower(state, f);
      const allies = Math.max(0, s.F - own);
      const need = s.E > 0 ? s.E * 1.5 - allies : (prio.get(z) ?? 0) >= 1 ? 1e-6 : 0;
      if (need <= 0) continue;
      const avail = cand.reduce((t, f) => t + fleetPower(state, f), 0);
      if (s.E > 0 && avail + allies < s.E) continue; // cannot win there: do not throw ships away
      cand.sort((a, b) => travelDays(state, a.zone, z) - travelDays(state, b.zone, z) || a.id - b.id);
      let have = 0;
      for (const f of cand) {
        if (have >= need) break;
        assigned.set(f.id, z);
        have += fleetPower(state, f);
      }
    }
    for (const f of fleets) {
      const z = assigned.get(f.id);
      if (z !== undefined) {
        f.port = false;
        if ((f.days > 0 ? f.to : f.zone) !== z) sailTo(state, f, z);
        continue;
      }
      if (f.days > 0) continue;
      const here = zoneStatus(state, c, f.zone);
      if (homes.includes(f.zone)) {
        // Outmatched at home: stay in port (a "fleet in being").
        f.port = here.E > NAV.portRatio * fleetPower(state, f);
      } else if (f.zone !== f.home) sailTo(state, f, f.home);
    }
  }
}

/** The enemy countries this country fights most (land contact first, then war leaders). */
function airTargets(state: GameState, c: string): string[] {
  const mil = state.military!;
  const en = enemiesOf(state, c);
  const fr = friendsOf(state, c);
  const contact = new Map<string, number>();
  for (const e of en) contact.set(e, 0);
  state.provinces.forEach((p, i) => {
    if (!en.has(p.owner)) return;
    if (fr.has(p.controller) || mil.map.nb[i].some(([q]) => fr.has(state.provinces[q].controller))) contact.set(p.owner, (contact.get(p.owner) ?? 0) + 1);
  });
  return [...contact.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([e]) => e);
}

export function airAi(state: GameState): void {
  const nav = state.navair!;
  const byC = new Map<string, typeof nav.wings>();
  for (const w of nav.wings) (byC.get(w.country) ?? byC.set(w.country, []).get(w.country)!).push(w);
  for (const c of [...byC.keys()].sort()) {
    if (!isAi(state, c)) continue;
    const wings = byC.get(c)!.slice().sort((a, b) => a.id - b.id);
    const en = enemiesOf(state, c);
    const set = (w: (typeof wings)[number], mission: typeof w.mission, target: string | null, zone: number) => {
      w.mission = mission;
      w.target = target;
      w.zone = zone;
    };
    if (en.size === 0) {
      for (const w of wings) if (w.mission !== 'defend') set(w, 'defend', null, -1);
      continue;
    }
    let threat = 0;
    for (const [k, v] of Object.entries(nav.ap[c] ?? {})) if (en.has(k)) threat += v;
    const own = wings.reduce((s, w) => s + wingPower(state, w), 0);
    // Outmatched over its own country: every wing guards home.
    const nDef = threat > 1.5 * own ? wings.length : threat > 0 ? Math.ceil(wings.length * 0.4) : wings.length >= 3 ? 1 : 0;
    const targets = airTargets(state, c);
    const landing = [...landingZones(state, c).entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([z]) => z);
    wings.forEach((w, k) => {
      if (k < nDef) return set(w, 'defend', null, -1);
      for (const t of targets) {
        if (!wingInRange(state, w, 'superiority', t, -1)) continue;
        return set(w, airShare(state, c, t) >= 0.65 ? 'strike' : 'superiority', t, -1);
      }
      for (const z of landing) if (wingInRange(state, w, 'naval', null, z)) return set(w, 'naval', null, z);
      set(w, 'defend', null, -1);
    });
  }
}
