// Stage 3 UI helpers: event popup data, laws panel data, politics overview, election results, saves.
import { describe, expect, it } from 'vitest';
import { EVENT_BY_ID, createInitialState, runDays, type GameState } from '../src/sim';
import { fireEvent } from '../src/sim/politics/events';
import { seedRng } from '../src/sim/rng';
import { chooseEvent, effectParts, electionResult, eventOptions, eventPopupHtml, lawViews, monthIndex, orderLaw, playerPendingEvent, politicsView } from '../src/ui/politics';
import { makeSave, saveFromJson, saveToJson } from '../src/ui/save';
import { realScenario } from './helpers/realWorld';

const P = 'IDN';
const newGame = (historicalEvents = false): GameState => createInitialState({ ...realScenario(), options: { historicalEvents } }, 7, P);
const clean = (s: string) => expect(s).not.toMatch(/NaN|undefined|Infinity/);

function withEvent(s: GameState, id = 'gen_stock_crash') {
  fireEvent(s, P, s.countries[P].pol!, EVENT_BY_ID[id], seedRng(1));
  return playerPendingEvent(s, P)!;
}

describe('politics UI helpers', () => {
  it('summarises effects in short words', () => {
    expect(effectParts({ mood: { workers: 3 }, costPctGdp: 0.2 })).toEqual(['Workers +3', 'Deficit +0.20% GDP (once)']);
    expect(effectParts({ stability: -1.5, taxes: { vat: 1 } })).toEqual(['Stability −1.5', 'VAT / sales tax +1 pts']);
  });

  it('shows a pending event and answers it with an order', () => {
    const s = newGame();
    const p = withEvent(s);
    const opts = eventOptions(p);
    expect(opts.length).toBeGreaterThanOrEqual(2);
    for (const o of opts) for (const e of o.effects) clean(e);
    clean(eventPopupHtml(s, p));
    chooseEvent(s, P, p.uid, opts[0].id);
    expect(playerPendingEvent(s, P)).toBeNull(); // answer queued
    expect(s.orders).toHaveLength(1);
    runDays(s, 1);
    expect(s.politics!.pending.length).toBe(0);
    expect(s.events.some((e) => e.kind === 'event' && e.country === P)).toBe(true);
  });

  it('lists 16 laws, changes one through an order and shows the phase-in and lock', () => {
    const s = newGame();
    s.countries[P].pol!.parties = null; // law mechanics only (parliament votes: politics-parties.test.ts)
    const before = lawViews(s, P);
    expect(before).toHaveLength(16);
    const law = before.find((l) => l.id === 'minimum_wage')!;
    expect(law.options.every((o) => o.level !== law.level)).toBe(true);
    const to = law.options[0].level;
    orderLaw(s, P, law.id, to);
    expect(lawViews(s, P).find((l) => l.id === law.id)!.queuedLevel).toBe(to);
    runDays(s, 40);
    const after = lawViews(s, P).find((l) => l.id === law.id)!;
    expect(after.level).toBe(to);
    expect(after.phasing).not.toBeNull();
    expect(after.phasing!.progress).toBeGreaterThan(0);
    expect(after.lockedMonths).toBeGreaterThan(0);
    for (const l of lawViews(s, P)) [...l.cost, ...l.options.flatMap((o) => o.effects)].forEach(clean);
  });

  it('shows the government, next election and win chance; a forced election gives a result', () => {
    const s = newGame();
    const v = politicsView(s, P)!;
    expect(v.election!.date).toBe('Feb 2029');
    expect(v.election!.chance).toBeGreaterThan(0);
    expect(v.election!.chance).toBeLessThan(1);
    expect(v.groups).toHaveLength(6);
    s.countries[P].pol!.election!.next = monthIndex(s.day) + 1; // test hook: vote next month
    runDays(s, 32);
    const n = s.politics!.news!.filter((x) => x.country === P).map(electionResult).find((r) => r);
    expect(n).toBeTruthy();
    const v2 = politicsView(s, P)!;
    expect(v2.history.some((h) => h.mine)).toBe(true);
    expect(v2.election!.date).toBe('Feb 2030');
  });

  it('saves and loads every new piece of state', () => {
    const s = newGame(true);
    expect(s.politics!.settings.historicalEvents).toBe(true);
    withEvent(s);
    orderLaw(s, P, 'minimum_wage', lawViews(s, P).find((l) => l.id === 'minimum_wage')!.options[0].level);
    runDays(s, 40);
    const b = saveFromJson(saveToJson(makeSave(s, '2026-12-05T00:00:00.000Z'))).state;
    expect(b.politics).toEqual(s.politics);
    expect(b.countries[P].pol!.laws).toEqual(s.countries[P].pol!.laws);
    expect(b.countries[P].pol!.leader).toEqual(s.countries[P].pol!.leader);
    runDays(s, 60);
    runDays(b, 60);
    expect(b.countries[P].pol!.approval).toBe(s.countries[P].pol!.approval);
  });
});
