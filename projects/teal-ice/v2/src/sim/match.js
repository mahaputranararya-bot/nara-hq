// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/match.js
// =====================================================================
//  What this file does:
//    Runs a match: setting it up, faceoffs, the clock, periods,
//    overtime and the final score. updateMatch() is ONE step of the
//    game logic; main.js calls it exactly 60 times per second.
//
//    A match goes through these phases, over and over:
//      'faceoff' - everyone frozen on their spots, "FACEOFF" shows
//      'live'    - playing; the clock runs
//      'goal'    - celebrating; then back to 'faceoff' (or the end, in overtime)
//      'break'   - between periods; then 'faceoff' for the next period
//      'over'    - the match has ended (the result screen shows)
//
//  Provides: FACEOFF_SPOTS, NO_COMMAND, startMatch, startFaceoff,
//            dropThePuck, updateMatch, updateClock, endPeriod,
//            startNextPeriod, afterGoal, endGame, lineUpForFaceoff,
//            rememberPositions
//  Needs:    everything else in src/sim, NHL.events, NHL.rng
// =====================================================================

'use strict';

// Where everyone lines up for a faceoff at centre ice (metres).
// [team][0] is the centre (takes the faceoff), [team][1] the winger.
const FACEOFF_SPOTS = [
  [{ x: RINK.cx - 2.49, y: RINK.cy }, { x: RINK.cx - 9.85, y: RINK.cy + 6.74 }],
  [{ x: RINK.cx + 2.49, y: RINK.cy }, { x: RINK.cx + 9.85, y: RINK.cy - 6.74 }],
];

// "Nobody is pressing anything": used when the computer plays alone (tests).
const NO_COMMAND = { moveX: 0, moveY: 0, burst: false, pass: false, shootHeld: false, shootReleased: false };

// Set up a new match against a rival (a team code like 'LAK').
// seed: the random seed. Leave it out for a different match every time;
// give the same number to get exactly the same match again.
function startMatch(rivalCode, seed) {
  const rival = findTeam(rivalCode) || NHL.RIVALS[0];
  game.teams = [NHL.HOME_TEAM, rival];
  game.seed = seed === undefined ? Math.floor(Math.random() * 4294967296) : seed;
  NHL.rng.seed(game.seed);
  game.score = [0, 0];
  game.lastScorer = null;
  game.lastGoalTeam = 0;
  // Forget the control-switch timers of the last match, so the same seed
  // always gives exactly the same match
  game.lastSwitchTime = 0;
  game.passLockUntil = 0;
  game.phase = 'live';   // startFaceoff() switches this to 'faceoff'
  game.skaters = [];
  for (let team = 0; team < 2; team++) {
    const lineup = game.teams[team].lineup;
    FACEOFF_SPOTS[team].forEach(function (spot, i) {
      game.skaters.push(makeSkater(team, spot.x, spot.y, team === 0 ? 0 : Math.PI, lineup.skaters[i]));
    });
  }
  game.goalies = [makeGoalie(0, game.teams[0].lineup.goalie), makeGoalie(1, game.teams[1].lineup.goalie)];
  game.puck = makePuck(RINK.cx, RINK.cy);
  game.controlled = game.skaters[0];
  game.period = 1;
  game.overtime = false;
  game.clock = CONFIG.PERIOD_SECONDS;
  game.winner = -1;
  game.time = 0;
  lineUpForFaceoff();
}

function startFaceoff() {
  lineUpForFaceoff();
  game.phase = 'faceoff';
  game.phaseTimer = CONFIG.FACEOFF_TIME;
  NHL.events.emit('faceoff', { period: game.period, overtime: game.overtime });
}

// The puck drops: a tiny random nudge so faceoffs aren't always the same
function dropThePuck() {
  game.phase = 'live';
  const angle = randomBetween(0, Math.PI * 2);
  game.puck.vx = Math.cos(angle) * 4.66;
  game.puck.vy = Math.sin(angle) * 4.66;
  NHL.events.emit('puckDrop', { period: game.period, overtime: game.overtime });
}

// ONE step of the game logic. dt is always 1/60 s (see main.js).
// cmd is what the keyboard says this step (see readCommand in input.js).
function updateMatch(dt, cmd) {
  if (!cmd) cmd = NO_COMMAND;
  if (game.phase === 'over') return;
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
  handlePlayerInput(dt, cmd);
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
  if (game.puck.carrier) loosePuck();
  NHL.events.emit('periodEnd', { period: game.period, overtime: game.overtime, score: game.score.slice() });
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
  NHL.events.emit('periodStart', { period: game.period, overtime: game.overtime });
  startFaceoff();
}

function afterGoal() {
  if (game.overtime) endGame();   // sudden death: the first goal wins
  else startFaceoff();
}

// The match is over. (The result screen listens for 'gameEnd'.)
function endGame() {
  if (game.score[0] > game.score[1]) game.winner = 0;
  else if (game.score[1] > game.score[0]) game.winner = 1;
  else game.winner = -1;
  game.phase = 'over';
  NHL.events.emit('gameEnd', { winner: game.winner, score: game.score.slice(), overtime: game.overtime });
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
      s.skid = 0;
      s.thinkTimer = randomBetween(0.05, 0.25);
    }
  }
  for (const g of game.goalies) resetGoalie(g);
  dropPuckAtCentre();
  game.passTarget = null;
  game.controlled = game.skaters[0];
  rememberPositions();   // a jump, not a move: don't blend it when drawing
}

// Save where everything is before a step, so the drawing can blend
// smoothly between the last two steps (see render2d/players.js).
function rememberPositions() {
  for (const s of game.skaters) {
    s.px = s.x;
    s.py = s.y;
    s.pfacing = s.facing;
  }
  for (const g of game.goalies) {
    g.px = g.x;
    g.py = g.y;
  }
  if (game.puck) {
    game.puck.px = game.puck.x;
    game.puck.py = game.puck.y;
  }
}
