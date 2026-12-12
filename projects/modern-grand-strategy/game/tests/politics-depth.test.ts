// Rework 6a (design v0.3 §4): ideology axes, government types, factions, demands, reforms, coups,
// revolutions, and a 10-year all-countries run.
import { describe, expect, it } from 'vitest';
import { createInitialState, GROUP_IDS, tick, type GameState } from '../src/sim';
import { chooseEventOption } from '../src/sim/politics/events';
import { applyDeskOption, drawCard } from '../src/sim/desk';
import {
  addLoyalty,
  coupChance,
  depthMonthly,
  fireCoup,
  GOV_TYPES,
  powerShares,
  previewReform,
  resolveDemand,
  startReform,
  startTypeOf,
  strainOf,
  strainTerms,
  DEPTH,
} from '../src/sim/politics/depth';
import { DEMANDS } from '../src/sim/politics/demands';
import { seedRng } from '../src/sim/rng';
import { dayToDate } from '../src/sim/calendar';
import { monthIndex } from '../src/sim/economy/month';
import { realScenario } from './helpers/realWorld';

const fresh = (seed = 3, player: string | null = 'IDN') => createInitialState(realScenario(), seed, player);
const mi = (s: GameState) => {
  const d = dayToDate(s.day);
  return monthIndex(d.year, d.month);
};

describe('ideology and government types', () => {
  it('every country has a start type, positions and finite numbers', () => {
    const s = fresh();
    let n = 0;
    for (const [id, c] of Object.entries(s.countries)) {
      const g = c.pol?.gov;
      if (!c.econ) continue;
      expect(g, id).toBeTruthy();
      n++;
      expect(GOV_TYPES.some((t) => t.id === g!.type)).toBe(true);
      for (const v of [...g!.govPos, ...g!.socPos, g!.strain]) expect(Number.isFinite(v)).toBe(true);
      expect(g!.strain0).toBeCloseTo(g!.strain, 6);
    }
    expect(n).toBeGreaterThan(180);
    expect(startTypeOf('IDN', 'presidential')).toBe('presidential');
    expect(startTypeOf('RUS', 'semi_presidential')).toBe('dominant_party');
    expect(startTypeOf('MLI', 'military')).toBe('military');
    expect(startTypeOf('SAU', 'absolute_monarchy')).toBe('ruling_monarchy');
    expect(startTypeOf('GBR', 'constitutional_monarchy')).toBe('constitutional_monarchy');
  });

  it('strain = distance / 10, stability term measured from the start strain, capped at 8', () => {
    expect(strainOf([0, 0], [30, 40])).toBeCloseTo(5);
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    pol.gov!.strain0 = 2;
    pol.gov!.strain = 12;
    expect(strainTerms(pol)[0].value).toBeCloseTo(-6);
    pol.gov!.strain = 1;
    expect(strainTerms(pol)[0].value).toBeCloseTo(1);
  });

  it('moving laws away from society (more market-led here) raises the strain', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const before = pol.gov!.strain;
    for (const [law, lv] of [['minimum_wage', 0], ['labour_rights', 0], ['trade_openness', 2], ['foreign_investment', 2], ['central_bank', 2]] as const) {
      pol.laws![law].level = lv;
      pol.laws![law].progress = 1;
    }
    depthMonthly(s, 'IDN', pol, mi(s));
    expect(pol.gov!.strain).toBeGreaterThan(before + 1);
    expect(strainTerms(pol)[0].value).toBeLessThan(0);
  });

  it('power shares sum to 1 for every country and every type', () => {
    const s = fresh();
    for (const [id, c] of Object.entries(s.countries)) {
      if (!c.pol?.gov) continue;
      for (const t of GOV_TYPES) {
        const p = powerShares(s, id, t.id);
        const sum = GROUP_IDS.reduce((a, g) => a + p[g], 0);
        expect(sum, `${id} ${t.id}`).toBeCloseTo(1, 9);
      }
    }
    // The military counts for much more under a military government.
    expect(powerShares(s, 'IDN', 'military').military).toBeGreaterThan(5 * powerShares(s, 'IDN', 'presidential').military);
  });
});

describe('faction demands', () => {
  it('about 10 demands per faction', () => {
    for (const g of GROUP_IDS) expect(DEMANDS.filter((d) => d.faction === g).length).toBeGreaterThanOrEqual(8);
  });

  it('a demand arrives as a Desk card; met +10, refused -12, ignored -8', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const f = pol.gov!.factions.workers;
    const now = mi(s);
    f.demand = { id: 'wk_housing', since: now, until: now + 6 };
    s.desk = undefined;
    let card = null;
    for (let i = 0; i < 40 && !card; i++) {
      const c = drawCard(s, seedRng(100 + i));
      if (c?.def === 'desk_demand_workers') card = c;
      else if (c) s.desk!.cards = s.desk!.cards.filter((x) => x.uid !== c.uid);
    }
    expect(card).toBeTruthy();
    expect(f.demand!.carded).toBe(true);
    const meet = card!.options.find((o) => o.id === 'meet')!;
    const line = s.countries.IDN.econ!.lines.hou_public.setting;
    applyDeskOption(s, 'IDN', card!, meet);
    expect(f.demand).toBeNull();
    expect(f.terms.at(-1)!.value).toBe(DEPTH.loyalty.met);
    expect(s.countries.IDN.econ!.lines.hou_public.setting).toBeGreaterThan(line);

    f.demand = { id: 'wk_vat', since: now, until: now + 6, carded: true };
    expect(resolveDemand(s, 'IDN', 'workers', 'refuse', 'wk_vat')).toBe(true);
    expect(f.terms.at(-1)!.value).toBe(DEPTH.loyalty.refused);

    // Ignored: the 6 months pass without an answer.
    f.demand = { id: 'wk_safety', since: now - 6, until: now, carded: true };
    depthMonthly(s, 'IDN', pol, now);
    expect(f.terms.some((t) => t.key === 'demand_ignore' && t.value === DEPTH.loyalty.ignored)).toBe(true);
  });

  it('a law demand moves the law one step when met', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const lv = pol.laws!.labour_rights.level;
    if (lv >= 2) return;
    pol.gov!.factions.workers.demand = { id: 'wk_labour_law', since: 0, until: 6 };
    resolveDemand(s, 'IDN', 'workers', 'meet', 'wk_labour_law', true);
    expect(pol.laws!.labour_rights.level).toBe(lv + 1);
  });

  it('AI countries get and answer demands over a year', () => {
    const s = fresh(5, null);
    for (let d = 0; d < 366; d++) tick(s);
    let terms = 0;
    for (const c of Object.values(s.countries)) for (const g of GROUP_IDS) terms += c.pol?.gov?.factions[g].terms.length ?? 0;
    expect(terms).toBeGreaterThan(200);
  });
});

describe('roads of change', () => {
  it('coup formula: military government, military power 50%, loyalty 20 = 1.5% a month', () => {
    expect(coupChance(1.5, 0.5, 20)).toBeCloseTo(0.015, 10);
    expect(coupChance(0.2, 0.01, 60)).toBe(0);
  });

  it('reform to a neighbouring type succeeds after its months', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    expect(previewReform(s, 'IDN', 'military')!.allowed).toBe(false); // not a neighbour
    pol.stability = 70;
    for (const g of GROUP_IDS) addLoyalty(pol, g, 'test', 'Test', 40, 120);
    // Rework 6b: the 2/3 vote of parliament is tested in politics-parties.test.ts (here it is taken as won).
    const pv = previewReform(s, 'IDN', 'parliamentary', true)!;
    expect(pv.reasons).toEqual([]);
    expect(startReform(s, 'IDN', 'parliamentary', true)).toBeNull();
    const months = pol.gov!.reform!.months;
    expect(months).toBe(18);
    for (let m = 0; m < months; m++) {
      pol.stability = 70;
      depthMonthly(s, 'IDN', pol, mi(s) + m);
    }
    expect(pol.gov!.type).toBe('parliamentary');
    expect(pol.govType).toBe('parliamentary');
    expect(pol.gov!.reform).toBeNull();
    expect(s.politics!.depth!.reforms).toBe(1);
  });

  it('a reform is cancelled when support drops under 40%', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    pol.stability = 70;
    for (const g of GROUP_IDS) addLoyalty(pol, g, 'test', 'Test', 40, 2);
    expect(startReform(s, 'IDN', 'parliamentary', true)).toBeNull();
    for (const g of GROUP_IDS) addLoyalty(pol, g, 'test2', 'Test', -80, 24);
    depthMonthly(s, 'IDN', pol, mi(s));
    expect(pol.gov!.reform).toBeNull();
    expect(pol.gov!.type).toBe('presidential');
    expect(pol.mods!.some((m) => m.key === 'reform_cancel')).toBe(true);
  });

  it('revolution: stability < 20 for 3 months and a strong faction below 25 loyalty', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const gov = pol.gov!;
    addLoyalty(pol, 'workers', 'test', 'Test', -90, 60);
    expect(gov.factions.workers.power).toBeGreaterThanOrEqual(0.35);
    const m0 = mi(s);
    for (let m = 0; m < 3; m++) {
      pol.stability = 10;
      depthMonthly(s, 'IDN', pol, m0 + m);
    }
    const p = s.politics!.pending.find((x) => x.event === 'depth_revolution');
    expect(p).toBeTruthy();
    expect(chooseEventOption(s, 'IDN', p!.uid, 'concede')).toBeNull();
    expect(gov.reform?.forced).toBe(true);
    expect(gov.reform?.target).toBe('parliamentary');
  });

  it('coup event: the player keeps playing unless they flee', () => {
    const s = fresh();
    fireCoup(s, 'IDN');
    const p = s.politics!.pending.find((x) => x.event === 'depth_coup')!;
    expect(chooseEventOption(s, 'IDN', p.uid, 'support')).toBeNull();
    expect(s.countries.IDN.pol!.gov!.type).toBe('military');
    expect(s.countries.IDN.pol!.democracy).toBe(false);
    expect(s.countries.IDN.autopilot).toBe(false);
    const s2 = fresh();
    fireCoup(s2, 'IDN');
    const p2 = s2.politics!.pending.find((x) => x.event === 'depth_coup')!;
    chooseEventOption(s2, 'IDN', p2.uid, 'flee');
    expect(s2.countries.IDN.autopilot).toBe(true);
    expect(s2.politics!.depth!.gameOver?.country).toBe('IDN');
  });

  it('same seed, same politics (deterministic)', () => {
    const a = fresh(11, null);
    const b = fresh(11, null);
    for (let d = 0; d < 400; d++) {
      tick(a);
      tick(b);
    }
    expect(JSON.stringify(a.politics!.depth)).toBe(JSON.stringify(b.politics!.depth));
    expect(JSON.stringify(a.countries.MLI.pol!.gov)).toBe(JSON.stringify(b.countries.MLI.pol!.gov));
  });
});

describe('10 years, all countries', () => {
  it('a few coups, revolutions and type changes, mostly in fragile states; no NaN', () => {
    const s = fresh(7, null);
    const stab0: Record<string, number> = {};
    for (const [id, c] of Object.entries(s.countries)) if (c.pol) stab0[id] = c.pol.stability0;
    for (let d = 0; d < 3653; d++) tick(s);
    const st = s.politics!.depth!;
    const big = st.log.filter((l) => l.kind === 'coup' || l.kind === 'revolution' || l.kind === 'coup_failed');
    // Recorded in status.md (Run 15).
    console.log('10-year politics depth', { coupAttempts: st.coupAttempts, coups: st.coups, revolutions: st.revolutions, reforms: st.reforms, typeChanges: st.typeChanges }, big.map((l) => `${l.country} ${l.kind}`).join(', '));
    expect(st.coups + st.revolutions).toBeLessThanOrEqual(15);
    expect(st.typeChanges).toBeGreaterThanOrEqual(1);
    expect(st.typeChanges).toBeLessThanOrEqual(25);
    const fragile = big.filter((l) => (stab0[l.country] ?? 0) < 50).length;
    expect(fragile).toBeGreaterThanOrEqual(Math.ceil(big.length * 0.6));
    for (const [id, c] of Object.entries(s.countries)) {
      const g = c.pol?.gov;
      if (!g) continue;
      for (const x of GROUP_IDS) {
        expect(Number.isFinite(g.factions[x].loyalty), id).toBe(true);
        expect(Number.isFinite(g.factions[x].power), id).toBe(true);
      }
      expect(Number.isFinite(g.strain), id).toBe(true);
      expect(Number.isFinite(c.pol!.stability), id).toBe(true);
    }
  }, 120_000);
});
