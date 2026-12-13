// Rework 7c dev report: air regions in the Russia-Ukraine war and day time. npx tsx scripts/air-report.ts [seed] [days]
import { createInitialState, navair, runDays } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';

const seed = Number(process.argv[2] ?? 1);
const days = Number(process.argv[3] ?? 60);
const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true } }, seed, null);
const nav = s.navair!;
const show = (label: string) => {
  console.log(label);
  const fs = navair.frontScore(s, 'RUS');
  const rs = [...fs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  for (const [r, v] of rs) {
    const fe = navair.regionFE(s, 'RUS', r);
    const ws = navair.wingsOver(s, r).map((w) => `${w.country}:${w.name}:${w.mission}:${navair.wingPower(s, w).toFixed(2)}`);
    console.log(`  ${nav.regions![r].name} (${navair.regionOwner(s, r)}) front ${v} RUS share ${navair.airShare(s, 'RUS', r).toFixed(2)} F ${fe.F.toFixed(2)} E ${fe.E.toFixed(2)} | ${ws.join(', ')}`);
  }
  for (const c of ['RUS', 'UKR']) console.log(`  ${c} wings`, nav.wings.filter((w) => w.country === c).map((w) => `${w.name}@${s.provinces[w.base].econ?.name}:${w.mission}:${nav.regions![navair.wingRegionNow(s, w)]?.name}:${navair.wingPower(s, w).toFixed(2)}`).join(' | '), 'ad', nav.countries[c].ad.toFixed(2), 'adCut', nav.countries[c].adCut);
};
show('start');
const t0 = performance.now();
runDays(s, days);
const ms = (performance.now() - t0) / days;
show(`day ${days}`);
console.log('ms/day', ms.toFixed(1), 'strikes', nav.stats.strikes, 'airDays', nav.stats.airDays);
