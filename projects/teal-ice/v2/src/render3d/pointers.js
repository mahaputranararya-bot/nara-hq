// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/pointers.js
// =====================================================================
//  What this file does:
//    Makes sure you never lose your skater or the puck in the 3D view.
//    Drawn on the see-through top canvas, on top of the 3D picture:
//
//    - A small teal arrowhead floats over the head of the skater YOU
//      control (when two Sharks stand close together you still know
//      which one is you).
//    - A small orange arrowhead floats over the puck when you don't have
//      it, so you always see who to poke or check. (The puck itself is
//      only about 7 pixels wide in the TV camera.)
//    - If your skater or the puck is outside the picture, an arrow at the
//      edge of the screen points to it: "YOU" or "PUCK 14 m" (how far the
//      puck is from your skater).
//
//    It only reads the game. The Classic 2D view shows the whole rink, so
//    it doesn't need these.
//
//  Provides: POINTERS, drawPointers3d, edgeSpot
//  Needs:    ctx / drawText / roundedRectPath (render2d/view.js), game,
//            blendedSim, PLAYER3D (players.js), projectToScreen
//            (frame.js), NHL.r3d, THREE
// =====================================================================

'use strict';

const POINTERS = {
  EDGE: { left: 62, right: 62, top: 112, bottom: 100 },   // the edge arrows stay this far inside the screen
  PHONE_EDGE: { left: 62, right: 62, top: 190, bottom: 210 },
  SEEN: 14,            // a spot this many pixels inside the screen counts as "in the picture"
  YOU_COLOR: '#19c8d2',
  PUCK_COLOR: '#ff9a3c',
  HEAD_GAP: 0.05,      // the arrowhead floats this far above your skater's helmet (metres)
  PUCK_GAP: 0.4,      // ...and above the puck
  PUCK_SIZE: 8,        // how big the puck's arrowhead is (pixels)
};

let pointerVector = null;

// Where a spot off the screen should get its arrow. dirX / dirY = the way
// from the middle of the screen to the spot. Returns { x, y, angle }.
function edgeSpot(dirX, dirY) {
  // (on a phone: also away from the thumbs at the bottom)
  const E = phoneOn() ? POINTERS.PHONE_EDGE : POINTERS.EDGE;
  const cx = VIEW_W / 2 + (E.left - E.right) / 2;
  const cy = (E.top + VIEW_H - E.bottom) / 2;
  const halfW = (VIEW_RIGHT - VIEW_LEFT - E.right - E.left) / 2;
  const halfH = (VIEW_H - E.bottom - E.top) / 2;
  const len = Math.hypot(dirX, dirY) || 1;
  const dx = dirX / len;
  const dy = dirY / len;
  const k = Math.min(halfW / Math.max(1e-6, Math.abs(dx)), halfH / Math.max(1e-6, Math.abs(dy)));
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}

// Is a spot on the ice in the picture? If not: which way is it?
function findOnScreen(x, y, height) {
  const at = projectToScreen(x, y, height);
  const S = POINTERS.SEEN;
  if (!at.behind && at.x > VIEW_LEFT + S && at.x < VIEW_RIGHT - S && at.y > S && at.y < VIEW_H - S) {
    return { seen: true, x: at.x, y: at.y };
  }
  if (!pointerVector) pointerVector = new THREE.Vector3();
  // In the camera's own directions: x = right, y = up, z = toward us
  const v = simTo3d(x, y, height, pointerVector).applyMatrix4(NHL.r3d.camera.matrixWorldInverse);
  if (v.z > -0.5) return { seen: false, dirX: v.x, dirY: Math.abs(v.z) + Math.abs(v.y) };   // behind the camera: point down
  return { seen: false, dirX: at.x - VIEW_W / 2, dirY: at.y - VIEW_H / 2 };
}

// A small arrowhead pointing down at (x, y)
function drawMarker(x, y, size, color) {
  if (phoneOn()) size *= 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size, y - size * 1.25);
  ctx.lineTo(x, y - size * 0.85);
  ctx.lineTo(x + size, y - size * 1.25);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(6, 12, 14, 0.85)';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}

// The arrow at the edge of the screen, with its label
function drawEdgeArrow(dirX, dirY, label, color) {
  const e = edgeSpot(dirX, dirY);
  phoneBigger(1.5, e.x, e.y, function () { drawEdgeArrowAt(e, label, color); });
}
function drawEdgeArrowAt(e, label, color) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6, 12, 14, 0.82)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.rotate(e.angle);
  ctx.beginPath();
  ctx.moveTo(38, 0);
  ctx.lineTo(24, -11);
  ctx.lineTo(24, 11);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  const lines = label.split('\n');
  drawTextToFit(lines[0], e.x, e.y + (lines.length > 1 ? -6 : 1), 14, 44, '#ffffff', 'center');
  if (lines.length > 1) drawTextToFit(lines[1], e.x, e.y + 10, 13, 42, color, 'center', FONT_TEXT);
}

// Called by draw3d every frame during play (not during replays)
function drawPointers3d(alpha) {
  if (!game.puck || (game.phase !== 'live' && game.phase !== 'faceoff')) return;
  const P = POINTERS;
  const you = game.controlled;
  if (you) {
    const p = blendedSim(you, alpha);
    const head = findOnScreen(p.x, p.y, PLAYER3D.HEAD_TOP * 0.5);
    if (head.seen) {
      if (!you.charging) {   // (the shot power bar takes this spot while you charge)
        const at = projectToScreen(p.x, p.y, PLAYER3D.HEAD_TOP + P.HEAD_GAP);
        if (!at.behind) drawMarker(at.x, at.y, 9, P.YOU_COLOR);
      }
    } else {
      drawEdgeArrow(head.dirX, head.dirY, 'YOU', P.YOU_COLOR);
    }
  }
  const puck = game.puck;
  if (puck.carrier && puck.carrier === you) return;   // you have it: your own marker is enough
  const q = smoothPuck(alpha);   // where it is drawn (smooth.js)
  const seen = findOnScreen(q.x, q.y, puck.z || 0);
  if (!seen.seen) {
    const far = you ? Math.round(Math.hypot(you.x - puck.x, you.y - puck.y)) : 0;
    drawEdgeArrow(seen.dirX, seen.dirY, 'PUCK' + (you ? '\n' + far + ' m' : ''), P.PUCK_COLOR);
  } else {
    const at = projectToScreen(q.x, q.y, (puck.z || 0) + P.PUCK_GAP);
    if (!at.behind) drawMarker(at.x, at.y, P.PUCK_SIZE, P.PUCK_COLOR);
  }
}
