// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/camera.js
// =====================================================================
//  What this file does:
//    The TV "broadcast" camera. Like a real hockey broadcast, it sits up
//    in the stands on one side of the rink (the side nearest you), about
//    level with the top of the lower seats, and follows the puck.
//
//    - It is fairly LOW and CLOSE (about 27 degrees down), so players
//      look big and you can see the far boards, glass and crowd at the
//      top of the picture, the way TV shows hockey.
//    - It PANS like a real camera operator: it slides part of the way
//      along the rink and turns the rest, so near the ends you see the
//      net from a slight angle.
//    - It looks a little AHEAD of the puck (where the puck is going),
//      and tilts gently toward the puck's side of the rink.
//    - It moves SMOOTHLY: each frame it only covers part of the distance
//      to where it wants to be, so it glides instead of jerking.
//    - On a BREAKAWAY (nobody between the puck carrier and the goalie)
//      or an odd-man rush, it zooms in a little.
//    - It moves like a real camera on a fluid head: a "spring" that
//      speeds up and slows down smoothly (no jerks when the puck changes
//      direction), and the look-ahead is smoothed too.
//    - On a SHOT it zooms in a little toward the net for a moment.
//    - After a GOAL it shakes (a smooth shake, not random jitter), then
//      CUTS to a close ice-level camera on the scorer's celebration, and
//      cuts back to the TV camera for the faceoff.
//    - On the RESULT screen it slowly circles centre ice.
//
//    The camera never changes the game. It uses the real time between
//    frames (not game steps), because it is only for the looks.
//    W / Up still moves your skater AWAY from the camera (up the screen).
//
//  Provides: CAMERA3D, broadcastCam, resetCamera3d, updateCamera3d,
//            spotOnScreen, keepYouInFrame
//            (and reads NHL.r3d.testCamera, a test-only override)
//  Needs:    THREE, NHL.r3d, blendedSim (players.js), game, RINK, GOALS,
//            teamDir (sim), effects (render2d/effects.js), CONFIG, clamp,
//            lerp
//            playCamera3d (playcams.js), replayAngleView / freeReplayCamera
//            (replaycam.js)
// =====================================================================

'use strict';

const CAMERA3D = {
  FOV: 33,             // how much the camera sees, top to bottom (degrees)
  HEIGHT: 12.5,        // metres above the ice
  BACK: 24,            // metres from centre ice toward the near side (game y)
  AIM_Y: -0.8,         // the camera aims at this game y (a bit past the middle)...
  TILT_FOLLOW: 0.3,    // ...plus this share of the puck's y (tilts toward the puck's side)
  TRUCK: 0.62,         // share of the way the camera SLIDES along the rink (the rest it turns)
  LOOK_AHEAD: 0.35,    // look this many seconds ahead of the puck...
  MAX_LOOK_AHEAD: 5,   // ...but never more than this many metres
  FOLLOW: 2.4,         // how fast the tilt across the rink catches up
  SMOOTH_TIME: 0.5,    // the spring: about how many seconds it takes to settle on a new spot
  LEAD_SMOOTH: 2.2,    // how quickly the look-ahead follows the puck's speed (smaller = calmer)
  SHOT_FOV: 3.5,       // degrees of zoom-in on a shot...
  SHOT_PULL: 2.5,      // ...and metres it leans toward the net
  SHOT_FADE: 1.1,      // how fast the shot zoom fades (per second)
  CUT_IN_AT: 0.45,     // seconds after a goal: cut to the close celebration camera
  CUT_FOV: 40,         // the celebration camera's field of view (it pushes in to CUT_FOV - 6)
  MAX_X: 21,           // how far from centre ice it may look (so it stops near the end boards)
  PHONE_MAX_X: 25,     // on a phone it goes further: the corners of the picture are under the thumbs
  PHONE_TILT: 0.4,     // ...and it looks lower when the puck is at the near boards
  ZOOM_FOV: 27,        // field of view during a breakaway (smaller = closer)
  ZOOM_SPEED: 1.6,     // how quickly it zooms in and out
  GOAL_FOV: 29,        // slow push-in after a goal
  SHAKE: 0.22,         // biggest shake after a goal (metres)
  // YOUR SKATER STAYS IN THE PICTURE: when you are far from the puck, the
  // camera turns toward you as far as it can while keeping the puck in
  // the picture too, and then zooms out a little. (If even that is not
  // enough, an arrow at the edge shows where you are: pointers.js.)
  YOU_EDGE: 0.86,      // you may be this far from the middle of the picture (1 = the very edge)
  PUCK_EDGE: 0.80,     // ...and the puck this far
  YOU_ZOOM_OUT: 8,     // zoom out at most this many degrees for it
};

const broadcastCam = {
  x: 0,                // the game x the camera is looking at right now
  y: 0,                // the game y it aims at
  fov: CAMERA3D.FOV,
  zoom: 0,             // 0 = normal, 1 = full breakaway zoom
  shakeTime: 0,        // counts up during a shake (for the smooth wobble)
  orbit: 0,            // result screen: how far around the circle the camera is
  vx: 0,               // the spring's speed (metres per second)
  lead: 0,             // the smoothed look-ahead (metres)
  shot: 0,             // 1 right after a shot, fading to 0
  shotDir: 0,          // which net the shot went at (-1 / +1)
  cut: null,           // the celebration camera: { x, y } while it is on
  wide: 0,             // extra degrees of zoom-out to keep your skater in the picture
};

// A critically damped spring (like the "SmoothDamp" of game engines):
// moves value toward target, speeding up and slowing down smoothly.
// Returns the new value and the new speed.
function springTo(value, target, speed, time, dt) {
  const omega = 2 / Math.max(0.01, time);
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = value - target;
  const temp = (speed + omega * change) * dt;
  const newSpeed = (speed - omega * temp) * decay;
  return { value: target + (change + temp) * decay, speed: newSpeed };
}

// How far from centre ice the TV camera may look
function tvMaxX() {
  return phoneOn() ? CAMERA3D.PHONE_MAX_X : CAMERA3D.MAX_X;
}

// Jump straight to the puck (new match, or switching to the 3D view)
function resetCamera3d() {
  broadcastCam.x = clamp(game.puck ? game.puck.x : 0, -tvMaxX(), tvMaxX());
  broadcastCam.y = CAMERA3D.AIM_Y;
  broadcastCam.fov = CAMERA3D.FOV;
  broadcastCam.zoom = 0;
  broadcastCam.vx = 0;
  broadcastCam.lead = 0;
  broadcastCam.shot = 0;
  broadcastCam.cut = null;
  broadcastCam.wide = 0;
}

// Where a spot (game x / y, height h) lands in the picture of a camera at
// "from" { x, h, y } looking at "at" { x, h, y }: x and y from -1 (left /
// bottom edge) to +1 (right / top edge). behind = not in front of it.
// (Plain maths, so a camera can test a view BEFORE moving there.)
const spotInView = { x: 0, y: 0, behind: false };
function spotOnScreen(from, at, fov, x, h, y) {
  let fx = at.x - from.x;
  let fh = at.h - from.h;
  let fy = at.y - from.y;
  const len = Math.hypot(fx, fh, fy) || 1;
  fx /= len; fh /= len; fy /= len;
  // right = forward x up, up = right x forward
  const rl = Math.hypot(fx, fy) || 1;
  const rx = -fy / rl;
  const ry = fx / rl;
  const px = x - from.x;
  const ph = h - from.h;
  const py = y - from.y;
  const depth = px * fx + ph * fh + py * fy;
  const side = px * rx + py * ry;
  const up = px * (-ry * fh) + ph * (fy * rx * -1 + fx * ry) + py * (rx * fh);
  const tan = Math.tan(fov * Math.PI / 360);
  spotInView.behind = depth <= 0.1;
  spotInView.x = side / (Math.max(0.1, depth) * tan * (VIEW_W / VIEW_H));
  spotInView.y = up / (Math.max(0.1, depth) * tan);
  return spotInView;
}

// The TV camera: turn from the puck toward your skater, just enough to
// have both in the picture. Returns { x, wide } (the look point along the
// rink, and how many degrees to zoom out).
const tvFrom = { x: 0, h: 0, y: 0 };
const tvAt = { x: 0, h: 0, y: 0 };
const tvFrame = { x: 0, wide: 0 };
function keepYouInFrame(lookX, lookY, puckX, puckY, you) {
  const C = CAMERA3D;
  tvFrame.x = lookX;
  tvFrame.wide = 0;
  const inside = function (x, wide, px, py, edge) {
    tvFrom.x = x * C.TRUCK; tvFrom.h = C.HEIGHT; tvFrom.y = C.BACK;
    tvAt.x = x; tvAt.y = lookY;
    const s = spotOnScreen(tvFrom, tvAt, C.FOV + wide, px, 0.6, py);
    return !s.behind && Math.abs(s.x) < edge;
  };
  for (let wide = 0; wide <= C.YOU_ZOOM_OUT; wide += 2) {
    for (let k = 0; k <= 12; k++) {
      const x = lerp(lookX, clamp(you.x, -tvMaxX(), tvMaxX()), k / 12);
      if (k > 0 && !inside(x, wide, puckX, puckY, C.PUCK_EDGE)) break;   // the puck comes first
      if (inside(x, wide, you.x, you.y, C.YOU_EDGE)) {
        tvFrame.x = x;
        tvFrame.wide = wide;
        return tvFrame;
      }
    }
  }
  tvFrame.wide = C.YOU_ZOOM_OUT / 2;   // too far apart: a bit wider, and the edge arrow does the rest
  return tvFrame;
}

// Where the camera wants to look: the puck, plus a bit of where it's heading
function cameraTarget(alpha, dt) {
  const puck = game.puck;
  if (!puck) return { x: 0, y: CAMERA3D.AIM_Y };
  // Play was stopped: already look at the dot of the next faceoff (rules.js).
  // A penalty: first at the man who skates to the box
  const w = game.phase === 'whistle' ? game.whistle : null;
  const sentOff = w && w.calls && !w.served && game.phaseTimer > 0.8;
  const p = !w ? blendedSim(puck, alpha) : sentOff ? blendedSim(w.skater, alpha) : w.spot;
  // After a goal: ease toward the net that was scored on
  if (game.phase === 'goal') {
    const goal = GOALS[game.lastGoalTeam === 0 ? 1 : 0];
    return { x: clamp(goal.lineX * 0.75, -CAMERA3D.MAX_X, CAMERA3D.MAX_X), y: CAMERA3D.AIM_Y };
  }
  const wantLead = clamp(puck.vx * CAMERA3D.LOOK_AHEAD, -CAMERA3D.MAX_LOOK_AHEAD, CAMERA3D.MAX_LOOK_AHEAD);
  broadcastCam.lead += (wantLead - broadcastCam.lead) * (1 - Math.exp(-CAMERA3D.LEAD_SMOOTH * (dt || 0)));
  const pull = broadcastCam.shot * broadcastCam.shotDir * CAMERA3D.SHOT_PULL;
  const x = clamp(p.x + broadcastCam.lead + pull, -tvMaxX(), tvMaxX());
  // (the box is at the near boards: tilt down enough to see him above the message)
  const y = CAMERA3D.AIM_Y + p.y * CAMERA3D.TILT_FOLLOW + (sentOff ? Math.max(0, p.y - 2) * 0.45 : 0) +
    (phoneOn() ? Math.max(0, p.y - 2) * CAMERA3D.PHONE_TILT : 0);
  const you = game.controlled;
  if (you && !game.autoPlay && game.phase === 'live' && game.puck.carrier !== you) {
    const at = blendedSim(you, alpha);
    const frame = keepYouInFrame(x, y, p.x, p.y, at);
    // your skater right at the near boards: tilt down a little more
    return { x: frame.x, y: y + Math.max(0, at.y - 8) * 0.5, wide: frame.wide };
  }
  return { x: x, y: y, wide: 0 };
}

// How much of a breakaway is happening (0 = none, 0.5 = odd-man rush, 1 = breakaway)
function breakawayAmount() {
  const carrier = game.puck && game.puck.carrier;
  if (!carrier || game.phase !== 'live') return 0;
  const dir = teamDir(carrier.team);
  if (carrier.vx * dir < 6) return 0;                 // must be skating at the goal, fast
  if (carrier.x * dir < -2) return 0;                 // and past centre ice
  let defendersAhead = 0;
  let attackersNear = 0;
  for (const s of game.skaters) {
    if (s.team === carrier.team) {
      if (s !== carrier && s.x * dir > carrier.x * dir - 6) attackersNear += 1;
    } else if (s.x * dir > carrier.x * dir - 0.5) {
      defendersAhead += 1;
    }
  }
  if (defendersAhead === 0) return 1;
  if (defendersAhead === 1 && attackersNear >= 1) return 0.5;
  return 0;
}

// dt = real seconds since the last frame
function updateCamera3d(dt, alpha) {
  const cam = NHL.r3d.camera;
  const C = CAMERA3D;
  const target = cameraTarget(alpha, dt);
  // The spring (see springTo): smooth starts and stops, the same on fast
  // and slow screens. The tilt across the rink uses a gentle glide.
  if (dt > 0) {
    const sx = springTo(broadcastCam.x, target.x, broadcastCam.vx, C.SMOOTH_TIME, Math.min(dt, 0.1));
    broadcastCam.x = sx.value;
    broadcastCam.vx = sx.speed;
  }
  const share = 1 - Math.exp(-C.FOLLOW * dt);
  broadcastCam.y += (target.y - broadcastCam.y) * share * 0.6;
  broadcastCam.shot = Math.max(0, broadcastCam.shot - C.SHOT_FADE * dt);

  // Zoom: breakaway in, goal push-in, otherwise normal
  const wantZoom = breakawayAmount();
  broadcastCam.zoom += (wantZoom - broadcastCam.zoom) * (1 - Math.exp(-C.ZOOM_SPEED * dt));
  const shotZoom = Math.min(1, broadcastCam.shot * 1.5);
  let wantFov = lerp(C.FOV, C.ZOOM_FOV, broadcastCam.zoom) - C.SHOT_FOV * shotZoom * shotZoom * (3 - 2 * shotZoom);
  if (game.phase === 'goal') wantFov = C.GOAL_FOV;
  broadcastCam.wide += ((target.wide || 0) - broadcastCam.wide) * (1 - Math.exp(-2.5 * dt));
  broadcastCam.fov += (wantFov - broadcastCam.fov) * (1 - Math.exp(-2 * dt));

  // A smooth shake after a goal (the same timer the 2D view uses):
  // a few wobbles at different speeds, dying down
  let shakeX = 0;
  let shakeY = 0;
  if (effects.shakeTimer > 0) {
    broadcastCam.shakeTime += dt;
    const t = broadcastCam.shakeTime;
    const s = C.SHAKE * (effects.shakeTimer / CONFIG.SHAKE_TIME);
    shakeX = s * (Math.sin(t * 37) * 0.6 + Math.sin(t * 23 + 1.3) * 0.4);
    shakeY = s * (Math.sin(t * 31 + 0.7) * 0.6 + Math.sin(t * 19 + 2.1) * 0.4);
  } else {
    broadcastCam.shakeTime = 0;
  }

  // TEST ONLY: tests can set NHL.r3d.testCamera = { x, y, z, lookX, lookY, lookZ, fov }
  // (3D metres) to take close-up pictures from any angle. The game itself
  // never sets it, and there is no key for it.
  const test = NHL.r3d.testCamera;
  showRoof3d(true);   // (the OVERHEAD camera hides it again, playcams.js)
  // Layer 2 = the near-side glass (rink.js): skipped by the TV camera only
  if (test) cam.layers.enable(2);
  else cam.layers.disable(2);
  if (test) {
    const fov = test.fov || 45;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.position.set(test.x, test.y, test.z);
    cam.lookAt(test.lookX, test.lookY, test.lookZ);
    return;
  }

  // Menus over the live arena (render3d/menus.js)
  if (isMenuScreen(game.screen)) {
    menuCamera3d(cam, dt);
    return;
  }
  // Result screen: a slow circle around centre ice, looking at the players
  if (game.screen === 'end') {
    broadcastCam.orbit += dt * 0.09;
    const a = broadcastCam.orbit;
    if (cam.fov !== 40) {
      cam.fov = 40;
      cam.updateProjectionMatrix();
    }
    cam.position.set(Math.sin(a) * 23, 7.5, Math.cos(a) * 17);
    cam.lookAt(0, 1.8, 0);
    return;
  }
  broadcastCam.orbit = 0.4;

  // The TV intro (intro.js): low beside the players, then up to the TV camera
  if (NHL.intro && NHL.intro.active) {
    introCamera(cam);
    return;
  }
  // The free-camera instant replay (replaycam.js): you move the camera
  if (NHL.replay && NHL.replay.active && NHL.replay.free) {
    freeReplayCamera(cam, alpha);
    return;
  }
  // The goal replay: the best angle picked when it started (replaycam.js)
  if (NHL.replay && NHL.replay.active) {
    replayCamera(cam, dt, alpha);
    return;
  }

  // After a goal: cut to the close celebration camera on the scorer
  const sinceGoal = game.phase === 'goal' ? CONFIG.GOAL_CELEBRATION_TIME - game.phaseTimer : -1;
  if (sinceGoal >= C.CUT_IN_AT && game.lastScorer) {
    goalCutCamera(cam, dt, sinceGoal - C.CUT_IN_AT, shakeX, shakeY);
    return;
  }
  broadcastCam.cut = null;

  // The BEHIND PLAYER and OVERHEAD cameras (playcams.js, C changes it)
  if (typeof playCamera3d === 'function' && playCamera3d(cam, dt, alpha, shakeX, shakeY)) return;

  const tvFov = broadcastCam.fov + broadcastCam.wide;
  if (Math.abs(cam.fov - tvFov) > 0.01) {
    cam.fov = tvFov;
    cam.updateProjectionMatrix();
  }
  // High on the near side (+z). It slides part of the way and turns the rest.
  cam.position.set(broadcastCam.x * C.TRUCK + shakeX, C.HEIGHT + shakeY, C.BACK);
  cam.lookAt(broadcastCam.x + shakeX * 0.5, 0, broadcastCam.y);
}

// The intro camera: starts low on the far side of the players lined up
// at centre ice and swings round and up, ending exactly where the TV
// camera starts (so there is no jump when the faceoff begins)
function introCamera(cam) {
  const C = CAMERA3D;
  const p = clamp(NHL.intro.t / INTRO.TIME, 0, 1);
  const e = p * p * (3 - 2 * p);   // smooth start and stop
  const endRadius = C.BACK;
  const a = lerp(-2.3, 0, e);
  const r = lerp(8.5, endRadius, Math.pow(e, 1.4));
  const h = lerp(1.9, C.HEIGHT, Math.pow(e, 1.6));   // rises early enough to pass over the players
  const fov = lerp(46, C.FOV, e);
  if (Math.abs(cam.fov - fov) > 0.01) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
  cam.position.set(Math.sin(a) * r, h, Math.cos(a) * r);
  cam.lookAt(0, lerp(1.1, 0, e), 0);
}

// The goal replay camera. It glides after the puck and pushes in a
// little toward the goal, from the angle replaycam.js picked as the
// clearest view (usually low by the near-side glass, a few metres back
// toward centre ice, so the shot and the net are both in the picture).
const replayCam = { x: 0, y: 0, ready: false };
function replayCamera(cam, dt, alpha) {
  const p = blendedSim(game.puck, alpha);
  if (!NHL.replay.camReady) {
    replayCam.x = p.x;
    replayCam.y = p.y;
    NHL.replay.camReady = true;
  }
  const share = 1 - Math.exp(-2.2 * dt);
  replayCam.x += (p.x - replayCam.x) * share;
  replayCam.y += (p.y - replayCam.y) * share;
  const dir = teamDir(game.lastGoalTeam);   // the scoring team attacks this way
  const progress = NHL.replay.t / Math.max(0.1, (NHL.replay.to - NHL.replay.from) / CONFIG.SIM_RATE);
  const angle = NHL.replay.angle || 'glass';
  const v = replayAngleView(angle, replayCam.x, replayCam.y, progress, dir);
  if (Math.abs(cam.fov - v.fov) > 0.01) {
    cam.fov = v.fov;
    cam.updateProjectionMatrix();
  }
  if (angle !== 'glass') cam.layers.enable(2);   // only the near-side glass camera hides the near glass
  cam.position.set(v.x, v.h, v.y);
  cam.lookAt(v.lookX, v.lookH, v.lookY);
}

// The celebration camera: low, inside the glass, on the near side of the
// scorer, looking at him and his teammates, slowly pushing in.
// t = seconds since the cut.
// Where to stand for the goal close-up: try a few directions around the
// scorer (mostly from the near side and centre ice, like a TV handheld
// camera) and pick the one where no other player blocks the view and the
// camera is not squeezed against the boards.
function cutScore(s, a, turn) {
  const dirX = Math.cos(a);
  const dirY = Math.sin(a);
  const cx = s.x + dirX * 5.3;
  const cy = s.y + dirY * 5.3;
  let score = Math.abs(turn) * 0.6;   // prefer the usual spot
  // squeezed against the boards (or outside the rink)
  score += Math.max(0, Math.abs(cx) - 26) * 2 + Math.max(0, Math.abs(cy) - 11) * 2;
  if (dirY < 0) score += 1.5;   // from the far side we would look into the near-side camera
  // players standing between the camera and the scorer
  for (const o of game.skaters.concat(game.goalies)) {
    if (o === s) continue;
    const vx = s.x - cx;
    const vy = s.y - cy;
    const len2 = vx * vx + vy * vy;
    const k = clamp(((o.x - cx) * vx + (o.y - cy) * vy) / len2, 0, 1);
    if (k >= 0.97) continue;
    const d = Math.hypot(cx + vx * k - o.x, cy + vy * k - o.y);
    if (d < 1.1) score += (1.1 - d) * 4;
    if (k < 0.45 && d < 1.8) score += (1.8 - d) * 3;   // right in front of the lens
  }
  return score;
}
function cutDirection(s, usual, now) {
  let best = usual;
  let bestScore = Infinity;
  for (const turn of [0, -0.45, 0.45, -0.9, 0.9, 1.35, -1.35]) {
    let score = cutScore(s, usual + turn, turn);
    if (now !== undefined) score += Math.abs(usual + turn - now) * 1.2;   // already rolling: rather stay near where it is
    if (score < bestScore) {
      bestScore = score;
      best = usual + turn;
    }
  }
  return best;
}

function goalCutCamera(cam, dt, t, shakeX, shakeY) {
  const s = game.lastScorer;
  const C = CAMERA3D;
  if (!broadcastCam.cut) {   // the cut: jump straight there
    const usual = Math.atan2(4.6, (s.x > 0 ? -1 : 1) * 2.6);   // near side, toward centre ice
    const a = cutDirection(s, usual);
    broadcastCam.cut = { x: s.x, y: s.y, usual: usual, a: a, va: 0, h: 1.55, vh: 0 };
  }
  const cut = broadcastCam.cut;
  const share = 1 - Math.exp(-3 * dt);
  cut.x += (s.x - cut.x) * share;
  cut.y += (s.y - cut.y) * share;
  // stand a few metres from the scorer (on the side picked at the cut),
  // drifting slowly closer
  const reach = 5.3 - t * 0.7;
  // Team-mates come to celebrate: walk around them if they get in the way...
  const round = springTo(cut.a, cutDirection(s, cut.usual, cut.a), cut.va, 0.7, dt);
  cut.a = round.value;
  cut.va = round.speed;
  const px = clamp(cut.x + Math.cos(cut.a) * reach, -27, 27);
  const pz = clamp(cut.y + Math.sin(cut.a) * reach, -10, 11.4);
  // ...and lift the camera over anybody right in front of the lens
  let near = 9;
  for (const o of game.skaters.concat(game.goalies)) if (o !== s) near = Math.min(near, Math.hypot(o.x - px, o.y - pz));
  const up = springTo(cut.h, lerp(3, 1.55, clamp((near - 1.4) / 1.4, 0, 1)), cut.vh, 0.35, dt);
  cut.h = up.value;
  cut.vh = up.speed;
  const fov = C.CUT_FOV - Math.min(6, t * 3);
  if (Math.abs(cam.fov - fov) > 0.01) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
  cam.position.set(px + shakeX * 0.3, cut.h + shakeY * 0.3, pz);
  cam.lookAt(cut.x, 1.05, cut.y);
}

// Start each match looking at centre ice
NHL.events.on('gameStart', resetCamera3d);
// A shot: zoom in a little and lean toward the net it goes at
NHL.events.on('shot', function (e) {
  broadcastCam.shot = 1;
  broadcastCam.shotDir = teamDir(e.team);
});
