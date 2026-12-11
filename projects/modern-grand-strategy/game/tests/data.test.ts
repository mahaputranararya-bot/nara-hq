// Checks the processed data files in public/data (run `npm run data` to rebuild them).
import { findProps } from './helpers/names';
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
  // Rework 4b: the fair set (big units cut into parts, tiny ones joined) is live: 2,711 provinces.
  it('has roughly 2,500-3,500 provinces (fair set, design v0.3 §8)', () => {
    expect(provinces.length).toBeGreaterThanOrEqual(2500);
    expect(provinces.length).toBeLessThanOrEqual(3500);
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
          // A GHSL grid sum (used only where no official figure exists, e.g. Western Sahara) is the
          // grid's 2025 epoch, a projection published in 2023.
          expect(c.dataYears[key], `${c.id} ${key}`).toBeLessThanOrEqual(c.dataSources[key] === 'GHSL' ? 2025 : 2024);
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

  it('every country has a leader entry, checked against a source, as of 2025', () => {
    for (const c of countries) {
      expect(c.leader.verified, c.id).toBe(true);
      expect(c.leader.source, c.id).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//);
      expect(c.leader.checked, c.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(c.leader.as_of).toBe('2025');
      expect(c.leader.title.length).toBeGreaterThan(0);
      expect(c.leader.name === null || typeof c.leader.name === 'string').toBe(true);
    }
  });

  it('only Western Sahara has no named leader (disputed), and it explains why', () => {
    const unnamed = countries.filter((c) => !c.leader.name).map((c) => c.id);
    expect(unnamed).toEqual(['ESH']);
    expect(byId.get('ESH')!.leader.note).toMatch(/Disputed/);
  });
});

describe('leaders.json', () => {
  it('only lists real country ids, all checked, with a source and as of 2025', () => {
    for (const [id, l] of Object.entries<any>(leadersFile.leaders)) {
      expect(byId.has(id), id).toBe(true);
      expect(l.verified, id).toBe(true);
      expect(typeof l.source, id).toBe('string');
      expect(l.as_of).toBe('2025');
    }
  });

  it('known leaders on 1 January 2025', () => {
    const L = leadersFile.leaders;
    expect(L.USA.name).toBe('Joe Biden');
    expect(L.IDN.name).toBe('Prabowo Subianto');
    expect(L.TON.name).toBe('Samiu Vaipulu');
    expect(L.KOR.name).toBe('Choi Sang-mok');
    expect(L.CHE.name).toBe('Karin Keller-Sutter');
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

// ---------------------------------------------------------------------------------------------
// Stage 2 data: province figures, wars, taxes, new country indicators.

/**
 * Indonesian provinces, BPS mid-2024 population estimates as listed on English Wikipedia,
 * "Provinces of Indonesia", revision 1305628751 (13 Aug 2025):
 * https://en.wikipedia.org/w/index.php?title=Provinces_of_Indonesia&oldid=1305628751
 * The game's map (Natural Earth) uses the older borders, so newer provinces are added together:
 * East Kalimantan = East + North Kalimantan; Papua = Papua + Central + Highland + South Papua;
 * West Papua = West Papua + Southwest Papua.
 */
const IDN_REFERENCE_MID_2024: Record<string, number> = {
  Aceh: 5_554_800,
  'North Sumatra': 15_588_500,
  'West Sumatra': 5_836_200,
  Riau: 6_728_100,
  Jambi: 3_724_300,
  'South Sumatra': 8_837_300,
  Bengkulu: 2_112_200,
  Lampung: 9_419_600,
  'Bangka Belitung Islands': 1_531_500,
  'Riau Islands': 2_183_300,
  Jakarta: 10_684_900,
  'West Java': 50_345_200,
  'Central Java': 37_892_300,
  Yogyakarta: 3_759_500,
  'East Java': 41_814_500,
  Banten: 12_431_400,
  Bali: 4_433_300,
  'West Nusa Tenggara': 5_646_000,
  'East Nusa Tenggara': 5_656_000,
  'West Kalimantan': 5_695_500,
  'Central Kalimantan': 2_809_700,
  'South Kalimantan': 4_273_400,
  'East Kalimantan': 4_045_900 + 739_800,
  'North Sulawesi': 2_701_800,
  'Central Sulawesi': 3_121_800,
  'South Sulawesi': 9_463_400,
  'Southeast Sulawesi': 2_793_100,
  Gorontalo: 1_227_800,
  'West Sulawesi': 1_503_200,
  Maluku: 1_945_600,
  'North Maluku': 1_355_600,
  Papua: 1_060_600 + 542_100 + 1_472_900 + 1_467_000,
  'West Papua': 578_700 + 627_100,
};

describe('province population, GDP and attributes', () => {
  it('every province has a population (0 only for uninhabited places, with a reason)', () => {
    for (const p of provinces) {
      expect(typeof p.population, `${p.owner} ${p.name}`).toBe('number');
      expect(['grid', 'official', 'area', 'national']).toContain(p.populationBasis);
      if (p.populationBasis === 'area') expect(p.estimated).toContain('population');
      expect(p.population!).toBeGreaterThanOrEqual(0);
      if (p.population === 0) expect(p.nullReasons?.population, `${p.owner} ${p.name}`).toMatch(/\w+/);
    }
  });

  it("province populations add up to the country's population (±0.5%)", () => {
    for (const c of countries) {
      const sum = c.provinces.reduce((s, i) => s + provinces[i].population!, 0);
      expect(c.economy.population, `${c.id} population`).not.toBeNull();
      expect(Math.abs(sum - c.economy.population!) / c.economy.population!, c.id).toBeLessThanOrEqual(0.005);
    }
  });

  it('province GDP adds up to national GDP (or is null with a reason when the country has none)', () => {
    for (const c of countries) {
      const ps = c.provinces.map((i) => provinces[i]);
      if (c.economy.gdpUsd === null) {
        for (const p of ps) {
          expect(p.gdpUsd).toBeNull();
          expect(p.nullReasons?.gdpUsd).toMatch(/\w+/);
        }
        continue;
      }
      const sum = ps.reduce((s, p) => s + p.gdpUsd!, 0);
      expect(Math.abs(sum - c.economy.gdpUsd) / c.economy.gdpUsd, c.id).toBeLessThan(1e-6);
      for (const p of ps) {
        expect(p.gdpUsd!, `${c.id} ${p.name}`).toBeGreaterThanOrEqual(0);
        expect(['subnational', 'modelled', 'population', 'national']).toContain(p.gdpBasis);
        if (ps.length === 1) expect(p.gdpBasis).toBe('national');
        if (p.gdpBasis === 'population') expect(p.estimated).toContain('gdpUsd');
      }
    }
  });

  // The GHSL grid alone failed this check (15 of 33 provinces more than 10% off), so Indonesia uses
  // the official BPS figures (data/province-population.json), scaled to the World Bank total. This
  // test guards that table against typos and name mismatches; the reference above was copied
  // separately from Wikipedia.
  it('Indonesian provinces are within 10% of the BPS mid-2024 figures', () => {
    const idn = provinces.filter((p) => p.owner === 'IDN');
    expect(idn.every((p) => p.populationBasis === 'official')).toBe(true);
    // Rework 4b: cut provinces ("West Java (Bandung)") are added back up to their BPS province.
    const byUnit = new Map<string, number>();
    for (const p of idn) {
      const unit = (p as { splitOf?: string }).splitOf ?? p.name;
      byUnit.set(unit, (byUnit.get(unit) ?? 0) + p.population!);
    }
    expect(byUnit.size).toBe(Object.keys(IDN_REFERENCE_MID_2024).length);
    for (const [unit, pop] of byUnit) {
      const ref = IDN_REFERENCE_MID_2024[unit];
      expect(ref, `reference for ${unit}`).toBeDefined();
      const diff = Math.abs(pop - ref) / ref;
      expect(diff, `${unit}: game ${pop}, BPS ${ref}`).toBeLessThanOrEqual(0.1);
    }
  });

  it('urban share, coast and infrastructure are in range and infrastructure is marked estimated', () => {
    for (const p of provinces) {
      expect(p.urbanShare!).toBeGreaterThanOrEqual(0);
      expect(p.urbanShare!).toBeLessThanOrEqual(1);
      expect(typeof p.coastal).toBe('boolean');
      expect(Number.isInteger(p.infrastructure)).toBe(true);
      expect(p.infrastructure!).toBeGreaterThanOrEqual(1);
      expect(p.infrastructure!).toBeLessThanOrEqual(10);
      expect(p.estimated).toContain('infrastructure');
    }
  });

  it('coasts look right (ports need a coast)', () => {
    const named = (owner: string, name: string) => findProps(provinces, owner, name)!;
    for (const id of ['CHE', 'AUT', 'PRY', 'BOL', 'MLI', 'NPL', 'MNG', 'LAO'])
      for (const i of byId.get(id)!.provinces) expect(provinces[i].coastal, `${id} ${provinces[i].name}`).toBe(false);
    expect(provinces.filter((p) => p.owner === 'IDN').every((p) => p.coastal)).toBe(true);
    expect(named('IDN', 'Jakarta').coastal).toBe(true);
    // The Caspian Sea counts as a coast.
    expect(byId.get('KAZ')!.provinces.some((i) => provinces[i].coastal)).toBe(true);
    expect(byId.get('AZE')!.provinces.some((i) => provinces[i].coastal)).toBe(true);
  });

  it('cities are more urban and better connected than remote regions', () => {
    const named = (owner: string, name: string) => findProps(provinces, owner, name)!;
    expect(named('IDN', 'Jakarta').urbanShare!).toBeGreaterThan(0.9);
    expect(named('IDN', 'Jakarta').infrastructure!).toBeGreaterThan(named('IDN', 'Papua').infrastructure!);
    // GDP per person: Jakarta well above the national average.
    const idn = byId.get('IDN')!;
    const jkt = named('IDN', 'Jakarta');
    expect(jkt.gdpUsd! / jkt.population!).toBeGreaterThan((2 * idn.economy.gdpUsd!) / idn.economy.population!);
  });
});

describe('wars at the start', () => {
  const file = JSON.parse(readFileSync(path.join(dir, 'countries.json'), 'utf8')) as CountriesFile;
  it('has the four wars Nara chose, with real sides, dates and sources', () => {
    expect(file.wars!.map((w) => w.id).sort()).toEqual(['israel-hamas', 'myanmar-civil-war', 'russia-ukraine', 'sudan-civil-war']);
    for (const w of file.wars!) {
      for (const s of [...w.sideA, ...w.sideB]) expect(byId.has(s), `${w.id}: ${s}`).toBe(true);
      expect(w.start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(w.start < '2025-01-01').toBe(true);
      expect(w.source).toMatch(/^https:\/\//);
      if (w.internal) {
        expect(w.sideA.length).toBe(1);
        expect(w.sideB.length).toBe(0);
        expect(w.factions!.length).toBeGreaterThanOrEqual(2);
      } else expect(w.sideB.length).toBeGreaterThan(0);
    }
  });

  it('every fighting country has a kind, and war zones are real provinces', () => {
    for (const w of file.wars!) {
      const kinds = new Map(w.participants!.map((p) => [p.country, p.kind]));
      for (const s of [...w.sideA, ...w.sideB]) expect(kinds.get(s), `${w.id}: ${s}`).toBeDefined();
      for (const k of kinds.values()) expect(['own_soil', 'civil', 'abroad']).toContain(k);
      if (w.internal) expect(kinds.get(w.sideA[0])).toBe('civil');
      for (const z of w.warZones ?? []) {
        const names = new Set(byId.get(z.country)!.provinces.map((i) => provinces[i].name));
        for (const n of z.provinces) expect(names.has(n), `${w.id}: ${z.country} ${n}`).toBe(true);
      }
    }
  });

  it('has the Brent oil price at the start', () => {
    const oil = file.world!.oilPrice;
    expect(oil.date >= '2024-12-20' && oil.date <= '2024-12-31').toBe(true);
    expect(oil.brentUsdPerBarrel).toBeGreaterThan(60);
    expect(oil.brentUsdPerBarrel).toBeLessThan(90);
  });
});

describe('Stage 2 country figures', () => {
  const newFields = [
    'healthSpendPctGdp',
    'educationSpendPctGdp',
    'rndSpendPctGdp',
    'taxIncomePctRevenue',
    'taxGoodsPctRevenue',
    'taxTradePctRevenue',
    'socialContribPctRevenue',
    'resourceRentsPctGdp',
    'gini',
    'povertyPct',
    'lifeExpectancy',
    'urbanPct',
    'exportsPctGdp',
    'importsPctGdp',
    'popGrowthPct',
    'age65PlusPct',
    'age0to14Pct',
    'interestPctRevenue',
    'agricultureEmploymentPct',
    'govEffectiveness',
    'controlOfCorruption',
    'politicalStability',
  ] as const;

  it('every new figure is a number with a year 2015–2024, or null with a reason', () => {
    for (const c of countries)
      for (const f of newFields) {
        const v = c.economy[f];
        if (v === null || v === undefined) expect(c.nullReasons[f], `${c.id} ${f}`).toMatch(/\w+/);
        else {
          expect(Number.isFinite(v), `${c.id} ${f}`).toBe(true);
          expect(c.dataYears[f]!).toBeGreaterThanOrEqual(2015);
          expect(c.dataYears[f]!).toBeLessThanOrEqual(2024);
        }
      }
  });

  it('most countries have the new figures', () => {
    for (const f of ['lifeExpectancy', 'urbanPct', 'popGrowthPct', 'age65PlusPct', 'govEffectiveness', 'controlOfCorruption'] as const)
      expect(countries.filter((c) => c.economy[f] !== null).length, f).toBeGreaterThanOrEqual(185);
  });

  it('every country has VAT, top income tax and corporate tax rates: sourced or marked estimated', () => {
    for (const c of countries)
      for (const k of ['vat', 'incomeTop', 'corporate'] as const) {
        const t = c.taxRates![k];
        expect(t.rate, `${c.id} ${k}`).not.toBeNull();
        expect(t.rate!).toBeGreaterThanOrEqual(0);
        expect(t.rate!).toBeLessThanOrEqual(k === 'vat' ? 40 : 70);
        if (t.estimated) expect(t.quality).toBe('estimated');
        else expect(t.source, `${c.id} ${k}`).toMatch(/\w+/);
      }
    expect(byId.get('IDN')!.taxRates!.corporate.rate).toBe(22);
    expect(byId.get('DEU')!.taxRates!.vat.rate).toBe(19);
    // Hand-checked: rates in force on 1 January 2025 (data/tax-overrides.json and the VAT article).
    expect(byId.get('IDN')!.taxRates!.vat.rate).toBe(11);
    expect(byId.get('IND')!.taxRates!.vat.rate).toBe(18);
    expect(byId.get('SVK')!.taxRates!.vat.rate).toBe(23);
    expect(byId.get('USA')!.taxRates!.vat.rate).toBe(0);
  });

  it('fuel subsidies come from the IMF or have a reason', () => {
    for (const c of countries) {
      const f = c.fuelSubsidy!;
      if (f.explicitPctGdp === null) expect(f.reason).toMatch(/\w+/);
      else expect(f.explicitPctGdp).toBeGreaterThanOrEqual(0);
    }
    expect(byId.get('IDN')!.fuelSubsidy!.explicitPctGdp!).toBeGreaterThan(1);
  });
});
