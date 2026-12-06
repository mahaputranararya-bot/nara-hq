// Relations between countries (design §3.5): a sum of labelled parts (blocs, history, government,
// trade, sanctions, war) plus a fading part from recent events (`military.relMod`, 1 point a month back
// to 0). Trade deals and sanctions phase in over months, so relations drift instead of jumping.
// This module is a leaf: it must not import military/war.ts (war.ts imports it).
import { ELECTIONS } from '../politics/data';
import type { GameState } from '../state';
import { clamp, pushTerm, type Term } from '../util';
import { DIPLO } from './rules';
import type { DiplomacyState, Sanction, TradeDeal } from './types';

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Bloc part (§3.5): defence pact 60, military alliance 50, any other shared bloc 25 (the highest counts).
 *  A defence pact made in the game (PACT_…) grows to DIPLO.rel.newPact over a year (Stage 5 fix: no +60 at once). */
export function baseRelation(state: GameState, a: string, b: string): number {
  let base = 0;
  for (const al of state.military?.alliances ?? []) {
    if (!al.members.includes(a) || !al.members.includes(b)) continue;
    const v = al.id.startsWith('PACT_')
      ? DIPLO.rel.newPact * (al.since === undefined ? 1 : ramp(state, al.since, DIPLO.rel.newPactRampDays))
      : al.military
        ? al.members.length === 2 || al.id.includes('_')
          ? 60
          : 50
        : 25;
    base = Math.max(base, v);
  }
  return base;
}

// Provinces one country holds of another outside a war (a frozen conflict after a ceasefire), cached per day.
const occCache = new WeakMap<GameState, { day: number; n: number; m: Map<string, number> }>();
/** How many provinces owned by `owner` are held by `holder`. */
export function heldProvinces(state: GameState, holder: string, owner: string): number {
  let c = occCache.get(state);
  if (!c || c.day !== state.day || c.n !== state.provinces.length) {
    c = { day: state.day, n: state.provinces.length, m: new Map() };
    for (const p of state.provinces) if (p.controller && p.controller !== p.owner) c.m.set(`${p.controller}>${p.owner}`, (c.m.get(`${p.controller}>${p.owner}`) ?? 0) + 1);
    occCache.set(state, c);
  }
  return c.m.get(`${holder}>${owner}`) ?? 0;
}

// ---- fast lookups (rebuilt when deals or sanctions change) ----

interface Index {
  rev: number;
  deals: Map<string, TradeDeal>;
  sanctions: Map<string, Sanction>;
  dealCount: Map<string, number>;
}
const cache = new WeakMap<DiplomacyState, Index>();

export function index(d: DiplomacyState): Index {
  const c = cache.get(d);
  if (c && c.rev === d.rev) return c;
  const ix: Index = { rev: d.rev, deals: new Map(), sanctions: new Map(), dealCount: new Map() };
  for (const t of d.tradeDeals) {
    ix.deals.set(pairKey(t.a, t.b), t);
    ix.dealCount.set(t.a, (ix.dealCount.get(t.a) ?? 0) + 1);
    ix.dealCount.set(t.b, (ix.dealCount.get(t.b) ?? 0) + 1);
  }
  for (const s of d.sanctions) ix.sanctions.set(`${s.by}>${s.target}`, s);
  cache.set(d, ix);
  return ix;
}

export function tradeDeal(state: GameState, a: string, b: string): TradeDeal | undefined {
  return state.diplomacy ? index(state.diplomacy).deals.get(pairKey(a, b)) : undefined;
}

export function sanction(state: GameState, by: string, target: string): Sanction | undefined {
  return state.diplomacy ? index(state.diplomacy).sanctions.get(`${by}>${target}`) : undefined;
}

export function dealCount(state: GameState, c: string): number {
  return state.diplomacy ? (index(state.diplomacy).dealCount.get(c) ?? 0) : 0;
}

/** Linear phase-in 0..1 from `since` over `days` (start-of-game items count as fully in force). */
export function ramp(state: GameState, since: number, days: number): number {
  return clamp((state.day - since) / days, 0, 1);
}

/** 'A' / 'B' sides of active wars with fronts where a and b are enemies / on the same side. */
function warLinks(state: GameState, a: string, b: string): { enemies: boolean; sharedEnemy: boolean } {
  let enemies = false;
  let sharedEnemy = false;
  for (const w of state.wars) {
    const m = w.mil;
    if (!m || m.ended) continue;
    const aA = m.sideA.includes(a);
    const aB = m.sideB.includes(a);
    const bA = m.sideA.includes(b);
    const bB = m.sideB.includes(b);
    if ((aA && bB) || (aB && bA)) enemies = true;
    if ((aA && bA) || (aB && bB)) sharedEnemy = true;
  }
  return { enemies, sharedEnemy };
}

/** A democracy with competitive elections (electoral autocracies hold elections but count as non-democracies here). */
export function freeDemocracy(state: GameState, c: string): boolean | undefined {
  const pol = state.countries[c]?.pol;
  if (!pol) return undefined;
  return pol.democracy && ELECTIONS.countries[c]?.competitive !== false;
}

/** The lasting parts of a relation (no fading part). Without Stage 5 diplomacy: only the bloc part. */
export function structuralTerms(state: GameState, a: string, b: string, opts: { noSanctions?: boolean } = {}): Term[] {
  const terms: Term[] = [];
  pushTerm(terms, 'blocs', 'Alliances and blocs', baseRelation(state, a, b));
  const d = state.diplomacy;
  if (!d) return terms;
  for (const f of d.fixed[pairKey(a, b)] ?? []) pushTerm(terms, f.kind, f.label, f.value);
  const da = freeDemocracy(state, a);
  const db = freeDemocracy(state, b);
  if (da !== undefined && db !== undefined) {
    const R = DIPLO.rel;
    const v = da && db ? R.govBothDemocracies : !da && !db ? R.govBothAutocracies : R.govMixed;
    pushTerm(terms, 'government', da && db ? 'Both democracies' : !da && !db ? 'Similar governments' : 'Different kinds of government', v);
  }
  const deal = tradeDeal(state, a, b);
  if (deal) pushTerm(terms, 'trade', 'Trade deal', DIPLO.rel.tradeDeal * ramp(state, deal.since, DIPLO.rel.tradeRampDays));
  if (!opts.noSanctions) {
    let sv = 0;
    for (const s of [sanction(state, a, b), sanction(state, b, a)]) if (s) sv += DIPLO.rel.sanctions * (s.start ? 1 : ramp(state, s.since, DIPLO.rel.sanctionRampDays));
    pushTerm(terms, 'sanctions', 'Sanctions', sv);
  }
  const w = warLinks(state, a, b);
  if (w.enemies) pushTerm(terms, 'war', 'At war with each other', DIPLO.rel.atWar);
  else {
    if (w.sharedEnemy) pushTerm(terms, 'shared_enemy', 'Fighting on the same side', DIPLO.rel.sharedEnemy);
    // A frozen conflict: one holds the other's land without a war (e.g. after a ceasefire).
    if (heldProvinces(state, a, b) + heldProvinces(state, b, a) > 0) pushTerm(terms, 'occupation', 'Occupied land between us (frozen conflict)', DIPLO.rel.occupiedLand);
  }
  return terms;
}

export function structuralRelation(state: GameState, a: string, b: string, opts: { noSanctions?: boolean } = {}): number {
  let s = 0;
  for (const t of structuralTerms(state, a, b, opts)) s += t.value;
  return s;
}

/** Relation −100…100 between a and b (100 with itself). */
export function relationValue(state: GameState, a: string, b: string): number {
  if (a === b) return 100;
  return clamp(structuralRelation(state, a, b) + (state.military?.relMod[pairKey(a, b)] ?? 0), -100, 100);
}

/** Relation without the sanctions part (used to decide whether to keep or lift sanctions). */
export function relationWithoutSanctions(state: GameState, a: string, b: string): number {
  if (a === b) return 100;
  return clamp(structuralRelation(state, a, b, { noSanctions: true }) + (state.military?.relMod[pairKey(a, b)] ?? 0), -100, 100);
}

/** The "why" of a relation: every part, plus the fading part; they add up to the relation (before the ±100 limit). */
export function relationTerms(state: GameState, a: string, b: string): Term[] {
  const terms = structuralTerms(state, a, b);
  pushTerm(terms, 'recent', 'Recent events (fading)', state.military?.relMod[pairKey(a, b)] ?? 0);
  return terms;
}

/** Adds a one-off change to the fading part (kept inside −100…100 in total). */
export function changeRelationValue(state: GameState, a: string, b: string, delta: number): void {
  if (a === b || !state.military) return;
  const k = pairKey(a, b);
  const base = structuralRelation(state, a, b);
  const cur = base + (state.military.relMod[k] ?? 0);
  const v = clamp(cur + delta, -100, 100) - base;
  if (v === 0) delete state.military.relMod[k];
  else state.military.relMod[k] = v;
}
