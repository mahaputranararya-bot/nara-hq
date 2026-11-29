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
//     8. BOARDS    - bouncing off the rink walls
//     9. UPDATE    - one step of the game
//    10. DRAWING   - painting the rink, players and HUD
//    11. MAIN LOOP - runs about 60 times per second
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

window.addEventListener('keydown', function (e) {
  if (NO_SCROLL_KEYS.includes(e.code)) e.preventDefault();
  if (!e.repeat) justPressed[e.code] = true;  // holding a key repeats keydown; ignore repeats
  keys[e.code] = true;
});

window.addEventListener('keyup', function (e) {
  keys[e.code] = false;
});

// If the window loses focus we never get the keyup events, so let go of
// every key. Otherwise a skater could keep skating on their own.
window.addEventListener('blur', function () {
  for (const code in keys) keys[code] = false;
});

function isDown(code) {
  return keys[code] === true;
}

function wasPressed(code) {
  return justPressed[code] === true;
}

function clearJustPressed() {
  for (const code in justPressed) delete justPressed[code];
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
  skaters: [],       // every skater on the ice
  controlled: null,  // the skater the keyboard is moving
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

  // 5. Move, then bump off the boards
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  keepInsideRink(s, s.radius, CONFIG.SKATER_BOARD_BOUNCE);
}


// =====================================================================
// 8. BOARDS - bouncing off the rink walls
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


// =====================================================================
// 9. UPDATE - one step of the game
// =====================================================================
function setupPractice() {
  game.skaters = [makeSkater(RINK.cx - 200, RINK.cy, 0)];
  game.controlled = game.skaters[0];
}

function update(dt) {
  game.time += dt;

  // The keyboard drives the controlled skater
  const me = game.controlled;
  const move = readMoveInput();
  me.moveX = move.x;
  me.moveY = move.y;
  if (burstPressed()) tryBurst(me);

  for (const s of game.skaters) updateSkaterPhysics(s, dt);
}


// =====================================================================
// 10. DRAWING - painting the rink, players and HUD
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
  drawText('TEAL ICE', VIEW_W / 2, 32, 30, COLORS.white);
  drawText('WASD / arrows: skate     SHIFT: burst', VIEW_W / 2, 64, 15, COLORS.teal, 'center', FONT_TEXT);
}

function draw() {
  resetCanvasTransform();
  drawBackground();
  drawRink();
  for (const s of game.skaters) {
    if (s === game.controlled) drawControlRing(s);
    drawSkater(s);
  }
  drawHud();
}


// =====================================================================
// 11. MAIN LOOP - runs about 60 times per second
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
