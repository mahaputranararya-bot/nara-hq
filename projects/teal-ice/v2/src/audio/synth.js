// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/audio/synth.js
// =====================================================================
//  What this file does:
//    Sets up the browser's sound system (the Web Audio API) and gives
//    two building blocks that every sound is made from:
//      playTone()  - one wave (a beep, a hum, a note)
//      playNoise() - a short burst of filtered noise (clicks, thuds)
//    No sound files are needed: every sound is made from maths.
//
//    Browsers block sound until the player presses something, so the
//    sound system starts on the first key press or click. Everything is
//    wrapped in try/catch: if sound is blocked or broken, the game just
//    stays quiet.
//
//    Phase 4 will grow this into a full mixer (music / SFX / crowd
//    volumes, arena echo, custom sound files).
//
//  Provides: NHL.audio, unlockAudio, toggleMute, soundReady,
//            playTone, playNoise
//  Needs:    CONFIG (VOLUME), NHL.events ('muteToggle')
// =====================================================================

'use strict';

const audio = {
  ctx: null,      // the AudioContext (created on the first key press)
  master: null,   // master volume, everything plays through this
  noise: null,    // one second of white noise, reused for clicks and thuds
  muted: false,
  lastThud: 0,    // so a puck rattling along the boards doesn't spam thuds
};
NHL.audio = audio;

function unlockAudio() {
  try {
    if (!audio.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audio.ctx = new AudioCtx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : CONFIG.VOLUME;
      audio.master.connect(audio.ctx.destination);
      audio.noise = makeNoiseBuffer();
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
  } catch (err) {
    audio.ctx = null;   // no sound, but the game keeps going
  }
}
window.addEventListener('keydown', unlockAudio);
window.addEventListener('pointerdown', unlockAudio);

function toggleMute() {
  audio.muted = !audio.muted;
  try {
    if (audio.master) audio.master.gain.value = audio.muted ? 0 : CONFIG.VOLUME;
  } catch (err) { /* ignore */ }
}
NHL.events.on('muteToggle', toggleMute);

function soundReady() {
  return audio.ctx !== null && audio.ctx.state === 'running' && !audio.muted;
}

function makeNoiseBuffer() {
  const length = audio.ctx.sampleRate;
  const buffer = audio.ctx.createBuffer(1, length, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Play one wave: type 'sine'/'square'/'sawtooth'/'triangle', a frequency,
// when to start (seconds from now), how long, and how loud.
function playTone(type, freq, start, duration, volume, endFreq) {
  const t = audio.ctx.currentTime + start;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);       // fade in fast
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);   // then fade out
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

// A short burst of noise through a filter: clicks, thuds, scrapes.
function playNoise(filterType, filterFreq, duration, volume) {
  const t = audio.ctx.currentTime;
  const src = audio.ctx.createBufferSource();
  src.buffer = audio.noise;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  const gain = audio.ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + duration + 0.05);
}
