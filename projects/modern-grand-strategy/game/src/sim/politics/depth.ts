// Rework 6a (design v0.3 §4): politics with real change.
//  - Two ideology axes: the government's position (average of its laws) and society's position
//    (factions weighted by power). The gap is "ideology strain": stability target -strain (max -8),
//    measured against the start strain so a new game starts neutral.
//  - Government types (politics-depth.json) with their own faction voices, coup risk and reform speed.
//  - Factions (the six groups): power share, position, loyalty (= approval + fading terms) and one
//    demand at a time (demands.ts), shown to the player as Desk cards.
//  - Four roads of change: reform order (to a neighbouring type), election (unchanged: the ruling party
//    changes in 6b), revolution and coup (events with choices; the same rules for AI countries).
// Every roll uses its own seeded stream (seed + month + country), so other systems' dice do not move.

import depthJson from '../../../data/politics-depth.json';
import { GROUP_IDS, GROUP_RULES, type GroupId } from '../defs';
import type { PoliticsState } from '../economy/types';
import { pushEvent } from '../orders';
import { nextFloat, seedRng, type RngState } from '../rng';
import type { GameState } from '../state';
import { clamp, hashSeeds, pushTerm, type Term } from '../util';
import { dayToDate } from '../calendar';
import { monthIndex } from '../economy/month';
import { groupSizes } from './approval';
import { ELECTIONS, EVENT_BY_ID, LAWS, LAW_BY_ID, type EventDef, type EventOption } from './data';
import { DEMANDS, DEMAND_BY_ID, type DemandDef } from './demands';
import { setLeader } from './elections';
import { applyOption, SPECIAL_HANDLERS } from './events';
import { changeLaw, pushLawFx } from './laws';
import { addMod } from './mods';
import type { DepthStats, FactionState, GovState, PendingEvent } from './types';
import { changeRelationValue } from '../diplomacy/relations';
import { setupLaws } from './laws';
import { lawSupport, newGovernmentLaws, partiesMonthly, partyKind, PARTY_RULES, reformParliament, setupParties, type ParliamentCheck } from './parties';
import type { Party } from './types';

// ---------------------------------------------------------------- data

export interface GovTypeDef {
  id: string;
  name: string;
  elections: 'free' | 'limited' | 'none';
  mainScore: 'approval' | 'stability';
  reform: 'fast' | 'medium' | 'slow';
  coupRisk: number;
  legacy: string;
  voices: string;
  monarchy?: boolean;
  note?: string;
  /** Rework 6b: typical authority position of the type (reform card target). */
  authority?: number;
}

export interface PartiesRules {
  count: { free: [number, number]; twoParty: number; dominant_party: number; religious_republic: number };
  twoPartyCountries: string[];
  seats: number;
  baseWeight: number;
  closeness: number;
  approvalScale: number;
  approvalMin: number;
  approvalMax: number;
  follow: number;
  swing: number;
  minGap: number;
  rulingBase: Record<string, number>;
  labels: [number, string][];
  colours: string[];
  realNames: Record<string, string[]>;
  partnerMaxDistance: number;
  majority: number;
  supermajority: number;
  budgetThreshold: { taxPoints: number; lineRelative: number; lineMinShare: number; entitlement: number };
  reformOffer: { terms: number; seatShare: number };
  newGovernmentLaws: number;
  deal: { costPctGdp: number; aiAccept: number; twoThirdsFactor: number };
}

interface DepthFile {
  lawPositions: Record<string, unknown> & { axisStretch: number };
  strain: { divisor: number; max: number };
  govTypes: GovTypeDef[];
  reformMonths: Record<'fast' | 'medium' | 'slow', number>;
  neighbours: Record<string, string[] | string>;
  voices: Record<string, Record<GroupId, number> | string>;
  factions: Record<GroupId, { pos: [number, number]; prefers: string[] }> & { about?: string };
  loyalty: { met: number; ignored: number; refused: number; fadeMonths: number; reformLoser: number };
  demands: { months: number; gapMin: number; gapMax: number; aiMeet: number; aiMeetPerPower: number; aiMeetUnhappy: number; aiMeetMax: number; aiRefuse: number };
  calm: { turmoilBelow: number; turmoilPerPoint: number; turmoilMax: number; calmAbove: number; calmPerPoint: number; calmMax: number };
  reform: { minStability: number; minSupport: number; minSupportDemocracy: number; cancelBelow: number; stabilityCost: number; cancelStability: number; supportLoyalty: number };
  revolution: { stabilityBelow: number; months: number; minPower: number; loyaltyBelow: number; crackdownMilitaryLoyalty: number; cooldownMonths: number };
  coup: { base: number; loyaltyLine: number; cooldownMonths: number };
  war: { perProvinceLost: number; lostMax: number; perProvinceGained: number; gainedMax: number; casualtyFrom: number; casualtyPerPct: number; casualtyMax: number; fadeMonths: number };
  aiChoices: { reformOfferAccept: number; reformOfferMinStability: number };
  protestDeal: { talksStability: number; fullCostPct: number; fullLoyalty: number; fullStability: number; smallCostPct: number; smallLoyalty: number; smallStability: number; smallCooldownMonths: number; walkLoyalty: number; aiFull: number };
  /** Rework 6b: the five constitution laws and the levels each type allows (replaces the 6a lawGates). */
  constitution: { laws: string[]; allowed: Record<string, Record<string, number[]>> };
  parties: PartiesRules;
  startTypes: { byLegacy: Record<string, string>; notCompetitive: string; countries: Record<string, string>; uncertain: Record<string, string> };
}

export const DEPTH = depthJson as unknown as DepthFile;
export const GOV_TYPES: GovTypeDef[] = DEPTH.govTypes;
export const GOV_TYPE: Record<string, GovTypeDef> = Object.fromEntries(GOV_TYPES.map((t) => [t.id, t]));
const L = DEPTH.loyalty;

/** Law level -> [economy, authority]. */
export function lawPosition(lawId: string, level: number): [number, number] {
  const arr = DEPTH.lawPositions[lawId] as [number, number][] | undefined;
  return arr?.[level] ?? [0, 0];
}

export function neighbourTypes(type: string): string[] {
  const n = DEPTH.neighbours[type];
  return Array.isArray(n) ? n : [];
}

export function voicesOf(type: string): Record<GroupId, number> {
  const v = DEPTH.voices[GOV_TYPE[type]?.voices ?? 'democracy'];
  return (typeof v === 'string' ? DEPTH.voices.democracy : v) as Record<GroupId, number>;
}

export function isDemocraticType(type: string): boolean {
  const t = GOV_TYPE[type];
  return !!t && (t.elections === 'free' || t.id === 'dominant_party');
}

/** Start type from the leader data's government type and elections.json (see politics-depth.json startTypes). */
export function startTypeOf(id: string, legacy: string | null | undefined): string {
  const st = DEPTH.startTypes;
  if (st.countries[id]) return st.countries[id];
  const base = st.byLegacy[legacy ?? ''] ?? 'presidential';
  if (ELECTIONS.countries[id]?.competitive === false && isDemocraticType(base)) return st.notCompetitive;
  return base;
}

// ---------------------------------------------------------------- helpers

function isPlayer(state: GameState, id: string): boolean {
  return id === state.player && !state.countries[id].autopilot;
}

function currentMi(state: GameState): number {
  const d = dayToDate(state.day);
  return monthIndex(d.year, d.month);
}

export function depthStats(state: GameState): DepthStats {
  const wp = state.politics!;
  return (wp.depth ??= { coupAttempts: 0, coups: 0, revolutions: 0, reforms: 0, typeChanges: 0, log: [] });
}

function logChange(state: GameState, country: string, kind: DepthStats['log'][number]['kind'], from: string, to: string): void {
  const st = depthStats(state);
  st.log.push({ day: state.day, country, kind, from, to });
  if (st.log.length > 200) st.log.splice(0, st.log.length - 200);
}

const typeName = (t: string) => GOV_TYPE[t]?.name ?? t;
const factionName = (g: GroupId) => GROUP_RULES[g].name;

// ---------------------------------------------------------------- setup

function factionPos(state: GameState, id: string, g: GroupId, gini: number | null): [number, number] {
  const base = DEPTH.factions[g].pos;
  let e = base[0];
  let a = base[1];
  // Small country adjustments where data supports them (politics-depth.json factions.about).
  if (g === 'workers' && gini !== null && gini >= 40) e -= 10;
  const rel = state.countries[id].pol?.laws?.religion_state?.start ?? 1;
  if ((g === 'farmers' || g === 'retirees') && rel >= 2) a += 10;
  return [clamp(e, -100, 100), clamp(a, -100, 100)];
}

export function setupGov(state: GameState, id: string, legacy: string | null | undefined, gini: number | null = null): GovState | null {
  const c = state.countries[id];
  const pol = c.pol;
  if (!c.econ || !pol) return null;
  const type = startTypeOf(id, legacy);
  const factions = {} as Record<GroupId, FactionState>;
  const rng = seedRng(hashSeeds(state.seed, c.aiSeed, 0x6a));
  for (const g of GROUP_IDS)
    factions[g] = { power: 0, loyalty: pol.groups[g].approval, terms: [], demand: null, nextDemand: 1 + Math.floor(nextFloat(rng) * 8), pos: factionPos(state, id, g, gini) };
  const gov: GovState = {
    type,
    monarch: legacy === 'absolute_monarchy' || legacy === 'constitutional_monarchy' || !!GOV_TYPE[type]?.monarchy,
    factions,
    govPos: [0, 0],
    socPos: [0, 0],
    strain: 0,
    strain0: 0,
    lowStab: 0,
    reform: null,
    coupUntil: 0,
    revoUntil: 0,
    coupChance: 0,
    history: [],
  };
  pol.gov = gov;
  fitStartLaws(pol, type);
  pushLawFx(state, id, pol);
  updatePositions(state, id, pol);
  gov.strain0 = gov.strain;
  setupParties(state, id, pol);
  return gov;
}

/** Saves from before 6a: add the government state (start type from the legacy type). */
export function ensureDepth(state: GameState): void {
  if (!state.politics) return;
  depthStats(state);
  for (const id of Object.keys(state.countries).sort()) {
    const c = state.countries[id];
    if (c.econ && c.pol && c.pol.laws && !c.pol.gov) setupGov(state, id, c.pol.govType);
    else if (c.econ && c.pol?.laws && c.pol.gov && c.pol.parties === undefined) migrate6b(state, id, c.pol);
  }
}

/** Rework 6b, saves from 6a: add the new constitution laws (start = level, so no effect), keep the strain neutral, add parties. */
function migrate6b(state: GameState, id: string, pol: PoliticsState): void {
  const gov = pol.gov!;
  const before = gov.strain;
  const fresh = setupLaws(state, id);
  for (const [law, st] of Object.entries(fresh)) if (!pol.laws![law]) pol.laws![law] = st;
  fitStartLaws(pol, gov.type);
  pushLawFx(state, id, pol);
  updatePositions(state, id, pol);
  gov.strain0 += gov.strain - before;
  setupParties(state, id, pol);
}

// ---------------------------------------------------------------- positions, power, loyalty

/** Power shares (sum 1) under a government type. */
export function powerShares(state: GameState, id: string, type: string): Record<GroupId, number> {
  const sizes = groupSizes(state.countries[id].econ!);
  const v = voicesOf(type);
  let s = 0;
  for (const g of GROUP_IDS) s += sizes[g] * v[g];
  return Object.fromEntries(GROUP_IDS.map((g) => [g, s > 0 ? (sizes[g] * v[g]) / s : 1 / GROUP_IDS.length])) as Record<GroupId, number>;
}

/** The government's position: average of its laws (each axis over the laws that move it), stretched. */
export function governmentPosition(pol: PoliticsState): [number, number] {
  const sum = [0, 0];
  const n = [0, 0];
  for (const def of LAWS) {
    const s = pol.laws?.[def.id];
    const arr = DEPTH.lawPositions[def.id] as [number, number][] | undefined;
    if (!s || !arr) continue;
    const p = s.progress;
    const now = lawPosition(def.id, s.level);
    const from = lawPosition(def.id, s.from);
    for (const k of [0, 1]) {
      if (!arr.some((x) => x[k] !== 0)) continue;
      sum[k] += now[k] * p + from[k] * (1 - p);
      n[k] += 1;
    }
  }
  const f = DEPTH.lawPositions.axisStretch;
  return [clamp((n[0] ? sum[0] / n[0] : 0) * f, -100, 100), clamp((n[1] ? sum[1] / n[1] : 0) * f, -100, 100)];
}

export function strainOf(a: [number, number], b: [number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) / DEPTH.strain.divisor;
}

function updatePositions(state: GameState, id: string, pol: PoliticsState): void {
  const gov = pol.gov!;
  const pw = powerShares(state, id, gov.type);
  let e = 0;
  let a = 0;
  for (const g of GROUP_IDS) {
    const f = gov.factions[g];
    f.power = pw[g];
    e += f.pos[0] * pw[g];
    a += f.pos[1] * pw[g];
  }
  gov.socPos = [e, a];
  gov.govPos = governmentPosition(pol);
  gov.strain = strainOf(gov.govPos, gov.socPos);
}

/** Stability term from ideology strain (approval.ts adds it to the stability "why" list). */
export function strainTerms(pol: PoliticsState): Term[] {
  const gov = pol.gov;
  if (!gov) return [];
  const m = DEPTH.strain.max;
  const v = -(Math.min(gov.strain, m) - Math.min(gov.strain0, m));
  const t: Term[] = [];
  pushTerm(t, 'ideology', v <= 0 ? 'Ideology strain (laws far from society)' : 'Laws closer to society', v);
  return t;
}

/** Loyalty term from the state of the country (Run 15): turmoil lowers every faction's loyalty, a calm country raises it a little. */
export function calmTerm(stability: number): number {
  const C = DEPTH.calm;
  if (stability < C.turmoilBelow) return -Math.min(C.turmoilMax, (C.turmoilBelow - stability) * C.turmoilPerPoint);
  if (stability > C.calmAbove) return Math.min(C.calmMax, (stability - C.calmAbove) * C.calmPerPoint);
  return 0;
}

function loyaltyOf(pol: PoliticsState, g: GroupId): number {
  const f = pol.gov!.factions[g];
  let t = calmTerm(pol.stability);
  for (const x of f.terms) t += (x.value * x.left) / x.months;
  return clamp(pol.groups[g].approval + t, 0, 100);
}

export function addLoyalty(pol: PoliticsState, g: GroupId, key: string, label: string, value: number, months = L.fadeMonths): void {
  const f = pol.gov?.factions[g];
  if (!f || !value) return;
  f.terms.push({ key, label, value, months, left: months });
  f.loyalty = loyaltyOf(pol, g);
}

/**
 * Rework 6d (design §4.8): war results move military loyalty. `lost` = own provinces newly held by the enemy
 * this month (net), `gained` = provinces won back or taken (net), `lossShare` = casualties / armed forces.
 * Returns the total loyalty change (for tests and the report).
 */
export function warLoyalty(pol: PoliticsState, lost: number, gained: number, lossShare: number): number {
  if (!pol.gov) return 0;
  const W = DEPTH.war;
  let total = 0;
  const netLost = Math.max(0, lost) + Math.max(0, -gained);
  const netGain = Math.max(0, gained) + Math.max(0, -lost);
  if (netLost > 0) {
    const v = -Math.min(W.lostMax, W.perProvinceLost * netLost);
    addLoyalty(pol, 'military', 'war_lost', `Lost ${netLost} province${netLost > 1 ? 's' : ''} to the enemy`, v, W.fadeMonths);
    total += v;
  }
  if (lossShare > W.casualtyFrom) {
    const v = -Math.min(W.casualtyMax, W.casualtyPerPct * (lossShare - W.casualtyFrom) * 100);
    addLoyalty(pol, 'military', 'war_casualties', 'Heavy losses at the front', v, W.fadeMonths);
    total += v;
  }
  if (netGain > 0) {
    const v = Math.min(W.gainedMax, W.perProvinceGained * netGain);
    addLoyalty(pol, 'military', 'war_won', `Won ${netGain} province${netGain > 1 ? 's' : ''} at the front`, v, W.fadeMonths);
    total += v;
  }
  return total;
}

// ---------------------------------------------------------------- demands

function eligibleDemands(state: GameState, id: string, g: GroupId, last?: string): DemandDef[] {
  return DEMANDS.filter((d) => d.faction === g && d.id !== last && (!d.when || d.when(state, id)));
}

/** Is the demand already met by the law standing at the asked level (or moved toward it)? */
function lawMet(state: GameState, id: string, d: DemandDef): boolean {
  if (!d.law) return false;
  const lv = state.countries[id].pol?.laws?.[d.law.id]?.level;
  return lv === d.law.level;
}

/** AI check: would the demand's law step move the government's position further from society's, or cost stability? */
function lawStepRaisesStrain(pol: PoliticsState, d: DemandDef): boolean {
  const s = d.law ? pol.laws?.[d.law.id] : undefined;
  if (!d.law || !s || s.level === d.law.level) return false;
  const gov = pol.gov!;
  const keep = { level: s.level, from: s.from, progress: s.progress };
  s.level = s.level + Math.sign(d.law.level - s.level);
  s.progress = 1;
  const after = strainOf(governmentPosition(pol), gov.socPos);
  Object.assign(s, keep);
  // ...or that makes the law's own stability effect worse.
  const lv = LAW_BY_ID[d.law.id]?.levels;
  const stabNow = lv?.[s.level]?.effects.stability ?? 0;
  const stabNext = lv?.[s.level + Math.sign(d.law.level - s.level)]?.effects.stability ?? 0;
  return after > strainOf(governmentPosition(pol), gov.socPos) || stabNext < stabNow;
}

/** One law step toward the demand's level (ignores the cooldown: the deal is the reason). */
function stepLaw(state: GameState, id: string, pol: PoliticsState, d: DemandDef, mi: number): void {
  if (!d.law) return;
  const s = pol.laws?.[d.law.id];
  if (!s || s.level === d.law.level) return;
  const to = s.level + Math.sign(d.law.level - s.level);
  changeLaw(state, id, pol, d.law.id, to, mi);
}

export type DemandAction = 'meet' | 'refuse' | 'ignore';

/** Ends the faction's demand: met +10, ignored -8, refused -12 (fading). Effects of meeting are applied by the caller (Desk) or here (AI). */
export function resolveDemand(state: GameState, id: string, g: GroupId, action: DemandAction, demandId?: string, applyEffects = false): boolean {
  const pol = state.countries[id]?.pol;
  const f = pol?.gov?.factions[g];
  if (!pol || !f?.demand || (demandId && f.demand.id !== demandId)) return false;
  const d = DEMAND_BY_ID[f.demand.id];
  const mi = currentMi(state);
  if (d && action === 'meet') {
    // AI countries pay a one-off cost instead of lasting budget or tax changes (their budgets follow the AI budget rules).
    if (applyEffects) {
      const fx = { ...d.meet, costPctGdp: (d.meet.costPctGdp ?? 0) + (d.meet.lines || d.meet.taxes ? 0.01 : 0) };
      delete fx.lines;
      delete fx.taxes;
      applyOption(state, id, pol, pseudoDef(d.id, d.title), { id: 'meet', text: d.meetText, aiWeight: 0, effects: fx }, null, 'Demand');
    }
    stepLaw(state, id, pol, d, mi);
  }
  const v = action === 'meet' ? L.met : action === 'refuse' ? L.refused : L.ignored;
  const label = action === 'meet' ? 'Demand met' : action === 'refuse' ? 'Demand refused' : 'Demand ignored';
  addLoyalty(pol, g, `demand_${action}`, `${label}: ${d?.title ?? f.demand.id}`, v);
  f.lastDemand = f.demand.id;
  f.demand = null;
  const rng = seedRng(hashSeeds(state.seed, state.day, state.countries[id].aiSeed, 0x6d, GROUP_IDS.indexOf(g)));
  f.nextDemand = mi + DEPTH.demands.gapMin + Math.floor(nextFloat(rng) * (DEPTH.demands.gapMax - DEPTH.demands.gapMin + 1));
  return true;
}

function demandsMonthly(state: GameState, id: string, pol: PoliticsState, mi: number, rng: RngState): void {
  const gov = pol.gov!;
  const player = isPlayer(state, id);
  for (const g of GROUP_IDS) {
    const f = gov.factions[g];
    if (f.demand && mi >= f.demand.until) {
      const d = DEMAND_BY_ID[f.demand.id];
      if (d && lawMet(state, id, d)) resolveDemand(state, id, g, 'meet');
      else if (player && !f.demand.carded) {
        // Never shown to the player (the Desk was full): it lapses without a penalty.
        f.lastDemand = f.demand.id;
        f.demand = null;
        f.nextDemand = mi + DEPTH.demands.gapMin;
      } else resolveDemand(state, id, g, 'ignore');
      continue;
    }
    if (f.demand || mi < f.nextDemand) continue;
    const list = eligibleDemands(state, id, g, f.lastDemand);
    if (list.length === 0) {
      f.nextDemand = mi + DEPTH.demands.gapMax;
      continue;
    }
    const d = list[Math.floor(nextFloat(rng) * list.length)];
    f.demand = { id: d.id, since: mi, until: mi + DEPTH.demands.months };
    if (player) continue; // arrives as a Desk card
    // AI: powerful or unhappy factions are more often given what they ask.
    const D = DEPTH.demands;
    const pMeet = Math.min(D.aiMeetMax, D.aiMeet + D.aiMeetPerPower * f.power + (f.loyalty < 40 ? D.aiMeetUnhappy : 0));
    const r = nextFloat(rng);
    // AI does not take a law step that pulls its laws further from society (it ignores those).
    if (r < pMeet && !(d.law && lawStepRaisesStrain(pol, d)) && aiParliamentPasses(state, id, pol, d, rng)) resolveDemand(state, id, g, 'meet', d.id, true);
    else if (r < pMeet + D.aiRefuse * (1 - f.power)) resolveDemand(state, id, g, 'refuse', d.id);
  }
}

/** Rework 6b: an AI law step needs parliament too; short of support the AI makes a deal (one-off cost, see below). */
function aiParliamentPasses(state: GameState, id: string, pol: PoliticsState, d: DemandDef, rng: RngState): boolean {
  const s = d.law ? pol.laws?.[d.law.id] : undefined;
  if (!d.law || !s || s.level === d.law.level) return true;
  const c = lawSupport(pol, d.law.id, s.level + Math.sign(d.law.level - s.level));
  if (!c || c.ok) return true;
  // Rework 6d: the AI pays for a deal when the faction asking matters (25%+ of power or unhappy, loyalty < 40); otherwise half the time.
  const f = pol.gov!.factions[d.faction];
  const keen = f.power >= 0.25 || f.loyalty < 40;
  if (!c.dealParty || (!keen && nextFloat(rng) >= PARTY_RULES.deal.aiAccept)) return false;
  applyOption(state, id, pol, pseudoDef('parliament_deal', 'Parliament deal'), { id: 'deal', text: 'Deal', aiWeight: 0, effects: { costPctGdp: PARTY_RULES.deal.costPctGdp } }, null, 'Demand');
  return true;
}

/** The player's open demand of a faction that has not been shown yet (Desk picker). */
export function openDemand(state: GameState, id: string, g: GroupId): DemandDef | null {
  const f = state.countries[id]?.pol?.gov?.factions[g];
  if (!f?.demand || f.demand.carded) return null;
  return DEMAND_BY_ID[f.demand.id] ?? null;
}

export function markCarded(state: GameState, id: string, g: GroupId): void {
  const f = state.countries[id]?.pol?.gov?.factions[g];
  if (f?.demand) f.demand.carded = true;
}

/** Words for a law step (Desk preview). */
export function demandLawText(state: GameState, id: string, d: DemandDef): string | null {
  if (!d.law) return null;
  const s = state.countries[id]?.pol?.laws?.[d.law.id];
  const def = LAW_BY_ID[d.law.id];
  if (!s || !def || s.level === d.law.level) return null;
  const to = s.level + Math.sign(d.law.level - s.level);
  return `${def.name}: ${def.levels[s.level].name} → ${def.levels[to].name} (phases in over ${def.phaseMonths} months)`;
}

// ---------------------------------------------------------------- reform (road 1)

export interface ReformPreview {
  from: string;
  to: string;
  allowed: boolean;
  reasons: string[];
  months: number;
  stabilityCost: number;
  /** Share of power supporting it (0-1) and the share needed. */
  support: number;
  needed: number;
  factions: { id: GroupId; power: number; powerAfter: number; loyalty: number; view: number; supports: boolean }[];
  /** Laws that will be forced to allowed levels. */
  forcedLaws: { law: string; from: number; to: number }[];
  /** Rework 6b: the 2/3 vote in parliament (democracies with parties), null when there is none. */
  parliament: ParliamentCheck | null;
}

/** How a faction sees a move to `target`: loyalty, +/- for power gained or lost, and its preferred types. */
function factionView(state: GameState, id: string, g: GroupId, target: string, pNow: Record<GroupId, number>, pAfter: Record<GroupId, number>): number {
  const pol = state.countries[id].pol!;
  const gov = pol.gov!;
  const prefers = DEPTH.factions[g].prefers;
  let v = gov.factions[g].loyalty;
  v += clamp(150 * (pAfter[g] - pNow[g]), -20, 20);
  const i = prefers.indexOf(target);
  if (i >= 0) v += [15, 10, 5][i] ?? 5;
  if (prefers[0] === gov.type) v -= 10;
  return v;
}

/** Rework 6b: allowed levels of a law under a type (null = any level). */
export function allowedLevels(type: string, law: string): number[] | null {
  return DEPTH.constitution.allowed[type]?.[law] ?? null;
}

/** Nearest allowed level (ties go to the lower index). */
export function nearestAllowed(allowed: number[], level: number): number {
  return [...allowed].sort((a, b) => Math.abs(a - level) - Math.abs(b - level) || a - b)[0];
}

/** Laws outside the target type's allowed levels and where they are forced to (reform preview, 6c shows it). */
export function forcedLaws(state: GameState, id: string, target: string): { law: string; from: number; to: number }[] {
  const gates = DEPTH.constitution.allowed[target];
  const pol = state.countries[id].pol!;
  const out: { law: string; from: number; to: number }[] = [];
  if (!gates) return out;
  for (const [law, allowed] of Object.entries(gates)) {
    const s = pol.laws?.[law];
    if (!s || allowed.includes(s.level)) continue;
    out.push({ law, from: s.level, to: nearestAllowed(allowed, s.level) });
  }
  return out;
}

/** At the start (and for migrated saves): constitution laws start at the nearest level the type allows (effects stay neutral: start = level). */
export function fitStartLaws(pol: PoliticsState, type: string): void {
  for (const law of DEPTH.constitution.laws) {
    const s = pol.laws?.[law];
    const allowed = allowedLevels(type, law);
    if (!s || !allowed || allowed.includes(s.level)) continue;
    const to = nearestAllowed(allowed, s.level);
    s.level = s.from = s.start = to;
    s.progress = 1;
  }
}

export function reformSupport(state: GameState, id: string, target: string): ReformPreview['factions'] {
  const gov = state.countries[id].pol!.gov!;
  const pNow = powerShares(state, id, gov.type);
  const pAfter = powerShares(state, id, target);
  return GROUP_IDS.map((g) => {
    const view = factionView(state, id, g, target, pNow, pAfter);
    return { id: g, power: pNow[g], powerAfter: pAfter[g], loyalty: gov.factions[g].loyalty, view, supports: view >= DEPTH.reform.supportLoyalty };
  });
}

export function previewReform(state: GameState, id: string, target: string, skipParliament = false): ReformPreview | null {
  const pol = state.countries[id]?.pol;
  const gov = pol?.gov;
  if (!pol || !gov) return null;
  const reasons: string[] = [];
  if (!GOV_TYPE[target]) reasons.push('Unknown government type');
  else if (!neighbourTypes(gov.type).includes(target)) reasons.push(`${typeName(target)} is not next to ${typeName(gov.type)} on the reform ladder`);
  else if (GOV_TYPE[target].monarchy && !gov.monarch) reasons.push('The country has no monarch');
  if (gov.reform) reasons.push('A reform is already under way');
  if (pol.stability < DEPTH.reform.minStability) reasons.push(`Stability ${pol.stability.toFixed(0)} is under ${DEPTH.reform.minStability}`);
  const factions = GOV_TYPE[target] ? reformSupport(state, id, target) : [];
  const support = factions.reduce((s, f) => s + (f.supports ? f.power : 0), 0);
  // Rework 6b: with a parliament the 2/3 is a real vote of the parties, and factions need 50% of power
  // (design §4.4); without parties the 6a stand-in (factions with 2/3 of power in free democracies) stays.
  const parliament = GOV_TYPE[target] ? reformParliament(pol, target) : null;
  const needed = parliament ? DEPTH.reform.minSupport : isDemocraticType(gov.type) && GOV_TYPE[gov.type].elections === 'free' ? DEPTH.reform.minSupportDemocracy : DEPTH.reform.minSupport;
  if (factions.length && support < needed) reasons.push(`Factions with ${Math.round(support * 100)}% of power support it; ${Math.round(needed * 100)}% needed`);
  if (parliament && !parliament.ok && !skipParliament) reasons.push(`Parliament: ${Math.round(parliament.support * 100)}% of seats back it; two thirds needed`);
  const months = DEPTH.reformMonths[GOV_TYPE[gov.type]?.reform ?? 'medium'];
  return { from: gov.type, to: target, allowed: reasons.length === 0, reasons, months, stabilityCost: DEPTH.reform.stabilityCost, support, needed, factions, forcedLaws: GOV_TYPE[target] ? forcedLaws(state, id, target) : [], parliament };
}

function beginReform(state: GameState, id: string, target: string, forced: boolean): void {
  const pol = state.countries[id].pol!;
  const gov = pol.gov!;
  const mi = currentMi(state);
  const months = DEPTH.reformMonths[GOV_TYPE[gov.type]?.reform ?? 'medium'];
  gov.reform = { target, start: mi, months, done: 0, ...(forced ? { forced: true } : {}) };
  // Rework 6d: only factions that opposed the reform and lose power take the loyalty hit (design §4.4: losers −15).
  // Supporters already weighed their loss of power when they backed it; hitting them too cancelled every such
  // reform the month after it began (seen in play: Indonesia toward a dominant-party system).
  for (const f of reformSupport(state, id, target))
    if (f.powerAfter < f.power - 0.01 && (forced || !f.supports)) addLoyalty(pol, f.id, 'reform_loser', `Loses power in the reform to ${typeName(target)}`, L.reformLoser);
  pushEvent(state, { day: state.day, country: id, kind: 'event', text: `${state.countries[id].econ!.name}: constitutional reform toward ${typeName(target)} begins (${months} months).` });
}

/** Order "Constitutional reform -> target type". Returns the reason when it cannot start. */
export function startReform(state: GameState, id: string, target: string, deal = false): string | null {
  const pv = previewReform(state, id, target, deal);
  if (!pv) return 'No politics for this country';
  if (!pv.allowed) return pv.reasons[0];
  beginReform(state, id, target, false);
  return null;
}

export function cancelReform(state: GameState, id: string, why = 'called off'): string | null {
  const pol = state.countries[id]?.pol;
  const gov = pol?.gov;
  if (!pol || !gov?.reform) return 'No reform under way';
  const t = gov.reform.target;
  gov.reform = null;
  addMod(pol, 'reform_cancel', 'Reform cancelled', 'stability', DEPTH.reform.cancelStability, 12);
  pushEvent(state, { day: state.day, country: id, kind: 'event', text: `${state.countries[id].econ!.name}: the reform toward ${typeName(t)} is ${why}.` });
  return null;
}

function reformMonthly(state: GameState, id: string, pol: PoliticsState): void {
  const gov = pol.gov!;
  const r = gov.reform;
  if (!r) return;
  r.done += 1;
  pol.stability = clamp(pol.stability - DEPTH.reform.stabilityCost / r.months, 0, 100);
  if (!r.forced) {
    const sup = reformSupport(state, id, r.target).reduce((s, f) => s + (f.supports ? f.power : 0), 0);
    if (sup < DEPTH.reform.cancelBelow) {
      cancelReform(state, id, `cancelled: support fell to ${Math.round(sup * 100)}%`);
      return;
    }
  }
  if (r.done >= r.months) {
    gov.reform = null;
    setGovType(state, id, r.target, 'reform');
  }
}

// ---------------------------------------------------------------- changing the type

const LEADER_TITLE: Record<string, string> = {
  military: 'Head of the military council',
  interim: 'Interim leader',
  single_party: 'General Secretary',
  dominant_party: 'President',
  presidential: 'President',
  parliamentary: 'Prime Minister',
  constitutional_monarchy: 'Prime Minister',
  ruling_monarchy: 'King',
  religious_republic: 'Supreme Leader',
};

/** The country becomes `to`: legacy type, democracy flag, elections, forced laws, news. */
export function setGovType(state: GameState, id: string, to: string, kind: 'reform' | 'coup' | 'revolution', newLeader = false): void {
  const c = state.countries[id];
  const pol = c.pol!;
  const gov = pol.gov!;
  const from = gov.type;
  const def = GOV_TYPE[to];
  const mi = currentMi(state);
  if (!def) return;
  gov.type = to;
  if (def.monarchy) gov.monarch = true;
  pol.govType = def.legacy;
  const wasDem = pol.democracy;
  pol.democracy = isDemocraticType(to);
  if (pol.democracy) {
    const competitive = def.elections === 'free';
    if (!pol.election || !wasDem) {
      const term = to === 'parliamentary' || to === 'constitutional_monarchy' ? 48 : 60;
      pol.election = { termMonths: term, next: mi + 12, estimated: true, held: 0, lost: 0, competitive };
    } else pol.election.competitive = competitive;
  } else pol.election = null;
  for (const f of forcedLaws(state, id, to)) changeLaw(state, id, pol, f.law, f.to, mi);
  pushLawFx(state, id, pol);
  // Rework 6b: parties follow the new type (rebuilt when the kind of party system changes; none without elections).
  if (partyKind(to) !== partyKind(from) || (!pol.parties && partyKind(to))) {
    updatePositions(state, id, pol);
    setupParties(state, id, pol);
  }
  gov.history.push({ day: state.day, kind, from, to });
  if (gov.history.length > 20) gov.history.shift();
  const st = depthStats(state);
  if (from !== to) st.typeChanges += 1;
  if (kind === 'reform') st.reforms += 1;
  logChange(state, id, kind, from, to);
  const name = c.econ!.name;
  if (newLeader) setLeader(state, id, pol, { name: null, title: LEADER_TITLE[to] ?? 'Leader', party: null, estimated: true }, `${name}: ${kind === 'coup' ? 'after a coup' : kind === 'revolution' ? 'after a revolution' : 'after the reform'}.`);
  const text = from === to ? `${name}: new leadership, still a ${typeName(to).toLowerCase()}.` : `${name}: the government is now a ${typeName(to).toLowerCase()} (was ${typeName(from).toLowerCase()}).`;
  pushEvent(state, { day: state.day, country: id, kind: 'leader_change', text });
  updatePositions(state, id, pol);
}

// ---------------------------------------------------------------- coups (road 4)

/** p = 4% × coup risk × military power × max(0, (40 − military loyalty) ÷ 40). */
export function coupChance(coupRisk: number, militaryPower: number, militaryLoyalty: number): number {
  return DEPTH.coup.base * coupRisk * militaryPower * Math.max(0, (DEPTH.coup.loyaltyLine - militaryLoyalty) / DEPTH.coup.loyaltyLine);
}

function rngFor(state: GameState, id: string, salt: number): RngState {
  return seedRng(hashSeeds(state.seed, state.day, state.countries[id].aiSeed, salt));
}

/** Chance that a coup the government resists still wins. */
export function coupWinChance(pol: PoliticsState): number {
  const mil = pol.gov!.factions.military.power;
  return clamp(0.3 + mil + (50 - pol.stability) / 200, 0.15, 0.85);
}

function coupSucceeds(state: GameState, id: string): void {
  const pol = state.countries[id].pol!;
  depthStats(state).coups += 1;
  setGovType(state, id, 'military', 'coup', true);
  addMod(pol, 'coup', 'Coup', 'stability', -10, 18);
  addLoyalty(pol, 'military', 'coup_won', 'The officers took power', 20);
  for (const g of ['workers', 'youth'] as GroupId[]) addLoyalty(pol, g, 'coup', 'Coup', -10);
}

function resolveCoup(state: GameState, id: string, option: string): void {
  const c = state.countries[id];
  const pol = c.pol!;
  const gov = pol.gov!;
  const name = c.econ!.name;
  const from = gov.type;
  gov.reform = null;
  if (option === 'support') {
    coupSucceeds(state, id);
    return;
  }
  if (option === 'flee') {
    coupSucceeds(state, id);
    if (isPlayer(state, id)) {
      depthStats(state).gameOver = { country: id, day: state.day, reason: 'You fled after the coup.' };
      c.autopilot = true;
      pushEvent(state, { day: state.day, country: id, kind: 'autopilot', text: `${name}: you fled the country. The game is over for you; the country runs on its own now.` });
    }
    return;
  }
  // Resist.
  if (nextFloat(rngFor(state, id, 0xc0)) < coupWinChance(pol)) {
    coupSucceeds(state, id);
    pushEvent(state, { day: state.day, country: id, kind: 'event', text: `${name}: resistance failed; the officers hold the capital.` });
  } else {
    logChange(state, id, 'coup_failed', from, from);
    addMod(pol, 'coup_failed', 'Failed coup', 'stability', -5, 12);
    addLoyalty(pol, 'military', 'purge', 'Plotters purged after a failed coup', 15);
    pushEvent(state, { day: state.day, country: id, kind: 'event', text: `${name}: the coup failed; loyal units held the capital.` });
  }
}

export function fireCoup(state: GameState, id: string): void {
  const pol = state.countries[id].pol!;
  depthStats(state).coupAttempts += 1;
  pol.gov!.coupUntil = currentMi(state) + DEPTH.coup.cooldownMonths;
  if (isPlayer(state, id)) {
    const p = Math.round(coupWinChance(pol) * 100);
    pushPending(state, id, 'depth_coup', 'Coup attempt', `Army units have surrounded the palace and the state TV station. Officers say they are taking over "to restore order". If you resist, the coup still succeeds about ${p}% of the time. If it succeeds (or you go along), the country becomes a military government and you keep playing it as the new leadership. If you flee, your game ends.`);
    return;
  }
  resolveCoup(state, id, 'resist');
}

// ---------------------------------------------------------------- revolutions (road 3)

/** The faction that would lead a revolution now (power >= 35% and loyalty < 25), or null. */
export function revolutionFaction(pol: PoliticsState): GroupId | null {
  const gov = pol.gov;
  if (!gov) return null;
  const R = DEPTH.revolution;
  let best: GroupId | null = null;
  for (const g of GROUP_IDS) {
    const f = gov.factions[g];
    if (f.power >= R.minPower && f.loyalty < R.loyaltyBelow && (!best || f.power > gov.factions[best].power)) best = g;
  }
  return best;
}

/** The type a faction would bring: its first preferred type that is not the current one. */
function revolutionType(gov: GovState, g: GroupId, neighboursOnly: boolean): string {
  const prefers = DEPTH.factions[g].prefers.filter((t) => t !== gov.type && (!GOV_TYPE[t]?.monarchy || gov.monarch));
  if (neighboursOnly) {
    // Only a step the faction likes better than what it has now (no ping-pong between two types it likes).
    const all = DEPTH.factions[g].prefers;
    const rankNow = all.includes(gov.type) ? all.indexOf(gov.type) : all.length;
    const n = neighbourTypes(gov.type).filter((t) => !GOV_TYPE[t]?.monarchy || gov.monarch);
    return prefers.find((t) => n.includes(t) && all.indexOf(t) < rankNow) ?? (rankNow < all.length ? gov.type : (n.find(isDemocraticType) ?? n[0] ?? gov.type));
  }
  return prefers[0] ?? 'interim';
}

function resolveRevolution(state: GameState, id: string, option: string): void {
  const c = state.countries[id];
  const pol = c.pol!;
  const gov = pol.gov!;
  const g = gov.revoFaction ?? revolutionFaction(pol) ?? 'workers';
  gov.revoFaction = undefined;
  const name = c.econ!.name;
  const from = gov.type;
  if (option === 'concede') {
    const to = revolutionType(gov, g, true);
    gov.reform = null;
    if (to !== gov.type) beginReform(state, id, to, true);
    addLoyalty(pol, g, 'revo_concede', 'The government gave in to the protests', 20);
    for (const x of GROUP_IDS) if (x !== g) addMod(pol, 'revo_concede', 'Gave in to mass protests', x, -4, 12);
    addMod(pol, 'revo_concede', 'Protests end', 'stability', 6, 12);
    logChange(state, id, 'revolution_concede', from, to);
    return;
  }
  if (option === 'negotiate') {
    // Rework 6d (design §4.4 road 3): talks. A short calm now; the protest leaders' terms come to the Desk
    // (player) or are answered at once (AI). Protests can return if the talks fail.
    const PD = DEPTH.protestDeal;
    gov.protestDeal = { faction: g, law: protestLawFor(pol, g, currentMi(state)), day: state.day };
    addMod(pol, 'revo_talks', 'Talks with the protest leaders', 'stability', PD.talksStability, 3);
    if (!isPlayer(state, id)) answerProtestDeal(state, id, nextFloat(rngFor(state, id, 0x7d)) < PD.aiFull ? 'full' : 'small', true);
    return;
  }
  // Crack down: needs a loyal army.
  const mil = gov.factions.military.loyalty;
  const R = DEPTH.revolution;
  const win = mil >= R.crackdownMilitaryLoyalty ? clamp(0.5 + gov.factions.military.power, 0.5, 0.9) : 0;
  if (nextFloat(rngFor(state, id, 0x7e)) < win) {
    addMod(pol, 'crackdown', 'Protests crushed', 'stability', 6, 12);
    addLoyalty(pol, 'youth', 'crackdown', 'Protests crushed', -20);
    for (const o of Object.keys(state.countries)) if (o !== id && state.countries[o].pol?.democracy) changeRelationValue(state, id, o, -8);
    logChange(state, id, 'revolution_crushed', from, from);
    pushEvent(state, { day: state.day, country: id, kind: 'event', text: `${name}: security forces broke up the mass protests.` });
    return;
  }
  const to = revolutionType(gov, g, false);
  gov.reform = null;
  depthStats(state).revolutions += 1;
  setGovType(state, id, to, 'revolution', true);
  addMod(pol, 'revolution', 'New government after the revolution', 'stability', 10, 18);
  addLoyalty(pol, g, 'revo_won', 'Our revolution won', 25);
  pushEvent(state, { day: state.day, country: id, kind: 'event', text: `${name}: the crackdown failed; the protesters (${factionName(g).toLowerCase()}) brought down the government.` });
}

/** The law step the protest leaders ask for: the one-step change that brings the laws closest to their faction (allowed by the type). */
export function protestLawFor(pol: PoliticsState, g: GroupId, mi: number): { id: string; to: number } | null {
  const gov = pol.gov!;
  const pseudo = { pos: gov.factions[g].pos } as Party;
  const l = newGovernmentLaws(pol, pseudo, mi, (law, lv) => {
    const a = allowedLevels(gov.type, law);
    return !a || a.includes(lv);
  })[0];
  return l ? { id: l.law, to: l.to } : null;
}

export type ProtestAnswer = 'full' | 'small' | 'walk';

/**
 * Rework 6d: answer to the protest leaders' terms. Money and stability come with the Desk option's effects for
 * the player (`applyEffects` = false); the AI pays here. The law step, loyalty and when protests may return
 * are set here for both.
 */
export function answerProtestDeal(state: GameState, id: string, answer: ProtestAnswer, applyEffects = false): boolean {
  const c = state.countries[id];
  const pol = c?.pol;
  const gov = pol?.gov;
  const pd = gov?.protestDeal;
  if (!pol || !gov || !pd) return false;
  const PD = DEPTH.protestDeal;
  const mi = currentMi(state);
  const g = pd.faction;
  const from = gov.type;
  if (answer === 'full' || answer === 'small') {
    const full = answer === 'full';
    if (applyEffects) {
      c.econ!.eventCost = (c.econ!.eventCost ?? 0) + ((full ? PD.fullCostPct : PD.smallCostPct) / 100) * c.econ!.gdp;
      addMod(pol, 'revo_deal', 'Deal with the protest leaders', 'stability', full ? PD.fullStability : PD.smallStability, 12);
    }
    if (full && pd.law && pol.laws?.[pd.law.id]) changeLaw(state, id, pol, pd.law.id, pd.law.to, mi);
    addLoyalty(pol, g, 'revo_deal', full ? 'The protest leaders got their terms' : 'A small deal with the protest leaders', full ? PD.fullLoyalty : PD.smallLoyalty);
    gov.revoUntil = mi + (full ? DEPTH.revolution.cooldownMonths : PD.smallCooldownMonths);
    logChange(state, id, 'revolution_deal', from, from);
  } else {
    addLoyalty(pol, g, 'revo_walk', 'The government walked out of the talks', PD.walkLoyalty);
    gov.revoUntil = mi + 1; // protests can return as soon as the conditions hold again (3 months of low stability)
    logChange(state, id, 'revolution_talks_failed', from, from);
    pushEvent(state, { day: state.day, country: id, kind: 'event', text: `${c.econ!.name}: talks with the protest leaders broke down.` });
  }
  gov.protestDeal = null;
  return true;
}

export function fireRevolution(state: GameState, id: string, g: GroupId): void {
  const pol = state.countries[id].pol!;
  const gov = pol.gov!;
  gov.revoUntil = currentMi(state) + DEPTH.revolution.cooldownMonths;
  gov.revoFaction = g;
  gov.lowStab = 0;
  if (isPlayer(state, id)) {
    const mil = gov.factions.military.loyalty;
    const ok = mil >= DEPTH.revolution.crackdownMilitaryLoyalty;
    pushPending(
      state,
      id,
      'depth_revolution',
      'Mass protests',
      `Hundreds of thousands are in the streets, led by ${factionName(g).toLowerCase()} (${Math.round(gov.factions[g].power * 100)}% of power, loyalty ${Math.round(gov.factions[g].loyalty)}). They want a change to a ${typeName(revolutionType(gov, g, true)).toLowerCase()}. Conceding starts that reform. Negotiating opens talks: their terms come to your Desk (money, one law their way). ` +
        (ok ? 'The army is loyal enough for a crackdown, but it may still fail.' : `The army's loyalty (${Math.round(mil)}) is too low: a crackdown will fail and the government will fall.`),
    );
    return;
  }
  const mil = gov.factions.military.loyalty;
  const opt = mil >= DEPTH.revolution.crackdownMilitaryLoyalty && !pol.democracy ? 'crackdown' : nextFloat(rngFor(state, id, 0x7f)) < 0.6 ? 'negotiate' : 'concede';
  resolveRevolution(state, id, opt);
}

// ---------------------------------------------------------------- events for the player

function pseudoDef(id: string, title: string): EventDef {
  return { id, title, text: '', category: 'politics', trigger: {}, mtthMonths: 1, options: [], historical: false, file: 'depth' };
}

const opt = (id: string, text: string, aiWeight: number): EventOption => ({ id, text, aiWeight, effects: {} });

/** Coup and revolution events (not random: fired by the rules above). Defaults = highest aiWeight. */
export const DEPTH_EVENTS: EventDef[] = [
  { ...pseudoDef('depth_coup', 'Coup attempt'), options: [opt('resist', 'Resist: call on loyal units', 3), opt('support', 'Go along with the officers (military government; you keep playing)', 1), opt('flee', 'Flee the country (your game ends)', 0)] },
  { ...pseudoDef('depth_revolution', 'Mass protests'), options: [opt('concede', 'Concede: start the reform they want', 1), opt('negotiate', 'Negotiate: open talks (their terms come to your Desk)', 2), opt('crackdown', 'Send in the security forces (needs army loyalty 50+; if it fails, the government falls)', 0.5)] },
];
for (const e of DEPTH_EVENTS) EVENT_BY_ID[e.id] = e;
SPECIAL_HANDLERS.depth_coup = (state, id, o) => resolveCoup(state, id, o);
SPECIAL_HANDLERS.depth_revolution = (state, id, o) => resolveRevolution(state, id, o);

function pushPending(state: GameState, id: string, event: string, title: string, text: string): void {
  const wp = state.politics!;
  const e = EVENT_BY_ID[event];
  const p: PendingEvent = { uid: wp.nextUid++, country: id, event, title, text, province: null, day: state.day, deadline: state.day + 30, options: e.options.map((o) => ({ id: o.id, text: o.text })) };
  wp.pending.push(p);
  pushEvent(state, { day: state.day, country: id, kind: 'event_pending', text: `${title}: your decision is needed.` });
}

// ---------------------------------------------------------------- AI reforms (rare)

/** AI: only military and interim governments, when stable, sometimes start the promised return to elections (1% a month). */
function aiReform(state: GameState, id: string, pol: PoliticsState, rng: RngState): void {
  const gov = pol.gov!;
  if (gov.reform || (gov.type !== 'military' && gov.type !== 'interim')) return;
  if (pol.stability < 50 || nextFloat(rng) >= 0.01) return;
  const target = gov.type === 'military' ? 'dominant_party' : 'presidential';
  const pv = previewReform(state, id, target);
  if (pv?.allowed) beginReform(state, id, target, false);
}

/** Rework 6d: an AI ruling party with a long, big majority sometimes takes up its own reform offer (only if every check passes; see the rule inside). */
function aiReformOffer(state: GameState, id: string, pol: PoliticsState, rng: RngState): void {
  const ps = pol.parties;
  const t = ps?.reformOffer;
  if (!ps || !t) return;
  ps.reformOffer = null;
  // Real constitutions rarely change: the AI only switches between presidential and parliamentary democracy
  // (a monarchy is not abolished, a dominant party does not give up its hold), when calm, now and then.
  const swap = ['presidential', 'parliamentary'];
  if (pol.gov!.reform || !swap.includes(pol.gov!.type) || !swap.includes(t) || pol.stability < DEPTH.aiChoices.reformOfferMinStability) return;
  if (nextFloat(rng) >= DEPTH.aiChoices.reformOfferAccept) return;
  const pv = previewReform(state, id, t);
  if (pv?.allowed) beginReform(state, id, t, false);
}

// ---------------------------------------------------------------- monthly

/** Runs on the 1st for each country (after laws phase in and elections). */
export function depthMonthly(state: GameState, id: string, pol: PoliticsState, mi: number): void {
  if (!pol.gov) setupGov(state, id, pol.govType);
  const gov = pol.gov;
  if (!gov) return;
  const rng = seedRng(hashSeeds(state.seed, mi, state.countries[id].aiSeed, 0x6a6a));
  for (const g of GROUP_IDS) {
    const f = gov.factions[g];
    for (const t of f.terms) t.left -= 1;
    f.terms = f.terms.filter((t) => t.left > 0);
    f.loyalty = loyaltyOf(pol, g);
  }
  updatePositions(state, id, pol);
  partiesMonthly(state, id, pol);
  demandsMonthly(state, id, pol, mi, rng);
  reformMonthly(state, id, pol);
  if (!isPlayer(state, id)) {
    aiReform(state, id, pol, rng);
    aiReformOffer(state, id, pol, rng);
  }

  const busy = isPlayer(state, id) && state.politics!.pending.some((p) => p.country === id && p.event.startsWith('depth_'));
  // Revolution: stability < 20 for 3 months and a strong faction below 25 loyalty.
  const R = DEPTH.revolution;
  gov.lowStab = pol.stability < R.stabilityBelow ? gov.lowStab + 1 : 0;
  if (!busy && gov.lowStab >= R.months && mi >= gov.revoUntil) {
    const g = revolutionFaction(pol);
    if (g) {
      fireRevolution(state, id, g);
      return;
    }
  }
  // Coup.
  const t = GOV_TYPE[gov.type];
  gov.coupChance = coupChance(t?.coupRisk ?? 0.5, gov.factions.military.power, gov.factions.military.loyalty);
  if (!busy && mi >= gov.coupUntil && gov.coupChance > 0 && nextFloat(rng) < gov.coupChance) fireCoup(state, id);
}
