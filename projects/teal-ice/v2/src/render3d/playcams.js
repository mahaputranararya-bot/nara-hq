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
//      A / D = left / right on the screen.
//    - OVERHEAD: high above the ice looking almost straight down, the
//      whole width of the rink in the picture (good for passing).
//
//    The camera never changes the game; it only decides where to look.
//    The goal celebration close-up, the replays, the TV intro and the
//    menus use their own cameras whatever mode is picked.
//
//  Provides: PLAY_CAMS, CAMERA_MODES, CAMERA_NAMES, playCam,
//            playCamera3d, cameraTurnsKeys
//  Needs:    THREE camera (camera.js passes it in), blendedSim
//            (players.js), game, NHL.gameSettings, NHL.views, teamDir,
//            clamp, lerp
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
    FOLLOW: 5,          // how quickly it catches up (bigger = tighter)
    MAX_X: 28.6,        // never behind the end boards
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
  const puck = game.puck ? blendedSim(game.puck, alpha) : p;
  const dir = teamDir(0);   // the Sharks (you) attack this way
  const share = jump ? 1 : 1 - Math.exp(-C.FOLLOW * Math.min(dt, 0.1));
  playCam.x += (p.x - playCam.x) * share;
  playCam.y += (p.y - playCam.y) * share;
  const wantLook = lerp(p.y, puck.y, C.PUCK_PULL);
  playCam.lookY += (wantLook - playCam.lookY) * share;
  setFov(cam, C.FOV);
  const camX = clamp(playCam.x - dir * C.BACK, -C.MAX_X, C.MAX_X);
  cam.position.set(camX + shakeX, C.HEIGHT + shakeY, playCam.y * C.SIDE_KEEP);
  cam.lookAt(playCam.x + dir * C.AHEAD + shakeX * 0.5, C.LOOK_H, playCam.lookY);
}

// High above the ice, the whole width of the rink in the picture
function overheadCamera(cam, dt, alpha, jump, shakeX, shakeY) {
  const C = PLAY_CAMS.OVERHEAD;
  const p = game.puck ? blendedSim(game.puck, alpha) : { x: 0, y: 0 };
  const share = jump ? 1 : 1 - Math.exp(-C.FOLLOW * Math.min(dt, 0.1));
  playCam.x += (clamp(p.x, -C.MAX_X, C.MAX_X) - playCam.x) * share;
  playCam.y += (clamp(p.y * C.Y_SHARE, -C.MAX_Y, C.MAX_Y) - playCam.y) * share;
  setFov(cam, C.FOV);
  cam.position.set(playCam.x + shakeX, C.HEIGHT + shakeY, playCam.y + C.TILT_BACK);
  cam.lookAt(playCam.x + shakeX * 0.5, 0, playCam.y);
}
