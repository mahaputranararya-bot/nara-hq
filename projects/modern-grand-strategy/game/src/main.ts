// Entry point: loads data, builds the map, then moves between menu -> country picker -> game.

import './ui/styles.css';
import { loadWorld, type WorldData } from './data/world';
import { buildProvinceShapes } from './map/geometry';
import { MapView } from './map/MapView';
import { clockStep, createClock, createInitialState, dayToDate, formatDate, tick, type ClockState, type GameState, type Speed } from './sim';
import { CountryPicker } from './ui/picker';
import { GameUi } from './ui/game';
import { showError, showLoading, showMenu } from './ui/menu';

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
  app = { world, map, screen: 'loading', picker: null, gameUi: null, game: null, clock: createClock() };
  // Small hook for automated tests and debugging in the browser console.
  // (`__sovereign` is the old name, still used by scripts/screenshots.cjs.)
  (window as any).__daulat = (window as any).__sovereign = app;
  map.setCallbacks({
    onHover: (province, x, y) => {
      if (app.screen === 'game') app.gameUi?.showTooltip(province, x, y);
    },
    onClick: (province) => onMapClick(province),
  });
  goMenu();
  requestAnimationFrame(gameLoop);
}

function goMenu() {
  app.screen = 'menu';
  app.game = null;
  app.picker = null;
  app.gameUi = null;
  app.map.setInteractive(false);
  app.map.setSelectedCountry(null);
  app.map.setSelectedProvince(-1);
  app.map.fitWorld();
  document.body.dataset.screen = 'menu';
  showMenu(ui, app.world, { onNewGame: goPicker }, app.map);
}

function goPicker() {
  app.screen = 'picker';
  document.body.dataset.screen = 'picker';
  app.map.setInteractive(true);
  app.map.setSelectedProvince(-1);
  app.picker = new CountryPicker(ui, app.world, app.map, {
    onBack: goMenu,
    onStart: startGame,
  });
}

function startGame(countryId: string) {
  const world = app.world;
  app.screen = 'game';
  document.body.dataset.screen = 'game';
  app.picker = null;
  app.game = createInitialState(
    {
      countries: world.countries,
      provinces: world.provinces.map((p) => ({ owner: p.owner, controller: p.controller })),
    },
    Date.now() >>> 0,
    countryId,
  );
  app.clock = createClock();
  app.map.setSelectedCountry(null);
  app.map.setSelectedProvince(-1);
  app.gameUi = new GameUi(ui, world, countryId, {
    onTogglePause: togglePause,
    onSpeed: setSpeed,
    onExitToMenu: goMenu,
    onZoom: (f) => app.map.zoomBy(f),
    onWorldView: () => app.map.fitWorld(),
    onFocusHome: () => app.map.flyToCountry(countryId, { padTop: 60, maxZoom: 14 }),
    onClosePanel: closePanel,
  });
  updateHud();
  app.map.flyToCountry(countryId, { padTop: 60, maxZoom: 14 });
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
  if (app.screen === 'game' && app.game) {
    const days = clockStep(app.clock, dt);
    for (let i = 0; i < days; i++) tick(app.game);
    if (days > 0) updateHud();
  }
  requestAnimationFrame(gameLoop);
}

window.addEventListener('keydown', (e) => {
  if (!app || (e.target as HTMLElement)?.tagName === 'INPUT') return;
  if (app.screen === 'game') {
    if (e.code === 'Space') {
      e.preventDefault();
      togglePause();
    } else if (/^Digit[1-5]$/.test(e.code)) setSpeed(Number(e.code.slice(5)) as Speed);
    else if (e.key === 'Escape') closePanel();
  }
  if (app.screen === 'game' || app.screen === 'picker') {
    const step = 80;
    if (e.key === '+' || e.key === '=') app.map.zoomBy(1.7);
    else if (e.key === '-' || e.key === '_') app.map.zoomBy(1 / 1.7);
    else if (e.key === 'Home') app.map.fitWorld();
    else if (e.key === 'ArrowLeft' || e.key === 'a') app.map.panBy(step, 0);
    else if (e.key === 'ArrowRight' || e.key === 'd') app.map.panBy(-step, 0);
    else if (e.key === 'ArrowUp' || e.key === 'w') app.map.panBy(0, step);
    else if (e.key === 'ArrowDown' || e.key === 's') app.map.panBy(0, -step);
  }
});

boot().catch((err) => {
  console.error(err);
  showError(ui, err instanceof Error ? err.message : String(err));
});
