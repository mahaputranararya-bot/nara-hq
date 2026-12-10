// Dev tool: one year as Indonesia with three Desk styles (skip / cheap / fund everything); prints approval,
// growth, deficit and the approval terms that differ most. Usage: npx tsx scripts/desk-report.ts <seed>
import { realWarScenario } from '../tests/helpers/realWorld';
import { createInitialState, queueOrder, runDays, type GameState } from '../src/sim';
import { GROUP_IDS } from '../src/sim/defs';
const seed = Number(process.argv[2] ?? 11);
const fresh = () => createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, 'IDN');
function play(s: GameState, mode: 'skip' | 'middle' | 'full') {
  let growth = 0;
  for (let i = 0; i < 365; i++) {
    if (mode !== 'skip')
      for (const c of s.desk?.cards ?? []) {
        const nd = c.options.filter((o) => !o.default);
        const o = mode === 'full' ? nd[0] : nd[nd.length - 1];
        queueOrder(s, { kind: 'choose_desk_option', country: 'IDN', uid: c.uid, option: o.id });
      }
    runDays(s, 1);
    growth += s.countries.IDN.econ!.growth.actual / 365;
  }
  const pol = s.countries.IDN.pol!;
  const terms: Record<string, number> = {};
  for (const g of GROUP_IDS) for (const t of pol.groups[g].terms) {
    const k = t.key.startsWith('line_') ? 'lines' : t.key.startsWith('event_desk') ? 'desk' : t.key.startsWith('event_') ? 'events' : t.key;
    terms[k] = (terms[k] ?? 0) + pol.groups[g].weight * t.value;
  }
  return { growth, approval: pol.approval, deficit: s.countries.IDN.econ!.deficitPct, terms };
}
const r = { skip: play(fresh(), 'skip'), middle: play(fresh(), 'middle'), full: play(fresh(), 'full') };
for (const m of ["skip","middle","full"] as const) console.log(m, "desk term", (r[m].terms.desk ?? 0).toFixed(1), "events", (r[m].terms.events ?? 0).toFixed(1));
for (const m of ['middle', 'full'] as const) {
  console.log(`${m}: approval ${r[m].approval.toFixed(1)} vs skip ${r.skip.approval.toFixed(1)} (${(r[m].approval - r.skip.approval).toFixed(1)}), growth ${(r[m].growth - r.skip.growth).toFixed(2)}, deficit ${r[m].deficit.toFixed(2)} vs ${r.skip.deficit.toFixed(2)}`);
  const keys = new Set([...Object.keys(r[m].terms), ...Object.keys(r.skip.terms)]);
  console.log('  target terms diff:', [...keys].map((k) => [k, (r[m].terms[k] ?? 0) - (r.skip.terms[k] ?? 0)] as const).filter(([, v]) => Math.abs(v) > 0.2).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
}
