// Rework item 11 (design v0.3 §10.3): short sound effects, synthesized in code (no audio files).

import { hz } from './music';
import { rng, type Cue } from './mood';

type Ctx = BaseAudioContext;

function env(ctx: Ctx, out: AudioNode, at: number, attack: number, decay: number, level: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(out);
  return g;
}

function osc(ctx: Ctx, out: AudioNode, type: OscillatorType, freq: number, at: number, attack: number, decay: number, level: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.connect(env(ctx, out, at, attack, decay, level));
  o.start(at);
  o.stop(at + attack + decay + 0.05);
  return o;
}

let noiseBuf: AudioBuffer | null = null;
function noise(ctx: Ctx, out: AudioNode, at: number, dur: number, level: number, filter: BiquadFilterType, f0: number, f1 = f0, q = 0.8) {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    const r = rng(99);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, at);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
  src.connect(f);
  f.connect(env(ctx, out, at, Math.min(0.02, dur / 4), dur, level));
  src.start(at);
  src.stop(at + dur + 0.1);
}

function bell(ctx: Ctx, out: AudioNode, midi: number, at: number, level: number, decay = 1.4) {
  osc(ctx, out, 'sine', hz(midi), at, 0.005, decay, level);
  osc(ctx, out, 'sine', hz(midi) * 2.76, at, 0.005, decay * 0.35, level * 0.22);
  osc(ctx, out, 'sine', hz(midi) * 5.4, at, 0.003, decay * 0.12, level * 0.08);
}

/** Plays one effect at context time `at` into `out` (the effects bus). */
export function playCue(ctx: Ctx, out: AudioNode, cue: Cue, at: number) {
  switch (cue) {
    case 'click':
      noise(ctx, out, at, 0.03, 0.05, 'bandpass', 2400, 1800, 1.2);
      osc(ctx, out, 'sine', 1250, at, 0.002, 0.04, 0.03);
      break;
    case 'confirm':
      bell(ctx, out, 76, at, 0.09, 0.6);
      bell(ctx, out, 83, at + 0.09, 0.08, 0.9);
      break;
    case 'desk':
      // A paper slide, then a small desk bell.
      noise(ctx, out, at, 0.18, 0.05, 'bandpass', 1800, 900, 0.7);
      bell(ctx, out, 81, at + 0.08, 0.1, 1.6);
      break;
    case 'desk_urgent':
      // Two strikes of a lower bell, a minor third apart: you notice it, but it does not alarm.
      bell(ctx, out, 74, at, 0.13, 1.4);
      bell(ctx, out, 77, at + 0.22, 0.13, 1.8);
      osc(ctx, out, 'triangle', hz(50), at, 0.02, 0.8, 0.06);
      break;
    case 'page':
      // Page turn: a short swish of filtered noise that rises, then a softer fall.
      noise(ctx, out, at, 0.22, 0.07, 'bandpass', 900, 3200, 0.9);
      noise(ctx, out, at + 0.16, 0.2, 0.04, 'bandpass', 2600, 1200, 0.9);
      break;
    case 'building':
      // Short positive chord, quickly arpeggiated (C major with a high octave).
      [72, 76, 79, 84].forEach((n, i) => {
        osc(ctx, out, 'triangle', hz(n), at + i * 0.07, 0.01, 1.3, 0.05);
        osc(ctx, out, 'sine', hz(n), at + i * 0.07, 0.01, 1.6, 0.04);
      });
      break;
    case 'battle_won': {
      // Low drum and an open fifth.
      const d = osc(ctx, out, 'sine', 110, at, 0.005, 0.7, 0.22);
      d.frequency.exponentialRampToValueAtTime(50, at + 0.35);
      osc(ctx, out, 'triangle', hz(50), at + 0.05, 0.05, 1.4, 0.06);
      osc(ctx, out, 'triangle', hz(57), at + 0.05, 0.05, 1.4, 0.05);
      break;
    }
    case 'battle_lost': {
      // A dull low tone that bends down a little.
      const o = osc(ctx, out, 'sine', hz(41), at, 0.08, 1.6, 0.18);
      o.frequency.linearRampToValueAtTime(hz(40), at + 1.5);
      osc(ctx, out, 'triangle', hz(44), at + 0.05, 0.1, 1.4, 0.05);
      noise(ctx, out, at, 0.5, 0.05, 'lowpass', 300, 120);
      break;
    }
    case 'strike': {
      // A distant boom: low rumble of filtered noise and a falling sine, soft.
      noise(ctx, out, at, 1.8, 0.2, 'lowpass', 220, 60, 0.7);
      const o = osc(ctx, out, 'sine', 70, at, 0.01, 1.3, 0.18);
      o.frequency.exponentialRampToValueAtTime(32, at + 1.0);
      break;
    }
    case 'sting_election':
      // Three rising notes, like a short announcement.
      [62, 66, 69].forEach((n, i) => osc(ctx, out, 'triangle', hz(n), at + i * 0.16, 0.02, 0.9 + i * 0.4, 0.07));
      bell(ctx, out, 81, at + 0.32, 0.05, 1.8);
      break;
    case 'sting_upheaval': {
      // Coup or revolution: a dark swell of a low cluster, then a drum.
      [38, 44, 45].forEach((n) => {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.06, at + 0.6);
        g.gain.linearRampToValueAtTime(0, at + 2.2);
        g.connect(out);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(n);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 500;
        o.connect(f);
        f.connect(g);
        o.start(at);
        o.stop(at + 2.3);
      });
      const d = osc(ctx, out, 'sine', 95, at + 0.6, 0.005, 0.8, 0.2);
      d.frequency.exponentialRampToValueAtTime(42, at + 0.95);
      break;
    }
  }
}
