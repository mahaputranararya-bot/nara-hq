// Entry point: loads data, builds the map, then moves between menu -> country picker -> game.

import './ui/styles.css';
import { loadWorld, type WorldData } from './data/world';
import { buildProvinceShapes } from './map/geometry';
import { MapView } from './map/MapView';
import { buildScenario, diplomacy, missiles, navair, research, resources, rentsFromInput, clockStep, createClock, DEFAULT_SPEED, createInitialState, dayToDate, formatDate, tick, type ClockState, type GameState, type Speed } from './sim';
import { CountryPicker } from './ui/picker';
import { GameUi } from './ui/game';
import { showError, showLoading, showMenu, type MenuHandle } from './ui/menu';
import { loadGame, OLD_SAVE_MESSAGE, savedSpeed, saveInfo, saveInfoLoadable, storeGame } from './ui/save';
import { HELP_KEYS, panelForKey } from './ui/keys';
import { Tutorial } from './ui/tutorial';
import { TUTORIAL_COUNTRY, readTutorialStatus, type TutorialCtx } from './ui/tutorialSteps';
import { audio } from './audio/engine';
import { CONFIRM_ORDERS, CueWatcher } from './audio/watch';
import { moodInputFrom, selectMood } from './audio/mood';
import { setOrderListener } from './sim';

const ui = document.getElementById('ui')!;
const mapHost = document.getElementById('map')!;

type Screen = 'loading' | 'menu' | 'picker' | 'game';

interface App {
  world: WorldData;
  map: MapView;
  screen: Screen;
  picker: CountryPicker | null;
  gameUi: GameUi | null;
  game: GameState | null;
  clock: ClockState;
  /** Stage 6 step 4: the guided tutorial (null when it is not running). */
  tutorial: Tutorial | null;
  /** Save button clicks in this game (the tutorial's "Save" step watches it). */
  saves: number;
  /** Rework 11: watches the game for sounds to play (null outside a game). */
  sound: CueWatcher | null;
}

let app: App;

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

async function boot() {
  showLoading(ui, 'Loading world data…');
  const world = await loadWorld();
  showLoading(ui, 'Drawing the world map…');
  await nextFrame();
  const shapes = buildProvinceShapes(world.topology);
  const map = await MapView.create(mapHost, world, shapes);
  app = { world, map, screen: 'loading', picker: null, gameUi: null, game: null, clock: createClock(), tutorial: null, saves: 0, sound: null };
  // Small hook for automated tests and debugging in the browser console.
  // (`__sovereign` is the old name, still used by scripts/screenshots.cjs.)
  (window as any).__daulat = (window as any).__sovereign = app;
  setupSound();
  map.setCallbacks({
    onHover: (province, x, y) => {
      if (app.screen === 'game') app.gameUi?.showTooltip(province, x, y);
    },
    onClick: (province, lon, lat) => {
      // Rework 7b: a click on the sea opens the sea area panel (Sea & air mode).
      if (province < 0 && app.screen === 'game' && app.gameUi?.seaClicked(lon, lat)) return void app.map.setSelectedProvince(-1);
      onMapClick(province);
    },
    onZoneClick: (zone) => {
      if (app.screen !== 'game') return;
      app.map.setSelectedProvince(-1);
      app.gameUi?.showSea(zone);
    },
    onChipClick: (province, add) => {
      if (app.screen !== 'game') return;
      if (!app.gameUi?.chipClicked(province, add)) onMapClick(province);
    },
    onRightClick: (province, lon, lat) => {
      if (app.screen !== 'game') return;
      if (!app.gameUi?.navalRightClick(province, lon, lat)) app.gameUi?.moveSelectedTo(province);
    },
    onNavalClick: (key, add) => {
      if (app.screen === 'game') app.gameUi?.navalClicked(key, add);
    },
    onBoxSelect: (provinces) => {
      if (app.screen === 'game') app.gameUi?.boxSelect(provinces);
    },
    onSiteHover: (site, x, y) => {
      if (app.screen === 'game') app.gameUi?.showSiteTooltip(site, x, y);
    },
    onSiteClick: (site) => {
      if (app.screen !== 'game' || !app.game?.resources?.sites?.[site]) return;
      app.gameUi?.showSite(site);
    },
  });
  goMenu();
  requestAnimationFrame(gameLoop);
}

function goMenu(): MenuHandle {
  stopTutorial();
  app.sound = null;
  audio.setMood('menu');
  app.screen = 'menu';
  app.game = null;
  app.picker = null;
  app.gameUi = null;
  app.map.setInteractive(false);
  app.map.setSelectedCountry(null);
  app.map.setSelectedProvince(-1);
  app.map.fitWorld();
  document.body.dataset.screen = 'menu';
  app.map.setProvinceColours(null);
  app.map.setUnits([], [], []);
  app.map.setSites([], -1);
  app.map.setOwnership(
    app.world.provinces.map((p) => p.owner),
    app.world.provinces.map((p) => p.controller ?? p.owner),
  );
  const menu = showMenu(ui, app.world, { onNewGame: goPicker, onContinue: continueGame, onTutorial: () => startGame(TUTORIAL_COUNTRY, undefined, DEFAULT_SPEED, { tutorial: true }), tutorialNew: readTutorialStatus() === 'new' }, app.map);
  // Enable "Continue" when a saved game exists (storage errors just leave it disabled).
  saveInfo().then((info) => {
    if (!info || app.screen !== 'menu') return;
    // Rework 4b: saves from before the fair province map (save version 3) cannot load.
    if (!saveInfoLoadable(info)) {
      menu.markOldSave(OLD_SAVE_MESSAGE);
      return;
    }
    const name = app.world.countryById.get(info.player)?.name ?? info.player;
    menu.enableContinue(`${name} · ${formatDate(dayToDate(info.day))}`);
  });
  return menu;
}

async function continueGame() {
  showLoading(ui, 'Loading your saved game…');
  await nextFrame();
  const save = await loadGame(app.world.provinces.length);
  if (!save || 'error' in save) {
    const menu = goMenu();
    if (save && menu) menu.notice(save.error);
    return;
  }
  // Saves from before Stage 5 switch diplomacy on from the saved date.
  diplomacy.ensureDiplomacy(save.state);
  // Saves from before Stage 6 switch research on (start techs as in 2025, no progress yet).
  research.ensureResearch(save.state);
  // Saves from before Stage 6 step 2 get fleets and air wings from the loaded date.
  navair.ensureNavAir(save.state, app.world.military);
  // Rework 7a: saves with the old circle sea zones move their fleets to the real sea areas.
  navair.migrateSeaAreas(save.state, app.world.military);
  // Rework 7c: saves from before air regions get them (wings guard their base's region or fly over a front).
  navair.migrateAirRegions(save.state, app.world.military);
  // Saves from before Stage 6 step 3 get resources and trade from the loaded date (that day is neutral).
  resources.ensureResources(save.state, rentsFromInput(buildScenario({ countries: app.world.countries, provinces: app.world.provinces })));
  // Rework 9: saves from before missiles get estimated stocks, plants and air-defence sites.
  missiles.ensureMissiles(save.state);
  startGame(save.player, save.state, savedSpeed(save));
}

function goPicker() {
  app.screen = 'picker';
  document.body.dataset.screen = 'picker';
  app.map.setInteractive(true);
  app.map.setSelectedProvince(-1);
  app.picker = new CountryPicker(ui, app.world, app.map, {
    onBack: goMenu,
    onStart: (id, opts) => startGame(id, undefined, DEFAULT_SPEED, opts),
  });
}

function startGame(countryId: string, loaded?: GameState, speed: Speed = DEFAULT_SPEED, options: { historicalEvents?: boolean; tutorial?: boolean } = {}) {
  stopTutorial();
  const world = app.world;
  app.saves = 0;
  app.map.setInteractive(true); // also when the game starts straight from the menu (tutorial)
  app.screen = 'game';
  document.body.dataset.screen = 'game';
  app.picker = null;
  app.game =
    loaded ??
    createInitialState(
      { ...buildScenario({ countries: world.countries, provinces: world.provinces, wars: world.wars, world: world.start, military: world.military, blocs: world.blocs }), options: { historicalEvents: !!options.historicalEvents, diplomacy: true, research: true, navy: true, resources: true } },
      Date.now() >>> 0,
      countryId,
    );
  const game = app.game;
  app.sound = new CueWatcher(game, countryId);
  audio.setMood(selectMood(moodInputFrom(game, countryId)));
  app.clock = createClock();
  app.clock.speed = speed;
  app.map.setSelectedCountry(null);
  app.map.setSelectedProvince(-1);
  app.map.setProvinceColours(null);
  app.gameUi = new GameUi(ui, world, game, countryId, {
    onTogglePause: togglePause,
    onSpeed: setSpeed,
    onAutoSlow: (reason) => {
      // Design v0.3 §1.2 auto-slow: at speeds 3-5, drop to normal when something needs attention.
      if (app.clock.speed < 3 || app.clock.paused) return;
      setSpeed(2);
      app.gameUi?.toast(`${reason}: speed set to normal (2).`);
    },
    onExitToMenu: goMenu,
    onRestart: () => startGame(countryId, undefined, DEFAULT_SPEED, { historicalEvents: !!game.politics?.settings.historicalEvents }),
    onZoom: (f) => app.map.zoomBy(f),
    onWorldView: () => app.map.fitWorld(),
    onFocusHome: () => app.map.flyToCountry(countryId, { padTop: 60, maxZoom: 14 }),
    onClosePanel: closePanel,
    onSave: saveNow,
    onMapMode: (colours, stripes) => app.map.setProvinceColours(colours, stripes),
    onUnits: (chips, battles, paths) => app.map.setUnits(chips, battles, paths),
    onStrikes: (marks, target) => app.map.setStrikes(marks, target),
    onFront: (pairs, arrows) => {
      app.map.setFront(pairs);
      app.map.setArrows(arrows);
    },
    onNaval: (markers, zones, lines) => app.map.setNaval(markers, zones, lines),
    onTradeLines: (lines) => app.map.setTradeLines(lines),
    onAirRegions: (view) => app.map.setAirRegions(view),
    onSites: (markers, selected) => app.map.setSites(markers, selected),
    onFocusPoint: (lon, lat) => app.map.lookAt(lon, lat, Math.max(3, Math.min(6, app.map.getZoomFactor()))),
    onOwnership: (owner, controller) => app.map.setOwnership(owner, controller),
    onFocusProvince: (p) => {
      const d = app.world.provinces[p];
      if (!d) return;
      const [lon, lat] = app.map.toLonLatOfMap(d.lx, d.ly);
      app.map.lookAt(lon, lat, Math.max(5, app.map.getZoomFactor()));
      app.map.setSelectedProvince(p);
    },
    onPause: () => {
      if (!app.clock.paused) togglePause();
    },
    onResume: () => {
      if (app.clock.paused) togglePause();
    },
    isPaused: () => app.clock.paused,
    onTutorial: tutorialFromGame,
    tutorialLabel: () => (countryId === TUTORIAL_COUNTRY ? (app.tutorial ? 'Restart the tutorial' : 'Start the tutorial') : 'Tutorial (new game as Indonesia)'),
    helpHint: !loaded && !options.tutorial && readTutorialStatus() === 'new',
  });
  if (loaded) app.gameUi.toast(`Loaded: ${formatDate(dayToDate(game.day))}`);
  updateHud();
  app.map.flyToCountry(countryId, { padTop: 60, maxZoom: 14 });
  if (options.tutorial) startTutorial();
}

// ---------------------------------------------------------------- tutorial (Stage 6 step 4)

function startTutorial() {
  stopTutorial();
  const gameUi = app.gameUi;
  const game = app.game;
  const host = ui.querySelector<HTMLElement>('.game-screen');
  if (!gameUi || !game || !host) return;
  const ctx: TutorialCtx = {
    state: game,
    player: game.player ?? TUTORIAL_COUNTRY,
    paused: () => app.clock.paused,
    speed: () => app.clock.speed,
    zoom: () => app.map.getZoomFactor(),
    mapMode: () => gameUi.getMapMode(),
    sidePanel: () => gameUi.sidePanelId(),
    milTab: () => gameUi.milTab(),
    provinceOwner: () => gameUi.provinceOwner(),
    reportOpen: () => gameUi.isReportOpen(),
    divisionsSelected: () => gameUi.divisionsSelected(),
    saves: () => app.saves,
  };
  app.tutorial = new Tutorial(host, ctx, {
    pause: () => {
      if (!app.clock.paused) togglePause();
    },
    blocked: () => gameUi.isModalOpen() || gameUi.isHelpOpen(),
    closeProvince: () => {
      if (gameUi.isPanelOpen()) closePanel();
    },
    flyTo: (c) => {
      const right = ui.querySelector('.side-panel:not(.hidden)')?.getBoundingClientRect().right ?? 90;
      app.map.flyToCountry(c, { padLeft: right + 20, padRight: 60, padTop: 70, maxZoom: 6 });
    },
    onEnd: (finished) => {
      app.tutorial = null;
      gameUi.toast(finished ? 'Tutorial finished. Press ? any time for help.' : 'Tutorial closed. Restart it any time from the ? button.');
    },
  });
}

function stopTutorial() {
  app.tutorial?.stop();
  app.tutorial = null;
}

/** "Tutorial" in the help overlay or the game menu: restart it here (Indonesia) or start a new Indonesia game. */
function tutorialFromGame() {
  if (!app.game) return;
  if (app.game.player === TUTORIAL_COUNTRY) return startTutorial();
  if (window.confirm('The tutorial plays as Indonesia in a new game. Start it now? Anything you have not saved in this game is lost.')) startGame(TUTORIAL_COUNTRY, undefined, DEFAULT_SPEED, { tutorial: true });
}

function onMapClick(province: number) {
  if (app.screen === 'picker') {
    if (province >= 0) app.picker?.select(app.world.provinces[province].owner, false);
    return;
  }
  if (app.screen === 'game') {
    if (province < 0) {
      closePanel();
      return;
    }
    app.map.setSelectedProvince(province);
    app.gameUi?.showProvince(province);
  }
}

async function saveNow() {
  if (!app.game || !app.gameUi) return;
  const ui = app.gameUi;
  app.saves++;
  const why = await storeGame(app.game, app.clock.speed);
  if (why) ui.toast(`Could not save: ${why}`, true);
  else ui.toast(`Game saved (${formatDate(dayToDate(app.game.day))})`);
}

function closePanel() {
  app.map.setSelectedProvince(-1);
  app.gameUi?.hidePanel();
}

function togglePause() {
  app.clock.paused = !app.clock.paused;
  app.clock.carry = 0;
  updateHud();
}

function setSpeed(speed: Speed) {
  app.clock.speed = speed;
  updateHud();
}

function updateHud() {
  if (!app.game || !app.gameUi) return;
  app.gameUi.setDate(formatDate(dayToDate(app.game.day)));
  app.gameUi.setClock(app.clock.paused, app.clock.speed);
}

let last = performance.now();
function gameLoop(now: number) {
  const dt = now - last;
  last = now;
  if (app.screen === 'game' && app.game && !app.gameUi?.isModalOpen()) {
    const days = clockStep(app.clock, dt);
    let newMonth = false;
    for (let i = 0; i < days; i++) {
      if (tick(app.game).newMonth) {
        newMonth = true;
        break; // stop at the 1st so the monthly report shows the right month
      }
    }
    if (days > 0) {
      updateHud();
      app.gameUi?.afterTick(newMonth);
      if (app.sound) {
        audio.cues(app.sound.check(app.game, newMonth));
        audio.setMood(selectMood(moodInputFrom(app.game, app.game.player ?? '')));
      }
    }
  }
  requestAnimationFrame(gameLoop);
}

/** Rework 11: sound starts on the first click or key (browser rule); buttons click softly; queued orders chime. */
function setupSound() {
  (window as any).__daulatAudio = audio;
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('button') && !(t.closest('button') as HTMLButtonElement).disabled) audio.cue('click');
  });
  setOrderListener((o) => {
    if (app.screen === 'game' && (o as { country?: string }).country === app.game?.player && CONFIRM_ORDERS.has(o.kind)) audio.cue('confirm');
  });
}

window.addEventListener('keydown', (e) => {
  if (!app || (e.target as HTMLElement)?.tagName === 'INPUT') return;
  // Rework 11: Shift+M turns all sound on or off (on any screen; plain M still opens Military).
  if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyM') {
    e.preventDefault();
    audio.toggle();
    return;
  }
  if (app.screen === 'game') {
    if (app.gameUi?.isHelpOpen()) {
      // The help overlay is open: Esc or ? / H closes it; other keys wait.
      if (e.key === 'Escape' || HELP_KEYS.includes(e.key.toLowerCase())) app.gameUi.closeHelp();
      if (e.code === 'Space') e.preventDefault();
      return;
    }
    if (app.gameUi?.isModalOpen()) {
      // A popup is open: only Esc (close it) works; the game stays paused until it is answered.
      if (e.key === 'Escape') app.gameUi.dismissModal();
      if (e.code === 'Space') e.preventDefault();
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      togglePause();
    } else if (/^Digit[1-5]$/.test(e.code)) setSpeed(Number(e.code.slice(5)) as Speed);
    else if (e.key === 'Escape') {
      if (app.gameUi?.hasSelection()) app.gameUi.clearSelection();
      else if (app.gameUi?.isReportOpen()) app.gameUi.closeReport();
      else if (app.gameUi?.isPanelOpen()) closePanel();
      else app.gameUi?.closeSidePanel();
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (HELP_KEYS.includes(e.key.toLowerCase())) app.gameUi?.toggleHelp();
      const panel = panelForKey(e.key);
      if (panel) app.gameUi?.toggleSidePanel(panel);
    }
  }
  if (app.screen === 'game' || app.screen === 'picker') {
    const step = 80;
    if (e.key === '+' || e.key === '=') app.map.zoomBy(1.7);
    else if (e.key === '-' || e.key === '_') app.map.zoomBy(1 / 1.7);
    else if (e.key === 'Home') app.map.fitWorld();
    else if (e.key === 'ArrowLeft' || e.key === 'a') app.map.panBy(step, 0);
    else if (e.key === 'ArrowRight' || e.key === 'd') app.map.panBy(-step, 0);
    else if (e.key === 'ArrowUp' || (e.key === 'w' && app.screen === 'picker')) app.map.panBy(0, step); // W = War panel in game
    else if (e.key === 'ArrowDown' || e.key === 's') app.map.panBy(0, -step);
  }
});

boot().catch((err) => {
  console.error(err);
  showError(ui, err instanceof Error ? err.message : String(err));
});
