// The Desk engine (design v0.3 §1.3). Only the player gets cards (AI countries are run by their AI).
// On the 1st of each month the Desk plans 2-4 arrival days spread over the month; on each of those
// days one card that can appear now is drawn (weighted). A card waits until its deadline, then its
// default option happens. Cards store their resolved effects, so the preview is exactly what happens.
// Uses its own random stream (seed + day), so turning the Desk on does not change other systems' dice.

import { addProvinceInfra, recomputeInfra } from '../economy/infra';
import { BUILDING_RULES } from '../defs';
import { dayToDate } from '../calendar';
import { GROUP_RULES, INDICATOR_NAMES, LINE_BY_ID, TAX_NAMES, type GroupId, type IndicatorId, type TaxId } from '../defs';
import { monthIndex } from '../economy/month';
import { pushEvent } from '../orders';
import { checkCondition } from '../politics/conditions';
import type { EventDef, EventEffects } from '../politics/data';
import { applyOption } from '../politics/events';
import { nextFloat, seedRng, type RngState } from '../rng';
import type { GameState } from '../state';
import { hashSeeds } from '../util';
import { changeRelationValue } from '../diplomacy/relations';
import { DESK_CARDS, DESK_CARD_BY_ID, SOURCE_NAMES, type DeskCardDef, type DeskExtra, type DeskPick, type DeskSource } from './cards';
import { canBuildSite, previewSite, SITE_INDEX, SITES, siteOutput, startSiteProject, yearsLeft, perYear } from '../resources/sites';
import { CHAIN_BY_BUILDING, CHAIN_RULES, chainPlant, feedChain, chainLevels } from '../resources/chains';
import { RES_INDEX, RESOURCES } from '../resources/data';
import { canStartProject, projectCost, startProject } from '../economy/projects';
import { answerProtestDeal, DEPTH, demandLawText, resolveDemand } from '../politics/depth';
import { DEMAND_BY_ID } from '../politics/demands';
import { LAW_BY_ID } from '../politics/data';
import { changeLaw } from '../politics/laws';
import type { Order } from '../orders';

export { DESK_CARDS, SOURCE_NAMES, type DeskSource, type DeskCardDef };

/** Cards a month at most, and waiting at most (design §1.3). */
export const DESK_MAX_MONTH = 4;
export const DESK_MAX_WAITING = 6;

export interface DeskOption {
  id: string;
  text: string;
  effects: EventEffects;
  extra?: DeskExtra;
  fadeMonths?: number;
  default?: boolean;
}

export interface DeskCard {
  uid: number;
  def: string;
  source: DeskSource;
  title: string;
  text: string;
  day: number;
  deadline: number;
  province: number | null;
  country: string | null;
  /** Rework 5d: the resource site or processing building the card is about. */
  site?: string;
  building?: string;
  urgent?: boolean;
  options: DeskOption[];
}

export interface DeskLogItem {
  day: number;
  title: string;
  choice: string;
  /** The deadline passed and the default happened. */
  auto: boolean;
}

export interface DeskState {
  cards: DeskCard[];
  nextUid: number;
  /** Absolute game days on which a card arrives this month. */
  arrivals: number[];
  /** Month index the arrivals were planned for. */
  planned?: number;
  /** card def id -> month index it last appeared. */
  last: Record<string, number>;
  log: DeskLogItem[];
  stats: { arrived: number; decided: number; defaulted: number };
}

export function emptyDesk(): DeskState {
  return { cards: [], nextUid: 1, arrivals: [], last: {}, log: [], stats: { arrived: 0, decided: 0, defaulted: 0 } };
}

function playerOf(state: GameState): string | null {
  const id = state.player;
  if (!id) return null;
  const c = state.countries[id];
  if (!c || c.autopilot || !c.econ || !c.pol) return null;
  return id;
}

function deskRng(state: GameState, salt: number): RngState {
  return seedRng(hashSeeds(state.seed, state.day, 0xde5c, salt));
}

/** Cards that can appear for the country right now, with what they would be about. */
export function eligibleCards(state: GameState, id: string): { def: DeskCardDef; pick: DeskPick }[] {
  const desk = state.desk ?? emptyDesk();
  const d = dayToDate(state.day);
  const mi = monthIndex(d.year, d.month);
  const out: { def: DeskCardDef; pick: DeskPick }[] = [];
  for (const def of DESK_CARDS) {
    if (def.weight <= 0) continue; // only created directly (addCardNow)
    if (desk.cards.some((c) => c.def === def.id)) continue;
    const last = desk.last[def.id];
    if (last !== undefined && mi - last < def.cooldownMonths) continue;
    if (!checkCondition(state, id, def.trigger, d.year)) continue;
    const pick = def.pick ? def.pick(state, id) : {};
    if (!pick) continue;
    out.push({ def, pick });
  }
  return out;
}

/** Creates one card now (weighted draw). Returns it, or null when nothing can appear. */
export function drawCard(state: GameState, rng: RngState): DeskCard | null {
  const id = playerOf(state);
  if (!id) return null;
  const desk = (state.desk ??= emptyDesk());
  if (desk.cards.length >= DESK_MAX_WAITING) return null;
  const list = eligibleCards(state, id);
  const total = list.reduce((a, x) => a + x.def.weight, 0);
  if (total <= 0) return null;
  let r = nextFloat(rng) * total;
  let chosen = list[list.length - 1];
  for (const x of list) {
    r -= x.def.weight;
    if (r < 0) {
      chosen = x;
      break;
    }
  }
  return buildCard(state, id, chosen.def, chosen.pick);
}

/** Rework 6b: puts a specific card on the Desk now (parliament deals). Replaces one of the same kind. */
export function addCardNow(state: GameState, defId: string): DeskCard | null {
  const id = playerOf(state);
  const def = DESK_CARD_BY_ID[defId];
  if (!id || !def) return null;
  const desk = (state.desk ??= emptyDesk());
  desk.cards = desk.cards.filter((c) => c.def !== defId);
  // The player asked for this (a blocked change), so a full Desk still takes it (one over the cap at most).
  if (desk.cards.length > DESK_MAX_WAITING) return null;
  const pick = def.pick ? def.pick(state, id) : {};
  if (!pick) return null;
  const c = buildCard(state, id, def, pick);
  if (c) pushEvent(state, { day: state.day, country: id, kind: 'event_pending', text: `Desk: ${c.title}` });
  return c;
}

function buildCard(state: GameState, id: string, def: DeskCardDef, pick: DeskPick): DeskCard | null {
  const desk = state.desk!;
  const pname = pick.province !== undefined ? (state.provinces[pick.province]?.econ?.name ?? '') : '';
  const cname = pick.country ? (state.countries[pick.country]?.econ?.name ?? pick.country) : '';
  // Rework 5d: a label "a|b|c" fills {project}, {n} and {input}.
  const [lab, n, input] = (pick.label ?? '').split('|');
  const fill = (s: string) =>
    s.replace(/\{province\}/g, pname).replace(/\{country\}/g, cname).replace(/\{project\}/g, lab ?? '').replace(/\{n\}/g, n ?? '').replace(/\{input\}/g, input ?? '');
  const d = dayToDate(state.day);
  const dyn = def.dynamic ? def.dynamic(state, id) : null;
  if (def.dynamic && !dyn) return null;
  const card: DeskCard = {
    uid: desk.nextUid++,
    def: def.id,
    source: def.source,
    title: fill(dyn?.title ?? def.title),
    text: fill(dyn?.text ?? def.text),
    day: state.day,
    deadline: state.day + def.deadlineDays,
    province: pick.province ?? null,
    country: pick.country ?? null,
    options: (dyn?.options ?? def.options).map((o) => ({ id: o.id, text: fill(o.text), effects: o.effects, extra: o.extra, fadeMonths: o.fadeMonths, default: o.default })),
  };
  if (def.urgent) card.urgent = true;
  if (pick.site) card.site = pick.site;
  if (pick.building) card.building = pick.building;
  desk.cards.push(card);
  def.onDraw?.(state, id);
  desk.last[def.id] = monthIndex(d.year, d.month);
  desk.stats.arrived += 1;
  return card;
}

/** First day of a new month (or of a new game): plan 2-4 arrival days spread over the month, the first one today. */
export function planMonth(state: GameState): void {
  if (!playerOf(state)) return;
  const desk = (state.desk ??= emptyDesk());
  const dt = dayToDate(state.day);
  desk.planned = monthIndex(dt.year, dt.month);
  const rng = deskRng(state, 1);
  const n = 2 + (nextFloat(rng) < 0.55 ? 1 : 0) + (nextFloat(rng) < 0.2 ? 1 : 0);
  const days: number[] = [state.day];
  // The rest spread over days 6-27 in equal slices, with a little jitter.
  const slice = 22 / (n - 1);
  for (let i = 1; i < n; i++) days.push(state.day + 5 + Math.floor(slice * (i - 1) + nextFloat(rng) * slice));
  desk.arrivals = days.slice(0, DESK_MAX_MONTH);
}

/** Every day: arrivals, then deadlines (the default option happens). Returns cards that arrived today. */
export function deskDaily(state: GameState): DeskCard[] {
  const id = playerOf(state);
  if (!id) return [];
  const dt = dayToDate(state.day);
  if (state.desk?.planned !== monthIndex(dt.year, dt.month)) planMonth(state);
  const desk = state.desk!;
  const arrived: DeskCard[] = [];
  // Rework 6d: the protest leaders' terms arrive at once after "negotiate" (not counted against the month's arrivals).
  const pd = state.countries[id].pol?.gov?.protestDeal;
  if (pd && !pd.carded && !desk.cards.some((c) => c.def === 'desk_protest_deal')) {
    const c = addCardNow(state, 'desk_protest_deal');
    if (c) arrived.push(c);
    else answerProtestDeal(state, id, 'walk'); // the Desk is over-full: the talks fail
  }
  const today = desk.arrivals.filter((d) => d === state.day).length;
  for (let i = 0; i < today; i++) {
    const c = drawCard(state, deskRng(state, 2 + i));
    if (c) {
      arrived.push(c);
      pushEvent(state, { day: state.day, country: id, kind: 'event_pending', text: `Desk: ${c.title}` });
    }
  }
  for (const c of [...desk.cards]) {
    if (state.day < c.deadline) continue;
    const o = c.options.find((x) => x.default) ?? c.options[c.options.length - 1];
    resolve(state, id, c, o, true);
  }
  return arrived;
}

function resolve(state: GameState, id: string, c: DeskCard, o: DeskOption, auto: boolean): void {
  const desk = state.desk!;
  desk.cards = desk.cards.filter((x) => x.uid !== c.uid);
  applyDeskOption(state, id, c, o);
  desk.log.push({ day: state.day, title: c.title, choice: o.text, auto });
  if (desk.log.length > 40) desk.log.splice(0, desk.log.length - 40);
  if (auto) desk.stats.defaulted += 1;
  else desk.stats.decided += 1;
}

/** Applies an option: the event effects (shared engine) plus the Desk extras. */
export function applyDeskOption(state: GameState, id: string, c: DeskCard, o: DeskOption): void {
  const pol = state.countries[id].pol!;
  const pseudo: EventDef = { id: c.def, title: c.title, text: c.text, category: 'desk', trigger: {}, mtthMonths: 1, options: [], historical: false, file: 'desk' };
  applyOption(state, id, pol, pseudo, { id: o.id, text: o.text, aiWeight: 0, effects: o.effects, fadeMonths: o.fadeMonths }, c.province, 'Desk');
  if (o.extra?.relation && c.country) changeRelationValue(state, id, c.country, o.extra.relation);
  if (o.extra?.demand) resolveDemand(state, id, o.extra.demand.faction, o.extra.demand.action, o.extra.demand.id);
  // Rework 6b: parliament deal and the long-ruling party's reform.
  if (o.extra?.deal) {
    const ps = pol.parties;
    const d = ps?.deal;
    if (ps && d) {
      if (o.extra.deal !== 'drop') {
        if (o.extra.deal === 'law' && d.law && pol.laws?.[d.law.id]) changeLaw(state, id, pol, d.law.id, d.law.to, monthIndex(dayToDate(state.day).year, dayToDate(state.day).month));
        state.orders.push({ ...(d.order as Order), deal: true } as Order);
      }
      ps.deal = null;
    }
  }
  if (o.extra?.protest) answerProtestDeal(state, id, o.extra.protest);
  if (o.extra?.reformTarget) state.orders.push({ kind: 'reform_government', country: id, target: o.extra.reformTarget });
  if (o.extra?.repair && c.province !== null) {
    const p = state.provinces[c.province].econ;
    if (p?.cond) {
      const k = o.extra.repair.kind;
      p.cond[k] = Math.min(1, p.cond[k] + o.extra.repair.pts);
      recomputeInfra(p);
    }
  }
  // Rework 5d: resource extras.
  const si = c.site !== undefined ? SITE_INDEX.get(c.site) : undefined;
  const site = si !== undefined ? state.resources?.sites?.[si] : undefined;
  if (site && si !== undefined) {
    site.deskCards ??= [];
    if (!site.deskCards.includes(c.def)) site.deskCards.push(c.def);
    if (o.extra?.siteReserve && site.reserve != null && site.startReserve) {
      site.reserve += o.extra.siteReserve * site.startReserve;
      if ((yearsLeft(state, si) ?? 99) >= 10) site.warned = false;
    }
    if (o.extra?.siteCut) site.condition = Math.max(0.5, site.condition * (1 - o.extra.siteCut));
    if (o.extra?.startSite && !canBuildSite(state, id, si)) startSiteProject(state, id, si);
  }
  if (o.extra?.startSurvey && c.province !== null && !canStartProject(state, id, 'survey_office', c.province)) startProject(state, id, 'survey_office', c.province);
  if (o.extra?.chainHelp && c.building) {
    const cr = state.resources?.countries[id];
    if (cr?.chain) (cr.chain.help ??= {})[c.building] = state.day + CHAIN_RULES.helpDays;
  }
  if (o.extra?.provinceInfra && c.province !== null) {
    const p = state.provinces[c.province].econ;
    if (p) {
      p.projectInfra += o.extra.provinceInfra;
      addProvinceInfra(p, o.extra.provinceInfra);
    }
  }
}

/** The player's choice (an order). Returns the reason when it cannot be applied. */
export function chooseDeskOption(state: GameState, country: string, uid: number, optionId: string): string | null {
  if (state.player !== country) return 'Only the player has a Desk';
  const c = state.desk?.cards.find((x) => x.uid === uid);
  if (!c) return 'That card is no longer on the Desk';
  const o = c.options.find((x) => x.id === optionId);
  if (!o) return 'No such option';
  resolve(state, country, c, o, false);
  return null;
}

// ---------------------------------------------------------------- preview (numbers before choosing)

export interface EffectLine {
  text: string;
  /** +1 good for you, -1 bad, 0 neutral. */
  tone: -1 | 0 | 1;
}

const num = (v: number, d = 1) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;

function usd(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e12) return `$${(a / 1e12).toFixed(2)} trillion`;
  if (a >= 1e9) return `$${(a / 1e9).toFixed(a >= 1e11 ? 0 : 1)} billion`;
  if (a >= 1e6) return `$${(a / 1e6).toFixed(0)} million`;
  return `$${Math.round(a).toLocaleString('en-US')}`;
}

/** Every effect of an option as a line with numbers, for the card preview. */
export function describeOption(state: GameState, id: string, c: Pick<DeskCard, 'province' | 'country'> & Partial<Pick<DeskCard, 'site' | 'building'>>, o: Pick<DeskOption, 'effects' | 'extra' | 'fadeMonths'>): EffectLine[] {
  const econ = state.countries[id].econ!;
  const fx = o.effects;
  const out: EffectLine[] = [];
  const fade = o.fadeMonths ?? 12;
  const tone = (v: number): -1 | 0 | 1 => (v > 0 ? 1 : v < 0 ? -1 : 0);
  if (fx.costPctGdp && fx.costPctGdp < 0) out.push({ text: `Brings in ${usd((-fx.costPctGdp / 100) * econ.gdp)} once (${(-fx.costPctGdp).toFixed(3)}% of GDP)`, tone: 1 });
  else if (fx.costPctGdp) out.push({ text: `Costs ${usd((fx.costPctGdp / 100) * econ.gdp)} once (${fx.costPctGdp.toFixed(fx.costPctGdp < 0.1 ? 3 : 2)}% of GDP), added to this month's spending`, tone: -1 });
  for (const [lid, pct] of Object.entries(fx.lines ?? {})) {
    const l = econ.lines[lid];
    const def = LINE_BY_ID[lid];
    if (!l || !def) continue;
    if (def.kind === 'discretionary') {
      const perYear = (l.share * (pct / 100) * econ.gdp) / 100;
      out.push({ text: `${def.name} budget ${num(pct, 0)}%: ${perYear >= 0 ? '+' : '−'}${usd(perYear)} a year, every year`, tone: pct > 0 ? -1 : 1 });
    } else out.push({ text: `${def.name} ${num(pct, 0)}% (changes its yearly cost)`, tone: pct > 0 ? -1 : 1 });
  }
  for (const [t, pts] of Object.entries(fx.taxes ?? {})) {
    const tx = econ.taxes[t as TaxId];
    if (!tx || !pts) continue;
    out.push({ text: `${TAX_NAMES[t as TaxId]} ${tx.rate.toFixed(1)}% → ${(tx.rate + pts).toFixed(1)}%`, tone: pts > 0 ? 1 : -1 });
  }
  for (const [g, v] of Object.entries(fx.mood ?? {})) {
    if (!v) continue;
    out.push({ text: `${GROUP_RULES[g as GroupId]?.name ?? g} approval ${num(v, 0)} (fades over ${fade} months)`, tone: tone(v) });
  }
  if (fx.stability) out.push({ text: `Stability ${num(fx.stability, 0)} (fades over ${fade} months)`, tone: tone(fx.stability) });
  if (fx.growth) out.push({ text: `Growth ${num(fx.growth, 2)} points`, tone: tone(fx.growth) });
  if (fx.inflation) out.push({ text: `Inflation ${num(fx.inflation, 1)} points`, tone: tone(-fx.inflation) });
  if (fx.unemployment) out.push({ text: `Unemployment ${num(fx.unemployment, 1)} points`, tone: tone(-fx.unemployment) });
  for (const [k, v] of Object.entries(fx.indicators ?? {})) {
    if (!v) continue;
    out.push({ text: `${INDICATOR_NAMES[k as IndicatorId] ?? k} index ${num(v, 0)}`, tone: tone(v) });
  }
  const p = c.province !== null ? state.provinces[c.province]?.econ : undefined;
  if (p && fx.province?.gdpPct) out.push({ text: `${p.name}: economy ${num(fx.province.gdpPct, Number.isInteger(fx.province.gdpPct) ? 0 : 1)}% (${usd((p.gdp * fx.province.gdpPct) / 100)} a year)`, tone: tone(fx.province.gdpPct) });
  if (p && o.extra?.provinceInfra) out.push({ text: `${p.name}: infrastructure ${p.infra.toFixed(1)} → ${Math.min(10, p.infra + o.extra.provinceInfra).toFixed(1)} of 10 (lasting)`, tone: 1 });
  if (p && o.extra?.repair && p.cond) {
    const k = o.extra.repair.kind;
    const from = p.cond[k];
    out.push({ text: `${p.name}: ${BUILDING_RULES.kindNames[k].toLowerCase()} condition ${Math.round(from * 100)}% → ${Math.round(Math.min(1, from + o.extra.repair.pts) * 100)}% (keeps falling while maintenance is short)`, tone: 1 });
  }
  out.push(...describeResourceExtra(state, id, c, o.extra));
  // Rework 6b: parliament deal and the reform proposal.
  const deal = state.countries[id].pol?.parties?.deal;
  if (o.extra?.deal && deal) {
    if (o.extra.deal === 'drop') out.push({ text: `${deal.what.charAt(0).toUpperCase()}${deal.what.slice(1)}: stays blocked`, tone: 0 });
    else {
      if (o.extra.deal === 'law' && deal.law) {
        const def = LAW_BY_ID[deal.law.id];
        const now = state.countries[id].pol?.laws?.[deal.law.id]?.level ?? 0;
        if (def) out.push({ text: `Law: ${def.name}: ${def.levels[now].name} → ${def.levels[deal.law.to].name} (phases in over ${def.phaseMonths} months)`, tone: 0 });
      }
      out.push({ text: `Parliament passes ${deal.what} (applied the next day)`, tone: 1 });
    }
  }
  if (o.extra?.protest) {
    const pd = state.countries[id].pol?.gov?.protestDeal;
    const PD = DEPTH.protestDeal;
    if (pd) {
      const fn = GROUP_RULES[pd.faction].name;
      if (o.extra.protest === 'full') {
        if (pd.law) {
          const def = LAW_BY_ID[pd.law.id];
          const now = state.countries[id].pol?.laws?.[pd.law.id]?.level ?? 0;
          if (def) out.push({ text: `Law: ${def.name}: ${def.levels[now].name} → ${def.levels[pd.law.to].name} (phases in over ${def.phaseMonths} months)`, tone: 0 });
        }
        out.push({ text: `${fn} loyalty +${PD.fullLoyalty} (fades over ${DEPTH.loyalty.fadeMonths} months)`, tone: 1 });
        out.push({ text: `No new mass protests for ${DEPTH.revolution.cooldownMonths} months`, tone: 1 });
      } else if (o.extra.protest === 'small') {
        out.push({ text: `${fn} loyalty +${PD.smallLoyalty} (fades over ${DEPTH.loyalty.fadeMonths} months)`, tone: 1 });
        out.push({ text: `No new mass protests for ${PD.smallCooldownMonths} months`, tone: 1 });
      } else {
        out.push({ text: `${fn} loyalty ${PD.walkLoyalty} (fades over ${DEPTH.loyalty.fadeMonths} months)`, tone: -1 });
        out.push({ text: 'Protests can return after 3 more months of stability under 20', tone: -1 });
      }
    }
  }
  if (o.extra?.reformTarget) out.push({ text: `Starts the reform order (stability ≥ ${DEPTH.reform.minStability}, factions and two thirds of parliament are checked)`, tone: 0 });
  if (o.extra?.demand) {
    const dm = o.extra.demand;
    const d = DEMAND_BY_ID[dm.id];
    const lawText = d && dm.action === 'meet' ? demandLawText(state, id, d) : null;
    if (lawText) out.push({ text: `Law: ${lawText}`, tone: 0 });
    const v = dm.action === 'meet' ? DEPTH.loyalty.met : DEPTH.loyalty.refused;
    out.push({ text: `${GROUP_RULES[dm.faction].name} loyalty ${num(v, 0)} (fades over ${DEPTH.loyalty.fadeMonths} months)`, tone: v > 0 ? 1 : -1 });
  }
  if (c.country && o.extra?.relation) {
    const name = state.countries[c.country]?.econ?.name ?? c.country;
    out.push({ text: `Relations with ${name} ${num(o.extra.relation, 0)}`, tone: tone(o.extra.relation) });
  }
  if (out.length === 0) out.push({ text: 'No change', tone: 0 });
  return out;
}

export { DESK_CARD_BY_ID };

/** Rework 5d: numbers for the resource extras (site reserve, new level, survey office, output cut, import help). */
function describeResourceExtra(state: GameState, id: string, c: Partial<Pick<DeskCard, 'province' | 'site' | 'building'>>, x: DeskExtra | undefined): EffectLine[] {
  if (!x) return [];
  const out: EffectLine[] = [];
  const si = c.site !== undefined ? SITE_INDEX.get(c.site) : undefined;
  const s = si !== undefined ? state.resources?.sites?.[si] : undefined;
  const yrs = (v: number | null) => (v === null ? '—' : `${Math.round(v)} years`);
  if (s && si !== undefined) {
    const def = SITES[si];
    const r = RES_INDEX[def.resource];
    if (x.siteReserve && s.reserve != null && s.startReserve) {
      const add = x.siteReserve * s.startReserve;
      const out1 = siteOutput(state, si) * perYear(r);
      const after = out1 > 0 ? (s.reserve + add) / out1 : null;
      out.push({ text: `${def.name}: reserve +${Math.round(x.siteReserve * 100)}% of its start (years left ${yrs(yearsLeft(state, si))} → ${yrs(after)})`, tone: 1 });
    }
    if (x.siteCut) {
      const v = siteOutput(state, si) * x.siteCut * RESOURCES[r].valuePerUnitBn * 1e9;
      out.push({ text: `${def.name}: output −${Math.round(x.siteCut * 100)}% (about −${usd(v)} a year of ${RESOURCES[r].name.toLowerCase()}), lasting`, tone: -1 });
    }
    if (x.startSite) {
      const pv = previewSite(state, id, si);
      const why = canBuildSite(state, id, si);
      if (pv && !why) {
        out.push({ text: `Starts ${pv.building.toLowerCase()} level ${pv.toLevel}: costs ${usd(pv.cost)} over ${pv.buildMonths} months (Technology and industry line)`, tone: -1 });
        out.push({ text: `When open: +${usd(pv.valuePerYear)} a year of output, +${usd(pv.revenuePerYear)} a year state revenue, about ${yrs(pv.yearsLeftAfter)} of reserve`, tone: 1 });
      } else out.push({ text: `Cannot start now: ${why ?? 'unknown'}`, tone: 0 });
    }
  }
  if (x.startSurvey && c.province != null) {
    const why = canStartProject(state, id, 'survey_office', c.province);
    out.push(why ? { text: `Cannot start a survey office here now: ${why}`, tone: 0 } : { text: `Starts a survey office: costs ${usd(projectCost(state, id, 'survey_office', c.province))} over 12 months, then looks for hidden sites here and next door`, tone: -1 });
  }
  if (x.chainHelp && c.building && CHAIN_BY_BUILDING[c.building]) {
    const def = CHAIN_BY_BUILDING[c.building];
    const now = chainPlant(state, id, c.building);
    const cr = state.resources?.countries[id];
    let after = now;
    if (cr) {
      const help = { ...(cr.chain?.help ?? {}) };
      const old = cr.chain?.help;
      if (cr.chain) cr.chain.help = { ...help, [c.building]: state.day + 1 };
      after = feedChain(state, id, def, chainLevels(state, id, c.building));
      if (cr.chain) cr.chain.help = old;
    }
    out.push({ text: `For ${CHAIN_RULES.helpDays} days: input found ${Math.round((now?.fed ?? 0) * 100)}% → ${Math.round((after?.fed ?? 0) * 100)}%, value added ${usd(now?.added ?? 0)} → ${usd(after?.added ?? 0)} a year (input costs +${Math.round(CHAIN_RULES.helpExtra * 100)}%)`, tone: 1 });
  }
  return out;
}
