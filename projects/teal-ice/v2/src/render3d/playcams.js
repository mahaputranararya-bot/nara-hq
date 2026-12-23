// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/playcams.js
// =====================================================================
//  What this file does:
//    The two extra PLAY CAMERAS for the 3D view (C cycles them during a
//    match, or SETTINGS > CAMERA in the pause menu):
//
//    - TV (camera.js): the normal broadcast camera up in the stands.
//    - BEHIND PLAYER: low behind YOUR skater, always looking toward the
//      net you attack (like the "behind the play" camera of console
//      hockey games). Because the picture is turned, the keys are
//      turned too (input.js): W / Up = skate toward the net you attack,
//      A / D = left / right on the screen. When the puck is behind you,
//      the camera backs up and rises until you can see it.
//      DEFENDING: when the puck comes into your end, the camera glides
//      back and up to a spot above the glass behind your own net. You
//      see your net, the puck and everyone coming at you. It never turns
//      around, so the keys keep their meaning the whole match (turning
//      it would swap left and right in the middle of a duel).
//    - OVERHEAD: high above the ice looking almost straight down, the
//      whole width of the rink in the picture (good for passing). It
//      hides the roof beams and the jumbotron that would be in the way.
//
//    The camera never changes the game; it only decides where to look.
//    The goal celebration close-up, the replays, the TV intro and the
//    menus use their own cameras whatever mode is picked.
//
//  Provides: PLAY_CAMS, CAMERA_MODES, CAMERA_NAMES, playCam,
//            playCamera3d, cameraTurnsKeys, behindView, behindBackFor,
//            behindHome
//  Needs:    THREE camera (camera.js passes it in), blendedSim
//            (players.js), game, NHL.gameSettings, NHL.views, teamDir,
//            clamp, lerp, spotOnScreen / springTo (camera.js), showRoof3d (arena.js)
// =====================================================================

'use strict';

const CAMERA_MODES = ['tv', 'behind', 'overhead'];
const CAMERA_NAMES = { tv: 'TV', behind: 'BEHIND PLAYER', overhead: 'OVERHEAD' };

const PLAY_CAMS = {
  BEHIND: {
    BACK: 7.2,          // metres behind your skater
    HEIGHT: 3.4,        // metres above the ice
    AHEAD: 7,           // looks at a spot this far in front of him
    LOOK_H: 0.7,        // ...this high
    SIDE_KEEP: 0.8,     // share of his sideways spot the camera copies (stays off the side boards)
    PUCK_PULL: 0.25,    // the look point leans this share toward the puck
    FOV: 56,
    TIME: 0.34,         // about how many seconds it takes to glide to a new skater...
    TIME_BACK: 0.2,     // ...and to one who stands behind the camera: hurry, you can't see him
    LEAD: 0.18,         // looks this many seconds ahead of your skating, so it doesn't lag behind
    MAX_X: 28.6,        // never behind the end boards
    // THE PUCK IS BEHIND YOU (or wide to the side)? The camera backs up
    // and rises until the puck is in the picture again:
    BACK_MAX: 19,       // at most this far behind your skater
    RISE: 0.42,         // this much higher for every extra metre back
    PULL_TIME: 0.55,    // about how many seconds it takes to back up / come closer again
    // DEFENDING IN YOUR OWN END: the spot behind and above your own net
    HOME: {
      LEAD: 0.5,        // looks this many seconds ahead of a rush, so your net shows in time
      FROM: 1,          // the puck this far into your half: the camera starts to glide back...
      FULL: 9,          // ...and this far in: it is all the way there
      X: 35.5,          // metres from centre ice (the goal line is at 27.13, the boards at 30.5)
      HEIGHT: 10.5,
      LOOK_X: 22,       // looks at this spot in front of the net...
      LOOK_PUCK: 0.3,   // ...leaning this share toward the puck
      SIDE: 0.45,       // follows the puck sideways this much
      FOV: 55,
      TIME: 0.9,        // about how many seconds the glide takes to settle
      STAY: 5,          // once back there, the puck must come this much farther out before it leaves again
    },
  },
  OVERHEAD: {
    HEIGHT: 31,         // metres above the ice
    TILT_BACK: 6,       // metres toward the near side (a slight tilt, so players still look 3D)
    FOV: 44,
    FOLLOW: 2.4,
    MAX_X: 10,          // with the wide picture this still shows both nets near the ends
    Y_SHARE: 0.3,       // follows the puck across the rink only a little
    MAX_Y: 3,
  },
};

const playCam = {
  x: 0, y: 0,           // the smoothed spot the camera follows (game metres)
  lookY: 0,
  vx: 0, vy: 0, vLook: 0, vBack: 0,   // the speed of the glide (BEHIND PLAYER)
  deep: 0,              // BEHIND PLAYER: how far it wants to be at the defending spot
  back: 7.2,            // BEHIND PLAYER: how far behind your skater it is right now
  home: 0,              // BEHIND PLAYER: 0 = behind you, 1 = the defending spot behind your net
  homeSpeed: 0,
  time: 0.34,           // BEHIND PLAYER: how long the glide takes right now
  mode: '',             // the mode used last frame (a new mode jumps straight there)
};

function cameraMode() {
  const mode = NHL.gameSettings && NHL.gameSettings.camera;
  return CAMERA_MODES.indexOf(mode) >= 0 ? mode : 'tv';
}

// Does the BEHIND PLAYER camera turn the keys right now? (input.js asks)
function cameraTurnsKeys() {
  return cameraMode() === 'behind' && NHL.views && NHL.views.mode === '3d' && NHL.views.has3d &&
    game.screen === 'play';
}

// Called by updateCamera3d (camera.js) during normal play.
// Returns false for the TV camera (camera.js then does its own thing).
function playCamera3d(cam, dt, alpha, shakeX, shakeY) {
  const mode = cameraMode();
  if (mode === 'tv') {
    playCam.mode = 'tv';
    return false;
  }
  const jump = playCam.mode !== mode;
  playCam.mode = mode;
  cam.layers.enable(2);   // the near-side glass: only the TV camera hides it
  if (mode === 'behind') behindCamera(cam, dt, alpha, jump, shakeX, shakeY);
  else overheadCamera(cam, dt, alpha, jump, shakeX, shakeY);
  return true;
}

function setFov(cam, fov) {
  if (Math.abs(cam.fov - fov) > 0.01) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
}

// Low behind your skater, looking toward the net your team attacks
function behindCamera(cam, dt, alpha, jump, shakeX, shakeY) {
  const C = PLAY_CAMS.BEHIND;
  const who = game.controlled || (game.puck && game.puck.carrier) || game.puck;
  if (!who) return;
  const p = blendedSim(who, alpha);
  const puck = game.puck ? smoothPuck(alpha) : p;
  const dir = teamDir(0);   // the Sharks (you) attack this way
  // A spring (springTo, camera.js): when control jumps to another skater
  // it glides over there, instead of whipping across the rink
  playCam.time = lerp(playCam.time, (p.x - cam.position.x) * dir < 2 ? C.TIME_BACK : C.TIME, jump ? 1 : 0.2);
  const time = playCam.time;
  const glideTo = function (from, to, speed) {
    return jump ? { value: to, speed: 0 } : springTo(from, to, speed, time, Math.min(dt, 0.1));
  };
  const gx = glideTo(playCam.x, p.x + (who.vx || 0) * C.LEAD, playCam.vx);
  const gy = glideTo(playCam.y, p.y + (who.vy || 0) * C.LEAD, playCam.vy);
  const gl = glideTo(playCam.lookY, lerp(p.y, puck.y, C.PUCK_PULL), playCam.vLook);
  playCam.x = gx.value; playCam.vx = gx.speed;
  playCam.y = gy.value; playCam.vy = gy.speed;
  playCam.lookY = gl.value; playCam.vLook = gl.speed;
  // Back up until the puck fits in the picture (smoothly)
  const wantBack = behindBackFor(playCam.x, playCam.y, playCam.lookY, puck, dir);
  const gb = springTo(playCam.back, wantBack, playCam.vBack, C.PULL_TIME, Math.min(dt, 0.1));
  playCam.back = jump ? wantBack : gb.value;
  playCam.vBack = jump ? 0 : gb.speed;
  const v = behindView(playCam.x, playCam.y, playCam.lookY, playCam.back, dir);
  // The puck is in your end: glide to the spot behind your net
  const H = C.HOME;
  const coming = game.puck ? clamp(game.puck.vx, -10, 10) * H.LEAD : 0;
  const depth = -(puck.x + coming) * dir - H.FROM;   // metres into your half
  // (it leaves later than it came, so a puck going to and fro over the
  // blue line doesn't swing the camera to and fro as well)
  playCam.deep = clamp(jump ? 0 : playCam.deep, clamp(depth / (H.FULL - H.FROM), 0, 1), clamp((depth + H.STAY) / (H.FULL - H.FROM), 0, 1));
  const deep = playCam.deep;
  const glide = springTo(playCam.home, deep, playCam.homeSpeed, H.TIME, Math.min(dt, 0.1));
  playCam.home = jump ? deep : clamp(glide.value, 0, 1);
  playCam.homeSpeed = jump ? 0 : glide.speed;
  behindHome(v, playCam.home, puck, playCam.lookY, dir);
  setFov(cam, lerp(C.FOV, H.FOV, playCam.home));
  cam.position.set(v.from.x + shakeX, v.from.h + shakeY, v.from.y);
  cam.lookAt(v.at.x + shakeX * 0.5, v.at.h, v.at.y);
}

// Move the view v toward the defending spot (k: 0 = not at all, 1 = there)
function behindHome(v, k, puck, lookY, dir) {
  if (k <= 0) return v;
  const H = PLAY_CAMS.BEHIND.HOME;
  const lookX = -dir * H.LOOK_X;
  v.from.x = lerp(v.from.x, -dir * H.X, k);
  v.from.h = lerp(v.from.h, H.HEIGHT, k);
  v.from.y = lerp(v.from.y, puck.y * H.SIDE, k);
  v.at.x = lerp(v.at.x, lookX + (puck.x - lookX) * H.LOOK_PUCK, k);
  v.at.h = lerp(v.at.h, 0, k);
  v.at.y = lerp(v.at.y, lerp(lookY, puck.y, 0.5) * 0.6, k);
  return v;
}

// Where the BEHIND PLAYER camera stands and looks when it is "back" metres behind you
const behindSpots = { from: { x: 0, h: 0, y: 0 }, at: { x: 0, h: 0, y: 0 } };
function behindView(x, y, lookY, back, dir) {
  const C = PLAY_CAMS.BEHIND;
  behindSpots.from.x = clamp(x - dir * back, -C.MAX_X, C.MAX_X);
  behindSpots.from.h = C.HEIGHT + (back - C.BACK) * C.RISE;
  behindSpots.from.y = y * C.SIDE_KEEP;
  behindSpots.at.x = x + dir * (C.AHEAD - (back - C.BACK) * 0.5);
  behindSpots.at.h = C.LOOK_H;
  behindSpots.at.y = lookY;
  return behindSpots;
}

// The smallest distance behind you that has the puck in the picture
function behindBackFor(x, y, lookY, puck, dir) {
  const C = PLAY_CAMS.BEHIND;
  for (let back = C.BACK; back < C.BACK_MAX; back += 1) {
    const v = behindView(x, y, lookY, back, dir);
    const s = spotOnScreen(v.from, v.at, C.FOV, puck.x, 0, puck.y);
    if (!s.behind && Math.abs(s.x) < 0.85 && s.y > -0.85) return back;
  }
  return C.BACK_MAX;
}

// High above the ice, the whole width of the rink in the picture
function overheadCamera(cam, dt, alpha, jump, shakeX, shakeY) {
  const C = PLAY_CAMS.OVERHEAD;
  const p = game.puck ? blendedSim(game.puck, alpha) : { x: 0, y: 0 };
  const share = jump ? 1 : 1 - Math.exp(-C.FOLLOW * Math.min(dt, 0.1));
  playCam.x += (clamp(p.x, -C.MAX_X, C.MAX_X) - playCam.x) * share;
  playCam.y += (clamp(p.y * C.Y_SHARE, -C.MAX_Y, C.MAX_Y) - playCam.y) * share;
  setFov(cam, C.FOV);
  showRoof3d(false);   // the roof beams, lamps and jumbotron hang between this camera and the ice
  cam.position.set(playCam.x + shakeX, C.HEIGHT + shakeY, playCam.y + C.TILT_BACK);
  cam.lookAt(playCam.x + shakeX * 0.5, 0, playCam.y);
}
