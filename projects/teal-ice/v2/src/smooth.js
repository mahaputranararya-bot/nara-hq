// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/smooth.js
// =====================================================================
//  What this file does:
//    Takes the JUMPS out of the picture. In the game rules some things
//    happen in a single step (1/60 s): the puck that a skater reaches
//    with his stick is on his blade at once, and a passer faces the pass
//    at once. Drawn like that, the puck jumps up to 2 metres and the body
//    snaps round. Here the drawn puck slides onto the blade and the
//    drawn body turns quickly instead.
//
//    Only the PICTURE: the match itself never reads anything from here.
//    Both views use it (render3d/players.js, render2d/players.js).
//
//  Provides: SMOOTH, updateSmooth, smoothPuck, smoothFacing
//  Needs:    game, wrapAngle, lerp (helpers.js), replay (replay.js)
// =====================================================================

'use strict';

const SMOOTH = {
  JUMP: 0.2,          // the puck moved this much more (metres) than its speed allows: a jump
  TOO_FAR: 4,         // more than this is a new faceoff, not a jump: draw it there at once
  PUCK_TIME: 0.07,    // the drawn puck covers most of the jump in about twice this (seconds)
  TURN: 15,           // the drawn body turns at most this fast (radians per second; the game turns 10)
  TURN_SOFT: 0.12,    // skaters without the puck (not you) turn a little softer: small twitches vanish
};

const smooth = {
  puck: { x: 0, y: 0 },   // how far the drawn puck is from the real one (metres)
  rawX: 0, rawY: 0,       // where the real one was in the last frame
  speed: 0,
  seen: false,
  facing: [],             // the drawn facing of each skater
  scene: null,            // live play or a replay: changing between them starts afresh
};

// Between the last two steps, like everything that is drawn
function blendStep(o, alpha) {
  if (o.px === undefined || Math.hypot(o.x - o.px, o.y - o.py) > 2) return { x: o.x, y: o.y };
  return { x: lerp(o.px, o.x, alpha), y: lerp(o.py, o.y, alpha) };
}

// Called once per drawn frame, before the players are drawn.
// dt = seconds since the last frame (0 while a replay stands still)
function updateSmooth(alpha, dt) {
  const scene = NHL.replay && NHL.replay.active ? (NHL.replay.free ? 'free' : 'replay') : 'live';
  const fresh = scene !== smooth.scene || game.screen !== 'play' || !(dt > 0);
  smooth.scene = scene;
  updateSmoothPuck(alpha, dt, fresh);
  game.everyone.forEach(function (s, i) {
    const real = s.pfacing === undefined ? s.facing : s.pfacing + wrapAngle(s.facing - s.pfacing) * alpha;
    const moved = s.px !== undefined && Math.hypot(s.x - s.px, s.y - s.py) > 2;   // (a new line-up)
    if (fresh || moved || smooth.facing[i] === undefined) {
      smooth.facing[i] = real;
      return;
    }
    let turn = wrapAngle(real - smooth.facing[i]);
    const exact = s === game.controlled || (game.puck && game.puck.carrier === s) || s.charging;
    if (!exact) turn *= 1 - Math.exp(-dt / SMOOTH.TURN_SOFT);
    smooth.facing[i] = wrapAngle(smooth.facing[i] + clamp(turn, -SMOOTH.TURN * dt, SMOOTH.TURN * dt));
  });
}

function updateSmoothPuck(alpha, dt, fresh) {
  const puck = game.puck;
  if (!puck) return;
  const off = smooth.puck;
  const now = blendStep(puck, alpha);
  const speed = Math.hypot(puck.vx, puck.vy);
  if (fresh || !smooth.seen) {
    off.x = 0;
    off.y = 0;
  } else {
    const dx = smooth.rawX - now.x;
    const dy = smooth.rawY - now.y;
    const moved = Math.hypot(dx, dy);
    const jump = moved - Math.max(speed, smooth.speed) * dt;
    if (moved > SMOOTH.TOO_FAR) {
      off.x = 0;
      off.y = 0;
    } else if (jump > SMOOTH.JUMP) {
      // Stay where it was drawn, and slide from there
      off.x += dx;
      off.y += dy;
    }
    const keep = Math.exp(-dt / SMOOTH.PUCK_TIME);
    off.x *= keep;
    off.y *= keep;
  }
  smooth.rawX = now.x;
  smooth.rawY = now.y;
  smooth.speed = speed;
  smooth.seen = true;
}

// Where to draw the puck (game metres)
function smoothPuck(alpha) {
  const p = blendStep(game.puck, alpha);
  return { x: p.x + smooth.puck.x, y: p.y + smooth.puck.y };
}

// Which way to draw this skater
function smoothFacing(s) {
  const f = smooth.facing[game.everyone.indexOf(s)];
  return f === undefined ? s.facing : f;
}
