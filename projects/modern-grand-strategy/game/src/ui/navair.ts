// Stage 6 navy and air screens: fleet and air wing markers for the map, sea zone discs, the "Sea & air" map
// mode, the Navy and Air tabs of the Military panel and the province panel's sea/air lines. The UI only reads
// the state; every action is an order in the queue (applied at the start of the next game day).

import type { WorldData } from '../data/world';
import { navair, queueOrder, type AirMission, type Fleet, type GameState, type ZoneStatus } from '../sim';
import type { NavalMarker, ZoneMarker } from '../map/MapView';
import { project } from '../map/projection';
import { escapeHtml } from './format';
import { money } from './report';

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
    const key = `f:${f.zone}:${f.country}`;
    let m = out.get(key);
    if (!m) {
      const [x, y] = zoneXY(state, f.zone);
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

/** Zone discs coloured by the player's naval situation. */
export function zoneMarkers(state: GameState, player: string): ZoneMarker[] {
  const nav = state.navair;
  if (!nav) return [];
  return nav.zones.map((z, i) => {
    const [x, y] = zoneXY(state, i);
    const poly = SHAPES && SHAPES.length === nav.zones.length ? SHAPES[i] : undefined;
    const narrows = z.kind === 'strait' || z.kind === 'canal';
    const shut = nav.closed?.[i] !== undefined;
    return { x, y, colour: STATUS_COLOURS[navair.zoneStatus(state, player, i).status], name: shut ? `${z.name} (closed)` : z.name, poly, strait: narrows, shut, km2: z.km2 };
  });
}

/** Dashed routes of the player's sailing fleets (selected ones, or all when none is selected). */
export function fleetRoutes(state: GameState, player: string, sel: Set<number>): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const f of state.navair?.fleets ?? []) {
    if (f.country !== player || f.days <= 0 || (sel.size && !sel.has(f.id))) continue;
    // Rework 7a: the route follows the sea areas still to pass.
    const stops = [f.zone, ...(f.path ?? []).map(([z]) => z)];
    if (stops[stops.length - 1] !== f.to) stops.push(f.to);
    for (let k = 1; k < stops.length; k++) {
      const [x0, y0] = zoneXY(state, stops[k - 1]);
      const [x1, y1] = zoneXY(state, stops[k]);
      // Do not draw across the whole map at the date line.
      if (Math.abs(x1 - x0) > 180) continue;
      out.push([x0, y0, x1, y1]);
    }
  }
  return out;
}

/** "Sea & air" map mode: coasts by the naval situation of their zone, land by the player's side's air share. */
export function navalColours(state: GameState, player: string): (number | null)[] {
  const nav = state.navair;
  const n = state.provinces.length;
  const out: (number | null)[] = new Array(n).fill(0x2c3540);
  if (!nav) return out;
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

export function navalLegendHtml(): string {
  const k = (c: number, t: string) => `<span class="lg-key"><i style="background:#${c.toString(16).padStart(6, '0')}"></i>${t}</span>`;
  return `<span class="lg-name">Sea &amp; air</span>${k(STATUS_COLOURS.ours, 'Your supremacy')}${k(STATUS_COLOURS.contested, 'Contested')}${k(STATUS_COLOURS.enemy, 'Enemy')}${k(STATUS_COLOURS.free, 'Free')}<span class="lg-key muted">land: your air share</span>`;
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
  if (owner && (navair.enemiesOf(state, player).has(owner) || navair.friendsOf(state, player).has(owner)) && navair.enemiesOf(state, player).size) {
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
    <div class="sp-sec">Air wings (${wings.length})</div>
    <div class="panel-sub">Air superiority over a country gives your land units there up to +15% (and the enemy −15%). Right-click with a wing selected: your land = move base, enemy land = air superiority, sea = naval patrol.</div>
    <div class="nv-wings">
      ${wings
        .map(
          (w) => `<div class="nv-wing${sel.has(w.id) ? ' on' : ''}" data-wing="${w.id}">
          <div class="nv-wing-top"><button class="link-btn nv-wname" data-sel-wing="${w.id}">${escapeHtml(w.name)}</button><span class="muted">${escapeHtml(pn(w.base))} · ${pts(w.str)} pts · ready ${pct(w.eq)}${w.fighting ? ' · <i class="fight">fighting</i>' : ''}</span></div>
          <div class="nv-wing-ctl">
            <select data-mission="${w.id}" title="${escapeHtml(MISSIONS.find((m) => m.id === w.mission)!.hint)}">${MISSIONS.map((m) => `<option value="${m.id}" ${m.id === w.mission ? 'selected' : ''} ${(m.id === 'superiority' || m.id === 'strike') && !en.length ? 'disabled' : ''}>${m.name}</option>`).join('')}</select>
            ${
              w.mission === 'superiority' || w.mission === 'strike'
                ? `<select data-target="${w.id}">${en.map((x) => `<option value="${x}" ${x === w.target ? 'selected' : ''}>${escapeHtml(nameOf(world, x))}</option>`).join('')}</select>`
                : w.mission === 'naval'
                  ? `<select data-target="${w.id}">${zoneOpts(w)}</select>`
                  : `<span class="muted">over ${escapeHtml(nameOf(world, state.provinces[w.base]?.owner ?? c))}</span>`
            }
          </div></div>`,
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

/** Queues an air mission (checked first, so the player sees the reason at once). */
export function orderMission(state: GameState, c: string, wing: number, mission: AirMission, target: string | null, zone: number): string | null {
  const nav = state.navair;
  const w = nav?.wings.find((x) => x.id === wing && x.country === c);
  if (!nav || !w) return 'No such air wing';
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
