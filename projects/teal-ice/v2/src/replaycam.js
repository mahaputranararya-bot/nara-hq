// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/replaycam.js
// =====================================================================
//  What this file does:
//    Two things for replays (the recording itself is in replay.js):
//
//    1. THE BEST ANGLE FOR THE GOAL REPLAY
//       Before a goal replay starts, four TV camera spots are tried on
//       the recorded seconds: BY THE GLASS (low on the near side),
//       REVERSE ANGLE (low on the far side), BEHIND THE NET (high behind
//       the glass at the end) and HIGH SLOT CAM (up above the play).
//       For each one we check, every few steps, whether a player stands
//       between the camera and the puck (blocking the view), counting
//       the last second before the goal three times. The spot with the
//       clearest view wins (small tie-break: the usual glass camera
//       first). The name of the angle shows in the REPLAY bug.
//
//    2. THE FREE-CAMERA INSTANT REPLAY (pause menu > INSTANT REPLAY)
//       The last 7 seconds of the match, with a camera YOU move:
//         A / D or Left / Right   orbit around the puck
//         W / S or Up / Down      camera higher / lower
//         Q / E or mouse wheel    zoom in / out
//         mouse drag              orbit and tilt (not on a button)
//         mouse on the timeline   jump to that moment
//         SPACE                   play / pause
//         , and .                 one step back / forward (pauses)
//         R                       rewind (play backwards); R again = forwards
//         1 2 3 4                 speed: normal, 1/2, 1/4, 1/10
//         C                       camera back to the start spot
//         ESC                     back to the pause menu
//       Exactly like the goal replay, the match waits and every number
//       is put back after each picture, so the replay never changes the
//       match. In the Classic 2D view the time keys work and the camera
//       keys do nothing (2D has no camera).
//
//  Provides: REPLAY_ANGLES, pickReplayAngle, replayAngleView, FREE_REPLAY,
//            freeCam, canFreeReplay, startFreeReplay, endFreeReplay,
//            updateFreeReplay, drawFreeReplayFrame, advanceFreeReplay,
//            stepFreeReplay, freeReplayCamera
//  Needs:    replay.js (replay, REPLAY, applyStep, saveLive, restoreLive,
//            playReplayEvents, SKATER_FIELDS, GOALIE_FIELDS), game,
//            GOALS, CONFIG, teamDir, clamp, input.js (isDown,
//            wasPressed, releaseAllKeys), drawing helpers and ui/mouse.js
//            at draw time
// =====================================================================

'use strict';

// ---------------------------------------------------------------------
//  1. The goal replay angle
// ---------------------------------------------------------------------
const REPLAY_ANGLES = {
  glass:   { label: 'BY THE GLASS',   bias: 0 },
  net:     { label: 'BEHIND THE NET', bias: 0.25 },
  reverse: { label: 'REVERSE ANGLE',  bias: 0.45 },
  high:    { label: 'HIGH SLOT CAM',  bias: 0.6 },
};
const REPLAY_ANGLE_ORDER = ['glass', 'net', 'reverse', 'high'];

// Where a replay camera stands and looks (game metres; h = height).
// rx, ry = the smoothed puck spot; progress = 0..1 through the replay;
// dir = the way the scoring team attacks (+1 / -1).
function replayAngleView(angle, rx, ry, progress, dir) {
  const back = 8.5 - progress * 2.5;
  if (angle === 'net') {
    const goal = GOALS[dir > 0 ? 1 : 0];   // the net that was scored on
    return { x: goal.lineX + dir * 2.3, y: clamp(ry * 0.35, -2.5, 2.5), h: 3.0,
      lookX: rx, lookY: ry, lookH: 0.5, fov: 52 - progress * 8 };
  }
  if (angle === 'reverse') {
    return { x: clamp(rx - dir * back, -27, 27), y: clamp(ry - 7.5, -11.6, 6), h: 2.3,
      lookX: rx + dir * 1.5, lookY: ry, lookH: 0.6, fov: 44 - progress * 8 };
  }
  if (angle === 'high') {
    return { x: clamp(rx - dir * 7, -24, 24), y: clamp(ry + 4.5, -8, 12), h: 9.5,
      lookX: rx + dir, lookY: ry, lookH: 0, fov: 44 - progress * 6 };
  }
  // 'glass': low on the near side, a few metres back toward centre ice
  return { x: clamp(rx - dir * back, -27, 27), y: clamp(ry + 7.5, -6, 11.6), h: 2.3,
    lookX: rx + dir * 1.5, lookY: ry, lookH: 0.6, fov: 44 - progress * 8 };
}

// The players and the puck at recorded step i, read straight from the buffer
function replayBodiesAt(i) {
  const f = replay.frames;
  let k = (i % replay.cap) * replay.size;
  const bodies = [];
  const perSkater = SKATER_FIELDS.length + 1;
  const downAt = SKATER_FIELDS.indexOf('downTimer');
  for (let n = 0; n < game.everyone.length; n++) {
    bodies.push({ x: f[k], y: f[k + 1], h: f[k + downAt] > 0 ? 0.7 : 1.85 });
    k += perSkater;
  }
  for (let n = 0; n < game.goalies.length; n++) {
    bodies.push({ x: f[k], y: f[k + 1], h: f[k + GOALIE_FIELDS.indexOf('down')] > 0.5 ? 1.0 : 1.5 });
    k += GOALIE_FIELDS.length;
  }
  return { bodies: bodies, puck: { x: f[k], y: f[k + 1], z: f[k + PUCK_FIELDS.indexOf('z')] || 0 } };
}

// How badly the players block the view from camera spot v to the puck
function blockedScore(v, puck, bodies) {
  let score = 0;
  for (const b of bodies) {
    const vx = puck.x - v.x;
    const vy = puck.y - v.y;
    const len2 = vx * vx + vy * vy;
    if (len2 < 0.01) continue;
    const k = ((b.x - v.x) * vx + (b.y - v.y) * vy) / len2;
    if (Math.hypot(b.x - v.x, b.y - v.y) < 1.2) { score += 1.5; continue; }   // standing on the camera
    if (k <= 0.04 || k >= 0.9) continue;          // behind the camera, or at the puck (the carrier)
    const lineH = v.h + ((puck.z || 0) - v.h) * k;   // how high the line of sight is there
    if (lineH > b.h) continue;                    // the camera looks over him
    const d = Math.hypot(v.x + vx * k - b.x, v.y + vy * k - b.y);
    if (d < 0.9) score += 0.9 - d;
  }
  return score;
}

// Try every angle on recorded steps first..last; returns the best name.
// The scores are kept in replay.angleScores (tests and curious people).
function pickReplayAngle(first, last) {
  const dir = teamDir(game.lastGoalTeam === 1 ? 1 : 0);
  const goalAt = replay.goalStep >= 0 ? replay.goalStep : last;
  const goal = GOALS[dir > 0 ? 1 : 0];
  const scores = {};
  for (const name of REPLAY_ANGLE_ORDER) scores[name] = 0;
  let weightSum = 0;
  // the cameras follow a smoothed puck, like replayCamera in camera.js
  let rx = null;
  let ry = null;
  for (let i = first; i <= last; i += 3) {
    const seen = replayBodiesAt(i);
    if (rx === null) { rx = seen.puck.x; ry = seen.puck.y; }
    const share = 1 - Math.exp(-2.2 * 3 / CONFIG.SIM_RATE / REPLAY.SPEED);
    rx += (seen.puck.x - rx) * share;
    ry += (seen.puck.y - ry) * share;
    const progress = (i - first) / Math.max(1, last - first);
    const weight = i >= goalAt - CONFIG.SIM_RATE && i <= goalAt ? 3 : 1;
    weightSum += weight;
    for (const name of REPLAY_ANGLE_ORDER) {
      const v = replayAngleView(name, rx, ry, progress, dir);
      let s = blockedScore(v, seen.puck, seen.bodies);
      // the net camera only makes sense when the play is near that net
      if (name === 'net') s += Math.max(0, Math.abs(seen.puck.x - goal.lineX) - 16) * 0.08;
      scores[name] += s * weight;
    }
  }
  let best = 'glass';
  let bestScore = Infinity;
  for (const name of REPLAY_ANGLE_ORDER) {
    scores[name] = scores[name] / Math.max(1, weightSum) + REPLAY_ANGLES[name].bias;
    if (scores[name] < bestScore - 1e-9) {
      bestScore = scores[name];
      best = name;
    }
  }
  replay.angleScores = scores;
  return best;
}

// ---------------------------------------------------------------------
//  2. The free-camera instant replay
// ---------------------------------------------------------------------
const FREE_REPLAY = {
  SPEEDS: [1, 0.5, 0.25, 0.1],
  SPEED_NAMES: ['1x', '1/2', '1/4', '1/10'],
  ORBIT_SPEED: 1.7,      // radians per second (A / D)
  TILT_SPEED: 0.8,       // radians per second (W / S)
  ZOOM_SPEED: 1.1,       // Q / E
  MIN_DIST: 2.5, MAX_DIST: 45,
  MIN_PITCH: 0.05, MAX_PITCH: 1.5,
  START_DIST: 13, START_PITCH: 0.36, START_YAW: 0.35,
  FOV: 46,
  MIN_FRAMES: 60,        // at least 1 second must be recorded
};

const freeCam = {
  yaw: 0, pitch: 0, dist: 0,   // where the camera sits around the puck
  x: 0, y: 0, h: 0,            // the smoothed spot it looks at
  ready: false,
  realDt: 0,                   // real seconds since the last picture (orbiting works while paused)
  dragging: false, lastX: 0, lastY: 0,
};

replay.free = false;           // true while the free-camera replay runs
replay.playing = false;
replay.backwards = false;
replay.speedIndex = 0;

function resetFreeCam() {
  freeCam.yaw = FREE_REPLAY.START_YAW;
  freeCam.pitch = FREE_REPLAY.START_PITCH;
  freeCam.dist = FREE_REPLAY.START_DIST;
  freeCam.ready = false;
}

function freeReplayLength() {
  return (replay.to - replay.from) / CONFIG.SIM_RATE;
}

// Is there something to replay? (not during the goal replay or the intro)
function canFreeReplay() {
  if (!REPLAY.ON || !replay.frames || replay.count < FREE_REPLAY.MIN_FRAMES) return false;
  if (replay.active) return false;
  if (typeof introActive === 'function' && introActive()) return false;
  return true;
}

function startFreeReplay() {
  if (!canFreeReplay()) return false;
  replay.from = Math.max(0, replay.count - replay.cap + 1);
  replay.to = replay.count - 1;
  replay.t = 0;
  replay.realT = 0;
  replay.lastStep = replay.from - 1;
  replay.camReady = false;
  replay.outro = -1;
  replay.free = true;
  replay.active = true;
  replay.playing = true;
  replay.backwards = false;
  replay.speedIndex = 0;
  resetFreeCam();
  // The match still waits (ui/screens.js sends the keys here, not to the
  // match), but the drawing must not think it is paused, or the players
  // would freeze in the replay.
  game.paused = false;
  if (typeof resetAnimations === 'function' && typeof players3d !== 'undefined') resetAnimations();
  NHL.events.emit('replayStart', { free: true });
  return true;
}

// Back to the pause menu, exactly where it was
function endFreeReplay() {
  if (!replay.free) return;
  replay.free = false;
  replay.active = false;
  freeCam.dragging = false;
  game.paused = true;
  if (typeof pauseMenu !== 'undefined') pauseMenu.t = 0;
  if (typeof resetAnimations === 'function' && typeof players3d !== 'undefined') resetAnimations();
  if (typeof resetCamera3d === 'function' && NHL.r3d && NHL.r3d.ready) resetCamera3d();
  releaseAllKeys();
  NHL.events.emit('replayEnd', { free: true });
}

// Move the replay clock (seconds of real time; speed and direction applied)
function advanceFreeReplay(realDt) {
  if (!replay.playing) return;
  const len = freeReplayLength();
  replay.t += realDt * FREE_REPLAY.SPEEDS[replay.speedIndex] * (replay.backwards ? -1 : 1);
  if (replay.t >= len) { replay.t = len; replay.playing = false; }
  if (replay.t <= 0) { replay.t = 0; replay.playing = false; }
}

// One recorded step back (-1) or forward (+1); pauses
function stepFreeReplay(n) {
  replay.playing = false;
  const now = Math.round(replay.t * CONFIG.SIM_RATE);
  const total = replay.to - replay.from;
  replay.t = clamp(now + n, 0, total) / CONFIG.SIM_RATE;
}

// SPACE
function playOrPause() {
  const len = freeReplayLength();
  if (!replay.playing) {
    // at the end going forward (or the start going back): start over
    if (!replay.backwards && replay.t >= len) replay.t = 0;
    if (replay.backwards && replay.t <= 0) replay.t = len;
  }
  replay.playing = !replay.playing;
}

// R: play backwards, or forwards again
function turnAround() {
  const len = freeReplayLength();
  replay.backwards = !replay.backwards;
  if (replay.backwards && replay.t <= 0) replay.t = len;
  if (!replay.backwards && replay.t >= len) replay.t = 0;
  replay.playing = true;
}

// The timeline: jump to a moment (share = 0 the start, 1 the end); pauses
function jumpInReplay(share) {
  replay.playing = false;
  replay.t = clamp(share, 0, 1) * freeReplayLength();
}

// Keys: one game step (called by updatePlay in ui/screens.js)
function updateFreeReplay() {
  if (wasPressed('Escape') || wasPressed('Backspace') || wasPressed('KeyP')) {
    endFreeReplay();
    return;
  }
  if (wasPressed('Space') || wasPressed('Enter')) playOrPause();
  if (wasPressed('KeyR')) turnAround();
  if (wasPressed('Comma')) stepFreeReplay(-1);
  if (wasPressed('Period')) stepFreeReplay(1);
  for (let n = 0; n < FREE_REPLAY.SPEEDS.length; n++) {
    if (wasPressed('Digit' + (n + 1)) || wasPressed('Numpad' + (n + 1))) replay.speedIndex = n;
  }
  if (wasPressed('KeyC')) resetFreeCam();
}

// Draw one picture of the free replay (views.js, through drawReplayFrame)
function drawFreeReplayFrame(dt, drawScene) {
  const realDt = Math.min(dt || 0, 0.1);
  freeCam.realDt = realDt;
  replay.realT += realDt;
  advanceFreeReplay(realDt);
  const pos = replay.from + replay.t * CONFIG.SIM_RATE;
  const i0 = clamp(Math.floor(pos), replay.from, replay.to);
  const i1 = Math.min(replay.to, i0 + 1);
  saveLive();
  try {
    applyStep(i0);
    for (const s of game.everyone) { s.px = s.x; s.py = s.y; s.pfacing = s.facing; }
    for (const g of game.goalies) { g.px = g.x; g.py = g.y; }
    game.puck.px = game.puck.x;
    game.puck.py = game.puck.y;
    applyStep(i1);
    // Stick swings only while playing forward; going back just skips them
    if (replay.playing && !replay.backwards) playReplayEvents(i0);
    else replay.lastStep = i0;
    const animDt = replay.playing ? realDt * FREE_REPLAY.SPEEDS[replay.speedIndex] : 0;
    drawScene(clamp(pos - i0, 0, 1), animDt);
  } finally {
    restoreLive();
  }
  drawFreeReplayOverlay();
}

// The camera (render3d/camera.js calls this while the free replay runs)
function freeReplayCamera(cam, alpha) {
  const F = FREE_REPLAY;
  const dt = freeCam.realDt;
  const right = (isDown('KeyD') || isDown('ArrowRight') ? 1 : 0) - (isDown('KeyA') || isDown('ArrowLeft') ? 1 : 0);
  const up = (isDown('KeyW') || isDown('ArrowUp') ? 1 : 0) - (isDown('KeyS') || isDown('ArrowDown') ? 1 : 0);
  const zoom = (isDown('KeyE') ? 1 : 0) - (isDown('KeyQ') ? 1 : 0);
  freeCam.yaw += right * F.ORBIT_SPEED * dt;
  freeCam.pitch = clamp(freeCam.pitch + up * F.TILT_SPEED * dt, F.MIN_PITCH, F.MAX_PITCH);
  freeCam.dist = clamp(freeCam.dist * Math.exp(zoom * F.ZOOM_SPEED * dt), F.MIN_DIST, F.MAX_DIST);

  const p = blendedSim(game.puck, alpha);
  const ph = 0.3 + (game.puck.z || 0) * 0.6;
  const share = freeCam.ready ? 1 - Math.exp(-5 * dt) : 1;
  freeCam.ready = true;
  freeCam.x += (p.x - freeCam.x) * share;
  freeCam.y += (p.y - freeCam.y) * share;
  freeCam.h += (ph - freeCam.h) * share;
  const flat = Math.cos(freeCam.pitch) * freeCam.dist;
  const camX = clamp(freeCam.x + Math.sin(freeCam.yaw) * flat, -45, 45);
  const camY = clamp(freeCam.y + Math.cos(freeCam.yaw) * flat, -32, 32);
  const camH = Math.max(0.35, freeCam.h + Math.sin(freeCam.pitch) * freeCam.dist);
  if (Math.abs(cam.fov - F.FOV) > 0.01) {
    cam.fov = F.FOV;
    cam.updateProjectionMatrix();
  }
  cam.layers.enable(2);   // the near-side glass is visible from every side
  cam.position.set(camX, camH, camY);
  cam.lookAt(freeCam.x, freeCam.h, freeCam.y);
}

// Mouse: drag to orbit and tilt, the wheel zooms (only during the free replay)
window.addEventListener('mousedown', function (e) {
  // (on a button or the timeline the mouse belongs to that: ui/mouse.js)
  if (!replay.free || e.button !== 0 || mouse.pressed) return;
  freeCam.dragging = true;
  freeCam.lastX = e.clientX;
  freeCam.lastY = e.clientY;
});
window.addEventListener('mousemove', function (e) {
  if (!freeCam.dragging || !replay.free) return;
  freeCam.yaw -= (e.clientX - freeCam.lastX) * 0.006;
  freeCam.pitch = clamp(freeCam.pitch + (e.clientY - freeCam.lastY) * 0.005, FREE_REPLAY.MIN_PITCH, FREE_REPLAY.MAX_PITCH);
  freeCam.lastX = e.clientX;
  freeCam.lastY = e.clientY;
});
window.addEventListener('mouseup', function () { freeCam.dragging = false; });
window.addEventListener('wheel', function (e) {
  if (!replay.free) return;
  e.preventDefault();
  freeCam.dist = clamp(freeCam.dist * Math.exp(clamp(e.deltaY, -200, 200) * 0.0015), FREE_REPLAY.MIN_DIST, FREE_REPLAY.MAX_DIST);
}, { passive: false });

// The picture on top: an INSTANT REPLAY bug, the timeline and the keys
function drawFreeReplayOverlay() {
  if (phoneOn()) return;   // (buttons for fingers: src/phone/pages.js)
  // Top right bug
  const x = VIEW_W - 260;
  const y = 18;
  ctx.fillStyle = 'rgba(8, 14, 16, 0.9)';
  ctx.fillRect(x, y, 238, 40);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(x, y + 40, 238, 3);
  if (!replay.playing || Math.floor(replay.realT * 2) % 2 === 0) {
    ctx.fillStyle = '#e8202a';
    ctx.beginPath();
    ctx.arc(x + 22, y + 20, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  drawText('INSTANT REPLAY', x + 132, y + 21, 22, COLORS.white);

  // Timeline
  const len = freeReplayLength();
  const barX = 200;
  const barW = VIEW_W - 400;
  const barY = VIEW_H - 112;
  ctx.fillStyle = 'rgba(8, 14, 16, 0.85)';
  ctx.fillRect(barX - 170, barY - 20, barW + 340, 40);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.fillRect(barX, barY - 3, barW, 6);
  const share = len > 0 ? replay.t / len : 0;
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(barX, barY - 3, barW * share, 6);
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(barX + barW * share - 3, barY - 11, 6, 22);
  let state;
  if (!replay.playing) state = 'II  PAUSED';
  else state = (replay.backwards ? '<<  REWIND ' : '>  PLAY ') + FREE_REPLAY.SPEED_NAMES[replay.speedIndex];
  drawTextToFit(state, barX - 160, barY + 1, 16, 150, COLORS.white, 'left');
  const ago = len - replay.t;
  drawTextToFit((ago < 0.05 ? 'NOW' : '-' + ago.toFixed(1) + ' s') + '   ' + FREE_REPLAY.SPEED_NAMES[replay.speedIndex],
    barX + barW + 160, barY + 1, 16, 150, '#cfe9ec', 'right', FONT_TEXT);
  clickArea('timeline', barX - 8, barY - 16, barW + 16, 32, { hold: function (mx) { jumpInReplay((mx - barX) / barW); } });
  drawFreeReplayButtons(barY + 20);

  // Keys
  ctx.fillStyle = 'rgba(8, 14, 16, 0.9)';
  ctx.fillRect(0, VIEW_H - 40, VIEW_W, 40);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(0, VIEW_H - 40, VIEW_W, 3);
  const camKeys = NHL.views.mode === '3d' && NHL.views.has3d
    ? 'A/D orbit   W/S up/down   Q/E or wheel zoom   drag: orbit   C reset   '
    : '(camera: 3D view only)   ';
  drawTextToFit(camKeys + 'SPACE play/pause   , . step   R rewind   1-4 speed   ESC back',
    VIEW_W / 2, VIEW_H - 19, 15, VIEW_W - 30, '#cfe9ec', 'center', FONT_TEXT);
}

// The same controls as the keys, to click
function drawFreeReplayButtons(y) {
  const has3d = NHL.views.mode === '3d' && NHL.views.has3d;
  const list = [
    ['rewind', 112, replay.backwards ? 'FORWARDS' : 'REWIND', turnAround, 'R'],
    ['stepback', 60, 'I◀', function () { stepFreeReplay(-1); }],
    ['play', 128, replay.playing ? 'PAUSE' : 'PLAY', playOrPause, 'SPACE'],
    ['stepon', 60, '▶I', function () { stepFreeReplay(1); }],
  ];
  FREE_REPLAY.SPEED_NAMES.forEach(function (name, n) {
    list.push(['speed' + n, 56, name, function () { replay.speedIndex = n; }, '', replay.speedIndex === n]);
  });
  if (has3d) {
    list.push(['zoomin', 44, '+', function () { zoomFreeCam(0.8); }]);
    list.push(['zoomout', 44, '-', function () { zoomFreeCam(1.25); }]);
    list.push(['camback', 150, 'RESET CAMERA', resetFreeCam, 'C']);
  }
  list.push(['exit', 110, 'EXIT', endFreeReplay, 'ESC']);
  const gap = 8;
  const total = list.reduce(function (sum, b) { return sum + b[1] + gap; }, -gap);
  let x = VIEW_W / 2 - total / 2;
  ctx.fillStyle = 'rgba(8, 14, 16, 0.85)';
  ctx.fillRect(30, y, VIEW_W - 60, 52);
  for (const b of list) {
    drawButton(b[0], x, y + 8, b[1], 34, b[2], b[3], { key: b[4], on: b[5], size: 15 });
    x += b[1] + gap;
  }
}

function zoomFreeCam(times) {
  freeCam.dist = clamp(freeCam.dist * times, FREE_REPLAY.MIN_DIST, FREE_REPLAY.MAX_DIST);
}

// Leaving the match ends it; so does the window losing focus (it pauses)
NHL.events.on('screenChange', function () {
  replay.free = false;
  freeCam.dragging = false;
});
NHL.events.on('pause', function () {
  if (replay.free) endFreeReplay();
});
