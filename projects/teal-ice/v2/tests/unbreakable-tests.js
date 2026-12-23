// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  tests/unbreakable-tests.js
// =====================================================================
//  Tries to break the whole game, run by unbreakable-tests.html: real key
//  events, the real menus and both views. The game's own loop is stopped;
//  the tests run it by hand, so everything goes fast.
//  A headless browser can read the results from window.TEST_RESULTS.
//
//  Add a test:  test('what it checks', function () { ... return [ok, 'detail']; });
// =====================================================================

'use strict';

const TESTS = [];
function test(name, fn) { TESTS.push({ name: name, fn: fn }); }

NHL.loop.stop();
let clockMs = 1000;

// Draw n frames of 1/60 s (menus, match and picture, like the real thing)
function frames(n, ms) {
  for (let i = 0; i < n; i++) { clockMs += ms || 1000 / 60 + 0.1; NHL.loop.tick(clockMs); }
}
// Only the logic (fast). A goal replay plays while drawing, so draw there.
function quick(n) {
  for (let i = 0; i < n; i++) { if (replay.active) frames(1, 95); else simStep(); }
}
function until(done, max) {
  for (let i = 0; i < (max || 60 * 60 * 10) && !done(); i++) quick(1);
  return !!done();
}
function key(code, down, extra) {
  const e = new KeyboardEvent(down ? 'keydown' : 'keyup', Object.assign({ code: code, key: code, bubbles: true, cancelable: true }, extra));
  window.dispatchEvent(e);
  return e.defaultPrevented;
}
function tap(code) { key(code, true); frames(2); key(code, false); frames(1); }
function loseFocus() { window.dispatchEvent(new Event('blur')); frames(2); }

// A match with a person playing, puck dropped
function live(rival, seed) {
  if (typeof closeSoundMenu === 'function') closeSoundMenu();
  if (typeof closeLogoMenu === 'function') closeLogoMenu();
  releaseAllKeys();
  startGame(rival || 'LAK', seed || 5);
  endIntro();
  game.autoPlay = false;
  until(function () { return game.phase === 'live'; });
  quick(30);
}
function resume() { for (let i = 0; i < 6 && game.screen === 'play' && (game.paused || replay.free || pauseMenu.confirm); i++) tap('Escape'); }
function useView(mode) { if (NHL.views.mode !== mode) toggleView(); return NHL.views.mode === mode; }

// Anything broken? Returns '' or what is wrong.
function broken() {
  for (const b of game.skaters.concat(game.goalies, [game.puck])) {
    if (!Number.isFinite(b.x + b.y + (b.vx || 0) + (b.vy || 0))) return 'a position is not a number';
    if (Math.abs(b.x) > RINK.length / 2 + 1 || Math.abs(b.y) > RINK.width / 2 + 1) return 'somebody left the rink';
  }
  if (!Number.isFinite(game.clock)) return 'the clock is broken';
  if (game.screen === 'play' && game.skaters.indexOf(game.controlled) < 0) return 'you control nobody';
  return '';
}

// ---------------------------------------------------------------------
//  Keys at bad moments
// ---------------------------------------------------------------------
// (Has to be the first test: it looks at what the very first picture loaded)
test('no hiccup during play: the first picture loads the whole arena, a line change sends only the new shirts', function () {
  if (!useView('3d')) return [true, 'no 3D on this computer'];
  const missing = [];
  let things = 0;
  NHL.r3d.scene.traverseVisible(function (o) {
    if (!o.isMesh) return;
    things++;
    for (const m of [].concat(o.material)) {
      const how = NHL.r3d.renderer.properties.get(m);
      if (!how || !how.currentProgram) missing.push(o.parent.name || o.type);
    }
  });
  live('LAK', 5);
  const whole = modelCache.plate.texture.version;   // goes up when the whole picture of shirts is sent
  let changes = 0;
  const count = function () { changes++; };
  NHL.events.on('lineChange', count);
  requestLineChange(0, 'both', true);
  frames(60 * 8);
  NHL.events.off('lineChange', count);
  const right = game.skaters.every(function (s, i) { return modelCache.plate.who[i] === cellOwner(teamOf(s), s.player); });
  return [things > 20 && !missing.length && changes > 0 && right && modelCache.plate.texture.version === whole,
    things + ' things, not loaded: ' + (missing.join(', ') || 'none') + '; ' + changes + ' changes, shirts right: ' + right + ', whole picture sent again ' + (modelCache.plate.texture.version - whole) + ' times'];
});

test('losing the window with keys held: the match pauses and nobody keeps skating', function () {
  live();
  key('KeyD', true); key('Space', true); frames(4);
  loseFocus();
  const paused = game.paused;
  resume(); frames(5);
  return [paused && !isDown('KeyD') && game.controlled.moveX === 0, 'paused ' + paused + ', skating by himself ' + (game.controlled.moveX !== 0)];
});

test('SPACE let go during a pause, or lost with the window: no wind-up that hangs', function () {
  function windUp(how) {
    live();
    loosePuck(); givePuckTo(game.controlled); game.puck.pickupTime = -9;
    const me = game.controlled;
    key('Space', true); frames(8);
    const started = me.charging;
    if (how === 'pause') { tap('Escape'); key('Space', false); frames(2); } else loseFocus();
    resume(); frames(2);
    return started && !me.charging;
  }
  const a = windUp('pause');
  const b = windUp('focus');
  return [a && b, 'after a pause ' + (a ? 'fine' : 'hangs') + ', after losing the window ' + (b ? 'fine' : 'hangs')];
});

test('Cmd / Windows key combinations never leave a key stuck', function () {
  live();
  key('KeyA', true); frames(1);
  key('MetaLeft', true, { metaKey: true }); key('KeyS', true, { metaKey: true }); key('MetaLeft', false); frames(2);
  return [!isDown('KeyA') && !isDown('KeyS'), 'held keys: ' + ['KeyA', 'KeyS'].filter(isDown).join(' ')];
});

test('Ctrl next to SHIFT: Ctrl + S / D don\'t open browser windows in a match; in the menus they stay browser keys', function () {
  live();
  const blocked = key('KeyD', true, { ctrlKey: true });
  frames(1);
  const skates = isDown('KeyD');
  key('KeyD', false);
  tap('Escape');
  const free = !key('KeyS', true, { ctrlKey: true });
  key('KeyS', false);
  resume();
  return [blocked && skates && free, 'in a match: blocked ' + blocked + ', still skates ' + skates + '; in the menu left alone ' + free];
});

test('Q in the pause menu asks before it throws the match away', function () {
  live();
  loseFocus();
  tap('KeyQ'); tap('KeyQ');
  const asked = game.screen === 'play' && pauseMenu.confirm === 'quit';
  tap('Escape'); tap('Escape');
  const back = game.screen === 'play' && !game.paused;
  tap('Escape'); tap('KeyQ'); tap('Enter');
  return [asked && back && game.screen === 'title', 'asked ' + asked + ', Esc goes back ' + back + ', Enter quits ' + (game.screen === 'title')];
});

test('closing the tab asks first during play, not in a pause or a menu', function () {
  const asks = function () { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
  live();
  const playing = asks();
  tap('Escape');
  const paused = asks();
  goToScreen('title');
  const menu = asks();
  return [playing && !paused && !menu, 'playing ' + playing + ', paused ' + paused + ', title ' + menu];
});

test('every key at every moment (2D): the match always goes on', function () {
  useView('2d');
  const shootIn = function () {
    loosePuck();
    const p = game.puck;
    p.x = p.px = GOALS[1].lineX - 0.6; p.y = p.py = 0; p.vx = 20; p.vy = 0; p.z = 0;
    game.goalies[1].y = 5;
    until(function () { return game.phase !== 'live'; }, 300);
  };
  const moments = {
    faceoff: function () { live(); startFaceoff(); frames(2); },
    live: function () { live(); },
    goal: function () { live(); shootIn(); frames(3); },
    replay: function () { live(); shootIn(); until(function () { return replay.active; }, 600); frames(3); },
    'last second of a period': function () { live(); game.clock = 0.03; },
    'break between periods': function () { live(); game.clock = 0.02; until(function () { return game.phase === 'break'; }, 600); },
    'final horn': function () { live(); game.period = 3; game.score = [1, 0]; game.clock = 0.03; },
    'overtime goal': function () { live(); game.period = 4; game.overtime = true; game.score = [1, 1]; shootIn(); },
    'line change': function () { live(); tap('KeyX'); quick(20); },
    'pause menu': function () { live(); tap('Escape'); },
  };
  const keysToTry = ['Escape', 'KeyP', 'KeyC', 'KeyV', 'KeyX', 'KeyN', 'KeyG', 'KeyM', 'KeyO', 'KeyL', 'KeyQ', 'KeyE', 'KeyR', 'Space', 'Enter', 'Tab', 'blur'];
  const wrong = [];
  let tried = 0;
  for (const name in moments) {
    for (const code of keysToTry) {
      tried++;
      moments[name]();
      if (code === 'blur') { key('KeyD', true); loseFocus(); } else { tap(code); tap(code); }
      if (typeof closeSoundMenu === 'function') closeSoundMenu();
      if (typeof closeLogoMenu === 'function') closeLogoMenu();
      releaseAllKeys();
      resume();
      const t = game.time;
      const goesOn = until(function () { return game.screen !== 'play' || game.time > t + 1; }, 60 * 30);
      const why = broken() || (goesOn ? '' : 'stuck');
      if (why) wrong.push(name + ' + ' + code + ': ' + why);
      if (NHL.views.mode !== '2d') useView('2d');
    }
  }
  return [wrong.length === 0, tried + ' tries' + (wrong.length ? ', wrong: ' + wrong.slice(0, 5).join('; ') : '')];
});

// ---------------------------------------------------------------------
//  The first time somebody plays
// ---------------------------------------------------------------------
test('a first-time player: starts against an EASY team, sees the keys, and a new key is lit up until he tries it', function () {
  const easy = NHL.gameSettings.difficulty === 'team' && NHL.RIVALS[0].difficulty === 'EASY';
  const texts = [];
  const real = window.drawText;
  window.drawText = function (t) { texts.push(String(t)); return real.apply(null, arguments); };
  useView('2d');
  goToScreen('select'); frames(2);
  const line = texts.join(' ');
  const taught = ['WASD', 'SPACE hold', 'E pass', 'Q poke', 'R body check', 'SHIFT', 'Esc pause'].filter(function (k) { return line.indexOf(k) < 0; });
  for (const k in knownKeys) delete knownKeys[k];
  live();
  startFaceoff(); texts.length = 0; frames(2);
  const atFaceoff = texts.indexOf('skate') >= 0;
  window.drawText = real;
  until(function () { return game.phase === 'live'; });
  const before = !knownKeys.KeyR && !knownKeys.R;
  tap('KeyR');
  const after = knownKeys.R === true && !knownKeys.Q;
  return [easy && !taught.length && atFaceoff && before && after,
    'easy first rival ' + easy + ', missing on the team screen: ' + (taught.join(', ') || 'nothing') + ', strip at the faceoff ' + atFaceoff + ', R learned ' + after];
});

test('a short note (graphics, camera) never covers the keys on the team screen or the FACEOFF bar', function () {
  const at = [];
  const real = window.drawText;
  window.drawText = function (t, x, y) { if (t === 'TEST NOTE') at.push(y); return real.apply(null, arguments); };
  const noteY = function () { at.length = 0; showNote('TEST NOTE'); frames(1); NHL.views.noteTimer = 0; return at[0]; };
  const has3d = useView('3d');
  goToScreen('select'); frames(2);
  const team = noteY();
  live(); startFaceoff(); frames(1);
  const faceoff = noteY();
  window.drawText = real;
  return [team - 20 > 660 && (!has3d || faceoff + 20 < 100), 'height on the screen: teams ' + team + ', faceoff ' + faceoff];
});

test('a tap on SPACE instead of holding it: the game says so, twice at most', function () {
  live();
  let said = 0;
  let taps = 0;
  const count = function (e) { if (e.team === 0 && e.power < AIM.TAP) taps++; };
  NHL.events.on('shot', count);
  for (let i = 0; i < 8 && taps < 4; i++) {
    until(function () { return game.phase === 'live'; });
    quick(60);
    until(function () { return game.phase === 'live'; });
    loosePuck(); givePuckTo(game.controlled); game.puck.pickupTime = -9;
    why.timer = 0; why.id = '';
    key('Space', true); quick(1); key('Space', false); quick(2);
    if (why.id === 'tap') said++;
  }
  return [taps >= 4 && said === 2, 'said ' + said + ' times in ' + taps + ' taps'];
});

// ---------------------------------------------------------------------
//  Smooth to watch (one minute of a match, every frame looked at)
// ---------------------------------------------------------------------
test('nothing jumps in the picture: the puck slides onto a blade, bodies turn instead of snapping round', function () {
  useView('2d');
  live('EDM', 21);
  game.autoPlay = true;
  let puckJump = 0;
  let turn = 0;
  let last = null;
  let pickups = 0;
  const count = function () { pickups++; };
  NHL.events.on('pickup', count);
  for (let i = 0; i < 60 * 60; i++) {
    frames(1);
    if (game.phase !== 'live' || replay.active) { last = null; continue; }
    const p = smoothPuck(NHL.loop.state.accumulator / NHL.loop.STEP);   // exactly where it was drawn
    const v = Math.hypot(game.puck.vx, game.puck.vy);
    const f = game.skaters.map(smoothFacing);
    if (last) {
      puckJump = Math.max(puckJump, Math.hypot(p.x - last.x, p.y - last.y) - Math.max(v, last.v) / 60);
      f.forEach(function (a, k) { turn = Math.max(turn, Math.abs(wrapAngle(a - last.f[k]))); });
    }
    last = { x: p.x, y: p.y, v: v, f: f };
  }
  return [pickups > 15 && puckJump < 0.65 && turn < 0.3, pickups + ' pickups, biggest puck jump ' + puckJump.toFixed(2) + ' m, biggest turn in one frame ' + Math.round(turn * 57.3) + ' degrees'];
});

test('BEHIND PLAYER: when control jumps across the rink the camera glides there', function () {
  if (!useView('3d')) return [true, 'no 3D on this computer'];
  NHL.gameSettings.camera = 'behind';
  live();
  loosePuck();
  const mine = game.skaters.filter(function (s) { return s.team === 0; });
  mine[0].x = mine[0].px = 14; mine[0].y = mine[0].py = 8;
  mine[1].x = mine[1].px = -4; mine[1].y = mine[1].py = -8;
  givePuckTo(mine[0]); frames(60);
  const cam = NHL.r3d.camera.position;
  mine[1].x = mine[1].px = cam.x - 6; mine[1].y = mine[1].py = -8;
  loosePuck(); givePuckTo(mine[1]);
  let step = 0;
  let there = -1;
  let old = { x: cam.x, z: cam.z };
  for (let i = 0; i < 60; i++) {
    game.puck.carrier = mine[1];
    frames(1);
    step = Math.max(step, Math.hypot(cam.x - old.x, cam.z - old.z));
    old = { x: cam.x, z: cam.z };
    const at = projectToScreen(mine[1].x, mine[1].y, 0.9);
    if (there < 0 && !at.behind && Math.abs(at.x - 640) < 640 && Math.abs(at.y - 360) < 360) there = i;
  }
  NHL.gameSettings.camera = 'tv';
  return [step < 2 && there >= 0 && there < 30, 'biggest step ' + step.toFixed(2) + ' m per frame, you are in the picture after ' + (there / 60).toFixed(2) + ' s'];
});

test('a key press shows something at once: pass, shot, poke, body check', function () {
  useView('2d');
  const slow = [];
  function react(name, code, hasPuck, seen) {
    live();
    loosePuck();
    const me = game.controlled;
    const him = game.skaters.find(function (s) { return s.team === 1; });
    if (hasPuck) givePuckTo(me);
    else { him.x = him.px = me.x + 1.7; him.y = him.py = me.y; me.facing = me.pfacing = 0; givePuckTo(him); setControlled(me); }
    game.puck.pickupTime = -9;
    frames(2);
    key(code, true);
    if (code === 'Space') { frames(10); key(code, false); }
    let n = 0;
    while (n < 20 && !seen(me)) { frames(1); n++; }
    key(code, false);
    if (n > 3) slow.push(name + ' ' + n + ' frames');
  }
  react('pass', 'KeyE', true, function (me) { return game.puck.carrier !== me; });
  react('shot', 'Space', true, function (me) { return game.puck.carrier !== me; });
  react('poke', 'KeyQ', false, function (me) { return me.pokeTimer > 0; });
  react('check', 'KeyR', false, function (me) { return me.checkTimer > 0 || me.checkCooldown > 0; });
  return [slow.length === 0, slow.join(', ') || 'all within 3 frames (0.05 s)'];
});

// ---------------------------------------------------------------------
//  Settings, storage, window
// ---------------------------------------------------------------------
test('every camera with every speed, difficulty and strategy, changed during one match', function () {
  live('EDM', 9);
  let n = 0;
  let wrong = '';
  const views = [['2d', 'tv'], ['3d', 'tv'], ['3d', 'behind'], ['3d', 'overhead']];
  for (const v of views) {
    if (v[0] === '3d' && !useView('3d')) continue;
    if (v[0] === '2d') useView('2d');
    NHL.gameSettings.camera = v[1];
    for (const pace of PACE_ORDER) for (const level of DIFFICULTY_ORDER) for (const plan of STRATEGY_ORDER) {
      setGameSpeed(pace); setDifficulty(level); NHL.gameSettings.strategy = plan;
      if (game.screen !== 'play') live('EDM', 9);
      quick(8); frames(1); n++;
      wrong = wrong || (broken() && v.join(' ') + ' ' + pace + ' ' + level + ' ' + plan + ': ' + broken());
    }
  }
  setGameSpeed('broadcast'); setDifficulty('team'); NHL.gameSettings.strategy = 'balanced'; NHL.gameSettings.camera = 'tv';
  return [!wrong, n + ' combinations' + (wrong ? ', ' + wrong : '')];
});

test('saved settings blocked, full or full of rubbish: the game starts with its normal settings', function () {
  const seen = [];
  for (const mode of ['blocked', 'full', 'rubbish']) {
    const keep = Object.assign({}, fakeStore.data);
    fakeStore.mode = mode === 'rubbish' ? 'ok' : mode;
    if (mode === 'rubbish') {
      for (const k of [PACE_SAVE_KEY, DIFFICULTY_SAVE_KEY, AUTOLINES_SAVE_KEY, STRATEGY_SAVE_KEY, CAMERA_SAVE_KEY, HINTS_SAVE_KEY, MINIMAP.SAVE_KEY]) fakeStore.data[k] = '??';
      fakeStore.data[MIX.SAVE_KEY] = '{"master": "loud", "sfx"';
    }
    loadGameSettings(); loadVolumes(); loadMinimapChoice();
    setDifficulty('easy'); setDifficulty('team'); saveVolumes(); toggleMinimap(); toggleMinimap(); toggleView(); toggleView();
    live(); frames(3);
    const ok = !!PACES[NHL.gameSettings.pace] && !broken() && audio.volumes.master >= 0;
    seen.push(mode + ' ' + (ok ? 'fine' : 'BROKEN'));
    fakeStore.mode = 'ok';
    fakeStore.data = keep;
  }
  return [seen.join().indexOf('BROKEN') < 0, seen.join(', ')];
});

test('strange window sizes: the picture keeps its shape, and comes back after size zero', function () {
  const w0 = Object.getOwnPropertyDescriptor(window, 'innerWidth');
  const h0 = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  const stage = document.getElementById('stage');
  const wrong = [];
  live();
  for (const size of [[320, 240], [200, 900], [1920, 300], [3000, 1700], [0, 0], [1280, 720]]) {
    Object.defineProperty(window, 'innerWidth', { value: size[0], configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: size[1], configurable: true });
    window.dispatchEvent(new Event('resize'));
    frames(2);
    const w = parseFloat(stage.style.width);
    const h = parseFloat(stage.style.height);
    if (w > size[0] || h > size[1] || (h > 20 && Math.abs(w / h - 16 / 9) > 0.03) || (size[0] === 1280 && w !== 1280)) wrong.push(size.join('x') + ' -> ' + w + 'x' + h);
  }
  Object.defineProperty(window, 'innerWidth', w0);
  Object.defineProperty(window, 'innerHeight', h0);
  window.dispatchEvent(new Event('resize'));
  return [wrong.length === 0, wrong.join('; ') || '6 sizes'];
});

// ---------------------------------------------------------------------
//  The 3D picture, and long evenings
// ---------------------------------------------------------------------
test('the laptop drops the 3D picture: pause, Classic 2D takes over, and 3D returns by itself', function () {
  if (!useView('3d')) return [true, 'no 3D on this computer: nothing to lose'];
  live();
  frames(2);
  NHL.r3d.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  frames(2);
  const safe = game.paused && NHL.views.mode === '2d';
  resume();
  const t = game.time;
  frames(20);
  const plays = game.time > t;
  tap('KeyV'); tap('KeyV');
  const stays = NHL.views.mode === '2d';
  // (only a pretend loss: put the graphics card back to how a new one starts)
  const gl = NHL.r3d.renderer.getContext();
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  NHL.r3d.canvas.dispatchEvent(new Event('webglcontextrestored'));
  frames(3);
  return [safe && plays && stays && NHL.views.mode === '3d' && !broken(),
    'paused in 2D ' + safe + ', playable ' + plays + ', V doesn\'t go dark ' + stays + ', back in 3D ' + (NHL.views.mode === '3d')];
});

test('match after match against different teams: nothing piles up', function () {
  const has3d = useView('3d');
  const info = has3d ? NHL.r3d.renderer.info.memory : { geometries: 0, textures: 0 };
  const count = function () { return { g: info.geometries, t: info.textures, d: document.getElementsByTagName('*').length }; };
  // Some things are only sent to the graphics card the first time they are
  // seen. Show everything once, so that only real growth is counted.
  const showAll = function () {
    if (!has3d) return;
    const hidden = [];
    NHL.r3d.scene.traverse(function (o) {
      if (!o.visible || o.frustumCulled) hidden.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    NHL.r3d.renderer.render(NHL.r3d.scene, NHL.r3d.camera);
    hidden.forEach(function (h) { h[0].visible = h[1]; h[0].frustumCulled = h[2]; });
  };
  let first = null;
  let wrong = '';
  const n = 8;
  for (let i = 0; i < n; i++) {
    live(NHL.RIVALS[(i * 5) % NHL.RIVALS.length].code, 40 + i);
    quick(300); frames(2);
    game.period = 3; game.score = [2, 1]; game.clock = 0.05;
    if (!until(function () { return game.screen === 'end'; }, 3000)) wrong = 'match ' + i + ' never ends';
    frames(3);
    wrong = wrong || broken();
    if (i === 1) { live('LAK', 5); frames(2); showAll(); first = count(); }
  }
  live('LAK', 5); frames(2); showAll();
  const last = count();
  return [!wrong && last.g <= first.g && last.t <= first.t && last.d <= first.d,
    wrong || n + ' matches; 3D shapes ' + first.g + ' -> ' + last.g + ', pictures ' + first.t + ' -> ' + last.t];
});

// ---------------------------------------------------------------------
//  Run them all (after the page has shown itself once)
// ---------------------------------------------------------------------
setTimeout(function runAll() {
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
      detail = 'crashed: ' + (err && err.stack ? err.stack.split('\n').slice(0, 2).join(' ') : err);
    }
    if (!ok) failed += 1;
    results.push({ name: t.name, ok: ok, detail: detail });
    const li = document.createElement('li');
    li.className = ok ? 'pass' : 'fail';
    li.textContent = (ok ? 'PASS  ' : 'FAIL  ') + t.name + (detail ? '  (' + detail + ')' : '');
    list.appendChild(li);
  }
  goToScreen('title');
  frames(2);
  const summary = document.getElementById('summary');
  summary.textContent = (TESTS.length - failed) + ' of ' + TESTS.length + ' tests passed';
  summary.className = failed ? 'fail' : 'pass';
  window.TEST_RESULTS = { total: TESTS.length, failed: failed, results: results };
}, 50);
