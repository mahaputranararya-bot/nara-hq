// Stage 6 step 6: fixes for the playtest minors (test-report-stage6.md). The two majors are tested in
// resources.test.ts (B1 price vs shortage, B6 Venezuela revenue) and navair.test.ts (B10 USA vs Cuba).
import { describe, expect, it } from 'vitest';
import { createInitialState, queueOrder, research as R, runDays, type GameState } from '../src/sim';
import { DIPLO } from '../src/sim/diplomacy/rules';
import { TUTORIAL_STEPS } from '../src/ui/tutorialSteps';
import { realWarScenario } from './helpers/realWorld';

const fresh = (seed = 1, player: string | null = 'IDN') =>
  createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, seed, player);

describe('B2: the Trade export rule shows the chosen rule while it waits for tomorrow', () => {
  it('a queued export tax shows as the tax (pending), not the old "Open"', async () => {
    const T = await import('../src/ui/trade');
    const s = fresh();
    const coal = T.resourceRows(s, 'IDN').find((x) => x.id === 'coal')!;
    expect(coal.tariff).toBe(0);
    expect(coal.pending).toBe(false);
    T.orderPolicy(s, 'IDN', 'coal', 't10');
    const q = T.resourceRows(s, 'IDN').find((x) => x.id === 'coal')!;
    expect(q.tariff).toBe(10);
    expect(q.ban).toBe(false);
    expect(q.pending).toBe(true);
    T.orderPolicy(s, 'IDN', 'coal', 'ban');
    expect(T.resourceRows(s, 'IDN').find((x) => x.id === 'coal')!.ban).toBe(true);
    runDays(s, 1);
    const after = T.resourceRows(s, 'IDN').find((x) => x.id === 'coal')!;
    expect(after.ban).toBe(true);
    expect(after.pending).toBe(false);
  });
});

describe('B3 / B4: research reminders', () => {
  it('research is "idle" (rail dot) only while nothing is being researched or queued', async () => {
    const ui = await import('../src/ui/research');
    const s = fresh();
    expect(ui.researchIdle(s, 'IDN')).toBe(true);
    const tech = R.TECHS.find((t) => R.canResearchNow(s, 'IDN', t.id))!.id;
    queueOrder(s, { kind: 'research', country: 'IDN', tech, action: 'start' });
    runDays(s, 1);
    expect(ui.researchIdle(s, 'IDN')).toBe(false);
  });

  it('the Research panel opens on the branch being researched, else on a branch with something to start', async () => {
    const ui = await import('../src/ui/research');
    const s = fresh(1, 'USA');
    const cr = s.research!.countries.USA;
    // The whole Economy branch is done (as in the tester's USA game).
    for (const t of R.TECHS) if (t.branch === 'economy') cr.done[t.id] = 1;
    const b = ui.openBranch(s, 'USA');
    expect(b).not.toBe('economy');
    expect(R.TECHS.some((t) => t.branch === b && R.canResearchNow(s, 'USA', t.id))).toBe(true);
    const other = R.TECHS.find((t) => t.branch !== b && R.canResearchNow(s, 'USA', t.id))!;
    cr.current = other.id;
    expect(ui.openBranch(s, 'USA')).toBe(other.branch);
  });
});

describe('Tutorial fixes (T1–T5)', () => {
  const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;
  it('T1/T4: the province panel from step 7 is closed when the Budget step starts', () => {
    expect(step('budget-open').enter?.closeProvince).toBe(true);
  });
  it('T2: the Diplomacy click step flies the map to Malaysia and says a name in the list works too', () => {
    expect(step('diplomacy-click').enter?.flyTo).toBe('MYS');
    expect(step('diplomacy-click').todo).toMatch(/list/);
  });
  it('T3: the research step does not scroll the RP box out of view', () => {
    expect(step('research-pick').noScroll).toBe(true);
  });
  it('T5: the pause step says time is running (it runs until the player pauses)', () => {
    const p = step('pause');
    expect(p.run).toBe(true);
    expect(p.text.join(' ')).toMatch(/running/);
  });
});

describe('B11: far-away defence pacts need a nuclear-power friend', () => {
  it('threatened Taiwan does not sign a pact with far-away India, even as good friends', async () => {
    const { aiAlliances } = await import('../src/sim/diplomacy/ai');
    const { changeRelationValue, relationValue } = await import('../src/sim/diplomacy/relations');
    const s = fresh(1, null);
    const d = s.diplomacy!;
    const chance = DIPLO.ai.allianceChance;
    try {
      (DIPLO.ai as { allianceChance: number }).allianceChance = 1;
      // Only India is a good friend; Taiwan's neighbours and the USA are not.
      for (const x of Object.keys(s.countries)) if (x !== 'TWN' && relationValue(s, 'TWN', x) > 0) changeRelationValue(s, 'TWN', x, -relationValue(s, 'TWN', x));
      changeRelationValue(s, 'TWN', 'IND', 80 - relationValue(s, 'TWN', 'IND'));
      changeRelationValue(s, 'TWN', 'CHN', -60 - relationValue(s, 'TWN', 'CHN'));
      d.countries.TWN.threat = 10;
      d.countries.TWN.threatFrom = 'CHN';
      aiAlliances(s);
      expect(s.military!.alliances.some((a) => a.members.includes('TWN') && a.members.includes('IND'))).toBe(false);
    } finally {
      (DIPLO.ai as { allianceChance: number }).allianceChance = chance;
    }
    expect(DIPLO.ai.farPactRelation).toBeGreaterThanOrEqual(40);
  });
});

describe('B10 (sanity): army growth cap is stored for old and new games', () => {
  it('every country with an army has its start size', () => {
    const s: GameState = fresh(1, null);
    expect(s.military!.countries.CUB.div0).toBe(s.military!.divisions.filter((d) => d.country === 'CUB').length);
    expect(s.military!.countries.USA.div0).toBeGreaterThan(50);
  });
});
