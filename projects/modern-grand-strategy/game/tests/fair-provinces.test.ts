// Rework item 4a/4b: the fairer province set (live in public/data since 4b).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mergeLight, type Unit } from '../scripts/lib/merge';

const root = path.resolve(__dirname, '..');
const load = (f: string) => JSON.parse(readFileSync(path.join(root, f), 'utf8'));
const props = (t: any) => t.objects.provinces.geometries.map((g: any) => g.properties);
const weight = (p: any) => Math.sqrt(p.area / 1e4) + 2 * Math.sqrt((p.population ?? 0) / 1e6);

// Rework 4b: the fair set is live (public/data); the old set's figures are kept here as numbers.
describe('fair province set (live since 4b)', () => {
  const fair = props(load('public/data/provinces.topo.json'));
  const fairCountries = load('public/data/countries.json');
  const pop = new Map<string, number>(fairCountries.countries.map((c: any) => [c.id, c.economy.population]));

  it('has more, more even provinces than the old set (2,476 provinces, 56 with weight > 15)', () => {
    expect(fair.length).toBeGreaterThan(2476);
    expect(Math.max(...fair.map(weight))).toBeLessThan(17);
    expect(fair.filter((p: any) => weight(p) > 15).length).toBeLessThan(56 / 5);
    expect(Math.max(...fair.map((p: any) => p.area))).toBeLessThan(1_000_000);
  });

  it('keeps country totals: province people add up to the national figure', () => {
    const sum = (ps: any[], c: string) => ps.filter((p) => p.owner === c).reduce((s, p) => s + (p.population ?? 0), 0);
    for (const c of ['AUS', 'RUS', 'IDN', 'IND', 'CHN', 'USA', 'DEU']) expect(Math.abs(sum(fair, c) - pop.get(c)!) / pop.get(c)!).toBeLessThan(0.005);
    expect(new Set(fair.map((p: any) => p.owner)).size).toBe(fairCountries.countries.length);
  });

  it('names parts after the unit they come from, unique inside each country', () => {
    const parts = fair.filter((p: any) => p.splitOf);
    expect(parts.length).toBeGreaterThan(300);
    for (const p of parts) expect(p.name.startsWith(p.splitOf + ' (')).toBe(true);
    const keys = fair.map((p: any) => p.owner + '|' + p.name);
    expect(new Set(keys).size).toBe(keys.length);
    expect(fair.some((p: any) => p.name === 'Western Australia (Perth)')).toBe(true);
  });

  it('keeps war-front, Crimea and new-capital provinces whole', () => {
    for (const [owner, name] of [['UKR', 'Donetsk'], ['UKR', 'Crimea'], ['RUS', 'Kursk'], ['PSE', 'Gaza'], ['IDN', 'East Kalimantan']]) {
      const b = fair.find((p: any) => p.owner === owner && p.name === name);
      expect(b, `${owner} ${name}`).toBeTruthy();
      expect(b.splitOf).toBeUndefined();
    }
    const listed = fairCountries.countries.reduce((s: number, c: any) => s + c.provinces.length, 0);
    expect(listed).toBe(fair.length);
  });
});

describe('mergeLight', () => {
  const unit = (index: number, name: string, areaKm2: number, region: string | null = null): Unit => ({
    index, entity: 'X', region, name, areaKm2, centroid: [index, 0], biggestCityPop: 0,
  });
  it('joins a light province to its lightest unprotected land neighbour and names it A–B', () => {
    const units = [unit(0, 'Big', 50000), unit(1, 'Tiny', 100), unit(2, 'Mid', 20000), unit(3, 'Capital', 50)];
    const adj = new Map([
      [0, new Map([[1, 10]])],
      [1, new Map([[0, 10], [2, 10]])],
      [2, new Map([[1, 10], [3, 5]])],
      [3, new Map([[2, 5]])],
    ]);
    const groups = units.map((u) => ({ units: [u.index], name: u.name, region: null, areaKm2: u.areaKm2, centroid: u.centroid as [number, number], biggestCityPop: 0 }));
    const r = mergeLight(units, groups, adj, [2e6, 1000, 5e5, 1e6], (u) => u === 3);
    expect(r.merges).toEqual([{ into: 'Mid', from: 'Tiny', result: 'Mid–Tiny' }]);
    expect(r.groups.map((g) => g.name).sort()).toEqual(['Big', 'Capital', 'Mid–Tiny']);
  });
});
