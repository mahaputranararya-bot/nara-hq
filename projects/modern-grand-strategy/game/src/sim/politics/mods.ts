// Fading terms on group approval and stability targets (events, law changes, election honeymoon),
// plus the law terms. approval.ts adds these to the "why" lists (design §3.4.5).

import type { GroupId } from '../defs';
import type { PoliticsState } from '../economy/types';
import { pushTerm, type Term } from '../util';
import type { MoodMod } from './types';

export function addMod(pol: PoliticsState, key: string, label: string, target: MoodMod['target'], value: number, months: number): void {
  if (!Number.isFinite(value) || value === 0) return;
  const m = Math.max(1, Math.round(months));
  (pol.mods ??= []).push({ key, label, target, value, months: m, left: m });
}

/** Terms for one group (or 'stability'): fading mods (summed per label) and laws in force. */
export function extraTerms(pol: PoliticsState, target: GroupId | 'stability'): Term[] {
  const terms: Term[] = [];
  const byLabel = new Map<string, { key: string; v: number }>();
  for (const m of pol.mods ?? []) {
    if (m.target !== target) continue;
    const v = (m.value * m.left) / m.months;
    const cur = byLabel.get(m.label);
    if (cur) cur.v += v;
    else byLabel.set(m.label, { key: m.key, v });
  }
  for (const [label, { key, v }] of byLabel) pushTerm(terms, key, label, v);
  const fx = pol.lawFx;
  if (fx) pushTerm(terms, 'laws', 'Laws in force', target === 'stability' ? fx.stability : (fx.mood[target] ?? 0));
  return terms;
}

/** One month passes: every mod fades by one step; finished ones are removed. */
export function decayMods(pol: PoliticsState): void {
  if (!pol.mods) return;
  for (const m of pol.mods) m.left -= 1;
  pol.mods = pol.mods.filter((m) => m.left > 0);
}
