// Stage 5 step 2: diplomacy screens (view helpers only; the browser parts run in scripts/smoke-stage5.cjs).
import { describe, expect, it } from 'vitest';
import { createInitialState, queueOrder, runDays, type GameState } from '../src/sim';
import type { WorldData } from '../src/data/world';
import { declareWarnHtml, diploActions, diploCardHtml, diplomacyColours, DIPLO_COLOURS, relationColour, relationRows, signed } from '../src/ui/diplomacy';
import { DEALS, peaceOptions } from '../src/ui/military';
import { realWarScenario } from './helpers/realWorld';

const P = 'IDN';
const fresh = (): GameState => createInitialState({ ...realWarScenario(), options: { diplomacy: true } }, 3, P);
// The screens only need country names and bloc names from the world data.
const world = (s: GameState) =>
  ({
    countryById: new Map(Object.keys(s.countries).map((c) => [c, { id: c, name: s.countries[c].econ?.name ?? c }])),
    blocById: new Map(),
  }) as unknown as WorldData;

describe('diplomacy screens', () => {
  const s = fresh();
  const w = world(s);
  it('lists every other country, sorted and filtered', () => {
    const all = relationRows(s, w, P, 'high', 'all', '');
    expect(all.length).toBeGreaterThan(150);
    expect(all.some((r) => r.id === P)).toBe(false);
    for (let i = 1; i < all.length; i++) expect(all[i - 1].rel).toBeGreaterThanOrEqual(all[i].rel);
    const low = relationRows(s, w, P, 'low', 'all', '');
    expect(low[0].rel).toBeLessThanOrEqual(low[low.length - 1].rel);
    expect(relationRows(s, w, P, 'name', 'all', 'austral').map((r) => r.id)).toContain('AUS');
    const near = relationRows(s, w, P, 'high', 'neighbours', '').map((r) => r.id);
    expect(near).toContain('MYS');
    expect(near).not.toContain('BRA');
  });

  it('actions explain why they are disabled', () => {
    const aus = diploActions(s, w, P, 'AUS');
    const improve = aus.find((a) => a.id === 'improve')!;
    expect(improve.disabled).toBeNull();
    const trade = aus.find((a) => a.id === 'propose_trade_deal')!;
    expect(trade.likely).toBeTypeOf('boolean');
    expect(trade.tip).toMatch(/Their score/);
    // Sanctioning an ally is not possible (USA–Japan defence treaty).
    const us = diploActions(s, w, 'USA', 'JPN').find((a) => a.id === 'sanction')!;
    expect(us.disabled).toMatch(/ally/);
    // Already at war: no proposals, no new declaration.
    const ru = diploActions(s, w, 'RUS', 'UKR');
    expect(ru.find((a) => a.id === 'declare')!.disabled).toMatch(/Already at war/);
    expect(ru.find((a) => a.id === 'propose_trade_deal')!.disabled).toMatch(/at war/);
    const html = diploCardHtml(s, w, P, 'AUS', 'claim');
    expect(html).toContain('data-dact="improve"');
    expect(html).not.toMatch(/NaN|undefined/);
  });

  it('the proposal preview matches the answer that comes back', () => {
    const g = fresh();
    const gw = world(g);
    const want = diploActions(g, gw, P, 'SGP').find((a) => a.id === 'propose_trade_deal')!.likely;
    queueOrder(g, { kind: 'propose', country: P, target: 'SGP', proposal: 'trade_deal' });
    runDays(g, 1);
    const ans = g.diplomacy!.answers.at(-1)!;
    expect(ans.accepted).toBe(want);
    expect(diploCardHtml(g, gw, P, 'SGP', 'claim')).toContain('dp-ans');
  });

  it('diplomacy map colours: you, sanctions stripes, war', () => {
    const g = fresh();
    queueOrder(g, { kind: 'impose_sanctions', country: P, target: 'PRK' });
    runDays(g, 1);
    const { fill, stripes } = diplomacyColours(g, P);
    expect(fill.length).toBe(g.provinces.length);
    const own = g.countries[P].econ!.provinces[0];
    expect(fill[own]).toBe(DIPLO_COLOURS.you);
    expect(stripes[g.countries.PRK.econ!.provinces[0]]).toBe(DIPLO_COLOURS.sanctions);
    const ua = diplomacyColours(g, 'UKR');
    expect(ua.fill[g.countries.RUS.econ!.provinces[0]]).toBe(DIPLO_COLOURS.war);
    expect(relationColour(100)).not.toBe(relationColour(-100));
    expect(signed(-0.2)).toBe('0');
    expect(signed(-7)).toBe('−7');
  });

  it('war without justification shows its costs; ceasefire is a peace option', () => {
    const html = declareWarnHtml(s, w, P, 'PNG');
    expect(html).toMatch(/Approval −20/);
    expect(html).toMatch(/Stability −10/);
    expect(DEALS.map((d) => d.id)).toContain('ceasefire');
    const war = s.wars.find((x) => x.mil && !x.mil.ended && x.mil.sideB.includes('UKR'))!;
    const opts = peaceOptions(s, war.id, 'UKR', w);
    expect(opts.find((o) => o.id === 'ceasefire')!.what).toMatch(/stops on today's lines/);
  });
});
