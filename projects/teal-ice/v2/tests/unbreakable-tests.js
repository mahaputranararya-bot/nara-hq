// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  tests/unbreakable-tests.js
// =====================================================================
//  Tries to break the whole game, run by unbreakable-tests.html: real key
//  and mouse events, the real menus and both views. The game's own loop is stopped;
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
  const right = game.everyone.every(function (s, i) { return modelCache.plate.who[i] === cellOwner(teamOf(s), s.player); });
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
//  The mouse (ui/mouse.js): real mouse messages, on what is really drawn
// ---------------------------------------------------------------------
const realSize = { w: Object.getOwnPropertyDescriptor(window, 'innerWidth'), h: Object.getOwnPropertyDescriptor(window, 'innerHeight') };
function setWindow(w, h) {
  Object.defineProperty(window, 'innerWidth', w ? { value: w, configurable: true } : realSize.w);
  Object.defineProperty(window, 'innerHeight', w ? { value: h, configurable: true } : realSize.h);
  window.dispatchEvent(new Event('resize'));
  frames(2);
}
// Send a mouse message to a place in the game's 1280 x 720 picture
function mouseTo(x, y, type, extra) {
  const place = function () {
    const box = canvas.getBoundingClientRect();
    return { clientX: box.left + x / VIEW_W * box.width, clientY: box.top + y / VIEW_H * box.height };
  };
  let at = place();
  if (!document.elementFromPoint(at.clientX, at.clientY)) {   // this test page scrolls: bring the place into view
    window.scrollBy(at.clientX - document.documentElement.clientWidth / 2, at.clientY - document.documentElement.clientHeight / 2);
    at = place();
  }
  const what = document.elementFromPoint(at.clientX, at.clientY) || document.body;   // (the page decides what is there)
  const Kind = type === 'wheel' ? WheelEvent : MouseEvent;
  what.dispatchEvent(new Kind(type || 'mousemove', Object.assign({ bubbles: true, cancelable: true, button: 0 }, at, extra)));
}
function areaOf(id) {
  const a = mouse.areas.find(function (q) { return q.id === id; });
  return a ? { x: (a.left + a.right) / 2, y: (a.top + a.bottom) / 2, w: a.right - a.left } : null;
}
let missed = [];
function clickAt(x, y) {
  mouseTo(x, y); frames(1);
  mouseTo(x, y, 'mousedown', { buttons: 1 }); frames(1);
  mouseTo(x, y, 'mouseup'); frames(2);
}
// side: -1 = the left half, 1 = the right half
function clickOn(id, side) {
  const a = areaOf(id);
  if (!a) { missed.push(id + ' is not there on ' + game.screen + '/' + pauseMenu.page); return; }
  clickAt(a.x + (side || 0) * a.w / 4, a.y);
}
function closePanel(menu) {
  if (!menu.open) { missed.push('a panel did not open'); return; }
  menu.panel.querySelector('.sound-close').click();
  frames(2);
}
function need(ok, what) { if (!ok) missed.push(what); }

// Every screen, in and out again, with nothing but the mouse
function mouseWalk(threeD) {
  releaseAllKeys(); closeSoundMenu(); closeLogoMenu();
  goToScreen('title'); frames(2);
  clickOn('credits'); need(game.screen === 'credits', 'credits');
  clickOn('back'); need(game.screen === 'title', 'back from the credits');
  clickOn('sounds'); closePanel(soundMenu);
  clickOn('logos'); closePanel(logoMenu);
  clickOn('play'); need(game.screen === 'select', 'to the rivals');
  clickOn('back'); need(game.screen === 'title', 'back from the rivals');
  clickOn('play');
  game.selectIndex = 0; selectView.byHand = false; frames(30);
  mouseTo(300, 300); mouseTo(300, 300, 'wheel', { deltaY: 300 }); frames(30);
  need(selectView.scroll > 200 && game.selectIndex === 0, 'the wheel scrolls the rivals and keeps the choice');
  clickOn('team20'); need(game.selectIndex === 20 && game.screen === 'select', 'a click chooses a rival');
  clickOn('team20'); need(game.screen === 'play' && game.teams[1].code === NHL.RIVALS[20].code, 'a second click plays');
  if (threeD) { need(introActive(), 'the intro'); frames(30); clickOn('skip'); need(!introActive(), 'SKIP the intro'); }
  until(function () { return game.phase === 'live'; }); quick(90); frames(1);
  mouseTo(500, 400); frames(1);
  clickOn('pause'); need(game.paused, 'the pause button');
  frames(15);
  clickOn('item1'); need(pauseMenu.page === 'settings', 'settings');
  SETTINGS_ITEMS.forEach(function (item, i) {
    if (item.id === 'soundmenu') { clickOn('item' + i); closePanel(soundMenu); return; }
    if (item.id === 'rules') {
      clickOn('item' + i); need(pauseMenu.page === 'rules', 'rules');
      RULE_LIST.forEach(function (rule, k) {
        const on = ruleOn(rule.name);
        clickOn('item' + k); need(ruleOn(rule.name) !== on, 'rule ' + rule.label);
        clickOn('item' + k, -1); need(ruleOn(rule.name) === on, 'rule ' + rule.label + ' back');
      });
      clickOn('back'); need(pauseMenu.page === 'settings', 'back from the rules');
      return;
    }
    if (item.id === 'graphics' && threeD) return;   // (building the other levels takes long: tested by hand)
    const was = item.value();
    clickOn('item' + i, 1); const next = item.value();
    clickOn('item' + i, -1); need(next !== was && item.value() === was, 'setting ' + item.label + ': ' + was + ' > ' + next + ' > ' + item.value());
  });
  clickOn('back'); need(pauseMenu.page === 'main', 'back from the settings');
  clickOn('item2'); need(pauseMenu.page === 'lines', 'lines');
  clickOn('item1'); need(game.lines[0].wantF, 'change lines now');
  clickOn('item2', 1); need(NHL.gameSettings.strategy === 'attack', 'strategy, right half');
  clickOn('item2', -1); need(NHL.gameSettings.strategy === 'balanced', 'strategy, left half');
  clickOn('back');
  clickOn('item4'); need(pauseMenu.page === 'controls', 'controls'); clickOn('back');
  clickOn('item3'); need(replay.free, 'instant replay');
  clickOn('play'); need(!replay.playing, 'replay: pause');
  clickOn('timeline'); need(Math.abs(replay.t / freeReplayLength() - 0.5) < 0.03, 'replay: the timeline');
  const t = replay.t; clickOn('stepon'); need(replay.t > t, 'replay: a step');
  clickOn('speed2'); need(replay.speedIndex === 2, 'replay: the speed');
  clickOn('rewind'); need(replay.backwards && replay.playing, 'replay: rewind');
  const yaw = freeCam.yaw;
  mouseTo(500, 300); mouseTo(500, 300, 'mousedown', { buttons: 1 }); mouseTo(620, 300, 'mousemove', { buttons: 1 }); mouseTo(620, 300, 'mouseup'); frames(1);
  need(freeCam.yaw !== yaw && !freeCam.dragging, 'replay: dragging turns the camera');
  clickOn('exit'); need(!replay.free && game.paused, 'replay: exit');
  frames(15);
  clickOn('item5'); need(pauseMenu.confirm === 'restart', 'restart asks');
  clickOn('no'); need(!pauseMenu.confirm && game.paused, 'NO');
  game.score = [3, 1];
  clickOn('item5'); clickOn('yes'); need(game.screen === 'play' && !game.paused && game.score[0] === 0, 'YES, RESTART');
  if (threeD) { frames(30); clickOn('skip'); }
  until(function () { return game.phase === 'live'; });
  game.clock = 0.02; until(function () { return game.phase === 'break'; }, 600); mouseTo(400, 200); frames(2);
  clickOn('nextperiod'); need(game.phase === 'faceoff' && game.period === 2, 'NEXT PERIOD');
  mouseTo(405, 205); frames(1);
  clickOn('pause'); frames(15); clickOn('item0'); need(!game.paused, 'RESUME');
  mouseTo(410, 205); frames(1);
  clickOn('pause'); frames(15); clickOn('item6'); need(pauseMenu.confirm === 'quit', 'quit asks');
  clickOn('yes'); need(game.screen === 'title', 'YES, QUIT');
  live(); game.period = 3; game.score = [1, 0]; game.clock = 0.02; until(function () { return game.screen === 'end'; }, 1200);
  frames(70); clickOn('title'); need(game.screen === 'title', 'the final score');
}

test('the mouse alone reaches and leaves every screen, in 3D and Classic 2D, in three window sizes', function () {
  missed = [];
  const done = [];
  for (const view of ['2d', '3d']) {
    if (!useView(view)) continue;
    for (const size of [[800, 450], [400, 620], [900, 260]]) {
      setWindow(size[0], size[1]);
      mouseWalk(view === '3d');
      done.push(view + ' ' + size.join('x') + (missed.length ? ' (wrong: ' + missed.slice(0, 4).join('; ') + ')' : ''));
      if (missed.length) break;
    }
  }
  setWindow();
  return [missed.length === 0, done.join(', ')];
});

test('one stray click never throws a match away, and a click on the ice does nothing', function () {
  useView('2d');
  const wrong = [];
  live(); mouseTo(640, 400); frames(1);
  for (const p of [[640, 400], [200, 300], [1000, 600]]) clickAt(p[0], p[1]);
  if (game.paused || game.screen !== 'play') wrong.push('a click on the ice did something');
  tap('Escape'); frames(15);
  const quit = areaOf('item6');
  for (let i = 0; i < 4; i++) { mouseTo(quit.x, quit.y, 'mousedown', { buttons: 1 }); mouseTo(quit.x, quit.y, 'mouseup'); frames(1); }
  if (game.screen !== 'play' || pauseMenu.confirm !== 'quit') wrong.push('fast clicks on QUIT');
  // Everywhere on the "are you sure?" picture except on the two buttons
  const yes = mouse.areas.find(function (a) { return a.id === 'yes'; });
  for (let x = 20; x < VIEW_W; x += 60) for (let y = 20; y < VIEW_H; y += 40) {
    if (areaAt(x, y)) continue;
    clickAt(x, y);
    if (pauseMenu.confirm !== 'quit') { wrong.push('a click at ' + x + ', ' + y); pauseMenu.confirm = 'quit'; frames(1); }
  }
  // Down on YES but let go somewhere else: changed your mind
  mouseTo(yes.left + 9, yes.top + 9, 'mousedown', { buttons: 1 }); frames(1); mouseTo(640, 650, 'mouseup'); frames(2);
  if (game.screen !== 'play') wrong.push('let go next to YES');
  tap('Escape'); resume();
  return [wrong.length === 0, wrong.join('; ') || 'match kept'];
});

test('a mouse that lies still never takes the choice away from the arrow keys', function () {
  useView('2d');
  live(); tap('Escape'); frames(15);
  const line = areaOf('item3');
  mouseTo(line.x, line.y); frames(2);
  const byMouse = pauseMenu.index === 3;
  tap('KeyS'); tap('KeyS'); frames(20);
  mouseTo(line.x, line.y); frames(3);   // browsers repeat the message without a movement
  const kept = pauseMenu.index === 5;
  mouseTo(line.x + 4, line.y); frames(2);
  const again = pauseMenu.index === 3;
  // A click counts where the mouse is, whatever the keys chose
  tap('KeyW'); clickAt(line.x + 4, line.y);
  const right = replay.free;
  resume();
  return [byMouse && kept && again && right, 'moving chooses ' + byMouse + ', the keys keep their choice ' + kept + ', moving again ' + again + ', a click counts where the mouse is ' + right];
});

test('the cursor hides during play and comes back; the mouse never changes the match', function () {
  useView('2d');
  live('EDM', 77); mouseTo(640, 400); frames(2);
  const seen = document.body.style.cursor !== 'none' && !!areaOf('pause');
  frames(150);
  const hidden = document.body.style.cursor === 'none' && !areaOf('pause');
  mouseTo(660, 400); frames(1);
  const back = document.body.style.cursor !== 'none' && !!areaOf('pause');
  const play = function (withMouse) {
    startMatch('EDM', 78); goToScreen('play'); startFaceoff(); game.autoPlay = false;
    for (let i = 0; i < 900; i++) {
      if (withMouse) { mouseTo(200 + i % 700, 200 + i % 300); if (i % 7 === 0) mouseTo(300, 300, 'mousedown', { buttons: 1 }); if (i % 7 === 2) mouseTo(300, 300, 'mouseup'); }
      simStep();   // (exactly 900 steps, both times)
      drawFrame(0.5, 1 / 60);
    }
    return JSON.stringify([game.time, game.puck.x, game.puck.y, game.skaters.map(function (s) { return [s.x, s.y]; }), NHL.rng.state]);
  };
  const a = play(false);
  const b = play(true);
  return [seen && hidden && back && a === b, 'shows ' + seen + ', hides ' + hidden + ', back ' + back + ', same match ' + (a === b)];
});

// ---------------------------------------------------------------------
//  The new player models (CONFIG.NEW_SKATER): everybody is new, the old ones are still there
// ---------------------------------------------------------------------
test('everybody is a new model, follows every move, holds his stick and never changes the match; the old models come back with the switch', function () {
  const all = CONFIG.NEW_SKATER === 'all';
  if (!useView('3d')) return [all, 'no 3D here'];
  let wrong = '';
  let worstHand = 0;
  const at = new THREE.Vector3();
  const spot = new THREE.Vector3();
  // Where a bone took its joint, read back from the bone picture
  const boneSpot = function (row, name) {
    const p = spot.setFromMatrixPosition(skinRest.bone[name]);
    const k = (row * SKIN_BONES.length + SKIN_BONE[name]) * 12;
    const b = skins3d.bones.data;
    return at.set(b[k] * p.x + b[k + 1] * p.y + b[k + 2] * p.z + b[k + 3], b[k + 4] * p.x + b[k + 5] * p.y + b[k + 6] * p.z + b[k + 7], b[k + 8] * p.x + b[k + 9] * p.y + b[k + 10] * p.z + b[k + 11]);
  };
  const look = function () {
    for (const one of skins3d.list) {
      const rig = one.shape.userData.rig;
      if (one.goalie) continue;   // (the next test looks at the goalies)
      for (const name of SKIN_BONES) {
        if (name === 'blade') continue;   // (only a goalie's stick has this bone)
        const d = boneSpot(one.row, name).distanceTo(one.shape.position);
        if (!(d < 2.6)) wrong = wrong || name + ' of player ' + one.row + ' is ' + d + ' m away';
      }
      // the top hand is on the stick (its middle is where the stick turns)
      const hand = boneSpot(one.row, 'handR').clone().distanceTo(spot.setFromMatrixPosition(rig.stick.matrixWorld));
      if (!one.shape.userData.bench) worstHand = Math.max(worstHand, hand);
    }
  };
  const play = function (kind) {
    CONFIG.NEW_SKATER = kind;
    live('EDM', 91);
    game.autoPlay = true;
    for (let i = 0; i < 50; i++) { for (let k = 0; k < 60; k++) simStep(); drawFrame(0.5, 1 / 60); look(); }
    drawFrame(0.5, 1 / 60); drawFrame(0.5, 1 / 60); drawFrame(0.5, 1 / 60);   // (a line change is painted within a few pictures)
    const count = skins3d.list.length;
    if (kind === 'one' && count !== 1) wrong = wrong || 'one: ' + count + ' new skaters';
    if (kind === 'all' && skins3d.onIce !== game.everyone.length + game.goalies.length) wrong = wrong || 'all: ' + skins3d.onIce + ' players (all ten and both goalies are drawn, also a man in the penalty box)';
    if (kind === 'off' && count) wrong = wrong || 'off: ' + count + ' new players';
    // after line changes everybody wears his own number and face
    if (kind === 'all') game.everyone.forEach(function (s, i) { if (skins3d.kit.who[i].indexOf(cellOwner(teamOf(s), s.player)) !== 0) wrong = wrong || 'player ' + i + ' has somebody else\'s face'; });
    return JSON.stringify([game.time, game.score, game.puck.x, game.puck.y, game.skaters.map(function (s) { return [s.x, s.y, s.player.number]; }), NHL.rng.state]);
  };
  const a = play('off');
  const b = play('one');
  const c = play('all');
  CONFIG.NEW_SKATER = 'off';
  drawFrame(0.5, 1 / 60);
  const gone = skins3d.list.length === 0 && players3d.goalies.every(function (g) { return !g.userData.newGoalie; });
  CONFIG.NEW_SKATER = 'all';
  drawFrame(0.5, 1 / 60);
  const back = skins3d.list.length >= game.everyone.length + game.goalies.length;
  useView('2d');
  return [all && !wrong && !broken() && a === b && a === c && gone && back && worstHand < 0.05,
    'default all ' + all + ', same match ' + (a === b && a === c) + ', hand to stick at most ' + (worstHand * 100).toFixed(1) + ' cm, old models with the switch ' + gone + ', and new again ' + back + (wrong ? ', ' + wrong : '')];
});

test('the new goalie: pads never through the ice or each other, saves the puck where you see him, the caught puck in his glove', function () {
  if (!useView('3d')) return [true, 'no 3D here'];
  live('EDM', 17);
  game.autoPlay = true;
  drawFrame(1, 1 / 60);
  // Points all over the outside of a leg pad (the left one is the mirror image of the right one)
  const net = sculpt(padClay, [-0.04, GEAR.PAD_LOW - 0.02, -0.17], [0.2, GEAR.PAD_TOP + 0.02, 0.17], 0.04).points;
  const v = new THREE.Vector3();
  const back = new THREE.Quaternion();
  let wrong = '';
  let lowest = 9;
  let apart = 9;
  let down = 0;
  let saves = 0;
  let worstSave = 0;
  let caught = 0;
  let worstCatch = 0;
  const pads = function (G) {
    back.copy(G.legs[1].shin).invert();
    for (let i = 0; i < net.length; i += 9) {
      v.set(net[i], net[i + 1], net[i + 2]).applyQuaternion(G.legs[1].shin).add(G.legs[1].knee);
      lowest = Math.min(lowest, v.y);
      v.set(net[i], net[i + 1], -net[i + 2]).applyQuaternion(G.legs[0].shin).add(G.legs[0].knee);
      lowest = Math.min(lowest, v.y);
      v.sub(G.legs[1].knee).applyQuaternion(back);
      apart = Math.min(apart, padClay(v.x, v.y, v.z));
    }
  };
  // How far is a spot from the goalie you SEE? (metres to the nearest part of him; he stands at 0, looks along +x)
  const glove = trapperClay(0.02);
  const from = function (p, q, shape, mirrored) {
    v.copy(spot).sub(p).applyQuaternion(back.copy(q).invert());
    return shape(v.x, v.y, mirrored ? -v.z : v.z);
  };
  const awayFrom = function (G) {
    const waist = new THREE.Vector3(0, 0.12, 0).applyQuaternion(G.hipsQ).add(G.hips);
    const arm = function (hand, side) { return clayLimb(spot.x, spot.y, spot.z, [waist.x + 0.2, waist.y + 0.42, 0.28 * side], hand.toArray(), 0.1, 0.07); };
    return Math.min(
      from(G.legs[0].knee, G.legs[0].shin, padClay, true),
      from(G.legs[1].knee, G.legs[1].shin, padClay),
      from(G.glove, G.gloveQ, glove),
      from(G.block, G.blockQ, function (x, y, z) { return Math.min(blockerClay(x, y, z), clayBox(x, y, z, 0, -0.35, 0, 0.012, 0.33, 0.044, 0.01)); }),
      from(G.blade, G.bladeQ, function (x, y, z) { return clayBox(x, y, z, 0, 0.045, -0.17, 0.02, 0.045, 0.2, 0.01); }),
      from(waist, G.torsoQ, function (x, y, z) { return clayLimb(x, y, z, [0, 0, 0], [0.02, 0.5, 0], 0.21, 0.24); }),
      arm(G.glove, -1), arm(G.block, 1));
  };
  // At a save in front of him the puck has to be at one of those parts
  // (from behind the game stops the puck a little sooner: his circle is wider than his back)
  const spot = new THREE.Vector3();
  const onSave = function (e) {
    const g = e.goalie;
    if (typeof e.height !== 'number') return;
    const G = players3d.goalies[game.goalies.indexOf(g)].userData.anim.gk;
    const f = g.facing + G.square;
    const dx = game.puck.x - g.x;
    const dy = game.puck.y - g.y;
    spot.set(dx * Math.cos(f) + dy * Math.sin(f), e.height + 0.03, -dx * Math.sin(f) + dy * Math.cos(f));
    if (spot.x < 0.1) return;
    saves += 1;
    worstSave = Math.max(worstSave, awayFrom(G));
  };
  NHL.events.on('save', onSave);
  const held = new THREE.Vector3();
  // First eight minutes of a match, then 60 high shots, left and right of him
  for (let i = 0; i < 60 * 60 * 8 + 60 * 60; i++) {
    if (replay.active) endReplay();
    const shot = i - 60 * 60 * 8;
    if (game.screen !== 'play' || shot === 0) { live('EDM', 18 + i); game.autoPlay = true; drawFrame(1, 1 / 60); }   // (the match was over)
    if (shot >= 0 && shot % 60 === 0) {
      if (game.phase !== 'live') { startFaceoff(); dropThePuck(); }
      const g = game.goalies[0];
      const p = game.puck;
      const o = GOALS[0].opens;
      game.skaters.forEach(function (s, k) { s.x = s.px = g.x + o * 30; s.y = s.py = -10 + k * 2; s.vx = s.vy = 0; });
      loosePuck();
      p.x = p.px = g.x + o * 5; p.y = p.py = g.y; p.z = 0.8;
      p.vx = -o * 30; p.vy = (shot / 60 % 2 ? 1 : -1) * 6 * (0.3 + 0.03 * (shot / 60 % 8)); p.vz = 2;
    }
    simStep();
    updateSmooth(1, 1 / 60);
    updatePlayers3d(1, 1 / 60);
    for (const one of skins3d.list) {
      if (!one.goalie || one.shape.userData.bench) continue;
      const G = one.shape.userData.anim.gk;
      for (const k of [G.hips.x, G.hips.y, G.glove.y, G.block.y, G.blade.y]) if (!isFinite(k)) wrong = wrong || 'a goalie is nowhere';
      if (i % 4 === 0) pads(G);
    }
    if (game.goalies.some(function (g) { return g.down > 0.9; })) down += 1;
    if (gloveHoldsPuck(held)) {
      caught += 1;
      const g = game.puck.heldBy;
      worstCatch = Math.max(worstCatch, Math.hypot(held.x - g.x, held.z - g.y));
    }
  }
  NHL.events.emit('save', { goalie: game.goalies[0] });   // (an event without its height must not break him)
  frames(20);
  if (saves < 25 || down < 100 || caught < 10) wrong = wrong || 'too little happened: ' + [saves, down, caught].join();
  useView('2d');
  return [!wrong && !broken() && lowest > -0.015 && apart > 0 && worstSave < 0.25 && worstCatch < 0.9,
    'pads at least ' + (apart * 100).toFixed(1) + ' cm apart, lowest point ' + (lowest * 100).toFixed(1) + ' cm, ' + saves + ' saves in front of him, the puck at most ' + (worstSave * 100).toFixed(0) + ' cm from the goalie you see, caught puck ' + (worstCatch * 100).toFixed(0) + ' cm from him' + (wrong ? ', ' + wrong : '')];
});

test('the new shapes are made in small pieces: a match that starts before they are ready still shows everybody', function () {
  if (!useView('3d')) return [true, 'no 3D here'];
  const before = GFX.level;
  applyGraphics('medium');   // (with shadows)
  live('EDM', 5);
  let count = 0;
  while (!growSkins3d(50) && count < 2000) count += 1;
  const ready = skins3d.body.slice();
  let pieces = 0;
  for (let steps = skaterBodySteps(2), one = steps.next(); !one.done; one = steps.next()) pieces += 1;
  // Pretend that the page has just opened
  skins3d.body = [null, null, ready[2], null, null, null];
  skins3d.growing = null;
  const drawn = function () {
    let n = 0;
    for (const name in skins3d.nets) if (name.indexOf('body') === 0 && skins3d.nets[name].mesh.visible) n += skins3d.nets[name].count;
    return n;
  };
  NHL.gameSettings.camera = 'behind';
  const tall = SKIN3D.TALL.medium;
  SKIN3D.TALL.medium = [1, 0.5];          // (the nearest one should have the finest shape, but it is not there yet)
  for (let i = 0; i < 3; i++) { skins3d.body = [null, null, ready[2], null, null, null]; skins3d.growing = null; drawFrame(1, 1 / 60); }
  const missing = skins3d.list.filter(function (one) { return one.seen; }).length - drawn();   // (nobody the camera sees may be missing)
  const goalies = skins3d.list.filter(function (one) { return one.goalie && bestNet(2, true) < 0; }).length;
  const first = !broken() && drawn() > 0 && missing === 0 && goalies === 0;
  const shadows = ['shadow1', 'shadow2'].reduce(function (n, name) { return n + (skins3d.nets[name] ? skins3d.nets[name].count : 0); }, 0);
  const early = growSkins3d(0);          // (one small piece: surely not ready yet)
  count = 0;
  while (!growSkins3d(50) && count < 2000) count += 1;
  const last = growSkins3d(1);
  drawFrame(1, 1 / 60);
  NHL.gameSettings.camera = 'tv';
  SKIN3D.TALL.medium = tall;
  applyGraphics(before);
  const ok = first && shadows === game.skaters.length && !early && last && pieces > 50 && !broken();
  useView('2d');
  return [ok, 'the lightest skater comes in ' + pieces + ' pieces, drawn at once ' + first + ' (' + missing + ' missing, ' + goalies + ' goalies without a shape) with ' + shadows + ' shadows, the rest later ' + (!early && last)];
});

// ---------------------------------------------------------------------
//  The referee (sim/rules.js, ui/rulecards.js)
// ---------------------------------------------------------------------
// Their goalie holds the puck with your skater next to him: the whistle blows
function whistleNow() {
  const g = game.goalies[1];
  game.skaters.forEach(function (s, i) { s.x = s.px = -6 + i; s.y = s.py = -9 + 2 * i; s.vx = s.vy = 0; });
  if (game.puck.carrier) loosePuck();
  game.phase = 'live';
  game.puck.x = g.x - 0.5; game.puck.y = 0.3;
  game.controlled.x = game.controlled.px = g.x - 1.4;
  game.controlled.y = game.controlled.py = 0.5;
  holdPuck(g);
  return until(function () { return game.phase === 'whistle'; }, 90);
}
test('the referee\'s message in both views: a click anywhere or SPACE goes on, Esc still pauses, a rule switched off meanwhile is no problem', function () {
  const seen = [];
  for (const view of ['2d', '3d']) {
    if (!useView(view)) continue;
    live('LAK', 5);
    NHL.rulesTold = {};
    let ok = whistleNow();
    frames(45);
    ok = ok && game.whistle.first && mouse.areas.some(function (a) { return a.id === 'playon'; });
    // Esc: paused, and the message waits
    tap('Escape');
    const left = game.phaseTimer;
    frames(30);
    ok = ok && game.paused && game.phase === 'whistle' && game.phaseTimer === left;
    // the RULES page with keys: every switch off and on again, remembered by the browser
    openPausePage('rules'); frames(1);
    RULE_LIST.forEach(function (rule) {
      tap('Enter'); ok = ok && !ruleOn(rule.name) && fakeStore.data[RULE_SAVE_KEY + rule.name] === 'off';
      loadGameSettings(); ok = ok && !ruleOn(rule.name);
      tap('KeyD'); ok = ok && ruleOn(rule.name) && fakeStore.data[RULE_SAVE_KEY + rule.name] === 'on';
      tap('KeyS');
    });
    setRule('goalie', false);
    tap('Escape'); ok = ok && pauseMenu.page === 'settings';
    tap('Escape'); tap('Escape');
    ok = ok && !game.paused && game.phase === 'whistle';
    clickAt(640, 250); frames(1);
    ok = ok && game.phase === 'faceoff' && Math.abs(game.puck.x) > 20;
    setRule('goalie', true);
    until(function () { return game.phase === 'live'; });
    ok = ok && whistleNow() && !game.whistle.first;
    frames(45); tap('Space');
    ok = ok && game.phase === 'faceoff' && !broken();
    until(function () { return game.phase === 'live'; });
    seen.push(view + (ok ? ' fine' : ' WRONG'));
  }
  return [seen.length > 0 && seen.join().indexOf('WRONG') < 0, seen.join(', ')];
});
test('every message of the referee, for both teams, long and short, in both views and every camera; the offside signs too', function () {
  let shown = 0;
  let bad = '';
  const texts = [];
  const realFill = ctx.fillText;
  ctx.fillText = function (t) { texts.push(String(t)); return realFill.apply(ctx, arguments); };
  try {
    for (const view of ['2d', '3d']) {
      if (!useView(view)) continue;
      live('BOS', 21);
      for (const cam of view === '3d' ? CAMERA_MODES : ['tv']) {
        if (view === '3d') setCameraMode(cam);
        for (const kind in RULE_WORDS) for (const team of [0, 1]) for (const told of [false, true]) {
          game.phase = 'live';
          NHL.rulesTold = {}; NHL.rulesTold[kind] = told;
          const man = game.skaters[team * 5 + 2];
          blowWhistle(kind, team ? neutralDot(0, 3) : endDot(1, -3), { team: team, skater: man, goalie: game.goalies[team], victim: game.skaters[(1 - team) * 5 + 1] });
          texts.length = 0;
          frames(3);
          const words = RULE_WORDS[kind](game.whistle);
          const all = texts.join(' ');
          if (all.indexOf(words.title) < 0 || (!told && all.indexOf('NEXT TIME') < 0) || /undefined|NaN/.test(all)) bad += ' ' + [view, cam, kind, team, told].join('/');
          shown++;
        }
        // your skater is over the line before our puck: the sign above him, then the strip
        game.phaseTimer = 0; until(function () { return game.phase === 'live'; });
        if (game.puck.carrier) loosePuck();
        const me = game.controlled;
        game.offside = null;
        texts.length = 0;
        for (let i = 0; i < 160 && game.phase === 'live'; i++) {
          if (game.controlled !== me) setControlled(me);
          game.skaters.forEach(function (s, k) { if (s !== me) { s.x = s.px = -14; s.y = s.py = k - 4; } });   // nobody else near the puck
          me.x = me.px = 11; me.y = me.py = 6; me.vx = 1; me.vy = 0;
          game.puck.x = Math.min(-2 + i * 0.075, 9); game.puck.y = -11; game.puck.vx = 4.5; game.puck.vy = 0; game.puck.lastTeam = 0;
          frames(1);
        }
        const all = texts.join(' ');
        if (all.indexOf('WAIT FOR THE PUCK') < 0 || all.indexOf('SKATE BACK') < 0) bad += ' ' + view + '/' + cam + '/signs';
      }
      if (view === '3d') setCameraMode('tv');
    }
  } finally { ctx.fillText = realFill; }
  return [!bad && shown > 0, shown + ' messages' + (bad ? ', WRONG:' + bad : '')];
});

test('a power play in both views: the sign, the clock next to the score, the man in the box, replays, line changes, switched off', function () {
  const seen = [];
  const texts = [];
  const realFill = ctx.fillText;
  ctx.fillText = function (t) { texts.push(String(t)); return realFill.apply(ctx, arguments); };
  const shows = function (words) { texts.length = 0; frames(2); const all = texts.join('|'); return words.every(function (w) { return all.indexOf(w) >= 0; }) && !/undefined|NaN/.test(all); };
  try {
    for (const view of ['2d', '3d']) {
      if (!useView(view)) continue;
      const wrong = [];
      const need2 = function (ok, what) { if (!ok) wrong.push(what); };
      live('LAK', 9);
      NHL.rulesTold = { tripping: true, interference: true, boarding: true };
      const me = game.controlled;
      const rival = game.skaters.find(function (s) { return s.team === 1 && s.role === 'LD'; });
      if (game.puck.carrier) loosePuck();
      game.skaters.forEach(function (s, i) { s.x = s.px = -12 + 2 * i; s.y = s.py = -8; });
      game.puck.x = 0; game.puck.y = 9; game.puck.vx = game.puck.vy = 0; game.puck.lastTeam = 0;
      callFoul('boarding', rival, me);
      need2(shows(['PENALTY COMING FOR LAK']), 'the sign');
      givePuckTo(rival); frames(1);
      need2(game.phase === 'whistle' && shows(['BOARDING: PENALTY FOR LAK']), 'the message');
      frames(45); tap('Space');
      need2(game.phase === 'faceoff' && !!rival.box && shows(['5 ON 4', '0:25', 'POWER PLAY']), 'the clock');
      until(function () { return game.phase === 'live'; });
      if (view === '3d') { const shape = players3d.skaters[game.everyone.indexOf(rival)]; need2(shape.position.z > RINK.bottom + 1.2 && shape.visible !== false, 'he sits behind the boards'); }
      // paused: LINES shows him, the clock stands still; the instant replay
      frames(60);
      tap('Escape');
      const left = game.penalties[0].left;
      openPausePage('lines'); need2(shows(['LINES']), 'the lines page');
      frames(30); need2(game.penalties[0].left === left, 'the clock runs while paused');
      startFreeReplay(); frames(40); tap('KeyR'); frames(20); tap('Escape'); frames(3);
      need2(game.paused && !broken(), 'the instant replay ' + broken());
      while (game.paused) { tap('Escape'); }
      // a second one, now ours: four each. And X while he is in the box
      callFoul('tripping', game.controlled, rival); givePuckTo(game.controlled); frames(2);
      need2(shows(['TRIPPING: PENALTY FOR YOUR TEAM', 'You ']), 'your own foul');
      frames(45); tap('Space'); tap('KeyX');
      need2(game.phase === 'faceoff' && game.skaters.length === 8 && game.controlled.roleInfo.role === 'C' && !game.controlled.box, 'four each');
      until(function () { return game.phase === 'live'; });
      // a goal, its replay, and on
      goalScored(0);
      let n = 0;
      until(function () { n += NHL.replay.active ? 1 : 0; return game.phase === 'live' && !NHL.replay.active; });
      need2(game.skaters.length === 8 && !broken(), 'after a goal four each ' + broken());
      setRule('penalties', false);
      frames(120);
      need2(game.skaters.length === 10 && !game.penalties.length && !broken(), 'switched off ' + game.skaters.length + broken());
      setRule('penalties', true);
      frames(60);
      seen.push(view + (wrong.length ? ' WRONG: ' + wrong.join(', ') : ' fine'));
    }
  } finally { ctx.fillText = realFill; }
  return [seen.length > 0 && seen.join().indexOf('WRONG') < 0, seen.join('; ')];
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
      for (const k of [PACE_SAVE_KEY, DIFFICULTY_SAVE_KEY, AUTOLINES_SAVE_KEY, STRATEGY_SAVE_KEY, CAMERA_SAVE_KEY, HINTS_SAVE_KEY, MINIMAP.SAVE_KEY, RULE_SAVE_KEY + 'goalie', TOLD_SAVE_KEY]) fakeStore.data[k] = '??';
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
//  The phone version (src/phone/): fingers on the glass
// ---------------------------------------------------------------------
const canTouch = typeof Touch === 'function' && typeof TouchEvent === 'function';
const glass = {};   // the fingers on the glass now: number -> { x, y, el }
function finger(id, type, x, y, el) {
  const f = type === 'touchstart' ? glass[id] = { el: el } : glass[id];
  if (x !== undefined && x !== null) { f.x = x; f.y = y; }
  const make = function (k) { return new Touch({ identifier: Number(k), target: glass[k].el, clientX: glass[k].x, clientY: glass[k].y }); };
  const changed = [make(id)];
  if (type === 'touchend' || type === 'touchcancel') delete glass[id];
  const all = Object.keys(glass).map(make);
  const e = new TouchEvent(type, { touches: all, targetTouches: all.filter(function (t) { return t.target === f.el; }), changedTouches: changed, bubbles: true, cancelable: true });
  f.el.dispatchEvent(e);
  return e.defaultPrevented;
}
function thumb(id, name) {   // a finger on a button of the pad
  const p = pad.places.find(function (q) { return q.button.id === name; });
  finger(id, 'touchstart', p.x, p.y, pad.root);
}
function phoneNow() { setPhone(true); refitPhone(); frames(2); }
function laptopNow() {
  for (const id of Object.keys(glass)) delete glass[id];
  setPhone(false); refitPhone(); frames(2);
}
function tapButton(words) {   // the way a finger does it: on the button that says so
  frames(1);
  const b = [].find.call(document.querySelectorAll('#phone button, .sound-close'), function (e) { return e.textContent.indexOf(words) === 0 && e.getClientRects().length > 0; });
  if (!b) { missed.push('no button "' + words + '" on ' + pages.name); return; }
  pages.newAt = -1e9;   // (the short deaf moment of a new page is over)
  b.click();
  frames(2);
}

test('PHONE: nothing of it exists on a laptop, the first touch brings it, a key or a mouse takes it away', function () {
  if (phone.device) return [true, 'this is a phone'];
  let ok = !phone.on && !document.body.classList.contains('phone') && VIEW_LEFT === 0 && VIEW_RIGHT === VIEW_W && resizeCanvas() === undefined;
  if (!canTouch) return [ok, 'no touch in this browser'];
  goToScreen('title'); frames(2);
  const first = finger(1, 'touchstart', 300, 200, canvas);   // it only brings the buttons: no click comes after it
  finger(1, 'touchend', null, null);
  frames(3);
  ok = ok && first && phone.on && pages.name === 'title' && game.screen === 'title' && !!document.querySelector('#phone .page-title button');
  setWindow(844, 390);
  ok = ok && VIEW_LEFT < -130 && VIEW_RIGHT > 1410 && Math.abs(canvas.width / canvas.height - 844 / 390) < 0.01;
  // A key (the browser marks real keys; here we say it ourselves)
  backToKeys(); frames(2);
  ok = ok && !phone.on && document.getElementById('phone').style.display === 'none' && !document.body.classList.contains('phone');
  phoneNow();
  window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', clientX: 5, clientY: 5 })); frames(2);
  ok = ok && !phone.on;
  setWindow();
  ok = ok && VIEW_LEFT === 0 && VIEW_RIGHT === VIEW_W;
  return [ok, 'picture 844 x 390 filled, back to 16:9'];
});

test('PHONE: a thumb plays the same match as the keys: skate, wind up, shoot, pass, burst, poke, check', function () {
  if (!canTouch) return [true, 'no touch in this browser'];
  if (!useView('2d')) return [false, 'no 2D'];
  const plan = [[20, 'KeyD', 'stick'], [30, 'ShiftLeft', 'burst'], [70, 'Space', 'shoot'], [130, 'KeyE', 'pass'], [190, 'KeyQ', 'poke'], [240, 'KeyR', 'check'], [300, 'KeyE', 'pass'], [340, 'Space', 'shoot'], [420, 'KeyX', 'lines']];
  const run = function (fingers) {
    if (fingers) phoneNow(); else laptopNow();
    live('LAK', 77);
    frames(1);
    const line = [];
    for (let i = 0; i < 900; i++) {
      for (const p of plan) {
        if (i === p[0]) {
          if (!fingers) key(p[1], true);
          else if (p[2] === 'stick') { finger(1, 'touchstart', 100, phone.h - 100, pad.root); finger(1, 'touchmove', 100 + 60 * phone.unit, phone.h - 100); } else thumb(2, p[2]);
        }
        if (i === p[0] + (p[2] === 'stick' ? 600 : 25)) { if (!fingers) key(p[1], false); else finger(p[2] === 'stick' ? 1 : 2, 'touchend', null, null); }
      }
      if (game.phase !== 'live' && game.phase !== 'faceoff' && game.phase !== 'whistle') break;
      // (steps by hand, with a picture now and then: both runs see the same steps)
      simStep();
      if (i % 30 === 0) line.push(game.puck.x.toFixed(6), game.controlled.x.toFixed(6), game.controlled.y.toFixed(6));
    }
    return line.join();
  };
  const keysRun = run(false);
  const thumbRun = run(true);
  laptopNow();
  return [keysRun === thumbRun && keysRun.length > 300, 'the same ' + keysRun.split(',').length + ' numbers: ' + (keysRun === thumbRun)];
});

test('PHONE: a lost finger never leaves a button down or the skater skating; a menu tap never shoots', function () {
  if (!canTouch) return [true, 'no touch in this browser'];
  const lose = {
    lift: function () { for (const id of Object.keys(glass)) finger(id, 'touchend', null, null); },
    'slide away, then lift': function () { for (const id of Object.keys(glass)) finger(id, 'touchmove', 400, 60); for (const id of Object.keys(glass)) finger(id, 'touchend', null, null); },
    'the phone takes it (cancel)': function () { finger(Object.keys(glass)[0], 'touchcancel', null, null); },
    'another app': function () { loseFocus(); },
    'page put away': function () { window.dispatchEvent(new Event('pagehide')); frames(1); },
    'phone turned': function () { setWindow(390, 844); setWindow(844, 390); },
    'pause button': function () { thumb(7, 'pause'); frames(1); },
    'the whistle': function () { whistleNow(); frames(2); },
  };
  const wrong = [];
  setWindow(844, 390); phoneNow();
  for (const how in lose) {
    for (const b of PAD.BUTTONS) {
      for (const k of Object.keys(glass)) delete glass[k];
      live('LAK', 9); frames(1);
      if (b.id === 'shoot' || b.id === 'poke') { if (game.puck.carrier) loosePuck(); givePuckTo(game.controlled); game.puck.pickupTime = -9; }
      const shots = NHL.events.counts.shot || 0;
      finger(1, 'touchstart', 100, 300, pad.root); finger(1, 'touchmove', 160, 260);
      thumb(2, b.id); frames(6);
      const was = isDown(b.key) && (touchStick.x !== 0);
      lose[how](); frames(3);
      const stuck = PAD.BUTTONS.concat(PAD.SMALL).filter(function (q) { return isDown(q.key) || pad.held[q.id] || pad.els[q.id].classList.contains('down'); });
      if (!was || stuck.length || touchStick.x || touchStick.y || pad.stick.finger !== null || shootButton.held) wrong.push(how + '/' + b.id + (was ? '' : ' (never went down)'));
      // Only a finger you lift yourself shoots
      const shot = (NHL.events.counts.shot || 0) > shots;
      if (b.id === 'shoot' && shot && how !== 'lift' && how !== 'slide away, then lift') wrong.push(how + ' fired a shot');
      if (game.paused) {
        const before = NHL.events.counts.shot || 0;
        tapButton('RESUME'); frames(20);
        if (game.paused || shootButton.held || (NHL.events.counts.shot || 0) > before) wrong.push(how + ': RESUME did something else');
      }
    }
  }
  // SHOOT with the thumb slid up to FAKE: the fake, and no shot
  live('LAK', 9); frames(1);
  if (game.puck.carrier) loosePuck(); givePuckTo(game.controlled); game.puck.pickupTime = -9;
  const fakes = NHL.events.counts.fakeShot || 0;
  const shots = NHL.events.counts.shot || 0;
  for (const k of Object.keys(glass)) delete glass[k];
  game.skaters.forEach(function (s, i) { if (s.team === 1) { s.x = s.px = -20; s.y = s.py = i - 7; } });   // nobody near
  thumb(2, 'shoot'); frames(30);
  const fake = pad.places.find(function (q) { return q.button.id === 'poke'; });
  finger(2, 'touchmove', fake.x, fake.y); frames(3);
  finger(2, 'touchend', null, null); frames(5);
  if ((NHL.events.counts.fakeShot || 0) !== fakes + 1 || (NHL.events.counts.shot || 0) !== shots || isDown('KeyQ')) wrong.push('the fake with one thumb');
  setWindow(); laptopNow();
  return [!wrong.length, Object.keys(lose).length * PAD.BUTTONS.length + ' times' + (wrong.length ? ', WRONG: ' + wrong.join(', ') : '')];
});

test('PHONE: every screen works with taps alone, and no screen names a key, a mouse or a laptop', function () {
  const BAD = /\b(space|enter|esc|escape|shift|wasd|arrow|arrows|keys?|keyboard|click|mouse|wheel|laptops?|computer)\b|\([A-Z](?:, [A-Z])*\)|\b[A-Z]\/[A-Z]\b|\b(?:press|hold|tap) [A-Z]\b|undefined|NaN/i;
  const seen = {};
  const wrong = [];
  missed = [];
  phoneNow();
  const note = function (t, where) {
    t = String(t).trim();
    if (!t || seen[t]) return;
    seen[t] = where;
    if (BAD.test(t) || /^[A-Z]$/.test(t) && 'T'.indexOf(t) < 0) wrong.push(where + ': "' + t.slice(0, 70) + '"');
  };
  // (letters painted on a jersey or the ice are pictures, not words: only the top canvas counts)
  const realFill = ctx.fillText;
  ctx.fillText = function (t) { note(t, 'picture ' + pages.name); return realFill.apply(ctx, arguments); };
  const look = function () {
    frames(3);
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const roots = [document.getElementById('phone'), soundMenu.open && soundMenu.panel, logoMenu.open && logoMenu.panel].filter(Boolean);
    while (walk.nextNode()) if (roots.some(function (r) { return r.contains(walk.currentNode); })) note(walk.currentNode.nodeValue, pages.name);
  };
  try {
    for (const view of ['2d', '3d']) {
      if (!useView(view)) continue;
      setWindow(844, 390);
      frames(2); goToScreen('title'); look();
      tapButton('CREDITS'); look(); tapButton('BACK');
      tapButton('SOUND SETTINGS'); look(); tapButton('Close');
      tapButton('CUSTOM CONTENT'); look(); tapButton('Close');
      tapButton('PLAY'); need(game.screen === 'select', 'PLAY does not open the teams');
      for (const code of ['BOS', 'LAK', 'EDM']) { tapButton(code); need(NHL.RIVALS[game.selectIndex].code === code, code + ' is not chosen with one tap'); look(); }
      pages.told = false; tapButton('PLAY'); need(pages.name === 'howto', 'the thumbs are not explained'); look(); pages.howto = false;
      startGame('EDM', 5); look(); if (view === '3d') { frames(60); tapButton('SKIP'); }
      need(!introActive(), 'SKIP does not skip the intro');
      until(function () { return game.phase === 'live'; });
      // Every moment that has its own words on the buttons
      for (const state in PAD_WORDS) {
        const real = hintsNow;
        hintsNow = function () { return state; };   // (a function of the page: put back below)
        try { look(); } finally { hintsNow = real; }
      }
      // Every WHY message, with its tip
      const me = game.controlled;
      const you = { from: me, target: me, skater: me, stealer: null, goalie: game.goalies[1], hadPuck: true };
      for (const m of [['steal', { charging: true }], ['steal', { poke: true }], ['steal', {}], ['steal', { from: null, stealer: me, poke: true }], ['bodyCheck', {}], ['bodyCheck', { hadPuck: false }], ['goaliePoke', {}],
        ['pokeMiss', { why: 'shield' }], ['pokeMiss', { why: 'reach' }], ['pokeMiss', { why: 'seen' }], ['fakeShot', { goalieBit: true }], ['fakeShot', { defender: me }], ['shotBlock', {}], ['shot', { power: 0.05, team: 0 }], ['shot', { power: 1, oneTimer: true, team: 0 }]]) {
        why.told = {}; why.timer = 0;
        Object.assign(why, { shot: null, pass: null });
        const listeners = NHL.events.listeners[m[0]];
        for (const f of listeners) if (String(f).indexOf('sayWhy') >= 0) f(Object.assign({}, you, m[1]));
        why.still = null; const h = view === '2d' ? drawPhoneWhy : drawWhy;
        if (why.timer > 0) h(); else missed.push('no message for ' + m[0]);
      }
      sayWhy('tired', 'TIRED LEGS', 'Slower, weaker, less accurate. X changes the lines', false, null); drawWhy();
      // The referee, long and short, and his signs
      for (const kind in RULE_WORDS) for (const team of [0, 1]) for (const told of [false, true]) for (const yours of [false, true]) {
        game.phase = 'live';
        NHL.rulesTold = {}; NHL.rulesTold[kind] = told;
        blowWhistle(kind, neutralDot(0, 3), { team: team, skater: game.skaters[team * 5 + 2], goalie: game.goalies[team], victim: me, yours: yours });
        look(); need(pages.name === 'card', 'no card for ' + kind);
      }
      frames(45); tapButton('PLAY ON'); need(game.phase !== 'whistle', 'PLAY ON does not play on');
      // Pause, and every page in it with every value
      until(function () { return game.phase === 'live'; }); frames(2); setPaused(true, false); look();
      tapButton('LINES'); look(); for (let i = 0; i < 3; i++) { tapButton('▶'); look(); } tapButton('BACK');
      tapButton('CONTROLS'); look(); tapButton('BACK');
      tapButton('SETTINGS'); look();
      for (const id of ['camera', 'difficulty', 'pace']) { const item = SETTINGS_ITEMS.find(function (i) { return i.id === id; }); for (let i = 0; i < 4; i++) { changeItem(item, 1); look(); } }
      tapButton('ALL ON'); need(pages.name === 'pause-rules', 'no RULES page'); look(); tapButton('BACK'); tapButton('BACK');
      setGameSpeed('broadcast'); setDifficulty('team'); setCameraMode('tv');
      tapButton('INSTANT REPLAY'); need(replay.free, 'no instant replay'); look(); tapButton('PAUSE'); look(); tapButton('REWIND'); look(); tapButton('SPEED'); look(); tapButton('BACK');
      tapButton('RESTART'); look(); tapButton('NO'); tapButton('QUIT'); look(); tapButton('NO'); need(game.paused, 'NO leaves the pause');
      for (const text of ['CLASSIC 2D VIEW  (V to switch)', '3D VIEW  (V to switch)', 'CAMERAS: 3D VIEW ONLY (V)', 'GRAPHICS: LOW  (G to change)', '3D COMES BACK WHEN THE LAPTOP IS READY', '3D is not available on this computer']) { showNote(text); look(); }
      tapButton('RESUME'); need(!game.paused, 'RESUME does not go on');
      // A goal with its replay, the break, the end
      goalScored(0); look(); until(function () { return replay.active; }, 900); look(); if (replay.active) tapButton('SKIP');
      until(function () { return game.phase === 'live'; });
      game.clock = 0.02; until(function () { return game.phase === 'break'; }, 300); look(); tapButton('NEXT PERIOD'); need(game.phase !== 'break', 'NEXT PERIOD waits');
      game.score = [3, 2]; game.period = 3; until(function () { return game.phase === 'live'; }); game.clock = 0.02;
      until(function () { return game.screen === 'end'; }, 900); showNote('LINE CHANGE!'); quick(70); look(); need(!pages.note.classList.contains('shown'), 'a note covers the final score'); tapButton('TITLE SCREEN'); need(game.screen === 'title', 'the end does not lead to the title');
      setWindow(390, 844); look(); need(phone.upright && pages.upright.classList.contains('shown'), 'upright: no "turn your phone"');
      setWindow(844, 390);
    }
  } finally { ctx.fillText = realFill; setWindow(); laptopNow(); }
  const n = Object.keys(seen).length;
  return [!wrong.length && !missed.length && n > 250, n + ' texts' + (wrong.length ? ', NAMES A KEY: ' + wrong.slice(0, 12).join(' | ') : '') + (missed.length ? ', WRONG: ' + missed.slice(0, 8).join(', ') : '')];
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
