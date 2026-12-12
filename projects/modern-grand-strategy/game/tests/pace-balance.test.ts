// Rework item 2b (design v0.3 §1.5, §1.6): a peaceful player year has 25-40 Desk cards and at most 8
// events; a skipped year (every card defaults) is slightly worse than a played one, not a disaster.
import { describe, expect, it } from 'vitest';
import { createInitialState, queueOrder, runDays, type GameState } from '../src/sim';
import { realWarScenario } from './helpers/realWorld';

const fresh = (seed: number) => createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, 'IDN');

/** 'skip' = never opens the Desk; 'middle' = the cheaper non-default option (usually a one-off);
 * 'full' = the first option (usually a lasting budget rise). */
function playYear(s: GameState, mode: 'skip' | 'middle' | 'full') {
  let growth = 0;
  let events = 0;
  for (let i = 0; i < 365; i++) {
    if (mode !== 'skip')
      for (const c of s.desk?.cards ?? []) {
        // Rework 6a: a player who answers never refuses a faction demand openly (that costs more loyalty than ignoring it).
        const nd = c.options.filter((o) => !o.default && o.id !== 'refuse');
        const o = mode === 'full' ? nd[0] : nd[nd.length - 1];
        queueOrder(s, { kind: 'choose_desk_option', country: 'IDN', uid: c.uid, option: o.id });
      }
    runDays(s, 1);
    if (i === 363) events = s.countries.IDN.pol!.ev?.count ?? 0; // the count resets on 1 January
    growth += s.countries.IDN.econ!.growth.actual / 365;
  }
  return { growth, approval: s.countries.IDN.pol!.approval, deficit: s.countries.IDN.econ!.deficitPct, cards: s.desk!.stats.arrived, events };
}

describe('pace balance (one year as Indonesia)', () => {
  it('25-40 cards and at most 8 events a year; skipping is a bit worse than playing, not a disaster', () => {
    const seeds = [11, 12];
    const gap = { middle: { g: 0, a: 0 }, full: { g: 0, a: 0 } };
    const lines: string[] = [];
    for (const seed of seeds) {
      const skip = playYear(fresh(seed), 'skip');
      expect(skip.cards).toBeGreaterThanOrEqual(25);
      expect(skip.cards).toBeLessThanOrEqual(40);
      expect(skip.events).toBeGreaterThanOrEqual(3);
      expect(skip.events).toBeLessThanOrEqual(8);
      for (const m of ['middle', 'full'] as const) {
        const r = playYear(fresh(seed), m);
        expect(r.cards).toBeGreaterThanOrEqual(25);
        expect(r.cards).toBeLessThanOrEqual(40);
        gap[m].g += (r.growth - skip.growth) / seeds.length;
        gap[m].a += (r.approval - skip.approval) / seeds.length;
        lines.push(`seed ${seed} ${m}: growth ${r.growth.toFixed(2)} vs ${skip.growth.toFixed(2)}, approval ${r.approval.toFixed(1)} vs ${skip.approval.toFixed(1)}, deficit ${r.deficit.toFixed(1)} vs ${skip.deficit.toFixed(1)}, cards ${r.cards}, events ${skip.events}`);
      }
    }
    console.log(lines.join('\n'));
    // Rework 3c: Desk gestures stack with diminishing returns (politics/mods.ts DESK_MOOD_CAP), so the
    // cheap player is about 2 approval ahead of the skipper (events add noise) and funding every request
    // buys about +5, at a deficit about 0.5 points higher. Skipping is still not a disaster.
    expect(gap.middle.a).toBeGreaterThan(-2);
    expect(gap.middle.a).toBeLessThan(6);
    expect(gap.middle.g).toBeGreaterThan(0);
    expect(gap.full.g).toBeGreaterThan(0);
    expect(gap.full.g).toBeLessThan(0.6);
    expect(gap.full.a).toBeGreaterThan(2);
    expect(gap.full.a).toBeLessThan(7);
  }, 120_000);
});
