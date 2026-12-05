// Dev tool: 10 years, all countries, Stage 3 politics on. Usage: npx tsx scripts/politics-report.ts <seed> [off]
import { realScenario } from '../tests/helpers/realWorld';
import { createInitialState, tick } from '../src/sim';
const seed = Number(process.argv[2] ?? 1);
const off = process.argv[3] === 'off';
const s = createInitialState({ ...realScenario(), options: { politics: !off } }, seed, 'IDN');
const perYear: number[] = [];
let maxEv = 0;
const growthBad: string[] = [];
for (let d = 0; d < 3653; d++) {
  const r = tick(s);
  if (r.newMonth) for (const p of [...(s.politics?.pending ?? [])]) s.orders.push({ kind: 'choose_event_option', country: p.country, uid: p.uid, option: p.options[0].id });
  if (r.newYear) {
    perYear.push(s.politics!.stats.events);
    for (const [id, c] of Object.entries(s.countries)) if (c.econ) { const g = c.econ.lastYearGrowth!; if (g < -5 || g > 9) growthBad.push(`${id} ${g.toFixed(1)}`); }
  }
  for (const c of Object.values(s.countries)) maxEv = Math.max(maxEv, c.pol?.ev?.count ?? 0);
}
console.log('stats', s.politics!.stats, 'events per year (cumulative)', perYear, 'max/country-year', maxEv);
console.log('growthBad', growthBad.join(' '));
const bad: string[] = [];
for (const [id, c] of Object.entries(s.countries)) {
  if (!c.econ || !c.pol || c.econ.wars.length > 0) continue;
  const p = c.pol; const start = p.democracy ? 50 : p.stability0; const main = p.democracy ? p.approval : p.stability;
  const lab = `${id} ${p.democracy ? 'A' : 'S'} ${start.toFixed(0)}->${main.toFixed(0)}`;
  if (start >= 35 && start <= 65) { if (main < 35 || main > 70) bad.push(lab); } else if (!(main >= 35 && main <= 65) && Math.abs(main - start) > 15) bad.push(lab);
}
console.log('mainScoreBad', bad.join(' '));
for (const id of ['QAT', 'SAU', 'KWT', 'ARE', 'OMN', 'BHR', 'BRN', 'LBY', 'IRQ', 'IDN', 'USA']) { const c = s.countries[id]; console.log(id, 'stab', c.pol!.stability0.toFixed(0), '->', c.pol!.stability.toFixed(1), 'appr', c.pol!.approval.toFixed(1), c.pol!.leader?.name, c.pol!.election?.held, c.pol!.election?.lost); }
for (const id of ['QAT', 'SAU', 'BRN', 'OMN', 'KWT']) { const p = s.countries[id].pol!; console.log(id, 'rents', p.resourceRents, p.stabilityTerms.map((t) => `${t.key} ${t.value.toFixed(1)}`).join(', '), '| groups', Object.entries(p.groups).map(([g, x]) => `${g} ${x.approval.toFixed(0)}`).join(' ')); }
