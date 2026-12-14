// Main menu (title screen), error screen, and the "Data & credits" and "About" windows.
// The loading screen lives in loading.ts (re-exported here so main.ts can import it from one place).

import type { WorldData } from '../data/world';
import { GAME_NAME, GAME_VERSION, TAGLINE_DATE, TAGLINE_LEAD, brandUrl } from './brand';
import { escapeHtml } from './format';
import { mountMenuFx, type MapProjector } from './menuFx';
import { audio } from '../audio/engine';
import { SOUND_CREDIT, watchSoundControls } from './sound';

export { showLoading } from './loading';

export function showError(root: HTMLElement, message: string) {
  root.innerHTML = `
    <div class="screen loading-screen">
      <div class="loading-grid"></div>
      <div class="loading-center">
        <img class="loading-wordmark" src="${brandUrl('wordmark.svg')}" alt="${GAME_NAME}" width="228" height="36" />
        <div class="error-box">
          <b>Something went wrong while starting the game.</b>
          <div>${escapeHtml(message)}</div>
          <div class="muted">This game needs a browser with WebGL 2 (recent Chrome, Edge or Firefox).</div>
        </div>
      </div>
    </div>`;
}

export interface MenuActions {
  onNewGame(): void;
  onContinue(): void;
  /** Stage 6 step 4: start a new game as Indonesia with the guided tutorial. */
  onTutorial?(): void;
  /** The player has never started the tutorial: the button says "New here? Start here". */
  tutorialNew?: boolean;
}

export interface MenuHandle {
  /** Turns on the Continue button once a saved game is found. */
  enableContinue(label: string): void;
  /** Rework 4b: a save exists but cannot load (made before the new province map): say so on the button. */
  markOldSave(message: string): void;
  /** Shows a short message under the menu buttons (e.g. why a save could not load). */
  notice(message: string): void;
}

/**
 * Title screen. `map` (optional) is used to place the decorative routes between capitals;
 * without it the menu still works, just without that layer.
 */
export function showMenu(root: HTMLElement, world: WorldData, actions: MenuActions, map?: MapProjector): MenuHandle {
  root.innerHTML = `
    <div class="screen menu-screen">
      <div class="menu-fx menu-drift"></div>
      <div class="menu-shade"></div>
      <div class="menu-panel">
        <h1 class="menu-logo"><img src="${brandUrl('logo.svg')}" alt="${GAME_NAME}" width="400" height="102" /></h1>
        <div class="menu-tagline">${TAGLINE_LEAD} <span>${TAGLINE_DATE}</span></div>
        <div class="menu-facts">
          Modern-world grand strategy · ${world.countries.length} nations · ${world.provinces.length.toLocaleString('en-US')} provinces
        </div>
        <div class="menu-notice" role="status" hidden></div>
        <nav class="menu-buttons" aria-label="Main menu">
          <button class="btn btn-primary menu-btn" data-action="new"><span>New Game</span><i class="menu-chev"></i></button>
          <button class="btn menu-btn" data-action="continue" disabled title="No saved game yet">
            <span>Continue</span><small class="menu-soon">No save</small>
          </button>
          ${actions.onTutorial ? `<button class="btn menu-btn${actions.tutorialNew ? ' menu-btn-new' : ''}" data-action="tutorial" title="A guided tour of the game, playing as Indonesia (about 10 minutes)"><span>Tutorial</span>${actions.tutorialNew ? '<small class="menu-new">New here? Start here</small>' : '<i class="menu-chev"></i>'}</button>` : ''}
          <button class="btn menu-btn" data-action="credits"><span>Data &amp; credits</span><i class="menu-chev"></i></button>
          <button class="btn menu-btn" data-action="about"><span>About</span><i class="menu-chev"></i></button>
          <button class="btn menu-btn menu-sound" data-menu-sound title="Music and sound effects on or off (Shift+M)"><span>Sound</span><small>${audio.settings.on ? 'On' : 'Off'}</small></button>
        </nav>
      </div>
      <div class="menu-version">${GAME_VERSION}</div>
      <div class="menu-caption">The world on 1 January 2025</div>
    </div>`;
  const fx = root.querySelector<HTMLElement>('.menu-fx')!;
  if (map) mountMenuFx(fx, world, map);
  root.querySelector('[data-action="new"]')!.addEventListener('click', actions.onNewGame);
  root.querySelector('[data-action="tutorial"]')?.addEventListener('click', () => actions.onTutorial?.());
  root.querySelector('[data-action="credits"]')!.addEventListener('click', () => showCredits(root, world));
  root.querySelector('[data-action="about"]')!.addEventListener('click', () => showAbout(root, world));
  root.querySelector('[data-menu-sound]')!.addEventListener('click', () => audio.toggle());
  watchSoundControls();
  const cont = root.querySelector<HTMLButtonElement>('[data-action="continue"]')!;
  cont.addEventListener('click', () => {
    if (!cont.disabled) actions.onContinue();
  });
  return {
    enableContinue(label: string) {
      cont.disabled = false;
      cont.title = `Continue your saved game (${label})`;
      cont.innerHTML = `<span>Continue</span><small class="menu-save-label">${escapeHtml(label)}</small>`;
    },
    markOldSave(message: string) {
      cont.disabled = true;
      cont.title = message;
      cont.innerHTML = `<span>Continue</span><small class="menu-soon">Old save: new map</small>`;
      this.notice(message);
    },
    notice(message: string) {
      const n = root.querySelector<HTMLElement>('.menu-notice');
      if (!n) return;
      n.textContent = message;
      n.hidden = false;
    },
  };
}

/** Opens a window over the current screen. Closes with the button, a click outside, or Esc. */
function openModal(root: HTMLElement, label: string, html: string, extraClass = ''): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `<div class="modal ${extraClass}" role="dialog" aria-modal="true" aria-label="${escapeHtml(label)}">${html}</div>`;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  const close = () => {
    window.removeEventListener('keydown', onKey);
    backdrop.remove();
  };
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  window.addEventListener('keydown', onKey);
  root.appendChild(backdrop);
  backdrop.querySelector<HTMLElement>('[data-close]')?.focus({ preventScroll: true });
  return backdrop;
}

export function showCredits(root: HTMLElement, world: WorldData) {
  const sources = world.meta.sources
    .map(
      (s) => `<li><b>${escapeHtml(s.name)}</b><br><span class="muted">${escapeHtml(s.licence)}${s.note ? ` · ${escapeHtml(s.note)}` : ''}</span></li>`,
    )
    .join('');
  openModal(
    root,
    'Data and credits',
    `
      <div class="modal-title">Data &amp; credits</div>
      <p>${GAME_NAME} is an original game. Real-world data is used as the starting point on 1 January 2025.</p>
      <ul class="source-list">${sources}</ul>
      <p><b>Music and sound.</b> ${SOUND_CREDIT}</p>
      <p class="muted">Economy figures are the latest available year up to 2024. Leaders and alliances were compiled by
      the team and are marked <i>unverified</i> until they are checked against official sources.
      Borders follow Natural Earth's de facto view; disputed places are noted in each country's panel.</p>
      <p class="muted">Data built ${escapeHtml(world.meta.builtAt.slice(0, 10))}.</p>
      <button class="btn btn-primary" data-close>Close</button>`,
  );
}

/** Build stages from design.md §4. `now` marks the stage that is playable in this version. */
const STAGES: { n: number; name: string; what: string; now?: boolean }[] = [
  { n: 1, name: 'World map', what: 'Real borders and provinces, country and province info, time and game speeds.', now: true },
  { n: 2, name: 'Run a country', what: '13 ministries and their budgets, three taxes, regional projects, approval, monthly report, saving.' },
  { n: 3, name: 'Politics', what: 'Laws with trade-offs, elections and events.' },
  { n: 4, name: 'Land war', what: 'Armies, movement, battles, occupation and peace deals.' },
  { n: 5, name: 'Diplomacy and AI', what: 'Relations, alliances, sanctions, trade, and AI nations that play their own game.' },
  { n: 6, name: 'Depth', what: 'Research, navy and air force, trade routes, a tutorial, and playing on the web.' },
];

export function showAbout(root: HTMLElement, world: WorldData) {
  const stages = STAGES.map(
    (s) => `
      <li class="${s.now ? 'stage-now' : ''}">
        <span class="stage-n">${s.n}</span>
        <div><b>${escapeHtml(s.name)}</b>${s.now ? ' <span class="stage-tag">Playable now</span>' : ''}
        <div class="muted">${escapeHtml(s.what)}</div></div>
      </li>`,
  ).join('');
  openModal(
    root,
    `About ${GAME_NAME}`,
    `
      <div class="about-head">
        <img src="${brandUrl('emblem.svg')}" alt="" width="64" height="64" />
        <div>
          <div class="modal-title">About ${GAME_NAME}</div>
          <div class="about-meaning"><i>daulat</i> (Malay, Indonesian): sovereignty, power</div>
        </div>
      </div>
      <p>${GAME_NAME} is a modern-world grand strategy game. Choose any of ${world.countries.length} nations on the real
      map of 1 January 2025 and lead it. Running the country (budget, taxes, politics) will matter as much as war.</p>
      <div class="stat-label about-label">The plan, stage by stage</div>
      <ol class="stage-list">${stages}</ol>
      <div class="stat-label about-label">Controls</div>
      <div class="keys">
        <span><kbd>Drag</kbd> move the map</span>
        <span><kbd>Scroll</kbd> <kbd>+</kbd> <kbd>−</kbd> zoom</span>
        <span><kbd>Space</kbd> pause</span>
        <span><kbd>1</kbd>–<kbd>5</kbd> game speed</span>
        <span><kbd>Home</kbd> whole world</span>
        <span><kbd>Esc</kbd> close panel</span>
        <span><kbd>?</kbd> help and all keys (in a game)</span>
      </div>
      <p class="muted">An original game: its own name, logo, art and code. ${GAME_VERSION}.</p>
      <button class="btn btn-primary" data-close>Close</button>`,
    'modal-about',
  );
}
