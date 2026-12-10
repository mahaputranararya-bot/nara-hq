// Rework 3c: building milestone Desk cards (condition below 60% "fund repairs?", building opened, top
// level reached) and the diminishing returns of Desk gestures on approval.
import { describe, expect, it } from 'vitest';
import { createInitialState, desk as D, previewBuilding, valueText } from '../src/sim';
import { startProject } from '../src/sim/economy/projects';
import { deskCapped, DESK_MOOD_CAP } from '../src/sim/politics/mods';
import { realWarScenario } from './helpers/realWorld';

const fresh = () => createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, 3, 'IDN');
const idOf = (s: ReturnType<typeof fresh>, name: string) => s.provinces.findIndex((p) => p.econ?.name === name && p.owner === 'IDN');

describe('building milestone Desk cards', () => {
  it('a worn-out kind brings a repair card whose options repair and preview the condition', () => {
    const s = fresh();
    const wj = idOf(s, 'West Java');
    expect(D.eligibleCards(s, 'IDN').some((x) => x.def.id === 'desk_repair_transport')).toBe(false);
    s.provinces[wj].econ!.cond.transport = 0.52;
    const e = D.eligibleCards(s, 'IDN').find((x) => x.def.id === 'desk_repair_transport');
    expect(e?.pick.province).toBe(wj);
    const def = D.DESK_CARD_BY_ID.desk_repair_transport;
    const patch = def.options.find((o) => o.id === 'patch')!;
    const lines = D.describeOption(s, 'IDN', { province: wj, country: null }, patch).map((l) => l.text).join('\n');
    expect(lines).toContain('condition 52% → 77%');
    D.applyDeskOption(s, 'IDN', { uid: 0, def: def.id, source: 'building', title: 't', text: 't', day: 0, deadline: 1, province: wj, country: null, options: [] }, { ...patch });
    expect(s.provinces[wj].econ!.cond.transport).toBeCloseTo(0.77, 5);
  });

  it('an opened building brings "Ready to open"; a level-5 one brings "Top level reached" instead', () => {
    const s = fresh();
    const wj = idOf(s, 'West Java');
    const p = startProject(s, 'IDN', 'railway', wj, 0);
    p.status = 'open';
    p.openedDay = s.day;
    let ids = D.eligibleCards(s, 'IDN').map((x) => x.def.id);
    expect(ids).toContain('desk_grand_opening');
    expect(ids).not.toContain('desk_top_level');
    const label = D.eligibleCards(s, 'IDN').find((x) => x.def.id === 'desk_grand_opening')!.pick.label!;
    expect(label).toMatch(/West Java/);
    expect(label).not.toMatch(/_/);
    p.level = 5;
    ids = D.eligibleCards(s, 'IDN').map((x) => x.def.id);
    expect(ids).toContain('desk_top_level');
    expect(ids).not.toContain('desk_grand_opening');
  });

  it('Desk gestures to one group have diminishing returns', () => {
    expect(deskCapped(1)).toBeGreaterThan(0.6);
    expect(deskCapped(10)).toBeLessThanOrEqual(DESK_MOOD_CAP.good);
    expect(deskCapped(-20)).toBeGreaterThanOrEqual(-DESK_MOOD_CAP.bad);
  });

  it('the preview shows the budget side fairly, and stacked indicator bonuses have diminishing returns', () => {
    const s = fresh();
    const cj = idOf(s, 'Central Java');
    const p = previewBuilding(s, 'IDN', 'hospital', cj)!;
    expect(p.value.interestSavedPerYear).toBeGreaterThan(0);
    expect(p.value.welfare).toContain('Health');
    expect(valueText(p)).toMatch(/tax − .* upkeep = .* a year; not building saves .* interest a year/);
    const first = p.effects.find((e) => e.label === 'Health')!.value;
    s.countries.IDN.econ!.indicators.health.bonus = 10; // as if many hospitals were built already
    const later = previewBuilding(s, 'IDN', 'hospital', cj)!.effects.find((e) => e.label === 'Health')!;
    expect(later.value).toBeCloseTo(first / 2, 5);
    expect(later.text).toContain('50% of full');
  });
});
