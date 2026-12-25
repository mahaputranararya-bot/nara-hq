// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/main.js
// =====================================================================
//  What this file does:
//    Starts everything (it loads last), and runs the main loop.
//
//  THE FIXED TIMESTEP (why the game plays the same on every laptop):
//    The game logic always moves forward in steps of exactly 1/60 of a
//    second, no matter how fast or slow the screen draws.
//    Every frame, we add the real time that passed to a "bank"
//    (the accumulator). Then we run one 1/60 s step for every 1/60 s in
//    the bank, and draw once. So:
//      - a fast screen (120 Hz) draws twice per step,
//      - a slow frame runs two or three steps to catch up,
//      - a slow frame can NEVER make anything jump further or change
//        what happens in the game: the steps are always the same size.
//    After a really bad freeze we only catch up MAX_STEPS_PER_FRAME
//    steps and forget the rest, so the game slows down for a moment
//    instead of locking up.
//    The ice spray and menus animate with the real time instead, because
//    they are only for the looks.
//
//  Provides: STEP, simStep, NHL.loop (tick, start, stop, state)
//  Needs:    every other file
// =====================================================================

'use strict';

const STEP = 1 / CONFIG.SIM_RATE;   // seconds per game step (1/60)

const loop = {
  running: false,
  accumulator: 0,      // real time (seconds) waiting to be simulated
  lastTime: null,      // when the last frame started (milliseconds)
  frames: 0,           // frames drawn so far
  cappedFrames: 0,     // frames that hit the catch-up limit
  droppedTime: 0,      // seconds forgotten because of the catch-up limit
};

// One game step: menus, or one 1/60 s of the match.
function simStep() {
  rememberPositions();   // for smooth drawing between steps
  updateScreens(STEP);
  game.stepCount += 1;
  endInputStep();        // each key press is seen by exactly one step
}

// One frame. "now" is the time in milliseconds (from the browser).
function tick(now) {
  if (loop.lastTime === null) loop.lastTime = now;
  let elapsed = (now - loop.lastTime) / 1000;
  loop.lastTime = now;
  if (!(elapsed > 0)) elapsed = 0;

  // Run as many fixed steps as the time in the bank allows
  loop.accumulator += elapsed;
  let steps = 0;
  while (loop.accumulator >= STEP && steps < CONFIG.MAX_STEPS_PER_FRAME) {
    simStep();
    loop.accumulator -= STEP;
    steps += 1;
  }
  if (loop.accumulator >= STEP) {
    // Too far behind (the laptop froze): forget the rest
    loop.droppedTime += loop.accumulator;
    loop.accumulator = 0;
    loop.cappedFrames += 1;
  }

  // Looks-only animations use the real time (capped, after a freeze)
  const lookDt = Math.min(elapsed, 0.1);
  if (game.screen === 'play' && !game.paused) {
    updateEffects(lookDt);
    if (!replayActive()) updateWhy(lookDt);   // the WHY messages (render2d/aim.js)
  }
  else if (game.screen === 'end') updateConfetti(lookDt);

  // Sounds that follow the game every frame: skates, crowd, music (audio/crowd.js)
  if (typeof updateAudio === 'function') updateAudio(lookDt);

  // Draw (3D or Classic 2D, see views.js), blending between the last two steps
  drawFrame(loop.accumulator / STEP, lookDt);
  loop.frames += 1;
}

function frame(now) {
  if (!loop.running) return;
  tick(now);
  requestAnimationFrame(frame);
}

function startLoop() {
  if (loop.running) return;
  loop.running = true;
  loop.lastTime = null;
  requestAnimationFrame(frame);
}

function stopLoop() {
  loop.running = false;
}

NHL.loop = { state: loop, tick: tick, start: startLoop, stop: stopLoop, STEP: STEP };

// --- Start the game ---
function startEverything() {
  prepareTeams();                     // check data/teams.js and roster.js
  startMatch(NHL.RIVALS[0].code);     // a match in the background so everything exists
  startViews();                       // 3D if this computer can, otherwise Classic 2D
  game.screen = 'title';
  game.menuTime = 0;
  startLoop();
}
// The one-file phone version (tools/build-phone.js) has a loading picture:
// the phone gets a moment to show it, and it goes away with the first
// picture of the game. index.html has none, so there it starts at once.
const loadingPicture = document.getElementById('loading');
if (!loadingPicture) startEverything();
else {
  setTimeout(function () {
    startEverything();
    setTimeout(function () { loadingPicture.parentNode.removeChild(loadingPicture); }, 200);
  }, 120);
}
