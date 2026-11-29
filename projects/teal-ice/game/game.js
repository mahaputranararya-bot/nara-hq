// =====================================================================
//  TEAL ICE  -  an arcade ice-hockey game, made by Nara for Firas
// =====================================================================
//  Everything is drawn with code (no images, no sound files) and it
//  works offline: just double-click index.html.
//
//  How this file is organised (read it top to bottom):
//    1. CONFIG     - numbers you can change to tune the game
//    2. TEAMS      - team names, colours and skill levels
//    3. RINK       - the size and shape of the rink
//    4. CANVAS     - setting up the drawing area (and making it sharp)
//    5. INPUT      - reading the keyboard
//    6. SOUND      - horn, whistle, clicks... made with Web Audio (no sound files)
//    7. HELPERS    - small maths functions used everywhere
//    8. GAME STATE - the one object that holds everything
//    9. SKATERS    - creating skaters and moving them on the ice
//   10. WALLS      - bouncing off the boards, the nets and the posts
//   11. PUCK       - carrying, picking up, shooting, passing, scoring
//   12. GOALIES    - sliding in the crease, saves, covering the puck
//   13. CONTROL    - which Fins skater you control, stealing, bumping
//   14. AI         - how the computer plays
//   15. MATCH      - faceoffs, the clock, periods, overtime, the final score
//   16. SCREENS    - title, team select, credits, pause, win/lose (what the keys do on each)
//   17. EFFECTS    - ice spray, goal celebrations, confetti, screen shake
//   18. DRAWING    - painting the rink, players, HUD and screens
//   19. MAIN LOOP  - runs about 60 times per second
// =====================================================================

'use strict';

// =====================================================================
// 1. CONFIG - change these numbers to tune the game
// =====================================================================
// Distances are in pixels, times in seconds, speeds in pixels/second.
const CONFIG = {
  // --- Match rules ---
  PERIOD_SECONDS: 120,      // length of one period (120 = 2 minutes)
  NUM_PERIODS: 3,
  OVERTIME: true,           // tied after the last period? true = sudden-death overtime (next goal wins)
  FACEOFF_TIME: 1.2,        // how long everyone waits at the faceoff before the puck drops
  PERIOD_BREAK_TIME: 2.5,   // pause between periods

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
  SHOT_MAX_SPEED: 1500,     // a fully charged slapshot
  AIM_ASSIST_ANGLE: 0.45,   // if you face within about 25 degrees of a goal corner...
  AIM_ASSIST_STRENGTH: 0.75, // ...the shot bends this much (0 = none, 1 = perfect) toward it

  // --- Passing (E) ---
  PASS_MIN_SPEED: 480,
  PASS_MAX_SPEED: 760,      // keep below CATCH_SPEED so passes can be caught
  PASS_LEAD: 0.8,           // aim ahead of a moving teammate (0 = at them, 1 = exactly where they'll be)

  // --- Stealing (touch the puck carrier to poke it loose) ---
  STEAL_CHANCE: 0.3,        // chance per try (changed a bit by each team's aggression)
  STEAL_RETRY_TIME: 0.45,   // wait between tries
  POSSESSION_GRACE: 0.45,   // someone who just got the puck can't be robbed for this long

  // --- Switching which Fins skater you control ---
  SWITCH_MARGIN: 60,        // the other skater must be this much closer to the puck to switch (stops flicker)
  SWITCH_MIN_TIME: 0.35,    // and at least this long since the last switch
  PASS_LOCK_TIME: 1.2,      // after a pass, control stays on the receiver for this long

  // --- Goalies ---
  GOALIE_RADIUS: 17,
  GOALIE_OFFSET: 18,        // how far in front of the goal line the goalie stands
  GOALIE_RANGE: 32,         // how far the goalie can slide up/down from the middle of the net
  GOALIE_SPEED: 175,        // top sliding speed (low enough that a quick corner shot can beat them)
  GOALIE_REACTION: 0.12,    // seconds before a goalie reacts to a new shot
  GOALIE_BOUNCE: 0.4,       // rebounds keep this share of the shot's speed
  GOALIE_COVER_SPEED: 350,  // pucks slower than this get smothered by the goalie
  GOALIE_HOLD_TIME: 0.8,    // how long a goalie holds a covered puck before passing it out

  // --- Computer players ---
  AI_SHOOT_RANGE: 320,      // the AI shoots when about this close to the net (and has an angle)
  AI_AIM_ERROR: 0.6,        // biggest aiming mistake (radians) for a team with accuracy 0

  // --- Goals ---
  GOAL_HALF_WIDTH: 48,      // half the width of the goal mouth
  GOAL_DEPTH: 34,           // how deep the net is
  POST_RADIUS: 4,
  GOAL_CELEBRATION_TIME: 2.5, // seconds between a goal and the next faceoff

  // --- Effects ---
  SHAKE_TIME: 0.45,         // how long the screen shakes after a goal
  SHAKE_STRENGTH: 9,        // how far it shakes (pixels)
  SPRAY_SIDEWAYS_SPEED: 90, // skidding sideways faster than this throws up ice spray
  MAX_PARTICLES: 500,       // safety limit so old laptops stay smooth

  // --- Sound ---
  VOLUME: 0.6,              // 0 = silent, 1 = loudest (M mutes in the game)

  // --- Technical ---
  MAX_DT: 1 / 30,           // longest time step allowed, so a lag spike can't teleport anything
};


// =====================================================================
// 2. TEAMS - names, colours and skill levels
// =====================================================================
// TEAMS[0] is always the home team: you. The others are the rivals you
// pick on the team-select screen. Their stats make them Easy/Medium/Hard.
// Change a name or colour here and it changes everywhere in the game.
//   speed      - skating speed (1 = normal)
//   shotPower  - how hard they shoot (1 = normal)
//   accuracy   - how well the computer aims (0 = wild, 1 = perfect)
//   aggression - how hard the computer chases, pokes and shoots (0..1)
//   goalie     - how quick their goalie is (1 = normal)
const TEAMS = [
  { name: 'San Jose Fins',   short: 'FINS',    difficulty: '',
    color: '#00a3ad', trim: '#0b0f10', stripe: '#f58220',
    speed: 1.0,  shotPower: 1.0,  accuracy: 0.8,  aggression: 0.6,  goalie: 1.0 },
  { name: 'Desert Coyotes',  short: 'COYOTES', difficulty: 'EASY',
    color: '#d8a24a', trim: '#5c3a1e', stripe: '#fff3dc',
    speed: 0.96, shotPower: 0.92, accuracy: 0.66, aggression: 0.4,  goalie: 0.9 },
  { name: 'Frost Kings',     short: 'KINGS',   difficulty: 'MEDIUM',
    color: '#5a3ea6', trim: '#1d1240', stripe: '#d0d8e0',
    speed: 0.99, shotPower: 1.0,  accuracy: 0.8,  aggression: 0.55, goalie: 1.0 },
  { name: 'Nowhere Knights', short: 'KNIGHTS', difficulty: 'HARD',
    color: '#c0182f', trim: '#151515', stripe: '#e6e6e6',
    speed: 1.0,  shotPower: 1.03, accuracy: 0.83, aggression: 0.7,  goalie: 1.0 },
];


// =====================================================================
// 3. RINK - the size and shape of the rink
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
// 4. CANVAS - setting up the drawing area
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
// 5. INPUT - reading the keyboard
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
  unlockAudio();   // browsers only allow sound after the player presses something
  if (e.code === 'KeyM' && !e.repeat) toggleMute();
  // Only a press made DURING a match can charge a shot
  if (e.code === 'Space' && !e.repeat && game.screen === 'play') shootButton.held = true;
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
window.addEventListener('blur', function () {
  releaseAllKeys();
  autoPause();
});

// Switching to another browser tab also pauses the match
document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    releaseAllKeys();
    autoPause();
  }
});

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
// 6. SOUND - made with the Web Audio API (no sound files)
// =====================================================================
// Every sound is built from simple waves ("oscillators") and a bit of
// noise, shaped by a volume envelope (quick fade in, then fade out).
// Browsers block sound until the player presses a key, so the audio
// system starts on the first key press. Everything is wrapped in
// try/catch: if sound is blocked or broken, the game just stays quiet.
const audio = {
  ctx: null,      // the AudioContext (created on the first key press)
  master: null,   // master volume, everything plays through this
  noise: null,    // one second of white noise, reused for clicks and thuds
  muted: false,
  lastThud: 0,    // so a puck rattling along the boards doesn't spam thuds
};

function unlockAudio() {
  try {
    if (!audio.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audio.ctx = new AudioCtx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : CONFIG.VOLUME;
      audio.master.connect(audio.ctx.destination);
      audio.noise = makeNoiseBuffer();
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
  } catch (err) {
    audio.ctx = null;   // no sound, but the game keeps going
  }
}

function toggleMute() {
  audio.muted = !audio.muted;
  try {
    if (audio.master) audio.master.gain.value = audio.muted ? 0 : CONFIG.VOLUME;
  } catch (err) { /* ignore */ }
}

function soundReady() {
  return audio.ctx !== null && audio.ctx.state === 'running' && !audio.muted;
}

function makeNoiseBuffer() {
  const length = audio.ctx.sampleRate;
  const buffer = audio.ctx.createBuffer(1, length, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Play one wave: type 'sine'/'square'/'sawtooth'/'triangle', a frequency,
// when to start (seconds from now), how long, and how loud.
function playTone(type, freq, start, duration, volume, endFreq) {
  const t = audio.ctx.currentTime + start;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);       // fade in fast
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);   // then fade out
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

// A short burst of noise through a filter: clicks, thuds, scrapes.
function playNoise(filterType, filterFreq, duration, volume) {
  const t = audio.ctx.currentTime;
  const src = audio.ctx.createBufferSource();
  src.buffer = audio.noise;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  const gain = audio.ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + duration + 0.05);
}

// The goal horn: three buzzy notes played together (a chord), through a
// filter to soften it, with a loud ~1.3 second envelope.
function playGoalHorn() {
  try {
    if (!soundReady()) return;
    const t = audio.ctx.currentTime;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.06);   // attack
    gain.gain.setValueAtTime(0.5, t + 1.0);                  // hold
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);// release
    filter.connect(gain);
    gain.connect(audio.master);
    for (const freq of [155.6, 196.0, 233.1, 311.1]) {       // an E-flat major chord
      for (const detune of [-6, 6]) {                         // two slightly different copies = fuller sound
        const osc = audio.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + 1.4);
      }
    }
  } catch (err) { /* no sound */ }
}

// Referee whistle for the faceoff: a high note that wobbles fast
function playWhistle() {
  try {
    if (!soundReady()) return;
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const wobble = audio.ctx.createOscillator();
    const wobbleAmount = audio.ctx.createGain();
    const gain = audio.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 2900;
    wobble.frequency.value = 38;
    wobbleAmount.gain.value = 140;
    wobble.connect(wobbleAmount);
    wobbleAmount.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    gain.gain.setValueAtTime(0.18, t + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    wobble.start(t);
    osc.stop(t + 0.45);
    wobble.stop(t + 0.45);
  } catch (err) { /* no sound */ }
}

// End-of-period buzzer
function playBuzzer() {
  try {
    if (!soundReady()) return;
    playTone('square', 110, 0, 1.1, 0.16);
    playTone('square', 165, 0, 1.1, 0.1);
  } catch (err) { /* no sound */ }
}

// Stick hits the puck: a sharp click. power 0..1 makes it louder.
function playPuckHit(power) {
  try {
    if (!soundReady()) return;
    playNoise('bandpass', 2400, 0.05, 0.25 + power * 0.45);
    playTone('triangle', 700 + power * 500, 0, 0.05, 0.12 + power * 0.15);
  } catch (err) { /* no sound */ }
}

// Puck slams into the boards: a low thud (louder for harder hits)
function playBoardThud(impact) {
  try {
    if (!soundReady() || impact < 150) return;
    if (audio.ctx.currentTime - audio.lastThud < 0.08) return;
    audio.lastThud = audio.ctx.currentTime;
    const loud = clamp(impact / 1200, 0.1, 1);
    playTone('sine', 95, 0, 0.16, 0.35 * loud, 60);
    playNoise('lowpass', 500, 0.1, 0.3 * loud);
  } catch (err) { /* no sound */ }
}

// Puck rings off the metal post: "ding!"
function playPostDing() {
  try {
    if (!soundReady()) return;
    playTone('sine', 1760, 0, 0.5, 0.2);
    playTone('sine', 2637, 0, 0.35, 0.1);
  } catch (err) { /* no sound */ }
}

// The rival scored: two sad falling notes
function playRivalGoal() {
  try {
    if (!soundReady()) return;
    playTone('triangle', 392, 0, 0.25, 0.25);
    playTone('triangle', 294, 0.22, 0.4, 0.25);
  } catch (err) { /* no sound */ }
}

// Little blips for the menus
function playMenuBlip(confirm) {
  try {
    if (!soundReady()) return;
    playTone('square', confirm ? 880 : 620, 0, confirm ? 0.12 : 0.06, 0.08);
  } catch (err) { /* no sound */ }
}


// =====================================================================
// 7. HELPERS - small maths functions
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

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

// Shortest distance from point p to the line segment a-b.
function distanceToSegment(p, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lengthSq = abx * abx + aby * aby;
  const t = lengthSq === 0 ? 0 : clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / lengthSq, 0, 1);
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

// Turn from one angle toward another, but by at most maxStep.
function turnToward(current, target, maxStep) {
  const diff = wrapAngle(target - current);
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}


// =====================================================================
// 8. GAME STATE - the one object that holds everything
// =====================================================================
const game = {
  screen: 'title',   // which screen: 'title', 'select', 'play', 'end' (see SCREENS)
  paused: false,
  menuTime: 0,       // seconds on the current menu screen (for animations)
  selectIndex: 0,    // which rival is highlighted on the team-select screen (0..2)
  time: 0,           // seconds of match time (stops while paused)
  phase: 'faceoff',  // during a match: 'faceoff', 'live', 'goal' or 'break'
  phaseTimer: 0,     // counts down how long the current phase lasts
  period: 1,         // 1, 2, 3...
  overtime: false,   // true during sudden-death overtime
  clock: 0,          // seconds left in this period
  winner: -1,        // after the match: 0 = Fins, 1 = rival, -1 = tie
  goalMessage: '',   // the line under GOAL! (e.g. "Firas would be proud!")
  particles: [],     // ice spray, confetti... (see EFFECTS)
  shakeTimer: 0,     // > 0 while the screen shakes
  score: [0, 0],     // [Fins, opponent]
  lastGoalTeam: 0,   // which team scored last
  teams: [TEAMS[0], TEAMS[2]], // [home, rival] - the rival is picked on the team-select screen
  skaters: [],       // the four skaters (two per team)
  goalies: [],       // [Fins goalie, rival goalie]
  controlled: null,  // the Fins skater the keyboard is moving
  lastSwitchTime: 0, // when control last jumped to the other Fins skater
  passTarget: null,  // who the last pass was meant for
  passLockUntil: 0,  // keep control on the pass receiver until this time
  autoPlay: false,   // testing only: lets the computer play for you too
  puck: null,
};

// Handy for testing: type "game" in the browser console to look inside.
window.game = game;


// =====================================================================
// 9. SKATERS - creating skaters and moving them on the ice
// =====================================================================
function makeSkater(team, x, y, facing) {
  return {
    team: team,           // 0 = Fins, 1 = the rival team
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
    stealTimer: 0,        // > 0 while waiting to try another steal
    // Computer-player memory:
    thinkTimer: 0,        // counts down to the next decision
    aiTargetX: x,         // where the AI wants to skate
    aiTargetY: y,
    aiHurry: false,       // full speed, or cruise?
    aiChargeGoal: 0,      // how much the AI will charge its next shot
    stuckTime: 0,         // how long the AI has been carrying the puck without getting anywhere
  };
}

// Team stats for this skater (speed, shot power, ...)
function teamOf(s) {
  return game.teams[s.team];
}

function maxSpeedOf(s) {
  const top = s.burstTimer > 0 ? CONFIG.BURST_MAX_SPEED : CONFIG.SKATE_MAX_SPEED;
  return top * teamOf(s).speed;
}

// Start a speed burst if it has recharged.
function tryBurst(s) {
  if (s.burstCooldown > 0) return false;
  s.burstTimer = CONFIG.BURST_TIME;
  s.burstCooldown = CONFIG.BURST_COOLDOWN;
  // A quick shove in the facing direction makes the burst feel instant
  s.vx += Math.cos(s.facing) * CONFIG.BURST_KICK;
  s.vy += Math.sin(s.facing) * CONFIG.BURST_KICK;
  // Ice kicked up behind the skates
  spawnSpray(s.x, s.y, s.facing + Math.PI, 12, 160, 0.8);
  return true;
}

// Move one skater for one time step, like a real skater on ice:
// you push to speed up, then glide, and you can't stop instantly.
function updateSkaterPhysics(s, dt) {
  s.burstTimer = Math.max(0, s.burstTimer - dt);
  s.burstCooldown = Math.max(0, s.burstCooldown - dt);
  s.noPickupTimer = Math.max(0, s.noPickupTimer - dt);
  s.stealTimer = Math.max(0, s.stealTimer - dt);

  const pushing = Math.hypot(s.moveX, s.moveY) > 0.1;

  // 1. Turn to face where we're pushing (not instantly, so turns take time)
  if (pushing) {
    const wanted = Math.atan2(s.moveY, s.moveX);
    s.facing = turnToward(s.facing, wanted, CONFIG.TURN_SPEED * dt);
  }

  // 2. Push: speed up in the direction of the input
  const accel = CONFIG.SKATE_ACCEL * teamOf(s).speed;
  s.vx += s.moveX * accel * dt;
  s.vy += s.moveY * accel * dt;

  // 3. Friction. Split the velocity into "forward" (along the blades)
  //    and "sideways". Blades glide forward easily but grip sideways,
  //    which is why sharp turns scrub off speed (a hockey stop).
  const fx = Math.cos(s.facing);
  const fy = Math.sin(s.facing);
  let forward = s.vx * fx + s.vy * fy;
  let sideways = -s.vx * fy + s.vy * fx;

  // Ice spray when the blades dig in: skidding sideways in a hard turn,
  // or pushing against your own motion to stop (a hockey stop)
  const speedNow = speedOf(s);
  const braking = pushing && speedNow > 150 && (s.moveX * s.vx + s.moveY * s.vy) < -0.3 * speedNow;
  let dig = (Math.abs(sideways) - CONFIG.SPRAY_SIDEWAYS_SPEED) / 50;
  if (braking) dig = Math.max(dig, speedNow / 150);
  if (dig > 0) skidSpray(s, dig, dt);

  forward *= Math.max(0, 1 - CONFIG.GLIDE_FRICTION * dt);
  sideways *= Math.max(0, 1 - CONFIG.SIDE_FRICTION * dt);
  s.vx = forward * fx - sideways * fy;
  s.vy = forward * fy + sideways * fx;

  // 4. Speed limit. Extra speed (after a burst) fades away smoothly
  //    instead of stopping dead, so it still feels like gliding.
  const maxSpeed = maxSpeedOf(s);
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
// 10. WALLS - bouncing off the boards, the nets and the posts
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
// 11. PUCK - carrying, picking up, shooting, scoring
// =====================================================================
function makePuck(x, y) {
  return {
    x: x, y: y,
    vx: 0, vy: 0,
    radius: CONFIG.PUCK_RADIUS,
    carrier: null,      // the skater holding it, or null if it is loose
    heldBy: null,       // a goalie who has covered it, or null
    lastTouch: null,    // the last skater who had it
    pickupTime: 0,      // when the current carrier got it
  };
}

function dropPuckAtCentre() {
  const puck = game.puck;
  puck.x = RINK.cx;
  puck.y = RINK.cy;
  puck.vx = 0;
  puck.vy = 0;
  puck.carrier = null;
  puck.heldBy = null;
  puck.lastTouch = null;
}

function updatePuck(dt) {
  const puck = game.puck;
  const carrier = puck.carrier;

  // A goalie is holding it: it sits in front of the goalie's pads
  if (puck.heldBy) {
    const goal = GOALS[puck.heldBy.team];
    puck.x = puck.heldBy.x + goal.opens * (puck.heldBy.radius + 4);
    puck.y = puck.heldBy.y;
    puck.vx = 0;
    puck.vy = 0;
    return;
  }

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

  // (Check puck.carrier again: a goalie may have poked it loose while moving.)
  if (puck.carrier) {
    // If the puck got stuck (against a net, say), the carrier loses it
    if (distance(puck, stickPoint(puck.carrier)) > CONFIG.LOSE_PUCK_DISTANCE) {
      loosePuck();
    } else {
      puck.vx = puck.carrier.vx;   // so it keeps the carrier's speed when let go
      puck.vy = puck.carrier.vy;
    }
  } else if (!puck.heldBy) {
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

    const boardHit = keepInsideRink(puck, puck.radius, CONFIG.PUCK_BOARD_BOUNCE);
    if (boardHit > 0 && !puck.carrier) playBoardThud(boardHit);
    for (const goal of GOALS) {
      for (const wall of goal.walls) collideWithSegment(puck, puck.radius, wall, CONFIG.PUCK_NET_BOUNCE);
      for (const post of goal.posts) {
        const postHit = collideWithCircle(puck, puck.radius, post.x, post.y, CONFIG.POST_RADIUS, CONFIG.PUCK_POST_BOUNCE);
        if (postHit > 200) playPostDing();
      }
    }
    puckHitsGoalies();
    if (!puck.carrier) puckHitsBodies();

    if (game.phase === 'live') checkForGoal(oldX, oldY);
    if (puck.heldBy) return;   // a goalie smothered it: stop moving
  }
}

// Goalies are solid. A shot that hits one is a save.
function puckHitsGoalies() {
  const puck = game.puck;
  for (const g of game.goalies) {
    if (g.ignorePuckTimer > 0) continue;
    const touching = distance(puck, g) < puck.radius + g.radius;
    if (!touching) continue;
    collideWithCircle(puck, puck.radius, g.x, g.y, g.radius, CONFIG.GOALIE_BOUNCE);
    goalieSave(g);
  }
}

// A hard shot that hits a skater from the other team is blocked
// (it bounces off them). Teammates let it through.
function puckHitsBodies() {
  const puck = game.puck;
  if (speedOf(puck) < CONFIG.CATCH_SPEED) return;   // slow pucks get caught instead
  const shooterTeam = puck.lastTouch ? puck.lastTouch.team : -1;
  for (const s of game.skaters) {
    if (s.team === shooterTeam) continue;
    collideWithCircle(puck, puck.radius, s.x, s.y, s.radius, 0.3);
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
  if (team === 0) {
    game.goalMessage = 'Firas would be proud!';
    playGoalHorn();
    celebrate(GOALS[1], [COLORS.teal, COLORS.orange, COLORS.white]);
  } else {
    game.goalMessage = game.teams[1].name + ' score';
    playRivalGoal();
    celebrate(GOALS[0], [game.teams[1].color, game.teams[1].stripe]);
  }
  game.phase = 'goal';
  game.phaseTimer = CONFIG.GOAL_CELEBRATION_TIME;
  if (game.puck.carrier) loosePuck();
  game.puck.heldBy = null;   // even if the goalie grabbed it behind the line, it's in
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
  if (puck.heldBy) return false;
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
  const puck = game.puck;
  puck.carrier = s;
  puck.lastTouch = s;
  puck.pickupTime = game.time;
  s.charge = 0;
  s.charging = false;
  if (s.team === 0) setControlled(s);   // you always control the Fins skater with the puck
}

// Which goal does this skater shoot at? Team 0 attacks GOALS[1].
function attackGoalOf(s) {
  return GOALS[1 - s.team];
}

// Gentle aim assist: if the shooter is roughly facing one of the two top
// corners of the goal, bend the shot part of the way toward that corner.
function aimAssist(s, angle) {
  const goal = attackGoalOf(s);
  const puck = game.puck;   // the shot starts from the puck, so aim from there
  if ((puck.x - goal.lineX) * goal.opens < 20) return angle;  // behind the goal line: no help
  const inset = 12;   // aim a little inside the posts
  let best = angle;
  let bestDiff = CONFIG.AIM_ASSIST_ANGLE;
  for (const cornerY of [goal.top + inset, goal.bottom - inset]) {
    const toCorner = Math.atan2(cornerY - puck.y, goal.lineX - puck.x);
    const diff = wrapAngle(toCorner - angle);
    if (Math.abs(diff) < Math.abs(bestDiff)) {
      bestDiff = diff;
      best = angle + diff * CONFIG.AIM_ASSIST_STRENGTH;
    }
  }
  return best;
}

// Fire the puck from the stick at an angle (radians).
// power goes from 0 (a tap) to 1 (full charge).
function shoot(s, power, angle) {
  const puck = game.puck;
  if (puck.carrier !== s) return;
  const speed = lerp(CONFIG.SHOT_MIN_SPEED, CONFIG.SHOT_MAX_SPEED, power) * teamOf(s).shotPower;
  loosePuck();
  s.facing = angle;
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  playPuckHit(0.3 + power * 0.7);
  spawnSpray(puck.x, puck.y, angle, 4 + Math.round(power * 8), 120 + power * 120, 0.7);
  // Goalies need a moment to react to a new shot (see GOALIE_REACTION)
  for (const g of game.goalies) g.lookTimer = CONFIG.GOALIE_REACTION / game.teams[g.team].goalie;
}

// Pass the puck to a teammate, aiming a little ahead of where they are
// skating. "from" can be a skater or a goalie clearing the puck.
function passPuck(from, to) {
  const puck = game.puck;
  const d = distance(puck, to);
  const speed = clamp(300 + d * 1.1, CONFIG.PASS_MIN_SPEED, CONFIG.PASS_MAX_SPEED);
  const lead = (d / speed) * CONFIG.PASS_LEAD;
  const aimX = to.x + to.vx * lead;
  const aimY = to.y + to.vy * lead;
  const angle = Math.atan2(aimY - puck.y, aimX - puck.x);
  if (puck.carrier) loosePuck();
  puck.heldBy = null;
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  if (game.skaters.includes(from)) from.facing = angle;   // turn the passer's stick toward the pass
  playPuckHit(0.25);
  game.passTarget = to;
  game.passLockUntil = game.time + CONFIG.PASS_LOCK_TIME;
  if (to.team === 0) setControlled(to);   // your control follows your pass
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
    if (hasPuck) shoot(s, s.charge, aimAssist(s, s.facing));
    s.charging = false;
    s.charge = 0;
  }
  if (!hasPuck) {
    s.charging = false;
    s.charge = 0;
  }
}


// =====================================================================
// 12. GOALIES - sliding in the crease, saves, covering the puck
// =====================================================================
// A goalie only slides up and down in front of the net. Every so often
// (its reaction time) it looks at the puck and picks a spot to slide to,
// then slides there no faster than its top speed. That's why a quick,
// hard shot to a corner can beat it, but a slow shot usually can't.
function makeGoalie(team) {
  const goal = GOALS[team];
  return {
    team: team,
    x: goal.lineX + goal.opens * CONFIG.GOALIE_OFFSET,
    y: RINK.cy,
    vx: 0, vy: 0,
    radius: CONFIG.GOALIE_RADIUS,
    facing: goal.opens > 0 ? 0 : Math.PI,   // always faces out of the net
    targetY: RINK.cy,
    lookTimer: 0,        // counts down to the next look at the puck
    holdTimer: 0,        // counts down while holding a covered puck
    ignorePuckTimer: 0,  // right after clearing the puck, don't block our own pass
  };
}

function resetGoalie(g) {
  const goal = GOALS[g.team];
  g.x = goal.lineX + goal.opens * CONFIG.GOALIE_OFFSET;
  g.y = RINK.cy;
  g.vy = 0;
  g.targetY = RINK.cy;
  g.holdTimer = 0;
}

function updateGoalie(g, dt) {
  const goal = GOALS[g.team];
  const quickness = game.teams[g.team].goalie;
  g.ignorePuckTimer = Math.max(0, g.ignorePuckTimer - dt);

  // Holding a covered puck? Pass it out after a moment.
  if (game.puck.heldBy === g) {
    g.holdTimer -= dt;
    if (g.holdTimer <= 0) goalieClear(g);
    return;
  }

  // 1. Look at the puck every now and then (reaction time)
  g.lookTimer -= dt;
  if (g.lookTimer <= 0) {
    g.lookTimer = CONFIG.GOALIE_REACTION / quickness;
    g.targetY = goalieTargetY(g);
  }

  // 2. Slide toward that spot, but no faster than top speed
  const maxStep = CONFIG.GOALIE_SPEED * quickness * dt;
  const step = clamp(g.targetY - g.y, -maxStep, maxStep);
  g.y += step;
  g.vy = dt > 0 ? step / dt : 0;

  // 3. Stand a bit further out when in the middle (following the crease's curve)
  const t = (g.y - RINK.cy) / CONFIG.GOALIE_RANGE;
  g.x = goal.lineX + goal.opens * (CONFIG.GOALIE_OFFSET - 6 * t * t);
}

// Where should the goalie be?
function goalieTargetY(g) {
  const goal = GOALS[g.team];
  const puck = game.puck;
  const front = (puck.x - g.x) * goal.opens;     // how far out in front the puck is
  const speedAtNet = -puck.vx * goal.opens;      // how fast it's coming toward the net
  let y;
  if (!puck.carrier && speedAtNet > 250 && front > 0) {
    // A shot is coming: slide to where it will cross our line
    y = puck.y + puck.vy * (front / speedAtNet);
  } else if (front > 5) {
    // Stand on the line from the puck to the middle of the net ("play the angle")
    const fromLine = front + CONFIG.GOALIE_OFFSET;   // puck's distance from the goal line
    y = RINK.cy + (puck.y - RINK.cy) * CONFIG.GOALIE_OFFSET / fromLine;
  } else {
    // The puck is behind us: hug the post on the puck's side
    y = puck.y < RINK.cy ? RINK.cy - CONFIG.GOALIE_RANGE : RINK.cy + CONFIG.GOALIE_RANGE;
  }
  return clamp(y, RINK.cy - CONFIG.GOALIE_RANGE, RINK.cy + CONFIG.GOALIE_RANGE);
}

// The puck touched a goalie: a save!
function goalieSave(g) {
  const puck = game.puck;
  if (puck.carrier) {
    // Someone tried to skate the puck past the goalie: he pokes it away
    loosePuck();
    const away = Math.atan2(puck.y - g.y, puck.x - g.x);
    puck.vx = Math.cos(away) * 220;
    puck.vy = Math.sin(away) * 220;
    return;
  }
  // Deflect the shot at a slightly random angle, like a real rebound
  const speed = speedOf(puck);
  playBoardThud(speed * 0.8);   // the thump of puck on pads
  const angle = Math.atan2(puck.vy, puck.vx) + randomBetween(-0.5, 0.5);
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  // A slow puck gets smothered instead
  if (speed < CONFIG.GOALIE_COVER_SPEED) {
    puck.heldBy = g;
    puck.vx = 0;
    puck.vy = 0;
    g.holdTimer = CONFIG.GOALIE_HOLD_TIME;
  }
}

// After holding the puck, the goalie passes it to the teammate with the most space.
function goalieClear(g) {
  const mates = game.skaters.filter(function (s) { return s.team === g.team; });
  let best = mates[0];
  for (const s of mates) {
    if (nearestOpponentDistance(s) > nearestOpponentDistance(best)) best = s;
  }
  g.ignorePuckTimer = 0.4;
  passPuck(g, best);
}


// =====================================================================
// 13. CONTROL - which Fins skater you control, stealing, bumping
// =====================================================================
function setControlled(s) {
  if (game.controlled === s) return;
  if (game.controlled) {
    game.controlled.thinkTimer = 0;   // the AI takes over the old one right away
    game.controlled.charging = false;
    game.controlled.charge = 0;
  }
  game.controlled = s;
  game.lastSwitchTime = game.time;
}

// You control the Fins skater who has the puck. When nobody on the Fins
// has it, you control whoever is closest to the puck, but only switch if
// the other skater is clearly closer (SWITCH_MARGIN). Without that, the
// ring would flicker back and forth when both are about the same distance.
function updateControlSwitch() {
  const puck = game.puck;
  if (puck.carrier && puck.carrier.team === 0) {
    setControlled(puck.carrier);
    return;
  }
  // Just passed? Stay on the receiver so you can skate them to the puck.
  if (game.passTarget && game.passTarget.team === 0 && game.time < game.passLockUntil) return;
  if (game.time - game.lastSwitchTime < CONFIG.SWITCH_MIN_TIME) return;

  const current = game.controlled;
  const other = teammateOf(current);
  if (distance(other, puck) + CONFIG.SWITCH_MARGIN < distance(current, puck)) setControlled(other);
}

// Keyboard -> the skater you control
function handlePlayerInput(dt) {
  const me = game.controlled;
  const move = readMoveInput();
  me.moveX = move.x;
  me.moveY = move.y;
  if (burstPressed()) tryBurst(me);
  updateShooting(me, dt);
  if (wasPressed('KeyE') && game.puck.carrier === me && game.phase === 'live') {
    passPuck(me, teammateOf(me));
  }
}

// Skaters bump into each other. If one of them has the puck and the
// other is on the other team, the other gets a chance to poke it loose.
function updateContacts() {
  const list = game.skaters;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (bump(list[i], list[j])) {
        tryToSteal(list[i], list[j]);
        tryToSteal(list[j], list[i]);
      }
    }
    // Goalies are like solid posts for skaters
    for (const g of game.goalies) {
      collideWithCircle(list[i], list[i].radius, g.x, g.y, g.radius, 0.2);
    }
  }
  // A stick reaching the carrier's puck also counts as a poke check
  const carrier = game.puck.carrier;
  if (carrier) {
    for (const s of list) {
      if (s.team !== carrier.team && distance(stickPoint(s), game.puck) < CONFIG.PICKUP_RADIUS) {
        tryToSteal(s, carrier);
      }
    }
  }
}

// Push two touching skaters apart and trade some speed (a soft bounce).
// Returns true if they were touching.
function bump(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const minD = a.radius + b.radius;
  if (d >= minD + 2 || d === 0) return false;
  if (d < minD) {
    const nx = dx / d;
    const ny = dy / d;
    const overlap = (minD - d) / 2;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing > 0) {
      const push = closing * 0.65;   // 0.5 = they just stop, more = they bounce a little
      a.vx -= nx * push;
      a.vy -= ny * push;
      b.vx += nx * push;
      b.vy += ny * push;
    }
  }
  return true;
}

function tryToSteal(stealer, carrier) {
  const puck = game.puck;
  if (puck.carrier !== carrier || stealer.team === carrier.team) return;
  if (stealer.stealTimer > 0 || game.phase !== 'live') return;
  if (game.time - puck.pickupTime < CONFIG.POSSESSION_GRACE) return;
  stealer.stealTimer = CONFIG.STEAL_RETRY_TIME;
  const chance = CONFIG.STEAL_CHANCE * lerp(0.6, 1.4, teamOf(stealer).aggression);
  if (Math.random() < chance) {
    // Poke! The puck pops loose, roughly toward the stealer
    loosePuck();
    playPuckHit(0.15);
    carrier.noPickupTimer = 0.5;
    const angle = Math.atan2(stealer.y - puck.y, stealer.x - puck.x) + randomBetween(-0.7, 0.7);
    puck.vx = carrier.vx * 0.5 + Math.cos(angle) * 160;
    puck.vy = carrier.vy * 0.5 + Math.sin(angle) * 160;
  }
}


// =====================================================================
// 14. AI - how the computer plays
// =====================================================================
// Every computer skater "thinks" a few times per second (more often for
// aggressive teams, like a quicker reaction time). Thinking picks a spot
// to skate to. Between thoughts it steers toward that spot.
//
// The plan, in plain words:
//   - Has the puck?       Skate at the net, shoot when close with an angle,
//                         pass if a defender is on you and your mate is open.
//   - Teammate has it?    Get open: ahead of the puck, on the other side.
//   - Other team has it?  The closer skater presses, the other guards the net.
//   - Puck is loose?      The closer skater chases it, the other gets ready.

function teammateOf(s) {
  return game.skaters.find(function (o) { return o.team === s.team && o !== s; });
}

function opponentsOf(s) {
  return game.skaters.filter(function (o) { return o.team !== s.team; });
}

function ownGoalOf(s) {
  return GOALS[s.team];
}

function nearestOpponentDistance(s) {
  let best = Infinity;
  for (const o of opponentsOf(s)) best = Math.min(best, distance(s, o));
  return best;
}

function nearestOpponent(s) {
  let best = null;
  for (const o of opponentsOf(s)) {
    if (!best || distance(s, o) < distance(s, best)) best = o;
  }
  return best;
}

// Is there room to pass from one skater to another without an opponent in the way?
function laneIsOpen(from, to) {
  for (const o of opponentsOf(from)) {
    if (distanceToSegment(o, from, to) < 30) return false;
  }
  return true;
}

function updateAI(s, dt) {
  if (game.phase !== 'live') {   // during celebrations, just glide
    s.moveX = 0;
    s.moveY = 0;
    return;
  }
  s.thinkTimer -= dt;
  if (s.thinkTimer <= 0) {
    s.thinkTimer = lerp(0.28, 0.1, teamOf(s).aggression) * randomBetween(0.8, 1.2);
    aiThink(s);
  }
  // Count how long we've carried the puck while barely moving (see aiWithPuck)
  if (game.puck.carrier === s && speedOf(s) < 60) s.stuckTime += dt;
  else s.stuckTime = 0;
  if (s.charging && aiChargeShot(s, dt)) return;
  const target = routeAroundNets(s, s.aiTargetX, s.aiTargetY);
  aiSteer(s, target.x, target.y, s.aiHurry);
}

function aiThink(s) {
  const puck = game.puck;
  const carrier = puck.carrier;
  const mate = teammateOf(s);
  const iAmCloser = distance(s, puck) <= distance(mate, puck);

  if (carrier === s) {
    aiWithPuck(s);
  } else if (carrier && carrier.team === s.team) {
    aiGetOpen(s, carrier);
  } else if (carrier) {
    if (iAmCloser) aiPress(s, carrier);
    else aiDefend(s);
  } else if (puck.heldBy) {
    if (puck.heldBy.team === s.team) aiGetOpen(s, puck.heldBy);
    else aiDefend(s);
  } else if (iAmCloser || game.passTarget === s) {
    aiChasePuck(s);
  } else if ((puck.x - RINK.cx) * attackDirOf(s) < 0) {
    aiDefend(s);          // loose puck in our half: be ready to defend
  } else {
    aiGetOpen(s, puck);   // loose puck in their half: get into a scoring spot
  }
}

// +1 if this skater's team attacks to the right, -1 if to the left
function attackDirOf(s) {
  return s.team === 0 ? 1 : -1;
}

function setAiTarget(s, x, y, hurry) {
  s.aiTargetX = clamp(x, RINK.left + 30, RINK.right - 30);
  s.aiTargetY = clamp(y, RINK.top + 30, RINK.bottom - 30);
  s.aiHurry = hurry;
}

function aiChasePuck(s) {
  const puck = game.puck;
  const lead = Math.min(0.6, distance(s, puck) / 500);   // aim where the puck is going
  setAiTarget(s, puck.x + puck.vx * lead, puck.y + puck.vy * lead, true);
  aiMaybeBurst(s);
}

function aiPress(s, carrier) {
  // Aim a little ahead of the carrier, on our net's side, to cut them off
  const goal = ownGoalOf(s);
  const toNet = Math.atan2(RINK.cy - carrier.y, goal.lineX - carrier.x);
  const x = carrier.x + carrier.vx * 0.25 + Math.cos(toNet) * 12;
  const y = carrier.y + carrier.vy * 0.25 + Math.sin(toNet) * 12;
  setAiTarget(s, x, y, true);
  if (distance(s, carrier) > 150) aiMaybeBurst(s);
}

function aiDefend(s) {
  // Stand between the puck and our net, about a third of the way out,
  // but stay out of the goalie's crease
  const goal = ownGoalOf(s);
  const puck = game.puck;
  let x = lerp(goal.lineX, puck.x, 0.35);
  const y = lerp(RINK.cy, puck.y, 0.35);
  if ((x - goal.lineX) * goal.opens < 80) x = goal.lineX + goal.opens * 80;
  setAiTarget(s, x, y, false);
}

// Get open for a pass: ahead of the puck, on the other side of the ice
function aiGetOpen(s, holder) {
  const goal = attackGoalOf(s);
  const dir = attackDirOf(s);
  let x = holder.x + dir * 150;
  const slot = goal.lineX + goal.opens * 110;   // don't go deeper than the slot
  x = dir > 0 ? Math.min(x, slot) : Math.max(x, slot);
  const y = holder.y < RINK.cy ? RINK.cy + 120 : RINK.cy - 120;
  setAiTarget(s, x, y, false);
}

function aiWithPuck(s) {
  if (s.charging) return;   // already winding up a shot
  const team = teamOf(s);
  const goal = attackGoalOf(s);
  const mate = teammateOf(s);
  const front = (s.x - goal.lineX) * goal.opens;   // distance out in front of the goal line
  const side = Math.abs(s.y - RINK.cy);
  const distToNet = Math.hypot(front, side);
  const hasAngle = front > 50 && side < front * 1.4 + 40;

  // 1. Close, with an angle and nobody blocking the way? Shoot!
  const netMiddle = { x: goal.lineX, y: RINK.cy };
  if (hasAngle && distToNet < CONFIG.AI_SHOOT_RANGE * randomBetween(0.85, 1.1) && laneIsOpen(s, netMiddle)) {
    s.charging = true;
    s.charge = 0;
    s.aiChargeGoal = clamp(lerp(0.35, 0.7, team.aggression) + randomBetween(0, 0.25), 0, 1);
    return;
  }
  // 2. A defender on you and your mate is open? Pass.
  const pressured = nearestOpponentDistance(s) < 80;
  if (pressured && laneIsOpen(s, mate) && Math.random() < lerp(0.1, 0.3, team.aggression)) {
    passPuck(s, mate);
    return;
  }
  // 3. Mate much closer to the net and open? Sometimes pass.
  const mateFront = (mate.x - goal.lineX) * goal.opens;
  if (mateFront > 60 && mateFront < front - 120 && nearestOpponentDistance(mate) > 90 &&
      laneIsOpen(s, mate) && Math.random() < 0.15) {
    passPuck(s, mate);
    return;
  }
  // 4. Stuck in a scrum (pinned on the boards)? Get rid of it.
  if (s.stuckTime > 1.2) {
    s.stuckTime = 0;
    if (laneIsOpen(s, mate) || Math.random() < 0.5) passPuck(s, mate);
    else shoot(s, 0.5, Math.atan2(RINK.cy - s.y, goal.lineX - s.x));
    return;
  }
  // 5. Otherwise carry it toward the slot, dodging the nearest defender
  const x = goal.lineX + goal.opens * 150;
  let y = RINK.cy + (s.y < RINK.cy ? -50 : 50);
  const threat = nearestOpponent(s);
  if (threat && distance(threat, s) < 140 && (threat.x - s.x) * attackDirOf(s) > 0) {
    // Swerve away from the defender... unless that would run us into the boards
    let dodge = s.y > threat.y ? 120 : -120;
    const roomBelow = RINK.bottom - s.y;
    const roomAbove = s.y - RINK.top;
    if ((dodge > 0 && roomBelow < 110) || (dodge < 0 && roomAbove < 110)) dodge = -dodge;
    y = s.y + dodge;
  }
  setAiTarget(s, x, y, true);
  if (nearestOpponentDistance(s) > 160) aiMaybeBurst(s);
}

// While winding up: glide (don't skate in closer), turn toward the net,
// then let it go at the planned power. Returns true while still winding up.
function aiChargeShot(s, dt) {
  if (game.puck.carrier !== s) {
    s.charging = false;
    s.charge = 0;
    return false;
  }
  const goal = attackGoalOf(s);
  const toNet = Math.atan2(RINK.cy - s.y, goal.lineX - s.x);
  s.moveX = Math.cos(toNet) * 0.15;   // a tiny push: enough to turn, not to speed up
  s.moveY = Math.sin(toNet) * 0.15;
  s.charge = Math.min(1, s.charge + dt / CONFIG.CHARGE_TIME);
  const rushed = nearestOpponentDistance(s) < 38;   // a defender is right on us
  if (s.charge >= s.aiChargeGoal || (rushed && s.charge > 0.3)) {
    aiReleaseShot(s);
  } else if (rushed) {
    s.charging = false;   // too early for a real shot: protect the puck instead
    s.charge = 0;
    return false;
  }
  return true;
}

function aiReleaseShot(s) {
  const goal = attackGoalOf(s);
  const goalie = game.goalies[1 - s.team];   // the goalie guarding that net
  // Aim for the corner the goalie is NOT covering
  let high;
  if (Math.abs(goalie.y - RINK.cy) < 4) high = Math.random() < 0.5;
  else high = goalie.y > RINK.cy;
  const cornerY = high ? goal.top + 11 : goal.bottom - 11;
  const puck = game.puck;
  let angle = Math.atan2(cornerY - puck.y, goal.lineX - puck.x);
  // Less accurate teams spray their shots more
  angle += randomBetween(-1, 1) * (1 - teamOf(s).accuracy) * CONFIG.AI_AIM_ERROR;
  shoot(s, s.charge, angle);
  s.charging = false;
  s.charge = 0;
}

function aiMaybeBurst(s) {
  if (s.burstCooldown > 0) return;
  // Only burst when already facing roughly the right way
  const want = Math.atan2(s.aiTargetY - s.y, s.aiTargetX - s.x);
  if (Math.abs(wrapAngle(want - s.facing)) > 0.5) return;
  if (Math.random() < teamOf(s).aggression * 0.5) tryBurst(s);
}

// Steering on slidey ice: work out the velocity we WANT, then push in
// the direction that turns our current velocity into it. This lets the
// AI slow down and arrive at a spot instead of sliding past it.
function aiSteer(s, tx, ty, hurry) {
  const dx = tx - s.x;
  const dy = ty - s.y;
  const d = Math.hypot(dx, dy);
  const top = maxSpeedOf(s) * (hurry ? 1 : 0.75);
  const slowDownZone = 90;
  const wantSpeed = d > slowDownZone ? top : top * d / slowDownZone;
  const wantVx = d > 0 ? dx / d * wantSpeed : 0;
  const wantVy = d > 0 ? dy / d * wantSpeed : 0;
  const pushX = wantVx - s.vx;
  const pushY = wantVy - s.vy;
  const len = Math.hypot(pushX, pushY);
  if (len < 12) {
    s.moveX = 0;
    s.moveY = 0;
  } else {
    s.moveX = pushX / len;
    s.moveY = pushY / len;
  }
}

// If a net is in the way, go around it: first out to its side, then
// along it. (Otherwise computer skaters get stuck on the back of a net.)
function routeAroundNets(s, tx, ty) {
  for (const goal of GOALS) {
    if (!pathHitsNet(s.x, s.y, tx, ty, goal)) continue;
    const sideY = s.y < RINK.cy ? goal.top - 42 : goal.bottom + 42;
    const frontX = goal.lineX + goal.opens * 42;
    const backX = goal.backX - goal.opens * 42;
    const inLine = Math.abs(s.y - RINK.cy) < CONFIG.GOAL_HALF_WIDTH + 28;
    let waypoint;
    if (inLine) {
      const nearEnd = (s.x - goal.lineX) * goal.opens > 0 ? frontX : backX;
      if (Math.abs(s.x - nearEnd) < 60) waypoint = { x: s.x, y: sideY };   // step out sideways
      else waypoint = { x: nearEnd, y: sideY };
    } else {
      const targetInFront = (tx - goal.lineX) * goal.opens > 0;
      waypoint = { x: targetInFront ? frontX : backX, y: sideY };
    }
    // Already at the waypoint? Then go straight for the target (sliding along the net if needed)
    if (distance(s, waypoint) < 25) break;
    return waypoint;
  }
  return { x: tx, y: ty };
}

// Check a few points along the path: would a skater following it bump into the net?
function pathHitsNet(x1, y1, x2, y2, goal) {
  const margin = 12;   // a bit less than a skater's radius
  const minX = Math.min(goal.lineX, goal.backX) - margin;
  const maxX = Math.max(goal.lineX, goal.backX) + margin;
  const minY = goal.top - margin;
  const maxY = goal.bottom + margin;
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const x = lerp(x1, x2, t);
    const y = lerp(y1, y2, t);
    if (x > minX && x < maxX && y > minY && y < maxY) return true;
  }
  return false;
}


// =====================================================================
// 15. MATCH - faceoffs, the clock, periods, overtime, the final score
// =====================================================================
// A match goes through these phases, over and over:
//   'faceoff' - everyone frozen on their spots, "FACEOFF" shows
//   'live'    - playing; the clock runs
//   'goal'    - celebrating; then back to 'faceoff' (or the end, in overtime)
//   'break'   - between periods; then 'faceoff' for the next period
//
// Where everyone lines up for a faceoff at centre ice.
// [team][0] is the centre (takes the faceoff), [team][1] the winger.
const FACEOFF_SPOTS = [
  [{ x: RINK.cx - 48, y: RINK.cy }, { x: RINK.cx - 190, y: RINK.cy + 130 }],
  [{ x: RINK.cx + 48, y: RINK.cy }, { x: RINK.cx + 190, y: RINK.cy - 130 }],
];

function startMatch(rivalIndex) {
  game.teams = [TEAMS[0], TEAMS[rivalIndex]];
  game.score = [0, 0];
  game.phase = 'live';   // startGame() switches this to 'faceoff'
  game.skaters = [];
  for (let team = 0; team < 2; team++) {
    for (const spot of FACEOFF_SPOTS[team]) {
      game.skaters.push(makeSkater(team, spot.x, spot.y, team === 0 ? 0 : Math.PI));
    }
  }
  game.goalies = [makeGoalie(0), makeGoalie(1)];
  game.puck = makePuck(RINK.cx, RINK.cy);
  game.controlled = game.skaters[0];
  game.period = 1;
  game.overtime = false;
  game.clock = CONFIG.PERIOD_SECONDS;
  game.winner = -1;
  game.time = 0;
  game.particles = [];
  game.shakeTimer = 0;
  lineUpForFaceoff();
}

// Start a whole new game against the chosen rival (1..3 in TEAMS)
function startGame(rivalIndex) {
  startMatch(rivalIndex);
  game.screen = 'play';
  game.paused = false;
  releaseAllKeys();   // the SPACE/Enter that picked the team must not fire a shot
  startFaceoff();
}

function startFaceoff() {
  lineUpForFaceoff();
  game.phase = 'faceoff';
  game.phaseTimer = CONFIG.FACEOFF_TIME;
}

// The puck drops: a tiny random nudge so faceoffs aren't always the same
function dropThePuck() {
  game.phase = 'live';
  playWhistle();
  const angle = randomBetween(0, Math.PI * 2);
  game.puck.vx = Math.cos(angle) * 90;
  game.puck.vy = Math.sin(angle) * 90;
}

function updateMatch(dt) {
  if (game.phase === 'faceoff') {
    // Everyone waits on their spot until the puck drops
    game.phaseTimer -= dt;
    if (game.phaseTimer <= 0) dropThePuck();
    return;
  }
  if (game.phase === 'break') {
    game.phaseTimer -= dt;
    if (game.phaseTimer <= 0) startNextPeriod();
    return;
  }

  // 'live' or 'goal': the game moves
  game.time += dt;
  updateControlSwitch();
  handlePlayerInput(dt);
  for (const s of game.skaters) {
    if (s !== game.controlled || game.autoPlay) updateAI(s, dt);
  }
  for (const s of game.skaters) updateSkaterPhysics(s, dt);
  updateContacts();
  for (const g of game.goalies) updateGoalie(g, dt);
  updatePuck(dt);

  if (game.phase === 'live') {
    updateClock(dt);
  } else if (game.phase === 'goal') {
    game.phaseTimer -= dt;
    if (game.phaseTimer <= 0) afterGoal();
  }
}

// The clock only runs while the puck is live, and not in overtime
// (overtime lasts until someone scores).
function updateClock(dt) {
  if (game.overtime) return;
  game.clock -= dt;
  if (game.clock <= 0) {
    game.clock = 0;
    endPeriod();
  }
}

function endPeriod() {
  playBuzzer();
  if (game.puck.carrier) loosePuck();
  const lastPeriod = game.period >= CONFIG.NUM_PERIODS;
  const tied = game.score[0] === game.score[1];
  if (lastPeriod && !tied) {
    endGame();
  } else if (lastPeriod && !CONFIG.OVERTIME) {
    endGame();   // a tie
  } else {
    game.phase = 'break';
    game.phaseTimer = CONFIG.PERIOD_BREAK_TIME;
  }
}

function startNextPeriod() {
  if (game.period >= CONFIG.NUM_PERIODS) {
    game.overtime = true;   // tied after the last period
  } else {
    game.period += 1;
    game.clock = CONFIG.PERIOD_SECONDS;
  }
  startFaceoff();
}

function afterGoal() {
  if (game.overtime) endGame();   // sudden death: the first goal wins
  else startFaceoff();
}

function endGame() {
  if (game.score[0] > game.score[1]) game.winner = 0;
  else if (game.score[1] > game.score[0]) game.winner = 1;
  else game.winner = -1;
  game.screen = 'end';
  game.menuTime = 0;
  game.particles = [];
  game.shakeTimer = 0;
}

// Text for the period box in the HUD
function periodLabel() {
  if (game.overtime) return 'OT';
  return 'P' + game.period;
}

// Clock as M:SS, or "OT" in overtime
function clockText() {
  if (game.overtime) return 'OT';
  const secs = Math.ceil(game.clock);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}


// =====================================================================
// 16. SCREENS - title, team select, credits, pause, win/lose
// =====================================================================
// Each screen has its own update (what the keys do) and draw function.
//   title  --SPACE-->  select  --SPACE/Enter-->  play  -->  end  --SPACE-->  title
//   title  --C-->  credits  --SPACE or C-->  title
function update(dt) {
  game.menuTime += dt;
  if (game.screen === 'title') updateTitle();
  else if (game.screen === 'credits') updateCredits();
  else if (game.screen === 'select') updateSelect();
  else if (game.screen === 'play') updatePlay(dt);
  else if (game.screen === 'end') updateEnd();
}

function goToScreen(name) {
  game.screen = name;
  game.menuTime = 0;
  game.paused = false;
}

function confirmPressed() {
  return wasPressed('Space') || wasPressed('Enter') || wasPressed('NumpadEnter');
}

function updateTitle() {
  if (confirmPressed()) {
    playMenuBlip(true);
    goToScreen('select');
  } else if (wasPressed('KeyC')) {
    playMenuBlip(true);
    goToScreen('credits');
  }
}

function updateCredits() {
  if (confirmPressed() || wasPressed('KeyC') || wasPressed('Escape')) {
    playMenuBlip(false);
    goToScreen('title');
  }
}

function updateSelect() {
  const count = TEAMS.length - 1;   // every team except the Fins
  if (wasPressed('ArrowUp') || wasPressed('KeyW')) {
    game.selectIndex = (game.selectIndex + count - 1) % count;
    playMenuBlip(false);
  }
  if (wasPressed('ArrowDown') || wasPressed('KeyS')) {
    game.selectIndex = (game.selectIndex + 1) % count;
    playMenuBlip(false);
  }
  if (wasPressed('Escape')) goToScreen('title');
  if (confirmPressed()) {
    playMenuBlip(true);
    startGame(game.selectIndex + 1);
  }
}

function updatePlay(dt) {
  if (wasPressed('KeyP')) game.paused = !game.paused;
  if (game.paused) {
    if (wasPressed('KeyQ')) goToScreen('title');
    return;
  }
  updateMatch(dt);
  updateEffects(dt);
}

function updateEnd() {
  if (game.winner === 0) dropConfetti();
  updateEffects(1 / 60);
  // A short wait so a SPACE held from the game doesn't skip this screen
  if (game.menuTime > 0.8 && confirmPressed()) goToScreen('title');
}

// Called when the window loses focus or the tab is hidden
function autoPause() {
  if (game.screen === 'play') game.paused = true;
}


// Everyone back to their faceoff spots, puck at centre ice
function lineUpForFaceoff() {
  let i = 0;
  for (let team = 0; team < 2; team++) {
    for (const spot of FACEOFF_SPOTS[team]) {
      const s = game.skaters[i++];
      s.x = spot.x;
      s.y = spot.y;
      s.vx = 0;
      s.vy = 0;
      s.facing = team === 0 ? 0 : Math.PI;
      s.charging = false;
      s.charge = 0;
      s.noPickupTimer = 0;
      s.burstCooldown = 0;
      s.thinkTimer = randomBetween(0.05, 0.25);
    }
  }
  for (const g of game.goalies) resetGoalie(g);
  dropPuckAtCentre();
  game.passTarget = null;
  game.controlled = game.skaters[0];
}



// =====================================================================
// 17. EFFECTS - ice spray, goal celebrations, confetti, screen shake
// =====================================================================
// A particle is a tiny dot that flies, slows down and fades away.
// Lots of them together look like ice spray or confetti.
function addParticle(x, y, vx, vy, life, size, color, drag) {
  if (game.particles.length >= CONFIG.MAX_PARTICLES) return;
  game.particles.push({ x: x, y: y, vx: vx, vy: vy, life: life, maxLife: life, size: size, color: color, drag: drag, fall: 0 });
}

// Ice-blue snow colours: a bit darker than the ice so the spray shows up
const SPRAY_COLORS = ['#ffffff', '#a8d4e2', '#8cc2d4'];

// A puff of ice shavings, fanned out around an angle
function spawnSpray(x, y, angle, count, speed, spread) {
  for (let i = 0; i < count; i++) {
    const a = angle + randomBetween(-spread, spread);
    const v = speed * randomBetween(0.4, 1.1);
    const color = SPRAY_COLORS[Math.floor(Math.random() * SPRAY_COLORS.length)];
    addParticle(x, y, Math.cos(a) * v, Math.sin(a) * v, randomBetween(0.3, 0.55), randomBetween(2, 3.5), color, 5);
  }
}

// Digging the blades in: ice shavings fly off in the direction the
// skater is sliding. "dig" says how hard (bigger = more spray).
function skidSpray(s, dig, dt) {
  if (Math.random() > dig * dt * 30) return;
  const angle = Math.atan2(s.vy, s.vx);                  // the way we're sliding
  const edgeX = s.x + Math.cos(angle) * s.radius * 0.8;   // start at the edge of the skates
  const edgeY = s.y + Math.sin(angle) * s.radius * 0.8;
  spawnSpray(edgeX, edgeY, angle, 3, speedOf(s) * 1.4 + 60, 0.8);   // faster than the skater, so it flies out ahead
}

// Goal! A burst of team-coloured confetti from the net, and a screen shake
function celebrate(goal, colors) {
  game.shakeTimer = CONFIG.SHAKE_TIME;
  const x = goal.lineX + goal.opens * 10;
  for (let i = 0; i < 70; i++) {
    const a = randomBetween(0, Math.PI * 2);
    const v = randomBetween(80, 420);
    const color = colors[i % colors.length];
    addParticle(x, RINK.cy, Math.cos(a) * v, Math.sin(a) * v, randomBetween(0.7, 1.4), randomBetween(3, 5.5), color, 2.2);
  }
}

// Win screen: teal, orange and white confetti drifting down
function dropConfetti() {
  if (Math.random() < 0.5) {
    const colors = [COLORS.teal, COLORS.orange, COLORS.white];
    const color = colors[Math.floor(Math.random() * colors.length)];
    addParticle(randomBetween(0, VIEW_W), -10, randomBetween(-30, 30), randomBetween(60, 140), 6, randomBetween(3, 6), color, 0);
  }
}

function updateEffects(dt) {
  game.shakeTimer = Math.max(0, game.shakeTimer - dt);
  const list = game.particles;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0 || p.y > VIEW_H + 20) {
      list.splice(i, 1);
      continue;
    }
    p.vx *= Math.max(0, 1 - p.drag * dt);
    p.vy *= Math.max(0, 1 - p.drag * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

function drawParticles() {
  for (const p of game.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife * 1.5, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// Shake: a small random jump each frame that dies down
function applyScreenShake() {
  if (game.shakeTimer <= 0) return;
  const strength = CONFIG.SHAKE_STRENGTH * (game.shakeTimer / CONFIG.SHAKE_TIME);
  ctx.translate(randomBetween(-strength, strength), randomBetween(-strength, strength));
}


// =====================================================================
// 18. DRAWING - painting the rink, players, HUD and screens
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
  const team = teamOf(s);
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
  ctx.fillStyle = team.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = team.trim;
  ctx.stroke();
  ctx.fillStyle = team.stripe;
  ctx.fillRect(-4, -s.radius * 0.92, 3, s.radius * 1.84);
  // Gloves on the stick
  fillCircle(6, s.radius * 0.55, 3.5, team.trim);
  // Helmet, a bit forward of the shoulders
  ctx.beginPath();
  ctx.arc(2, 0, s.radius * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = team.trim;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(4, -2.5, 2, 5);   // visor shine, shows which way the head points
  ctx.restore();
}

// A goalie from above: wide leg pads, body, blocker and glove, white mask.
function drawGoalie(g) {
  const team = game.teams[g.team];
  ctx.beginPath();
  ctx.ellipse(g.x + 3, g.y + 4, g.radius + 2, g.radius, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fill();

  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(g.facing);
  // Stick blade lying across the front
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(13, -4, 4, 18);
  // Leg pads (white with a team-colour stripe), one on each side
  for (const padTop of [-16, 3]) {
    ctx.fillStyle = '#f4f4f4';
    ctx.fillRect(4, padTop, 9, 13);
    ctx.fillStyle = team.color;
    ctx.fillRect(7, padTop, 3, 13);
  }
  // Body
  ctx.beginPath();
  ctx.ellipse(-2, 0, g.radius * 0.6, g.radius, 0, 0, Math.PI * 2);
  ctx.fillStyle = team.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = team.trim;
  ctx.stroke();
  // Blocker and catching glove
  ctx.fillStyle = team.trim;
  ctx.fillRect(-2, -g.radius - 3, 9, 7);
  fillCircle(2, g.radius - 1, 5, team.trim);
  // Mask: white with a dark cage
  fillCircle(0, 0, 6.5, '#ffffff');
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(3, -4);
  ctx.lineTo(3, 4);
  ctx.moveTo(5, -2.5);
  ctx.lineTo(5, 2.5);
  ctx.stroke();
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

// The scoreboard: [jersey] HOME NAME  score | period + clock | score  AWAY NAME [jersey]
function drawHud() {
  ctx.fillStyle = COLORS.black;
  ctx.fillRect(0, 0, VIEW_W, 84);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(0, 84, VIEW_W, 3);

  const home = game.teams[0];
  const away = game.teams[1];
  drawJerseyDot(42, 42, home);
  drawText(home.name.toUpperCase(), 72, 42, 24, COLORS.white, 'left');
  drawText(String(game.score[0]), 520, 44, 50, COLORS.white);
  drawJerseyDot(VIEW_W - 42, 42, away);
  drawText(away.name.toUpperCase(), VIEW_W - 72, 42, 24, COLORS.white, 'right');
  drawText(String(game.score[1]), VIEW_W - 520, 44, 50, COLORS.white);

  // Centre box: period and clock
  ctx.fillStyle = '#16262a';
  ctx.fillRect(VIEW_W / 2 - 80, 8, 160, 68);
  ctx.strokeStyle = COLORS.orange;
  ctx.lineWidth = 2;
  ctx.strokeRect(VIEW_W / 2 - 80, 8, 160, 68);
  drawText(game.overtime ? 'SUDDEN DEATH' : periodLabel(), VIEW_W / 2, 24, game.overtime ? 14 : 18, COLORS.orange);
  drawText(clockText(), VIEW_W / 2, 55, 34, COLORS.white);
}

// A round team badge: jersey colour with trim and stripe
function drawJerseyDot(x, y, team) {
  fillCircle(x, y, 18, team.trim);
  fillCircle(x, y, 15, team.color);
  ctx.fillStyle = team.stripe;
  ctx.fillRect(x - 15, y - 3, 30, 6);
}

// Big text with a dark outline, so it reads well on top of the white ice
function drawBigText(text, x, y, size, color) {
  ctx.font = size + 'px ' + FONT_BIG;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size / 9);
  ctx.strokeStyle = COLORS.black;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// Messages on top of the rink: FACEOFF, GOAL!, END OF PERIOD...
function drawMatchMessages() {
  if (game.phase === 'faceoff') {
    const label = game.overtime ? 'OVERTIME - NEXT GOAL WINS' : 'PERIOD ' + game.period;
    drawBigText(label, VIEW_W / 2, RINK.cy - 150, 26, COLORS.white);
    drawBigText('FACEOFF', VIEW_W / 2, RINK.cy - 105, 48, COLORS.orange);
  } else if (game.phase === 'goal') {
    drawGoalBanner();
  } else if (game.phase === 'break') {
    const tiedAfterLast = game.period >= CONFIG.NUM_PERIODS;
    drawBigText('END OF PERIOD ' + game.period, VIEW_W / 2, RINK.cy - 30, 52, COLORS.white);
    const next = tiedAfterLast ? 'Tied! Overtime: next goal wins' : 'Period ' + (game.period + 1) + ' coming up';
    drawBigText(next, VIEW_W / 2, RINK.cy + 30, 28, COLORS.orange);
  }
}

// The GOAL! banner slides in across the middle of the rink.
// Fins goals get teal and orange and "Firas would be proud!".
function drawGoalBanner() {
  const finsGoal = game.lastGoalTeam === 0;
  const shown = CONFIG.GOAL_CELEBRATION_TIME - game.phaseTimer;   // seconds since the goal
  const slide = Math.min(1, shown / 0.25);                         // 0 -> 1 in a quarter second
  const offset = (1 - slide) * -VIEW_W;
  const stripe = finsGoal ? COLORS.teal : game.teams[1].color;

  ctx.save();
  ctx.translate(offset, 0);
  ctx.fillStyle = 'rgba(8, 14, 16, 0.93)';
  ctx.fillRect(0, RINK.cy - 85, VIEW_W, 170);
  ctx.fillStyle = stripe;
  ctx.fillRect(0, RINK.cy - 85, VIEW_W, 8);
  ctx.fillRect(0, RINK.cy + 77, VIEW_W, 8);
  if (finsGoal) {
    ctx.fillStyle = COLORS.orange;
    ctx.fillRect(0, RINK.cy - 75, VIEW_W, 3);
    ctx.fillRect(0, RINK.cy + 72, VIEW_W, 3);
  }
  drawBigText('GOAL!', VIEW_W / 2, RINK.cy - 18, 104, finsGoal ? COLORS.orange : COLORS.white);
  drawText(game.goalMessage, VIEW_W / 2, RINK.cy + 50, finsGoal ? 34 : 26, finsGoal ? '#5ce8ef' : '#cfd8dc');
  ctx.restore();
}

function drawPauseOverlay() {
  ctx.fillStyle = 'rgba(5, 11, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText('PAUSED', VIEW_W / 2, 220, 72, COLORS.white);
  drawText('P  -  resume', VIEW_W / 2, 300, 26, COLORS.orange);
  drawText('Q  -  quit to the title screen', VIEW_W / 2, 340, 22, COLORS.white, 'center', FONT_TEXT);
  drawControlsHelp(450);
}

// The list of controls, centred at height y
function drawControlsHelp(y) {
  const lines = [
    'WASD / arrow keys  -  skate',
    'SPACE  -  hold to charge a shot, let go to shoot',
    'E  -  pass to your teammate',
    'SHIFT  -  speed burst',
    'P  -  pause          M  -  sound on/off',
  ];
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], VIEW_W / 2, y + i * 30, 20, '#cfe9ec', 'center', FONT_TEXT);
  }
}

// Dark teal night sky fading down to the water
function drawMenuBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#031012');
  sky.addColorStop(1, '#0b2b30');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawTitleScreen() {
  drawMenuBackground();
  drawWater(470);

  // A shark fin glides across the water, bobbing gently, and loops around
  const loop = 9;                                      // seconds to cross the screen
  const t = (game.menuTime % loop) / loop;
  const finX = -120 + t * (VIEW_W + 240);
  const finY = 470 + Math.sin(game.menuTime * 2.2) * 3;
  drawWake(finX, finY);
  drawSharkFin(finX, finY, 1);

  // Title, with a teal shadow and an orange stripe under it
  drawText('TEAL ICE', VIEW_W / 2 + 6, 186, 130, COLORS.tealDark);
  drawText('TEAL ICE', VIEW_W / 2, 180, 130, COLORS.white);
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(VIEW_W / 2 - 280, 262, 560, 7);
  drawText('Made exclusively for Firas 🦈', VIEW_W / 2, 320, 34, '#7fe3e8', 'center', FONT_TEXT);

  if (Math.floor(game.menuTime * 2) % 2 === 0) {
    drawText('Press SPACE to start', VIEW_W / 2, 610, 34, COLORS.orange);
  }
  drawText('C  -  credits          M  -  sound on/off', VIEW_W / 2, 675, 18, '#9fc7cc', 'center', FONT_TEXT);
  drawMuteIcon();
}

// Calm water: a teal band with a few moving wave lines
function drawWater(top) {
  const water = ctx.createLinearGradient(0, top, 0, top + 90);
  water.addColorStop(0, '#0d5a61');
  water.addColorStop(1, '#06363b');
  ctx.fillStyle = water;
  ctx.fillRect(0, top, VIEW_W, 90);
  ctx.strokeStyle = 'rgba(160, 235, 240, 0.35)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 3; row++) {
    const y = top + 18 + row * 24;
    const shift = (game.menuTime * (30 + row * 15)) % 80;
    ctx.beginPath();
    for (let x = -80 + shift; x < VIEW_W; x += 80) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 20, y - 5, x + 40, y);
    }
    ctx.stroke();
  }
}

// White foam lines trailing behind the fin
function drawWake(x, y) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const back = x - 40 - i * 28;
    ctx.beginPath();
    ctx.moveTo(x - 30, y + 2);
    ctx.quadraticCurveTo(back + 10, y + 4 + i * 2, back, y + 6 + i * 5);
    ctx.stroke();
  }
}

// An original shark fin made of two curves (not any team's logo).
// (x, y) is the middle of the fin where it meets the water.
function drawSharkFin(x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(38, 0);                          // front of the fin, at the water
  ctx.quadraticCurveTo(28, -55, -18, -86);    // curved front edge up to the tip
  ctx.quadraticCurveTo(-12, -36, -40, 0);     // hollow back edge down to the water
  ctx.closePath();
  const skin = ctx.createLinearGradient(-40, -86, 38, 0);
  skin.addColorStop(0, '#41606a');
  skin.addColorStop(1, '#1b2c31');
  ctx.fillStyle = skin;
  ctx.fill();
  // A teal highlight along the front edge
  ctx.beginPath();
  ctx.moveTo(34, -4);
  ctx.quadraticCurveTo(25, -52, -14, -80);
  ctx.strokeStyle = 'rgba(0, 200, 210, 0.7)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

// Small "sound off" note in the corner when muted
function drawMuteIcon() {
  if (!audio.muted) return;
  drawText('SOUND OFF (M)', VIEW_W - 20, VIEW_H - 18, 14, '#9fc7cc', 'right', FONT_TEXT);
}

function drawCreditsScreen() {
  drawMenuBackground();
  drawWater(520);
  drawSharkFin(VIEW_W / 2, 520 + Math.sin(game.menuTime * 2.2) * 3, 0.9);
  drawText('CREDITS', VIEW_W / 2, 110, 56, COLORS.orange);
  drawText('Made by Nara for Firas', VIEW_W / 2, 230, 50, COLORS.white);
  drawText('Thanks for playing!', VIEW_W / 2, 300, 26, '#7fe3e8', 'center', FONT_TEXT);
  drawText('Original fan project, not affiliated with the NHL, any NHL team, or EA.',
    VIEW_W / 2, 640, 17, '#9fc7cc', 'center', FONT_TEXT);
  drawText('Press SPACE or C to go back', VIEW_W / 2, 685, 18, COLORS.white, 'center', FONT_TEXT);
}

function drawSelectScreen() {
  drawMenuBackground();
  drawText('CHOOSE YOUR RIVAL', VIEW_W / 2, 70, 44, COLORS.white);
  drawText('San Jose Fins  vs  ...', VIEW_W / 2, 118, 22, COLORS.teal, 'center', FONT_TEXT);

  for (let i = 0; i < TEAMS.length - 1; i++) {
    const team = TEAMS[i + 1];
    const y = 170 + i * 130;
    const selected = i === game.selectIndex;
    // Card
    ctx.fillStyle = selected ? '#14363b' : '#0e1b1e';
    ctx.fillRect(250, y, 780, 110);
    ctx.lineWidth = selected ? 4 : 2;
    ctx.strokeStyle = selected ? COLORS.orange : '#2a4146';
    ctx.strokeRect(250, y, 780, 110);
    // Jersey, name, difficulty
    drawJerseyDot(310, y + 55, team);
    drawText(team.name.toUpperCase(), 350, y + 40, 30, COLORS.white, 'left');
    drawText(team.difficulty, 350, y + 80, 20, DIFFICULTY_COLORS[team.difficulty], 'left');
    // Small stat bars
    drawStatBar('SPEED', team.speed, 0.94, 1.03, 700, y + 28);
    drawStatBar('SHOOTING', team.accuracy, 0.6, 0.86, 700, y + 55);
    drawStatBar('GOALIE', team.goalie, 0.85, 1.05, 700, y + 82);
    if (selected) drawText('>', 270, y + 55, 30, COLORS.orange);
  }

  drawText('W / S or arrow keys to choose,  SPACE or Enter to play', VIEW_W / 2, 590, 20, COLORS.white, 'center', FONT_TEXT);
  drawText('In the game:  WASD skate  |  hold SPACE shoot  |  E pass  |  SHIFT burst  |  P pause',
    VIEW_W / 2, 630, 17, '#9fc7cc', 'center', FONT_TEXT);
}

const DIFFICULTY_COLORS = { EASY: '#5fd38d', MEDIUM: COLORS.orange, HARD: '#ff5a5a' };

// A labelled bar from "low" to "high", used on the team-select cards
function drawStatBar(label, value, low, high, x, y) {
  drawText(label, x, y, 14, '#9fc7cc', 'left', FONT_TEXT);
  const w = 180;
  const filled = clamp((value - low) / (high - low), 0.1, 1);
  ctx.fillStyle = '#23383c';
  ctx.fillRect(x + 90, y - 6, w, 12);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(x + 90, y - 6, w * filled, 12);
}

function drawEndScreen() {
  drawMenuBackground();
  let headline;
  let color;
  if (game.winner === 0) {
    headline = 'Fins win! GG Firas 🏆';
    color = COLORS.teal;
  } else if (game.winner === 1) {
    headline = 'Rematch? Even sharks lose sometimes.';
    color = COLORS.orange;
  } else {
    headline = "It's a tie! Rematch?";
    color = COLORS.white;
  }
  drawParticles();   // confetti, if the Fins won
  drawTextToFit(headline, VIEW_W / 2, 220, 64, VIEW_W - 100, color);
  drawFinalScore(360);
  if (game.menuTime > 0.8) drawText('Press SPACE for the title screen', VIEW_W / 2, 560, 26, COLORS.white);
}

// Like drawText, but shrinks the font until the text fits in maxWidth
function drawTextToFit(text, x, y, size, maxWidth, color) {
  ctx.font = size + 'px ' + FONT_BIG;
  while (size > 16 && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = size + 'px ' + FONT_BIG;
  }
  drawText(text, x, y, size, color);
}

function drawFinalScore(y) {
  const home = game.teams[0];
  const away = game.teams[1];
  drawJerseyDot(VIEW_W / 2 - 340, y, home);
  drawText(home.short, VIEW_W / 2 - 220, y, 30, COLORS.white);
  drawText(game.score[0] + '  -  ' + game.score[1], VIEW_W / 2, y, 56, COLORS.white);
  drawText(away.short, VIEW_W / 2 + 220, y, 30, COLORS.white);
  drawJerseyDot(VIEW_W / 2 + 340, y, away);
  if (game.overtime) drawText('(won in overtime)', VIEW_W / 2, y + 50, 20, '#9fc7cc', 'center', FONT_TEXT);
}

function draw() {
  resetCanvasTransform();
  if (game.screen === 'title') drawTitleScreen();
  else if (game.screen === 'credits') drawCreditsScreen();
  else if (game.screen === 'select') drawSelectScreen();
  else if (game.screen === 'end') drawEndScreen();
  else drawPlayScreen();
}

function drawPlayScreen() {
  drawBackground();
  ctx.save();
  applyScreenShake();   // the rink and players shake; the scoreboard stays still
  drawRink();
  // A loose puck is drawn under the nets (so in a net it sits under the
  // mesh); a carried puck is drawn on top of the stick so you can see it.
  const carried = game.puck.carrier !== null;
  if (!carried) drawPuck();
  for (const goal of GOALS) drawNet(goal);
  for (const s of game.skaters) {
    if (s === game.controlled) drawControlRing(s);
  }
  for (const g of game.goalies) drawGoalie(g);
  for (const s of game.skaters) drawSkater(s);
  if (carried) drawPuck();
  drawParticles();
  for (const s of game.skaters) drawPowerBar(s);
  ctx.restore();
  drawHud();
  drawMatchMessages();
  if (game.paused) drawPauseOverlay();
  drawMuteIcon();
}


// =====================================================================
// 19. MAIN LOOP - runs about 60 times per second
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

startMatch(2);            // set up a match in the background so everything exists
goToScreen('title');
requestAnimationFrame(frame);
