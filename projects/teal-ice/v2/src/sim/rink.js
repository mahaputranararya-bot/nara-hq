// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/rink.js
// =====================================================================
//  What this file does:
//    The size and shape of a real NHL rink, in metres, plus the two
//    goals and the maths for bouncing off the boards, the nets and the
//    posts.
//
//  Where things are ("world coordinates", in metres):
//    (0, 0) is the centre dot.
//    x goes along the rink: -30.48 (left end boards) to +30.48 (right end).
//    y goes across it:      -12.955 (top boards in the 2D view) to +12.955.
//    The Sharks defend the LEFT goal and attack to the right.
//    (In the 3D view, y will become "depth" and a new height axis is added.)
//
//  Provides: RINK (= NHL.RINK), GOALS (= NHL.GOALS), makeGoal,
//            keepInsideRink, bounceOff, collideWithSegment,
//            collideWithCircle, isInsideANet
//  Needs:    clamp (helpers.js)
// =====================================================================

'use strict';

const RINK = {
  // Real NHL measurements
  length: 60.96,              // 200 feet
  width: 25.91,               // 85 feet
  corner: 8.53,               // radius of the rounded corners (28 feet)
  goalLineFromEnd: 3.35,      // goal lines are 11 feet from the end boards
  blueLineFromCentre: 7.62,   // blue lines are 25 feet from the centre line
  lineWidth: 0.305,           // red centre line and blue lines are 1 foot wide
  goalLineWidth: 0.05,        // goal lines are 2 inches wide
  circleRadius: 4.57,         // centre circle and faceoff circles (15 feet)
  centreDotRadius: 0.15,
  dotRadius: 0.305,           // faceoff dots are 2 feet across
  endDotFromGoalLine: 6.1,    // end-zone faceoff dots: 20 feet out from the goal line...
  dotSideOffset: 6.71,        // ...and 22 feet to each side of the middle
  neutralDotFromBlueLine: 1.52, // neutral-zone dots: 5 feet from the blue line
  creaseRadius: 1.83,         // the blue goal crease (6 feet)
  creaseHalfWidth: 1.22,      // the crease's straight sides are 4 feet from the middle
  trapezoidGoalLineHalf: 2.74, // goalie trapezoid behind the net: 18 feet wide at the goal line...
  trapezoidEndHalf: 4.27,      // ...and 28 feet wide at the end boards
  goalHalfWidth: 0.915,       // the goal mouth is 1.83 m (6 feet) wide
  goalDepth: 1.1,             // and about 1.1 m deep
  postRadius: 0.05,           // a real post is about 0.03 m; a bit thicker so post hits "ding" more often
};
RINK.left = -RINK.length / 2;
RINK.right = RINK.length / 2;
RINK.top = -RINK.width / 2;
RINK.bottom = RINK.width / 2;
RINK.cx = 0;   // centre of the ice
RINK.cy = 0;
NHL.RINK = RINK;

// The two goals. "opens" says which way the open side of the net faces:
// +1 = opens to the right, -1 = opens to the left.
// The Sharks (team 0) defend GOALS[0] on the left and attack to the right.
function makeGoal(lineX, opens) {
  const half = RINK.goalHalfWidth;
  const top = RINK.cy - half;
  const bottom = RINK.cy + half;
  const backX = lineX - opens * RINK.goalDepth;
  return {
    lineX: lineX,            // x of the goal line (the puck must cross it to score)
    opens: opens,
    top: top,
    bottom: bottom,
    backX: backX,
    posts: [{ x: lineX, y: top }, { x: lineX, y: bottom }],
    // The net's three sides, as line segments [x1, y1, x2, y2]
    walls: [
      [lineX, top, backX, top],       // side
      [backX, top, backX, bottom],    // back
      [lineX, bottom, backX, bottom], // other side
    ],
    // Skaters also can't skate in through the front
    front: [lineX, top, lineX, bottom],
  };
}

const GOALS = [
  makeGoal(RINK.left + RINK.goalLineFromEnd, +1),
  makeGoal(RINK.right - RINK.goalLineFromEnd, -1),
];
NHL.GOALS = GOALS;


// ---------------------------------------------------------------------
//  WALLS - bouncing off the boards, the nets and the posts
// ---------------------------------------------------------------------
// The rink is a rectangle with rounded corners. In a corner, the wall is
// part of a circle, so we check the distance from that circle's centre.
// Everywhere else the wall is straight and we just check x or y.
// Returns how hard the object hit the wall (0 = no hit).
function keepInsideRink(obj, radius, bounce) {
  const R = RINK.corner;
  const innerLeft = RINK.left + R;
  const innerRight = RINK.right - R;
  const innerTop = RINK.top + R;
  const innerBottom = RINK.bottom - R;

  // Which corner circle (if any) are we near?
  let cornerX = null;
  let cornerY = null;
  if (obj.x < innerLeft) cornerX = innerLeft;
  if (obj.x > innerRight) cornerX = innerRight;
  if (obj.y < innerTop) cornerY = innerTop;
  if (obj.y > innerBottom) cornerY = innerBottom;

  if (cornerX !== null && cornerY !== null) {
    // Curved corner: stay within (R - radius) of the corner's centre.
    const dx = obj.x - cornerX;
    const dy = obj.y - cornerY;
    const d = Math.hypot(dx, dy);
    const maxD = R - radius;
    if (d > maxD) {
      const nx = dx / d;
      const ny = dy / d;
      obj.x = cornerX + nx * maxD;
      obj.y = cornerY + ny * maxD;
      // The wall pushes back toward the corner centre (the inward normal)
      return bounceOff(obj, -nx, -ny, bounce);
    }
    return 0;
  }

  // Straight boards
  let hit = 0;
  if (obj.x < RINK.left + radius) {
    obj.x = RINK.left + radius;
    hit = Math.max(hit, bounceOff(obj, 1, 0, bounce));
  }
  if (obj.x > RINK.right - radius) {
    obj.x = RINK.right - radius;
    hit = Math.max(hit, bounceOff(obj, -1, 0, bounce));
  }
  if (obj.y < RINK.top + radius) {
    obj.y = RINK.top + radius;
    hit = Math.max(hit, bounceOff(obj, 0, 1, bounce));
  }
  if (obj.y > RINK.bottom - radius) {
    obj.y = RINK.bottom - radius;
    hit = Math.max(hit, bounceOff(obj, 0, -1, bounce));
  }
  return hit;
}

// Reflect a velocity off a wall. (nx, ny) is the wall's normal: an arrow
// of length 1 pointing away from the wall, back into the rink.
// bounce = 1 keeps all the speed, 0 kills it. Returns the impact speed.
function bounceOff(obj, nx, ny, bounce) {
  const into = obj.vx * nx + obj.vy * ny;  // speed toward the wall (negative = moving into it)
  if (into >= 0) return 0;                 // already moving away: nothing to do
  obj.vx -= (1 + bounce) * into * nx;
  obj.vy -= (1 + bounce) * into * ny;
  // Scraping along the boards also costs a little speed
  obj.vx *= 0.96;
  obj.vy *= 0.96;
  return -into;
}

// Bump a round object off a straight line segment (a side of a net).
// We find the closest point on the segment; if it is closer than the
// object's radius, we push the object out and bounce it.
function collideWithSegment(obj, radius, seg, bounce) {
  const ax = seg[0], ay = seg[1], bx = seg[2], by = seg[3];
  const abx = bx - ax;
  const aby = by - ay;
  const t = clamp(((obj.x - ax) * abx + (obj.y - ay) * aby) / (abx * abx + aby * aby), 0, 1);
  const closestX = ax + abx * t;
  const closestY = ay + aby * t;
  const dx = obj.x - closestX;
  const dy = obj.y - closestY;
  const d = Math.hypot(dx, dy);
  if (d >= radius || d === 0) return 0;
  const nx = dx / d;
  const ny = dy / d;
  obj.x = closestX + nx * radius;
  obj.y = closestY + ny * radius;
  return bounceOff(obj, nx, ny, bounce);
}

// Bump a round object off a round post (or any fixed circle).
function collideWithCircle(obj, radius, cx, cy, circleRadius, bounce) {
  const dx = obj.x - cx;
  const dy = obj.y - cy;
  const d = Math.hypot(dx, dy);
  const minD = radius + circleRadius;
  if (d >= minD || d === 0) return 0;
  const nx = dx / d;
  const ny = dy / d;
  obj.x = cx + nx * minD;
  obj.y = cy + ny * minD;
  return bounceOff(obj, nx, ny, bounce);
}

// Is this point inside one of the two nets?
function isInsideANet(obj) {
  for (const goal of GOALS) {
    const minX = Math.min(goal.lineX, goal.backX);
    const maxX = Math.max(goal.lineX, goal.backX);
    if (obj.x > minX && obj.x < maxX && obj.y > goal.top && obj.y < goal.bottom) return true;
  }
  return false;
}
