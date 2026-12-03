// Autopilot for computer-run countries (design §3.12). Runs on 1 Jan, 1 Apr, 1 Jul and 1 Oct.
// Countries at war glide their deficit down at half speed and never cut defence (Azalea's default).

import { LINE_RULES, RULES } from '../defs';
import { pushEvent } from '../orders';
import type { GameState } from '../state';
import type { EconomyState, LineState } from './types';

const AP = RULES.economy.autopilot;

/** Extra revenue (% GDP per year) from one more point of a tax at its current rate. */
function marginalPct(econ: EconomyState, tax: 'vat' | 'income'): number {
  const t = econ.taxes[tax];
  const tMax = RULES.economy.taxes[tax].tMax;
  let base = 1;
  if (tax === 'income') base = (100 - econ.unemployment.value) / (100 - econ.unemployment.start);
  return t.k * (1 - (2 * t.rate) / tMax) * base * econ.collection;
}

export function autopilotTarget(econ: EconomyState, monthIdx: number): number {
  const d0 = econ.deficitPct0;
  if (d0 <= AP.deficitTarget) return AP.deficitTarget;
  const speed = econ.wars.length > 0 ? RULES.coderAdditions.warAutopilotSpeed : 1;
  return Math.max(AP.deficitTarget, d0 - (monthIdx / 12) * AP.glidePtsPerYear * speed);
}

export function runAutopilot(state: GameState, id: string, econ: EconomyState, monthIdx: number): void {
  const h = econ.deficitHistory;
  const d3 = (h[h.length - 1] + h[h.length - 2] + h[h.length - 3]) / 3;
  const target = autopilotTarget(econ, monthIdx);
  econ.autopilotTarget = target;
  const atWar = econ.wars.length > 0;
  const speed = atWar ? RULES.coderAdditions.warAutopilotSpeed : 1;
  const minShare = LINE_RULES.autopilotMinShareOfStart;
  const cuttable = (l: LineState) => l.kind === 'discretionary' && !(atWar && l.ministry === 'defence');

  if (d3 > target + AP.deadband) {
    const G = Math.min(d3 - target, AP.maxFixPerQuarter) * speed;
    let taxPart = G * (1 - AP.cutShare);
    // Tax side: VAT first (to 25%), then income tax (to 50%); at most 1 pt a quarter.
    const vat = econ.taxes.vat;
    const inc = econ.taxes.income;
    const tax: 'vat' | 'income' | null = vat.rate < AP.vatMax && vat.rate > 0 ? 'vat' : inc.rate < AP.incomeTaxMax && inc.rate > 0 ? 'income' : null;
    if (tax) {
      const mp = marginalPct(econ, tax);
      const t = econ.taxes[tax];
      const cap = tax === 'vat' ? AP.vatMax : AP.incomeTaxMax;
      if (mp > 0) {
        const step = Math.min(AP.vatStepMax, taxPart / mp, cap - t.rate);
        t.rate += step;
        taxPart -= step * mp;
      }
    }
    // Cuts: same percentage for every eligible line, none below half its start.
    const cut = G * AP.cutShare + Math.max(0, taxPart);
    let room = 0;
    for (const l of Object.values(econ.lines)) if (cuttable(l)) room += l.share;
    if (room > 0) {
      const p = Math.min(1, cut / room);
      for (const l of Object.values(econ.lines)) {
        if (!cuttable(l)) continue;
        const v = Math.max(minShare * l.share0, l.share * (1 - p));
        if (v < l.share) l.share = l.setting = v;
      }
    }
    pushEvent(state, { day: state.day, country: id, kind: 'autopilot', text: `Autopilot: deficit ${d3.toFixed(1)}% → target ${target.toFixed(1)}%, closing ${G.toFixed(2)} pts of GDP` });
  } else if (d3 < target - AP.giveBackBelow) {
    let give = Math.min(AP.giveBackPerQuarter, target - AP.giveBackBelow - d3);
    // 1. Lines below their start, back towards it.
    let gap = 0;
    for (const l of Object.values(econ.lines)) if (l.kind === 'discretionary' && l.share < l.share0) gap += l.share0 - l.share;
    if (gap > 0) {
      const f = Math.min(1, give / gap);
      for (const l of Object.values(econ.lines))
        if (l.kind === 'discretionary' && l.share < l.share0) l.share = l.setting = l.share + (l.share0 - l.share) * f;
      give -= Math.min(give, gap);
    }
    // 2. Taxes back towards their start (VAT, then income tax).
    for (const tax of ['vat', 'income'] as const) {
      const t = econ.taxes[tax];
      if (give <= 0 || t.rate <= t.rate0) continue;
      const mp = marginalPct(econ, tax);
      if (mp <= 0) continue;
      const step = Math.min(AP.vatStepMax, give / mp, t.rate - t.rate0);
      t.rate -= step;
      give -= step * mp;
    }
  }
}
