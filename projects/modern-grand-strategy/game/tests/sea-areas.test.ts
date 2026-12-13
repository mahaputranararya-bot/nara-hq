// Rework 7a: real sea areas (Natural Earth marine polygons on a grid, straits as special areas). Data checks,
// fleets sailing along the area graph, strait closing (Hormuz) rerouting / stopping trade and moving prices,
// and old saves with circle zones moving to the new areas.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createInitialState, navair, queueOrder, runDays, tick, type GameState } from '../src/sim';
import { RES_INDEX } from '../src/sim/resources';
import type { MilitaryMapInput } from '../src/sim/military/types';
import { realWarScenario } from './helpers/realWorld';

const dir = new URL('../public/data/', import.meta.url).pathname;
const sea = JSON.parse(readFileSync(dir + 'sea-areas.json', 'utf8')) as NonNullable<MilitaryMapInput['seaAreas']>;
const topo = JSON.parse(readFileSync(dir + 'provinces.topo.json', 'utf8')) as { objects: { provinces: { geometries: { properties: { coastal?: boolean; name: string } }[] } } };
const idx = (id: string) => sea.areas.findIndex((a) => a.id === id);
const linked = (a: string, b: string) => sea.areas[idx(a)].links.some(([z]) => z === idx(b));

const fresh = (player: string | null = null, opts: Record<string, boolean> = {}) =>
  createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, ...opts } }, 1, player);
const zid = (s: GameState, id: string) => s.navair!.zones.findIndex((z) => z.id === id);

describe('sea-area data', () => {
  it('150-250 areas, shapes for each, every coastal province on at least one area', () => {
    expect(sea.areas.length).toBeGreaterThanOrEqual(150);
    expect(sea.areas.length).toBeLessThanOrEqual(250);
    expect(sea.shapes!.length).toBe(sea.areas.length);
    for (const s of sea.shapes!) expect(s.length).toBeGreaterThan(0);
    const on = new Set(sea.areas.flatMap((a) => a.coast));
    const missing = topo.objects.provinces.geometries.map((g, i) => (g.properties.coastal && !on.has(i) ? g.properties.name : null)).filter(Boolean);
    expect(missing).toEqual([]);
    for (const [p, z] of Object.entries(sea.provArea)) expect(sea.areas[z].coast).toContain(Number(p));
  });

  it('the graph is connected (the Caspian is a closed sea on its own); links go both ways', () => {
    const caspian = idx('caspian_sea');
    expect(sea.areas[caspian].closed).toBe(true);
    expect(sea.areas[caspian].links).toEqual([]);
    const seen = new Set([0]);
    const q = [0];
    while (q.length) for (const [b] of sea.areas[q.pop()!].links) if (!seen.has(b)) (seen.add(b), q.push(b));
    expect(seen.size).toBe(sea.areas.length - 1);
    sea.areas.forEach((a, i) => {
      for (const [b, km] of a.links) {
        expect(sea.areas[b].links.some(([x]) => x === i)).toBe(true);
        expect(km).toBeGreaterThanOrEqual(0);
      }
    });
  });

  it('straits are small special areas that join the seas at their two ends', () => {
    const pairs: [string, string, string][] = [
      ['malacca', 'andaman_sea', 'south_china_sea'],
      ['hormuz', 'persian_gulf', 'gulf_of_oman'],
      ['bab_el_mandeb', 'red_sea', 'gulf_of_aden'],
      ['suez', 'mediterranean_sea', 'red_sea'],
      ['bosporus', 'black_sea', 'sea_of_marmara'],
      ['dardanelles', 'sea_of_marmara', 'aegean_sea'],
      ['kerch', 'sea_of_azov', 'black_sea'],
      ['danish', 'baltic_sea', 'north_sea'],
      ['dover', 'english_channel', 'north_sea'],
      ['taiwan', 'east_china_sea', 'south_china_sea'],
      ['sunda', 'java_sea', ''],
      ['lombok', 'bali_sea', ''],
      ['gibraltar', 'alboran_sea', ''],
      ['panama', 'caribbean_sea', ''],
    ];
    for (const [s, a, b] of pairs) {
      const z = sea.areas[idx(s)];
      expect(z, s).toBeDefined();
      expect(['strait', 'canal']).toContain(z.kind);
      expect(z.km2).toBeLessThan(250_000);
      expect(linked(s, a), `${s}-${a}`).toBe(true);
      if (b) expect(linked(s, b), `${s}-${b}`).toBe(true);
      expect(z.links.length).toBeGreaterThanOrEqual(2);
    }
    // Real areas, plain names.
    for (const id of ['java_sea', 'banda_sea', 'persian_gulf', 'red_sea', 'black_sea', 'north_sea', 'south_china_sea']) expect(idx(id), id).toBeGreaterThanOrEqual(0);
  });
});

describe('fleets on the area graph', () => {
  it('a fleet sails South China Sea -> Persian Gulf through the Strait of Malacca in a sane time, area by area', () => {
    const s = fresh('IDN');
    const nav = s.navair!;
    const f = nav.fleets.find((x) => x.country === 'IDN')!;
    Object.assign(f, { zone: zid(s, 'south_china_sea'), to: zid(s, 'south_china_sea'), days: 0 });
    const gulf = zid(s, 'persian_gulf');
    const p = navair.seaPath(nav, f.zone, gulf)!;
    expect(p.path.map((z) => nav.zones[z].id)).toContain('malacca');
    expect(p.path.map((z) => nav.zones[z].id)).toContain('hormuz');
    const days = navair.travelDays(s, f.zone, gulf);
    // ~7,000 km at 600 km a day.
    expect(days).toBeGreaterThanOrEqual(9);
    expect(days).toBeLessThanOrEqual(25);
    queueOrder(s, { kind: 'move_fleet', country: 'IDN', fleet: f.id, zone: gulf });
    const seen: string[] = [];
    for (let d = 0; d < days + 2; d++) {
      tick(s);
      const id = nav.zones[f.zone].id;
      if (seen[seen.length - 1] !== id) seen.push(id);
    }
    expect(f.zone).toBe(gulf);
    expect(f.days).toBe(0);
    expect(seen).toContain('malacca');
    expect(seen.indexOf('malacca')).toBeLessThan(seen.indexOf('persian_gulf'));
    // Short hops stay short: Java Sea -> Strait of Malacca within ~10 days (paths run through area centres, so
    // crossing the big South China Sea counts its middle; finer movement is for item 7d).
    expect(navair.travelDays(s, zid(s, 'java_sea'), zid(s, 'malacca'))).toBeLessThanOrEqual(10);
    expect(navair.travelDays(s, zid(s, 'persian_gulf'), zid(s, 'hormuz'))).toBeLessThanOrEqual(3);
    // The Caspian cannot be reached.
    expect(navair.travelDays(s, zid(s, 'java_sea'), zid(s, 'caspian_sea'))).toBe(Infinity);
  });

  it('starting fleets sit in sensible seas', () => {
    const s = fresh();
    const nav = s.navair!;
    const at = (c: string) => nav.fleets.filter((f) => f.country === c).map((f) => nav.zones[f.zone].id);
    expect(at('IDN')).toContain('java_sea');
    expect(at('USA')).toEqual(expect.arrayContaining(['persian_gulf', 'philippine_sea_off_japan']));
    expect(at('RUS')).toEqual(expect.arrayContaining(['black_sea', 'barents_sea']));
    expect(at('IRN')).toContain('persian_gulf');
    // No fleet starts inside a strait or canal, unless the country's whole coast is on one (Singapore).
    for (const f of nav.fleets) {
      const open = navair.homeZones(s, f.country).some((z) => nav.zones[z].kind !== 'strait' && nav.zones[z].kind !== 'canal');
      if (open) expect(['strait', 'canal'], f.country).not.toContain(nav.zones[f.zone].kind);
    }
  });
});

describe('closing a strait (Hormuz)', () => {
  function withIranInHormuz(close: boolean) {
    const s = fresh('IRN', { resources: true });
    const nav = s.navair!;
    const h = zid(s, 'hormuz');
    const f = nav.fleets.find((x) => x.country === 'IRN')!;
    Object.assign(f, { zone: h, to: h, days: 0, port: false });
    navair.refreshPower(s);
    if (close) queueOrder(s, { kind: 'close_strait', country: 'IRN', zone: h, close: true });
    return { s, nav, h, f };
  }

  it('only a country with coast, a fleet there and supremacy can close it', () => {
    const { s, h } = withIranInHormuz(false);
    expect(navair.canCloseStrait(s, 'IRN', h)).toBeNull();
    expect(navair.canCloseStrait(s, 'IDN', h)).toMatch(/no coast/);
    expect(navair.canCloseStrait(s, 'OMN', h)).toMatch(/fleet/);
    expect(navair.canCloseStrait(s, 'IRN', zid(s, 'persian_gulf'))).toMatch(/not a strait/);
  });

  it('Gulf oil cannot get out (Kuwait, Iraq, Qatar), Saudi oil takes the Red Sea way, and the oil price rises', () => {
    const OIL = RES_INDEX.oil;
    const a = withIranInHormuz(true);
    const b = withIranInHormuz(false);
    runDays(a.s, 1);
    expect(a.nav.closed?.[a.h]).toBe('IRN');
    // Keep Iran's fleet there (the player's fleet stays).
    for (let m = 0; m < 4; m++) {
      runDays(a.s, 30);
      runDays(b.s, 30);
    }
    expect(a.nav.closed?.[a.h]).toBe('IRN');
    const ra = a.s.resources!.countries;
    const rb = b.s.resources!.countries;
    for (const c of ['KWT', 'IRQ', 'QAT']) {
      expect(rb[c].exp[OIL] + 1e-9, c).toBeGreaterThan(0);
      // Only land neighbours can still buy (Iraq sells by land to its neighbours): sea exports stop.
      expect(ra[c].exp[OIL], c).toBeLessThan(rb[c].exp[OIL] * 0.6);
    }
    // Iran's own oil still sails (the closer lets its own ships through).
    expect(ra.IRN.exp[OIL]).toBeGreaterThan(rb.IRN.exp[OIL] * 0.8);
    // World oil price higher than without the closing.
    expect(a.s.resources!.idx[OIL]).toBeGreaterThan(b.s.resources!.idx[OIL] * 1.03);
    // A Gulf exporter's route to Japan: none while closed; Saudi Arabia goes the long way (Red Sea).
    const routes = navair.tradeRoutes(a.s, ['KWT', 'SAU'])!;
    expect(routes('KWT', 'JPN')!.km).toBe(Infinity);
    const sau = routes('SAU', 'JPN');
    if (sau) expect(Number.isFinite(sau.km)).toBe(true);
    expect(navair.tradePath(a.s, 'SAU', 'JPN').map((z) => a.nav.zones[z].id)).not.toContain('hormuz');
    expect(navair.tradePath(b.s, 'KWT', 'JPN').map((z) => b.nav.zones[z].id)).toContain('hormuz');
  }, 120000);

  it('opens again when the closer loses its fleet there; opening by order works', () => {
    const { s, nav, h, f } = withIranInHormuz(true);
    runDays(s, 1);
    expect(nav.closed?.[h]).toBe('IRN');
    queueOrder(s, { kind: 'close_strait', country: 'IRN', zone: h, close: false });
    runDays(s, 1);
    expect(nav.closed?.[h]).toBeUndefined();
    queueOrder(s, { kind: 'close_strait', country: 'IRN', zone: h, close: true });
    runDays(s, 1);
    expect(nav.closed?.[h]).toBe('IRN');
    f.str = 0;
    runDays(s, 1);
    expect(nav.closed?.[h]).toBeUndefined();
  });
});

describe('old saves with circle zones', () => {
  it('fleets move to the real sea areas; the game runs on without bad numbers', () => {
    const sc = realWarScenario();
    const s = createInitialState({ ...sc, military: { ...sc.military!, seaAreas: undefined }, options: { diplomacy: true, research: true, navy: true } }, 1, null);
    expect(s.navair!.zones.length).toBeLessThan(60);
    const before = s.navair!.fleets.length;
    expect(navair.migrateSeaAreas(s, sc.military)).toBe(true);
    const nav = s.navair!;
    expect(nav.zones.length).toBe(sea.areas.length);
    expect(nav.fleets.length).toBe(before);
    for (const f of nav.fleets) {
      expect(f.zone).toBeGreaterThanOrEqual(0);
      expect(f.zone).toBeLessThan(nav.zones.length);
    }
    expect(nav.fleets.filter((f) => f.country === 'USA').map((f) => nav.zones[f.zone].id)).toContain('persian_gulf');
    // Running twice changes nothing.
    expect(navair.migrateSeaAreas(s, sc.military)).toBe(false);
    runDays(s, 30);
    const bad: string[] = [];
    const walk = (x: unknown, p: string) => {
      if (typeof x === 'number' && !Number.isFinite(x)) bad.push(p);
      else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, `${p}.${k}`);
    };
    walk(s.navair, 'navair');
    expect(bad).toEqual([]);
  }, 60000);
});
