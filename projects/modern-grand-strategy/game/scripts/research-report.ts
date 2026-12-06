// Dev report for Stage 6 research: npx tsx scripts/research-report.ts <seed> <years>
// Runs an AI-only world (diplomacy + research on) and prints techs at the start and after each year.
import { createInitialState, runDays, research } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 10);
const watch = (process.argv[4] ?? 'USA,CHN,DEU,JPN,IND,IDN,BRA,NGA,RUS,UKR,TLS').split(',');
const t0 = Date.now();
const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true } }, seed, null);
const r = s.research!;
const count = (c: string) => Object.keys(r.countries[c]?.done ?? {}).length;
console.log(`techs: ${research.TECHS.length}`);
console.log('start:', watch.map((c) => `${c} ${count(c)} (${r.countries[c]?.rp.toFixed(0)} RP)`).join(', '));
const all = Object.keys(r.countries);
const dist = (f: (c: string) => number) => {
  const v = all.map(f).sort((a, b) => a - b);
  return `min ${v[0].toFixed(2)} median ${v[Math.floor(v.length / 2)].toFixed(2)} max ${v[v.length - 1].toFixed(2)}`;
};
console.log('start tech count over countries:', dist(count));
for (let y = 1; y <= years; y++) {
  runDays(s, y % 4 === 0 ? 366 : 365);
  console.log(`year ${2024 + y}: ` + watch.map((c) => `${c} ${count(c)}`).join(' ') + ` | finished worldwide ${r.stats.finished}`);
}
console.log('tech growth effect:', dist((c) => s.countries[c].econ?.tech?.growth ?? 0));
console.log('attack bonus:', dist((c) => s.countries[c].econ?.tech?.attack ?? 0));
for (const c of watch) {
  const e = s.countries[c].econ!;
  const cr = r.countries[c];
  const gained = Object.entries(cr.done).filter(([, d]) => d >= 0).map(([t]) => t);
  console.log(`${c}: RP ${cr.rp.toFixed(1)}, growth ${e.growth.actual.toFixed(2)} (tech ${(e.tech?.growth ?? 0).toFixed(2)}), now ${cr.current}, gained: ${gained.join(' ')}`);
}
const shares = research.TECHS.map((t) => `${t.id} ${(r.share[t.id] * 100).toFixed(0)}%`);
console.log('world GDP share with each tech:', shares.join(', '));
let bad = 0;
for (const c of all) { const e = s.countries[c].econ!; if (![e.gdp, e.growth.g, e.research.perMonth, e.efficiency].every(Number.isFinite)) bad++; }
console.log(`NaN countries: ${bad}; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
