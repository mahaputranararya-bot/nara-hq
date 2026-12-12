// Rework 5c (design v0.3 §3.1, §3.10): resource sites in the interface. Icons for the Resources map mode,
// the hover tooltip, the site panel (reserve, years left, output, factors, upgrade preview with a Build button),
// the site list of the province panel and the Resources group of the Build panel.
// Every number comes from the sites engine (src/sim/resources/sites.ts), so the panel shows what the game does.

import { LINE_BY_ID, PROJECT_BY_ID, queueOrder, resources as RS, effectiveKind, type GameState } from '../sim';
import type { SiteMarker } from '../map/MapView';
import { project } from '../map/projection';
import { siteIconSvg } from '../map/siteIcons';
import { escapeHtml } from './format';
import { amount } from './trade';
import { mShort } from './build';

type Def = RS.SiteDef & { reserveEstimated?: boolean; qualityEstimated?: boolean; mineral?: string };
const def = (i: number) => RS.SITES[i] as Def;
const rIndex = (i: number) => RS.RES_INDEX[def(i).resource];
const valueOf = (state: GameState, r: number) => RS.resourceUnitValue(r) * RS.priceRatio(state, r);

/** Map colour of each resource's icon (coal gets a darker disc so its light glyph reads). */
export function siteColour(res: string): number {
  return res === 'coal' ? 0x5b544f : RS.RES_COLOURS[res as RS.ResourceId];
}

/** Kind of place: "Oil field", "Nickel mine", "Farm belt". */
export function siteKind(i: number): string {
  const d = def(i);
  if (d.resource === 'oil') return d.offshore ? 'Offshore oil field' : 'Oil field';
  if (d.resource === 'gas') return d.offshore ? 'Offshore gas field' : 'Gas field';
  if (d.resource === 'coal') return 'Coal mine';
  if (d.resource === 'iron') return 'Iron ore mine';
  if (d.resource === 'food') return 'Farm belt';
  if (d.mineral) return `${d.mineral[0].toUpperCase()}${d.mineral.slice(1)} mine`;
  return 'Mineral mine';
}

/** Output reaching the market now (national output unit) and its value a year (US$). */
export function siteNow(state: GameState, i: number): { out: number; value: number } {
  const s = state.resources?.sites?.[i];
  if (!s?.discovered || s.level <= 0) return { out: 0, value: 0 };
  const out = RS.siteMarketOutput(state, i);
  return { out, value: out * valueOf(state, rIndex(i)) };
}

const running = (s: { reserve: number | null; startReserve: number | null }) => s.reserve != null && !!s.startReserve && s.reserve < RS.SITE_RULES.slowShare * s.startReserve;

/** Icons for the Resources map mode: discovered sites only; the player's first, then by output value. */
export function siteMarkers(state: GameState, player: string): SiteMarker[] {
  const sites = state.resources?.sites;
  if (!sites) return [];
  const out: (SiteMarker & { v: number })[] = [];
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];
    if (!s.discovered) continue;
    const d = def(i);
    const [x, y] = project(d.lon, d.lat);
    const { value } = siteNow(state, i);
    const idle = s.level <= 0;
    const r = idle ? 3.4 : Math.max(3, Math.min(9.5, 3 + 1.3 * Math.log10(Math.max(1, value / 2e7))));
    const own = state.provinces[d.province]?.owner === player;
    out.push({ i, x, y, res: d.resource, colour: siteColour(d.resource), r, own, dim: running(s), idle, v: value });
  }
  out.sort((a, b) => Number(b.own) - Number(a.own) || b.r - a.r || b.v - a.v || a.i - b.i);
  return out;
}

/** Legend of the Resources map mode. */
export function siteLegendHtml(): string {
  const ids = ['oil', 'gas', 'coal', 'iron', 'minerals', 'food'];
  const name: Record<string, string> = { oil: 'Oil', gas: 'Gas', coal: 'Coal', iron: 'Iron', minerals: 'Minerals', food: 'Farmland' };
  return `<span class="lg-name">Resource sites</span>${ids.map((id) => `<span class="lg-key lg-site">${siteIconSvg(id, siteColour(id), 15)}${name[id]}</span>`).join('')}<span class="lg-key lg-site">${siteIconSvg('minerals', 0x6b7785, 15, true)}Yours</span><span class="lg-key muted" title="Bigger icon = more output. Faded = found but not built, or running dry (under 20% left). Small sites show when you zoom in. Lines = your biggest trade routes.">bigger = more output · faded = idle or running dry</span>`;
}

const yearsText = (v: number | null) => (v === null ? '—' : v > 200 ? 'over 200 years' : v >= 10 ? `about ${Math.round(v)} years` : `about ${v.toFixed(1)} years`);

/** Reserve in its unit ("2,450 million barrels"). */
function reserveText(i: number, v: number | null): string {
  const d = def(i);
  if (v == null) return 'renewable (farmland)';
  const n = v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1);
  if (d.resource === 'minerals') return `$${n} bn of ore (2024 prices)`;
  return `${n} ${RS.SITE_UNITS[d.resource]?.reserve ?? ''}`;
}

/** Tooltip over a site icon. */
export function siteTooltipHtml(state: GameState, i: number, countryName: (c: string) => string): string {
  const s = state.resources!.sites![i];
  const d = def(i);
  const r = rIndex(i);
  const { out, value } = siteNow(state, i);
  const yl = RS.yearsLeft(state, i);
  const owner = state.provinces[d.province]?.owner ?? d.country;
  return `<div class="tt-name">${siteIconSvg(d.resource, siteColour(d.resource), 14)} ${escapeHtml(d.name)}</div>
    <div class="tt-country">${escapeHtml(siteKind(i))} · ${escapeHtml(state.provinces[d.province]?.econ?.name ?? d.provinceName)}, ${escapeHtml(countryName(owner))}</div>
    <div class="tt-val">${s.level > 0 ? `Level ${s.level} · ${d.resource === 'minerals' ? '' : `${escapeHtml(amount(r, out))} · `}${mShort(value)} a year` : 'Found, not built yet (level 0)'}</div>
    ${d.reserve != null ? `<div class="tt-val">${s.level > 0 ? `${yearsText(yl)} left at this rate` : reserveText(i, s.reserve)}${running(s) ? ' · <span class="bad">running dry</span>' : ''}</div>` : ''}
    <div class="tt-ctrl">Click for details${owner === state.player && d.resource !== 'food' ? ' and to upgrade' : ''}</div>`;
}

export function isSiteQueued(state: GameState, country: string, siteId: string): boolean {
  return state.orders.some((o) => o.kind === 'build_site' && o.country === country && o.site === siteId);
}

/** Queues the next level on a site; returns why not (or null). */
export function orderBuildSite(state: GameState, country: string, i: number): string | null {
  const why = RS.canBuildSite(state, country, i);
  if (why) return why;
  const id = def(i).id;
  if (isSiteQueued(state, country, id)) return 'Already ordered';
  queueOrder(state, { kind: 'build_site', country, site: id });
  return null;
}

/** The project building the next level on this site, if any. */
function siteProject(state: GameState, i: number) {
  const id = def(i).id;
  return state.projects.find((p) => p.site === id && p.status === 'building');
}

/** Plain-words factors: transport, power (mines), condition, quality. */
function factorRows(state: GameState, i: number): string {
  const s = state.resources!.sites![i];
  const d = def(i);
  const pe = state.provinces[d.province]?.econ;
  const { tf, pf } = RS.siteFactors(state, i);
  const tr = pe?.kinds ? effectiveKind(pe, 'transport') : 5;
  const pw = pe?.kinds ? effectiveKind(pe, 'power') : 5;
  const q = s.quality;
  const qWord = q >= 1.15 ? 'rich and easy to work' : q >= 1.0 ? 'good' : q >= 0.85 ? 'average' : 'poor (costly to work)';
  const est = d.qualityEstimated ? ' <span class="tag">estimated</span>' : '';
  const power =
    pf !== 1
      ? `<dt>Power</dt><dd>Province power ${pw.toFixed(1)} / 10 → output ×${pf.toFixed(2)}. <span class="muted">Mines need electricity: power plants here raise it (up to ×1.00).</span></dd>`
      : `<dt>Power</dt><dd class="muted">Not needed (${d.resource === 'food' ? 'farmland' : 'wells run on their own fuel'})</dd>`;
  return `<dt>Quality</dt><dd>${q.toFixed(2)} (${qWord})${est} <span class="muted">· higher = more output per level and cheaper levels</span></dd>
    <dt>Transport</dt><dd>Province transport ${tr.toFixed(1)} / 10 → output ×${tf.toFixed(2)}. <span class="muted">Roads, rail and ports here raise it (up to ×1.00).</span></dd>
    ${power}
    <dt>Condition</dt><dd>${Math.round(s.condition * 100)}% <span class="muted">· only damage (strikes in a war) lowers it</span></dd>`;
}

/** The upgrade card (preview + button). Shown for the player's own sites. */
export function siteUpgradeHtml(state: GameState, country: string, i: number): string {
  const p = RS.previewSite(state, country, i);
  if (!p) return '';
  const d = def(i);
  const r = rIndex(i);
  const pr = siteProject(state, i);
  if (pr) {
    const left = Math.max(0, Math.ceil(((pr.buildDays - pr.daysBuilt) * 12) / 365.25));
    return `<div class="bp-card site-card"><div class="bp-title">Under construction: level ${pr.level} <span class="muted">${Math.round(pr.progress * 100)}% · about ${left} months left</span></div>
      <div class="bar"><i style="width:${(pr.progress * 100).toFixed(1)}%"></i></div>
      <div class="pj-sub">Cost ${mShort(pr.totalCost)} · ${pr.paid >= 1e6 ? `paid ${mShort(pr.paid)} so far` : 'payments start this month'}</div></div>`;
  }
  if (d.resource === 'food') return '<div class="src-note">Farmland cannot be upgraded here: irrigation dams (Build panel, Water) and farm policy raise its output.</div>';
  const queued = isSiteQueued(state, country, d.id);
  const pdef = PROJECT_BY_ID.mine;
  const econ = state.countries[country]?.econ;
  const line = econ?.lines[pdef.paidFrom];
  const free = Math.max(0, (line?.money ?? 0) - (line?.projectPay ?? 0));
  const monthly = p.cost / p.buildMonths;
  const borrow = Math.max(0, monthly - free);
  const gdp = RS.RES_RULES.termsOfTradeLevel * Math.max(0, p.valuePerYear);
  const top = p.level >= RS.SITE_RULES.maxLevel;
  const title = top ? `${escapeHtml(p.building)} at the top level (${p.level})` : `${p.level === 0 ? 'Build' : 'Upgrade'}: ${escapeHtml(p.building)} level ${p.level} → ${p.toLevel}`;
  return `<div class="bp-card site-card" data-site-card="${i}">
    <div class="bp-title">${title}</div>
    ${
      top
        ? ''
        : `<dl class="bp-grid">
      <dt>Cost</dt><dd><b>${mShort(p.cost)}</b> <span class="tag">estimated</span></dd>
      <dt>Build time</dt><dd>${p.buildMonths} months · ${mShort(monthly)} a month</dd>
      <dt>Who pays</dt><dd>${escapeHtml(LINE_BY_ID[pdef.paidFrom]?.name ?? pdef.paidFrom)} budget line: ${mShort(free)} a month free → ${borrow > 0 ? `<span class="bad">+${mShort(borrow)} a month extra borrowing</span>` : '<span class="good">no extra borrowing</span>'}</dd>
      <dt>Upkeep</dt><dd>${mShort(p.upkeepPerYear)} a year (${RS.SITE_RULES.upkeepPct}% of cost) after opening</dd>
      <dt>Output</dt><dd class="good">${escapeHtml(amount(r, p.outputNow))} → ${escapeHtml(amount(r, p.outputAfter))}</dd>
      <dt>Value</dt><dd class="good">+${mShort(p.valuePerYear)} a year at today's price</dd>
      <dt>State revenue</dt><dd class="good">+${mShort(p.revenuePerYear)} a year (royalties and taxes)</dd>
      <dt>National GDP</dt><dd class="good">+${mShort(gdp)} a year (more exports or fewer imports)</dd>
      <dt>Years left</dt><dd>${p.reserve == null ? '—' : `${yearsText(p.yearsLeftNow)} → <span class="${p.yearsLeftAfter !== null && p.yearsLeftAfter < 15 ? 'bad' : ''}">${yearsText(p.yearsLeftAfter)}</span> <span class="muted">(more output empties it sooner)</span>`}</dd>
      <dt>Payback</dt><dd>${p.paybackYears === null ? 'revenue never repays the cost' : `repays its cost in state revenue in about ${p.paybackYears.toFixed(1)} years`}</dd>
    </dl>`
    }
    ${p.blocked && !top ? `<div class="bp-blocked">Cannot build: ${escapeHtml(p.blocked)}</div>` : ''}
    ${top ? '' : `<div class="bp-act">${queued ? '<span class="pending">Ordered: it starts when the game runs</span>' : `<button class="btn btn-primary btn-small" data-build-site="${i}" ${p.blocked ? 'disabled' : ''}>${p.level === 0 ? 'Build' : 'Upgrade'} for ${mShort(p.cost)}</button>`}</div>`}
  </div>`;
}

/** The site panel (in the right-hand info panel). */
export function sitePanelHtml(state: GameState, player: string, i: number, countryName: (c: string) => string): string {
  const s = state.resources!.sites![i];
  const d = def(i);
  const r = rIndex(i);
  const owner = state.provinces[d.province]?.owner ?? d.country;
  const ctrl = state.provinces[d.province]?.controller;
  const { out, value } = siteNow(state, i);
  const yl = RS.yearsLeft(state, i);
  const mine = owner === player;
  const left = s.reserve != null && s.startReserve ? s.reserve / s.startReserve : null;
  const perMonth = RS.perYear(r) * out / 12;
  const unitMonth = d.resource === 'oil' ? `${perMonth.toFixed(perMonth >= 10 ? 0 : 1)} million barrels` : d.resource === 'minerals' ? null : `${perMonth.toFixed(perMonth >= 10 ? 0 : 2)} ${(RS.SITE_UNITS[d.resource]?.output ?? '').replace(/ a year$/, '')}`;
  const stat = (label: string, v: string, sub = '') => `<div class="stat"><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${v}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ''}</div>`;
  const placeNote = d.locationEstimated || !d.named ? 'Place on the map is approximate (an area, not one named field).' : '';
  return `<button class="panel-close" data-close aria-label="Close panel" title="Close (Esc)">×</button>
    <section class="prov site-panel" data-site-panel="${i}">
      <div class="stat-label">${siteIconSvg(d.resource, siteColour(d.resource), 14, mine)} ${escapeHtml(siteKind(i))}${s.foundDay !== undefined ? ' · <span class="good">found by survey</span>' : ''}</div>
      <div class="prov-name">${escapeHtml(d.name)}</div>
      <div class="site-where"><button class="link-btn" data-site-prov="${d.province}">${escapeHtml(state.provinces[d.province]?.econ?.name ?? d.provinceName)}</button>, ${escapeHtml(countryName(owner))}${ctrl && ctrl !== owner ? ` <span class="bad">(held by ${escapeHtml(countryName(ctrl))}: output goes to them, at a reduced rate)</span>` : ''}</div>
      <div class="stats stats-3">
        ${stat('Level', `${s.level} / ${RS.SITE_RULES.maxLevel}`, s.level ? escapeHtml(RS.SITE_BUILDING[d.resource]) : 'not built')}
        ${stat('Output', s.level ? escapeHtml(amount(r, out)) : '—', s.level ? (unitMonth ? `${escapeHtml(unitMonth)} a month` : 'of ore a year') : '')}
        ${stat('Value', s.level ? `${mShort(value / 12)}` : '—', s.level ? `a month (${mShort(value)} a year)` : '')}
        ${stat('Reserve left', left === null ? 'renewable' : `${Math.round(left * 100)}%`, escapeHtml(reserveText(i, s.reserve)) + (d.reserveEstimated ? ' <span class="tag">estimated</span>' : ''))}
        ${stat('Years left', s.level ? escapeHtml(yearsText(yl)) : '—', s.level ? 'at today\'s output' : '')}
        ${stat('Started with', d.reserve == null ? '—' : escapeHtml(reserveText(i, s.startReserve)), d.lifeYears ? `about ${d.lifeYears} years of life` : '')}
      </div>
      ${running(s) ? '<div class="prov-occupied"><b>Running dry:</b> under 20% of the reserve is left, so output is slowing down. Plan a replacement (another site or a survey).</div>' : ''}
      <dl class="bp-grid site-factors">${factorRows(state, i)}</dl>
      ${chainBoxHtml(state, player, i, mine)}
      ${placeNote ? `<div class="src-note">${escapeHtml(placeNote)}</div>` : ''}
    </section>
    <div class="divider"></div>
    <section data-site-upgrade>${mine ? siteUpgradeHtml(state, player, i) : `<div class="src-note">This site belongs to ${escapeHtml(countryName(owner))}. Only the owner can build on it.</div>`}</section>`;
}

/** Province panel: the list of its discovered sites (click to open one). Empty when none. */
export function provinceSitesHtml(state: GameState, province: number): string {
  const sites = state.resources?.sites;
  if (!sites) return '';
  const list = RS.sitesIn(province).filter((i) => sites[i].discovered);
  if (!list.length) return '';
  list.sort((a, b) => siteNow(state, b).value - siteNow(state, a).value);
  const rows = list
    .map((i) => {
      const s = sites[i];
      const d = def(i);
      const { out } = siteNow(state, i);
      const yl = RS.yearsLeft(state, i);
      const under = !!siteProject(state, i);
      return `<button class="site-row" data-site-open="${i}" title="Open ${escapeHtml(d.name)}">
        ${siteIconSvg(d.resource, siteColour(d.resource), 16)}
        <span class="site-row-name">${escapeHtml(d.name)}<small>${escapeHtml(siteKind(i))}</small></span>
        <span class="site-row-v">${s.level ? `L${s.level} · ${escapeHtml(amount(rIndex(i), out))}` : 'L0 · not built'}<small>${under ? '<span class="pending">upgrading</span> · ' : ''}${s.level && yl !== null ? `${escapeHtml(yearsText(yl))} left` : ''}${running(s) ? ' <span class="bad">running dry</span>' : ''}</small></span>
      </button>`;
    })
    .join('');
  return `<div class="sp-sec">Resource sites <span class="muted">· ${list.length}</span></div><div class="site-list">${rows}</div>`;
}

/** Build panel, Resources group: the province's sites with the upgrade card of the selected one. */
export function buildSitesHtml(state: GameState, country: string, province: number, selected: number): string {
  const sites = state.resources?.sites;
  if (!sites) return '';
  const list = RS.sitesIn(province).filter((i) => sites[i].discovered && def(i).resource !== 'food');
  if (!list.length) return '<div class="empty-note">No known oil, gas, coal, iron or mineral site in this province. A survey office can find new ones.</div>';
  return list
    .map((i) => {
      const s = sites[i];
      const d = def(i);
      const p = RS.previewSite(state, country, i);
      const under = !!siteProject(state, i);
      const queued = isSiteQueued(state, country, d.id);
      const sel = selected === i;
      const why = queued ? '<span class="pending">Ordered</span>' : under ? '<span class="pending">Under construction</span>' : p?.blocked ? escapeHtml(p.blocked) : p ? `<span class="good">+${mShort(p.valuePerYear)}/yr output</span> · ${escapeHtml(yearsText(p.yearsLeftAfter))} left after` : '';
      return `<button class="bd-row${p?.blocked && !under ? ' blocked' : ''}${sel ? ' sel' : ''}" data-bd-site="${i}" aria-expanded="${sel}">
        <span class="bd-name">${siteIconSvg(d.resource, siteColour(d.resource), 14)} ${escapeHtml(d.name)} <small>${s.level >= RS.SITE_RULES.maxLevel ? `level ${s.level} (top)` : `level ${s.level} → ${s.level + 1}`}</small></span>
        <span class="bd-cost">${p && s.level < RS.SITE_RULES.maxLevel ? `${mShort(p.cost)} · ${p.buildMonths} mo` : ''}</span>
        <span class="bd-why">${why}</span>
      </button>${sel ? siteUpgradeHtml(state, country, i) : ''}`;
    })
    .join('');
}

/** Survey office: the chance of finding each hidden prospect nearby with this province's digital level. */
export function surveyChanceText(state: GameState, province: number): string {
  const pe = state.provinces[province]?.econ;
  const dg = pe?.kinds ? effectiveKind(pe, 'digital') : 0;
  return `Each level that opens is one survey of this province and its land neighbours: ${Math.round(RS.surveyChance(dg, 0) * 100)}% chance to find each hidden prospect (40% + 5% × digital ${dg.toFixed(1)}), halved for every earlier survey there. Nobody knows in advance whether anything is there.`;
}

/** Survey chance in % for one hidden prospect never surveyed before (province's digital level). */
export function surveyChancePct(state: GameState, province: number): number {
  const pe = state.provinces[province]?.econ;
  return Math.round(RS.surveyChance(pe?.kinds ? effectiveKind(pe, 'digital') : 0, 0) * 100);
}

/** Rework 5d: "this nickel can go to a smelter: ×3 value", with the player's plants and what one more level adds. */
export function chainBoxHtml(state: GameState, player: string, i: number, mine: boolean): string {
  const d = def(i);
  const chain = RS.CHAIN_BY_INPUT[d.resource];
  if (!chain) return '';
  const pname = PROJECT_BY_ID[chain.building]?.name ?? chain.building;
  const what = d.resource === 'minerals' ? (d.mineral ? `${d.mineral} ore` : 'ore') : d.resource === 'iron' ? 'iron ore' : 'crude oil';
  const head = `This ${escapeHtml(what)} can go to ${/^[aeiou]/i.test(pname) ? 'an' : 'a'} ${escapeHtml(pname.toLowerCase())}: <b>×${chain.mult} value</b> as ${escapeHtml(chain.good)}.`;
  if (!mine) return `<div class="site-chain"><div>${head}</div></div>`;
  const plant = RS.chainPlant(state, player, chain.building);
  const pv = RS.previewChain(state, player, chain.building);
  const now = plant && plant.levels
    ? plant.fed < RS.CHAIN_RULES.idleBelow
      ? `<div class="bad">Your ${escapeHtml(pname.toLowerCase())}s (${plant.levels} level${plant.levels > 1 ? 's' : ''}) are IDLE: only ${Math.round(plant.fed * 100)}% of their input found.</div>`
      : `<div class="good">Your ${escapeHtml(pname.toLowerCase())}s: ${plant.levels} level${plant.levels > 1 ? 's' : ''}, ${Math.round(plant.fed * 100)}% fed, value added ${mShort(plant.added)} a year.</div>`
    : `<div class="muted">You have no ${escapeHtml(pname.toLowerCase())} yet: this output is sold raw.</div>`;
  const next = pv ? `<div>One more level would add <b class="good">+${mShort(pv.addedPerYear)} a year</b> of value added (${Math.round(pv.homeShare * 100)}% of its input from home output).</div>` : '';
  return `<div class="site-chain"><div>${head}</div>${now}${next}<button class="btn btn-small" data-site-chain="${d.province}">Build ${/^[aeiou]/i.test(pname) ? 'an' : 'a'} ${escapeHtml(pname.toLowerCase())} here…</button></div>`;
}
