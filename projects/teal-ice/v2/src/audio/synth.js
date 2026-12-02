// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/audio/synth.js
// =====================================================================
//  What this file does:
//    The SOUND SYSTEM's engine room (the browser's Web Audio API). No
//    sound files are needed: every sound is made from maths. It has:
//
//    1. THE MIXER, like the desk at a real arena:
//         music bus --+
//         sfx bus   --+--> master volume --> limiter --> soft clipper --> speakers
//         crowd bus --+         ^
//              \ \ \___ some of each bus also goes into the ARENA ECHO
//               (reverb: a recipe for how a big hall rings, made from
//               noise that fades out over about 2.4 seconds)
//       - The LIMITER (a "compressor") turns the sound down for a
//         moment when lots of loud things happen at once (goal horn +
//         roar + song), and the SOFT CLIPPER rounds off anything left,
//         so it never crackles and never goes past full volume.
//       - Volumes: Master / Music / SFX / Crowd, saved in the browser
//         (sound settings: O on the title screen, src/ui/soundmenu.js).
//
//    2. THE SOUND LIST ("registry"). Every sound has a NAME, like
//       'goal_horn' or 'post_ping'. registerSound() adds one: which bus
//       it plays on and the recipe that makes it. playSound(name) plays
//       it, unless you loaded your own file for that name (custom.js):
//       then your file plays instead.
//
//    3. BUILDING BLOCKS for recipes: a tone (one wave), a noise burst
//       through a filter, and a few helpers.
//
//    4. LEFT AND RIGHT. Game sounds that happen somewhere on the ice
//       (a shot, a board hit, a post...) come from that side of the
//       screen: left speaker for the left of the picture, right for the
//       right ("stereo panning"). Pass options.x = the game x.
//
//    5. RATE LIMITS. In 5 vs 5 some events happen 60-270 times a game
//       (pass, pickup, steal, burst). Each sound can have a minimum gap,
//       and the small frequent ones share a budget per second, so the
//       game never turns into a clicking machine.
//
//    Recipes are written as recipe(mixer, when, options), so the SAME
//    recipe can play live or be rendered silently by a test
//    (OfflineAudioContext) to check it is not silent, has no broken
//    numbers and never clips.
//
//    Browsers block sound until the player presses something, so the
//    sound system starts on the first key press or click. Everything is
//    wrapped in try/catch: if sound is blocked or broken, the game just
//    stays quiet.
//
//  Provides: NHL.audio (= audio), MIX, SOUNDS, registerSound,
//            buildMixer, pannedMixer, unlockAudio, toggleMute, soundReady,
//            playSound, setVolume, mixTone, mixNoise, mixGain, envelope,
//            soundAllowed
//  Needs:    CONFIG (VOLUME), NHL.events ('muteToggle')
// =====================================================================

'use strict';

const MIX = {
  ECHO_SECONDS: 2.4,          // how long the arena keeps ringing
  ECHO_SEND: { music: 0.14, sfx: 0.2, crowd: 0.32 },   // how much of each bus goes into the echo
  ECHO_RETURN: 0.55,          // how loud the echo comes back
  LIMIT_AT: -9,               // the limiter starts working at this level (dB below full)
  FREQUENT_PER_SECOND: 9,     // budget for small frequent sounds (pass, pickup, steal, burst)
  SAVE_KEY: 'nhl27-firas-volumes',
};

const audio = {
  ctx: null,       // the AudioContext (created on the first key press)
  mix: null,       // the mixer (buses, echo, limiter) for that context
  muted: false,
  volumes: { master: 0.85, music: 0.6, sfx: 0.85, crowd: 0.7 },   // 0..1 each
  custom: {},      // name -> AudioBuffer: your own sound files (custom.js)
  lastPlayed: {},  // name -> time it last played (rate limits)
  frequent: [],    // times of recent frequent sounds (the shared budget)
};
NHL.audio = audio;

// The list of every sound: name -> { bus, label, make(mixer, when, options), gap, frequent, loop }
const SOUNDS = {};

// Add a sound to the list.
//   name:  short id ('goal_horn'); custom files use the same name
//   info:  { bus: 'sfx' | 'crowd' | 'music', label: 'Goal horn',
//            make: function (m, when, options) {...}, gap: seconds, frequent: true/false,
//            test: { options to use in the sound test } }
function registerSound(name, info) {
  SOUNDS[name] = info;
}

// ---------------------------------------------------------------------
//  THE MIXER
// ---------------------------------------------------------------------
// Builds the mixer on any audio context (live or offline for tests).
function buildMixer(ctx) {
  const m = { ctx: ctx };
  m.noise = makeNoiseBuffer(ctx, 2);
  m.master = ctx.createGain();
  // Limiter: a fast, strong compressor...
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = MIX.LIMIT_AT;
  limiter.knee.value = 6;
  limiter.ratio.value = 14;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.22;
  // ...then a soft clipper: whatever comes in, what goes out stays below 0.98
  const clipper = ctx.createWaveShaper();
  clipper.curve = softClipCurve();
  m.master.connect(limiter);
  limiter.connect(clipper);
  clipper.connect(ctx.destination);
  m.limiter = limiter;
  // The arena echo
  m.echo = ctx.createConvolver();
  m.echo.buffer = makeArenaEcho(ctx, MIX.ECHO_SECONDS);
  const echoReturn = ctx.createGain();
  echoReturn.gain.value = MIX.ECHO_RETURN;
  m.echo.connect(echoReturn);
  echoReturn.connect(m.master);
  // The three buses
  for (const bus of ['music', 'sfx', 'crowd']) {
    const g = ctx.createGain();
    g.connect(m.master);
    const send = ctx.createGain();
    send.gain.value = MIX.ECHO_SEND[bus];
    g.connect(send);
    send.connect(m.echo);
    m[bus] = g;
  }
  return m;
}

// The soft clipper's shape: gentle near zero, flattening out at 0.98
function softClipCurve() {
  const n = 2048;
  const curve = new Float32Array(n);
  const k = 1.6;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = 0.98 * Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
}

// Random noise ("shhh"), the raw material for clicks, thuds, crowds
function makeNoiseBuffer(ctx, seconds) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// How a big arena rings: two channels (left/right slightly different, so
// it sounds wide) of noise that fades out, darker as it fades, with a
// few early bounces off the nearby walls.
function makeArenaEcho(ctx, seconds) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const fade = Math.pow(1 - i / length, 2.2) * Math.exp(-t * 1.4);
      // darker over time: blend toward a smoothed (low) version of the noise
      const white = Math.random() * 2 - 1;
      low += (white - low) * (0.5 - 0.42 * Math.min(1, t / seconds));
      data[i] = low * fade * 0.6;
    }
    // early bounces (the walls and the glass)
    for (const [ms, amp] of [[23, 0.5], [41, 0.35], [67, 0.28], [97, 0.2]]) {
      const at = Math.floor((ms + ch * 3) / 1000 * rate);
      if (at < length) data[at] += amp * (ch ? -1 : 1);
    }
  }
  return buffer;
}

// ---------------------------------------------------------------------
//  STARTING, MUTING, VOLUMES
// ---------------------------------------------------------------------
function loadVolumes() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(MIX.SAVE_KEY) || 'null');
    if (saved) {
      for (const k of Object.keys(audio.volumes)) {
        if (typeof saved[k] === 'number' && saved[k] >= 0 && saved[k] <= 1) audio.volumes[k] = saved[k];
      }
      audio.muted = !!saved.muted;
    }
  } catch (err) { /* nothing saved, or saving is blocked */ }
}

function saveVolumes() {
  try {
    window.localStorage.setItem(MIX.SAVE_KEY, JSON.stringify(Object.assign({ muted: audio.muted }, audio.volumes)));
  } catch (err) { /* blocked: fine */ }
}

// Put the volumes (and mute) onto the mixer
function applyVolumes() {
  const m = audio.mix;
  if (!m) return;
  const t = audio.ctx.currentTime;
  m.master.gain.setTargetAtTime(audio.muted ? 0 : CONFIG.VOLUME * audio.volumes.master * 1.4, t, 0.02);
  m.music.gain.setTargetAtTime(audio.volumes.music, t, 0.02);
  m.sfx.gain.setTargetAtTime(audio.volumes.sfx, t, 0.02);
  m.crowd.gain.setTargetAtTime(audio.volumes.crowd, t, 0.02);
}

// name: 'master' | 'music' | 'sfx' | 'crowd', value 0..1
function setVolume(name, value) {
  audio.volumes[name] = Math.max(0, Math.min(1, value));
  applyVolumes();
  saveVolumes();
}

function unlockAudio() {
  try {
    if (!audio.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audio.ctx = new AudioCtx();
      audio.mix = buildMixer(audio.ctx);
      applyVolumes();
      NHL.events.emit('audioStart');
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
  } catch (err) {
    audio.ctx = null;   // no sound, but the game keeps going
    audio.mix = null;
  }
}
window.addEventListener('keydown', unlockAudio);
window.addEventListener('pointerdown', unlockAudio);

function toggleMute() {
  audio.muted = !audio.muted;
  try { applyVolumes(); } catch (err) { /* ignore */ }
  saveVolumes();
}
NHL.events.on('muteToggle', toggleMute);

function soundReady() {
  return audio.ctx !== null && audio.mix !== null && audio.ctx.state === 'running' && !audio.muted;
}

// ---------------------------------------------------------------------
//  PLAYING A SOUND BY NAME (with rate limits and custom files)
// ---------------------------------------------------------------------
// May this sound play now? (minimum gap, and the shared budget)
function soundAllowed(name, info, now) {
  const gap = info.gap || 0;
  if (gap && now - (audio.lastPlayed[name] || -99) < gap) return false;
  if (info.frequent) {
    while (audio.frequent.length && now - audio.frequent[0] > 1) audio.frequent.shift();
    if (audio.frequent.length >= MIX.FREQUENT_PER_SECOND) return false;
    audio.frequent.push(now);
  }
  audio.lastPlayed[name] = now;
  return true;
}

// Play a sound from the list. options: passed to the recipe (power, etc.)
// Returns what the recipe returns (some return a handle to stop it),
// true if it played without one, or null if it didn't play.
function playSound(name, options, delay) {
  try {
    if (!soundReady()) return null;
    const info = SOUNDS[name];
    if (!info) return null;
    const now = audio.ctx.currentTime;
    if (!soundAllowed(name, info, now)) return null;
    const when = now + (delay || 0) + 0.005;
    const custom = audio.custom[name];
    const mixer = pannedMixer(audio.mix, info.bus, options);
    if (custom) return playBuffer(mixer, info.bus, custom, when, (options && options.volume) || 1, info.loop);
    return info.make(mixer, when, options || {}) || true;   // true = it played
  } catch (err) {
    return null;   // a broken sound never stops the game
  }
}

// LEFT AND RIGHT: if the sound has a place on the ice (options.x), give
// the recipe a copy of the mixer whose bus goes through a "panner"
// first. In 3D the middle of the screen is where the camera looks; in
// the Classic 2D view it is centre ice.
function pannedMixer(m, bus, options) {
  if (!options || typeof options.x !== 'number' || bus !== 'sfx' || !m.ctx.createStereoPanner) return m;
  const middle = (NHL.views && NHL.views.mode === '3d' && typeof broadcastCam !== 'undefined') ? broadcastCam.x : 0;
  const width = NHL.views && NHL.views.mode === '3d' ? 18 : 32;
  const panner = m.ctx.createStereoPanner();
  panner.pan.value = Math.max(-0.75, Math.min(0.75, (options.x - middle) / width));
  panner.connect(m.sfx);
  const copy = Object.create(m);
  copy.sfx = panner;
  return copy;
}

// Play a loaded file (your own sound). Loops if the sound is a loop.
function playBuffer(m, bus, buffer, when, volume, loop) {
  const src = m.ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = !!loop;
  const g = mixGain(m, volume, bus);
  src.connect(g);
  src.start(when);
  return { stop: function (at) { try { src.stop(at || 0); } catch (err) { /* already stopped */ } }, gain: g, custom: true };
}

// ---------------------------------------------------------------------
//  BUILDING BLOCKS for recipes
// ---------------------------------------------------------------------
// A volume knob connected to a bus (or to another node)
function mixGain(m, volume, to) {
  const g = m.ctx.createGain();
  g.gain.value = volume;
  g.connect(typeof to === 'string' ? m[to] : to);
  return g;
}

// Shape a volume over time: quick rise to "peak", hold, then fade out.
function envelope(param, when, attack, hold, release, peak) {
  param.setValueAtTime(0.0001, when);
  param.exponentialRampToValueAtTime(peak, when + Math.max(0.001, attack));
  param.setValueAtTime(peak, when + attack + hold);
  param.exponentialRampToValueAtTime(0.0001, when + attack + hold + Math.max(0.005, release));
}

// One wave: type 'sine' / 'square' / 'sawtooth' / 'triangle'.
// Slides to endFreq if given. "to" = a bus name or a node.
function mixTone(m, to, type, freq, when, duration, volume, endFreq) {
  const osc = m.ctx.createOscillator();
  const g = m.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, when);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, when + duration);
  envelope(g.gain, when, 0.008, 0, duration, volume);
  osc.connect(g);
  g.connect(typeof to === 'string' ? m[to] : to);
  osc.start(when);
  osc.stop(when + duration + 0.05);
  return osc;
}

// A burst of noise through a filter ('lowpass', 'highpass', 'bandpass'):
// clicks, thuds, scrapes, swishes. q = how narrow the filter is.
function mixNoise(m, to, filterType, freq, when, duration, volume, q, endFreq) {
  const src = m.ctx.createBufferSource();
  src.buffer = m.noise;
  const filter = m.ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, when);
  if (endFreq) filter.frequency.exponentialRampToValueAtTime(endFreq, when + duration);
  if (q) filter.Q.value = q;
  const g = m.ctx.createGain();
  envelope(g.gain, when, 0.003, 0, duration, volume);
  src.connect(filter);
  filter.connect(g);
  g.connect(typeof to === 'string' ? m[to] : to);
  src.start(when, Math.random() * 1.2);
  src.stop(when + duration + 0.05);
  return src;
}

loadVolumes();
