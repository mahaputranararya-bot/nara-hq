// "Choose your nation" screen: search list on the left, map in the middle, details card on the right.

import type { WorldData } from '../data/world';
import type { CountryData } from '../data/types';
import type { MapView } from '../map/MapView';
import { countryCardHtml } from './countryCard';
import { escapeHtml, formatUsdShort } from './format';

type SortMode = 'gdp' | 'name' | 'population';

export interface PickerActions {
  onBack(): void;
  onStart(countryId: string, options: { historicalEvents: boolean }): void;
}

/** Lower-case and strip accents so "turkiye" finds "Türkiye" and "cote" finds "Côte d'Ivoire". */
export function normaliseSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

export function searchCountries(countries: CountryData[], query: string): CountryData[] {
  const q = normaliseSearch(query);
  if (!q) return countries;
  return countries.filter((c) => {
    const hay = normaliseSearch(`${c.name} ${c.shortName} ${c.id} ${c.leader.name ?? ''} ${c.capital?.name ?? ''}`);
    return hay.includes(q);
  });
}

export class CountryPicker {
  private selected: string | null = null;
  /** New-game setting: real 2025 leader changes as events (off by default). */
  private historical = false;
  private sort: SortMode = 'gdp';
  private query = '';
  private listEl!: HTMLElement;
  private cardEl!: HTMLElement;

  constructor(
    private readonly root: HTMLElement,
    private readonly world: WorldData,
    private readonly map: MapView,
    private readonly actions: PickerActions,
  ) {
    this.render();
  }

  private render() {
    this.root.innerHTML = `
      <div class="screen picker-screen">
        <aside class="panel picker-panel">
          <div class="panel-top">
            <button class="btn btn-ghost btn-small" data-back>← Back</button>
            <div class="panel-title">Choose your nation</div>
            <div class="panel-sub">Start date: 1 January 2025 · click a country on the map or search</div>
          </div>
          <div class="search-row">
            <input class="search" type="text" autocomplete="off" spellcheck="false" placeholder="Search country, leader or capital…" aria-label="Search countries" />
          </div>
          <div class="sort-row">
            <span class="muted">Sort:</span>
            <button class="pill active" data-sort="gdp">Economy</button>
            <button class="pill" data-sort="population">Population</button>
            <button class="pill" data-sort="name">A–Z</button>
          </div>
          <div class="country-list" role="listbox"></div>
        </aside>
        <aside class="panel details-panel hidden"></aside>
      </div>`;
    this.listEl = this.root.querySelector('.country-list')!;
    this.cardEl = this.root.querySelector('.details-panel')!;
    const search = this.root.querySelector<HTMLInputElement>('.search')!;
    search.addEventListener('input', () => {
      this.query = search.value;
      this.renderList();
    });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = searchCountries(this.sorted(), this.query)[0];
        if (first) this.select(first.id, true);
      }
    });
    this.root.querySelector('[data-back]')!.addEventListener('click', () => this.actions.onBack());
    this.root.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach((b) =>
      b.addEventListener('click', () => {
        this.sort = b.dataset.sort as SortMode;
        this.root.querySelectorAll('[data-sort]').forEach((x) => x.classList.toggle('active', x === b));
        this.renderList();
      }),
    );
    this.renderList();
    setTimeout(() => search.focus(), 50);
  }

  private sorted(): CountryData[] {
    const list = [...this.world.countries];
    if (this.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (this.sort === 'population') list.sort((a, b) => (b.economy.population ?? -1) - (a.economy.population ?? -1));
    else list.sort((a, b) => (b.economy.gdpUsd ?? -1) - (a.economy.gdpUsd ?? -1));
    return list;
  }

  private renderList() {
    const list = searchCountries(this.sorted(), this.query);
    this.listEl.innerHTML = list.length
      ? list
          .map(
            (c) => `
        <button class="country-row${c.id === this.selected ? ' selected' : ''}" data-id="${c.id}" role="option">
          <span class="swatch" style="background:${c.colour}"></span>
          <span class="row-name">${escapeHtml(c.name)}</span>
          <span class="row-meta">${this.sort === 'population' ? escapeHtml(shortPop(c.economy.population)) : formatUsdShort(c.economy.gdpUsd)}</span>
        </button>`,
          )
          .join('')
      : `<div class="muted empty">No country matches “${escapeHtml(this.query)}”.</div>`;
    this.listEl.querySelectorAll<HTMLButtonElement>('.country-row').forEach((row) =>
      row.addEventListener('click', () => this.select(row.dataset.id!, true)),
    );
  }

  /** Selects a country (from the list or from a map click). */
  select(id: string, fly: boolean) {
    const c = this.world.countryById.get(id);
    if (!c) return;
    this.selected = id;
    this.map.setSelectedCountry(id, true);
    if (fly) this.map.flyToCountry(id, { padLeft: 380, padRight: 370, padTop: 30, maxZoom: 14 });
    this.listEl.querySelectorAll('.country-row').forEach((r) => r.classList.toggle('selected', (r as HTMLElement).dataset.id === id));
    this.listEl.querySelector<HTMLElement>(`[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    this.cardEl.classList.remove('hidden');
    this.cardEl.innerHTML = `
      ${countryCardHtml(c, this.world, { compact: true })}
      <label class="check new-setting" title="Real 2025 leader changes happen on their dates; your own country gets a choice."><input type="checkbox" data-historical ${this.historical ? 'checked' : ''}/> Historical events</label>
      <button class="btn btn-primary btn-wide" data-start>Lead ${escapeHtml(c.name)}</button>`;
    this.cardEl.querySelector<HTMLInputElement>('[data-historical]')!.addEventListener('change', (e) => (this.historical = (e.target as HTMLInputElement).checked));
    this.cardEl.querySelector('[data-start]')!.addEventListener('click', () => this.actions.onStart(id, { historicalEvents: this.historical }));
  }

  getSelected() {
    return this.selected;
  }
}

function shortPop(n: number | null): string {
  if (n === null) return '—';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  return `${Math.round(n / 1e3)}K`;
}
