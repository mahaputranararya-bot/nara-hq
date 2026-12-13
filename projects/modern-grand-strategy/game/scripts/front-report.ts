// Dev report: how much the Russia–Ukraine front moves. npx tsx scripts/front-report.ts <player|none> <days> [seed]
import { createInitialState, runDays } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';

const player = process.argv[2] && process.argv[2] !== 'none' ? process.argv[2] : null;
const days = Number(process.argv[3] ?? 180);
const seed = Number(process.argv[4] ?? 1);
const s = createInitialState(realWarScenario(), seed, player);
const ctrl0 = s.provinces.map((p) => p.controller);
const mil = s.military!;
let launched = 0;
const t0 = Date.now();
let changes = 0;
let prev = s.provinces.map((p) => p.controller);
for (let d = 0; d < days; d++) {
  runDays(s, 1);
  for (const dv of mil.divisions) if (dv.path.length && (dv.country === 'RUS' || dv.country === 'UKR')) { const q = dv.path[0]; const c = s.provinces[q].controller; if (c !== dv.country && (c === 'RUS' || c === 'UKR')) launched++; }
  s.provinces.forEach((p, i) => { if (p.controller !== prev[i] && ['RUS', 'UKR'].includes(p.owner)) changes++; });
  prev = s.provinces.map((p) => p.controller);
}
const moved = s.provinces.map((p, i) => [p, i] as const).filter(([p, i]) => p.controller !== ctrl0[i] && ['RUS', 'UKR'].includes(p.owner)).map(([p]) => `${p.econ?.name}:${ctrl0[s.provinces.indexOf(p)]}->${p.controller}`);
const w = s.wars.find((x) => x.mil?.sideA.includes('RUS') || x.mil?.sideB.includes('RUS'));
console.log(`player ${player} seed ${seed} days ${days}: control changes ${changes}, net moved ${moved.length}: ${moved.join(', ')}`);
console.log(`attack-days ${launched}, battles A/B ${w?.mil?.battlesA}/${w?.mil?.battlesB}, stats`, mil.stats, `ms/day ${((Date.now() - t0) / days).toFixed(1)}`);
console.log('RUS divs', mil.divisions.filter((d) => d.country === 'RUS').length, 'UKR divs', mil.divisions.filter((d) => d.country === 'UKR').length);
