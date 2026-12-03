// In-game interface: top bar (nation, date, pause and speed), hover tooltip and the info panel.

import type { WorldData } from '../data/world';
import type { Speed } from '../sim/clock';
import { countryCardHtml } from './countryCard';
import { escapeHtml, formatArea, formatPopulation } from './format';

export interface GameUiActions {
  onTogglePause(): void;
  onSpeed(speed: Speed): void;
  onExitToMenu(): void;
  onZoom(factor: number): void;
  onWorldView(): void;
  onFocusHome(): void;
  onClosePanel(): void;
}

export class GameUi {
  private dateEl!: HTMLElement;
  private pauseBtn!: HTMLButtonElement;
  private speedBtns: HTMLButtonElement[] = [];
  private panel!: HTMLElement;
  private tooltip!: HTMLElement;
  private menu!: HTMLElement;

  constructor(
    private readonly root: HTMLElement,
    private readonly world: WorldData,
    private readonly playerId: string,
    private readonly actions: GameUiActions,
  ) {
    this.render();
  }

  private render() {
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
              ${[1, 2, 3, 4, 5].map((s) => `<button class="speed" data-speed="${s}" title="Speed ${s} (key ${s})" aria-label="Speed ${s}"><span></span></button>`).join('')}
            </div>
          </div>
          <div class="tb-right">
            <button class="btn btn-ghost btn-small" data-menu>Menu</button>
          </div>
        </header>
        <div class="game-menu hidden">
          <button class="btn" data-resume>Resume</button>
          <button class="btn" data-exit>Exit to main menu</button>
        </div>
        <aside class="panel info-panel hidden" aria-live="polite"></aside>
        <div class="map-controls">
          <button class="mc" data-zoom-in title="Zoom in (+)" aria-label="Zoom in">+</button>
          <button class="mc" data-zoom-out title="Zoom out (−)" aria-label="Zoom out">−</button>
          <button class="mc mc-world" data-world title="Whole world (Home)" aria-label="Whole world">◎</button>
        </div>
        <div class="hint">Drag to move · wheel to zoom · click for details · Space pauses</div>
        <div class="attribution">Map: Natural Earth · Data: World Bank (CC BY 4.0), IMF</div>
        <div class="tooltip hidden"></div>
      </div>`;
    this.dateEl = this.root.querySelector('.tb-date')!;
    this.pauseBtn = this.root.querySelector('[data-pause]')!;
    this.speedBtns = [...this.root.querySelectorAll<HTMLButtonElement>('[data-speed]')];
    this.panel = this.root.querySelector('.info-panel')!;
    this.tooltip = this.root.querySelector('.tooltip')!;
    this.menu = this.root.querySelector('.game-menu')!;

    this.pauseBtn.addEventListener('click', () => this.actions.onTogglePause());
    this.speedBtns.forEach((b) => b.addEventListener('click', () => this.actions.onSpeed(Number(b.dataset.speed) as Speed)));
    this.root.querySelector('[data-home]')!.addEventListener('click', () => this.actions.onFocusHome());
    this.root.querySelector('[data-zoom-in]')!.addEventListener('click', () => this.actions.onZoom(1.6));
    this.root.querySelector('[data-zoom-out]')!.addEventListener('click', () => this.actions.onZoom(1 / 1.6));
    this.root.querySelector('[data-world]')!.addEventListener('click', () => this.actions.onWorldView());
    this.root.querySelector('[data-menu]')!.addEventListener('click', () => this.menu.classList.toggle('hidden'));
    this.root.querySelector('[data-resume]')!.addEventListener('click', () => this.menu.classList.add('hidden'));
    this.root.querySelector('[data-exit]')!.addEventListener('click', () => this.actions.onExitToMenu());
  }

  setDate(text: string) {
    if (this.dateEl.textContent !== text) this.dateEl.textContent = text;
  }

  setClock(paused: boolean, speed: Speed) {
    this.pauseBtn.classList.toggle('paused', paused);
    this.pauseBtn.innerHTML = paused ? '<span class="icon-play"></span>' : '<span class="icon-pause"></span>';
    this.root.querySelector('.tb-time')!.classList.toggle('is-paused', paused);
    this.speedBtns.forEach((b) => b.classList.toggle('on', Number(b.dataset.speed) <= speed));
  }

  showTooltip(province: number, x: number, y: number) {
    if (province < 0) {
      this.tooltip.classList.add('hidden');
      return;
    }
    const p = this.world.provinces[province];
    const owner = this.world.countryById.get(p.owner);
    const ctrl = p.controller ? this.world.countryById.get(p.controller) : null;
    this.tooltip.innerHTML = `
      <div class="tt-name">${escapeHtml(p.name)}</div>
      <div class="tt-country"><span class="swatch" style="background:${owner?.colour}"></span>${escapeHtml(owner?.name ?? p.owner)}</div>
      ${ctrl ? `<div class="tt-ctrl">Controlled by ${escapeHtml(ctrl.name)}</div>` : ''}`;
    this.tooltip.classList.remove('hidden');
    const r = this.tooltip.getBoundingClientRect();
    const left = Math.min(window.innerWidth - r.width - 8, x + 16);
    const top = Math.min(window.innerHeight - r.height - 8, y + 18);
    this.tooltip.style.transform = `translate(${left}px, ${top}px)`;
  }

  showProvince(province: number) {
    const p = this.world.provinces[province];
    const owner = this.world.countryById.get(p.owner)!;
    const ctrl = p.controller ? this.world.countryById.get(p.controller) : null;
    this.panel.classList.remove('hidden');
    this.panel.innerHTML = `
      <button class="panel-close" data-close aria-label="Close panel" title="Close (Esc)">×</button>
      <section class="prov">
        <div class="stat-label">${escapeHtml(p.type === 'Region' && p.parts > 1 ? `Province · ${p.parts} areas` : p.type || 'Province')}</div>
        <div class="prov-name">${escapeHtml(p.name)}</div>
        ${p.territory ? `<div class="prov-territory">Part of ${escapeHtml(p.territory)}</div>` : ''}
        ${ctrl ? `<div class="prov-occupied"><b>Controlled by ${escapeHtml(ctrl.name)}</b>${p.note ? `<br>${escapeHtml(p.note)}` : ''}</div>` : ''}
        <div class="stats stats-3">
          <div class="stat"><div class="stat-label">Area</div><div class="stat-value">${formatArea(p.area)}</div></div>
          <div class="stat"><div class="stat-label">Population</div><div class="stat-value muted-value">No data yet</div><div class="stat-sub">province figures come in Stage 2</div></div>
          ${p.city ? `<div class="stat"><div class="stat-label">Largest city</div><div class="stat-value">${escapeHtml(p.city)}</div><div class="stat-sub">${formatPopulation(p.cityPop ?? null)} (metro est.)</div></div>` : ''}
        </div>
      </section>
      <div class="divider"></div>
      ${countryCardHtml(owner, this.world)}`;
    this.panel.querySelector('[data-close]')!.addEventListener('click', () => this.actions.onClosePanel());
  }

  hidePanel() {
    this.panel.classList.add('hidden');
  }

  isPanelOpen() {
    return !this.panel.classList.contains('hidden');
  }
}
