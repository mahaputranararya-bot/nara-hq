// Stage 2 side panels: Budget, Taxes, Economy (the Build panel is in build.ts). Each panel renders once when opened and then
// only updates its numbers (so a slider being dragged is never rebuilt under the mouse).
// Every change goes to the simulation as an order (see actions.ts).

import type { WorldData } from '../data/world';
import {
  BUILDING_RULES,
  GROUP_IDS,
  GROUP_RULES,
  INFRA_KINDS,
  INDICATOR_NAMES,
  LINE_BY_ID,
  MINISTRIES,
  PROJECT_BY_ID,
  buildingLabel,
  RULES,
  TAX_IDS,
  TAX_NAMES,
  taxRevenueYear,
  type GameState,
  type IndicatorId,
  type TaxId,
} from '../sim';
import { budgetPreview, isCancelQueued, lineEffect, lineRange, orderCancelProject, pendingAutopilot, pendingLine, pendingLineShare, pendingTax, sendOrder } from './actions';
import { decimalsFor, lineChartSvg, type Series } from './charts';
import { escapeHtml, formatUsdShort } from './format';
import { money } from './report';

export type PanelId = 'desk' | 'budget' | 'taxes' | 'economy' | 'projects' | 'laws' | 'politics' | 'military' | 'war' | 'diplomacy' | 'research' | 'trade';

export interface SidePanel {
  readonly id: PanelId;
  /** Refresh the numbers (called after the game advances or after an order). */
  update(): void;
}

const pct = (v: number, d = 1) => `${v.toFixed(d)}%`;
const signed = (v: number, d = 1, unit = '') => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}${unit}`;

function usdYear(n: number): string {
  return `${money(n)} a year`;
}

// ---------------------------------------------------------------- budget

function lineValueText(state: GameState, country: string, id: string): string {
  const l = state.countries[country].econ!.lines[id];
  const v = pendingLine(state, country, id);
  if (l.kind === 'discretionary') return `${v.toFixed(2)}% GDP`;
  const share = pendingLineShare(state, country, id);
  if (id === 'en_fuel_subsidy') return `${Math.round(v * 100)}% of price · ${share.toFixed(2)}% GDP`;
  return `level ${Math.round(v * 100)}% · ${share.toFixed(2)}% GDP`;
}

function whyHtml(state: GameState, country: string, id: string): string {
  const def = LINE_BY_ID[id];
  const l = state.countries[country].econ!.lines[id];
  const feeds = Object.entries(def.feeds)
    .filter(([k, w]) => w && k in INDICATOR_NAMES)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => INDICATOR_NAMES[k as IndicatorId]);
  const likes = (Object.entries(def.likes) as [keyof typeof GROUP_RULES, number][])
    .filter(([, w]) => w)
    .map(([g, w]) => `${GROUP_RULES[g].name}${w < 0 ? ' (dislike)' : ''}`);
  const parts = [`<b>${escapeHtml(def.name)}</b>`, escapeHtml(def.description)];
  if (feeds.length) parts.push(`<span class="tip-k">Pays for:</span> ${escapeHtml(feeds.join(', '))}`);
  if (likes.length) parts.push(`<span class="tip-k">Groups who care:</span> ${escapeHtml(likes.join(', '))}`);
  if (def.capital) parts.push('<span class="tip-k">Capital line:</span> also pays for buildings.');
  if (l.kind === 'entitlement') {
    if (id === 'en_fuel_subsidy')
      parts.push('Cost follows the oil price. Cutting the share raises pump prices (a one-off jump in inflation).');
    else if (id === 'soc_pensions') parts.push('Cost grows as the population ages.');
    else parts.push('Cost follows the number of jobless people.');
  }
  parts.push(`<span class="tip-k">Start:</span> ${l.share0.toFixed(2)}% GDP${l.estimated ? ' (estimated from countries like yours)' : ''}. Cuts hurt approval more than increases help; people get used to a new level in about a year.`);
  return parts.join('<br>');
}

function effectText(state: GameState, country: string, id: string): string {
  const now = pendingLine(state, country, id);
  const l = state.countries[country].econ!.lines[id];
  const applied = l.kind === 'discretionary' ? l.share : l.setting;
  if (Math.abs(now - applied) < 1e-9) {
    const def = LINE_BY_ID[id];
    const feeds = Object.entries(def.feeds)
      .filter(([k, w]) => w && k in INDICATOR_NAMES)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([k]) => INDICATOR_NAMES[k as IndicatorId]);
    return feeds.length ? `<span class="muted">Feeds ${escapeHtml(feeds.join(', '))}</span>` : '<span class="muted">No change planned</span>';
  }
  const e = lineEffect(state, country, id);
  const parts: string[] = [];
  for (const i of e.indicators.slice(0, 2)) parts.push(`<span class="${i.delta >= 0 ? 'good' : 'bad'}">${escapeHtml(i.name)} target ${signed(i.delta)}</span>`);
  for (const g of e.groups.slice(0, 2)) parts.push(`<span class="${g.delta >= 0 ? 'good' : 'bad'}">${escapeHtml(g.name)} ${signed(g.delta)}</span>`);
  if (!parts.length) parts.push('<span class="muted">Small effect</span>');
  return `<span class="pending">Next month:</span> ${parts.join(' · ')}`;
}

/** Maintenance per infrastructure kind (needed / paid / funding ratio), from the last monthly update. */
export function maintenanceHtml(state: GameState, country: string): string {
  const e = state.countries[country].econ!;
  const m = e.maint;
  if (!m) return '<div class="empty-note">Shown after the first monthly update.</div>';
  const rows = INFRA_KINDS.map((k) => {
    const r = m[k];
    const paid = Math.min(r.money, r.needed);
    const lines = BUILDING_RULES.maintenance.lines[k].filter((l) => e.lines[l]).map((l) => LINE_BY_ID[l]?.name ?? l).join(', ');
    let worst = 1;
    for (const i of e.provinces) {
      const pe = state.provinces[i].econ;
      if (pe) worst = Math.min(worst, pe.cond[k]);
    }
    return `<tr title="${escapeHtml(`Paid from: ${lines}. Worst province condition: ${Math.round(worst * 100)}%.`)}">
      <td>${escapeHtml(BUILDING_RULES.kindNames[k])}</td><td>${money(r.needed * 12)}</td><td>${money(paid * 12)}</td>
      <td class="${r.f < 0.999 ? 'warn-t' : 'good'}">${Math.round(r.f * 100)}%</td><td class="${worst < 0.6 ? 'warn-t' : ''}">${Math.round(worst * 100)}%</td></tr>`;
  }).join('');
  return `<table class="mt-tab"><thead><tr><th>Kind</th><th>Needed / yr</th><th>Paid / yr</th><th>Funded</th><th>Worst</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export class BudgetPanel implements SidePanel {
  readonly id = 'budget';
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
  ) {
    const e = state.countries[country].econ!;
    const lineHtml = (id: string) => {
      const r = lineRange(state, country, id);
      const step = (r.max - r.min) / 300;
      return `<div class="bl" data-line="${id}">
        <div class="bl-top">
          <span class="bl-name">${escapeHtml(LINE_BY_ID[id].name)}${e.lines[id].kind === 'entitlement' ? ' <span class="tag">policy</span>' : ''}
            <span class="why" tabindex="0" aria-label="Why">?<span class="why-tip">${whyHtml(state, country, id)}</span></span></span>
          <span class="bl-val" data-val></span>
        </div>
        <input type="range" min="${r.min}" max="${r.max}" step="${step}" data-slider aria-label="${escapeHtml(LINE_BY_ID[id].name)}" />
        <div class="bl-eff" data-eff></div>
      </div>`;
    };
    host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Budget</div>
        <div class="panel-sub">Spending as a share of GDP. Changes start at the next monthly update.</div></div>
      <div class="totals" data-totals></div>
      <label class="check ap-toggle" title="Every ${RULES.economy.autopilot.everyMonths} months the finance ministry trims spending (and raises VAT if it must) to steer the deficit towards its target. Your own changes still work.">
        <input type="checkbox" data-autopilot /> <span>Autopilot: let the finance ministry steer the deficit <span class="muted" data-ap-note></span></span></label>
      <div class="warn hidden" data-warn>Interest is eating your budget (above 25% of revenue).</div>
      <details class="min mt" open><summary><span class="min-name">Infrastructure maintenance</span><span class="muted">last month</span></summary>
        <div class="min-desc">Each kind's budget lines pay maintenance first. Funded below 100%, condition falls (3% × the shortfall a month); at 100% it recovers 2% a month.</div>
        <div data-maint></div></details>
      <div class="ministries">
        ${MINISTRIES.map(
          (m) => `<details class="min" data-min="${m.id}">
            <summary><span class="min-name">${escapeHtml(m.name)}</span><span class="min-val" data-minval></span></summary>
            <div class="min-desc">${escapeHtml(m.description)}</div>
            ${m.lines.filter((l) => e.lines[l.id]).map((l) => lineHtml(l.id)).join('')}
          </details>`,
        ).join('')}
        <div class="min min-fixed"><div class="min-row"><span class="min-name">Debt interest <span class="tag">automatic</span></span><span class="min-val" data-interest></span></div>
          <div class="min-desc">Paid on the national debt; it cannot be cut. It grows when deficits add to the debt.</div></div>
      </div>`;
    host.querySelector<HTMLInputElement>('[data-autopilot]')!.addEventListener('change', (ev) => {
      sendOrder(state, { kind: 'set_autopilot', country, on: (ev.target as HTMLInputElement).checked });
      this.update();
    });
    host.querySelectorAll<HTMLElement>('.bl').forEach((row) => {
      const id = row.dataset.line!;
      const slider = row.querySelector<HTMLInputElement>('[data-slider]')!;
      slider.value = String(pendingLine(state, country, id));
      slider.addEventListener('input', () => {
        const v = Number(slider.value);
        if (e.lines[id].kind === 'discretionary') sendOrder(state, { kind: 'set_line', country, line: id, share: v });
        else sendOrder(state, { kind: 'set_entitlement', country, line: id, setting: v });
        this.update();
      });
    });
    this.update();
  }

  update() {
    const { state, country, host } = this;
    const e = state.countries[country].econ!;
    const b = budgetPreview(state, country);
    const toPct = (m: number) => (m * 1200) / e.gdp;
    host.querySelector('[data-totals]')!.innerHTML = `
      <div class="tot"><div class="stat-label">Revenue</div><div class="tot-v">${pct(toPct(b.revenue))}</div><div class="stat-sub" title="${formatUsdShort(b.revenue)} a month">${formatUsdShort(b.revenue)}/mo</div></div>
      <div class="tot"><div class="stat-label">Spending</div><div class="tot-v">${pct(toPct(b.spending))}</div><div class="stat-sub" title="${formatUsdShort(b.spending)} a month">${formatUsdShort(b.spending)}/mo</div></div>
      <div class="tot"><div class="stat-label">${b.deficit >= 0 ? 'Deficit' : 'Surplus'}</div><div class="tot-v ${b.deficitPct > 3 ? 'bad' : b.deficitPct <= 0 ? 'good' : ''}">${pct(Math.abs(b.deficitPct))}</div><div class="stat-sub" title="${formatUsdShort(Math.abs(b.deficit))} a month">${formatUsdShort(Math.abs(b.deficit))}/mo</div></div>
      <div class="tot"><div class="stat-label" title="Debt in 12 months if nothing changes">Debt in 1 yr</div><div class="tot-v">${pct(b.debtIn12, 0)}</div><div class="stat-sub">now ${pct(e.debtRatio, 0)}</div></div>`;
    host.querySelector('[data-warn]')!.classList.toggle('hidden', b.interestShareOfRevenue <= 0.25);
    const ap = pendingAutopilot(state, country);
    host.querySelector<HTMLInputElement>('[data-autopilot]')!.checked = ap;
    host.querySelector('[data-ap-note]')!.textContent =
      ap !== state.countries[country].autopilot ? '(starts tomorrow)' : ap && e.autopilotTarget > 0 ? `(target ${e.autopilotTarget.toFixed(1)}% of GDP)` : '';
    for (const m of MINISTRIES) {
      let s = 0;
      for (const l of m.lines) if (e.lines[l.id]) s += pendingLineShare(state, country, l.id);
      host.querySelector(`[data-min="${m.id}"] [data-minval]`)!.textContent = `${s.toFixed(2)}% · ${money((s / 100) * e.gdp)}/yr`;
    }
    host.querySelector('[data-maint]')!.innerHTML = maintenanceHtml(state, country);
    host.querySelector('[data-interest]')!.textContent = `${pct(toPct(b.interest), 2)} · ${money(b.interest * 12)}/yr`;
    host.querySelectorAll<HTMLElement>('.bl').forEach((row) => {
      const id = row.dataset.line!;
      row.querySelector('[data-val]')!.textContent = lineValueText(state, country, id);
      row.querySelector('[data-eff]')!.innerHTML = effectText(state, country, id);
      const slider = row.querySelector<HTMLInputElement>('[data-slider]')!;
      if (document.activeElement !== slider) slider.value = String(pendingLine(state, country, id));
    });
  }
}

// ---------------------------------------------------------------- taxes

export class TaxesPanel implements SidePanel {
  readonly id = 'taxes';
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
    world: WorldData,
  ) {
    const cd = world.countryById.get(country);
    const realKey: Record<TaxId, 'incomeTop' | 'corporate' | 'vat'> = { income: 'incomeTop', corporate: 'corporate', vat: 'vat' };
    const hint: Record<TaxId, string> = {
      income: 'Top rate on personal income. Workers and business feel it.',
      corporate: 'Tax on company profits. High rates slow growth over time.',
      vat: 'Tax on what people buy. A rise pushes prices up once.',
    };
    host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Taxes</div>
        <div class="panel-sub">Real starting rates. Above a point, higher rates bring in less money (people avoid the tax).</div></div>
      ${TAX_IDS.map((t) => {
        const r = RULES.economy.taxes[t];
        const real = cd?.taxRates?.[realKey[t]];
        const src = real?.rate != null ? `Start ${real.rate}%${real.year ? ` (${real.year})` : ''}${real.estimated ? ', estimated' : ''} · ${escapeHtml(real.source ?? '')}` : 'Start rate estimated';
        return `<div class="tax" data-tax="${t}">
          <div class="bl-top"><span class="bl-name">${escapeHtml(TAX_NAMES[t])}</span><span class="tax-rate" data-rate></span></div>
          <input type="range" min="${r.min}" max="${r.max}" step="0.5" data-slider aria-label="${escapeHtml(TAX_NAMES[t])}" />
          <div class="tax-sub" data-rev></div>
          <div class="tax-src" title="${escapeHtml(real?.note ?? '')}">${src}</div>
          <div class="tax-hint">${escapeHtml(hint[t])}</div>
        </div>`;
      }).join('')}
      <div class="sp-sec">Automatic income <span class="tag">read-only</span></div>
      <div class="auto" data-auto></div>`;
    host.querySelectorAll<HTMLElement>('.tax').forEach((row) => {
      const t = row.dataset.tax as TaxId;
      const slider = row.querySelector<HTMLInputElement>('[data-slider]')!;
      slider.value = String(pendingTax(state, country, t));
      slider.addEventListener('input', () => {
        sendOrder(state, { kind: 'set_tax', country, tax: t, rate: Number(slider.value) });
        this.update();
      });
    });
    this.update();
  }

  update() {
    const { state, country, host } = this;
    const e = state.countries[country].econ!;
    host.querySelectorAll<HTMLElement>('.tax').forEach((row) => {
      const t = row.dataset.tax as TaxId;
      const rate = pendingTax(state, country, t);
      const nowRev = taxRevenueYear(e, t, e.taxes[t].rate);
      const newRev = taxRevenueYear(e, t, rate);
      const peak = RULES.economy.taxes[t].tMax / 2;
      row.querySelector('[data-rate]')!.textContent = `${rate.toFixed(1)}%`;
      const change = Math.abs(newRev - nowRev) > 1 ? `<br><span class="pending">From next month:</span> <span class="${newRev > nowRev ? 'good' : 'bad'}">${newRev > nowRev ? '+' : '−'}${money(Math.abs(newRev - nowRev))} a year</span>` : '';
      row.querySelector('[data-rev]')!.innerHTML =
        `Brings in ${usdYear(newRev)} · ${pct((newRev / e.gdp) * 100)} GDP${change}` + (rate > peak ? '<br><span class="bad">Past the peak: a higher rate now brings in less.</span>' : '');
      const slider = row.querySelector<HTMLInputElement>('[data-slider]')!;
      if (document.activeElement !== slider) slider.value = String(rate);
    });
    const r = e.revenue;
    const rows: [string, number, string][] = [
      ['Tariffs (trade taxes)', r.tariffs, 'Moves with GDP'],
      ['Social contributions', r.social, 'Moves with GDP and jobs'],
      ['Resource revenue (oil, gas, minerals)', r.resource, 'Moves with the oil price'],
      ['State companies and other', r.other, 'Moves with GDP'],
    ];
    host.querySelector('[data-auto]')!.innerHTML =
      rows
        .map(([n, m, how]) => `<div class="auto-row"><span>${escapeHtml(n)}<small>${escapeHtml(how)}</small></span><b>${money(m * 12)}<small>${pct((m * 1200) / e.gdp, 2)} GDP</small></b></div>`)
        .join('') +
      `<div class="auto-row auto-total"><span>Total revenue (all sources)</span><b>${money(r.total * 12)}<small>${pct((r.total * 1200) / e.gdp)} GDP</small></b></div>` +
      `<div class="auto-row"><span>Oil price<small>One world price, moves every month</small></span><b>$${state.world.oil.toFixed(0)}<small>per barrel</small></b></div>`;
  }
}

// ---------------------------------------------------------------- economy charts

/** Axis labels for GDP in the unit of the current size (T, B or M). */
function gdpFmt(size: number): (v: number, digits: number, step: number) => string {
  const [div, unit] = size >= 1e12 ? [1e12, 'T'] : size >= 1e9 ? [1e9, 'B'] : [1e6, 'M'];
  return (v, _d, step) => `$${(v / div).toFixed(decimalsFor(step / div))}${unit}`;
}

const GROUP_COLOURS: Record<string, string> = {
  workers: '#8fc1d3',
  business: '#e7c26d',
  farmers: '#7fc27b',
  youth: '#c99ae8',
  retirees: '#f0a07a',
  military: '#9aa7b8',
};

export class EconomyPanel implements SidePanel {
  readonly id = 'economy';
  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
  ) {
    this.update();
  }

  update() {
    const c = this.state.countries[this.country];
    const e = c.econ!;
    const p = c.pol!;
    const h = c.history!;
    const t = h.t;
    const one = (name: string, values: number[], colour = '#e7c26d'): Series[] => [{ name, colour, values }];
    const chart = (title: string, now: string, series: Series[], fmt: (v: number, digits: number, step: number) => string, zero = false) => `
      <div class="ch">
        <div class="ch-head"><span>${escapeHtml(title)}</span><b>${escapeHtml(now)}</b></div>
        ${lineChartSvg(series, { t, fmt, zero })}
      </div>`;
    const pf = (v: number, d: number) => `${v.toFixed(d)}%`;
    const groups: Series[] = GROUP_IDS.map((g) => ({ name: GROUP_RULES[g].name, colour: GROUP_COLOURS[g], values: h.groups?.[g] ?? [] }));
    const mainName = p.democracy ? 'Approval' : 'Stability';
    this.host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Economy</div>
        <div class="panel-sub">Recorded on the 1st of every month.</div></div>
      ${chart('GDP', money(e.gdp), one('GDP', h.gdp), gdpFmt(e.gdp))}
      ${chart('Growth (annual rate)', pct(e.growth.actual), one('Growth', h.growth, '#7fc27b'), pf, true)}
      ${chart('Inflation', pct(e.inflation.value), one('Inflation', h.inflation, '#f0a07a'), pf, true)}
      ${chart('Unemployment', pct(e.unemployment.value), one('Unemployment', h.unemployment, '#8fc1d3'), pf)}
      ${chart('Deficit (% GDP)', pct(e.deficitPct), one('Deficit', h.deficit, '#e58a7a'), pf, true)}
      ${chart('Debt (% GDP)', pct(e.debtRatio), one('Debt', h.debt, '#c99ae8'), pf)}
      ${chart(`${mainName} (main score)`, (p.democracy ? p.approval : p.stability).toFixed(1), one(mainName, p.democracy ? h.approval : h.stability), (v, d) => v.toFixed(d))}
      ${chart('Approval by group', '', groups, (v, d) => v.toFixed(d))}
      <div class="legend">${GROUP_IDS.map((g) => `<span><i style="background:${GROUP_COLOURS[g]}"></i>${escapeHtml(GROUP_RULES[g].name)} ${p.groups[g].approval.toFixed(0)}</span>`).join('')}</div>`;
  }
}

// ---------------------------------------------------------------- projects list

export function projectRowsHtml(state: GameState, country: string, filter?: (province: number) => boolean): string {
  const list = state.projects.filter((p) => p.country === country && p.status !== 'cancelled' && (!filter || filter(p.province)));
  if (!list.length) return `<div class="empty-note">${filter ? 'Nothing under construction here.' : 'Nothing built or under construction yet.'}</div>`;
  list.sort((a, b) => (a.status === b.status ? b.id - a.id : a.status === 'building' ? -1 : 1));
  return list
    .map((p) => {
      const def = PROJECT_BY_ID[p.type];
      const monthsLeft = Math.max(0, Math.ceil(((p.buildDays - p.daysBuilt) * 12) / 365.25));
      const cancelQueued = isCancelQueued(state, country, p.id);
      return `<div class="pj">
        <div class="pj-top"><span class="pj-name">${escapeHtml(buildingLabel(def.name, def.maxLevel, p.level ?? 1))}</span><span class="pj-status ${p.status}">${p.status === 'building' ? `${Math.round(p.progress * 100)}%` : 'Open'}</span></div>
        <div class="pj-sub">${escapeHtml(state.provinces[p.province].econ?.name ?? '')} · cost ${money(p.totalCost)}${p.overrun > 0.005 ? ` (incl. ${Math.round(p.overrun * 100)}% overrun)` : ''}</div>
        <div class="bar"><i style="width:${(p.progress * 100).toFixed(1)}%"></i></div>
        <div class="pj-sub">${p.status === 'building' ? `Paid ${money(p.paid)} · about ${monthsLeft} months left` : `Upkeep ${money(p.upkeepPerYear)}/yr${p.gainPerYear ? ` · adds ${money(p.gainPerYear)}/yr to GDP` : ''}`}
          ${p.status === 'building' ? (cancelQueued ? '<span class="pending">Cancel queued</span>' : `<button class="link-btn" data-cancel="${p.id}">Cancel</button>`) : ''}</div>
      </div>`;
    })
    .join('');
}

export function wireCancelButtons(root: HTMLElement, state: GameState, country: string, after: () => void) {
  root.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!confirm('Cancel this project? Money already spent is lost.')) return;
      orderCancelProject(state, country, Number(b.dataset.cancel));
      after();
    }),
  );
}

