// Stage 4 war screens: the Military panel (M), the War panel (W), the peace dialog, unit chips for
// the map, the Military map mode and the province's military section. The UI only reads the state;
// every action is an order in the queue (applied at the start of the next game day).

import type { WorldData } from '../data/world';
import { queueOrder, type GameState, type Order } from '../sim';
import { activeWars, computeSupply, findPath, friendSet } from '../sim/military/map';
import { MIL, UNIT_TYPES, UNITS } from '../sim/military/rules';
import { manpowerCap } from '../sim/military/setup';
import { aiAccepts, atWarWith, holderSide, militaryAllies, relation, scoreFor, treatyBar } from '../sim/military/war';
import type { Division, PeaceDeal, UnitType, WarMil, WarReason } from '../sim/military/types';
import type { UnitChip } from '../map/MapView';
import { escapeHtml, formatPopulation } from './format';
import { money } from './report';
import type { SidePanel } from './panels';
import { battleRowHtml, goalsHtml, occupationLine, partsFor, partsListHtml, partsTip, scoreBarHtml, scoreChartHtml } from './warView';
import { airTabHtml, navyTabHtml, orderMission, type NavAirHooks } from './navair';
import { reportLine, strikeTabHtml, type StrikeUi } from './strike';
import { navair as navairSim, missiles, type MType } from '../sim';
const navairEnemies = (state: GameState, c: string) => navairSim.enemiesOf(state, c);
const navairInRange = (state: GameState, w: Parameters<typeof navairSim.wingInRange>[1], t: string) => navairSim.wingInRange(state, w, 'superiority', t, -1);
const navairZoneInRange = (state: GameState, w: Parameters<typeof navairSim.wingInRange>[1], z: number) => navairSim.wingInRange(state, w, 'naval', null, z);
const navairZonesFor = (state: GameState, c: string) => [...new Set([...navairSim.landingZones(state, c).keys(), ...navairSim.homeZones(state, c)])];
import type { AirMission } from '../sim';

const hexNum = (hex: string | undefined) => parseInt((hex ?? '#777777').replace('#', ''), 16);
const nameOf = (world: WorldData, id: string) => world.countryById.get(id)?.name ?? id;
const int = (n: number) => Math.round(n).toLocaleString('en-US');
const pctTxt = (v: number) => `${Math.round(v * 100)}%`;
/** Short numbers for the stat cards: 177k, 1.2M. */
const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(Math.round(n)));

export const REASONS: { id: WarReason; name: string }[] = [
  { id: 'claim', name: 'Claim on their land' },
  { id: 'threat', name: 'They threaten us' },
  { id: 'ally_request', name: 'An ally asked for help' },
];
export const DEALS: { id: PeaceDeal; name: string }[] = [
  { id: 'white_peace', name: 'White peace' },
  { id: 'take_occupied', name: 'Take occupied provinces' },
  { id: 'reparations', name: 'Reparations' },
  { id: 'ceasefire', name: 'Ceasefire' },
];

/** Player's wars that are still going, with the side it is on. */
export function playerWars(state: GameState, c: string): { id: string; name: string; mil: WarMil }[] {
  return state.wars.filter((w) => w.mil && !w.mil.ended && (w.mil.sideA.includes(c) || w.mil.sideB.includes(c))).map((w) => ({ id: w.id, name: w.name, mil: w.mil! }));
}

/** Countries taking part in any war with fronts (their chips show at every zoom). */
export function countriesAtWar(state: GameState): Set<string> {
  const s = new Set<string>();
  for (const { mil } of activeWars(state)) for (const c of [...mil.sideA, ...mil.sideB]) s.add(c);
  return s;
}

/** One chip per (province, country). */
export function unitChips(state: GameState, world: WorldData, player: string, selected: Set<number>): UnitChip[] {
  const mil = state.military;
  if (!mil) return [];
  const atWar = countriesAtWar(state);
  const map = new Map<string, UnitChip>();
  for (const d of mil.divisions) {
    const key = `${d.prov}|${d.country}`;
    let chip = map.get(key);
    if (!chip) {
      const own = d.country === player;
      chip = { prov: d.prov, colour: hexNum(world.countryById.get(d.country)?.colour), count: 0, own, selected: false, always: own || atWar.has(d.country) };
      map.set(key, chip);
    }
    chip.count++;
    if (selected.has(d.id)) chip.selected = true;
  }
  // Own chips last, so they draw on top and win clicks.
  return [...map.values()].sort((a, b) => Number(a.own) - Number(b.own));
}

/** Where a fighting division's battle is: the province it attacks, or the one it stands in. */
function battleSite(d: Division): number {
  return d.path.length > 0 ? d.path[0] : d.prov;
}

export function battleProvinces(state: GameState): number[] {
  const s = new Set<number>();
  for (const d of state.military?.divisions ?? []) if (d.fighting > 0) s.add(battleSite(d));
  return [...s];
}

export function divisionStatus(state: GameState, d: Division): string {
  const pn = (p: number) => state.provinces[p]?.econ?.name ?? `province ${p}`;
  if (d.fighting > 0) return `In battle (${pn(battleSite(d))})`;
  if (d.path.length) return `Moving to ${pn(d.path[d.path.length - 1])}`;
  if (d.dig >= MIL.digInDays) return 'Dug in';
  return 'Ready';
}

/** Military map mode: owner colours dimmed outside wars, controller stripes, fronts tinted red. */
export function militaryColours(state: GameState, world: WorldData): { fill: (number | null)[]; stripes: (number | null)[] } {
  const atWar = countriesAtWar(state);
  const mil = state.military;
  const enemyOf = new Map<string, Set<string>>();
  for (const { mil: m } of activeWars(state)) {
    for (const a of m.sideA) for (const b of m.sideB) {
      (enemyOf.get(a) ?? enemyOf.set(a, new Set()).get(a)!).add(b);
      (enemyOf.get(b) ?? enemyOf.set(b, new Set()).get(b)!).add(a);
    }
  }
  const dim = (c: number, f: number) => (Math.round(((c >> 16) & 255) * f) << 16) | (Math.round(((c >> 8) & 255) * f) << 8) | Math.round((c & 255) * f);
  const mixRed = (c: number) => (Math.round(((c >> 16) & 255) * 0.55 + 220 * 0.45) << 16) | (Math.round(((c >> 8) & 255) * 0.55 + 50 * 0.45) << 8) | Math.round((c & 255) * 0.55 + 40 * 0.45);
  const fill: (number | null)[] = [];
  const stripes: (number | null)[] = [];
  for (let i = 0; i < state.provinces.length; i++) {
    const p = state.provinces[i];
    const own = hexNum(world.countryById.get(p.owner)?.colour);
    const ctrlC = hexNum(world.countryById.get(p.controller)?.colour);
    const war = atWar.has(p.owner) || atWar.has(p.controller);
    let f = war ? own : dim(own, 0.4);
    const en = enemyOf.get(p.controller);
    const front = !!mil && !!en && mil.map.nb[i]?.some(([q]) => en.has(state.provinces[q].controller));
    if (front) f = mixRed(f);
    fill.push(f);
    stripes.push(p.controller !== p.owner ? (war ? ctrlC : dim(ctrlC, 0.5)) : null);
  }
  return { fill, stripes };
}

/** The province panel's military part: units there, terrain, supply, resistance. */
export function provinceMilitaryHtml(state: GameState, world: WorldData, player: string, p: number): string {
  const mil = state.military;
  if (!mil) return '';
  const here = mil.divisions.filter((d) => d.prov === p);
  const by = new Map<string, Division[]>();
  for (const d of here) (by.get(d.country) ?? by.set(d.country, []).get(d.country)!).push(d);
  const units = [...by.entries()]
    .map(([c, ds]) => {
      const types = UNIT_TYPES.map((t) => [t, ds.filter((d) => d.type === t).length] as const).filter(([, n]) => n > 0);
      return `<div class="mil-row"><span class="swatch" style="background:${world.countryById.get(c)?.colour ?? '#777'}"></span><b>${escapeHtml(nameOf(world, c))}</b> ${ds.length} div. <span class="muted">(${types.map(([t, n]) => `${n} ${UNITS[t].name.toLowerCase()}`).join(', ')})</span></div>`;
    })
    .join('');
  let sup = mil.supply[player]?.[p];
  if (sup === undefined) sup = computeSupply(state, player).get(p) ?? 0;
  const occ = mil.occupation[p];
  const fort = mil.forts[p] ?? 0;
  const stat = (label: string, value: string, sub = '') => `<div class="stat"><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${escapeHtml(value)}</div>${sub ? `<div class="stat-sub">${escapeHtml(sub)}</div>` : ''}</div>`;
  const terrain = mil.map.terrain[p] ?? 'plains';
  return `<div class="sp-sec">Military</div>
    <div class="stats stats-3">
      ${stat('Terrain', terrain[0].toUpperCase() + terrain.slice(1), 'estimated')}
      ${stat('Your supply', pctTxt(sup), sup <= 0 ? 'no route from your capital' : 'from your capital')}
      ${stat('Resistance', occ ? `${Math.round(occ.resistance)} / 100` : 'None', occ ? 'occupied' : fort ? `forts level ${fort}` : '')}
    </div>
    ${occ ? `<div class="occ-line">${escapeHtml(occupationLine(state, p))}</div>` : ''}
    ${units || '<div class="muted">No divisions here.</div>'}`;
}

// ---------------------------------------------------------------- Military panel (M)

export interface MilitaryHooks {
  selected: () => Set<number>;
  select: (ids: number[]) => void;
  focus: (prov: number) => void;
  openBudget: () => void;
  toast: (text: string, bad?: boolean) => void;
  /** Province chosen on the map (default recruit location). */
  province: () => number;
  /** Stage 6: fleets and air wings (Navy and Air tabs). */
  nav?: NavAirHooks;
  /** Rework 9: Strike tab (defence-cover overlay on the map, the chosen target's province). */
  strike?: { showCover: (on: boolean) => void; target: (prov: number) => void };
}

export type MilTab = 'army' | 'navy' | 'air' | 'strike';

export class MilitaryPanel implements SidePanel {
  readonly id = 'military';
  private unit: UnitType = 'infantry';
  private loc = -1;
  tab: MilTab = 'army';
  private buildZone = -1;
  private buildBase = -1;
  /** Rework 9: Strike tab memory. */
  readonly strikeUi: StrikeUi = { prov: -1, key: '', type: 'drone', n: 20, cover: false };
  private seenProv = -1;
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
    private readonly world: WorldData,
    private readonly hooks: MilitaryHooks,
  ) {
    this.update();
  }

  private locations(): number[] {
    const econ = this.state.countries[this.country].econ!;
    return econ.provinces.filter((i) => this.state.provinces[i].controller === this.country);
  }

  update() {
    const { state, country: c, world } = this;
    const mil = state.military;
    if (!mil) {
      this.host.innerHTML = '<div class="sp-head"><div class="panel-title">Military</div><div class="panel-sub">War is not enabled in this game (no war map).</div></div>';
      return;
    }
    const scroll = this.host.querySelector('.div-list')?.scrollTop ?? 0;
    if (this.tab === 'strike' && state.missiles) return this.updateStrike();
    if (this.tab !== 'army' && state.navair && this.hooks.nav) return this.updateNavAir(scroll);
    const econ = state.countries[c].econ!;
    const cm = mil.countries[c];
    const divs = mil.divisions.filter((d) => d.country === c);
    const cap = manpowerCap(state, c);
    const readiness = econ.indicators.military_readiness.value;
    const defShare = econ.lines.def_army.share + econ.lines.def_procurement.share;
    const locs = this.locations();
    const pick = this.hooks.province();
    if (this.loc < 0 || !locs.includes(this.loc)) this.loc = locs.includes(pick) ? pick : (mil.map.capitals[c] !== undefined && locs.includes(mil.map.capitals[c]) ? mil.map.capitals[c] : (locs[0] ?? -1));
    const u = UNITS[this.unit];
    const price = cm?.unitPrice ?? 0;
    const oneOff = MIL.recruitCostMonths * u.cost * price;
    const queued = state.orders.filter((o) => o.kind === 'recruit' && o.country === c).length;
    const training = mil.recruiting.filter((r) => r.country === c && !r.built);
    const sel = this.hooks.selected();
    const pn = (p: number) => state.provinces[p]?.econ?.name ?? world.provinces[p]?.name ?? `#${p}`;
    const autoQ = [...state.orders].reverse().find((o) => o.kind === 'set_auto_defend' && o.country === c) as { on: boolean } | undefined;
    const autoOn = autoQ ? autoQ.on : cm?.autoDefend !== false;
    const soldiers = divs.reduce((s, d) => s + d.str * UNITS[d.type].soldiers, 0);
    const tot = (label: string, v: string, sub = '') =>
      `<div class="tot"><div class="stat-label" title="${escapeHtml(label)}">${escapeHtml(label)}</div><div class="tot-v">${escapeHtml(v)}</div>${sub ? `<div class="stat-sub">${escapeHtml(sub)}</div>` : ''}</div>`;
    this.host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Military</div>
        <div class="panel-sub">Select units on the map (click, or Shift + drag), then right-click a province to move.</div></div>
      ${this.tabsHtml()}
      <div class="totals totals-3">
        ${tot('Manpower', compact(cm?.manpower ?? 0), `of ${compact(cap)}`)}
        ${tot('Divisions', String(divs.length), `${compact(soldiers)} soldiers`)}
        ${tot('Readiness', readiness.toFixed(0), `funded ${pctTxt(Math.min(9.99, cm?.funding ?? 0))}`)}
      </div>
      <div class="mil-budget"><span>Defence budget (army + procurement): <b>${defShare.toFixed(2)}% of GDP</b>. Readiness sets the equipment level.</span>
        <button class="btn btn-small" data-open-budget>Open budget</button></div>
      <label class="mil-auto" title="Idle divisions away from the front move to provinces next to the enemy, and win back your own occupied land when they are strong enough. Your own move orders always come first.">
        <input type="checkbox" data-auto-defend ${autoOn ? 'checked' : ''}> <span><b>Auto-defend</b> · idle divisions guard threatened provinces and win back lost land</span></label>
      <div class="sp-sec">Recruit a division</div>
      <div class="rec-form">
        <label>Type <select data-unit>${UNIT_TYPES.map((t) => `<option value="${t}" ${t === this.unit ? 'selected' : ''}>${UNITS[t].name}</option>`).join('')}</select></label>
        <label>Where <select data-loc>${locs
          .slice()
          .sort((a, b) => pn(a).localeCompare(pn(b)))
          .map((p) => `<option value="${p}" ${p === this.loc ? 'selected' : ''}>${escapeHtml(pn(p))}</option>`)
          .join('')}</select></label>
      </div>
      <div class="rec-cost">Cost ${escapeHtml(money(oneOff))} over ${u.recruitMonths} months · upkeep ${escapeHtml(money(u.cost * price))}/month · ${int(u.soldiers)} soldiers · ready in ${u.recruitMonths} months</div>
      <button class="btn btn-primary btn-small" data-recruit ${locs.length ? '' : 'disabled'}>Recruit</button>
      ${queued ? `<span class="pending">${queued} queued</span>` : ''}
      ${training.length ? `<div class="mil-train">${training.map((r) => `<div>${escapeHtml(UNITS[r.type].name)} in ${escapeHtml(pn(r.prov))}: ready in ${Math.max(0, Math.ceil(r.daysLeft / 30))} month${Math.ceil(r.daysLeft / 30) === 1 ? '' : 's'}</div>`).join('')}</div>` : ''}
      <div class="sp-sec">Divisions (${divs.length}) <button class="link-btn" data-sel-all>Select all</button></div>
      <div class="div-list">
        <div class="div-row div-head"><span>Unit</span><span>Where</span><span title="Strength">Str</span><span title="Organisation">Org</span><span title="Equipment">Eq</span></div>
        ${divs
          .map(
            (d) => `<button class="div-row${sel.has(d.id) ? ' on' : ''}" data-div="${d.id}" title="${escapeHtml(divisionStatus(state, d))}">
              <span>${escapeHtml(UNITS[d.type].name)} ${d.id}</span><span>${escapeHtml(pn(d.prov))}${d.fighting ? ' <i class="fight">battle</i>' : d.path.length ? ' <i>moving</i>' : ''}</span>
              <span>${pctTxt(d.str)}</span><span>${Math.round(d.org)}</span><span>${pctTxt(d.eq)}</span></button>`,
          )
          .join('')}
      </div>`;
    const list = this.host.querySelector('.div-list');
    if (list) list.scrollTop = scroll;
    const q = <T extends Element>(s: string) => this.host.querySelector<T>(s);
    q('[data-open-budget]')?.addEventListener('click', () => this.hooks.openBudget());
    q<HTMLInputElement>('[data-auto-defend]')?.addEventListener('change', (e) => {
      const on = (e.target as HTMLInputElement).checked;
      state.orders = state.orders.filter((o) => !(o.kind === 'set_auto_defend' && o.country === c));
      queueOrder(state, { kind: 'set_auto_defend', country: c, on });
      this.hooks.toast(on ? 'Auto-defend on: idle divisions will guard threatened provinces.' : 'Auto-defend off: your divisions only move when you order them.');
    });
    q<HTMLSelectElement>('[data-unit]')?.addEventListener('change', (e) => ((this.unit = (e.target as HTMLSelectElement).value as UnitType), this.update()));
    q<HTMLSelectElement>('[data-loc]')?.addEventListener('change', (e) => (this.loc = Number((e.target as HTMLSelectElement).value)));
    q('[data-recruit]')?.addEventListener('click', () => {
      const pending = state.orders.filter((o) => o.kind === 'recruit' && o.country === c).length;
      if ((cm?.manpower ?? 0) < u.soldiers * (pending + 1)) return this.hooks.toast(`Not enough manpower (${int(cm?.manpower ?? 0)} available)`, true);
      queueOrder(state, { kind: 'recruit', country: c, unit: this.unit, province: this.loc });
      this.hooks.toast(`${u.name} division ordered in ${pn(this.loc)}: ready in ${u.recruitMonths} months.`);
      this.update();
    });
    q('[data-sel-all]')?.addEventListener('click', () => this.hooks.select(divs.map((d) => d.id)));
    this.wireTabs();
    this.host.querySelectorAll<HTMLElement>('[data-div]').forEach((b) =>
      b.addEventListener('click', () => {
        const d = divs.find((x) => x.id === Number(b.dataset.div));
        if (!d) return;
        this.hooks.select([d.id]);
        this.hooks.focus(d.prov);
      }),
    );
  }

  private tabsHtml(): string {
    if (!this.state.navair || !this.hooks.nav) return '';
    const t = (id: MilTab, name: string) => `<button class="mode-btn${this.tab === id ? ' on' : ''}" data-mil-tab="${id}" role="tab">${name}</button>`;
    return `<div class="rs-tabs mil-tabs" role="tablist">${t('army', 'Army')}${t('navy', 'Navy')}${t('air', 'Air force')}${this.state.missiles ? t('strike', 'Strike') : ''}</div>`;
  }

  private wireTabs() {
    this.host.querySelectorAll<HTMLElement>('[data-mil-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        const was = this.tab;
        this.tab = b.dataset.milTab as MilTab;
        if (was === 'strike' && this.tab !== 'strike' && this.strikeUi.cover) ((this.strikeUi.cover = false), this.hooks.strike?.showCover(false));
        this.host.scrollTop = 0;
        this.update();
      }),
    );
  }

  /** Leaving the panel: switch the cover overlay off. */
  closeStrike() {
    if (this.strikeUi.cover) ((this.strikeUi.cover = false), this.hooks.strike?.showCover(false));
  }

  /** Rework 9: the Strike tab (design v0.3 §6.1). */
  private updateStrike() {
    const { state, country: c, world } = this;
    const ui = this.strikeUi;
    // Typing in the salvo box: do not re-render under the player's hands.
    if (this.host.contains(document.activeElement) && (document.activeElement as HTMLElement).matches('[data-st-n], [data-st-range], [data-st-type]')) return;
    const pick = this.hooks.province();
    if (pick !== this.seenProv) {
      this.seenProv = pick;
      if (pick >= 0) {
        const list = missiles.targetsIn(state, c, pick);
        if (list.length) {
          ui.prov = pick;
          const best = list.find((t) => t.kind === 'building' && t.ref === 'air_defence') ?? list.find((t) => t.kind === 'power') ?? list[0];
          ui.key = missiles.targetKey(best);
          this.hooks.strike?.target(pick);
        }
      }
    }
    const scroll = this.host.scrollTop;
    this.host.innerHTML = `<div class="sp-head"><div class="panel-title">Military</div><div class="panel-sub">Missiles and drones: pick a target, a salvo size, read the expected result, launch. Air defence stops part of each salvo; big salvos saturate it.</div></div>${this.tabsHtml()}${strikeTabHtml(state, world, c, ui)}`;
    this.host.scrollTop = scroll;
    this.wireTabs();
    const q = <T extends Element>(sel: string) => this.host.querySelector<T>(sel);
    this.host.querySelectorAll<HTMLElement>('[data-st-mix]').forEach((b) =>
      b.addEventListener('click', () => {
        queueOrder(state, { kind: 'set_missile_mix', country: c, mix: b.dataset.stMix as 'drone' | 'cruise' | 'ballistic' });
        this.update();
      }),
    );
    q('[data-st-cover]')?.addEventListener('click', () => {
      ui.cover = !ui.cover;
      this.hooks.strike?.showCover(ui.cover);
      this.update();
    });
    this.host.querySelectorAll<HTMLElement>('[data-st-target]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.key = b.dataset.stTarget!;
        const p = Number(b.dataset.stProv);
        if (p >= 0) {
          this.hooks.focus(p);
          this.hooks.strike?.target(p);
        }
        this.update();
      }),
    );
    const setN = (v: number) => {
      const max = Math.max(1, state.missiles!.countries[c].stock[ui.type]);
      ui.n = Math.max(1, Math.min(max, Math.round(v) || 1));
    };
    q<HTMLSelectElement>('[data-st-type]')?.addEventListener('change', (e) => {
      ui.type = (e.target as HTMLSelectElement).value as MType;
      setN(ui.n);
      (e.target as HTMLElement).blur();
      this.update();
    });
    q<HTMLInputElement>('[data-st-n]')?.addEventListener('change', (e) => {
      setN(Number((e.target as HTMLInputElement).value));
      (e.target as HTMLElement).blur();
      this.update();
    });
    q<HTMLInputElement>('[data-st-range]')?.addEventListener('change', (e) => {
      setN(Number((e.target as HTMLInputElement).value));
      (e.target as HTMLElement).blur();
      this.update();
    });
    q('[data-st-launch]')?.addEventListener('click', () => {
      const t = missiles.parseTargetKey(ui.key);
      // An order like every other (applied at the start of the next day); the report comes back as a toast.
      queueOrder(state, { kind: 'launch_strike', country: c, target: t, type: ui.type, n: ui.n });
      this.hooks.toast(`Salvo ordered: ${ui.n} ${missiles.MISSILE[ui.type].short.toLowerCase()} at ${missiles.targetLabel(state, t)}. It flies at the start of the next day.`);
      this.update();
    });
    this.host.querySelectorAll<HTMLElement>('[data-st-focus]').forEach((b) => b.addEventListener('click', () => this.hooks.focus(Number(b.dataset.stFocus))));
    q<HTMLElement>('[data-st-alert]')?.addEventListener('click', (e) => {
      queueOrder(state, { kind: 'nuclear_alert', country: c, war: (e.currentTarget as HTMLElement).dataset.stAlert! });
      this.hooks.toast('Nuclear alert ordered: the enemy will grow war-weary, but the whole world will be alarmed.');
      this.update();
    });
  }

  /** Navy and Air tabs. */
  private updateNavAir(scroll: number) {
    const { state, country: c, world } = this;
    const nav = this.hooks.nav!;
    if (this.tab === 'navy') {
      this.host.innerHTML = `<div class="sp-head"><div class="panel-title">Military</div><div class="panel-sub">Fleets fight in sea zones; the side with naval supremacy can land troops, supply islands and blockade the enemy coast.</div></div>${this.tabsHtml()}${navyTabHtml(state, world, c, nav.selFleets(), this.buildZone)}`;
    } else {
      this.host.innerHTML = `<div class="sp-head"><div class="panel-title">Military</div><div class="panel-sub">Air wings defend your sky or fight over one air region at a time (see them on the Sea &amp; air map); air defence shoots down part of the enemy's air power.</div></div>${this.tabsHtml()}${airTabHtml(state, world, c, nav.selWings(), this.buildBase)}`;
    }
    const list = this.host.querySelector('.div-list');
    if (list) list.scrollTop = scroll;
    this.wireTabs();
    const q = <T extends Element>(s: string) => this.host.querySelector<T>(s);
    q('[data-open-budget]')?.addEventListener('click', () => this.hooks.openBudget());
    // Navy.
    q('[data-sel-all-fleets]')?.addEventListener('click', () => nav.selectFleets(state.navair!.fleets.filter((f) => f.country === c).map((f) => f.id)));
    this.host.querySelectorAll<HTMLElement>('[data-fleet]').forEach((row) =>
      row.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-port]')) return;
        const f = state.navair!.fleets.find((x) => x.id === Number(row.dataset.fleet));
        if (!f) return;
        nav.selectFleets([f.id]);
        nav.focusZone(f.days > 0 ? f.to : f.zone);
      }),
    );
    this.host.querySelectorAll<HTMLElement>('[data-port]').forEach((b) =>
      b.addEventListener('click', () => {
        const on = b.dataset.on === '1';
        queueOrder(state, { kind: 'fleet_port', country: c, fleet: Number(b.dataset.port), port: on });
        nav.toast(on ? 'The fleet stays in port: safe, but it does not count for supremacy.' : 'The fleet puts to sea.');
        b.textContent = on ? 'Sail' : 'Port';
        b.dataset.on = on ? '0' : '1';
      }),
    );
    this.host.querySelectorAll<HTMLElement>('[data-zone]').forEach((b) => b.addEventListener('click', () => nav.focusZone(Number(b.dataset.zone))));
    q<HTMLSelectElement>('[data-build-zone]')?.addEventListener('change', (e) => (this.buildZone = Number((e.target as HTMLSelectElement).value)));
    q('[data-build-fleet]')?.addEventListener('click', () => {
      const z = Number(q<HTMLSelectElement>('[data-build-zone]')!.value);
      queueOrder(state, { kind: 'build_fleet', country: c, zone: z });
      nav.toast(`New fleet ordered in ${state.navair!.zones[z].name}: paid from Procurement, ready in a year.`);
      this.update();
    });
    // Air.
    this.host.querySelectorAll<HTMLElement>('[data-sel-wing]').forEach((b) =>
      b.addEventListener('click', () => {
        const w = state.navair!.wings.find((x) => x.id === Number(b.dataset.selWing));
        if (!w) return;
        nav.selectWings([w.id]);
        nav.focus(w.base);
      }),
    );
    const apply = (id: number, mission: AirMission, target: string | null, zone: number) => {
      const why = orderMission(state, c, id, mission, target, zone);
      const w = state.navair!.wings.find((x) => x.id === id);
      if (why) nav.toast(why, true);
      else nav.toast(`${w?.name ?? 'Air wing'}: ${mission === 'defend' ? 'defends home' : mission === 'naval' ? `naval patrol over ${state.navair!.zones[zone].name}` : `${mission === 'strike' ? 'strikes' : 'fights for the sky over'} ${world.countryById.get(target ?? '')?.name ?? target}`} (from tomorrow)`);
    };
    this.host.querySelectorAll<HTMLSelectElement>('[data-mission]').forEach((sel) =>
      sel.addEventListener('change', () => {
        const id = Number(sel.dataset.mission);
        const m = sel.value as AirMission;
        const en = [...navairEnemies(state, c)].sort();
        const w = state.navair!.wings.find((x) => x.id === id)!;
        const r = w.region ?? -1;
        if (state.navair!.provRegion && m !== 'naval' && r >= 0 && !navairSim.regionMissionBlock(state, c, m, r) && navairSim.regionInRange(state, w, r)) {
          // Rework 7c: keep the wing over its region with the new mission.
          const why = orderMission(state, c, id, m, null, -1, r);
          if (why) nav.toast(why, true);
          else nav.toast(`${w.name}: ${m === 'defend' ? 'defends' : m === 'strike' ? 'ground support over' : 'fights for the sky over'} ${state.navair!.regions![r].name} (from tomorrow)`);
        } else if (m === 'superiority' || m === 'strike') {
          const t = en.find((x) => x === w.target) ?? en.find((x) => navairInRange(state, w, x)) ?? en[0] ?? null;
          apply(id, m, t, -1);
        } else if (m === 'naval') {
          const zs = navairZonesFor(state, c);
          const z = zs.find((x) => navairZoneInRange(state, w, x)) ?? zs[0] ?? -1;
          apply(id, m, null, z);
        } else apply(id, 'defend', null, -1);
      }),
    );
    this.host.querySelectorAll<HTMLSelectElement>('[data-target]').forEach((sel) =>
      sel.addEventListener('change', () => {
        const id = Number(sel.dataset.target);
        const w = state.navair!.wings.find((x) => x.id === id)!;
        const mSel = this.host.querySelector<HTMLSelectElement>(`[data-mission="${id}"]`);
        const m = (mSel?.value ?? w.mission) as AirMission;
        if (sel.value.startsWith('z')) apply(id, 'naval', null, Number(sel.value.slice(1)));
        else apply(id, m, sel.value, -1);
      }),
    );
    // Rework 7c: air regions.
    this.host.querySelectorAll<HTMLSelectElement>('[data-region]').forEach((sel) =>
      sel.addEventListener('change', () => {
        const id = Number(sel.dataset.region);
        const w = state.navair!.wings.find((x) => x.id === id)!;
        const mSel = this.host.querySelector<HTMLSelectElement>(`[data-mission="${id}"]`);
        const m = (mSel?.value ?? w.mission) as AirMission;
        const r = Number(sel.value);
        const why = orderMission(state, c, id, m, null, -1, r);
        if (why) nav.toast(why, true);
        else nav.toast(`${w.name}: ${m === 'defend' ? 'defends' : m === 'strike' ? 'ground support over' : 'fights for the sky over'} ${state.navair!.regions![r].name} (from tomorrow)`);
        this.update();
      }),
    );
    this.host.querySelectorAll<HTMLElement>('[data-air-region]').forEach((b) => b.addEventListener('click', () => nav.openRegion?.(Number(b.dataset.airRegion))));
    q<HTMLSelectElement>('[data-build-base]')?.addEventListener('change', (e) => (this.buildBase = Number((e.target as HTMLSelectElement).value)));
    q('[data-build-wing]')?.addEventListener('click', () => {
      const p = Number(q<HTMLSelectElement>('[data-build-base]')!.value);
      queueOrder(state, { kind: 'build_wing', country: c, province: p });
      nav.toast(`New air wing ordered at ${state.provinces[p]?.econ?.name ?? 'the base'}: paid from Procurement, ready in 6 months.`);
      this.update();
    });
  }
}

/** Queues move orders for the selected divisions. Returns a message for the toast. */
export function orderMove(state: GameState, c: string, ids: number[], target: number, world?: WorldData): { text: string; bad: boolean; paths: number[][] } {
  const mil = state.military;
  if (!mil) return { text: 'War is not enabled in this game', bad: true, paths: [] };
  let ok = 0;
  const paths: number[][] = [];
  for (const id of ids) {
    const d = mil.divisions.find((x) => x.id === id && x.country === c);
    if (!d) continue;
    if (d.prov === target) continue;
    const path = findPath(state, c, d.prov, target);
    if (!path) continue;
    state.orders = state.orders.filter((o) => !(o.kind === 'move_division' && o.division === id));
    queueOrder(state, { kind: 'move_division', country: c, division: id, province: target });
    paths.push([d.prov, ...path]);
    ok++;
  }
  const name = state.provinces[target]?.econ?.name ?? 'there';
  if (ok === 0) return { text: noRouteReason(state, c, target, name, world), bad: true, paths };
  return { text: `${ok} division${ok === 1 ? '' : 's'} ordered to ${name}`, bad: false, paths };
}

/** Why a move has no route, in words (the war may not have started yet, no war at all, or no way there). */
export function noRouteReason(state: GameState, c: string, target: number, name: string, world?: WorldData): string {
  const ctrl = state.provinces[target]?.controller ?? '';
  const who = world ? nameOf(world, ctrl) : ctrl;
  const friends = friendSet(state, c);
  if (!friends.has(ctrl) && !atWarWith(state, c, ctrl)) {
    if (state.orders.some((o) => o.kind === 'declare_war' && o.country === c))
      return `No route to ${name} yet: the war starts when the game runs (the next day). Unpause, then give the order again.`;
    const j = state.military?.justifications.find((x) => x.country === c && x.target === ctrl);
    if (j) return `No route to ${name}: you are not at war with ${who}. Your justification is ready ${j.readyDay > state.day ? `in ${j.readyDay - state.day} days` : 'now'}; then declare war in the War panel (W).`;
    return `No route to ${name}: you are not at war with ${who}. Declare war first (War panel, W).`;
  }
  return `No route to ${name}: units move only through land you or your allies hold, by short sea crossings, or into an enemy province next to it.${state.navair ? ' Sea crossings are closed where the enemy has naval supremacy: send your fleets there first (Military panel, Navy tab).' : ''}`;
}

// ---------------------------------------------------------------- War panel (W)

export interface WarHooks {
  openPeace: (warId: string) => void;
  /** Rework 8: look at a province (battle reports, war goals). */
  focus?: (prov: number) => void;
  toast: (text: string, bad?: boolean) => void;
  /** Stage 5: a war without justification first shows its costs (and needs a confirmation). */
  confirmDeclare?: (target: string) => void;
  /** Rework 9: open the Military panel's Strike tab. */
  openStrike?: () => void;
}

export class WarPanel implements SidePanel {
  readonly id = 'war';
  private justifyTarget = '';
  private reason: WarReason = 'claim';
  private declareTarget = '';
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
    private readonly world: WorldData,
    private readonly hooks: WarHooks,
  ) {
    this.update();
  }

  /** Neighbours first (by land or sea), then everyone else, by name. */
  private targets(): string[] {
    const { state, country: c } = this;
    const mil = state.military!;
    const near = new Set<string>();
    for (const i of state.countries[c].econ!.provinces) for (const [q] of mil.map.nb[i] ?? []) near.add(state.provinces[q].owner);
    near.delete(c);
    // Allies and fellow EU members cannot be attacked (end the pact first), so they are not offered as targets.
    const all = Object.keys(state.countries).filter((x) => x !== c && state.countries[x].econ && !treatyBar(state, c, x));
    const by = (a: string, b: string) => nameOf(this.world, a).localeCompare(nameOf(this.world, b));
    return [...all.filter((x) => near.has(x)).sort(by), ...all.filter((x) => !near.has(x)).sort(by)];
  }

  update() {
    const { state, country: c, world } = this;
    const mil = state.military;
    if (!mil) {
      this.host.innerHTML = '<div class="sp-head"><div class="panel-title">War</div><div class="panel-sub">War is not enabled in this game (no war map).</div></div>';
      return;
    }
    const nm = (x: string) => escapeHtml(nameOf(world, x));
    const wars = playerWars(state, c);
    const allies = militaryAllies(state, c);
    const targets = this.targets();
    if (!targets.includes(this.justifyTarget)) this.justifyTarget = targets[0] ?? '';
    if (!targets.includes(this.declareTarget)) this.declareTarget = mil.justifications.find((j) => j.country === c)?.target ?? targets[0] ?? '';
    const offers = mil.offers.filter((o) => o.to === c);
    const queued = (k: Order['kind'], target?: string) => state.orders.some((o) => o.kind === k && o.country === c && (!target || (o as { target?: string }).target === target));
    const myJust = mil.justifications.filter((j) => j.country === c);
    const dT = this.declareTarget;
    const justified = myJust.some((j) => j.target === dT && j.readyDay <= state.day);
    const targetAllies = dT ? militaryAllies(state, dT).filter((a) => a !== c && !allies.includes(a)) : [];
    const appr = justified ? MIL.declareApproval.justified : MIL.declareApproval.unjustified;
    const stab = justified ? MIL.declareStability.justified : MIL.declareStability.unjustified;
    const opts = (sel: string) => targets.map((t) => `<option value="${t}" ${t === sel ? 'selected' : ''}>${nm(t)}</option>`).join('');
    const occ = (holders: string[], owners: string[]) => state.provinces.filter((p) => owners.includes(p.owner) && holders.includes(p.controller) && p.owner !== p.controller).length;
    const genQ = [...state.orders].reverse().find((o) => o.kind === 'set_generals' && o.country === c) as { on: boolean } | undefined;
    const generalsOn = genQ ? genQ.on : mil.countries[c]?.generals !== false;
    const battles = (mil.log ?? []).filter((b) => isFriend(state, c, b.winner) || isFriend(state, c, b.loser)).slice(-50).reverse();

    this.host.innerHTML = `
      <div class="sp-head"><div class="panel-title">War</div>
        <div class="panel-sub">Wars, allies, justifying and declaring war, and peace.</div></div>
      ${
        offers.length
          ? `<div class="sp-sec">Offers to you</div>${offers
              .map((o) => {
                const w = state.wars.find((x) => x.id === o.war);
                const txt = o.kind === 'call_to_arms' ? `${nm(o.from)} calls you to arms in the ${escapeHtml(w?.name ?? 'war')}` : `${nm(o.from)} offers peace: ${escapeHtml(DEALS.find((d) => d.id === o.deal)?.name ?? '')}`;
                return `<div class="war-offer"><span>${txt}</span><span><button class="btn btn-small btn-primary" data-answer="${o.uid}" data-yes="1">Accept</button><button class="btn btn-small" data-answer="${o.uid}" data-yes="0">Decline</button></span></div>`;
              })
              .join('')}`
          : ''
      }
      <div class="sp-sec">Current wars</div>
      ${wars.length ? `<label class="mil-auto" title="On: your generals fight the war like a computer player: they send divisions to the front and attack the war goals when the odds are good (offensives every few months). Your own move orders always come first. Off: your divisions only defend (auto-defend) and move when you order them.">
        <input type="checkbox" data-generals ${generalsOn ? 'checked' : ''}> <span><b>Generals advance</b> · your army attacks on its own (off = hold the line, you give the orders)</span></label>` : ''}
      ${
        wars.length
          ? wars
              .map(({ id, name, mil: m }) => {
                const mine = m.sideA.includes(c) ? m.sideA : m.sideB;
                const theirs = m.sideA.includes(c) ? m.sideB : m.sideA;
                const s = scoreFor(state, m, c);
                const parts = partsFor(state, m, c);
                const myLoss = mine.reduce((t, x) => t + (mil.countries[x]?.lossesTotal ?? 0), 0);
                const theirLoss = theirs.reduce((t, x) => t + (mil.countries[x]?.lossesTotal ?? 0), 0);
                const won = m.sideA.includes(c) ? m.battlesA : m.battlesB;
                const lost = m.sideA.includes(c) ? m.battlesB : m.battlesA;
                const sending = queued('offer_peace');
                return `<div class="war-card">
                  <div class="war-name">${escapeHtml(name)}</div>
                  <div class="war-sides"><span>${mine.map(nm).join(', ')}</span><b>vs</b><span>${theirs.map(nm).join(', ')}</span></div>
                  <div class="war-score" title="${escapeHtml(partsTip(parts))}"><span>War score</span>${scoreBarHtml(parts, true)}<b class="${s >= 0 ? 'good' : 'bad'}">${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(0)}</b></div>
                  ${partsListHtml(parts)}
                  <div class="war-stats">
                    <span>We hold <b>${occ(mine, theirs)}</b> of their provinces</span><span>They hold <b>${occ(theirs, mine)}</b> of ours</span>
                    <span>Battles won/lost <b>${won} / ${lost}</b></span><span>Casualties (all wars): ours <b>${formatPopulation(myLoss)}</b>, theirs <b>${formatPopulation(theirLoss)}</b></span>
                  </div>
                  ${sending ? '<span class="pending">Peace offer sent</span>' : `<button class="btn btn-small" data-peace="${escapeHtml(id)}">Propose peace</button>`}
                  <div class="sp-sec sp-sec-sub">War goals</div>
                  ${goalsHtml(state, m, c, money)}
                  <div class="sp-sec sp-sec-sub">War score by month</div>
                  ${scoreChartHtml(m, c, s)}
                </div>`;
              })
              .join('')
          : '<div class="muted">You are at peace.</div>'
      }
      ${battles.length ? `<div class="sp-sec">Battle reports (last ${battles.length})</div><div class="br-list">${battles.map((b) => battleRowHtml(state, world, b, (x) => isFriend(state, c, x))).join('')}</div>` : ''}
      ${(() => {
        const st = (state.missiles?.log ?? []).filter((r) => r.by === c || isFriend(state, c, r.target) || isFriend(state, c, r.by)).slice(-15).reverse();
        return st.length ? `<div class="sp-sec">Strike reports (last ${st.length}) <button class="link-btn" data-open-strike>Strike tab</button></div><div class="st-log">${st.map((r) => reportLine(state, world, r, c)).join('')}</div>` : '';
      })()}
      <div class="sp-sec">Allies (defence pacts)</div>
      <div class="war-allies">${allies.length ? allies.map(nm).join(', ') : '<span class="muted">No military allies.</span>'}</div>
      <div class="sp-sec">Justify a war</div>
      <div class="rec-cost muted">Allies and treaty partners are not listed: end the defence pact first.</div>
      <div class="rec-form">
        <label>Target <select data-jtarget>${opts(this.justifyTarget)}</select></label>
        <label>Reason <select data-reason>${REASONS.map((r) => `<option value="${r.id}" ${r.id === this.reason ? 'selected' : ''}>${r.name}</option>`).join('')}</select></label>
      </div>
      <div class="rec-cost">Takes ${MIL.justifyDays} days. A justified war costs much less approval and no stability.</div>
      ${queued('justify_war', this.justifyTarget) ? '<span class="pending">Queued</span>' : `<button class="btn btn-small" data-justify>Justify war</button>`}
      ${myJust
        .map((j) => {
          const done = Math.min(1, (state.day - j.startDay) / Math.max(1, j.readyDay - j.startDay));
          return `<div class="just-row"><span>${nm(j.target)} (${escapeHtml(REASONS.find((r) => r.id === j.reason)?.name ?? j.reason)})</span><div class="ws-bar prog"><i style="width:${Math.round(done * 100)}%"></i></div><b>${done >= 1 ? 'Ready' : `${Math.max(0, j.readyDay - state.day)} days`}</b></div>`;
        })
        .join('')}
      <div class="sp-sec">Declare war</div>
      <div class="rec-form"><label>Target <select data-dtarget>${opts(dT)}</select></label></div>
      ${dT && atWarWith(state, c, dT) ? '' : `<div class="declare-cost ${justified ? '' : 'bad'}">
        <div>${justified ? 'Justified war' : 'No justification'}: approval ${appr} (all groups, 12 months)${stab ? `, stability ${stab}` : ''}</div>
        <div>Relations ${justified ? `${MIL.declareRelations.everyoneJustified} with every country (${MIL.declareRelations.everyoneJustified + MIL.declareRelations.targetFriends} with their friends)` : `${MIL.declareRelations.everyone} with every country`}${targetAllies.length ? `, ${MIL.declareRelations.targetAllies} with their allies` : ''} · now with ${nm(dT)}: ${dT ? relation(state, c, dT).toFixed(0) : '0'}</div>
        ${targetAllies.length ? `<div>Their allies will join: ${targetAllies.slice(0, 8).map(nm).join(', ')}${targetAllies.length > 8 ? ` and ${targetAllies.length - 8} more` : ''}</div>` : `<div>No defence pacts will pull others in.</div>`}
      </div>`}
      ${dT && atWarWith(state, c, dT) ? '<span class="muted">Already at war.</span>' : queued('declare_war', dT) ? '<span class="pending">Queued</span>' : `<button class="btn btn-small btn-danger" data-declare>Declare war</button>`}`;

    const q = <T extends Element>(s: string) => this.host.querySelector<T>(s);
    q<HTMLSelectElement>('[data-jtarget]')?.addEventListener('change', (e) => ((this.justifyTarget = (e.target as HTMLSelectElement).value), this.update()));
    q<HTMLSelectElement>('[data-reason]')?.addEventListener('change', (e) => (this.reason = (e.target as HTMLSelectElement).value as WarReason));
    q<HTMLSelectElement>('[data-dtarget]')?.addEventListener('change', (e) => ((this.declareTarget = (e.target as HTMLSelectElement).value), this.update()));
    q<HTMLInputElement>('[data-generals]')?.addEventListener('change', (e) => {
      const on = (e.target as HTMLInputElement).checked;
      state.orders = state.orders.filter((o) => !(o.kind === 'set_generals' && o.country === c));
      queueOrder(state, { kind: 'set_generals', country: c, on });
      this.hooks.toast(on ? 'Generals advance: your army attacks the war goals on its own.' : 'Generals hold: your divisions defend and wait for your orders.');
    });
    this.host.querySelectorAll<HTMLElement>('[data-focus-prov]').forEach((el) => el.addEventListener('click', () => this.hooks.focus?.(Number(el.dataset.focusProv))));
    q('[data-justify]')?.addEventListener('click', () => {
      queueOrder(state, { kind: 'justify_war', country: c, target: this.justifyTarget, reason: this.reason });
      this.hooks.toast(`Justifying a war on ${nameOf(world, this.justifyTarget)}: ready in ${MIL.justifyDays} days.`);
      this.update();
    });
    q('[data-declare]')?.addEventListener('click', () => {
      if (!justified && this.hooks.confirmDeclare) return this.hooks.confirmDeclare(dT);
      queueOrder(state, { kind: 'declare_war', country: c, target: dT });
      this.hooks.toast(`War on ${nameOf(world, dT)} declared: it starts when the game runs.`);
      this.update();
    });
    this.host.querySelectorAll<HTMLElement>('[data-peace]').forEach((b) => b.addEventListener('click', () => this.hooks.openPeace(b.dataset.peace!)));
    this.host.querySelector('[data-open-strike]')?.addEventListener('click', () => this.hooks.openStrike?.());
    this.host.querySelectorAll<HTMLElement>('.st-log [data-st-focus]').forEach((b) => b.addEventListener('click', () => this.hooks.focus?.(Number(b.dataset.stFocus))));
    this.host.querySelectorAll<HTMLElement>('[data-answer]').forEach((b) =>
      b.addEventListener('click', () => {
        queueOrder(state, { kind: 'answer_offer', country: c, uid: Number(b.dataset.answer), accept: b.dataset.yes === '1' });
        this.hooks.toast(b.dataset.yes === '1' ? 'Accepted.' : 'Declined.');
        b.closest('.war-offer')?.remove();
      }),
    );
  }
}

// ---------------------------------------------------------------- peace dialog

/** What each deal means and whether the other side would likely say yes (same rules as the AI). */
/** Peace options cost above this share of the player's GDP get a red warning and need a second click. */
export const PEACE_WARN_SHARE = 0.1;

export function peaceOptions(state: GameState, warId: string, c: string, world: WorldData): { id: PeaceDeal; name: string; what: string; likely: boolean; cost: number }[] {
  const w = state.wars.find((x) => x.id === warId);
  const m = w?.mil;
  if (!m) return [];
  const fromSide = m.sideA.includes(c) ? 'A' : 'B';
  const other = fromSide === 'A' ? 'B' : 'A';
  const to = fromSide === 'A' ? m.sideB[0] : m.sideA[0];
  const s = scoreFor(state, m, c);
  const mine = fromSide === 'A' ? m.sideA : m.sideB;
  const theirs = fromSide === 'A' ? m.sideB : m.sideA;
  const held = (h: string[], o: string[]) => state.provinces.filter((p) => o.includes(p.owner) && h.includes(p.controller) && p.owner !== p.controller).length;
  const gdp = (x: string) => state.countries[x]?.econ?.gdp ?? 0;
  return DEALS.map(({ id, name }) => {
    const winner = id === 'white_peace' ? null : id === 'ceasefire' ? holderSide(state, m) : s < 0 ? other : fromSide;
    const weWin = winner === fromSide;
    let what = '';
    let cost = 0;
    const myGdp = Math.max(1, gdp(c));
    const pctOf = (v: number) => `${Math.round((v / myGdp) * 100)}% of your economy`;
    if (id === 'white_peace') what = 'Everyone goes home; occupied land goes back to its owner.';
    else if (id === 'ceasefire') {
      const ours = held(mine, theirs);
      const lost = held(theirs, mine);
      what = `The fighting stops on today's lines. Occupied land stays occupied (you hold ${ours}, they hold ${lost}), but nobody gives up land on paper.`;
    }
    else if (id === 'take_occupied') {
      const n = weWin ? held(mine, theirs) : held(theirs, mine);
      const pl = `${n} province${n === 1 ? '' : 's'}`;
      if (n === 0) {
        const back = weWin ? held(theirs, mine) : 0;
        what = back > 0 ? `You hold none of their land, so nothing changes hands for good: the ${back} province${back === 1 ? '' : 's'} they hold go back to you (like a white peace).` : 'Nobody holds enemy land, so this ends the war like a white peace.';
      }
      else if (weWin) what = `We keep the ${pl} we hold.`;
      else {
        const lost = state.provinces.filter((p) => p.owner === c && theirs.includes(p.controller)).reduce((a, p) => a + (p.econ?.gdp ?? 0), 0);
        cost = lost / myGdp;
        what = `You give up ${pl} (${money(lost)} GDP, ${pctOf(lost)}) for good.`;
      }
    } else {
      const payer = weWin ? to : c;
      const per = (MIL.reparationsShareGdp * gdp(payer)) / 12;
      if (!weWin) cost = (per * MIL.reparationsMonths) / myGdp;
      what = weWin
        ? `${nameOf(world, payer)} pays ${money(per)} a month for ${MIL.reparationsMonths} months.`
        : `You pay ${money(per)} a month for ${MIL.reparationsMonths} months (${money(per * MIL.reparationsMonths)} in total, ${pctOf(per * MIL.reparationsMonths)}).`;
    }
    return { id, name, what, likely: aiAccepts(state, m, to, id, winner), cost };
  });
}

export function peaceDialogHtml(state: GameState, warId: string, c: string, world: WorldData): string {
  const w = state.wars.find((x) => x.id === warId);
  const m = w?.mil;
  if (!w || !m) return '';
  const s = scoreFor(state, m, c);
  const to = m.sideA.includes(c) ? m.sideB[0] : m.sideA[0];
  return `<div class="ev-dialog peace-dialog" role="dialog" aria-label="Propose peace">
    <div class="stat-label">Propose peace · war score ${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(0)}</div>
    <div class="ev-title">${escapeHtml(w.name)}</div>
    <p class="ev-text">Choose the terms to offer ${escapeHtml(nameOf(world, to))}. They decide by the war score: the better the war goes for you, the more they accept.</p>
    <div class="ev-opts">${peaceOptions(state, warId, c, world)
      .map((o) => {
        const danger = o.cost >= PEACE_WARN_SHARE - 1e-9;
        return `<button class="ev-opt${danger ? ' danger' : ''}" data-deal="${o.id}" ${danger ? 'data-danger' : ''}><b>${escapeHtml(o.name)}</b><span>${escapeHtml(o.what)} <i class="${o.likely ? 'good' : 'bad'}">${o.likely ? 'Likely accepted' : 'Likely refused'}</i></span>${
          danger ? `<span class="danger-note">Warning: this costs you about ${Math.round(o.cost * 100)}% of your GDP. Click again to confirm.</span>` : ''
        }</button>`;
      })
      .join('')}</div>
    <div class="ev-foot"><span class="muted">The answer comes when the game runs (the next day).</span><button class="btn btn-ghost btn-small" data-cancel-peace>Cancel</button></div>
  </div>`;
}

/** Same friend test as the engine (used to decide who a battle result is "ours"). */
export function isFriend(state: GameState, a: string, b: string): boolean {
  return friendSet(state, a).has(b);
}
