// Map maths: projection, triangulation, thick lines and province picking (no WebGL needed).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildFillBuffers, buildLineBuffers, buildProvinceShapes, type ProvinceShape } from '../src/map/geometry';
import { ProvincePicker } from '../src/map/picking';
import { project, unproject } from '../src/map/projection';
import { normaliseSearch, searchCountries } from '../src/ui/picker';
import type { CountriesFile, ProvinceProps } from '../src/data/types';

const dir = path.resolve(__dirname, '../public/data');
const topo = JSON.parse(readFileSync(path.join(dir, 'provinces.topo.json'), 'utf8'));
const { countries } = JSON.parse(readFileSync(path.join(dir, 'countries.json'), 'utf8')) as CountriesFile;
const provinces: ProvinceProps[] = topo.objects.provinces.geometries.map((g: any) => g.properties);

describe('projection', () => {
  it('round-trips longitude/latitude', () => {
    for (const [lon, lat] of [[0, 0], [106.8, -6.2], [-74, 40.7], [37.6, 55.7], [151.2, -33.9]]) {
      const [x, y] = project(lon, lat);
      const [lon2, lat2] = unproject(x, y);
      expect(lon2).toBeCloseTo(lon, 6);
      expect(lat2).toBeCloseTo(lat, 6);
    }
  });

  it('puts north at the top of the screen', () => {
    expect(project(0, 50)[1]).toBeLessThan(project(0, 0)[1]);
  });
});

describe('geometry buffers', () => {
  const square: ProvinceShape = {
    id: 7,
    polygons: [[new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0])]],
    bbox: [0, 0, 1, 1],
  };

  it('triangulates a square into two triangles tagged with the province id', () => {
    const b = buildFillBuffers([square]);
    expect(b.indices.length).toBe(6);
    expect(b.positions.length).toBe(8);
    expect([...b.provinceIds]).toEqual([7, 7, 7, 7]);
  });

  it('builds two vertices per line point and two triangles per segment', () => {
    const b = buildLineBuffers([[[0, 0], [1, 0], [2, 1]]]);
    expect(b.positions.length).toBe(12);
    expect(b.indices.length).toBe(12);
    // The first point's offsets are perpendicular to the first segment (straight up/down).
    expect(Math.abs(b.normals[0])).toBeCloseTo(0);
    expect(Math.abs(b.normals[1])).toBeCloseTo(1);
  });

  it('ignores repeated points instead of making broken normals', () => {
    const b = buildLineBuffers([[[0, 0], [0, 0], [1, 0]]]);
    expect(b.positions.length).toBe(8);
    for (const n of b.normals) expect(Number.isFinite(n)).toBe(true);
  });
});

describe('province picking on the real map', () => {
  const shapes = buildProvinceShapes(topo);
  const picker = new ProvincePicker(shapes);
  const at = (lon: number, lat: number) => {
    const [x, y] = project(lon, lat);
    const i = picker.pick(x, y);
    return i < 0 ? null : provinces[i];
  };

  it('has one shape per province', () => {
    expect(shapes.length).toBe(provinces.length);
  });

  it('finds the right province for well-known places', () => {
    expect(at(106.85, -6.2)).toMatchObject({ owner: 'IDN', name: 'Jakarta' });
    expect(at(107.6, -6.9)).toMatchObject({ owner: 'IDN', name: 'West Java (Bandung)' });
    expect(at(2.35, 48.85)).toMatchObject({ owner: 'FRA' });
    expect(at(30.52, 50.45)?.owner).toBe('UKR');
    expect(at(139.7, 35.7)?.owner).toBe('JPN');
    expect(at(-99.1, 19.4)?.owner).toBe('MEX');
  });

  it('returns nothing for the open ocean', () => {
    expect(at(-150, 0)).toBeNull();
    expect(at(-30, 30)).toBeNull();
  });
});

describe('country search', () => {
  it('ignores accents and case', () => {
    expect(normaliseSearch('  TÜRKİYE ')).toBe('turkiye');
    expect(searchCountries(countries, 'cote').map((c) => c.id)).toContain('CIV');
    expect(searchCountries(countries, 'turkiye').map((c) => c.id)).toContain('TUR');
  });

  it('finds countries by leader or capital too', () => {
    expect(searchCountries(countries, 'prabowo').map((c) => c.id)).toEqual(['IDN']);
    expect(searchCountries(countries, 'jakarta').map((c) => c.id)).toContain('IDN');
  });
});
