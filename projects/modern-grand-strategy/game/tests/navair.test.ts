// Stage 6 step 2: navy and air force — sea zones, starting fleets and air wings, naval supremacy, landings that
import { findProv } from './helpers/names';
// need it, the air superiority bonus, blockades, orders, the AI, a 10-year AI-only world, determinism and save/load.
import { describe, expect, it } from 'vitest';
import { createInitialState, navair, queueOrder, runDays, tick, type GameState } from '../src/sim';
import { computeSupply, findPath } from '../src/sim/military/map';
import { declareWar } from '../src/sim/military/war';
import { makeSave, saveFromJson, saveToJson } from '../src/ui/save';
import { realWarScenario } from './helpers/realWorld';

function badNumbers(x: unknown, path = 'state', out: string[] = []): string[] {
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) out.push(path);
  } else if (Array.isArray(x)) x.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) badNumbers(v, `${path}.${k}`, out);
  return out;
}

const fresh = (seed = 1, player: string | null = null, opts: Record<string, boolean> = {}) =>
  createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, ...opts } }, seed, player);
const provIdx = (s: GameState, owner: string, name: string) => findProv(s, owner, name);
const zoneId = (s: GameState, id: string) => s.navair!.zones.findIndex((z) => z.id === id);
const points = (s: GameState, c: string, kind: 'fleets' | 'wings') => s.navair![kind].filter((x) => x.country === c).reduce((a, x) => a + x.str, 0);

/** Moves all of a country's fleets to a zone at once (test helper; the game sails them there). */
function place(s: GameState, c: string, zone: number, port = false) {
  for (const f of s.navair!.fleets) if (f.country === c) Object.assign(f, { zone, to: zone, days: 0, port, home: f.home });
  navair.refreshPower(s);
}

describe('sea zones and starting forces', () => {
  it('zones come from the sea links and coasts; key straits sit in the right sea', () => {
    const s = fresh();
    const nav = s.navair!;
    // Rework 7a: real sea areas (target 150-250).
    expect(nav.zones.length).toBeGreaterThanOrEqual(150);
    expect(nav.zones.length).toBeLessThanOrEqual(250);
    expect(Object.keys(nav.linkZone).length).toBe(realWarScenario().military!.sea.length);
    const z = (owner: string, name: string) => nav.zones[nav.provZone[provIdx(s, owner, name)]]?.id;
    expect(z('IDN', 'Jakarta')).toBe('java_sea');
    expect(z('USA', 'Florida (Miami)')).toBe('gulf_of_mexico');
    expect(z('CUB', 'Havana')).toBe('straits_of_florida');
    expect(z('UKR', 'Odessa')).toBe('black_sea');
    expect(z('GBR', 'South East')).toBe('english_channel');
    expect(nav.zones[navair.seaZoneOf(s, provIdx(s, 'USA', 'Florida (Miami)'), provIdx(s, 'CUB', 'Havana'))].id).toBe('gulf_of_mexico');
    expect(nav.zones.find((x) => x.id === 'caspian_sea')!.closed).toBe(true);
  });

  it('fleets and wings from the Navy and Air force lines (US$1 billion a year = 1 point); landlocked countries have no navy', () => {
    const s = fresh();
    const nav = s.navair!;
    expect(points(s, 'USA', 'fleets')).toBeGreaterThan(100);
    expect(points(s, 'CHN', 'fleets')).toBeGreaterThan(30);
    expect(points(s, 'USA', 'fleets')).toBeGreaterThan(points(s, 'CHN', 'fleets'));
    expect(nav.fleets.filter((f) => f.country === 'IDN').length).toBe(2);
    expect(points(s, 'IDN', 'wings')).toBeGreaterThan(1);
    expect(nav.fleets.some((f) => f.country === 'MNG' || f.country === 'CHE' || f.country === 'AUT')).toBe(false);
    // US forward fleets (7th Japan/Philippine Sea, 5th Persian Gulf, 6th Mediterranean).
    const usZones = nav.fleets.filter((f) => f.country === 'USA').map((f) => nav.zones[f.zone].id);
    expect(usZones).toEqual(expect.arrayContaining(['philippine_sea_off_japan', 'persian_gulf', 'ionian_sea']));
    // War budgets are capped (Ukraine spends 34% of GDP on defence but has a small navy).
    expect(points(s, 'UKR', 'fleets')).toBeLessThan(2);
    // The start is neutral: funding 1, no blockade growth effect.
    for (const c of ['USA', 'IDN', 'UKR']) {
      const cn = nav.countries[c];
      expect(cn.blockade).toBe(cn.blockade0);
    }
    expect(badNumbers(nav)).toEqual([]);
  });

  it('navy and air are off unless the option is set (older test worlds unchanged)', () => {
    const s = createInitialState(realWarScenario(), 1, null);
    expect(s.navair).toBeUndefined();
  });
});

describe('naval supremacy and landings', () => {
  it('supremacy: our share of the naval power in a zone, with allies and against enemies only', () => {
    const s = fresh(1, 'IDN');
    queueOrder(s, { kind: 'declare_war', country: 'IDN', target: 'MYS' });
    runDays(s, 1);
    const mal = zoneId(s, 'malacca');
    place(s, 'IDN', mal);
    place(s, 'MYS', mal);
    const st = navair.zoneStatus(s, 'IDN', mal);
    expect(st.F).toBeGreaterThan(st.E);
    expect(st.E).toBeGreaterThan(0);
    expect(st.share).toBeCloseTo(st.F / (st.F + st.E), 6);
    expect(st.status).toBe(st.share >= 0.6 ? 'ours' : 'contested');
    // Malaysia sees the mirror image.
    expect(navair.zoneStatus(s, 'MYS', mal).share).toBeCloseTo(1 - st.share, 6);
    // A country not at war has no enemy there: "free" (or "none" without own ships).
    expect(['free', 'none']).toContain(navair.zoneStatus(s, 'SGP', mal).status);
    // A fleet in port does not count.
    place(s, 'IDN', mal, true);
    expect(navair.zoneStatus(s, 'IDN', mal).status).toBe('enemy');
  });

  it('a landing is blocked without supremacy (enemy supremacy on the route) and allowed with it', () => {
    const s = fresh(1, 'USA');
    queueOrder(s, { kind: 'declare_war', country: 'USA', target: 'CUB' });
    runDays(s, 1);
    const florida = provIdx(s, 'USA', 'Florida (Miami)');
    const havana = provIdx(s, 'CUB', 'Havana');
    const gulf = navair.seaZoneOf(s, florida, havana);
    // US fleets far away (Pacific), Cuba's fleet at sea in the Gulf: Cuban supremacy, no route.
    place(s, 'USA', zoneId(s, 'north_pacific_off_japan'));
    place(s, 'CUB', gulf);
    expect(navair.zoneStatus(s, 'USA', gulf).status).toBe('enemy');
    expect(navair.seaBlocked(s, 'USA', florida, havana)).toBe(true);
    expect(findPath(s, 'USA', florida, havana)).toBeNull();
    // A division already on the way stops at the coast and the attempt is logged.
    const d = s.military!.divisions.find((x) => x.country === 'USA')!;
    Object.assign(d, { prov: florida, path: [havana], prog: 0 });
    const before = s.navair!.stats.landingsBlocked;
    s.navair!.fleets.filter((f) => f.country === 'USA').forEach((f) => (f.days = 0));
    // Keep the fleets where they are for this day (no AI sailing): the player is the USA, Cuba stays at sea.
    s.navair!.fleets.filter((f) => f.country === 'CUB').forEach((f) => (f.port = false));
    tick(s);
    if (navair.seaBlocked(s, 'USA', florida, havana)) {
      expect(d.path).toEqual([]);
      expect(s.navair!.stats.landingsBlocked).toBeGreaterThan(before);
      expect(s.navair!.log.some((e) => e.kind === 'landing_blocked' && e.loser === 'USA')).toBe(true);
    }
    // US fleets in the Gulf: supremacy, the route opens and the landing gets naval support.
    place(s, 'USA', gulf);
    expect(navair.zoneStatus(s, 'USA', gulf).status).toBe('ours');
    expect(navair.seaBlocked(s, 'USA', florida, havana)).toBe(false);
    expect(findPath(s, 'USA', florida, havana)).toEqual([havana]);
    expect(navair.landingSupport(s, 'USA', florida, havana)).toBeGreaterThan(0);
  });

  it('supply does not cross a sea the enemy controls', () => {
    const s = fresh(1, 'USA');
    queueOrder(s, { kind: 'declare_war', country: 'USA', target: 'CUB' });
    runDays(s, 1);
    const florida = provIdx(s, 'USA', 'Florida (Miami)');
    const havana = provIdx(s, 'CUB', 'Havana');
    const gulf = navair.seaZoneOf(s, florida, havana);
    place(s, 'USA', zoneId(s, 'north_pacific_off_japan'));
    place(s, 'CUB', gulf);
    // Cuba's supply cannot reach Florida's coast across the Gulf; with the US fleet there, the US supply map is unchanged on land.
    const sup = (c: string) => computeSupply(s, c);
    expect(sup('USA').has(havana)).toBe(false);
    place(s, 'USA', gulf);
    expect(sup('USA').get(havana) ?? 0).toBeGreaterThan(0);
    expect(sup('USA').get(florida)).toBeGreaterThan(0);
  });

  it('fleets fight in a zone: the weaker side breaks off and sails home, the battle counts for the war', () => {
    // Malaysia is the player (its fleet does not hide in port on its own); Indonesia's AI attacks.
    const s = fresh(1, 'MYS');
    declareWar(s, 'IDN', 'MYS');
    const mal = zoneId(s, 'malacca');
    place(s, 'IDN', mal);
    place(s, 'MYS', mal);
    const myStr = points(s, 'MYS', 'fleets');
    let broke = false;
    for (let d = 0; d < 30 && !broke; d++) {
      tick(s);
      broke = s.navair!.log.some((e) => e.kind === 'naval_battle' && e.loser === 'MYS');
    }
    expect(broke).toBe(true);
    expect(points(s, 'MYS', 'fleets')).toBeLessThan(myStr);
    const w = s.wars.find((x) => x.mil && !x.mil.ended && x.mil.sideA.includes('IDN'))!;
    expect(w.mil!.battlesA).toBeGreaterThan(0);
  });
});

describe('air superiority', () => {
  it('air superiority gives a land-combat bonus; air defence techs counter it', () => {
    const s = fresh(1, 'USA');
    queueOrder(s, { kind: 'declare_war', country: 'USA', target: 'CUB' });
    runDays(s, 1);
    const havana = provIdx(s, 'CUB', 'Havana');
    // Nobody flies over Cuba except Cuba's own wing: Cuba has the edge at home.
    for (const w of s.navair!.wings) if (w.country === 'USA') Object.assign(w, { mission: 'defend', target: null });
    navair.refreshPower(s);
    expect(navair.airCombatMod(s, 'CUB', havana)).toBeGreaterThan(1);
    // US wings fight for superiority over Cuba (Florida bases are in range).
    const us = s.navair!.wings.filter((w) => w.country === 'USA');
    for (const w of us) {
      const why = navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'USA', wing: w.id, mission: 'superiority', target: 'CUB' });
      if (why) expect(why).toMatch(/range/);
    }
    navair.refreshPower(s);
    expect(navair.airShare(s, 'USA', 'CUB')).toBeGreaterThan(0.9);
    expect(navair.airCombatMod(s, 'USA', havana)).toBeGreaterThan(1.1);
    expect(navair.airCombatMod(s, 'CUB', havana)).toBeLessThan(0.9);
    // Missile defence: the same attack is worth less over a country that has it.
    const cn = s.navair!.countries.CUB;
    const shareBefore = navair.airShare(s, 'CUB', 'CUB');
    cn.adCut = 0.4;
    cn.ad = 50;
    expect(navair.airShare(s, 'CUB', 'CUB')).toBeGreaterThan(shareBefore);
  });

  it('missions: only over enemies, only in range; strikes wear down enemy divisions at the front', () => {
    const s = fresh(1, 'IDN');
    const w = s.navair!.wings.find((x) => x.country === 'IDN')!;
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'IDN', wing: w.id, mission: 'strike', target: 'MYS' })).toMatch(/at war/);
    queueOrder(s, { kind: 'declare_war', country: 'IDN', target: 'MYS' });
    runDays(s, 1);
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'IDN', wing: w.id, mission: 'superiority', target: 'MYS' })).toBeNull();
    expect(w.mission).toBe('superiority');
    // Brazil is not in the war and far away.
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'IDN', wing: w.id, mission: 'strike', target: 'BRA' })).toMatch(/at war/);
    // Naval mission over the Java Sea counts at sea.
    const java = zoneId(s, 'java_sea');
    expect(navair.applyNavAirOrder(s, { kind: 'air_mission', country: 'IDN', wing: w.id, mission: 'naval', zone: java })).toBeNull();
    navair.refreshPower(s);
    expect(s.navair!.zp[java]?.IDN ?? 0).toBeGreaterThan(0);
  });
});

describe('budget, building, blockade and orders', () => {
  it('more navy money grows the fleet slowly; no money shrinks it; new fleets come from the Procurement line', () => {
    const s = fresh(1, 'IDN');
    const econ = s.countries.IDN.econ!;
    const p0 = points(s, 'IDN', 'fleets');
    queueOrder(s, { kind: 'set_line', country: 'IDN', line: 'def_navy', share: econ.lines.def_navy.share0 * 2 });
    runDays(s, 365);
    const p1 = points(s, 'IDN', 'fleets');
    expect(p1).toBeGreaterThan(p0 * 1.2);
    expect(p1).toBeLessThan(p0 * 2.5);
    queueOrder(s, { kind: 'set_line', country: 'IDN', line: 'def_navy', share: 0 });
    runDays(s, 365);
    expect(points(s, 'IDN', 'fleets')).toBeLessThan(p1 * 0.95);
    // Commission a new fleet: paid from Procurement over 12 months, ready after them.
    const n0 = s.navair!.fleets.filter((f) => f.country === 'IDN').length;
    queueOrder(s, { kind: 'build_fleet', country: 'IDN', zone: zoneId(s, 'java_sea') });
    runDays(s, 40);
    expect(s.navair!.builds.length).toBe(1);
    expect(s.navair!.countries.IDN.pay).toBeGreaterThan(0);
    runDays(s, 340);
    expect(s.navair!.fleets.filter((f) => f.country === 'IDN').length).toBe(n0 + 1);
    // Orders are checked.
    expect(navair.applyNavAirOrder(s, { kind: 'build_fleet', country: 'IDN', zone: zoneId(s, 'baltic_sea') })).toMatch(/own coast/);
    const f = s.navair!.fleets.find((x) => x.country === 'IDN')!;
    expect(navair.applyNavAirOrder(s, { kind: 'move_fleet', country: 'IDN', fleet: f.id, zone: zoneId(s, 'caspian_sea') })).toMatch(/closed sea/);
    expect(navair.applyNavAirOrder(s, { kind: 'move_fleet', country: 'IDN', fleet: f.id, zone: zoneId(s, 'arafura_sea') })).toBeNull();
    expect(f.days).toBeGreaterThan(0);
  }, 60000);

  it('a blockade (enemy supremacy off the coast) slows growth and cuts tariffs; the start is neutral', () => {
    const s = fresh(1, 'CUB');
    queueOrder(s, { kind: 'declare_war', country: 'CUB', target: 'USA' });
    runDays(s, 1);
    // US fleets to every Cuban zone, Cuba's in port.
    const zones = navair.homeZones(s, 'CUB');
    const us = s.navair!.fleets.filter((f) => f.country === 'USA');
    us.forEach((f, k) => Object.assign(f, { zone: zones[k % zones.length], to: zones[k % zones.length], days: 0, port: false }));
    for (const f of s.navair!.fleets) if (f.country === 'CUB') f.port = true;
    navair.refreshPower(s);
    expect(navair.blockadeShare(s, 'CUB')).toBeGreaterThan(0.9);
    // To the 1st of next month: the monthly update books it.
    while (!tick(s).newMonth);
    while (!tick(s).newMonth); // the growth term uses last month's blockade
    const e = s.countries.CUB.econ!;
    expect(e.navair!.blockade).toBeGreaterThan(0.5);
    expect(e.navair!.growth).toBeLessThan(-1);
    expect(e.navair!.tariffFactor).toBeLessThan(0.6);
    expect(e.growth.terms.some((t) => t.key === 'navair')).toBe(true);
  });
});

describe('AI', () => {
  it('in peace fleets stay home and wings guard home; at war the AI covers its landing routes and fights for the air', () => {
    const s = fresh(2, null);
    runDays(s, 30);
    const nav = s.navair!;
    // Countries at peace: every fleet in its home zone, every wing on defend.
    const atWar = new Set(s.wars.filter((w) => w.mil && !w.mil.ended).flatMap((w) => [...w.mil!.sideA, ...w.mil!.sideB]));
    const peaceFleets = nav.fleets.filter((f) => !atWar.has(f.country));
    expect(peaceFleets.every((f) => f.zone === f.home || f.days > 0)).toBe(true);
    expect(nav.wings.filter((w) => !atWar.has(w.country)).every((w) => w.mission === 'defend')).toBe(true);
    // Russia (at war with Ukraine) flies over Ukraine.
    expect(nav.wings.some((w) => w.country === 'RUS' && w.target === 'UKR')).toBe(true);
    // An AI war across the sea: China against Taiwan covers the strait.
    const t = fresh(2, null);
    declareWar(t, 'CHN', 'TWN');
    runDays(t, 15);
    const strait = navair.landingZones(t, 'CHN');
    expect(strait.size).toBeGreaterThan(0);
    const covered = [...strait.keys()].some((z) => t.navair!.fleets.some((f) => f.country === 'CHN' && (f.zone === z || f.to === z)));
    expect(covered).toBe(true);
    expect(t.navair!.wings.some((w) => w.country === 'CHN' && w.target === 'TWN')).toBe(true);
  }, 60000);
});

describe('10 years, AI-only world with navy and air', () => {
  it('no NaN, growth bounds hold, forces stay in sane sizes, AI wars stay rare', () => {
    const s = fresh(1, null);
    const growthBad: string[] = [];
    const inWar = new Set<string>();
    const usa0 = points(s, 'USA', 'fleets');
    for (let d = 0; d < 3653; d++) {
      const r = tick(s);
      for (const w of s.wars) if (w.mil && !w.mil.ended) for (const c of [...w.mil.sideA, ...w.mil.sideB]) inWar.add(c);
      if (!r.newYear) continue;
      for (const [id, c] of Object.entries(s.countries)) {
        const e = c.econ;
        // Countries at war (land changes hands) are checked by the war tests.
        if (!e || inWar.has(id) || ['SDN', 'MMR'].includes(id)) continue;
        const g = e.lastYearGrowth!;
        if (g < -5 || g > 9) growthBad.push(`${r.date.year} ${id} ${g.toFixed(2)}`);
      }
    }
    expect(badNumbers(s)).toEqual([]);
    expect(growthBad).toEqual([]);
    const nav = s.navair!;
    // Forces grow with the economy, not explosively.
    const usa = points(s, 'USA', 'fleets');
    expect(usa).toBeGreaterThan(usa0 * 0.7);
    expect(usa).toBeLessThan(usa0 * 2);
    expect(nav.fleets.length).toBeGreaterThan(100);
    expect(nav.fleets.length).toBeLessThan(400);
    for (const f of nav.fleets) expect(f.org).toBeGreaterThanOrEqual(0);
    // AI wars stay rare (Stage 5 rule: deterrence, none before 2027).
    expect(s.diplomacy!.aiWars.length).toBeLessThanOrEqual(12);
    // Blockade growth effects stay within their bounds.
    for (const c of Object.values(s.countries)) if (c.econ?.navair) expect(c.econ.navair.growth).toBeGreaterThanOrEqual(-navair.NAV.blockadeGrowth - navair.NAV.bombGrowth);
  }, 240000);
});

describe('determinism and save/load', () => {
  it('same seed + same orders → identical navy and air; a save restores it exactly; older saves get forces', () => {
    const run = () => {
      const s = fresh(7, 'IDN');
      const f = s.navair!.fleets.find((x) => x.country === 'IDN')!;
      queueOrder(s, { kind: 'move_fleet', country: 'IDN', fleet: f.id, zone: zoneId(s, 'arafura_sea') });
      queueOrder(s, { kind: 'build_wing', country: 'IDN', province: provIdx(s, 'IDN', 'East Java') });
      runDays(s, 300);
      return s;
    };
    const a = run();
    const b = run();
    expect(JSON.stringify(a.navair)).toBe(JSON.stringify(b.navair));
    expect(a.countries.IDN.econ!.gdp).toBe(b.countries.IDN.econ!.gdp);
    const loaded = saveFromJson(saveToJson(makeSave(a))).state;
    runDays(a, 200);
    runDays(loaded, 200);
    expect(JSON.stringify(loaded.navair)).toBe(JSON.stringify(a.navair));
    expect(JSON.stringify(loaded.military!.divisions)).toBe(JSON.stringify(a.military!.divisions));
    // A save from before this step: navy and air start from the loaded date.
    const old = fresh(3, 'IDN', { navy: false });
    runDays(old, 60);
    const back = saveFromJson(saveToJson(makeSave(old))).state;
    expect(back.navair).toBeUndefined();
    navair.ensureNavAir(back, realWarScenario().military);
    expect(back.navair!.fleets.some((f) => f.country === 'IDN')).toBe(true);
    runDays(back, 40);
    expect(badNumbers(back.navair)).toEqual([]);
  }, 120000);
});

describe('Navy and Air screens (helpers)', () => {
  it('markers, nearest zone, tabs and map colours render without NaN or undefined', async () => {
    const ui = await import('../src/ui/navair');
    const s = fresh(1, 'IDN');
    const world = {
      provinces: s.provinces.map((_, i) => ({ lx: s.navair!.plon[i], ly: -s.navair!.plat[i], name: `P${i}` })),
      countryById: new Map(Object.keys(s.countries).map((c) => [c, { name: c, colour: '#336699' }])),
    } as never;
    const m = ui.navalMarkers(s, world, 'IDN', new Set(), new Set());
    expect(m.some((x) => x.kind === 'fleet' && x.own)).toBe(true);
    expect(m.some((x) => x.kind === 'air' && x.own)).toBe(true);
    expect(s.navair!.zones[ui.nearestZone(s, 128, -10)].id).toBe('timor_sea');
    const java = zoneId(s, 'java_sea');
    const navy = ui.navyTabHtml(s, world, 'IDN', new Set(), java);
    const air = ui.airTabHtml(s, world, 'IDN', new Set(), -1);
    for (const h of [navy, air]) expect(h).not.toMatch(/NaN|undefined/);
    expect(navy).toMatch(/Java Sea/);
    // Rework 7c: missions by air region (Defend / Air superiority / Ground support), wings grouped by region.
    expect(air).toMatch(/Defend/);
    expect(air).toMatch(/data-region=/);
    expect(air).toMatch(/ar-group/);
    expect(ui.navalColours(s, 'IDN').length).toBe(s.provinces.length);
    // Right-click orders: a fleet to the Arafura Sea, a closed sea refused.
    const f = s.navair!.fleets.find((x) => x.country === 'IDN')!;
    expect(ui.orderFleets(s, 'IDN', [f.id], zoneId(s, 'arafura_sea')).bad).toBe(false);
    expect(ui.orderFleets(s, 'IDN', [f.id], zoneId(s, 'caspian_sea')).text).toMatch(/closed sea/);
    const w = s.navair!.wings.find((x) => x.country === 'IDN')!;
    expect(ui.orderMission(s, 'IDN', w.id, 'strike', 'MYS', -1)).toMatch(/at war/);
    expect(ui.orderMission(s, 'IDN', w.id, 'naval', null, java)).toBeNull();
  });
});

describe('Stage 6 step 6 (B10): a superpower can win an overseas war against a small island; wars can end', () => {
  /** USA declares war on Cuba; 10 US divisions wait in Florida (teleported there to save time); the first 4 US wings fly air superiority over Cuba. */
  function usaVsCuba(seed: number, waitDays: number) {
    const s = fresh(seed, 'USA', { resources: true });
    const fl = provIdx(s, 'USA', 'Florida (Miami)');
    const hav = provIdx(s, 'CUB', 'Havana');
    s.military!.countries.USA.generals = false; // rework 8: the player commands (generals hold)
    queueOrder(s, { kind: 'declare_war', country: 'USA', target: 'CUB' });
    runDays(s, 1);
    const mil = s.military!;
    const us = mil.divisions.filter((d) => d.country === 'USA').slice(0, 10);
    for (const d of us) Object.assign(d, { prov: fl, path: [], prog: 0 });
    // Rework 7a: Cuba's coast touches several real seas; the player sends a home fleet to each to blockade it.
    const cubaSeas = navair.homeZones(s, 'CUB');
    const atlantic = s.navair!.fleets.filter((f) => f.country === 'USA').slice(0, 4);
    cubaSeas.forEach((z, k) => atlantic[k] && queueOrder(s, { kind: 'move_fleet', country: 'USA', fleet: atlantic[k].id, zone: z }));
    for (const w of s.navair!.wings.filter((x) => x.country === 'USA').slice(0, 4))
      queueOrder(s, { kind: 'air_mission', country: 'USA', wing: w.id, mission: 'superiority', target: 'CUB' });
    runDays(s, waitDays);
    const war = s.wars.find((w) => w.mil && w.mil.sideA[0] === 'USA' && w.mil.sideB[0] === 'CUB')!;
    return { s, fl, hav, us, war, mil };
  }

  it('with naval supremacy and air superiority, 10 US divisions land together and take Havana within 60 days', () => {
    for (const seed of [1, 2]) {
      const { s, hav, us, mil } = usaVsCuba(seed, 100);
      expect(navair.landingSupport(s, 'USA', us[0].prov, hav)).toBeGreaterThan(0);
      for (const d of us) queueOrder(s, { kind: 'move_division', country: 'USA', division: d.id, province: hav });
      let fought = -1;
      let taken = -1;
      for (let day = 1; day <= 60 && taken < 0; day++) {
        runDays(s, 1);
        const alive = mil.divisions.filter((d) => us.some((u) => u.id === d.id));
        // The convoy lands as one: when the first division fights, all the others are at the beach too.
        if (fought < 0 && alive.some((d) => d.fighting > 0)) {
          fought = day;
          expect(alive.filter((d) => d.fighting > 0).length).toBeGreaterThanOrEqual(alive.length - 1);
        }
        if (s.provinces[hav].controller === 'USA') taken = day;
      }
      expect(taken).toBeGreaterThan(0);
      // The crossing is quick with the sea held (not the 70+ days of an unsupported landing).
      expect(fought).toBeLessThan(35);
    }
  }, 120000);

  it("Cuba's army grows only a little at war (economy and people), and it asks for peace when it loses its capital", () => {
    const { s, hav, us, war, mil } = usaVsCuba(1, 365);
    const div0 = mil.countries.CUB.div0!;
    expect(div0).toBe(5);
    expect(mil.divisions.filter((d) => d.country === 'CUB').length).toBeLessThanOrEqual(Math.max(div0 + 2, Math.round(div0 * 1.5)));
    for (const d of us) queueOrder(s, { kind: 'move_division', country: 'USA', division: d.id, province: hav });
    let offer = null;
    for (let day = 0; day < 150 && !offer; day++) {
      runDays(s, 1);
      // The player turns down a white peace (Cuba is tired already); it waits for Cuba to give in.
      for (const o of mil.offers.filter((x) => x.to === 'USA' && x.war === war.id && x.winner !== 'A')) queueOrder(s, { kind: 'answer_offer', country: 'USA', uid: o.uid, accept: false });
      offer = mil.offers.find((o) => o.kind === 'peace' && o.to === 'USA' && o.war === war.id && o.winner === 'A') ?? null;
    }
    expect(s.provinces[hav].controller).toBe('USA');
    expect(offer).not.toBeNull();
    expect(offer!.winner).toBe('A');
    // The player accepts: the war ends.
    queueOrder(s, { kind: 'answer_offer', country: 'USA', uid: offer!.uid, accept: true });
    runDays(s, 1);
    expect(war.mil!.ended).toBeTruthy();
  }, 120000);

  it('a war the superpower does not fight still ends: blockaded, outmatched Cuba offers peace within a year', () => {
    const { s, war, mil } = usaVsCuba(2, 1);
    let offer = null;
    for (let day = 0; day < 365 && !offer; day++) {
      runDays(s, 1);
      offer = mil.offers.find((o) => o.kind === 'peace' && o.to === 'USA' && o.war === war.id) ?? null;
    }
    expect(offer).not.toBeNull();
    // Weariness grows faster than time alone for a small country fighting a far stronger one.
    expect(s.diplomacy!.countries.CUB.weariness[war.id] ?? 0).toBeGreaterThan(s.day / 30);
  }, 120000);
});
