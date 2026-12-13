// Rework 7b: engine side of the sea UI. Main sea trade flows with their area paths, the strait close preview
// (trade affected, price estimate, relations cost and why it is blocked), the relations cost when closing,
// the impact of a closed strait, and fleets keeping where they entered an area (for drawing them on the way).
import { describe, expect, it } from 'vitest';
import { createInitialState, navair, queueOrder, runDays, type GameState } from '../src/sim';
import { relationValue } from '../src/sim/diplomacy/relations';
import { realWarScenario } from './helpers/realWorld';

const fresh = (player: string | null) => createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, 1, player);
const zone = (s: GameState, name: string) => s.navair!.zones.findIndex((z) => z.name === name);

describe('sea UI engine (rework 7b)', () => {
  it('main sea flows follow linked areas; Malacca and Hormuz carry trade', () => {
    const s = fresh('IDN');
    runDays(s, 2);
    const flows = navair.seaFlows(s);
    expect(flows.length).toBeGreaterThan(100);
    const nav = s.navair!;
    for (const f of flows.slice(0, 50)) {
      for (let k = 1; k < f.path.length; k++) expect(nav.zones[f.path[k - 1]].links!.some(([z]) => z === f.path[k])).toBe(true);
      expect(f.value).toBeGreaterThan(0);
    }
    expect(flows.filter((f) => f.path.includes(zone(s, 'Strait of Malacca'))).length).toBeGreaterThan(20);
    expect(flows.filter((f) => f.path.includes(zone(s, 'Strait of Hormuz'))).length).toBeGreaterThan(5);
  });

  it('close preview: Hormuz for Iran shows rerouted and stopped trade, oil and gas prices, angry buyers; blocked without a fleet', () => {
    const s = fresh('IRN');
    runDays(s, 2);
    const hz = zone(s, 'Strait of Hormuz');
    const p = navair.straitPreview(s, 'IRN', hz);
    expect(p.why).toMatch(/fleet/);
    expect(p.shut.length).toBeGreaterThan(5);
    expect(p.cut).toBeGreaterThan(0);
    expect(p.price.some((x) => x.r === 0 && x.cutShare > 0.01)).toBe(true);
    expect(p.anger.map(([c]) => c)).toContain('CHN');
    // Nothing changed by looking.
    expect(s.navair!.closed?.[hz]).toBeUndefined();
  });

  it('closing Hormuz costs relations with countries whose trade is shut; the impact is shown while closed', () => {
    const s = fresh('IRN');
    runDays(s, 2);
    const nav = s.navair!;
    const hz = zone(s, 'Strait of Hormuz');
    const f = nav.fleets.find((x) => x.country === 'IRN')!;
    f.zone = hz;
    f.days = 0;
    f.port = false;
    runDays(s, 1);
    expect(navair.canCloseStrait(s, 'IRN', hz)).toBeNull();
    const before = relationValue(s, 'IRN', 'CHN');
    queueOrder(s, { kind: 'close_strait', country: 'IRN', zone: hz, close: true });
    runDays(s, 1);
    expect(nav.closed?.[hz]).toBe('IRN');
    expect(relationValue(s, 'IRN', 'CHN')).toBeLessThan(before - 5);
    const im = navair.straitImpact(s, hz)!;
    expect(im.shut.length).toBeGreaterThan(5);
    expect(nav.closed?.[hz]).toBe('IRN');
  });

  it('a sailing fleet remembers the area it came from and the days at the start of its leg', () => {
    const s = fresh('IDN');
    const nav = s.navair!;
    const java = zone(s, 'Java Sea');
    const mal = zone(s, 'Strait of Malacca');
    const f = nav.fleets.find((x) => x.country === 'IDN')!;
    f.zone = java;
    f.days = 0;
    queueOrder(s, { kind: 'move_fleet', country: 'IDN', fleet: f.id, zone: mal });
    runDays(s, 1);
    expect(f.d0).toBeGreaterThan(0);
    let moved = false;
    for (let d = 0; d < 20 && f.days > 0; d++) {
      runDays(s, 1);
      if (f.days > 0 && f.zone !== java) {
        moved = true;
        expect(f.pz).toBeDefined();
        expect(f.d0).toBeGreaterThanOrEqual(f.days);
      }
    }
    expect(moved).toBe(true);
    expect(f.zone).toBe(mal);
    expect(f.pz).toBeUndefined();
  });
});
