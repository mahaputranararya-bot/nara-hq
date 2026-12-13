// Stage 4 land war: daily and monthly steps (design §3.6). Runs only when the scenario has the war map.
import type { GroupId } from '../defs';
import { GROUP_IDS } from '../defs';
import { addMod } from '../politics/mods';
import { warLoyalty } from '../politics/depth';
import type { GameState } from '../state';
import { aiDaily, aiMonthly } from './ai';
import { combatDaily } from './combat';
import { activeWars, capitalOf } from './map';
import { MIL, NUCLEAR, UNITS } from './rules';
import { costUnits, manpowerCap, newDivision, occupiedTaxLoss, refreshSupply } from './setup';
import { relationsMonthly, warScore } from './war';
import { refreshSeaAir } from './battles';

export { setupMilitary, manpowerCap, costUnits, occupiedTaxLoss, refreshSupply } from './setup';
export { computeSupply, findPath, buildMilMap, enemyMap, capitalOf } from './map';
export { battleDay, simulateBattle, attackPower, defencePower } from './combat';
export { battleWhy, frontPairs, attackArrows, seaAirBalance } from './battles';
export { warScoreParts, scoreFormula, goalProvinces, warScore, scoreFor, relation, declareWar, endWar, offerPeace, proposePeace, holderSide, aiAccepts, militaryAllies, atWarWith } from './war';
export { applyMilitaryOrder, recruit, type MilitaryOrder } from './orders';
export { UNITS, TERRAIN, MIL, NUCLEAR } from './rules';

export function militaryDaily(state: GameState): void {
  const mil = state.military;
  if (!mil) return;
  // Recruits finish.
  if (mil.recruiting.length) {
    for (const r of mil.recruiting) {
      if (r.built) continue;
      r.daysLeft -= 1;
      if (r.daysLeft > 0) continue;
      r.built = true;
      const p = state.provinces[r.prov]?.controller === r.country ? r.prov : capitalOf(state, r.country);
      if (p !== null) newDivision(state, r.country, r.type, p);
    }
    mil.recruiting = mil.recruiting.filter((x) => !x.built || x.monthsToPay > 0);
  }
  const wars = activeWars(state);
  if (wars.length === 0 && !mil.divisions.some((d) => d.path.length > 0)) return;
  if (state.day % 7 === 0) {
    refreshSupply(state);
    refreshSeaAir(state);
  }
  aiDaily(state);
  combatDaily(state);
  // Player offers expire (declined).
  if (mil.offers.length) mil.offers = mil.offers.filter((o) => state.day - o.day <= MIL.offerExpiryDays);
}

/** After the monthly economy (the 1st): money, manpower, equipment, occupation, casualties, AI peace. */
export function militaryMonthly(state: GameState): void {
  const mil = state.military;
  if (!mil) return;
  // Rework 8: war score history (chart in the War panel).
  for (const { mil: m } of activeWars(state)) {
    const h = (m.hist ??= []);
    h.push(Math.round(warScore(state, m) * 10) / 10);
    if (h.length > 120) h.splice(0, h.length - 120);
    let heldA = 0;
    let heldB = 0;
    for (const p of state.provinces) {
      if (p.owner === p.controller) continue;
      if (m.sideB.includes(p.owner) && m.sideA.includes(p.controller)) heldA++;
      else if (m.sideA.includes(p.owner) && m.sideB.includes(p.controller)) heldB++;
    }
    const sn = (m.snap ??= []);
    sn.push({ heldA, heldB, lossA: Math.round(m.lossA ?? 0), lossB: Math.round(m.lossB ?? 0) });
    if (sn.length > 13) sn.splice(0, sn.length - 13);
  }
  const ids = Object.keys(mil.countries).sort();
  for (const c of ids) {
    const cm = mil.countries[c];
    const econ = state.countries[c]?.econ;
    const pol = state.countries[c]?.pol;
    if (!econ) continue;
    // Funding and equipment (§3.6, readiness indicator = equipment target).
    const units = costUnits(state, c);
    const money = econ.lines.def_army.general + econ.lines.def_procurement.general + cm.pay;
    cm.funding = units > 0 ? money / (units * cm.unitPrice) : 1;
    const readiness = econ.indicators.military_readiness.value;
    const eqT = Math.max(0.05, Math.min(1, (readiness / 100) * Math.min(1.2, cm.funding)));
    // Manpower refill and reinforcements.
    const cap = manpowerCap(state, c);
    cm.manpower = Math.min(cap, cm.manpower + cap * MIL.manpowerRefill);
    for (const d of mil.divisions) {
      if (d.country !== c) continue;
      d.eq += (eqT - d.eq) / 3;
      if (d.str < 1 && (mil.supply[c]?.[d.prov] ?? 1) > 0.3) {
        const need = (1 - d.str) * UNITS[d.type].soldiers;
        const got = Math.min(need, cm.manpower * 0.5);
        cm.manpower -= got;
        d.str += got / UNITS[d.type].soldiers;
      }
    }
    // Recruitment instalments for next month, reparations.
    cm.pay = 0;
    for (const r of mil.recruiting) {
      if (r.country !== c || r.monthsToPay <= 0) continue;
      cm.pay += r.payPerMonth;
      r.monthsToPay -= 1;
    }
    for (const rp of cm.reparations) {
      econ.eventCost = (econ.eventCost ?? 0) + rp.perMonth;
      rp.monthsLeft -= 1;
    }
    cm.reparations = cm.reparations.filter((x) => x.monthsLeft > 0);
    // Occupation: tax lost (owner) and gained (occupier), relative to the start.
    let gain = 0;
    for (const [k, o] of Object.entries(mil.occupation)) {
      const p = state.provinces[Number(k)];
      if (p.controller === c) gain += ((p.econ?.gdp ?? 0) * 0.15 * MIL.occupierTaxShare * (1 - o.resistance / 100)) / 12;
    }
    econ.mil = { pay: cm.pay, taxLost: Math.max(-cm.occLoss0, Math.min(0.95, occupiedTaxLoss(state, c) - cm.occLoss0)), taxGain: gain - (cm.occGain0 ??= gain) };
    // Casualties lower approval (fades over 6 months).
    if (pol && cm.lossesMonth > 0 && econ.pop > 0) {
      const v = -Math.min(MIL.casualtyApprovalCap, (MIL.casualtyApproval * cm.lossesMonth) / econ.pop);
      for (const g of GROUP_IDS as GroupId[]) addMod(pol, 'war_losses', 'War casualties', g, v, 6);
    }
    // Rework 6d (design §4.8): war losses lower military loyalty, gains raise it.
    let held = 0;
    let taken = 0;
    for (const k of Object.keys(mil.occupation)) {
      const p = state.provinces[Number(k)];
      if (p.owner === c && p.controller !== c) held++;
      else if (p.controller === c && p.owner !== c) taken++;
    }
    if (pol?.gov && cm.held !== undefined && cm.taken !== undefined) {
      const soldiers = econ.armedForces ?? 0;
      warLoyalty(pol, held - cm.held, taken - cm.taken, soldiers > 0 ? cm.lossesMonth / soldiers : 0);
    }
    cm.held = held;
    cm.taken = taken;
    cm.lossesMonth = 0;
  }
  // Resistance in occupied provinces; revolts when nobody guards them.
  for (const k of Object.keys(mil.occupation).sort((a, b) => Number(a) - Number(b))) {
    const o = mil.occupation[k];
    const p = state.provinces[Number(k)];
    const guards = mil.divisions.filter((d) => d.prov === Number(k) && d.country === p.controller).length;
    o.resistance = Math.max(0, Math.min(100, o.resistance + MIL.resistancePerMonth - MIL.resistancePerGarrison * guards));
    const ownerAtWar = activeWars(state).some(({ mil: m }) => (m.sideA.includes(p.owner) && m.sideB.includes(p.controller)) || (m.sideB.includes(p.owner) && m.sideA.includes(p.controller)));
    if (o.resistance >= MIL.revoltAt && guards === 0 && ownerAtWar) {
      p.controller = p.owner;
      delete mil.occupation[k];
    }
  }
  // Nuclear deterrence: world tension rises when a nuclear-armed state loses much of its land.
  let crisis = false;
  for (const n of NUCLEAR) if (occupiedTaxLoss(state, n) > 0.3) crisis = true;
  mil.tension = Math.max(0, Math.min(100, mil.tension + (crisis ? 10 : -2)));
  relationsMonthly(state);
  aiMonthly(state);
}
