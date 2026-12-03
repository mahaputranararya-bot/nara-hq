// HTML for the country details block (used by the country picker and the info panel).

import type { WorldData } from '../data/world';
import type { CountryData, Economy } from '../data/types';
import { escapeHtml, formatInt, formatPct, formatPopulation, formatUsd } from './format';

function stat(label: string, value: string, sub?: string, title?: string): string {
  return `<div class="stat"${title ? ` title="${escapeHtml(title)}"` : ''}>
    <div class="stat-label">${escapeHtml(label)}</div>
    <div class="stat-value">${escapeHtml(value)}</div>
    ${sub ? `<div class="stat-sub">${escapeHtml(sub)}</div>` : ''}
  </div>`;
}

function yearOf(c: CountryData, key: keyof Economy): string | undefined {
  const y = c.dataYears[key];
  const s = c.dataSources[key];
  return y ? `${y}${s ? ` · ${s}` : ''}` : undefined;
}

/** Current numbers from the running game (replace the 2025 start data in the card). */
export interface LiveCountryNumbers {
  /** e.g. "1 Jan 2030" */
  date: string;
  population: number;
  gdpUsd: number;
  growthPct: number;
  inflationPct: number;
  unemploymentPct: number;
  debtPctGdp: number;
}

export function countryCardHtml(c: CountryData, world: WorldData, opts: { compact?: boolean; live?: LiveCountryNumbers } = {}): string {
  const lv = opts.live;
  const e = lv
    ? {
        ...c.economy,
        population: lv.population,
        gdpUsd: lv.gdpUsd,
        gdpPerCapitaUsd: lv.population > 0 ? lv.gdpUsd / lv.population : null,
        gdpGrowthPct: lv.growthPct,
        inflationPct: lv.inflationPct,
        unemploymentPct: lv.unemploymentPct,
        govDebtPctGdp: lv.debtPctGdp,
      }
    : c.economy;
  const nowSub = lv ? `now · ${lv.date}` : undefined;
  const src = (key: keyof Economy) => nowSub ?? yearOf(c, key);
  const L = c.leader;
  const leaderName = L.name ? escapeHtml(L.name) : '<span class="muted">Not filled in yet</span>';
  const blocs = c.blocs
    .map((id) => world.blocById.get(id))
    .filter(Boolean)
    .map((b) => `<span class="chip chip-${escapeHtml(b!.type.replace(/\s+/g, '-'))}" title="${escapeHtml(b!.fullName)}">${escapeHtml(b!.name)}</span>`)
    .join('');
  const popReason = c.nullReasons.population;
  const gdpReason = c.nullReasons.gdpUsd;
  return `
  <div class="country-card">
    <div class="cc-head">
      <span class="swatch swatch-lg" style="background:${c.colour}"></span>
      <div>
        <div class="cc-name">${escapeHtml(c.name)}</div>
        <div class="cc-gov">${escapeHtml(L.government ?? 'Government type not filled in yet')}</div>
      </div>
    </div>
    ${c.status ? `<div class="cc-status">${escapeHtml(c.status)}</div>` : ''}
    <div class="cc-leader">
      <div class="stat-label">Leader on 1 Jan 2025</div>
      <div class="leader-name">${leaderName}</div>
      <div class="leader-title">${escapeHtml(L.title)}${L.party ? ` · ${escapeHtml(L.party)}` : ''}</div>
      ${L.note && !opts.compact ? `<div class="leader-note">${escapeHtml(L.note)}</div>` : ''}
      <div class="tag-unverified" title="Leader data was compiled by the team and has not been checked against official sources yet.">unverified</div>
    </div>
    <div class="stats">
      ${stat('Population', formatPopulation(e.population), popReason && !lv ? 'see note' : src('population'), popReason)}
      ${stat('GDP', formatUsd(e.gdpUsd), gdpReason && !lv ? 'see note' : src('gdpUsd'), gdpReason)}
      ${stat('GDP per person', e.gdpPerCapitaUsd === null ? 'No data' : formatUsd(e.gdpPerCapitaUsd), src('gdpPerCapitaUsd'))}
      ${stat('Growth', formatPct(e.gdpGrowthPct), src('gdpGrowthPct'))}
      ${opts.compact ? '' : stat('Inflation', formatPct(e.inflationPct), src('inflationPct'))}
      ${opts.compact ? '' : stat('Unemployment', formatPct(e.unemploymentPct), src('unemploymentPct'))}
      ${opts.compact ? '' : stat('Gov. debt', e.govDebtPctGdp === null ? 'No data' : `${Math.round(e.govDebtPctGdp)}% of GDP`, src('govDebtPctGdp'))}
      ${opts.compact ? '' : stat('Military spending', e.militarySpendPctGdp === null ? 'No data' : `${e.militarySpendPctGdp.toFixed(1)}% of GDP`, yearOf(c, 'militarySpendPctGdp'))}
      ${opts.compact ? '' : stat('Armed forces', e.armedForces === null ? 'No data' : formatInt(e.armedForces), yearOf(c, 'armedForces'))}
    </div>
    ${popReason || gdpReason ? `<div class="cc-note">${escapeHtml([popReason, gdpReason].filter(Boolean)[0]!)}</div>` : ''}
    <div class="cc-blocs">
      <div class="stat-label">Alliances &amp; blocs</div>
      <div class="chips">${blocs || '<span class="muted">None</span>'}</div>
    </div>
    ${c.includes.length && !opts.compact ? `<div class="cc-includes">Figures include ${escapeHtml(c.includes.join(', '))}.</div>` : ''}
  </div>`;
}
