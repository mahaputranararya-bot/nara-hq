// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/frame.js
// =====================================================================
//  What this file does:
//    Draws one frame of a match in 3D:
//      1. moves the players, puck, ring, spray and camera to where the
//         game says they are (blended between steps, like the 2D view);
//      2. renders the 3D picture on the bottom canvas;
//      3. draws the OVERLAY on the top canvas (which is see-through):
//         the scoreboard, FACEOFF / GOAL! / period messages, the shot
//         power bar above your skater, the minimap (N), the pause screen
//         and the "sound off" note. These are the same drawing functions the 2D
//         view uses (render2d/hud.js).
//    It only READS the game; drawing never changes the match.
//
//  Provides: start3dWorld, draw3d, projectToScreen
//  Needs:    everything else in src/render3d, render2d (ctx, hud.js,
//            minimap.js),
//            game, CONFIG, COLORS
// =====================================================================

'use strict';

let world3dBuilt = false;

// Build the rink, nets, players and spray once. Returns true if 3D works.
function start3dWorld() {
  if (world3dBuilt) return true;
  if (!setup3d()) return false;
  buildRink3d();
  buildNets3d();
  buildEffects3d();
  buildPlayers3d();
  resetCamera3d();
  world3dBuilt = true;
  return true;
}

// Where a point on the ice (game metres, plus a height) shows up on the
// screen, in the 1280 x 720 overlay's pixels.
// (The answer is written into one shared object, to avoid making a new
// one every frame. Copy it if you need to keep it.)
const projected = { x: 0, y: 0, behind: false };
let projectVector = null;   // a spare 3D point, made the first time it is needed
function projectToScreen(x, y, height) {
  if (!projectVector) projectVector = new THREE.Vector3();
  const v = simTo3d(x, y, height, projectVector).project(NHL.r3d.camera);
  projected.x = (v.x + 1) / 2 * VIEW_W;
  projected.y = (1 - v.y) / 2 * VIEW_H;
  projected.behind = v.z > 1;   // behind the camera: don't draw it
  return projected;
}

// The shot power bar, drawn on the overlay just above the skater's head
function drawPowerBar3d(s, alpha) {
  if (!s.charging) return;
  const p = blendedSim(s, alpha);
  const top = PLAYER3D.HEAD_TOP + 0.35;
  const at = projectToScreen(p.x, p.y, top);
  if (at.behind) return;
  const w = 48;
  const h = 8;
  const x = at.x - w / 2;
  const y = at.y - h - 6;
  ctx.fillStyle = 'rgba(11, 15, 16, 0.8)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = s.charge >= 1 ? COLORS.orange : COLORS.teal;
  ctx.fillRect(x, y, w * s.charge, h);
}

// alpha = how far we are between the last two game steps (0..1)
// dt    = real seconds since the last frame
function draw3d(alpha, dt) {
  const r3d = NHL.r3d;
  updatePlayers3d(alpha, dt);
  updateEffects3d();
  updateCamera3d(dt, alpha);
  r3d.renderer.render(r3d.scene, r3d.camera);
  // How many separate things the graphics card drew this frame (for testing speed)
  r3d.drawCalls = r3d.renderer.info.render.calls;
  r3d.triangles = r3d.renderer.info.render.triangles;

  // The overlay on the see-through top canvas
  resetCanvasTransform();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  for (const s of game.skaters) drawPowerBar3d(s, alpha);
  drawMinimap(alpha);   // N shows / hides it (render2d/minimap.js)
  drawHud();
  drawMatchMessages();
  if (game.paused) drawPauseOverlay();
  drawMuteIcon();
}
