// Stage 6 navy and air screens: fleet and air wing markers for the map, sea zone discs, the "Sea & air" map
// mode, the Navy and Air tabs of the Military panel and the province panel's sea/air lines. The UI only reads
// the state; every action is an order in the queue (applied at the start of the next game day).

import type { WorldData } from '../data/world';
import { navair, queueOrder, type AirMission, type AirWing, type Fleet, type GameState, type ZoneStatus } from '../sim';
import type { FleetLine, NavalMarker, ZoneMarker } from '../map/MapView';
import { project } from '../map/projection';
import { escapeHtml } from './format';
import { money } from './report';
import { AIR_NAMES, MISSION_WORDS, airLegendHtml, airRegionColours, regionStatus } from './airRegions';

const hexNum = (hex: string | undefined) => parseInt((hex ?? '#777777').replace('#', ''), 16);
const nameOf = (world: WorldData, id: string) => world.countryById.get(id)?.name ?? id;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const pts = (v: number) => (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2));

export const STATUS_COLOURS: Record<ZoneStatus, number> = { ours: 0x4fbf7a, free: 0x5fa8c8, contested: 0xe0b44a, enemy: 0xd2453a, none: 0x6b7886 };
export const STATUS_NAMES: Record<ZoneStatus, string> = { ours: 'Your supremacy', free: 'Your ships, no enemy', contested: 'Contested', enemy: 'Enemy supremacy', none: 'No warships' };
export const MISSIONS: { id: AirMission; name: string; hint: string }[] = [
  { id: 'defend', name: 'Defend home', hint: 'Guards the airspace of the country where it is based.' },
  { id: 'superiority', name: 'Air superiority', hint: 'Fights for control of an enemy country’s sky: your land units there fight better.' },
  { id: 'strike', name: 'Strike', hint: 'Bombs enemy divisions at the front and slows the enemy economy (best once you rule the sky).' },
  { id: 'naval', name: 'Naval patrol', hint: 'Adds half its power to your navy in a sea zone.' },
];

export const zoneXY = (state: GameState, z: number): [number, number] => {
  const zz = state.navair!.zones[z];
  return project(zz.lon, zz.lat);
};

/** Rework 7a: shapes of the real sea areas (map units), from public/data/sea-areas.json. */
let SHAPES: [number, number][][][] | null = null;
export function useSeaShapes(shapes: [number, number][][][] | undefined): void {
  SHAPES = shapes ?? null;
}

function inRing(x: number, y: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Sea zone under a point (right-click target for fleets): the smallest real sea area containing it, else the nearest centre. */
export function nearestZone(state: GameState, lon: number, lat: number): number {
  const zs = state.navair?.zones ?? [];
  if (SHAPES && SHAPES.length === zs.length) {
    const [x, y] = project(lon, lat);
    let hit = -1;
    SHAPES.forEach((rings, i) => {
      if (rings.some((r) => inRing(x, y, r)) && (hit < 0 || (zs[i].km2 ?? 0) < (zs[hit].km2 ?? 0))) hit = i;
    });
    if (hit >= 0) return hit;
  }
  let best = -1;
  let bd = Infinity;
  zs.forEach((z, i) => {
    const d = navair.kmBetween(lon, lat, z.lon, z.lat);
    if (d < bd) ((bd = d), (best = i));
  });
  return best;
}

function countriesAtWar(state: GameState): Set<string> {
  const s = new Set<string>();
  for (const w of state.wars) if (w.mil && !w.mil.ended) for (const c of [...w.mil.sideA, ...w.mil.sideB]) s.add(c);
  return s;
}

/** Fleet markers (one per zone and country) and air wing markers (one per base and country). */
export function navalMarkers(state: GameState, world: WorldData, player: string, selFleets: Set<number>, selWings: Set<number>): NavalMarker[] {
  const nav = state.navair;
  if (!nav) return [];
  const atWar = countriesAtWar(state);
  const out = new Map<string, NavalMarker>();
  for (const f of nav.fleets) {
    // Rework 7b: a sailing fleet is drawn between the area it is in and the next one on its path.
    const at = sailingXY(state, f);
    const key = at ? `f:${f.zone}:${f.country}:${f.id}` : `f:${f.zone}:${f.country}`;
    let m = out.get(key);
    if (!m) {
      const [x, y] = at ?? zoneXY(state, f.zone);
      const own = f.country === player;
      m = { key, kind: 'fleet', x, y, colour: hexNum(world.countryById.get(f.country)?.colour), count: 0, own, selected: false, always: own || atWar.has(f.country) };
      out.set(key, m);
    }
    m.count++;
    if (selFleets.has(f.id)) m.selected = true;
    if (f.days > 0) m.active = true;
  }
  for (const w of nav.wings) {
    const key = `a:${w.base}:${w.country}`;
    let m = out.get(key);
    if (!m) {
      const p = world.provinces[w.base];
      if (!p) continue;
      const own = w.country === player;
      m = { key, kind: 'air', x: p.lx, y: p.ly, colour: hexNum(world.countryById.get(w.country)?.colour), count: 0, own, selected: false, always: own || atWar.has(w.country) };
      out.set(key, m);
    }
    m.count++;
    if (selWings.has(w.id)) m.selected = true;
    if (w.mission !== 'defend') m.active = true;
  }
  return [...out.values()].sort((a, b) => Number(a.own) - Number(b.own));
}

const gateCache = new Map<number, [number, number]>();
/**
 * Rework 7b: the crossing point between two linked sea areas (map units): a point on their shared border (the
 * shared vertex nearest the middle of the border), or the closest pair of points. Routes are drawn through these,
 * not through the centres of big seas.
 */
export function seaGate(state: GameState, a: number, b: number): [number, number] {
  const key = a < b ? a * 4096 + b : b * 4096 + a;
  const hit = gateCache.get(key);
  if (hit) return hit;
  let out: [number, number];
  const A = SHAPES?.[a];
  const B = SHAPES?.[b];
  if (!A || !B || SHAPES!.length !== state.navair?.zones.length) {
    const [x0, y0] = zoneXY(state, a);
    const [x1, y1] = zoneXY(state, b);
    out = [(x0 + x1) / 2, (y0 + y1) / 2];
  } else {
    const k = (p: [number, number]) => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)}`;
    const inB = new Set(B.flat().map(k));
    const shared = A.flat().filter((p) => inB.has(k(p)));
    if (shared.length) {
      const mx = shared.reduce((s, p) => s + p[0], 0) / shared.length;
      const my = shared.reduce((s, p) => s + p[1], 0) / shared.length;
      out = shared.reduce((best, p) => (Math.hypot(p[0] - mx, p[1] - my) < Math.hypot(best[0] - mx, best[1] - my) ? p : best), shared[0]);
    } else {
      let bd = Infinity;
      out = [0, 0];
      for (const p of A.flat())
        for (const q of B.flat()) {
          const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
          if (d < bd) ((bd = d), (out = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]));
        }
    }
  }
  gateCache.set(key, out);
  return out;
}

/** Rework 7b: points of a route through a list of sea areas (start point, the crossings, the last area's centre). */
export function routePoints(state: GameState, stops: number[], start?: [number, number]): [number, number][] {
  const pts: [number, number][] = [start ?? zoneXY(state, stops[0])];
  for (let k = 1; k < stops.length; k++) pts.push(seaGate(state, stops[k - 1], stops[k]));
  if (stops.length > 1) pts.push(zoneXY(state, stops[stops.length - 1]));
  return pts;
}

/** Rework 7b: where a sailing fleet is now (between where it entered its area and the crossing to the next), or null. */
export function sailingXY(state: GameState, f: Fleet): [number, number] | null {
  if (f.days <= 0 || !f.path?.length) return null;
  const [nz, nd] = f.path[0];
  const d0 = f.d0 ?? f.days;
  const t = d0 > nd ? Math.min(1, Math.max(0, (d0 - f.days) / (d0 - nd))) : 0;
  const [x0, y0] = f.pz !== undefined && f.pz !== f.zone ? seaGate(state, f.pz, f.zone) : zoneXY(state, f.zone);
  const [x1, y1] = nz === f.to && f.path.length === 1 ? zoneXY(state, nz) : seaGate(state, f.zone, nz);
  if (Math.abs(x1 - x0) > 180) return [x0, y0];
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
}

/** Zone discs coloured by the player's naval situation (rework 7b: straits say who holds them or who closed them). */
export function zoneMarkers(state: GameState, world: WorldData, player: string, selected = -1): ZoneMarker[] {
  const nav = state.navair;
  if (!nav) return [];
  return nav.zones.map((z, i) => {
    const [x, y] = zoneXY(state, i);
    const poly = SHAPES && SHAPES.length === nav.zones.length ? SHAPES[i] : undefined;
    const narrows = z.kind === 'strait' || z.kind === 'canal';
    const by = nav.closed?.[i];
    const shut = by !== undefined;
    const sub = narrows ? (shut ? `Closed by ${nameOf(world, by!)}` : coastText(state, world, i, 2)) : undefined;
    return { x, y, colour: STATUS_COLOURS[navair.zoneStatus(state, player, i).status], name: z.name, poly, strait: narrows, shut, km2: z.km2, sub, i, selected: i === selected, ocean: z.kind === 'ocean' };
  });
}

/**
 * Routes of the player's sailing fleets (selected ones, or all when none is selected) along the sea areas, with
 * the arrival time; rework 7b: also fleets ordered today (they sail from tomorrow), drawn in gold.
 */
export function fleetRoutes(state: GameState, player: string, sel: Set<number>): FleetLine[] {
  const nav = state.navair;
  if (!nav) return [];
  const out: FleetLine[] = [];
  const pending = new Map<number, number>();
  for (const o of state.orders) if (o.kind === 'move_fleet' && o.country === player) pending.set(o.fleet, o.zone);
  const seen = new Set<string>();
  for (const f of nav.fleets) {
    if (f.country !== player || (sel.size && !sel.has(f.id))) continue;
    const to = pending.get(f.id);
    let stops: number[];
    let days: number;
    let pend = false;
    let start: [number, number];
    if (to !== undefined && to !== f.zone) {
      const p = navair.hasGraph(nav) ? navair.seaPath(nav, f.zone, to) : null;
      stops = p ? p.path : [f.zone, to];
      days = navair.travelDays(state, f.zone, to);
      pend = true;
      start = sailingXY(state, f) ?? zoneXY(state, f.zone);
    } else if (f.days > 0) {
      stops = [f.zone, ...(f.path ?? []).map(([z]) => z)];
      if (stops[stops.length - 1] !== f.to) stops.push(f.to);
      days = f.days;
      start = sailingXY(state, f) ?? zoneXY(state, f.zone);
    } else continue;
    if (!Number.isFinite(days)) continue;
    const key = `${stops.join(',')}|${days}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // From the fleet's place: the crossing into the next area, and so on, to the centre of the destination.
    const pts = routePoints(state, stops, start);
    const dest = nav.zones[stops[stops.length - 1]]?.name ?? '';
    out.push({ pts, label: `${dest} · ${days} day${days === 1 ? '' : 's'}${pend ? ' (from tomorrow)' : ''}`, pending: pend });
  }
  return out;
}

/** "Sea & air" map mode: coasts by the naval situation of their zone, land by the player's side's air share. */
export function navalColours(state: GameState, player: string): (number | null)[] {
  const nav = state.navair;
  const n = state.provinces.length;
  const out: (number | null)[] = new Array(n).fill(0x2c3540);
  if (!nav) return out;
  // Rework 7c: land shows the air situation per air region (the seas carry the naval colours).
  if (nav.provRegion) return airRegionColours(state, player);
  const fr = navair.friendsOf(state, player);
  const en = navair.enemiesOf(state, player);
  const mix = (a: number, b: number, t: number) => {
    const c = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
    return c(16) | c(8) | c(0);
  };
  const shareCache = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const p = state.provinces[i];
    const z = nav.provZone[i];
    if (z !== undefined) {
      const st = navair.zoneStatus(state, player, z).status;
      if (st !== 'none' && (fr.has(p.owner) || en.has(p.owner) || st !== 'free')) {
        out[i] = mix(STATUS_COLOURS[st], 0x1b2430, 0.25);
        continue;
      }
    }
    if (fr.has(p.owner) || en.has(p.owner)) {
      let s = shareCache.get(p.owner);
      if (s === undefined) shareCache.set(p.owner, (s = navair.airShare(state, player, p.owner)));
      out[i] = s >= 0.5 ? mix(0x56606b, 0x4fbf7a, (s - 0.5) * 2) : mix(0x56606b, 0xd2453a, (0.5 - s) * 2);
    }
  }
  return out;
}

export function navalLegendHtml(state?: GameState): string {
  if (state?.navair?.provRegion) return airLegendHtml();
  const k = (c: number, t: string) => `<span class="lg-key"><i style="background:#${c.toString(16).padStart(6, '0')}"></i>${t}</span>`;
  return `<span class="lg-name">Sea &amp; air</span>${k(STATUS_COLOURS.ours, 'Your supremacy')}${k(STATUS_COLOURS.contested, 'Contested')}${k(STATUS_COLOURS.enemy, 'Enemy')}${k(STATUS_COLOURS.free, 'Free')}<span class="lg-key"><i style="background:#9fe0f2;transform:rotate(45deg) scale(.8)"></i>Strait</span><span class="lg-key"><i style="background:#d2453a;border-radius:50%"></i>Closed</span><span class="lg-key muted">click a sea for details</span>`;
}

/** Province panel: its sea zone and the air situation over its country. */
export function provinceNavalHtml(state: GameState, world: WorldData, player: string, p: number): string {
  const nav = state.navair;
  if (!nav) return '';
  const rows: string[] = [];
  const z = nav.provZone[p];
  if (z !== undefined) {
    const s = navair.zoneStatus(state, player, z);
    rows.push(`<div class="mil-row"><b>Sea:</b> ${escapeHtml(nav.zones[z].name)} · <span class="nv-st nv-${s.status}">${STATUS_NAMES[s.status]}</span>${s.E > 0 ? ` <span class="muted">(your side ${pct(s.share)})</span>` : ''}</div>`);
  }
  const owner = state.provinces[p]?.owner;
  if (nav.provRegion) {
    // Rework 7c: the air region of the province.
    const r = navair.regionOf(state, p);
    const st = regionStatus(state, player, r);
    const war = navair.enemiesOf(state, player).size > 0;
    rows.push(
      `<div class="mil-row"><b>Air region:</b> <button class="link-btn" data-air-region="${r}">${escapeHtml(nav.regions![r]?.name ?? '')}</button> · <span class="nv-st ar-${st.status}">${AIR_NAMES[st.status]}</span>${war && st.status !== 'none' ? ` <span class="muted">(your side ${pct(st.share)}, land combat ${signedPct(navair.airCombatMod(state, player, p) - 1)})</span>` : ''}</div>`,
    );
  } else if (owner && (navair.enemiesOf(state, player).has(owner) || navair.friendsOf(state, player).has(owner)) && navair.enemiesOf(state, player).size) {
    rows.push(`<div class="mil-row"><b>Air over ${escapeHtml(nameOf(world, owner))}:</b> your side ${pct(navair.airShare(state, player, owner))} <span class="muted">(land combat ${signedPct(navair.airCombatMod(state, player, p) - 1)})</span></div>`);
  }
  const wings = nav.wings.filter((w) => w.base === p);
  if (wings.length) rows.push(`<div class="mil-row"><b>Air base:</b> ${wings.map((w) => `${escapeHtml(nameOf(world, w.country))} ${escapeHtml(w.name)}`).join(', ')}</div>`);
  return rows.join('');
}

function signedPct(v: number): string {
  const r = Math.round(v * 100);
  return `${r >= 0 ? '+' : '−'}${Math.abs(r)}%`;
}

// ---------------------------------------------------------------- Military panel: Navy and Air tabs

export interface NavAirHooks {
  selFleets: () => Set<number>;
  selWings: () => Set<number>;
  selectFleets: (ids: number[]) => void;
  selectWings: (ids: number[]) => void;
  focusZone: (z: number) => void;
  focus: (p: number) => void;
  openBudget: () => void;
  toast: (text: string, bad?: boolean) => void;
  refresh: () => void;
  /** Rework 7c: open an air region (Sea & air mode, region panel). */
  openRegion?: (r: number) => void;
}

/** Fleet status in words. */
export function fleetStatus(state: GameState, f: Fleet): string {
  const zn = (z: number) => state.navair!.zones[z]?.name ?? '';
  if (f.days > 0) return `Sailing to ${zn(f.to)} (${f.days} day${f.days === 1 ? '' : 's'})`;
  if (f.fighting > 0) return `In battle (${zn(f.zone)})`;
  if (f.port) return `In port (${zn(f.zone)})`;
  return `At sea (${zn(f.zone)})`;
}

export function navyTabHtml(state: GameState, _world: WorldData, c: string, sel: Set<number>, buildZone: number): string {
  const nav = state.navair;
  if (!nav) return '<div class="muted">The navy is not enabled in this game.</div>';
  const econ = state.countries[c].econ!;
  const cn = nav.countries[c];
  const fleets = nav.fleets.filter((f) => f.country === c);
  const total = fleets.reduce((s, f) => s + f.str, 0);
  const homes = navair.homeZones(state, c);
  const tot = (label: string, v: string, sub = '') => `<div class="tot"><div class="stat-label">${escapeHtml(label)}</div><div class="tot-v">${escapeHtml(v)}</div>${sub ? `<div class="stat-sub">${escapeHtml(sub)}</div>` : ''}</div>`;
  const avgEq = fleets.length ? fleets.reduce((s, f) => s + f.eq * f.str, 0) / Math.max(1e-9, total) : 0;
  // Seas that matter: home zones, zones with your fleets, landing routes.
  const zones = new Set<number>([...homes, ...fleets.map((f) => f.zone), ...navair.landingZones(state, c).keys()]);
  const rank = (z: number) => (homes.includes(z) ? homes.indexOf(z) : 999);
  const zoneRows = [...zones]
    .map((z) => ({ z, s: navair.zoneStatus(state, c, z) }))
    // Rework 7a (many real seas per coast): enemy seas first, then seas with your ships, then by coastal economy.
    .sort((a, b) => (b.s.E > 0 ? 1 : 0) - (a.s.E > 0 ? 1 : 0) || (b.s.F > 0 ? 1 : 0) - (a.s.F > 0 ? 1 : 0) || rank(a.z) - rank(b.z) || a.z - b.z)
    .slice(0, 8)
    .map(
      ({ z, s }) =>
        `<button class="nv-zone" data-zone="${z}" title="Show ${escapeHtml(nav.zones[z].name)}"><span>${escapeHtml(nav.zones[z].name)}</span><span class="nv-st nv-${s.status}">${STATUS_NAMES[s.status]}</span><span class="muted">${pts(s.F)} vs ${pts(s.E)}</span></button>`,
    )
    .join('');
  const q = navair.buildQuote(state, c, 'fleet');
  const building = nav.builds.filter((b) => b.country === c && b.kind === 'fleet' && !b.done);
  const queued = state.orders.filter((o) => o.kind === 'build_fleet' && o.country === c).length;
  return `
    <div class="totals totals-3">
      ${tot('Fleets', String(fleets.length), `${pts(total)} ship points`)}
      ${tot('Readiness', pct(avgEq), `funded ${pct(Math.min(9.99, cn?.navyFunding ?? 0))}`)}
      ${tot('Quality', `×${(cn?.navyQ ?? 1).toFixed(2)}`, 'from techs')}
    </div>
    <div class="mil-budget"><span>Navy budget: <b>${(econ.lines.def_navy?.share ?? 0).toFixed(2)}% of GDP</b>. More money slowly builds more ships; less money retires them.</span>
      <button class="btn btn-small" data-open-budget>Open budget</button></div>
    ${cn && cn.blockade > 0.01 ? `<div class="nv-warn">Blockade: ${pct(cn.blockade)} of your coastal economy is cut off by enemy ships.</div>` : ''}
    <div class="sp-sec">Fleets (${fleets.length}) <button class="link-btn" data-sel-all-fleets>Select all</button></div>
    <div class="panel-sub">Select a fleet, then right-click the sea to sail there. Landings and sea supply need you NOT to face enemy naval supremacy on the route.</div>
    <div class="div-list nv-list">
      <div class="div-row nv-row div-head"><span>Fleet</span><span>Where</span><span title="Strength (ship points)">Str</span><span title="Readiness">Ready</span><span></span></div>
      ${fleets
        .map(
          (f) => `<div class="div-row nv-row${sel.has(f.id) ? ' on' : ''}" data-fleet="${f.id}" title="${escapeHtml(fleetStatus(state, f))}">
            <span>${escapeHtml(f.name)}</span><span>${escapeHtml(f.days > 0 ? `to ${nav.zones[f.to].name}` : nav.zones[f.zone].name)}${f.fighting ? ' <i class="fight">battle</i>' : f.port ? ' <i>port</i>' : f.days > 0 ? ` <i>${f.days}d</i>` : ''}</span>
            <span>${pts(f.str)}</span><span>${pct(f.eq)}</span>
            <span>${homes.includes(f.zone) && f.days === 0 ? `<button class="link-btn" data-port="${f.id}" data-on="${f.port ? 0 : 1}" title="${f.port ? 'Put to sea: fight and count for supremacy' : 'Stay in port: safe, but does not count for supremacy'}">${f.port ? 'Sail' : 'Port'}</button>` : ''}</span></div>`,
        )
        .join('') || '<div class="muted nv-empty">No fleets.</div>'}
    </div>
    <div class="sp-sec">Seas</div>
    <div class="nv-zones">${zoneRows || '<div class="muted">You have no coast.</div>'}</div>
    ${
      homes.length && q
        ? `<div class="sp-sec">Commission a fleet</div>
      <div class="rec-form"><label>Sea <select data-build-zone>${homes.map((z) => `<option value="${z}" ${z === buildZone ? 'selected' : ''}>${escapeHtml(nav.zones[z].name)}</option>`).join('')}</select></label>
      <div class="rec-cost">${pts(q.str)} ship points · ${escapeHtml(money(q.cost))} from Procurement over ${q.months} months</div></div>
      <button class="btn btn-primary btn-small" data-build-fleet>Commission</button>${queued ? ` <span class="pending">${queued} queued</span>` : ''}
      ${building.length ? `<div class="mil-train">${building.map((b) => `<div>New fleet in ${escapeHtml(nav.zones[b.where].name)}: ready in ${Math.max(1, Math.ceil(b.daysLeft / 30))} months</div>`).join('')}</div>` : ''}`
        : ''
    }`;
}

export function airTabHtml(state: GameState, world: WorldData, c: string, sel: Set<number>, buildBase: number): string {
  const nav = state.navair;
  if (!nav) return '<div class="muted">The air force is not enabled in this game.</div>';
  const econ = state.countries[c].econ!;
  const cn = nav.countries[c];
  const wings = nav.wings.filter((w) => w.country === c);
  const total = wings.reduce((s, w) => s + w.str, 0);
  const en = [...navair.enemiesOf(state, c)].sort();
  const pn = (p: number) => state.provinces[p]?.econ?.name ?? world.provinces[p]?.name ?? `#${p}`;
  const tot = (label: string, v: string, sub = '') => `<div class="tot"><div class="stat-label">${escapeHtml(label)}</div><div class="tot-v">${escapeHtml(v)}</div>${sub ? `<div class="stat-sub">${escapeHtml(sub)}</div>` : ''}</div>`;
  const avgEq = wings.length ? wings.reduce((s, w) => s + w.eq * w.str, 0) / Math.max(1e-9, total) : 0;
  const homes = navair.homeZones(state, c);
  const zoneOpts = (w: { zone: number }) => {
    const zs = [...new Set([...homes, ...navair.landingZones(state, c).keys(), ...(w.zone >= 0 ? [w.zone] : [])])];
    return zs.map((z) => `<option value="z${z}" ${z === w.zone ? 'selected' : ''}>${escapeHtml(nav.zones[z].name)}</option>`).join('');
  };
  const skies = [c, ...en].map((x) => {
    const s = navair.airShare(state, c, x);
    return `<div class="nv-zone nv-sky"><span>Over ${escapeHtml(nameOf(world, x))}</span><span class="nv-st nv-${s >= 0.6 ? 'ours' : s <= 0.4 ? 'enemy' : 'contested'}">your side ${pct(s)}</span></div>`;
  });
  const q = navair.buildQuote(state, c, 'wing');
  const held = (econ.provinces ?? []).filter((i) => state.provinces[i].controller === c);
  const building = nav.builds.filter((b) => b.country === c && b.kind === 'wing' && !b.done);
  const queued = state.orders.filter((o) => o.kind === 'build_wing' && o.country === c).length;
  return `
    <div class="totals totals-3">
      ${tot('Air wings', String(wings.length), `${pts(total)} aircraft points`)}
      ${tot('Readiness', pct(avgEq), `funded ${pct(Math.min(9.99, cn?.airFunding ?? 0))}`)}
      ${tot('Range', `${Math.round(cn?.range ?? 0).toLocaleString('en-US')} km`, `quality ×${(cn?.airQ ?? 1).toFixed(2)}`)}
    </div>
    <div class="mil-budget"><span>Air force budget: <b>${(econ.lines.def_air?.share ?? 0).toFixed(2)}% of GDP</b>. Air defence stops ${pct(cn?.adCut ?? 0)} of enemy air power${(cn?.ad ?? 0) > 0 ? ` (+${pts(cn!.ad)} points of ground defence)` : ''}.</span>
      <button class="btn btn-small" data-open-budget>Open budget</button></div>
    <div class="sp-sec">Air wings (${wings.length})${nav.provRegion ? ' by region' : ''}</div>
    <div class="panel-sub">${nav.provRegion ? 'Each wing works over one air region. Air superiority there gives your land units in that region up to +25% (and the enemy −25%); ground support bombs enemy divisions there. Click a region name to see it on the map, or right-click with a wing selected: your land = move base, enemy land = air superiority over its region.' : 'Air superiority over a country gives your land units there up to +15% (and the enemy −15%). Right-click with a wing selected: your land = move base, enemy land = air superiority, sea = naval patrol.'}</div>
    <div class="nv-wings">
      ${wingGroups(state, c, wings)
        .map(
          (g) => `${g.head}${g.wings
            .map(
              (w) => `<div class="nv-wing${sel.has(w.id) ? ' on' : ''}" data-wing="${w.id}">
          <div class="nv-wing-top"><button class="link-btn nv-wname" data-sel-wing="${w.id}">${escapeHtml(w.name)}</button><span class="muted">${escapeHtml(pn(w.base))} · ${pts(w.str)} pts · ready ${pct(w.eq)}${w.fighting ? ' · <i class="fight">fighting</i>' : ''}</span></div>
          <div class="nv-wing-ctl">
            <select data-mission="${w.id}" title="${escapeHtml(MISSIONS.find((m) => m.id === w.mission)!.hint)}">${MISSIONS.map((m) => `<option value="${m.id}" ${m.id === w.mission ? 'selected' : ''} ${(m.id === 'superiority' || m.id === 'strike') && !en.length ? 'disabled' : ''}>${nav.provRegion ? MISSION_WORDS[m.id] : m.name}</option>`).join('')}</select>
            ${
              w.mission === 'naval'
                ? `<select data-target="${w.id}">${zoneOpts(w)}</select>`
                : nav.provRegion
                  ? `<select data-region="${w.id}" title="Air region">${regionOptions(state, world, w)}</select>`
                  : w.mission === 'superiority' || w.mission === 'strike'
                    ? `<select data-target="${w.id}">${en.map((x) => `<option value="${x}" ${x === w.target ? 'selected' : ''}>${escapeHtml(nameOf(world, x))}</option>`).join('')}</select>`
                    : `<span class="muted">over ${escapeHtml(nameOf(world, state.provinces[w.base]?.owner ?? c))}</span>`
            }
          </div></div>`,
            )
            .join('')}`,
        )
        .join('') || '<div class="muted">No air wings.</div>'}
    </div>
    ${en.length ? `<div class="sp-sec">Skies</div><div class="nv-zones">${skies.join('')}</div>` : ''}
    ${
      q && held.length
        ? `<div class="sp-sec">Build an air wing</div>
      <div class="rec-form"><label>Base <select data-build-base>${held
        .slice()
        .sort((a, b) => pn(a).localeCompare(pn(b)))
        .map((p) => `<option value="${p}" ${p === buildBase ? 'selected' : ''}>${escapeHtml(pn(p))}</option>`)
        .join('')}</select></label>
      <div class="rec-cost">${pts(q.str)} aircraft points · ${escapeHtml(money(q.cost))} from Procurement over ${q.months} months</div></div>
      <button class="btn btn-primary btn-small" data-build-wing>Build</button>${queued ? ` <span class="pending">${queued} queued</span>` : ''}
      ${building.length ? `<div class="mil-train">${building.map((b) => `<div>New wing at ${escapeHtml(pn(b.where))}: ready in ${Math.max(1, Math.ceil(b.daysLeft / 30))} months</div>`).join('')}</div>` : ''}`
        : ''
    }`;
}

/** Rework 7c: the player's wings grouped by the air region they work over (fronts first), with a header line. */
function wingGroups(state: GameState, c: string, wings: AirWing[]): { head: string; wings: AirWing[] }[] {
  const nav = state.navair!;
  if (!nav.provRegion) return wings.length ? [{ head: '', wings }] : [];
  const by = new Map<number, AirWing[]>();
  for (const w of wings) {
    const r = w.mission === 'naval' ? -1 - Math.max(0, w.zone) : navair.wingRegionNow(state, w);
    (by.get(r) ?? by.set(r, []).get(r)!).push(w);
  }
  const front = navair.frontScore(state, c);
  return [...by.entries()]
    .sort((a, b) => (front.get(b[0]) ?? -1) - (front.get(a[0]) ?? -1) || b[1].length - a[1].length || a[0] - b[0])
    .map(([r, ws]) => {
      if (r < 0) return { head: `<div class="ar-group"><span>At sea: ${escapeHtml(nav.zones[-1 - r]?.name ?? '')}</span></div>`, wings: ws };
      const st = regionStatus(state, c, r);
      return {
        head: `<div class="ar-group"><button class="link-btn" data-air-region="${r}">${escapeHtml(nav.regions![r].name)}</button><span class="nv-st ar-${st.status}">${AIR_NAMES[st.status]}${st.status === 'none' || st.status === 'guarded' ? '' : ` · ${pct(st.share)}`}</span></div>`,
        wings: ws,
      };
    });
}

/** Rework 7c: air regions a wing can be sent to for its mission (current first; fronts, then nearest). */
function regionOptions(state: GameState, world: WorldData, w: AirWing): string {
  const nav = state.navair!;
  const cur = navair.wingRegionNow(state, w);
  const mission = w.mission === 'naval' ? 'defend' : w.mission;
  const front = navair.frontScore(state, w.country);
  let cand: number[];
  if (mission === 'defend') cand = [...navair.friendsOf(state, w.country)].flatMap((x) => navair.regionsOf(state, x));
  else cand = [...new Set([...front.keys(), ...[...navair.enemiesOf(state, w.country)].flatMap((x) => navair.regionsOf(state, x))])];
  cand = cand
    .filter((r) => r === cur || (!navair.regionMissionBlock(state, w.country, mission, r) && navair.regionInRange(state, w, r)))
    .sort((a, b) => Number(b === cur) - Number(a === cur) || (front.get(b) ?? 0) - (front.get(a) ?? 0) || navair.kmToRegion(state, w.base, a) - navair.kmToRegion(state, w.base, b) || a - b)
    .slice(0, 16);
  return cand
    .map((r) => {
      const o = navair.regionOwner(state, r);
      const st = regionStatus(state, w.country, r);
      const tag = o === w.country ? '' : ` (${world.countryById.get(o)?.shortName ?? o})`;
      return `<option value="${r}" ${r === cur ? 'selected' : ''}>${escapeHtml(nav.regions![r].name + tag)}${front.has(r) ? ' · front' : ''}${st.status !== 'none' && navair.enemiesOf(state, w.country).size ? ` · ${pct(st.share)}` : ''}</option>`;
    })
    .join('');
}

/** Queues an air mission (checked first, so the player sees the reason at once). */
export function orderMission(state: GameState, c: string, wing: number, mission: AirMission, target: string | null, zone: number, region = -1): string | null {
  const nav = state.navair;
  const w = nav?.wings.find((x) => x.id === wing && x.country === c);
  if (!nav || !w) return 'No such air wing';
  if (region >= 0 && nav.provRegion && mission !== 'naval') {
    // Rework 7c: a mission over one air region.
    const why = navair.regionMissionBlock(state, c, mission, region);
    if (why) return why;
    if (!navair.regionInRange(state, w, region))
      return `Out of range: ${nav.regions![region].name} is ${Math.round(navair.kmToRegion(state, w.base, region)).toLocaleString('en-US')} km from ${w.name}'s base (range ${Math.round(navair.wingRange(state, w)).toLocaleString('en-US')} km). Move it closer (right-click your own land).`;
    state.orders = state.orders.filter((o) => !(o.kind === 'air_mission' && o.wing === wing));
    queueOrder(state, { kind: 'air_mission', country: c, wing, mission, target: mission === 'defend' ? null : navair.regionOwner(state, region), zone: -1, region });
    return null;
  }
  if (mission === 'superiority' || mission === 'strike') {
    if (!target || !navair.enemiesOf(state, c).has(target)) return 'Air superiority and strikes only over a country you are at war with';
    if (!navair.wingInRange(state, w, mission, target, -1)) return `Out of range: ${w.name} flies ${Math.round(nav.countries[c]?.range ?? 0).toLocaleString('en-US')} km from its base. Move it closer (right-click your own land).`;
  }
  if (mission === 'naval' && (zone < 0 || !navair.wingInRange(state, w, 'naval', null, zone))) return `Out of range: ${nav.zones[zone]?.name ?? 'that sea'} is too far from ${w.name}'s base`;
  state.orders = state.orders.filter((o) => !(o.kind === 'air_mission' && o.wing === wing));
  queueOrder(state, { kind: 'air_mission', country: c, wing, mission, target, zone });
  return null;
}

/** Queues fleet moves to a zone. */
export function orderFleets(state: GameState, c: string, ids: number[], zone: number): { text: string; bad: boolean } {
  const nav = state.navair;
  if (!nav || zone < 0) return { text: 'No sea there', bad: true };
  const z = nav.zones[zone];
  let ok = 0;
  let days = 0;
  let why = '';
  for (const id of ids) {
    const f = nav.fleets.find((x) => x.id === id && x.country === c);
    if (!f) continue;
    const from = f.days > 0 ? f.to : f.zone;
    if (!!z.closed !== !!nav.zones[from].closed || (z.closed && from !== zone)) {
      why = `${z.closed ? z.name : nav.zones[from].name} is a closed sea: fleets cannot sail in or out`;
      continue;
    }
    state.orders = state.orders.filter((o) => !(o.kind === 'move_fleet' && o.fleet === id));
    queueOrder(state, { kind: 'move_fleet', country: c, fleet: id, zone });
    days = Math.max(days, navair.travelDays(state, f.zone, zone));
    ok++;
  }
  if (!ok) return { text: why || 'No fleet selected', bad: true };
  return { text: `${ok} fleet${ok === 1 ? '' : 's'} sailing to ${z.name}${days ? ` (about ${days} day${days === 1 ? '' : 's'})` : ''}`, bad: false };
}

// ---------------------------------------------------------------- Rework 7b: sea area / strait panel

const RES_NAMES = ['Oil', 'Gas', 'Coal', 'Iron ore', 'Minerals', 'Food', 'Chips'];
const KIND_NAMES: Record<string, string> = { sea: 'Sea', ocean: 'Ocean part', strait: 'Strait', canal: 'Canal' };

/** Countries holding the coast of a sea area, most coastal provinces first. */
export function coastHolders(state: GameState, z: number): [string, number][] {
  const m = new Map<string, number>();
  for (const p of state.navair?.zones[z]?.coast ?? []) {
    const c = state.provinces[p]?.controller;
    if (c) m.set(c, (m.get(c) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Short "who holds the coasts" text for map labels. */
export function coastText(state: GameState, world: WorldData, z: number, max = 3): string {
  const h = coastHolders(state, z);
  return h.slice(0, max).map(([c]) => nameOf(world, c)).join(', ') + (h.length > max ? ` +${h.length - max}` : '');
}

const bnShort = (v: number) => (v >= 1e12 ? `$${(v / 1e12).toFixed(1)} tn` : v >= 1e9 ? `$${(v / 1e9).toFixed(v >= 1e10 ? 0 : 1)} bn` : `$${Math.round(v / 1e6)} m`);

/** The panel for a clicked sea area or strait (shown in the info panel). */
export function seaPanelHtml(state: GameState, world: WorldData, player: string, z: number): string {
  const nav = state.navair!;
  const zone = nav.zones[z];
  const narrows = zone.kind === 'strait' || zone.kind === 'canal';
  const st = navair.zoneStatus(state, player, z);
  const closer = nav.closed?.[z];
  const stat = (label: string, v: string, sub = '') => `<div class="stat"><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${v}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ''}</div>`;
  // Fleets here (anchored) and passing through, by country.
  const here = new Map<string, { n: number; pts: number; sailing: number; port: number }>();
  for (const f of nav.fleets) {
    if (f.zone !== z || f.str <= 0) continue;
    const e = here.get(f.country) ?? here.set(f.country, { n: 0, pts: 0, sailing: 0, port: 0 }).get(f.country)!;
    e.n++;
    e.pts += f.str;
    if (f.days > 0) e.sailing++;
    if (f.port) e.port++;
  }
  const power = nav.zp[z] ?? {};
  const en = navair.enemiesOf(state, player);
  const fr = navair.friendsOf(state, player);
  const fleetRows = [...here.entries()]
    .sort((a, b) => Number(b[0] === player) - Number(a[0] === player) || b[1].pts - a[1].pts)
    .map(([c, e]) => {
      const rel = c === player ? '<span class="good">yours</span>' : en.has(c) ? '<span class="bad">enemy</span>' : fr.has(c) ? '<span class="good">ally</span>' : '<span class="muted">neutral</span>';
      const extra = [e.sailing ? `${e.sailing} passing` : '', e.port ? `${e.port} in port` : ''].filter(Boolean).join(', ');
      return `<div class="sea-row"><span>${escapeHtml(nameOf(world, c))} ${rel}</span><span>${e.n} fleet${e.n === 1 ? '' : 's'} · ${pts(e.pts)} pts${extra ? ` <span class="muted">(${extra})</span>` : ''}</span><span class="muted">power ${pts(power[c] ?? 0)}</span></div>`;
    })
    .join('');
  const holders = coastHolders(state, z);
  const coastNames = zone.coast
    .slice()
    .sort((a, b) => (state.provinces[b]?.econ?.gdp ?? 0) - (state.provinces[a]?.econ?.gdp ?? 0))
    .slice(0, 6)
    .map((p) => state.provinces[p]?.econ?.name ?? world.provinces[p]?.name ?? '')
    .filter(Boolean);
  const links = (zone.links ?? [])
    .slice()
    .sort((a, b) => a[1] - b[1])
    .map(([o, km]) => `<button class="link-btn" data-sea-open="${o}" title="${Math.round(km).toLocaleString('en-US')} km between centres">${escapeHtml(nav.zones[o].name)}</button>`)
    .join(', ');
  const flows = navair.seaFlows(state).filter((f) => f.path.includes(z));
  const total = flows.reduce((s, f) => s + f.value, 0);
  const flowRows = flows
    .slice(0, 6)
    .map((f) => `<div class="sea-row"><span>${escapeHtml(nameOf(world, f.a))} → ${escapeHtml(nameOf(world, f.b))}</span><span>${RES_NAMES[f.r] ?? ''}</span><span>${bnShort(f.value)}/yr</span></div>`)
    .join('');
  let straitHtml = '';
  if (narrows) {
    const holdTxt = holders.map(([c, n]) => `${escapeHtml(nameOf(world, c))} <span class="muted">(${n})</span>`).join(', ') || '<span class="muted">nobody</span>';
    const head = closer
      ? `<div class="sea-closed"><b>Closed by ${escapeHtml(nameOf(world, closer))}.</b> Ships of countries not friendly to ${escapeHtml(nameOf(world, closer))} take the long way round, or cannot get through.</div>`
      : '<div class="sea-open">Open to all shipping.</div>';
    let action = '';
    if (closer === player) {
      action = `<button class="btn btn-small sea-btn" data-strait="${z}" data-close-it="0">Reopen ${escapeHtml(zone.name)}</button>`;
    } else if (!closer) {
      const p = navair.straitPreview(state, player, z);
      const queued = state.orders.some((o) => o.kind === 'close_strait' && o.zone === z && o.country === player);
      const prices = p.price
        .slice(0, 4)
        .map((x) => `<li><b>${RES_NAMES[x.r]}</b>: up about ${Math.max(1, Math.round((x.freight + x.cutShare * 1.5) * 100))}%${x.cutShare >= 0.005 ? ` <span class="muted">(${Math.round(x.cutShare * 100)}% of world trade cannot get through)</span>` : ' <span class="muted">(longer shipping)</span>'}</li>`)
        .join('');
      const angry = p.anger.slice(0, 6).map(([c, d]) => `${escapeHtml(nameOf(world, c))} −${Math.abs(d)}`).join(', ');
      action = `<div class="sea-preview">
        <div class="sp-sec">If you close it</div>
        <dl class="bp-grid">
          <dt>Trade affected</dt><dd>${bnShort(p.rerouted + p.cut)} a year (${p.shut.length} flows)</dd>
          <dt>Long way round</dt><dd>${bnShort(p.rerouted)} a year</dd>
          <dt>Stops</dt><dd class="${p.cut > 0 ? 'bad' : ''}">${bnShort(p.cut)} a year</dd>
          <dt>Relations</dt><dd>${p.anger.length ? `${p.anger.length} countries: ${angry}${p.anger.length > 6 ? ', …' : ''}` : 'nobody is affected'}</dd>
        </dl>
        ${prices ? `<div class="muted">Expected world prices (estimate):</div><ul class="sea-prices">${prices}</ul>` : ''}
        <div class="muted">Your friends' ships still pass. It opens again by itself if you lose your fleet there, your supremacy or your coast.</div>
        ${p.why ? `<div class="sea-why bad">Cannot close now: ${escapeHtml(p.why)}.</div>` : ''}
        <div class="muted sea-need">Needs: coast on the strait, your own fleet there (at sea), and naval supremacy (60%+).</div>
        <button class="btn btn-primary btn-small sea-btn" data-strait="${z}" data-close-it="1" ${p.why || queued ? 'disabled' : ''}>${queued ? 'Closing tomorrow' : `Close ${escapeHtml(zone.name)}`}</button>
      </div>`;
    }
    if (closer) {
      const im = navair.straitImpact(state, z);
      if (im && im.shut.length) {
        const prices = im.price
          .slice(0, 3)
          .map((x) => `${RES_NAMES[x.r]} ${x.cutShare >= 0.005 ? `(${Math.round(x.cutShare * 100)}% of world trade stopped)` : '(longer shipping)'}`)
          .join(', ');
        action += `<dl class="bp-grid sea-impact">
          <dt>Shut out now</dt><dd>${bnShort(im.rerouted + im.cut)} a year of today's trade (${im.shut.length} flows)</dd>
          <dt>Long way round</dt><dd>${bnShort(im.rerouted)} a year</dd>
          ${im.cut > 0 ? `<dt>Stopped</dt><dd class="bad">${bnShort(im.cut)} a year</dd>` : ''}
          ${prices ? `<dt>Prices</dt><dd>${prices}</dd>` : ''}
        </dl><div class="muted sea-need">Sellers who cannot get through at all (e.g. oil from inside the Gulf) have stopped selling to these buyers, so they no longer show here.</div>`;
      }
    }
    straitHtml = `<div class="sp-sec">Control</div>${head}<div class="sea-row sea-row-2"><span>Coasts held by</span><span>${holdTxt}</span></div>${action}`;
  }
  return `<button class="panel-close" data-close aria-label="Close panel" title="Close (Esc)">×</button>
    <section class="prov sea-panel" data-sea-panel="${z}">
      <div class="stat-label">${KIND_NAMES[zone.kind ?? 'sea'] ?? 'Sea'}${closer ? ' · <span class="bad">closed</span>' : ''}</div>
      <div class="prov-name">${escapeHtml(zone.name)}</div>
      <div class="stats stats-3">
        ${stat('Size', zone.km2 ? `${zone.km2 >= 1e6 ? (zone.km2 / 1e6).toFixed(1) + ' M' : Math.round(zone.km2 / 1000).toLocaleString('en-US') + 'k'} km²` : '—')}
        ${stat('Your side', st.status === 'none' ? '—' : pct(st.share), `<span class="nv-st nv-${st.status}">${STATUS_NAMES[st.status]}</span>`)}
        ${stat('Trade through', flows.length ? bnShort(total) : '—', flows.length ? `a year, ${flows.length} main flows` : 'no main flows')}
      </div>
      ${straitHtml}
      <div class="sp-sec">Fleets here</div>
      ${fleetRows || '<div class="muted">No warships here.</div>'}
      <div class="sp-sec">Coast</div>
      <div class="sea-text">${holders.length ? holders.map(([c, n]) => `${escapeHtml(nameOf(world, c))} ${n}`).join(', ') + ' provinces' : '<span class="muted">No coastal provinces (open ocean).</span>'}${coastNames.length ? `<div class="muted">${escapeHtml(coastNames.join(', '))}${zone.coast.length > coastNames.length ? ', …' : ''}</div>` : ''}</div>
      ${flowRows ? `<div class="sp-sec">Main trade passing</div>${flowRows}` : ''}
      <div class="sp-sec">Linked seas</div>
      <div class="sea-text">${links || '<span class="muted">None (closed sea).</span>'}</div>
    </section>`;
}
