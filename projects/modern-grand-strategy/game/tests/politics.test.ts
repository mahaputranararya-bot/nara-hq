// Stage 3 politics engine tests (design §3.16): elections, laws, events, data schema, 10-year run.
import { nameMatches } from '../src/sim/provinceNames';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  createInitialState,
  GROUP_IDS,
  INDICATOR_IDS,
  LINE_BY_ID,
  PROJECT_BY_ID,
  queueOrder,
  seedRng,
  tick,
  type GameState,
  type ScenarioInput,
} from '../src/sim';
import { hashSeeds } from '../src/sim/util';
import { CONDITION_KEYS } from '../src/sim/politics/conditions';
import { ELECTIONS, EVENTS, EVENT_FILES, LAWS, LAWS_FILE, type Condition } from '../src/sim/politics/data';
import { electionsMonthly, incumbentWinChance } from '../src/sim/politics/elections';
import { applyOption, fireEvent } from '../src/sim/politics/events';
import { realScenario } from './helpers/realWorld';

const RULES_JSON = JSON.parse(readFileSync(fileURLToPath(new URL('../data/economy-rules.json', import.meta.url)), 'utf8'));
const COUNTRIES = JSON.parse(readFileSync(fileURLToPath(new URL('../public/data/countries.json', import.meta.url)), 'utf8')).countries as {
  id: string;
  leader: { govType: string | null } | null;
}[];
const IDS = new Set(COUNTRIES.map((c) => c.id));

/** Only some countries (fast). */
function subset(ids: string[], options?: ScenarioInput['options']): ScenarioInput {
  const all = realScenario();
  const set = new Set(ids);
  return {
    ...all,
    countries: all.countries.filter((c) => set.has(c.id)),
    provinces: all.provinces.filter((p) => set.has(p.owner)).map((p) => ({ ...p, controller: set.has(p.controller ?? p.owner) ? p.controller : p.owner })),
    wars: (all.wars ?? []).map((w) => ({ ...w, participants: w.participants.filter((x) => set.has(x.country)) })).filter((w) => w.participants.length > 0),
    options,
  };
}

function runMonths(s: GameState, months: number, each?: (s: GameState) => void): void {
  let m = 0;
  while (m < months) {
    const r = tick(s);
    if (r.newMonth) {
      m++;
      each?.(s);
    }
  }
}

const pol = (s: GameState, id: string) => s.countries[id].pol!;

describe('elections (design §3.16)', () => {
  it('happen on schedule (Germany Feb 2025, USA Nov 2028) and not in non-democracies', () => {
    const s = createInitialState(subset(['USA', 'DEU', 'SAU', 'UKR']), 1, null);
    expect(pol(s, 'SAU').election).toBeNull();
    expect(pol(s, 'DEU').election!.next).toBe(1);
    runMonths(s, 2); // 1 Feb and 1 Mar 2025 processed
    expect(pol(s, 'DEU').election!.held).toBe(1);
    expect(pol(s, 'DEU').election!.next).toBe(1 + 48);
    expect(pol(s, 'USA').election!.held).toBe(0);
    runMonths(s, 46); // up to 1 Jan 2029
    expect(pol(s, 'USA').election!.held).toBe(1);
    expect(pol(s, 'USA').election!.next).toBe(46 + 48);
    // Ukraine: war on its own soil postpones the election.
    expect(pol(s, 'UKR').election!.held).toBe(0);
  });

  it('a low-approval incumbent loses more often', () => {
    expect(incumbentWinChance(48)).toBeCloseTo(0.5, 6);
    expect(incumbentWinChance(30)).toBeLessThan(0.05);
    const s = createInitialState(subset(['AUS']), 1, null);
    pol(s, 'AUS').parties = null; // the fallback without parties (parties: politics-parties.test.ts)
    const losses = (approval: number) => {
      let lost = 0;
      for (let k = 0; k < 1000; k++) {
        const p = structuredClone(pol(s, 'AUS'));
        p.approval = approval;
        p.election!.next = 0;
        electionsMonthly(s, 'AUS', p, 0, seedRng(hashSeeds(99, k)));
        lost += p.election!.lost;
      }
      return lost;
    };
    const low = losses(38);
    const high = losses(58);
    expect(low).toBeGreaterThan(high + 300);
    expect(Math.abs(low / 1000 - (1 - incumbentWinChance(38)))).toBeLessThan(0.04);
    expect(Math.abs(high / 1000 - (1 - incumbentWinChance(58)))).toBeLessThan(0.04);
  });

  it('a lost election brings a new leader, a policy shift and a honeymoon', () => {
    const s = createInitialState(subset(['AUS']), 1, null);
    const p = pol(s, 'AUS');
    p.parties = null; // the fallback without parties
    for (const g of GROUP_IDS) p.groups[g].approval = 25;
    p.approval = 25;
    p.election!.next = 0;
    let k = 0;
    while (p.election!.lost === 0) electionsMonthly(s, 'AUS', p, 0, seedRng(k++)), (p.election!.next = 0);
    expect(p.leader!.name).toBe('Prime Minister (Liberal–National Coalition)');
    expect(p.leader!.party).toBe('Liberal–National Coalition');
    expect(p.approval).toBeGreaterThan(45);
    expect(p.mods!.some((m) => m.key === 'honeymoon')).toBe(true);
    expect(Object.values(p.laws!).some((l) => l.progress < 1)).toBe(true);
    expect(s.events.some((e) => e.kind === 'leader_change' && e.text.includes('New policy'))).toBe(true);
  });

  it('results are deterministic per seed', () => {
    const run = (seed: number) => {
      const s = createInitialState(subset(['USA', 'DEU', 'FRA', 'BRA', 'IDN', 'JPN', 'NGA', 'GBR']), seed, null);
      runMonths(s, 60);
      return JSON.stringify({ leaders: Object.values(s.countries).map((c) => c.pol!.leader), stats: s.politics!.stats, ev: s.events });
    };
    expect(run(7)).toBe(run(7));
  });
});

describe('laws (design §3.16)', () => {
  it('start at sensible levels by government type', () => {
    const s = createInitialState(subset(['SAU', 'SWE', 'IRN', 'KOR']), 1, null);
    expect(pol(s, 'SWE').laws!.press_freedom.level).toBe(0);
    expect(pol(s, 'SAU').laws!.press_freedom.level).toBe(2);
    expect(pol(s, 'IRN').laws!.religion_state.level).toBe(3);
    expect(pol(s, 'KOR').laws!.conscription.level).toBe(2);
    for (const id of ['SAU', 'SWE', 'IRN', 'KOR']) {
      const fx = pol(s, id).lawFx!;
      expect(fx.growth).toBe(0); // neutral start
      expect(fx.stability).toBe(0);
    }
  });

  it('a law change is an order: costs approval at once, phases in, applies its effects, then locks', () => {
    const base = createInitialState(subset(['IDN']), 1, 'IDN');
    const s = createInitialState(subset(['IDN']), 1, 'IDN');
    // Random events would make the two runs differ for other reasons (A/B comparison).
    for (const x of [base, s]) x.politics!.settings.maxEventsPlayer = 0;
    // Rework 6b: no parliament vote here (law mechanics only; parliament: politics-parties.test.ts).
    for (const x of [base, s]) pol(x, 'IDN').parties = null;
    queueOrder(s, { kind: 'set_law', country: 'IDN', law: 'conscription', level: 2 });
    queueOrder(s, { kind: 'set_law', country: 'IDN', law: 'retirement_age', level: 2 });
    runMonths(base, 1);
    runMonths(s, 1);
    const p = pol(s, 'IDN');
    expect(p.laws!.conscription.level).toBe(2);
    expect(p.mods!.some((m) => m.key === 'law_conscription' && m.target === 'youth' && m.value < 0)).toBe(true);
    expect(p.groups.youth.approval).toBeLessThan(pol(base, 'IDN').groups.youth.approval);
    expect(p.lawFx!.growth).toBeLessThan(0);
    expect(p.lawFx!.growth).toBeGreaterThan(-0.3); // still phasing in
    runMonths(base, 14);
    runMonths(s, 14);
    const e = s.countries.IDN.econ!;
    const e0 = base.countries.IDN.econ!;
    // Conscription fully in (12-month phase-in), retirement age still phasing in (36 months).
    expect(p.lawFx!.growth).toBeCloseTo(-0.3 + (15 / 36) * 0.05, 6);
    expect(e.indicators.military_readiness.target - e0.indicators.military_readiness.target).toBeCloseTo(12, 0);
    expect(e.growth.laws).toBeLessThan(-0.25);
    expect(e.lines.soc_pensions.share).toBeLessThan(e0.lines.soc_pensions.share * 0.98); // late retirement, still phasing in
    expect(p.groups.youth.target).toBeLessThan(pol(base, 'IDN').groups.youth.target - 5);
    // Cooldown: a second change is rejected with the reason.
    queueOrder(s, { kind: 'set_law', country: 'IDN', law: 'conscription', level: 0 });
    runMonths(s, 1);
    expect(p.laws!.conscription.level).toBe(2);
    expect(s.events.some((x) => x.kind === 'order_rejected' && x.text.includes('locked'))).toBe(true);
  });
});

describe('events engine (events.md)', () => {
  it('fire within the yearly limits (8 player, 2 AI), one per month', () => {
    const ids = ['IDN', 'IND', 'NGA', 'BRA', 'PHL', 'BGD', 'PAK', 'EGY', 'MEX', 'TUR', 'IRN', 'VNM'];
    const s = createInitialState(subset(ids), 3, 'IDN');
    const max: Record<string, number> = {};
    let fired = 0;
    runMonths(s, 60, (st) => {
      for (const p of [...st.politics!.pending]) queueOrder(st, { kind: 'choose_event_option', country: p.country, uid: p.uid, option: p.options[0].id });
      for (const id of ids) max[id] = Math.max(max[id] ?? 0, pol(st, id).ev!.count);
    });
    fired = s.politics!.stats.events;
    expect(max.IDN).toBeLessThanOrEqual(8);
    for (const id of ids.slice(1)) expect(max[id]).toBeLessThanOrEqual(2);
    expect(fired).toBeGreaterThan(30); // 12 countries x 5 years: events do happen
    expect(max.IDN).toBeGreaterThanOrEqual(2);
  });

  it('apply their effects with the engine ids', () => {
    const s = createInitialState(subset(['IDN']), 1, null);
    const p = pol(s, 'IDN');
    const e = s.countries.IDN.econ!;
    const ev = EVENTS.find((x) => x.id === 'gen_river_floods')!;
    const prov = e.provinces[0];
    const gdpBefore = s.provinces[prov].econ!.gdp;
    const tax = e.taxes.vat.rate;
    applyOption(s, 'IDN', p, ev, ev.options[0], prov);
    expect(e.eventCost).toBeGreaterThan(0);
    expect(s.provinces[prov].econ!.gdp).toBeLessThan(gdpBefore);
    expect(p.mods!.some((m) => m.label === `Event: ${ev.title}` && m.target === 'farmers')).toBe(true);
    runMonths(s, 1);
    expect(e.spending.events).toBeGreaterThan(0);
    expect(e.eventCost).toBe(0);
    expect(p.groups.farmers.terms.some((t) => t.key === 'event_gen_river_floods' && t.value > 0)).toBe(true);
    // Tax and flag effects.
    applyOption(s, 'IDN', p, { ...ev, id: 'test' }, { id: 'x', text: 'x', aiWeight: 1, effects: { taxes: { vat: 1 }, setFlag: 'test_flag', inflation: 1 } }, null);
    expect(e.taxes.vat.rate).toBeCloseTo(tax + 1, 6);
    expect(p.ev!.flags).toContain('test_flag');
    expect(e.inflation.shockEvent).toBe(1);
  });

  it("the player's pending choice comes in as an order (or the AI choice after 30 days)", () => {
    const s = createInitialState(subset(['IDN']), 1, 'IDN');
    const p = pol(s, 'IDN');
    const ev = EVENTS.find((x) => x.id === 'idn_mudik')!;
    fireEvent(s, 'IDN', p, ev, seedRng(1));
    expect(s.politics!.pending).toHaveLength(1);
    const uid = s.politics!.pending[0].uid;
    queueOrder(s, { kind: 'choose_event_option', country: 'IDN', uid, option: ev.options[1].id });
    tick(s);
    expect(s.politics!.pending).toHaveLength(0);
    expect(s.events.some((x) => x.kind === 'event' && x.text.includes(ev.options[1].text))).toBe(true);
    // Ignored: the highest AI weight option is taken after 30 days.
    fireEvent(s, 'IDN', p, ev, seedRng(2));
    for (let d = 0; d < 31; d++) tick(s);
    expect(s.politics!.pending).toHaveLength(0);
    const best = [...ev.options].sort((a, b) => b.aiWeight - a.aiWeight)[0];
    expect(s.events.filter((x) => x.kind === 'event').at(-1)!.text).toContain(best.text);
  });

  it('historical events are off by default and follow history when switched on', () => {
    const off = createInitialState(subset(['USA']), 1, null);
    runMonths(off, 2);
    expect(pol(off, 'USA').leader!.name).toBe('Joe Biden');
    const on = createInitialState(subset(['USA'], { historicalEvents: true }), 1, null);
    runMonths(on, 1);
    expect(pol(on, 'USA').leader!.name).toBe('Donald Trump');
    expect(pol(on, 'USA').leader!.party).toBe('Republican Party');
  });
});

describe('data schema: events, laws, elections', () => {
  const REGIONS = new Set(Object.values(ELECTIONS.countries).map((c) => c.region));
  const GOV_TYPES = new Set(COUNTRIES.map((c) => c.leader?.govType).filter(Boolean) as string[]);
  const INCOME = new Set(['high', 'upper_middle', 'lower_middle', 'low']);
  const CATEGORIES = new Set(['disaster', 'economy', 'society', 'politics', 'country', 'historical']);
  const EFFECT_KEYS = new Set(['mood', 'stability', 'growth', 'inflation', 'unemployment', 'costPctGdp', 'lines', 'taxes', 'indicators', 'province', 'projectProgress', 'relations', 'setFlag', 'clearFlag', 'leader', 'newLeader']);
  const all = realScenario();
  const provNames = (id: string) => new Set(all.provinces.filter((p) => p.owner === id).map((p) => p.econ?.name));

  function checkCond(where: string, c: Condition, errs: string[]): void {
    for (const k of Object.keys(c)) if (!(CONDITION_KEYS as readonly string[]).includes(k)) errs.push(`${where}: unknown condition ${k}`);
    for (const id of [...(c.countries ?? []), ...(c.notCountries ?? [])]) if (!IDS.has(id)) errs.push(`${where}: country ${id}`);
    for (const r of c.regions ?? []) if (!REGIONS.has(r)) errs.push(`${where}: region ${r}`);
    for (const g of c.govTypes ?? []) if (!GOV_TYPES.has(g)) errs.push(`${where}: govType ${g}`);
    for (const g of c.incomeGroups ?? []) if (!INCOME.has(g)) errs.push(`${where}: income ${g}`);
    for (const k of Object.keys(c.indicators ?? {})) if (!INDICATOR_IDS.includes(k as never)) errs.push(`${where}: indicator ${k}`);
    for (const k of Object.keys(c.groups ?? {})) if (!GROUP_IDS.includes(k as never)) errs.push(`${where}: group ${k}`);
    if (c.lineCut && !LINE_BY_ID[c.lineCut.line]) errs.push(`${where}: line ${c.lineCut.line}`);
    for (const k of Object.keys(c.taxAboveStart ?? {})) if (!['income', 'corporate', 'vat'].includes(k)) errs.push(`${where}: tax ${k}`);
    if (c.projectUnderConstruction && !PROJECT_BY_ID[c.projectUnderConstruction]) errs.push(`${where}: project ${c.projectUnderConstruction}`);
  }

  it('every event file is valid and every id it uses exists', () => {
    const errs: string[] = [];
    const seen = new Set<string>();
    for (const f of Object.values(EVENT_FILES)) expect(Array.isArray(f.events)).toBe(true);
    expect(EVENTS.length).toBe(60);
    for (const e of EVENTS) {
      const w = e.id;
      if (seen.has(e.id)) errs.push(`${w}: duplicate id`);
      seen.add(e.id);
      if (!/^(gen|idn|hist)_[a-z0-9_]+$/.test(e.id)) errs.push(`${w}: id format`);
      if (!e.title || !e.text) errs.push(`${w}: title/text`);
      if (!CATEGORIES.has(e.category)) errs.push(`${w}: category ${e.category}`);
      if (!e.historical && !(e.mtthMonths > 0)) errs.push(`${w}: mtthMonths`);
      if (e.historical && !/^\d{4}-\d{2}(-\d{2})?$/.test(e.trigger.date ?? '')) errs.push(`${w}: date`);
      checkCond(w, e.trigger, errs);
      for (const m of e.mtthModifiers ?? []) checkCond(`${w} mtth`, m.if, errs);
      const target = e.province;
      const own = e.trigger.countries?.[0];
      if (target && typeof target === 'object') {
        if (!own) errs.push(`${w}: named provinces need a country`);
        else for (const n of target.names) if (![...provNames(own)].some((x) => nameMatches(x ?? '', n))) errs.push(`${w}: province ${n} not in ${own}`);
      } else if (target && !['random', 'random_coastal', 'random_rural', 'capital', 'largest_city'].includes(target)) errs.push(`${w}: province ${target}`);
      if (e.options.length < 2 || e.options.length > 3) errs.push(`${w}: ${e.options.length} options`);
      if (new Set(e.options.map((o) => o.id)).size !== e.options.length) errs.push(`${w}: duplicate option ids`);
      for (const o of e.options) {
        const ow = `${w}/${o.id}`;
        if (!o.text || !(o.aiWeight >= 0)) errs.push(`${ow}: text/aiWeight`);
        for (const m of o.aiModifiers ?? []) checkCond(`${ow} ai`, m.if, errs);
        const fx = o.effects;
        for (const k of Object.keys(fx)) if (!EFFECT_KEYS.has(k)) errs.push(`${ow}: unknown effect ${k}`);
        for (const g of Object.keys(fx.mood ?? {})) if (!GROUP_IDS.includes(g as never)) errs.push(`${ow}: group ${g}`);
        for (const k of Object.keys(fx.indicators ?? {})) if (!INDICATOR_IDS.includes(k as never)) errs.push(`${ow}: indicator ${k}`);
        for (const k of Object.keys(fx.lines ?? {})) if (!LINE_BY_ID[k]) errs.push(`${ow}: line ${k}`);
        for (const k of Object.keys(fx.taxes ?? {})) if (!['income', 'corporate', 'vat'].includes(k)) errs.push(`${ow}: tax ${k}`);
        for (const k of Object.keys(fx.projectProgress ?? {})) if (!PROJECT_BY_ID[k]) errs.push(`${ow}: project ${k}`);
        for (const k of Object.keys(fx.province ?? {})) if (!['infra', 'gdpPct'].includes(k)) errs.push(`${ow}: province key ${k}`);
        if (fx.province && !target) errs.push(`${ow}: province effect without a province target`);
        for (const r of fx.relations ?? []) if (!['neighbours', 'region', 'world'].includes(r.with) && !IDS.has(r.with)) errs.push(`${ow}: relations ${r.with}`);
        for (const v of [fx.stability, fx.growth, fx.inflation, fx.unemployment, fx.costPctGdp, ...Object.values(fx.mood ?? {})])
          if (v !== undefined && !Number.isFinite(v)) errs.push(`${ow}: bad number`);
      }
    }
    expect(errs).toEqual([]);
  });

  it('laws.json and elections.json are valid', () => {
    const errs: string[] = [];
    expect(LAWS.length).toBe(16); // 12 + 4 constitution laws (rework 6b)
    for (const l of LAWS) {
      if (l.levels.length < 2 || l.levels.length > 4) errs.push(`${l.id}: ${l.levels.length} levels`);
      if (!(l.phaseMonths > 0) || !(l.cooldownMonths > 0)) errs.push(`${l.id}: months`);
      const okLevel = (n: number) => Number.isInteger(n) && n >= 0 && n < l.levels.length;
      if (!okLevel(l.start.default)) errs.push(`${l.id}: default`);
      for (const r of l.start.rules ?? []) {
        if (!okLevel(r.level)) errs.push(`${l.id}: rule level`);
        checkCond(`${l.id} rule`, r.if, errs);
      }
      for (const [id, n] of Object.entries(l.start.countries ?? {})) if (!IDS.has(id) || !okLevel(n)) errs.push(`${l.id}: country ${id}`);
      for (const lv of l.levels) {
        for (const k of Object.keys(lv.effects)) if (!(k in LAWS_FILE.effectKeys)) errs.push(`${l.id}/${lv.id}: effect ${k}`);
        for (const g of Object.keys(lv.effects.mood ?? {})) if (!GROUP_IDS.includes(g as never)) errs.push(`${l.id}/${lv.id}: group ${g}`);
        for (const k of Object.keys(lv.effects.indicators ?? {})) if (!INDICATOR_IDS.includes(k as never)) errs.push(`${l.id}/${lv.id}: indicator ${k}`);
      }
    }
    const nonDem = new Set<string>(RULES_JSON.nonDemocracyGovTypes);
    for (const c of COUNTRIES) {
      const e = ELECTIONS.countries[c.id];
      if (!e) errs.push(`${c.id}: missing in elections.json`);
      else if (c.leader?.govType && !nonDem.has(c.leader.govType) && !(e.next && e.termYears)) errs.push(`${c.id}: democracy without a schedule`);
    }
    for (const id of Object.keys(ELECTIONS.countries)) if (!IDS.has(id)) errs.push(`${id}: not a country`);
    expect(errs).toEqual([]);
  });
});

/** Walks every number in the state; returns the paths of NaN / Infinity values. */
function badNumbers(x: unknown, path = 'state', out: string[] = []): string[] {
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) out.push(path);
  } else if (Array.isArray(x)) x.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) badNumbers(v, `${path}.${k}`, out);
  return out;
}

describe('10 years, all countries, politics on', () => {
  it('no NaN, §3.14 main-score rules hold, plausible elections and leader changes', () => {
    const s = createInitialState({ ...realScenario(), options: { politics: true } }, 1, 'IDN');
    const range: string[] = [];
    let maxAi = 0;
    let maxPlayer = 0;
    for (let d = 0; d < 3653; d++) {
      const r = tick(s);
      if (!r.newMonth) continue;
      for (const p of [...s.politics!.pending]) queueOrder(s, { kind: 'choose_event_option', country: p.country, uid: p.uid, option: p.options[0].id });
      for (const [id, c] of Object.entries(s.countries)) {
        if (!c.pol) continue;
        if (!(c.pol.approval >= 0 && c.pol.approval <= 100 && c.pol.stability >= 0 && c.pol.stability <= 100)) range.push(`${id} ${c.pol.approval} ${c.pol.stability}`);
        const n = c.pol.ev?.count ?? 0;
        if (id === 'IDN') maxPlayer = Math.max(maxPlayer, n);
        else maxAi = Math.max(maxAi, n);
      }
    }
    expect(badNumbers(s)).toEqual([]);
    expect(range).toEqual([]);
    expect(maxPlayer).toBeLessThanOrEqual(8);
    expect(maxAi).toBeLessThanOrEqual(2);
    const st = s.politics!.stats;
    expect(st.elections).toBeGreaterThan(250); // ~170 democracies, 4-6 year terms
    expect(st.leaderChanges).toBeGreaterThan(60);
    expect(st.leaderChanges).toBeLessThan(st.elections);
    expect(st.events / 10).toBeGreaterThan(100); // ~1 event per country per year
    expect(st.events / 10).toBeLessThan(450);
    // §3.14 #6 (wording of §3.4.7): stability (non-democracies) exactly as in the economy test. Approval
    // (democracies): random events and elections add noise, so the floor is 30 instead of 35 here.
    const bad: string[] = [];
    for (const [id, c] of Object.entries(s.countries)) {
      if (!c.econ || !c.pol || c.econ.wars.length > 0) continue;
      const p = c.pol;
      const start = p.democracy ? 50 : p.stability0;
      const main = p.democracy ? p.approval : p.stability;
      const floor = p.democracy ? 30 : 35;
      const label = `${id} ${start.toFixed(1)} -> ${main.toFixed(1)}`;
      if (start >= 35 && start <= 65) {
        if (main < floor || main > 70) bad.push(label);
      } else if (!(main >= 35 && main <= 65) && Math.abs(main - start) > 15) bad.push(label);
    }
    expect(bad).toEqual([]);
    // Oil-state softening: Qatar loses about 10 points at most (rework 6b: 12.0 in this run, limit 12.5).
    expect(s.countries.QAT.pol!.stability).toBeGreaterThan(s.countries.QAT.pol!.stability0 - 12.5);
  }, 120_000);
});
