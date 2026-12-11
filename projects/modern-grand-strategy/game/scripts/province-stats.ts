// Rework item 4a/4b: province size spread of the live (fair) set in public/data, and of the old set in
// data/legacy when it was built with `npx tsx scripts/build-data.ts --legacy` (not committed).
// Usage: npx tsx scripts/province-stats.ts
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const weight = (a: number, p: number) => Math.sqrt(a / 1e4) + 2 * Math.sqrt(p / 1e6);
const q = (xs: number[], ps: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return ps.map((p) => s[Math.floor(p * (s.length - 1))]);
};
const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en') : v.toFixed(2));

function load(file: string) {
  const t = JSON.parse(readFileSync(file, 'utf8'));
  return t.objects.provinces.geometries.map((g: any) => {
    const p = g.properties;
    return { name: p.name as string, owner: p.owner as string, area: p.area as number, pop: (p.population ?? 0) as number, w: weight(p.area, p.population ?? 0) };
  });
}
const sets: [string, string][] = [
  ['old (legacy)', path.join(ROOT, 'data', 'legacy', 'provinces.topo.json')],
  ['live (fair)', path.join(ROOT, 'public', 'data', 'provinces.topo.json')],
];
const P = [0.05, 0.25, 0.5, 0.75, 0.95, 0.99, 1];
for (const [label, file] of sets) {
  if (!existsSync(file)) continue;
  const ps = load(file);
  console.log(`\n## ${label}: ${ps.length} provinces`);
  console.log(`weight   p5/p25/p50/p75/p95/p99/max: ${q(ps.map((p: any) => p.w), P).map(fmt).join(' / ')}`);
  console.log(`area km2 p5/p25/p50/p75/p95/p99/max: ${q(ps.map((p: any) => p.area), P).map(fmt).join(' / ')}`);
  console.log(`people   p5/p25/p50/p75/p95/p99/max: ${q(ps.map((p: any) => p.pop), P).map(fmt).join(' / ')}`);
  console.log(`weight > 9: ${ps.filter((p: any) => p.w > 9).length}; weight > 15: ${ps.filter((p: any) => p.w > 15).length}; weight < 1.2: ${ps.filter((p: any) => p.w < 1.2).length}`);
  console.log(`area > 500,000 km2: ${ps.filter((p: any) => p.area > 5e5).length}; people > 30 million: ${ps.filter((p: any) => p.pop > 3e7).length}`);
  const top = [...ps].sort((a: any, b: any) => b.area - a.area).slice(0, 5);
  console.log(`largest by area: ${top.map((p: any) => `${p.name} (${p.owner}) ${fmt(p.area)}`).join('; ')}`);
  const topP = [...ps].sort((a: any, b: any) => b.pop - a.pop).slice(0, 3);
  console.log(`largest by people: ${topP.map((p: any) => `${p.name} (${p.owner}) ${(p.pop / 1e6).toFixed(1)} M`).join('; ')}`);
  for (const c of ['AUS', 'RUS', 'CAN', 'IDN', 'IND', 'CHN', 'USA', 'BRA', 'DNK', 'DEU', 'FRA', 'GBR', 'NLD', 'SGP']) {
    const cs = ps.filter((p: any) => p.owner === c);
    const ws = cs.map((p: any) => p.w);
    console.log(`  ${c}: ${cs.length} provinces, weight median ${fmt(q(ws, [0.5])[0])}, max ${fmt(Math.max(...ws))}, area max ${fmt(Math.max(...cs.map((p: any) => p.area)))} km2`);
  }
}
