// Dev tool (rework 3c): building balance. Part 1: previews (cost, GDP gain, payback, upkeep) for Indonesia,
// and the gain of each level of a railway in West Java. Part 2: 10 years with AI countries only (who
// builds how much, the GDP it adds, maintenance share of spending, indicator bonuses, condition).
// Usage: npx tsx scripts/buildings-report.ts [seed] [years]
import { findProv } from '../tests/helpers/names';
import { realScenario } from '../tests/helpers/realWorld';
import { createInitialState, previewBuilding, tick, PROJECTS, INFRA_KINDS } from '../src/sim';
import { addKindPoints } from '../src/sim/economy/infra';
const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 10);
const bn = (v: number) => (v / 1e9).toFixed(2);
const yrs = (v: number | null) => (v === null ? 'never' : v.toFixed(1));

// ---- Part 1: previews
{
  const s = createInitialState(realScenario(), seed, 'IDN');
  const prov = (n: string) => findProv(s, 'IDN', n);
  for (const name of ['West Java', 'Central Java', 'East Nusa Tenggara']) {
    const i = prov(name);
    console.log(`\n== ${name} (GDP $${bn(s.provinces[i].econ!.gdp)} bn) type: cost bn | gain bn/yr | GDP payback | tax payback | upkeep M/yr | indicators`);
    for (const def of PROJECTS) {
      if (!['transport', 'power', 'water', 'digital', 'social'].includes(def.category)) continue;
      const p = previewBuilding(s, 'IDN', def.id, i);
      if (!p) continue;
      const ind = p.effects.filter((e) => / index points/.test(e.text)).map((e) => `${e.label} ${e.value.toFixed(2)}`).join(' ');
      console.log(`  ${def.id.padEnd(18)} ${bn(p.cost).padStart(6)} | ${bn(p.gdpGainPerYear).padStart(6)} | ${yrs(p.paybackGdpYears).padStart(6)} | ${yrs(p.paybackTaxYears).padStart(6)} | ${(p.upkeepPerYear / 1e6).toFixed(0).padStart(5)} | ${ind}`);
    }
  }
  const wj = prov('West Java');
  const pe = s.provinces[wj].econ!;
  console.log('\n== Railway levels in West Java: level, cost bn, gain bn/yr, gain per $ spent, GDP payback');
  for (let l = 1; l <= 5; l++) {
    pe.buildings.railway = l - 1;
    const p = previewBuilding(s, 'IDN', 'railway', wj)!;
    console.log(`  L${p.level} ${bn(p.cost)} ${bn(p.gdpGainPerYear)} ${(p.gdpGainPerYear / p.cost).toFixed(3)} ${yrs(p.paybackGdpYears)}`);
    addKindPoints(pe, 'transport', PROJECTS.find((d) => d.id === 'railway')!.infraPoints);
  }
  delete pe.buildings.railway;
  console.log('\n== Hospitals stacked: indicator bonus of each new hospital in a different Indonesian province');
  const econ = s.countries.IDN.econ!;
  const big = [...econ.provinces].sort((a, b) => s.provinces[b].econ!.gdp - s.provinces[a].econ!.gdp).slice(0, 10);
  const out: string[] = [];
  for (const i of big) {
    const p = previewBuilding(s, 'IDN', 'hospital', i)!;
    const h = p.effects.find((e) => e.label === 'Health');
    out.push((h?.value ?? 0).toFixed(2));
    econ.indicators.health.bonus += h?.value ?? 0;
  }
  console.log('  ', out.join(', '), `total ${econ.indicators.health.bonus.toFixed(1)}`);
}

// ---- Part 2: 10 years, AI only
{
  const s = createInitialState(realScenario(), seed, null);
  const gdp0: Record<string, number> = {};
  for (const [id, c] of Object.entries(s.countries)) if (c.econ) gdp0[id] = c.econ.gdp;
  let opened = 0;
  for (let d = 0; d < Math.round(365.25 * years); d++) {
    const r = tick(s);
    if (r.newYear) {
      const open = s.projects.filter((p) => p.status === 'open').length;
      console.log(`year ${Math.round(d / 365)}: buildings opened ${open - opened}, under construction ${s.projects.filter((p) => p.status === 'building').length}`);
      opened = open;
    }
  }
  const byType: Record<string, number> = {};
  for (const p of s.projects) if (p.status === 'open') byType[p.type] = (byType[p.type] ?? 0) + 1;
  console.log('by type', Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  const rows = Object.entries(s.countries).filter(([, c]) => c.econ).map(([id, c]) => {
    const e = c.econ!;
    const ps = s.projects.filter((p) => p.country === id && p.status === 'open');
    const gain = ps.reduce((a, p) => a + p.gainPerYear, 0);
    const spent = ps.reduce((a, p) => a + p.totalCost, 0);
    const need = e.maint ? INFRA_KINDS.reduce((a, k) => a + e.maint![k].needed, 0) : 0;
    const bUp = ps.reduce((a, p) => a + p.upkeepPerYear / 12, 0);
    let minCond = 1;
    for (const i of e.provinces) for (const k of INFRA_KINDS) minCond = Math.min(minCond, s.provinces[i].econ?.cond?.[k] ?? 1);
    const ind = Object.fromEntries(Object.entries(e.indicators).filter(([, v]) => v.bonus > 0.05).map(([k, v]) => [k, +v.bonus.toFixed(1)]));
    return { id, n: ps.length, gainPct: (gain / e.gdp) * 100, spentPct: (spent / e.gdp) * 100, maintPct: e.spending.total > 0 ? (need / e.spending.total) * 100 : 0, buildUpPct: e.spending.total > 0 ? (bUp / e.spending.total) * 100 : 0, minCond, ind, grow: (Math.pow(e.gdp / gdp0[id], 1 / years) - 1) * 100 };
  });
  const avg = (k: 'n' | 'gainPct' | 'spentPct' | 'maintPct' | 'buildUpPct') => rows.reduce((a, r) => a + r[k], 0) / rows.length;
  console.log(`countries ${rows.length}: avg buildings ${avg('n').toFixed(1)}, gain ${avg('gainPct').toFixed(2)}% of GDP, spent ${avg('spentPct').toFixed(2)}% of GDP, maintenance needed ${avg('maintPct').toFixed(1)}% of spending (of which new buildings ${avg('buildUpPct').toFixed(2)}%)`);
  console.log('worn (min condition < 0.6):', rows.filter((r) => r.minCond < 0.6).map((r) => `${r.id} ${r.minCond.toFixed(2)}`).join(' ') || 'none');
  const top = [...rows].sort((a, b) => b.gainPct - a.gainPct).slice(0, 8);
  for (const r of top) console.log(`  ${r.id}: ${r.n} buildings, gain ${r.gainPct.toFixed(2)}% GDP, spent ${r.spentPct.toFixed(2)}%, growth ${r.grow.toFixed(2)}%/yr, ind ${JSON.stringify(r.ind)}`);
  for (const id of ['IDN', 'USA', 'CHN', 'IND', 'DEU', 'NGA', 'BRA']) {
    const r = rows.find((x) => x.id === id);
    if (r) console.log(`  ${id}: ${r.n} buildings, gain ${r.gainPct.toFixed(2)}% GDP, spent ${r.spentPct.toFixed(2)}%, maint ${r.maintPct.toFixed(1)}% of spending, growth ${r.grow.toFixed(2)}%/yr, ind ${JSON.stringify(r.ind)}`);
  }
  console.log('max indicator bonus', Math.max(...rows.flatMap((r) => Object.values(r.ind) as number[])));
}
