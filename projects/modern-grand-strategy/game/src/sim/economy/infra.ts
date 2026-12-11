// Rework 3a (design v0.3 §2.2, §2.4): five infrastructure kinds per province, grown only by buildings,
// kept in shape by maintenance from the budget. Province infrastructure (the old single 1–10 number)
// is the average of the five effective levels, so the old formulas keep working.

import { BUILDING_RULES, INFRA_KINDS, PROJECT_BY_ID, type InfraKind } from '../defs';
import type { GameState } from '../state';
import { clamp } from '../util';
import type { EconomyState, ProvinceEconomy } from './types';

const M = BUILDING_RULES.maintenance;

export function kindRecord(v: number): Record<InfraKind, number> {
  return { transport: v, power: v, water: v, digital: v, social: v };
}

/** Effective level of a kind: built level × condition. */
export function effectiveKind(pe: ProvinceEconomy, k: InfraKind): number {
  return pe.kinds[k] * pe.cond[k];
}

/** Province infrastructure from the five kinds (minus war damage), 1–10. */
export function provinceInfraFromKinds(pe: ProvinceEconomy): number {
  let s = 0;
  for (const k of INFRA_KINDS) s += effectiveKind(pe, k);
  return clamp(s / INFRA_KINDS.length - pe.warDamage, 1, 10);
}

export function recomputeInfra(pe: ProvinceEconomy): void {
  pe.infra = provinceInfraFromKinds(pe);
}

/** Adds infrastructure points to one kind ('all' = every kind gets the points). Levels stay 0–10. */
export function addKindPoints(pe: ProvinceEconomy, kind: InfraKind | 'all', pts: number): void {
  const ks = kind === 'all' ? INFRA_KINDS : [kind];
  for (const k of ks) pe.kinds[k] = clamp(pe.kinds[k] + pts, 0, 10);
  recomputeInfra(pe);
}

/** Events and Desk cards that change "province infrastructure" by `pts` change every kind by `pts`. */
export function addProvinceInfra(pe: ProvinceEconomy, pts: number): void {
  addKindPoints(pe, 'all', pts);
}

/**
 * Splits a single infrastructure number into five kinds (design v0.3 §2.8, estimated): transport = power =
 * infra; water, digital and social lean on the national food security, education (+ urban share) and health
 * indexes, then are shifted so the average of the five is the old number.
 */
export function splitInfra(infra: number, urban: number, econ: EconomyState | undefined): Record<InfraKind, number> {
  const ind = (k: 'food_security' | 'education' | 'health') => econ?.indicators?.[k]?.value ?? 50;
  const w = infra + (ind('food_security') - 50) / 20;
  const d = infra + (ind('education') - 50) / 20 + (urban - 0.5) * 2;
  const so = infra + (ind('health') - 50) / 20;
  const shift = (3 * infra - (w + d + so)) / 3;
  return {
    transport: clamp(infra, 0, 10),
    power: clamp(infra, 0, 10),
    water: clamp(w + shift, 0.5, 10),
    digital: clamp(d + shift, 0.5, 10),
    social: clamp(so + shift, 0.5, 10),
  };
}

/** Gives every province its five kinds (new games, and old saves without them). */
export function setupInfraKinds(state: GameState, force = false): void {
  for (const p of state.provinces) {
    const pe = p.econ;
    if (!pe || (pe.kinds && !force)) continue;
    const econ = p.owner ? state.countries[p.owner]?.econ : undefined;
    pe.kinds = splitInfra(pe.infra, pe.urban, econ);
    pe.cond = kindRecord(1);
    pe.buildings ??= {};
    pe.infra = provinceInfraFromKinds(pe);
    if (!pe.estimated.includes('infrastructure kinds')) pe.estimated.push('infrastructure kinds');
  }
}

/** Building slots of a province (§2.3): 3 + people in millions + area / 50,000 km², max 12. */
export function provinceSlots(pe: ProvinceEconomy): number {
  const S = BUILDING_RULES.slots;
  return Math.min(S.max, S.base + Math.floor((pe.pop / 1e6) * S.perMillionPeople) + Math.floor(pe.areaKm2 / S.perAreaKm2));
}

/** Building types that use a slot here (finished, or under construction). */
export function usedSlotTypes(state: GameState, country: string, province: number): Set<string> {
  const pe = state.provinces[province].econ;
  const set = new Set<string>();
  if (pe) for (const [t, l] of Object.entries(pe.buildings)) if (l > 0) set.add(t);
  for (const p of state.projects) if (p.province === province && p.country === country && p.status === 'building' && !p.site) set.add(p.type);
  return set;
}

/** Upkeep a month needed for the starting stock of one kind (US$). */
export function stockUpkeepMonth(econ: EconomyState, k: InfraKind): number {
  let share0 = 0;
  for (const id of M.lines[k]) share0 += econ.lines[id]?.share0 ?? 0;
  return (M.stockShare * share0 * econ.gdp) / 100 / 12;
}

/**
 * Monthly maintenance (§2.4), after the budget is computed: per kind, f = money in the kind's lines ÷
 * upkeep needed (max 1). Condition falls 3% × (1 − f) a month, recovers 2% a month when f = 1.
 */
export function maintenanceMonth(state: GameState, id: string, econ: EconomyState): void {
  const buildUpkeep = kindRecord(0);
  for (const p of state.projects) {
    if (p.country !== id || p.status !== 'open') continue;
    const kind = PROJECT_BY_ID[p.type]?.kind;
    if (!kind) continue;
    if (kind === 'all') for (const k of INFRA_KINDS) buildUpkeep[k] += p.upkeepPerYear / 12 / INFRA_KINDS.length;
    else buildUpkeep[kind] += p.upkeepPerYear / 12;
  }
  const maint = {} as Record<InfraKind, { needed: number; money: number; f: number }>;
  for (const k of INFRA_KINDS) {
    const needed = stockUpkeepMonth(econ, k) + buildUpkeep[k];
    let money = 0;
    for (const l of M.lines[k]) money += econ.lines[l]?.money ?? 0;
    const f = needed > 0 ? Math.min(1, money / needed) : 1;
    maint[k] = { needed, money, f };
  }
  econ.maint = maint;
  for (const i of econ.provinces) {
    const pe = state.provinces[i].econ;
    if (!pe) continue;
    for (const k of INFRA_KINDS) {
      const f = maint[k].f;
      if (f >= 0.999) pe.cond[k] = Math.min(1, pe.cond[k] + M.recoverPerMonth);
      else pe.cond[k] = Math.max(M.minCondition, pe.cond[k] - M.decayPerMonth * (1 - f));
    }
  }
}
