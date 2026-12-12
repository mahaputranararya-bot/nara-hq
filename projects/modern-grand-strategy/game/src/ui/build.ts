// Rework 3b (design v0.3 §2.1, §2.5): the Build panel (key P) that replaces the old Projects panel,
// the five infrastructure bars of a province, and the full preview card of every building.
// All numbers come from previewBuilding() (src/sim/economy/buildings.ts), so the card shows exactly
// what the simulation will do.

import {
  BUILDING_RULES,
  INFRA_KINDS,
  PROJECTS,
  nationalCapacity,
  previewBuilding,
  provinceSlots,
  usedSlotTypes,
  type BuildingPreview,
  type GameState,
  type InfraKind,
  type ProvinceEconomy,
} from '../sim';
import { isStartQueued, orderStartProject } from './actions';
import { escapeHtml } from './format';
import { projectRowsHtml, wireCancelButtons, type SidePanel } from './panels';
import { buildSitesHtml, orderBuildSite, surveyChancePct, surveyChanceText } from './sites';

/** Building categories in the order the panel shows them. */
export const BUILD_CATEGORIES: { id: string; name: string; what: string }[] = [
  { id: 'transport', name: 'Transport', what: 'roads, rail, ports, airports' },
  { id: 'power', name: 'Power', what: 'power plants and grid lines' },
  { id: 'water', name: 'Water', what: 'dams, irrigation, clean water' },
  { id: 'digital', name: 'Digital', what: 'internet, mobile towers, data centres' },
  { id: 'social', name: 'Social', what: 'hospitals, schools, universities, housing' },
  { id: 'industry', name: 'Industry', what: 'factories and research' },
  { id: 'resource', name: 'Resources', what: 'mines, wells, refineries' },
  { id: 'military', name: 'Military', what: 'bases, arms factories, air defence' },
  { id: 'special', name: 'Special', what: 'one-off national projects' },
];

/** Condition below this shows orange (design v0.3 §2.4). */
export const COND_WARN = BUILDING_RULES.maintenance.warnBelow;

/** Short money: $3.11 bn, $65 M. */
export function mShort(v: number): string {
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '';
  if (a >= 1e12) return `${s}$${(a / 1e12).toFixed(2)} tn`;
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)} bn`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(0)} M`;
  return `${s}$${(a / 1e3).toFixed(0)} k`;
}

/** Five bars (transport, power, water, digital, social): level 0–10 and condition; orange below 60%. */
export function infraBarsHtml(pe: ProvinceEconomy): string {
  const rows = INFRA_KINDS.map((k) => {
    const lvl = pe.kinds[k];
    const cond = pe.cond[k];
    const eff = lvl * cond;
    const warn = cond < COND_WARN;
    const tip = `${BUILDING_RULES.kindNames[k]}: built level ${lvl.toFixed(1)} of 10, condition ${Math.round(cond * 100)}%, so it works at ${eff.toFixed(1)}.${warn ? ' Condition is low: raise the budget lines that pay its maintenance.' : ''}`;
    return `<div class="ib-row${warn ? ' warn' : ''}" title="${escapeHtml(tip)}">
      <span class="ib-k">${escapeHtml(BUILDING_RULES.kindNames[k])}</span>
      <span class="ib-track"><i class="ib-built" style="width:${(lvl * 10).toFixed(1)}%"></i><i class="ib-eff" style="width:${(eff * 10).toFixed(1)}%"></i></span>
      <span class="ib-v">${lvl.toFixed(1)}</span>
      <span class="ib-c">${Math.round(cond * 100)}%</span>
    </div>`;
  }).join('');
  return `<div class="ib">
    <div class="ib-head"><span>Infrastructure</span><span></span><span title="Built level, 0 to 10">Level</span><span title="Condition: falls when maintenance is underfunded">Cond.</span></div>
    ${rows}
  </div>`;
}

const years = (v: number | null) => (v === null ? 'never' : v > 99 ? 'over 99 years' : `~${v.toFixed(1)} years`);

/** Rework 3c: payback shown fairly: what the country gains in output, what the budget gains or pays,
 * what saving the money would give instead, and what it improves besides GDP. */
function valueRows(p: BuildingPreview): string {
  const v = p.value;
  const net = v.netBudgetPerYear;
  const gdp = p.paybackGdpYears !== null ? `<b>${years(p.paybackGdpYears)}</b> of extra national output (GDP +${mShort(p.gdpGainPerYear)} a year)` : 'no GDP gain';
  const budget = `+${mShort(v.taxPerYear)} tax − ${mShort(p.upkeepPerYear)} upkeep = <span class="${net >= 0 ? 'good' : 'bad'}">${net >= 0 ? '+' : '−'}${mShort(Math.abs(net))} a year</span>${p.paybackTaxYears !== null ? ` · repays its cost in taxes in ${years(p.paybackTaxYears)}` : ' · taxes never repay it'}`;
  const also = v.welfare.length ? `<dt>Also improves</dt><dd class="good">${escapeHtml([...new Set(v.welfare)].join(', '))}</dd>` : '';
  const note = p.paybackTaxYears === null || p.paybackTaxYears > 30 ? `<dt></dt><dd class="muted"><small>Like most public works, it pays back in growth${v.welfare.length ? ' and well-being' : ''}, not in budget profit.</small></dd>` : '';
  return `<dt>Payback</dt><dd>${gdp}</dd>
      <dt>Budget</dt><dd>${budget}</dd>
      <dt>If you save</dt><dd>not building cuts interest by ${mShort(v.interestSavedPerYear)} a year</dd>
      ${also}${note}`;
}

/** The full preview card (§2.5) with the Build button. */
export function previewCardHtml(p: BuildingPreview, queued: boolean): string {
  const fx = p.effects.filter((e) => e.label !== 'Upkeep');
  const borrow = p.paidFrom.extraBorrowing > 0 ? `<span class="bad">+${mShort(p.paidFrom.extraBorrowing)} a month extra borrowing</span>` : '<span class="good">no extra borrowing</span>';
  const slotText = p.slots.usesNew ? `1 new slot (${p.slots.used} / ${p.slots.total} used now)` : `no new slot (already here · ${p.slots.used} / ${p.slots.total} used)`;
  return `<div class="bp-card" data-bp="${escapeHtml(p.type)}">
    <div class="bp-title">${escapeHtml(p.title)} <span class="muted">→ ${escapeHtml(p.provinceName)}</span></div>
    <dl class="bp-grid">
      <dt>Cost</dt><dd><b>${mShort(p.cost)}</b> <small>overrun 0–${Math.round(p.overrunMax * 100)}% (up to ${mShort(p.costMax)})</small></dd>
      <dt>Build time</dt><dd>${p.buildMonths} months · ${mShort(p.monthlyPay)} a month</dd>
      <dt>Paid from</dt><dd>${escapeHtml(p.paidFrom.name)}: ${mShort(p.paidFrom.monthly)} a month, ${mShort(p.paidFrom.free)} free → ${borrow}</dd>
      <dt>Upkeep</dt><dd>${mShort(p.upkeepPerYear)} a year (${p.upkeepPct}% of cost) after opening</dd>
    </dl>
    <div class="bp-sub">Effects when it opens</div>
    <dl class="bp-grid bp-fx">
      ${fx.map((e) => `<dt>${escapeHtml(e.label)}</dt><dd class="${e.later ? 'later' : e.tone > 0 ? 'good' : e.tone < 0 ? 'bad' : ''}">${escapeHtml(e.text)}</dd>`).join('')}
    </dl>
    <dl class="bp-grid">
      ${valueRows(p)}
      <dt>Uses</dt><dd>${slotText}</dd>
    </dl>
    <div class="bp-sub">Needs</div>
    <ul class="bp-needs">${p.needs.map((n) => `<li class="${n.ok ? 'ok' : 'no'}"><span>${n.ok ? '✓' : '✗'}</span>${escapeHtml(n.text)}</li>`).join('')}</ul>
    ${p.blocked ? `<div class="bp-blocked">Cannot build: ${escapeHtml(p.blocked)}</div>` : ''}
    <div class="bp-act">${queued ? '<span class="pending">Ordered: it starts when the game runs</span>' : `<button class="btn btn-primary btn-small" data-build="${escapeHtml(p.type)}" ${p.blocked ? 'disabled' : ''}>Build for ${mShort(p.cost)}</button>`}</div>
  </div>`;
}

export interface BuildHooks {
  toast: (text: string, bad?: boolean) => void;
  /** Province selected on the map (−1 = none). */
  province: () => number;
  focus: (province: number) => void;
  changed: () => void;
}

export class BuildPanel implements SidePanel {
  readonly id = 'projects';
  private prov = -1;
  private selected: string | null = null;
  /** Rework 5c: the resource site whose upgrade card is open (−1 = none). */
  private selectedSite = -1;
  private openCats = new Set<string>(['transport', 'social']);
  private last = { top: '', cat: '', list: '' };

  constructor(
    private readonly host: HTMLElement,
    private readonly state: GameState,
    private readonly country: string,
    private readonly hooks: BuildHooks,
  ) {
    const p = hooks.province();
    this.prov = this.isMine(p) ? p : this.defaultProvince();
    host.innerHTML = `<div data-bd-root>
      <div class="sp-head"><div class="panel-title">Build</div>
        <div class="panel-sub">Buildings raise a province's five kinds of infrastructure. Pick a building to see everything it will do before you pay. Click one of your provinces on the map to build there.</div></div>
      <div data-bd-top></div>
      <div data-bd-cat></div>
      <div class="sp-sec">Under construction and open</div>
      <div data-bd-list></div></div>`;
    // Listen on our own root: the side-panel body is shared by every panel.
    const root = host.querySelector<HTMLElement>('[data-bd-root]')!;
    root.addEventListener('change', (ev) => {
      const t = ev.target as HTMLSelectElement;
      if (t.matches('[data-bd-prov]')) {
        this.setProvince(Number(t.value));
        this.hooks.focus(this.prov);
      }
    });
    root.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      const row = t.closest<HTMLElement>('[data-bd-type]');
      const build = t.closest<HTMLButtonElement>('[data-build]');
      const sum = t.closest<HTMLElement>('summary[data-bd-catsum]');
      const siteRow = t.closest<HTMLElement>('[data-bd-site]');
      const siteBuild = t.closest<HTMLButtonElement>('[data-build-site]');
      if (siteBuild) {
        const why = orderBuildSite(this.state, this.country, Number(siteBuild.dataset.buildSite));
        if (why) this.hooks.toast(why, true);
        else this.hooks.toast('Ordered: building starts when the game runs.');
        this.hooks.changed();
        this.update(true);
      } else if (siteRow) {
        const k = Number(siteRow.dataset.bdSite);
        this.selectedSite = this.selectedSite === k ? -1 : k;
        this.update(true);
      } else if (build) {
        const why = orderStartProject(this.state, this.country, build.dataset.build!, this.prov);
        if (why) this.hooks.toast(why, true);
        else this.hooks.toast('Building ordered: it starts when the game runs.');
        this.hooks.changed();
        this.update(true);
      } else if (row) {
        const type = row.dataset.bdType!;
        this.selected = this.selected === type ? null : type;
        this.update(true);
      } else if (sum) {
        ev.preventDefault();
        const c = sum.dataset.bdCatsum!;
        if (this.openCats.has(c)) this.openCats.delete(c);
        else this.openCats.add(c);
        this.update(true);
      }
    });
    this.update(true);
  }

  private isMine(i: number): boolean {
    const p = this.state.provinces[i];
    return !!p?.econ && p.owner === this.country;
  }

  private defaultProvince(): number {
    const e = this.state.countries[this.country].econ!;
    if (e.capitalProvince !== null && this.isMine(e.capitalProvince)) return e.capitalProvince;
    return e.provinces.find((i) => this.isMine(i)) ?? -1;
  }

  /** Show a province (called when the player clicks one of theirs on the map). */
  setProvince(i: number) {
    if (!this.isMine(i) || i === this.prov) return;
    this.prov = i;
    this.selectedSite = -1;
    this.update(true);
  }

  update(force = false) {
    const { state, country } = this;
    const e = state.countries[country].econ!;
    if (!this.isMine(this.prov)) this.prov = this.defaultProvince();
    const i = this.prov;
    const pe = i >= 0 ? state.provinces[i].econ! : null;
    const building = state.projects.filter((p) => p.country === country && p.status === 'building').length;
    const open = state.projects.filter((p) => p.country === country && p.status === 'open');
    const upkeep = open.reduce((s, p) => s + p.upkeepPerYear, 0);
    const provs = e.provinces.filter((x) => this.isMine(x)).sort((a, b) => state.provinces[a].econ!.name.localeCompare(state.provinces[b].econ!.name));
    const top = `
      <div class="totals totals-3">
        <div class="tot"><div class="stat-label">Under construction</div><div class="tot-v">${building} / ${nationalCapacity(e)}</div><div class="stat-sub">national limit</div></div>
        <div class="tot"><div class="stat-label">Open</div><div class="tot-v">${open.length}</div><div class="stat-sub">finished levels</div></div>
        <div class="tot"><div class="stat-label">Upkeep</div><div class="tot-v">${mShort(upkeep)}</div><div class="stat-sub">a year</div></div>
      </div>
      ${
        pe
          ? `<div class="bd-prov">
        <label class="bd-pick"><span class="stat-label">Province</span>
          <select data-bd-prov aria-label="Province to build in">${provs.map((x) => `<option value="${x}"${x === i ? ' selected' : ''}>${escapeHtml(state.provinces[x].econ!.name)}</option>`).join('')}</select></label>
        <div class="bd-slots"><span class="stat-label">Slots</span><b>${usedSlotTypes(state, country, i).size} / ${provinceSlots(pe)}</b></div>
        <div class="bd-slots"><span class="stat-label">Average</span><b>${pe.infra.toFixed(1)}</b></div>
      </div>
      ${infraBarsHtml(pe)}`
          : '<div class="empty-note">You have no province to build in.</div>'
      }`;
    let cat = '';
    if (pe) {
      for (const c of BUILD_CATEGORIES) {
        const defs = PROJECTS.filter((d) => d.category === c.id && (!d.requirements.countries || d.requirements.countries.includes(country)));
        if (!defs.length) continue;
        const pvs = defs.map((d) => previewBuilding(state, country, d.id, i)).filter((p): p is BuildingPreview => !!p);
        const ready = pvs.filter((p) => !p.blocked).length;
        const isOpen = this.openCats.has(c.id) || pvs.some((p) => p.type === this.selected) || (c.id === 'resource' && this.selectedSite >= 0);
        const sitesBlock = c.id === 'resource' ? `<div class="bd-sub">Resource sites in this province <span class="muted">· build or upgrade one level at a time</span></div>${buildSitesHtml(state, country, i, this.selectedSite)}<div class="bd-sub">Resource buildings</div>` : '';
        cat += `<details class="min bd-cat" ${isOpen ? 'open' : ''}>
          <summary data-bd-catsum="${c.id}"><span class="bd-cat-name">${escapeHtml(c.name)}</span><span class="muted">${escapeHtml(c.what)}</span><span class="bd-cat-n">${ready} / ${pvs.length} ready</span></summary>
          ${sitesBlock}${pvs
            .map((p) => {
              const have = state.provinces[i].econ!.buildings[p.type] ?? 0;
              const underway = state.projects.some((x) => x.country === country && x.province === i && x.type === p.type && x.status === 'building');
              const lvl = underway ? 'building' : p.maxLevel > 1 ? (have ? `level ${have} → ${Math.min(have + 1, p.maxLevel)}` : 'new') : have ? 'built' : 'new';
              const queued = isStartQueued(state, country, p.type, i);
              const sel = this.selected === p.type;
              return `<button class="bd-row${p.blocked ? ' blocked' : ''}${sel ? ' sel' : ''}" data-bd-type="${p.type}" aria-expanded="${sel}">
                <span class="bd-name">${escapeHtml(p.name)} <small>${lvl}</small></span>
                <span class="bd-cost">${mShort(p.cost)} · ${p.buildMonths} mo</span>
                <span class="bd-why">${queued ? '<span class="pending">Ordered</span>' : p.blocked ? escapeHtml(p.blocked) : `<span class="good">GDP +${mShort(p.gdpGainPerYear)}/yr</span>${p.kindTo !== null && p.kindFrom !== null ? ` · ${escapeHtml(BUILDING_RULES.kindNames[p.kind as InfraKind])} ${p.kindFrom.toFixed(1)} → ${p.kindTo.toFixed(1)}` : ''}${p.type === 'survey_office' ? ` · find chance ${surveyChancePct(state, i)}% per prospect` : ''}`}</span>
              </button>${sel ? previewCardHtml(p, queued) + (p.type === 'survey_office' ? `<div class="src-note bd-survey">${escapeHtml(surveyChanceText(state, i))}</div>` : '') : ''}`;
            })
            .join('')}
        </details>`;
      }
    }
    const list = projectRowsHtml(state, country);
    const body = this.host;
    if (force || top !== this.last.top) {
      const t = body.querySelector<HTMLElement>('[data-bd-top]')!;
      // Keep the select usable while it is open.
      if (force || !t.contains(document.activeElement)) {
        t.innerHTML = top;
        this.last.top = top;
      }
    }
    if (force || cat !== this.last.cat) {
      body.querySelector<HTMLElement>('[data-bd-cat]')!.innerHTML = cat;
      this.last.cat = cat;
    }
    if (force || list !== this.last.list) {
      const l = body.querySelector<HTMLElement>('[data-bd-list]')!;
      l.innerHTML = list;
      this.last.list = list;
      wireCancelButtons(l, state, country, () => this.update(true));
    }
  }
}

/** Short line of what is built in a province: "Railway 2 · Hospital 1". */
export function builtHereText(state: GameState, province: number): string {
  const b = state.provinces[province]?.econ?.buildings ?? {};
  const names = Object.entries(b)
    .filter(([, l]) => l > 0)
    .map(([t, l]) => {
      const d = PROJECTS.find((x) => x.id === t);
      return d ? (d.maxLevel > 1 ? `${d.name} ${l}` : d.name) : t;
    });
  return names.join(' · ');
}

export type { InfraKind };
