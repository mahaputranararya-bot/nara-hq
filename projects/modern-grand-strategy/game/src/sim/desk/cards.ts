// The Desk (design v0.3 §1.3): decision cards for the player, 2-4 a month. Each card is data: a
// trigger (the same Condition as events), an optional `pick` that finds the province or country it is
// about (no pick result = the card cannot appear), and 2-3 options with effects in the event format.
// Numbers are first-pass game values to balance in play-testing, not real-world facts.

import type { GameState } from '../state';
import type { Condition, EventEffects } from '../politics/data';
import { relationValue } from '../diplomacy/relations';
import { dayToDate } from '../calendar';
import { monthIndex } from '../economy/month';
import { BUILDING_RULES, INFRA_KINDS, PROJECT_BY_ID, type InfraKind } from '../defs';
import { buildingLabel } from '../economy/projects';

export type DeskSource = 'ministry' | 'faction' | 'regional' | 'diplomacy' | 'trade' | 'war' | 'parliament' | 'building';

export const SOURCE_NAMES: Record<DeskSource, string> = {
  ministry: 'Ministry request',
  faction: 'Group demand',
  regional: 'Regional request',
  diplomacy: 'Diplomacy',
  trade: 'Trade',
  war: 'War and security',
  parliament: 'Politics',
  building: 'Building milestone',
};

/** Extra effects the event format does not have. */
export interface DeskExtra {
  /** Change in relations with the card's subject country (fading part). */
  relation?: number;
  /** Permanent infrastructure points in the card's province (like a small finished project). */
  provinceInfra?: number;
  /** Rework 3c: condition points (0-1) given back to one infrastructure kind in the card's province. */
  repair?: { kind: InfraKind; pts: number };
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
    id: 'desk_union_wage',
    source: 'faction',
    title: 'Unions want a minimum-wage rise',
    text: 'Workers’ unions say prices have risen faster than pay. They want a 6% minimum-wage rise and threaten strikes.',
    trigger: { groups: { workers: { below: 60 } } },
    weight: 1.2,
    cooldownMonths: 8,
    deadlineDays: 45,
    options: [
      { id: 'full', text: 'Raise it 6%', effects: { mood: { workers: 6, business: -4 }, inflation: 0.3, unemployment: 0.1 } },
      { id: 'half', text: 'Raise it 3%', effects: { mood: { workers: 2, business: -1 }, inflation: 0.1 } },
      { id: 'no', text: 'Not this year', effects: { mood: { workers: -5 }, stability: -1 }, default: true },
    ],
  },
  {
    id: 'desk_farmers_fertiliser',
    source: 'faction',
    title: 'Farmers ask for cheaper fertiliser',
    text: 'Farm groups say fertiliser prices are eating their income before the planting season.',
    trigger: { groups: { farmers: { below: 65 } } },
    weight: 1,
    cooldownMonths: 6,
    deadlineDays: 30,
    options: [
      { id: 'subsidy', text: 'Raise farm support 10%', effects: { lines: { agr_farm: 10 }, mood: { farmers: 2 }, indicators: { food_security: 1 } } },
      { id: 'loans', text: 'Cheap loans this season', effects: { costPctGdp: 0.01, mood: { farmers: 2 } }, fadeMonths: 6 },
      { id: 'no', text: 'Prices are the market’s business', effects: { mood: { farmers: -5, business: 1 } }, default: true },
    ],
  },
  {
    id: 'desk_youth_jobs',
    source: 'faction',
    title: 'Young people cannot find jobs',
    text: 'Student groups protest that graduates wait more than a year for a first job.',
    trigger: { groups: { youth: { below: 60 } } },
    weight: 1,
    cooldownMonths: 7,
    deadlineDays: 45,
    options: [
      { id: 'training', text: 'Raise vocational training 15%', effects: { lines: { edu_vocational: 15 }, mood: { youth: 2 }, unemployment: -0.1 } },
      { id: 'interns', text: 'Pay firms to take interns', effects: { costPctGdp: 0.015, mood: { youth: 2, business: 2 } }, fadeMonths: 9 },
      { id: 'no', text: 'The economy will create jobs', effects: { mood: { youth: -4 } }, default: true },
    ],
  },
  {
    id: 'desk_business_tax',
    source: 'faction',
    title: 'Business wants a tax cut',
    text: 'The chamber of commerce says firms are moving to cheaper neighbours. It asks for a 1-point cut in corporate tax.',
    trigger: { groups: { business: { below: 60 } } },
    weight: 0.9,
    cooldownMonths: 9,
    deadlineDays: 45,
    options: [
      { id: 'cut', text: 'Cut corporate tax 1 point', effects: { taxes: { corporate: -1 }, mood: { business: 3, workers: -1 } } },
      { id: 'permits', text: 'Faster permits instead', effects: { lines: { adm_civil: 5 }, mood: { business: 2 } } },
      { id: 'no', text: 'No tax cut', effects: { mood: { business: -4 } }, default: true },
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
    id: 'desk_officer_pay',
    source: 'faction',
    title: 'Officers want better pay',
    text: 'Senior officers complain that soldiers\u2019 pay has fallen behind prices. Some grumbling reaches the press.',
    trigger: { groups: { military: { below: 60 } } },
    weight: 0.8,
    cooldownMonths: 8,
    deadlineDays: 45,
    options: [
      { id: 'raise', text: 'Raise army pay (army budget +5%)', effects: { lines: { def_army: 5 }, mood: { military: 2 }, indicators: { military_readiness: 1 } } },
      { id: 'bonus', text: 'A one-off bonus', effects: { costPctGdp: 0.01, mood: { military: 2 } }, fadeMonths: 6 },
      { id: 'no', text: 'No rise this year', effects: { mood: { military: -4 }, stability: -1 }, default: true },
    ],
  },
  {
    id: 'desk_pensions',
    source: 'faction',
    title: 'Pensioners want a rise',
    text: 'Retirees\u2019 groups say pensions have not kept up with food prices.',
    trigger: { groups: { retirees: { below: 60 } } },
    weight: 0.8,
    cooldownMonths: 9,
    deadlineDays: 45,
    options: [
      { id: 'raise', text: 'Raise pensions 3%', effects: { lines: { soc_pensions: 3 }, mood: { retirees: 2, youth: -1 } } },
      { id: 'bonus', text: 'A one-off holiday bonus', effects: { costPctGdp: 0.01, mood: { retirees: 2 } }, fadeMonths: 6 },
      { id: 'no', text: 'Not this year', effects: { mood: { retirees: -4 } }, default: true },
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
];

export const DESK_CARD_BY_ID: Record<string, DeskCardDef> = Object.fromEntries(DESK_CARDS.map((c) => [c.id, c]));
