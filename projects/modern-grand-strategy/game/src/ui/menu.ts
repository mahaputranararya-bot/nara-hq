// Loading screen, main menu and the data/credits window.

import type { WorldData } from '../data/world';
import { escapeHtml } from './format';

export function showLoading(root: HTMLElement, message: string) {
  root.innerHTML = `
    <div class="screen loading-screen">
      <div class="brand brand-center">
        <div class="brand-mark"></div>
        <div class="brand-title">PROJECT SOVEREIGN</div>
      </div>
      <div class="loading-msg">${escapeHtml(message)}</div>
      <div class="loading-bar"><div></div></div>
    </div>`;
}

export function showError(root: HTMLElement, message: string) {
  root.innerHTML = `
    <div class="screen loading-screen">
      <div class="brand brand-center"><div class="brand-title">PROJECT SOVEREIGN</div></div>
      <div class="error-box">
        <b>Something went wrong while starting the game.</b>
        <div>${escapeHtml(message)}</div>
        <div class="muted">This game needs a browser with WebGL 2 (recent Chrome, Edge or Firefox).</div>
      </div>
    </div>`;
}

export function showMenu(root: HTMLElement, world: WorldData, actions: { onNewGame(): void }) {
  root.innerHTML = `
    <div class="screen menu-screen">
      <div class="menu-shade"></div>
      <div class="menu-panel">
        <div class="brand">
          <div class="brand-mark"></div>
          <div>
            <div class="brand-title">PROJECT SOVEREIGN</div>
            <div class="brand-sub">Modern-world grand strategy</div>
          </div>
        </div>
        <div class="menu-date">
          <div class="stat-label">Start date</div>
          <div class="menu-date-value">1 January 2025</div>
          <div class="menu-date-sub">${world.countries.length} nations · ${world.provinces.length.toLocaleString('en-US')} provinces</div>
        </div>
        <nav class="menu-buttons">
          <button class="btn btn-primary" data-action="new">New game</button>
          <button class="btn" data-action="continue" disabled title="Saving and loading arrive in a later stage">Continue</button>
          <button class="btn" data-action="credits">Data &amp; credits</button>
        </nav>
        <div class="menu-foot">Stage 1 preview · world map · v0.1</div>
      </div>
    </div>`;
  root.querySelector('[data-action="new"]')!.addEventListener('click', actions.onNewGame);
  root.querySelector('[data-action="credits"]')!.addEventListener('click', () => showCredits(root, world));
}

export function showCredits(root: HTMLElement, world: WorldData) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  const sources = world.meta.sources
    .map(
      (s) => `<li><b>${escapeHtml(s.name)}</b><br><span class="muted">${escapeHtml(s.licence)}${s.note ? ` · ${escapeHtml(s.note)}` : ''}</span></li>`,
    )
    .join('');
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-label="Data and credits">
      <div class="modal-title">Data &amp; credits</div>
      <p>Project Sovereign is an original game. Real-world data is used as the starting point on 1 January 2025.</p>
      <ul class="source-list">${sources}</ul>
      <p class="muted">Economy figures are the latest available year up to 2024. Leaders and alliances were compiled by
      the team and are marked <i>unverified</i> until they are checked against official sources.
      Borders follow Natural Earth's de facto view; disputed places are noted in each country's panel.</p>
      <p class="muted">Data built ${escapeHtml(world.meta.builtAt.slice(0, 10))}.</p>
      <button class="btn btn-primary" data-close>Close</button>
    </div>`;
  const close = () => modal.remove();
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  modal.querySelector('[data-close]')!.addEventListener('click', close);
  root.appendChild(modal);
}
