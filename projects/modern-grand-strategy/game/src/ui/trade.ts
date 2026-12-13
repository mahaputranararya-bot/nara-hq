// Stage 6 step 3 screens: the Trade panel (key K: balance per resource, world prices with small charts, top
// partners, shortages and why, export bans and export taxes), the "Resources" map mode with trade lines, and
// the province panel's deposit line. The UI only reads the state; policy changes are orders (next game day).

import type { WorldData } from '../data/world';
import { navair, queueOrder, resources as RS, type GameState, type ResourceId } from '../sim';
import { project } from '../map/projection';
import type { TradeLine } from '../map/MapView';
import { escapeHtml } from './format';
import { routePoints } from './navair';
import type { SidePanel } from './panels';

const N = RS.RES_IDS.length;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const nameOf = (world: WorldData, id: string) => world.countryById.get(id)?.shortName ?? world.countryById.get(id)?.name ?? id;
/** "$97.5bn" / "$1.2tn" / "$450m" (short, for the totals). */
const bn = (v: number) => (Math.abs(v) >= 1e12 ? `$${(v / 1e12).toFixed(2)}tn` : Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(v >= 1e11 ? 0 : 1)}bn` : `$${Math.round(v / 1e6)}m`);
const whyIcon = (tip: string, cls = '') => `<span class="why ${cls}" tabindex="0" aria-label="Details">?<span class="why-tip">${tip}</span></span>`;

/** Amount in the resource's unit, short. */
export function amount(r: number, v: number): string {
  const def = RS.RESOURCES[r];
  const a = Math.abs(v);
  const d = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 1 : 2;
  const num = a.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  return def.short === '$bn' ? `$${num} bn` : `${num} ${def.short}`;
}

/** Price with its unit: "$75 / barrel", "index 118". */
export function priceText(state: GameState, r: number): string {
  const def = RS.RESOURCES[r];
  const p = RS.priceNow(state, r);
  if (def.price0 === 100) return `index ${Math.round(p)}`;
  return `$${p >= 100 ? Math.round(p) : p.toFixed(1)}`;
}

/** Small price chart (index, last 36 months) with a dashed line at the start price. */
export function sparkSvg(values: number[], w = 74, h = 22, colour = '#e7c26d'): string {
  const v = values.slice(-36);
  if (v.length < 2) return `<svg class="tr-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="#6b7886" stroke-dasharray="2 2"/></svg>`;
  const lo = Math.min(0.85, ...v);
  const hi = Math.max(1.15, ...v);
  const y = (x: number) => h - 2 - ((x - lo) / (hi - lo)) * (h - 4);
  const pts = v.map((x, i) => `${((i / (v.length - 1)) * (w - 2) + 1).toFixed(1)},${y(x).toFixed(1)}`).join(' ');
  return `<svg class="tr-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" y1="${y(1).toFixed(1)}" x2="${w}" y2="${y(1).toFixed(1)}" stroke="#6b7886" stroke-dasharray="2 2"/><polyline points="${pts}" fill="none" stroke="${colour}" stroke-width="1.6"/></svg>`;
}

/** Plain-words reasons for a shortage. */
export function shortageWhy(state: GameState, c: string, r: number): string[] {
  const cr = state.resources!.countries[c];
  const why = cr.why[r];
  const out: string[] = [];
  const p = (v: number) => `${Math.round(v * 100)}%`;
  if (why) {
    if (why.sanctions > 0.02) out.push(`${p(why.sanctions)} of the world's exports come from countries in a sanctions fight with you`);
    if (why.war > 0.02) out.push(`${p(why.war)} come from countries you are at war with`);
    if (why.blockade > 0.02) out.push(`a naval blockade blocks about ${p(why.blockade)} of the sea trade you could use`);
    if (why.bans > 0.02) out.push(`export bans keep ${p(why.bans)} of the world's spare supply at home`);
    if (why.tight > 0.005) out.push(`the world market is short by ${p(why.tight)}`);
  }
  if (!out.length) out.push('your usual sellers cannot send more right now');
  return out;
}

export interface ResRow {
  r: number;
  id: ResourceId;
  name: string;
  prod: number;
  dem: number;
  exp: number;
  imp: number;
  short: number;
  extra: number;
  ban: boolean;
  tariff: number;
  pending: boolean;
  status: 'exporter' | 'importer' | 'self' | 'none';
  partners: [string, number][];
}

export function resourceRows(state: GameState, c: string): ResRow[] {
  const cr = state.resources!.countries[c];
  const rows: ResRow[] = [];
  for (let r = 0; r < N; r++) {
    // B2: an order waiting for tomorrow shows as the chosen rule (like Laws show "pending"), not the old one.
    const queued = [...state.orders].reverse().find((o) => o.kind === 'set_trade_policy' && o.country === c && o.resource === RS.RES_IDS[r]) as
      | { ban?: boolean; tariff?: number }
      | undefined;
    const prod = cr.prod[r];
    const dem = cr.dem[r];
    const bal = prod - dem;
    const status = prod < 1e-6 && dem < 1e-6 ? 'none' : Math.abs(bal) <= 0.03 * Math.max(prod, dem) ? 'self' : bal > 0 ? 'exporter' : 'importer';
    rows.push({
      r,
      id: RS.RES_IDS[r],
      name: RS.RESOURCES[r].name,
      prod,
      dem,
      exp: cr.exp[r],
      imp: cr.imp[r],
      short: cr.short[r],
      extra: Math.max(0, cr.short[r] - cr.short0[r]),
      ban: queued ? !!queued.ban : !!cr.ban[r],
      tariff: queued ? (queued.ban ? 0 : (queued.tariff ?? 0)) : cr.tariff[r],
      pending: !!queued,
      status,
      partners: status === 'importer' ? cr.from[r] : cr.to[r],
    });
  }
  return rows;
}

const POLICIES: { id: string; label: string; ban: boolean; tariff: number }[] = [
  { id: 'open', label: 'Open', ban: false, tariff: 0 },
  { id: 't10', label: 'Export tax 10%', ban: false, tariff: 10 },
  { id: 't25', label: 'Export tax 25%', ban: false, tariff: 25 },
  { id: 't50', label: 'Export tax 50%', ban: false, tariff: 50 },
  { id: 'ban', label: 'Ban exports', ban: true, tariff: 0 },
];

function policyId(ban: boolean, tariff: number): string {
  if (ban) return 'ban';
  return POLICIES.find((p) => !p.ban && p.tariff === tariff)?.id ?? (tariff > 0 ? 't10' : 'open');
}

/** Queues an export policy order; returns the toast text. */
export function orderPolicy(state: GameState, c: string, resource: ResourceId, policy: string): string {
  const p = POLICIES.find((x) => x.id === policy) ?? POLICIES[0];
  queueOrder(state, { kind: 'set_trade_policy', country: c, resource, ban: p.ban, tariff: p.tariff });
  const name = RS.RES_BY_ID[resource].name;
  return p.ban ? `${name}: exports banned from tomorrow` : p.tariff ? `${name}: export tax ${p.tariff}% from tomorrow` : `${name}: exports open from tomorrow`;
}

function growthTipHtml(state: GameState, c: string): string {
  const e = state.countries[c].econ!.res;
  if (!e) return '';
  const rows = e.terms.length
    ? e.terms.map((t) => `<div class="tip-row"><span>${escapeHtml(t.label)}</span><b>${t.value >= 0 ? '+' : '−'}${Math.abs(t.value).toFixed(2)}</b></div>`).join('')
    : '<div class="muted">Nothing has changed since 1 January 2025.</div>';
  return `<div class="tip-k">Resources and trade: growth points a year</div>${rows}
    <div class="muted">Measured against 1 January 2025. Higher prices for what you sell (or more exports) lift the economy for a few months; shortages slow it while they last. Banned ore is processed at home by new smelters over about 3 years.</div>`;
}

export class TradePanel implements SidePanel {
  readonly id = 'trade' as const;
  private open = -1;
  private body: HTMLElement | null = null;

  constructor(
    private host: HTMLElement,
    private state: GameState,
    private country: string,
    private world: WorldData,
    private hooks: { toast(text: string, bad?: boolean): void; openCountry(id: string): void },
  ) {
    if (!state.resources?.countries[country]) {
      host.innerHTML = '<div class="sp-head"><div class="panel-title">Resources &amp; trade</div><div class="panel-sub">Resources and trade are not enabled in this game (start a new game from the menu).</div></div>';
      return;
    }
    host.innerHTML = `
      <div class="sp-head"><div class="panel-title">Resources &amp; trade</div>
        <div class="panel-sub">What you produce and use of 7 key resources, who you trade with, world prices and your export rules. Figures are estimates from 2023–24 data.</div></div>
      <div data-tr-body></div>`;
    this.body = host.querySelector<HTMLElement>('[data-tr-body]')!;
    host.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const cty = t.closest<HTMLElement>('[data-tr-country]');
      if (cty) return this.hooks.openCountry(cty.dataset.trCountry!);
      if (t.closest('select, option, .why')) return;
      const row = t.closest<HTMLElement>('[data-tr-row]');
      if (row) {
        const r = Number(row.dataset.trRow);
        this.open = this.open === r ? -1 : r;
        this.update();
      }
    });
    host.addEventListener('change', (e) => {
      const sel = (e.target as HTMLElement).closest<HTMLSelectElement>('[data-tr-policy]');
      if (!sel) return;
      const id = sel.dataset.trPolicy as ResourceId;
      this.hooks.toast(orderPolicy(this.state, this.country, id, sel.value), sel.value === 'ban');
      this.update();
    });
    this.update();
  }

  update() {
    if (!this.body || !this.state.resources) return;
    const { state, country: c, world } = this;
    const scroll = this.host.scrollTop;
    const res = state.resources!;
    const cr = res.countries[c];
    const econ = state.countries[c].econ!;
    let expV = 0;
    let impV = 0;
    for (let r = 0; r < N; r++) {
      const v = RS.resourceUnitValue(r) * RS.priceRatio(state, r);
      expV += cr.exp[r] * v;
      impV += cr.imp[r] * v;
    }
    const g = econ.res?.growth ?? 0;
    const rows = resourceRows(state, c);
    const shorts = rows.filter((x) => x.extra >= 0.01);
    const shortHtml = shorts.length
      ? shorts
          .map(
            (x) =>
              `<div class="tr-short"><b>${escapeHtml(x.name)}: ${Math.round(x.short * 100)}% missing</b><ul>${shortageWhy(state, c, x.r)
                .map((w) => `<li>${escapeHtml(w)}</li>`)
                .join('')}</ul></div>`,
          )
          .join('')
      : '<div class="muted tr-none">No shortages: everything you need arrives.</div>';
    const list = rows
      .filter((x) => x.status !== 'none')
      .map((x) => {
        const def = RS.RESOURCES[x.r];
        const badge =
          x.status === 'exporter' && x.ban
            ? `<span class="tr-badge">Kept at home ${amount(x.r, x.prod - x.dem)}</span>`
            : x.status === 'exporter'
            ? `<span class="tr-badge tr-exp">Exports ${amount(x.r, x.exp)}</span>`
            : x.status === 'importer'
              ? `<span class="tr-badge tr-imp">Imports ${amount(x.r, x.imp)}</span>`
              : '<span class="tr-badge">Self-sufficient</span>';
        const shortB = x.extra >= 0.01 ? `<span class="tr-badge tr-bad">Short ${Math.round(x.short * 100)}%</span>` : '';
        const banB = x.ban ? '<span class="tr-badge tr-bad">Ban</span>' : x.tariff ? `<span class="tr-badge">Tax ${x.tariff}%</span>` : '';
        const ratio = RS.priceRatio(state, x.r);
        const chg = Math.round((ratio - 1) * 100);
        const canExport = x.prod > 0;
        const sel = canExport
          ? `<select class="tr-sel" data-tr-policy="${x.id}" title="Export rule for ${escapeHtml(x.name)}" aria-label="Export rule for ${escapeHtml(x.name)}">${POLICIES.map((p) => `<option value="${p.id}"${policyId(x.ban, x.tariff) === p.id ? ' selected' : ''}>${p.label}</option>`).join('')}</select>${x.pending ? '<span class="pending" title="Starts tomorrow">from tomorrow</span>' : ''}`
          : '<span class="muted tr-noexp">no output</span>';
        const partners = x.partners.length
          ? `${x.status === 'importer' ? 'Buys from' : 'Sells to'} ${x.partners
              .map(([p, v]) => `<button class="link-btn" data-tr-country="${p}">${escapeHtml(nameOf(world, p))}</button> <span class="muted">${amount(x.r, v)}</span>`)
              .join(', ')}`
          : x.status === 'exporter' && x.ban
            ? 'Exports banned: the surplus stays at home'
            : '';
        let detail = '';
        if (this.open === x.r) {
          const deps = provincesWith(state, c, x.r);
          detail = `<div class="tr-detail">
            <div class="tr-grid"><span>Produce</span><b>${amount(x.r, x.prod)}</b><span>Use</span><b>${amount(x.r, x.dem)}</b>
              <span>Export</span><b>${amount(x.r, x.exp)}</b><span>Import</span><b>${amount(x.r, x.imp)}</b></div>
            <div class="tr-price-big">${sparkSvg(res.hist[x.r], 300, 54, hex(RS.RES_COLOURS[x.id]))}</div>
            <div class="muted">World price: ${escapeHtml(priceText(state, x.r))} (${escapeHtml(def.priceUnit)}), ${chg >= 0 ? '+' : '−'}${Math.abs(chg)}% since Jan 2025. World output ${amount(x.r, res.worldProd[x.r])} a year.</div>
            <div class="muted">${deps ? `Where it comes from: ${escapeHtml(deps)}` : 'No province data: spread over the country.'}</div>
            ${x.ban ? '<div class="muted">Ban: buyers turn to others and think less of you; world prices rise; the ore you keep is processed at home (minerals and iron: new smelters add value over about 3 years).</div>' : ''}
            <div class="muted tr-src">Data: ${escapeHtml(def.sources)} (estimated).</div>
          </div>`;
        }
        return `<div class="tr-row${this.open === x.r ? ' open' : ''}" data-tr-row="${x.r}">
          <div class="tr-head"><i class="tr-dot" style="background:${hex(RS.RES_COLOURS[x.id])}"></i><span class="tr-name">${escapeHtml(x.name)}</span>${badge}${shortB}${banB}</div>
          <div class="tr-line"><span class="tr-price" title="World price, last 3 years (dashed = Jan 2025)">${sparkSvg(res.hist[x.r])}<b>${escapeHtml(priceText(state, x.r))}</b><span class="${chg > 0 ? 'bad' : chg < 0 ? 'good' : 'muted'}">${chg >= 0 ? '+' : '−'}${Math.abs(chg)}%</span></span><span class="tr-pol">${sel}</span></div>
          ${partners ? `<div class="tr-partners">${partners}</div>` : ''}
          ${detail}
        </div>`;
      })
      .join('');
    const news = res.news
      .slice(-6)
      .reverse()
      .map((n) => `<div class="tr-news">${escapeHtml(n.text)}</div>`)
      .join('');
    this.body.innerHTML = `
      <div class="totals tr-totals">
        <div class="tot"><div class="stat-label">Exports</div><div class="tot-v">${bn(expV)}</div><div class="stat-sub">a year</div></div>
        <div class="tot"><div class="stat-label">Imports</div><div class="tot-v">${bn(impV)}</div><div class="stat-sub">a year</div></div>
        <div class="tot" title="Resource revenue of the state (royalties, taxes and dividends from oil, gas, coal and mining), a year"><div class="stat-label">State take</div><div class="tot-v">${bn(econ.revenue.resource * 12)}</div><div class="stat-sub">a year</div></div>
        <div class="tot dp-tot"><div class="stat-label">Growth ${whyIcon(growthTipHtml(state, c))}</div><div class="tot-v ${g > 0.005 ? 'good' : g < -0.005 ? 'bad' : ''}">${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(2)}</div><div class="stat-sub">points a year</div></div>
      </div>
      <div class="sp-sec">Shortages</div>${shortHtml}
      <div class="sp-sec">Resources <span class="muted tr-hint">click a row for details</span></div>
      <div class="tr-list">${list}</div>
      ${news ? `<div class="sp-sec">Trade news</div>${news}` : ''}`;
    this.host.scrollTop = scroll;
  }
}

/** "Central Sulawesi 45%, North Maluku 35%" for the country's named deposits of a resource. */
export function provincesWith(state: GameState, c: string, r: number): string {
  const out: { name: string; share: number }[] = [];
  const econ = state.countries[c].econ;
  if (!econ) return '';
  for (const p of econ.provinces) {
    const d = RS.provinceDeposits(state, p).find((x) => x.r === r && x.listed);
    if (d) out.push({ name: state.provinces[p].econ?.name ?? '?', share: d.share });
  }
  return out
    .sort((a, b) => b.share - a.share)
    .slice(0, 4)
    .map((x) => `${x.name} ${Math.round(x.share * 100)}%`)
    .join(', ');
}

// ---------------------------------------------------------------- map mode, trade lines, province line

/** "Resources" map mode: named deposits in strong colours; other land in a faint colour of its country's main export. */
export function resourceColours(state: GameState): (number | null)[] {
  const n = state.provinces.length;
  const out: (number | null)[] = new Array(n).fill(0x2a323c);
  if (!state.resources) return out;
  const mix = (a: number, b: number, t: number) => {
    const c = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
    return c(16) | c(8) | c(0);
  };
  const main = new Map<string, number | null>();
  for (let i = 0; i < n; i++) {
    const m = RS.provinceMainResource(state, i);
    if (m) {
      out[i] = RS.RES_COLOURS[RS.RES_IDS[m.r]];
      continue;
    }
    const o = state.provinces[i].owner;
    if (!main.has(o)) main.set(o, RS.mainExport(state, o));
    const r = main.get(o);
    if (r !== null && r !== undefined) out[i] = mix(RS.RES_COLOURS[RS.RES_IDS[r]], 0x1b2430, 0.68);
  }
  return out;
}

export function resourceLegendHtml(): string {
  return `<span class="lg-name">Resources</span>${RS.RES_IDS.map((id) => `<span class="lg-key"><i style="background:${hex(RS.RES_COLOURS[id])}"></i>${escapeHtml(RS.RES_BY_ID[id].name.split(' (')[0].replace('Nickel & critical minerals', 'Minerals'))}</span>`).join('')}<span class="lg-key muted">faint = main export</span>`;
}

/**
 * Trade lines of the player's biggest flows (by value), coloured by resource. Rework 7b: sea trade follows its
 * sea-area path (thicker = more value); with a strait closed, rerouted flows (yours and the world's biggest) also
 * show the way they went before as a faint dashed red line.
 */
export function tradeLines(state: GameState, world: WorldData, player: string): TradeLine[] {
  const cr = state.resources?.countries[player];
  if (!cr || !world.countryById.get(player)?.capital) return [];
  const nav = state.navair;
  const graph = !!nav && navair.hasGraph(nav);
  const land = graph ? navair.landNeighbours(state) : new Set<string>();
  const closed = graph && Object.keys(nav!.closed ?? {}).length > 0;
  const flows: { a: string; b: string; r: number; v: number }[] = [];
  for (let r = 0; r < N; r++) {
    const val = RS.resourceUnitValue(r) * RS.priceRatio(state, r);
    for (const [c, a] of cr.to[r]) flows.push({ a: player, b: c, r, v: a * val });
    for (const [c, a] of cr.from[r]) flows.push({ a: c, b: player, r, v: a * val });
  }
  flows.sort((x, y) => y.v - x.v);
  const mine = flows.slice(0, 10);
  // The world's biggest flows that a closed strait sends the long way round or stops.
  const stopped = new Set<string>();
  if (closed) {
    const shut = Object.keys(nav!.closed!)
      .flatMap((z) => navair.straitImpact(state, Number(z))?.shut ?? [])
      .filter((x) => x.f.a !== player && x.f.b !== player)
      .sort((x, y) => y.f.value - x.f.value)
      .slice(0, 8);
    for (const x of shut) {
      mine.push({ a: x.f.a, b: x.f.b, r: x.f.r, v: x.f.value });
      if (!Number.isFinite(x.km)) stopped.add(`${x.f.a}|${x.f.b}|${x.f.r}`);
    }
  }
  const max = Math.max(1, ...mine.map((f) => f.v));
  const capXY = (c: string): [number, number] | null => {
    const cap = world.countryById.get(c)?.capital;
    return cap ? project(cap.lon, cap.lat) : null;
  };
  const seaPts = (path: number[]) => routePoints(state, path);
  const out: TradeLine[] = [];
  const seen = new Set<string>();
  for (const f of mine) {
    const key = `${f.a}|${f.b}|${f.r}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const A = capXY(f.a);
    const B = capXY(f.b);
    if (!A || !B) continue;
    const colour = RS.RES_COLOURS[RS.RES_IDS[f.r]];
    const width = 1.5 + 3.5 * Math.sqrt(f.v / max);
    if (stopped.has(key)) {
      // Cannot get through at all: only the way it used to go, dashed red.
      const open = navair.tradePath(state, f.a, f.b, true);
      if (open.length) out.push({ x0: A[0], y0: A[1], x1: B[0], y1: B[1], colour, width, pts: [A, ...seaPts(open), B], ghost: true });
      continue;
    }
    const byLand = !graph || land.has(f.a < f.b ? `${f.a}|${f.b}` : `${f.b}|${f.a}`);
    const path = byLand ? [] : navair.tradePath(state, f.a, f.b);
    if (path.length >= 1) {
      if (closed) {
        const open = navair.tradePath(state, f.a, f.b, true);
        if (open.length && open.join() !== path.join()) out.push({ x0: A[0], y0: A[1], x1: B[0], y1: B[1], colour, width, pts: [A, ...seaPts(open), B], ghost: true });
      }
      out.push({ x0: A[0], y0: A[1], x1: B[0], y1: B[1], colour, width, pts: [A, ...seaPts(path), B] });
    } else out.push({ x0: A[0], y0: A[1], x1: B[0], y1: B[1], colour, width });
  }
  // Ghost lines under the real ones.
  return out.sort((x, y) => Number(!!y.ghost) - Number(!!x.ghost));
}

/** Province panel: named deposits (share of national output) or country-level data, and mines. */
export function provinceResourcesHtml(state: GameState, p: number): string {
  if (!state.resources) return '';
  const deps = RS.provinceDeposits(state, p).filter((d) => d.listed);
  const sites = state.resources.sites ? RS.sitesIn(p).filter((i) => state.resources!.sites![i].discovered) : [];
  if (!deps.length) return '';
  const parts = deps.map((d) => `${escapeHtml(RS.RESOURCES[d.r].name)} ${Math.round(d.share * 100)}% <span class="muted">(${amount(d.r, d.units)})</span>`).join(', ');
  return `<div class="mil-row tr-prov"><b>Deposits:</b> <span>${parts}${sites.length ? ` <span class="good">· ${sites.length} site${sites.length === 1 ? '' : 's'}</span>` : ''} <span class="muted">· share of national output, estimated</span></span></div>`;
}
