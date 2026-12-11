// Rework item 3a: one building system (design v0.3 §2). Five infrastructure kinds grown by buildings,
import { findProv } from './helpers/names';
// levels 1-5 with a level step, slots, maintenance through the budget, the full preview, old saves, AI.
import { describe, expect, it } from 'vitest';
import {
  BUILDING_RULES,
  createInitialState,
  INFRA_KINDS,
  LINE_BY_ID,
  migrateBuildings,
  previewBuilding,
  previewText,
  PROJECTS,
  projectCost,
  provinceSlots,
  queueOrder,
  runDays,
  tick,
  type GameState,
} from '../src/sim';
import { saveFromJson } from '../src/ui/save';
import { realScenario } from './helpers/realWorld';

const fresh = (seed = 1, player: string | null = 'IDN') => {
  const s = createInitialState(realScenario(), seed, player);
  if (s.politics) s.politics.settings.maxEventsPlayer = 0;
  return s;
};
const prov = (s: GameState, name: string) => findProv(s, 'IDN', name);

/** Finishes the player's project of `type` in `p` (skips the build time). */
function finish(s: GameState, type: string, p: number) {
  const pr = s.projects.find((x) => x.type === type && x.province === p && x.status === 'building')!;
  expect(pr).toBeDefined();
  pr.daysBuilt = pr.buildDays - 1;
  tick(s);
  expect(pr.status).toBe('open');
  return pr;
}

describe('buildings data', () => {
  it('has ~35 types, keeps the 16 old project ids, every line and kind is valid', () => {
    expect(PROJECTS.length).toBeGreaterThanOrEqual(35);
    for (const id of ['toll_road', 'railway', 'port', 'airport', 'coal_plant', 'gas_plant', 'solar_farm', 'hydro_plant', 'nuclear_plant', 'hospital', 'university', 'fibre_internet', 'housing_estate', 'industrial_zone', 'mine', 'irrigation_dam', 'new_capital'])
      expect(PROJECTS.some((p) => p.id === id)).toBe(true);
    for (const p of PROJECTS) {
      expect(LINE_BY_ID[p.paidFrom], p.id).toBeDefined();
      expect(p.kind === null || p.kind === 'all' || INFRA_KINDS.includes(p.kind), p.id).toBe(true);
      expect(p.maxLevel).toBeGreaterThanOrEqual(1);
      expect(p.maxLevel).toBeLessThanOrEqual(5);
    }
    for (const k of INFRA_KINDS) for (const l of BUILDING_RULES.maintenance.lines[k]) expect(LINE_BY_ID[l], l).toBeDefined();
  });
});

describe('five infrastructure kinds', () => {
  it('start so that their average is the old province infrastructure', () => {
    const s = fresh();
    let n = 0;
    for (const p of s.provinces) {
      const pe = p.econ;
      if (!pe) continue;
      const avg = INFRA_KINDS.reduce((a, k) => a + pe.kinds[k], 0) / 5;
      expect(Math.abs(avg - pe.infra)).toBeLessThan(0.35);
      for (const k of INFRA_KINDS) expect(pe.cond[k]).toBe(1);
      n++;
    }
    expect(n).toBeGreaterThan(1000);
  });

  it('do not grow from the budget alone; underfunded maintenance makes them decay, funding brings them back', () => {
    const s = fresh();
    const wj = prov(s, 'West Java');
    const pe = s.provinces[wj].econ!;
    const t0 = pe.kinds.transport;
    const infra0 = pe.infra;
    for (const l of ['inf_roads', 'inf_rail', 'inf_ports']) queueOrder(s, { kind: 'set_line', country: 'IDN', line: l, share: 3 * s.countries.IDN.econ!.lines[l].share0 });
    runDays(s, 365);
    expect(pe.kinds.transport).toBeCloseTo(t0, 6); // more money keeps it in shape, it does not build
    expect(pe.cond.transport).toBe(1);
    for (const l of ['inf_roads', 'inf_rail', 'inf_ports']) queueOrder(s, { kind: 'set_line', country: 'IDN', line: l, share: 0 });
    runDays(s, 365);
    const m = s.countries.IDN.econ!.maint!;
    expect(m.transport.f).toBe(0);
    expect(pe.cond.transport).toBeLessThan(0.7);
    expect(pe.cond.transport).toBeGreaterThan(0.6); // 3% a month for ~12 months
    expect(pe.infra).toBeLessThan(infra0 - 0.2);
    for (const l of ['inf_roads', 'inf_rail', 'inf_ports']) queueOrder(s, { kind: 'set_line', country: 'IDN', line: l, share: s.countries.IDN.econ!.lines[l].share0 });
    runDays(s, 365);
    expect(pe.cond.transport).toBeGreaterThan(0.85); // +2% a month
    runDays(s, 200);
    expect(pe.cond.transport).toBe(1);
  }, 60_000);
});

describe('levels, slots and rules', () => {
  it('each level costs more (level step) and adds its points; the top level is the limit', () => {
    const s = fresh();
    const wj = prov(s, 'West Java');
    const c1 = projectCost(s, 'IDN', 'solar_farm', wj, 1);
    expect(projectCost(s, 'IDN', 'solar_farm', wj, 2) / c1).toBeCloseTo(1.2, 6);
    expect(projectCost(s, 'IDN', 'solar_farm', wj, 5) / c1).toBeCloseTo(2.4, 6);
    const pe = s.provinces[wj].econ!;
    const pw0 = pe.kinds.power;
    for (let lvl = 1; lvl <= 5; lvl++) {
      queueOrder(s, { kind: 'start_project', country: 'IDN', type: 'solar_farm', province: wj });
      tick(s);
      const p = finish(s, 'solar_farm', wj);
      expect(p.level).toBe(lvl);
      expect(pe.buildings.solar_farm).toBe(lvl);
    }
    expect(pe.kinds.power).toBeCloseTo(Math.min(10, pw0 + 5 * 0.5), 6);
    expect(previewBuilding(s, 'IDN', 'solar_farm', wj)!.blocked).toMatch(/top level/);
  }, 60_000);

  it('a province has 3 + people (millions) + area / 50,000 km² slots, max 12; a full province takes no new type', () => {
    const s = fresh();
    const p = prov(s, 'Bali');
    const pe = s.provinces[p].econ!;
    const slots = provinceSlots(pe);
    expect(slots).toBe(Math.min(12, 3 + Math.floor(pe.pop / 1e6) + Math.floor(pe.areaKm2 / 50000)));
    const types = PROJECTS.filter((d) => d.category === 'social' || d.category === 'transport' || d.category === 'power' || d.category === 'digital').map((d) => d.id);
    for (const t of types.slice(0, slots)) pe.buildings[t] = 1;
    const free = types[slots];
    expect(previewBuilding(s, 'IDN', free, p)!.blocked).toMatch(/slot/);
    // A level-up of a type already there still works.
    expect(previewBuilding(s, 'IDN', types[0], p)!.blocked ?? '').not.toMatch(/slot/);
  });
});

describe('full preview (design v0.3 §2.5)', () => {
  it('shows cost, time, upkeep, payment line and every effect in numbers, and matches what the build gives', () => {
    const s = fresh();
    const wj = prov(s, 'West Java');
    const pv = previewBuilding(s, 'IDN', 'railway', wj)!;
    expect(pv.blocked).toBeNull();
    expect(pv.cost).toBeCloseTo(projectCost(s, 'IDN', 'railway', wj), 0);
    expect(pv.buildMonths).toBe(48);
    expect(pv.monthlyPay).toBeCloseTo(pv.cost / 48, 0);
    expect(pv.upkeepPerYear).toBeCloseTo(0.03 * pv.cost, 0);
    expect(pv.paidFrom.line).toBe('inf_rail');
    expect(pv.kindTo! - pv.kindFrom!).toBeCloseTo(1, 6);
    const labels = pv.effects.map((e) => e.label);
    for (const l of ['Province GDP', 'Transport', 'Province infrastructure', 'Army supply', 'Workers approval', 'Upkeep']) expect(labels).toContain(l);
    expect(pv.paybackGdpYears).toBeGreaterThan(0);
    expect(pv.needs.every((n) => n.ok)).toBe(true);
    const text = previewText(pv);
    expect(text).toMatch(/RAILWAY LEVEL 1 → West Java \(Bandung\)/);
    expect(text).not.toMatch(/NaN|undefined/);
    // Build it: the opening gives what the preview said (same formulas).
    queueOrder(s, { kind: 'start_project', country: 'IDN', type: 'railway', province: wj });
    tick(s);
    const p = finish(s, 'railway', wj);
    expect(p.cost).toBeCloseTo(pv.cost, -3);
    expect(p.gainPerYear / pv.gdpGainPerYear).toBeGreaterThan(0.97);
    expect(p.gainPerYear / pv.gdpGainPerYear).toBeLessThan(1.03);
    expect(s.provinces[wj].econ!.kinds.transport).toBeCloseTo(pv.kindTo!, 6);
  });

  it('every building type gives a preview without NaN in some Indonesian province, and blocked ones say why', () => {
    const s = fresh();
    const wj = prov(s, 'West Java');
    for (const d of PROJECTS) {
      const pv = previewBuilding(s, 'IDN', d.id, wj)!;
      expect(previewText(pv), d.id).not.toMatch(/NaN|undefined|Infinity/);
      if (pv.blocked) expect(pv.blocked.length).toBeGreaterThan(5);
    }
  });
});

describe('old saves', () => {
  it('a save from before 3a gets five kinds, level-1 buildings and project levels', () => {
    const s = fresh();
    const wj = prov(s, 'West Java');
    queueOrder(s, { kind: 'start_project', country: 'IDN', type: 'toll_road', province: wj });
    tick(s);
    finish(s, 'toll_road', wj);
    const infra = s.provinces[wj].econ!.infra;
    // Make it look old.
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    for (const p of old.provinces) if (p.econ) {
      delete (p.econ as Partial<typeof p.econ>).kinds;
      delete (p.econ as Partial<typeof p.econ>).cond;
      delete (p.econ as Partial<typeof p.econ>).buildings;
    }
    for (const p of old.projects) delete (p as Partial<typeof p>).level;
    const loaded = saveFromJson(JSON.stringify({ format: 'daulat-save', version: 3, savedAt: 'x', player: 'IDN', day: old.day, state: old })).state;
    const pe = loaded.provinces[wj].econ!;
    expect(pe.buildings.toll_road).toBe(1);
    expect(Math.abs(INFRA_KINDS.reduce((a, k) => a + pe.kinds[k], 0) / 5 - infra)).toBeLessThan(0.35);
    expect(loaded.projects.every((p) => p.level === 1)).toBe(true);
    migrateBuildings(loaded); // safe to run twice
    runDays(loaded, 40);
    expect(Number.isFinite(loaded.provinces[wj].econ!.infra)).toBe(true);
  });
});

describe('AI building', () => {
  it('AI countries build civilian buildings within their limits, and the player is left alone', () => {
    const s = fresh(3);
    runDays(s, 730);
    const ai = s.projects.filter((p) => p.country !== 'IDN');
    expect(ai.length).toBeGreaterThan(50);
    expect(new Set(ai.map((p) => p.country)).size).toBeGreaterThan(30);
    expect(ai.some((p) => ['military', 'resource', 'special'].includes(PROJECTS.find((d) => d.id === p.type)!.category))).toBe(false);
    expect(s.projects.filter((p) => p.country === 'IDN' && p.type !== 'new_capital').length).toBe(0);
    for (const p of ai) {
      expect(Number.isFinite(p.totalCost)).toBe(true);
      expect(p.totalCost).toBeLessThan(0.006 * s.countries[p.country].econ!.gdp0 * 1.6);
    }
  }, 60_000);
});
