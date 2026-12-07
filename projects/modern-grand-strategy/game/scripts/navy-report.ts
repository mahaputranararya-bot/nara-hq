// Dev report for the Stage 6 navy and air force: npx tsx scripts/navy-report.ts <seed> <years>
import { createInitialState, runDays } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';
import { zoneStatus } from '../src/sim/navair';

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 0);
const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true } }, seed, null);
const nav = s.navair!;
const pts = (c: string, k: 'f' | 'w') => (k === 'f' ? nav.fleets : nav.wings).filter((x) => x.country === c).reduce((a, x) => a + x.str, 0);
const show = () => {
  console.log(`day ${s.day}: fleets ${nav.fleets.length}, wings ${nav.wings.length}, zones ${nav.zones.length}, stats ${JSON.stringify(nav.stats)}`);
  for (const c of ['USA', 'CHN', 'RUS', 'UKR', 'GBR', 'IND', 'JPN', 'IDN', 'MYS', 'CUB', 'AUS', 'TUR']) {
    const cn = nav.countries[c];
    const fl = nav.fleets.filter((f) => f.country === c).map((f) => `${nav.zones[f.zone].id}${f.port ? '(port)' : ''}${f.days ? '>' + nav.zones[f.to].id : ''}`);
    console.log(`${c}: navy ${pts(c, 'f').toFixed(2)} (${fl.join(', ')}) q${cn.navyQ.toFixed(2)} fund ${cn.navyFunding.toFixed(2)} | air ${pts(c, 'w').toFixed(2)} in ${nav.wings.filter((w) => w.country === c).length} wings [${nav.wings.filter((w) => w.country === c).map((w) => w.mission + (w.target ? ':' + w.target : '')).join(',')}] q${cn.airQ.toFixed(2)} ad ${cn.ad.toFixed(2)} cut ${cn.adCut} | blockade ${cn.blockade.toFixed(2)} bombed ${cn.bombed.toFixed(2)}`);
  }
  const bs = zoneStatus(s, 'RUS', nav.zones.findIndex((z) => z.id === 'black_sea'));
  console.log('Black Sea for RUS', JSON.stringify(bs));
  const wars = s.wars.filter((w) => w.mil && !w.mil.ended).map((w) => `${w.id}`);
  console.log('wars', wars.join(', '));
};
show();
for (const z of nav.zones) console.log(z.id, z.coast.length, [...new Set(z.coast.map((p) => s.provinces[p].owner))].slice(0, 12).join(' '));
for (let y = 0; y < years; y++) {
  runDays(s, 365);
  show();
  const ukrLost = s.provinces.filter((p) => p.owner === 'UKR' && p.controller !== 'UKR').length;
  console.log('UKR provinces held by others', ukrLost);
}
