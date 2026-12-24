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

test('ARCADE brings back the original skating and shot speeds (14 m/s, burst 22.8, shot 77.7); its goalie is 3.0 m/s with 0.16 s reaction', function () {
  freshMatch(1, { pace: 'arcade' });
  const ok = CONFIG.SKATE_MAX_SPEED === 14 && CONFIG.BURST_MAX_SPEED === 22.8 && CONFIG.SHOT_MAX_SPEED === 77.7 &&
    CONFIG.GOALIE_SPEED === 3.0 && CONFIG.GOALIE_REACTION === 0.16 && CONFIG.RATINGS.speed[3] === 1.00;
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

test('no sure goal: cutting across the slot, alone against a MEDIUM goalie, scores about half the time at most (150 tries)', function () {
  let goals = 0;
  for (let i = 0; i < 150; i++) {
    const me = soloSetup(900 + i, 15, -5 + (i % 5) * 0.2);
    applyMatchDifficulty();
    me.vx = 6; me.vy = 5;
    const out = catchEvents(['goal'], function () {
      const run = 38 + (i % 7);
      parkedSteps(run, CMD({ moveX: 0.77, moveY: 0.64 }));
      parkedSteps(4, CMD({ moveX: 0.77, moveY: 0.64, shootHeld: true }));
      parkedSteps(8, CMD({ moveY: 1, shootHeld: true }));
      parkedSteps(1, CMD({ moveY: 1, shootReleased: true }));
      parkedSteps(40, NO_COMMAND, function () { return game.phase !== 'live'; });
    });
    if (out.length) goals++;
  }
  return [goals >= 30 && goals <= 95, goals + ' goals of 150'];
});

test('someone close with the puck: the goalie gets low and wide, and covers less up high', function () {
  const me = soloSetup(31, 23.5, 0.5);
  const g = game.goalies[1];
  game.puck.pickupTime = game.time;
  const before = [goalieReachAt(g, 0.1), goalieReachAt(g, 1.0)];
  for (let i = 0; i < 30; i++) { me.x = 23.5; me.y = 0.5; me.vx = 0; me.vy = 0; g.pokeWait = 1; place(game.puck, 24, 0.5); updateGoalie(g, STEP_DT); }
  const after = [goalieReachAt(g, 0.1), goalieReachAt(g, 1.0)];
  return [g.low === 1 && after[0] > before[0] * 1.08 && after[1] < before[1] * 0.97, 'low ' + before[0].toFixed(2) + ' -> ' + after[0].toFixed(2) + ' m, high ' + before[1].toFixed(2) + ' -> ' + after[1].toFixed(2) + ' m'];
});

test('ARCADE: the rivals think slower than in BROADCAST, but only while a person plays', function () {
  const count = function (pace, human) {
    freshMatch(8, { pace: pace, human: human, difficulty: 'medium' });
    const s = game.skaters.find(function (o) { return o.team === 1; });
    let sum = 0;
    for (let i = 0; i < 200; i++) { s.thinkTimer = 0; s.downTimer = 0; updateAI(s, 0.0001); sum += s.thinkTimer; }
    return sum / 200;
  };
  const normal = count('broadcast', true);
  const arcade = count('arcade', true);
  const demo = count('arcade', false);
  const demo2 = count('broadcast', false);
  freshMatch(1);
  // (how much slower comes from the balance: an average player wins about half in both)
  return [arcade > normal * 1.15 && arcade > demo * 1.1 && Math.abs(demo - demo2) < demo * 0.05 && normal > demo * 0.7, 'BROADCAST ' + normal.toFixed(2) + ' s, ARCADE ' + arcade.toFixed(2) + ' s, computer against computer ' + demo.toFixed(2) + ' s'];
});

test('EASY gives a new player more time: the rivals react slower there than on MEDIUM', function () {
  const pace = function (level) { freshMatch(8, { human: true, difficulty: level }); return rivalPace(); };
  const easy = pace('easy');
  const medium = pace('medium');
  const hard = pace('hard');
  freshMatch(1);
  return [easy > medium * 1.05 && near(medium, hard), 'EASY ' + easy.toFixed(2) + ', MEDIUM ' + medium.toFixed(2) + ', HARD ' + hard.toFixed(2)];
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
//  STEP 2: puck height (lifted shots, crossbar, goalies, saucer, tips)
// ---------------------------------------------------------------------
// Put everyone except the Sharks centre far away in the corners (they
// stay there), and give the centre the puck at (x, y).
function soloSetup(seed, x, y) {
  freshMatch(seed, { human: true, rival: 'LAK' });
  const me = game.skaters.find(function (s) { return s.team === 0 && s.role === 'C'; });
  game.skaters.forEach(function (s, i) {
    if (s === me) return;
    const sx = (i % 2 ? -1 : 1) * 4 - 20 + (s.team ? 0 : 0);
    place(s, sx, i % 2 ? -11 : 11);
    s.aiTargetX = s.x; s.aiTargetY = s.y; s.thinkTimer = 1e9;
  });
  place(me, x, y);
  me.facing = 0;
  setControlled(me);
  game.puck.heldBy = null;
  place(game.puck, stickPoint(me).x, stickPoint(me).y);
  game.puck.z = 0; game.puck.vz = 0;
  givePuckTo(me);
  game.puck.pickupTime = -9;
  return me;
}
// Run steps, keeping the others parked, collecting events
function watch(n, names) {
  const seen = [];
  const fns = names.map(function (name) {
    const fn = function (e) { seen.push({ name: name, e: e }); };
    NHL.events.on(name, fn);
    return [name, fn];
  });
  for (let i = 0; i < n; i++) {
    for (const s of game.skaters) if (s.thinkTimer > 1e8) { s.thinkTimer = 1e9; }
    steps(1, NO_COMMAND);
    if (game.phase !== 'live') break;
  }
  fns.forEach(function (p) { NHL.events.off(p[0], p[1]); });
  return seen;
}
function freezeGoalie(g, y, down) {
  place(g, g.x, y);
  g.targetY = y;
  g.down = down ? 1 : 0;
  g.downTimer = down ? 1e9 : 0;
  g.readHeight = down ? 0 : 1;
  g.lookTimer = 1e9;
}
function angleTo(me, gx, gy) {
  const p = game.puck;
  return Math.atan2(gy - p.y, gx - p.x);
}

test('a tapped shot stays on the ice; a fully charged one is lifted', function () {
  let me = soloSetup(10, 10, 0);
  shoot(me, 0.1, 0);
  const tapLift = game.puck.vz;
  me = soloSetup(10, 10, 0);
  shoot(me, 1, 0);
  const fullLift = game.puck.vz;
  let maxZ = 0;
  for (let i = 0; i < 30; i++) { steps(1); maxZ = Math.max(maxZ, game.puck.z); }
  return [tapLift === 0 && fullLift > 1 && maxZ > 0.5, 'tap lift ' + tapLift.toFixed(2) + ', full lift ' + fullLift.toFixed(2) + ' m/s, highest ' + maxZ.toFixed(2) + ' m'];
});

test('gravity brings a lifted puck back down to the ice', function () {
  soloSetup(11, -10, 0);
  loosePuck();
  game.puck.vx = 5; game.puck.vy = 0; game.puck.z = 1.5; game.puck.vz = 2;
  for (const s of game.skaters) s.noPickupTimer = 99;
  let landed = -1;
  for (let i = 0; i < 120; i++) { steps(1); if (landed < 0 && game.puck.z === 0 && game.puck.vz === 0) landed = i; }
  return [landed > 20 && game.puck.z === 0, 'settled after ' + landed + ' steps'];
});

test('top shelf beats a goalie down in the butterfly; the same spot low is saved', function () {
  const goal = GOALS[1];
  const keep = PACES.broadcast.GOALIE_SPEED;
  PACES.broadcast.GOALIE_SPEED = 0;   // the goalie can't slide: this test is only about height
  // high
  let me = soloSetup(12, 14, 0);
  freezeGoalie(game.goalies[1], 0, true);   // he went down for an earlier shot
  game.goalies[1].lookTimer = 0;
  shoot(me, 1, angleTo(me, goal.lineX, 0.52), 1.0);
  const high = watch(90, ['goal', 'save']);
  // low
  me = soloSetup(12, 14, 0);
  freezeGoalie(game.goalies[1], 0, true);
  shoot(me, 1, angleTo(me, goal.lineX, 0.52), 0);
  const low = watch(90, ['goal', 'save']);
  PACES.broadcast.GOALIE_SPEED = keep;
  applyPace('broadcast');
  const hi = high.length ? high[0].name : 'none';
  const lo = low.length ? low[0].name : 'none';
  return [hi === 'goal' && lo === 'save', 'high: ' + hi + ', low: ' + lo];
});

test('a shot just above the bar rings off the crossbar (no goal)', function () {
  const goal = GOALS[1];
  const me = soloSetup(13, 16, 0);
  freezeGoalie(game.goalies[1], -0.8, false);   // goalie out of the way
  shoot(me, 1, angleTo(me, goal.lineX, 0.3), 1.25);
  const ev = watch(90, ['goal', 'post']);
  const bar = ev.find(function (x) { return x.name === 'post' && x.e.crossbar; });
  const scored = ev.some(function (x) { return x.name === 'goal'; });
  return [!!bar && !scored, bar ? 'crossbar ding' : 'events: ' + ev.map(function (x) { return x.name; }).join(',')];
});

test('a shot over the net is no goal and does not drop in from above', function () {
  const goal = GOALS[1];
  const me = soloSetup(14, 18, 0);
  freezeGoalie(game.goalies[1], -0.8, false);
  shoot(me, 1, angleTo(me, goal.lineX, 0.2), 2.0);
  const ev = watch(150, ['goal', 'post']);
  return [ev.length === 0 && game.score[0] === 0, 'events: ' + (ev.map(function (x) { return x.name; }).join(',') || 'none') + ', puck ended at x ' + game.puck.x.toFixed(1)];
});

test('a puck landing on the net roof stays out and slides off the back', function () {
  const goal = GOALS[1];
  soloSetup(15, 0, 0);
  loosePuck();
  for (const s of game.skaters) s.noPickupTimer = 99;
  place(game.puck, goal.lineX + 0.4, 0.1);
  game.puck.z = 1.6; game.puck.vz = 0; game.puck.vx = 0.5; game.puck.vy = 0;
  let onRoof = false;
  for (let i = 0; i < 120; i++) { steps(1); if (Math.abs(game.puck.z - CONFIG.CROSSBAR_HEIGHT) < 1e-9) onRoof = true; }
  return [onRoof && game.score[0] === 0 && game.score[1] === 0 && game.puck.x > goal.lineX + 0.2 && !isInsideANet(game.puck),
    'on roof ' + onRoof + ', ended at x ' + game.puck.x.toFixed(2) + ' (line ' + goal.lineX.toFixed(2) + ') z ' + game.puck.z.toFixed(2)];
});

test('goalies read the height: low shot = butterfly, high shot = stay up', function () {
  const goal = GOALS[1];
  let me = soloSetup(16, 12, 0);
  shoot(me, 0.9, angleTo(me, goal.lineX, 0.6), 0.05);
  let downLow = 0;
  for (let i = 0; i < 20; i++) { steps(1); downLow = Math.max(downLow, game.goalies[1].down); }
  me = soloSetup(16, 12, 0);
  shoot(me, 0.9, angleTo(me, goal.lineX, 0.6), 1.05);
  let downHigh = 0;
  let read = 0;
  for (let i = 0; i < 20; i++) { steps(1); downHigh = Math.max(downHigh, game.goalies[1].down); read = Math.max(read, game.goalies[1].readHeight); }
  return [downLow === 1 && downHigh === 0 && read > 0.7, 'low shot: down ' + downLow + ', high shot: down ' + downHigh + ' (read ' + read.toFixed(2) + ' m)'];
});

test('nobody can pick up a puck flying above stick height', function () {
  const me = soloSetup(17, 0, 0);
  loosePuck();
  me.noPickupTimer = 0;
  place(game.puck, stickPoint(me).x, stickPoint(me).y);
  game.puck.z = 0.8;
  game.puck.vz = 0;
  return [!canPickUp(me) && (game.puck.z = 0.1, canPickUp(me)), 'at 0.8 m: no; at 0.1 m: yes'];
});

test('a pass with a stick in the lane becomes a saucer pass over it', function () {
  const me = soloSetup(18, -5, 0);
  const lw = game.skaters.find(function (s) { return s.team === 0 && s.role === 'LW'; });
  place(lw, 10, 0); lw.thinkTimer = 1e9; lw.aiTargetX = 10; lw.aiTargetY = 0;
  const d = game.skaters.find(function (s) { return s.team === 1 && s.role === 'C'; });
  place(d, 2.5, -1.1); d.facing = Math.PI / 2; d.thinkTimer = 1e9; d.aiTargetX = 2.5; d.aiTargetY = -1.1;
  let saucer = false;
  const fn = function (e) { saucer = e.saucer; };
  NHL.events.on('pass', fn);
  passPuck(me, lw);
  NHL.events.off('pass', fn);
  let maxZ = 0;
  let got = null;
  for (let i = 0; i < 90 && !got; i++) {
    d.thinkTimer = 1e9; lw.thinkTimer = 1e9;
    steps(1, NO_COMMAND);
    maxZ = Math.max(maxZ, game.puck.z);
    if (game.puck.carrier) got = game.puck.carrier;
  }
  return [saucer && maxZ >= CONFIG.SAUCER_MIN_PEAK - 0.02 && got === lw, 'saucer ' + saucer + ', peak ' + maxZ.toFixed(2) + ' m, caught by ' + (got ? got.role + ' team ' + got.team : 'nobody')];
});

test('a teammate\'s stick in front of the net can tip a shot (he gets the goal credit)', function () {
  const keep = CONFIG.DEFLECT_TEAMMATE;
  CONFIG.DEFLECT_TEAMMATE = 1;   // always tips, for the test
  const me = soloSetup(19, 12, -3);
  const rw = game.skaters.find(function (s) { return s.team === 0 && s.role === 'RW'; });
  place(rw, 22, 0); rw.facing = Math.PI; rw.thinkTimer = 1e9; rw.aiTargetX = 22; rw.aiTargetY = 0;
  const blade = stickPoint(rw);
  shoot(me, 0.6, angleTo(me, blade.x, blade.y), 0);
  const ev = watch(60, ['deflection']);
  CONFIG.DEFLECT_TEAMMATE = keep;
  const tip = ev[0];
  return [!!tip && tip.e.skater === rw && game.puck.lastTouch === rw, tip ? 'tipped by ' + rw.role : 'no tip'];
});

// ---------------------------------------------------------------------
//  STEP 3: body checks (R)
// ---------------------------------------------------------------------
const CHECK_CMD = { moveX: 1, moveY: 0, burst: false, pass: false, check: true, shootHeld: false, shootReleased: false };
const SKATE_CMD = { moveX: 1, moveY: 0, burst: false, pass: false, check: false, shootHeld: false, shootReleased: false };
// You (Sharks C) skating at the rival centre, who has the puck
function checkSetup(seed, gap) {
  const me = soloSetup(seed, 0, 0);
  const him = game.skaters.find(function (s) { return s.team === 1 && s.role === 'C'; });
  loosePuck();
  place(me, 3, 0); me.vx = 6; me.facing = 0; me.stealTimer = 99;
  place(him, 3 + gap, 0.3); him.facing = Math.PI; him.thinkTimer = 1e9; him.aiTargetX = him.x; him.aiTargetY = him.y;
  place(game.puck, stickPoint(him).x, stickPoint(him).y);
  givePuckTo(him);
  game.puck.pickupTime = -9;
  setControlled(me);
  return { me: me, him: him };
}

test('R: a check on the puck carrier knocks him down about 1 s and he loses the puck', function () {
  const t = checkSetup(30, 2.2);
  let hit = null;
  const fn = function (e) { hit = e; };
  NHL.events.on('bodyCheck', fn);
  steps(1, CHECK_CMD);
  for (let i = 0; i < 30 && !hit; i++) steps(1, SKATE_CMD);
  NHL.events.off('bodyCheck', fn);
  const downFor = t.him.downTimer;
  const lost = game.puck.carrier !== t.him;
  // He can't pick the puck up or skate while down
  t.him.noPickupTimer = 0;
  place(game.puck, stickPoint(t.him).x, stickPoint(t.him).y);
  loosePuck();
  const canPick = canPickUp(t.him);
  return [!!hit && hit.target === t.him && hit.hadPuck && lost && downFor > 0.8 && downFor < 1.4 && !canPick,
    hit ? 'down ' + downFor.toFixed(2) + ' s, power ' + hit.power.toFixed(2) + ', lost puck ' + lost : 'no hit'];
});

test('a checked player gets back up and skates again', function () {
  const t = checkSetup(31, 2.2);
  steps(1, CHECK_CMD);
  for (let i = 0; i < 20; i++) steps(1, SKATE_CMD);
  const wasDown = t.him.downTimer > 0;
  for (let i = 0; i < 90; i++) steps(1, NO_COMMAND);
  t.him.thinkTimer = 0;
  for (let i = 0; i < 30; i++) steps(1, NO_COMMAND);
  return [wasDown && t.him.downTimer === 0, 'down then up (downTimer ' + t.him.downTimer + ')'];
});

test('a missed check leaves you off balance (out of position)', function () {
  const me = soloSetup(32, 0, 0);
  place(me, -10, 0);
  let miss = false;
  const fn = function () { miss = true; };
  NHL.events.on('checkMiss', fn);
  steps(1, CHECK_CMD);   // nobody in front: a sure miss
  for (let i = 0; i < 25; i++) steps(1, SKATE_CMD);
  NHL.events.off('checkMiss', fn);
  const off = me.offBalance;
  // How much speed does an off-balance push add, compared with a normal one?
  place(me, -10, 0); me.offBalance = 0.5; steps(10, SKATE_CMD); const slow = me.vx;
  place(me, -10, 0); me.offBalance = 0; steps(10, SKATE_CMD); const normal = me.vx;
  return [miss && off > 0.4 && slow < normal * 0.6, 'off balance ' + off.toFixed(2) + ' s; speed after 10 steps ' + slow.toFixed(2) + ' vs ' + normal.toFixed(2)];
});

test('checks have a cooldown (no spamming R)', function () {
  const me = soloSetup(33, 0, 0);
  let starts = 0;
  const fn = function () { starts += 1; };
  NHL.events.on('checkStart', fn);
  for (let i = 0; i < 30; i++) steps(1, CHECK_CMD);
  NHL.events.off('checkStart', fn);
  return [starts === 1, starts + ' check(s) in half a second of holding R'];
});

test('the computer checks too, and HARD teams check more than EASY ones', function () {
  const count = [0, 0];
  function run(level) {
    let n = 0;
    const fn = function (e) { if (e.hitter.team === 1) n += 1; };
    NHL.events.on('bodyCheck', fn);
    for (let k = 0; k < 12; k++) { freshMatch(40 + k, { rival: 'CHI', difficulty: level }); steps(60 * 120); }   // (Chicago seldom hits: 4 matches were too few to compare)
    NHL.events.off('bodyCheck', fn);
    return n;
  }
  count[0] = run('easy');
  count[1] = run('hard');
  freshMatch(1);
  return [count[1] > 1.3 * count[0] && count[0] > 0, 'rival hits in 12 x 2 min: EASY ' + count[0] + ', HARD ' + count[1]];
});

// ---------------------------------------------------------------------
//  STEP 4: stamina and line changes
// ---------------------------------------------------------------------
function sharks(role) { return game.skaters.find(function (s) { return s.team === 0 && s.role === role; }); }

test('energy drains faster at full speed than standing; the bench refills', function () {
  const me = soloSetup(50, -20, 0);
  me.entry.energy = 1;
  const other = sharks('LD');
  other.entry.energy = 1;
  for (let i = 0; i < 300; i++) {
    for (const s of game.skaters) if (s !== me && s.thinkTimer > 1e8) s.thinkTimer = 1e9;
    steps(1, SKATE_CMD);
    if (me.x > 18) place(me, -20, 0);
  }
  const skated = 1 - me.entry.energy;
  const stood = 1 - other.entry.energy;
  const bench = offIcePlayers(0)[0];
  bench.energy = 0.2;
  steps(60 * 5, NO_COMMAND);
  return [skated > stood * 2 && skated > 0.05 && bench.energy > 0.3,
    '5 s at full speed: -' + skated.toFixed(3) + ', standing: -' + stood.toFixed(3) + '; bench 0.20 -> ' + bench.energy.toFixed(2) + ' in 5 s'];
});

test('a tired player skates slower and shoots weaker', function () {
  const me = soloSetup(51, 0, 0);
  me.entry.energy = 1;
  const fresh = maxSpeedOf(me);
  let freshShot = 0;
  const fn = function (e) { freshShot = e.speed; };
  NHL.events.on('shot', fn);
  shoot(me, 1, 0, 0);
  const me2 = soloSetup(51, 0, 0);
  me2.entry.energy = 0.05;
  const tired = maxSpeedOf(me2);
  const keepFresh = freshShot;
  shoot(me2, 1, 0, 0);
  NHL.events.off('shot', fn);
  return [tired < fresh * 0.9 && freshShot < keepFresh * 0.92 + 1e-9 && freshShot < keepFresh,
    'top speed ' + fresh.toFixed(2) + ' -> ' + tired.toFixed(2) + ' m/s; shot ' + keepFresh.toFixed(1) + ' -> ' + freshShot.toFixed(1) + ' m/s'];
});

test('auto line change: tired forwards skate to the bench and line 2 comes on', function () {
  freshMatch(52, { rival: 'CHI' });
  const line2 = game.lines[0].forwards[1].map(function (e) { return e.player; });
  for (const s of game.skaters) if (s.team === 0 && unitOf(s) === 'F') s.entry.energy = 0.2;
  let called = false;
  const fn = function (e) { if (e.team === 0 && e.unit === 'F') called = true; };
  NHL.events.on('lineChangeCall', fn);
  let t = 0;
  while (t < 60 * 25 && game.lines[0].fOn === 0) {
    steps(1);
    t += 1;
    if (game.phase !== 'live' && game.phase !== 'goal') steps(1);
  }
  NHL.events.off('lineChangeCall', fn);
  const onIce = game.skaters.filter(function (s) { return s.team === 0 && unitOf(s) === 'F'; }).map(function (s) { return s.player; });
  const ok = called && game.lines[0].fOn === 1 && onIce.every(function (p) { return line2.indexOf(p) >= 0; });
  return [ok, 'called ' + called + ', line 2 on after ' + (t / 60).toFixed(1) + ' s: ' + onIce.map(function (p) { return '#' + p.number; }).join(' ')];
});

test('X changes the line and the pair now (and you get a skater who stays on)', function () {
  freshMatch(53, { human: true, rival: 'CHI' });
  const me = game.controlled;
  if (game.puck.carrier === me) loosePuck();
  const before = game.skaters.filter(function (s) { return s.team === 0; }).map(function (s) { return s.player; });
  steps(1, { moveX: 0, moveY: 0, burst: false, pass: false, check: false, change: true, shootHeld: false, shootReleased: false });
  const wanted = game.lines[0].wantF && game.lines[0].wantD;
  for (let i = 0; i < 60 * 15 && (game.lines[0].fOn === 0 || game.lines[0].dOn === 0); i++) steps(1, NO_COMMAND);
  const after = game.skaters.filter(function (s) { return s.team === 0; }).map(function (s) { return s.player; });
  const allNew = after.every(function (p) { return before.indexOf(p) < 0; });
  return [wanted && allNew && game.lines[0].fOn === 1 && game.lines[0].dOn === 1,
    'line ' + (game.lines[0].fOn + 1) + ', pair ' + (game.lines[0].dOn + 1) + ' on; all 5 new: ' + allNew];
});

test('at a faceoff a tired unit changes instantly', function () {
  freshMatch(54, { rival: 'CHI' });
  for (const s of game.skaters) if (s.team === 1 && unitOf(s) === 'D') s.entry.energy = 0.3;
  startFaceoff();
  return [game.lines[1].dOn === 1 && game.skaters.every(function (s) { return s.team !== 1 || unitOf(s) !== 'D' || s.entry.energy === 1; }),
    'rival pair ' + (game.lines[1].dOn + 1) + ' on'];
});

test('both teams change lines during a match; AUTO OFF stops only the Sharks', function () {
  const count = function () {
    const n = [0, 0];
    const fn = function (e) { n[e.team] += 1; };
    NHL.events.on('lineChange', fn);
    steps(60 * 150);
    NHL.events.off('lineChange', fn);
    return n;
  };
  freshMatch(55, { rival: 'CHI' });
  const on = count();
  NHL.gameSettings.autoLines = false;
  freshMatch(55, { rival: 'CHI' });
  const off = count();
  NHL.gameSettings.autoLines = true;
  freshMatch(1);
  return [on[0] > 0 && on[1] > 0 && off[0] === 0 && off[1] > 0, 'swaps in 2.5 min: auto ' + on.join('/') + ' (Sharks/rival), Sharks auto off ' + off.join('/')];
});

// ---------------------------------------------------------------------
//  STEP 5: cameras and replays
// ---------------------------------------------------------------------
// A match with the replay recording running (like ui/screens.js does)
function recordedMatch(seed, n) {
  freshMatch(seed, { rival: 'CHI' });
  replay.active = false;
  replay.free = false;
  replay.pending = false;
  for (let i = 0; i < n; i++) {
    rememberPositions();
    updateMatch(STEP_DT, NO_COMMAND);
    recordReplayStep();
  }
}

test('BEHIND PLAYER camera turns the keys: W skates toward the net you attack', function () {
  const keep = [NHL.views, NHL.gameSettings.camera, game.screen];
  NHL.views = { mode: '3d', has3d: true };
  game.screen = 'play';
  NHL.gameSettings.camera = 'behind';
  const w = turnForCamera({ x: 0, y: -1 });   // W
  const d = turnForCamera({ x: 1, y: 0 });    // D
  NHL.gameSettings.camera = 'tv';
  const tv = turnForCamera({ x: 0, y: -1 });
  NHL.gameSettings.camera = 'behind';
  NHL.views.mode = '2d';
  const flat = turnForCamera({ x: 0, y: -1 });   // Classic 2D: keys never turn
  NHL.views = keep[0];
  NHL.gameSettings.camera = keep[1];
  game.screen = keep[2];
  const ok = near(w.x, 1) && near(w.y, 0) && near(d.x, 0) && near(d.y, 1) && near(tv.y, -1) && near(flat.y, -1);
  return [ok, 'W -> (' + w.x + ', ' + w.y + '), D -> (' + d.x + ', ' + d.y + '), TV W -> (' + tv.x + ', ' + tv.y + ')'];
});

test('instant replay: play, pause, step one frame, rewind and slow motion move the replay clock right', function () {
  recordedMatch(31, 600);
  const live = snapshot();
  if (!startFreeReplay()) return [false, 'could not start'];
  const len = (replay.to - replay.from) / CONFIG.SIM_RATE;
  const okLen = near(len, (replay.cap - 2) / CONFIG.SIM_RATE, 1e-6);
  advanceFreeReplay(1.0);                       // 1 s at normal speed
  const a = replay.t;
  replay.speedIndex = 2;                        // 1/4 speed
  advanceFreeReplay(1.0);
  const b = replay.t;
  stepFreeReplay(1);                            // one step forward, paused
  const c = replay.t;
  const paused = !replay.playing;
  advanceFreeReplay(1.0);                       // paused: no change
  const d = replay.t;
  replay.backwards = true;                      // rewind at 1/4
  replay.playing = true;
  advanceFreeReplay(2.0);
  const e = replay.t;
  replay.speedIndex = 0;
  advanceFreeReplay(10);                        // rewinds to the start and stops there
  const f = replay.t;
  const stopped = !replay.playing;
  endFreeReplay();
  const ok = okLen && near(a, 1) && near(b, 1.25) && near(c, 76 / 60, 1e-9) && paused && near(d, c) &&
    near(e, c - 0.5, 1e-9) && f === 0 && stopped && snapshot() === live && game.paused === true;
  return [ok, 'length ' + len.toFixed(2) + ' s; t: ' + [a, b, c, d, e, f].map(function (v) { return v.toFixed(3); }).join(' / ')];
});

test('instant replay never changes the match (drawn frames, rewinds and steps, then the same match goes on)', function () {
  // Match A: 600 steps, an instant replay with lots of scrubbing, then 900 more steps
  recordedMatch(32, 600);
  const keepOverlay = window.drawFreeReplayOverlay;
  window.drawFreeReplayOverlay = function () {};   // no canvas on this test page
  let drawn = 0;
  startFreeReplay();
  const scene = function () { drawn += 1; };
  for (let i = 0; i < 90; i++) drawReplayFrame(1 / 60, scene);
  replay.backwards = true;
  replay.playing = true;
  for (let i = 0; i < 40; i++) drawReplayFrame(1 / 60, scene);
  for (let i = 0; i < 10; i++) { stepFreeReplay(i % 2 ? 1 : -1); drawReplayFrame(1 / 60, scene); }
  endFreeReplay();
  window.drawFreeReplayOverlay = keepOverlay;
  game.paused = false;
  for (let i = 0; i < 900; i++) { rememberPositions(); updateMatch(STEP_DT, NO_COMMAND); recordReplayStep(); }
  const a = snapshot();
  // Match B: the same seed with no replay
  recordedMatch(32, 1500);
  const b = snapshot();
  return [a === b && drawn === 140, drawn + ' replay pictures drawn; match after the replay ' + (a === b ? 'identical' : 'DIFFERENT')];
});

// Record a still situation (every body standing in place) for a goal replay
function stillRecording(setup) {
  recordedMatch(33, 10);
  setup();
  for (let i = 0; i < 200; i++) recordReplayStep();
  game.lastGoalTeam = 0;
  replay.goalStep = replay.count - 30;
  return pickReplayAngle(replay.count - 190, replay.count - 1);
}
function clearIce(puckX, puckY) {
  // everybody far away in the other end, except the goalie of the net scored on
  game.skaters.forEach(function (s, i) { place(s, -22 + (i % 4) * 2, -9 + Math.floor(i / 4) * 6); s.downTimer = 0; });
  place(game.goalies[0], GOALS[0].lineX + 0.6, 0);
  place(game.goalies[1], GOALS[1].lineX - 0.6, 0);
  place(game.puck, puckX, puckY);
  game.puck.z = 0;
  game.puck.carrier = null;
}

test('goal replay: the usual angle (by the glass) when nothing blocks it', function () {
  const pick = stillRecording(function () { clearIce(22, 0); });
  const s = replay.angleScores;
  return [pick === 'glass', 'picked ' + pick + '; scores ' + Object.keys(s).map(function (k) { return k + ' ' + s[k].toFixed(2); }).join(', ')];
});

test('goal replay: players blocking the glass camera -> another angle is picked', function () {
  const pick = stillRecording(function () {
    clearIce(22, 0);
    // a wall of players between the near-side glass camera and the puck
    const wall = [[19.5, 2.2], [18.3, 3.3], [17.1, 4.4], [15.9, 5.5], [20.7, 1.1]];
    wall.forEach(function (p, i) { place(game.skaters[i], p[0], p[1]); });
  });
  const s = replay.angleScores;
  return [pick !== 'glass' && s.glass > s[pick], 'picked ' + pick + '; scores ' + Object.keys(s).map(function (k) { return k + ' ' + s[k].toFixed(2); }).join(', ')];
});

// ---------------------------------------------------------------------
//  DEEPER GAMEPLAY: aiming, goalies, moves, passes, strategy
// ---------------------------------------------------------------------
function CMD(o) { return Object.assign({}, NO_COMMAND, o || {}); }
// Steps with the others parked where they are (their thinking stopped)
function parkedSteps(n, cmd, stop) {
  for (let i = 0; i < n; i++) {
    for (const s of game.skaters) {
      if (s === game.controlled || s.free) continue;
      s.thinkTimer = 1e9; s.vx = 0; s.vy = 0; s.aiTargetX = s.x; s.aiTargetY = s.y;
    }
    steps(1, cmd);
    if (stop && stop()) return i + 1;
  }
  return n;
}
function player(team, role) {
  return game.skaters.find(function (s) { return s.team === team && s.role === role; });
}
function catchEvents(names, run) {
  const seen = [];
  const fns = names.map(function (name) { const f = function (e) { seen.push([name, e]); }; NHL.events.on(name, f); return [name, f]; });
  run();
  fns.forEach(function (p) { NHL.events.off(p[0], p[1]); });
  return seen;
}
// The rival centre with the puck at (x, y), you at (mx, my) facing him
function duel(seed, x, y, mx, my) {
  const me = soloSetup(seed, mx, my);
  const him = player(1, 'C');
  place(him, x, y);
  him.facing = Math.atan2(my - y, mx - x);
  him.lookX = Math.cos(him.facing); him.lookY = Math.sin(him.facing);
  me.facing = Math.atan2(y - my, x - mx);
  loosePuck();
  place(game.puck, stickPoint(him).x, stickPoint(him).y);
  givePuckTo(him);
  game.puck.pickupTime = -9;
  setControlled(me);
  game.switchLockUntil = 1e9;
  return { me: me, him: him };
}

test('aiming: UP picks the top corner, DOWN the bottom one, no key a safer spot', function () {
  const me = soloSetup(40, 17, 0);
  const up = aimSpot(me, -1);
  const down = aimSpot(me, 1);
  const none = aimSpot(me, 0);
  return [up < -0.6 && down > 0.6 && Math.abs(none) < Math.abs(up) && up > GOALS[1].top && down < GOALS[1].bottom,
    'up ' + up.toFixed(2) + ', down ' + down.toFixed(2) + ', none ' + none.toFixed(2) + ' (posts at 0.915)'];
});

test('a shot is less sure under pressure, on the move, tired and off balance', function () {
  const me = soloSetup(41, 17, 0);
  const calm = shotSpread(me);
  me.vy = 9; const moving = shotSpread(me); me.vy = 0;
  me.offBalance = 1; const off = shotSpread(me); me.offBalance = 0;
  const keep = me.entry.energy;
  me.entry.energy = 0; const tired = shotSpread(me); me.entry.energy = keep;
  const o = player(1, 'C'); place(o, 17, 1.4); const pressed = shotSpread(me);
  return [moving > calm * 1.3 && off > calm * 1.3 && tired > calm * 1.2 && pressed > calm * 1.3,
    [calm, moving, off, tired, pressed].map(function (v) { return v.toFixed(3); }).join(' / ') + ' (calm / moving / off balance / tired / pressed)'];
});

test('no spot scores every time: 300 full shots from 5 places against a MEDIUM goalie', function () {
  const spots = [[22, 0], [20, 0], [19, 4], [18, 0], [15, 0]];
  const got = spots.map(function (p, k) {
    let goals = 0;
    for (let i = 0; i < 60; i++) {
      const me = soloSetup(1000 + k * 100 + i, p[0], p[1]);
      me.facing = netAngleFor(me);
      parkedSteps(50, CMD({ shootHeld: true, moveY: i % 2 ? 0.4 : -0.4 }));
      const ev = catchEvents(['goal'], function () { steps(1, CMD({ shootReleased: true, moveY: i % 2 ? 1 : -1 })); parkedSteps(70, NO_COMMAND, function () { return game.phase !== 'live'; }); });
      if (ev.length) goals++;
    }
    return Math.round(goals / 60 * 100);
  });
  return [got.every(function (g) { return g <= 80; }) && got[3] > 0 && got[4] < got[1], 'goals % at 5, 7, 8 (wide), 9 and 12 m out: ' + got.join(', ')];
});

test('the goalie comes out to cut the angle, and goes back in when the puck is close', function () {
  soloSetup(42, 14, 0);
  parkedSteps(90, NO_COMMAND);
  const far = GOALS[1].lineX - game.goalies[1].x;
  soloSetup(42, 23.5, 3);
  parkedSteps(90, NO_COMMAND);
  const close = GOALS[1].lineX - game.goalies[1].x;
  return [far > close + 0.15, 'out ' + far.toFixed(2) + ' m for a puck 12 m away, ' + close.toFixed(2) + ' m when it is close'];
});

test('a screened goalie reacts later', function () {
  function react(screen) {
    let sum = 0;
    for (let i = 0; i < 20; i++) {
      const me = soloSetup(60 + i, 12, 0);
      if (screen) { place(player(0, 'LW'), 23, 0); place(player(1, 'LD'), 20, 0.1); }
      goalieSeesShot(game.goalies[1], me, false);
      sum += game.goalies[1].lookTimer;
    }
    return sum / 20;
  }
  const clear = react(false);
  const screened = react(true);
  return [screened > clear + 0.08, 'reaction ' + clear.toFixed(3) + ' s, through a screen ' + screened.toFixed(3) + ' s'];
});

test('the goalie falls on a loose puck in his crease', function () {
  soloSetup(43, 0, 0);
  loosePuck();
  const g = game.goalies[1];
  place(game.puck, g.x - 0.75, 0.2);
  const ev = catchEvents(['goalieCover'], function () { parkedSteps(60, NO_COMMAND); });
  return [ev.length === 1, ev.length ? 'covered' : 'not covered'];
});

test('a puck carried within reach of the goalie: he pokes it away about half the time, never when he is down', function () {
  let poked = 0;
  let down = 0;
  for (let i = 0; i < 80; i++) {
    soloSetup(400 + i, 23.4, 1.2);
    const goalie = game.goalies[1];
    goalie.down = i % 2;                       // every other time he fell for a fake
    place(game.puck, goalie.x - 1.1, 0.4);
    goaliePokes(goalie, STEP_DT);
    if (!game.puck.carrier) { if (i % 2) down++; else poked++; }
  }
  return [poked >= 10 && poked <= 30 && down === 0, 'poked ' + poked + ' of 40 standing, ' + down + ' of 40 down'];
});

test('team-mates give way: two Sharks within 2.5 m of each other in under 27% of the moments (4 matches)', function () {
  let close = 0;
  let seen = 0;
  for (let m = 0; m < 4; m++) {
    freshMatch(60 + m, { difficulty: 'medium' });
    game.autoPlay = true;
    startFaceoff();
    for (let i = 0; i < 60 * 150; i++) {
      updateMatch(STEP_DT);
      if (i % 12 || game.phase !== 'live') continue;
      const mates = game.skaters.filter(function (s) { return s.team === 0; });
      seen++;
      if (mates.some(function (a, k) { return mates.some(function (b, j) { return j > k && distance(a, b) < 2.5; }); })) close++;
    }
  }
  freshMatch(1);
  return [close / seen < 0.27, Math.round(100 * close / seen) + '% of ' + seen + ' moments'];
});

test('X works during a faceoff (fresh players take the spots at once) and in the break (done at the next faceoff)', function () {
  freshMatch(5);
  startFaceoff();
  const first = game.lines[0].fOn;
  updateMatch(STEP_DT, CMD({ change: true }));
  const atFaceoff = game.phase === 'faceoff' && game.lines[0].fOn === 1 - first && game.lines[0].dOn === 1 && !game.lines[0].wantF;
  const rival = game.lines[1].fOn === 0;
  game.phase = 'break';
  game.phaseTimer = 5;
  updateMatch(STEP_DT, CMD({ change: true }));
  const remembered = game.lines[0].wantF && game.lines[0].wantD;
  startFaceoff();
  const done = game.lines[0].fOn === first && !game.lines[0].wantF;
  return [atFaceoff && rival && remembered && done, 'faceoff ' + atFaceoff + ', rival untouched ' + rival + ', break remembered ' + remembered + ', done ' + done];
});

test('Q pokes the puck off his stick, but rarely when he shields it', function () {
  let open = 0;
  let shielded = 0;
  for (let i = 0; i < 80; i++) {
    let d = duel(100 + i, 1.9, 0, 0, 0);
    if (tryPoke(d.me)) open++;
    d = duel(100 + i, 1.4, 0, 0, 0);
    d.him.shield = 1;
    d.him.facing = 0.2;
    place(game.puck, stickPoint(d.him).x + 0.5, stickPoint(d.him).y * 0.3);   // his body is in between
    if (tryPoke(d.me)) shielded++;
  }
  return [open > 30 && open < 65 && shielded < 18, 'worked ' + open + ' of 80, against a shield ' + shielded + ' of 80'];
});

test('a missed poke costs balance and has a cooldown (your stick stays out for a moment first)', function () {
  const d = duel(44, 8, 0, 0, 0);   // much too far away
  const ev = catchEvents(['pokeMiss'], function () { steps(1, CMD({ poke: true })); parkedSteps(Math.ceil(MOVES.POKE_OUT * 60) + 1, NO_COMMAND); });
  const slow = d.me.offBalance;
  parkedSteps(50, NO_COMMAND);   // about a second after the press: still waiting
  const again = tryPoke(d.me) || d.me.pokeOut > 0;
  return [ev.length === 1 && ev[0][1].why === 'reach' && slow > 0.2 && !again && game.puck.carrier === d.him, 'off balance ' + slow.toFixed(2) + ' s'];
});

test('the poke is fair for human hands: a bit early still counts, but he sees a stick that waits for him; and you turn to the puck', function () {
  // He skates at you; you press this long before the puck is in reach
  const tryIt = function (early, facing) {
    let got = 0;
    for (let i = 0; i < 60; i++) {
      const gap = MOVES.POKE_STRETCH + 0.05 + 6 * early;
      const d = duel(700 + i, gap, 0, 0, 0);
      place(game.puck, stickPoint(d.him).x, 0);
      const shift = distance(d.him, game.puck);
      place(d.him, gap + shift, 0);
      d.him.facing = Math.PI;
      place(game.puck, stickPoint(d.him).x, 0);
      d.me.facing = facing;
      const ev = catchEvents(['steal'], function () {
        for (let k = 0; k < 25; k++) {
          d.him.vx = -6; d.him.vy = 0;
          d.him.thinkTimer = 1e9; d.him.aiTargetX = -20; d.him.aiTargetY = 0;
          d.him.free = true;
          parkedSteps(1, CMD({ poke: k === 0 }));
        }
      });
      if (ev.length && ev[0][1].poke) got++;
    }
    return got;
  };
  const r = { now: tryIt(0.02, 0), early: tryIt(0.1, 0), tooEarly: tryIt(0.27, 0), turned: tryIt(0.1, 2.6) };
  return [r.now >= 22 && r.early >= 14 && r.tooEarly <= 12 && r.tooEarly < r.now / 2 && r.turned >= 8, 'of 60: right on time ' + r.now + ', 0.1 s early ' + r.early + ', much too early ' + r.tooEarly + ', facing away ' + r.turned];
});

test('holding Q also guards the puck from someone who comes from the FRONT, but not from two sides', function () {
  let plain = 0;
  let held = 0;
  for (let i = 0; i < 80; i++) {
    for (const hold of [false, true]) {
      const me = soloSetup(800 + i, 0, 0);
      const him = player(1, 'C');
      place(him, 2.6, 0.2); him.facing = Math.PI;
      parkedSteps(20, CMD({ protect: hold }));
      place(him, me.x + 1.9, me.y + 0.2); him.facing = Math.PI;
      if (tryPoke(him)) { if (hold) held++; else plain++; }
    }
  }
  const me = soloSetup(801, 0, 0);
  place(player(1, 'C'), 1.9, 0.2);
  parkedSteps(20, CMD({ protect: true }));
  const side = Math.sign(game.puck.y - me.y);
  const second = { x: me.x + 0.4, y: me.y + side * 2 };
  return [plain > 30 && held < plain / 2 && onFarHip(me, player(1, 'C')) && !onFarHip(me, second), 'poked off the puck ' + plain + ' of 80, with Q held ' + held];
});

test('holding Q with the puck puts it on the side away from the opponent, and you are slower', function () {
  const me = soloSetup(45, 0, 0);
  place(player(1, 'C'), 0.5, 1.7);   // he comes from the right (down the screen)
  const fast = maxSpeedOf(me);
  parkedSteps(20, CMD({ protect: true }));
  const side = game.puck.y - me.y;
  const slow = maxSpeedOf(me);
  return [side < -0.3 && slow < fast * 0.8 && isShielded(me, player(1, 'C')) && game.puck.carrier === me, 'puck ' + side.toFixed(2) + ' m to the far side, top speed ' + fast.toFixed(1) + ' -> ' + slow.toFixed(1)];
});

test('Q while charging is a fake: you keep the puck and the goalie can bite', function () {
  let kept = 0;
  let bites = 0;
  for (let i = 0; i < 30; i++) {
    const me = soloSetup(200 + i, 18, 0);
    me.facing = netAngleFor(me);
    parkedSteps(25, CMD({ shootHeld: true }));
    const ev = catchEvents(['fakeShot', 'shot'], function () { steps(1, CMD({ shootHeld: true, poke: true })); });
    if (ev.length === 1 && ev[0][0] === 'fakeShot' && game.puck.carrier === me) kept++;
    if (ev[0] && ev[0][1].goalieBit) { bites++; if (!game.goalies[1].down) kept = -99; }
  }
  return [kept === 30 && bites > 10 && bites < 28, 'kept the puck ' + kept + ' of 30, the goalie bit ' + bites + ' times'];
});

test('a goalie who bites is stuck for a moment, and a short shot goes over him (a tap stays low)', function () {
  let moved = 0;
  let free = 0;
  let bit = 0;
  const heights = [];
  for (let i = 0; i < 40 && bit < 12; i++) {
    const me = soloSetup(900 + i, 18, 0);
    me.facing = netAngleFor(me);
    parkedSteps(25, CMD({ shootHeld: true }));
    const g = game.goalies[1];
    steps(1, CMD({ shootHeld: true, poke: true }));
    if (!g.down) continue;
    bit++;
    let y = g.y;
    g.targetY = 1; g.lookTimer = 9;
    parkedSteps(12, NO_COMMAND);
    moved = Math.max(moved, Math.abs(g.y - y));
    parkedSteps(15, CMD({ shootHeld: true, moveY: -1 }));
    const ev = catchEvents(['shot'], function () { parkedSteps(1, CMD({ shootReleased: true, moveY: -1 })); });
    if (ev.length) heights.push(ev[0][1].height);
    const h = game.goalies[0];
    y = h.y; h.targetY = 1; h.lookTimer = 9;
    for (let k = 0; k < 12; k++) updateGoalie(h, STEP_DT);
    free = Math.max(free, Math.abs(h.y - y));
  }
  const low = heights.length ? Math.min.apply(null, heights) : 0;
  return [bit >= 10 && moved < free * 0.4 && heights.length === bit && low > 0.7 && !goalieIsDown({ team: 0 }, 0.05), 'he moved ' + moved.toFixed(2) + ' m in 0.2 s (normally ' + free.toFixed(2) + '), lowest of ' + heights.length + ' short shots ' + low.toFixed(2) + ' m'];
});

test('SPACE without the puck: down on one knee, and the shot is blocked', function () {
  let kneel = 0;
  let stand = 0;
  const keep = CONFIG.DEFLECT_OPPONENT;
  CONFIG.DEFLECT_OPPONENT = 0;   // only the body, not a lucky stick
  for (let i = 0; i < 12; i++) {
    for (const block of [true, false]) {
      const d = duel(300 + i, -14, 0, -18, 0.75);
      parkedSteps(12, CMD({ shootHeld: block }));
      const ev = catchEvents(['shotBlock'], function () { shoot(d.him, 0.7, Math.PI, 0.1); parkedSteps(30, CMD({ shootHeld: block })); });
      if (ev.length) { if (block) kneel++; else stand++; }
    }
  }
  CONFIG.DEFLECT_OPPONENT = keep;
  return [kneel >= 11 && stand < 3, 'kneeling blocked ' + kneel + ' of 12 shots just beside him, standing ' + stand];
});

test('SPACE held early: he stays in the shooting lane by himself, and goes down when they wind up', function () {
  const off = function () { const p = game.puck; return distanceToSegment(game.controlled, p, { x: GOALS[0].lineX, y: RINK.cy }); };
  const run = function (hold) {
    const d = duel(950, -14, 1, -18, 3.5);       // you stand about 1 m beside the lane
    d.me.facing = 0;
    const before = off();
    let worst = 0;
    let kneltEarly = false;
    for (let i = 0; i < 70; i++) {
      d.him.y += 0.03; d.him.py = d.him.y;        // he skates across the ice
      place(game.puck, stickPoint(d.him).x, stickPoint(d.him).y);
      parkedSteps(1, CMD({ shootHeld: hold }));
      if (d.me.blocking) kneltEarly = true;
      if (i > 40) worst = Math.max(worst, off());
    }
    d.him.charging = true;
    parkedSteps(1, CMD({ shootHeld: hold }));
    return { before: before, worst: worst, early: kneltEarly, knee: d.me.blocking };
  };
  const a = run(true);
  const b = run(false);
  return [a.worst < 0.5 && !a.early && a.knee && b.worst > 0.7 && !b.knee, 'never more than ' + a.worst.toFixed(2) + ' m beside the lane (without SPACE ' + b.worst.toFixed(2) + ' m), on his knee: ' + a.knee];
});

test('one-timer: SPACE held while the pass comes shoots it the moment it arrives', function () {
  const me = soloSetup(46, 18, -6);
  const rw = player(0, 'RW');
  place(rw, 19, 4); rw.facing = -1.6;
  passPuck(me, rw);
  let shotAt = -1;
  let pickAt = -1;
  const ev = catchEvents(['shot', 'pickup'], function () { parkedSteps(60, CMD({ shootHeld: true, moveY: 0 }), function () { return game.puck.shotTimer > 0; }); });
  ev.forEach(function (e, i) { if (e[0] === 'pickup' && pickAt < 0) pickAt = i; if (e[0] === 'shot') shotAt = i; });
  const s = ev[shotAt];
  return [!!s && s[1].oneTimer && s[1].skater === rw && pickAt >= 0, s ? 'shot by ' + s[1].skater.role + ' at power ' + s[1].power.toFixed(2) : 'no shot'];
});

test('one-timer timing is fair: a moment late still counts, really late is a normal shot, and the corner key does not spoil the pass', function () {
  // press = SPACE goes down this long after the puck arrived (negative: before)
  const tryIt = function (press, push) {
    const me = soloSetup(46, 18, -6);
    const rw = player(0, 'RW');
    place(rw, 19, 4); rw.facing = -1.6;
    passPuck(me, rw);
    let flight = 0;
    let shot = null;
    let got = null;
    const ev = catchEvents(['shot', 'pickup'], function () {
      parkedSteps(75, CMD({ moveY: push }), function () {
        flight += 1 / 60;
        if (got === null && game.puck.carrier === rw) got = flight;
        return got !== null || (press < 0 && flight >= 0.4 + press);
      });
      parkedSteps(press > 0 ? Math.round(press * 60) : 0, CMD({}));
      parkedSteps(60, CMD({ shootHeld: true, moveY: push }), function () { return game.puck.shotTimer > 0; });
    });
    ev.forEach(function (e) { if (e[0] === 'shot' && !shot) shot = e[1]; });
    return shot ? (shot.oneTimer ? 'one-timer' : 'shot') + (shot.skater === rw ? '' : ' by the wrong man') : rw.charging ? 'winding up' : 'nothing';
  };
  const got = [tryIt(-0.3, 0), tryIt(0.05, 0), tryIt(0.3, 0), tryIt(-0.3, 1), tryIt(-0.3, -1)];
  return [got.join() === 'one-timer,one-timer,winding up,one-timer,one-timer', got.join(' / ')];
});

test('E without the puck switches to a well placed team-mate, and it sticks for a moment', function () {
  const d = duel(47, -8, 0, 3, 0);   // you are beaten (behind him)
  game.switchLockUntil = 0;
  const back = player(0, 'LD');
  place(back, -13, 0.5);
  steps(1, CMD({ switchTo: true }));
  const first = game.controlled;
  parkedSteps(30, NO_COMMAND);
  return [first === back && game.controlled === back && d.me !== back, 'now ' + first.role];
});

test('E also works while a RIVAL pass is on its way, and right after an automatic switch it keeps that man', function () {
  // 1. Their pass is flying
  let d = duel(49, -8, 0, 3, 0);
  place(player(0, 'LD'), -13, 0.5);
  const to = player(1, 'LW');
  place(to, -4, 6);
  passPuck(d.him, to);
  steps(3, NO_COMMAND);
  const flying = !game.puck.carrier && game.time < game.passLockUntil;
  let was = game.controlled;
  steps(1, CMD({ switchTo: true }));
  const works = flying && game.controlled !== was;
  // 2. The game switched a moment before your finger came down
  d = duel(50, -8, 0, -6, 0);
  game.switchLockUntil = 0;
  game.lastSwitchTime = -9;
  const front = player(0, 'RD');
  place(front, -12, 0);
  updateControlSwitch();
  const auto = game.controlled === front;
  parkedSteps(12, NO_COMMAND);
  steps(1, CMD({ switchTo: true }));
  const kept = game.controlled === front;
  parkedSteps(6, NO_COMMAND);
  steps(1, CMD({ switchTo: true }));
  const next = game.controlled !== front;
  return [works && auto && kept && next, 'during their pass: ' + works + ', keeps the new man: ' + kept + ', a second press goes on: ' + next];
});

test('a burst with the puck: defenders close to you react a moment late, others do not', function () {
  const me = soloSetup(51, 0, 0);
  const close = player(1, 'LD');
  const far = player(1, 'RD');
  place(close, 3.5, 1);
  place(far, 12, -3);
  close.thinkTimer = far.thinkTimer = 0.1;
  tryBurst(me);
  const withPuck = close.thinkTimer;
  const other = far.thinkTimer;
  loosePuck();
  me.burstCooldown = 0;
  close.thinkTimer = 0.1;
  tryBurst(me);
  return [near(withPuck, 0.1 + MOVES.BURST_SURPRISE) && other === 0.1 && close.thinkTimer === 0.1, 'close: ' + withPuck.toFixed(2) + ' s, far: ' + other.toFixed(2) + ' s, without the puck: ' + close.thinkTimer.toFixed(2) + ' s'];
});

test('the automatic switch prefers a defender in front of the carrier over a beaten one', function () {
  const d = duel(48, -8, 0, -6, 0);   // 2 m behind him
  game.switchLockUntil = 0;
  game.lastSwitchTime = -9;
  const front = player(0, 'RD');
  place(front, -12, 0);               // 4 m in front of him
  updateControlSwitch();
  return [game.controlled === front && d.me !== front, 'you control ' + game.controlled.role];
});

test('a fast pass is only cut off by a stick or skates in its way', function () {
  function pickedOff(side) {
    const me = soloSetup(49, 0, 0);
    const him = player(1, 'C');
    place(him, 3, side); him.facing = Math.PI / 2 * (side > 0 ? 1 : -1);   // faces away from the lane
    const rw = player(0, 'RW'); place(rw, 12, 0);
    passPuck(me, rw); game.puck.vz = 0;   // (flat, not a saucer)
    let who = null;
    parkedSteps(60, NO_COMMAND, function () { who = game.puck.carrier; return !!who; });
    return who === him;
  }
  return [pickedOff(0.1) && !pickedOff(0.75), 'in the lane: cut off; 0.75 m beside it, facing away: not'];
});

test('STRATEGY: ATTACK sends two chasers and leaves a forward up the ice; DEFEND falls back', function () {
  function shape(name) {
    NHL.gameSettings.strategy = name;
    let deepest = 0;
    let chasers = 0;
    let n = 0;
    for (let m = 0; m < 6; m++) {
      freshMatch(500 + m);
      for (let i = 0; i < 60 * 60; i++) {
        steps(1, NO_COMMAND);
        const c = game.puck.carrier;
        if (game.phase !== 'live' || !c || c.team !== 1) continue;
        if (c.x > 7) { n++; if (game.plans[0].helper) chasers++; for (const s of game.skaters) if (s.team === 0) deepest += s.x / 5; }
      }
    }
    NHL.gameSettings.strategy = 'balanced';
    return { x: deepest / n, two: chasers / n };
  }
  const a = shape('attack');
  const d = shape('defend');
  return [a.x > d.x + 3 && a.two > 0.6 && d.two < a.two - 0.3,
    'rival has it in his end: the Sharks stand at x ' + a.x.toFixed(1) + ' (ATTACK) or ' + d.x.toFixed(1) + ' (DEFEND); second chaser ' + Math.round(a.two * 100) + '% / ' + Math.round(d.two * 100) + '%'];
});

test('STRATEGY: ATTACK sends two after a loose puck in their half, a second man to the net, and tires faster', function () {
  function look(name) {
    freshMatch(60);
    NHL.gameSettings.strategy = name;
    // a loose puck at their blue line, two Sharks near it
    game.puck.carrier = null; game.puck.lastTeam = 1; game.passTarget = null;
    place(game.puck, 10, 0);
    const helped = (function () { for (let i = 0; i < 3; i++) updateTactics(STEP_DT); return !!game.plans[0].helper; })();
    // our left winger has it in their corner: who is close to the net?
    const lw = game.skaters.find(function (s) { return s.team === 0 && s.role === 'LW'; });
    place(lw, 17, -9); place(game.puck, 17.6, -9); game.puck.carrier = lw;
    updateTactics(STEP_DT);
    const near = game.skaters.filter(function (s) {
      if (s.team !== 0 || s === lw || !roleOf(s).forward) return false;
      const spot = attackSpot(s, lw);
      return Math.hypot(GOALS[1].lineX - spot.x, spot.y) < 5;
    }).length;
    // legs: everyone at the same speed for one second
    const c = game.skaters.find(function (s) { return s.team === 0 && s.role === 'C'; });
    c.entry.energy = 1; c.vx = 8; c.vy = 0;
    for (let i = 0; i < 60; i++) { c.vx = 8; updateLines(STEP_DT); }
    const used = 1 - c.entry.energy;
    NHL.gameSettings.strategy = 'balanced';
    return { helped: helped, near: near, used: used };
  }
  const a = look('attack');
  const b = look('balanced');
  freshMatch(1);
  return [a.helped && !b.helped && a.near === 2 && b.near === 1 && a.used > b.used * 1.5,
    'second man on a loose puck ' + a.helped + ' / ' + b.helped + ', forwards at the net ' + a.near + ' / ' + b.near + ', legs ' + (a.used / b.used).toFixed(2) + ' times'];
});

test('the rival coach reacts late in the match: behind = ATTACK, ahead = DEFEND', function () {
  freshMatch(50);
  const early = strategyNameOf(1);
  game.period = 3; game.clock = 30;
  game.score = [2, 1]; const behind = strategyNameOf(1);
  game.score = [1, 2]; const ahead = strategyNameOf(1);
  game.score = [2, 2]; const tied = strategyNameOf(1);
  return [early === 'balanced' && behind === 'attack' && ahead === 'defend' && tied === 'balanced', [early, behind, ahead, tied].join(' / ')];
});

test('computer skaters look where they go or at the puck: far less swinging left and right', function () {
  // A swing = the body turns more than 30 degrees one way and back within 0.6 s
  function swings(look) {
    const keep = CONFIG.AI_LOOK;
    CONFIG.AI_LOOK = look;
    let n = 0;
    let minutes = 0;
    for (let m = 0; m < 4; m++) {
      freshMatch(700 + m);
      const past = game.skaters.map(function () { return []; });
      const wait = game.skaters.map(function () { return 0; });
      for (let i = 0; i < 60 * 60; i++) {
        steps(1, NO_COMMAND);
        game.skaters.forEach(function (s, k) {
          if (game.phase !== 'live' || s.downTimer > 0) { past[k].length = 0; return; }
          minutes += 1 / 3600;
          past[k].push(s.facing);
          if (past[k].length > 37) past[k].shift();
          if (past[k].length < 37 || wait[k]-- > 0) return;
          let turned = 0, high = 0, low = 0;
          for (let j = 1; j < 37; j++) {
            turned += wrapAngle(past[k][j] - past[k][j - 1]);
            high = Math.max(high, turned);
            low = Math.min(low, turned);
            if ((high > 0.52 && turned < high - 0.52) || (low < -0.52 && turned > low + 0.52)) { n++; wait[k] = 30; break; }
          }
        });
      }
    }
    CONFIG.AI_LOOK = keep;
    return n / minutes;
  }
  const before = swings(false);
  const now = swings(true);
  return [now < before * 0.6, 'swings per skater per minute: ' + before.toFixed(0) + ' -> ' + now.toFixed(0)];
});

test('the puck has its orange arrowhead in all three cameras, but not while you carry it', function () {
  // (this page has no 3D: stand-ins for the camera and the drawing)
  const keep = { marker: drawMarker, camera: NHL.gameSettings.camera };
  window.PLAYER3D = { HEAD_TOP: 1.9 };
  window.blendedSim = function (b) { return { x: b.x, y: b.y }; };
  window.projectToScreen = function (x, y) { return { x: 640 + x * 10, y: 360 + y * 10, behind: false }; };
  let colors = [];
  drawMarker = function (x, y, size, color) { colors.push(color); };
  const seen = [];
  for (const mode of ['tv', 'behind', 'overhead']) {
    NHL.gameSettings.camera = mode;
    const d = duel(5, 5, 2, 0, 0);
    game.phase = 'live';
    colors = []; drawPointers3d(1);
    const his = colors.indexOf(POINTERS.PUCK_COLOR) >= 0;
    loosePuck(); givePuckTo(d.me);
    colors = []; drawPointers3d(1);
    seen.push(his && colors.indexOf(POINTERS.PUCK_COLOR) < 0);
  }
  drawMarker = keep.marker;
  NHL.gameSettings.camera = keep.camera;
  delete window.projectToScreen;
  delete window.PLAYER3D;
  delete window.blendedSim;
  freshMatch(1);
  return [seen.every(Boolean), 'tv, behind, overhead: ' + seen.join(', ')];
});

test('while a rival pass is on its way, you keep your skater (unless he is far from the play)', function () {
  const jumps = { flying: 0, passes: 0 };
  for (let m = 0; m < 4; m++) {
    freshMatch(820 + m, { human: true });
    let was = null;
    for (let i = 0; i < 60 * 60; i++) {
      const me = game.controlled;
      const theirs = !game.puck.carrier && game.passTarget && game.passTarget.team === 1 && game.time + STEP_DT < game.passLockUntil;
      const free = me.downTimer <= 0 && !me.changing;
      if (theirs && game.passTarget !== was) jumps.passes++;
      was = theirs ? game.passTarget : null;
      steps(1, NO_COMMAND);
      if (theirs && free && !me.changing && me.downTimer <= 0 && !game.puck.carrier && game.phase === 'live' && game.controlled !== me &&
          game.passTarget && game.passTarget.team === 1 && distance(me, game.passTarget) < CONFIG.SWITCH_FAR - CONFIG.SWITCH_BEATEN) jumps.flying++;   // (a beaten man counts as farther away)
    }
  }
  freshMatch(1);
  return [jumps.passes > 20 && jumps.flying === 0, jumps.passes + ' rival passes, control jumped during ' + jumps.flying];
});

test('a lost faceoff is no free breakaway, even when you keep holding the attack key', function () {
  let faceoffs = 0;
  let free = 0;
  for (let m = 0; m < 60; m++) {
    freshMatch(1200 + m, { human: true, difficulty: 'medium' });
    faceoffs++;
    let shot = false;
    for (let i = 0; i < 360 && !shot; i++) {
      steps(1, CMD({ moveX: 1 }));   // like a person who wants to attack
      const p = game.puck;
      // a rival shot from close, with no Shark on the way to the net?
      if (p.shotTimer > 0 && p.lastTeam === 1 && p.x < -11) {
        const net = { x: GOALS[0].lineX, y: 0 };
        const far = distance(p, net);
        shot = true;
        if (!game.skaters.some(function (s) { return s.team === 0 && s.downTimer <= 0 && distance(s, net) < far && distanceToSegment(s, p, net) < 2.5; })) free++;
      }
    }
  }
  freshMatch(1);
  return [free <= faceoffs * 0.25, 'free shots after ' + free + ' of ' + faceoffs + ' faceoffs'];
});

test('control jumps by itself: the key you still hold does not drag the new man away, a new key works at once', function () {
  function run(second) {
    const me = soloSetup(1300, 10, 0);
    const him = player(1, 'C');
    const ld = player(0, 'LD');
    place(him, -2, 0); loosePuck(); place(game.puck, -2.5, 0); givePuckTo(him);
    place(ld, -10, 1); ld.vx = ld.vy = 0;
    setControlled(me);
    game.switchLockUntil = 0; game.lastSwitchTime = -9;
    let x = null;
    for (let i = 0; i < 60; i++) {
      him.thinkTimer = 1e9; him.vx = 0; him.vy = 0;
      steps(1, CMD(x === null || i < 20 ? { moveX: 1 } : second));
      if (x === null && game.controlled === ld) x = ld.x;
    }
    return { jumped: x !== null, y: ld.y, x: ld.x, puck: him.x };
  }
  const held = run({ moveX: 1 });
  const fresh = run({ moveY: 1 });
  freshMatch(1);
  return [held.jumped && held.x < held.puck && fresh.y > held.y + 2,
    'key held: he stays goal side (x ' + held.x.toFixed(1) + ', carrier ' + held.puck.toFixed(1) + '); new key down: y ' + fresh.y.toFixed(1) + ' instead of ' + held.y.toFixed(1)];
});

test('you take a defenceman up the ice: a team-mate drops back to cover', function () {
  freshMatch(1400, { human: true });
  const him = player(1, 'C');
  loosePuck(); place(him, 2, 0); place(game.puck, 1.5, 0); givePuckTo(him);
  const ld = player(0, 'LD');
  place(ld, 6, 3);
  setControlled(ld);
  game.plans[0].markTimer = 0;
  updateTactics(STEP_DT);
  const cover = game.skaters.filter(function (s) { return s.team === 0 && s.slotGuard; });
  const spot = cover.length ? slotSpot(cover[0]) : null;
  const ok = cover.length === 1 && cover[0] !== ld && spot.x < him.x - 5 && spot.x > GOALS[0].lineX + 5;
  freshMatch(1);
  return [ok, cover.length ? cover[0].role + ' covers at x ' + spot.x.toFixed(1) : 'nobody covers'];
});

test('moves are the same every time: a scripted player with every key gives the same match', function () {
  function run() {
    freshMatch(51, { human: true });
    for (let i = 0; i < 2400; i++) {
      const k = i % 90;
      steps(1, CMD({ moveX: k < 60 ? 1 : -1, moveY: Math.sin(i / 40), poke: k === 20, protect: k > 25 && k < 45, switchTo: k === 10, pass: k === 70, check: k === 50, burst: k === 5, shootHeld: k > 72 && k < 88, shootReleased: k === 88 }));
    }
    return snapshot();
  }
  return [run() === run(), 'score ' + game.score.join('-')];
});

// ---------------------------------------------------------------------
//  WHY messages and the BEHIND PLAYER camera
// ---------------------------------------------------------------------
test('every WHY message fits on the bottom row, right of the key hints', function () {
  freshMatch(3, { human: true });
  const long = [['PASS CUT OFF: A STICK IN THE LANE', 'An orange broken ring means: risky pass'],
    ['SHOT BLOCKED', 'Move him first: skate across, pass, or fake (Q)'], ['TIRED LEGS', 'Slower, weaker, less accurate. X changes the lines'], ['GOOD POKE!', '']];
  game.screen = 'play';
  let ok = true;
  let widest = 0;
  for (const m of long) {
    why.told = {};
    sayWhy('test', m[0], m[1]);
    const b = whyBox();
    widest = Math.max(widest, b.w);
    ok = ok && why.text === m[0] && b.y - b.h / 2 >= 685 && b.y + b.h / 2 <= VIEW_H && b.x >= AIM.ROW_LEFT && b.x + b.w <= AIM.ROW_RIGHT && b.w < AIM.ROW_RIGHT - AIM.ROW_LEFT;
  }
  why.timer = 0;
  return [ok, 'widest ' + Math.round(widest) + ' pixels'];
});

test('a WHY message goes away when it is over: you got the puck, or you wind up a shot', function () {
  const me = soloSetup(4, 0, 0);
  const him = game.skaters.find(function (s) { return s.team === 1; });
  game.screen = 'play';
  game.puck.carrier = him;
  NHL.events.emit('pokeMiss', { skater: me, why: 'reach' });
  updateWhy(0.1);
  const up = why.text === 'TOO FAR FOR A POKE' && why.timer > 1;
  game.puck.carrier = me;
  updateWhy(0.02);
  const goneWithPuck = why.timer <= AIM.FADE;
  me.entry.energy = 0.1;
  why.tiredFor = null;
  updateWhy(0.02);
  const tired = why.text === 'TIRED LEGS' && why.timer > 1;
  me.charging = true;
  updateWhy(0.12);
  updateWhy(0.02);
  const goneCharging = why.timer <= AIM.FADE;
  me.charging = false;
  why.timer = 0;
  return [up && goneWithPuck && tired && goneCharging, [up, goneWithPuck, tired, goneCharging].join(' ')];
});

test('BEHIND camera, puck in your end: puck, your net and every spot around them are in the picture, and it never turns around', function () {
  const fov = PLAY_CAMS.BEHIND.HOME.FOV;
  let missing = 0;
  let turned = 0;
  let checked = 0;
  for (const px of [-10, -16, -22, -27, -29]) for (const py of [-11, -5, 0, 6, 11]) for (const yx of [-4, -14, -24]) {
    const puck = { x: px, y: py };
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      const v = behindHome(behindView(yx, 3, 3, 9, 1), k, puck, 3, 1);
      if (v.at.x <= v.from.x) turned++;
    }
    const v = behindHome(behindView(yx, 3, 3, 9, 1), 1, puck, 3, 1);
    for (const spot of [[px, py], [-27.13, 0], [yx, 3]]) {
      checked++;
      const s = spotOnScreen(v.from, v.at, fov, spot[0], 0.3, spot[1]);
      if (s.behind || Math.abs(s.x) > 0.98 || Math.abs(s.y) > 0.96) missing++;
    }
  }
  return [missing === 0 && turned === 0, checked + ' spots, ' + missing + ' outside the picture, turned around ' + turned + ' times'];
});

// ---------------------------------------------------------------------
//  Playing styles (sim/styles.js)
// ---------------------------------------------------------------------
test('every rival has a playing style that follows from its three ratings, and every style is used', function () {
  const used = {};
  let wrong = 0;
  for (const t of NHL.RIVALS) {
    used[t.style] = (used[t.style] || 0) + 1;
    const st = STYLES[t.style];
    if (!st || !st.label || !st.line || t.style !== styleNameFor(t)) wrong++;
  }
  const names = Object.keys(STYLES).filter(function (n) { return n !== 'plain'; });
  const made = [[80, 80, 80], [70, 85, 70], [70, 70, 85], [85, 75, 70], [85, 70, 75]].map(function (r) {
    return styleNameFor({ speed: r[0], shooting: r[1], goalie: r[2] });
  }).join(' ');
  return [wrong === 0 && names.every(function (n) { return used[n] > 0; }) && made === 'passers shooters wall rushers hitters',
    names.map(function (n) { return n + ' ' + (used[n] || 0); }).join(', ') + '; ' + made];
});

test('DIFFICULTY sets how strong the rival is, but it keeps what it is good and bad at', function () {
  // Edmonton: strong shooters, weaker goalie. Winnipeg: the other way round.
  const found = {};
  for (const level of ['easy', 'medium', 'hard']) for (const code of ['EDM', 'WPG']) {
    freshMatch(5, { rival: code, difficulty: level });
    found[code + level] = game.stats[1];
  }
  const harder = found.EDMeasy.goalie < found.EDMmedium.goalie && found.EDMmedium.goalie < found.EDMhard.goalie;
  const shape = found.EDMmedium.accuracy > found.WPGmedium.accuracy && found.EDMmedium.goalie < found.WPGmedium.goalie;
  return [harder && shape, 'medium goalies ' + found.EDMmedium.goalie.toFixed(3) + ' and ' + found.WPGmedium.goalie.toFixed(3)];
});

test('the styles really play differently: passers pass, shooters shoot from far, hitters hit, a wall falls back', function () {
  const seen = {};
  let now = null;
  const count = [
    ['pass', function (e) { if (e.team === 1) now.passes++; }],
    ['shot', function (e) { if (e.team === 1) { now.shots++; if (Math.hypot(e.x - GOALS[0].lineX, e.y - RINK.cy) > 14) now.far++; } }],
    ['bodyCheck', function (e) { if (e.hitter.team === 1) now.hits++; }],
  ];
  count.forEach(function (c) { NHL.events.on(c[0], c[1]); });
  for (const code of ['DAL', 'EDM', 'WPG', 'SEA']) {   // one of each kind
    now = seen[code] = { passes: 0, shots: 0, far: 0, hits: 0, back: 0, looks: 0, n: code === 'DAL' || code === 'EDM' ? 16 : 4 };
    // (long shots are rare: with 4 matches, and counting from 12 m, this was luck)
    for (let m = 0; m < now.n; m++) {
      freshMatch(1500 + m, { rival: code, difficulty: 'medium' });
      for (let i = 0; i < 60 * 60 * 3 && game.phase !== 'over'; i++) {
        steps(1);
        const c = game.puck.carrier;
        if (i % 20 || game.phase !== 'live' || !c || c.team !== 0 || c.x > 0) continue;
        now.looks++;
        for (const s of game.skaters) if (s.team === 1 && s.x < 0) now.back++;   // men up the ice while we break out
      }
    }
  }
  count.forEach(function (c) { NHL.events.off(c[0], c[1]); });
  const P = seen.DAL, F = seen.EDM, W = seen.WPG, H = seen.SEA;
  const ok = P.passes / P.shots > 1.5 * F.passes / F.shots && F.far > 1.5 * P.far && H.hits / H.n > 1.3 * F.hits / F.n &&
    W.back / W.looks < F.back / F.looks - 0.3;
  return [ok, 'passes per shot ' + (P.passes / P.shots).toFixed(1) + ' / ' + (F.passes / F.shots).toFixed(1) +
    ', shots from beyond 14 m ' + P.far + ' / ' + F.far + ', hits per match ' + (H.hits / H.n).toFixed(1) + ' / ' + (F.hits / F.n).toFixed(1) +
    ', men up the ice ' + (W.back / W.looks).toFixed(1) + ' / ' + (F.back / F.looks).toFixed(1)];
});

test('two rivals with the same style are not twins: each has its own fixed habits, never against its style', function () {
  const seen = {};
  let twins = 0;
  let wrong = 0;
  for (const t of NHL.RIVALS) {
    const habits = habitsOf(t);
    const key = t.style + JSON.stringify(habits);
    if (seen[key]) twins++;
    seen[key] = true;
    if (JSON.stringify(habitsOf(t)) !== JSON.stringify(habits) || OWN_THING[t.style] in habits) wrong++;
  }
  const styleIn = function (code) {
    freshMatch(3, { rival: code, difficulty: 'medium' });
    return JSON.stringify([styleOf(1).pass, styleOf(1).check, styleOf(1).range]);
  };
  const D = styleIn('DAL');   // the same three ratings: they used to be twins
  const C = styleIn('CHI');
  const mine = styleOf(0) === STYLES.plain;
  return [twins <= 3 && wrong === 0 && D !== C && D === styleIn('DAL') && mine,   // (a few twins may come when you change ratings)
    twins + ' twins of 31; Dallas ' + D + ', Chicago ' + C];
});

test('a rival that is one goal behind at the end stops being patient, one that leads or is level does not', function () {
  const pace = function (score, clock, period) {
    freshMatch(9, { rival: 'WPG', human: true, difficulty: 'medium' });   // a WALL: the most patient style
    game.period = period;
    game.clock = clock;
    game.score = score;
    return rivalPace();
  };
  const last = CONFIG.NUM_PERIODS;
  const behind = pace([2, 1], 30, last);
  const others = [pace([1, 1], 30, last), pace([1, 2], 30, last), pace([2, 1], 90, last), pace([2, 1], 30, 1)];
  let usual = STYLES.wall.think;   // its style, times its own habits
  const habits = habitsOf(findTeam('WPG'));
  for (const k in habits) if (habits[k]) usual *= HABITS[k][habits[k] < 0 ? 0 : 1].think;
  return [behind === 1 && usual > 1.2 && others.every(function (x) { return near(x, usual); }), 'behind ' + behind + ', otherwise ' + others.join(' ')];
});

// ---------------------------------------------------------------------
//  Where goals come from
// ---------------------------------------------------------------------
test('standing on top of the goalie is no free goal: his pass goes past you', function () {
  let stolen = 0;
  const tries = 40;
  for (let i = 0; i < tries; i++) {
    freshMatch(1700 + i, { human: true, difficulty: 'medium' });
    const me = game.controlled;
    const g = game.goalies[1];
    game.skaters.forEach(function (s, k) { if (s !== me) place(s, s.team ? 12 : -12, -10 + k * 2); });
    loosePuck();
    place(me, g.x - 0.95, g.y);
    me.facing = 0;
    holdPuck(g);
    for (let k = 0; k < 75 && game.phase === 'live'; k++) {
      steps(1, NO_COMMAND);
      if (game.puck.carrier === me) { stolen++; break; }
      if (!game.puck.heldBy && distance(game.puck, g) > 4) break;
    }
  }
  return [stolen <= tries * 0.05, 'took it ' + stolen + ' of ' + tries + ' times'];
});

test('you rush at their net: their last man backs up and stays in front of you', function () {
  let alone = 0;
  let runs = 0;
  for (let i = 0; i < 24; i++) {
    freshMatch(1800 + i, { human: true, difficulty: 'medium' });
    const me = game.controlled;
    const them = game.skaters.filter(function (s) { return s.team === 1; });
    // Their five are all busy up the ice, the last one only just behind the red line
    game.skaters.forEach(function (s, k) { if (s !== me) place(s, s.team ? -9 : -4, -8 + k * 1.7); });
    place(them[4], 3, 3);
    place(them[3], 2, -4);
    place(me, -11, 0);
    me.vx = 7;
    givePuckTo(me);
    for (let k = 0; k < 240 && game.phase === 'live' && game.puck.carrier === me && me.x < 14; k++) {
      steps(1, { moveX: 1, moveY: 0 });
    }
    if (game.puck.carrier !== me) continue;   // they took the puck: fine too
    runs++;
    const d = Math.hypot(GOALS[1].lineX - me.x, me.y);
    if (!them.some(function (s) { return Math.hypot(GOALS[1].lineX - s.x, s.y) < d; })) alone++;
  }
  return [alone <= 24 * 0.25, 'got away alone ' + alone + ' of 24 times (still had the puck ' + runs + ')'];
});

test('a save that he does not hold leaves a rebound in front of the net, and he is off balance', function () {
  let held = 0;
  let loose = 0;
  let near = 0;
  let unset = 0;
  for (let i = 0; i < 120; i++) {
    freshMatch(1900 + i, { human: true, difficulty: 'medium' });
    const me = game.controlled;
    const g = game.goalies[1];
    game.skaters.forEach(function (s, k) { place(s, -20, -10 + k * 2); });
    place(me, 17, 0);
    loosePuck();
    let saved = null;
    const on = function (e) { saved = e; };
    NHL.events.on('save', on);
    place(game.puck, 17.5, 0);
    game.puck.vx = 34;
    game.puck.vy = (i % 7 - 3) * 0.5;
    for (let k = 0; k < 40 && !saved && game.phase === 'live'; k++) steps(1, NO_COMMAND);
    NHL.events.off('save', on);
    if (!saved) continue;
    if (saved.covered) { held++; continue; }
    loose++;
    if (g.set < 0.3) unset++;
    steps(42, NO_COMMAND);   // 0.7 s later
    if (Math.hypot(GOALS[1].lineX - game.puck.x, game.puck.y) < 9) near++;
  }
  return [loose > held * 0.6 && near > loose * 0.7 && unset === loose, held + ' held, ' + loose + ' loose; ' + near + ' of them still within 9 m after 0.7 s'];
});

test('a rebound you wait for with SPACE held goes straight back at the net, and the strip tells you so', function () {
  freshMatch(77, { human: true, difficulty: 'medium' });
  const me = game.controlled;
  game.skaters.forEach(function (s, k) { if (s !== me) place(s, -20, -10 + k * 2); });
  place(me, 21, 1);
  me.facing = 0;
  loosePuck();
  game.puck.lastTeam = 0;
  game.puck.lastTouch = me;
  place(game.puck, 25, 1);
  game.puck.vx = -7;
  me.noPickupTimer = 0;
  const hint = hintsNow();
  let shot = null;
  const on = function (e) { shot = e; };
  NHL.events.on('shot', on);
  for (let k = 0; k < 60 && !shot; k++) steps(1, { moveX: 0, moveY: 0, shootHeld: true });
  NHL.events.off('shot', on);
  return [hint === 'rebound' && !!HINTS.rebound && !!shot && shot.team === 0 && shot.oneTimer, 'strip: ' + hint + ', shot: ' + (shot ? 'yes' : 'no')];
});

test('WHY messages tell the truth: clearing the puck is not a miss, and a rebound is not a one-timer', function () {
  const say = function (setup) {
    freshMatch(31, { human: true, difficulty: 'medium' });
    game.screen = 'play';
    const me = game.controlled;
    game.skaters.forEach(function (s, k) { if (s !== me) place(s, -25, -10 + k * 2); });
    loosePuck();
    why.timer = 0;
    why.text = '';
    setup(me);
    for (let i = 0; i < 70 && why.timer <= 0; i++) { steps(1, NO_COMMAND); updateWhy(STEP_DT); }
    return why.timer > 0 ? why.text : 'nothing';
  };
  const shootFrom = function (x, y, facing) {
    return say(function (me) {
      place(me, x, y);
      me.facing = facing;
      givePuckTo(me);
      steps(1, NO_COMMAND);   // (the puck goes to his stick)
      aimedShot(me, 0.4, 0);
      game.puck.vy = 9;   // it goes past the net
    });
  };
  const rebound = function (saved) {
    return say(function (me) {
      place(me, 18, 0);
      me.facing = 0;
      givePuckTo(me);
      steps(1, NO_COMMAND);
      if (saved) NHL.events.emit('save', { goalie: game.goalies[1], team: 1 });
      aimedShot(me, 0.4, 0, true);
    });
  };
  const got = [shootFrom(-18, 4, 0), shootFrom(12, 0, 0), rebound(true), rebound(false)];
  return [got[0] === 'nothing' && got[1].indexOf('WIDE') === 0 && got[2] === 'ON THE REBOUND!' && got[3] === 'ONE-TIMER!', got.join(' / ')];
});

// ---------------------------------------------------------------------
//  THE REFEREE (sim/rules.js): every rule on its own, and all of them off
// ---------------------------------------------------------------------
// A match with only these rules on, e.g. ['goalie']
function refMatch(seed, rules, opts) {
  NHL.gameSettings.rules = { goalie: false, offside: false, penalties: false };
  for (const name of rules) NHL.gameSettings.rules[name] = true;
  freshMatch(seed, opts);
}
function allRulesOn() { NHL.gameSettings.rules = { goalie: true, offside: true, penalties: true }; }
// Somebody who presses keys at random (always the same ones for the same number)
function randomKeys(seed) {
  let n = seed;
  const next = function () { n = (Math.imul(n, 1103515245) + 12345) >>> 0; return (n >>> 8) / 16777216; };
  let left = 0;
  let cmd = Object.assign({}, NO_COMMAND);
  return function () {
    const held = cmd.shootHeld;
    if (left-- <= 0) {
      left = 3 + Math.floor(next() * 40);
      cmd = Object.assign({}, NO_COMMAND, { moveX: Math.floor(next() * 3) - 1, moveY: Math.floor(next() * 3) - 1, shootHeld: next() < 0.35, protect: next() < 0.2 });
    }
    cmd.burst = next() < 0.02;
    cmd.pass = cmd.switchTo = next() < 0.02;
    cmd.check = next() < 0.03;
    cmd.poke = next() < 0.03;
    cmd.change = next() < 0.001;
    cmd.skip = next() < 0.01;
    cmd.shootReleased = held && !cmd.shootHeld;
    return cmd;
  };
}
// A whole match, squeezed into one number: everybody's place every tenth of a second
function matchPrint(seed, opts, human) {
  freshMatch(seed, opts);
  game.autoPlay = !human;
  const keys = human ? randomKeys(seed) : null;
  let print = 2166136261;
  const add = function (v) { print = Math.imul(print ^ Math.round(v * 1e6), 16777619) >>> 0; };
  for (let i = 0; i < 60 * 60 * 20 && game.phase !== 'over'; i++) {
    steps(1, keys ? keys() : undefined);
    if (i % 6) continue;
    for (const b of game.skaters.concat(game.goalies, [game.puck])) { add(b.x); add(b.y); }
    add(NHL.rng.state / 1e6);
  }
  return print.toString(16) + ' ' + game.score.join('-');
}

test('all rules OFF: whole matches are exactly the ones from before there was a referee', function () {
  // These numbers were made with the game as it was before the rules were built.
  // (Another browser may round some sums a little differently. Then every
  // match runs differently, and there is nothing to compare here.)
  let probe = 0;
  for (let i = 1; i < 400; i++) probe += Math.sin(i * 1.7) * Math.hypot(i * 0.37, 1.1) + Math.atan2(i, 3.3) + Math.cos(i * 0.71) + Math.sqrt(i);
  NHL.gameSettings.rules = { goalie: false, offside: false, penalties: false };
  if (String(probe) !== '5849.61210572672') { allRulesOn(); return [true, 'this browser rounds differently: not compared']; }
  const want = ['4b2293aa 0-1', '34aac036 1-4', '67066a1f 1-5', '9a7fdb21 1-2', '8d87411a 1-5'];
  const got = [];
  got.push(matchPrint(901, { rival: 'LAK' }));
  got.push(matchPrint(902, { rival: 'CHI', difficulty: 'hard', pace: 'arcade' }));
  got.push(matchPrint(903, { rival: 'EDM', difficulty: 'medium' }, true));
  got.push(matchPrint(904, { rival: 'BOS', difficulty: 'easy' }, true));
  NHL.gameSettings.strategy = 'attack';
  got.push(matchPrint(905, { rival: 'NYR', difficulty: 'hard' }, true));
  NHL.gameSettings.strategy = 'balanced';
  allRulesOn();
  return [got.join() === want.join(), got.join(', ')];
});

test('faceoffs at every dot: nobody outside the rink, on top of somebody else, in a goalie or offside', function () {
  refMatch(1, []);
  const wrong = [];
  const spots = [];
  for (const y of [-1, 1]) for (const x of [21.03, 6.1]) for (const s of [-1, 1]) spots.push({ x: x * s, y: y * RINK.dotSideOffset });
  spots.push(endDot(0, 3), endDot(1, -3));
  for (const spot of spots) {
    const places = faceoffPlaces(spot);
    const all = places[0].concat(places[1]);
    all.forEach(function (p, i) {
      const q = { x: p.x, y: p.y, vx: 0, vy: 0 };
      keepInsideRink(q, CONFIG.SKATER_RADIUS, 0);
      if (Math.hypot(q.x - p.x, q.y - p.y) > 0.001) wrong.push(JSON.stringify(spot) + ': ' + i + ' is outside');
      all.forEach(function (o, j) { if (j > i && Math.hypot(o.x - p.x, o.y - p.y) < 1.3) wrong.push(JSON.stringify(spot) + ': ' + i + ' and ' + j); });
      for (const g of GOALS) if (Math.hypot(p.x - g.lineX, p.y) < 2) wrong.push(JSON.stringify(spot) + ': ' + i + ' in the crease');
      const team = i < 5 ? 0 : 1;
      if (Math.abs(spot.x) < 10 && uOf(team, p.x) > TACTICS.BLUE_U) wrong.push(JSON.stringify(spot) + ': ' + i + ' offside');
      if ((p.x - spot.x) * teamDir(team) > 0.5 && Math.hypot(p.x - spot.x, p.y - spot.y) < RINK.circleRadius) wrong.push(JSON.stringify(spot) + ': ' + i + ' on the wrong side');
    });
    // and it is fair: the same for both teams, seen from their own end
    const other = faceoffPlaces({ x: -spot.x, y: -spot.y });
    places[0].forEach(function (p, i) { if (Math.hypot(p.x + other[1][i].x, p.y + other[1][i].y) > 1e-9) wrong.push('not the same for both teams'); });
  }
  allRulesOn();
  return [wrong.length === 0, wrong.slice(0, 3).join('; ') || spots.length + ' dots'];
});

// Goalie g holds the puck; the nearest rival of his is this far away
function goalieHolds(team, room, wide) {
  const g = game.goalies[team];
  game.skaters.forEach(function (s, i) { place(s, -g.x * 0.2 + i, -9 + i * 2); });
  if (game.puck.carrier) loosePuck();
  place(game.puck, g.x + GOALS[team].opens * 0.5, wide || 0.3);
  const rival = game.skaters.find(function (s) { return s.team !== team; });
  place(rival, g.x + GOALS[team].opens * room, 0.5);
  holdPuck(g);
  return g;
}
test('GOALIE WHISTLE: a rival close to a goalie who holds the puck stops play, with a faceoff in his end on the puck\'s side', function () {
  const seen = [];
  for (const team of [0, 1]) for (const side of [-0.6, 0.6]) {
    refMatch(3, ['goalie']);
    NHL.rulesTold = { goalie: true };
    let told = null;
    const on = function (e) { told = e; };
    NHL.events.on('whistle', on);
    goalieHolds(team, 1.4, side);
    let n = 0;
    while (game.phase === 'live' && n < 120) { steps(1); n++; }
    const held = n / 60;
    let wait = 0;
    while (game.phase !== 'live' && wait < 600) { steps(1); wait++; if (game.phase === 'faceoff' && game.phaseTimer > 1.1) seen.spot = { x: game.puck.x, y: game.puck.y, c: game.controlled.role }; }
    NHL.events.off('whistle', on);
    const spot = seen.spot;
    seen.push(told && told.kind === 'goalie' && told.team === team && held > 0.2 && held < 0.9 && wait / 60 > 2.5 && wait / 60 < 3.5 &&
      Math.sign(spot.x) === Math.sign(GOALS[team].lineX) && Math.abs(Math.abs(spot.x) - 21.03) < 0.05 && Math.sign(spot.y) === Math.sign(side) && spot.c === 'C'
      ? 'ok ' + (wait / 60).toFixed(1) + ' s' : 'WRONG ' + JSON.stringify([told && told.kind, held, wait, spot]));
  }
  allRulesOn();
  return [seen.join().indexOf('WRONG') < 0, seen.join(', ')];
});

test('GOALIE WHISTLE: nobody close, or the rule is off: he passes on as always', function () {
  const play = function (rules, room) {
    refMatch(4, rules);
    goalieHolds(1, room);
    let passed = false;
    const on = function (e) { passed = passed || e.byGoalie; };
    NHL.events.on('pass', on);
    for (let i = 0; i < 70 && !passed && game.phase === 'live'; i++) {
      for (const s of game.skaters) if (s.team === 0 && room > 3) place(s, 5, s.y);
      steps(1);
    }
    NHL.events.off('pass', on);
    return passed ? 'pass' : game.phase;
  };
  const got = [play(['goalie'], 6), play([], 1.4), play(['goalie'], 1.4)];
  allRulesOn();
  return [got.join() === 'pass,pass,whistle', 'far: ' + got[0] + ', rule off: ' + got[1] + ', close: ' + got[2]];
});

test('GOALIE WHISTLE: a loose rebound is never whistled: you may bang it in, holding SPACE all the time', function () {
  let shots = 0;
  let robbed = 0;
  for (let k = 0; k < 12; k++) {
    refMatch(20 + k, ['goalie'], { human: true });
    const me = game.controlled;
    const g = game.goalies[1];
    game.skaters.forEach(function (s, i) { if (s !== me) place(s, -20, -9 + i * 2); });
    if (game.puck.carrier) loosePuck();
    place(me, g.x - 2.6, 0.9 - k * 0.15);
    me.facing = 0;
    me.noPickupTimer = 0;
    game.passTarget = null;
    place(game.puck, g.x - 0.9, 0.4 - k * 0.07);   // lying in his crease
    game.puck.lastTeam = 0;
    let shot = false;
    const on = function (e) { shot = shot || e.team === 0; };
    NHL.events.on('shot', on);
    // SPACE held from before, skating at it (with SPACE held he bangs it at once)
    for (let i = 0; i < 40 && !shot && game.phase === 'live'; i++) steps(1, Object.assign({}, NO_COMMAND, { moveX: 1, shootHeld: true }));
    NHL.events.off('shot', on);
    if (shot) shots++;
    else if (game.phase === 'whistle') robbed++;
  }
  // And in real matches: every whistle comes while he holds it, with a rival close
  let whistles = 0;
  let wrong = 0;
  const check = function (w) {
    whistles++;
    if (game.puck.heldBy !== w.goalie || w.goalie.team !== w.team || distance(w.skater, w.goalie) > 6 || w.skater.team === w.team) wrong++;
  };
  NHL.events.on('whistle', check);
  for (let m = 0; m < 6; m++) { refMatch(50 + m, ['goalie']); steps(60 * 200); }
  NHL.events.off('whistle', check);
  allRulesOn();
  return [shots >= 11 && robbed <= 1 && whistles > 2 && wrong === 0, shots + ' of 12 rebounds shot, ' + robbed + ' covered first; ' + whistles + ' whistles, ' + wrong + ' wrong'];
});

test('a whistle: SPACE or a click goes on (not in the first moment), fires no shot, and reading long changes nothing', function () {
  const wait = function (when, how) {
    refMatch(6, ['goalie'], { human: true });
    NHL.rulesTold = {};
    goalieHolds(1, 1.4);
    let n = 0;
    while (game.phase === 'live' && n++ < 120) steps(1, NO_COMMAND);
    const first = game.whistle.first;
    let t = 0;
    while (game.phase === 'whistle' && t < 900) {
      const cmd = Object.assign({}, NO_COMMAND);
      if (how && t >= when * 60) { cmd[how] = true; cmd.shootHeld = how === 'skip'; }
      steps(1, cmd);
      t++;
    }
    while (game.phase === 'faceoff') steps(1, NO_COMMAND);
    steps(200, NO_COMMAND);
    return { t: t / 60, first: first, after: snapshot() };
  };
  const long = wait(0, null);          // reads all of it
  const early = wait(0.1, 'skip');     // SPACE at once: it counts from 0.6 s
  const space = wait(2, 'skip');
  const click = wait(3, 'next');
  allRulesOn();
  return [long.first && long.t > 6 && early.t > 0.55 && early.t < 0.75 && space.t > 1.95 && space.t < 2.1 && click.t < 3.1 &&
    long.after === early.after && early.after === space.after && space.after === click.after,
    'read ' + long.t.toFixed(1) + ' s, SPACE at once ' + early.t.toFixed(1) + ' s, at 2 s: ' + space.t.toFixed(1) + ', click at 3 s: ' + click.t.toFixed(1) + '; the same match after: ' + (long.after === click.after)];
});

test('the goal replay never goes back over a faceoff (everybody would jump across the ice)', function () {
  refMatch(8, ['goalie']);
  setupRecording();
  const play = function (n) { for (let i = 0; i < n; i++) { steps(1); recordReplayStep(); } };
  play(200);
  startFaceoff(endDot(1, 3));
  const lineUp = replay.count;
  play(130);
  while (game.phase !== 'live') play(1);
  goalScored(0);
  const goalAt = replay.goalStep;
  play(60);
  startReplay();
  const ok = replay.active && replay.from >= lineUp && replay.to > goalAt;
  const detail = 'faceoff at step ' + lineUp + ', goal at ' + goalAt + ', replay from ' + replay.from;
  replay.active = false;
  setupRecording();
  allRulesOn();
  return [ok, detail];
});

// --- Offside -----------------------------------------------------------
// The puck in this team's own directions (u = metres toward the net they attack)
function puckAt(team, u, v, vu) {
  const p = teamPoint(team, u, v || 0);
  place(game.puck, p.x, p.y);
  game.puck.vx = (vu || 0) * teamDir(team);
}
// It slides there (the referee only judges a puck that really crossed the line)
function slidePuck(team, u) {
  for (let i = 0; i < 60 && Math.abs(uOf(team, game.puck.x) - u) > 0.01; i++) {
    puckAt(team, uOf(team, game.puck.x) + clamp(u - uOf(team, game.puck.x), -0.6, 0.6));
    updateOffside(STEP_DT);
  }
}
function manAt(s, u, v) { const p = teamPoint(s.team, u, v || 0); place(s, p.x, p.y); }
const LINE = 7.62;
// Everybody far back, a loose puck in the middle that nobody touched. Then the referee looks once.
function offsideScene(team, opts) {
  refMatch(5, ['offside'], opts);
  game.skaters.forEach(function (s, i) { manAt(s, -18, -8 + (i % 5) * 4); });
  if (game.puck.carrier) loosePuck();
  game.passTarget = null;
  puckAt(team, 0);
  game.offside = null;
  updateOffside(STEP_DT);
  return game.skaters.filter(function (s) { return s.team === team; });
}
// The puck goes over the line, brought by "team" (carried by "who", or loose)
function bringIn(team, who, by) {
  const puck = game.puck;
  slidePuck(team, LINE - 0.6);
  for (const u of [LINE - 0.1, LINE + 0.5]) {
    if (who) manAt(who, u - 1.1, who.lane || 0);
    puckAt(team, u);
    if (who && puck.carrier !== who) givePuckTo(who);
    puck.lastTeam = by === undefined ? team : by;
    updateOffside(STEP_DT);
    if (game.phase !== 'live') return game.phase;
  }
  return game.phase;
}

test('OFFSIDE is judged fairly, for both teams: only a man clearly over the line before a puck his own team brings in', function () {
  const wrong = [];
  const expect = function (what, got, want) { if (got !== want) wrong.push(what + ': ' + got); };
  for (const team of [0, 1]) {
    let men = offsideScene(team);
    manAt(men[0], LINE + 3, 5);
    expect('a team-mate far in', bringIn(team, men[1]), 'whistle');
    const w = game.whistle || {};
    expect('the faceoff outside the zone', w.spot && Math.abs(uOf(team, w.spot.x) - (LINE - 1.52)) < 0.01 && w.team === team && w.skater === men[0], true);
    men = offsideScene(team);
    expect('a man alone with the puck', bringIn(team, men[1]), 'live');
    men = offsideScene(team);
    manAt(men[0], LINE + 0.8, 5);
    expect('half a step over the line', bringIn(team, men[1]), 'live');
    // the puck carrier goes in backwards, his body first
    men = offsideScene(team);
    manAt(men[1], LINE + 1.6, 0); slidePuck(team, LINE - 0.1); givePuckTo(men[1]); updateOffside(STEP_DT); puckAt(team, LINE + 0.5); updateOffside(STEP_DT);
    expect('the puck carrier\'s body first', game.phase, 'live');
    // they bring it in themselves, or touched it last
    men = offsideScene(team);
    manAt(men[0], LINE + 5, 2);
    expect('the other team carries it into its own end', bringIn(team, game.skaters.find(function (s) { return s.team !== team; })), 'live');
    loosePuck(); puckAt(team, LINE + 2); givePuckTo(men[0]); updateOffside(STEP_DT);
    expect('...and then he may take it', game.phase, 'live');
    men = offsideScene(team);
    manAt(men[0], LINE + 5, 2);
    expect('it came off the other team', bringIn(team, null, 1 - team), 'live');
  }
  allRulesOn();
  return [wrong.length === 0, wrong.join('; ') || 'the same for both teams'];
});

test('DELAYED OFFSIDE: play goes on while he skates out; it stops only if his team touches the puck before that', function () {
  const wrong = [];
  const expect = function (what, got, want) { if (got !== want) wrong.push(what + ': ' + got); };
  for (const team of [0, 1]) {
    // shot in with a man in there: a sign, no whistle
    let men = offsideScene(team);
    manAt(men[0], LINE + 4, 5);
    expect('shot in', bringIn(team, null), 'live');
    expect('the sign', offsideTeam(), team);
    // the other team has it: play goes on
    const them = game.skaters.find(function (s) { return s.team !== team; });
    slidePuck(team, 20); givePuckTo(them); updateOffside(STEP_DT);
    expect('the other team touches it', game.phase + offsideTeam(), 'live' + team);
    // he skated out: all forgotten
    manAt(men[0], LINE - 0.5, 5); updateOffside(STEP_DT);
    expect('he is out', offsideTeam(), -1);
    manAt(men[0], LINE + 4, 5); loosePuck(); game.puck.lastTeam = team; givePuckTo(men[0]); updateOffside(STEP_DT);
    expect('then he may play', game.phase, 'live');
    // touched too early
    men = offsideScene(team);
    manAt(men[0], LINE + 4, 5);
    bringIn(team, null);
    slidePuck(team, 12); givePuckTo(men[2]); updateOffside(STEP_DT);
    expect('touched before he is out', game.phase, 'whistle');
    // the puck leaves the zone: also forgotten
    men = offsideScene(team);
    manAt(men[0], LINE + 4, 5);
    bringIn(team, null);
    puckAt(team, LINE - 1); updateOffside(STEP_DT);
    expect('the puck is out again', offsideTeam(), -1);
    // the rule is switched off meanwhile
    men = offsideScene(team);
    manAt(men[0], LINE + 4, 5);
    bringIn(team, null);
    NHL.gameSettings.rules.offside = false;
    puckAt(team, 12); givePuckTo(men[2]); steps(3);
    expect('switched off', game.phase + offsideTeam(), 'live-1');
  }
  allRulesOn();
  return [wrong.length === 0, wrong.join('; ') || 'the same for both teams'];
});

test('OFFSIDE never punishes you for a team-mate, or for a man you just got (pass, E, automatic switch)', function () {
  const got = [];
  // a computer team-mate is far in, you carry the puck in
  let men = offsideScene(0, { human: true });
  manAt(men[0], LINE + 5, 5);
  got.push('team-mate ' + bringIn(0, men[1]));
  // you just got a man who is already far in
  for (const how of ['pass', 'E', 'automatic']) {
    men = offsideScene(0, { human: true });
    manAt(men[0], LINE + 4, 5);
    setControlled(men[1]);
    updateOffside(STEP_DT);
    if (how === 'pass') { game.passTarget = men[0]; game.passLockUntil = game.time + 1; }
    setControlled(men[0]);
    puckAt(0, 2, 3, 18);
    game.puck.lastTeam = 0;
    let n = 0;
    while (game.puck.x < LINE + 4 && game.phase === 'live' && n++ < 100) { game.puck.x += 18 * STEP_DT; game.time += STEP_DT; updateOffside(STEP_DT); }
    if (game.phase === 'live') { givePuckTo(men[0]); updateOffside(STEP_DT); }
    got.push(how + ' ' + game.phase);
  }
  allRulesOn();
  return [got.every(function (g) { return / live$/.test(g); }), got.join(', ')];
});

test('OFFSIDE: before your own skater is called there is a warning you can read, and stopping at the line is enough', function () {
  const go = function (stops) {
    const men = offsideScene(0, { human: true });
    const me = men[0];
    setControlled(me);
    manAt(me, 1, 6);
    game.puck.lastTeam = 0;
    let warned = 0;
    let turned = false;
    let first = 99;
    for (let i = 0; i < 400 && game.phase === 'live'; i++) {
      puckAt(0, Math.min(-7 + i * 0.05, 14), 0, 3);   // our puck comes slowly behind him
      const o = game.offside;
      if (o.warn > 0.05) { warned += STEP_DT; first = Math.min(first, me.x); }
      if (stops && o.warn > 0.4) turned = true;
      const v = !turned ? 4.5 : me.x > 5 ? -6 : 0;
      me.vx = v;
      me.x += v * STEP_DT;
      game.time += STEP_DT;
      updateOffside(STEP_DT);
      if (stops && o.in[0]) { givePuckTo(me); updateOffside(STEP_DT); break; }
      if (o.in[0] && !stops) { givePuckTo(me); updateOffside(STEP_DT); }
    }
    return { phase: game.phase, warned: warned, from: first, kind: game.whistle ? game.whistle.kind : '-' };
  };
  const bad = go(false);
  const good = go(true);
  allRulesOn();
  return [bad.phase === 'whistle' && bad.kind === 'offside' && bad.warned > 0.55 && bad.from < LINE && good.phase === 'live' && good.warned > 0.3,
    'went on: ' + bad.kind + ' after ' + bad.warned.toFixed(1) + ' s of warning, from ' + (LINE - bad.from).toFixed(1) + ' m before the line; stopped: ' + good.phase];
});

test('OFFSIDE in whole matches: the computer waits at the line, attacks keep their speed, few whistles, never a wrong one', function () {
  const run = function (rules) {
    const r = { stops: 0, wrong: 0, in: 0, speed: 0, over: 0, near: 0, stuck: 0 };
    const check = function (w) {
      r.stops++;
      if (w.kind !== 'offside' || !isOverLine(w.skater) || w.skater.team !== w.team || uOf(w.team, game.puck.x) < LINE) r.wrong++;
    };
    NHL.events.on('whistle', check);
    for (let m = 0; m < 5; m++) {
      refMatch(70 + m, rules, { rival: NHL.RIVALS[m * 6].code, difficulty: 'medium' });
      let was = [false, false];
      for (let i = 0; i < 60 * 240 && game.phase !== 'over'; i++) {
        steps(1);
        if (game.phase !== 'live') continue;
        const c = game.puck.carrier;
        for (let team = 0; team < 2; team++) {
          const now = uOf(team, game.puck.x) > LINE;
          if (now && !was[team] && c && c.team === team) { r.in++; r.speed += c.vx * teamDir(team); }
          was[team] = now;
          if (c && c.team === team && !now && uOf(team, game.puck.x) > 0) {
            r.near++;
            if (game.skaters.some(function (s) { return s !== c && s.team === team && isOverLine(s); })) r.over++;
          }
        }
      }
    }
    NHL.events.off('whistle', check);
    r.speed /= r.in;
    return r;
  };
  const on = run(['offside']);
  const off = run([]);
  allRulesOn();
  return [on.wrong === 0 && on.stops <= 8 && on.in > off.in * 0.75 && on.speed > off.speed * 0.85 && on.over / on.near < off.over / off.near,
    'per match: ' + on.stops / 5 + ' offsides, carried in ' + on.in / 5 + ' times at ' + on.speed.toFixed(1) + ' m/s (without the rule ' + off.in / 5 + ' at ' + off.speed.toFixed(1) +
    '); somebody over the line too early ' + Math.round(100 * on.over / on.near) + '% of the time (without ' + Math.round(100 * off.over / off.near) + '%), wrong whistles ' + on.wrong];
});

// --- Penalties -----------------------------------------------------------
// Play on until something is true (at most n steps)
function until(fn, n, cmd) {
  for (let i = 0; i < n && !fn(); i++) steps(1, cmd);
  return fn();
}
// A rival puck carrier (or a Shark) skates away; "by" is somewhere around him. Nobody else is near.
// where: the angle around him, 0 = in front of him, PI = right behind; d = how far away.
function foulScene(team, where, d, opts) {
  refMatch(7, ['penalties'], opts);
  const by = game.skaters.find(function (s) { return s.team === team && s.role === 'C'; });
  const him = game.skaters.find(function (s) { return s.team !== team && s.role === 'LW'; });
  game.skaters.forEach(function (s, i) { if (s !== by && s !== him) place(s, -12 + 2.4 * i, -11); });
  if (game.puck.carrier) loosePuck();
  place(him, 0, 3);
  him.facing = 0.6; him.vx = Math.cos(0.6) * 6; him.vy = Math.sin(0.6) * 6;
  place(by, him.x + Math.cos(him.facing + where) * d, him.y + Math.sin(him.facing + where) * d);
  by.facing = Math.atan2(him.y - by.y, him.x - by.x);
  if (opts && opts.human && team === 0) setControlled(by);
  return { by: by, him: him, puck: game.puck, away: function () { place(game.puck, -10, 9); game.puck.lastTeam = him.team; } };
}
function called() { return game.delayed.map(function (c) { return c.foul + c.team; }).join() || 'nothing'; }
function wantAll(list) {   // [[what, got, want], ...]
  const wrong = list.filter(function (l) { return l[1] !== l[2]; });
  return [wrong.length === 0, wrong.map(function (l) { return l[0] + ': ' + l[1] + ' (not ' + l[2] + ')'; }).join('; ') || list.length + ' cases'];
}
// Poke at the carrier from there: the random number decides if the stick gets the puck
function pokeFrom(team, where, d, slow) {
  let foul = 'nothing';
  let hits = 0;
  for (let i = 0; i < 60; i++) {
    const c = foulScene(team, where, d);
    givePuckTo(c.him);
    const stick = stickPoint(c.him);
    place(game.puck, stick.x, stick.y);
    game.time += 1;
    if (slow) c.him.vx = c.him.vy = 0;
    NHL.rng.seed(100 + i);
    tryPoke(c.by);
    if (game.delayed.length) { if (c.him.downTimer <= 0) return 'a foul, but he did not fall'; foul = called(); } else if (!game.puck.carrier) hits++;
  }
  return foul + (hits ? '' : ' (never the puck)');
}
function hitAt(c, closing) {
  // the last moment of a body check: both close together, "by" with speed
  const a = Math.atan2(c.him.y - c.by.y, c.him.x - c.by.x);
  c.by.checkTarget = c.by.checkTarget === undefined ? c.him : c.by.checkTarget;
  c.by.checkTimer = 0.2;
  landCheck(c.by, c.him, closing);
  return called();
}

test('PENALTIES: tripping is a poke from right behind that misses, never from the side or the front, the same for both teams', function () {
  const list = [];
  for (const team of [0, 1]) {
    list.push(['from behind', pokeFrom(team, Math.PI, 1.3).split(' (')[0], 'tripping' + team]);
    list.push(['a bit beside behind', pokeFrom(team, 2.5, 1.3), 'tripping' + team]);
    list.push(['from the side', pokeFrom(team, 1.5, 1.4), 'nothing']);
    list.push(['from the front', pokeFrom(team, 0, 1.6), 'nothing']);
    list.push(['he stands still', pokeFrom(team, Math.PI, 1.3, true).split(' (')[0], 'nothing']);
    // the stick gets the puck: no foul
    const c = foulScene(team, Math.PI, 1.3);
    givePuckTo(c.him); game.time += 1;
    c.by.pokeBehind = true;
    knockLoose(c.by, c.him, true);
    list.push(['the stick gets the puck', called(), 'nothing']);
    // the rule is off
    const off = foulScene(team, Math.PI, 1.3);
    NHL.gameSettings.rules.penalties = false;
    givePuckTo(off.him); game.time += 1;
    judgePoke(off.by, off.him);
    list.push(['the rule is off', called() + (off.him.downTimer > 0), 'nothingfalse']);
  }
  allRulesOn();
  return wantAll(list);
});

test('PENALTIES: YOUR poke is only a foul when you pressed it right behind him; his turning away from your stick is not', function () {
  const go = function (startBehind) {
    const c = foulScene(0, startBehind ? Math.PI : 1.4, 1.3, { human: true });
    givePuckTo(c.him); game.time += 1;
    setControlled(c.by);
    c.by.pokeCooldown = 0;
    // nothing in reach at first: the stick stays out
    const puck = { x: game.puck.x, y: game.puck.y };
    game.puck.x += 6;
    tryPoke(c.by);
    game.puck.x = puck.x; game.puck.y = puck.y;
    // a moment later he is right behind him, and it misses
    place(c.by, c.him.x - Math.cos(0.6) * 1.3, c.him.y - Math.sin(0.6) * 1.3);
    judgePoke(c.by, c.him);
    return called();
  };
  const list = [['pressed beside him', go(false), 'nothing'], ['pressed behind him', go(true), 'tripping0']];
  allRulesOn();
  return wantAll(list);
});

test('PENALTIES: interference is a hit on a man without the puck: not just after his pass, not near a loose puck, not by accident', function () {
  const list = [];
  for (const team of [0, 1]) {
    const go = function (change) {
      const c = foulScene(team, 1.2, 1.1);
      c.away();
      c.by.checkTarget = c.him;
      if (change) change(c);
      return hitAt(c, 5);
    };
    list.push(['no puck near', go(), 'interference' + team]);
    list.push(['he has the puck', go(function (c) { givePuckTo(c.him); c.by.checkTarget = c.him; }), 'nothing']);
    list.push(['he just passed', go(function (c) { c.him.hadPuckAt = game.time - 0.5; }), 'nothing']);
    list.push(['he passed two seconds ago', go(function (c) { c.him.hadPuckAt = game.time - 2; }), 'interference' + team]);
    list.push(['a loose puck near him', go(function (c) { place(game.puck, c.him.x + 2, c.him.y); }), 'nothing']);
    list.push(['a pass is almost there', go(function (c) { place(game.puck, c.him.x + 5, c.him.y); game.passTarget = c.him; game.passLockUntil = game.time + 1; }), 'nothing']);
    list.push(['he wanted to hit another man', go(function (c) { c.by.checkTarget = game.skaters.find(function (s) { return s.team !== team && s !== c.him; }); }), 'nothing']);
    list.push(['the rule is off', go(function () { NHL.gameSettings.rules.penalties = false; }), 'nothing']);
  }
  allRulesOn();
  return wantAll(list);
});

test('PENALTIES: boarding is a hard hit in the back close to the boards, with or without the puck', function () {
  const list = [];
  for (const team of [0, 1]) {
    const go = function (y, face, closing) {
      const c = foulScene(team, 1.2, 1.1);
      place(c.him, 2, y); c.him.facing = face;
      place(c.by, 2, y - 1.05);
      givePuckTo(c.him);
      c.by.checkTarget = c.him;
      return hitAt(c, closing || 6);
    };
    const wall = RINK.bottom - 1.6;
    list.push(['in the back at the boards', go(wall, Math.PI / 2), 'boarding' + team]);
    list.push(['from the side at the boards', go(wall, 0), 'nothing']);
    list.push(['he looks at him', go(wall, -Math.PI / 2), 'nothing']);
    list.push(['in the back, open ice', go(0, Math.PI / 2), 'nothing']);
    list.push(['in the back at the boards, softly', go(wall, Math.PI / 2, 3), 'nothing']);
  }
  allRulesOn();
  return wantAll(list);
});

// A match with these men in the box (their position names), straight into live play
function shortMatch(seed, sharks, rivals, opts) {
  refMatch(seed, (opts && opts.rules) || ['penalties'], opts);
  sendOff(0, sharks);
  sendOff(1, rivals);
  startFaceoff();
  steps(1);
  game.phase = 'live';
}
function sendOff(team, roles) {
  for (const role of roles) {
    const s = game.everyone.find(function (o) { return o.team === team && o.role === role; });
    game.delayed = [{ foul: 'tripping', team: team, skater: s, victim: null }];
    settlePenalties();
  }
}
function menOn(team) { return game.skaters.filter(function (s) { return s.team === team; }).length; }
function jobsOf(team) { return game.skaters.filter(function (s) { return s.team === team; }).map(function (s) { return s.roleInfo.role; }).sort().join(' '); }
// Is everything as it must be? '' = yes
function menWrong() {
  if (game.everyone.length !== 10) return 'not ten';
  for (let team = 0; team < 2; team++) {
    const on = menOn(team);
    const box = game.everyone.filter(function (s) { return s.team === team && s.box; });
    if (on < 3 || on + box.length !== 5) return on + ' on the ice, ' + box.length + ' in the box';
    if (game.short[team] !== box.length) return 'wrong count';
    if (box.some(function (s) { return game.skaters.indexOf(s) >= 0 || s === game.controlled || s === game.puck.carrier; })) return 'a man in the box plays';
    if (box.some(function (s) { return Math.abs(s.x - teamDir(team) * -PENALTY.BOX_X) > (s.box.left > 0 ? 1 : 3) || s.y < RINK.bottom - 1; })) return 'not in his own box';
    // no player twice, no player gone
    const lines = game.lines[team];
    const all = lines.forwards[0].concat(lines.forwards[1], lines.defence[0], lines.defence[1]);
    const there = game.everyone.filter(function (s) { return s.team === team; }).map(function (s) { return s.entry; });
    if (all.some(function (e, i) { return all.indexOf(e) !== i; })) return 'a player is on two lines';
    if (there.some(function (e, i) { return there.indexOf(e) !== i || all.indexOf(e) < 0; })) return 'a player is there twice';
    if (offIcePlayers(team).length + 5 !== all.length) return 'the bench is wrong';
  }
  for (const p of game.penalties) if (p.left > PENALTY.TIME || p.skater.box !== p || p.more.length > 4) return 'a strange penalty';
  return '';
}

test('DELAYED PENALTY: play goes on until the team that made the foul has the puck; their goal cancels it', function () {
  const list = [];
  for (const team of [0, 1]) {
    const start = function () {
      const c = foulScene(team, Math.PI, 1.3);
      givePuckTo(c.him); game.time += 1;
      c.by.pokeBehind = true;
      judgePoke(c.by, c.him);
      return c;
    };
    let c = start();
    const mate = game.skaters.find(function (s) { return s.team !== team && s !== c.him; });
    givePuckTo(mate); updateReferee(STEP_DT);
    list.push(['the other team has it', game.phase + called(), 'livetripping' + team]);
    givePuckTo(c.by); updateReferee(STEP_DT);
    list.push(['then they get it', game.phase + ' ' + (game.whistle || {}).kind, 'whistle tripping']);
    const spot = game.whistle.spot;
    list.push(['faceoff in their end', near(spot.x, endDot(team, 1).x) && spot.x * teamDir(team) < 0, true]);
    until(function () { return game.phase === 'live'; }, 900);
    list.push(['he sits', !!c.by.box + ' ' + menOn(team) + ' ' + menOn(1 - team) + menWrong(), 'true 4 5']);
    // their goalie holds it
    c = start();
    game.puck.x = game.goalies[team].x; holdPuck(game.goalies[team]); updateReferee(STEP_DT);
    list.push(['their goalie holds it', game.phase, 'whistle']);
    // the other team scores first
    c = start();
    goalScored(1 - team);
    until(function () { return game.phase === 'live'; }, 1500);
    list.push(['a goal cancels it', menOn(0) + ' ' + menOn(1) + ' ' + called(), '5 5 nothing']);
    // the end of the period comes first
    c = start();
    game.puck.lastTeam = 1 - team;
    game.clock = 0.001; updateClock(STEP_DT);
    until(function () { return game.phase === 'live'; }, 1500);
    list.push(['the period ends first: he sits in the next one', !!c.by.box + ' ' + game.period + menWrong(), 'true 2']);
    // the other team makes a foul too
    c = start();
    callFoul('interference', c.him, c.by); updateReferee(STEP_DT);
    list.push(['both teams', game.phase + (game.whistle.calls || []).length, 'whistle2']);
    until(function () { return game.phase === 'live'; }, 900);
    list.push(['four against four', menOn(0) + ' ' + menOn(1) + menWrong(), '4 4']);
    // switched off meanwhile
    c = start();
    NHL.gameSettings.rules.penalties = false; givePuckTo(c.by); steps(2);
    list.push(['switched off', game.phase + called() + menOn(team), 'livenothing5']);
  }
  allRulesOn();
  return wantAll(list);
});

test('THE BOX: 25 seconds of play, a goal by the team with more men ends it, a goal by the short team does not; then he comes back', function () {
  const list = [];
  for (const team of [0, 1]) {
    const roles = [team === 0 ? ['LW'] : [], team === 1 ? ['LW'] : []];
    // the time: only while the puck is live
    shortMatch(31, roles[0], roles[1]);
    const him = game.everyone.find(function (s) { return s.box; });
    let live = 0;
    let bad = '';
    let jump = 0;
    let last = { x: him.x, y: him.y };
    for (let i = 0; i < 60 * 200 && him.box; i++) {
      if (game.phase === 'goal') { game.phase = 'live'; game.puck.x = 0; }   // (goals don't count here)
      if (game.phase === 'live') live++;
      steps(1);
      bad = bad || menWrong();
      if (game.phase !== 'faceoff') jump = Math.max(jump, Math.hypot(him.x - last.x, him.y - last.y));
      last = { x: him.x, y: him.y };
    }
    if (him.team === team && !bad) list.push(['seconds of play', Math.abs(live / 60 - PENALTY.TIME - PENALTY.WALK) < 0.1 || game.score.join() !== '0,0', true]);
    list.push(['nothing wrong in the box', bad, '']);
    list.push(['he walks out, no jump', jump < 0.3, true]);
    list.push(['back on the ice', menOn(team) + ' ' + (him.y < RINK.bottom), '5 true']);
    // a goal by the team with more men
    shortMatch(32, roles[0], roles[1]);
    goalScored(1 - team);
    until(function () { return game.phase === 'live'; }, 1500);
    list.push(['power play goal', menOn(team), 5]);
    // a goal by the short team
    shortMatch(33, roles[0], roles[1]);
    const left = game.penalties[0].left;
    goalScored(team);
    until(function () { return game.phase === 'live'; }, 1500);
    list.push(['short-handed goal', menOn(team) + ' ' + (left - game.penalties[0].left < 0.1), '4 true']);
  }
  // four against four: a goal ends nothing
  shortMatch(34, ['C'], ['LD']);
  goalScored(0);
  until(function () { return game.phase === 'live'; }, 1500);
  list.push(['four against four', menOn(0) + ' ' + menOn(1), '4 4']);
  // five against three: one comes back
  shortMatch(35, [], ['LD', 'C']);
  game.penalties[1].left = 5;
  goalScored(0);
  until(function () { return game.phase === 'live'; }, 1500);
  list.push(['five against three', menOn(1) + ' ' + game.penalties[0].skater.role, '4 LD']);
  allRulesOn();
  return wantAll(list);
});

test('THE BOX: somebody stands at the door: the man who comes out steps onto the ice beside him, nobody is pushed into the boards', function () {
  const list = [];
  for (const team of [0, 1]) for (const n of [1, 3]) {
    shortMatch(36, team ? [] : ['LW'], team ? ['LW'] : []);
    const him = game.penalties[0].skater;
    const door = penaltyBox(team, 0);
    const others = game.skaters.filter(function (s, i) { return i < n; });
    game.penalties[0].left = 0.01;
    let out = 0;
    let jump = 0;
    for (let i = 0; i < 110; i++) {
      if (him.box) others.forEach(function (s, k) { place(s, door.x + k * 1.1, RINK.bottom - 0.6); });
      const last = { x: him.x, y: him.y };
      place(game.puck, 0, -9);
      steps(1);
      jump = Math.max(jump, Math.hypot(him.x - last.x, him.y - last.y));
      for (const s of game.skaters) out = Math.max(out, Math.abs(s.y) + s.radius - RINK.width / 2);
    }
    list.push([n + ' at the door', !him.box + ' ' + (out < 0.05) + ' ' + (jump < 0.3) + menWrong(), 'true true true']);
  }
  allRulesOn();
  return wantAll(list);
});

test('THE BOX: never fewer than three skaters; a third penalty is served after the others; every job is taken', function () {
  const list = [];
  const want = { LW: 'C LD RD RW', C: 'C LD RD RW', RW: 'C LD LW RD', LD: 'C LD RD RW', RD: 'C LD LW RD' };
  const all = ['LW', 'C', 'RW', 'LD', 'RD'];
  for (const team of [0, 1]) {
    for (const a of all) {
      shortMatch(41, team ? [] : [a], team ? [a] : []);
      list.push([a + ' off', jobsOf(team) + menWrong(), want[a]]);
      for (const b of all) {
        if (a === b) continue;
        shortMatch(42, team ? [] : [a, b], team ? [a, b] : []);
        list.push([a + ' and ' + b + ' off', jobsOf(team) + menWrong(), 'C LD RD']);
      }
    }
    // three in a row
    shortMatch(43, team ? [] : ['C', 'LD', 'RW'], team ? ['C', 'LD', 'RW'] : []);
    list.push(['a third one', menOn(team) + ' ' + game.penalties.length + menWrong(), '3 2']);
    let steps3 = 0;
    let bad = '';
    let went = 0;
    for (let i = 0; i < 60 * 400 && game.penalties.length; i++) {
      if (game.phase === 'goal' || game.phase === 'break') { game.phase = 'live'; game.clock = 90; game.puck.x = 0; }
      game.delayed = [];   // (no more fouls)
      if (menOn(team) === 3 && game.phase === 'live') steps3++;
      if (game.phase === 'live') went++;
      steps(1);
      bad = bad || menWrong();
    }
    list.push(['the third is served too', Math.abs(went / 60 - 2 * PENALTY.TIME - PENALTY.WALK) < 0.2 && !bad, true]);
    list.push(['all back', menOn(0) + ' ' + menOn(1) + bad, '5 5']);
  }
  allRulesOn();
  return wantAll(list);
});

test('THE BOX: line changes while short: nobody twice, nobody lost, and the man from the box plays with the line that is on the ice', function () {
  const wrong = [];
  for (const roles of [['C'], ['LD'], ['LW', 'RD'], ['LD', 'RD'], ['C', 'RW']]) {
    for (const how of ['at a faceoff', 'on the fly']) {
      shortMatch(51, roles, [roles[0]]);
      const men = game.everyone.filter(function (s) { return s.box; });
      const names = men.map(function (s) { return s.entry.player.name; }).join();
      for (let k = 0; k < 2; k++) {
        requestLineChange(0, 'both', true);
        requestLineChange(1, 'both', true);
        if (how === 'at a faceoff') { startFaceoff(); until(function () { return game.phase === 'live'; }, 300); }
        for (let i = 0; i < 60 * 9; i++) {
          if (game.phase === 'goal') startFaceoff();
          game.delayed = [];
          for (const p of game.penalties) if (p.left < 5) p.left = 5;
          steps(1);
          const w = menWrong();
          if (w) { wrong.push(roles + ' ' + how + ': ' + w); break; }
        }
      }
      if (men.map(function (s) { return s.entry.player.name; }).join() !== names) wrong.push(roles + ' ' + how + ': somebody else sits in the box');
      for (const p of game.penalties.slice()) p.left = 0.01;
      steps(60);
      for (let team = 0; team < 2; team++) {
        const half = game.everyone.filter(function (s) { return s.team === team && !s.changing && isOnBenchLine(s); });
        if (game.phase === 'live' && !game.lines[team].wantF && !game.lines[team].wantD && half.length) wrong.push(roles + ' ' + how + ': ' + half.map(function (s) { return s.role; }) + ' came back with the wrong line');
      }
      if (menWrong()) wrong.push(roles + ' ' + how + ' at the end: ' + menWrong());
    }
  }
  allRulesOn();
  return [wrong.length === 0, wrong.slice(0, 3).join('; ') || '10 cases'];
});

test('YOUR man is sent off: you get another one, a centre is there for the faceoff, and you can go on playing', function () {
  const list = [];
  for (const role of ['LW', 'C', 'RW', 'LD', 'RD']) {
    refMatch(61, ['penalties'], { human: true });
    const me = game.skaters.find(function (s) { return s.team === 0 && s.role === role; });
    setControlled(me);
    callFoul('interference', me, game.skaters[5]);
    const yours = game.delayed[0].yours;
    givePuckTo(me); updateReferee(STEP_DT);
    list.push([role + ': your foul', yours + ' ' + (game.whistle || {}).yours, 'true true']);
    until(function () { return game.phase === 'faceoff'; }, 900);
    const now = game.controlled;
    list.push([role + ': you are the centre at the faceoff', now !== me && !now.box && now.roleInfo.role, 'C']);
    const keys = randomKeys(5);
    let bad = '';
    for (let i = 0; i < 60 * 30; i++) { steps(1, keys()); bad = bad || menWrong(); }
    list.push([role + ': playing on', bad, '']);
  }
  allRulesOn();
  return wantAll(list);
});

test('PENALTIES switched off in the middle: everybody comes back, whatever is going on', function () {
  const list = [];
  for (const when of ['live', 'whistle', 'faceoff', 'goal', 'break']) {
    shortMatch(71, ['C', 'LD'], ['RW']);
    if (when === 'whistle') { callFoul('tripping', game.skaters[0], game.skaters[8]); blowWhistle('goalie', endDot(1, 3), { team: 1, goalie: game.goalies[1] }); }
    if (when === 'faceoff') startFaceoff();
    if (when === 'goal') goalScored(1);
    if (when === 'break') { game.clock = 0.001; updateClock(STEP_DT); }
    const was = game.phase;
    NHL.gameSettings.rules.penalties = false;
    until(function () { return game.phase === 'live' && !game.penalties.length; }, 60 * 16);
    list.push([when, was + ' ' + game.skaters.length + ' ' + game.delayed.length + (game.skaters === game.everyone) + jobsOf(0), when + ' 10 0trueC LD LW RD RW']);
    // and on again
    NHL.gameSettings.rules.penalties = true;
    steps(120);
    list.push([when + ', on again', menWrong(), '']);
  }
  allRulesOn();
  return wantAll(list);
});

test('PENALTIES go on in the next period and in overtime, and a power play goal in overtime wins', function () {
  const list = [];
  shortMatch(81, [], ['C']);
  const p = game.penalties[0];
  steps(60);
  const left = p.left;
  game.clock = 0.001; updateClock(STEP_DT);
  list.push(['the break', game.phase, 'break']);
  steps(30);
  until(function () { return game.phase === 'live'; }, 1500);
  list.push(['the same time left', near(p.left, left, 0.05) + ' ' + menOn(1) + ' P' + game.period, 'true 4 P2']);
  game.period = CONFIG.NUM_PERIODS; game.score = [1, 1]; game.clock = 0.001; updateClock(STEP_DT);
  until(function () { return game.phase === 'live'; }, 1500);
  list.push(['overtime', game.overtime + ' ' + menOn(1), 'true 4']);
  const before = p.left;
  steps(30);
  list.push(['the clock of the penalty runs there', before - p.left > 0.4 || game.phase !== 'live', true]);
  if (game.phase === 'live') goalScored(0);
  until(function () { return game.phase === 'over'; }, 900);
  list.push(['over', game.phase, 'over']);
  // and a new match starts with everybody
  freshMatch(82);
  list.push(['a new match', game.skaters.length + menWrong() + called(), '10nothing']);
  allRulesOn();
  return wantAll(list);
});

test('POWER PLAY: one man more clearly helps, but is not a sure goal; the short team clears the puck', function () {
  const run = function (men) {
    let goals = 0;
    let against = 0;
    let clears = 0;
    for (let m = 0; m < 60; m++) {
      refMatch(500 + m, ['penalties'], { rival: NHL.RIVALS[m % 31].code, difficulty: 'medium' });
      const team = m % 2;
      if (men < 5) sendOff(1 - team, ['LW']);
      startFaceoff(endDot(1 - team, 3));
      for (let i = 0; i < 60 * 27; i++) {
        steps(1);
        if (game.phase === 'goal') { if (game.lastGoalTeam === team) goals++; else against++; break; }
        game.delayed = [];
      }
      if (men < 5 && uOf(team, game.puck.x) < 0) clears++;
    }
    return { goals: goals, against: against, clears: clears };
  };
  const up = run(4);
  const even = run(5);
  allRulesOn();
  return [up.goals > even.goals && up.goals < 36 && up.against <= even.against + 2, 'of 60: ' + up.goals + ' goals with one man more (against ' + up.against + '), ' + even.goals + ' with five each (against ' + even.against + ')'];
});

test('whole matches with random keys and every rule: always the right number of men, nobody lost, every match ends', function () {
  const wrong = [];
  const n = { penalties: 0, stops: 0, matches: 0, three: 0 };
  const count = function () { n.penalties++; };
  const stop = function () { n.stops++; };
  NHL.events.on('penalty', count);
  NHL.events.on('whistle', stop);
  for (let m = 0; m < 14; m++) {
    refMatch(9100 + m, ['goalie', 'offside', 'penalties'], { rival: NHL.RIVALS[(m * 5) % 31].code, human: true, difficulty: ['easy', 'medium', 'hard'][m % 3], pace: m % 4 === 3 ? 'arcade' : 'broadcast' });
    const keys = randomKeys(9100 + m);
    let bad = '';
    let waited = 0;
    let i = 0;
    for (; i < 60 * 60 * 20 && game.phase !== 'over' && !bad; i++) {
      const cmd = keys();
      if (m % 2) cmd.check = cmd.check || (i % 20 === 0);   // somebody who hits everything
      steps(1, cmd);
      if (game.phase !== 'over') bad = menWrong();
      if (menOn(0) === 3 || menOn(1) === 3) n.three++;
      waited = game.phase === 'live' ? 0 : waited + 1;
      if (waited > 60 * 12) bad = 'stuck in ' + game.phase;
      for (const s of game.skaters) if (!isFinite(s.x + s.y) || Math.abs(s.y) > RINK.width / 2 + 0.2) bad = 'a skater is outside';
      // a switch now and then
      if (m % 7 === 6 && i % 1500 === 1499) NHL.gameSettings.rules.penalties = !NHL.gameSettings.rules.penalties;
    }
    if (game.phase !== 'over') bad = bad || 'did not end';
    if (bad) wrong.push('match ' + m + ' step ' + i + ': ' + bad);
    n.matches++;
  }
  NHL.events.off('penalty', count);
  NHL.events.off('whistle', stop);
  allRulesOn();
  return [wrong.length === 0 && n.penalties > 14, wrong.slice(0, 3).join('; ') || n.matches + ' matches, ' + n.penalties + ' penalties, ' + n.stops + ' stops, ' + Math.round(n.three / 60) + ' s with three men'];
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
