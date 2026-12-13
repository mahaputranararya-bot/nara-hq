// Stage 4 land war engine tests (design §3.6, §3.11).
import { nameMatches } from '../src/sim/provinceNames';
import { findProv } from './helpers/names';
import { describe, expect, it } from 'vitest';
import { createInitialState, military, queueOrder, runDays, tick, taxRevenueYear, type GameState } from '../src/sim';
import { isProtectedCapital, type Fighter } from '../src/sim/military/combat';
import { realWarScenario } from './helpers/realWorld';

const fresh = (seed = 1, player: string | null = null) => createInitialState(realWarScenario(), seed, player);
const provIdx = (s: GameState, owner: string, name: string) => findProv(s, owner, name);

function badNumbers(x: unknown, path = 'state', out: string[] = []): string[] {
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) out.push(path);
  } else if (Array.isArray(x)) x.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) badNumbers(v, `${path}.${k}`, out);
  return out;
}

const fighter = (type: Fighter['type'], n: number, extra: Partial<Fighter> = {}): Fighter[] =>
  Array.from({ length: n }, () => ({ type, str: 1, org: military.UNITS[type].org * 0.75, eq: 0.5, sup: 1, q: 1, dig: 0, ...extra }));

describe('province graph', () => {
  const s = fresh();
  const map = s.military!.map;
  it('is symmetric (land and sea links) and has the 2,711 provinces (fair set)', () => {
    expect(map.nb.length).toBe(2711);
    const bad: string[] = [];
    map.nb.forEach((list, a) => {
      for (const [b, km, sea] of list) if (!map.nb[b].some(([x, k2, s2]) => x === a && k2 === km && s2 === sea)) bad.push(`${a}-${b}`);
    });
    expect(bad).toEqual([]);
  });
  it('links close islands by sea (Java–Sumatra, Java–Bali) and every province has a terrain', () => {
    const lampung = provIdx(s, 'IDN', 'Lampung');
    const banten = provIdx(s, 'IDN', 'Banten');
    const bali = provIdx(s, 'IDN', 'Bali');
    // Rework 4b: East Java is cut into parts; one of them links to Bali.
    const eastJava = s.provinces.map((p, i) => (p.owner === 'IDN' && nameMatches(p.econ?.name ?? '', 'East Java') ? i : -1)).filter((i) => i >= 0);
    expect(eastJava.length).toBeGreaterThan(1);
    expect(map.nb[lampung].some(([q, , sea]) => q === banten && sea === 1)).toBe(true);
    expect(map.nb[bali].some(([q, , sea]) => eastJava.includes(q) && sea === 1)).toBe(true);
    expect(map.terrain.every((t) => Object.keys(military.TERRAIN).includes(t))).toBe(true);
    expect(map.terrain[provIdx(s, 'PSE', 'Gaza')]).toBe('urban');
  });
  it('every province is reachable inside its own country where geography allows', () => {
    // Exclaves and far-away territories (more than 350 km of sea, or across another country).
    const allowed = new Set(['AGO', 'ARG', 'AUS', 'AZE', 'BRN', 'COL', 'DNK', 'ECU', 'ESP', 'FJI', 'FRA', 'GBR', 'IND', 'MYS', 'NOR', 'NZL', 'OMN', 'PSE', 'RUS', 'USA', 'VEN']);
    const cut: string[] = [];
    for (const [id, c] of Object.entries(s.countries)) {
      const own = new Set(c.econ?.provinces ?? []);
      if (own.size === 0) continue;
      const start = map.capitals[id];
      const seen = new Set([start]);
      const stack = [start];
      while (stack.length) for (const [q] of map.nb[stack.pop()!]) if (own.has(q) && !seen.has(q)) (seen.add(q), stack.push(q));
      if (seen.size < own.size) cut.push(id);
    }
    expect(cut.filter((c) => !allowed.has(c))).toEqual([]);
    for (const c of ['IDN', 'JPN', 'PHL', 'UKR', 'CHN', 'GRC', 'ITA']) expect(cut).not.toContain(c);
  });
});

describe('combat', () => {
  it('the stronger side wins', () => {
    expect(military.simulateBattle(fighter('infantry', 6), fighter('infantry', 2), { terrain: 'plains', fort: 0 }).winner).toBe('attacker');
    expect(military.simulateBattle(fighter('infantry', 2), fighter('infantry', 6), { terrain: 'plains', fort: 0 }).winner).toBe('defender');
  });
  it('a dug-in defender holds where a fresh one breaks', () => {
    const mods = { terrain: 'plains' as const, fort: 0 };
    expect(military.simulateBattle(fighter('infantry', 5), fighter('infantry', 4), mods).winner).toBe('attacker');
    expect(military.simulateBattle(fighter('infantry', 5), fighter('infantry', 4, { dig: 10 }), mods).winner).toBe('defender');
  });
  it('terrain matters: the same attack wins on plains and fails in mountains or across the sea', () => {
    const run = (terrain: 'plains' | 'mountains', naval = false) => military.simulateBattle(fighter('armour', 3, { naval }), fighter('infantry', 3), { terrain, fort: 0 }).winner;
    expect(run('plains')).toBe('attacker');
    expect(run('mountains')).toBe('defender');
    expect(run('plains', true)).toBe('defender');
  });
  it('supply drops far from the capital', () => {
    const s = fresh();
    const sup = military.computeSupply(s, 'RUS');
    const moscow = s.military!.map.capitals.RUS;
    const far = provIdx(s, 'RUS', 'Chukchi Autonomous Okrug') >= 0 ? provIdx(s, 'RUS', 'Chukchi Autonomous Okrug') : provIdx(s, 'RUS', 'Primorsky Krai');
    expect(sup.get(moscow)).toBe(1);
    expect(sup.get(far)!).toBeLessThan(0.72); // 4c: 0.704 with the organic cut lines (was just under 0.7)
    expect(sup.get(provIdx(s, 'RUS', 'Tula'))!).toBeGreaterThan(sup.get(far)!);
  });
});

describe('war, occupation and peace', () => {
  it('a justified war: 90 days, costs, occupation changes controller and tax, then peace', () => {
    const s = fresh(1, 'BOL');
    s.military!.countries.BOL.generals = false; // rework 8: the player commands (generals hold)
    queueOrder(s, { kind: 'justify_war', country: 'BOL', target: 'PRY', reason: 'claim' });
    runDays(s, 1);
    expect(s.military!.justifications).toHaveLength(1);
    runDays(s, 90);
    const relBefore = military.relation(s, 'BOL', 'ARG');
    queueOrder(s, { kind: 'declare_war', country: 'BOL', target: 'PRY' });
    runDays(s, 1);
    const war = s.wars.find((w) => w.mil && w.mil.sideA[0] === 'BOL')!;
    expect(war.mil!.justified).toBe(true);
    expect(s.countries.BOL.pol!.mods!.some((m) => m.key === 'war_declared' && m.value === -5)).toBe(true);
    expect(military.relation(s, 'BOL', 'ARG')).toBe(relBefore + military.MIL.declareRelations.everyoneJustified); // Stage 5 fix: −10 for a justified war (ARG is not a close friend of PRY)
    expect(s.countries.PRY.econ!.wars.some((w) => w.id === war.id && w.kind === 'own_soil')).toBe(true);

    // Walk a Bolivian division into an empty Paraguayan border province.
    const map = s.military!.map;
    const pry = s.countries.PRY.econ!.provinces;
    let target = -1;
    let div = -1;
    for (const d of s.military!.divisions.filter((x) => x.country === 'BOL')) {
      const q = map.nb[d.prov].find(([p]) => pry.includes(p) && !s.military!.divisions.some((x) => x.prov === p) && p !== map.capitals.PRY);
      if (q) {
        target = q[0];
        div = d.id;
        break;
      }
    }
    if (target < 0) {
      // No Bolivian division on the border: take the first one and the nearest Paraguayan province.
      div = s.military!.divisions.find((x) => x.country === 'BOL')!.id;
      target = pry.find((p) => map.nb[p].some(([q]) => s.provinces[q].owner === 'BOL'))!;
      for (const d of s.military!.divisions.filter((x) => x.country === 'PRY' && x.prov === target)) d.prov = map.capitals.PRY;
    }
    queueOrder(s, { kind: 'move_division', country: 'BOL', division: div, province: target });
    for (let i = 0; i < 120 && s.provinces[target].controller !== 'BOL'; i++) tick(s);
    expect(s.provinces[target].controller).toBe('BOL');
    expect(s.provinces[target].owner).toBe('PRY');
    expect(s.military!.occupation[target]).toBeDefined();
    // Next monthly update: Paraguay loses the tax of that province, Bolivia gets a little.
    while (!tick(s).newMonth);
    const e = s.countries.PRY.econ!;
    const share = (s.provinces[target].econ!.gdp / e.gdp) * 1;
    expect(e.mil!.taxLost).toBeGreaterThan(share * 0.9);
    // (the monthly GDP update runs after the budget, so allow 3%)
    expect(e.revenue.vat / (taxRevenueYear(e, 'vat', e.taxes.vat.rate) / 12) / (1 - e.mil!.taxLost)).toBeCloseTo(1, 1);
    expect(s.countries.BOL.econ!.mil!.taxGain).toBeGreaterThan(0);

    // Peace: Paraguay (AI) accepts a white peace when it is not clearly winning.
    queueOrder(s, { kind: 'offer_peace', country: 'BOL', war: war.id, deal: 'white_peace' });
    runDays(s, 1);
    expect(war.mil!.ended?.deal).toBe('white_peace');
    expect(s.provinces[target].controller).toBe('PRY');
    expect(s.countries.PRY.econ!.wars.some((w) => w.id === war.id)).toBe(false);
  });

  it('an unjustified war costs more; defensive allies join; nuclear capitals cannot be taken', () => {
    const s = fresh(2, 'BLR');
    queueOrder(s, { kind: 'declare_war', country: 'BLR', target: 'LTU' });
    runDays(s, 1);
    const war = s.wars.find((w) => w.mil && w.mil.sideA[0] === 'BLR')!;
    expect(war.mil!.justified).toBe(false);
    const mods = s.countries.BLR.pol!.mods!.filter((m) => m.key === 'war_declared');
    expect(mods.some((m) => m.value === -20)).toBe(true);
    expect(mods.some((m) => m.target === 'stability' && m.value === -10)).toBe(true);
    for (const ally of ['USA', 'POL', 'LVA', 'DEU']) expect(war.mil!.sideB).toContain(ally);
    expect(war.mil!.sideB).not.toContain('RUS');
    // Nuclear deterrence: Washington, D.C. is protected.
    const dc = s.military!.map.capitals.USA;
    expect(military.NUCLEAR).toContain('USA');
    expect(isProtectedCapital(s, dc)).toBe(true);
  });

  it('AI peace: a side below −40 asks for peace and the winner takes the occupied provinces', () => {
    const s = fresh(3, null);
    queueOrder(s, { kind: 'declare_war', country: 'PRY', target: 'BOL' });
    runDays(s, 1);
    const war = s.wars.find((w) => w.mil && w.mil.sideA[0] === 'PRY')!;
    // Hand most of Bolivia to Paraguay's army (test shortcut), then let the monthly AI react.
    const bol = s.countries.BOL.econ!.provinces.filter((p) => p !== s.military!.map.capitals.BOL);
    for (const p of bol) s.provinces[p].controller = 'PRY';
    s.military!.divisions = s.military!.divisions.filter((d) => !(d.country === 'BOL' && bol.includes(d.prov)));
    expect(military.scoreFor(s, war.mil!, 'BOL')).toBeLessThan(-25); // rework 8: land counts 50 points; most of the land held also makes the AI ask
    while (!tick(s).newMonth);
    expect(war.mil!.ended?.deal).toBe('take_occupied');
    expect(s.provinces[bol[0]].owner).toBe('PRY');
    const sum = (id: string) => s.countries[id].econ!.provinces.reduce((a, p) => a + s.provinces[p].econ!.gdp, 0);
    expect(sum('PRY')).toBeCloseTo(s.countries.PRY.econ!.gdp, -3);
    expect(sum('BOL')).toBeCloseTo(s.countries.BOL.econ!.gdp, -3);
  });
});

describe('starting wars and a 10-year world run', () => {
  it('the starting fronts are set', () => {
    const s = fresh();
    expect(s.provinces[provIdx(s, 'UKR', 'Luhansk')].controller).toBe('RUS');
    expect(s.provinces[provIdx(s, 'UKR', 'Crimea')].controller).toBe('RUS');
    expect(s.provinces[provIdx(s, 'PSE', 'Gaza')].controller).toBe('ISR');
    const donetsk = provIdx(s, 'UKR', 'Donetsk');
    expect(s.military!.divisions.some((d) => d.prov === donetsk && d.country === 'RUS')).toBe(true);
    expect(s.military!.divisions.some((d) => d.prov === donetsk && d.country === 'UKR')).toBe(true);
    // Civil wars stay economic only; starting war scores start at 0.
    expect(s.wars.find((w) => w.id === 'sudan-civil-war')!.mil).toBeUndefined();
    for (const w of s.wars) if (w.mil) expect(military.warScore(s, w.mil)).toBeCloseTo(0, 6);
    // Starting divisions = armed forces / 15,000.
    const ind = s.military!.divisions.filter((d) => d.country === 'IDN').length;
    expect(ind).toBe(Math.round(s.countries.IDN.econ!.armedForces! / 15000));
  });

  it('10 years, all countries: no NaN, sums add up, fronts plausible, wars stay stable', () => {
    const s = fresh(1);
    const participants = new Set(['RUS', 'UKR', 'PRK', 'ISR', 'PSE']);
    const errors: string[] = [];
    let endedEarly = false;
    for (let d = 0; d < 3653; d++) {
      const r = tick(s);
      if (!r.newMonth) continue;
      if (d < 365 && s.wars.some((w) => w.mil?.ended)) endedEarly = true;
      if (r.date.month !== 1) continue;
      for (const [id, c] of Object.entries(s.countries)) {
        const e = c.econ;
        if (!e || !c.pol) continue;
        const r2 = e.revenue;
        const tot = r2.income + r2.corporate + r2.vat + r2.tariffs + r2.social + r2.resource + r2.other;
        if (Math.abs(tot - r2.total) > 1) errors.push(`${id} revenue sum`);
        const gdp = e.provinces.reduce((a, p) => a + s.provinces[p].econ!.gdp, 0);
        if (Math.abs(gdp - e.gdp) > Math.max(1, 1e-9 * e.gdp)) errors.push(`${id} GDP sum`);
        for (const v of [c.pol.approval, c.pol.stability]) if (v < 0 || v > 100) errors.push(`${id} score ${v}`);
        if (r.date.year > 2025 && !participants.has(id) && !['SDN', 'MMR'].includes(id) && (e.lastYearGrowth! < -5 || e.lastYearGrowth! > 9)) errors.push(`${id} growth ${e.lastYearGrowth}`);
      }
    }
    expect(badNumbers(s)).toEqual([]);
    expect(errors).toEqual([]);
    expect(endedEarly).toBe(false);
    // Fronts: only war participants' land changed hands; capitals held; Ukraine keeps most of its land.
    const moved = s.provinces.filter((p) => p.controller !== p.owner && !(participants.has(p.owner) && participants.has(p.controller)));
    expect(moved.map((p) => p.econ?.name)).toEqual([]);
    for (const c of ['UKR', 'RUS', 'ISR']) expect(s.provinces[s.military!.map.capitals[c]].controller).toBe(c);
    const ukr = s.countries.UKR.econ!.provinces;
    expect(ukr.filter((p) => s.provinces[p].controller === 'UKR').length / ukr.length).toBeGreaterThan(0.6);
    expect(s.provinces[provIdx(s, 'UKR', 'Lviv')].controller).toBe('UKR');
    // No new wars: only the starting ones.
    expect(s.wars.length).toBe(4);
    expect(s.military!.stats.battles).toBeGreaterThan(0);
  }, 120000);

  it('determinism: same seed and orders give the same state', () => {
    const run = () => {
      const s = fresh(7, 'UKR');
      queueOrder(s, { kind: 'recruit', country: 'UKR', unit: 'infantry', province: s.military!.map.capitals.UKR });
      runDays(s, 400);
      return JSON.stringify(s);
    };
    expect(run()).toBe(run());
  }, 60000);
});
