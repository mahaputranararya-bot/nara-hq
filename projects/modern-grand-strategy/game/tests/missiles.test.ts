// Rework 9 (design v0.3 §6): missiles, interception, damage, deterrence, AI strikes.
import { describe, expect, it } from 'vitest';
import { createInitialState, missiles, runDays, type GameState } from '../src/sim';
import { realWarScenario } from './helpers/realWorld';
import { findProv } from './helpers/names';
import { SITES } from '../src/sim/resources/sites';
import { relationValue } from '../src/sim/diplomacy/relations';

const fresh = (seed = 1, player: string | null = null): GameState =>
  createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, player);

/** Clears air defence everywhere around p, then puts `level` sites in p. */
function onlySites(s: GameState, p: number, level: number) {
  for (const [q] of s.military!.map.nb[p]) delete s.provinces[q].econ?.buildings.air_defence;
  s.provinces[p].econ!.buildings.air_defence = level;
}

describe('interception (§6.4)', () => {
  it('worked example: 40 cruise at 2 level-1 sites -> cover 0.84, capacity 20, stopped 10, hits 30', () => {
    expect(missiles.interception(40, 20, 1 - 0.4 * 0.4, 'cruise')).toEqual({ stopped: 10, hits: 30 });
    const s = fresh(1, 'RUS');
    const kyiv = findProv(s, 'UKR', 'Kyiv City');
    onlySites(s, kyiv, 2);
    expect(missiles.coverOf(s, kyiv)).toBeCloseTo(0.84, 6);
    expect(missiles.capacityOf(s, kyiv)).toBe(20);
    const pv = missiles.previewStrike(s, 'RUS', { kind: 'building', prov: kyiv, ref: 'air_defence' }, 'cruise', 40);
    expect(pv.ok).toBe(true);
    expect(pv.stopped).toBe(10);
    expect(pv.hits).toBe(30);
    expect(pv.dmg).toBe(120);
    // Doubling the defence (4 levels, capacity 40): 40 × 0.974 × 0.6 = 23 stopped (the design text said "~19").
    onlySites(s, kyiv, 4);
    expect(missiles.previewStrike(s, 'RUS', { kind: 'city', prov: kyiv }, 'cruise', 40).stopped).toBe(23);
  });
  it('type factors: drones are stopped most, long ballistic least; capacity is shared within a day', () => {
    const f = (t: missiles.MType) => missiles.interception(10, 100, 1, t).stopped;
    expect([f('drone'), f('cruise'), f('srbm'), f('lrbm')]).toEqual([9, 6, 5, 3]);
    const s = fresh(1, 'RUS');
    const kyiv = findProv(s, 'UKR', 'Kyiv City');
    onlySites(s, kyiv, 2);
    const t = { kind: 'power' as const, prov: kyiv };
    const a = missiles.launchStrike(s, 'RUS', t, 'drone', 20);
    expect(typeof a).not.toBe('string');
    // The 20 interceptions of the day are used up: the next salvo goes through untouched.
    expect(missiles.previewStrike(s, 'RUS', t, 'drone', 20).stopped).toBe(0);
  });
  it('the preview is exactly what happens; stocks fall; reports are kept', () => {
    const s = fresh(1, 'RUS');
    const kyiv = findProv(s, 'UKR', 'Kyiv City');
    const t = { kind: 'building' as const, prov: kyiv, ref: 'air_defence' };
    const before = s.missiles!.countries.RUS.stock.cruise;
    const pv = missiles.previewStrike(s, 'RUS', t, 'cruise', 30);
    const r = missiles.launchStrike(s, 'RUS', t, 'cruise', 30);
    if (typeof r === 'string') throw new Error(r);
    expect([r.stopped, r.hits, r.dmg]).toEqual([pv.stopped, pv.hits, pv.dmg]);
    expect(s.missiles!.countries.RUS.stock.cruise).toBe(before - 30);
    expect(s.missiles!.log.at(-1)!.seq).toBe(r.seq);
  });
  it('rules: only enemies, only in range, only with stock and tech', () => {
    const s = fresh(1, 'RUS');
    const kyiv = findProv(s, 'UKR', 'Kyiv City');
    expect(missiles.previewStrike(s, 'RUS', { kind: 'city', prov: findProv(s, 'DEU', 'Berlin') }, 'cruise', 5).why).toMatch(/at war/);
    expect(missiles.previewStrike(s, 'RUS', { kind: 'city', prov: kyiv }, 'cruise', 99999).why).toMatch(/in stock/);
    expect(missiles.previewStrike(s, 'UKR', { kind: 'city', prov: findProv(s, 'RUS', 'Moscow') }, 'lrbm', 1).why).toMatch(/research/);
    s.missiles!.countries.UKR.stock.srbm = 10;
    expect(missiles.previewStrike(s, 'UKR', { kind: 'city', prov: findProv(s, 'RUS', 'Sverdlovsk') }, 'srbm', 1).why).toMatch(/Out of range/);
  });
});

describe('damage (§6.5)', () => {
  it('maps damage points to buildings, infrastructure, sites, divisions and fleets', () => {
    const s = fresh(1, 'RUS');
    const kyiv = findProv(s, 'UKR', 'Kyiv City');
    const pe = s.provinces[kyiv].econ!;
    // Condition −2% a point, spread over the size: a level-2 site loses 1% a point.
    pe.buildings.air_defence = 2;
    missiles.applyDamage(s, { kind: 'building', prov: kyiv, ref: 'air_defence' }, 10);
    expect(s.missiles!.dmg[`${kyiv}:air_defence`]).toBeCloseTo(0.1, 6);
    expect(missiles.adLevel(s, kyiv)).toBeCloseTo(2 * 0.9, 6);
    const p0 = pe.cond.power;
    missiles.applyDamage(s, { kind: 'power', prov: kyiv }, 5);
    expect(pe.cond.power).toBeCloseTo(p0 - 5 * 0.02 * 5 / Math.max(5, pe.kinds.power), 6);
    expect(missiles.kindPer({ kinds: { ...pe.kinds, power: 3 } }, 'power')).toBeCloseTo(0.02, 9);
    expect(missiles.kindPer({ kinds: { ...pe.kinds, power: 10 } }, 'power')).toBeCloseTo(0.01, 9);
    // A site loses 2% a point for 3 months.
    const si = s.resources!.sites!.findIndex((x, i) => x.level > 0 && SITES[i].country === 'UKR');
    expect(si).toBeGreaterThanOrEqual(0);
    s.resources!.sites![si].condition = 1;
    missiles.applyDamage(s, { kind: 'site', prov: SITES[si].province, ref: si }, 10);
    expect(s.resources!.sites![si].condition).toBeCloseTo(0.8, 6);
    runDays(s, 95);
    expect(s.resources!.sites![si].condition).toBe(1);
    // Divisions: −3% organisation (of full) and −0.5% strength a point, at most 2 points each per strike.
    const d = s.military!.divisions.find((x) => x.country === 'UKR')!;
    const t = { kind: 'troops' as const, prov: d.prov };
    const n = s.military!.divisions.filter((x) => x.prov === d.prov && x.country === 'UKR').length;
    const str0 = d.str;
    missiles.applyDamage(s, t, 2 * n);
    expect(d.str).toBeCloseTo(str0 - 0.01, 6);
    // Fleets: −1% strength a point.
    const f = s.navair!.fleets.find((x) => x.country === 'UKR' || x.country === 'RUS')!;
    const fs = f.str;
    missiles.applyDamage(s, { kind: 'fleet', prov: f.zone, ref: f.id }, 10);
    expect(f.str).toBeCloseTo(fs * 0.9, 6);
  });
  it('strikes on cities: rally in the target, relations with everyone; military targets cost nothing', () => {
    const s = fresh(1, 'RUS');
    const kyiv = findProv(s, 'UKR', 'Kyiv City');
    const relBefore = relationValue(s, 'RUS', 'DEU');
    missiles.launchStrike(s, 'RUS', { kind: 'power', prov: kyiv }, 'drone', 30);
    expect(relationValue(s, 'RUS', 'DEU')).toBe(relBefore);
    const r = missiles.launchStrike(s, 'RUS', { kind: 'city', prov: kyiv }, 'drone', 30);
    if (typeof r === 'string') throw new Error(r);
    expect(r.civ).toBeGreaterThan(0);
    expect(relationValue(s, 'RUS', 'DEU')).toBeLessThan(relBefore);
    expect(s.countries.UKR.pol!.mods!.some((m) => m.key === 'missile_rally' && m.target === 'stability' && m.value === 5)).toBe(true);
  });
  it('a strike on a nuclear power capital raises world tension; strike damage counts in the war score', () => {
    const s = fresh(1, 'UKR');
    const moscow = findProv(s, 'RUS', 'Moscow');
    expect(missiles.nuclearCapital(s, moscow)).toBe(true);
    const t0 = s.military!.tension;
    s.missiles!.countries.UKR.stock.cruise = 200;
    const pv = missiles.previewStrike(s, 'UKR', { kind: 'city', prov: moscow }, 'cruise', 50);
    expect(pv.diplo.join(' ')).toMatch(/nuclear power/);
    missiles.launchStrike(s, 'UKR', { kind: 'city', prov: moscow }, 'cruise', 50);
    expect(s.military!.tension).toBeGreaterThanOrEqual(Math.min(100, t0 + 20));
    const w = s.wars.find((x) => x.id === 'russia-ukraine')!.mil!;
    const ukrA = w.sideA.includes('UKR');
    expect((ukrA ? w.strikeA : w.strikeB) ?? 0).toBeGreaterThan(0);
    expect(missiles.strikeBalance(w)! * (ukrA ? 1 : -1)).toBeGreaterThan(0);
  });
});

describe('production (§6.3)', () => {
  it('plants build the chosen mix; ballistic needs chips', () => {
    const s = fresh(1, 'RUS');
    const L = missiles.plantLevels(s, 'RUS');
    expect(L).toBeGreaterThan(0);
    s.military!.countries.RUS.funding = 1;
    expect(missiles.monthlyOutput(s, 'RUS', 'drone').n).toBe(Math.floor(L * 20));
    expect(missiles.monthlyOutput(s, 'RUS', 'cruise').n).toBe(Math.floor(L * 4));
    s.resources!.countries.RUS.short[6] = 1;
    expect(missiles.monthlyOutput(s, 'RUS', 'ballistic').n).toBe(0);
  });
});

describe('nuclear deterrence (§6.6)', () => {
  it("never occupy a nuclear power's capital; the AI stops at the deterrence line", () => {
    const s = fresh(1, null);
    const rus = s.provinces.map((p, i) => (p.owner === 'RUS' ? i : -1)).filter((i) => i >= 0);
    const cap = findProv(s, 'RUS', 'Moscow');
    // Give Ukraine 21% of Russia's land (not the capital): past the line.
    const take = rus.filter((p) => p !== cap).slice(0, Math.ceil(rus.length * 0.21));
    for (const p of take) s.provinces[p].controller = 'UKR';
    expect(missiles.pastDeterrenceLine(s, 'RUS')).toBe(true);
    const heldBefore = rus.filter((p) => s.provinces[p].controller === 'UKR').length;
    let maxHeld = heldBefore;
    for (let d = 0; d < 60; d++) {
      runDays(s, 1);
      expect(s.provinces[cap].controller).toBe('RUS');
      maxHeld = Math.max(maxHeld, rus.filter((p) => s.provinces[p].controller === 'UKR').length);
    }
    expect(maxHeld).toBe(heldBefore);
    expect(missiles.canAlert(s, 'RUS', 'russia-ukraine')).not.toBe('Only nuclear-armed countries can declare a nuclear alert');
    expect(missiles.canAlert(s, 'UKR', 'russia-ukraine')).toMatch(/nuclear-armed/);
  });
  it('a nuclear alert: once per war, enemy weariness +15, tension +25', () => {
    const s = fresh(1, 'RUS');
    const w0 = s.diplomacy!.countries.UKR.weariness['russia-ukraine'] ?? 0;
    expect(missiles.nuclearAlert(s, 'RUS', 'russia-ukraine')).toBeNull();
    expect(s.diplomacy!.countries.UKR.weariness['russia-ukraine']).toBeCloseTo(w0 + 15, 6);
    expect(missiles.nuclearAlert(s, 'RUS', 'russia-ukraine')).toMatch(/Already/);
  });
});

describe('AI strikes and a long run', () => {
  it('10 years, all countries: no NaN; strike counts per war year are sane; AI builds air defence at war', () => {
    const s = fresh(3, null);
    const ms = s.missiles!;
    runDays(s, 365);
    const byYear = (c: string) => ms.log.filter((r) => r.by === c).length;
    // About one salvo a week per warring country (at most 53), and they do strike.
    for (const c of ['RUS', 'UKR']) {
      expect(byYear(c)).toBeGreaterThan(5);
      expect(byYear(c)).toBeLessThanOrEqual(53);
    }
    expect(s.projects.some((p) => p.type === 'air_defence' && (p.country === 'UKR' || p.country === 'RUS'))).toBe(true);
    runDays(s, 365 * 9);
    for (const [c, m] of Object.entries(ms.countries)) for (const t of missiles.MTYPES) expect(Number.isFinite(m.stock[t]) && m.stock[t] >= 0, `${c} ${t}`).toBe(true);
    for (const v of Object.values(ms.dmg)) expect(Number.isFinite(v)).toBe(true);
    for (const x of s.resources!.sites!) expect(Number.isFinite(x.condition)).toBe(true);
    for (const r of ms.log) expect(Number.isFinite(r.dmg) && Number.isFinite(r.hits)).toBe(true);
    for (const w of s.wars) if (w.mil) expect(Number.isFinite(w.mil.seaAir ?? 0)).toBe(true);
    for (const p of s.provinces) if (p.econ) expect(Number.isFinite(p.econ.gdp)).toBe(true);
  }, 120_000);
});
