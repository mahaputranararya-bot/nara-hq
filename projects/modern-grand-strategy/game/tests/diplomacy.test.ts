// Stage 5 diplomacy + AI nations (design §3.5, §3.8).
import { describe, expect, it } from 'vitest';
import { createInitialState, diplomacy, military, queueOrder, runDays, tick, type GameState } from '../src/sim';
import { formAlliance } from '../src/sim/diplomacy/proposals';
import { makeSave, saveFromJson, saveToJson } from '../src/ui/save';
import { realWarScenario } from './helpers/realWorld';

const fresh = (seed = 1, player: string | null = null) => createInitialState({ ...realWarScenario(), options: { diplomacy: true } }, seed, player);
const provIdx = (s: GameState, owner: string, name: string) => s.provinces.findIndex((p) => p.owner === owner && p.econ?.name === name);
const toNextMonth = (s: GameState) => {
  while (!tick(s).newMonth);
};

function badNumbers(x: unknown, path = 'state', out: string[] = []): string[] {
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) out.push(path);
  } else if (Array.isArray(x)) x.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) badNumbers(v, `${path}.${k}`, out);
  return out;
}

describe('relations and start data', () => {
  const s = fresh();
  it('relations come from blocs, rivalries, government, sanctions and wars, and the parts add up', () => {
    expect(diplomacy.relation(s, 'DEU', 'FRA')).toBeGreaterThanOrEqual(50); // NATO + both democracies
    expect(diplomacy.relation(s, 'RUS', 'UKR')).toBeLessThanOrEqual(-50); // at war
    expect(diplomacy.relation(s, 'USA', 'IRN')).toBeLessThan(-40); // rivalry + sanctions
    expect(diplomacy.relation(s, 'IND', 'PAK')).toBeLessThan(0); // rivalry (softened by the shared SCO bloc)
    expect(diplomacy.relation(s, 'USA', 'JPN')).toBeGreaterThanOrEqual(60); // defence pact
    for (const [a, b] of [
      ['RUS', 'DEU'],
      ['USA', 'CUB'],
      ['IDN', 'MYS'],
    ]) {
      const terms = diplomacy.relationTerms(s, a, b);
      expect(terms.reduce((x, t) => x + t.value, 0)).toBeCloseTo(diplomacy.relation(s, a, b), 6);
    }
    // Electoral autocracies are not counted as democracies for relations.
    expect(diplomacy.relationTerms(s, 'RUS', 'DEU').find((t) => t.key === 'government')!.value).toBeLessThan(0);
  });
  it('sanctions in force on 1 Jan 2025 exist and the start is neutral for growth', () => {
    expect(diplomacy.sanction(s, 'USA', 'RUS')).toBeDefined();
    expect(diplomacy.sanction(s, 'DEU', 'RUS')).toBeDefined(); // EU members
    expect(diplomacy.sanction(s, 'USA', 'CUB')).toBeDefined();
    for (const c of Object.values(s.countries)) if (c.econ?.diplo) expect(Math.abs(c.econ.diplo.growth)).toBeLessThan(1e-9);
  });
  it('deterrence: nuclear states, nuclear-armed allies and great-power partners protect a target', () => {
    expect(diplomacy.warCheck(s, 'CUB', 'USA').ok).toBe(false);
    expect(diplomacy.warCheck(s, 'RUS', 'EST').why).toMatch(/nuclear-armed ally/);
    expect(diplomacy.warCheck(s, 'CHN', 'TWN').why).toMatch(/United States/);
  });
});

describe('proposals with a why', () => {
  it('AI accepts a clearly good proposal and refuses clearly bad ones, with terms that add up', () => {
    const s = fresh(1, 'DEU');
    queueOrder(s, { kind: 'propose', country: 'DEU', target: 'FRA', proposal: 'trade_deal' });
    runDays(s, 1);
    const good = s.diplomacy!.answers.at(-1)!;
    expect(good.accepted).toBe(true);
    expect(good.terms.reduce((x, t) => x + t.value, 0)).toBeCloseTo(good.score, 9);
    expect(diplomacy.tradeDeal(s, 'DEU', 'FRA')).toBeDefined();

    const k = fresh(1, 'PRK');
    queueOrder(k, { kind: 'propose', country: 'PRK', target: 'KOR', proposal: 'trade_deal' });
    runDays(k, 1);
    const bad = k.diplomacy!.answers.at(-1)!;
    expect(bad.accepted).toBe(false);
    expect(bad.terms.some((t) => t.key === 'sanctions' && t.value <= -100)).toBe(true);

    const u = fresh(1, 'UKR');
    queueOrder(u, { kind: 'propose', country: 'UKR', target: 'POL', proposal: 'alliance' });
    runDays(u, 1);
    const bad2 = u.diplomacy!.answers.at(-1)!;
    expect(bad2.accepted).toBe(false);
    expect(bad2.terms.some((t) => t.key === 'their_wars')).toBe(true);
    expect(military.militaryAllies(u, 'UKR')).not.toContain('POL');
  });

  it('improving relations raises them month by month, limited by diplomat slots', () => {
    const s = fresh(2, 'IDN');
    const before = diplomacy.relation(s, 'IDN', 'AUS');
    queueOrder(s, { kind: 'improve_relations', country: 'IDN', target: 'AUS', on: true });
    runDays(s, 31 + 28 + 31 + 30);
    expect(diplomacy.relation(s, 'IDN', 'AUS')).toBeGreaterThan(before + 4);
    const slots = diplomacy.effortSlots(s, 'IDN');
    for (const t of ['MYS', 'SGP', 'THA', 'VNM', 'PHL', 'JPN', 'IND']) queueOrder(s, { kind: 'improve_relations', country: 'IDN', target: t, on: true });
    runDays(s, 1);
    expect(s.diplomacy!.efforts.filter((e) => e.country === 'IDN').length).toBe(slots);
    expect(s.events.some((e) => e.kind === 'order_rejected' && /diplomats are busy/.test(e.text))).toBe(true);
  });
});

describe('alliances, sanctions and war', () => {
  it('a new defence pact brings the ally into a defensive war (AI joins, the player is called)', () => {
    const s = fresh(1, 'PRY');
    s.military!.relMod['ARG|PRY'] = 60; // very good relations (test shortcut)
    queueOrder(s, { kind: 'propose', country: 'PRY', target: 'ARG', proposal: 'alliance' });
    runDays(s, 1);
    expect(s.diplomacy!.answers.at(-1)!.accepted).toBe(true);
    expect(military.militaryAllies(s, 'PRY')).toContain('ARG');
    queueOrder(s, { kind: 'declare_war', country: 'BOL', target: 'PRY' });
    runDays(s, 1);
    const war = s.wars.find((w) => w.mil && w.mil.sideA[0] === 'BOL')!;
    expect(war.mil!.sideB).toContain('ARG');

    // The player as the ally gets a call to arms.
    const p = fresh(1, 'ARG');
    formAlliance(p, 'ARG', 'PRY', false);
    queueOrder(p, { kind: 'declare_war', country: 'BOL', target: 'PRY' });
    runDays(p, 1);
    expect(p.military!.offers.some((o) => o.kind === 'call_to_arms' && o.to === 'ARG' && o.from === 'PRY')).toBe(true);
  });

  it('sanctions by big economies cut the target’s growth and tariff revenue; the sanctioner pays a little', () => {
    const base = fresh(4);
    const hit = fresh(4);
    for (const by of ['USA', 'CHN', 'JPN', 'DEU', 'IND']) queueOrder(hit, { kind: 'impose_sanctions', country: by, target: 'IDN' });
    runDays(base, 365);
    runDays(hit, 365);
    const e = hit.countries.IDN.econ!;
    expect(e.diplo!.growth).toBeLessThan(-1.5);
    expect(e.growth.terms.find((t) => t.key === 'diplo')!.value).toBeLessThan(-1.5);
    expect(e.gdp).toBeLessThan(base.countries.IDN.econ!.gdp * 0.99);
    expect(e.diplo!.tariffFactor).toBeLessThan(0.9);
    const cost = hit.countries.DEU.econ!.diplo!.growth - base.countries.DEU.econ!.diplo!.growth;
    expect(cost).toBeLessThan(0);
    expect(cost).toBeGreaterThan(-0.2);
  }, 60000);

  it('justifying costs relations with the target; a weary war ends in a ceasefire on the current lines', () => {
    const s = fresh(1, 'BOL');
    const before = diplomacy.relation(s, 'BOL', 'PRY');
    queueOrder(s, { kind: 'justify_war', country: 'BOL', target: 'PRY', reason: 'claim' });
    runDays(s, 1);
    expect(diplomacy.relation(s, 'BOL', 'PRY')).toBe(before - 10);

    const w = fresh(1);
    const d = w.diplomacy!;
    d.countries.RUS.weariness['russia-ukraine'] = 999;
    d.countries.UKR.weariness['russia-ukraine'] = 999;
    toNextMonth(w);
    const war = w.wars.find((x) => x.id === 'russia-ukraine')!;
    expect(war.mil!.ended?.deal).toBe('ceasefire');
    const crimea = provIdx(w, 'UKR', 'Crimea');
    expect(w.provinces[crimea].owner).toBe('UKR');
    expect(w.provinces[crimea].controller).toBe('RUS');
    expect(w.countries.UKR.econ!.wars.some((x) => x.id === 'russia-ukraine')).toBe(false);
  });

  it('AI raises defence spending while at war', () => {
    const s = fresh(5);
    const l0 = s.countries.CHL.econ!.lines.def_army.share0;
    queueOrder(s, { kind: 'declare_war', country: 'ARG', target: 'CHL' });
    runDays(s, 92); // to 2 April: the quarterly steering ran on 1 April
    const war = s.wars.find((w) => w.mil && w.mil.sideA[0] === 'ARG')!;
    expect(war.mil!.ended).toBeUndefined();
    expect(s.countries.CHL.econ!.lines.def_army.share).toBeGreaterThan(l0 * 1.05);
    expect(s.countries.ARG.econ!.lines.def_procurement.share).toBeGreaterThan(s.countries.ARG.econ!.lines.def_procurement.share0 * 1.05);
  });
});

describe('AI world, determinism and saves', () => {
  it('determinism: same seed and orders give the same state', () => {
    const run = () => {
      const s = fresh(9, 'IDN');
      queueOrder(s, { kind: 'improve_relations', country: 'IDN', target: 'AUS', on: true });
      queueOrder(s, { kind: 'impose_sanctions', country: 'IDN', target: 'ISR' });
      runDays(s, 730);
      return JSON.stringify(s);
    };
    expect(run()).toBe(run());
  }, 120000);

  it('save and load keep the diplomacy state and play on identically', () => {
    const s = fresh(3, 'IDN');
    queueOrder(s, { kind: 'propose', country: 'IDN', target: 'MYS', proposal: 'trade_deal' });
    queueOrder(s, { kind: 'improve_relations', country: 'IDN', target: 'AUS', on: true });
    runDays(s, 200);
    const loaded = saveFromJson(saveToJson(makeSave(s, '2026-12-06T00:00:00Z'))).state;
    expect(loaded.diplomacy).toEqual(s.diplomacy);
    runDays(s, 120);
    runDays(loaded, 120);
    expect(JSON.stringify(loaded)).toBe(JSON.stringify(s));
    // Older saves (war map, no diplomacy) get diplomacy switched on.
    const old = createInitialState(realWarScenario(), 3, 'IDN');
    expect(old.diplomacy).toBeUndefined();
    diplomacy.ensureDiplomacy(old);
    expect(old.diplomacy!.sanctions.length).toBeGreaterThan(100);
  }, 60000);

  it('AI-only world, 10 years: no NaN, few and sensible new wars, wars end', () => {
    const s = fresh(1);
    const errors: string[] = [];
    for (let d = 0; d < 3653; d++) {
      const r = tick(s);
      if (!r.newMonth || r.date.month !== 1) continue;
      for (const [id, c] of Object.entries(s.countries)) {
        if (!c.pol || !c.econ) continue;
        for (const v of [c.pol.approval, c.pol.stability]) if (v < 0 || v > 100) errors.push(`${id} score ${v}`);
        if (Math.abs(c.econ.diplo?.growth ?? 0) > 4.5) errors.push(`${id} diplomacy growth ${c.econ.diplo?.growth}`);
      }
    }
    const d = s.diplomacy!;
    const nm = (c: string) => s.countries[c].econ!.name;
    const list = d.aiWars.map((w) => `${w.day}: ${nm(w.a)} -> ${nm(w.b)}`);
    console.log(`AI-declared wars in 10 years (seed 1): ${d.aiWars.length}${list.length ? '\n  ' + list.join('\n  ') : ''}`);
    expect(badNumbers(s)).toEqual([]);
    expect(errors).toEqual([]);
    expect(d.aiWars.length).toBeLessThanOrEqual(6);
    for (const w of d.aiWars) {
      const war = s.wars.find((x) => x.id === w.war)!;
      expect(war.mil!.justified).toBe(true);
      // Sensible: never a nuclear-armed target, never the attacker's ally.
      expect(military.NUCLEAR).not.toContain(w.b);
      expect(d.neighbours[w.a]).toContain(w.b);
      if (s.day - w.day > 730) expect(war.mil!.ended).toBeDefined();
    }
    // The starting wars end within 10 years (exhaustion or defeat).
    for (const id of ['russia-ukraine', 'israel-hamas']) expect(s.wars.find((w) => w.id === id)!.mil!.ended).toBeDefined();
    expect(d.tradeDeals.length).toBeGreaterThan(5);
    // Kyiv was never taken.
    expect(s.provinces[s.military!.map.capitals.UKR].controller).toBe('UKR');
  }, 180000);
});
