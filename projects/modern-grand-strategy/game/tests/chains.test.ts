// Rework 5d: production chains (design v0.3 §3.6), no double growth of site output, resource Desk cards,
// determinism.
import { describe, expect, it, vi } from 'vitest';
import { createInitialState, desk as D, resources as RS, runDays, type GameState } from '../src/sim';
import { startProject } from '../src/sim/economy/projects';
import { projectCost } from '../src/sim/economy/projects';
import { realWarScenario } from './helpers/realWorld';
import { findProv } from './helpers/names';

vi.setConfig({ testTimeout: 180000 });

const fresh = (seed = 1, player: string | null = null) =>
  createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, player);
const MIN = RS.RES_INDEX.minerals;
const smelter = RS.CHAIN_BY_BUILDING.smelter;

/** Gives a country a finished building level in a province (as if it had opened). */
function give(s: GameState, prov: number, type: string, level: number) {
  s.provinces[prov].econ!.buildings[type] = level;
}

describe('production chains: input rule, idle, value multiplier', () => {
  it('a smelter in Indonesia is fed from home nickel; in Japan from imports (+10%)', () => {
    const s = fresh(1);
    const idn = RS.feedChain(s, 'IDN', smelter, 2);
    expect(idn.need).toBeCloseTo(2 * RS.inputPerLevel(smelter), 9);
    expect(idn.fed).toBeCloseTo(1, 9);
    expect(idn.home).toBeCloseTo(idn.need, 9);
    expect(idn.imported).toBe(0);
    const jpn = RS.feedChain(s, 'JPN', smelter, 2);
    expect(jpn.fed).toBeGreaterThan(0.9);
    expect(jpn.imported).toBeGreaterThan(jpn.home);
    // Imports cost 10% more, so value added is lower than with home ore.
    expect(jpn.added).toBeLessThan(idn.added);
  });

  it('value added = (multiplier − 1) × input value at the world price', () => {
    const s = fresh(1);
    const p = RS.feedChain(s, 'IDN', smelter, 1);
    const inputValue = p.home * RS.resourceUnitValue(MIN) * RS.priceRatio(s, MIN);
    expect(p.value).toBeCloseTo(3 * inputValue, 0);
    expect(p.added).toBeCloseTo(2 * inputValue, 0);
    expect(p.added / 1e9).toBeCloseTo(0.3, 2); // $0.15 bn of ore a year → $0.45 bn of metal
  });

  it('no input → the plant idles (no value, no jobs) and the Desk offers the idle card', () => {
    const s = fresh(1, 'JPN');
    const cr = s.resources!.countries.JPN;
    cr.prod[MIN] = 0;
    cr.short[MIN] = 1; // imports blocked (sanctions, blockade)
    const p = RS.feedChain(s, 'JPN', smelter, 3);
    expect(p.fed).toBe(0);
    expect(p.added).toBe(0);
    const tokyo = s.countries.JPN.econ!.provinces[0];
    give(s, tokyo, 'smelter', 3);
    RS.chainsMonthly(s);
    expect(cr.chain!.plants[0].fed).toBe(0);
    expect(cr.chain!.jobs).toBeCloseTo(0, 9);
    expect(D.eligibleCards(s, 'JPN').some((x) => x.def.id === 'desk_plant_idle')).toBe(true);
    // Buying through middlemen makes the input available (for a year).
    cr.chain!.help = { smelter: s.day + 365 };
    expect(RS.feedChain(s, 'JPN', smelter, 3).fed).toBeCloseTo(1, 9);
  });

  it('jobs, home steel and home fuel', () => {
    const s = fresh(1);
    const cs = findProv(s, 'IDN', 'Central Sulawesi');
    give(s, cs, 'smelter', 4);
    give(s, cs, 'steel_mill', 5);
    give(s, cs, 'refinery', 2);
    const before = projectCost(s, 'IDN', 'railway', cs);
    RS.chainsMonthly(s);
    const ch = s.resources!.countries.IDN.chain!;
    expect(ch.jobs).toBeCloseTo(Math.max(-0.5, -0.05 * 11), 6);
    expect(ch.steelCut).toBeGreaterThan(0);
    expect(ch.steelCut).toBeLessThanOrEqual(0.1);
    expect(projectCost(s, 'IDN', 'railway', cs)).toBeCloseTo(before * (1 - ch.steelCut), 0);
    expect(ch.fuelCover).toBeGreaterThan(0);
    expect(ch.tax).toBeCloseTo(0.15 * ch.added, 0);
  });

  it('the Build card shows the chain (value, input from home, supply) and a smelter pays back', () => {
    const s = fresh(1, 'IDN');
    const cs = findProv(s, 'IDN', 'Central Sulawesi');
    const pv = RS.previewChain(s, 'IDN', 'smelter')!;
    expect(pv.homeShare).toBeCloseTo(1, 6);
    expect(pv.addedPerYear).toBeGreaterThan(0);
    expect(pv.jobs).toBeCloseTo(-0.05, 9);
    const cost = projectCost(s, 'IDN', 'smelter', cs);
    expect(cost / pv.addedPerYear).toBeLessThan(5);
  });
});

describe('no double growth: the capacity trend does not grow site output', () => {
  it('raising the old capacity multiplier leaves site-based production unchanged (food keeps its trend)', () => {
    const s = fresh(1);
    const res = s.resources!;
    const prodWith = (cap: number, r: number) => {
      res.cap[r] = cap;
      const b = RS.baseProduction(s);
      return b.IDN[r] * cap;
    };
    const a = prodWith(1, MIN);
    const b = prodWith(1.5, MIN);
    // Only the tiny calibration rest `k` follows the trend.
    expect(Math.abs(b / a - 1)).toBeLessThan(0.01);
    const F = RS.RES_INDEX.food;
    const fa = prodWith(1, F);
    const fb = prodWith(1.5, F);
    expect(fb / fa).toBeGreaterThan(1.4);
    res.cap[MIN] = 1;
    res.cap[F] = 1;
  });
});

describe('resource Desk cards', () => {
  it('site running dry: exploration adds reserve; survey found: open it now starts a level-1 project', () => {
    const s = fresh(1, 'IDN');
    runDays(s, 2);
    const res = s.resources!;
    // Pick one of Indonesia's producing sites and nearly empty it.
    const i = res.sites!.findIndex((x, k) => x.level > 0 && x.reserve != null && RS.SITES[k].country === 'IDN' && RS.SITES[k].resource === 'coal');
    const x = res.sites![i];
    // A small field: 5 years of output left (above the 20% slowdown).
    x.reserve = x.startReserve = RS.siteOutput(s, i) * RS.perYear(RS.RES_INDEX.coal) * 5;
    s.desk!.cards = [];
    s.desk!.last = {};
    const el = D.eligibleCards(s, 'IDN').find((c) => c.def.id === 'desk_site_dry');
    expect(el?.pick.site).toBe(RS.SITES[i].id);
    s.desk!.cards = [];
    s.desk!.last = {};
    const card = { uid: 1, def: 'desk_site_dry', source: 'resources' as const, title: 't', text: 't', day: s.day, deadline: s.day + 30, province: RS.SITES[i].province, country: null, site: RS.SITES[i].id, options: [] };
    const opt = D.DESK_CARDS.find((c) => c.id === 'desk_site_dry')!.options.find((o) => o.id === 'explore')!;
    const lines = D.describeOption(s, 'IDN', card, opt).map((l) => l.text).join(' | ');
    expect(lines).toMatch(/reserve \+15% of its start/);
    const r0 = x.reserve!;
    D.applyDeskOption(s, 'IDN', card, opt);
    expect(x.reserve!).toBeCloseTo(r0 + 0.15 * x.startReserve!, 3);
    expect(x.deskCards).toContain('desk_site_dry');
    // Survey found.
    const h = res.sites!.findIndex((y, k) => !y.discovered && RS.SITES[k].country === 'IDN' && RS.SITES[k].resource !== 'food');
    res.sites![h].discovered = true;
    res.sites![h].level = 0;
    res.sites![h].foundDay = s.day;
    expect(D.eligibleCards(s, 'IDN').some((c) => c.def.id === 'desk_survey_found' && c.pick.site === RS.SITES[h].id)).toBe(true);
    const card2 = { ...card, def: 'desk_survey_found', province: RS.SITES[h].province, site: RS.SITES[h].id };
    const build = D.DESK_CARDS.find((c) => c.id === 'desk_survey_found')!.options.find((o) => o.id === 'build')!;
    expect(D.describeOption(s, 'IDN', card2, build).map((l) => l.text).join(' | ')).toMatch(/Starts .* level 1: costs/);
    D.applyDeskOption(s, 'IDN', card2, build);
    expect(s.projects.some((p) => p.site === RS.SITES[h].id && p.status === 'building')).toBe(true);
  });

  it('new mine protest: stricter rules cut that site 10%', () => {
    const s = fresh(1, 'IDN');
    const i = s.resources!.sites!.findIndex((x, k) => x.level > 0 && RS.SITES[k].country === 'IDN' && RS.SITES[k].resource === 'minerals');
    const p = RS.startSiteProject(s, 'IDN', i);
    p.status = 'open';
    p.openedDay = s.day;
    expect(D.eligibleCards(s, 'IDN').some((c) => c.def.id === 'desk_mine_protest')).toBe(true);
    const card = { uid: 1, def: 'desk_mine_protest', source: 'resources' as const, title: 't', text: 't', day: s.day, deadline: s.day + 30, province: RS.SITES[i].province, country: null, site: RS.SITES[i].id, options: [] };
    const opt = D.DESK_CARDS.find((c) => c.id === 'desk_mine_protest')!.options.find((o) => o.id === 'rules')!;
    const out0 = RS.siteOutput(s, i);
    D.applyDeskOption(s, 'IDN', card, opt);
    expect(RS.siteOutput(s, i)).toBeCloseTo(out0 * 0.9, 9);
    expect(D.eligibleCards(s, 'IDN').some((c) => c.def.id === 'desk_mine_protest')).toBe(false);
  });
});

describe('determinism', () => {
  it('same seed → same chains, sites and prices after 3 years', () => {
    const a = fresh(5);
    const b = fresh(5);
    runDays(a, 1100);
    runDays(b, 1100);
    expect(JSON.stringify(a.resources!.idx)).toBe(JSON.stringify(b.resources!.idx));
    expect(JSON.stringify(a.resources!.sites)).toBe(JSON.stringify(b.resources!.sites));
    const ch = (s: GameState) => Object.entries(s.resources!.countries).map(([c, cr]) => [c, cr.chain?.added ?? 0]);
    expect(JSON.stringify(ch(a))).toBe(JSON.stringify(ch(b)));
    void startProject;
  });
});
