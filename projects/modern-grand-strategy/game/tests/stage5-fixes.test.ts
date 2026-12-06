// Stage 5 step 4: fixes for the playtest bugs (test-report-stage5.md, M1–M5 and some minors).
import { describe, expect, it } from 'vitest';
import { createInitialState, diplomacy, military, queueOrder, runDays, tick, type GameState } from '../src/sim';
import type { WorldData } from '../src/data/world';
import { formAlliance, evaluateProposal, endAlliance } from '../src/sim/diplomacy/proposals';
import { canDeclare, canJustify, declareWar, aiAccepts, treatyBar } from '../src/sim/military/war';
import { DIPLO } from '../src/sim/diplomacy/rules';
import { diploActions, diploCardHtml } from '../src/ui/diplomacy';
import { peaceOptions } from '../src/ui/military';
import { realWarScenario } from './helpers/realWorld';

const fresh = (seed = 1, player: string | null = null) => createInitialState({ ...realWarScenario(), options: { diplomacy: true } }, seed, player);
const provIdx = (s: GameState, owner: string, name: string) => s.provinces.findIndex((p) => p.owner === owner && p.econ?.name === name);
const toNextMonth = (s: GameState) => {
  while (!tick(s).newMonth);
};
const world = (s: GameState) =>
  ({
    countryById: new Map(Object.keys(s.countries).map((c) => [c, { id: c, name: s.countries[c].econ?.name ?? c }])),
    blocById: new Map(),
  }) as unknown as WorldData;
const ruWar = (s: GameState) => s.wars.find((w) => w.id === 'russia-ukraine')!;

describe('M1: peace that costs held land', () => {
  it('Russia refuses white peace, ceasefire and "take occupied" from Ukraine on day 1; Crimea stays Russian-held', () => {
    const s = fresh(1, 'UKR');
    const m = ruWar(s).mil!;
    expect(aiAccepts(s, m, 'RUS', 'white_peace', null)).toBe(false);
    expect(aiAccepts(s, m, 'RUS', 'ceasefire', military.holderSide(s, m))).toBe(false);
    const ukrSide = m.sideA.includes('UKR') ? 'A' : 'B';
    expect(aiAccepts(s, m, 'RUS', 'take_occupied', ukrSide)).toBe(false);
    // The dialog says so too.
    const opts = peaceOptions(s, 'russia-ukraine', 'UKR', world(s));
    for (const o of opts) expect(o.likely).toBe(false);
    expect(opts.find((o) => o.id === 'take_occupied')!.what).toMatch(/go back to you/);
    queueOrder(s, { kind: 'offer_peace', country: 'UKR', war: 'russia-ukraine', deal: 'white_peace' });
    runDays(s, 2);
    expect(m.ended).toBeUndefined();
    const crimea = provIdx(s, 'UKR', 'Crimea');
    expect(s.provinces[crimea].controller).toBe('RUS');
  });

  it('a weary Russia takes a ceasefire (keeps the lines) but still will not hand back land at an even score', () => {
    const s = fresh(1, 'UKR');
    const m = ruWar(s).mil!;
    s.diplomacy!.countries.RUS.weariness['russia-ukraine'] = 999;
    expect(Math.abs(military.scoreFor(s, m, 'RUS'))).toBeLessThan(10);
    expect(aiAccepts(s, m, 'RUS', 'ceasefire', military.holderSide(s, m))).toBe(true);
    expect(aiAccepts(s, m, 'RUS', 'white_peace', null)).toBe(false);
  });

  it('a fresh war the attacker is not losing is not given up on day 1; the victim still takes its land back', () => {
    const s = fresh(3, null);
    const id = declareWar(s, 'PRY', 'BOL');
    const m = s.wars.find((w) => w.id === id)!.mil!;
    expect(aiAccepts(s, m, 'PRY', 'white_peace', null)).toBe(false); // attacker, score 0, war just started
    expect(aiAccepts(s, m, 'BOL', 'white_peace', null)).toBe(true); // victim, nothing lost
  });
});

describe('M2: defence pacts need real friendship and a reason', () => {
  it('Australia, Malaysia and Timor-Leste refuse Indonesia on day 1, with the reasons listed', () => {
    const s = fresh(1, 'IDN');
    for (const t of ['AUS', 'MYS', 'TLS']) {
      const ev = evaluateProposal(s, 'IDN', t, 'alliance');
      expect(ev.accept).toBe(false);
      expect(ev.terms.some((x) => x.key === 'friendship')).toBe(true);
    }
    expect(evaluateProposal(s, 'IDN', 'AUS', 'alliance').terms.some((x) => x.key === 'no_reason')).toBe(true);
    queueOrder(s, { kind: 'propose', country: 'IDN', target: 'AUS', proposal: 'alliance' });
    runDays(s, 1);
    expect(s.diplomacy!.answers.at(-1)!.accepted).toBe(false);
    expect(military.militaryAllies(s, 'IDN')).not.toContain('AUS');
  });

  it('a score of exactly 0 is a no; an open case for war counts against you', () => {
    const s = fresh(1, 'IDN');
    s.military!.relMod[diplomacy.pairKey('IDN', 'MYS')] = 60;
    const ev = evaluateProposal(s, 'IDN', 'MYS', 'alliance');
    expect(ev.accept).toBe(ev.score > 0);
    queueOrder(s, { kind: 'justify_war', country: 'IDN', target: 'TLS', reason: 'claim' });
    runDays(s, 1);
    const ev2 = evaluateProposal(s, 'IDN', 'MYS', 'alliance');
    expect(ev2.terms.find((x) => x.key === 'war_case')!.value).toBe(DIPLO.pact.warCase);
  });

  it('signing gives a modest boost that grows over a year, not +60 at once', () => {
    const s = fresh(1, 'IDN');
    const before = diplomacy.relation(s, 'IDN', 'MYS');
    formAlliance(s, 'IDN', 'MYS', false);
    const now = diplomacy.relation(s, 'IDN', 'MYS');
    expect(now - before).toBeLessThanOrEqual(DIPLO.rel.newAllianceBoost + 1);
    runDays(s, 366);
    const blocs = diplomacy.relationTerms(s, 'IDN', 'MYS').find((x) => x.key === 'blocs')!.value;
    expect(blocs).toBeCloseTo(DIPLO.rel.newPact, 5);
    expect(DIPLO.rel.newPact).toBeLessThan(60);
  });
});

describe('M3: no war on your own ally', () => {
  it('the USA cannot justify or declare war on Canada (NATO); a declare order is rejected', () => {
    const s = fresh(1, 'USA');
    expect(canDeclare(s, 'USA', 'CAN')).toMatch(/ally/);
    expect(canJustify(s, 'USA', 'CAN', 'claim')).toMatch(/ally/);
    queueOrder(s, { kind: 'declare_war', country: 'USA', target: 'CAN' });
    runDays(s, 1);
    expect(military.atWarWith(s, 'USA', 'CAN')).toBeUndefined();
    const dec = diploActions(s, world(s), 'USA', 'CAN').find((a) => a.id === 'declare')!;
    expect(dec.disabled).toMatch(/ally/);
  });

  it('a defence pact must be ended first (with a cost); EU members cannot attack each other', () => {
    const s = fresh(1, 'IDN');
    formAlliance(s, 'IDN', 'AUS', false);
    expect(canDeclare(s, 'IDN', 'AUS')).toMatch(/defence pact/);
    const before = diplomacy.relation(s, 'IDN', 'AUS');
    expect(endAlliance(s, 'IDN', 'AUS', false)).toBeNull();
    expect(diplomacy.relation(s, 'IDN', 'AUS')).toBeLessThan(before);
    expect(canDeclare(s, 'IDN', 'AUS')).toBeNull();
    expect(treatyBar(s, 'AUT', 'DEU')).toMatch(/EU/);
  });
});

describe('M4: AI wars are rare, late and deterred', () => {
  it('no AI war in the first 24 months; the USA is deterred from Cuba and Türkiye from EU member Cyprus', () => {
    const s = fresh(3, null);
    expect(diplomacy.warCheck(s, 'USA', 'CUB').ok).toBe(false);
    s.military!.relMod[diplomacy.pairKey('TUR', 'CYP')] = -60; // even at the worst relations
    expect(diplomacy.warCheck(s, 'TUR', 'CYP').why).toMatch(/EU member/);
    delete s.military!.relMod[diplomacy.pairKey('TUR', 'CYP')];
    runDays(s, 729);
    expect(s.diplomacy!.aiWars.length).toBe(0);
  }, 60000);

  it('an attack on an EU member: EU partners lose relations with the attacker; those not allied with it sanction it', () => {
    const s = fresh(1, null);
    const before = diplomacy.relation(s, 'FRA', 'TUR');
    declareWar(s, 'TUR', 'CYP');
    const afterDeclare = diplomacy.relation(s, 'FRA', 'TUR');
    toNextMonth(s);
    // The bloc reaction comes on top of the cost of declaring war.
    expect(afterDeclare).toBeLessThan(before);
    expect(diplomacy.relation(s, 'FRA', 'TUR')).toBeLessThan(afterDeclare + DIPLO.war.blocReactRelation + 2); // (1 point a month fades)
    // NATO members cannot sanction their ally Türkiye; Austria, Ireland and Malta (EU, not NATO) can.
    const n = ['AUT', 'IRL', 'MLT'].filter((c) => diplomacy.sanction(s, c, 'TUR')).length;
    expect(n).toBeGreaterThanOrEqual(2);
  });

  it("the AI may attack a player's ally (the player may decline), and the player gets a call to arms", () => {
    const ai = fresh(1, null);
    const pl = fresh(1, 'BRA');
    for (const s of [ai, pl]) formAlliance(s, 'BRA', 'GUY', true);
    expect(diplomacy.warCheck(pl, 'VEN', 'GUY').ratio).toBeGreaterThan(diplomacy.warCheck(ai, 'VEN', 'GUY').ratio);
    declareWar(pl, 'VEN', 'GUY');
    expect(pl.military!.offers.some((o) => o.kind === 'call_to_arms' && o.to === 'BRA')).toBe(true);
    expect(pl.events.some((e) => e.country === 'BRA' && /^Call to arms:/.test(e.text))).toBe(true);
  });
});

describe('M5: lasting rivalries', () => {
  it('real hostile pairs have a rivalry part', () => {
    const s = fresh(1, null);
    for (const [a, b] of [
      ['RUS', 'UKR'],
      ['ISR', 'IRN'],
      ['IND', 'PAK'],
      ['KOR', 'PRK'],
      ['ARM', 'AZE'],
    ])
      expect(diplomacy.relationTerms(s, a, b).some((t) => t.key === 'rivalry')).toBe(true);
  });

  it('Russia–Ukraine stays hostile a year after a ceasefire, and the card shows the frozen conflict', () => {
    const s = fresh(1, 'UKR');
    s.diplomacy!.countries.RUS.weariness['russia-ukraine'] = 999;
    s.diplomacy!.countries.UKR.weariness['russia-ukraine'] = 999;
    s.countries.UKR.autopilot = true; // let the AI answer for Ukraine too
    toNextMonth(s);
    expect(ruWar(s).mil!.ended?.deal).toBe('ceasefire');
    s.countries.UKR.autopilot = false;
    runDays(s, 365);
    const rel = diplomacy.relation(s, 'RUS', 'UKR');
    expect(rel).toBeLessThanOrEqual(-60);
    const terms = diplomacy.relationTerms(s, 'UKR', 'RUS');
    expect(terms.some((t) => t.key === 'occupation')).toBe(true);
    expect(evaluateProposal(s, 'UKR', 'RUS', 'trade_deal').score).toBeLessThan(-10);
    const html = diploCardHtml(s, world(s), 'UKR', 'RUS', 'claim');
    expect(html).toMatch(/Frozen conflict/);
    expect(html).toMatch(/they hold \d+ of your provinces/);
    // Minor m4: no new case for war during the truce.
    expect(canJustify(s, 'UKR', 'RUS', 'claim')).toMatch(/Truce/);
  });
});

describe('minor fixes', () => {
  it('allies do not threaten each other (m14)', () => {
    const s = fresh(1, null);
    expect(diplomacy.threatScore(s, 'BEL', 'FRA')).toBe(0);
  });

  it('a justified war costs −10 with most countries, more only with the target’s friends (m6)', () => {
    const s = fresh(1, 'IDN');
    const before = diplomacy.relation(s, 'IDN', 'BRA');
    s.military!.justifications.push({ country: 'IDN', target: 'TLS', reason: 'claim', startDay: -100, readyDay: -10 });
    declareWar(s, 'IDN', 'TLS');
    expect(diplomacy.relation(s, 'IDN', 'BRA')).toBeCloseTo(before + military.MIL.declareRelations.everyoneJustified, 5);
  });
});
