// =====================================================================
//  TEAL ICE  -  an arcade ice-hockey game, made by Nara for Firas
// =====================================================================
//  Everything is drawn with code (no images, no sound files) and it
//  works offline: just double-click index.html.
//
//  How this file is organised (read it top to bottom):
//     1. CONFIG    - numbers you can change to tune the game
//     2. RINK      - the size and shape of the rink
//     3. CANVAS    - setting up the drawing area (and making it sharp)
//     4. INPUT     - reading the keyboard
//     5. HELPERS   - small maths functions used everywhere
//     6. GAME STATE- the one object that holds everything
//     7. SKATERS   - creating skaters and moving them on the ice
//     8. WALLS     - bouncing off the boards, the nets and the posts
//     9. PUCK      - carrying, picking up, shooting, scoring
//    10. UPDATE    - one step of the game
//    11. DRAWING   - painting the rink, players and HUD
//    12. MAIN LOOP - runs about 60 times per second
// =====================================================================

'use strict';

// =====================================================================
// 1. CONFIG - change these numbers to tune the game
// =====================================================================
// Distances are in pixels, times in seconds, speeds in pixels/second.
const CONFIG = {
  // --- Skating ---
  SKATER_RADIUS: 15,        // size of a skater's body
  SKATE_ACCEL: 760,         // how quickly you speed up while holding a direction
  SKATE_MAX_SPEED: 270,     // normal top speed
  GLIDE_FRICTION: 0.75,     // slowing down while gliding forward (lower = more slidey)
  SIDE_FRICTION: 2.8,       // skates grip sideways more than forwards, so turns "carve"
  OVERSPEED_SLOWDOWN: 900,  // how fast you lose extra speed after a burst ends
  TURN_SPEED: 11,           // how fast a skater turns to face a new direction (radians/second)
  SKATER_BOARD_BOUNCE: 0.35,// how much speed a skater keeps when hitting the boards (0..1)

  // --- Speed burst (SHIFT) ---
  BURST_MAX_SPEED: 440,     // top speed during a burst
  BURST_KICK: 170,          // instant push forward when the burst starts
  BURST_TIME: 0.35,         // how long the burst lasts
  BURST_COOLDOWN: 2.5,      // wait time before you can burst again

  // --- Puck ---
  PUCK_RADIUS: 6,
  PUCK_FRICTION: 0.5,       // the puck glides much further than a skater
  PUCK_BOARD_BOUNCE: 0.72,  // share of speed kept after hitting the boards
  PUCK_NET_BOUNCE: 0.1,     // the net's mesh soaks up most of the speed
  NET_FRICTION: 8,          // a puck inside a net gets tangled in the mesh and stops fast
  PUCK_POST_BOUNCE: 0.85,   // the metal posts are bouncy ("ding!")
  PICKUP_RADIUS: 18,        // how close the puck must be to your stick blade to grab it
  CATCH_SPEED: 820,         // pucks faster than this can't be caught
  NO_PICKUP_TIME: 0.35,     // after a shot or pass, the shooter can't re-grab the puck for this long
  LOSE_PUCK_DISTANCE: 24,   // if the puck gets stuck this far from your stick, you lose it

  // --- Shooting (hold SPACE) ---
  CHARGE_TIME: 1.0,         // seconds of holding SPACE for a full-power shot
  SHOT_MIN_SPEED: 560,      // a quick tap
  SHOT_MAX_SPEED: 1350,     // a fully charged slapshot
  AIM_ASSIST_ANGLE: 0.45,   // if you face within about 25 degrees of a goal corner...
  AIM_ASSIST_STRENGTH: 0.6, // ...the shot bends this much (0 = none, 1 = perfect) toward it

  // --- Goals ---
  GOAL_HALF_WIDTH: 48,      // half the width of the goal mouth
  GOAL_DEPTH: 34,           // how deep the net is
  POST_RADIUS: 4,
  GOAL_CELEBRATION_TIME: 2.5, // seconds between a goal and the next faceoff

  // --- Technical ---
  MAX_DT: 1 / 30,           // longest time step allowed, so a lag spike can't teleport anything
};


// =====================================================================
// 2. RINK - the size and shape of the rink
// =====================================================================
// The game is always drawn at 1280 x 720 "logical" pixels, then scaled
// to fit the window. The top 90 pixels are for the scoreboard.
const VIEW_W = 1280;
const VIEW_H = 720;

const RINK = {
  left: 52,
  right: 1228,
  top: 104,
  bottom: 702,
  corner: 150,        // radius of the rounded corners
};
RINK.width = RINK.right - RINK.left;
RINK.height = RINK.bottom - RINK.top;
RINK.cx = (RINK.left + RINK.right) / 2;   // centre of the ice
RINK.cy = (RINK.top + RINK.bottom) / 2;
RINK.goalLineInset = 110;                 // distance from the end boards to each goal line
RINK.blueLineOffset = 170;                // distance from centre ice to each blue line

// The two goals. "opens" says which way the open side of the net faces:
// +1 = opens to the right, -1 = opens to the left.
// The Fins (team 0) defend GOALS[0] on the left and attack to the right.
function makeGoal(lineX, opens) {
  const half = CONFIG.GOAL_HALF_WIDTH;
  const top = RINK.cy - half;
  const bottom = RINK.cy + half;
  const backX = lineX - opens * CONFIG.GOAL_DEPTH;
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
  makeGoal(RINK.left + RINK.goalLineInset, +1),
  makeGoal(RINK.right - RINK.goalLineInset, -1),
];

// Colours used all over the game (teal / black / white / orange theme)
const COLORS = {
  teal: '#00a3ad',
  tealDark: '#006d75',
  orange: '#f58220',
  black: '#0b0f10',
  white: '#ffffff',
  ice: '#eef7fa',
  iceShade: '#dcebf1',
  hockeyRed: '#d2262f',
  hockeyBlue: '#1f56b5',
  crease: 'rgba(110, 180, 235, 0.45)',
  boards: '#0b0f10',
};


// =====================================================================
// 3. CANVAS - setting up the drawing area
// =====================================================================
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Fit the 16:9 game into the window as big as possible without
// stretching it, and match the screen's pixel density (devicePixelRatio)
// so lines and text stay sharp on high-resolution laptop screens.
function resizeCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const cssWidth = Math.floor(VIEW_W * scale);
  const cssHeight = Math.floor(VIEW_H * scale);
  canvas.style.width = cssWidth + 'px';
  canvas.style.height = cssHeight + 'px';

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  resetCanvasTransform();
}

// After this, every drawing command can use 1280 x 720 coordinates.
function resetCanvasTransform() {
  ctx.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();


// =====================================================================
// 4. INPUT - reading the keyboard
// =====================================================================
// We use e.code (the physical key, like "KeyW") instead of e.key, so the
// controls work the same on any keyboard layout.
const keys = {};         // keys that are held down right now
const justPressed = {};  // keys pressed during this frame (cleared every frame)

// Keys that would scroll the page if we didn't stop them.
const NO_SCROLL_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

// The SPACE (shoot) button needs extra care: a shot only charges from a
// FRESH press made during play. That way the SPACE press that started the
// game from a menu can't fire a shot by accident.
const shootButton = {
  held: false,      // true from a fresh SPACE press until it is let go
  released: false,  // true for one frame when SPACE is let go
};

window.addEventListener('keydown', function (e) {
  if (NO_SCROLL_KEYS.includes(e.code)) e.preventDefault();
  if (!e.repeat) justPressed[e.code] = true;  // holding a key repeats keydown; ignore repeats
  keys[e.code] = true;
  if (e.code === 'Space' && !e.repeat) shootButton.held = true;
});

window.addEventListener('keyup', function (e) {
  keys[e.code] = false;
  if (e.code === 'Space') {
    if (shootButton.held) shootButton.released = true;
    shootButton.held = false;
  }
});

// If the window loses focus we never get the keyup events, so let go of
// every key. Otherwise a skater could keep skating on their own.
window.addEventListener('blur', releaseAllKeys);

function releaseAllKeys() {
  for (const code in keys) keys[code] = false;
  shootButton.held = false;
  shootButton.released = false;
}

function isDown(code) {
  return keys[code] === true;
}

function wasPressed(code) {
  return justPressed[code] === true;
}

function clearJustPressed() {
  for (const code in justPressed) delete justPressed[code];
  shootButton.released = false;
}

// Direction the player is pushing (WASD or arrows), as an x/y pair.
function readMoveInput() {
  let x = 0;
  let y = 0;
  if (isDown('KeyA') || isDown('ArrowLeft')) x -= 1;
  if (isDown('KeyD') || isDown('ArrowRight')) x += 1;
  if (isDown('KeyW') || isDown('ArrowUp')) y -= 1;
  if (isDown('KeyS') || isDown('ArrowDown')) y += 1;
  // Diagonals would be faster (length 1.41) unless we shrink them to length 1
  const len = Math.hypot(x, y);
  if (len > 0) {
    x /= len;
    y /= len;
  }
  return { x: x, y: y };
}

function burstPressed() {
  return wasPressed('ShiftLeft') || wasPressed('ShiftRight');
}


// =====================================================================
// 5. HELPERS - small maths functions
// =====================================================================
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function speedOf(obj) {
  return Math.hypot(obj.vx, obj.vy);
}

// Keep an angle between -PI and PI so "turn left or right?" maths works.
function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

// Turn from one angle toward another, but by at most maxStep.
function turnToward(current, target, maxStep) {
  const diff = wrapAngle(target - current);
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}


// =====================================================================
// 6. GAME STATE - the one object that holds everything
// =====================================================================
const game = {
  time: 0,           // seconds since the page opened
  phase: 'live',     // 'live' = playing, 'goal' = celebrating a goal
  phaseTimer: 0,     // counts down how long the current phase lasts
  score: [0, 0],     // [Fins, opponent]
  lastGoalTeam: 0,   // which team scored last
  skaters: [],       // every skater on the ice
  controlled: null,  // the skater the keyboard is moving
  puck: null,
};

// Handy for testing: type "game" in the browser console to look inside.
window.game = game;


// =====================================================================
// 7. SKATERS - creating skaters and moving them on the ice
// =====================================================================
function makeSkater(x, y, facing) {
  return {
    x: x, y: y,           // position
    vx: 0, vy: 0,         // velocity
    facing: facing,       // direction the skater (and stick) points, in radians
    radius: CONFIG.SKATER_RADIUS,
    moveX: 0, moveY: 0,   // which way this skater wants to go this frame
    burstTimer: 0,        // > 0 while bursting
    burstCooldown: 0,     // > 0 while the burst is recharging
    noPickupTimer: 0,     // > 0 right after shooting/passing (can't re-grab the puck)
    charge: 0,            // shot power being charged, 0..1
    charging: false,
    team: 0,              // 0 = Fins, 1 = opponent
    color: COLORS.teal,      // jersey
    trim: COLORS.black,      // outline, helmet, gloves
    stripe: COLORS.orange,   // shoulder stripe
  };
}

// Start a speed burst if it has recharged.
function tryBurst(s) {
  if (s.burstCooldown > 0) return false;
  s.burstTimer = CONFIG.BURST_TIME;
  s.burstCooldown = CONFIG.BURST_COOLDOWN;
  // A quick shove in the facing direction makes the burst feel instant
  s.vx += Math.cos(s.facing) * CONFIG.BURST_KICK;
  s.vy += Math.sin(s.facing) * CONFIG.BURST_KICK;
  return true;
}

// Move one skater for one time step, like a real skater on ice:
// you push to speed up, then glide, and you can't stop instantly.
function updateSkaterPhysics(s, dt) {
  s.burstTimer = Math.max(0, s.burstTimer - dt);
  s.burstCooldown = Math.max(0, s.burstCooldown - dt);
  s.noPickupTimer = Math.max(0, s.noPickupTimer - dt);

  const pushing = Math.hypot(s.moveX, s.moveY) > 0.1;

  // 1. Turn to face where we're pushing (not instantly, so turns take time)
  if (pushing) {
    const wanted = Math.atan2(s.moveY, s.moveX);
    s.facing = turnToward(s.facing, wanted, CONFIG.TURN_SPEED * dt);
  }

  // 2. Push: speed up in the direction of the input
  s.vx += s.moveX * CONFIG.SKATE_ACCEL * dt;
  s.vy += s.moveY * CONFIG.SKATE_ACCEL * dt;

  // 3. Friction. Split the velocity into "forward" (along the blades)
  //    and "sideways". Blades glide forward easily but grip sideways,
  //    which is why sharp turns scrub off speed (a hockey stop).
  const fx = Math.cos(s.facing);
  const fy = Math.sin(s.facing);
  let forward = s.vx * fx + s.vy * fy;
  let sideways = -s.vx * fy + s.vy * fx;
  forward *= Math.max(0, 1 - CONFIG.GLIDE_FRICTION * dt);
  sideways *= Math.max(0, 1 - CONFIG.SIDE_FRICTION * dt);
  s.vx = forward * fx - sideways * fy;
  s.vy = forward * fy + sideways * fx;

  // 4. Speed limit. Extra speed (after a burst) fades away smoothly
  //    instead of stopping dead, so it still feels like gliding.
  const maxSpeed = s.burstTimer > 0 ? CONFIG.BURST_MAX_SPEED : CONFIG.SKATE_MAX_SPEED;
  const speed = speedOf(s);
  if (speed > maxSpeed) {
    const newSpeed = Math.max(maxSpeed, speed - CONFIG.OVERSPEED_SLOWDOWN * dt);
    s.vx *= newSpeed / speed;
    s.vy *= newSpeed / speed;
  }

  // 5. Move, then bump off the boards and the nets
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  keepInsideRink(s, s.radius, CONFIG.SKATER_BOARD_BOUNCE);
  for (const goal of GOALS) {
    for (const wall of goal.walls) collideWithSegment(s, s.radius, wall, 0.2);
    collideWithSegment(s, s.radius, goal.front, 0.2);
  }
}

// Where the blade of the stick is: just in front of the skater.
// A carried puck sits here.
function stickPoint(s) {
  const reach = s.radius + 11;
  return {
    x: s.x + Math.cos(s.facing) * reach,
    y: s.y + Math.sin(s.facing) * reach,
  };
}


// =====================================================================
// 8. WALLS - bouncing off the boards, the nets and the posts
// =====================================================================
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


// =====================================================================
// 9. PUCK - carrying, picking up, shooting, scoring
// =====================================================================
function makePuck(x, y) {
  return {
    x: x, y: y,
    vx: 0, vy: 0,
    radius: CONFIG.PUCK_RADIUS,
    carrier: null,      // the skater holding it, or null if it is loose
    lastTouch: null,    // the last skater who had it
  };
}

function dropPuckAtCentre() {
  const puck = game.puck;
  puck.x = RINK.cx;
  puck.y = RINK.cy;
  puck.vx = 0;
  puck.vy = 0;
  puck.carrier = null;
}

function updatePuck(dt) {
  const puck = game.puck;
  const carrier = puck.carrier;

  if (carrier) {
    // A carried puck is pulled to the stick blade. It still moves with
    // physics, so it can't pass through a net or the boards.
    const blade = stickPoint(carrier);
    puck.vx = (blade.x - puck.x) / dt;
    puck.vy = (blade.y - puck.y) / dt;
  } else {
    // A loose puck slowly loses speed (much faster if it's caught in a net)
    const friction = isInsideANet(puck) ? CONFIG.NET_FRICTION : CONFIG.PUCK_FRICTION;
    puck.vx *= Math.max(0, 1 - friction * dt);
    puck.vy *= Math.max(0, 1 - friction * dt);
    if (speedOf(puck) < 4) {
      puck.vx = 0;
      puck.vy = 0;
    }
  }

  movePuckSafely(dt);

  if (carrier) {
    // If the puck got stuck (against a net, say), the carrier loses it
    if (distance(puck, stickPoint(carrier)) > CONFIG.LOSE_PUCK_DISTANCE) {
      loosePuck();
    } else {
      puck.vx = carrier.vx;   // so it keeps the carrier's speed when let go
      puck.vy = carrier.vy;
    }
  } else {
    tryPickup();
  }
}

function isInsideANet(obj) {
  for (const goal of GOALS) {
    const minX = Math.min(goal.lineX, goal.backX);
    const maxX = Math.max(goal.lineX, goal.backX);
    if (obj.x > minX && obj.x < maxX && obj.y > goal.top && obj.y < goal.bottom) return true;
  }
  return false;
}

// A hard shot moves about 22 pixels per frame, which could jump right
// through a thin net. So we move the puck in small steps (at most
// 4 pixels each) and check for walls after every step.
function movePuckSafely(dt) {
  const puck = game.puck;
  const steps = Math.max(1, Math.ceil(speedOf(puck) * dt / 4));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const oldX = puck.x;
    const oldY = puck.y;
    puck.x += puck.vx * h;
    puck.y += puck.vy * h;

    keepInsideRink(puck, puck.radius, CONFIG.PUCK_BOARD_BOUNCE);
    for (const goal of GOALS) {
      for (const wall of goal.walls) collideWithSegment(puck, puck.radius, wall, CONFIG.PUCK_NET_BOUNCE);
      for (const post of goal.posts) {
        collideWithCircle(puck, puck.radius, post.x, post.y, CONFIG.POST_RADIUS, CONFIG.PUCK_POST_BOUNCE);
      }
    }

    if (game.phase === 'live') checkForGoal(oldX, oldY);
  }
}

// A goal counts only if the puck's centre crosses the goal line from
// the front, between the posts. (The net's sides and back block every
// other way in.)
function checkForGoal(oldX, oldY) {
  const puck = game.puck;
  for (let i = 0; i < GOALS.length; i++) {
    const goal = GOALS[i];
    const wasInFront = (oldX - goal.lineX) * goal.opens > 0;
    const isBehind = (puck.x - goal.lineX) * goal.opens <= 0;
    if (wasInFront && isBehind) {
      // Find the y where it crossed the line
      const t = (goal.lineX - oldX) / (puck.x - oldX);
      const crossY = oldY + (puck.y - oldY) * t;
      if (crossY > goal.top && crossY < goal.bottom) {
        // The team that DEFENDS this goal is i, so the other team scores
        goalScored(1 - i);
        return;
      }
    }
  }
}

function goalScored(team) {
  game.score[team] += 1;
  game.lastGoalTeam = team;
  game.phase = 'goal';
  game.phaseTimer = CONFIG.GOAL_CELEBRATION_TIME;
  if (game.puck.carrier) loosePuck();
}

// The carrier drops the puck (it keeps moving with its current speed).
function loosePuck() {
  const puck = game.puck;
  if (!puck.carrier) return;
  puck.carrier.noPickupTimer = CONFIG.NO_PICKUP_TIME;
  puck.carrier.charging = false;
  puck.carrier.charge = 0;
  puck.carrier = null;
}

// Can this skater grab the loose puck right now?
function canPickUp(s) {
  const puck = game.puck;
  if (s.noPickupTimer > 0) return false;
  const relSpeed = Math.hypot(puck.vx - s.vx, puck.vy - s.vy);
  if (relSpeed > CONFIG.CATCH_SPEED) return false;
  const nearBlade = distance(puck, stickPoint(s)) < CONFIG.PICKUP_RADIUS;
  const touchingBody = distance(puck, s) < s.radius + puck.radius + 3;
  return nearBlade || touchingBody;
}

// The closest skater who can grab the puck gets it.
function tryPickup() {
  if (game.phase !== 'live') return;
  const puck = game.puck;
  let best = null;
  let bestDist = Infinity;
  for (const s of game.skaters) {
    if (!canPickUp(s)) continue;
    const d = distance(puck, s);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  if (best) givePuckTo(best);
}

function givePuckTo(s) {
  game.puck.carrier = s;
  game.puck.lastTouch = s;
  s.charge = 0;
  s.charging = false;
}

// Which goal does this skater shoot at? Team 0 attacks GOALS[1].
function attackGoalOf(s) {
  return GOALS[1 - s.team];
}

// Gentle aim assist: if the shooter is roughly facing one of the two top
// corners of the goal, bend the shot part of the way toward that corner.
function aimAssist(s, angle) {
  const goal = attackGoalOf(s);
  if ((s.x - goal.lineX) * goal.opens < 20) return angle;  // behind the goal line: no help
  const inset = 12;   // aim a little inside the posts
  let best = angle;
  let bestDiff = CONFIG.AIM_ASSIST_ANGLE;
  for (const cornerY of [goal.top + inset, goal.bottom - inset]) {
    const toCorner = Math.atan2(cornerY - s.y, goal.lineX - s.x);
    const diff = wrapAngle(toCorner - angle);
    if (Math.abs(diff) < Math.abs(bestDiff)) {
      bestDiff = diff;
      best = angle + diff * CONFIG.AIM_ASSIST_STRENGTH;
    }
  }
  return best;
}

// Fire the puck from the stick. power goes from 0 (tap) to 1 (full charge).
function shoot(s, power) {
  const puck = game.puck;
  if (puck.carrier !== s) return;
  const speed = lerp(CONFIG.SHOT_MIN_SPEED, CONFIG.SHOT_MAX_SPEED, power);
  const angle = aimAssist(s, s.facing);
  loosePuck();
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
}

// Hold SPACE to charge, let go to shoot. Charging only happens while you
// carry the puck, and only from a fresh press (see shootButton).
function updateShooting(s, dt) {
  const hasPuck = game.puck.carrier === s;
  if (hasPuck && shootButton.held && game.phase === 'live') {
    s.charging = true;
    s.charge = Math.min(1, s.charge + dt / CONFIG.CHARGE_TIME);
  }
  if (shootButton.released && s.charging) {
    if (hasPuck) shoot(s, s.charge);
    s.charging = false;
    s.charge = 0;
  }
  if (!hasPuck) {
    s.charging = false;
    s.charge = 0;
  }
}


// =====================================================================
// 10. UPDATE - one step of the game
// =====================================================================
function setupPractice() {
  game.skaters = [makeSkater(RINK.cx - 200, RINK.cy, 0)];
  game.controlled = game.skaters[0];
  game.puck = makePuck(RINK.cx, RINK.cy);
}

function update(dt) {
  game.time += dt;

  // The keyboard drives the controlled skater
  const me = game.controlled;
  const move = readMoveInput();
  me.moveX = move.x;
  me.moveY = move.y;
  if (burstPressed()) tryBurst(me);
  updateShooting(me, dt);

  for (const s of game.skaters) updateSkaterPhysics(s, dt);
  updatePuck(dt);

  // After a goal, wait a moment, then put the puck back at centre ice
  if (game.phase === 'goal') {
    game.phaseTimer -= dt;
    if (game.phaseTimer <= 0) {
      dropPuckAtCentre();
      game.phase = 'live';
    }
  }
}


// =====================================================================
// 11. DRAWING - painting the rink, players and HUD
// =====================================================================
const FONT_BIG = '"Arial Black", "Arial Bold", Impact, sans-serif';
const FONT_TEXT = 'Arial, Helvetica, sans-serif';

function drawText(text, x, y, size, color, align, font) {
  ctx.font = size + 'px ' + (font || FONT_BIG);
  ctx.fillStyle = color;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

// A rectangle with rounded corners (drawn by hand so it works in older browsers too)
function roundedRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - r);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

function rinkPath() {
  roundedRectPath(RINK.left, RINK.top, RINK.width, RINK.height, RINK.corner);
}

function drawBackground() {
  ctx.fillStyle = '#071214';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawRink() {
  // Ice surface, slightly darker toward the edges
  rinkPath();
  const ice = ctx.createRadialGradient(RINK.cx, RINK.cy, 100, RINK.cx, RINK.cy, 700);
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
  roundedRectPath(RINK.left - 7, RINK.top - 7, RINK.width + 14, RINK.height + 14, RINK.corner + 7);
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#f2f6f7';
  ctx.stroke();
  roundedRectPath(RINK.left - 12, RINK.top - 12, RINK.width + 24, RINK.height + 24, RINK.corner + 12);
  ctx.lineWidth = 4;
  ctx.strokeStyle = COLORS.teal;
  ctx.stroke();
  rinkPath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#7d8b90';
  ctx.stroke();
}

function drawRinkLines() {
  const top = RINK.top;
  const bottom = RINK.bottom;

  // Centre red line
  ctx.fillStyle = COLORS.hockeyRed;
  ctx.fillRect(RINK.cx - 4, top, 8, RINK.height);

  // Blue lines
  ctx.fillStyle = COLORS.hockeyBlue;
  ctx.fillRect(RINK.cx - RINK.blueLineOffset - 6, top, 12, RINK.height);
  ctx.fillRect(RINK.cx + RINK.blueLineOffset - 6, top, 12, RINK.height);

  // Goal lines (thin red)
  ctx.fillStyle = COLORS.hockeyRed;
  ctx.fillRect(RINK.left + RINK.goalLineInset - 1.5, top, 3, RINK.height);
  ctx.fillRect(RINK.right - RINK.goalLineInset - 1.5, top, 3, RINK.height);

  // Goal creases: light-blue half circles in front of each goal
  drawCrease(RINK.left + RINK.goalLineInset, 1);
  drawCrease(RINK.right - RINK.goalLineInset, -1);

  // Centre circle and dot (blue), with a faint teal ring as our own touch
  strokeCircle(RINK.cx, RINK.cy, 62, COLORS.hockeyBlue, 3);
  strokeCircle(RINK.cx, RINK.cy, 50, 'rgba(0, 163, 173, 0.35)', 6);
  fillCircle(RINK.cx, RINK.cy, 6, COLORS.hockeyBlue);

  // End-zone faceoff circles (red) with dots
  const circleX = RINK.goalLineInset + 120;
  for (const x of [RINK.left + circleX, RINK.right - circleX]) {
    for (const dy of [-140, 140]) {
      strokeCircle(x, RINK.cy + dy, 60, COLORS.hockeyRed, 3);
      fillCircle(x, RINK.cy + dy, 6, COLORS.hockeyRed);
    }
  }

  // Neutral-zone faceoff dots
  for (const x of [RINK.cx - RINK.blueLineOffset - 50, RINK.cx + RINK.blueLineOffset + 50]) {
    for (const dy of [-140, 140]) fillCircle(x, RINK.cy + dy, 6, COLORS.hockeyRed);
  }
}

// side = +1 for the left goal (crease opens to the right), -1 for the right goal
function drawCrease(goalX, side) {
  ctx.beginPath();
  ctx.arc(goalX, RINK.cy, 56, -Math.PI / 2, Math.PI / 2, side < 0);
  ctx.closePath();
  ctx.fillStyle = COLORS.crease;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.hockeyRed;
  ctx.stroke();
}

// A goal from above: a shaded floor, white mesh, and a red frame with posts.
function drawNet(goal) {
  const x = Math.min(goal.lineX, goal.backX);
  const w = CONFIG.GOAL_DEPTH;
  const h = goal.bottom - goal.top;
  ctx.fillStyle = 'rgba(20, 30, 35, 0.18)';
  ctx.fillRect(x, goal.top, w, h);

  // Mesh: a simple grid of thin lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = x + 6; gx < x + w; gx += 7) {
    ctx.moveTo(gx, goal.top);
    ctx.lineTo(gx, goal.bottom);
  }
  for (let gy = goal.top + 6; gy < goal.bottom; gy += 7) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  ctx.stroke();

  // Frame: sides and back
  ctx.strokeStyle = COLORS.hockeyRed;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(goal.lineX, goal.top);
  ctx.lineTo(goal.backX, goal.top);
  ctx.lineTo(goal.backX, goal.bottom);
  ctx.lineTo(goal.lineX, goal.bottom);
  ctx.stroke();
  for (const post of goal.posts) fillCircle(post.x, post.y, CONFIG.POST_RADIUS, COLORS.hockeyRed);
}

function drawPuck() {
  const puck = game.puck;
  ctx.beginPath();
  ctx.ellipse(puck.x + 2, puck.y + 2.5, puck.radius, puck.radius * 0.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fill();
  fillCircle(puck.x, puck.y, puck.radius, '#111');
  strokeCircle(puck.x, puck.y, puck.radius - 1.5, 'rgba(255, 255, 255, 0.25)', 1);
}

// Power bar above a skater who is charging a shot: teal, turning orange when full.
function drawPowerBar(s) {
  if (!s.charging) return;
  const w = 44;
  const h = 7;
  const x = s.x - w / 2;
  const y = s.y - s.radius - 26;
  ctx.fillStyle = 'rgba(11, 15, 16, 0.8)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = s.charge >= 1 ? COLORS.orange : COLORS.teal;
  ctx.fillRect(x, y, w * s.charge, h);
}

function fillCircle(x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function strokeCircle(x, y, r, color, width) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// A skater seen from above: shadow, stick, shoulders (jersey), helmet.
function drawSkater(s) {
  const fx = Math.cos(s.facing);
  const fy = Math.sin(s.facing);

  // Shadow
  ctx.beginPath();
  ctx.ellipse(s.x + 3, s.y + 4, s.radius, s.radius * 0.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fill();

  // Stick: from the right hand forward, with a blade at the end
  const handX = s.x - fy * 8;
  const handY = s.y + fx * 8;
  const bladeX = s.x + fx * (s.radius + 10) - fy * 4;
  const bladeY = s.y + fy * (s.radius + 10) + fx * 4;
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(bladeX, bladeY);
  ctx.stroke();
  ctx.strokeStyle = COLORS.black;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(bladeX, bladeY);
  ctx.lineTo(bladeX - fy * 7, bladeY + fx * 7);
  ctx.stroke();

  // Shoulders: an oval that is wide across the body, with a stripe
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.facing);
  ctx.beginPath();
  ctx.ellipse(0, 0, s.radius * 0.72, s.radius, 0, 0, Math.PI * 2);
  ctx.fillStyle = s.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = s.trim;
  ctx.stroke();
  ctx.fillStyle = s.stripe;
  ctx.fillRect(-4, -s.radius * 0.92, 3, s.radius * 1.84);
  // Gloves on the stick
  fillCircle(6, s.radius * 0.55, 3.5, s.trim);
  // Helmet, a bit forward of the shoulders
  ctx.beginPath();
  ctx.arc(2, 0, s.radius * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = s.trim;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(4, -2.5, 2, 5);   // visor shine, shows which way the head points
  ctx.restore();
}

// The ring under the skater you control (orange, so it shows on white
// ice). The teal arc around it is the SHIFT burst: a full circle means
// the burst is ready, a part-circle means it is still recharging.
function drawControlRing(s) {
  fillCircle(s.x, s.y, s.radius + 9, 'rgba(245, 130, 32, 0.18)');
  strokeCircle(s.x, s.y, s.radius + 9, COLORS.orange, 3);
  const ready = 1 - s.burstCooldown / CONFIG.BURST_COOLDOWN;
  ctx.beginPath();
  ctx.arc(s.x, s.y, s.radius + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ready);
  ctx.strokeStyle = ready >= 1 ? COLORS.tealDark : 'rgba(0, 109, 117, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawHud() {
  ctx.fillStyle = COLORS.black;
  ctx.fillRect(0, 0, VIEW_W, 84);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(0, 84, VIEW_W, 3);
  drawText('FINS  ' + game.score[0] + '  -  ' + game.score[1] + '  RIVALS', VIEW_W / 2, 32, 30, COLORS.white);
  drawText('WASD / arrows: skate     SPACE (hold): shoot     SHIFT: burst', VIEW_W / 2, 64, 15, COLORS.teal, 'center', FONT_TEXT);
}

function drawGoalText() {
  if (game.phase !== 'goal') return;
  drawText('GOAL!', VIEW_W / 2, RINK.cy, 110, COLORS.orange);
}

function draw() {
  resetCanvasTransform();
  drawBackground();
  drawRink();
  // A loose puck is drawn under the nets (so in a net it sits under the
  // mesh); a carried puck is drawn on top of the stick so you can see it.
  const carried = game.puck.carrier !== null;
  if (!carried) drawPuck();
  for (const goal of GOALS) drawNet(goal);
  for (const s of game.skaters) {
    if (s === game.controlled) drawControlRing(s);
  }
  for (const s of game.skaters) drawSkater(s);
  if (carried) drawPuck();
  for (const s of game.skaters) drawPowerBar(s);
  drawHud();
  drawGoalText();
}


// =====================================================================
// 12. MAIN LOOP - runs about 60 times per second
// =====================================================================
let lastFrameTime = performance.now();

function frame(now) {
  // dt = seconds since the last frame. Cap it, so that if the laptop
  // freezes for a moment, things don't jump across the rink.
  let dt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  dt = clamp(dt, 0, CONFIG.MAX_DT);

  update(dt);
  draw();
  clearJustPressed();
  requestAnimationFrame(frame);
}

setupPractice();
requestAnimationFrame(frame);
