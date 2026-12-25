// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/phone/pad.js
// =====================================================================
//  What this file does:
//    The CONTROLS FOR THUMBS during a match.
//
//      Left thumb:   a stick. It appears where the thumb lands, anywhere
//                    on the left side, and goes any way you like.
//      Right thumb:  SHOOT (hold = wind up, let go = shoot), PASS, SHIELD,
//                    CHECK and BURST around it.
//      Small ones at the top: LINES, CAMERA and pause.
//
//    A button presses the same key as on the laptop (pressKey in
//    input.js), so the match can't tell the difference. The word on a
//    button is what it does RIGHT NOW: PASS is SWITCH when you don't have
//    the puck, SHOOT is BLOCK when they have it.
//
//    HOW IT STAYS SAFE: every finger is followed by its own number. A
//    button is held as long as ITS finger is on the glass, also when the
//    finger slides away a little. Is a finger lost (a phone call, another
//    app, turning the phone, a menu)? Then everything is let go at once.
//    SHOOT with the thumb slid up to FAKE = the fake: one thumb is enough.
//
//  Provides: pad, PAD, buildPad, updatePad, letGoOfPad, padButtons
//  Needs:    phone.js, pressKey / releaseKey / touchStick (input.js),
//            hintsNow / knownKeys (render2d/aim.js), game, introActive,
//            replayActive, setPaused
// =====================================================================

'use strict';

// All sizes in phone units (the picture is 390 units high)
const PAD = {
  // The right thumb. x, y = the middle, counted from the right and the bottom edge
  BUTTONS: [
    { id: 'shoot', key: 'Space', x: 70, y: 64, r: 46 },
    { id: 'pass', key: 'KeyE', x: 174, y: 52, r: 33 },
    { id: 'burst', key: 'ShiftLeft', x: 160, y: 120, r: 33 },
    { id: 'poke', key: 'KeyQ', x: 106, y: 163, r: 33 },
    { id: 'check', key: 'KeyR', x: 38, y: 165, r: 33 },
  ],
  // The small ones at the top, counted from the right and the top edge
  SMALL: [
    { id: 'pause', key: 'KeyP', x: 30, y: 28, r: 21 },
    { id: 'camera', key: 'KeyC', x: 78, y: 28, r: 21 },
    { id: 'lines', key: 'KeyX', x: 126, y: 28, r: 21 },
  ],
  NEAR: 1.22,             // a finger this much outside a button still counts
  STICK: { x: 92, y: 92, r: 58, knob: 27 },   // where the stick rests, how far it goes
  STICK_SIDE: 0.46,       // the stick lives on this part of the screen (from the left)
  STICK_TOP: 80,          // ...and not in the top strip, where the score is
  STICK_REST: 0.16,       // less than this is a resting thumb
  STICK_FULL: 0.55,       // from here he skates at full speed
  STICK_SLOW: 0.45,       // the slowest he goes when you push a little
};

const pad = {
  root: null,          // the web page part with the buttons
  shown: false,
  faded: false,
  fingers: {},         // finger number -> { on: 'stick' } or { on: a button, slides: from SHOOT to FAKE }
  held: {},            // button id -> how many fingers hold it
  els: {},             // button id -> its element
  words: {},           // button id -> the word it shows now
  stick: { x: 0, y: 0, dx: 0, dy: 0, finger: null },
  places: [],          // where the buttons are now (CSS pixels)
};

// ---------------------------------------------------------------------
//  The words on the buttons: what they do right now
// ---------------------------------------------------------------------
const PAD_WORDS = {   // [SHOOT, under it, PASS, POKE, CHECK]
  faceoff: ['SHOOT', '', 'PASS', 'POKE', 'CHECK'],
  charging: ['LET GO', 'TO SHOOT', 'PASS', 'FAKE', 'CHECK'],
  puck: ['SHOOT', 'HOLD', 'PASS', 'SHIELD', 'CHECK'],
  chance: ['SHOOT', 'HOLD', 'PASS', 'SHIELD', 'CHECK'],
  passComing: ['SHOOT', 'HOLD NOW', 'SWITCH', 'POKE', 'CHECK'],
  defend: ['BLOCK', 'HOLD', 'SWITCH', 'POKE', 'CHECK'],
  rebound: ['SHOOT', 'HOLD NOW', 'SWITCH', 'POKE', 'CHECK'],
  loose: ['SHOOT', 'HOLD', 'SWITCH', 'POKE', 'CHECK'],
};
// Buttons that do nothing at this moment are drawn darker
const PAD_IDLE = {
  charging: ['check', 'pass'], puck: ['check'], chance: ['check'], passComing: ['poke', 'check'], rebound: ['poke', 'check'], loose: ['poke', 'check'],
};
const PAD_HINT_KEY = { shoot: 'SPACE', pass: 'E', poke: 'Q', check: 'R', burst: 'SHIFT' };

function padButtons() {
  return PAD.BUTTONS.concat(PAD.SMALL);
}

// ---------------------------------------------------------------------
//  The elements
// ---------------------------------------------------------------------
function buildPad(parent) {
  const root = makeEl('div', 'pad');
  root.id = 'pad';
  root.appendChild(pad.ring = makeEl('div', 'pad-ring'));
  pad.ring.appendChild(pad.knob = makeEl('div', 'pad-knob'));
  for (const b of padButtons()) {
    const e = makeEl('div', 'pad-button pad-' + b.id);
    e.appendChild(makeEl('b', '', ''));
    e.appendChild(makeEl('i', '', ''));
    root.appendChild(e);
    pad.els[b.id] = e;
  }
  sayOn('pause', '', '');
  sayOn('camera', 'CAM', '');
  sayOn('lines', 'LINES', '');
  sayOn('burst', 'BURST', '');
  root.addEventListener('touchstart', padTouchStart, { passive: false });
  root.addEventListener('touchmove', padTouchMove, { passive: false });
  root.addEventListener('touchend', padTouchEnd, { passive: false });
  root.addEventListener('touchcancel', letGoOfPad, { passive: false });
  parent.appendChild(root);
  pad.root = root;
  placePad();
}

function sayOn(id, word, under) {
  if (pad.words[id] === word + '|' + under) return;
  pad.words[id] = word + '|' + under;
  pad.els[id].firstChild.textContent = word;
  pad.els[id].lastChild.textContent = under;
  pad.els[id].classList.toggle('long', word.length > 5);
}

// Put everything in its place (after building it and when the window changes)
function placePad() {
  if (!pad.root) return;
  const u = phone.unit;
  const safe = phone.safe;
  pad.places = [];
  for (const b of padButtons()) {
    const small = PAD.SMALL.indexOf(b) >= 0;
    const x = phone.w - safe.right - b.x * u;
    const y = small ? safe.top + b.y * u : phone.h - safe.bottom * 0.6 - b.y * u;
    const r = b.r * u;
    pad.places.push({ button: b, x: x, y: y, r: r, small: small });
    const s = pad.els[b.id].style;
    s.left = (x - r) + 'px';
    s.top = (y - r) + 'px';
    s.width = s.height = (2 * r) + 'px';
  }
  drawStick();
}

function stickHome() {
  return { x: phone.safe.left + PAD.STICK.x * phone.unit, y: phone.h - phone.safe.bottom * 0.6 - PAD.STICK.y * phone.unit };
}

function drawStick() {
  const st = pad.stick;
  const at = st.finger === null ? stickHome() : st;
  const r = PAD.STICK.r * phone.unit;
  const k = PAD.STICK.knob * phone.unit;
  const s = pad.ring.style;
  s.width = s.height = (2 * r) + 'px';
  s.transform = 'translate(' + (at.x - r) + 'px,' + (at.y - r) + 'px)';
  pad.knob.style.width = pad.knob.style.height = (2 * k) + 'px';
  pad.knob.style.transform = 'translate(' + (r - k + st.dx) + 'px,' + (r - k + st.dy) + 'px)';
  pad.ring.classList.toggle('used', st.finger !== null);
}

// ---------------------------------------------------------------------
//  Fingers
// ---------------------------------------------------------------------
// The button under a finger (the nearest one, also a little beside it)
function buttonAt(x, y) {
  let best = null;
  let bestAt = Infinity;
  for (const p of pad.places) {
    const d = Math.hypot(x - p.x, y - p.y) / p.r;
    if (d < (p.small ? 1.15 : PAD.NEAR) && d < bestAt) {
      best = p;
      bestAt = d;
    }
  }
  return best;
}

function holdButton(b) {
  pad.held[b.id] = (pad.held[b.id] || 0) + 1;
  if (pad.held[b.id] > 1) return;
  pad.els[b.id].classList.add('down');
  if (b.id === 'pause') setPaused(true, false);
  else pressKey(b.key);
}

function letGoOfButton(b) {
  if (!pad.held[b.id]) return;
  pad.held[b.id] -= 1;
  if (pad.held[b.id] > 0) return;
  pad.els[b.id].classList.remove('down');
  releaseKey(b.key);
}

function padTouchStart(e) {
  if (e.cancelable) e.preventDefault();   // no pretend mouse, no zoom, no text selection
  if (!pad.shown) return;
  for (const t of e.changedTouches) {
    const p = phonePoint(t);
    const hit = buttonAt(p.x, p.y);
    if (hit) {
      pad.fingers[t.identifier] = { on: hit.button, slides: hit.button.id === 'shoot' };
      holdButton(hit.button);
      if (!pad.shown) return;   // that was the pause button: the rest was let go of
      continue;
    }
    if (onStickSide(p) && pad.stick.finger === null) takeStick(t.identifier, p);
  }
}

function onStickSide(p) {
  return p.x < phone.w * PAD.STICK_SIDE && p.y > phone.safe.top + PAD.STICK_TOP * phone.unit;
}

function takeStick(id, p) {
  pad.fingers[id] = { on: 'stick' };
  pad.stick = { x: p.x, y: p.y, dx: 0, dy: 0, finger: id };
  drawStick();
  return pad.fingers[id];
}

function padTouchMove(e) {
  if (e.cancelable) e.preventDefault();
  for (const t of e.changedTouches) {
    const p = phonePoint(t);
    let f = pad.fingers[t.identifier];
    // A thumb that stayed on the glass through a whistle or a goal skates on
    // when play goes on. (Only the stick: a button always needs a new touch.)
    if (!f && pad.shown && pad.stick.finger === null && onStickSide(p) && !buttonAt(p.x, p.y)) f = takeStick(t.identifier, p);
    if (!f) continue;
    if (f.on === 'stick') pushStick(p.x, p.y);
    else if (f.slides) slideToFake(f, p);
  }
}

// The thumb on SHOOT slides onto FAKE: that is the fake, and the wind-up is
// over (so lifting the thumb there doesn't shoot). Back onto SHOOT: a new one.
function slideToFake(f, p) {
  const to = pad.places.find(function (q) { return q.button.id === (f.on.id === 'shoot' ? 'poke' : 'shoot'); });
  if (Math.hypot(p.x - to.x, p.y - to.y) > to.r) return;
  if (f.on.id === 'shoot') dropShot();
  letGoOfButton(f.on);
  f.on = to.button;
  holdButton(to.button);
}
// SHOOT comes up without a shot
function dropShot() {
  shootButton.held = shootButton.released = false;
}

function pushStick(x, y) {
  const st = pad.stick;
  const r = PAD.STICK.r * phone.unit;
  let dx = x - st.x;
  let dy = y - st.y;
  const len = Math.hypot(dx, dy);
  if (len > r) {
    // The ring comes along, so turning back always works at once
    st.x += dx * (1 - r / len);
    st.y += dy * (1 - r / len);
    dx *= r / len;
    dy *= r / len;
  }
  st.dx = dx;
  st.dy = dy;
  const far = Math.min(1, len / r);
  if (far < PAD.STICK_REST) {
    touchStick.x = touchStick.y = 0;
  } else {
    const speed = far >= PAD.STICK_FULL ? 1
      : PAD.STICK_SLOW + (1 - PAD.STICK_SLOW) * (far - PAD.STICK_REST) / (PAD.STICK_FULL - PAD.STICK_REST);
    const l = Math.hypot(dx, dy);
    touchStick.x = dx / l * speed;
    touchStick.y = dy / l * speed;
  }
  drawStick();
}

function padTouchEnd(e) {
  if (e.cancelable) e.preventDefault();
  for (const t of e.changedTouches) liftFinger(t.identifier);
  // Belt and braces: the browser says nobody touches the glass any more?
  if (!e.touches.length) letGoOfPad();
}

function liftFinger(id) {
  const f = pad.fingers[id];
  if (!f) return;
  delete pad.fingers[id];
  if (f.on === 'stick') restStick();
  else letGoOfButton(f.on);
}

function restStick() {
  pad.stick = { x: 0, y: 0, dx: 0, dy: 0, finger: null };
  touchStick.x = touchStick.y = 0;
  if (pad.root) drawStick();
}

// Let go of everything. A shot that was winding up is not fired: only a
// finger you lift yourself shoots.
function letGoOfPad() {
  const held = Object.keys(pad.held).filter(function (id) { return pad.held[id]; });
  pad.fingers = {};
  pad.held = {};
  for (const b of padButtons()) {
    if (held.indexOf(b.id) < 0) continue;
    pad.els[b.id].classList.remove('down');
    if (b.id === 'shoot') dropShot();
    releaseKey(b.key);
  }
  if (pad.stick.finger !== null || touchStick.x || touchStick.y) restStick();
}

// ---------------------------------------------------------------------
//  Every picture
// ---------------------------------------------------------------------
// show = the match is really being played now
function updatePad(show) {
  if (!pad.root) return;
  if (show !== pad.shown) {
    pad.shown = show;
    if (!show) letGoOfPad();
    pad.root.style.display = show ? 'block' : 'none';
  }
  if (!show) return;
  const state = hintsNow();
  const w = PAD_WORDS[state] || PAD_WORDS.loose;
  sayOn('shoot', w[0], w[1]);
  sayOn('pass', w[2], '');
  sayOn('poke', w[3], '');
  sayOn('check', w[4], '');
  const playing = game.phase === 'live' || game.phase === 'faceoff';
  const idle = PAD_IDLE[state] || [];
  for (const b of PAD.BUTTONS) {
    setClass(b.id, 'idle', idle.indexOf(b.id) >= 0);
    // Orange until you have tried it once, like the keys on the laptop (aim.js)
    setClass(b.id, 'new', !knownKeys[PAD_HINT_KEY[b.id]] && idle.indexOf(b.id) < 0);
  }
  setClass('shoot', 'chance', state === 'passComing' || state === 'rebound');
  setClass('camera', 'gone', NHL.views.mode !== '3d');
  if (pad.faded === playing) {
    pad.faded = !playing;
    pad.root.classList.toggle('faded', pad.faded);
  }
}

const padClasses = {};
function setClass(id, name, on) {
  const k = id + ' ' + name;
  if (padClasses[k] === on) return;
  padClasses[k] = on;
  pad.els[id].classList.toggle(name, on);
}

// ---------------------------------------------------------------------
//  Lost fingers: every way a phone can take them away
// ---------------------------------------------------------------------
NHL.events.on('keysReleased', letGoOfPad);       // focus lost, another tab, a new match (input.js)
NHL.events.on('pause', letGoOfPad);
NHL.events.on('screenChange', letGoOfPad);
NHL.events.on('phoneChange', letGoOfPad);
window.addEventListener('resize', function () {  // turned, or the browser bars came or went
  if (!phone.on) return;
  letGoOfPad();
  placePad();
});
window.addEventListener('pagehide', letGoOfPad);

NHL.pad = pad;
