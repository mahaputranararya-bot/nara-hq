// The Desk (design v0.3 §1.3): decision cards for the player, 2-4 a month. Each card is data: a
// trigger (the same Condition as events), an optional `pick` that finds the province or country it is
// about (no pick result = the card cannot appear), and 2-3 options with effects in the event format.
// Numbers are first-pass game values to balance in play-testing, not real-world facts.

import type { GameState } from '../state';
import type { Condition, EventEffects } from '../politics/data';
import { relationValue } from '../diplomacy/relations';
import { dayToDate } from '../calendar';
import { monthIndex } from '../economy/month';
import { BUILDING_RULES, GROUP_IDS, GROUP_RULES, INFRA_KINDS, PROJECT_BY_ID, type GroupId, type InfraKind } from '../defs';
import { buildingLabel } from '../economy/projects';
import { SITES, SITE_BUILDING, yearsLeft } from '../resources/sites';
import { CHAIN_BY_BUILDING, CHAIN_RULES } from '../resources/chains';
import { RES_INDEX, RESOURCES } from '../resources/data';
import { DEPTH, GOV_TYPE, markCarded, openDemand, previewReform } from '../politics/depth';
import { coalitionSeats, partyName, PARTY_RULES, rulingParty } from '../politics/parties';
import { LAW_BY_ID } from '../politics/data';

export type DeskSource = 'ministry' | 'faction' | 'regional' | 'diplomacy' | 'trade' | 'war' | 'parliament' | 'building' | 'resources';

export const SOURCE_NAMES: Record<DeskSource, string> = {
  ministry: 'Ministry request',
  faction: 'Group demand',
  regional: 'Regional request',
  diplomacy: 'Diplomacy',
  trade: 'Trade',
  war: 'War and security',
  parliament: 'Politics',
  building: 'Building milestone',
  resources: 'Resources',
};

/** Extra effects the event format does not have. */
export interface DeskExtra {
  /** Change in relations with the card's subject country (fading part). */
  relation?: number;
  /** Permanent infrastructure points in the card's province (like a small finished project). */
  provinceInfra?: number;
  /** Rework 3c: condition points (0-1) given back to one infrastructure kind in the card's province. */
  repair?: { kind: InfraKind; pts: number };
  /** Rework 5d (card's site): add this share of the start reserve (exploration around the field). */
  siteReserve?: number;
  /** Rework 5d: start the next level on the card's site (if allowed). */
  startSite?: boolean;
  /** Rework 5d: start a survey office in the card's province (if allowed). */
  startSurvey?: boolean;
  /** Rework 5d: lower the card's site output by this share (stricter rules). */
  siteCut?: number;
  /** Rework 5d: imports for the card's processing building count as available for a year (+25% price). */
  chainHelp?: boolean;
  /** Rework 6a: this option answers a faction demand (loyalty +10 met / -12 refused; the law step if any). */
  demand?: { faction: GroupId; id: string; action: 'meet' | 'refuse' };
  /** Rework 6b: answer to a parliament deal (pass the blocked change with a programme or a law step, or drop it). */
  deal?: 'programme' | 'law' | 'drop';
  /** Rework 6b: start a reform toward this type (an order: the usual checks apply). */
  reformTarget?: string;
  /** Rework 6d: answer to the protest leaders' terms (road 3 "negotiate"). */
  protest?: 'full' | 'small' | 'walk';
}

export interface DeskOptionDef {
  id: string;
  text: string;
  effects: EventEffects;
  extra?: DeskExtra;
  /** How long the approval/stability changes take to fade (months, default 12). */
  fadeMonths?: number;
  /** Taken when the deadline passes (exactly one per card). */
  default?: boolean;
}

export interface DeskPick {
  province?: number;
  country?: string;
  /** Words for {project} in the text. */
  label?: string;
  /** Rework 5d: the resource site the card is about (data/sites.json id). */
  site?: string;
  /** Rework 5d: the processing building the card is about. */
  building?: string;
}

export interface DeskCardDef {
  id: string;
  source: DeskSource;
  title: string;
  /** {province}, {country} and {project} are filled in. */
  text: string;
  trigger: Condition;
  /** Finds what the card is about; null = the card cannot appear now. */
  pick?: (state: GameState, id: string) => DeskPick | null;
  /** Relative chance among the cards that can appear. */
  weight: number;
  cooldownMonths: number;
  deadlineDays: number;
  /** Urgent cards slow the game down at speeds 3-5 (auto-slow). */
  urgent?: boolean;
  options: DeskOptionDef[];
  /** Rework 6a: title, text and options built when the card is drawn (faction demands). */
  dynamic?: (state: GameState, id: string) => { title: string; text: string; options: DeskOptionDef[] } | null;
  /** Called when the card is drawn. */
  onDraw?: (state: GameState, id: string) => void;
}

const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

/** Rework 6d: whether the reform checks pass right now (reform offer card). */
function checkWords(state: GameState, id: string, target: string): string {
  const pv = previewReform(state, id, target);
  if (!pv) return '';
  return pv.allowed ? 'Right now every check passes.' : `Right now it would be blocked: ${pv.reasons[0]}.`;
}

// ---------------------------------------------------------------- pickers

function provinces(state: GameState, id: string) {
  const econ = state.countries[id].econ!;
  return econ.provinces.filter((i) => state.provinces[i].econ && state.provinces[i].controller === id);
}

/** A populous province with weak roads (infrastructure below 7 of 10): the governor's request. Rotates by month. */
function weakRoads(state: GameState, id: string): DeskPick | null {
  const list = provinces(state, id)
    .filter((i) => state.provinces[i].econ!.infra < 7)
    .sort((a, b) => state.provinces[b].econ!.pop * (7 - state.provinces[b].econ!.infra) - state.provinces[a].econ!.pop * (7 - state.provinces[a].econ!.infra))
    .slice(0, 6);
  if (list.length === 0) return null;
  return { province: list[Math.floor(state.day / 30) % list.length] };
}

/** One of the 8 most populous provinces, rotating by month (so requests come from different places). */
function someProvince(state: GameState, id: string): DeskPick | null {
  const list = provinces(state, id)
    .sort((a, b) => state.provinces[b].econ!.pop - state.provinces[a].econ!.pop)
    .slice(0, 8);
  if (list.length === 0) return null;
  return { province: list[(Math.floor(state.day / 30) * 3) % list.length] };
}

function coastalSome(state: GameState, id: string): DeskPick | null {
  const list = provinces(state, id).filter((i) => state.provinces[i].econ!.coastal).sort((a, b) => state.provinces[b].econ!.gdp - state.provinces[a].econ!.gdp).slice(0, 6);
  if (list.length === 0) return null;
  return { province: list[Math.floor(state.day / 30) % list.length] };
}

/** A friendly big economy whose leader could visit. */
function visitor(state: GameState, id: string): DeskPick | null {
  if (!state.military) return null;
  const friends = bigPartners(state, id, 20).filter((c) => relationValue(state, id, c) >= 0);
  if (friends.length === 0) return null;
  return { country: friends[(Math.floor(state.day / 30) * 7) % friends.length] };
}

function coastalProvince(state: GameState, id: string): DeskPick | null {
  let best = -1;
  for (const i of provinces(state, id)) {
    const p = state.provinces[i].econ!;
    if (p.coastal && (best < 0 || p.gdp > state.provinces[best].econ!.gdp)) best = i;
  }
  return best < 0 ? null : { province: best };
}

/** Big economies (by GDP) other than us and not at war with us. */
function bigPartners(state: GameState, id: string, n = 15): string[] {
  const enemies = new Set<string>();
  for (const w of state.wars) if (w.participants.some((p) => p.country === id)) for (const p of w.participants) enemies.add(p.country);
  return Object.values(state.countries)
    .filter((c) => c.id !== id && c.econ && !enemies.has(c.id))
    .sort((a, b) => b.econ!.gdp - a.econ!.gdp)
    .slice(0, n)
    .map((c) => c.id);
}

/** A friendly big economy wants to invest in one of our ports. */
function friendlyInvestor(state: GameState, id: string): DeskPick | null {
  if (!state.military) return null;
  const port = coastalProvince(state, id);
  if (!port) return null;
  const friends = bigPartners(state, id).filter((c) => relationValue(state, id, c) >= 10);
  if (friends.length === 0) return null;
  const c = friends[state.day % friends.length];
  return { country: c, province: port.province };
}

/** A big economy we get on badly with complains about our trade rules. */
function unhappyPartner(state: GameState, id: string): DeskPick | null {
  if (!state.military) return null;
  const cold = bigPartners(state, id, 25).filter((c) => relationValue(state, id, c) < 15);
  if (cold.length === 0) return null;
  return { country: cold[state.day % cold.length] };
}

/** A building level that opened in the last 40 days (top levels have their own card). */
function newProject(state: GameState, id: string): DeskPick | null {
  const p = state.projects.find((x) => x.country === id && x.openedDay !== null && state.day - x.openedDay <= 40 && !isTopLevel(x.type, x.level));
  if (!p) return null;
  return { province: p.province, label: openedLabel(state, p.type, p.level, p.province) };
}

function isTopLevel(type: string, level: number): boolean {
  const max = PROJECT_BY_ID[type]?.maxLevel ?? 5;
  return max >= 3 && level >= max;
}

function openedLabel(state: GameState, type: string, level: number, province: number): string {
  const def = PROJECT_BY_ID[type];
  const name = state.provinces[province]?.econ?.name ?? '';
  return `The new ${def ? buildingLabel(def.name, def.maxLevel, level) : type.replace(/_/g, ' ')} in ${name}`;
}

/** A building that reached its top level (5) in the last 60 days. */
function topLevel(state: GameState, id: string): DeskPick | null {
  const p = state.projects.find((x) => x.country === id && x.openedDay !== null && state.day - x.openedDay <= 60 && isTopLevel(x.type, x.level));
  if (!p) return null;
  return { province: p.province, label: openedLabel(state, p.type, p.level, p.province) };
}

/** The province where one infrastructure kind is in the worst shape (condition below the warning line). */
function wornKind(kind: InfraKind) {
  return (state: GameState, id: string): DeskPick | null => {
    let best = -1;
    let worst: number = BUILDING_RULES.maintenance.warnBelow;
    for (const i of provinces(state, id)) {
      const pe = state.provinces[i].econ!;
      const c = pe.cond?.[kind] ?? 1;
      if (c < worst) {
        worst = c;
        best = i;
      }
    }
    if (best < 0) return null;
    return { province: best, label: `${Math.round(worst * 100)}%` };
  };
}

const KIND_GROUP: Record<InfraKind, 'workers' | 'business' | 'farmers' | 'retirees' | 'youth'> = { transport: 'farmers', power: 'business', water: 'farmers', digital: 'youth', social: 'retirees' };

/** Rework 3c (design v0.3 §2.4): "Rail condition 58%: fund repairs?", one card per kind. */
function repairCard(kind: InfraKind): DeskCardDef {
  const name = BUILDING_RULES.kindNames[kind];
  const lines = Object.fromEntries((BUILDING_RULES.maintenance.lines[kind] as string[]).map((l) => [l, 8]));
  const g = KIND_GROUP[kind];
  return {
    id: `desk_repair_${kind}`,
    source: 'building',
    title: `${name} in {province} is wearing out`,
    text: `The ministry reports that ${name.toLowerCase()} in {province} is down to {project} condition because maintenance money is short. Below 60% it loses part of its effect, and it keeps falling while maintenance is underfunded.`,
    trigger: {},
    pick: wornKind(kind),
    weight: 1.2,
    cooldownMonths: 4,
    deadlineDays: 30,
    options: [
      { id: 'lines', text: `Raise the ${name.toLowerCase()} maintenance budgets 8%`, effects: { lines, mood: { [g]: 1 } }, extra: { repair: { kind, pts: 0.1 } } },
      { id: 'patch', text: 'Emergency repairs here only', effects: { costPctGdp: 0.01 }, extra: { repair: { kind, pts: 0.25 } } },
      { id: 'wear', text: 'Let it wear for now', effects: { mood: { [g]: -2 }, province: { gdpPct: -0.3 } }, default: true },
    ],
  };
}

/** Months to the next election (democracies with a known schedule). */
export function monthsToElection(state: GameState, id: string): number | null {
  const pol = state.countries[id].pol;
  const e = pol?.election;
  if (!pol?.democracy || !e) return null;
  const d = dayToDate(state.day);
  return e.next - monthIndex(d.year, d.month);
}

function electionSoon(state: GameState, id: string): DeskPick | null {
  const m = monthsToElection(state, id);
  return m !== null && m >= 1 && m <= 6 ? {} : null;
}

function hasFuelSubsidy(state: GameState, id: string): DeskPick | null {
  const l = state.countries[id].econ!.lines.en_fuel_subsidy;
  return l && l.setting > 0.05 ? {} : null;
}

// ---------------------------------------------------------------- rework 5d: resource cards

/** Player's discovered sites (index) that pass `ok` and have not had this card yet. */
function playerSites(state: GameState, id: string, card: string, ok: (i: number) => boolean): number[] {
  const sites = state.resources?.sites;
  if (!sites) return [];
  const out: number[] = [];
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];
    if (!s.discovered || s.deskCards?.includes(card)) continue;
    const p = state.provinces[SITES[i].province];
    if (p?.owner !== id || p.controller !== id) continue;
    if (ok(i)) out.push(i);
  }
  return out;
}

const siteLabel = (i: number) => `${SITES[i].name} (${RESOURCES[RES_INDEX[SITES[i].resource]].name.toLowerCase()})`;

/** A site of ours with under 10 years left (the one closest to running out). */
function siteRunningDry(state: GameState, id: string): DeskPick | null {
  const list = playerSites(state, id, 'desk_site_dry', (i) => {
    const s = state.resources!.sites![i];
    if (s.level <= 0 || s.reserve == null) return false;
    const y = yearsLeft(state, i);
    return y !== null && y < 10;
  }).sort((a, b) => (yearsLeft(state, a) ?? 99) - (yearsLeft(state, b) ?? 99));
  if (!list.length) return null;
  const i = list[0];
  return { province: SITES[i].province, site: SITES[i].id, label: `${siteLabel(i)}|${Math.max(1, Math.round(yearsLeft(state, i) ?? 0))}` };
}

/** A survey of ours found a site in the last 90 days that is not built yet. */
function surveyFound(state: GameState, id: string): DeskPick | null {
  const list = playerSites(state, id, 'desk_survey_found', (i) => {
    const s = state.resources!.sites![i];
    return s.level === 0 && s.foundDay !== undefined && state.day - s.foundDay <= 90 && SITES[i].resource !== 'food';
  });
  if (!list.length) return null;
  const i = list[0];
  return { province: SITES[i].province, site: SITES[i].id, label: siteLabel(i) };
}

/** A site level of ours opened in the last 60 days (new mine or a bigger one): land and pollution complaint. */
function newMine(state: GameState, id: string): DeskPick | null {
  const p = state.projects.find((x) => x.country === id && x.site && x.openedDay !== null && state.day - x.openedDay <= 60 && !(state.resources?.sites?.[SITE_INDEX_OF(x.site)]?.deskCards ?? []).includes('desk_mine_protest'));
  if (!p?.site) return null;
  const i = SITE_INDEX_OF(p.site);
  if (i < 0) return null;
  return { province: SITES[i].province, site: p.site, label: `${SITES[i].name} (${SITE_BUILDING[SITES[i].resource].toLowerCase()})` };
}
function SITE_INDEX_OF(site: string): number {
  return SITES.findIndex((s) => s.id === site);
}

/** One of our processing plants with less than half its input (idle). */
function idlePlant(state: GameState, id: string): DeskPick | null {
  const plants = state.resources?.countries[id]?.chain?.plants ?? [];
  const p = plants.find((x) => x.levels > 0 && x.fed < CHAIN_RULES.idleBelow);
  if (!p) return null;
  let prov = -1;
  let lvl = 0;
  for (const i of provinces(state, id)) {
    const L = state.provinces[i].econ!.buildings?.[p.building] ?? 0;
    if (L > lvl) ((lvl = L), (prov = i));
  }
  if (prov < 0) return null;
  return { province: prov, building: p.building, label: `${PROJECT_BY_ID[p.building]?.name ?? p.building}|${Math.round(p.fed * 100)}|${RESOURCES[RES_INDEX[CHAIN_BY_BUILDING[p.building].input]].name.toLowerCase()}` };
}

// ---------------------------------------------------------------- the cards

export const DESK_CARDS: DeskCardDef[] = [
  {
    id: 'desk_hospital_wards',
    source: 'ministry',
    title: 'Hospitals are full',
    text: 'Health ministry: hospitals in {province} are running at about 110% of their beds. The minister asks for money for more wards.',
    trigger: {},
    pick: someProvince,
    weight: 1,
    cooldownMonths: 6,
    deadlineDays: 30,
    options: [
      { id: 'fund', text: 'Raise the hospitals budget 8%', effects: { lines: { health_hospitals: 8 }, mood: { retirees: 2, workers: 1 }, indicators: { health: 1 } } },
      { id: 'grant', text: 'One emergency grant', effects: { costPctGdp: 0.02, mood: { retirees: 2 } }, fadeMonths: 6 },
      { id: 'cope', text: 'They must cope', effects: { mood: { retirees: -3, workers: -2 }, stability: -1 }, default: true },
    ],
  },
  {
    id: 'desk_teachers',
    source: 'ministry',
    title: 'Teacher shortage',
    text: 'Education ministry: schools in {province} are short of teachers; some classes have more than 45 pupils.',
    trigger: {},
    pick: someProvince,
    weight: 0.8,
    cooldownMonths: 6,
    deadlineDays: 45,
    options: [
      { id: 'hire', text: 'Raise the schools budget 6%', effects: { lines: { edu_schools: 6 }, mood: { youth: 1 }, indicators: { education: 1 } } },
      { id: 'contract', text: 'Hire contract teachers for a year', effects: { costPctGdp: 0.01, mood: { youth: 1 } }, fadeMonths: 6 },
      { id: 'wait', text: 'Not this year', effects: { mood: { youth: -2 } }, default: true },
    ],
  },
  {
    id: 'desk_anticorruption',
    source: 'ministry',
    title: 'Investigators want more staff',
    text: 'The anti-corruption agency has 300 open cases and asks for more investigators. Some officials quietly oppose it.',
    trigger: { indicators: { clean_government: { below: 70 } } },
    weight: 0.7,
    cooldownMonths: 9,
    deadlineDays: 45,
    options: [
      { id: 'fund', text: 'Double its budget', effects: { lines: { jus_anticorruption: 100 }, indicators: { clean_government: 2 }, mood: { business: -1, youth: 1 }, stability: 1 } },
      { id: 'some', text: 'A 25% rise', effects: { lines: { jus_anticorruption: 25 }, indicators: { clean_government: 1 } } },
      { id: 'no', text: 'Keep things as they are', effects: { mood: { youth: -2 } }, default: true },
    ],
  },
  {
    id: 'desk_deficit',
    source: 'ministry',
    title: 'The deficit is over target',
    text: 'Finance ministry: the budget deficit is above 3% of GDP. Lenders are watching. The minister offers two fixes.',
    trigger: { deficitPct: { above: 3 } },
    weight: 1.5,
    cooldownMonths: 6,
    deadlineDays: 30,
    urgent: true,
    options: [
      { id: 'cut', text: 'Cut road and rail spending 10%', effects: { lines: { inf_roads: -10, inf_rail: -10 }, mood: { business: 2, workers: -1 } } },
      { id: 'vat', text: 'Raise VAT 0.5 points', effects: { taxes: { vat: 0.5 }, mood: { workers: -3, business: -1 }, inflation: 0.1 } },
      { id: 'accept', text: 'Accept the deficit for now', effects: { mood: { business: -3 }, stability: -1 }, default: true },
    ],
  },
  {
    id: 'desk_fuel_bill',
    source: 'ministry',
    title: 'The fuel subsidy bill is rising',
    text: 'Energy ministry: keeping pump prices fixed costs more every month. Should prices rise?',
    trigger: { oil: { above: 70 } },
    pick: hasFuelSubsidy,
    weight: 0.8,
    cooldownMonths: 6,
    deadlineDays: 30,
    options: [
      { id: 'keep', text: 'Keep prices fixed (pay more)', effects: { costPctGdp: 0.1, mood: { workers: 1 } }, fadeMonths: 6 },
      { id: 'raise', text: 'Cut the subsidy 15%', effects: { lines: { en_fuel_subsidy: -15 }, inflation: 0.3, mood: { workers: -4, farmers: -3 }, stability: -2 } },
      { id: 'later', text: 'Decide later (keep for now)', effects: { costPctGdp: 0.05 }, default: true },
    ],
  },
  {
    id: 'desk_governor_roads',
    source: 'regional',
    title: 'A governor asks for roads',
    text: 'The governor of {province} says bad roads keep farm produce from reaching markets, and asks for a national road upgrade.',
    trigger: {},
    pick: weakRoads,
    weight: 1.2,
    cooldownMonths: 3,
    deadlineDays: 45,
    options: [
      { id: 'fund', text: 'Fund the upgrade', effects: { costPctGdp: 0.03, mood: { farmers: 2 } }, extra: { provinceInfra: 0.3 } },
      { id: 'small', text: 'Fix the worst stretches only', effects: { costPctGdp: 0.01 }, extra: { provinceInfra: 0.1 } },
      { id: 'no', text: 'No money this year', effects: { mood: { farmers: -2 } }, default: true },
    ],
  },
  {
    id: 'desk_warning_sensors',
    source: 'ministry',
    title: 'Early-warning sensors',
    text: 'The weather agency says many coastal tsunami and flood sensors around {province} are broken and asks for repairs.',
    trigger: { coastal: true },
    pick: coastalProvince,
    weight: 0.5,
    cooldownMonths: 12,
    deadlineDays: 60,
    options: [
      { id: 'repair', text: 'Repair and expand them', effects: { costPctGdp: 0.008, indicators: { public_order: 1 }, stability: 1 } },
      { id: 'no', text: 'Not now', effects: {}, default: true },
    ],
  },
  {
    id: 'desk_port_investment',
    source: 'diplomacy',
    title: 'A port investment offer',
    text: '{country} offers to pay for a new container terminal in {province}, if its companies run it for 25 years.',
    trigger: { coastal: true },
    pick: friendlyInvestor,
    weight: 0.6,
    cooldownMonths: 12,
    deadlineDays: 60,
    options: [
      { id: 'accept', text: 'Accept the 25-year deal', effects: { province: { gdpPct: 2 }, mood: { business: 3, military: -2 }, indicators: { clean_government: -1 } }, extra: { relation: 10, provinceInfra: 0.3 } },
      { id: 'smaller', text: 'Accept a 10-year deal (smaller terminal)', effects: { province: { gdpPct: 1 }, mood: { business: 1 } }, extra: { relation: 4, provinceInfra: 0.1 } },
      { id: 'decline', text: 'Decline politely', effects: { mood: { military: 1 } }, extra: { relation: -4 }, default: true },
    ],
  },
  {
    id: 'desk_trade_complaint',
    source: 'trade',
    title: 'A trade complaint',
    text: '{country} says our import rules shut out its farm goods and hints at retaliation against our exports.',
    trigger: {},
    pick: unhappyPartner,
    weight: 0.6,
    cooldownMonths: 6,
    deadlineDays: 45,
    options: [
      { id: 'ease', text: 'Ease the import rules', effects: { mood: { farmers: -3, business: 2 }, growth: 0.05 }, extra: { relation: 8 } },
      { id: 'talks', text: 'Offer talks, change nothing yet', effects: {}, extra: { relation: 2 } },
      { id: 'firm', text: 'Stand firm', effects: { mood: { farmers: 2 }, growth: -0.05 }, extra: { relation: -6 }, default: true },
    ],
  },
  {
    id: 'desk_war_munitions',
    source: 'war',
    title: 'Generals ask for munitions',
    text: 'The chief of staff reports that front-line units are short of shells and spare parts.',
    trigger: { atWar: true },
    weight: 2,
    cooldownMonths: 3,
    deadlineDays: 20,
    urgent: true,
    options: [
      { id: 'budget', text: 'Raise procurement 15%', effects: { lines: { def_procurement: 15 }, mood: { military: 2 }, indicators: { military_readiness: 1 } } },
      { id: 'emergency', text: 'Emergency purchase abroad', effects: { costPctGdp: 0.08, mood: { military: 2 }, indicators: { military_readiness: 2 } }, fadeMonths: 6 },
      { id: 'no', text: 'They must make do', effects: { mood: { military: -5 }, indicators: { military_readiness: -1 } }, default: true },
    ],
  },
  {
    id: 'desk_election_handout',
    source: 'parliament',
    title: 'Campaign team wants a handout',
    text: 'With the election close, your campaign team wants a one-off cash payment to poor households.',
    trigger: {},
    pick: electionSoon,
    weight: 1.5,
    cooldownMonths: 12,
    deadlineDays: 30,
    options: [
      { id: 'cash', text: 'Pay the handout', effects: { costPctGdp: 0.1, mood: { workers: 4, farmers: 3, retirees: 2, business: -2 }, inflation: 0.1 }, fadeMonths: 6 },
      { id: 'disciplined', text: 'Stay disciplined', effects: { mood: { business: 2 } }, default: true },
    ],
  },
  {
    id: 'desk_grand_opening',
    source: 'building',
    title: 'Ready to open',
    text: '{project} is finished. Your staff ask how to open it.',
    trigger: {},
    pick: newProject,
    weight: 1,
    cooldownMonths: 3,
    deadlineDays: 20,
    options: [
      { id: 'ceremony', text: 'A big ceremony with you there', effects: { costPctGdp: 0.002, mood: { workers: 2, farmers: 1 } }, fadeMonths: 4 },
      { id: 'quiet', text: 'A quiet opening', effects: {}, default: true },
    ],
  },
  {
    id: 'desk_top_level',
    source: 'building',
    title: 'Top level reached',
    text: '{project} has reached its top level (5), one of the best in the region. Your staff suggest how to use it.',
    trigger: {},
    pick: topLevel,
    weight: 1.5,
    cooldownMonths: 6,
    deadlineDays: 30,
    options: [
      { id: 'showcase', text: 'Showcase it to foreign investors', effects: { costPctGdp: 0.003, growth: 0.03, mood: { business: 2 } }, fadeMonths: 9 },
      { id: 'train', text: 'Train staff from poorer provinces there', effects: { costPctGdp: 0.004, indicators: { education: 1 }, mood: { youth: 1 } } },
      { id: 'quiet', text: 'Nothing special', effects: {}, default: true },
    ],
  },
  ...INFRA_KINDS.map(repairCard),
  {
    id: 'desk_flood_relief',
    source: 'regional',
    title: 'Floods in {province}',
    text: 'Heavy rain has flooded towns in {province}. Thousands of families are in shelters and the governor asks for help.',
    trigger: {},
    pick: someProvince,
    weight: 0.8,
    cooldownMonths: 5,
    deadlineDays: 15,
    urgent: true,
    options: [
      { id: 'full', text: 'Full national relief', effects: { costPctGdp: 0.02, mood: { farmers: 3, workers: 2 }, stability: 1 }, fadeMonths: 9 },
      { id: 'basic', text: 'Food and tents only', effects: { costPctGdp: 0.005, mood: { farmers: 1 } }, fadeMonths: 6 },
      { id: 'local', text: 'Leave it to the province', effects: { mood: { farmers: -4, workers: -2 }, stability: -2, province: { gdpPct: -1 } }, default: true },
    ],
  },
  {
    id: 'desk_rice_stocks',
    source: 'ministry',
    title: 'Food stocks are low',
    text: 'The food agency says rice stocks will run low before the next harvest. Prices in the markets are starting to climb.',
    trigger: {},
    weight: 0.7,
    cooldownMonths: 8,
    deadlineDays: 30,
    options: [
      { id: 'import', text: 'Import 1 million tonnes', effects: { costPctGdp: 0.015, indicators: { food_security: 1 }, mood: { farmers: -2, workers: 1 } } },
      { id: 'release', text: 'Release the reserve stock', effects: { inflation: -0.1, indicators: { food_security: -1 } } },
      { id: 'wait', text: 'Wait for the harvest', effects: { inflation: 0.2, mood: { workers: -2 } }, default: true },
    ],
  },
  {
    id: 'desk_police_pay',
    source: 'ministry',
    title: 'Police ask for more patrols',
    text: 'The national police say crime is rising in the cities of {province} and ask for money for more patrols.',
    trigger: {},
    pick: someProvince,
    weight: 0.6,
    cooldownMonths: 8,
    deadlineDays: 45,
    options: [
      { id: 'fund', text: 'Raise the police budget 5%', effects: { lines: { jus_police: 5 }, indicators: { public_order: 1 }, mood: { retirees: 1 } } },
      { id: 'no', text: 'Use what they have', effects: { mood: { retirees: -1 } }, default: true },
    ],
  },
  {
    id: 'desk_village_internet',
    source: 'ministry',
    title: 'Internet for remote villages',
    text: 'The communications ministry wants to bring mobile internet to 3,000 remote villages within two years.',
    trigger: {},
    weight: 0.6,
    cooldownMonths: 10,
    deadlineDays: 60,
    options: [
      { id: 'fund', text: 'Raise the digital budget 10%', effects: { lines: { inf_digital: 10 }, mood: { youth: 1 } } },
      { id: 'pilot', text: 'A pilot in 300 villages', effects: { costPctGdp: 0.004, mood: { youth: 1 } }, fadeMonths: 6 },
      { id: 'no', text: 'Not now', effects: {}, default: true },
    ],
  },
  {
    id: 'desk_dock_strike',
    source: 'trade',
    title: 'Dock workers strike',
    text: 'Port workers in {province} have stopped work over pay. Ships are queueing and exporters are losing money.',
    trigger: { coastal: true },
    pick: coastalSome,
    weight: 0.6,
    cooldownMonths: 8,
    deadlineDays: 20,
    urgent: true,
    options: [
      { id: 'meet', text: 'Push the port company to meet them', effects: { mood: { workers: 3, business: -2 }, costPctGdp: 0.003 } },
      { id: 'police', text: 'Send police to reopen the port', effects: { mood: { workers: -4, business: 2 }, stability: -1 } },
      { id: 'wait', text: 'Wait it out', effects: { growth: -0.05, mood: { business: -2 } }, default: true },
    ],
  },
  {
    id: 'desk_state_visit',
    source: 'diplomacy',
    title: 'A state visit',
    text: 'The leader of {country} would like to make a state visit next month, with business deals on the table.',
    trigger: {},
    pick: visitor,
    weight: 0.7,
    cooldownMonths: 4,
    deadlineDays: 30,
    options: [
      { id: 'host', text: 'Host a full state visit', effects: { costPctGdp: 0.001, mood: { business: 2 } }, extra: { relation: 8 } },
      { id: 'short', text: 'A short working visit', effects: {}, extra: { relation: 3 } },
      { id: 'decline', text: 'Our calendar is full', effects: {}, extra: { relation: -3 }, default: true },
    ],
  },
  {
    id: 'desk_research_grants',
    source: 'ministry',
    title: 'Universities ask for research money',
    text: 'University rectors say young researchers are leaving for jobs abroad and ask for a national grant scheme.',
    trigger: {},
    weight: 0.5,
    cooldownMonths: 10,
    deadlineDays: 60,
    options: [
      { id: 'fund', text: 'Raise the research budget 10%', effects: { lines: { sci_research: 10 }, mood: { youth: 1 }, indicators: { education: 1 } } },
      { id: 'no', text: 'Not now', effects: { mood: { youth: -1 } }, default: true },
    ],
  },
  // Rework 5d: resource cards (design v0.3 §3.4, §3.8). {project} is filled from the pick's label; "a|b|c"
  // labels are split into {project}, {n} and {input} by the Desk engine.
  {
    id: 'desk_site_dry',
    source: 'resources',
    title: '{project} is running dry',
    text: 'The mining ministry reports that {project} in {province} has about {n} years left at today\'s output. Below a fifth of its reserve, output slows down. Exploring around the field may add reserves; a survey office can look for new sites nearby.',
    trigger: {},
    pick: siteRunningDry,
    weight: 2,
    cooldownMonths: 4,
    deadlineDays: 45,
    options: [
      { id: 'explore', text: 'Fund exploration around the field', effects: { costPctGdp: 0.02, mood: { business: 1 } }, extra: { siteReserve: 0.15 } },
      { id: 'survey', text: 'Build a survey office in {province}', effects: {}, extra: { startSurvey: true } },
      { id: 'accept', text: 'Accept the decline', effects: { mood: { workers: -2 }, province: { gdpPct: -0.3 } }, default: true },
    ],
  },
  {
    id: 'desk_survey_found',
    source: 'resources',
    title: 'Survey found {project}',
    text: 'Geologists in {province} found {project}. Nothing is built there yet. Opening a mine or wells brings output, export money and royalties, but costs money now.',
    trigger: {},
    pick: surveyFound,
    weight: 3,
    cooldownMonths: 2,
    deadlineDays: 45,
    options: [
      { id: 'build', text: 'Open it now (level 1)', effects: { mood: { business: 1, workers: 1 } }, extra: { startSite: true } },
      { id: 'sell', text: 'Sell exploration rights to a foreign company', effects: { costPctGdp: -0.005, mood: { business: 1, workers: -1 } } },
      { id: 'later', text: 'Keep it for later', effects: {}, default: true },
    ],
  },
  {
    id: 'desk_mine_protest',
    source: 'resources',
    title: 'Protest at {project}',
    text: 'Farmers and young people near {project} in {province} protest: they say it takes their land and dirties the rivers. The company and local business say it brings jobs and money.',
    trigger: {},
    pick: newMine,
    weight: 2.5,
    cooldownMonths: 3,
    deadlineDays: 30,
    options: [
      { id: 'pay', text: 'Pay compensation and a clean-up fund', effects: { costPctGdp: 0.01, mood: { farmers: 2, youth: 2, business: -1 } } },
      { id: 'rules', text: 'Stricter rules: the site produces 10% less', effects: { mood: { farmers: 3, youth: 3, business: -3 } }, extra: { siteCut: 0.1 } },
      { id: 'company', text: 'Side with the company', effects: { mood: { business: 2, farmers: -4, youth: -3 }, stability: -1 }, default: true },
    ],
  },
  {
    id: 'desk_plant_idle',
    source: 'resources',
    title: '{project} is short of {input}',
    text: 'The {project} in {province} gets only {n}% of the {input} it needs: home output is too small and imports are blocked or scarce. An idle plant still costs upkeep and its workers wait at home.',
    trigger: {},
    pick: idlePlant,
    weight: 3,
    cooldownMonths: 4,
    deadlineDays: 30,
    urgent: false,
    options: [
      { id: 'middlemen', text: 'Buy {input} through middlemen for a year (+25% price)', effects: { costPctGdp: 0.005, mood: { workers: 1 } }, extra: { chainHelp: true } },
      { id: 'layoff', text: 'Send the workers home until supply returns', effects: { mood: { workers: -3, business: 1 }, unemployment: 0.05 } },
      { id: 'wait', text: 'Wait and hope supply returns', effects: { mood: { workers: -2, business: -1 } }, default: true },
    ],
  },
  // Rework 6a: faction demands (design v0.3 §4.5) replace the six fixed group-demand cards. One card per
  // open demand; the demand lasts 6 months whatever happens to the card.
  // Rework 6b: parliament deal (created at once when parliament blocks a change; never drawn at random).
  {
    id: 'desk_parliament_deal',
    source: 'parliament',
    title: 'Make a deal in parliament?',
    text: '',
    trigger: {},
    pick: (state, id) => (state.countries[id].pol?.parties?.deal ? {} : null),
    weight: 0,
    cooldownMonths: 0,
    deadlineDays: 30,
    options: [],
    dynamic: (state, id) => {
      const pol = state.countries[id].pol!;
      const ps = pol.parties;
      const d = ps?.deal;
      if (!ps || !d) return null;
      const party = ps.list.find((p) => p.id === d.party);
      if (!party) return null;
      const need = d.needed > 0.6 ? 'two thirds' : 'more than half';
      const short = Math.max(1, Math.ceil(d.needed * ps.seats + (d.needed > 0.6 ? 0 : 1) - d.support * ps.seats));
      const voters = GROUP_RULES[d.faction].name.toLowerCase();
      // Rework 6d: a two-thirds vote (constitution, reform) costs more than an ordinary law.
      const cost = d.needed > 0.6 ? PARTY_RULES.deal.costPctGdp * PARTY_RULES.deal.twoThirdsFactor : PARTY_RULES.deal.costPctGdp;
      const options: DeskOptionDef[] = [
        {
          id: 'programme',
          text: `Pay for a programme their voters want (${voters}): ${cost}% of GDP once`,
          effects: { costPctGdp: cost, mood: { [d.faction]: 2 } },
          extra: { deal: 'programme' },
        },
      ];
      if (d.law) {
        const def = LAW_BY_ID[d.law.id];
        const now = pol.laws?.[d.law.id]?.level ?? 0;
        options.push({ id: 'law', text: `Back their law in return: ${def.name} ${def.levels[now].name} → ${def.levels[d.law.to].name}`, effects: {}, extra: { deal: 'law' } });
      }
      options.push({ id: 'drop', text: 'No deal: the change stays blocked', effects: {}, extra: { deal: 'drop' }, default: true });
      return {
        title: `Parliament: deal with ${partyName(party)}?`,
        text: `Parliament blocked ${d.what}: ${Math.round(d.support * 100)}% of seats back it and ${need} are needed (about ${short} seats short). ${partyName(party)} has ${party.seats} of ${ps.seats} seats and would vote for it in return for something. If you say nothing in 30 days, the change stays blocked.`,
        options,
      };
    },
  },
  // Rework 6d (design §4.4 road 3): the protest leaders' terms after "negotiate" (created at once, never drawn at random).
  {
    id: 'desk_protest_deal',
    source: 'parliament',
    title: 'Protest leaders send their terms',
    text: '',
    trigger: {},
    pick: (state, id) => (state.countries[id].pol?.gov?.protestDeal ? {} : null),
    weight: 0,
    cooldownMonths: 0,
    deadlineDays: 20,
    urgent: true,
    options: [],
    dynamic: (state, id) => {
      const pol = state.countries[id].pol!;
      const pd = pol.gov?.protestDeal;
      if (!pd) return null;
      const PD = DEPTH.protestDeal;
      const fname = GROUP_RULES[pd.faction].name.toLowerCase();
      const def = pd.law ? LAW_BY_ID[pd.law.id] : null;
      const now = pd.law ? (pol.laws?.[pd.law.id]?.level ?? 0) : 0;
      const lawWords = def && pd.law ? `, and ${def.name}: ${def.levels[now].name} → ${def.levels[pd.law.to].name}` : '';
      return {
        title: 'Protest leaders send their terms',
        text: `The talks with the leaders of the ${fname} protests have produced their terms. Full terms end the protests for ${DEPTH.revolution.cooldownMonths / 12} years; a smaller package buys about a year; walking away lets the protests come back as soon as things stay bad.`,
        options: [
          { id: 'full', text: `Accept their full terms: a ${PD.fullCostPct}% of GDP programme${lawWords}`, effects: { costPctGdp: PD.fullCostPct, stability: PD.fullStability }, extra: { protest: 'full' } },
          { id: 'small', text: `Offer a smaller package (${PD.smallCostPct}% of GDP, no law change)`, effects: { costPctGdp: PD.smallCostPct, stability: PD.smallStability }, extra: { protest: 'small' } },
          { id: 'walk', text: 'Walk away from the talks', effects: {}, extra: { protest: 'walk' }, default: true },
        ],
      };
    },
    onDraw: (state, id) => {
      const pd = state.countries[id].pol?.gov?.protestDeal;
      if (pd) pd.carded = true;
    },
  },
  // Rework 6b (design §4.4 point 2): a party in power for 2 terms with a big majority proposes a reform.
  {
    id: 'desk_party_reform',
    source: 'parliament',
    title: 'Ruling party proposes a constitutional reform',
    text: '',
    trigger: {},
    pick: (state, id) => (state.countries[id].pol?.parties?.reformOffer ? {} : null),
    weight: 2,
    cooldownMonths: 12,
    deadlineDays: 45,
    options: [],
    dynamic: (state, id) => {
      const pol = state.countries[id].pol!;
      const ps = pol.parties;
      const t = ps?.reformOffer;
      const r = rulingParty(pol);
      if (!ps || !t || !r || !pol.gov) return null;
      const name = (x: string) => (GOV_TYPE[x]?.name ?? x).toLowerCase();
      return {
        title: `${partyName(r)} proposes a constitutional reform`,
        text: `Now in its ${ordinal(ps.terms + 1)} term in a row with ${coalitionSeats(ps)} of ${ps.seats} seats for its coalition, ${partyName(r)} wants to turn the ${name(pol.gov.type)} into a ${name(t)}. The usual checks apply: stability ${DEPTH.reform.minStability}+, factions with half of the power, two thirds of parliament. ${checkWords(state, id, t)}`,
        options: [
          { id: 'back', text: `Start the reform toward a ${name(t)}`, effects: {}, extra: { reformTarget: t } },
          { id: 'decline', text: 'Decline: the system stays as it is', effects: {}, default: true },
        ],
      };
    },
    onDraw: (state, id) => {
      const ps = state.countries[id].pol?.parties;
      if (ps) ps.reformOffer = null;
    },
  },
  ...GROUP_IDS.map((g): DeskCardDef => ({
    id: `desk_demand_${g}`,
    source: 'faction',
    title: `${GROUP_RULES[g].name} demand`,
    text: '',
    trigger: {},
    pick: (state, id) => (openDemand(state, id, g) ? {} : null),
    weight: 1.1,
    cooldownMonths: 0,
    deadlineDays: 45,
    options: [],
    dynamic: (state, id) => {
      const d = openDemand(state, id, g);
      if (!d) return null;
      const f = state.countries[id].pol!.gov!.factions[g];
      return {
        title: d.title,
        text: `${d.text} (${GROUP_RULES[g].name}: ${Math.round(f.power * 100)}% of power, loyalty ${Math.round(f.loyalty)}. The demand stands for 6 months.)`,
        options: [
          { id: 'meet', text: d.meetText, effects: d.meet, extra: { demand: { faction: g, id: d.id, action: 'meet' } } },
          { id: 'refuse', text: 'Refuse openly', effects: {}, extra: { demand: { faction: g, id: d.id, action: 'refuse' } } },
          { id: 'later', text: 'Not now (ignored if still unmet after 6 months)', effects: {}, default: true },
        ],
      };
    },
    onDraw: (state, id) => markCarded(state, id, g),
  })),
];

export const DESK_CARD_BY_ID: Record<string, DeskCardDef> = Object.fromEntries(DESK_CARDS.map((c) => [c.id, c]));
