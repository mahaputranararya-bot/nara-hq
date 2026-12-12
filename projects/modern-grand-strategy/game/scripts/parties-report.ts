// Rework 6b: parties report. `npx tsx scripts/parties-report.ts [seed] [years]`: start parties of a few countries,
// then an all-countries run counting elections and ruling-party changes in democracies.
import { createInitialState, tick } from '../src/sim';
import { realScenario } from '../tests/helpers/realWorld';
import { coalitionSeats, partyName } from '../src/sim/politics/parties';

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 10);
const s = createInitialState(realScenario(), seed, null);
const show = (id: string) => {
  const pol = s.countries[id].pol!;
  const ps = pol.parties;
  if (!ps) return console.log(id, pol.gov?.type, 'no parties');
  console.log(`${id} ${pol.gov!.type} gov ${pol.gov!.govPos.map((x) => x.toFixed(0))} ruling ${ps.ruling} coalition ${ps.coalition.join('+')} ${coalitionSeats(ps)}/${ps.seats}`);
  for (const p of ps.list) console.log(`   ${partyName(p).padEnd(28)} ${p.colour} [${p.pos.join(', ')}] ${p.share.toFixed(1)}% ${p.seats}`);
};
for (const id of ['IDN', 'USA', 'DEU', 'IND', 'RUS', 'IRN', 'GBR', 'BRA']) show(id);
let elections = 0;
const startRuling: Record<string, string> = {};
for (const [id, c] of Object.entries(s.countries)) if (c.pol?.parties) startRuling[id] = c.pol.parties.ruling;
const t0 = Date.now();
for (let d = 0; d < years * 365; d++) tick(s);
let changes = 0;
let dems = 0;
let changedCountries = 0;
let nan = 0;
let electionsHeld = 0;
for (const c of Object.values(s.countries)) {
  const pol = c.pol;
  if (!pol?.parties) continue;
  for (const p of pol.parties.list) if (!Number.isFinite(p.share) || !Number.isFinite(p.seats)) nan++;
  if (pol.gov?.type && ['parliamentary', 'presidential', 'constitutional_monarchy'].includes(pol.gov.type)) {
    dems++;
    changes += pol.parties.changes;
    electionsHeld += pol.election?.held ?? 0;
    if (pol.parties.changes > 0) changedCountries++;
  }
}
elections = s.politics!.stats.elections;
console.log(`${years} years, seed ${seed}: ${(Date.now() - t0) / 1000}s; elections ${elections}; free democracies ${dems}, elections there ${electionsHeld}, ruling party changes ${changes} (${((100 * changes) / Math.max(1, electionsHeld)).toFixed(0)}% of elections), countries with a change ${changedCountries}; NaN ${nan}`);
for (const id of ['IDN', 'USA', 'DEU', 'GBR']) show(id);
