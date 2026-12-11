// Stage 2 UI helpers: save/load round-trip, orders sent from the panels, monthly report, map modes.
import { describe, expect, it } from 'vitest';
import { createInitialState, runDays, tick, type GameState } from '../src/sim';
import {
  budgetPreview,
  lineEffect,
  orderCancelProject,
  orderStartProject,
  pendingAutopilot,
  pendingLine,
  pendingTax,
  projectOptions,
  sendOrder,
} from '../src/ui/actions';
import { modeColours } from '../src/ui/mapModes';
import { buildReport, takeSnapshot } from '../src/ui/report';
import { makeSave, SAVE_VERSION, savedSpeed, saveFromJson, saveInfoLoadable, saveToJson } from '../src/ui/save';
import { realScenario } from './helpers/realWorld';

const P = 'IDN';

function newGame(seed = 7): GameState {
  return createInitialState(realScenario(), seed, P);
}

function econ(s: GameState) {
  return s.countries[P].econ!;
}

describe('save and load', () => {
  it('round-trips through JSON and plays on identically', () => {
    const a = newGame();
    sendOrder(a, { kind: 'set_tax', country: P, tax: 'vat', rate: 12 });
    runDays(a, 45);
    sendOrder(a, { kind: 'set_line', country: P, line: 'health_hospitals', share: econ(a).lines.health_hospitals.share0 * 1.5 });
    const json = saveToJson(makeSave(a, '2026-12-03T00:00:00.000Z'));
    const loaded = saveFromJson(json);
    expect(loaded.player).toBe(P);
    expect(loaded.day).toBe(45);
    const b = loaded.state;
    expect(b.orders).toHaveLength(1);
    runDays(a, 70);
    runDays(b, 70);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('keeps the game speed (older saves without it load at normal speed 2)', () => {
    const a = newGame();
    expect(savedSpeed(saveFromJson(saveToJson(makeSave(a, 'x', 5))))).toBe(5);
    expect(savedSpeed(saveFromJson(saveToJson(makeSave(a, 'x'))))).toBe(2);
    expect(savedSpeed({ speed: 9 })).toBe(2);
  });

  it('rejects files that are not Daulat saves', () => {
    expect(() => saveFromJson('{"format":"other"}')).toThrow(/Not a Daulat save/);
    expect(() => saveFromJson(JSON.stringify({ format: 'daulat-save', version: 99 }))).toThrow(/newer version/);
    expect(() => saveFromJson(JSON.stringify({ format: 'daulat-save', version: 3, state: { version: 2 } }))).toThrow(/damaged/);
  });

  // Rework 4b: province ids changed with the fair province map, so saves before version 3 cannot load.
  it('turns away saves from before the new province map with a friendly message', () => {
    expect(() => saveFromJson(JSON.stringify({ format: 'daulat-save', version: 2, state: { version: 2 } }))).toThrow(/new province map/);
    expect(() => saveFromJson(JSON.stringify({ format: 'daulat-save', version: 1 }))).toThrow(/start a new game/);
    const s = newGame();
    const json = JSON.stringify({ ...makeSave(s, 'x'), version: 3 });
    expect(() => saveFromJson(json, s.provinces.length + 5)).toThrow(/new province map/);
    expect(saveFromJson(json, s.provinces.length).player).toBe(s.player);
    expect(saveInfoLoadable({ savedAt: 'x', player: 'IDN', day: 0 })).toBe(false);
    expect(saveInfoLoadable({ savedAt: 'x', player: 'IDN', day: 0, version: SAVE_VERSION })).toBe(true);
  });
});

describe('orders from the UI', () => {
  it('a slider replaces its own waiting order and the tick applies the last value', () => {
    const s = newGame();
    for (const r of [20, 22, 25]) sendOrder(s, { kind: 'set_tax', country: P, tax: 'corporate', rate: r });
    expect(s.orders).toHaveLength(1);
    expect(pendingTax(s, P, 'corporate')).toBe(25);
    expect(econ(s).taxes.corporate.rate).not.toBe(25);
    tick(s);
    expect(econ(s).taxes.corporate.rate).toBe(25);
    expect(s.orders).toHaveLength(0);
  });

  it('budget preview and projected effects follow the pending values', () => {
    const s = newGame();
    const before = budgetPreview(s, P);
    expect(Number.isFinite(before.deficitPct)).toBe(true);
    const l = econ(s).lines.health_hospitals;
    sendOrder(s, { kind: 'set_line', country: P, line: 'health_hospitals', share: l.share + 0.5 });
    const after = budgetPreview(s, P);
    expect(after.deficitPct - before.deficitPct).toBeCloseTo(0.5, 1);
    const eff = lineEffect(s, P, 'health_hospitals');
    expect(eff.indicators[0]?.id).toBe('health');
    expect(eff.indicators[0].delta).toBeGreaterThan(0);
    // Entitlement: pension level 80% -> cost falls, retirees unhappy.
    sendOrder(s, { kind: 'set_entitlement', country: P, line: 'soc_pensions', setting: 0.8 });
    expect(pendingLine(s, P, 'soc_pensions')).toBe(0.8);
    const pe = lineEffect(s, P, 'soc_pensions');
    expect(pe.groups.find((g) => g.id === 'retirees')!.delta).toBeLessThan(0);
    expect(budgetPreview(s, P).deficitPct).toBeLessThan(after.deficitPct);
  });

  it('starts and cancels a project through the queue', () => {
    const s = newGame();
    const prov = econ(s).provinces.find((i) => projectOptions(s, P, i).some((o) => o.type === 'hospital' && !o.blocked))!;
    expect(prov).toBeGreaterThanOrEqual(0);
    const opt = projectOptions(s, P, prov).find((o) => o.type === 'hospital')!;
    expect(opt.cost).toBeGreaterThan(0);
    expect(opt.buildMonths).toBeGreaterThan(0);
    expect(orderStartProject(s, P, 'hospital', prov)).toBeNull();
    orderStartProject(s, P, 'hospital', prov); // a double click does not queue twice
    expect(s.orders).toHaveLength(1);
    expect(projectOptions(s, P, prov).find((o) => o.type === 'hospital')!.queued).toBe(true);
    tick(s);
    const p = s.projects.find((x) => x.country === P && x.type === 'hospital' && x.province === prov)!;
    expect(p.status).toBe('building');
    orderCancelProject(s, P, p.id);
    tick(s);
    expect(p.status).toBe('cancelled');
  });
});

describe('monthly report and map modes', () => {
  it('builds a report with finite numbers after a month', () => {
    const s = newGame();
    const snap = takeSnapshot(s, P);
    sendOrder(s, { kind: 'set_entitlement', country: P, line: 'en_fuel_subsidy', setting: 0 });
    runDays(s, 31); // 1 Feb 2025: first monthly update
    const r = buildReport(s, P, snap);
    expect(Number.isFinite(r.main)).toBe(true);
    expect(r.groups).toHaveLength(6);
    expect(r.keys.every((k) => !/NaN|undefined/.test(k.value))).toBe(true);
    expect(r.changes.length).toBeGreaterThan(0);
    expect(econ(s).inflation.value).toBeGreaterThan(econ(newGame()).inflation.value);
    expect(s.countries[P].history!.groups.workers).toHaveLength(1);
  });

  it('the "why" terms of every change add up to the change (Indonesia and Saudi Arabia, 2 years)', () => {
    for (const country of ['IDN', 'SAU']) {
      const s = createInitialState(realScenario(), 3, country);
      sendOrder(s, { kind: 'set_tax', country, tax: 'vat', rate: s.countries[country].econ!.taxes.vat.rate + 2 });
      let snap = takeSnapshot(s, country);
      let checked = 0;
      for (let m = 0; m < 24; m++) {
        while (!tick(s).newMonth);
        const r = buildReport(s, country, snap);
        snap = takeSnapshot(s, country);
        for (const c of r.changes) {
          if (!c.why.length) continue;
          const sum = c.why.reduce((a, w) => a + w.delta, 0);
          expect(Math.abs(sum - c.delta)).toBeLessThan(0.05);
          checked++;
        }
        // Month 1 must not show a start level (e.g. "Core inflation +1.5") as a change.
        if (m === 0)
          for (const c of r.changes.filter((x) => ['Growth', 'Inflation', 'Unemployment'].includes(x.label)))
            for (const w of c.why) expect(Math.abs(w.delta)).toBeLessThan(Math.abs(c.delta) + 0.3);
      }
      expect(checked).toBeGreaterThan(0);
    }
  });

  it('the autopilot order switches the player autopilot on and off', () => {
    const s = newGame();
    expect(pendingAutopilot(s, P)).toBe(false);
    sendOrder(s, { kind: 'set_autopilot', country: P, on: true });
    expect(pendingAutopilot(s, P)).toBe(true);
    expect(s.countries[P].autopilot).toBe(false);
    tick(s);
    expect(s.countries[P].autopilot).toBe(true);
    sendOrder(s, { kind: 'set_autopilot', country: P, on: false });
    tick(s);
    expect(s.countries[P].autopilot).toBe(false);
  });

  it('colours every province with data in the GDP mode', () => {
    const s = newGame();
    expect(modeColours(s, 'political', P)).toBeNull();
    const cols = modeColours(s, 'gdp', P)!;
    expect(cols).toHaveLength(s.provinces.length);
    for (const i of econ(s).provinces) expect(cols[i]).not.toBeNull();
  });
});
