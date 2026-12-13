// Rework 7c: air regions on screen. In the Sea & air map mode the land is coloured by the air situation of each
// region (your superiority / contested / enemy / guarded by your wings), regions are outlined and named at closer
// zoom, and a click opens the region panel: its provinces, the wings of each side over it, the share, air-defence
// cover, your bases in range and "send a wing" rows with a preview of range and the expected share.

import type { WorldData } from '../data/world';
import { navair, type AirMission, type AirWing, type GameState } from '../sim';
import type { AirRegionView } from '../map/MapView';
import { project } from '../map/projection';
import { escapeHtml } from './format';

export type AirStatus = 'ours' | 'contested' | 'enemy' | 'guarded' | 'none';
export const AIR_COLOURS: Record<AirStatus, number> = { ours: 0x4fbf7a, contested: 0xe0b44a, enemy: 0xd2453a, guarded: 0x5fa8c8, none: 0x56606b };
export const AIR_NAMES: Record<AirStatus, string> = {
  ours: 'Your air superiority',
  contested: 'Contested',
  enemy: 'Enemy air superiority',
  guarded: 'Your wings, no enemy',
  none: 'No aircraft',
};
export const MISSION_WORDS: Record<AirMission, string> = { defend: 'Defend', superiority: 'Air superiority', strike: 'Ground support', naval: 'Naval patrol' };

const pct = (v: number) => `${Math.round(v * 100)}%`;
const pts = (v: number) => (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2));
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const nameOf = (world: WorldData, id: string) => world.countryById.get(id)?.name ?? id;

/** Air situation over a region for the player's side. */
export function regionStatus(state: GameState, player: string, r: number): { status: AirStatus; share: number; F: number; E: number } {
  const { F, E } = navair.regionFE(state, player, r);
  const share = F + E > 0 ? F / (F + E) : 0.5;
  const status: AirStatus = F + E <= 0 ? 'none' : E <= 0 ? 'guarded' : share >= 0.6 ? 'ours' : share <= 0.4 ? 'enemy' : 'contested';
  return { status, share, F, E };
}

function mix(a: number, b: number, t: number): number {
  const c = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return c(16) | c(8) | c(0);
}

/** Land colours in the Sea & air mode: each region of your side or the enemy's by its air status; others dim. */
export function airRegionColours(state: GameState, player: string): (number | null)[] {
  const nav = state.navair!;
  const pr = nav.provRegion!;
  const fr = navair.friendsOf(state, player);
  const en = navair.enemiesOf(state, player);
  const cache = new Map<number, number>();
  return state.provinces.map((p, i) => {
    const r = pr[i];
    const o = navair.regionOwner(state, r);
    // Neighbouring regions get slightly different shades so the groups read even at peace.
    const shade = (r * 7) % 3;
    if (!fr.has(o) && !en.has(o)) return [0x2c3540, 0x303a46, 0x29323c][shade];
    let c = cache.get(r);
    if (c === undefined) {
      const st = regionStatus(state, player, r);
      // Your own (and allies') regions with no aircraft are a lighter slate than the enemy's, so your sky reads.
      const none = o === player || !en.has(o) ? [0x5a6676, 0x637081, 0x55606e] : [0x4a5462, 0x515c6a, 0x465060];
      const base = st.status === 'none' ? none[shade] : AIR_COLOURS[st.status];
      c = st.status === 'none' ? base : mix(base, 0x1b2430, 0.22 + shade * 0.06);
      cache.set(r, c);
    }
    void p;
    return c;
  });
}

/** Map view of the regions: labels for your side's and the enemy's regions, the open one outlined. */
export function airRegionView(state: GameState, world: WorldData, player: string, selected: number): AirRegionView | null {
  const nav = state.navair;
  if (!nav?.regions || !nav.provRegion) return null;
  const fr = navair.friendsOf(state, player);
  const en = navair.enemiesOf(state, player);
  const labels: AirRegionView['labels'] = [];
  nav.regions.forEach((reg, i) => {
    const o = navair.regionOwner(state, i);
    if (!fr.has(o) && !en.has(o) && i !== selected) return;
    const [x, y] = project(reg.lon, reg.lat);
    const st = regionStatus(state, player, i);
    const sub = en.size && st.status !== 'none' ? (st.status === 'guarded' ? 'yours' : pct(st.share)) : undefined;
    labels.push({ x, y, name: reg.name, km2: reg.km2, colour: mix(AIR_COLOURS[st.status], 0xffffff, 0.35), i, sub });
  });
  void world;
  return { provRegion: nav.provRegion, labels, selected };
}

export function airLegendHtml(): string {
  const k = (s: AirStatus) => `<span class="lg-key"><i style="background:${hex(AIR_COLOURS[s])}"></i>${AIR_NAMES[s].replace('Your air superiority', 'Your sky').replace('Enemy air superiority', 'Enemy sky')}</span>`;
  return `<span class="lg-name">Sea &amp; air</span>${k('ours')}${k('contested')}${k('enemy')}${k('guarded')}<span class="lg-key"><i style="background:#9fe0f2;transform:rotate(45deg) scale(.8)"></i>Strait</span><span class="lg-key muted">click land for its air region, sea for its area</span>`;
}

/** Bases a country flies from: provinces with its wings or an airbase building. */
export function playerBases(state: GameState, c: string): number[] {
  const set = new Set<number>(state.navair!.wings.filter((w) => w.country === c).map((w) => w.base));
  for (const p of state.countries[c]?.econ?.provinces ?? []) if ((state.provinces[p].econ?.buildings?.airbase ?? 0) > 0 && state.provinces[p].controller === c) set.add(p);
  return [...set].sort((a, b) => a - b);
}

/** Missions a wing of c could fly over region r (in the order shown). */
export function missionsFor(state: GameState, c: string, r: number): AirMission[] {
  const out: AirMission[] = [];
  for (const m of ['superiority', 'strike', 'defend'] as const) if (!navair.regionMissionBlock(state, c, m, r)) out.push(m);
  return out;
}

/** The region panel (Sea & air mode, click on land). */
export function airRegionPanelHtml(state: GameState, world: WorldData, player: string, r: number, province: number): string {
  const nav = state.navair!;
  const reg = nav.regions![r];
  const o = navair.regionOwner(state, r);
  const fr = navair.friendsOf(state, player);
  const en = navair.enemiesOf(state, player);
  const st = regionStatus(state, player, r);
  const pn = (p: number) => state.provinces[p]?.econ?.name ?? world.provinces[p]?.name ?? `#${p}`;
  const cover = navair.regionCover(state, r);
  const stat = (label: string, v: string, sub = '') => `<div class="stat"><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${v}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ''}</div>`;
  const bonus = navair.airCombatMod(state, player, reg.provs[0]) - 1;
  const signed = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}%`;
  const wings = navair.wingsOver(state, r);
  const wingRow = (w: AirWing) =>
    `<div class="ar-wing"><i class="ar-dot" style="background:${world.countryById.get(w.country)?.colour ?? '#888'}"></i><span>${escapeHtml(nameOf(world, w.country))} · ${escapeHtml(w.name)}</span><span class="muted">${MISSION_WORDS[w.mission]} · ${pts(navair.wingPower(state, w))} pts</span></div>`;
  const ours = wings.filter((w) => fr.has(w.country));
  const theirs = wings.filter((w) => en.has(w.country));
  const others = wings.filter((w) => !fr.has(w.country) && !en.has(w.country));
  const provs = reg.provs
    .map((p) => `<button class="link-btn ar-prov${p === province ? ' on' : ''}" data-ar-prov="${p}">${escapeHtml(pn(p))}${state.provinces[p].controller !== state.provinces[p].owner ? ' <span class="bad">(occupied)</span>' : ''}</button>`)
    .join(', ');
  // Bases in range and "send a wing".
  const myWings = nav.wings.filter((w) => w.country === player);
  const bases = playerBases(state, player)
    .map((b) => ({ b, km: navair.kmToRegion(state, b, r), lvl: state.provinces[b].econ?.buildings?.airbase ?? 0 }))
    .sort((a, b) => a.km - b.km);
  const range = nav.countries[player]?.range ?? 0;
  const baseRows = bases
    .slice(0, 6)
    .map(({ b, km, lvl }) => {
      const reach = range * (1 + navair.AIR.airbaseRange * lvl);
      return `<div class="ar-base"><span>${escapeHtml(pn(b))}${lvl ? ` <span class="muted">(airbase ${lvl})</span>` : ''}</span><span class="${km <= reach ? 'good' : 'bad'}">${km < 1 ? 'inside' : `${Math.round(km).toLocaleString('en-US')} km`} ${km <= reach ? '✓' : `✗ (range ${Math.round(reach).toLocaleString('en-US')})`}</span></div>`;
    })
    .join('');
  const carrier = navair.carrierReach(state, player, r);
  const allowed = missionsFor(state, player, r);
  const sendRows = myWings
    .map((w) => {
      const now = navair.wingRegionNow(state, w);
      const here = now === r;
      const inRange = navair.regionInRange(state, w, r);
      const km = navair.kmToRegion(state, w.base, r);
      const pv = here || !inRange ? null : navair.previewShare(state, player, w, r);
      const where = w.mission === 'naval' ? 'naval patrol' : `${MISSION_WORDS[w.mission].toLowerCase()} over ${nav.regions![now]?.name ?? '—'}`;
      const btns = !inRange
        ? `<span class="bad">Out of range (${Math.round(km).toLocaleString('en-US')} km)</span>`
        : allowed
            .filter((m) => !(here && m === w.mission))
            .map((m) => `<button class="btn btn-small${m === allowed[0] ? ' btn-primary' : ''}" data-ar-send="${w.id}" data-ar-mission="${m}">${MISSION_WORDS[m]}</button>`)
            .join(' ') || '<span class="muted">Already here</span>';
      return `<div class="ar-send"><div><b>${escapeHtml(w.name)}</b> <span class="muted">from ${escapeHtml(pn(w.base))} · ${pts(navair.wingPower(state, w))} pts · now ${escapeHtml(where)}</span></div>
        ${pv ? `<div class="ar-prev">Your side here: <b>${pct(pv.now)}</b> → <b class="${pv.after > pv.now ? 'good' : ''}">${pct(pv.after)}</b> <span class="muted">(${Math.round(km).toLocaleString('en-US')} km${km <= navair.wingRange(state, w) ? '' : ', from a carrier group'})</span></div>` : ''}
        <div class="ar-btns">${btns}</div></div>`;
    })
    .join('');
  const why = allowed.length ? '' : navair.regionMissionBlock(state, player, 'superiority', r) ?? '';
  return `
    <button class="panel-close" data-close aria-label="Close panel" title="Close (Esc)">×</button>
    <section class="prov sea-panel air-panel">
      <div class="stat-label">Air region · ${escapeHtml(nameOf(world, o))}</div>
      <div class="prov-name">${escapeHtml(reg.name)}</div>
      <div class="stats stats-3">
        ${stat('Size', `${reg.km2 >= 1e6 ? (reg.km2 / 1e6).toFixed(1) + ' M' : Math.round(reg.km2 / 1000).toLocaleString('en-US') + 'k'} km²`, `${reg.provs.length} province${reg.provs.length === 1 ? '' : 's'}`)}
        ${stat('Your side', st.status === 'none' ? '—' : pct(st.share), `<span class="nv-st ar-${st.status}">${AIR_NAMES[st.status]}</span>`)}
        ${stat('Your land units', en.size && (fr.has(o) || en.has(o)) ? signed(bonus) : '—', 'in battles here (air)')}
      </div>
      <div class="sea-text muted">Air power here: your side ${pts(st.F)} vs enemy ${pts(st.E)} (after ground air defence). Air-defence cover ${pct(cover)}${cover > 0 ? '' : ' (no air-defence sites)'}.</div>
      <div class="sp-sec">Provinces</div>
      <div class="sea-text">${provs}</div>
      <div class="sp-sec">Over this region</div>
      ${ours.length ? `<div class="ar-side good">Your side</div>${ours.map(wingRow).join('')}` : ''}
      ${theirs.length ? `<div class="ar-side bad">Enemy</div>${theirs.map(wingRow).join('')}` : ''}
      ${others.length ? `<div class="ar-side muted">Others</div>${others.map(wingRow).join('')}` : ''}
      ${wings.length ? '' : '<div class="muted">No air wings over this region.</div>'}
      <div class="sp-sec">Your bases in range</div>
      ${baseRows || '<div class="muted">You have no air bases.</div>'}
      ${carrier ? '<div class="sea-text good">A carrier group of yours sits off this region: all your wings can reach it.</div>' : ''}
      <div class="sp-sec">Send a wing</div>
      ${why ? `<div class="sea-text muted">${escapeHtml(why)}.</div>` : ''}
      ${sendRows || '<div class="muted">You have no air wings.</div>'}
      <div class="sp-sec"></div>
      <button class="btn btn-small" data-ar-province="${province >= 0 ? province : reg.provs[0]}">Province details</button>
    </section>`;
}
