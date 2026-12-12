// Rework 6a dev report: 10 years, all countries (AI), counts coups / revolutions / type changes.
// Usage: npx tsx scripts/politics-depth-report.ts [seed] [years]
import { createInitialState, tick, GROUP_IDS } from '../src/sim';
import { realScenario } from '../tests/helpers/realWorld';
import { GOV_TYPE } from '../src/sim/politics/depth';

const seed = Number(process.argv[2] ?? 7);
const years = Number(process.argv[3] ?? 10);
const s = createInitialState(realScenario(), seed, null);
const start: Record<string, string> = {};
for (const [id, c] of Object.entries(s.countries)) if (c.pol?.gov) start[id] = c.pol.gov.type;
const types: Record<string, number> = {};
for (const t of Object.values(start)) types[t] = (types[t] ?? 0) + 1;
console.log('start types', types);
const strain = Object.entries(s.countries).filter(([, c]) => c.pol?.gov).map(([id, c]) => [id, c.pol!.gov!.strain0.toFixed(1), c.pol!.gov!.govPos.map(Math.round).join(','), c.pol!.gov!.socPos.map(Math.round).join(',')]);
console.log('strain0 sample', strain.filter(([id]) => ['IDN', 'USA', 'CHN', 'RUS', 'MLI', 'SAU', 'IRN', 'DEU', 'MMR'].includes(id as string)));
for (let d = 0; d < Math.round(365.25 * years); d++) tick(s);
const st = s.politics!.depth!;
console.log({ coupAttempts: st.coupAttempts, coups: st.coups, revolutions: st.revolutions, reforms: st.reforms, typeChanges: st.typeChanges });
for (const l of st.log) console.log(Math.floor(l.day / 365.25) + 2025, l.country, l.kind, l.from, '->', l.to);
let nan = 0;
const milLoy: number[] = [];
for (const [id, c] of Object.entries(s.countries)) {
  const g = c.pol?.gov;
  if (!g) continue;
  for (const x of GROUP_IDS) if (!Number.isFinite(g.factions[x].loyalty) || !Number.isFinite(g.factions[x].power)) nan++;
  if (!Number.isFinite(g.strain) || !Number.isFinite(c.pol!.stability)) nan++;
  milLoy.push(g.factions.military.loyalty);
  if (g.coupChance > 0.002 || c.pol!.stability < 25) console.log('risk', id, GOV_TYPE[g.type].name, 'stab', c.pol!.stability.toFixed(0), 'mil loy', g.factions.military.loyalty.toFixed(0), 'mil pow', g.factions.military.power.toFixed(2), 'coup/mo', (g.coupChance * 100).toFixed(2) + '%');
}
milLoy.sort((a, b) => a - b);
console.log('NaN', nan, 'military loyalty p10/p50/p90', milLoy[Math.floor(milLoy.length * 0.1)].toFixed(0), milLoy[Math.floor(milLoy.length / 2)].toFixed(0), milLoy[Math.floor(milLoy.length * 0.9)].toFixed(0));
