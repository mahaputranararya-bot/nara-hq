// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/rink.js
// =====================================================================
//  What this file does:
//    Draws the rink seen from above: the ice, the real NHL lines and
//    circles, the boards and the two nets. Every position comes from
//    RINK (in metres) and goes through worldToScreen().
//    (Phase 1 will reuse drawRinkLines() to paint the 3D ice.)
//
//  Provides: drawBackground, rinkPath, drawRink, drawRinkLines,
//            drawCrease, drawTrapezoid, drawNet
//  Needs:    view.js (ctx, worldToScreen, toPixels, helpers),
//            RINK, GOALS (sim/rink.js), COLORS
// =====================================================================

'use strict';

function drawBackground() {
  ctx.fillStyle = '#071214';
  ctx.fillRect(VIEW_LEFT, 0, VIEW_RIGHT - VIEW_LEFT, VIEW_H);
}

// The outline of the rink (a rounded rectangle), as a canvas path.
// grow = pixels to add all around (used for the boards).
function rinkPath(grow) {
  grow = grow || 0;
  const topLeft = worldToScreen(RINK.left, RINK.top);
  roundedRectPath(topLeft.x - grow, topLeft.y - grow,
    toPixels(RINK.length) + grow * 2, toPixels(RINK.width) + grow * 2, toPixels(RINK.corner) + grow);
}

function drawRink() {
  // Ice surface, slightly darker toward the edges
  const centre = worldToScreen(RINK.cx, RINK.cy);
  rinkPath();
  const ice = ctx.createRadialGradient(centre.x, centre.y, 100, centre.x, centre.y, 700);
  ice.addColorStop(0, COLORS.ice);
  ice.addColorStop(1, COLORS.iceShade);
  ctx.fillStyle = ice;
  ctx.fill();

  // Clip so that lines near the ends don't poke out past the rounded corners
  ctx.save();
  rinkPath();
  ctx.clip();
  drawRinkLines();
  ctx.restore();

  // The boards seen from above: a white wall with a teal rail on top
  // and a thin dark line where the wall meets the ice.
  rinkPath(7);
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#f2f6f7';
  ctx.stroke();
  rinkPath(12);
  ctx.lineWidth = 4;
  ctx.strokeStyle = COLORS.teal;
  ctx.stroke();
  rinkPath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#7d8b90';
  ctx.stroke();
}

// A line straight across the rink (from the top boards to the bottom)
// at x, "width" metres wide. Never thinner than 2 pixels.
function drawCrossLine(x, width, color) {
  const a = worldToScreen(x - width / 2, RINK.top);
  const w = Math.max(2, toPixels(width));
  ctx.fillStyle = color;
  ctx.fillRect(a.x + toPixels(width) / 2 - w / 2, a.y, w, toPixels(RINK.width));
}

// A faceoff dot (or any filled circle on the ice), in metres
function drawIceDot(x, y, r, color) {
  const p = worldToScreen(x, y);
  fillCircle(p.x, p.y, toPixels(r), color);
}

function drawIceCircle(x, y, r, color, width) {
  const p = worldToScreen(x, y);
  strokeCircle(p.x, p.y, toPixels(r), color, width);
}

function drawRinkLines() {
  // Centre red line
  drawCrossLine(RINK.cx, RINK.lineWidth, COLORS.hockeyRed);

  // Blue lines (their inside edge is 7.62 m from the centre line)
  const blueMiddle = RINK.blueLineFromCentre + RINK.lineWidth / 2;
  drawCrossLine(RINK.cx - blueMiddle, RINK.lineWidth, COLORS.hockeyBlue);
  drawCrossLine(RINK.cx + blueMiddle, RINK.lineWidth, COLORS.hockeyBlue);

  // Goal lines (thin red), goalie trapezoids and creases
  for (const goal of GOALS) {
    drawCrossLine(goal.lineX, RINK.goalLineWidth, COLORS.hockeyRed);
    drawTrapezoid(goal);
    drawCrease(goal);
  }

  // Centre circle and dot (blue), with a faint teal ring as our own touch
  drawIceCircle(RINK.cx, RINK.cy, RINK.circleRadius, COLORS.hockeyBlue, 3);
  drawIceCircle(RINK.cx, RINK.cy, RINK.circleRadius * 0.8, 'rgba(0, 163, 173, 0.35)', 6);
  drawIceDot(RINK.cx, RINK.cy, RINK.centreDotRadius * 2, COLORS.hockeyBlue);

  // End-zone faceoff circles (red), with dots and the little hash marks
  for (const goal of GOALS) {
    const x = goal.lineX + goal.opens * RINK.endDotFromGoalLine;
    for (const side of [-1, 1]) {
      const y = RINK.cy + side * RINK.dotSideOffset;
      drawIceCircle(x, y, RINK.circleRadius, COLORS.hockeyRed, 2.5);
      drawIceDot(x, y, RINK.dotRadius, COLORS.hockeyRed);
      drawHashMarks(x, y);
    }
  }

  // Neutral-zone faceoff dots (5 feet from the blue lines)
  const neutralX = RINK.blueLineFromCentre - RINK.neutralDotFromBlueLine;
  for (const x of [RINK.cx - neutralX, RINK.cx + neutralX]) {
    for (const side of [-1, 1]) drawIceDot(x, RINK.cy + side * RINK.dotSideOffset, RINK.dotRadius, COLORS.hockeyRed);
  }
}

// The short lines sticking out of a faceoff circle toward the side boards
function drawHashMarks(x, y) {
  const apart = 0.85;   // half of the 1.7 m (5 ft 7 in) between the two marks
  const onCircle = Math.sqrt(RINK.circleRadius * RINK.circleRadius - apart * apart);
  ctx.strokeStyle = COLORS.hockeyRed;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const dx of [-apart, apart]) {
    for (const dir of [-1, 1]) {
      const a = worldToScreen(x + dx, y + dir * onCircle);
      const b = worldToScreen(x + dx, y + dir * (onCircle + 0.61));
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }
  ctx.stroke();
}

// The goalie's trapezoid: the only place behind the net where a goalie
// may play the puck (we just draw it, like a real rink).
function drawTrapezoid(goal) {
  const endX = goal.opens > 0 ? RINK.left : RINK.right;
  ctx.strokeStyle = COLORS.hockeyRed;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    const a = worldToScreen(goal.lineX, RINK.cy + side * RINK.trapezoidGoalLineHalf);
    const b = worldToScreen(endX, RINK.cy + side * RINK.trapezoidEndHalf);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
}

// The NHL goal crease: light blue, with straight sides 1.22 m from the
// middle and a curved front 1.83 m out.
function drawCrease(goal) {
  const r = RINK.creaseRadius;
  const half = RINK.creaseHalfWidth;
  const sideLength = Math.sqrt(r * r - half * half);   // where the straight sides meet the curve
  const centre = worldToScreen(goal.lineX, RINK.cy);
  const start = worldToScreen(goal.lineX, RINK.cy - half);
  const corner = worldToScreen(goal.lineX + goal.opens * sideLength, RINK.cy - half);
  const endAngle = Math.asin(half / r);
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(corner.x, corner.y);
  if (goal.opens > 0) ctx.arc(centre.x, centre.y, toPixels(r), -endAngle, endAngle);
  else ctx.arc(centre.x, centre.y, toPixels(r), Math.PI + endAngle, Math.PI - endAngle, true);
  const end = worldToScreen(goal.lineX, RINK.cy + half);
  ctx.lineTo(end.x, end.y);
  ctx.closePath();
  ctx.fillStyle = COLORS.crease;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.hockeyRed;
  ctx.stroke();
}

// A goal from above: a shaded floor, white mesh, and a red frame with posts.
function drawNet(goal) {
  const topLeft = worldToScreen(Math.min(goal.lineX, goal.backX), goal.top);
  const x = topLeft.x;
  const y = topLeft.y;
  const w = toPixels(RINK.goalDepth);
  const h = toPixels(goal.bottom - goal.top);
  ctx.fillStyle = 'rgba(20, 30, 35, 0.18)';
  ctx.fillRect(x, y, w, h);

  // Mesh: a simple grid of thin lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = x + 4; gx < x + w; gx += 4.5) {
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
  }
  for (let gy = y + 4; gy < y + h; gy += 4.5) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  ctx.stroke();

  // Frame: sides and back
  const line = worldToScreen(goal.lineX, goal.top);
  const back = worldToScreen(goal.backX, goal.bottom);
  ctx.strokeStyle = COLORS.hockeyRed;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(line.x, line.y);
  ctx.lineTo(back.x, line.y);
  ctx.lineTo(back.x, back.y);
  ctx.lineTo(line.x, back.y);
  ctx.stroke();
  for (const post of goal.posts) {
    const p = worldToScreen(post.x, post.y);
    fillCircle(p.x, p.y, Math.max(2.5, toPixels(RINK.postRadius)), COLORS.hockeyRed);
  }
}
