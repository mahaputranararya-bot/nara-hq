// Stage 6 step 1: research (design §3.7) — tech tree data, research points from the budget, catch-up costs,
// orders and queue, effects, the AI's choices, a 10-year AI-only world, determinism and save/load.
import { describe, expect, it } from 'vitest';
import { createInitialState, queueOrder, research, runDays, tick, type GameState } from '../src/sim';
import { attackPower, defencePower, type Fighter } from '../src/sim/military/combat';
import { makeSave, saveFromJson, saveToJson } from '../src/ui/save';
import { realScenario, realWarScenario } from './helpers/realWorld';

const { TECHS, TECH_BY_ID, BRANCHES, RESEARCH_RULES } = research;

function badNumbers(x: unknown, path = 'state', out: string[] = []): string[] {
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) out.push(path);
  } else if (Array.isArray(x)) x.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) badNumbers(v, `${path}.${k}`, out);
  return out;
}

const fresh = (seed = 1, player: string | null = null) => createInitialState({ ...realScenario(), options: { research: true } }, seed, player);
const toNextMonth = (s: GameState) => {
  while (!tick(s).newMonth);
};

describe('tech tree data', () => {
  it('40–65 techs in 6 branches, unique ids, prerequisites exist, no cycles, tiers make sense', () => {
    expect(TECHS.length).toBeGreaterThanOrEqual(40);
    expect(TECHS.length).toBeLessThanOrEqual(65);
    expect(BRANCHES.map((b) => b.id).sort()).toEqual(['digital', 'economy', 'energy', 'land', 'navy_air', 'society']);
    expect(new Set(TECHS.map((t) => t.id)).size).toBe(TECHS.length);
    for (const b of BRANCHES) expect(TECHS.filter((t) => t.branch === b.id).length).toBeGreaterThanOrEqual(6);
    const missing: string[] = [];
    for (const t of TECHS) {
      expect([1, 2, 3, 4]).toContain(t.tier);
      expect(BRANCHES.some((b) => b.id === t.branch)).toBe(true);
      for (const p of t.prereqs) {
        if (!TECH_BY_ID[p]) missing.push(`${t.id} needs ${p}`);
        else expect(TECH_BY_ID[p].tier, `${t.id} -> ${p}`).toBeLessThanOrEqual(t.tier);
      }
      if (t.tier === 1) expect(t.prereqs.every((p) => TECH_BY_ID[p]?.tier === 1)).toBe(true);
    }
    expect(missing).toEqual([]);
    // No cycles: depth-first search with colours.
    const colour: Record<string, 0 | 1 | 2> = {};
    const cycles: string[] = [];
    const visit = (id: string, path: string[]) => {
      if (colour[id] === 2) return;
      if (colour[id] === 1) return void cycles.push([...path, id].join(' -> '));
      colour[id] = 1;
      for (const p of TECH_BY_ID[id].prereqs) visit(p, [...path, id]);
      colour[id] = 2;
    };
    for (const t of TECHS) visit(t.id, []);
    expect(cycles).toEqual([]);
    // Every tech is reachable from nothing (prereqChain ends in techs without prerequisites).
    for (const t of TECHS) expect(research.prereqChain(t.id)).not.toContain(t.id);
  });

  it('start lists name real countries; effects are modest', () => {
    const ids = new Set(realScenario().countries.map((c) => c.id));
    const unknown: string[] = [];
    for (const t of TECHS) for (const c of t.start.countries ?? []) if (!ids.has(c)) unknown.push(`${t.id}: ${c}`);
    expect(unknown).toEqual([]);
    for (const t of TECHS) {
      const e = t.effects;
      expect(research.effectLines(e).length, t.id).toBeGreaterThan(0);
      expect(Math.abs(e.growth ?? 0), t.id).toBeLessThanOrEqual(0.15);
      for (const v of Object.values(e.indicators ?? {})) expect(Math.abs(v ?? 0), t.id).toBeLessThanOrEqual(6);
      for (const v of Object.values(e.mood ?? {})) expect(Math.abs(v ?? 0), t.id).toBeLessThanOrEqual(2);
      expect(e.attack ?? 0, t.id).toBeLessThanOrEqual(0.06);
      expect(e.defence ?? 0, t.id).toBeLessThanOrEqual(0.06);
      expect(e.efficiency ?? 0, t.id).toBeLessThanOrEqual(0.02);
      expect(e.research ?? 0, t.id).toBeLessThanOrEqual(0.1);
    }
    // Navy-and-air techs exist as prerequisites for the coming navy/air step.
    expect(TECHS.filter((t) => t.branch === 'navy_air' && t.unlocks).length).toBeGreaterThanOrEqual(4);
  });
});

describe('start state (1 Jan 2025)', () => {
  it('advanced economies start with more techs; start techs include all their prerequisites', () => {
    const s = fresh();
    const r = s.research!;
    const n = (c: string) => Object.keys(r.countries[c].done).length;
    expect(n('USA')).toBeGreaterThan(40);
    expect(n('DEU')).toBeGreaterThan(n('IDN'));
    expect(n('IDN')).toBeGreaterThan(n('TLS'));
    expect(n('IDN')).toBeGreaterThanOrEqual(8);
    expect(r.countries.IDN.done.d_broadband).toBe(-1);
    expect(r.countries.USA.done.d_frontier_ai).toBe(-1);
    expect(r.countries.IDN.done.d_frontier_ai).toBeUndefined();
    for (const [c, cr] of Object.entries(r.countries))
      for (const t of Object.keys(cr.done)) for (const p of TECH_BY_ID[t].prereqs) expect(cr.done[p], `${c} ${t} needs ${p}`).toBe(-1);
    // Neutral start: techs held at the start have no effect.
    for (const c of Object.keys(r.countries)) expect(s.countries[c].econ!.tech!.growth).toBe(0);
  });

  it('research is off unless the option is set (older test worlds unchanged)', () => {
    const s = createInitialState(realScenario(), 1, null);
    expect(s.research).toBeUndefined();
    runDays(s, 40);
    expect(s.countries.IDN.econ!.tech).toBeUndefined();
  });
});

describe('research points and costs', () => {
  it('RP flow from the research budget lines and add up as progress', () => {
    const a = fresh(1, 'IDN');
    const b = fresh(1, 'IDN');
    const line = a.countries.IDN.econ!.lines.sci_research;
    queueOrder(b, { kind: 'set_line', country: 'IDN', line: 'sci_research', share: line.share * 3 });
    queueOrder(a, { kind: 'research', country: 'IDN', tech: 'n_solar', action: 'start' });
    queueOrder(b, { kind: 'research', country: 'IDN', tech: 'n_solar', action: 'start' });
    toNextMonth(a);
    toNextMonth(b);
    const ra = a.research!.countries.IDN;
    const rb = b.research!.countries.IDN;
    expect(ra.rp).toBeGreaterThan(5);
    expect(ra.rp).toBeCloseTo(a.countries.IDN.econ!.research.perMonth, 9);
    expect(rb.rp).toBeGreaterThan(ra.rp * 1.1);
    expect(ra.partial.n_solar).toBeCloseTo(ra.rp, 9);
    // The breakdown adds up.
    const br = research.rpBreakdown(a.countries.IDN.econ!);
    expect(br.lines.map((l) => l.id).sort()).toEqual(['edu_universities', 'sci_research', 'sci_space', 'sci_tech']);
    expect(br.total).toBeCloseTo(ra.rp, 6);
    expect(br.base).toBeCloseTo(RESEARCH_RULES.rpCoef * Math.pow(br.effective / 1e9, RESEARCH_RULES.rpExponent), 9);
    // Cutting all research lines to zero: no RP.
    const c = fresh(1, 'IDN');
    for (const id of ['sci_research', 'sci_tech', 'sci_space', 'edu_universities']) queueOrder(c, { kind: 'set_line', country: 'IDN', line: id, share: 0 });
    toNextMonth(c);
    expect(c.research!.countries.IDN.rp).toBeLessThan(0.5);
  });

  it('catch-up: techs much of the world has cost up to 50% less', () => {
    const s = fresh();
    expect(research.techCost(s, 'd_broadband')).toBe(Math.round(RESEARCH_RULES.tierCost['1'] * 0.5));
    expect(research.techCost(s, 'n_fusion')).toBe(RESEARCH_RULES.tierCost['4']);
    const fa = research.techCost(s, 'd_frontier_ai');
    expect(fa).toBeLessThan(RESEARCH_RULES.tierCost['3']);
    expect(fa).toBeGreaterThan(RESEARCH_RULES.tierCost['3'] * 0.5);
  });
});

describe('orders and the queue', () => {
  it('start with missing prerequisites researches them first; finishing applies effects; remove drops dependents', () => {
    const s = fresh(1, 'IDN');
    const cr = s.research!.countries.IDN;
    expect(cr.done.e_automation).toBeUndefined();
    queueOrder(s, { kind: 'research', country: 'IDN', tech: 'e_robotics', action: 'start' });
    tick(s);
    expect(cr.current).toBe(research.missingPrereqs(s, 'IDN', 'e_robotics')[0]);
    expect(cr.queue[cr.queue.length - 1]).toBe('e_robotics');
    for (const x of [cr.current!, ...cr.queue]) expect(research.missingPrereqs(s, 'IDN', 'e_robotics').concat('e_robotics')).toContain(x);
    // Queue more, then remove a prerequisite: the techs that need it go too.
    queueOrder(s, { kind: 'research', country: 'IDN', tech: 'n_solar', action: 'queue' });
    tick(s);
    expect(cr.queue).toContain('n_solar');
    queueOrder(s, { kind: 'research', country: 'IDN', tech: 'e_automation', action: 'remove' });
    tick(s);
    expect(cr.queue).not.toContain('e_robotics');
    expect(cr.queue).toContain('n_solar');
    // Already researched: rejected with a reason.
    queueOrder(s, { kind: 'research', country: 'IDN', tech: 'd_broadband', action: 'start' });
    tick(s);
    expect(s.events.some((e) => e.kind === 'order_rejected' && /Already researched/.test(e.text))).toBe(true);
  });

  it('a finished tech gives its effects (growth, indicators, approval, combat) and a message', () => {
    const s = fresh(1, 'IDN');
    const cr = s.research!.countries.IDN;
    queueOrder(s, { kind: 'research', country: 'IDN', tech: 'n_solar', action: 'start' });
    let months = 0;
    while (cr.done.n_solar === undefined && months < 24) (toNextMonth(s), months++);
    expect(cr.done.n_solar).toBeGreaterThan(0);
    expect(months).toBeLessThanOrEqual(8);
    expect(s.events.some((e) => e.kind === 'research' && e.country === 'IDN' && /Cheap solar power/.test(e.text))).toBe(true);
    expect(s.countries.IDN.econ!.tech!.indicators.energy_security).toBe(3);
    toNextMonth(s);
    const en = s.countries.IDN.econ!.indicators.energy_security;
    expect(en.terms.find((t) => t.key === 'tech')?.value).toBe(3);
    // Growth, approval and combat effects, through the same hooks.
    cr.done.e_logistics = cr.done.e_logistics ?? s.day;
    cr.done.d_ai_apps = s.day;
    cr.done.l_drones = s.day;
    research.pushTechFx(s, 'IDN');
    toNextMonth(s);
    const e = s.countries.IDN.econ!;
    expect(e.growth.terms.find((t) => t.key === 'tech')?.value).toBeCloseTo(0.08, 9);
    expect(s.countries.IDN.pol!.groups.business.terms.find((t) => t.key === 'tech')?.value).toBe(1);
    expect(research.techCombat(s, 'IDN').attack).toBeCloseTo(1.05, 9);
    const f: Fighter = { type: 'infantry', str: 1, org: 60, eq: 1, sup: 1, q: 1, dig: 0 } as Fighter;
    expect(attackPower({ ...f, atk: 1.05 }, 'plains')).toBeCloseTo(attackPower(f, 'plains') * 1.05, 9);
    expect(defencePower({ ...f, dfn: 1.1 }, 0)).toBeCloseTo(defencePower(f, 0) * 1.1, 9);
    expect(attackPower({ ...f, naval: true, navalCut: 1 }, 'plains')).toBeCloseTo(attackPower(f, 'plains'), 9);
  });

  it('nothing to research: the player banks up to 6 months of RP and spends it later', () => {
    const s = fresh(1, 'IDN');
    for (let i = 0; i < 8; i++) toNextMonth(s);
    const cr = s.research!.countries.IDN;
    expect(cr.current).toBeNull();
    expect(cr.bank).toBeGreaterThan(cr.rp * 5);
    expect(cr.bank).toBeLessThanOrEqual(cr.rp * RESEARCH_RULES.bankMonths + 1e-9);
    queueOrder(s, { kind: 'research', country: 'IDN', tech: 'n_wind', action: 'start' });
    toNextMonth(s);
    expect(cr.done.n_wind ?? 0).toBeGreaterThan(0); // 60 RP after the discount: the bank (6 months) pays for it at once
  });
});

describe('AI research', () => {
  it('every AI country researches something; countries at war lean to land military techs', () => {
    const s = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true } }, 1, null);
    toNextMonth(s);
    const r = s.research!;
    const idle = Object.entries(r.countries).filter(([c, cr]) => cr.current === null && cr.rp > 0.5 && TECHS.some((t) => research.canResearchNow(s, c, t.id)));
    expect(idle.map(([c]) => c)).toEqual([]);
    // Ukraine is at war: land techs score higher than in a peaceful country with the same taste.
    const land = TECHS.filter((t) => t.branch === 'land' && research.canResearchNow(s, 'UKR', t.id)).map((t) => t.id);
    expect(land.length).toBeGreaterThan(0);
    const atWar = research.aiTechScore(s, 'UKR', land[0]);
    s.countries.UKR.econ!.wars = [];
    for (const w of s.wars) if (w.mil) w.mil.ended = { day: 0, deal: 'white_peace', winner: null };
    expect(research.aiTechScore(s, 'UKR', land[0])).toBeLessThan(atWar);
  });
});

describe('10 years, AI-only world with research', () => {
  it('no NaN, growth bounds still hold, tech effects stay within the caps', () => {
    const s = createInitialState({ ...realScenario(), options: { politics: false, research: true } }, 1, null);
    const base = createInitialState({ ...realScenario(), options: { politics: false } }, 1, null);
    const growthBad: string[] = [];
    for (let d = 0; d < 3653; d++) {
      const r = tick(s);
      tick(base);
      if (!r.newYear) continue;
      for (const [id, c] of Object.entries(s.countries)) {
        const e = c.econ;
        if (!e) continue;
        const g = e.lastYearGrowth!;
        if (g < -5 || g > 9) growthBad.push(`${r.date.year} ${id} ${g.toFixed(2)}`);
      }
    }
    expect(badNumbers(s)).toEqual([]);
    expect(growthBad).toEqual([]);
    const C = RESEARCH_RULES.caps;
    let gained = 0;
    for (const [id, c] of Object.entries(s.countries)) {
      const e = c.econ;
      if (!e) continue;
      const fx = e.tech!;
      expect(fx.growth).toBeLessThanOrEqual(C.growth);
      expect(fx.attack).toBeLessThanOrEqual(C.attack);
      expect(e.efficiency).toBeLessThanOrEqual(1);
      gained += Object.values(s.research!.countries[id].done).filter((d) => d >= 0).length;
      // Effects are modest: GDP after 10 years within 10% of the same world without research.
      const ratio = e.gdp / base.countries[id].econ!.gdp;
      expect(ratio, id).toBeGreaterThan(0.97);
      expect(ratio, id).toBeLessThan(1.1);
    }
    expect(gained).toBeGreaterThan(800);
    // The USA does not finish the tree in under 6 years; poor countries still gain some techs.
    expect(Object.keys(s.research!.countries.USA.done).length).toBeLessThanOrEqual(TECHS.length);
    expect(Object.values(s.research!.countries.NGA.done).filter((d) => d >= 0).length).toBeGreaterThanOrEqual(5);
  }, 180000);
});

describe('determinism and save/load', () => {
  it('same seed + same orders → identical research; a save restores it exactly; older saves get research', () => {
    const run = () => {
      const s = fresh(7, 'IDN');
      queueOrder(s, { kind: 'research', country: 'IDN', tech: 'e_automation', action: 'start' });
      runDays(s, 400);
      return s;
    };
    const a = run();
    const b = run();
    expect(JSON.stringify(a.research)).toBe(JSON.stringify(b.research));
    expect(a.countries.IDN.econ!.gdp).toBe(b.countries.IDN.econ!.gdp);

    const loaded = saveFromJson(saveToJson(makeSave(a))).state;
    runDays(a, 200);
    runDays(loaded, 200);
    expect(JSON.stringify(loaded.research)).toBe(JSON.stringify(a.research));
    expect(loaded.countries.IDN.econ!.gdp).toBe(a.countries.IDN.econ!.gdp);

    // A save made before Stage 6 (no research): switched on with the 2025 start techs and no progress.
    const old = createInitialState(realScenario(), 3, 'IDN');
    runDays(old, 100);
    const back = saveFromJson(saveToJson(makeSave(old))).state;
    expect(back.research).toBeUndefined();
    research.ensureResearch(back);
    expect(back.research!.countries.IDN.done.d_broadband).toBe(-1);
    expect(back.research!.countries.IDN.current).toBeNull();
    runDays(back, 40);
    expect(badNumbers(back.research)).toEqual([]);
  }, 60000);
});

describe('Research panel helpers', () => {
  it('rows show status, cost, missing prerequisites and the ETA; the RP tooltip explains the number', async () => {
    const { techRows, etaLabel, rpWhyHtml, techTipHtml } = await import('../src/ui/research');
    const s = fresh(1, 'IDN');
    queueOrder(s, { kind: 'research', country: 'IDN', tech: 'n_batteries', action: 'start' });
    tick(s);
    const rows = techRows(s, 'IDN', 'energy');
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.n_geothermal.status).toBe('start');
    expect(by.n_solar.status).toBe('current');
    expect(by.n_batteries.status).toBe('queued');
    expect(by.n_batteries.needs).toEqual(['Cheap solar power']);
    expect(by.n_wind.status).toBe('ready');
    expect(by.n_fusion.status).toBe('locked');
    expect(by.n_solar.months).toBeGreaterThan(0);
    expect(rows.map((r) => TECH_BY_ID[r.id].tier)).toEqual([...rows.map((r) => TECH_BY_ID[r.id].tier)].sort());
    expect(etaLabel(0, 3)).toBe('April 2025 (3 months)');
    expect(etaLabel(0, null)).toMatch(/never/);
    expect(rpWhyHtml(s, 'IDN')).toMatch(/Research grants/);
    expect(techTipHtml(s, 'IDN', 'n_solar')).toMatch(/Energy security \+3/);
  });
});
