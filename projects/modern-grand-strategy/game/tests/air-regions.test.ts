// Rework 7c: air regions (design v0.3 §7.3). Data checks (every province in one region, regions touch, sizes,
// count), air share per region, the land-battle air bonus from the battle's own region, range from bases and
// carriers, air-defence cover per province, the AI sending wings to the front, and old saves getting regions.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createInitialState, navair, queueOrder, runDays } from '../src/sim';
import type { MilitaryMapInput } from '../src/sim/military/types';
import { realWarScenario } from './helpers/realWorld';
import { findProv } from './helpers/names';

const dir = new URL('../public/data/', import.meta.url).pathname;
const air = JSON.parse(readFileSync(dir + 'air-regions.json', 'utf8')) as NonNullable<MilitaryMapInput['airRegions']>;
const mm = JSON.parse(readFileSync(dir + 'military-map.json', 'utf8')) as MilitaryMapInput;
const topo = JSON.parse(readFileSync(dir + 'provinces.topo.json', 'utf8')) as { objects: { provinces: { geometries: { properties: { owner: string; area: number } }[] } } };
const props = topo.objects.provinces.geometries.map((g) => g.properties);
const N = props.length;

// Touching = land neighbours or sea crossings up to 400 km, same owner (as the build script).
const nb: Set<number>[] = Array.from({ length: N }, () => new Set());
for (let a = 0; a < N; a++) for (const b of mm.adj[a] ?? []) if (props[a].owner === props[b].owner) (nb[a].add(b), nb[b].add(a));
for (const [a, b, d] of mm.sea) if (d <= 400 && props[a].owner === props[b].owner) (nb[a].add(b), nb[b].add(a));

const fresh = (seed = 1, player: string | null = null) => createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true } }, seed, player);

describe('air-region data', () => {
  it('every province is in exactly one region; about 600 regions; at most 8 provinces each', () => {
    expect(air.provRegion.length).toBe(N);
    expect(air.provRegion.length).toBe(2711);
    const count = new Array(N).fill(0);
    air.regions.forEach((r, k) => {
      for (const p of r.provs) {
        count[p]++;
        expect(air.provRegion[p]).toBe(k);
        expect(props[p].owner).toBe(r.country);
      }
      expect(r.provs.length).toBeGreaterThanOrEqual(1);
      expect(r.provs.length).toBeLessThanOrEqual(8);
    });
    expect(count.every((c) => c === 1)).toBe(true);
    expect(air.regions.length).toBeGreaterThanOrEqual(550);
    expect(air.regions.length).toBeLessThanOrEqual(700);
    // Names: no empty or duplicate name inside a country.
    const names = new Set<string>();
    for (const r of air.regions) {
      expect(r.name.length).toBeGreaterThan(1);
      expect(names.has(`${r.country}|${r.name}`)).toBe(false);
      names.add(`${r.country}|${r.name}`);
    }
  });

  it('each region touches together (land or a short sea crossing)', () => {
    for (const r of air.regions) {
      const inR = new Set(r.provs);
      const seen = new Set([r.provs[0]]);
      const q = [r.provs[0]];
      while (q.length) for (const y of nb[q.shift()!]) if (inR.has(y) && !seen.has(y)) (seen.add(y), q.push(y));
      expect(seen.size, r.name).toBe(r.provs.length);
    }
  });

  it('sizes: 150,000-600,000 km² unless a small piece, next to full regions, or a big empty area', () => {
    const area = (k: number) => air.regions[k].provs.reduce((s, p) => s + props[p].area, 0);
    let ok = 0;
    air.regions.forEach((r, k) => {
      const a = area(k);
      // Big empty areas may be larger: one huge province, or at most 800,000 km² (Patagonia, Mongolia, Sahel).
      if (a > 600_000) expect(r.provs.length === 1 || a <= 800_000, r.name).toBe(true);
      if (a >= 150_000) return ok++;
      // Small: its whole touching piece, or no touching region it could join (8 provinces / 600,000 km² limits).
      const next = new Set<number>();
      for (const p of r.provs) for (const q of nb[p]) if (air.provRegion[q] !== k) next.add(air.provRegion[q]);
      for (const j of next) expect(air.regions[j].provs.length + r.provs.length > 8 || area(j) + a > 600_000, `${r.name} could join ${air.regions[j].name}`).toBe(true);
    });
    // Big countries are cut into several regions of the target size.
    const by = (c: string) => air.regions.filter((r) => r.country === c);
    expect(by('RUS').length).toBeGreaterThanOrEqual(25);
    expect(by('UKR').length).toBeGreaterThanOrEqual(3);
    expect(by('IDN').length).toBeGreaterThanOrEqual(5);
    expect(by('CUB').length).toBe(2); // 15 provinces: max 8 a region
    expect(by('QAT').length).toBe(1);
    expect(by('SGP').length).toBe(1);
    expect(ok).toBeGreaterThan(250);
  });
});

describe('air share per region', () => {
  it('wings work over one region; the share and the land-battle bonus come from that region', () => {
    const s = fresh(1, 'RUS');
    runDays(s, 1);
    const nav = s.navair!;
    const don = navair.regionOf(s, findProv(s, 'UKR', 'Donetsk'));
    const lviv = navair.regionOf(s, findProv(s, 'UKR', 'Lviv'));
    expect(don).not.toBe(lviv);
    // Every Russian wing to Donetsk's region: Russia rules that sky, not Lviv's.
    for (const w of nav.wings.filter((x) => x.country === 'RUS')) {
      const why = navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'RUS', wing: w.id, mission: 'superiority', region: don });
      if (why) expect(why).toMatch(/range/);
    }
    for (const w of nav.wings.filter((x) => x.country === 'UKR')) Object.assign(w, { mission: 'defend', region: navair.regionOf(s, w.base) });
    navair.refreshPower(s);
    expect(navair.airShare(s, 'RUS', don)).toBeGreaterThan(0.6);
    expect(navair.airShare(s, 'RUS', lviv)).toBeLessThanOrEqual(0.5);
    const pDon = nav.regions![don].provs[0];
    const pLviv = nav.regions![lviv].provs[0];
    expect(navair.airCombatMod(s, 'RUS', pDon)).toBeCloseTo(1 + 0.25 * (2 * navair.airShare(s, 'RUS', don) - 1), 6);
    expect(navair.airCombatMod(s, 'RUS', pDon)).toBeGreaterThan(navair.airCombatMod(s, 'RUS', pLviv));
    expect(navair.airCombatMod(s, 'UKR', pDon)).toBeLessThan(1);
  });

  it('air-defence sites cover provinces inside the region and cut the enemy share there', () => {
    const s = fresh(1, 'RUS');
    runDays(s, 1);
    const don = navair.regionOf(s, findProv(s, 'UKR', 'Donetsk'));
    const w = s.navair!.wings.find((x) => x.country === 'RUS')!;
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'RUS', wing: w.id, mission: 'superiority', region: don })).toBeNull();
    for (const x of s.navair!.wings.filter((y) => y.country === 'UKR')) Object.assign(x, { mission: 'defend', region: navair.regionOf(s, x.base) });
    navair.refreshPower(s);
    const before = navair.regionFE(s, 'RUS', don).F;
    expect(before).toBeGreaterThan(0);
    for (const p of s.navair!.regions![don].provs) s.provinces[p].econ!.buildings.air_defence = 2;
    s.day += 1; // cover is cached per day
    expect(navair.regionCover(s, don)).toBeGreaterThan(0.8);
    expect(navair.regionFE(s, 'RUS', don).F).toBeLessThan(before);
  });

  it('range: from the base (airbases add range) or from a carrier group off the region', () => {
    const s = fresh(1, 'USA');
    queueOrder(s, { kind: 'declare_war', country: 'USA', target: 'CUB' });
    runDays(s, 1);
    const cuba = navair.regionsOf(s, 'CUB')[0];
    const w = s.navair!.wings.find((x) => x.country === 'USA')!;
    const far = findProv(s, 'USA', 'Washington');
    w.base = far;
    expect(navair.regionInRange(s, w, cuba)).toBe(navair.kmToRegion(s, far, cuba) <= navair.wingRange(s, w) || navair.carrierReach(s, 'USA', cuba));
    // Alaska is far from Cuba: no carriers near Cuba -> out of range; a carrier group on Cuba's coast brings it in.
    const ak = findProv(s, 'USA', 'Alaska');
    w.base = ak;
    for (const f of s.navair!.fleets) if (f.country === 'USA') f.port = true;
    expect(navair.regionInRange(s, w, cuba)).toBe(false);
    const r0 = navair.wingRange(s, w);
    s.provinces[ak].econ!.buildings.airbase = 2;
    expect(navair.wingRange(s, w)).toBeCloseTo(r0 * 1.2, 6);
    const f = s.navair!.fleets.find((x) => x.country === 'USA')!;
    Object.assign(f, { zone: navair.homeZones(s, 'CUB')[0], to: navair.homeZones(s, 'CUB')[0], days: 0, port: false });
    expect(navair.carrierReach(s, 'USA', cuba)).toBe(true);
    expect(navair.regionInRange(s, w, cuba)).toBe(true);
    // Orders check the region's range.
    f.port = true;
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'USA', wing: w.id, mission: 'superiority', region: cuba })).toMatch(/range/);
  });

  it('missions: defend only own/ally sky, superiority only in a war over enemy land or your own front', () => {
    const s = fresh(1, 'IDN');
    const w = s.navair!.wings.find((x) => x.country === 'IDN')!;
    const mys = navair.regionsOf(s, 'MYS')[0];
    const home = navair.regionOf(s, w.base);
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'IDN', wing: w.id, mission: 'superiority', region: mys })).toMatch(/war/);
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'IDN', wing: w.id, mission: 'defend', region: mys })).toMatch(/own/);
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'IDN', wing: w.id, mission: 'defend', region: home })).toBeNull();
    expect(w.region).toBe(home);
  });

  it('the AI sends wings over the front regions; a battle there uses the region share', () => {
    const s = fresh(2, null);
    runDays(s, 20);
    const front = navair.frontScore(s, 'RUS');
    const rus = s.navair!.wings.filter((w) => w.country === 'RUS' && (w.mission === 'superiority' || w.mission === 'strike'));
    expect(rus.length).toBeGreaterThan(0);
    for (const w of rus) expect(front.has(navair.wingRegionNow(s, w))).toBe(true);
    // At peace (Indonesia): every wing guards the region of its base.
    for (const w of s.navair!.wings.filter((x) => x.country === 'IDN')) {
      expect(w.mission).toBe('defend');
      expect(navair.wingRegionNow(s, w)).toBe(navair.regionOf(s, w.base));
    }
    // Some front region of Ukraine is contested or Russian in the air.
    const shares = [...front.keys()].filter((r) => navair.regionOwner(s, r) === 'UKR').map((r) => navair.airShare(s, 'RUS', r));
    expect(Math.max(...shares)).toBeGreaterThan(0.5);
  });

  it('old saves (no regions) get them: defenders guard their base region, attackers a region of their target', () => {
    const s = fresh(1, null);
    runDays(s, 8);
    const nav = s.navair!;
    delete nav.regions;
    delete nav.provRegion;
    delete nav.ar;
    for (const w of nav.wings) delete w.region;
    expect(navair.migrateAirRegions(s, realWarScenario().military)).toBe(true);
    expect(nav.provRegion!.length).toBe(s.provinces.length);
    for (const w of nav.wings) {
      if (w.mission === 'defend') expect(w.region).toBe(navair.regionOf(s, w.base));
      if ((w.mission === 'superiority' || w.mission === 'strike') && w.region !== undefined && w.region >= 0) expect(navair.regionOwner(s, w.region)).toBe(w.target);
    }
    expect(navair.migrateAirRegions(s, realWarScenario().military)).toBe(false);
    runDays(s, 5);
    expect(Object.keys(nav.ar ?? {}).length).toBeGreaterThan(0);
  });
});

describe('air region screens', () => {
  it('region panel, map view and colours render without NaN or undefined; send rows preview the share', async () => {
    const ui = await import('../src/ui/airRegions');
    const s = fresh(1, 'RUS');
    runDays(s, 2);
    const world = {
      provinces: s.provinces.map((_, i) => ({ lx: s.navair!.plon[i], ly: -s.navair!.plat[i], name: `P${i}` })),
      countryById: new Map(Object.keys(s.countries).map((c) => [c, { name: c, shortName: c, colour: '#336699' }])),
    } as never;
    const p = findProv(s, 'UKR', 'Donetsk');
    const r = navair.regionOf(s, p);
    const html = ui.airRegionPanelHtml(s, world, 'RUS', r, p);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(html).toMatch(/Send a wing/);
    expect(html).toMatch(/data-ar-send=/);
    expect(html).toMatch(/Your side here: <b>\d+%<\/b> → <b[^>]*>\d+%<\/b>/);
    const view = ui.airRegionView(s, world, 'RUS', r)!;
    expect(view.provRegion.length).toBe(s.provinces.length);
    expect(view.labels.some((l) => l.i === r)).toBe(true);
    const col = ui.airRegionColours(s, 'RUS');
    expect(col.every((c) => typeof c === 'number' && Number.isFinite(c))).toBe(true);
    // Indonesia at peace: its own regions, no NaN.
    const j = findProv(s, 'IDN', 'Jakarta');
    expect(ui.airRegionPanelHtml(s, world, 'IDN', navair.regionOf(s, j), j)).not.toMatch(/NaN|undefined|Infinity/);
  });
});
