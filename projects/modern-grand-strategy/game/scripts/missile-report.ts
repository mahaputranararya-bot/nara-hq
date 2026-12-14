// Dev report for rework item 9 (missiles): npx tsx scripts/missile-report.ts <seed> <years>
import { createInitialState, runDays, missiles, military } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 1);
const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, null);
if (process.argv[4] === 'off') delete s.missiles;
const ms = s.missiles ?? { countries: {}, log: [] } as never as NonNullable<typeof s.missiles>;
const show = (c: string) => {
  const m = ms.countries[c];
  const e = s.countries[c].econ!;
  const ad = e.provinces.filter((p) => s.provinces[p].econ?.buildings.air_defence).map((p) => `${s.provinces[p].econ!.name}:${missiles.adLevel(s, p).toFixed(1)}(${Math.round(missiles.coverOf(s, p) * 100)}%)`);
  return `${c} stock ${JSON.stringify(m.stock)} plants ${missiles.plantLevels(s, c).toFixed(1)} made ${m.made} AD ${ad.join(' ')}`;
};
if (s.missiles) { console.log(show('RUS')); console.log(show('UKR')); }
const t0 = Date.now();
for (let y = 0; y < years; y++) {
  for (let q = 0; q < 4; q++) {
    runDays(s, 91);
    const w = s.wars.find((x) => x.id === 'russia-ukraine')?.mil;
    const by = (c: string) => ms.log.filter((r) => r.by === c && s.day - r.day < 91);
    const sum = (l: typeof ms.log) => `${l.length} strikes, ${l.reduce((a, r) => a + r.n, 0)} fired, ${l.reduce((a, r) => a + r.hits, 0)} hits`;
    console.log(`day ${s.day}: RUS ${sum(by('RUS'))} | UKR ${sum(by('UKR'))} | score ${w ? military.warScore(s, w).toFixed(1) : '-'}${w?.ended ? ' ENDED ' + w.ended.deal + ' day ' + w.ended.day : ''} strikeA ${w?.strikeA ?? 0} strikeB ${w?.strikeB ?? 0} seaAir ${(w?.seaAir ?? 0).toFixed(2)}`);
    const kinds: Record<string, number> = {};
    for (const r of ms.log.filter((r) => s.day - r.day < 91)) kinds[`${r.by}>${r.t.kind}${r.t.ref !== undefined && r.t.kind === 'building' ? ':' + r.t.ref : ''}`] = (kinds[`${r.by}>${r.t.kind}${r.t.ref !== undefined && r.t.kind === 'building' ? ':' + r.t.ref : ''}`] ?? 0) + 1;
    console.log('   ', JSON.stringify(kinds));
  }
}
if (s.missiles) { console.log(show('RUS')); console.log(show('UKR')); }
console.log('others striking:', [...new Set(ms.log.map((r) => r.by))].join(','), 'ms/day', ((Date.now() - t0) / (years * 364)).toFixed(1));
console.log(ms.log.slice(-3));
