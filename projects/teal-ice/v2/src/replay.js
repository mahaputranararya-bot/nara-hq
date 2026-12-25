// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/replay.js
// =====================================================================
//  What this file does:
//    The GOAL REPLAY, like on TV: after every goal, before the next
//    faceoff, the last few seconds before the goal play again in SLOW
//    MOTION from a low camera by the glass. SPACE (or Enter) skips it.
//
//    HOW IT WORKS
//    - RECORDING: after every game step, the positions, speeds and a
//      few pose numbers (shot charge, skid...) of all 12 players and the
//      puck are written into a small "ring buffer" that keeps the last 7
//      seconds (old steps are written over). Shots, passes and saves are
//      remembered too, so the players swing their sticks in the replay.
//      That is about 400 KB of numbers: tiny.
//    - PLAYBACK: the match WAITS (exactly like a pause: no game steps
//      happen). Each frame, the recorded step for "now" is copied onto
//      the players for drawing, the picture is drawn (3D or Classic 2D),
//      and then every number is put back exactly as it was. So the
//      replay can never change the match.
//    - A teal "stinger" wipes across the screen at the start and end,
//      and a red REPLAY bug sits in the corner.
//
//  Provides: REPLAY, NHL.replay, recordReplayStep, drawReplayFrame,
//            updateReplayKeys, replayActive
//  Needs:    game, CONFIG, NHL.events, draw3d / draw2d, ctx / drawText,
//            resetAnimations (animate.js), resetCamera3d (camera.js),
//            confirmPressed, releaseAllKeys (input.js)
// =====================================================================

'use strict';

const REPLAY = {
  KEEP: 7,            // seconds kept in the recording
  BEFORE: 2.8,        // seconds of play before the goal shown in the replay...
  AFTER: 0.6,         // ...and after it
  SPEED: 0.5,         // slow motion (0.5 = half speed)
  STINGER: 0.42,      // seconds for the teal wipe at the start and the end
  ON: true,           // false = no replays
};

// What is recorded per body, per step
const SKATER_FIELDS = ['x', 'y', 'vx', 'vy', 'facing', 'charge', 'skid', 'moveX', 'moveY', 'burstTimer',
  'downTimer', 'downX', 'downY', 'shield', 'pokeTimer', 'windup', 'blocking', 'guard'];
const GOALIE_FIELDS = ['x', 'y', 'vx', 'vy', 'facing', 'down', 'limb', 'low', 'readHeight', 'shotComing', 'stuck'];
const PUCK_FIELDS = ['x', 'y', 'vx', 'vy', 'z'];

const replay = {
  frames: null,       // Float32Array ring buffer
  size: 0,            // numbers per step
  cap: 0,             // steps kept
  count: 0,           // steps recorded since the match started
  events: [],         // { step, kind, index, power, team }
  goalStep: -1,
  lineUp: 0,          // the step of the last faceoff: no replay goes back over it (everybody would jump)
  pending: false,     // a goal happened: replay before the next faceoff
  active: false,
  from: 0,            // first and last step shown
  to: 0,
  t: 0,               // seconds of replay footage shown so far
  realT: 0,           // real seconds since the replay started
  lastStep: -1,       // the last step whose events were played
  outro: -1,          // real seconds left of the closing wipe (after the replay)
  saved: null,        // the live numbers, put back after drawing
};
NHL.replay = replay;

function replayActive() {
  return replay.active;
}

function bodyCountOk() {
  return game.everyone.length + game.goalies.length > 0 && game.puck;
}

// Make (or remake) the buffer for this match's number of players
function setupRecording() {
  const n = game.everyone.length * (SKATER_FIELDS.length + 1) + game.goalies.length * GOALIE_FIELDS.length + PUCK_FIELDS.length + 3;
  replay.size = n;
  replay.cap = Math.round(REPLAY.KEEP * CONFIG.SIM_RATE);
  replay.frames = new Float32Array(n * replay.cap);
  replay.count = 0;
  replay.events = [];
  replay.goalStep = -1;
  replay.lineUp = 0;
  replay.pending = false;
  replay.active = false;
  replay.outro = -1;
}

// After every game step of the match (ui/screens.js)
function recordReplayStep() {
  if (!REPLAY.ON || replay.active || !bodyCountOk()) return;
  if (!replay.frames || replay.size === 0) setupRecording();
  const f = replay.frames;
  let k = (replay.count % replay.cap) * replay.size;
  for (const s of game.everyone) {
    for (const name of SKATER_FIELDS) f[k++] = s[name] || 0;
    f[k++] = s.charging ? 1 : 0;
  }
  for (const g of game.goalies) {
    for (const name of GOALIE_FIELDS) f[k++] = g[name] || 0;
  }
  const p = game.puck;
  for (const name of PUCK_FIELDS) f[k++] = p[name] || 0;
  f[k++] = p.carrier ? game.everyone.indexOf(p.carrier) : -1;
  f[k++] = game.phase === 'goal' ? 1 : 0;
  f[k++] = game.time;
  replay.count += 1;
  // forget events that fell out of the buffer
  if (replay.events.length > 200) {
    const oldest = replay.count - replay.cap;
    replay.events = replay.events.filter(function (e) { return e.step >= oldest; });
  }
}

// Copy recorded step i onto the game objects (after saving the live numbers)
function applyStep(i) {
  const f = replay.frames;
  let k = (i % replay.cap) * replay.size;
  for (const s of game.everyone) {
    for (const name of SKATER_FIELDS) s[name] = f[k++];
    s.charging = f[k++] > 0.5;
  }
  for (const g of game.goalies) {
    for (const name of GOALIE_FIELDS) g[name] = f[k++];
  }
  const p = game.puck;
  for (const name of PUCK_FIELDS) p[name] = f[k++];
  const carrier = f[k++];
  p.carrier = carrier >= 0 ? game.everyone[carrier] : null;
  game.phase = f[k++] > 0.5 ? 'goal' : 'live';
  game.time = f[k++];
}

// Save / restore every number the replay touches
const SAVE_SKATER = SKATER_FIELDS.concat(['px', 'py', 'pfacing', 'charging']);
const SAVE_GOALIE = GOALIE_FIELDS.concat(['px', 'py']);
const SAVE_PUCK = PUCK_FIELDS.concat(['px', 'py', 'pz', 'carrier']);
function saveLive() {
  replay.saved = {
    skaters: game.everyone.map(function (s) { return SAVE_SKATER.map(function (n) { return s[n]; }); }),
    goalies: game.goalies.map(function (g) { return SAVE_GOALIE.map(function (n) { return g[n]; }); }),
    puck: SAVE_PUCK.map(function (n) { return game.puck[n]; }),
    phase: game.phase,
    time: game.time,
  };
}
function restoreLive() {
  const sv = replay.saved;
  game.everyone.forEach(function (s, i) { SAVE_SKATER.forEach(function (n, k) { s[n] = sv.skaters[i][k]; }); });
  game.goalies.forEach(function (g, i) { SAVE_GOALIE.forEach(function (n, k) { g[n] = sv.goalies[i][k]; }); });
  SAVE_PUCK.forEach(function (n, k) { game.puck[n] = sv.puck[k]; });
  game.phase = sv.phase;
  game.time = sv.time;
}

function startReplay() {
  const first = Math.max(replay.count - replay.cap + 1, replay.lineUp, replay.goalStep - Math.round(REPLAY.BEFORE * CONFIG.SIM_RATE));
  const last = Math.min(replay.count - 1, replay.goalStep + Math.round(REPLAY.AFTER * CONFIG.SIM_RATE));
  if (last - first < 30) return;
  replay.from = first;
  replay.to = last;
  replay.t = 0;
  replay.realT = 0;
  replay.lastStep = first - 1;
  replay.camReady = false;
  replay.angle = typeof pickReplayAngle === 'function' ? pickReplayAngle(first, last) : 'glass';
  replay.active = true;
  replay.outro = -1;
  if (typeof resetAnimations === 'function' && typeof players3d !== 'undefined') resetAnimations();
  NHL.events.emit('replayStart', {});
}

function endReplay() {
  if (!replay.active) return;
  replay.active = false;
  replay.outro = REPLAY.STINGER;
  if (typeof resetAnimations === 'function' && typeof players3d !== 'undefined') resetAnimations();
  if (typeof resetCamera3d === 'function' && NHL.r3d && NHL.r3d.ready) resetCamera3d();
  releaseAllKeys();   // the SPACE that skipped must not start a shot
  NHL.events.emit('replayEnd', {});
}

// Called by ui/screens.js instead of the match step while the replay runs
function updateReplayKeys() {
  if (confirmPressed() || wasPressed('Escape')) endReplay();
}

// Shots, passes and saves inside the replay: the players swing their sticks again
function playReplayEvents(upTo) {
  for (const e of replay.events) {
    if (e.step <= replay.lastStep || e.step > upTo) continue;
    if (e.kind === 'shot' && typeof animShot === 'function') animShot({ skater: game.everyone[e.index], team: e.team, power: e.power });
    if (e.kind === 'pass' && typeof animPass === 'function') animPass({ from: game.everyone[e.index] });
    if (e.kind === 'save' && typeof animSave === 'function') animSave({ goalie: game.goalies[e.index] });
  }
  replay.lastStep = upTo;
}

// Draw one replay frame (views.js calls this instead of the normal frame)
function drawReplayFrame(dt, drawScene) {
  if (replay.free) {   // the free-camera instant replay (replaycam.js)
    drawFreeReplayFrame(dt, drawScene);
    return;
  }
  const paused = game.paused;
  const realDt = paused ? 0 : dt;
  replay.realT += realDt;
  // Hold still while the opening wipe covers the screen, then play slowly
  if (replay.realT > REPLAY.STINGER * 0.5) replay.t += realDt * REPLAY.SPEED;
  const pos = replay.from + replay.t * CONFIG.SIM_RATE;
  const i0 = Math.min(replay.to, Math.floor(pos));
  const i1 = Math.min(replay.to, i0 + 1);
  saveLive();
  try {
    // previous step -> px/py, this step -> x/y, so the normal blending works
    applyStep(i0);
    for (const s of game.everyone) { s.px = s.x; s.py = s.y; s.pfacing = s.facing; }
    for (const g of game.goalies) { g.px = g.x; g.py = g.y; }
    game.puck.px = game.puck.x;
    game.puck.py = game.puck.y;
    applyStep(i1);
    playReplayEvents(i0);
    drawScene(pos - i0, realDt * REPLAY.SPEED);
  } finally {
    restoreLive();
  }
  drawReplayOverlay();
  if (pos >= replay.to) endReplay();
}

// The teal wipe: a slanted band that covers the screen and slides away.
// cover: 0 = off to the left, 1 = covering everything, 2 = gone to the right
function drawStinger(cover) {
  if (cover <= 0 || cover >= 2) return;
  const slant = 260;
  const w = VIEW_RIGHT - VIEW_LEFT + slant;
  const left = VIEW_LEFT + (cover - 1) * w;           // band from left..left+w
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left, 0);
  ctx.lineTo(left + w, 0);
  ctx.lineTo(left + w - slant, VIEW_H);
  ctx.lineTo(left - slant, VIEW_H);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  g.addColorStop(0, COLORS.tealDark);
  g.addColorStop(0.5, COLORS.teal);
  g.addColorStop(1, COLORS.tealDark);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(left - slant, VIEW_H * 0.62, w + slant, 8);
  drawBigText('NHL 27', VIEW_W / 2 + (cover - 1) * 120, VIEW_H / 2 - 20, 96, COLORS.white);
  drawText('REPLAY', VIEW_W / 2 + (cover - 1) * 60, VIEW_H / 2 + 52, 34, '#0b0f10');
  ctx.restore();
}

function drawReplayOverlay() {
  if (!phoneOn()) drawReplayBug();   // (on a phone: part of the page with the SKIP button, src/phone/pages.js)
  // Opening wipe
  const s = replay.realT / REPLAY.STINGER;
  if (s < 2) drawStinger(Math.min(2, s * 2));
  // Closing wipe starts just before the end
  const left = (replay.to - (replay.from + replay.t * CONFIG.SIM_RATE)) / CONFIG.SIM_RATE / REPLAY.SPEED;
  if (left < REPLAY.STINGER * 0.5) drawStinger(1 - left / (REPLAY.STINGER * 0.5));
}

// The REPLAY bug, top right, with a blinking red dot, and the SKIP button
function drawReplayBug() {
  const x = VIEW_W - 210;
  const y = 18;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(x + 3, y + 4, 188, 40);
  ctx.fillStyle = 'rgba(8, 14, 16, 0.9)';
  ctx.fillRect(x, y, 188, 40);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(x, y + 40, 188, 3);
  if (Math.floor(replay.realT * 2) % 2 === 0) {
    ctx.fillStyle = '#e8202a';
    ctx.beginPath();
    ctx.arc(x + 24, y + 20, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  drawText('REPLAY', x + 104, y + 21, 24, COLORS.white);
  ctx.fillStyle = 'rgba(8, 14, 16, 0.7)';
  ctx.fillRect(x, y + 48, 188, 22);
  const angleName = typeof REPLAY_ANGLES !== 'undefined' && REPLAY_ANGLES[replay.angle] ? REPLAY_ANGLES[replay.angle].label : '';
  drawText(angleName, x + 94, y + 59, 14, '#9fc7cc', 'center', FONT_TEXT);
  if (!game.paused) drawButton('skip', x - 150, y, 140, 40, 'SKIP', endReplay, { key: 'SPACE', size: 17 });
}

// After the replay: the closing wipe slides away over the live picture
function drawReplayOutro(dt) {
  if (replay.outro <= 0) return;
  replay.outro -= dt;
  drawStinger(1 + (1 - Math.max(0, replay.outro) / REPLAY.STINGER));
}

// ---------------------------------------------------------------------
//  EVENTS
// ---------------------------------------------------------------------
NHL.events.on('gameStart', setupRecording);
NHL.events.on('shot', function (e) {
  replay.events.push({ step: replay.count, kind: 'shot', index: game.everyone.indexOf(e.skater), team: e.team, power: e.power });
});
NHL.events.on('pass', function (e) {
  const i = game.everyone.indexOf(e.from);
  if (i >= 0) replay.events.push({ step: replay.count, kind: 'pass', index: i });
});
NHL.events.on('save', function (e) {
  replay.events.push({ step: replay.count, kind: 'save', index: game.goalies.indexOf(e.goalie) });
});
NHL.events.on('goal', function () {
  replay.goalStep = replay.count;
  replay.pending = REPLAY.ON;
});
NHL.events.on('faceoff', function () {
  if (replay.pending && game.screen === 'play') {
    replay.pending = false;
    startReplay();
  }
  replay.lineUp = replay.count;
});
NHL.events.on('screenChange', function (e) {
  if (e.to !== 'play') {
    replay.active = false;
    replay.pending = false;
    replay.outro = -1;
  }
});
