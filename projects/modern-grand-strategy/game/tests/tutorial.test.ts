// Stage 6 step 4: the guided tutorial's step list and the keyboard shortcuts. The steps must point at
// elements the game really has, cover every topic, move on with the right action, and the saved
// progress must work without localStorage.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialState, queueOrder, type GameState } from '../src/sim';
import { RES_IDS } from '../src/sim/resources/data';
import { HELP_KEYS, PANEL_KEYS, SHORTCUTS, panelForKey } from '../src/ui/keys';
import { MAP_MODES, type MapMode } from '../src/ui/mapModes';
import type { PanelId } from '../src/ui/panels';
import { helpHtml } from '../src/ui/tutorial';
import { TOPICS, TUTORIAL_COUNTRY, TUTORIAL_STEPS, nextStep, readTutorialStatus, writeTutorialStatus, type StepStart, type TutorialCtx } from '../src/ui/tutorialSteps';
import { realWarScenario } from './helpers/realWorld';

const uiDir = fileURLToPath(new URL('../src/ui/', import.meta.url));
const src = readdirSync(uiDir)
  .filter((f) => f.endsWith('.ts') || f.endsWith('.css'))
  .map((f) => readFileSync(uiDir + f, 'utf8'))
  .join('\n');
const mainSrc = readFileSync(fileURLToPath(new URL('../src/main.ts', import.meta.url)), 'utf8');

describe('tutorial steps', () => {
  it('have unique ids and cover every topic of the brief', () => {
    const ids = TUTORIAL_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const topics = new Set(TUTORIAL_STEPS.map((s) => s.topic));
    for (const t of TOPICS) expect(topics.has(t), t).toBe(true);
    expect(TUTORIAL_STEPS[0].done).toBeUndefined(); // the welcome card waits for "Start"
    expect(TUTORIAL_STEPS[TUTORIAL_STEPS.length - 1].done).toBeUndefined(); // "Finish"
    expect(nextStep(TUTORIAL_STEPS.length - 1)).toBe(-1);
    expect(nextStep(0)).toBe(1);
  });

  it('point at elements, panels, map modes and tabs that exist', () => {
    const panels = new Set<string>(PANEL_KEYS.map((p) => p.panel));
    const modes = new Set<string>(MAP_MODES.map((m) => m.id));
    for (const s of TUTORIAL_STEPS)
      for (const sel of s.target ?? []) {
        for (const [, attr, val] of sel.matchAll(/\[(data-[a-z-]+)(?:="([^"]*)")?\]/g)) {
          expect(src.includes(attr), `${s.id}: ${attr}`).toBe(true);
          if (attr === 'data-panel') expect(panels.has(val), `${s.id}: panel ${val}`).toBe(true);
          if (attr === 'data-mode') expect(modes.has(val), `${s.id}: mode ${val}`).toBe(true);
          if (attr === 'data-mil-tab') expect(['army', 'navy', 'air']).toContain(val);
          if (attr === 'data-tr-row') expect(RES_IDS[Number(val)]).toBe('minerals'); // the nickel row
        }
        for (const [, cls] of sel.replace(/\[[^\]]*\]/g, '').matchAll(/\.([a-z][a-z0-9-]*)/g)) expect(src.includes(cls), `${s.id}: .${cls}`).toBe(true);
      }
  });

  it('use short, plain sentences', () => {
    for (const s of TUTORIAL_STEPS) {
      expect(s.title.length, s.id).toBeLessThanOrEqual(32);
      expect(s.text.length, s.id).toBeLessThanOrEqual(4);
      for (const p of [...s.text, s.todo ?? '']) for (const sentence of p.split(/(?<=[.!?])\s+/)) expect(sentence.split(/\s+/).length, `${s.id}: ${sentence}`).toBeLessThanOrEqual(24);
    }
  });

  it('move on only after the real action (walked with a fake game screen)', () => {
    const state: GameState = createInitialState({ ...realWarScenario(), options: { diplomacy: true, research: true, navy: true, resources: true } }, 3, TUTORIAL_COUNTRY);
    const ui = { paused: true, speed: 1, zoom: 1, mode: 'political' as MapMode, side: null as PanelId | null, tab: null as string | null, prov: null as string | null, report: false, divs: 0, saves: 0 };
    const ctx: TutorialCtx = {
      state,
      player: TUTORIAL_COUNTRY,
      paused: () => ui.paused,
      speed: () => ui.speed,
      zoom: () => ui.zoom,
      mapMode: () => ui.mode,
      sidePanel: () => ui.side,
      milTab: () => ui.tab,
      provinceOwner: () => ui.prov,
      reportOpen: () => ui.report,
      divisionsSelected: () => ui.divs,
      saves: () => ui.saves,
    };
    const open = (p: PanelId) => () => ((ui.side = p), (ui.tab = p === 'military' ? 'army' : null));
    // What the player does at each action step.
    const act: Record<string, () => void> = {
      play: () => (ui.paused = false),
      speed: () => (ui.speed = 3),
      pause: () => (ui.paused = true),
      zoom: () => (ui.zoom *= 1.8),
      modes: () => (ui.mode = 'gdp'),
      'province-click': () => (ui.prov = 'IDN'),
      'budget-open': open('budget'),
      'taxes-open': open('taxes'),
      'projects-open': open('projects'),
      'report-wait': () => (ui.report = true),
      'report-read': () => (ui.report = false),
      'desk-open': open('desk'),
      'laws-open': open('laws'),
      'politics-open': open('politics'),
      'military-open': open('military'),
      'military-select': () => (ui.divs = 3),
      'navy-tab': () => (ui.tab = 'navy'),
      'navy-map': () => (ui.mode = 'naval'),
      'war-open': open('war'),
      'diplomacy-open': open('diplomacy'),
      'diplomacy-click': () => (ui.prov = 'MYS'),
      'research-open': open('research'),
      'research-pick': () => queueOrder(state, { kind: 'research', country: TUTORIAL_COUNTRY, tech: Object.keys(state.research!.countries[TUTORIAL_COUNTRY].partial)[0] ?? 'x', action: 'start' }),
      'trade-open': open('trade'),
      save: () => ui.saves++,
    };
    for (const s of TUTORIAL_STEPS) {
      const start: StepStart = { zoom: ui.zoom, saves: ui.saves };
      if (s.needs) expect(s.needs(ctx), `${s.id} needs`).toBe(true);
      if (!s.done) {
        expect(act[s.id], `${s.id} is a Next step`).toBeUndefined();
        continue;
      }
      expect(act[s.id], `no action for ${s.id}`).toBeDefined();
      expect(s.done(ctx, start), `${s.id} done before the action`).toBe(false);
      act[s.id]();
      expect(s.done(ctx, start), `${s.id} not done after the action`).toBe(true);
    }
    // Reading steps about a panel go back when the panel is closed.
    ui.side = null;
    for (const id of ['desk-read', 'budget-read', 'taxes-read', 'laws-read', 'war-read', 'trade-read']) expect(TUTORIAL_STEPS.find((s) => s.id === id)!.needs!(ctx)).toBe(false);
  });
});

describe('tutorial progress in localStorage', () => {
  const g = globalThis as { localStorage?: unknown };
  afterEach(() => {
    delete g.localStorage;
  });

  it('works without storage and when storage throws', () => {
    delete g.localStorage;
    expect(readTutorialStatus()).toBe('new');
    expect(() => writeTutorialStatus('done')).not.toThrow();
    g.localStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readTutorialStatus()).toBe('new');
    expect(() => writeTutorialStatus('skipped')).not.toThrow();
  });

  it('remembers finished / skipped', () => {
    const m = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) };
    expect(readTutorialStatus()).toBe('new');
    writeTutorialStatus('started');
    expect(readTutorialStatus()).toBe('started');
    writeTutorialStatus('done');
    expect(readTutorialStatus()).toBe('done');
    m.set('daulat.tutorial', 'garbage');
    expect(readTutorialStatus()).toBe('new');
  });
});

describe('keyboard shortcuts', () => {
  it('panel keys are unique and do not clash with other keys', () => {
    const keys = PANEL_KEYS.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(PANEL_KEYS.map((p) => p.panel)).size).toBe(PANEL_KEYS.length);
    for (const k of keys) {
      expect(HELP_KEYS).not.toContain(k);
      expect(['a', 's', 'd', '1', '2', '3', '4', '5', ' ']).not.toContain(k);
    }
    expect(panelForKey('R')).toBe('diplomacy');
    expect(panelForKey('n')).toBe('research');
    expect(panelForKey('K')).toBe('trade');
    expect(panelForKey('x')).toBeNull();
    // main.ts and the rail both use the shared list (no second copy that could drift).
    expect(mainSrc).toContain('panelForKey(e.key)');
    expect(src).toContain('PANEL_KEYS.map((p) => ({ id: p.panel');
  });

  it('the help overlay lists every panel key and the tutorial button', () => {
    const html = helpHtml('Start the tutorial');
    for (const p of PANEL_KEYS) {
      expect(html).toContain(`data-help-key="${p.key}"`);
      expect(html).toContain(p.name);
    }
    for (const g of SHORTCUTS) expect(html).toContain(g.group);
    expect(html).toContain('data-help-tutorial');
    expect(html).toContain('Start the tutorial');
  });
});
