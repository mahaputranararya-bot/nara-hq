// Rework item 11 (design v0.3 §10): the sound engine. One AudioContext, made on the first click (browsers
// block sound before that), with master / music / effects volumes. All music and effects are made in code
// (see music.ts and sfx.ts): no audio files. If the browser has no Web Audio (or blocks it), every call
// quietly does nothing, so the game never breaks because of sound.

import { fadeOutPhrase, makeReverb, MOODS, schedulePhrase, type Phrase } from './music';
import { playCue } from './sfx';
import { mixSeed, musicStep, RateLimiter, rng, sortCues, type Cue, type Mood } from './mood';

export interface SoundSettings {
  /** Sound on/off (main menu switch, Shift+M). */
  on: boolean;
  /** Volumes 0-1. */
  master: number;
  music: number;
  effects: number;
}

export const DEFAULT_SOUND: SoundSettings = { on: true, master: 0.7, music: 0.5, effects: 0.7 };
const KEY = 'daulat.audio';
const CROSSFADE = 4;

const clamp01 = (x: unknown, d: number) => (typeof x === 'number' && isFinite(x) ? Math.min(1, Math.max(0, x)) : d);

export function readSoundSettings(): SoundSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_SOUND };
    return {
      on: typeof raw.on === 'boolean' ? raw.on : DEFAULT_SOUND.on,
      master: clamp01(raw.master, DEFAULT_SOUND.master),
      music: clamp01(raw.music, DEFAULT_SOUND.music),
      effects: clamp01(raw.effects, DEFAULT_SOUND.effects),
    };
  } catch {
    return { ...DEFAULT_SOUND };
  }
}

interface Chain {
  master: GainNode;
  music: GainNode;
  effects: GainNode;
  dry: GainNode;
  wet: AudioNode;
}

/** Bus layout: music (dry + reverb) and effects -> master -> gentle limiter -> speakers. */
function buildChain(ctx: BaseAudioContext, s: SoundSettings, live: boolean): Chain {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 6;
  comp.ratio.value = 6;
  comp.attack.value = 0.01;
  comp.release.value = 0.3;
  comp.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = live ? (s.on ? s.master : 0) : 1;
  master.connect(comp);
  const music = ctx.createGain();
  music.gain.value = live ? s.music : 1;
  music.connect(master);
  const effects = ctx.createGain();
  effects.gain.value = live ? s.effects : 1;
  effects.connect(master);
  const dry = ctx.createGain();
  dry.connect(music);
  const rev = makeReverb(ctx);
  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.35;
  rev.connect(wetGain);
  wetGain.connect(music);
  return { master, music, effects, dry, wet: rev };
}

export interface CueLog {
  cue: Cue;
  /** performance.now() when asked. */
  t: number;
  /** false = skipped by the rate limiter. */
  passed: boolean;
}

export class AudioEngine {
  settings: SoundSettings = readSoundSettings();
  ctx: AudioContext | null = null;
  private chain: Chain | null = null;
  private wanted: Mood = 'menu';
  private current: Phrase | null = null;
  private variant: Partial<Record<Mood, number>> = {};
  private phrasesInVariant = 0;
  private phraseCount = 0;
  private readonly seed = (Math.random() * 2 ** 31) >>> 0;
  private timer = 0;
  private limiter = new RateLimiter();
  private listeners: (() => void)[] = [];
  /** Debug hook: the last 200 cues asked for (tests read it as window.__daulatAudio.log). */
  log: CueLog[] = [];
  /** Debug hook: phrases started (mood, variation, context time). */
  phrases: { mood: Mood; variant: number; at: number }[] = [];

  /** Web Audio exists in this browser. */
  get available(): boolean {
    return typeof window !== 'undefined' && typeof (window as any).AudioContext === 'function';
  }

  /** Called on the first click / key press: makes or resumes the AudioContext (browser rule). */
  unlock() {
    if (!this.settings.on || !this.available) return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.chain = buildChain(this.ctx, this.settings, true);
        this.timer = window.setInterval(() => this.tick(), 400);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().then(() => this.tick()).catch(() => undefined);
      else this.tick();
    } catch {
      this.ctx = null;
      this.chain = null;
    }
  }

  onChange(fn: () => void) {
    this.listeners.push(fn);
  }

  private changed() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    } catch {
      /* storage blocked: this session only */
    }
    for (const fn of this.listeners) {
      try {
        fn();
      } catch {
        /* a closed screen */
      }
    }
  }

  setOn(on: boolean) {
    this.settings.on = on;
    try {
      if (on) this.unlock();
      this.ramp('master', on ? this.settings.master : 0);
      if (!on && this.ctx) {
        const ctx = this.ctx;
        window.setTimeout(() => {
          if (!this.settings.on && ctx.state === 'running') void ctx.suspend().catch(() => undefined);
        }, 350);
      }
    } catch {
      /* no audio */
    }
    this.changed();
  }

  toggle() {
    this.setOn(!this.settings.on);
  }

  setVolume(kind: 'master' | 'music' | 'effects', v: number) {
    this.settings[kind] = clamp01(v, this.settings[kind]);
    if (kind !== 'master' || this.settings.on) this.ramp(kind, this.settings[kind]);
    this.changed();
  }

  private ramp(kind: 'master' | 'music' | 'effects', v: number) {
    const ctx = this.ctx;
    const node = this.chain?.[kind];
    if (!ctx || !node) return;
    try {
      const t = ctx.currentTime;
      node.gain.cancelScheduledValues(t);
      node.gain.setValueAtTime(node.gain.value, t);
      node.gain.linearRampToValueAtTime(v, t + 0.15);
    } catch {
      /* ignore */
    }
  }

  /** Live gain values (debug / tests). */
  gains() {
    return { master: this.chain?.master.gain.value ?? null, music: this.chain?.music.gain.value ?? null, effects: this.chain?.effects.gain.value ?? null };
  }

  /** The mood the game wants now (the music follows at the end of the phrase, or at once for War). */
  setMood(m: Mood) {
    if (m === this.wanted) return;
    this.wanted = m;
    this.tick();
  }

  get mood(): Mood {
    return this.wanted;
  }

  /** The mood of the music playing now (null = none yet). */
  get playing(): Mood | null {
    return this.current?.mood ?? null;
  }

  private nextVariant(m: Mood): number {
    const n = MOODS[m].length;
    const cur = this.variant[m];
    if (cur === undefined || n === 1) return (this.variant[m] = cur ?? Math.floor(rng(mixSeed(this.seed, this.phraseCount + 17))() * n));
    if (this.phrasesInVariant < 4) return cur;
    // A new "track": another variation after about 2 minutes.
    this.phrasesInVariant = 0;
    return (this.variant[m] = (cur + 1 + Math.floor(rng(mixSeed(this.seed, this.phraseCount))() * (n - 1))) % n);
  }

  private start(m: Mood, at: number, fadeIn: number) {
    const ctx = this.ctx!;
    const c = this.chain!;
    if (this.current?.mood !== m) this.phrasesInVariant = 0;
    const v = this.nextVariant(m);
    this.phrasesInVariant++;
    this.phraseCount++;
    this.current = schedulePhrase({ ctx, dry: c.dry, wet: c.wet }, m, v, mixSeed(this.seed, this.phraseCount), at, fadeIn);
    this.phrases.push({ mood: m, variant: v, at });
    if (this.phrases.length > 100) this.phrases.shift();
  }

  /** Music scheduler: runs every 0.4 s and plans the next phrase about 3 s ahead. */
  private tick() {
    const ctx = this.ctx;
    if (!ctx || !this.chain || ctx.state !== 'running' || !this.settings.on) return;
    try {
      const now = ctx.currentTime;
      const cur = this.current;
      if (!cur || now > cur.end) return this.start(this.wanted, now + 0.1, cur ? CROSSFADE : 2);
      const step = musicStep(cur.mood, this.wanted);
      if (step === 'now') {
        fadeOutPhrase(cur, now, CROSSFADE);
        return this.start(this.wanted, now + 0.05, CROSSFADE);
      }
      if (now < cur.end - 3) return;
      if (step === 'at_phrase_end') {
        const at = cur.end - CROSSFADE / 2;
        fadeOutPhrase(cur, at, CROSSFADE);
        this.start(this.wanted, at, CROSSFADE);
      } else this.start(cur.mood, cur.end, 0);
    } catch {
      /* never let sound break the game */
    }
  }

  /** Plays effects (most important first, rate-limited). */
  cues(list: Cue[]) {
    for (const c of sortCues(list)) this.cue(c);
  }

  cue(c: Cue) {
    const passed = this.limiter.allow(c, typeof performance !== 'undefined' ? performance.now() : Date.now());
    this.log.push({ cue: c, t: typeof performance !== 'undefined' ? performance.now() : 0, passed });
    if (this.log.length > 200) this.log.shift();
    const ctx = this.ctx;
    if (!passed || !ctx || !this.chain || !this.settings.on || ctx.state !== 'running') return;
    try {
      playCue(ctx, this.chain.effects, c, ctx.currentTime + 0.01);
    } catch {
      /* ignore */
    }
  }

  /** Debug / test: renders `seconds` of a mood (and optional effects) offline at full volume and measures it. */
  async renderCheck(mood: Mood, seconds = 8, cues: Cue[] = [], variant = 0): Promise<{ peak: number; rmsDb: number; peakDb: number; clipped: number }> {
    const Off = (window as any).OfflineAudioContext;
    if (typeof Off !== 'function') throw new Error('no OfflineAudioContext');
    const rate = 44100;
    const ctx: OfflineAudioContext = new Off(2, Math.floor(rate * seconds), rate);
    const c = buildChain(ctx, DEFAULT_SOUND, false);
    schedulePhrase({ ctx, dry: c.dry, wet: c.wet }, mood, variant, 12345, 0, 0);
    cues.forEach((q, i) => playCue(ctx, c.effects, q, 0.5 + i * 1.2));
    const buf = await ctx.startRendering();
    let peak = 0;
    let sum = 0;
    let clipped = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        const a = Math.abs(d[i]);
        if (a > peak) peak = a;
        if (a >= 0.999) clipped++;
        sum += d[i] * d[i];
      }
    }
    const rms = Math.sqrt(sum / (buf.length * buf.numberOfChannels));
    return { peak, peakDb: 20 * Math.log10(peak || 1e-9), rmsDb: 20 * Math.log10(rms || 1e-9), clipped };
  }

  /** Debug / test: a short status. */
  status() {
    return { available: this.available, ctx: this.ctx?.state ?? 'none', on: this.settings.on, mood: this.wanted, playing: this.playing, gains: this.gains(), phrases: this.phrases.length };
  }

  dispose() {
    clearInterval(this.timer);
  }
}

/** The one engine of the game. */
export const audio = new AudioEngine();
