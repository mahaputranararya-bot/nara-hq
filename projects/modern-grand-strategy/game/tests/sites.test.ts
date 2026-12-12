// Rework 5b: resource sites engine (design v0.3 §3.3–3.5): calibration, depletion, surveys, building on sites,
// determinism, old saves, and a 10-year run of the whole world.
import { describe, expect, it, vi } from 'vitest';
import { createInitialState, queueOrder, resources as RS, runDays, type GameState } from '../src/sim';
import { makeSave, saveFromJson, saveToJson, SAVE_VERSION } from '../src/ui/save';
import { realWarScenario } from './helpers/realWorld';
import { findProv } from './helpers/names';

vi.setConfig({ testTimeout: 180000 });

const fresh = (seed = 1, player: string | null = null) =>
  createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, player);

function badNumbers(x: unknown, path = 'state', out: string[] = []): string[] {
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) out.push(path);
  } else if (Array.isArray(x)) x.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) badNumbers(v, `${path}.${k}`, out);
  return out;
}

const siteIdx = (id: string) => RS.SITE_INDEX.get(id)!;

describe('calibration (the start plays the same)', () => {
  const s = fresh();
  const res = s.resources!;

  it('loads every site from data/sites.json into the state', () => {
    expect(res.sites!.length).toBe(RS.SITES.length);
    res.sites!.forEach((x, i) => {
      const d = RS.SITES[i];
      expect(x.id).toBe(d.id);
      expect(x.level).toBe(d.discovered ? d.startLevel : 0);
      expect(x.reserve).toBe(d.reserve);
      expect(x.startReserve).toBe(d.reserve);
      expect(x.condition).toBe(1);
      expect(x.rate).toBeGreaterThan(0);
    });
  });

  it("each country's site output equals its national output (within 1%) for every resource it has sites of", () => {
    const sum = new Map<string, number>();
    res.sites!.forEach((_, i) => {
      const d = RS.SITES[i];
      const k = `${d.country}|${d.resource}`;
      sum.set(k, (sum.get(k) ?? 0) + RS.siteOutput(s, i));
    });
    let n = 0;
    for (const [k, v] of sum) {
      const [c, r] = k.split('|');
      const p0 = res.countries[c]?.prod0[RS.RES_INDEX[r as RS.ResourceId]];
      if (!p0) continue;
      n++;
      expect(Math.abs(v / p0 - 1), k).toBeLessThan(0.01);
    }
    expect(n).toBeGreaterThan(250);
  });

  it('production at the start equals the data for every country and resource (sites, war and fallback together)', () => {
    for (const [c, cr] of Object.entries(res.countries))
      for (let r = 0; r < RS.RES_IDS.length; r++) if (cr.prod0[r] > 0) expect(Math.abs(cr.prod[r] / cr.prod0[r] - 1), `${c} ${RS.RES_IDS[r]}`).toBeLessThan(0.01);
  });

  it('the example sites follow the formula of §3.3 (level × rate × quality × transport × power × condition)', () => {
    const i = siteIdx('minerals-idn-01');
    const x = res.sites![i];
    const { tf, pf } = RS.siteFactors(s, i);
    expect(pf).toBeLessThan(1); // mines need power
    expect(RS.siteOutput(s, i)).toBeCloseTo(x.level * x.rate * x.quality * tf * pf * x.condition, 9);
    expect(RS.siteFactors(s, siteIdx('oil-idn-01')).pf).toBe(1); // oil runs its own power
  });

  it('Central Sulawesi keeps its 45% of Indonesian nickel', () => {
    const cs = findProv(s, 'IDN', 'Central Sulawesi');
    const d = RS.provinceDeposits(s, cs).find((x) => x.r === RS.RES_INDEX.minerals)!;
    expect(d.share).toBeCloseTo(0.45, 2);
    expect(d.listed).toBe(true);
  });
});

describe('depletion (§3.4)', () => {
  it('reserves fall by what the site produces; output slows below 20% of the start reserve', () => {
    const s = fresh(2, 'IDN');
    const i = siteIdx('minerals-idn-07'); // small nickel site, ~13 years of reserve
    const x = s.resources!.sites![i];
    const r0 = x.reserve!;
    const out0 = RS.siteOutput(s, i);
    RS.sitesMonthly(s);
    const used = r0 - x.reserve!;
    expect(used).toBeCloseTo(RS.siteMarketOutput(s, i) / 12, 6);
    x.reserve = 0.1 * x.startReserve!;
    expect(RS.siteOutput(s, i)).toBeCloseTo(out0 * 0.5, 6);
    x.reserve = 0;
    expect(RS.siteOutput(s, i)).toBe(0);
  });

  it('a news line when a player site has 10 years left (once)', () => {
    const s = fresh(3, 'IDN');
    const i = siteIdx('minerals-idn-07');
    const x = s.resources!.sites![i];
    x.reserve = 9 * RS.siteMarketOutput(s, i);
    RS.sitesMonthly(s);
    RS.sitesMonthly(s);
    const n = s.resources!.news.filter((e) => e.kind === 'site_low');
    expect(n.length).toBe(1);
    expect(n[0].text).toMatch(/years left/);
    expect(s.events.some((e) => /years left/.test(e.text))).toBe(true);
  });
});

describe('surveys and discovery (§3.5)', () => {
  it('chance = 40% + 5% × digital, halving on repeats', () => {
    expect(RS.surveyChance(0, 0)).toBeCloseTo(0.4, 9);
    expect(RS.surveyChance(6, 0)).toBeCloseTo(0.7, 9);
    expect(RS.surveyChance(6, 1)).toBeCloseTo(0.35, 9);
    expect(RS.surveyChance(10, 2)).toBeCloseTo(0.225, 9);
  });

  it('finds hidden sites in the province and its neighbours at about that rate', () => {
    let tries = 0;
    let found = 0;
    const base = fresh(4, 'IDN');
    const nm = findProv(base, 'IDN', 'North Maluku');
    const targets = RS.surveyTargets(base, 'IDN', nm);
    expect(targets.length).toBeGreaterThanOrEqual(4);
    const dig = base.provinces[nm].econ!.kinds.digital * base.provinces[nm].econ!.cond.digital;
    for (let d = 0; d < 60; d++) {
      const s = JSON.parse(JSON.stringify(base)) as GameState;
      s.day = d * 7;
      const got = RS.runSurvey(s, 'IDN', nm);
      tries += targets.length;
      found += got.length;
      for (const i of got) {
        expect(s.resources!.sites![i].discovered).toBe(true);
        expect(s.resources!.sites![i].level).toBe(0);
      }
    }
    const p = RS.surveyChance(dig, 0);
    expect(found / tries).toBeGreaterThan(p - 0.1);
    expect(found / tries).toBeLessThan(p + 0.1);
  });

  it('a Survey office opening runs a survey; found sites can then be built (level 0 → 1) and add output', () => {
    const s = fresh(5, 'IDN');
    const nm = findProv(s, 'IDN', 'North Maluku');
    queueOrder(s, { kind: 'start_project', country: 'IDN', type: 'survey_office', province: nm });
    runDays(s, 1);
    const p = s.projects.find((x) => x.type === 'survey_office')!;
    expect(p).toBeTruthy();
    p.daysBuilt = p.buildDays - 1;
    runDays(s, 1);
    expect(p.status).toBe('open');
    const targets = RS.SITES.map((_, i) => i).filter((i) => !RS.SITES[i].discovered);
    const surveyed = targets.filter((i) => s.resources!.sites![i].surveys > 0);
    expect(surveyed.length).toBeGreaterThan(0);
    const found = surveyed.filter((i) => s.resources!.sites![i].discovered);
    expect(found.length).toBeGreaterThan(0); // seeded: this seed finds at least one
    const i = found[0];
    const pv = RS.previewSite(s, 'IDN', i)!;
    expect(pv.blocked).toBeNull();
    expect(pv.level).toBe(0);
    expect(pv.outputAfter).toBeGreaterThan(0);
    queueOrder(s, { kind: 'build_site', country: 'IDN', site: RS.SITES[i].id });
    runDays(s, 1);
    const q = s.projects.find((x) => x.site === RS.SITES[i].id)!;
    q.daysBuilt = q.buildDays - 1;
    runDays(s, 1);
    expect(s.resources!.sites![i].level).toBe(1);
    expect(RS.siteOutput(s, i)).toBeCloseTo(pv.outputAfter, 6);
  });
});

describe('building on a site', () => {
  it('preview: cost, build time, output gain, years left, revenue; blocked reasons', () => {
    const s = fresh(6, 'IDN');
    const i = siteIdx('coal-idn-03');
    const pv = RS.previewSite(s, 'IDN', i)!;
    expect(pv.blocked).toBeNull();
    expect(pv.toLevel).toBe(pv.level + 1);
    expect(pv.cost).toBeGreaterThan(30e6);
    expect(pv.outputAfter / pv.outputNow).toBeCloseTo((pv.level + 1) / pv.level, 6);
    expect(pv.valuePerYear).toBeGreaterThan(0);
    expect(pv.revenuePerYear).toBeGreaterThan(0);
    expect(pv.revenuePerYear).toBeLessThan(pv.valuePerYear);
    expect(pv.yearsLeftAfter!).toBeLessThan(pv.yearsLeftNow!);
    expect(RS.canBuildSite(s, 'IDN', siteIdx('minerals-idn-01'))).toMatch(/top level/);
    expect(RS.canBuildSite(s, 'IDN', siteIdx('minerals-idn-08'))).toMatch(/Not discovered/);
    expect(RS.canBuildSite(s, 'MYS', i)).toMatch(/own and control/);
    queueOrder(s, { kind: 'build_site', country: 'IDN', site: 'minerals-idn-08' });
    runDays(s, 1);
    expect(s.events.some((e) => e.kind === 'order_rejected' && /Not discovered/.test(e.text))).toBe(true);
  });

  it('a site project does not use a building slot', () => {
    const s = fresh(6, 'IDN');
    const i = siteIdx('coal-idn-03');
    queueOrder(s, { kind: 'build_site', country: 'IDN', site: 'coal-idn-03' });
    runDays(s, 1);
    const p = s.projects.find((x) => x.site === 'coal-idn-03')!;
    expect(p.level).toBe(s.resources!.sites![i].level + 1);
    expect(RS.canBuildSite(s, 'IDN', i)).toMatch(/Already building/);
    expect(s.provinces[RS.SITES[i].province].econ!.buildings.mine ?? 0).toBe(0);
  });
});

describe('determinism, saves and a 10-year world run', () => {
  it('the same seed gives the same sites after a year', () => {
    const a = fresh(7);
    const b = fresh(7);
    runDays(a, 365);
    runDays(b, 365);
    expect(JSON.stringify(a.resources!.sites)).toBe(JSON.stringify(b.resources!.sites));
    expect(a.resources!.idx).toEqual(b.resources!.idx);
  });

  it('old saves (before sites) load: production on the loaded day is unchanged', () => {
    const s = fresh(8, 'IDN');
    runDays(s, 40);
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    delete old.resources!.sites;
    old.resources!.mine = {};
    const json = saveToJson({ ...makeSave(old), version: 3 });
    const loaded = saveFromJson(json).state;
    expect(loaded.resources!.sites!.length).toBe(RS.SITES.length);
    expect(loaded.resources!.mine).toBeUndefined();
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(4);
    // What the old rule produced on that day (old mines included) = what the migrated game produces.
    const cs = findProv(old, 'IDN', 'Central Sulawesi');
    const old2 = JSON.parse(JSON.stringify(old)) as GameState;
    old2.resources!.mine = { [cs]: 0.2 };
    const before = RS.baseProduction(old2, true);
    RS.ensureSites(old2);
    const after = RS.baseProduction(old2);
    const plain = RS.baseProduction(loaded);
    for (const c of Object.keys(before))
      for (let r = 0; r < RS.RES_IDS.length; r++) {
        expect(Math.abs(before[c][r] - after[c][r]), `${c} ${RS.RES_IDS[r]}`).toBeLessThanOrEqual(1e-9 * Math.max(1, before[c][r]));
      }
    // The old Central Sulawesi mine (+20%) is kept inside the calibration.
    expect(after.IDN[RS.RES_INDEX.minerals]).toBeGreaterThan(plain.IDN[RS.RES_INDEX.minerals]);
  });

  it('10 years, all countries: no NaN, prices sane, reserves never negative, some sites run low, AI builds on sites', () => {
    const s = fresh(1);
    const prod0 = [...s.resources!.worldProd];
    runDays(s, 3652);
    const res = s.resources!;
    expect(badNumbers(res)).toEqual([]);
    // Rework 5d: no double growth. Output from sites (no capacity trend) stays plausible: 0.9–1.3× the start.
    for (const id of ['oil', 'gas', 'coal', 'iron', 'minerals', 'food'] as const) {
      const r = RS.RES_INDEX[id];
      expect(res.worldProd[r] / prod0[r], id).toBeGreaterThan(0.9);
      expect(res.worldProd[r] / prod0[r], id).toBeLessThan(1.3);
    }
    // AI countries build processing plants and survey offices.
    expect(Object.values(res.countries).some((cr) => (cr.chain?.plants.length ?? 0) > 0)).toBe(true);
    expect(s.projects.some((p) => p.type === 'survey_office')).toBe(true);
    for (let r = 0; r < RS.RES_IDS.length; r++) {
      expect(res.idx[r]).toBeGreaterThan(0.6);
      expect(res.idx[r]).toBeLessThan(1.6);
      expect(res.worldShort[r]).toBeLessThan(0.05);
    }
    let low = 0;
    for (const x of res.sites!) {
      if (x.reserve !== null) expect(x.reserve).toBeGreaterThanOrEqual(0);
      if (x.startReserve && x.reserve! < 0.2 * x.startReserve) low++;
    }
    expect(low).toBeGreaterThan(3);
    expect(low).toBeLessThan(80);
    expect(s.projects.some((p) => p.site)).toBe(true);
  });
});
