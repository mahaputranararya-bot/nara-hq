// Rework item 5a: sanity checks for data/sites.json (design v0.3 §3.2). Data only; the engine uses it from item 5b.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as topojsonClient from 'topojson-client';

const GAME = path.resolve(__dirname, '..');
const sitesJson = JSON.parse(readFileSync(path.join(GAME, 'data/sites.json'), 'utf8'));
const resources = JSON.parse(readFileSync(path.join(GAME, 'data/resources.json'), 'utf8'));
const topo = JSON.parse(readFileSync(path.join(GAME, 'public/data/provinces.topo.json'), 'utf8'));
const geoms = topo.objects.provinces.geometries as any[];
const sites = sitesJson.sites as any[];
const discovered = sites.filter((s) => s.discovered);

function inRing(x: number, y: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inProvince(id: number, lon: number, lat: number): boolean {
  const f = topojsonClient.feature(topo, geoms[id]) as any;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return polys.some((p: number[][][]) => inRing(lon, lat, p[0]) && !p.slice(1).some((h) => inRing(lon, lat, h)));
}

describe('resource sites data (item 5a)', () => {
  it('has the target counts', () => {
    expect(geoms.length).toBe(2711);
    expect(discovered.length).toBeGreaterThanOrEqual(600);
    expect(discovered.length).toBeLessThanOrEqual(1000);
    const hidden = sites.length - discovered.length;
    expect(hidden).toBeGreaterThanOrEqual(250);
    expect(hidden).toBeLessThanOrEqual(350);
    expect(new Set(sites.map((s) => s.id)).size).toBe(sites.length);
  });

  it('uses resource ids from resources.json and valid ranges', () => {
    const ids = new Set(resources.resources.map((r: any) => r.id));
    for (const s of sites) {
      expect(ids.has(s.resource)).toBe(true);
      expect(s.quality).toBeGreaterThanOrEqual(0.6);
      expect(s.quality).toBeLessThanOrEqual(1.4);
      expect(s.startLevel).toBeGreaterThanOrEqual(s.discovered ? 1 : 0);
      expect(s.startLevel).toBeLessThanOrEqual(5);
      if (!s.discovered) expect(s.share).toBe(0);
      if (s.resource !== 'food') expect(s.reserve).toBeGreaterThan(0);
      if (s.reserve != null) expect(s.reserveEstimated).toBe(true);
    }
  });

  it('splits every country output exactly over its discovered sites (shares add to 1)', () => {
    const sum = new Map<string, number>();
    for (const s of discovered) sum.set(`${s.resource}:${s.country}`, (sum.get(`${s.resource}:${s.country}`) ?? 0) + s.share);
    for (const [k, v] of sum) expect(v, k).toBeCloseTo(1, 6);
    for (const r of resources.resources) {
      if (r.id === 'chips') continue;
      for (const [iso, out] of Object.entries(r.production as Record<string, number>)) if (out > 0) expect(sum.has(`${r.id}:${iso}`), `${r.id}:${iso}`).toBe(true);
    }
    for (const s of discovered) expect(s.share).toBeGreaterThan(0);
  });

  it('puts every site in a province of its own country (and on land unless offshore)', () => {
    for (const s of sites) {
      const g = geoms[s.province];
      expect(g, s.id).toBeTruthy();
      expect(g.properties.owner, s.id).toBe(s.country);
      expect(g.properties.name, s.id).toBe(s.provinceName);
      if (!s.offshore) expect(inProvince(s.province, s.lon, s.lat), s.id).toBe(true);
    }
  });
});
