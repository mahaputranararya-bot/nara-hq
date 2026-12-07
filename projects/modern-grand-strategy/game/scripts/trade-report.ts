// Dev report for Stage 6 step 3 resources and trade: npx tsx scripts/trade-report.ts <seed> <years> [COUNTRY:resource to ban]
import { createInitialState, queueOrder, runDays, resources as RS, type ResourceId } from '../src/sim';
import { realWarScenario } from '../tests/helpers/realWorld';

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 0);
const ban = process.argv[4];
const player = ban ? ban.split(':')[0] : null;
const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, player);
const res = s.resources!;
const f = (v: number, d = 1) => v.toFixed(d);
const show = (all: boolean) => {
  console.log(`\nday ${s.day}: oil $${f(s.world.oil)}; index ${RS.RES_IDS.map((r, i) => `${r} ${f(res.idx[i], 2)}`).join(', ')}`);
  console.log('world short', RS.RES_IDS.map((r, i) => `${r} ${f(res.worldShort[i] * 100, 2)}%`).join(', '));
  const list = all ? ['IDN', 'SAU', 'RUS', 'UKR', 'TWN', 'CHN', 'USA', 'JPN', 'DEU', 'EGY', 'AUS', 'IND', 'IRN', 'PRK', 'CUB', 'VEN'] : ['IDN', 'CHN', 'RUS', 'UKR', 'EGY', 'TWN'];
  for (const c of list) {
    const cr = res.countries[c];
    const e = s.countries[c].econ!;
    const parts = RS.RES_IDS.map((r, i) => {
      if (cr.prod[i] < 1e-6 && cr.dem[i] < 1e-6) return '';
      const bal = cr.prod[i] - cr.dem[i];
      const p = (bal >= 0 ? cr.to[i][0] : cr.from[i][0])?.[0] ?? '-';
      return `${r} P${f(cr.prod[i], 2)} U${f(cr.dem[i], 2)} ${bal >= 0 ? 'X' : 'M'}${f(bal >= 0 ? cr.exp[i] : cr.imp[i], 2)}>${p}${cr.short[i] > 0.005 ? ` SHORT ${f(cr.short[i] * 100)}%` : ''}${cr.ban[i] ? ' BAN' : ''}`;
    }).filter(Boolean);
    console.log(`${c} g ${f(e.growth.g, 2)} res ${f(e.res?.growth ?? 0, 2)} rev.res ${f((e.revenue.resource * 12) / 1e9, 1)}bn net ${f(cr.net / 1e9, 0)}bn | ${parts.join(' | ')}`);
  }
};
show(true);
if (ban) {
  const [c, r] = ban.split(':');
  queueOrder(s, { kind: 'set_trade_policy', country: c, resource: r as ResourceId, ban: true });
}
for (let y = 0; y < years; y++) {
  for (let q = 0; q < 4; q++) {
    runDays(s, 91);
    if (ban) show(false);
  }
  show(true);
  console.log('wars', s.wars.filter((w) => w.mil && !w.mil.ended).map((w) => w.id).join(', '), '| news', res.news.slice(-6).map((n) => n.text).join(' / '));
}
