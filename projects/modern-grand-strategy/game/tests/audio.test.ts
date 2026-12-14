// Rework 11 (design v0.3 §10): music mood choice, when music may change, effect rate limiting, the cue
// watcher and the engine's "never throw without audio" rule. (The real sound rendering is checked in the
// browser by scripts/smoke-rework20.cjs with an OfflineAudioContext.)
import { describe, expect, it } from 'vitest';
import { musicStep, RateLimiter, rng, selectMood, sortCues, moodInputFrom } from '../src/audio/mood';
import { CueWatcher } from '../src/audio/watch';
import { chordNotes, MOODS, phraseLength, schedulePhrase } from '../src/audio/music';
import { AudioEngine } from '../src/audio/engine';
import { queueOrder, setOrderListener } from '../src/sim';

describe('music mood (§10.2)', () => {
  const base = { atWar: false, stability: 60, tension: 10, justifiedAgainst: false };
  it('war wins over everything, then crisis, then tension, else peace', () => {
    expect(selectMood(base)).toBe('peace');
    expect(selectMood({ ...base, tension: 41 })).toBe('tension');
    expect(selectMood({ ...base, tension: 40 })).toBe('peace');
    expect(selectMood({ ...base, justifiedAgainst: true })).toBe('tension');
    expect(selectMood({ ...base, stability: 24, tension: 80 })).toBe('crisis');
    expect(selectMood({ ...base, stability: 25 })).toBe('peace');
    expect(selectMood({ ...base, atWar: true, stability: 5, tension: 90 })).toBe('war');
  });
  it('reads the mood input from a game state', () => {
    const st = { countries: { RUS: { econ: { wars: [{ id: 'w' }] }, pol: { stability: 50 } }, IDN: { econ: { wars: [] }, pol: { stability: 20 } } }, military: { tension: 30, justifications: [{ country: 'X', target: 'IDN' }] } };
    expect(selectMood(moodInputFrom(st, 'RUS'))).toBe('war');
    expect(moodInputFrom(st, 'IDN')).toEqual({ atWar: false, stability: 20, tension: 30, justifiedAgainst: true });
    expect(selectMood(moodInputFrom({}, 'IDN'))).toBe('peace');
  });
  it('changes only at the end of a phrase, except into War or between menu and game', () => {
    expect(musicStep('peace', 'peace')).toBe('keep');
    expect(musicStep(null, 'menu')).toBe('now');
    expect(musicStep('peace', 'tension')).toBe('at_phrase_end');
    expect(musicStep('war', 'peace')).toBe('at_phrase_end');
    expect(musicStep('crisis', 'peace')).toBe('at_phrase_end');
    expect(musicStep('peace', 'war')).toBe('now');
    expect(musicStep('tension', 'war')).toBe('now');
    expect(musicStep('menu', 'peace')).toBe('now');
    expect(musicStep('war', 'menu')).toBe('now');
  });
});

describe('music (§10.2)', () => {
  it('every mood has slow phrases of 20-40 s, Peace has 3 variations', () => {
    expect(MOODS.peace.length).toBe(3);
    for (const defs of Object.values(MOODS))
      for (const d of defs) {
        expect(phraseLength(d)).toBeGreaterThan(20);
        expect(phraseLength(d)).toBeLessThan(40);
        for (const p of d.progs) expect(p.length).toBe(4);
      }
  });
  it('chords stay in a narrow, soft register', () => {
    for (const defs of Object.values(MOODS))
      for (const d of defs)
        for (let deg = 0; deg < 7; deg++)
          for (const n of chordNotes(d, deg, deg % 2 === 0)) {
            expect(n).toBeGreaterThanOrEqual(d.root - 4);
            expect(n).toBeLessThanOrEqual(d.root + 12);
          }
  });
  it('the seeded random numbers repeat for a seed and differ between seeds', () => {
    const a = rng(5);
    const b = rng(5);
    const c = rng(6);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(c()).not.toBe(xs[0]);
  });
  it('schedules a phrase on a fake audio context (same seed = same notes)', () => {
    const run = (seed: number) => {
      const freqs: number[] = [];
      const ctx = fakeCtx(freqs);
      const p = schedulePhrase({ ctx: ctx as any, dry: {} as any, wet: {} as any }, 'war', 0, seed, 0, 4);
      return { freqs, p };
    };
    const a = run(42);
    const b = run(42);
    expect(a.freqs).toEqual(b.freqs);
    expect(a.p.end).toBeCloseTo(phraseLength(MOODS.war[0]), 6);
    expect(a.p.sources.length).toBeGreaterThan(40);
    expect(run(43).freqs).not.toEqual(a.freqs);
  });
});

describe('effects rate limit (§10.3)', () => {
  it('the same sound waits for its gap; battles won and lost share one', () => {
    const r = new RateLimiter();
    expect(r.allow('battle_won', 0)).toBe(true);
    expect(r.allow('battle_lost', 1000)).toBe(false);
    expect(r.allow('battle_won', 4999)).toBe(false);
    expect(r.allow('battle_lost', 5000)).toBe(true);
    expect(r.allow('strike', 5100)).toBe(true);
    expect(r.allow('strike', 6000)).toBe(false);
  });
  it('at most 3 news sounds in 2 s, so speed 5 does not spam', () => {
    const r = new RateLimiter();
    const cues = ['desk', 'page', 'building', 'strike', 'battle_won'] as const;
    const ok = cues.map((c, i) => r.allow(c, i * 100));
    expect(ok).toEqual([true, true, true, false, false]);
    expect(r.allow('strike', 2200)).toBe(true);
  });
  it('a burst of 200 battle results over 10 s plays at most 2 battle sounds', () => {
    const r = new RateLimiter();
    let n = 0;
    for (let i = 0; i < 200; i++) if (r.allow(i % 2 ? 'battle_won' : 'battle_lost', i * 50)) n++;
    expect(n).toBe(2);
  });
  it('a click right after another sound is skipped; clicks are not counted as news', () => {
    const r = new RateLimiter();
    expect(r.allow('confirm', 0)).toBe(true);
    expect(r.allow('click', 20)).toBe(false);
    expect(r.allow('click', 400)).toBe(true);
    expect(r.allow('click', 600)).toBe(true);
    for (const c of ['desk', 'page', 'building'] as const) expect(r.allow(c, 2100)).toBe(true);
  });
  it('the most important cue goes first', () => {
    expect(sortCues(['page', 'click', 'strike', 'page', 'sting_upheaval'])).toEqual(['sting_upheaval', 'strike', 'page', 'click']);
  });
});

describe('cue watcher', () => {
  it('fires only for the player: own battles, strikes on you, desk cards, buildings, elections, coups', () => {
    const st: any = { day: 1, events: [{ kind: 'war', country: 'RUS' }], desk: { cards: [{ uid: 3 }] }, military: { log: [], logSeq: 0 }, missiles: { log: [], seq: 0 }, politics: { depth: { log: [] } } };
    const w = new CueWatcher(st, 'RUS');
    expect(w.check(st, false)).toEqual([]);
    expect(w.check(st, true)).toEqual(['page']);
    st.military.log.push({ seq: 1, winner: 'UKR', loser: 'POL' }, { seq: 2, winner: 'RUS', loser: 'UKR' });
    st.military.logSeq = 2;
    st.missiles.log.push({ seq: 1, by: 'UKR', target: 'RUS' });
    st.missiles.seq = 1;
    st.desk.cards.push({ uid: 4, urgent: true });
    st.events.push({ kind: 'project_opened', country: 'RUS' }, { kind: 'project_opened', country: 'CHN' }, { kind: 'election', country: 'RUS' });
    st.politics.depth.log.push({ country: 'RUS', kind: 'coup_failed' });
    expect(w.check(st, false).sort()).toEqual(['battle_won', 'building', 'desk_urgent', 'sting_election', 'sting_upheaval', 'strike'].sort());
    expect(w.check(st, false)).toEqual([]);
    st.military.log.push({ seq: 3, winner: 'UKR', loser: 'RUS' });
    st.military.logSeq = 3;
    st.missiles.log.push({ seq: 2, by: 'RUS', target: 'UKR' });
    st.missiles.seq = 2;
    expect(w.check(st, false)).toEqual(['battle_lost']);
  });
});

describe('engine without audio (tests, blocked browsers)', () => {
  it('never throws and still logs cues', () => {
    const e = new AudioEngine();
    expect(() => {
      e.unlock();
      e.setMood('war');
      e.cue('strike');
      e.cues(['page', 'desk']);
      e.setVolume('music', 0.3);
      e.setVolume('effects', 2);
      e.toggle();
      e.toggle();
    }).not.toThrow();
    expect(e.settings.effects).toBe(1);
    expect(e.log.map((x) => x.cue)).toEqual(['strike', 'desk', 'page']);
    expect(e.status().ctx).toBe('none');
  });
  it('the order listener hears queued orders but never changes the game', () => {
    const seen: string[] = [];
    setOrderListener((o) => {
      seen.push(o.kind);
      throw new Error('a broken listener');
    });
    const st: any = { orders: [] };
    queueOrder(st, { kind: 'set_tax', country: 'IDN' } as any);
    setOrderListener(null);
    queueOrder(st, { kind: 'set_tax', country: 'IDN' } as any);
    expect(seen).toEqual(['set_tax']);
    expect(st.orders.length).toBe(2);
  });
});

/** A tiny stand-in for an AudioContext: records oscillator frequencies, ignores the rest. */
function fakeCtx(freqs: number[]) {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param(), detune: param(), type: '' });
  return {
    sampleRate: 44100,
    currentTime: 0,
    createGain: node,
    createBiquadFilter: node,
    createOscillator: () => {
      const n: any = { ...node(), start() {}, stop() {} };
      n.frequency = { ...param(), set value(v: number) { freqs.push(Math.round(v * 100) / 100); }, get value() { return 0; } };
      return n;
    },
  };
}
