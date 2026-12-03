// Checks the processed data files in public/data (run `npm run data` to rebuild them).
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CountriesFile, ProvinceProps } from '../src/data/types';

const dir = path.resolve(__dirname, '../public/data');
const topo = JSON.parse(readFileSync(path.join(dir, 'provinces.topo.json'), 'utf8'));
const { countries, blocs } = JSON.parse(readFileSync(path.join(dir, 'countries.json'), 'utf8')) as CountriesFile;
const leadersFile = JSON.parse(readFileSync(path.resolve(__dirname, '../data/leaders.json'), 'utf8'));
const provinces: ProvinceProps[] = topo.objects.provinces.geometries.map((g: any) => g.properties);
const byId = new Map(countries.map((c) => [c.id, c]));

describe('provinces', () => {
  it('has roughly 1,500-2,500 provinces', () => {
    expect(provinces.length).toBeGreaterThanOrEqual(1500);
    expect(provinces.length).toBeLessThanOrEqual(2500);
  });

  it('every province has an owner that is a real country in the data', () => {
    for (const p of provinces) {
      expect(p.owner, `province ${p.id} ${p.name}`).toBeTruthy();
      expect(byId.has(p.owner), `owner ${p.owner} of ${p.name}`).toBe(true);
      if (p.controller) expect(byId.has(p.controller)).toBe(true);
    }
  });

  it('every province has a name, an id equal to its position and a shape', () => {
    topo.objects.provinces.geometries.forEach((g: any, i: number) => {
      expect(g.properties.id).toBe(i);
      expect(g.properties.name.length).toBeGreaterThan(0);
      expect(g.arcs.length).toBeGreaterThan(0);
    });
  });

  it('province names are unique inside each country', () => {
    const seen = new Set<string>();
    for (const p of provinces) {
      const key = `${p.owner}|${p.name}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });

  it('Crimea is owned by Ukraine and controlled by Russia', () => {
    const crimea = provinces.find((p) => p.name === 'Crimea')!;
    expect(crimea.owner).toBe('UKR');
    expect(crimea.controller).toBe('RUS');
  });

  it("each country's province list matches the owners", () => {
    for (const c of countries) for (const pid of c.provinces) expect(provinces[pid].owner).toBe(c.id);
    expect(countries.reduce((s, c) => s + c.provinces.length, 0)).toBe(provinces.length);
  });
});

describe('countries', () => {
  it('has around 200 countries with unique ids', () => {
    expect(countries.length).toBeGreaterThanOrEqual(190);
    expect(new Set(countries.map((c) => c.id)).size).toBe(countries.length);
  });

  it('every country has GDP and population, or an explicit null with a reason', () => {
    for (const c of countries) {
      for (const key of ['population', 'gdpUsd'] as const) {
        const v = c.economy[key];
        if (v === null) {
          expect(c.nullReasons[key], `${c.id} ${key} needs a reason`).toMatch(/\w+/);
        } else {
          expect(typeof v).toBe('number');
          expect(v, `${c.id} ${key}`).toBeGreaterThan(0);
          expect(c.dataYears[key]).toBeGreaterThanOrEqual(2015);
          expect(c.dataYears[key]).toBeLessThanOrEqual(2024);
        }
      }
    }
  });

  it('most countries have real figures (only a handful of nulls)', () => {
    expect(countries.filter((c) => c.economy.population === null).length).toBeLessThanOrEqual(6);
    expect(countries.filter((c) => c.economy.gdpUsd === null).length).toBeLessThanOrEqual(8);
  });

  it('world totals are close to real-world values', () => {
    const pop = countries.reduce((s, c) => s + (c.economy.population ?? 0), 0);
    const gdp = countries.reduce((s, c) => s + (c.economy.gdpUsd ?? 0), 0);
    expect(pop).toBeGreaterThan(7.8e9);
    expect(pop).toBeLessThan(8.4e9);
    expect(gdp).toBeGreaterThan(95e12);
    expect(gdp).toBeLessThan(125e12);
  });

  it('known countries look right', () => {
    const idn = byId.get('IDN')!;
    expect(idn.name).toBe('Indonesia');
    expect(idn.economy.population!).toBeGreaterThan(250e6);
    expect(idn.blocs).toContain('ASEAN');
    expect(byId.get('USA')!.economy.gdpUsd!).toBeGreaterThan(20e12);
    expect(byId.get('AUS')!.economy.population!).toBeLessThan(35e6); // no double counting of territories
    expect(byId.get('FRA')!.name).toBe('France');
    expect(byId.get('KAZ')!.shortName).toBe('Kazakhstan');
  });

  it('neighbouring countries never share a colour', () => {
    for (const c of countries)
      for (const n of c.neighbours) expect(c.colour, `${c.id} vs ${n}`).not.toBe(byId.get(n)!.colour);
  });

  it('every country has a leader entry marked unverified, as of 2025', () => {
    for (const c of countries) {
      expect(c.leader.verified).toBe(false);
      expect(c.leader.as_of).toBe('2025');
      expect(c.leader.title.length).toBeGreaterThan(0);
      expect(c.leader.name === null || typeof c.leader.name === 'string').toBe(true);
    }
  });
});

describe('leaders.json', () => {
  it('only lists real country ids, all unverified and as of 2025', () => {
    for (const [id, l] of Object.entries<any>(leadersFile.leaders)) {
      expect(byId.has(id), id).toBe(true);
      expect(l.verified).toBe(false);
      expect(l.as_of).toBe('2025');
    }
  });
});

describe('alliances and blocs', () => {
  it('members are real countries', () => {
    for (const b of blocs) for (const m of b.members) expect(byId.has(m), `${b.id}: ${m}`).toBe(true);
  });

  it('NATO has 32 members and the EU 27 on 1 January 2025', () => {
    expect(blocs.find((b) => b.id === 'NATO')!.members.length).toBe(32);
    expect(blocs.find((b) => b.id === 'EU')!.members.length).toBe(27);
    expect(new Set(blocs.find((b) => b.id === 'NATO')!.members).size).toBe(32);
  });
});

describe('size budget', () => {
  it('processed data stays under 10 MB', () => {
    const total = ['provinces.topo.json', 'countries.json', 'meta.json'].reduce(
      (s, f) => s + statSync(path.join(dir, f)).size,
      0,
    );
    expect(total).toBeLessThan(10 * 1024 * 1024);
  });
});
