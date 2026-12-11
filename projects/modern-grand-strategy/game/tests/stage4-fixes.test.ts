// Stage 4 playtest fixes (test-report-stage4.md): sea links, player auto-defend, balance, starting fronts.
import { nameInList } from '../src/sim/provinceNames';
import { findProv } from './helpers/names';
import { describe, expect, it } from 'vitest';
import { createInitialState, queueOrder, runDays, type GameState } from '../src/sim';
import { findPath } from '../src/sim/military/map';
import { realWarScenario } from './helpers/realWorld';

const fresh = (seed = 1, player: string | null = null) => createInitialState(realWarScenario(), seed, player);
const provIdx = (s: GameState, owner: string, name: string) => findProv(s, owner, name);
const seaLinked = (s: GameState, a: string, b: string) =>
  s.military!.map.nb.some((list, p) => s.provinces[p].owner === a && list.some(([q, , sea]) => sea === 1 && s.provinces[q].owner === b));

describe('sea links', () => {
  const s = fresh();
  it('key straits and short crossings exist', () => {
    for (const [a, b] of [
      ['USA', 'CUB'],
      ['IDN', 'MYS'],
      ['GBR', 'FRA'],
      ['JPN', 'KOR'],
      ['TWN', 'CHN'],
      ['ESP', 'MAR'],
    ])
      expect(seaLinked(s, a, b), `${a}-${b}`).toBe(true);
    const florida = provIdx(s, 'USA', 'Florida (Miami)'); // 4c: the Tampa part is now slightly more populous
    expect(s.military!.map.nb[florida].some(([q, , sea]) => sea === 1 && s.provinces[q].owner === 'CUB')).toBe(true);
  });
  it('every country has a link to some other country (except two remote Pacific islands)', () => {
    const map = s.military!.map;
    const linked = new Set<string>();
    map.nb.forEach((list, p) => {
      for (const [q] of list) if (s.provinces[q].owner !== s.provinces[p].owner) linked.add(s.provinces[p].owner);
    });
    const lonely = Object.keys(s.countries).filter((c) => (s.countries[c].econ?.provinces.length ?? 0) > 0 && !linked.has(c));
    expect(lonely.sort()).toEqual(['MHL', 'NRU']);
  });
  it('the USA can reach Cuba once at war', () => {
    const g = fresh(1, 'USA');
    queueOrder(g, { kind: 'declare_war', country: 'USA', target: 'CUB' });
    runDays(g, 1);
    const florida = provIdx(g, 'USA', 'Florida');
    const havana = provIdx(g, 'CUB', 'Havana');
    expect(findPath(g, 'USA', florida, havana)).not.toBeNull();
    expect(findPath(g, 'USA', g.military!.map.capitals.USA, havana)).not.toBeNull();
  });
});

describe('player auto-defend and balance', () => {
  const JAVA = ['Banten', 'Jakarta', 'West Java', 'Central Java', 'Yogyakarta', 'East Java'];
  // The playtest: Indonesia (45 divisions) declares on Malaysia (~9), sends 6 to Sarawak and 6 to Johor, runs a year.
  const run = (autoDefend: boolean) => {
    const s = fresh(1, 'IDN');
    if (!autoDefend) queueOrder(s, { kind: 'set_auto_defend', country: 'IDN', on: false });
    queueOrder(s, { kind: 'justify_war', country: 'IDN', target: 'MYS', reason: 'claim' });
    runDays(s, 92);
    queueOrder(s, { kind: 'declare_war', country: 'IDN', target: 'MYS' });
    runDays(s, 2);
    const cap = s.military!.map.capitals.IDN;
    const atCap = s.military!.divisions.filter((d) => d.country === 'IDN' && d.prov === cap);
    const targets = [provIdx(s, 'MYS', 'Sarawak'), provIdx(s, 'MYS', 'Johor')];
    for (let k = 0; k < 12 && k < atCap.length; k++) queueOrder(s, { kind: 'move_division', country: 'IDN', division: atCap[k].id, province: targets[k < 6 ? 0 : 1] });
    let javaLost = 0;
    let maxLost = 0;
    for (let mo = 0; mo < 12; mo++) {
      runDays(s, 30);
      javaLost += s.provinces.filter((p) => p.owner === 'IDN' && nameInList(p.econ?.name ?? '', JAVA) && p.controller !== 'IDN').length;
      maxLost = Math.max(maxLost, s.provinces.filter((p) => p.owner === 'IDN' && p.controller !== 'IDN').length);
    }
    return { s, javaLost, maxLost };
  };
  it('auto-defend is on by default and can be switched off by order', () => {
    const s = fresh(1, 'IDN');
    expect(s.military!.countries.IDN.autoDefend).toBeUndefined();
    queueOrder(s, { kind: 'set_auto_defend', country: 'IDN', on: false });
    runDays(s, 1);
    expect(s.military!.countries.IDN.autoDefend).toBe(false);
  });
  it('Indonesia with auto-defend never loses a Java province to a much smaller Malaysia in a year', () => {
    const { s, javaLost, maxLost } = run(true);
    expect(javaLost).toBe(0);
    expect(maxLost).toBeLessThanOrEqual(5);
    expect(s.provinces[s.military!.map.capitals.IDN].controller).toBe('IDN');
  }, 60000);
});

describe('starting fronts', () => {
  it('no Ukrainian division starts inside Russian-held Crimea', () => {
    const s = fresh();
    const crimea = provIdx(s, 'UKR', 'Crimea');
    expect(s.provinces[crimea].controller).toBe('RUS');
    expect(s.military!.divisions.some((d) => d.country === 'UKR' && d.prov === crimea)).toBe(false);
  });
  it('the Ukraine front stays alive in the second year without collapsing', () => {
    const s = fresh(1);
    runDays(s, 365);
    const b1 = s.military!.stats.battles;
    runDays(s, 365);
    expect(s.military!.stats.battles - b1).toBeGreaterThan(5);
    const ukr = s.countries.UKR.econ!.provinces;
    expect(ukr.filter((p) => s.provinces[p].controller === 'UKR').length / ukr.length).toBeGreaterThan(0.6);
    expect(s.provinces[s.military!.map.capitals.UKR].controller).toBe('UKR');
  }, 60000);
});
