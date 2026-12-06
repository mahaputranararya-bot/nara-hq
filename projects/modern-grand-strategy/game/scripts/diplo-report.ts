// Dev report for Stage 5 diplomacy + AI: npx tsx scripts/diplo-report.ts <seed> <years>
// Runs an AI-only world (no player) and prints wars, peace deals, alliances, trade deals and sanctions.
import { createInitialState, runDays, military, diplomacy, dayToDate } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 10);
const t0 = Date.now();
const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true } }, seed, null);
const d = s.diplomacy!;
const nm = (c: string) => s.countries[c]?.econ?.name ?? c;
const date = (day: number) => {
  const x = dayToDate(day);
  return `${x.year}-${String(x.month).padStart(2, '0')}-${String(x.day).padStart(2, '0')}`;
};
let seen = 0;
for (let y = 1; y <= years; y++) {
  runDays(s, y % 4 === 0 ? 366 : 365);
  const items = d.log.filter((x) => x.seq > seen);
  seen = d.logSeq;
  const count = (k: string) => items.filter((x) => x.kind === k).length;
  console.log(
    `year ${2024 + y}: wars declared ${count('war_declared')}, peace ${count('peace')}, justifications ${count('justify')}, alliances ${count('alliance')}, trade deals ${count('trade_deal')}, sanctions ${count('sanctions')}, sanctions lifted ${count('sanctions_lifted')}, incidents ${count('incident')}`,
  );
  for (const x of items) if (['war_declared', 'peace', 'alliance', 'justify', 'sanctions_lifted'].includes(x.kind)) console.log(`   ${date(x.day)} ${x.text}`);
}
console.log('\nAll wars with fronts:');
for (const w of s.wars) {
  if (!w.mil) continue;
  const m = w.mil;
  const end = m.ended ? `ended ${date(m.ended.day)} (${m.ended.deal}${m.ended.winner ? ', winner ' + (m.ended.winner === 'A' ? nm(m.sideA[0]) : nm(m.sideB[0])) : ''})` : 'still going';
  console.log(`  ${w.name}: started ${date(m.startDay)}, ${m.justified ? 'justified' : 'unjustified'}, sides [${m.sideA.join(',')}] vs [${m.sideB.join(',')}], score ${military.warScore(s, m).toFixed(1)}, ${end}`);
}
console.log(`\nAI-declared wars: ${d.aiWars.length}`);
for (const w of d.aiWars) console.log(`  ${date(w.day)} ${nm(w.a)} -> ${nm(w.b)}`);
console.log(`Trade deals in force: ${d.tradeDeals.length}; sanctions in force: ${d.sanctions.length} (start ${d.sanctions.filter((x) => x.start).length}); game-made pacts: ${s.military!.alliances.filter((a) => a.id.startsWith('PACT_')).map((a) => a.members.join('+')).join(', ') || 'none'}`);
const growth = Object.entries(s.countries).filter(([, c]) => c.econ?.diplo).map(([id, c]) => [id, c.econ!.diplo!.growth] as const).sort((a, b) => a[1] - b[1]);
console.log('Diplomacy growth effect, lowest 5:', growth.slice(0, 5).map(([id, g]) => `${id} ${g.toFixed(2)}`).join(', '), '| highest 5:', growth.slice(-5).map(([id, g]) => `${id} ${g.toFixed(2)}`).join(', '));
const threats = Object.entries(d.countries).filter(([, c]) => c.threat >= 1.5).map(([id, c]) => `${id}<-${c.threatFrom}(${c.threat.toFixed(1)})`);
console.log('Threatened (>= 1.5):', threats.length, threats.slice(0, 15).join(' '));
console.log('relations sample: RUS-UKR', diplomacy.relation(s, 'RUS', 'UKR').toFixed(0), 'USA-CHN', diplomacy.relation(s, 'USA', 'CHN').toFixed(0), 'DEU-FRA', diplomacy.relation(s, 'DEU', 'FRA').toFixed(0), 'IDN-MYS', diplomacy.relation(s, 'IDN', 'MYS').toFixed(0));
console.log('stats', d.stats, 'ms', Date.now() - t0);
