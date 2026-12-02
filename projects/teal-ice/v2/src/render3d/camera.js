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
//    - After a GOAL it eases toward the net, pushes in slowly and shakes
//      (a smooth shake, not random jitter).
//    - On the RESULT screen it slowly circles centre ice.
//
//    The camera never changes the game. It uses the real time between
//    frames (not game steps), because it is only for the looks.
//    W / Up still moves your skater AWAY from the camera (up the screen).
//
//  Provides: CAMERA3D, broadcastCam, resetCamera3d, updateCamera3d
//            (and reads NHL.r3d.testCamera, a test-only override)
//  Needs:    THREE, NHL.r3d, blendedSim (players.js), game, RINK, GOALS,
//            teamDir (sim), effects (render2d/effects.js), CONFIG, clamp,
//            lerp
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
  FOLLOW: 2.4,         // how fast it catches up (bigger = snappier, smaller = floatier)
  MAX_X: 21,           // how far from centre ice it may look (so it stops near the end boards)
  ZOOM_FOV: 27,        // field of view during a breakaway (smaller = closer)
  ZOOM_SPEED: 1.6,     // how quickly it zooms in and out
  GOAL_FOV: 29,        // slow push-in after a goal
  SHAKE: 0.22,         // biggest shake after a goal (metres)
};

const broadcastCam = {
  x: 0,                // the game x the camera is looking at right now
  y: 0,                // the game y it aims at
  fov: CAMERA3D.FOV,
  zoom: 0,             // 0 = normal, 1 = full breakaway zoom
  shakeTime: 0,        // counts up during a shake (for the smooth wobble)
  orbit: 0,            // result screen: how far around the circle the camera is
};

// Jump straight to the puck (new match, or switching to the 3D view)
function resetCamera3d() {
  broadcastCam.x = clamp(game.puck ? game.puck.x : 0, -CAMERA3D.MAX_X, CAMERA3D.MAX_X);
  broadcastCam.y = CAMERA3D.AIM_Y;
  broadcastCam.fov = CAMERA3D.FOV;
  broadcastCam.zoom = 0;
}

// Where the camera wants to look: the puck, plus a bit of where it's heading
function cameraTarget(alpha) {
  const puck = game.puck;
  if (!puck) return { x: 0, y: CAMERA3D.AIM_Y };
  const p = blendedSim(puck, alpha);
  // After a goal: ease toward the net that was scored on
  if (game.phase === 'goal') {
    const goal = GOALS[game.lastGoalTeam === 0 ? 1 : 0];
    return { x: clamp(goal.lineX * 0.75, -CAMERA3D.MAX_X, CAMERA3D.MAX_X), y: CAMERA3D.AIM_Y };
  }
  const ahead = clamp(puck.vx * CAMERA3D.LOOK_AHEAD, -CAMERA3D.MAX_LOOK_AHEAD, CAMERA3D.MAX_LOOK_AHEAD);
  return {
    x: clamp(p.x + ahead, -CAMERA3D.MAX_X, CAMERA3D.MAX_X),
    y: CAMERA3D.AIM_Y + p.y * CAMERA3D.TILT_FOLLOW,
  };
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
  const target = cameraTarget(alpha);
  // Cover a share of the distance each frame. Using exp() makes the
  // glide the same on fast and slow screens.
  const share = 1 - Math.exp(-C.FOLLOW * dt);
  broadcastCam.x += (target.x - broadcastCam.x) * share;
  broadcastCam.y += (target.y - broadcastCam.y) * share * 0.6;

  // Zoom: breakaway in, goal push-in, otherwise normal
  const wantZoom = breakawayAmount();
  broadcastCam.zoom += (wantZoom - broadcastCam.zoom) * (1 - Math.exp(-C.ZOOM_SPEED * dt));
  let wantFov = lerp(C.FOV, C.ZOOM_FOV, broadcastCam.zoom);
  if (game.phase === 'goal') wantFov = C.GOAL_FOV;
  broadcastCam.fov += (wantFov - broadcastCam.fov) * (1 - Math.exp(-1.2 * dt));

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

  if (Math.abs(cam.fov - broadcastCam.fov) > 0.01) {
    cam.fov = broadcastCam.fov;
    cam.updateProjectionMatrix();
  }
  // High on the near side (+z). It slides part of the way and turns the rest.
  cam.position.set(broadcastCam.x * C.TRUCK + shakeX, C.HEIGHT + shakeY, C.BACK);
  cam.lookAt(broadcastCam.x + shakeX * 0.5, 0, broadcastCam.y);
}

// Start each match looking at centre ice
NHL.events.on('gameStart', resetCamera3d);
