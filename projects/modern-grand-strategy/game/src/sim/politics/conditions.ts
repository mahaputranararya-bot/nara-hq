// Evaluates a Condition (events.md §3) for one country. Unknown keys make the condition false, and the
// event-schema test fails on them, so a typo never silently fires an event everywhere.

import type { GameState } from '../state';
import eidJson from '../../../data/eid.json';
import { dayToDate } from '../calendar';
import type { Condition, Range } from './data';

export const CONDITION_KEYS = [
  'countries', 'notCountries', 'regions', 'democracy', 'govTypes', 'incomeGroups', 'coastal', 'atWar', 'minYear', 'maxYear',
  'date', 'approval', 'stability', 'support', 'growth', 'inflation', 'unemployment', 'deficitPct', 'debtPct', 'oil',
  'resourceRentsPct', 'indicators', 'groups', 'lineCut', 'taxAboveStart', 'flags', 'notFlags', 'minPopulation',
  'projectUnderConstruction', 'eidMonth',
] as const;

/** 'YYYY-MM' months with mudik (the week before Eid al-Fitr, approximate Hijri dates in data/eid.json). */
export const MUDIK_MONTHS: ReadonlySet<string> = new Set(
  (eidJson.eidAlFitr as string[]).map((d) => {
    const [y, m, day] = d.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, day - 7));
    return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
  }),
);

function inRange(v: number, r: Range | undefined): boolean {
  if (!r) return true;
  if (r.below !== undefined && !(v < r.below)) return false;
  if (r.above !== undefined && !(v > r.above)) return false;
  return true;
}

export function checkCondition(state: GameState, id: string, cond: Condition, year: number): boolean {
  const c = state.countries[id];
  const econ = c?.econ;
  const pol = c?.pol;
  if (!econ || !pol) return false;
  for (const key of Object.keys(cond)) if (!(CONDITION_KEYS as readonly string[]).includes(key)) return false;
  if (cond.countries && !cond.countries.includes(id)) return false;
  if (cond.notCountries?.includes(id)) return false;
  if (cond.regions && !cond.regions.includes(pol.region ?? '')) return false;
  if (cond.democracy !== undefined && cond.democracy !== pol.democracy) return false;
  if (cond.govTypes && !cond.govTypes.includes(pol.govType ?? '')) return false;
  if (cond.incomeGroups && !cond.incomeGroups.includes(econ.incomeGroup)) return false;
  if (cond.coastal !== undefined && cond.coastal !== econ.provinces.some((i) => state.provinces[i].econ?.coastal)) return false;
  if (cond.atWar !== undefined && cond.atWar !== econ.wars.length > 0) return false;
  if (cond.minYear !== undefined && year < cond.minYear) return false;
  if (cond.maxYear !== undefined && year > cond.maxYear) return false;
  if (!inRange(pol.approval, cond.approval)) return false;
  if (!inRange(pol.stability, cond.stability)) return false;
  if (!inRange(pol.support, cond.support)) return false;
  if (!inRange(econ.growth.g, cond.growth)) return false;
  if (!inRange(econ.inflation.value, cond.inflation)) return false;
  if (!inRange(econ.unemployment.value, cond.unemployment)) return false;
  if (!inRange(econ.deficitPct, cond.deficitPct)) return false;
  if (!inRange(econ.debtRatio, cond.debtPct)) return false;
  if (!inRange(state.world.oil, cond.oil)) return false;
  if (!inRange(pol.resourceRents ?? 0, cond.resourceRentsPct)) return false;
  if (cond.indicators)
    for (const [k, r] of Object.entries(cond.indicators)) {
      const ind = econ.indicators[k as keyof typeof econ.indicators];
      if (!ind || !inRange(ind.value, r)) return false;
    }
  if (cond.groups)
    for (const [g, r] of Object.entries(cond.groups)) {
      const gs = pol.groups[g as keyof typeof pol.groups];
      if (!gs || !inRange(gs.approval, r)) return false;
    }
  if (cond.lineCut) {
    const l = econ.lines[cond.lineCut.line];
    if (!l || !(l.setting < (l.ref * cond.lineCut.belowRefPct) / 100)) return false;
  }
  if (cond.taxAboveStart)
    for (const [t, pts] of Object.entries(cond.taxAboveStart)) {
      const tx = econ.taxes[t as keyof typeof econ.taxes];
      if (!tx || !(tx.rate - tx.rate0 >= (pts ?? 0))) return false;
    }
  const flags = pol.ev?.flags ?? [];
  if (cond.flags && !cond.flags.every((f) => flags.includes(f))) return false;
  if (cond.notFlags && cond.notFlags.some((f) => flags.includes(f))) return false;
  if (cond.minPopulation !== undefined && econ.pop < cond.minPopulation) return false;
  if (cond.eidMonth !== undefined) {
    const d = dayToDate(state.day);
    if (cond.eidMonth !== MUDIK_MONTHS.has(`${d.year}-${String(d.month).padStart(2, '0')}`)) return false;
  }
  if (cond.projectUnderConstruction && !state.projects.some((p) => p.country === id && p.type === cond.projectUnderConstruction && p.status === 'building'))
    return false;
  return true;
}
