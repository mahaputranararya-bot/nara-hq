// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/audio/sfx.js
// =====================================================================
//  What this file does:
//    The game's sounds (the same ones as v1) and, at the bottom, which
//    event plays which sound.
//
//    The game logic never calls these functions. It only announces
//    events (see src/events.js), and this file listens. So adding or
//    swapping a sound never touches the game logic.
//
//  Provides: playGoalHorn, playWhistle, playBuzzer, playPuckHit,
//            playBoardThud, playPostDing, playRivalGoal, playMenuBlip
//  Needs:    audio / soundReady / playTone / playNoise (synth.js),
//            clamp (helpers.js), NHL.events
// =====================================================================

'use strict';

// The goal horn: buzzy notes played together (a chord), through a
// filter to soften it, with a loud ~1.3 second envelope.
function playGoalHorn() {
  try {
    if (!soundReady()) return;
    const t = audio.ctx.currentTime;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.06);   // attack
    gain.gain.setValueAtTime(0.5, t + 1.0);                  // hold
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);// release
    filter.connect(gain);
    gain.connect(audio.master);
    for (const freq of [155.6, 196.0, 233.1, 311.1]) {       // an E-flat major chord
      for (const detune of [-6, 6]) {                         // two slightly different copies = fuller sound
        const osc = audio.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + 1.4);
      }
    }
  } catch (err) { /* no sound */ }
}

// Referee whistle for the faceoff: a high note that wobbles fast
function playWhistle() {
  try {
    if (!soundReady()) return;
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const wobble = audio.ctx.createOscillator();
    const wobbleAmount = audio.ctx.createGain();
    const gain = audio.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 2900;
    wobble.frequency.value = 38;
    wobbleAmount.gain.value = 140;
    wobble.connect(wobbleAmount);
    wobbleAmount.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    gain.gain.setValueAtTime(0.18, t + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    wobble.start(t);
    osc.stop(t + 0.45);
    wobble.stop(t + 0.45);
  } catch (err) { /* no sound */ }
}

// End-of-period buzzer
function playBuzzer() {
  try {
    if (!soundReady()) return;
    playTone('square', 110, 0, 1.1, 0.16);
    playTone('square', 165, 0, 1.1, 0.1);
  } catch (err) { /* no sound */ }
}

// Stick hits the puck: a sharp click. power 0..1 makes it louder.
function playPuckHit(power) {
  try {
    if (!soundReady()) return;
    playNoise('bandpass', 2400, 0.05, 0.25 + power * 0.45);
    playTone('triangle', 700 + power * 500, 0, 0.05, 0.12 + power * 0.15);
  } catch (err) { /* no sound */ }
}

// Puck slams into the boards (or a goalie's pads): a low thud, louder
// for harder hits. impact is in metres per second.
function playBoardThud(impact) {
  try {
    if (!soundReady() || impact < 7.8) return;   // too soft to hear
    if (audio.ctx.currentTime - audio.lastThud < 0.08) return;
    audio.lastThud = audio.ctx.currentTime;
    const loud = clamp(impact / 62, 0.1, 1);
    playTone('sine', 95, 0, 0.16, 0.35 * loud, 60);
    playNoise('lowpass', 500, 0.1, 0.3 * loud);
  } catch (err) { /* no sound */ }
}

// Puck rings off the metal post: "ding!"
function playPostDing() {
  try {
    if (!soundReady()) return;
    playTone('sine', 1760, 0, 0.5, 0.2);
    playTone('sine', 2637, 0, 0.35, 0.1);
  } catch (err) { /* no sound */ }
}

// The rival scored: two sad falling notes
function playRivalGoal() {
  try {
    if (!soundReady()) return;
    playTone('triangle', 392, 0, 0.25, 0.25);
    playTone('triangle', 294, 0.22, 0.4, 0.25);
  } catch (err) { /* no sound */ }
}

// Little blips for the menus
function playMenuBlip(confirm) {
  try {
    if (!soundReady()) return;
    playTone('square', confirm ? 880 : 620, 0, confirm ? 0.12 : 0.06, 0.08);
  } catch (err) { /* no sound */ }
}


// ---------------------------------------------------------------------
//  WHICH EVENT PLAYS WHICH SOUND
// ---------------------------------------------------------------------
NHL.events.on('goal', function (e) {
  if (e.team === 0) playGoalHorn();   // Sharks goal!
  else playRivalGoal();
});
NHL.events.on('puckDrop', playWhistle);
NHL.events.on('periodEnd', playBuzzer);
NHL.events.on('puckHit', function (e) { playPuckHit(e.power); });
NHL.events.on('boardHit', function (e) { playBoardThud(e.impact); });
NHL.events.on('save', function (e) { playBoardThud(e.speed * 0.8); });   // the thump of puck on pads
NHL.events.on('post', function (e) {
  if (e.impact > 10.4) playPostDing();   // only a real hit rings
});
NHL.events.on('menuMove', function () { playMenuBlip(false); });
NHL.events.on('menuBack', function () { playMenuBlip(false); });
NHL.events.on('menuSelect', function () { playMenuBlip(true); });
