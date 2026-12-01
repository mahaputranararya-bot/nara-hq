// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/camera.js
// =====================================================================
//  What this file does:
//    The TV "broadcast" camera. Like a real hockey broadcast, it sits
//    high up on one side of the rink (the side nearest you), looks down
//    at about 39 degrees, and slides left and right along the rink to
//    follow the puck.
//
//    - It looks a little AHEAD of the puck (where the puck is going),
//      so a rush up the ice has room in front of it.
//    - It moves SMOOTHLY: each frame it only covers part of the distance
//      to where it wants to be, so it glides instead of jerking.
//    - It is CLAMPED: it never slides so far that it shows lots of empty
//      space past the end boards.
//    - During the goal celebration it shakes a little.
//
//    The numbers were chosen so the whole width of the rink fits on
//    screen: the far boards sit just under the scoreboard and the near
//    boards just above the bottom of the screen.
//
//    The camera never changes the game. It uses the real time between
//    frames (not game steps), because it is only for the looks.
//
//  Provides: CAMERA3D, broadcastCam, resetCamera3d, updateCamera3d
//            (and reads NHL.r3d.testCamera, a test-only override)
//  Needs:    THREE, NHL.r3d, blendedSim (players.js), game, RINK,
//            effects (render2d/effects.js), CONFIG, clamp, effectRandom
// =====================================================================

'use strict';

const CAMERA3D = {
  FOV: 38,             // how much the camera sees, top to bottom (degrees)
  HEIGHT: 23,          // metres above the ice
  BACK: 28,            // metres from centre ice toward the near side
  AIM_Y: 0,            // the camera aims at this game y (0 = the middle of the rink)
                       // HEIGHT, BACK and AIM_Y make it look down at about 39 degrees
  LOOK_AHEAD: 0.3,     // look this many seconds ahead of the puck...
  MAX_LOOK_AHEAD: 5,   // ...but never more than this many metres
  FOLLOW: 2.6,         // how fast it catches up (bigger = snappier, smaller = floatier)
  MAX_X: 12.5,         // how far from centre ice it may slide (so it stops near the end boards)
  SHAKE: 0.25,         // biggest shake after a goal (metres)
};

const broadcastCam = {
  x: 0,                // the game x the camera is looking at right now
};

// Jump straight to the puck (new match, or switching to the 3D view)
function resetCamera3d() {
  broadcastCam.x = clamp(game.puck ? game.puck.x : 0, -CAMERA3D.MAX_X, CAMERA3D.MAX_X);
}

// Where the camera wants to look: the puck, plus a bit of where it's heading
function cameraTargetX(alpha) {
  const puck = game.puck;
  if (!puck) return 0;
  const p = blendedSim(puck, alpha);
  const ahead = clamp(puck.vx * CAMERA3D.LOOK_AHEAD, -CAMERA3D.MAX_LOOK_AHEAD, CAMERA3D.MAX_LOOK_AHEAD);
  return clamp(p.x + ahead, -CAMERA3D.MAX_X, CAMERA3D.MAX_X);
}

// dt = real seconds since the last frame
function updateCamera3d(dt, alpha) {
  const cam = NHL.r3d.camera;
  const target = cameraTargetX(alpha);
  // Cover a share of the distance each frame. Using exp() makes the
  // glide the same on fast and slow screens.
  const share = 1 - Math.exp(-CAMERA3D.FOLLOW * dt);
  broadcastCam.x += (target - broadcastCam.x) * share;

  // A small shake after a goal (the same timer the 2D view uses)
  let shakeX = 0;
  let shakeY = 0;
  if (effects.shakeTimer > 0) {
    const s = CAMERA3D.SHAKE * (effects.shakeTimer / CONFIG.SHAKE_TIME);
    shakeX = effectRandom(-s, s);
    shakeY = effectRandom(-s, s);
  }

  // TEST ONLY: tests can set NHL.r3d.testCamera = { x, y, z, lookX, lookY, lookZ }
  // (3D metres) to take close-up pictures from any angle. The game itself
  // never sets it, and there is no key for it.
  const test = NHL.r3d.testCamera;
  if (test) {
    cam.position.set(test.x, test.y, test.z);
    cam.lookAt(test.lookX, test.lookY, test.lookZ);
    return;
  }

  if (cam.fov !== CAMERA3D.FOV) {
    cam.fov = CAMERA3D.FOV;
    cam.updateProjectionMatrix();
  }
  // High on the near side (+z), level with the spot it looks at
  cam.position.set(broadcastCam.x + shakeX, CAMERA3D.HEIGHT + shakeY, CAMERA3D.BACK);
  cam.lookAt(broadcastCam.x + shakeX, 0, CAMERA3D.AIM_Y);
}

// Start each match looking at centre ice
NHL.events.on('gameStart', resetCamera3d);
