// Dev tool (rework 3c): is building worth it for the player? Indonesia, 6 years: (a) builds nothing,
// (b) orders 8 buildings in the first months. Prints GDP, debt, approval, health/education at the end.
// Usage: npx tsx scripts/build-vs-save.ts [seed]
import { findProv } from '../tests/helpers/names';
import { realScenario } from '../tests/helpers/realWorld';
import { createInitialState, queueOrder, runDays } from '../src/sim';
const seed = Number(process.argv[2] ?? 1);
const plan: [string, string][] = [['railway', 'West Java'], ['toll_road', 'Central Java'], ['port', 'East Java'], ['fibre_internet', 'West Java'], ['hospital', 'Central Java'], ['school', 'East Java'], ['irrigation_dam', 'Central Java'], ['logistics_hub', 'North Sumatra']];
for (const build of [false, true]) {
  const s = createInitialState(realScenario(), seed, 'IDN');
  const prov = (n: string) => findProv(s, 'IDN', n);
  let spent = 0;
  const out: string[] = [];
  for (let y = 0; y < 6; y++) {
    if (build) for (const [t, n] of plan) queueOrder(s, { kind: 'start_project', country: 'IDN', type: t, province: prov(n) } as never);
    runDays(s, 365);
    const e = s.countries.IDN.econ!;
    out.push(`y${y + 1} gdp ${(e.gdp / 1e9).toFixed(0)} debt ${e.debtRatio.toFixed(1)}% appr ${s.countries.IDN.pol!.approval.toFixed(1)}`);
  }
  const e = s.countries.IDN.econ!;
  spent = s.projects.filter((p) => p.country === 'IDN' && p.status !== 'cancelled').reduce((a, p) => a + p.paid, 0);
  console.log(build ? 'BUILD' : 'SAVE ', `buildings ${s.projects.filter((p) => p.country === 'IDN' && p.status === 'open').length}, paid $${(spent / 1e9).toFixed(1)} bn, health ${e.indicators.health.value.toFixed(1)}, education ${e.indicators.education.value.toFixed(1)}, energy ${e.indicators.energy_security.value.toFixed(1)}`);
  console.log('   ', out.join(' | '));
}
