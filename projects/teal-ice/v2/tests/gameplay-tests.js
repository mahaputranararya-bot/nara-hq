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
    for (let k = 0; k < 4; k++) { freshMatch(40 + k, { rival: 'CHI', difficulty: level }); steps(60 * 120); }
    NHL.events.off('bodyCheck', fn);
    return n;
  }
  count[0] = run('easy');
  count[1] = run('hard');
  freshMatch(1);
  return [count[1] > count[0] && count[0] > 0, 'rival hits in 4 x 2 min: EASY ' + count[0] + ', HARD ' + count[1]];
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
