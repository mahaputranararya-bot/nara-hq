// Rework 6d: war results move military loyalty, one approval/power model, AI answers to deals and reform
// offers, the protest leaders' terms as a Desk deal, and the reform offer card's words.
import { describe, expect, it } from 'vitest';
import { createInitialState, tick, type GameState } from '../src/sim';
import { chooseEventOption } from '../src/sim/politics/events';
import { applyDeskOption, deskDaily, describeOption } from '../src/sim/desk';
import { addLoyalty, answerProtestDeal, depthMonthly, DEPTH, warLoyalty } from '../src/sim/politics/depth';
import { dayToDate } from '../src/sim/calendar';
import { monthIndex } from '../src/sim/economy/month';
import { realScenario } from './helpers/realWorld';

const fresh = (seed = 3, player: string | null = 'IDN') => createInitialState(realScenario(), seed, player);
const mi = (s: GameState) => {
  const d = dayToDate(s.day);
  return monthIndex(d.year, d.month);
};

/** Mass protests in Indonesia (workers), as in the 6a test. */
function protests(s: GameState) {
  const pol = s.countries.IDN.pol!;
  addLoyalty(pol, 'workers', 'test', 'Test', -90, 60);
  const m0 = mi(s);
  for (let m = 0; m < 3; m++) {
    pol.stability = 10;
    depthMonthly(s, 'IDN', pol, m0 + m);
  }
  return s.politics!.pending.find((x) => x.event === 'depth_revolution')!;
}

describe('rework 6d: war and military loyalty', () => {
  it('losing provinces and heavy casualties lower military loyalty; gains raise it (capped)', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const l0 = pol.gov!.factions.military.loyalty;
    expect(warLoyalty(pol, 2, 0, 0)).toBe(-2 * DEPTH.war.perProvinceLost);
    expect(warLoyalty(pol, 20, 0, 0)).toBe(-DEPTH.war.lostMax);
    expect(warLoyalty(pol, 0, 0, 0.03)).toBeCloseTo(-2, 5);
    expect(warLoyalty(pol, 0, 0, 0.005)).toBe(0);
    expect(pol.gov!.factions.military.loyalty).toBeLessThan(l0 - 10);
    expect(warLoyalty(pol, 0, 10, 0)).toBe(DEPTH.war.gainedMax);
    // Enemy retaking provinces we held counts as a loss.
    expect(warLoyalty(pol, 0, -1, 0)).toBe(-DEPTH.war.perProvinceLost);
    const t = pol.gov!.factions.military.terms.find((x) => x.key === 'war_lost')!;
    expect(t.months).toBe(DEPTH.war.fadeMonths);
  });
});

describe('rework 6d: one approval / power model', () => {
  it('support of powerful groups uses the faction power shares of the government type', () => {
    const s = fresh(3, null);
    for (let d = 0; d < 40; d++) tick(s);
    for (const id of ['MMR', 'SAU', 'IDN', 'CHN']) {
      const pol = s.countries[id].pol!;
      for (const g of Object.keys(pol.groups) as (keyof typeof pol.groups)[]) expect(pol.groups[g].powerWeight).toBeCloseTo(pol.gov!.factions[g].power, 2);
    }
    // In a free democracy, power = the popular weights (one model).
    const idn = s.countries.IDN.pol!;
    for (const g of Object.keys(idn.groups) as (keyof typeof idn.groups)[]) expect(idn.groups[g].weight).toBeCloseTo(idn.gov!.factions[g].power, 2);
  });
});

describe('rework 6d: protest talks as a Desk deal', () => {
  it('"negotiate" opens talks; the terms arrive on the Desk with numbers; full terms change a law and calm protests', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const p = protests(s);
    expect(chooseEventOption(s, 'IDN', p.uid, 'negotiate')).toBeNull();
    expect(pol.gov!.protestDeal?.faction).toBe('workers');
    deskDaily(s);
    const card = s.desk!.cards.find((c) => c.def === 'desk_protest_deal')!;
    expect(card).toBeTruthy();
    expect(card.urgent).toBe(true);
    expect(card.options.map((o) => o.id)).toEqual(['full', 'small', 'walk']);
    expect(card.options.find((o) => o.default)!.id).toBe('walk');
    const full = card.options[0];
    const lines = describeOption(s, 'IDN', card, full).map((x) => x.text).join(' | ');
    expect(lines).toMatch(/GDP/);
    expect(lines).toMatch(/Workers loyalty \+15/);
    const law = pol.gov!.protestDeal!.law;
    const cost0 = s.countries.IDN.econ!.eventCost ?? 0;
    applyDeskOption(s, 'IDN', card, full);
    expect(pol.gov!.protestDeal).toBeNull();
    expect((s.countries.IDN.econ!.eventCost ?? 0) - cost0).toBeGreaterThan(0);
    if (law) expect(pol.laws![law.id].level).toBe(law.to);
    expect(pol.gov!.revoUntil).toBe(mi(s) + DEPTH.revolution.cooldownMonths);
    expect(s.politics!.depth!.log.some((l) => l.kind === 'revolution_deal')).toBe(true);
  });

  it('walking away lowers loyalty and lets protests return soon', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    const p = protests(s);
    chooseEventOption(s, 'IDN', p.uid, 'negotiate');
    expect(answerProtestDeal(s, 'IDN', 'walk')).toBe(true);
    expect(pol.gov!.factions.workers.terms.find((t) => t.key === 'revo_walk')?.value).toBe(DEPTH.protestDeal.walkLoyalty);
    expect(pol.gov!.revoUntil).toBe(mi(s) + 1);
  });

  it('AI countries answer the terms at once (full or small package)', () => {
    const s = fresh(3, null);
    const pol = s.countries.IDN.pol!;
    const p = protests(s);
    expect(p).toBeUndefined(); // AI: no pending event
    expect(pol.gov!.protestDeal ?? null).toBeNull();
    const kinds = s.politics!.depth!.log.filter((l) => l.country === 'IDN').map((l) => l.kind);
    expect(kinds.some((k) => k === 'revolution_deal' || k === 'revolution_concede')).toBe(true);
  });
});

describe('rework 6d: reform offers and deals', () => {
  it('AI ruling parties sometimes take up their reform offer, and the offer is always cleared', () => {
    let started = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = fresh(seed, null);
      const pol = s.countries.IDN.pol!;
      pol.parties!.reformOffer = 'parliamentary';
      for (const g of Object.keys(pol.gov!.factions) as (keyof NonNullable<typeof pol.gov>["factions"])[]) addLoyalty(pol, g, 't', 'T', 40, 60);
      for (const pt of pol.parties!.list) {
        pt.seats = pt.id === pol.parties!.ruling ? 250 : 0;
        pt.share = pt.id === pol.parties!.ruling ? 90 : 10 / (pol.parties!.list.length - 1);
      }
      pol.stability = 60;
      depthMonthly(s, 'IDN', pol, mi(s));
      expect(pol.parties!.reformOffer).toBeNull();
      if (pol.gov!.reform) started++;
    }
    expect(started).toBeGreaterThan(0);
    expect(started).toBeLessThan(15);
    // A monarchy is never abolished by the AI.
    const s = fresh(1, null);
    const gb = s.countries.GBR.pol!;
    gb.parties!.reformOffer = 'parliamentary';
    for (let i = 0; i < 3; i++) depthMonthly(s, 'GBR', gb, mi(s) + i);
    expect(gb.gov!.reform).toBeNull();
  });

  it('the reform offer card says whether the checks pass now', () => {
    const s = fresh();
    const pol = s.countries.IDN.pol!;
    pol.parties!.reformOffer = 'parliamentary';
    pol.parties!.terms = 1;
    if (s.desk) s.desk.last = {};
    let card = null;
    for (let i = 0; i < 200 && !card; i++) {
      tick(s);
      card = s.desk!.cards.find((c) => c.def === 'desk_party_reform') ?? null;
      if (!card && !pol.parties!.reformOffer) pol.parties!.reformOffer = 'parliamentary';
    }
    expect(card).toBeTruthy();
    expect(card!.text).toMatch(/2nd term in a row/);
    expect(card!.text).toMatch(/Right now/);
  });
});

describe('rework 6d: reform losers', () => {
  it('factions that backed a reform are not hit for the power they lose, so the reform does not collapse at once', async () => {
    const { startReform, reformSupport } = await import('../src/sim/politics/depth');
    const s = fresh(7);
    const pol = s.countries.IDN.pol!;
    for (const g of Object.keys(pol.gov!.factions) as (keyof NonNullable<typeof pol.gov>['factions'])[]) addLoyalty(pol, g, 't', 'T', 12, 60);
    expect(startReform(s, 'IDN', 'dominant_party', true)).toBeNull();
    expect(pol.gov!.factions.workers.terms.some((t) => t.key === 'reform_loser')).toBe(false);
    const m0 = mi(s);
    depthMonthly(s, 'IDN', pol, m0 + 1);
    expect(pol.gov!.reform?.target).toBe('dominant_party');
    expect(reformSupport(s, 'IDN', 'dominant_party').reduce((a, f) => a + (f.supports ? f.power : 0), 0)).toBeGreaterThan(0.5);
  });
});
