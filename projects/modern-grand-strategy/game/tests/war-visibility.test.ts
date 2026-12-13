// Rework 8 (design v0.3 §5): war score formula, battle reports, front line, attack arrows, player generals.
import { describe, expect, it } from 'vitest';
import { createInitialState, military, runDays } from '../src/sim';
import { realWarScenario } from './helpers/realWorld';
import { findProv } from './helpers/names';

const fresh = (seed = 1, player: string | null = null) => createInitialState(realWarScenario(), seed, player);

describe('war score (§5.2)', () => {
  it('the worked example gives +44', () => {
    // We hold 3 of the 4 goal provinces (value 40 of 60), they hold none of ours; 7 of 10 battles won;
    // casualties 12k theirs vs 8k ours; sea and air even.
    const p = military.scoreFormula({ ourHeld: 40, ourTotal: 60, theirHeld: 0, theirTotal: 100, won: 7, lost: 3, theirLoss: 12000, ourLoss: 8000, seaAir: 0 });
    expect(p.goals).toBeCloseTo(33.33, 1);
    expect(p.battles).toBeCloseTo(8, 6);
    expect(p.casualties).toBeCloseTo(3, 6);
    expect(p.seaAir).toBe(0);
    expect(Math.round(p.total)).toBe(44);
  });
  it('parts have their limits, few battles count less, the total is clamped', () => {
    const p = military.scoreFormula({ ourHeld: 10, ourTotal: 10, theirHeld: 0, theirTotal: 10, won: 2, lost: 0, theirLoss: 5, ourLoss: 0, seaAir: 3 });
    expect(p.goals).toBe(50);
    expect(p.battles).toBeCloseTo(8, 6); // 20 × 2 / max(5, 2)
    expect(p.casualties).toBe(15);
    expect(p.seaAir).toBe(15);
    expect(p.total).toBe(88);
    const q = military.scoreFormula({ ourHeld: 0, ourTotal: 0, theirHeld: 0, theirTotal: 0, won: 0, lost: 0, theirLoss: 0, ourLoss: 0, seaAir: 0, offset: 0 });
    expect(q.total).toBe(0);
  });
  it('starting wars start at 0 and the parts add up to the score', () => {
    const s = fresh(1);
    for (const w of s.wars) if (w.mil) expect(military.warScore(s, w.mil)).toBeCloseTo(0, 6);
    runDays(s, 60);
    const w = s.wars.find((x) => x.id === 'russia-ukraine')!.mil!;
    const p = military.warScoreParts(s, w);
    expect(p.total).toBeCloseTo(Math.max(-100, Math.min(100, p.goals + p.battles + p.casualties + p.seaAir)), 6);
    expect((w.lossA ?? 0) + (w.lossB ?? 0)).toBeGreaterThan(0);
  });
});

describe('battle reports (§5.4)', () => {
  it('why-list: biggest effects first, at most 4, numbers in words', () => {
    const why = military.battleWhy({ terrain: 'hills', fort: 2, dugIn: true, home: true, attSup: 0.45, defSup: 1, attAirShare: 0.7, naval: false, divisions: [6, 4] });
    expect(why.length).toBe(4);
    expect(why[0]).toBe('attacker supply 45%');
    expect(why).toContain('forts level 2: defence +30%');
    expect(why).toContain('defenders dug in: defence +25%'); // ties with hills (−25%): sorted by text
    expect(why).not.toContain('defending home soil: defence +20%');
    expect(military.battleWhy({ terrain: 'plains', fort: 0, dugIn: false, home: false, attSup: 1, defSup: 1, attAirShare: 0.5, naval: false, divisions: [3, 3] })).toEqual([]);
  });
  it('a real battle leaves a full report: place, date, sides, divisions, losses, result, why', () => {
    const s = fresh(1);
    runDays(s, 120);
    const log = s.military!.log ?? [];
    const full = log.filter((b) => b.attacker);
    expect(full.length).toBeGreaterThan(0);
    for (const b of full) {
      expect(b.prov).toBeGreaterThanOrEqual(0);
      expect(b.defender).toBeTruthy();
      expect(b.divisions![0]).toBeGreaterThan(0);
      expect(b.divisions![1]).toBeGreaterThan(0);
      expect(b.losses![0]).toBeGreaterThanOrEqual(0);
      expect(['attacker', 'defender']).toContain(b.result);
      expect(b.days).toBeGreaterThan(0);
      expect(Array.isArray(b.why)).toBe(true);
      expect(b.why!.length).toBeLessThanOrEqual(4);
    }
  });
  it('is deterministic: the same seed gives the same reports', () => {
    const a = fresh(4);
    const b = fresh(4);
    runDays(a, 90);
    runDays(b, 90);
    expect(JSON.stringify(a.military!.log)).toBe(JSON.stringify(b.military!.log));
  });
});

describe('front line and arrows', () => {
  it('front pairs are land neighbours held by enemies; Luhansk is on the front at the start', () => {
    const s = fresh(1);
    const pairs = military.frontPairs(s);
    expect(pairs.length).toBeGreaterThan(3);
    const enemies = military.enemyMap(s);
    for (const [p, q] of pairs) {
      expect(p).toBeLessThan(q);
      const e = s.military!.map.nb[p].find((x) => x[0] === q)!;
      expect(e[2]).toBe(0);
      expect(enemies.get(s.provinces[p].controller)!.has(s.provinces[q].controller)).toBe(true);
    }
    const luhansk = findProv(s, 'UKR', 'Luhansk');
    expect(pairs.some(([p, q]) => p === luhansk || q === luhansk)).toBe(true);
    // Only the given country's wars.
    expect(military.frontPairs(s, 'IDN')).toEqual([]);
  });
  it('attack arrows point into enemy land with progress 0–1', () => {
    const s = fresh(1);
    let seen = 0;
    for (let d = 0; d < 60; d++) {
      runDays(s, 1);
      for (const a of military.attackArrows(s)) {
        seen++;
        expect(a.progress).toBeGreaterThanOrEqual(0);
        expect(a.progress).toBeLessThanOrEqual(1);
        expect(military.enemyMap(s).get(a.country)!.has(s.provinces[a.to].controller)).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('player generals (the front moves when you play Russia)', () => {
  it('playing Russia with generals on, the front changes hands within 6 months; holding keeps it still', () => {
    const changes = (gen: boolean) => {
      const s = fresh(1, 'RUS');
      s.military!.countries.RUS.generals = gen;
      let prev = s.provinces.map((p) => p.controller);
      let n = 0;
      for (let d = 0; d < 180; d++) {
        runDays(s, 1);
        s.provinces.forEach((p, i) => {
          if (p.controller !== prev[i] && ['RUS', 'UKR'].includes(p.owner)) n++;
        });
        prev = s.provinces.map((p) => p.controller);
      }
      return n;
    };
    expect(changes(true)).toBeGreaterThan(5);
    expect(changes(false)).toBeLessThan(3);
  }, 60000);
});
