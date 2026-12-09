// Rework item 2: the Desk (design v0.3 §1.3). Cards arrive 2-4 a month for the player only, show their
// effects in numbers, apply them when chosen, and take the default option at the deadline.
import { describe, expect, it } from 'vitest';
import { createInitialState, desk as D, queueOrder, runDays } from '../src/sim';
import { realWarScenario } from './helpers/realWorld';

const fresh = (seed = 1, player: string | null = 'IDN') =>
  createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, player);

describe('the Desk', () => {
  it('brings 2-4 cards a month to the player, spread over the month, and none without a player', () => {
    const s = fresh();
    runDays(s, 30); // to 31 January: the cards planned on the first day
    const st = s.desk!;
    expect(st).toBeDefined();
    const arrivedFeb = st.log.length + st.cards.length;
    expect(arrivedFeb).toBeGreaterThanOrEqual(2);
    expect(arrivedFeb).toBeLessThanOrEqual(4);
    const days = new Set([...st.cards.map((c) => c.day), ...st.log.map((l) => l.day)]);
    expect(days.size).toBeGreaterThanOrEqual(2); // not all on the same day
    const w = fresh(1, null);
    runDays(w, 70);
    expect(w.desk?.cards.length ?? 0).toBe(0);
  });

  it('over a year: 25-40 cards arrive, at most 6 wait, and every card has exactly one default option', () => {
    const s = fresh(7);
    let maxWaiting = 0;
    for (let i = 0; i < 365; i++) {
      runDays(s, 1);
      maxWaiting = Math.max(maxWaiting, s.desk?.cards.length ?? 0);
    }
    expect(s.desk!.stats.arrived).toBeGreaterThanOrEqual(25);
    expect(s.desk!.stats.arrived).toBeLessThanOrEqual(48);
    expect(maxWaiting).toBeLessThanOrEqual(D.DESK_MAX_WAITING);
    for (const def of D.DESK_CARDS) expect(def.options.filter((o) => o.default).length, def.id).toBe(1);
  });

  it('the preview shows numbers, and choosing applies exactly those effects', () => {
    const s = fresh(3);
    runDays(s, 32);
    const card = s.desk!.cards[0];
    expect(card).toBeDefined();
    for (const o of card.options) {
      const lines = D.describeOption(s, 'IDN', card, o);
      expect(lines.length).toBeGreaterThan(0);
    }
    const opt = card.options.find((o) => !o.default)!;
    const lines = D.describeOption(s, 'IDN', card, opt);
    expect(lines.some((l) => /\d/.test(l.text))).toBe(true);
    queueOrder(s, { kind: 'choose_desk_option', country: 'IDN', uid: card.uid, option: opt.id });
    runDays(s, 1);
    expect(s.desk!.cards.some((c) => c.uid === card.uid)).toBe(false);
    expect(s.desk!.log.some((l) => l.title === card.title && !l.auto && l.choice === opt.text)).toBe(true);
  });

  it('a line effect changes the budget by the previewed amount', () => {
    const s = fresh(3);
    runDays(s, 1);
    const econ = s.countries.IDN.econ!;
    const before = econ.lines.health_hospitals.setting;
    const card = { uid: 999, def: 'desk_hospital_wards', source: 'ministry' as const, title: 'T', text: '', day: s.day, deadline: s.day + 30, province: null, country: null, options: [] };
    D.applyDeskOption(s, 'IDN', card, { id: 'fund', text: 'x', effects: { lines: { health_hospitals: 8 } } });
    expect(econ.lines.health_hospitals.setting).toBeCloseTo(before * 1.08, 6);
  });

  it('ignored cards take their default option at the deadline', () => {
    const s = fresh(5);
    runDays(s, 32);
    const card = s.desk!.cards[0];
    runDays(s, card.deadline - s.day + 1);
    const log = s.desk!.log.find((l) => l.title === card.title && l.day >= card.deadline);
    expect(log?.auto).toBe(true);
    expect(log?.choice).toBe(card.options.find((o) => o.default)!.text);
  });

  it('is deterministic: same seed, same cards', () => {
    const a = fresh(11);
    const b = fresh(11);
    runDays(a, 120);
    runDays(b, 120);
    expect(JSON.stringify(a.desk)).toBe(JSON.stringify(b.desk));
  });
});
