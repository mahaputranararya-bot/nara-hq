// Dev report for rework 5b resource sites: npx tsx scripts/sites-report.ts <seed> <years>
// Prints world output per resource vs the start, sites below 20% reserve / under 10 years left, prices, AI site builds.
import { createInitialState, runDays, resources as RS } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 10);
const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, null);
const res = s.resources!;
const f = (v: number, d = 2) => v.toFixed(d);
const prod0 = [...res.worldProd];
const siteOut = (r: number) => {
  let v = 0;
  res.sites!.forEach((_, i) => {
    if (RS.RES_INDEX[RS.SITES[i].resource] === r) v += RS.siteOutput(s, i);
  });
  return v;
};
const site0 = RS.RES_IDS.map((_, r) => siteOut(r));
const line = () => {
  const sites = res.sites!;
  let low = 0;
  let under10 = 0;
  let empty = 0;
  let found = 0;
  let built = 0;
  sites.forEach((x, i) => {
    if (x.startReserve && x.reserve !== null && x.discovered && x.level > 0) {
      if (x.reserve < 0.2 * x.startReserve) low++;
      if (x.reserve <= 0.01 * x.startReserve) empty++;
      const y = RS.yearsLeft(s, i);
      if (y !== null && y < 10) under10++;
    }
    if (!RS.SITES[i].discovered && x.discovered) found++;
    if (x.level > (RS.SITES[i].discovered ? RS.SITES[i].startLevel : 0)) built++;
  });
  console.log(
    `day ${s.day} | world output vs start: ${RS.RES_IDS.map((r, i) => `${r} ${f(res.worldProd[i] / prod0[i])}`).join(' ')}`,
  );
  console.log(`  site output vs start: ${RS.RES_IDS.map((r, i) => (site0[i] ? `${r} ${f(siteOut(i) / site0[i])}` : '')).filter(Boolean).join(' ')}`);
  console.log(`  prices: oil $${f(s.world.oil, 1)}; index ${RS.RES_IDS.map((r, i) => `${r} ${f(res.idx[i])}`).join(' ')}`);
  console.log(`  sites < 20% reserve: ${low}, < 10 years left: ${under10}, empty: ${empty}; found by surveys: ${found}; sites upgraded: ${built}; site projects: ${s.projects.filter((p) => p.site).length}`);
};
line();
for (let y = 0; y < years; y++) {
  runDays(s, 365);
  line();
}
