import { describe, expect, it } from 'vitest';
import {
  clockStep,
  DAYS_PER_SECOND,
  createClock,
  createInitialState,
  dateToDay,
  dayToDate,
  formatDate,
  nextFloat,
  nextU32,
  runDays,
  seedRng,
  tick,
  type ScenarioInput,
} from '../src/sim';

const scenario: ScenarioInput = {
  countries: [{ id: 'IDN' }, { id: 'UKR' }, { id: 'RUS' }, { id: 'USA' }],
  provinces: [
    { owner: 'IDN' },
    { owner: 'UKR', controller: 'RUS' },
    { owner: 'RUS' },
    { owner: 'USA' },
  ],
};

describe('seeded random numbers', () => {
  it('gives the same sequence for the same seed', () => {
    const a = seedRng(1234);
    const b = seedRng(1234);
    const seqA = Array.from({ length: 50 }, () => nextU32(a));
    const seqB = Array.from({ length: 50 }, () => nextU32(b));
    expect(seqA).toEqual(seqB);
  });

  it('gives different sequences for different seeds', () => {
    const a = seedRng(1);
    const b = seedRng(2);
    expect(Array.from({ length: 5 }, () => nextU32(a))).not.toEqual(Array.from({ length: 5 }, () => nextU32(b)));
  });

  it('produces floats in [0, 1) with a sensible average', () => {
    const r = seedRng(99);
    let sum = 0;
    for (let i = 0; i < 20000; i++) {
      const f = nextFloat(r);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      sum += f;
    }
    expect(sum / 20000).toBeGreaterThan(0.48);
    expect(sum / 20000).toBeLessThan(0.52);
  });
});

describe('game state', () => {
  it('same seed gives the same result, even after a long run', () => {
    const a = createInitialState(scenario, 2025, 'IDN');
    const b = createInitialState(scenario, 2025, 'IDN');
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
    runDays(a, 3650);
    runDays(b, 3650);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
  });

  it('different seeds give different AI seeds', () => {
    const a = createInitialState(scenario, 1);
    const b = createInitialState(scenario, 2);
    expect(a.countries.IDN.aiSeed).not.toEqual(b.countries.IDN.aiSeed);
  });

  it('does not depend on the order of the country list', () => {
    const reversed = { ...scenario, countries: [...scenario.countries].reverse() };
    expect(createInitialState(scenario, 7).countries).toEqual(createInitialState(reversed, 7).countries);
  });

  it('keeps owner and controller separate (occupied provinces)', () => {
    const s = createInitialState(scenario, 3);
    expect(s.provinces[1]).toEqual({ owner: 'UKR', controller: 'RUS' });
    expect(s.provinces[0]).toEqual({ owner: 'IDN', controller: 'IDN' });
  });
});

describe('calendar and date tick', () => {
  it('starts on 1 January 2025', () => {
    const s = createInitialState(scenario, 1);
    expect(dayToDate(s.day)).toEqual({ year: 2025, month: 1, day: 1 });
    expect(formatDate(dayToDate(s.day))).toBe('1 Jan 2025');
  });

  it('moves forward one day per tick', () => {
    const s = createInitialState(scenario, 1);
    const r = tick(s);
    expect(s.day).toBe(1);
    expect(r.date).toEqual({ year: 2025, month: 1, day: 2 });
    expect(r.newMonth).toBe(false);
  });

  it('rolls over months, a non-leap February and the new year', () => {
    const s = createInitialState(scenario, 1);
    s.day = dateToDay({ year: 2025, month: 1, day: 31 });
    expect(tick(s)).toMatchObject({ date: { year: 2025, month: 2, day: 1 }, newMonth: true, newYear: false });
    s.day = dateToDay({ year: 2025, month: 2, day: 28 });
    expect(tick(s).date).toEqual({ year: 2025, month: 3, day: 1 }); // 2025 is not a leap year
    s.day = dateToDay({ year: 2028, month: 2, day: 28 });
    expect(tick(s).date).toEqual({ year: 2028, month: 2, day: 29 }); // 2028 is
    s.day = dateToDay({ year: 2025, month: 12, day: 31 });
    expect(tick(s)).toMatchObject({ date: { year: 2026, month: 1, day: 1 }, newMonth: true, newYear: true });
  });

  it('365 ticks after the start is 1 January 2026', () => {
    const s = createInitialState(scenario, 1);
    runDays(s, 365);
    expect(formatDate(dayToDate(s.day))).toBe('1 Jan 2026');
  });

  it('converts dates both ways for 30 years', () => {
    for (let d = -400; d < 365 * 30; d += 1) expect(dateToDay(dayToDate(d))).toBe(d);
  });
});

describe('game clock (real time -> days)', () => {
  it('does nothing while paused', () => {
    const c = createClock();
    expect(c.paused).toBe(true);
    expect(clockStep(c, 1000)).toBe(0);
  });

  it('runs one day every 4 seconds at normal speed (2), carrying fractions between frames', () => {
    const c = createClock();
    c.paused = false;
    expect(c.speed).toBe(2);
    let days = 0;
    for (let i = 0; i < 60 * 4; i++) days += clockStep(c, 1000 / 60);
    expect(days).toBe(1);
  });

  it('a game year takes about 24 real minutes at normal speed and ~37 at speed 1 (design v0.3 §1.2)', () => {
    expect(365 / DAYS_PER_SECOND[2] / 60).toBeCloseTo(24.3, 0);
    expect(365 / DAYS_PER_SECOND[1] / 60).toBeCloseTo(36.5, 0);
    expect(365 / DAYS_PER_SECOND[5]).toBeLessThan(35);
  });

  it('goes faster at higher speeds but caps the work per frame', () => {
    const c = createClock();
    c.paused = false;
    c.speed = 5;
    let days = 0;
    for (let i = 0; i < 60; i++) days += clockStep(c, 1000 / 60);
    expect(days).toBeGreaterThanOrEqual(11);
    expect(days).toBeLessThanOrEqual(12);
    expect(clockStep(c, 10_000)).toBeLessThanOrEqual(4);
  });
});
