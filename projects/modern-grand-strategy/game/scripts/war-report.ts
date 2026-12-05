// Dev report for the Stage 4 land war: npx tsx scripts/war-report.ts <seed> <years>
import { createInitialState, runDays, military } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 10);
const t0 = Date.now();
const s = createInitialState(realWarScenario(), seed, null);
const mil = s.military!;
const watch = ['RUS', 'UKR', 'ISR', 'PSE', 'PRK'];
const line = (label: string) => {
  const parts = [label];
  for (const w of s.wars) if (w.mil) parts.push(`${w.id}: score ${military.warScore(s, w.mil).toFixed(1)}${w.mil.ended ? ' ENDED ' + w.mil.ended.deal : ''} b${w.mil.battlesA}/${w.mil.battlesB}`);
  for (const c of watch) {
    const divs = mil.divisions.filter((d) => d.country === c);
    const cm = mil.countries[c];
    parts.push(`${c} div ${divs.length} str ${(divs.reduce((a, d) => a + d.str, 0)).toFixed(0)} mp ${(cm.manpower / 1000).toFixed(0)}k fund ${cm.funding.toFixed(2)} loss ${(cm.lossesTotal / 1000).toFixed(0)}k appr ${s.countries[c].pol?.approval.toFixed(0)}/${s.countries[c].pol?.stability.toFixed(0)}`);
  }
  const held = s.provinces.map((p, i) => [p, i] as const).filter(([p]) => p.owner !== p.controller).map(([p]) => `${p.econ?.name}:${p.controller}`);
  parts.push('occupied: ' + held.join(', '));
  console.log(parts.join('\n  '));
};
line('start');
for (let m = 1; m <= years * 12; m++) {
  runDays(s, m === 1 ? 31 : 30);
  if (m % 6 === 0 || m <= 3) line(`month ${m}`);
}
console.log('battles', mil.stats, 'ms', Date.now() - t0);
