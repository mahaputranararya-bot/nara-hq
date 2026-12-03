// Dev tool: runs every country for 10 years and prints outliers. Usage: npx tsx scripts/sim-report.ts <seed>
import { realScenario } from '../tests/helpers/realWorld';
import { createInitialState, tick } from '../src/sim';
const seed = Number(process.argv[2] ?? 1);
const s = createInitialState(realScenario(), seed, null);
const yearly: Record<string, number[]> = {};
const debts: Record<string, number[]> = {};
for (let d = 0; d < 3653; d++) {
  const r = tick(s);
  if (r.newYear) for (const [id, c] of Object.entries(s.countries)) if (c.econ) { (yearly[id] ??= []).push(c.econ.lastYearGrowth!); (debts[id] ??= []).push(c.econ.debtRatio); }
}
const rows = Object.entries(s.countries).filter(([, c]) => c.econ).map(([id, c]) => {
  const g = yearly[id]; const e = c.econ!;
  return { id, minG: Math.min(...g), maxG: Math.max(...g), d0: e.debtRatio0, d: e.debtRatio, maxUp: Math.max(...debts[id].map((x, i) => i ? x - debts[id][i-1] : x - e.debtRatio0)), infl: e.inflation.value, infl0: e.inflation.start, u: e.unemployment.value, appr: c.pol!.approval, stab: c.pol!.stability, def: e.deficitPct, def0: e.deficitPct0, war: e.wars.length };
});
const bad = rows.filter(r => r.minG < -5 || r.maxG > 9 || (r.d0 < 90 && (r.d > 150 || r.maxUp > 20)) || !Number.isFinite(r.d));
console.log('countries', rows.length, 'bad', bad.length);
for (const r of bad) console.log(JSON.stringify(r, (_k, v) => typeof v === 'number' ? Math.round(v * 10) / 10 : v));
const f = (k: keyof typeof rows[0]) => { const v = rows.map(r => r[k] as number); return [Math.min(...v).toFixed(1), Math.max(...v).toFixed(1)]; };
console.log('minG', f('minG'), 'maxG', f('maxG'), 'debt', f('d'), 'infl', f('infl'), 'u', f('u'), 'appr', f('appr'), 'stab', f('stab'), 'def', f('def'));
const idn = s.countries.IDN; console.log('IDN', idn.econ!.gdp/1e9, idn.econ!.debtRatio, idn.pol!.approval, s.projects.filter(p=>p.country==='IDN').map(p=>[p.type,p.status,p.progress]));
const show = (label: string, list: typeof rows) => console.log(label, list.map(r => `${r.id}(d0 ${r.d0.toFixed(0)} d ${r.d.toFixed(0)} def0 ${r.def0.toFixed(1)} def ${r.def.toFixed(1)} i ${r.infl0.toFixed(1)}->${r.infl.toFixed(1)} u ${r.u.toFixed(1)} a ${r.appr.toFixed(0)} s ${r.stab.toFixed(0)} w${r.war})`).join(' '));
show('lowDebt', rows.filter(r => r.d < -30));
show('bigDef0', rows.filter(r => r.def0 > 10));
show('war', rows.filter(r => r.war));
show('lowAppr', rows.filter(r => r.appr < 35 || r.appr > 65));
show('lowStab', rows.filter(r => r.stab < 20));
show('hiInfl', rows.filter(r => r.infl > 15 || r.u > 25));
