// Rework item 11 (design v0.3 §10.2): procedural ambient music, made in code with the Web Audio API.
// Each mood has a key, a scale, a few slow chord progressions and its own texture (soft pads; bells in
// Peace; a heartbeat in Tension; a gentle arpeggio and low drums in War; sparse low tones in Crisis).
// A "phrase" is 4 chords (about 25-35 s). Everything is seeded: the same seed gives the same phrase.

import { rng, type Mood } from './mood';

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];

export interface MoodDef {
  name: string;
  bpm: number;
  /** MIDI note of the key's root (pads sit around it). */
  root: number;
  scale: number[];
  /** Chord roots as scale degrees (0-6), 4 per phrase. */
  progs: number[][];
  barsPerChord: number;
  wave: OscillatorType;
  /** Pad filter cutoff (Hz): lower = darker. */
  cutoff: number;
  pad: number;
  bass: number;
  texture: 'bells' | 'soft_arp' | 'heartbeat' | 'war' | 'low_bells';
}

/** Moods and their variations (Peace has 3, like the 2-3 tracks in §10.2). */
export const MOODS: Record<Mood, MoodDef[]> = {
  menu: [{ name: 'Menu', bpm: 60, root: 50, scale: MAJOR, progs: [[0, 4, 5, 3], [0, 3, 5, 4], [5, 3, 0, 4]], barsPerChord: 2, wave: 'sawtooth', cutoff: 950, pad: 1, bass: 0.7, texture: 'bells' }],
  peace: [
    { name: 'Peace I', bpm: 62, root: 53, scale: MAJOR, progs: [[0, 5, 3, 4], [0, 2, 3, 4], [3, 0, 4, 5]], barsPerChord: 2, wave: 'sawtooth', cutoff: 1000, pad: 1, bass: 0.7, texture: 'bells' },
    { name: 'Peace II', bpm: 58, root: 55, scale: LYDIAN, progs: [[0, 1, 0, 4], [0, 5, 1, 4], [3, 1, 0, 0]], barsPerChord: 2, wave: 'triangle', cutoff: 1300, pad: 1.3, bass: 0.6, texture: 'bells' },
    { name: 'Peace III', bpm: 64, root: 52, scale: MINOR, progs: [[0, 5, 2, 6], [0, 3, 5, 6], [5, 6, 0, 0]], barsPerChord: 2, wave: 'sawtooth', cutoff: 900, pad: 0.95, bass: 0.7, texture: 'soft_arp' },
  ],
  tension: [{ name: 'Tension', bpm: 66, root: 52, scale: PHRYGIAN, progs: [[0, 1, 0, 6], [0, 3, 1, 4], [0, 5, 1, 0]], barsPerChord: 2, wave: 'sawtooth', cutoff: 760, pad: 1, bass: 0.8, texture: 'heartbeat' }],
  war: [{ name: 'War', bpm: 76, root: 50, scale: DORIAN, progs: [[0, 5, 6, 0], [0, 3, 6, 4], [0, 6, 5, 6]], barsPerChord: 2, wave: 'sawtooth', cutoff: 850, pad: 0.9, bass: 1, texture: 'war' }],
  crisis: [{ name: 'Crisis', bpm: 54, root: 48, scale: PHRYGIAN, progs: [[0, 1, 0, 4], [0, 5, 1, 0], [0, 3, 1, 1]], barsPerChord: 2, wave: 'sawtooth', cutoff: 620, pad: 1, bass: 0.9, texture: 'low_bells' }],
};

/** Base levels (before the music volume). Kept low: the music sits under the game. */
const LV = { pad: 0.03, bass: 0.07, bell: 0.045, arp: 0.028, drum: 0.16, beat: 0.09 };

export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Chord notes (MIDI) for a scale degree, voiced close around the root so the chords move smoothly. */
export function chordNotes(def: MoodDef, degree: number, add9: boolean): number[] {
  const steps = add9 ? [0, 2, 4, 8] : [0, 2, 4];
  const out = steps.map((k) => {
    const d = degree + k;
    let n = def.root + def.scale[d % 7] + 12 * Math.floor(d / 7);
    while (n > def.root + 12) n -= 12;
    while (n < def.root - 4) n += 12;
    return n;
  });
  return [...new Set(out)].sort((a, b) => a - b);
}

export interface Phrase {
  mood: Mood;
  variant: number;
  start: number;
  end: number;
  /** The phrase's own gain (used for crossfades). */
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
}

export interface MusicOut {
  ctx: BaseAudioContext;
  /** Dry and reverb sends of the music bus. */
  dry: AudioNode;
  wet: AudioNode;
}

/** Length in seconds of one phrase of a mood variation. */
export function phraseLength(def: MoodDef): number {
  return 4 * def.barsPerChord * 4 * (60 / def.bpm);
}

/** Schedules one phrase starting at `t` (seconds, context time). `fadeIn` > 0 ramps it in (crossfade). */
export function schedulePhrase(o: MusicOut, mood: Mood, variant: number, seed: number, t: number, fadeIn = 0): Phrase {
  const ctx = o.ctx;
  const defs = MOODS[mood];
  const def = defs[variant % defs.length];
  const r = rng(seed);
  const beat = 60 / def.bpm;
  const bar = beat * 4;
  const chordLen = bar * def.barsPerChord;
  const len = phraseLength(def);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(fadeIn > 0 ? 0 : 1, t);
  if (fadeIn > 0) gain.gain.linearRampToValueAtTime(1, t + fadeIn);
  const wetSend = ctx.createGain();
  wetSend.gain.value = 0.55;
  gain.connect(o.dry);
  gain.connect(wetSend);
  wetSend.connect(o.wet);
  const sources: AudioScheduledSourceNode[] = [];
  const prog = def.progs[Math.floor(r() * def.progs.length)];

  // A pad note: two slightly detuned oscillators through a soft low-pass, slow attack and release.
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.Q.value = 0.6;
  padFilter.frequency.setValueAtTime(def.cutoff * 0.8, t);
  padFilter.frequency.linearRampToValueAtTime(def.cutoff * (1 + r() * 0.3), t + len / 2);
  padFilter.frequency.linearRampToValueAtTime(def.cutoff * 0.85, t + len + 3);
  padFilter.connect(gain);
  const pad = (midi: number, at: number, dur: number, level: number) => {
    const g = ctx.createGain();
    const atk = Math.min(2.2, dur / 3);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + atk);
    g.gain.setValueAtTime(level, at + dur);
    g.gain.linearRampToValueAtTime(0, at + dur + 2.6);
    g.connect(padFilter);
    for (const cents of [-7, 6]) {
      const osc = ctx.createOscillator();
      osc.type = def.wave;
      osc.frequency.value = hz(midi);
      osc.detune.value = cents;
      osc.connect(g);
      osc.start(at);
      osc.stop(at + dur + 2.7);
      sources.push(osc);
    }
  };
  const tone = (type: OscillatorType, freq: number, at: number, attack: number, decay: number, level: number, dest: AudioNode = gain) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    g.connect(dest);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(g);
    osc.start(at);
    osc.stop(at + attack + decay + 0.05);
    sources.push(osc);
    return osc;
  };
  const bell = (midi: number, at: number, level: number) => {
    tone('sine', hz(midi), at, 0.01, 2.6, level);
    tone('sine', hz(midi) * 2.01, at, 0.01, 0.9, level * 0.25);
  };
  const drum = (at: number, level: number, f0 = 92, f1 = 46) => {
    const osc = tone('sine', f0, at, 0.006, 0.55, level);
    osc.frequency.setValueAtTime(f0, at);
    osc.frequency.exponentialRampToValueAtTime(f1, at + 0.3);
  };

  prog.forEach((deg, ci) => {
    const at = t + ci * chordLen;
    const notes = chordNotes(def, deg, r() < 0.35);
    for (const n of notes) pad(n, at, chordLen, (LV.pad * def.pad) / Math.sqrt(notes.length / 3));
    // Bass: the chord root, one octave or two below, held as a soft sine.
    const bassNote = def.root + def.scale[deg % 7] - 24 + (def.root + def.scale[deg % 7] - 24 < 36 ? 12 : 0);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, at);
    bg.gain.linearRampToValueAtTime(LV.bass * def.bass, at + 1.2);
    bg.gain.setValueAtTime(LV.bass * def.bass, at + chordLen - 0.4);
    bg.gain.linearRampToValueAtTime(0, at + chordLen + 1.2);
    bg.connect(gain);
    const bo = ctx.createOscillator();
    bo.type = 'sine';
    bo.frequency.value = hz(bassNote);
    bo.connect(bg);
    bo.start(at);
    bo.stop(at + chordLen + 1.3);
    sources.push(bo);

    const high = notes.map((n) => n + 12);
    for (let b = 0; b < def.barsPerChord; b++) {
      const bt = at + b * bar;
      if (def.texture === 'bells' || def.texture === 'low_bells') {
        // A few bell notes per bar at seeded places (often none: space matters).
        const count = def.texture === 'low_bells' ? (r() < 0.45 ? 1 : 0) : r() < 0.25 ? 0 : r() < 0.7 ? 1 : 2;
        for (let k = 0; k < count; k++) {
          const pos = Math.floor(r() * 8) / 2;
          const n = high[Math.floor(r() * high.length)] + (def.texture === 'low_bells' ? -12 : r() < 0.3 ? 12 : 0);
          bell(n, bt + pos * beat, LV.bell * (0.6 + r() * 0.4));
        }
      } else if (def.texture === 'soft_arp') {
        for (let q = 0; q < 4; q++) if (r() < 0.6) tone('triangle', hz(high[(q + b) % high.length]), bt + q * beat, 0.02, 1.1, LV.arp * 1.2);
      } else if (def.texture === 'heartbeat') {
        drum(bt, LV.beat, 70, 40);
        drum(bt + beat * 0.45, LV.beat * 0.6, 70, 40);
        if (r() < 0.5) bell(high[Math.floor(r() * high.length)] - 12, bt + 2 * beat + Math.floor(r() * 2) * beat, LV.bell * 0.6);
      } else if (def.texture === 'war') {
        // Steady eighth-note arpeggio (seeded pattern) and low drums on beats 1 and 3.
        const pats = [[0, 1, 2, 1, 3, 2, 1, 2], [0, 2, 1, 2, 0, 2, 3, 2], [0, 1, 2, 3, 2, 1, 2, 1]];
        const pat = pats[Math.floor(r() * pats.length)];
        const arpNotes = [...notes, notes[0] + 12];
        for (let e = 0; e < 8; e++) tone('triangle', hz(arpNotes[pat[e] % arpNotes.length]), bt + e * beat * 0.5, 0.01, 0.32, LV.arp * (e % 2 ? 0.7 : 1));
        drum(bt, LV.drum);
        drum(bt + 2 * beat, LV.drum * 0.8);
        if (r() < 0.35) drum(bt + 3.5 * beat, LV.drum * 0.45);
      }
    }
  });
  return { mood, variant, start: t, end: t + len, gain, sources };
}

/** Fades a phrase out over `secs` from `at` and stops its sound sources after that. */
export function fadeOutPhrase(p: Phrase, at: number, secs: number) {
  try {
    p.gain.gain.cancelScheduledValues(at);
    p.gain.gain.setValueAtTime(p.gain.gain.value, at);
    p.gain.gain.linearRampToValueAtTime(0, at + secs);
    for (const s of p.sources) {
      try {
        s.stop(at + secs + 0.05);
      } catch {
        /* already stopped */
      }
    }
  } catch {
    /* nothing to fade */
  }
}

/** A soft reverb: a short stereo noise burst that dies away (made in code, no files). */
export function makeReverb(ctx: BaseAudioContext, seconds = 3, seed = 7): ConvolverNode {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  const r = rng(seed);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  const conv = ctx.createConvolver();
  conv.buffer = buf;
  return conv;
}
