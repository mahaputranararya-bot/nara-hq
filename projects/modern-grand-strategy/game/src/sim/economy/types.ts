// State shapes of the Stage 2 economy. Plain JSON-friendly data (saved with the game).
// Money is in 2024 US dollars. "Monthly" amounts are the month that was settled last.

import type { GroupId, IncomeGroup, IndicatorId, InfraKind, TaxId } from '../defs';
import type { WarKind } from '../input';
import type { Term } from '../util';
import type { PoliticsExtra } from '../politics/types';
import type { TechFx } from '../research';

export interface TaxState {
  /** Headline rate now, %. */
  rate: number;
  rate0: number;
  /** Tax base (share of GDP), calibrated at the start (§3.3.1). */
  k: number;
  /** Rate at the last monthly update (VAT price shock uses the change). */
  rateAtLastUpdate: number;
}

export interface RevenueBreakdown {
  income: number;
  corporate: number;
  vat: number;
  tariffs: number;
  social: number;
  resource: number;
  /** State companies and other. */
  other: number;
  total: number;
}

export interface LineState {
  id: string;
  ministry: string;
  kind: 'discretionary' | 'entitlement';
  /** Starting share of GDP, %. */
  share0: number;
  /** Discretionary: the slider (% GDP). Entitlement: the cost last month (% GDP, follows the world). */
  share: number;
  /** Discretionary: same as share. Entitlement: the policy setting (level 0.5–1.5, or fuel subsidy share 0–0.6). */
  setting: number;
  setting0: number;
  /** What people are used to (approval reference, §3.4.2). Follows the setting. */
  ref: number;
  /** Starting share came from income-group defaults, not a sourced figure. */
  estimated: boolean;
  /** Last month, US$: the line's money, paid to projects, borrowed beyond the line, left for general use. */
  money: number;
  projectPay: number;
  beyond: number;
  general: number;
}

export interface SpendingBreakdown {
  /** Σ line money. */
  lines: number;
  /** Projects beyond budget (borrowed), Σ over lines. */
  beyond: number;
  interest: number;
  /** One-off event costs this month (negative = one-off income), Stage 3. */
  events?: number;
  total: number;
  byMinistry: Record<string, number>;
}

export interface DebtStep {
  start: number;
  afterInflation: number;
  deficit: number;
  end: number;
}

export interface GrowthState {
  trend: number;
  cycle: number;
  demand: number;
  corp: number;
  services: number;
  stability: number;
  war: number;
  /** Laws in force vs the starting levels (Stage 3). */
  laws?: number;
  /** Trade deals and sanctions vs the start (Stage 5). */
  diplo?: number;
  /** Technologies gained in the game (Stage 6). */
  tech?: number;
  /** Naval blockade and bombing (Stage 6 navy and air). */
  navair?: number;
  /** Resources and trade: export earnings, processing at home, shortages (Stage 6 step 3). */
  res?: number;
  /** National growth before provinces and projects (annual %). */
  g: number;
  /** Real result from the province sum, annual %. */
  actual: number;
  /** Starting growth (real figure limited to −2.5…+7). */
  start: number;
  terms: Term[];
}

export interface InflationState {
  value: number;
  start: number;
  core: number;
  shock: number;
  /** Parts of the shock still in the system (for the tooltip). */
  shockVat: number;
  shockFuel: number;
  /** Price shocks from events (Stage 3). */
  shockEvent?: number;
  /** World grain price changes (Stage 6 step 3). */
  shockFood?: number;
  anchor: number;
  goal: number;
  terms: Term[];
}

export interface UnemploymentState {
  value: number;
  start: number;
  natural: number;
  terms: Term[];
}

export interface IndicatorState {
  value: number;
  start: number;
  /** Effective spending, US$ per person per year (and its start value). */
  x: number;
  x0: number;
  target: number;
  /** Permanent bonus from open projects. */
  bonus: number;
  terms: Term[];
}

export interface EconomyState {
  name: string;
  incomeGroup: IncomeGroup;
  /** Inputs that used a fallback or that the data marks as estimated. */
  estimated: string[];
  /** Province indices owned by this country. */
  provinces: number[];
  landlocked: boolean;
  /** Province where the capital is (only set when a project moves it). */
  capitalProvince: number | null;

  gdp: number;
  gdp0: number;
  /** GDP on the last 1 January (for calendar-year growth). */
  gdpYearStart: number;
  /** Last full calendar year's growth, % (null before the first year ends). */
  lastYearGrowth: number | null;
  pop: number;
  pop0: number;
  popGrowth: number;
  /** National urban share 0–1 (population-weighted). */
  urban: number;
  /** Share of people aged 65+, and its start. */
  old: number;
  old0: number;
  oldRise: number;
  adultShare: number;
  farmShare: number;
  armedForces: number | null;

  taxes: Record<TaxId, TaxState>;
  /** Starting yearly amounts (US$) of the automatic income sources. */
  rev0: { tariffs: number; social: number; resource: number; other: number };
  revenue: RevenueBreakdown;
  collection: number;

  lines: Record<string, LineState>;
  /** Fuel bill F (% GDP) and the pump price index q at the last update (§3.9.5). */
  fuelBill: number;
  pumpIndex: number;
  spending: SpendingBreakdown;

  debt: number;
  debtRatio: number;
  debtRatio0: number;
  interestRate: number;
  interestRate0: number;
  interestRateNew: number;
  /** Last month's deficit, US$ (negative = surplus), and % of GDP. */
  deficit: number;
  deficitPct: number;
  deficitPct0: number;
  /** Deficit % GDP of the previous 12 months (oldest first). */
  deficitHistory: number[];
  lastDebt: DebtStep;

  growth: GrowthState;
  inflation: InflationState;
  unemployment: UnemploymentState;
  indicators: Record<IndicatorId, IndicatorState>;
  research: { points: number; perMonth: number };
  efficiency: number;
  efficiency0: number;
  /** Government effectiveness on 0–100 (50 + 20 × WGI), fixed in Stage 2. */
  govEffectivenessIndex: number;
  /** Effective intelligence and vocational spending at the start (US$ per person per year). */
  intelX0: number;
  intelX: number;
  vocX0: number;
  vocX: number;
  /** Natural unemployment change from industrial zones (≤ 0). */
  zonesUnemployment: number;

  wars: { id: string; kind: WarKind }[];
  /** Stage 4: recruitment paid from the procurement line (US$/month) and occupation tax effects vs the start. */
  mil?: { pay: number; taxLost: number; taxGain: number };
  /** Stage 5: trade deals and sanctions (growth points vs the start, tariff revenue factor, why). */
  diplo?: { growth: number; tariffFactor: number; terms: Term[] };
  /** Stage 6: summed effects of the techs gained in the game (research/index.ts). */
  tech?: TechFx;
  /** Stage 6 navy and air: blockade (share of the coastal economy) and bombing (0–1), growth points and tariff factor. */
  navair?: { growth: number; tariffFactor: number; blockade: number; bombed: number };
  /** Stage 6 step 3: resources and trade (growth points vs the start, approval/stability from shortages, land combat factor, export duties US$ a year, food price shock). */
  res?: { growth: number; terms: Term[]; mood: number; stab: number; mil: number; duties: number; foodShock: number; jobs?: number; chainTax?: number };
  /** Event costs waiting to be booked at the next monthly update, US$ (Stage 3). */
  eventCost?: number;
  /** Retirement-age law: pension cost change, % (Stage 3). */
  lawPensionPct?: number;
  /** Rework 3a: maintenance last month per infrastructure kind (US$ a month needed and available, funding ratio 0–1). */
  maint?: Record<InfraKind, { needed: number; money: number; f: number }>;
  /** Year-start deficit target used by the autopilot (for the tooltip). */
  autopilotTarget: number;
}

export interface GroupState {
  /** Share of adults 0–1. */
  size: number;
  /** Weight in national approval (democracy voice), 0–1. */
  weight: number;
  /** Weight in support (non-democracy voice), 0–1. */
  powerWeight: number;
  approval: number;
  target: number;
  terms: Term[];
}

export interface PoliticsState extends PoliticsExtra {
  /** true = approval is the main score; false = stability (non-democracy, §3.4.4). */
  democracy: boolean;
  groups: Record<GroupId, GroupState>;
  approval: number;
  approvalTarget: number;
  approvalTerms: Term[];
  support: number;
  stability: number;
  stability0: number;
  stabilityTarget: number;
  stabilityTerms: Term[];
  /**
   * "What people are used to" (design §3.4.7 step 2): growth, inflation, unemployment and tax rates
   * are judged against these, which follow the real value over habitFollowMonths (about 3 years).
   */
  habit: { growth: number; inflation: number; unemployment: number; income: number; corporate: number; vat: number };
}

export interface HistoryState {
  /** Months since the start at the time of the record (0 = 1 Jan 2025). */
  t: number[];
  gdp: number[];
  growth: number[];
  inflation: number[];
  unemployment: number[];
  deficit: number[];
  debt: number[];
  approval: number[];
  stability: number[];
  /** Approval of each group, same length as t (for the economy charts). */
  groups: Record<GroupId, number[]>;
}

export interface ProvinceEconomy {
  name: string;
  areaKm2: number;
  gdp: number;
  gdp0: number;
  pop: number;
  pop0: number;
  urban: number;
  infra: number;
  infra0: number;
  coastal: boolean;
  warZone: boolean;
  warDamage: number;
  /** Infrastructure points from finished projects. */
  projectInfra: number;
  /** Finished projects by type (for the "repeat" rule). */
  finished: Record<string, number>;
  /** Rework 3a: built level 0–10 of each infrastructure kind (start + buildings). */
  kinds: Record<InfraKind, number>;
  /** Rework 3a: condition 0–1 of each kind (falls when maintenance is underfunded). */
  cond: Record<InfraKind, number>;
  /** Rework 3a: finished level (1–5) of each building type here. */
  buildings: Record<string, number>;
  /** GDP gains still arriving: monthly factor and months left. */
  ramps: { projectId: number; factor: number; monthsLeft: number }[];
  /** Last month's growth, annual %, and its breakdown. */
  growth: number;
  growthTerms: Term[];
  estimated: string[];
}

export type ProjectStatus = 'building' | 'open' | 'cancelled';

export interface ProjectSim {
  id: number;
  type: string;
  country: string;
  province: number;
  status: ProjectStatus;
  startDay: number;
  buildDays: number;
  daysBuilt: number;
  /** 0–1. */
  progress: number;
  /** Cost without overrun, overrun share, and full cost (US$). */
  cost: number;
  overrun: number;
  totalCost: number;
  paid: number;
  monthlyPay: number;
  upkeepPerYear: number;
  openedDay: number | null;
  /** Rework 3a: the building level this project builds (1–5). Old saves: 1. */
  level: number;
  /** Filled when it opens. */
  gainPerYear: number;
  repeat: number;
  indicatorBonus: Partial<Record<IndicatorId, number>>;
  approvalMonthsLeft: number;
  /** Rework 5b: id of the resource site this project builds on (data/sites.json); its level is the site level. */
  site?: string;
}

export interface SimEvent {
  day: number;
  country: string;
  kind: 'order_rejected' | 'project_started' | 'project_opened' | 'project_cancelled' | 'capital_moved' | 'autopilot' | 'election' | 'leader_change' | 'event' | 'event_pending' | 'law_changed' | 'war' | 'diplomacy' | 'research' | 'trade';
  text: string;
  projectId?: number;
}

export interface WorldSim {
  oil: number;
  oil0: number;
  /** Oil price of the previous month (for the tooltip). */
  oilPrev: number;
}
