// Stage 6 step 3: resources and trade — real-looking start, world balance, prices that react to lost supply
import { findProv } from './helpers/names';
// (sanctions, blockades, export bans, war), shortages that hurt, mines, the AI, determinism, save/load, 10 years.
import { describe, expect, it, vi } from 'vitest';
import { createInitialState, queueOrder, resources as RS, runDays, tick, canStartProject, type GameState } from '../src/sim';
import { fighterOf } from '../src/sim/military/combat';
import { relation } from '../src/sim/diplomacy';
import { makeSave, saveFromJson, saveToJson } from '../src/ui/save';
import { realWarScenario } from './helpers/realWorld';
import { rentsFromInput } from '../src/sim/state';

vi.setConfig({ testTimeout: 120000 });

function badNumbers(x: unknown, path = 'state', out: string[] = []): string[] {
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) out.push(path);
  } else if (Array.isArray(x)) x.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) badNumbers(v, `${path}.${k}`, out);
  return out;
}

const fresh = (seed = 1, player: string | null = null, opts: Record<string, boolean> = {}) =>
  createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true, ...opts } }, seed, player);
const R = (id: RS.ResourceId) => RS.RES_INDEX[id];
const provIdx = (s: GameState, owner: string, name: string) => findProv(s, owner, name);
/** Runs the monthly resource step on its own (walk fixed at the start price) n times. */
const months = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) RS.resourcesMonthly(s, i + 1, s.resources!.walk);
};
const net = (s: GameState, c: string, r: number) => s.resources!.countries[c].prod[r] - s.resources!.countries[c].dem[r];
const topBuyer = (s: GameState, c: string, r: number) => s.resources!.countries[c].to[r][0]?.[0];
const topSeller = (s: GameState, c: string, r: number) => s.resources!.countries[c].from[r][0]?.[0];

describe('the start (1 January 2025)', () => {
  const s = fresh();
  const res = s.resources!;

  it('world supply and demand balance for every resource, nobody is short, prices start at 1', () => {
    for (let r = 0; r < RS.RES_IDS.length; r++) {
      expect(res.worldDem[r]).toBeGreaterThan(0);
      expect(Math.abs(res.worldDem[r] / res.worldProd[r] - 1)).toBeLessThan(0.001);
      expect(res.worldShort[r]).toBeLessThan(0.002);
      expect(res.idx[r]).toBe(1);
      // Exports = imports worldwide.
      let ex = 0;
      let im = 0;
      for (const cr of Object.values(res.countries)) ((ex += cr.exp[r]), (im += cr.imp[r]));
      expect(Math.abs(ex - im) / Math.max(1, ex)).toBeLessThan(1e-9);
    }
    expect(s.world.oil).toBeCloseTo(74.58, 1);
  });

  it('the big producers look right (Indonesia nickel and coal, Saudi oil, Taiwan chips, Russia/Ukraine grain, Australia iron)', () => {
    expect(net(s, 'IDN', R('minerals'))).toBeGreaterThan(20);
    expect(topBuyer(s, 'IDN', R('minerals'))).toBe('CHN');
    expect(net(s, 'IDN', R('coal'))).toBeGreaterThan(400);
    expect(net(s, 'SAU', R('oil'))).toBeGreaterThan(6);
    expect(net(s, 'TWN', R('chips'))).toBeGreaterThan(80);
    expect(topBuyer(s, 'TWN', R('chips'))).toBe('CHN');
    expect(net(s, 'RUS', R('food'))).toBeGreaterThan(30);
    expect(net(s, 'UKR', R('food'))).toBeGreaterThan(25);
    expect(net(s, 'AUS', R('iron'))).toBeGreaterThan(800);
    expect(net(s, 'CHN', R('iron'))).toBeLessThan(-1000);
    expect(net(s, 'JPN', R('oil'))).toBeLessThan(-2.5);
    expect(net(s, 'EGY', R('food'))).toBeLessThan(-15);
    // Sanctions in force: Russian oil goes to China/India, not to the EU or the USA.
    const ruBuyers = res.countries.RUS.to[R('oil')].map(([c]) => c);
    expect(ruBuyers).toContain('CHN');
    expect(ruBuyers.some((c) => ['USA', 'DEU', 'FRA'].includes(c))).toBe(false);
  });

  it('deposits by province where the data names them (nickel in Sulawesi and North Maluku, coal in Kalimantan)', () => {
    const dep = (c: string, p: string) => RS.provinceDeposits(s, provIdx(s, c, p)).filter((d) => d.listed).map((d) => RS.RES_IDS[d.r]);
    expect(dep('IDN', 'Central Sulawesi')).toContain('minerals');
    expect(dep('IDN', 'North Maluku')).toContain('minerals');
    expect(dep('IDN', 'East Kalimantan')).toEqual(expect.arrayContaining(['coal', 'gas', 'oil']));
    expect(dep('SAU', 'Eastern')).toContain('oil');
    expect(dep('IDN', 'Jakarta')).toEqual([]);
    expect(RS.hasDeposit(s, provIdx(s, 'IDN', 'Central Sulawesi'))).toBe(true);
    expect(RS.hasDeposit(s, provIdx(s, 'IDN', 'Jakarta'))).toBe(false);
  });

  it('is neutral: no growth effect, resource revenue equals the old rule on day 0', () => {
    for (const c of ['IDN', 'SAU', 'RUS', 'NOR', 'CHN']) {
      const e = s.countries[c].econ!;
      expect(e.res!.growth).toBeCloseTo(0, 12);
      expect(e.res!.mood).toBeCloseTo(0, 12);
      expect(RS.resourceRevenueYear(s, c)! / e.rev0.resource).toBeCloseTo(1, 6);
    }
  });

  it('resources are off unless the option is set (older test worlds unchanged)', () => {
    const t = createInitialState({ ...realWarScenario(), options: { diplomacy: true } }, 1, null);
    expect(t.resources).toBeUndefined();
    expect(t.countries.IDN.econ!.res).toBeUndefined();
  });
});

describe('prices react to lost supply', () => {
  it('sanctions on Saudi Arabia by every buyer strand its oil and raise the oil price for everyone', () => {
    const a = fresh(3);
    const b = fresh(3);
    const d = b.diplomacy!;
    for (const c of Object.keys(b.countries)) if (c !== 'SAU' && b.countries[c].econ) d.sanctions.push({ by: c, target: 'SAU', since: 0 });
    d.rev++;
    months(a, 4);
    months(b, 4);
    const o = R('oil');
    // (A few buyers may lift their sanctions to get oil again: the AI reacts.)
    expect(b.resources!.countries.SAU.exp[o]).toBeLessThan(a.resources!.countries.SAU.exp[o] * 0.3);
    expect(b.resources!.countries.SAU.unsold[o]).toBeGreaterThan(0.4);
    expect(b.resources!.idx[o]).toBeGreaterThan(a.resources!.idx[o] * 1.15);
    expect(b.world.oil).toBeGreaterThan(a.world.oil * 1.15);
    // Everyone pays: Japan's oil bill and its fuel-price inflation go up next month.
    expect(RS.priceRatio(b, o)).toBeGreaterThan(1.15);
  });

  it('a blockade of Taiwan cuts its chip exports and raises chip prices; trade with a land neighbour still works', () => {
    const a = fresh(4);
    const b = fresh(4);
    b.navair!.countries.TWN.blockade = 0.9;
    b.navair!.countries.TWN.blockade0 = 0;
    months(a, 3);
    months(b, 3);
    const c = R('chips');
    expect(b.resources!.countries.TWN.exp[c]).toBeLessThan(a.resources!.countries.TWN.exp[c] * 0.3);
    expect(b.resources!.idx[c]).toBeGreaterThan(a.resources!.idx[c] * 1.2);
    expect(b.resources!.countries.TWN.why[R('oil')]!.blockade).toBeGreaterThan(0.5);
  });

  it('a war blocks trade between the two sides (Taiwan chips no longer go to China)', () => {
    const s = fresh(5);
    s.wars.push({ id: 'test', name: 'Test war', participants: [], mil: { sideA: ['CHN'], sideB: ['TWN'], ended: false } as never });
    months(s, 2);
    expect(s.resources!.countries.TWN.to[R('chips')].map(([x]) => x)).not.toContain('CHN');
    expect(s.resources!.countries.CHN.why[R('chips')]!.war).toBeGreaterThan(0.1);
  });
});

describe('shortages hurt; export bans', () => {
  it('Egypt cut off from grain sellers: food shortage, growth, approval and stability fall', () => {
    const s = fresh(6, 'EGY');
    const d = s.diplomacy!;
    const f = R('food');
    for (const c of Object.keys(s.countries)) if (c !== 'EGY' && (s.resources!.countries[c]?.exp[f] ?? 0) > 0) d.sanctions.push({ by: c, target: 'EGY', since: 0 });
    d.rev++;
    runDays(s, 62);
    const e = s.countries.EGY.econ!;
    expect(s.resources!.countries.EGY.short[f]).toBeGreaterThan(0.3);
    expect(s.resources!.countries.EGY.why[f]!.sanctions).toBeGreaterThan(0.5);
    expect(e.res!.growth).toBeLessThan(-0.5);
    expect(e.res!.mood).toBeLessThan(-8);
    expect(e.growth.terms.some((t) => t.key === 'res' && t.value < 0)).toBe(true);
    expect(s.countries.EGY.pol!.groups.workers.terms.some((t) => t.key === 'shortages' && t.value < 0)).toBe(true);
    expect(s.events.some((ev) => ev.kind === 'trade' && ev.country === 'EGY')).toBe(true);
  });

  it('a fuel shortage weakens land units', () => {
    const s = fresh(7);
    const div = s.military!.divisions.find((x) => x.country === 'UKR')!;
    const before = fighterOf(s, div, 1);
    s.countries.UKR.econ!.res!.mil = 0.6;
    const after = fighterOf(s, div, 1);
    expect((after.atk ?? 1) / (before.atk ?? 1)).toBeCloseTo(0.6, 5);
  });

  it('Indonesia bans nickel ore exports: exports stop, world mineral prices rise, China buys elsewhere and is unhappy, processing grows', () => {
    const a = fresh(8, 'IDN');
    const b = fresh(8, 'IDN');
    const m = R('minerals');
    const rel0 = relation(b, 'IDN', 'CHN');
    queueOrder(b, { kind: 'set_trade_policy', country: 'IDN', resource: 'minerals', ban: true });
    runDays(b, 2);
    // The main buyer is unhappy (a fading change).
    expect(relation(b, 'IDN', 'CHN')).toBeLessThan(rel0 - 5);
    runDays(a, 365);
    runDays(b, 363);
    const cr = b.resources!.countries.IDN;
    expect(cr.ban[m]).toBe(1);
    expect(cr.exp[m]).toBe(0);
    expect(b.resources!.idx[m]).toBeGreaterThan(a.resources!.idx[m] * 1.3);
    expect(topSeller(b, 'CHN', m)).not.toBe('IDN');
    expect(b.resources!.countries.AUS.net).toBeGreaterThan(a.resources!.countries.AUS.net);
    expect(cr.proc).toBeGreaterThan(0);
    expect(b.countries.IDN.econ!.res!.terms.some((t) => t.key === 'processing' && t.value > 0)).toBe(true);
    expect(b.resources!.news.some((n) => n.kind === 'ban' && n.country === 'IDN')).toBe(true);
    // An export tax brings money in; lifting the ban restores exports.
    queueOrder(b, { kind: 'set_trade_policy', country: 'IDN', resource: 'minerals', ban: false, tariff: 10 });
    runDays(b, 62);
    expect(b.resources!.countries.IDN.exp[m]).toBeGreaterThan(5);
    expect(b.countries.IDN.econ!.res!.duties).toBeGreaterThan(0);
  });

  it('mines and wells (rework 5b): allowed only where there is a site; opening raises that site one level and its output', () => {
    const s = fresh(9, 'IDN');
    const cs = provIdx(s, 'IDN', 'Central Sulawesi');
    expect(canStartProject(s, 'IDN', 'mine', provIdx(s, 'IDN', 'Jakarta'))).toMatch(/site/);
    expect(canStartProject(s, 'IDN', 'mine', cs)).toBeNull();
    queueOrder(s, { kind: 'start_project', country: 'IDN', type: 'mine', province: cs });
    runDays(s, 2);
    const p = s.projects.find((x) => x.type === 'mine')!;
    expect(p.site).toBeTruthy();
    const i = RS.SITE_INDEX.get(p.site!)!;
    const r = RS.RES_INDEX[RS.SITES[i].resource];
    const lvl = s.resources!.sites![i].level;
    const before = RS.provinceDeposits(s, cs).find((d) => d.r === r)!.units;
    p.daysBuilt = p.buildDays - 1;
    runDays(s, 2);
    expect(p.status).toBe('open');
    expect(s.resources!.sites![i].level).toBe(lvl + 1);
    expect(RS.provinceDeposits(s, cs).find((d) => d.r === r)!.units).toBeGreaterThan(before * 1.1);
  });
});

describe('AI', () => {
  it('a grain price spike makes some poorer exporters ban grain exports; they lift it when prices fall', () => {
    const s = fresh(10);
    const f = R('food');
    s.resources!.idx[f] = 1.6;
    for (let i = 0; i < 24; i++) RS.aiResources(s), (s.day += 1);
    const banned = Object.entries(s.resources!.countries).filter(([, cr]) => cr.ban[f]).map(([c]) => c);
    expect(banned.length).toBeGreaterThan(0);
    for (const c of banned) expect(s.countries[c].econ!.incomeGroup).not.toBe('high');
    s.resources!.idx[f] = 1.0;
    s.day += 200;
    for (let i = 0; i < 40; i++) RS.aiResources(s), (s.day += 1);
    expect(Object.values(s.resources!.countries).filter((cr) => cr.ban[f]).length).toBeLessThan(banned.length);
  });
});

describe('Stage 6 step 6 fixes: price follows shortage (B1), resource revenue without rent data (B6)', () => {
  it('10 years of export bans (Indonesia nickel, Russia and Ukraine grain): no growing world shortage under a falling price', () => {
    const s = fresh(4, 'IDN');
    const m = R('minerals');
    queueOrder(s, { kind: 'set_trade_policy', country: 'IDN', resource: 'minerals', ban: true });
    // Other resources go through the same price rule: ban grain from two big exporters too.
    for (const c of ['RUS', 'UKR']) queueOrder(s, { kind: 'set_trade_policy', country: c, resource: 'food', ban: true });
    runDays(s, 1);
    for (const c of ['IDN', 'RUS', 'UKR']) expect(s.resources!.countries[c].ban[c === 'IDN' ? m : R('food')]).toBe(1);
    const res = s.resources!;
    const shortQ: number[][] = [];
    const idxQ: number[][] = [];
    for (let q = 0; q < 40; q++) {
      runDays(s, 91);
      shortQ.push([...res.worldShort]);
      idxQ.push([...res.idx]);
    }
    // After the first year the world shortage stays small for every resource (price and new building close the gap).
    // Rework 5d: without the capacity trend, only AI building on sites adds supply, so the gap left by Indonesia's
    // nickel ban closes more slowly (3–6% of world minerals use stays unmet, at about twice the start price);
    // the other resources stay under 3% as before.
    for (let q = 4; q < 40; q++) for (let r = 0; r < RS.RES_IDS.length; r++) expect(shortQ[q][r]).toBeLessThan(r === m ? 0.08 : 0.03);
    // Shortage and price never drift apart: a shortage that grows over a year comes with a price that does not fall.
    for (let q = 4; q + 4 < 40; q++)
      for (let r = 0; r < RS.RES_IDS.length; r++) {
        const dShort = shortQ[q + 4][r] - shortQ[q][r];
        // Rework 5d: new sites opening elsewhere make the price wobble a little (a few %) while the shortage
        // stays around 3%; the old bug was a steady fall under a growing shortage.
        if (dShort > 0.005) expect(idxQ[q + 4][r]).toBeGreaterThanOrEqual(idxQ[q][r] * 0.95);
      }
    // The ban still keeps minerals dearer than at the start after 10 years, and importers are not left short.
    expect(res.idx[m]).toBeGreaterThan(1.05);
    // (5d: big importers can be up to ~6% short while the ban lasts; was under 5% with the capacity trend.)
    for (const c of ['CHN', 'JPN', 'DEU', 'USA']) expect(res.countries[c].short[m]).toBeLessThan(0.08);
    expect(badNumbers(res)).toEqual([]);
  }, 240000);

  it('Venezuela (no rent data) earns state resource revenue from its oil, with the same start total revenue', () => {
    const s = fresh(1, null);
    const e = s.countries.VEN.econ!;
    expect(e.rev0.resource).toBeGreaterThan(0);
    runDays(s, 40);
    expect(e.revenue.resource).toBeGreaterThan(0);
  });
});

describe('10 years, AI-only world with resources and trade', () => {
  it('no NaN, growth bounds hold, prices stay sane, no lasting shortages in peace, AI wars stay rare', () => {
    const s = fresh(1, null);
    const growthBad: string[] = [];
    const inWar = new Set<string>();
    let maxIdx = 0;
    let minIdx = 9;
    for (let d = 0; d < 3653; d++) {
      const r = tick(s);
      for (const w of s.wars) if (w.mil && !w.mil.ended) for (const c of [...w.mil.sideA, ...w.mil.sideB]) inWar.add(c);
      if (r.newMonth) for (const v of s.resources!.idx) ((maxIdx = Math.max(maxIdx, v)), (minIdx = Math.min(minIdx, v)));
      if (!r.newYear) continue;
      for (const [id, c] of Object.entries(s.countries)) {
        const e = c.econ;
        if (!e || inWar.has(id) || ['SDN', 'MMR'].includes(id)) continue;
        const g = e.lastYearGrowth!;
        if (g < -5 || g > 9) growthBad.push(`${r.date.year} ${id} ${g.toFixed(2)}`);
      }
    }
    expect(badNumbers(s)).toEqual([]);
    expect(growthBad).toEqual([]);
    expect(maxIdx).toBeLessThan(2);
    expect(minIdx).toBeGreaterThan(0.6);
    expect(s.world.oil).toBeGreaterThanOrEqual(30);
    expect(s.world.oil).toBeLessThanOrEqual(160);
    const res = s.resources!;
    for (let r = 0; r < RS.RES_IDS.length; r++) expect(res.worldShort[r]).toBeLessThan(0.03);
    for (const [c, cr] of Object.entries(res.countries)) {
      if (inWar.has(c)) continue;
      for (let r = 0; r < RS.RES_IDS.length; r++) expect(cr.short[r] - cr.short0[r]).toBeLessThan(0.25);
      expect(Math.abs(cr.growth)).toBeLessThanOrEqual(8);
    }
    expect(s.diplomacy!.aiWars.length).toBeLessThanOrEqual(12);
  }, 240000);
});

describe('determinism and save/load', () => {
  it('same seed + same orders → identical trade; a save restores it exactly; older saves get resources', () => {
    const run = () => {
      const s = fresh(11, 'IDN');
      queueOrder(s, { kind: 'set_trade_policy', country: 'IDN', resource: 'coal', tariff: 20 });
      runDays(s, 200);
      return s;
    };
    const a = run();
    const b = run();
    expect(JSON.stringify(a.resources)).toBe(JSON.stringify(b.resources));
    expect(a.countries.IDN.econ!.gdp).toBe(b.countries.IDN.econ!.gdp);
    const loaded = saveFromJson(saveToJson(makeSave(a))).state;
    runDays(a, 120);
    runDays(loaded, 120);
    expect(JSON.stringify(loaded.resources)).toBe(JSON.stringify(a.resources));
    expect(loaded.world.oil).toBe(a.world.oil);
    // A save from before this step: resources start from the loaded date, neutral.
    const old = fresh(12, 'IDN', { resources: false });
    runDays(old, 40);
    const back = saveFromJson(saveToJson(makeSave(old))).state;
    expect(back.resources).toBeUndefined();
    RS.ensureResources(back, rentsFromInput(realWarScenario()));
    expect(back.countries.IDN.econ!.res!.growth).toBe(0);
    runDays(back, 70);
    expect(badNumbers(back.resources)).toEqual([]);
    expect(back.resources!.countries.IDN.exp[R('coal')]).toBeGreaterThan(300);
  }, 120000);
});

describe('Trade screens (helpers)', () => {
  it('rows, shortage reasons, map colours, province line and charts render without NaN or undefined', async () => {
    const T = await import('../src/ui/trade');
    const s = fresh(13, 'IDN');
    const rows = T.resourceRows(s, 'IDN');
    expect(rows).toHaveLength(7);
    expect(rows.find((r) => r.id === 'minerals')!.status).toBe('exporter');
    expect(rows.find((r) => r.id === 'food')!.status).toBe('importer');
    expect(rows.find((r) => r.id === 'chips')!.partners.length).toBeGreaterThan(0);
    const html = JSON.stringify(rows) + T.sparkSvg([1, 1.1, 1.3, 1.2]) + T.provinceResourcesHtml(s, provIdx(s, 'IDN', 'Central Sulawesi')) + T.resourceLegendHtml() + T.priceText(s, 0) + T.amount(4, 12.345);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(T.provinceResourcesHtml(s, provIdx(s, 'IDN', 'Central Sulawesi'))).toMatch(/Deposits:.*Nickel/);
    expect(T.provinceResourcesHtml(s, provIdx(s, 'IDN', 'Jakarta'))).toBe('');
    const col = T.resourceColours(s);
    expect(col[provIdx(s, 'IDN', 'Central Sulawesi')]).toBe(RS.RES_COLOURS.minerals);
    expect(col.every((c) => c === null || Number.isFinite(c))).toBe(true);
    expect(T.provincesWith(s, 'IDN', R('minerals'))).toMatch(/Central Sulawesi 45%/);
    // A shortage explains itself.
    const d = s.diplomacy!;
    for (const c of Object.keys(s.countries)) if (c !== 'IDN' && (s.resources!.countries[c]?.exp[R('oil')] ?? 0) > 0) d.sanctions.push({ by: c, target: 'IDN', since: 0 });
    d.rev++;
    months(s, 1);
    expect(T.shortageWhy(s, 'IDN', R('oil')).join(' ')).toMatch(/sanctions/);
    // Ordering a ban queues the order with the right fields.
    expect(T.orderPolicy(s, 'IDN', 'minerals', 'ban')).toMatch(/banned/);
    expect(s.orders.at(-1)).toEqual({ kind: 'set_trade_policy', country: 'IDN', resource: 'minerals', ban: true, tariff: 0 });
  });
});
