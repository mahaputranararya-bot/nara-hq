// Rework 6b (design v0.3 §4.6, §4.7, §4.4 point 2): parties, vote shares, seats, parliament checks, deals,
// constitution laws gated by government type, elections that change the ruling party, and a 10-year run.
import { describe, expect, it } from 'vitest';
import { createInitialState, tick, type GameState } from '../src/sim';
import { applyOrder } from '../src/sim/orders';
import { canChangeLaw } from '../src/sim/politics/laws';
import { DEPTH, ensureDepth, forcedLaws, previewReform, setGovType } from '../src/sim/politics/depth';
import {
  allocateSeats,
  budgetSupport,
  CONSTITUTION_LAWS,
  partiesMonthly,
  lawSupport,
  partyElection,
  PARTY_RULES,
  reformParliament,
  rulingParty,
} from '../src/sim/politics/parties';
import { electionsMonthly } from '../src/sim/politics/elections';
import { chooseDeskOption, describeOption } from '../src/sim/desk';
import { LAWS } from '../src/sim/politics/data';
import { seedRng } from '../src/sim/rng';
import { dayToDate } from '../src/sim/calendar';
import { monthIndex } from '../src/sim/economy/month';
import type { PartiesState } from '../src/sim/politics/types';
import { realScenario } from './helpers/realWorld';

const fresh = (seed = 3, player: string | null = 'IDN') => createInitialState(realScenario(), seed, player);
const mi = (s: GameState) => {
  const d = dayToDate(s.day);
  return monthIndex(d.year, d.month);
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Three parties with chosen seats: R (ruling, alone in government), A near "free press", B near "controlled". */
function rig(s: GameState, id: string, seats: [number, number, number]): PartiesState {
  const pol = s.countries[id].pol!;
  const ps = pol.parties!;
  ps.list = [
    { id: 'pR', letter: 'R', name: 'Party R (centre)', realName: null, colour: '#000', pos: [0, 0], base: 30, share: seats[0] / 3, seats: seats[0] },
    { id: 'pA', letter: 'A', name: 'Party A (centre, open)', realName: null, colour: '#111', pos: [0, -80], base: 30, share: seats[1] / 3, seats: seats[1] },
    { id: 'pB', letter: 'B', name: 'Party B (centre, order)', realName: null, colour: '#222', pos: [0, 90], base: 30, share: seats[2] / 3, seats: seats[2] },
  ];
  ps.ruling = 'pR';
  ps.coalition = ['pR'];
  ps.seats = 300;
  return ps;
}

describe('parties', () => {
  it('2-6 parties in free democracies, 3 in dominant-party systems, 2 in religious-led republics, none elsewhere', () => {
    const s = fresh();
    let n = 0;
    for (const [id, c] of Object.entries(s.countries)) {
      const pol = c.pol;
      if (!c.econ || !pol?.gov) continue;
      const t = DEPTH.govTypes.find((x) => x.id === pol.gov!.type)!;
      const ps = pol.parties;
      if (t.elections === 'free') {
        expect(ps, id).toBeTruthy();
        expect(ps!.list.length).toBeGreaterThanOrEqual(2);
        expect(ps!.list.length).toBeLessThanOrEqual(6);
        n++;
      } else if (t.id === 'dominant_party') expect(ps!.list.length).toBe(3);
      else if (t.id === 'religious_republic') expect(ps!.list.length).toBe(2);
      else expect(ps ?? null, id).toBeNull();
      if (!ps) continue;
      for (const p of ps.list) {
        expect(p.name).toMatch(/^Party [A-F] \((left|centre-left|centre|centre-right|right)(, (open|order))?\)$/);
        expect(p.realName).toBeNull();
        expect(p.colour).toMatch(/^#[0-9a-f]{6}$/);
      }
      // The ruling party sits at the government's position and is the largest party at the start.
      const r = rulingParty(pol)!;
      expect(Math.abs(r.pos[0] - pol.gov.govPos[0])).toBeLessThanOrEqual(1);
      expect(Math.abs(r.pos[1] - pol.gov.govPos[1])).toBeLessThanOrEqual(1);
      expect(Math.max(...ps.list.map((p) => p.share))).toBeCloseTo(r.share, 6);
    }
    expect(n).toBeGreaterThan(100);
    expect(s.countries.USA.pol!.parties!.list.length).toBe(2);
  });

  it('the same parties every game (seeded by the country, not the game)', () => {
    const a = fresh(1).countries.IDN.pol!.parties!;
    const b = fresh(99).countries.IDN.pol!.parties!;
    expect(a.list.map((p) => [p.name, p.pos])).toEqual(b.list.map((p) => [p.name, p.pos]));
  });

  it('vote shares sum to 100 and seats to 300, at the start and after 6 months', () => {
    const s = fresh(5, null);
    const checkAll = () => {
      for (const c of Object.values(s.countries)) {
        const ps = c.pol?.parties;
        if (!ps) continue;
        expect(sum(ps.list.map((p) => p.share))).toBeCloseTo(100, 6);
        expect(sum(ps.list.map((p) => p.seats))).toBe(300);
        for (const p of ps.list) expect(Number.isFinite(p.share) && p.share >= 0).toBe(true);
      }
    };
    checkAll();
    for (let d = 0; d < 182; d++) tick(s);
    checkAll();
  });

  it('seats are proportional (largest remainder)', () => {
    const ps = { list: [{ share: 50.4 }, { share: 30.3 }, { share: 19.3 }].map((x, i) => ({ id: `p${i}`, seats: 0, ...x })), seats: 300 } as unknown as PartiesState;
    allocateSeats(ps);
    expect(ps.list.map((p) => p.seats)).toEqual([151, 91, 58]);
  });

  it('low approval of the government moves votes away from the ruling coalition', () => {
    const s = fresh(3, null);
    const pol = s.countries.DEU.pol!;
    const r0 = rulingParty(pol)!.share;
    for (const g of Object.keys(pol.groups)) pol.groups[g as keyof typeof pol.groups].approval = 20;
    pol.approval = 20;
    for (let k = 0; k < 6; k++) partiesMonthly(s, 'DEU', pol);
    expect(rulingParty(pol)!.share).toBeLessThan(r0 - 3);
  });
});

describe('parliament', () => {
  it('a law change needs more than half of the seats; parties back moves toward them', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    rig(s, 'IDN', [100, 100, 100]);
    // Press: free (0) -> limited (1): R (centre) and B (order) back it, A (open) does not: 200/300.
    pol.laws!.press_freedom.level = 0;
    const c = lawSupport(pol, 'internet_control', 1)!;
    expect(c.needed).toBe(PARTY_RULES.majority);
    expect(c.parties.find((p) => p.id === 'pB')!.supports).toBe(true);
    expect(c.parties.find((p) => p.id === 'pA')!.supports).toBe(false);
    expect(c.support).toBeCloseTo(2 / 3, 6);
    expect(c.ok).toBe(true);
    rig(s, 'IDN', [60, 140, 100]);
    expect(lawSupport(pol, 'internet_control', 1)!.ok).toBe(true); // 160/300
    rig(s, 'IDN', [60, 150, 90]);
    const c2 = lawSupport(pol, 'internet_control', 1)!;
    expect(c2.support).toBeCloseTo(0.5, 6);
    expect(c2.ok).toBe(false); // exactly half is not a majority
    expect(c2.dealParty).toBe('pA');
    // Big budget changes: the coalition (R alone here) needs > 50%.
    expect(budgetSupport(pol)!.ok).toBe(false);
    pol.parties!.coalition = ['pR', 'pA'];
    expect(budgetSupport(pol)!.ok).toBe(true);
  });

  it('constitution laws and type reforms need two thirds', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    expect(CONSTITUTION_LAWS).toEqual(['elections', 'press_freedom', 'term_limits', 'courts', 'regions']);
    rig(s, 'IDN', [90, 100, 110]);
    pol.laws!.press_freedom.level = 0;
    const c = lawSupport(pol, 'press_freedom', 1)!; // R + B = 200 = 2/3
    expect(c.needed).toBeCloseTo(PARTY_RULES.supermajority, 6);
    expect(c.ok).toBe(true);
    rig(s, 'IDN', [80, 111, 109]);
    expect(lawSupport(pol, 'press_freedom', 1)!.ok).toBe(false); // 189/300
    // Reform to a dominant-party system: needs 2/3 of seats too.
    const r = reformParliament(pol, 'dominant_party')!;
    expect(r.needed).toBeCloseTo(PARTY_RULES.supermajority, 6);
    const pv = previewReform(s, 'IDN', 'dominant_party')!;
    expect(pv.parliament).not.toBeNull();
    if (!r.ok) expect(pv.reasons.some((x) => x.startsWith('Parliament'))).toBe(true);
  });

  it('a blocked player order is rejected with the reason and brings a "make a deal" Desk card; the deal passes it', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    rig(s, 'IDN', [60, 150, 90]);
    pol.laws!.internet_control.level = 0;
    pol.laws!.internet_control.lockedUntil = 0;
    const why = applyOrder(s, { kind: 'set_law', country: 'IDN', law: 'internet_control', level: 1 });
    expect(why).toMatch(/^Parliament: only 50% of seats back/);
    expect(why).toMatch(/Party A .* could tip it/);
    const card = s.desk!.cards.find((c) => c.def === 'desk_parliament_deal')!;
    expect(card).toBeTruthy();
    expect(card.title).toContain('Party A');
    expect(card.options.map((o) => o.id)).toContain('programme');
    expect(card.options.find((o) => o.default)!.id).toBe('drop');
    const lines = describeOption(s, 'IDN', card, card.options.find((o) => o.id === 'programme')!).map((l) => l.text);
    expect(lines.some((t) => t.startsWith('Parliament passes Internet control'))).toBe(true);
    expect(lines.some((t) => t.startsWith('Costs'))).toBe(true);
    expect(chooseDeskOption(s, 'IDN', card.uid, 'programme')).toBeNull();
    expect(pol.parties!.deal).toBeNull();
    expect(s.orders.some((o) => o.kind === 'set_law' && (o as { deal?: boolean }).deal)).toBe(true);
    tick(s);
    expect(pol.laws!.internet_control.level).toBe(1);
  });

  it('no single party can tip it: blocked with a clear reason and no card', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    rig(s, 'IDN', [40, 200, 60]);
    pol.laws!.press_freedom.level = 0;
    pol.laws!.press_freedom.lockedUntil = 0;
    // Constitution law: R + B = 100/300, A (200) is against: A alone would tip it (300), so a deal is offered.
    expect(applyOrder(s, { kind: 'set_law', country: 'IDN', law: 'press_freedom', level: 1 })).toMatch(/two thirds needed/);
    rig(s, 'IDN', [40, 150, 110]);
    s.desk!.cards = [];
    // Make B oppose too (move it to the open side): R alone has 40; A (150) or B (110) cannot reach 200.
    pol.parties!.list[2].pos = [0, -90];
    const why = applyOrder(s, { kind: 'set_law', country: 'IDN', law: 'press_freedom', level: 1 });
    expect(why).toMatch(/No single party can tip it/);
    expect(s.desk!.cards.some((c) => c.def === 'desk_parliament_deal')).toBe(false);
  });

  it('small budget changes pass without a vote; big ones need the coalition', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    rig(s, 'IDN', [100, 100, 100]);
    const t = s.countries.IDN.econ!.taxes.vat.rate;
    expect(applyOrder(s, { kind: 'set_tax', country: 'IDN', tax: 'vat', rate: t + 1 })).toBeNull();
    expect(applyOrder(s, { kind: 'set_tax', country: 'IDN', tax: 'vat', rate: t + 6 })).toMatch(/^Parliament/);
    pol.parties!.coalition = ['pR', 'pA'];
    expect(applyOrder(s, { kind: 'set_tax', country: 'IDN', tax: 'vat', rate: t + 6 })).toBeNull();
  });

  it('non-democracies have no parliament check', () => {
    const s = fresh(3, 'CHN');
    expect(s.countries.CHN.pol!.parties).toBeNull();
    const l = s.countries.CHN.pol!.laws!.minimum_wage;
    l.lockedUntil = 0;
    expect(applyOrder(s, { kind: 'set_law', country: 'CHN', law: 'minimum_wage', level: l.level === 0 ? 1 : 0 })).toBeNull();
  });
});

describe('constitution laws gated by government type', () => {
  it('every country starts with allowed constitution levels', () => {
    const s = fresh();
    for (const [id, c] of Object.entries(s.countries)) {
      const pol = c.pol;
      if (!pol?.gov) continue;
      const allowed = DEPTH.constitution.allowed[pol.gov.type];
      for (const law of CONSTITUTION_LAWS) {
        const lv = pol.laws![law];
        expect(lv, `${id} ${law}`).toBeTruthy();
        if (allowed[law]) expect(allowed[law], `${id} ${law}`).toContain(lv.level);
        expect(lv.start).toBe(lv.level); // effects neutral at the start
      }
    }
    expect(LAWS.length).toBe(16);
    expect(s.countries.IDN.pol!.laws!.elections.level).toBe(0);
    expect(s.countries.CHN.pol!.laws!.elections.level).toBe(2);
    expect(s.countries.RUS.pol!.laws!.elections.level).toBe(1);
    expect(s.countries.USA.pol!.laws!.regions.level).toBe(0);
  });

  it('levels outside the type are refused, and a type change forces laws to the nearest allowed level', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    expect(canChangeLaw(s, 'IDN', 'elections', 2, mi(s))).toMatch(/Not allowed under a presidential democracy/);
    expect(canChangeLaw(s, 'IDN', 'term_limits', 1, mi(s))).toMatch(/Not allowed/);
    const f = forcedLaws(s, 'IDN', 'dominant_party');
    expect(f).toContainEqual({ law: 'elections', from: 0, to: 1 });
    expect(f).toContainEqual({ law: 'courts', from: 0, to: 1 });
    expect(f.find((x) => x.law === 'press_freedom')?.to).toBe(1);
    expect(previewReform(s, 'IDN', 'dominant_party')!.forcedLaws).toEqual(f);
    setGovType(s, 'IDN', 'dominant_party', 'reform');
    expect(pol.laws!.elections.level).toBe(1);
    expect(pol.laws!.courts.level).toBe(1);
    expect(pol.parties!.list.length).toBe(3); // dominant-party parties
    setGovType(s, 'IDN', 'military', 'coup');
    expect(pol.laws!.elections.level).toBe(2);
    expect(pol.parties).toBeNull();
  });
});

describe('elections with parties', () => {
  it('the largest party leads the government; a new ruling party brings a leader and a programme', () => {
    let changed = 0;
    for (let k = 0; k < 40 && changed === 0; k++) {
      const s = fresh(3, null);
      const pol = s.countries.DEU.pol!;
      const ps = pol.parties!;
      const old = ps.ruling;
      // The ruling party has fallen behind: the challenger now leads the polls.
      const other = ps.list.find((p) => p.id !== old)!;
      for (const p of ps.list) p.share = p.id === old ? 20 : p.id === other.id ? 45 : 35 / (ps.list.length - 2 || 1);
      pol.election!.next = 0;
      electionsMonthly(s, 'DEU', pol, 0, seedRng(k));
      if (ps.ruling !== old) {
        changed++;
        expect(ps.changes).toBe(1);
        expect(ps.terms).toBe(0);
        expect(pol.election!.lost).toBe(1);
        expect(pol.leader!.party).toBe(rulingParty(pol)!.name);
        expect(s.events.some((e) => e.kind === 'election' && e.text.includes('wins with'))).toBe(true);
        expect(s.events.some((e) => e.kind === 'leader_change' && /lost the election to/.test(e.text))).toBe(true);
        expect(sum(ps.list.filter((p) => ps.coalition.includes(p.id)).map((p) => p.seats))).toBeGreaterThan(150);
      }
    }
    expect(changed).toBe(1);
  });

  it('a party re-elected into its 2nd term in a row with a big majority offers a reform card (6d)', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const ps = pol.parties!;
    const r = rulingParty(pol)!;
    for (const p of ps.list) p.share = p.id === r.id ? 40 : 60 / (ps.list.length - 1);
    partyElection(pol, 0, seedRng(1), false);
    // Re-elected but the coalition is short of 60% of seats: no offer.
    if (ps.terms === 1 && ps.list.filter((p) => ps.coalition.includes(p.id)).reduce((a, p) => a + p.seats, 0) < 180) expect(ps.reformOffer ?? null).toBeNull();
    for (const p of ps.list) p.share = p.id === r.id ? 70 : 30 / (ps.list.length - 1);
    partyElection(pol, 0, seedRng(2), false);
    expect(ps.terms).toBeGreaterThanOrEqual(1);
    expect(ps.reformOffer).toBeTruthy();
    expect(['parliamentary', 'dominant_party']).toContain(ps.reformOffer);
  });

  it('old saves (before 6b) get the new laws and parties without moving the strain', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const strain = pol.gov!.strain - pol.gov!.strain0;
    for (const law of ['elections', 'term_limits', 'courts', 'regions']) delete pol.laws![law];
    delete pol.parties;
    ensureDepth(s);
    expect(pol.laws!.elections).toBeTruthy();
    expect(pol.parties!.list.length).toBeGreaterThanOrEqual(2);
    expect(pol.gov!.strain - pol.gov!.strain0).toBeCloseTo(strain, 6);
  });
});

describe('10 years, all countries', () => {
  it('no NaN; ruling parties change in about a third of free elections', () => {
    const s = fresh(11, null);
    for (let d = 0; d < 3650; d++) tick(s);
    let elections = 0;
    let changes = 0;
    for (const c of Object.values(s.countries)) {
      const pol = c.pol;
      if (!pol?.parties) continue;
      for (const p of pol.parties.list) {
        expect(Number.isFinite(p.share)).toBe(true);
        expect(Number.isFinite(p.seats)).toBe(true);
      }
      expect(sum(pol.parties.list.map((p) => p.seats))).toBe(300);
      if (['parliamentary', 'presidential', 'constitutional_monarchy'].includes(pol.gov!.type)) {
        elections += pol.election?.held ?? 0;
        changes += pol.parties.changes;
      }
      expect(Number.isFinite(pol.approval) && Number.isFinite(pol.stability)).toBe(true);
    }
    const rate = changes / elections;
    // Recorded in status.md (Run 16): seed 1: 37%, seed 7: 36%.
    expect(rate).toBeGreaterThan(0.2);
    expect(rate).toBeLessThan(0.55);
  }, 120_000);
});
