// In-game interface: top bar (nation, date, pause and speed, key numbers, save), the left panel rail
// (Budget, Taxes, Economy, Projects), the province panel with the project picker, map modes and the
// monthly report. The UI only reads the game state; every action is an order (see actions.ts).

import type { WorldData } from '../data/world';
import type { ProvinceProps } from '../data/types';
import { SPEED_NAMES, type Speed } from '../sim/clock';
import { provinceSlots, queueOrder, resources as RS, usedSlotTypes, type AirMission, type GameState, type PeaceDeal, type WarReason } from '../sim';
import { BuildPanel, builtHereText, infraBarsHtml } from './build';
import { countryCardHtml, type LiveCountryNumbers } from './countryCard';
import { escapeHtml, formatArea, formatPopulation } from './format';
import { INFRA_VIEWS, MAP_MODES, PROJECT_COLOURS, RAMP_CSS, formatModeValue, getInfraView, legendFor, modeColours, provinceValue, setInfraView, type InfraView, type MapMode } from './mapModes';
import { BudgetPanel, EconomyPanel, TaxesPanel, projectRowsHtml, wireCancelButtons, type PanelId, type SidePanel } from './panels';
import { audio } from '../audio/engine';
import { soundMenuHtml, syncSoundControls, watchSoundControls, wireSoundMenu } from './sound';
import { buildReport, money, takeSnapshot, type MonthlyReport, type Snapshot } from './report';
import { battleToastText, frontView, topWarHtml, warBulletin } from './warView';
import { coverColours, strikeMarks, strikeToast } from './strike';
import { MilitaryPanel, WarPanel, battleProvinces, isFriend, militaryColours, orderMove, peaceDialogHtml, provinceMilitaryHtml, unitChips } from './military';
import { friendSet } from '../sim/military/map';
import type { AirRegionView, AttackArrowView, FleetLine, NavalMarker, UnitChip, ZoneMarker } from '../map/MapView';
import { airRegionPanelHtml, airRegionView } from './airRegions';
import { fleetRoutes, navalColours, navalLegendHtml, navalMarkers, nearestZone, orderFleets, orderMission, provinceNavalHtml, seaPanelHtml, useSeaShapes, zoneMarkers } from './navair';
import { DiplomacyPanel, declareWarnHtml, diploCardHtml, diplomacyColours, diplomacyLegendHtml, signed, tickerDiploNews, wireDiploCard } from './diplomacy';
import { relationValue } from '../sim/diplomacy/relations';
import { ResearchPanel, researchIdle } from './research';
import { TradePanel, provinceResourcesHtml, tradeLines } from './trade';
import type { SiteMarker, TradeLine } from '../map/MapView';
import { orderBuildSite, provinceSitesHtml, siteLegendHtml, siteMarkers, sitePanelHtml, siteTooltipHtml, siteUpgradeHtml } from './sites';
import { PANEL_KEYS } from './keys';
import { DeskPanel, deskWaiting } from './desk';
import { battlesNearCapital, electionSoon } from './autoslow';
import { helpHtml } from './tutorial';
import { LawsPanel, PoliticsPanel, chooseEvent, electionPopupHtml, gameOverHtml, electionResult, eventPopupHtml, lastNewsSeq, newsSince, playerPendingEvent } from './politics';

export interface GameUiActions {
  onTogglePause(): void;
  onSpeed(speed: Speed): void;
  onExitToMenu(): void;
  onZoom(factor: number): void;
  onWorldView(): void;
  onFocusHome(): void;
  onClosePanel(): void;
  onSave(): void;
  onMapMode(colours: (number | null)[] | null, stripes?: (number | null)[]): void;
  /** Stage 4: unit chips, battle markers and planned paths for the map. */
  onUnits(chips: UnitChip[], battles: number[], paths: number[][]): void;
  /** Rework 9: strikes of the last days (gold = yours, red = against your side) and the chosen target (−1 = none). */
  onStrikes?(marks: { prov: number; ours: boolean }[], target: number): void;
  /** Rework 8: the front line (pairs of provinces held by enemies) and attack arrows. */
  onFront?(pairs: [number, number][], arrows: AttackArrowView[]): void;
  /** Stage 6: fleet and air wing markers, sea zone discs, fleet routes. */
  onNaval(markers: NavalMarker[], zones: ZoneMarker[], lines: FleetLine[]): void;
  /** Stage 6 step 3: trade routes (Resources map mode). */
  onTradeLines(lines: TradeLine[]): void;
  /** Rework 7c: air regions (Sea & air mode; null = hidden). */
  onAirRegions?(view: AirRegionView | null): void;
  /** Rework 5c: resource site icons (Resources map mode; empty = none) and the selected site (−1 = none). */
  onSites?(markers: SiteMarker[], selected: number): void;
  /** Stage 6: look at a sea zone (lon/lat). */
  onFocusPoint(lon: number, lat: number): void;
  /** Stage 4: live owners/controllers (occupation stripes on the political map). */
  onOwnership(owner: string[], controller: string[]): void;
  onFocusProvince(province: number): void;
  /** Pause the game (used by the monthly report). */
  onPause(): void;
  /** Rework item 2 (auto-slow): something needs attention; drop speeds 3-5 to normal. */
  onAutoSlow?(reason: string): void;
  /** Resume the game (after a popup that paused it closes). */
  onResume(): void;
  isPaused(): boolean;
  /** Rework 6c: start a new game with the same country (game-over screen). */
  onRestart?(): void;
  /** Stage 6 step 4: (re)start the guided tutorial (from the help overlay or the game menu). */
  onTutorial?(): void;
  /** Label of the tutorial button (e.g. "Restart the tutorial"). */
  tutorialLabel?(): string;
  /** Show a gold dot on the "?" button (first game, tutorial not seen). */
  helpHint?: boolean;
}

const POP_BASIS: Record<string, string> = {
  grid: 'GHSL 2025 population grid, scaled to the national total',
  official: 'official province figures, scaled to the national total',
  area: 'spread by area (estimated)',
  national: 'national figure (one-province country)',
};
const GDP_BASIS: Record<string, string> = {
  subnational: 'reported regional GDP (Kummu et al.), scaled to World Bank GDP',
  modelled: 'modelled from gridded GDP (Kummu et al.), scaled to World Bank GDP',
  population: 'population share (estimated)',
  national: 'national GDP (World Bank 2024)',
};

const PANELS: { id: PanelId; name: string; key: string }[] = PANEL_KEYS.map((p) => ({ id: p.panel, name: p.name, key: p.key.toUpperCase() }));

/** Rework item 2: auto-slow setting (design v0.3 §1.2), on unless turned off in the game menu. */
function readAutoSlow(): boolean {
  try {
    return localStorage.getItem('daulat.autoSlow') !== '0';
  } catch {
    return true;
  }
}

function readAutoPause(): boolean {
  try {
    return localStorage.getItem('daulat.reportPause') !== '0';
  } catch {
    return true;
  }
}

export class GameUi {
  private dateEl!: HTMLElement;
  private pauseBtn!: HTMLButtonElement;
  private speedBtns: HTMLButtonElement[] = [];
  private panel!: HTMLElement;
  private side!: HTMLElement;
  private tooltip!: HTMLElement;
  private menu!: HTMLElement;
  private statsEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private reportEl!: HTMLElement;
  private badgeEl!: HTMLElement;
  private lastReport: { report: MonthlyReport; date: string } | null = null;
  /** The province panel is hidden while the report needs its space (restored on close). */
  private infoHiddenByReport = false;
  private readonly onResize = () => this.layoutReport();
  private legendEl!: HTMLElement;
  private sidePanel: SidePanel | null = null;
  private province = -1;
  /** Rework 5c: the site shown in the info panel (−1 = the province view). */
  private site = -1;
  /** Rework 7b: sea area open in the info panel (−1 = none). */
  private seaZone = -1;
  /** Rework 7c: the air region open in the panel (−1 = none). */
  private airRegion = -1;
  private mode: MapMode = 'political';
  private snapshot: Snapshot;
  private autoPause = readAutoPause();
  private autoSlow = readAutoSlow();
  private toastTimer = 0;
  private modalEl!: HTMLElement;
  private deskSeen = 0;
  private deskUidSeen = 0;
  private warsSeen = 0;
  /** Rework item 2b: the election month already warned about, and battle provinces near the capital last seen. */
  private electionWarned: number | null = null;
  private capitalBattles = new Set<number>();
  private eventBadgeEl!: HTMLElement;
  private tickerEl!: HTMLElement;
  /** What the popup shows now: a player event (by uid) or an election result. */
  private modal: { kind: 'event'; uid: number } | { kind: 'election' } | { kind: 'gameover' } | { kind: 'peace'; war: string } | { kind: 'declare'; target: string } | null = null;
  /** Stage 5: what the diplomacy screens last showed (redrawn when it changes). */
  private diploKey = '';
  private justifyReason: WarReason = 'claim';
  /** The ticker shows diplomacy news: a click opens the Diplomacy panel instead of Politics. */
  private tickerDiplo = false;
  /** Stage 4: selected divisions (ids) and the paths of move orders not applied yet. */
  private selected = new Set<number>();
  /** Stage 6: selected fleets and air wings (ids). */
  private selFleets = new Set<number>();
  private selWings = new Set<number>();
  private navSeen = 0;
  /** Rework 9: last strike report seen, the defence-cover overlay and the chosen strike target's province. */
  private strikeSeen = 0;
  private strikeCover = false;
  private strikeProv = -1;
  private pendingPaths = new Map<number, number[]>();
  private battleSeen = 0;
  /** The player's provinces held by others / under attack at the last check (for warnings). */
  private lostSeen = new Set<number>();
  private attackedSeen = new Set<number>();
  private warBadgeEl!: HTMLElement;
  private lastEvent: GameState['events'][number] | null = null;
  private controlKey = '';
  /** The game was running when the popup opened (it resumes when the popup closes). */
  private modalPaused = false;
  /** Rework 6c: the game-over screen (after "flee") was shown once. */
  private gameOverShown = false;
  /** Events the player closed without choosing (shown as a badge, not reopened by themselves). */
  /** Seq of the newest political news already seen (the rest is new: election popups and the ticker). */
  private newsSeen = 0;
  private electionQueue: { day: number; kind: string; text: string }[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly world: WorldData,
    private readonly state: GameState,
    private readonly playerId: string,
    private readonly actions: GameUiActions,
  ) {
    this.snapshot = takeSnapshot(state, playerId);
    this.newsSeen = lastNewsSeq(state.politics?.news ?? []);
    this.render();
    this.updateStats();
    this.updateRailHints();
    this.layoutModes();
    this.updateTicker();
    this.checkPolitics();
    this.battleSeen = state.military?.logSeq ?? 0;
    this.deskSeen = state.desk?.stats.arrived ?? 0;
    this.deskUidSeen = Math.max(0, ...(state.desk?.cards ?? []).map((c) => c.uid));
    this.warsSeen = state.countries[playerId]?.econ?.wars.length ?? 0;
    this.electionWarned = electionSoon(state, playerId);
    this.capitalBattles = new Set(battlesNearCapital(state, playerId));
    this.navSeen = state.navair?.logSeq ?? 0;
    this.strikeSeen = state.missiles?.seq ?? 0;
    this.lostSeen = this.lostNow();
    this.attackedSeen = this.attackedNow();
    this.lastEvent = state.events[state.events.length - 1] ?? null;
    this.syncMilitary(true);
  }

  private render() {
    // Rework 7a: real sea-area shapes for the Sea & air map mode and right-click targets.
    useSeaShapes(this.world.military?.seaAreas?.shapes);
    const c = this.world.countryById.get(this.playerId)!;
    this.root.innerHTML = `
      <div class="screen game-screen">
        <header class="topbar">
          <button class="tb-nation" data-home title="Show ${escapeHtml(c.name)} on the map">
            <span class="flag-swatch" style="--flag:${c.colour}"></span>
            <span class="tb-nation-text">
              <span class="tb-name">${escapeHtml(c.name)}</span>
              <span class="tb-leader">${escapeHtml(c.leader.name ?? c.leader.title)}</span>
            </span>
          </button>
          <div class="tb-time">
            <button class="tb-pause" data-pause aria-label="Pause or resume (Space)" title="Pause / resume (Space)"></button>
            <div class="tb-date" aria-live="polite"></div>
            <div class="tb-speeds" role="group" aria-label="Game speed">
              ${[1, 2, 3, 4, 5].map((s) => `<button class="speed" data-speed="${s}" title="Speed ${s}: ${SPEED_NAMES[s as Speed]} (key ${s})" aria-label="Speed ${s}"><span></span></button>`).join('')}
            </div>
          </div>
          <div class="tb-right">
            <div class="tb-warslot" data-warbar></div>
            <div class="tb-stats" data-stats></div>
            <button class="tb-sound" data-sound aria-label="Sound on or off (Shift+M)"></button>
            <button class="tb-help${this.actions.helpHint ? ' tb-help-new' : ''}" data-help title="Help and keyboard shortcuts (?)" aria-label="Help and keyboard shortcuts">?</button>
            <button class="btn btn-ghost btn-small" data-save title="Save the game">Save</button>
            <button class="btn btn-ghost btn-small" data-menu>Menu</button>
          </div>
        </header>
        <div class="game-menu hidden">
          <button class="btn" data-resume>Resume</button>
          <button class="btn" data-menu-save>Save game</button>
          ${this.actions.onTutorial ? '<button class="btn" data-menu-tutorial>Tutorial</button>' : ''}
          <label class="check"><input type="checkbox" data-autopause ${this.autoPause ? 'checked' : ''}/> Pause when the monthly report opens</label>
          <label class="check"><input type="checkbox" data-autoslow ${this.autoSlow ? 'checked' : ''}/> Slow to normal speed when something urgent happens</label>
          ${soundMenuHtml()}
          <button class="btn" data-exit>Exit to main menu</button>
        </div>
        <nav class="rail" aria-label="Government panels">
          ${PANELS.map((p) => `<button class="rail-btn" data-panel="${p.id}" title="${p.name} (${p.key})"><span class="rail-ico rail-${p.id}"></span>${p.name}</button>`).join('')}
        </nav>
        <aside class="panel side-panel hidden"><button class="panel-close" data-close-side aria-label="Close panel" title="Close (Esc)">×</button><div class="side-body"></div></aside>
        <aside class="panel info-panel hidden" aria-live="polite"></aside>
        <div class="map-controls">
          <button class="mc" data-zoom-in title="Zoom in (+)" aria-label="Zoom in">+</button>
          <button class="mc" data-zoom-out title="Zoom out (−)" aria-label="Zoom out">−</button>
          <button class="mc mc-world" data-world title="Whole world (Home)" aria-label="Whole world">◎</button>
        </div>
        <div class="modes">
          <div class="modes-btns" role="group" aria-label="Map mode">
            ${MAP_MODES.map((m) => `<button class="mode-btn${m.id === 'political' ? ' on' : ''}" data-mode="${m.id}" title="${escapeHtml(m.name)}">${escapeHtml(m.short)}</button>`).join('')}
          </div>
          <div class="mode-legend hidden" data-legend></div>
          <button class="news-ticker hidden" data-ticker title="World news: open the Politics panel (G)"></button>
        </div>
        <div class="attribution">Map: Natural Earth · Data: World Bank (CC BY 4.0), IMF, GHSL, Kummu et al.</div>
        <div class="toast hidden" role="status"></div>
        <div class="badges">
          <div class="report-badge war-badge hidden"><button class="rb-open" data-open-war title="Open the War panel"></button><button class="rb-x" data-dismiss-war aria-label="Dismiss" title="Dismiss">×</button></div>
          <div class="report-badge event-badge hidden"><button class="rb-open" data-open-event title="Open the event and decide"></button></div>
          <div class="report-badge hidden"><button class="rb-open" data-open-report title="Open the monthly report"></button><button class="rb-x" data-dismiss-report aria-label="Dismiss" title="Dismiss">×</button></div>
        </div>
        <div class="modal-wrap hidden"></div>
        <div class="help-wrap hidden"></div>
        <div class="report-wrap hidden"></div>
        <div class="tooltip hidden"></div>
      </div>`;
    const q = <T extends Element = HTMLElement>(s: string) => this.root.querySelector<T>(s)!;
    this.dateEl = q('.tb-date');
    this.pauseBtn = q<HTMLButtonElement>('[data-pause]');
    this.speedBtns = [...this.root.querySelectorAll<HTMLButtonElement>('[data-speed]')];
    this.panel = q('.info-panel');
    this.side = q('.side-panel');
    this.tooltip = q('.tooltip');
    this.menu = q('.game-menu');
    this.statsEl = q('[data-stats]');
    this.toastEl = q('.toast');
    this.reportEl = q('.report-wrap');
    this.badgeEl = q('.report-badge:not(.event-badge):not(.war-badge)');
    this.eventBadgeEl = q('.event-badge');
    this.warBadgeEl = q('.war-badge');
    q('[data-open-war]').addEventListener('click', () => {
      this.warBadgeEl.classList.add('hidden');
      if (this.sidePanel?.id !== 'war') this.toggleSidePanel('war');
    });
    q('[data-dismiss-war]').addEventListener('click', () => this.warBadgeEl.classList.add('hidden'));
    this.modalEl = q('.modal-wrap');
    this.tickerEl = q('[data-ticker]');
    q('[data-open-event]').addEventListener('click', () => this.openEvent(true));
    this.tickerEl.addEventListener('click', () => {
      const id = this.tickerDiplo ? 'diplomacy' : 'politics';
      if (this.sidePanel?.id !== id) this.toggleSidePanel(id);
    });
    q('[data-open-report]').addEventListener('click', () => this.openReport());
    q('[data-dismiss-report]').addEventListener('click', () => this.badgeEl.classList.add('hidden'));
    window.removeEventListener('resize', this.onResize);
    window.addEventListener('resize', this.onResize);
    this.legendEl = q('[data-legend]');

    this.pauseBtn.addEventListener('click', () => this.actions.onTogglePause());
    this.speedBtns.forEach((b) => b.addEventListener('click', () => this.actions.onSpeed(Number(b.dataset.speed) as Speed)));
    q('[data-home]').addEventListener('click', () => this.actions.onFocusHome());
    q('[data-zoom-in]').addEventListener('click', () => this.actions.onZoom(1.8));
    q('[data-zoom-out]').addEventListener('click', () => this.actions.onZoom(1 / 1.8));
    q('[data-world]').addEventListener('click', () => this.actions.onWorldView());
    q('[data-menu]').addEventListener('click', () => this.menu.classList.toggle('hidden'));
    q('[data-resume]').addEventListener('click', () => this.menu.classList.add('hidden'));
    q('[data-exit]').addEventListener('click', () => this.actions.onExitToMenu());
    q('[data-save]').addEventListener('click', () => this.actions.onSave());
    q('[data-help]').addEventListener('click', () => this.toggleHelp());
    const helpWrap = q('.help-wrap');
    helpWrap.addEventListener('click', (e) => {
      if (e.target === helpWrap) this.closeHelp();
    });
    this.root.querySelector('[data-menu-tutorial]')?.addEventListener('click', () => {
      this.menu.classList.add('hidden');
      this.actions.onTutorial?.();
    });
    q('[data-menu-save]').addEventListener('click', () => {
      this.menu.classList.add('hidden');
      this.actions.onSave();
    });
    q<HTMLInputElement>('[data-autopause]').addEventListener('change', (e) => this.setAutoPause((e.target as HTMLInputElement).checked));
    q<HTMLInputElement>('[data-autoslow]').addEventListener('change', (e) => {
      this.autoSlow = (e.target as HTMLInputElement).checked;
      try {
        localStorage.setItem('daulat.autoSlow', this.autoSlow ? '1' : '0');
      } catch {
        /* storage blocked: this session only */
      }
    });
    wireSoundMenu(this.menu);
    q('[data-sound]').addEventListener('click', () => audio.toggle());
    watchSoundControls();
    syncSoundControls(this.root);
    q('[data-close-side]').addEventListener('click', () => this.closeSidePanel());
    this.root.querySelectorAll<HTMLButtonElement>('[data-panel]').forEach((b) => b.addEventListener('click', () => this.toggleSidePanel(b.dataset.panel as PanelId)));
    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => this.setMapMode(b.dataset.mode as MapMode)));
  }

  // ---------------------------------------------------------------- help overlay and tutorial hooks (Stage 6 step 4)

  isHelpOpen() {
    return !this.root.querySelector('.help-wrap')!.classList.contains('hidden');
  }

  toggleHelp() {
    if (this.isHelpOpen()) return this.closeHelp();
    const wrap = this.root.querySelector<HTMLElement>('.help-wrap')!;
    wrap.innerHTML = helpHtml(this.actions.tutorialLabel?.() ?? 'Start the tutorial');
    wrap.classList.remove('hidden');
    this.root.querySelector('[data-help]')!.classList.remove('tb-help-new');
    wrap.querySelectorAll('[data-close-help]').forEach((b) => b.addEventListener('click', () => this.closeHelp()));
    const tut = wrap.querySelector<HTMLButtonElement>('[data-help-tutorial]')!;
    if (!this.actions.onTutorial) tut.remove();
    else
      tut.addEventListener('click', () => {
        this.closeHelp();
        this.actions.onTutorial?.();
      });
  }

  closeHelp() {
    const wrap = this.root.querySelector<HTMLElement>('.help-wrap');
    if (!wrap) return;
    wrap.classList.add('hidden');
    wrap.innerHTML = '';
  }

  /** The side panel open now (null = none). */
  sidePanelId(): PanelId | null {
    return this.sidePanel?.id ?? null;
  }

  /** The Military panel's tab (null when it is not open). */
  milTab(): string | null {
    return this.sidePanel?.id === 'military' ? (this.sidePanel as MilitaryPanel).tab : null;
  }

  /** Owner of the province in the province panel (null when closed). */
  provinceOwner(): string | null {
    if (this.province < 0) return null;
    return this.state.provinces[this.province]?.owner ?? this.world.provinces[this.province]?.owner ?? null;
  }

  divisionsSelected() {
    return this.selected.size;
  }

  // ---------------------------------------------------------------- top bar

  setDate(text: string) {
    if (this.dateEl.textContent !== text) this.dateEl.textContent = text;
  }

  setClock(paused: boolean, speed: Speed) {
    this.pauseBtn.classList.toggle('paused', paused);
    this.pauseBtn.innerHTML = paused ? '<span class="icon-play"></span>' : '<span class="icon-pause"></span>';
    this.root.querySelector('.tb-time')!.classList.toggle('is-paused', paused);
    this.speedBtns.forEach((b) => b.classList.toggle('on', Number(b.dataset.speed) <= speed));
  }

  private updateLeader() {
    const l = this.state.countries[this.playerId]?.pol?.leader;
    const el = this.root.querySelector('.tb-leader');
    if (l && el && el.textContent !== l.name) el.textContent = l.name;
  }

  /** Rework 8: the war-score bar in the top bar (only while the player is at war). */
  private warBarKey = '';
  private updateWarBar() {
    const el = this.root.querySelector<HTMLElement>('[data-warbar]');
    if (!el) return;
    const html = topWarHtml(this.state, this.playerId, this.world);
    if (html === this.warBarKey) return;
    this.warBarKey = html;
    el.innerHTML = html;
    el.querySelector('[data-open-war]')?.addEventListener('click', () => this.toggleSidePanel('war'));
  }

  private updateStats() {
    this.updateLeader();
    const c = this.state.countries[this.playerId];
    const e = c.econ;
    const p = c.pol;
    if (!e || !p) {
      this.statsEl.innerHTML = '';
      return;
    }
    const main = p.democracy ? p.approval : p.stability;
    const mainCls = main < 35 ? 'bad' : main >= 55 ? 'good' : '';
    // B5: one-off event costs (e.g. a bank rescue) are shown apart, so a single month does not look like a crisis.
    const oneOff = e.gdp > 0 ? (((e.spending.events ?? 0) * 12) / e.gdp) * 100 : 0;
    const def = e.deficitPct - oneOff;
    const oneOffTip = Math.abs(oneOff) >= 0.05 ? `; one-off event costs this month: ${(((e.spending.events ?? 0) / e.gdp) * 100).toFixed(2)}% of GDP, not counted here (they add to the debt once)` : '';
    this.statsEl.innerHTML = `
      <div class="tbs" title="Gross domestic product (yearly), growth ${e.growth.actual.toFixed(1)}%"><span class="tbs-l">GDP</span><span class="tbs-v">${money(e.gdp).replace(/ (trillion|billion|million)/, (m) => m[1].toUpperCase())}</span></div>
      <div class="tbs" title="${p.democracy ? 'Approval: how the voters judge you (0–100)' : 'Stability: how secure the regime is (0–100)'}"><span class="tbs-l">${p.democracy ? 'Approval' : 'Stability'}</span><span class="tbs-v ${mainCls}">${main.toFixed(1)}</span></div>
      <div class="tbs" title="Budget balance last month (yearly rate), share of GDP${oneOffTip}"><span class="tbs-l">${def >= 0 ? 'Deficit' : 'Surplus'}</span><span class="tbs-v ${def > 3 ? 'bad' : def <= 0 ? 'good' : ''}">${Math.abs(def).toFixed(1)}%</span></div>`;
  }

  /** B3: a gold dot on the Research rail button while nothing is being researched (and something could be). */
  updateRailHints() {
    this.updateDeskCount();
    const btn = this.root.querySelector<HTMLElement>('.rail-btn[data-panel="research"]');
    if (!btn) return;
    const idle = researchIdle(this.state, this.playerId);
    if (btn.classList.contains('rail-idle') === idle) return;
    btn.dataset.title0 ??= btn.title;
    btn.classList.toggle('rail-idle', idle);
    btn.title = idle ? `${btn.dataset.title0}: nothing is being researched. Pick a technology` : btn.dataset.title0;
  }

  /** Rework item 2: number of Desk cards waiting, on the Desk rail button. */
  private updateDeskCount() {
    const btn = this.root.querySelector<HTMLElement>('.rail-btn[data-panel="desk"]');
    if (!btn) return;
    const waiting = deskWaiting(this.state, this.playerId);
    const n = waiting.length;
    let badge = btn.querySelector<HTMLElement>('.rail-count');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'rail-count';
      btn.appendChild(badge);
    }
    badge.textContent = String(n);
    badge.style.display = n === 0 ? 'none' : '';
    badge.classList.toggle('urgent', waiting.some((c) => c.urgent || c.deadline - this.state.day <= 7));
    btn.dataset.title0 ??= btn.title;
    btn.title = n ? `${btn.dataset.title0}: ${n} decision${n === 1 ? '' : 's'} waiting` : btn.dataset.title0;
  }

  /** Rework item 2: new Desk cards since the last check (toast; urgent ones slow the game). */
  private checkDesk() {
    const wars = this.state.countries[this.playerId]?.econ?.wars.length ?? 0;
    if (wars > this.warsSeen && this.autoSlow) this.actions.onAutoSlow?.('A war has started');
    this.warsSeen = wars;
    // Rework item 2b: an election 30 days away, or a new battle near the capital.
    const el = electionSoon(this.state, this.playerId);
    if (el !== null && el !== this.electionWarned) {
      this.electionWarned = el;
      if (this.autoSlow) this.actions.onAutoSlow?.('The election is 30 days away');
    }
    const near = battlesNearCapital(this.state, this.playerId);
    const newBattle = near.find((p) => !this.capitalBattles.has(p));
    this.capitalBattles = new Set(near);
    if (newBattle !== undefined && this.autoSlow) this.actions.onAutoSlow?.(`Battle near the capital (${this.state.provinces[newBattle]?.econ?.name ?? 'nearby'})`);
    const st = this.state.desk;
    const arrived = st?.stats.arrived ?? 0;
    if (arrived <= this.deskSeen) return void (this.deskSeen = arrived);
    const fresh = (st?.cards ?? []).filter((c) => c.uid > this.deskUidSeen);
    this.deskSeen = arrived;
    for (const c of fresh) this.deskUidSeen = Math.max(this.deskUidSeen, c.uid);
    if (fresh.length === 0) return;
    const c = fresh[fresh.length - 1];
    this.toast(`New on your Desk: ${c.title} (press J)`);
    if (this.autoSlow && fresh.some((x) => x.urgent)) this.actions.onAutoSlow?.(`Urgent: ${c.title}`);
  }

  /** Called after the game advanced some days. `newMonth` = the monthly update just ran. */
  afterTick(newMonth: boolean) {
    this.checkDesk();
    this.updateRailHints();
    this.syncMilitary(false);
    this.checkNewEvents();
    this.syncDiplomacy(newMonth);
    if (newMonth) {
      this.updateStats();
      if (this.mode !== 'political' && this.mode !== 'military') this.applyMode();
      else this.syncNaval();
      this.checkPolitics();
      this.showReport();
      this.updateTicker();
    } else this.checkPolitics();
    if (newMonth) {
      const card = this.panel.querySelector('[data-country-card]');
      if (card && this.province >= 0) card.innerHTML = this.countryCard(this.province);
    }
    const lawOrdered = (this.sidePanel?.id === 'laws' && !!this.side.querySelector('.law .pending')) || (this.sidePanel?.id === 'research' && !!this.side.querySelector('[data-rs-pending]')) || (this.sidePanel?.id === 'trade' && !!this.side.querySelector('.tr-pol .pending'));
    const live = this.sidePanel?.id === 'military' || this.sidePanel?.id === 'war' || this.sidePanel?.id === 'desk';
    if (this.sidePanel && (newMonth || this.sidePanel.id === 'projects' || lawOrdered || (live && this.state.day % 3 === 0))) this.sidePanel.update();
    if (this.seaZone >= 0) {
      if ((newMonth || this.state.day % 3 === 0) && !this.panel.querySelector('.sea-panel:hover')) this.showSea(this.seaZone);
    } else if (this.airRegion >= 0) {
      if (!this.panel.querySelector('.air-panel:hover')) this.showAirRegion(this.airRegion, this.province);
    } else if (this.site >= 0) {
      if (newMonth) this.showSite(this.site);
      else this.refreshSiteUpgrade();
    } else if (this.province >= 0) {
      if (newMonth) {
        const st = this.panel.querySelector('[data-prov-stats]');
        if (st) st.innerHTML = this.provinceStatsHtml(this.world.provinces[this.province], this.province);
        const ps = this.panel.querySelector<HTMLElement>('[data-prov-sites]');
        if (ps) {
          ps.innerHTML = provinceSitesHtml(this.state, this.province) || provinceResourcesHtml(this.state, this.province);
          this.wireSiteRows(ps);
        }
      }
      const pm = this.panel.querySelector('[data-prov-mil]');
      if (pm && (newMonth || this.state.day % 3 === 0)) pm.innerHTML = provinceMilitaryHtml(this.state, this.world, this.playerId, this.province) + provinceNavalHtml(this.state, this.world, this.playerId, this.province);
      this.updateProvinceProjects();
    }
  }

  /** Called right after an order was queued or applied outside the panels (e.g. after loading). */
  refreshAll() {
    this.updateRailHints();
    this.updateStats();
    this.updateLeader();
    this.sidePanel?.update();
    if (this.seaZone >= 0 && !this.infoHiddenByReport) this.showSea(this.seaZone);
    else if (this.airRegion >= 0 && !this.infoHiddenByReport) this.showAirRegion(this.airRegion, this.province);
    else if (this.site >= 0 && !this.infoHiddenByReport) this.showSite(this.site);
    else if (this.province >= 0 && !this.infoHiddenByReport) this.showProvince(this.province);
  }

  toast(text: string, bad = false) {
    this.toastEl.textContent = text;
    this.toastEl.classList.toggle('bad', bad);
    this.toastEl.classList.toggle('below-badge', !this.badgeEl.classList.contains('hidden') || !this.eventBadgeEl.classList.contains('hidden') || !this.warBadgeEl.classList.contains('hidden'));
    this.toastEl.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add('hidden'), text.length > 90 ? 4500 : 2600);
  }

  // ---------------------------------------------------------------- side panels

  toggleSidePanel(id: PanelId) {
    if (this.sidePanel?.id === id) return this.closeSidePanel();
    if (this.sidePanel?.id === 'military') ((this.sidePanel as MilitaryPanel).closeStrike(), (this.strikeProv = -1));
    const body = this.side.querySelector<HTMLElement>('.side-body')!;
    body.scrollTop = 0;
    this.side.classList.remove('hidden');
    this.side.dataset.panel = id;
    const { state, playerId: c } = this;
    if (!state.countries[c].econ) {
      body.innerHTML = '<div class="sp-head"><div class="panel-title">No data</div><div class="panel-sub">This country has no economic data, so it cannot be run yet.</div></div>';
      this.sidePanel = null;
    } else if (id === 'desk')
      this.sidePanel = new DeskPanel(body, state, c, {
        toast: (t, bad) => this.toast(t, bad),
        changed: () => this.updateRailHints(),
        focusProvince: (p) => this.actions.onFocusProvince(p),
      });
    else if (id === 'budget') this.sidePanel = new BudgetPanel(body, state, c);
    else if (id === 'taxes') this.sidePanel = new TaxesPanel(body, state, c, this.world);
    else if (id === 'economy') this.sidePanel = new EconomyPanel(body, state, c);
    else if (id === 'laws') this.sidePanel = new LawsPanel(body, state, c);
    else if (id === 'politics') this.sidePanel = new PoliticsPanel(body, state, c, (x) => this.world.countryById.get(x)?.name ?? x, { openPanel: (p) => this.toggleSidePanel(p) });
    else if (id === 'military')
      this.sidePanel = new MilitaryPanel(body, state, c, this.world, {
        selected: () => this.selected,
        select: (ids) => this.selectDivisions(ids),
        focus: (p) => this.actions.onFocusProvince(p),
        openBudget: () => this.toggleSidePanel('budget'),
        toast: (t, bad) => this.toast(t, bad),
        province: () => this.province,
        nav: {
          selFleets: () => this.selFleets,
          selWings: () => this.selWings,
          selectFleets: (ids) => this.selectFleets(ids),
          selectWings: (ids) => this.selectWings(ids),
          focusZone: (z) => {
            const zz = this.state.navair?.zones[z];
            if (zz) this.actions.onFocusPoint(zz.lon, zz.lat);
          },
          focus: (p) => this.actions.onFocusProvince(p),
          openBudget: () => this.toggleSidePanel('budget'),
          toast: (t, bad) => this.toast(t, bad),
          refresh: () => this.syncNaval(),
          openRegion: (r) => this.openAirRegion(r),
        },
        strike: {
          showCover: (on) => {
            this.strikeCover = on;
            this.applyMode();
          },
          target: (p) => {
            this.strikeProv = p;
            this.syncMilitary(false);
          },
        },
      });
    else if (id === 'war')
      this.sidePanel = new WarPanel(body, state, c, this.world, { openPeace: (w) => this.openPeace(w), toast: (t, bad) => this.toast(t, bad), confirmDeclare: (t) => this.openDeclare(t), focus: (p) => this.actions.onFocusProvince(p), openStrike: () => this.openMilTab('strike') });
    else if (id === 'trade') this.sidePanel = new TradePanel(body, state, c, this.world, { toast: (t, bad) => this.toast(t, bad), openCountry: (x) => this.openCountry(x) });
    else if (id === 'research') this.sidePanel = new ResearchPanel(body, state, c, { toast: (t, bad) => (this.toast(t, bad), this.updateRailHints()), openBudget: () => this.toggleSidePanel('budget') });
    else if (id === 'diplomacy') this.sidePanel = new DiplomacyPanel(body, state, c, this.world, { openCountry: (x) => this.openCountry(x), toast: (t, bad) => this.toast(t, bad) });
    else
      this.sidePanel = new BuildPanel(body, state, c, {
        toast: (t, bad) => this.toast(t, bad),
        province: () => this.province,
        focus: (p) => this.actions.onFocusProvince(p),
        changed: () => this.updateProvinceProjects(true),
      });
    this.root.querySelectorAll<HTMLElement>('[data-panel]').forEach((b) => b.classList.toggle('on', b.dataset.panel === id));
    this.layoutReport();
  }

  closeSidePanel() {
    if (this.sidePanel?.id === 'military') (this.sidePanel as MilitaryPanel).closeStrike();
    this.strikeProv = -1;
    this.sidePanel = null;
    this.side.classList.add('hidden');
    this.root.querySelectorAll<HTMLElement>('[data-panel]').forEach((b) => b.classList.remove('on'));
    this.layoutReport();
  }

  isSidePanelOpen() {
    return this.sidePanel !== null;
  }

  // ---------------------------------------------------------------- map modes

  setMapMode(mode: MapMode) {
    this.mode = mode;
    this.root.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    this.applyMode();
    const lg = legendFor(mode);
    const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
    if (mode === 'infra') {
      const v = getInfraView();
      this.legendEl.innerHTML = `<span class="lg-kinds" role="group" aria-label="Infrastructure kind">${INFRA_VIEWS.map((k) => `<button class="lg-kind${k.id === v ? ' on' : ''}" data-infra-view="${k.id}" title="${escapeHtml(k.name)}">${escapeHtml(k.short)}</button>`).join('')}</span><span>${escapeHtml(lg!.lo)}</span><i class="lg-ramp" style="background:${RAMP_CSS}"></i><span>${escapeHtml(lg!.hi)}</span>`;
      this.legendEl.querySelectorAll<HTMLButtonElement>('[data-infra-view]').forEach((b) =>
        b.addEventListener('click', () => {
          setInfraView(b.dataset.infraView as InfraView);
          this.setMapMode('infra');
        }),
      );
    } else if (lg)
      this.legendEl.innerHTML = `<span class="lg-name">${escapeHtml(MAP_MODES.find((m) => m.id === mode)!.name)}</span><span>${escapeHtml(lg.lo)}</span><i class="lg-ramp" style="background:${RAMP_CSS}"></i><span>${escapeHtml(lg.hi)}</span>`;
    else if (mode === 'projects')
      this.legendEl.innerHTML = `<span class="lg-key"><i style="background:${hex(PROJECT_COLOURS.building)}"></i>Building</span><span class="lg-key"><i style="background:${hex(PROJECT_COLOURS.open)}"></i>Open</span><span class="lg-key"><i style="background:${hex(PROJECT_COLOURS.own)}"></i>Your provinces</span>`;
    else if (mode === 'diplomacy') this.legendEl.innerHTML = diplomacyLegendHtml();
    else if (mode === 'naval') this.legendEl.innerHTML = navalLegendHtml(this.state);
    else if (mode === 'resources') this.legendEl.innerHTML = siteLegendHtml();
    else if (mode === 'military')
      this.legendEl.innerHTML = `<span class="lg-key"><i class="lg-stripe"></i>Occupied</span><span class="lg-key"><i style="background:#c0503c"></i>Front</span><span class="lg-key"><i style="background:#2c3540"></i>Not at war</span><span class="lg-key"><i class="lg-battle"></i>Battle</span>`;
    this.legendEl.classList.toggle('hidden', mode === 'political');
  }

  private applyMode() {
    if (this.strikeCover && this.state.missiles) {
      this.actions.onMapMode(coverColours(this.state, this.playerId));
      this.actions.onTradeLines([]);
      this.syncSites();
      this.syncNaval();
      return;
    }
    if (this.mode === 'military') {
      const { fill, stripes } = militaryColours(this.state, this.world);
      this.actions.onMapMode(fill, stripes);
    } else if (this.mode === 'diplomacy' && this.state.diplomacy) {
      const { fill, stripes } = diplomacyColours(this.state, this.playerId);
      this.actions.onMapMode(fill, stripes);
    } else if (this.mode === 'naval') this.actions.onMapMode(navalColours(this.state, this.playerId));
    else if (this.mode === 'resources') this.actions.onMapMode(this.resourceBase());
    else this.actions.onMapMode(modeColours(this.state, this.mode, this.playerId));
    this.actions.onTradeLines(this.mode === 'resources' ? tradeLines(this.state, this.world, this.playerId) : []);
    this.syncSites();
    this.syncNaval();
  }

  /** Rework 5c: Resources map mode base: plain land (yours a little lighter), so the site icons stand out. */
  private resourceBase(): (number | null)[] {
    return this.state.provinces.map((p) => (p.owner === this.playerId ? 0x4b5664 : 0x343d48));
  }

  /** Site icons on the map (Resources mode only; the selected site stays marked). */
  private syncSites() {
    this.actions.onSites?.(this.mode === 'resources' ? siteMarkers(this.state, this.playerId) : [], this.site);
  }

  // ---------------------------------------------------------------- Stage 4: units on the map

  /** Map, chips and the military map mode follow the game (cheap: only redraws what changed). */
  syncMilitary(force: boolean) {
    const mil = this.state.military;
    if (!mil) return;
    const key = `${mil.stats.captures}|${mil.stats.peaceDeals}|${this.state.wars.length}`;
    if (force || key !== this.controlKey) {
      this.controlKey = key;
      this.actions.onOwnership(
        this.state.provinces.map((p) => p.owner),
        this.state.provinces.map((p) => p.controller),
      );
      if (this.mode === 'military') this.applyMode();
    }
    // Selected divisions that no longer exist drop out; applied move orders drop their pending path.
    const alive = new Set(mil.divisions.map((d) => d.id));
    for (const id of [...this.selected]) if (!alive.has(id)) this.selected.delete(id);
    for (const id of [...this.pendingPaths.keys()]) if (!this.state.orders.some((o) => o.kind === 'move_division' && o.division === id)) this.pendingPaths.delete(id);
    const paths: number[][] = [];
    for (const d of mil.divisions) {
      if (!this.selected.has(d.id)) continue;
      const pp = this.pendingPaths.get(d.id);
      if (pp) paths.push(pp);
      else if (d.path.length) paths.push([d.prov, ...d.path]);
    }
    this.actions.onUnits(unitChips(this.state, this.world, this.playerId, this.selected), battleProvinces(this.state), paths);
    this.actions.onStrikes?.(this.state.missiles ? strikeMarks(this.state, this.playerId) : [], this.strikeProv);
    const fv = frontView(this.state, this.world, (x) => isFriend(this.state, this.playerId, x));
    this.actions.onFront?.(fv.pairs, fv.arrows);
    this.updateWarBar();
    this.syncNaval();
  }

  /** Stage 6: fleets, air wings, zone discs (naval map mode or a fleet selected) and fleet routes. */
  syncNaval() {
    const nav = this.state.navair;
    if (!nav) return;
    const alive = new Set(nav.fleets.map((f) => f.id));
    for (const id of [...this.selFleets]) if (!alive.has(id)) this.selFleets.delete(id);
    const wings = new Set(nav.wings.map((w) => w.id));
    for (const id of [...this.selWings]) if (!wings.has(id)) this.selWings.delete(id);
    const zones = this.mode === 'naval' || this.selFleets.size ? zoneMarkers(this.state, this.world, this.playerId, this.seaZone) : [];
    this.actions.onNaval(navalMarkers(this.state, this.world, this.playerId, this.selFleets, this.selWings), zones, fleetRoutes(this.state, this.playerId, this.selFleets));
    this.actions.onAirRegions?.(this.mode === 'naval' ? airRegionView(this.state, this.world, this.playerId, this.airRegion) : null);
  }

  selectFleets(ids: number[]) {
    this.selected = new Set();
    this.selWings = new Set();
    this.selFleets = new Set(ids);
    this.syncMilitary(false);
    if (this.sidePanel?.id === 'military') this.sidePanel.update();
    if (ids.length) this.toast(`${ids.length} fleet${ids.length === 1 ? '' : 's'} selected: right-click the sea to sail there`);
  }

  selectWings(ids: number[]) {
    this.selected = new Set();
    this.selFleets = new Set();
    this.selWings = new Set(ids);
    this.syncMilitary(false);
    if (this.sidePanel?.id === 'military') this.sidePanel.update();
    if (ids.length) this.toast(`${ids.length} air wing${ids.length === 1 ? '' : 's'} selected: right-click your land (move base), enemy land (air superiority) or the sea (naval patrol)`);
  }

  clearSelection() {
    this.selFleets = new Set();
    this.selWings = new Set();
    this.selectDivisions([]);
  }

  /** Click on a fleet / air wing marker: selects yours there; others show the province or sea. */
  navalClicked(key: string, add: boolean): boolean {
    const nav = this.state.navair;
    if (!nav) return false;
    const [kind, where, country] = key.split(':');
    if (country !== this.playerId) {
      if (kind === 'a') {
        this.showProvince(Number(where));
        return true;
      }
      const s = nav.zones[Number(where)];
      const n = nav.fleets.filter((f) => f.zone === Number(where) && f.country === country).length;
      this.toast(`${this.world.countryById.get(country)?.name ?? country}: ${n} fleet${n === 1 ? '' : 's'} in ${s?.name ?? 'the sea'}`);
      return true;
    }
    if (kind === 'f') {
      const ids = nav.fleets.filter((f) => f.zone === Number(where) && f.country === country).map((f) => f.id);
      this.selectFleets(add ? [...this.selFleets, ...ids] : ids);
      if (this.sidePanel?.id === 'military') this.openMilTab('navy');
    } else {
      const ids = nav.wings.filter((w) => w.base === Number(where) && w.country === country).map((w) => w.id);
      this.selectWings(add ? [...this.selWings, ...ids] : ids);
      if (this.sidePanel?.id === 'military') this.openMilTab('air');
    }
    return true;
  }

  /** Opens the Military panel on a tab (Army / Navy / Air force). */
  openMilTab(tab: 'army' | 'navy' | 'air' | 'strike') {
    if (this.sidePanel?.id !== 'military') this.toggleSidePanel('military');
    const p = this.sidePanel as MilitaryPanel | null;
    if (p && p.tab !== tab) {
      p.tab = tab;
      p.update();
    }
  }

  /** Right-click with fleets / air wings selected (returns false when nothing naval is selected). */
  navalRightClick(prov: number, lon: number, lat: number): boolean {
    const nav = this.state.navair;
    if (!nav) return false;
    if (this.selFleets.size) {
      const r = orderFleets(this.state, this.playerId, [...this.selFleets], nearestZone(this.state, lon, lat));
      this.toast(r.text, r.bad);
      this.syncNaval();
      return true;
    }
    if (!this.selWings.size) return false;
    const fr = friendSet(this.state, this.playerId);
    const ids = [...this.selWings];
    let msg = '';
    let bad = false;
    for (const id of ids) {
      let why: string | null;
      const p = prov >= 0 ? this.state.provinces[prov] : null;
      if (p && fr.has(p.controller) && fr.has(p.owner)) {
        this.state.orders = this.state.orders.filter((o) => !(o.kind === 'rebase_wing' && o.wing === id));
        queueOrder(this.state, { kind: 'rebase_wing', country: this.playerId, wing: id, province: prov });
        why = null;
        msg = `Air wing${ids.length > 1 ? 's' : ''} moving to the base at ${p.econ?.name ?? 'there'}`;
      } else if (p) {
        const r = nav.provRegion?.[prov] ?? -1;
        if (r >= 0) {
          // Rework 7c: over the air region of the clicked province.
          why = orderMission(this.state, this.playerId, id, 'superiority', null, -1, r);
          if (!why) msg = `Air superiority over ${nav.regions![r].name} (from tomorrow)`;
        } else {
          why = orderMission(this.state, this.playerId, id, 'superiority', p.controller !== p.owner && !fr.has(p.controller) ? p.controller : p.owner, -1);
          if (!why) msg = `Air superiority over ${this.world.countryById.get(p.owner)?.name ?? p.owner} (from tomorrow)`;
        }
      } else {
        const z = nearestZone(this.state, lon, lat);
        why = orderMission(this.state, this.playerId, id, 'naval', null, z);
        if (!why) msg = `Naval patrol over ${nav.zones[z]?.name ?? 'the sea'} (from tomorrow)`;
      }
      if (why) ((msg = why), (bad = true));
    }
    this.toast(msg, bad);
    if (this.sidePanel?.id === 'military') this.sidePanel.update();
    return true;
  }

  selectDivisions(ids: number[]) {
    this.selected = new Set(ids);
    if (ids.length) ((this.selFleets = new Set()), (this.selWings = new Set()));
    this.syncMilitary(false);
    if (this.sidePanel?.id === 'military') this.sidePanel.update();
    if (ids.length) this.toast(`${ids.length} division${ids.length === 1 ? '' : 's'} selected: right-click a province to move`);
  }

  hasSelection() {
    return this.selected.size > 0 || this.selFleets.size > 0 || this.selWings.size > 0;
  }

  /** Click on a chip: selects your divisions there (Shift adds); other countries' chips open the province. */
  chipClicked(prov: number, add: boolean): boolean {
    const own = (this.state.military?.divisions ?? []).filter((d) => d.prov === prov && d.country === this.playerId).map((d) => d.id);
    if (!own.length) return false;
    this.selectDivisions(add ? [...this.selected, ...own] : own);
    return true;
  }

  boxSelect(provs: number[]) {
    const set = new Set(provs);
    this.selectDivisions((this.state.military?.divisions ?? []).filter((d) => d.country === this.playerId && set.has(d.prov)).map((d) => d.id));
  }

  /** Right-click: move the selected divisions there. */
  moveSelectedTo(prov: number) {
    if (!this.selected.size || prov < 0) return;
    const r = orderMove(this.state, this.playerId, [...this.selected], prov, this.world);
    for (const p of r.paths) {
      const d = this.state.military!.divisions.find((x) => x.prov === p[0] && this.selected.has(x.id) && !this.pendingPaths.has(x.id));
      if (d) this.pendingPaths.set(d.id, p);
    }
    this.toast(r.text, r.bad);
    this.syncMilitary(false);
  }

  /** Battle results for the player (toasts) and the player's rejected orders (e.g. peace refused). */
  private checkNewEvents() {
    const mil = this.state.military;
    if (mil?.log) {
      const fresh = mil.log.filter((b) => b.seq > this.battleSeen);
      this.battleSeen = mil.logSeq ?? this.battleSeen;
      const mine = fresh.filter((b) => isFriend(this.state, this.playerId, b.winner) || isFriend(this.state, this.playerId, b.loser));
      const b = mine[mine.length - 1];
      if (b) {
        const t = battleToastText(this.state, this.world, b, mine.length - 1, (x) => isFriend(this.state, this.playerId, x));
        this.toast(t.text, t.bad);
      }
    }
    const nav = this.state.navair;
    if (nav) {
      const fresh = nav.log.filter((e) => e.seq > this.navSeen && (isFriend(this.state, this.playerId, e.winner) || isFriend(this.state, this.playerId, e.loser)));
      this.navSeen = nav.logSeq;
      const e = fresh[fresh.length - 1];
      if (e) {
        const won = isFriend(this.state, this.playerId, e.winner);
        const foe = this.world.countryById.get(won ? e.loser : e.winner)?.name ?? '';
        if (e.kind === 'landing_blocked') {
          const where = this.state.provinces[e.where]?.econ?.name ?? 'the coast';
          this.toast(won ? `${foe}'s landing at ${where} stopped: you rule the sea there` : `Landing at ${where} stopped: ${foe} has naval supremacy on that route`, !won);
        } else if (e.kind === 'naval_battle') this.toast(`${won ? 'Naval battle won' : 'Naval battle lost'} in ${nav.zones[e.where]?.name ?? 'the sea'} against ${foe}`, !won);
      }
    }
    const ms = this.state.missiles;
    if (ms) {
      const fresh = ms.log.filter((r) => r.seq > this.strikeSeen && (r.by === this.playerId || isFriend(this.state, this.playerId, r.target)));
      this.strikeSeen = ms.seq;
      const r = fresh[fresh.length - 1];
      if (r) {
        const t = strikeToast(this.state, this.world, r, this.playerId, fresh.length - 1);
        this.toast(t.text, t.bad);
        if (this.strikeCover) this.applyMode();
      }
    }
    this.checkFrontWarnings();
    const ev = this.state.events;
    let i = this.lastEvent ? ev.lastIndexOf(this.lastEvent) : -1;
    if (this.lastEvent && i < 0) i = ev.length - 1; // capped list rolled over: skip
    let war = false;
    for (const e of ev.slice(i + 1)) {
      if (e.kind === 'order_rejected' && e.country === this.playerId) this.toast(e.text, true);
      if (e.kind === 'trade' && e.country === this.playerId) this.toast(e.text, true);
      if (e.kind === 'research' && e.country === this.playerId) {
        this.toast(e.text);
        if (this.sidePanel?.id === 'research') this.sidePanel.update();
      }
      if (e.kind === 'diplomacy' && e.country === this.playerId) {
        const me = this.world.countryById.get(this.playerId)?.name ?? this.playerId;
        this.toast(e.text, / refuses /.test(e.text) || (/ imposes sanctions on /.test(e.text) && e.text.endsWith(me)));
      }
      if (e.kind === 'war') {
        war = true;
        if (/^Peace:/.test(e.text)) this.toast(e.text);
        // A call to arms or a peace offer needs an answer: pause and open the War panel (Stage 5 fix).
        if (e.country === this.playerId && /^(Call to arms|Peace offer):/.test(e.text)) {
          this.toast(e.text, /^Call/.test(e.text));
          if (!this.actions.isPaused()) this.actions.onPause();
          if (this.sidePanel?.id !== 'war') this.toggleSidePanel('war');
        }
      }
    }
    this.lastEvent = ev[ev.length - 1] ?? null;
    if (war) {
      this.updateTicker();
      if (this.sidePanel?.id === 'war') this.sidePanel.update();
    }
  }

  /** The player's own provinces held by an enemy now. */
  private lostNow(): Set<number> {
    const out = new Set<number>();
    if (!this.state.military) return out;
    const friends = friendSet(this.state, this.playerId);
    this.state.provinces.forEach((p, i) => {
      if (p.owner === this.playerId && !friends.has(p.controller)) out.add(i);
    });
    return out;
  }

  /** Provinces the player holds where enemy divisions are attacking now. */
  private attackedNow(): Set<number> {
    const out = new Set<number>();
    const mil = this.state.military;
    if (!mil) return out;
    const friends = friendSet(this.state, this.playerId);
    for (const d of mil.divisions) {
      if (d.fighting <= 0 || friends.has(d.country)) continue;
      const site = d.path.length > 0 ? d.path[0] : d.prov;
      if (this.state.provinces[site]?.controller === this.playerId) out.add(site);
    }
    return out;
  }

  /** Red toast + badge when one of our provinces is attacked or lost (they win over battle toasts). */
  private checkFrontWarnings() {
    if (!this.state.military) return;
    const lost = this.lostNow();
    const attacked = this.attackedNow();
    const newLost = [...lost].filter((p) => !this.lostSeen.has(p));
    const newAtt = [...attacked].filter((p) => !this.attackedSeen.has(p));
    this.lostSeen = lost;
    this.attackedSeen = attacked;
    const pn = (p: number) => this.state.provinces[p]?.econ?.name ?? this.world.provinces[p]?.name ?? 'a province';
    const cn = (c: string) => this.world.countryById.get(c)?.name ?? c;
    const more = (n: number) => (n > 1 ? ` (+${n - 1} more)` : '');
    let text = '';
    if (newLost.length) {
      const p = newLost[0];
      text = `${cn(this.state.provinces[p].controller)} took ${pn(p)}${more(newLost.length)}! ${lost.size} of your province${lost.size === 1 ? ' is' : 's are'} occupied.`;
    } else if (newAtt.length) {
      const p = newAtt[0];
      const foe = this.state.military.divisions.find((d) => d.fighting > 0 && (d.path[0] === p || d.prov === p) && d.country !== this.playerId)?.country ?? '';
      text = `${foe ? cn(foe) : 'The enemy'} is attacking ${pn(p)}${more(newAtt.length)}!`;
    }
    if (!text) return;
    this.toast(text, true);
    this.warBadgeEl.querySelector('[data-open-war]')!.textContent = newLost.length ? `Province lost: ${pn(newLost[0])}${more(newLost.length)}` : `Under attack: ${pn(newAtt[0])}${more(newAtt.length)}`;
    this.warBadgeEl.classList.remove('hidden');
  }

  openPeace(warId: string) {
    if (this.modal) return;
    const html = peaceDialogHtml(this.state, warId, this.playerId, this.world);
    if (!html) return;
    this.modal = { kind: 'peace', war: warId };
    this.showModal(html);
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-deal]').forEach((b) =>
      b.addEventListener('click', () => {
        // Costly terms (more than ~10% of our GDP): the first click only arms the button.
        if (b.hasAttribute('data-danger') && !b.classList.contains('armed')) {
          this.modalEl.querySelectorAll('.ev-opt.armed').forEach((x) => x.classList.remove('armed'));
          b.classList.add('armed');
          const note = b.querySelector('.danger-note');
          if (note) note.textContent = 'Are you sure? Click once more to send this offer.';
          return;
        }
        queueOrder(this.state, { kind: 'offer_peace', country: this.playerId, war: warId, deal: b.dataset.deal as PeaceDeal });
        this.toast(`Peace offer sent: ${b.querySelector('b')?.textContent ?? ''}. The answer comes tomorrow.`);
        this.closeModal();
      }),
    );
    this.modalEl.querySelector('[data-cancel-peace]')!.addEventListener('click', () => this.closeModal());
  }

  getMapMode() {
    return this.mode;
  }

  // ---------------------------------------------------------------- Stage 5: diplomacy

  /** Redraws the diplomacy card, panel and map mode when treaties, answers, efforts or wars change. */
  private syncDiplomacy(newMonth: boolean) {
    const d = this.state.diplomacy;
    const mil = this.state.military;
    if (!d || !mil) return;
    const key = `${d.rev}|${d.nextUid}|${d.efforts.length}|${mil.justifications.length}|${this.state.wars.length}|${d.logSeq}|${this.state.orders.length}`;
    if (key === this.diploKey && !newMonth) return;
    this.diploKey = key;
    this.renderDiploCard();
    if (this.sidePanel?.id === 'diplomacy' && !newMonth) this.sidePanel.update(); // newMonth: afterTick updates it
    if (this.mode === 'diplomacy' && !newMonth) this.applyMode();
    if (!newMonth) this.updateTicker();
  }

  /** The diplomacy card of the country whose province is open (not the player's own). */
  private renderDiploCard() {
    const host = this.panel.querySelector<HTMLElement>('[data-diplo-card]');
    if (!host) return;
    const t = host.dataset.diploCard!;
    host.innerHTML = diploCardHtml(this.state, this.world, this.playerId, t, this.justifyReason);
    wireDiploCard(host, this.state, this.world, this.playerId, t, {
      toast: (x, bad) => this.toast(x, bad),
      confirmDeclare: (x) => this.openDeclare(x),
      refresh: () => {
        this.renderDiploCard();
        if (this.sidePanel?.id === 'diplomacy' || this.sidePanel?.id === 'war') this.sidePanel.update();
      },
      reason: () => this.justifyReason,
      setReason: (r) => (this.justifyReason = r),
    });
  }

  /** Opens a country's card: its biggest province is selected and shown. */
  openCountry(c: string) {
    const e = this.state.countries[c]?.econ;
    if (!e || !e.provinces.length) return;
    const p = [...e.provinces].sort((a, b) => (this.state.provinces[b].econ?.gdp ?? 0) - (this.state.provinces[a].econ?.gdp ?? 0))[0];
    this.actions.onFocusProvince(p);
    this.showProvince(p);
    this.panel.querySelector('[data-diplo-card]')?.scrollIntoView({ block: 'start' });
  }

  /** War without justification: the costs first, then a confirmation. */
  openDeclare(target: string) {
    if (this.modal) return;
    this.modal = { kind: 'declare', target };
    this.showModal(declareWarnHtml(this.state, this.world, this.playerId, target));
    this.modalEl.querySelector('[data-cancel-declare]')!.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelector('[data-confirm-declare]')!.addEventListener('click', () => {
      queueOrder(this.state, { kind: 'declare_war', country: this.playerId, target });
      this.toast(`War on ${this.world.countryById.get(target)?.name ?? target} declared: it starts when the game runs.`, true);
      this.closeModal();
      this.renderDiploCard();
    });
  }

  // ---------------------------------------------------------------- tooltip and province panel

  showTooltip(province: number, x: number, y: number) {
    if (province < 0) {
      this.tooltip.classList.add('hidden');
      return;
    }
    const p = this.world.provinces[province];
    const owner = this.world.countryById.get(p.owner);
    const live = this.state.provinces[province];
    const ctrlId = live ? (live.controller !== live.owner ? live.controller : null) : p.controller;
    const ctrl = ctrlId ? this.world.countryById.get(ctrlId) : null;
    const v = this.mode === 'political' || this.mode === 'projects' ? null : provinceValue(this.state, this.mode, province);
    const owns = live?.owner ?? p.owner;
    const rel =
      this.mode === 'diplomacy' && this.state.diplomacy && owns !== this.playerId && this.state.countries[owns]?.econ
        ? `<div class="tt-val">Relations with you: ${signed(relationValue(this.state, this.playerId, owns))}</div>`
        : '';
    this.tooltip.innerHTML = `
      <div class="tt-name">${escapeHtml(p.name)}</div>
      <div class="tt-country"><span class="swatch" style="background:${owner?.colour}"></span>${escapeHtml(owner?.name ?? p.owner)}</div>
      ${ctrl ? `<div class="tt-ctrl">Controlled by ${escapeHtml(ctrl.name)}</div>` : ''}
      ${v !== null ? `<div class="tt-val">${escapeHtml(formatModeValue(this.mode, v))}</div>` : ''}${rel}`;
    this.tooltip.classList.remove('hidden');
    const r = this.tooltip.getBoundingClientRect();
    const left = Math.min(window.innerWidth - r.width - 8, x + 16);
    const top = Math.min(window.innerHeight - r.height - 8, y + 18);
    this.tooltip.style.transform = `translate(${left}px, ${top}px)`;
  }

  /** Rework 5c: tooltip over a site icon. */
  showSiteTooltip(i: number, x: number, y: number) {
    if (i < 0 || !this.state.resources?.sites?.[i]) {
      this.tooltip.classList.add('hidden');
      return;
    }
    this.tooltip.innerHTML = siteTooltipHtml(this.state, i, (c) => this.countryName(c));
    this.tooltip.classList.remove('hidden');
    const r = this.tooltip.getBoundingClientRect();
    const left = Math.min(window.innerWidth - r.width - 8, x + 16);
    const top = Math.min(window.innerHeight - r.height - 8, y + 18);
    this.tooltip.style.transform = `translate(${left}px, ${top}px)`;
  }

  private countryName(c: string): string {
    return this.world.countryById.get(c)?.name ?? this.state.countries[c]?.econ?.name ?? c;
  }

  /** Rework 5c: the site panel (in the info panel): reserve, years left, output, factors, upgrade card. */
  showSite(i: number) {
    const s = this.state.resources?.sites?.[i];
    if (!s) return;
    const def = RS.SITES[i];
    this.province = def.province;
    this.site = i;
    this.tooltip.classList.add('hidden');
    this.panel.classList.remove('hidden');
    this.panel.innerHTML = sitePanelHtml(this.state, this.playerId, i, (c) => this.countryName(c));
    this.panel.dataset.siteSig = '';
    this.panel.querySelector('[data-close]')!.addEventListener('click', () => this.actions.onClosePanel());
    this.panel.querySelector('[data-site-prov]')?.addEventListener('click', () => {
      this.actions.onFocusProvince(def.province);
      this.showProvince(def.province);
    });
    this.panel.querySelector('[data-site-chain]')?.addEventListener('click', () => {
      this.province = def.province;
      if (this.sidePanel?.id === 'projects') (this.sidePanel as BuildPanel).setProvince(def.province);
      else this.toggleSidePanel('projects');
    });
    this.wireSiteUpgrade();
    this.syncSites();
    this.infoHiddenByReport = false;
    this.layoutReport(true);
  }

  private wireSiteUpgrade() {
    const host = this.panel.querySelector<HTMLElement>('[data-site-upgrade]');
    host?.querySelector<HTMLButtonElement>('[data-build-site]')?.addEventListener('click', (ev) => {
      const i = Number((ev.currentTarget as HTMLElement).dataset.buildSite);
      const why = orderBuildSite(this.state, this.playerId, i);
      if (why) this.toast(why, true);
      else this.toast('Ordered: building starts when the game runs.');
      this.refreshSiteUpgrade(true);
      if (this.sidePanel?.id === 'projects') this.sidePanel.update();
    });
  }

  /** Keeps the upgrade card live (progress, queued order) without redrawing the whole panel. */
  private refreshSiteUpgrade(force = false) {
    if (this.site < 0) return;
    const host = this.panel.querySelector<HTMLElement>('[data-site-upgrade]');
    if (!host || RS.SITES[this.site].province === undefined) return;
    const mine = this.state.provinces[RS.SITES[this.site].province]?.owner === this.playerId;
    if (!mine) return;
    const html = siteUpgradeHtml(this.state, this.playerId, this.site);
    if (!force && host.dataset.sig === html) return;
    host.dataset.sig = html;
    host.innerHTML = html;
    this.wireSiteUpgrade();
  }

  private provinceStatsHtml(p: ProvinceProps, i: number): string {
    const pe = this.state.provinces[i]?.econ;
    const stat = (label: string, value: string, sub = '', title = '') =>
      `<div class="stat"${title ? ` title="${escapeHtml(title)}"` : ''}><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${escapeHtml(value)}</div>${sub ? `<div class="stat-sub">${escapeHtml(sub)}</div>` : ''}</div>`;
    if (!pe)
      return `<div class="stats stats-3">${stat('Area', formatArea(p.area))}${stat('Population', p.population ? formatPopulation(p.population) : 'No data', p.population ? 'start of 2025' : 'no economic data')}</div>`;
    const popSrc = POP_BASIS[p.populationBasis ?? ''] ?? 'source not recorded';
    const gdpSrc = GDP_BASIS[p.gdpBasis ?? ''] ?? 'source not recorded';
    return `<div class="stats stats-3">
      ${stat('Population', formatPopulation(pe.pop), `start ${formatPopulation(pe.pop0)}`, `Start: ${popSrc}`)}
      ${stat('GDP', money(pe.gdp), `start ${money(pe.gdp0)}`, `Start: ${gdpSrc}`)}
      ${stat('GDP per person', pe.pop > 0 ? `$${Math.round(pe.gdp / pe.pop).toLocaleString('en-US')}` : 'No data', `growth ${pe.growth.toFixed(1)}% a year`)}
      ${stat('Urban share', `${Math.round(pe.urban * 100)}%`, 'GHSL urban clusters')}
      ${stat('Area', formatArea(pe.areaKm2), pe.coastal ? 'coastal' : 'inland')}
      ${stat('Building slots', `${usedSlotTypes(this.state, this.state.provinces[i].owner, i).size} / ${provinceSlots(pe)}`, 'used / total', 'Each building type uses one slot whatever its level. Slots = 3 + people in millions + area / 50,000 km², at most 12.')}
    </div>
    ${infraBarsHtml(pe)}
    <div class="src-note">Infrastructure: average ${pe.infra.toFixed(1)} / 10. Start levels are game estimates; only buildings raise them, and the budget pays their maintenance.</div>
    <div class="src-note"><b>Sources.</b> Population: ${escapeHtml(popSrc)}. GDP: ${escapeHtml(gdpSrc)}.</div>`;
  }

  /** Rework 7b: click on the sea. In the Sea & air mode (or with fleets selected) it opens the sea area panel. */
  seaClicked(lon: number, lat: number): boolean {
    if (!this.state.navair || (this.mode !== 'naval' && !this.selFleets.size && this.seaZone < 0)) return false;
    const z = nearestZone(this.state, lon, lat);
    if (z < 0) return false;
    this.showSea(z);
    return true;
  }

  /** Rework 7b: the sea area / strait panel (fleets, supremacy, coasts, trade passing, close / reopen with a preview). */
  showSea(z: number) {
    const nav = this.state.navair;
    if (!nav?.zones[z]) return;
    this.province = -1;
    if (this.site >= 0) ((this.site = -1), this.syncSites());
    this.seaZone = z;
    this.tooltip.classList.add('hidden');
    this.panel.classList.remove('hidden');
    this.panel.innerHTML = seaPanelHtml(this.state, this.world, this.playerId, z);
    this.panel.querySelector('[data-close]')!.addEventListener('click', () => this.actions.onClosePanel());
    this.panel.querySelectorAll<HTMLElement>('[data-sea-open]').forEach((b) => b.addEventListener('click', () => this.showSea(Number(b.dataset.seaOpen))));
    this.panel.querySelectorAll<HTMLButtonElement>('[data-strait]').forEach((b) =>
      b.addEventListener('click', () => {
        const zone = Number(b.dataset.strait);
        const close = b.dataset.closeIt === '1';
        this.state.orders = this.state.orders.filter((o) => !(o.kind === 'close_strait' && o.zone === zone));
        queueOrder(this.state, { kind: 'close_strait', country: this.playerId, zone, close });
        this.toast(close ? `Closing the ${nav.zones[zone].name} (from tomorrow)` : `Reopening the ${nav.zones[zone].name} (from tomorrow)`);
        this.showSea(zone);
      }),
    );
    this.syncNaval();
    this.infoHiddenByReport = false;
    this.layoutReport(true);
  }

  private closeSea() {
    if (this.seaZone < 0 && this.airRegion < 0) return;
    this.seaZone = -1;
    this.airRegion = -1;
    this.syncNaval();
  }

  /**
   * Rework 7c: the air region panel (Sea & air mode, click on land): provinces, wings of each side, the share,
   * air-defence cover, bases in range and "send a wing" with a preview.
   */
  showAirRegion(r: number, province: number) {
    const nav = this.state.navair;
    if (!nav?.regions?.[r]) return;
    if (this.seaZone >= 0) this.seaZone = -1;
    if (this.site >= 0) ((this.site = -1), this.syncSites());
    const changed = this.airRegion !== r;
    this.airRegion = r;
    this.province = province;
    this.tooltip.classList.add('hidden');
    this.panel.classList.remove('hidden');
    const scroll = this.panel.scrollTop;
    this.panel.innerHTML = airRegionPanelHtml(this.state, this.world, this.playerId, r, province);
    if (!changed) this.panel.scrollTop = scroll;
    this.panel.querySelector('[data-close]')!.addEventListener('click', () => this.actions.onClosePanel());
    this.panel.querySelectorAll<HTMLElement>('[data-ar-prov]').forEach((b) =>
      b.addEventListener('click', () => {
        const p = Number(b.dataset.arProv);
        this.actions.onFocusProvince(p);
        this.showAirRegion(r, p);
      }),
    );
    this.panel.querySelector<HTMLElement>('[data-ar-province]')?.addEventListener('click', (e) => {
      const p = Number((e.currentTarget as HTMLElement).dataset.arProvince);
      this.airRegion = -1;
      this.showProvince(p, true);
      this.syncNaval();
    });
    this.panel.querySelectorAll<HTMLButtonElement>('[data-ar-send]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = Number(b.dataset.arSend);
        const m = b.dataset.arMission as AirMission;
        const w = nav.wings.find((x) => x.id === id);
        const why = orderMission(this.state, this.playerId, id, m, null, -1, r);
        if (why) this.toast(why, true);
        else this.toast(`${w?.name ?? 'Air wing'}: ${m === 'defend' ? 'defends' : m === 'strike' ? 'ground support over' : 'fights for the sky over'} ${nav.regions![r].name} (from tomorrow)`);
        if (this.sidePanel?.id === 'military') this.sidePanel.update();
        this.showAirRegion(r, province);
      }),
    );
    if (changed) this.syncNaval();
  }

  /** Rework 7c: opens an air region from a list (switches to the Sea & air mode and looks at it). */
  openAirRegion(r: number) {
    const reg = this.state.navair?.regions?.[r];
    if (!reg) return;
    if (this.mode !== 'naval') this.setMapMode('naval');
    this.actions.onFocusPoint(reg.lon, reg.lat);
    this.showAirRegion(r, -1);
  }

  showProvince(province: number, asProvince = false) {
    // Rework 7c: in the Sea & air mode a click on land opens its air region.
    const nav = this.state.navair;
    if (!asProvince && this.mode === 'naval' && nav?.provRegion && nav.provRegion[province] >= 0) return this.showAirRegion(nav.provRegion[province], province);
    this.closeSea();
    this.province = province;
    if (this.sidePanel?.id === 'military' && (this.sidePanel as MilitaryPanel).tab === 'strike') this.sidePanel.update();
    if (this.site >= 0) {
      this.site = -1;
      this.syncSites();
    }
    const p = this.world.provinces[province];
    const live = this.state.provinces[province];
    const ctrlId = live ? (live.controller !== live.owner ? live.controller : null) : p.controller;
    const ctrl = ctrlId ? this.world.countryById.get(ctrlId) : null;
    const mine = p.owner === this.playerId && !!this.state.provinces[province]?.econ;
    const liveOwner = live?.owner ?? p.owner;
    const diplo = !!this.state.diplomacy && liveOwner !== this.playerId && !!this.state.countries[liveOwner]?.econ;
    this.panel.classList.remove('hidden');
    this.panel.innerHTML = `
      <button class="panel-close" data-close aria-label="Close panel" title="Close (Esc)">×</button>
      <section class="prov">
        <div class="stat-label">${escapeHtml(p.type === 'Region' && p.parts > 1 ? `Province · ${p.parts} areas` : p.type || 'Province')}</div>
        <div class="prov-name">${escapeHtml(p.name)}</div>
        ${p.territory ? `<div class="prov-territory">Part of ${escapeHtml(p.territory)}</div>` : ''}
        ${ctrl ? `<div class="prov-occupied"><b>Controlled by ${escapeHtml(ctrl.name)}</b>${p.note ? `<br>${escapeHtml(p.note)}` : ''}</div>` : ''}
        ${diplo ? `<div class="dcard" data-diplo-card="${liveOwner}"></div>` : ''}
        <div data-prov-stats>${this.provinceStatsHtml(p, province)}</div>
        ${p.city ? `<div class="stat-sub">Largest city: ${escapeHtml(p.city)} (${formatPopulation(p.cityPop ?? null)}, metro est.)</div>` : ''}
        <div data-prov-sites>${provinceSitesHtml(this.state, province) || provinceResourcesHtml(this.state, province)}</div>
        ${this.state.military ? `<div data-prov-mil>${provinceMilitaryHtml(this.state, this.world, this.playerId, province)}${provinceNavalHtml(this.state, this.world, this.playerId, province)}</div>` : ''}
      </section>
      ${mine ? '<div class="divider"></div><section data-prov-projects></section>' : ''}
      <div class="divider"></div>
      <div data-country-card>${this.countryCard(province)}</div>`;
    this.panel.querySelector('[data-close]')!.addEventListener('click', () => this.actions.onClosePanel());
    this.wireSiteRows(this.panel);
    if (mine) this.updateProvinceProjects(true);
    if (mine && this.sidePanel?.id === 'projects') (this.sidePanel as BuildPanel).setProvince(province);
    this.renderDiploCard();
    this.infoHiddenByReport = false;
    this.layoutReport(true);
  }

  /** Country card for the owner of a province, with live numbers when the country is simulated. */
  private countryCard(province: number): string {
    const p = this.world.provinces[province];
    const owner = this.world.countryById.get(p.owner)!;
    const mine = p.owner === this.playerId && !!this.state.provinces[province]?.econ;
    const e = this.state.countries[p.owner]?.econ;
    const live: LiveCountryNumbers | undefined = e
      ? {
          date: this.dateEl.textContent ?? '',
          population: e.pop,
          gdpUsd: e.gdp,
          growthPct: e.growth.actual,
          inflationPct: e.inflation.value,
          unemploymentPct: e.unemployment.value,
          debtPctGdp: e.debtRatio,
        }
      : undefined;
    return countryCardHtml(owner, this.world, { compact: mine, live });
  }

  /** "Buildings here" in the province panel: what is built, what is under way, and a button to the Build panel. */
  private updateProvinceProjects(force = false) {
    const host = this.panel.querySelector<HTMLElement>('[data-prov-projects]');
    if (!host) return;
    const { state, playerId: c, province: i } = this;
    const pe = state.provinces[i]?.econ;
    const built = builtHereText(state, i);
    const html = `
      <div class="sp-sec">Buildings here <span class="muted">· slots ${usedSlotTypes(state, c, i).size} / ${pe ? provinceSlots(pe) : 0}</span></div>
      ${built ? `<div class="bh-built">${escapeHtml(built)}</div>` : ''}
      ${projectRowsHtml(state, c, (pr) => pr === i)}
      <button class="btn btn-small" data-build-here>Build here (P)</button>`;
    if (!force && host.dataset.sig === html) return;
    host.dataset.sig = html;
    host.innerHTML = html;
    wireCancelButtons(host, state, c, () => this.updateProvinceProjects(true));
    host.querySelector('[data-build-here]')!.addEventListener('click', () => {
      if (this.sidePanel?.id === 'projects') (this.sidePanel as BuildPanel).setProvince(i);
      else this.toggleSidePanel('projects');
    });
  }

  /** Site rows (province panel) open the site panel. */
  private wireSiteRows(root: HTMLElement) {
    root.querySelectorAll<HTMLElement>('[data-site-open]').forEach((b) =>
      b.addEventListener('click', () => this.showSite(Number(b.dataset.siteOpen))),
    );
  }

  hidePanel() {
    this.province = -1;
    this.closeSea();
    if (this.site >= 0) {
      this.site = -1;
      this.syncSites();
    }
    this.infoHiddenByReport = false;
    this.panel.classList.add('hidden');
    this.layoutReport();
  }

  isPanelOpen() {
    return this.province >= 0 || this.seaZone >= 0;
  }

  // ---------------------------------------------------------------- politics popups (Stage 3)

  isModalOpen() {
    return this.modal !== null;
  }

  /** Opens the player's waiting event or a new election result; updates the event badge. */
  private checkPolitics() {
    const news = this.state.politics?.news ?? [];
    // Tracked by the monotonic seq, not the list length: the list is capped at NEWS_MAX.
    const fresh = newsSince(news, this.newsSeen);
    for (const n of fresh) if (n.country === this.playerId && electionResult(n)) this.electionQueue.push(n);
    if (fresh.length) {
      this.newsSeen = lastNewsSeq(news);
      this.updateTicker();
      this.updateLeader();
    }
    const p = playerPendingEvent(this.state, this.playerId);
    const go = this.state.politics?.depth?.gameOver;
    if (go && go.country === this.playerId && !this.gameOverShown && (!this.modal || this.modal.kind === 'event')) {
      this.gameOverShown = true;
      this.openGameOver(go);
    }
    if (!this.modal) {
      if (this.electionQueue.length) this.openElection();
      else if (p && !p.deferred) this.openEvent(false);
    } else if (this.modal.kind === 'event' && (!p || p.uid !== this.modal.uid)) this.closeModal(); // advisers chose
    this.eventBadgeEl.classList.toggle('hidden', !p || this.modal?.kind === 'event');
    if (p) this.eventBadgeEl.querySelector('[data-open-event]')!.textContent = `Decision needed: ${p.title}`;
  }

  private showModal(html: string) {
    if (!this.modalPaused && !this.actions.isPaused()) {
      this.modalPaused = true;
      this.actions.onPause();
    }
    // The popup takes the player's attention: an open monthly report waits behind the badge.
    if (this.isReportOpen()) {
      this.closeReport();
      if (this.lastReport) {
        this.badgeEl.querySelector('[data-open-report]')!.textContent = `${this.lastReport.date.split(' ')[1] ?? ''} report ready`;
        this.badgeEl.classList.remove('hidden');
      }
    }
    this.modalEl.innerHTML = html;
    this.modalEl.classList.remove('hidden');
  }

  /** Opens the player's waiting event (pauses the game until they choose or close it). */
  openEvent(fromBadge: boolean) {
    const p = playerPendingEvent(this.state, this.playerId);
    if (!p || (this.modal && this.modal.kind !== 'event')) return;
    if (fromBadge) p.deferred = false;
    this.modal = { kind: 'event', uid: p.uid };
    this.showModal(eventPopupHtml(this.state, p));
    this.eventBadgeEl.classList.add('hidden');
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-option]').forEach((b) =>
      b.addEventListener('click', () => {
        chooseEvent(this.state, this.playerId, p.uid, b.dataset.option!);
        this.toast(`Decision made: ${b.querySelector('b')?.textContent ?? ''}`);
        this.closeModal();
      }),
    );
    this.modalEl.querySelector('[data-later]')!.addEventListener('click', () => this.dismissModal());
  }

  /** Rework 6c: after "flee" the game is over for the player (the country runs on its own). */
  private openGameOver(go: { country: string; day: number; reason: string }) {
    const name = this.world.countryById.get(this.playerId)?.name ?? this.playerId;
    const pol = this.state.countries[this.playerId].pol;
    this.modal = { kind: 'gameover' };
    this.sidePanel?.update();
    this.updateLeader();
    this.showModal(gameOverHtml(this.state, go, name, pol?.leader?.name ?? null, !!this.actions.onRestart));
    this.modalEl.querySelector('[data-go-menu]')!.addEventListener('click', () => this.actions.onExitToMenu());
    this.modalEl.querySelector('[data-go-restart]')?.addEventListener('click', () => this.actions.onRestart?.());
    this.modalEl.querySelector('[data-go-watch]')!.addEventListener('click', () => this.closeModal());
  }

  private openElection() {
    const n = this.electionQueue.shift()!;
    const r = electionResult(n)!;
    const l = this.state.countries[this.playerId].pol?.leader;
    this.modal = { kind: 'election' };
    this.showModal(electionPopupHtml(r, l ?? { name: '', title: 'Leader', party: null }, this.world.countryById.get(this.playerId)?.name ?? this.playerId));
    this.modalEl.querySelector('[data-close-election]')!.addEventListener('click', () => this.closeModal());
  }

  /** Esc or "Decide later": an event goes to the badge; an election result just closes. */
  dismissModal() {
    if (this.modal?.kind === 'event') {
      const uid = this.modal.uid;
      const p = this.state.politics?.pending.find((x) => x.uid === uid);
      if (p) p.deferred = true; // saved with the game, so it stays a badge after Continue
    }
    this.closeModal();
  }

  private closeModal() {
    this.modal = null;
    this.modalEl.classList.add('hidden');
    this.modalEl.innerHTML = '';
    this.checkPolitics();
    if (!this.modal && this.modalPaused) {
      this.modalPaused = false;
      if (this.actions.isPaused()) this.actions.onResume();
    }
    this.updateStats();
    this.sidePanel?.update();
  }

  /** One line of world news (elections, leader changes, events in big countries), newest first. */
  private updateTicker() {
    const s = this.state;
    const latest = [...(s.politics?.news ?? [])].reverse().find((n) => n.country !== this.playerId);
    const big = [...s.events].reverse().find((e) => e.kind === 'event' && e.country !== this.playerId && (s.countries[e.country]?.econ?.gdp ?? 0) > 5e11);
    let item = !latest || (big && big.day > latest.day) ? big : latest;
    const war = [...s.events].reverse().find((e) => e.kind === 'war');
    if (war && (!item || war.day >= item.day)) item = war;
    const dn = tickerDiploNews(s);
    this.tickerDiplo = !!dn && (!item || dn.day > item.day);
    if (!item && !dn) return this.tickerEl.classList.add('hidden');
    let text = dn?.text ?? '';
    if (!this.tickerDiplo && item) {
      const name = this.world.countryById.get(item.country)?.name ?? item.country;
      text = item.text.startsWith(name) ? item.text : `${name}: ${item.text}`;
    }
    this.tickerEl.innerHTML = `<b>World news</b> ${escapeHtml(text)}`;
    this.tickerEl.title = `${text}\nClick for the ${this.tickerDiplo ? 'Diplomacy panel (R)' : 'Politics panel (G)'}`;
    this.tickerEl.classList.remove('hidden');
  }

  // ---------------------------------------------------------------- monthly report

  private setAutoPause(on: boolean) {
    this.autoPause = on;
    try {
      localStorage.setItem('daulat.reportPause', on ? '1' : '0');
    } catch {
      /* storage blocked: keep the setting for this session only */
    }
    this.root.querySelectorAll<HTMLInputElement>('[data-autopause]').forEach((x) => (x.checked = on));
  }

  isReportOpen() {
    return !this.reportEl.classList.contains('hidden');
  }

  closeReport() {
    this.reportEl.classList.add('hidden');
    if (this.infoHiddenByReport) {
      this.infoHiddenByReport = false;
      if (this.province >= 0) this.panel.classList.remove('hidden');
    }
    this.layoutModes();
  }

  /** Builds the report on the 1st of the month. With auto-pause on it opens (and pauses); with it off,
   * only a small badge appears ("March report ready") and the player can open it when they like. */
  private showReport() {
    if (!this.state.countries[this.playerId].econ) return;
    const report = buildReport(this.state, this.playerId, this.snapshot);
    this.snapshot = takeSnapshot(this.state, this.playerId);
    report.war = warBulletin(this.state, this.world, this.playerId, (x) => isFriend(this.state, this.playerId, x));
    this.lastReport = { report, date: this.dateEl.textContent ?? '' };
    if (this.modal) {
      const month = this.lastReport.date.split(' ')[1] ?? '';
      this.badgeEl.querySelector('[data-open-report]')!.textContent = `${month} report ready`;
      this.badgeEl.classList.remove('hidden');
    } else if (this.autoPause || this.isReportOpen()) {
      this.openReport();
      if (this.autoPause) this.actions.onPause();
    } else {
      const month = this.lastReport.date.split(' ')[1] ?? '';
      this.badgeEl.querySelector('[data-open-report]')!.textContent = `${month} report ready`;
      this.badgeEl.classList.remove('hidden');
    }
  }

  /** Opens the latest report (from the badge or on the 1st of the month with auto-pause on). */
  openReport() {
    if (!this.lastReport) return;
    this.badgeEl.classList.add('hidden');
    const { report, date } = this.lastReport;
    this.reportEl.innerHTML = reportHtml(report, date, this.world.countryById.get(this.playerId)?.name ?? '', this.autoPause);
    this.reportEl.classList.remove('hidden');
    this.reportEl.querySelector('[data-close-report]')!.addEventListener('click', () => this.closeReport());
    this.reportEl.querySelector('[data-budget]')!.addEventListener('click', () => {
      this.closeReport();
      if (this.sidePanel?.id !== 'budget') this.toggleSidePanel('budget');
    });
    this.reportEl.querySelector<HTMLInputElement>('[data-autopause]')!.addEventListener('change', (e) => this.setAutoPause((e.target as HTMLInputElement).checked));
    this.layoutReport();
  }

  /** Places the report in the free map area between the open panels, so it never covers them.
   * When that area is too narrow, the province panel steps aside until the report closes (or the
   * report closes when the player has just opened a province). */
  private layoutReport(preferInfo = false) {
    this.placeReport(preferInfo);
    this.layoutModes();
  }

  /** Keeps the map-mode bar in the free space between the side panel and the province panel. */
  private layoutModes() {
    const gap = 12;
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;
    const left = this.side.classList.contains('hidden') ? 60 : this.side.getBoundingClientRect().right + gap;
    const right = this.panel.classList.contains('hidden') ? gap : window.innerWidth - this.panel.getBoundingClientRect().left + gap;
    screen.style.setProperty('--free-l', `${Math.round(left)}px`);
    screen.style.setProperty('--free-r', `${Math.round(right)}px`);
  }

  private placeReport(preferInfo: boolean) {
    if (!this.isReportOpen()) return;
    const W = window.innerWidth;
    const gap = 12;
    const sideOpen = !this.side.classList.contains('hidden');
    const railRight = this.root.querySelector('.rail')?.getBoundingClientRect().right ?? 86;
    const left = (sideOpen ? this.side.getBoundingClientRect().right : railRight) + gap;
    const infoOpen = this.province >= 0;
    const infoWidth = infoOpen ? this.panel.getBoundingClientRect().width || 330 : 0;
    const minWidth = Math.min(480, W - left - gap);
    if (infoOpen && W - left - infoWidth - 2 * gap < minWidth) {
      // The player just clicked a province: let it win and close the report.
      if (preferInfo) return this.closeReport();
      this.infoHiddenByReport = true;
      this.panel.classList.add('hidden');
    } else if (this.infoHiddenByReport && W - left - infoWidth - 2 * gap >= minWidth) {
      this.infoHiddenByReport = false;
      this.panel.classList.remove('hidden');
    }
    const right = this.infoHiddenByReport || !infoOpen ? gap : W - this.panel.getBoundingClientRect().left + gap;
    this.reportEl.style.left = `${Math.round(left)}px`;
    this.reportEl.style.right = `${Math.round(right)}px`;
  }
}

/** Rework item 2b: the Desk section of the monthly report (decided / defaulted, last few lines). */
function deskReportHtml(r: MonthlyReport): string {
  const d = r.desk;
  if (d.decided + d.defaulted + d.waiting === 0) return '';
  const head = `${d.decided} decided by you, ${d.defaulted} defaulted${d.waiting ? `, ${d.waiting} waiting (J)` : ''}`;
  return `<div class="sp-sec">Desk</div><div class="rp-proj${d.defaulted > d.decided ? ' bad' : ''}">${escapeHtml(head)}</div>${d.lines
    .map((l) => `<div class="rp-proj muted">${escapeHtml(l.text)}${l.auto ? ' <i>(default)</i>' : ''}</div>`)
    .join('')}`;
}

function reportHtml(r: MonthlyReport, date: string, country: string, autoPause: boolean): string {
  const sgn = (v: number, d = 1, unit = '') => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}${unit}`;
  const cls = (v: number | null, upIsGood: boolean | null) => (v === null || upIsGood === null || Math.abs(v) < 0.05 ? '' : v > 0 === upIsGood ? 'good' : 'bad');
  const ch = (v: number | null, unit: string, up: boolean | null) =>
    v === null ? '<td class="muted">—</td>' : `<td class="${cls(v, up)}">${unit === '$' ? sgn(v, 0, '').replace(/^([+−])/, '$1$') : sgn(v, unit === '%' ? 1 : 1, unit)}</td>`;
  return `<div class="report" role="dialog" aria-label="Monthly report">
    <div class="rp-head">
      <div><div class="stat-label">Monthly report · ${escapeHtml(country)}</div><div class="rp-date">${escapeHtml(date)}</div></div>
      <div class="rp-main"><span class="stat-label">${r.mainLabel}</span><b>${r.main.toFixed(1)}</b><span class="${r.mainDelta >= 0 ? 'good' : 'bad'}">${sgn(r.mainDelta)}</span></div>
    </div>
    ${r.war?.length ? `<div class="rp-war"><div class="sp-sec">War bulletin</div>${r.war.map((l) => `<div class="rp-proj${l.startsWith('  ') ? ' muted rp-war-b' : ''}">${escapeHtml(l.trim())}</div>`).join('')}</div>` : ''}
    <div class="rp-groups">${r.groups
      .map(
        (g) => `<div class="rg" title="${escapeHtml(g.name)}: ${g.value.toFixed(1)} (${sgn(g.delta)})"><span>${escapeHtml(g.name.replace(' & security', ''))}</span>
        <div class="bar"><i style="width:${Math.max(0, Math.min(100, g.value)).toFixed(0)}%"></i></div><b>${g.value.toFixed(0)}</b></div>`,
      )
      .join('')}</div>
    <div class="rp-cols">
      <div>
        <div class="sp-sec">Key numbers</div>
        <table class="rp-table"><thead><tr><th></th><th>Now</th><th>Month</th><th>12 mo</th></tr></thead><tbody>
          ${r.keys.map((k) => `<tr><td>${escapeHtml(k.label)}</td><td><b>${escapeHtml(k.value)}</b></td>${ch(k.month, k.unit, k.upIsGood)}${k.unit === '$' ? '<td></td>' : ch(k.year, k.unit, k.upIsGood)}</tr>`).join('')}
        </tbody></table>
      </div>
      <div>
        <div class="sp-sec">What changed and why</div>
        ${
          r.changes.length
            ? r.changes
                .map(
                  (c) => `<div class="rp-change"><b>${escapeHtml(c.label)} ${sgn(c.delta, 1, c.suffix)}</b>${
                    c.why.length ? ` — ${c.why.map((w) => `${escapeHtml(w.label)} (${sgn(w.delta)})`).join(', ')}` : ''
                  }</div>`,
                )
                .join('')
            : '<div class="muted">A quiet month: nothing moved more than usual.</div>'
        }
        ${deskReportHtml(r)}
        ${r.projects.length ? `<div class="sp-sec">Buildings</div>${r.projects.map((p) => `<div class="rp-proj">${escapeHtml(p)}</div>`).join('')}` : ''}
        ${r.resources.length ? `<div class="sp-sec">Resources</div>${r.resources.map((x) => `<div class="rp-proj${x.bad ? ' bad' : ''}">${escapeHtml(x.text)}</div>`).join('')}` : ''}
        ${r.factions.length ? `<div class="sp-sec">Factions</div>${r.factions.map((f) => `<div class="rp-proj">${escapeHtml(f)}</div>`).join('')}` : ''}
        ${r.warnings.length ? `<div class="sp-sec">Warnings</div>${r.warnings.map((w) => `<div class="rp-warn">${escapeHtml(w)}</div>`).join('')}` : ''}
      </div>
    </div>
    <div class="rp-foot">
      <label class="check"><input type="checkbox" data-autopause ${autoPause ? 'checked' : ''}/> Pause when the report opens</label>
      <span class="rp-btns"><button class="btn btn-small" data-budget>Open budget</button><button class="btn btn-primary btn-small" data-close-report>Close</button></span>
    </div>
  </div>`;
}
