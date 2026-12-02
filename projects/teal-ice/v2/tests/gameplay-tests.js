// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  tests/gameplay-tests.js
// =====================================================================
//  Tests for the game logic (src/sim), run by gameplay-tests.html.
//  Each test sets up a situation, runs game steps, and checks the result.
//  Nothing is drawn and no sound plays. A headless browser can read the
//  results from window.TEST_RESULTS.
//
//  Add a test:  test('what it checks', function () { ... return [ok, 'detail']; });
// =====================================================================

'use strict';

const TESTS = [];
function test(name, fn) { TESTS.push({ name: name, fn: fn }); }

const STEP_DT = 1 / 60;
function steps(n, cmd) {
  for (let i = 0; i < n; i++) {
    rememberPositions();
    updateMatch(STEP_DT, cmd);
  }
}
// A fresh match with the computer playing both teams (unless human = true)
function freshMatch(seed, opts) {
  opts = opts || {};
  NHL.gameSettings.pace = opts.pace || 'broadcast';
  NHL.gameSettings.difficulty = opts.difficulty || 'team';
  startMatch(opts.rival || 'LAK', seed === undefined ? 1 : seed);
  startFaceoff();
  game.autoPlay = !opts.human;
  steps(Math.ceil(CONFIG.FACEOFF_TIME * 60) + 1, NO_COMMAND);   // drop the puck
}
// Move a body to a spot, standing still
function place(b, x, y) {
  b.x = b.px = x; b.y = b.py = y; b.vx = 0; b.vy = 0;
}
function snapshot() {
  const bodies = game.skaters.concat(game.goalies, [game.puck]);
  return JSON.stringify([game.score, game.clock.toFixed(6), game.period,
    bodies.map(function (b) { return [b.x.toFixed(8), b.y.toFixed(8), (b.z || 0).toFixed(8)]; })]);
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-9); }

// ---------------------------------------------------------------------
//  STEP 1: game speed (pace) and difficulty
// ---------------------------------------------------------------------
test('BROADCAST is the default game speed (top speed 11 m/s, hardest shot 48 m/s)', function () {
  freshMatch(1);
  return [NHL.gameSettings.pace === 'broadcast' && CONFIG.SKATE_MAX_SPEED === 11 && CONFIG.SHOT_MAX_SPEED === 48,
    'max ' + CONFIG.SKATE_MAX_SPEED + ', burst ' + CONFIG.BURST_MAX_SPEED + ', shot ' + CONFIG.SHOT_MAX_SPEED];
});

test('ARCADE brings back the original numbers (14 m/s, burst 22.8, shot 77.7)', function () {
  freshMatch(1, { pace: 'arcade' });
  const ok = CONFIG.SKATE_MAX_SPEED === 14 && CONFIG.BURST_MAX_SPEED === 22.8 && CONFIG.SHOT_MAX_SPEED === 77.7 &&
    CONFIG.GOALIE_SPEED === 4.0 && CONFIG.RATINGS.speed[3] === 1.00;
  const detail = 'goalie speed ' + CONFIG.GOALIE_SPEED;
  freshMatch(1);   // back to the default
  return [ok, detail];
});

test('a skater holding a direction in BROADCAST tops out near 11 m/s (burst about 12.8)', function () {
  freshMatch(2, { human: true, rival: 'CHI' });
  const me = game.controlled;
  place(me, -20, 0);
  me.facing = 0;
  // Keep the puck on my stick so control never switches to someone else
  place(game.puck, stickPoint(me).x, stickPoint(me).y);
  givePuckTo(me);
  game.puck.pickupTime = 1e9;   // nobody can poke it
  let top = 0;
  for (let i = 0; i < 180; i++) {
    for (const s of game.skaters) if (s !== me) place(s, s.team ? 25 : -25, s.y);
    steps(1, { moveX: 1, moveY: 0, burst: false, pass: false, shootHeld: false, shootReleased: false });
    top = Math.max(top, speedOf(me));
    if (me.x > 20) { place(me, -20, 0); place(game.puck, stickPoint(me).x, stickPoint(me).y); }
  }
  let burstTop = 0;
  steps(1, { moveX: 1, moveY: 0, burst: true, pass: false, shootHeld: false, shootReleased: false });
  for (let i = 0; i < 40; i++) {
    steps(1, { moveX: 1, moveY: 0, burst: false, pass: false, shootHeld: false, shootReleased: false });
    burstTop = Math.max(burstTop, speedOf(me));
  }
  const want = 11 * game.stats[0].speed;
  return [Math.abs(top - want) < 0.05 && burstTop > top + 0.5 && burstTop < 13.6,
    'top ' + top.toFixed(2) + ' m/s (want ' + want.toFixed(2) + '), burst ' + burstTop.toFixed(2)];
});

test('a full-power shot in BROADCAST leaves at about 48 m/s (times the shooter\'s power)', function () {
  freshMatch(3, { human: true });
  const me = game.controlled;
  place(me, 0, 0);
  game.puck.carrier = null;
  place(game.puck, stickPoint(me).x, stickPoint(me).y);
  givePuckTo(me);
  let speed = 0;
  NHL.events.on('shot', function grab(e) { speed = e.speed; NHL.events.off('shot', grab); });
  shoot(me, 1, 0);
  const want = 48 * game.stats[0].shotPower;
  return [near(speed, want, 1e-6), speed.toFixed(2) + ' m/s'];
});

test('DIFFICULTY HARD makes any rival play with 90 ratings; BY TEAM uses its own', function () {
  freshMatch(4, { rival: 'CHI', difficulty: 'hard' });
  const hard = game.stats[1].goalie;
  const label = game.difficultyLabel;
  freshMatch(4, { rival: 'CHI', difficulty: 'team' });
  const own = game.stats[1].goalie;
  return [near(hard, statsFromRatings({ speed: 90, shooting: 90, goalie: 90 }).goalie) && label === 'HARD' &&
    near(own, statsFromRatings(findTeam('CHI')).goalie) && game.difficultyLabel === findTeam('CHI').difficulty,
    'HARD goalie ' + hard.toFixed(3) + ', CHI own ' + own.toFixed(3)];
});

test('the same seed gives exactly the same match (BROADCAST, 3000 steps)', function () {
  freshMatch(77);
  steps(3000);
  const a = snapshot();
  freshMatch(77);
  steps(3000);
  return [a === snapshot(), 'score ' + game.score.join('-')];
});

test('the same seed gives exactly the same match (ARCADE, 3000 steps)', function () {
  freshMatch(78, { pace: 'arcade' });
  steps(3000);
  const a = snapshot();
  freshMatch(78, { pace: 'arcade' });
  steps(3000);
  const same = a === snapshot();
  freshMatch(1);
  return [same, 'score ' + game.score.join('-')];
});

// ---------------------------------------------------------------------
//  Run them all
// ---------------------------------------------------------------------
(function runAll() {
  prepareTeams();
  const results = [];
  const list = document.getElementById('list');
  let failed = 0;
  for (const t of TESTS) {
    let ok = false;
    let detail = '';
    try {
      const r = t.fn();
      ok = !!r[0];
      detail = r[1] || '';
    } catch (err) {
      ok = false;
      detail = 'crashed: ' + (err && err.stack ? err.stack.split('\n').slice(0, 2).join(' ') : err);
    }
    if (!ok) failed += 1;
    results.push({ name: t.name, ok: ok, detail: detail });
    const li = document.createElement('li');
    li.className = ok ? 'pass' : 'fail';
    li.textContent = (ok ? 'PASS  ' : 'FAIL  ') + t.name + (detail ? '  (' + detail + ')' : '');
    list.appendChild(li);
  }
  const summary = document.getElementById('summary');
  summary.textContent = (TESTS.length - failed) + ' of ' + TESTS.length + ' tests passed';
  summary.className = failed ? 'fail' : 'pass';
  window.TEST_RESULTS = { total: TESTS.length, failed: failed, results: results };
})();
