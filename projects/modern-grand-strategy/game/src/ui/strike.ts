// Rework 9 (design v0.3 §6.1): the Strike tab of the Military panel, strike toasts and the defence-cover overlay.
import type { WorldData } from '../data/world';
import { formatDate, dayToDate, military, missiles, type GameState, type MType, type StrikeReport, type StrikeTarget } from '../sim';
import { escapeHtml } from './format';
import { rampColour } from './mapModes';

export interface StrikeUi {
  /** Province the targets come from (−1 = none yet). */
  prov: number;
  key: string;
  type: MType;
  n: number;
  cover: boolean;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const int = (x: number) => Math.round(x).toLocaleString('en-US');
const nameOf = (state: GameState, world: WorldData, c: string) => state.countries[c]?.econ?.name ?? world.countryById.get(c)?.name ?? c;

function targetRow(state: GameState, t: StrikeTarget, on: boolean, extra = ''): string {
  const k = missiles.targetKey(t);
  const city = t.kind === 'city';
  return `<button class="st-target${on ? ' on' : ''}${city ? ' st-city' : ''}" data-st-target="${escapeHtml(k)}" data-st-prov="${t.kind === 'fleet' ? -1 : t.prov}">
    <span class="st-kind">${kindWord(t)}</span><span>${escapeHtml(missiles.targetLabel(state, t))}${extra}</span></button>`;
}

function kindWord(t: StrikeTarget): string {
  switch (t.kind) {
    case 'building':
      return t.ref === 'air_defence' ? 'Air defence' : t.ref === 'missile_plant' ? 'Factory' : 'Building';
    case 'power':
      return 'Energy';
    case 'transport':
      return 'Transport';
    case 'site':
      return 'Resource';
    case 'troops':
      return 'Troops';
    case 'airbase':
      return 'Air base';
    case 'fleet':
      return 'Fleet';
    case 'city':
      return 'City';
  }
}

export function reportLine(state: GameState, world: WorldData, r: StrikeReport, me: string): string {
  const d = dayToDate(r.day);
  const ours = r.by === me;
  return `<div class="st-rep ${ours ? 'st-ours' : 'st-theirs'}"${r.t.kind !== 'fleet' ? ` data-st-focus="${r.t.prov}"` : ''}>
    <div class="st-rep-h"><b>${escapeHtml(formatDate(d))}</b> · ${escapeHtml(ours ? 'You' : nameOf(state, world, r.by))} → ${escapeHtml(r.label)}</div>
    <div>${r.n} ${escapeHtml(missiles.MISSILE[r.type].short.toLowerCase())} fired · ${r.stopped} stopped · <b>${r.hits} hit</b> · ${escapeHtml(r.result)}${r.civ ? ' · civilian harm' : ''}</div></div>`;
}

/** Toast text for the newest strike involving the player. */
export function strikeToast(state: GameState, world: WorldData, r: StrikeReport, me: string, more: number): { text: string; bad: boolean } {
  const ours = r.by === me;
  const who = ours ? 'Your strike' : `${nameOf(state, world, r.by)} strike`;
  return { text: `${who} on ${r.label}: ${r.n} fired, ${r.stopped} stopped, ${r.hits} hit. ${r.result}.${more > 0 ? ` (+${more} more)` : ''}`, bad: !ours };
}

/** The Strike tab. `ui` is the panel's memory (target, salvo); it is updated here when the map selection changes. */
export function strikeTabHtml(state: GameState, world: WorldData, c: string, ui: StrikeUi): string {
  const ms = state.missiles?.countries[c];
  if (!ms) return '<div class="muted">Missiles are not part of this game.</div>';
  const M = missiles.MISSILE;
  const stockBox = (t: MType) =>
    `<div class="tot${missiles.canUse(state, c, t) ? '' : ' st-locked'}" title="${escapeHtml(`${M[t].name}: range ${int(M[t].range)} km, damage ${M[t].damage} a hit, ${M[t].note}. Cost $${M[t].costM} M each.`)}"><div class="stat-label">${escapeHtml(M[t].short)}</div><div class="tot-v">${int(ms.stock[t])}</div><div class="stat-sub">${int(M[t].range)} km · dmg ${M[t].damage}</div></div>`;
  const L = missiles.plantLevels(state, c);
  const queuedMix = [...state.orders].reverse().find((o) => o.kind === 'set_missile_mix' && o.country === c) as { mix: 'drone' | 'cruise' | 'ballistic' } | undefined;
  const mix = queuedMix?.mix ?? ms.mix;
  const out = missiles.monthlyOutput(state, c, mix);
  const mixBtn = (m: 'drone' | 'cruise' | 'ballistic', label: string) => `<button class="mode-btn${mix === m ? ' on' : ''}" data-st-mix="${m}">${label}</button>`;
  // Own defence.
  const econ = state.countries[c].econ!;
  let sites = 0;
  for (const p of econ.provinces) sites += state.provinces[p].controller === c ? (state.provinces[p].econ?.buildings.air_defence ?? 0) : 0;
  const capP = military.capitalOf(state, c);
  const capCover = capP != null && capP >= 0 ? missiles.coverOf(state, capP) : 0;
  // Targets.
  const inProv = ui.prov >= 0 ? missiles.targetsIn(state, c, ui.prov) : [];
  const sugg = missiles.suggestTargets(state, c, 8);
  const all = [...inProv, ...sugg, ...missiles.fleetTargets(state, c)];
  let t = all.find((x) => missiles.targetKey(x) === ui.key) ?? (ui.key ? missiles.parseTargetKey(ui.key) : null);
  if (t && !missiles.targetOwner(state, t)) t = null;
  const types = missiles.MTYPES.filter((x) => missiles.canUse(state, c, x));
  if (!types.includes(ui.type)) ui.type = types[0] ?? 'drone';
  const pv = t ? missiles.previewStrike(state, c, t, ui.type, ui.n) : null;
  const provName = ui.prov >= 0 ? (state.provinces[ui.prov]?.econ?.name ?? world.provinces[ui.prov]?.name ?? '') : '';
  const enemyProv = ui.prov >= 0 && inProv.length > 0;
  const atWar = sugg.length > 0 || missiles.fleetTargets(state, c).length > 0;
  const preview = !t
    ? '<div class="st-preview muted">Pick a target: click an enemy province on the map, or one of the suggested targets above.</div>'
    : pv && pv.ok
      ? `<div class="st-preview">
          <div class="st-pv-head">${escapeHtml(pv.label)} <span class="muted">· ${escapeHtml(nameOf(state, world, pv.owner!))} · ${int(pv.km)} km away</span></div>
          <div class="st-pv-grid">
            <div><span class="stat-label">Defence cover</span><b>${pct(pv.cover)}</b></div>
            <div><span class="stat-label">Can engage today</span><b>${int(pv.capacity)}</b></div>
            <div><span class="stat-label">Stopped</span><b>${pv.stopped}</b></div>
            <div><span class="stat-label">Get through</span><b class="good">${pv.hits}</b></div>
          </div>
          <div class="st-pv-line">Expected damage: <b>${pv.dmg} points</b> · ${escapeHtml(pv.effect)}</div>
          <div class="st-pv-line ${pv.diplo.length ? 'bad' : 'muted'}">Diplomatic cost: ${pv.diplo.length ? pv.diplo.map(escapeHtml).join('; ') : 'none (military and economic targets)'}</div>
          <div class="st-pv-why muted">Stopped = min(salvo, can engage) × cover × ${M[ui.type].stopFactor} (${escapeHtml(M[ui.type].short.toLowerCase())}).</div>
        </div>`
      : `<div class="st-preview"><div class="st-pv-head">${escapeHtml(pv?.label ?? '')}</div><div class="bad">${escapeHtml(pv?.why ?? '')}</div></div>`;
  const log = (state.missiles?.log ?? []).filter((r) => r.by === c || r.target === c).slice(-12).reverse();
  const nukeWar = state.wars.find((w) => w.mil && !w.mil.ended && (w.mil.sideA.includes(c) || w.mil.sideB.includes(c)));
  const canAlert = nukeWar ? missiles.canAlert(state, c, nukeWar.id) : 'no war';
  return `
    <div class="totals totals-4 st-stocks">${missiles.MTYPES.map(stockBox).join('')}</div>
    <div class="rec-cost muted">Starting stocks are <b>estimated</b> from the procurement budget and research (real numbers are secret).</div>
    <button class="btn btn-small st-cover-btn${ui.cover ? ' on' : ''}" data-st-cover>${ui.cover ? 'Hide' : 'Show'} air-defence cover on the map</button>
    <div class="sp-sec">Target</div>
    ${!atWar ? '<div class="muted">You are not at war: there is nothing to strike.</div>' : ''}
    ${enemyProv ? `<div class="st-sub">In ${escapeHtml(provName)}</div><div class="st-list">${inProv.map((x) => targetRow(state, x, missiles.targetKey(x) === ui.key)).join('')}</div>` : atWar ? '<div class="muted st-sub">Click an enemy province on the map to see everything in it.</div>' : ''}
    ${sugg.length ? `<div class="st-sub">Suggested targets</div><div class="st-list">${sugg.map((x) => targetRow(state, x, missiles.targetKey(x) === ui.key)).join('')}</div>` : ''}
    ${atWar ? `<div class="sp-sec">Salvo</div>
    <div class="rec-form st-salvo">
      <label>Type <select data-st-type>${types.map((x) => `<option value="${x}" ${x === ui.type ? 'selected' : ''}>${escapeHtml(M[x].name)} (${int(ms.stock[x])})</option>`).join('')}</select></label>
      <label>How many <input type="number" min="1" max="${Math.max(1, ms.stock[ui.type])}" value="${ui.n}" data-st-n></label>
    </div>
    <input type="range" class="st-range" min="1" max="${Math.max(1, Math.min(300, ms.stock[ui.type]))}" value="${Math.min(ui.n, Math.max(1, ms.stock[ui.type]))}" data-st-range>
    ${preview}
    ${(() => {
      const q = state.orders.filter((o) => o.kind === 'launch_strike' && o.country === c).length;
      return `<button class="btn btn-primary" data-st-launch ${pv?.ok ? '' : 'disabled'}>Launch ${ui.n} ${escapeHtml(M[ui.type].short.toLowerCase())}</button>${q ? ` <span class="pending">${q} salvo${q === 1 ? '' : 's'} ready to fly</span>` : ''}`;
    })()}` : ''}
    ${log.length ? `<div class="sp-sec">Strike reports</div><div class="st-log">${log.map((r) => reportLine(state, world, r, c)).join('')}</div>` : ''}
    <div class="sp-sec">Missile plants</div>
    <div class="st-line">${L > 0 ? `${L.toFixed(1)} plant level${L === 1 ? '' : 's'}: <b>+${out.n} ${escapeHtml(M[out.type].short.toLowerCase())}</b> a month` : 'No missile plant: build one in the Build panel (needs Combat drones and power level 4).'}${out.why ? ` <span class="bad">${escapeHtml(out.why)}</span>` : ''}</div>
    <div class="rs-tabs st-mix" role="tablist">${mixBtn('drone', 'Drones 20/level')}${mixBtn('cruise', 'Cruise 4/level')}${mixBtn('ballistic', 'Ballistic 2/level')}</div>
    <div class="sp-sec">Your air defence</div>
    <div class="st-line">${sites} site level${sites === 1 ? '' : 's'} · capital cover <b>${pct(capCover)}</b> · each level covers its province 60% and neighbours 30%, and engages 10 missiles a day.</div>
    ${canAlert === null ? `<div class="sp-sec">Nuclear deterrence</div><div class="rec-cost">A nuclear alert (once per war): enemy war weariness +15, world tension +25, relations −20 with everyone. No nuclear weapon is ever used.</div><button class="btn btn-small" data-st-alert="${escapeHtml(nukeWar!.id)}">Declare a nuclear alert</button>` : ''}`;
}

/** Defence-cover overlay: enemy land in reds (darker = better defended), your side in blues, the rest dim. */
export function coverColours(state: GameState, c: string): (number | null)[] {
  const en = new Set<string>();
  const fr = new Set<string>([c]);
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended) continue;
    if (m.sideA.includes(c)) (m.sideB.forEach((x) => en.add(x)), m.sideA.forEach((x) => fr.add(x)));
    if (m.sideB.includes(c)) (m.sideA.forEach((x) => en.add(x)), m.sideB.forEach((x) => fr.add(x)));
  }
  return state.provinces.map((p, i) => {
    if (!en.has(p.controller) && !fr.has(p.controller)) return 0x2a3242;
    const v = missiles.coverOf(state, i);
    if (en.has(p.controller)) return lerp(0x5a2a2a, 0xff6040, v);
    return rampColour(0.15 + 0.85 * v);
  });
}

function lerp(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Map markers: strikes of the last 3 days (gold = ours, red = against us/allies). */
export function strikeMarks(state: GameState, c: string): { prov: number; ours: boolean }[] {
  const out = new Map<number, boolean>();
  for (const r of state.missiles?.log ?? []) {
    if (state.day - r.day > 3 || r.t.kind === 'fleet') continue;
    out.set(r.t.prov, r.by === c);
  }
  return [...out.entries()].map(([prov, ours]) => ({ prov, ours }));
}
