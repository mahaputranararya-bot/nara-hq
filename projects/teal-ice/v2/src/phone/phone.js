// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/phone/phone.js
// =====================================================================
//  What this file does:
//    The PHONE VERSION starts here. It is the same game with the same
//    rules; only the controls, the menus and the size of the words change.
//
//    WHEN: on a phone or tablet it is on from the start. On a laptop with
//    a touch screen it switches on with the first touch, and off again as
//    soon as you use a key or the mouse. On any other laptop it never
//    switches on, and nothing in the game is different.
//
//    This file knows:
//      - phoneOn(): is the phone version on?
//      - the size of the window, and the parts of the screen to stay away
//        from (the notch, the home bar)
//      - upright or on its side. A phone that never turns the picture (the
//        turn lock is on) can use "turned": then the page turns itself.
//      - full screen, where the browser allows it (Android, not iPhone)
//      - touchWords(): the game's texts name keys ("Hold Q"). For fingers
//        they name the buttons ("Hold SHIELD").
//
//    The other phone files: pad.js (the thumbs), hud.js (score and
//    messages, bigger), pages.js (the menus).
//
//  Provides: phone, PHONE, phoneOn, setPhone, measurePhone, phoneWindow,
//            phonePoint, touchWords, phoneFullScreen
//  Needs:    game, setPaused (when it is upright), NHL.events
// =====================================================================

'use strict';

const PHONE = {
  HIGH: 390,           // the phone's own measure: the picture is always this many "units" high
  SHARP_2D: 2,         // the words are drawn with at most this many pixels per point (phones have 3: too much work)
  SHARP_3D: 1.5,       // the same for the 3D picture on LOW
  MOUSE_MOVES: 6,      // a mouse has to move this far before a touch laptop is a laptop again
};

const phone = {
  device: false,       // made for fingers: a phone or a tablet
  on: false,           // the phone version is on
  w: 0, h: 0,          // the window, as the game sees it (after turning)
  upright: false,      // held upright: the match waits
  turned: false,       // the page turned itself on its side
  wantsTurned: false,  // "my phone doesn't turn" was chosen
  safe: { left: 0, right: 0, top: 0, bottom: 0 },   // the notch and the home bar (CSS pixels)
  unit: 1,             // CSS pixels per unit
  seen: '',            // the window size we worked with last (to notice a change)
  probe: null,
  fullTries: 0,
  mouseFrom: null,
};

function phoneOn() {
  return phone.on;
}

// ---------------------------------------------------------------------
//  Is this a phone?
// ---------------------------------------------------------------------
// (A laptop with a touch screen also has a mouse or a touchpad: that is the
//  "fine" pointer. It starts as a laptop; the first touch switches it on.)
function madeForFingers() {
  try {
    if (window.matchMedia('(hover: none) and (pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches) return true;
  } catch (err) { /* an old browser: ask in the other way */ }
  return (navigator.maxTouchPoints || 0) > 0 && /iphone|ipad|ipod|android/i.test(navigator.userAgent || '');
}

function setPhone(on) {
  if (phone.on === on) return;
  phone.on = on;
  document.body.classList.toggle('phone', on);
  measurePhone();
  NHL.events.emit('phoneChange', { on: on });
}

// ---------------------------------------------------------------------
//  The window
// ---------------------------------------------------------------------
// The window's size as the game sees it: { w, h }
function phoneWindow() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return phone.turned ? { w: h, h: w } : { w: w, h: h };
}

// From a place on the glass to a place in the game's window
function phonePoint(touch) {
  return phone.turned ? { x: touch.clientY, y: window.innerWidth - touch.clientX } : { x: touch.clientX, y: touch.clientY };
}

// The notch and the home bar: the browser only tells CSS, so ask a hidden box
function readSafeEdges() {
  if (!phone.probe) {
    phone.probe = document.createElement('div');
    phone.probe.id = 'phone-edges';
    document.documentElement.appendChild(phone.probe);   // (outside the body: the body may be turned)
  }
  const s = window.getComputedStyle(phone.probe);
  const top = parseFloat(s.paddingTop) || 0;
  const right = parseFloat(s.paddingRight) || 0;
  const bottom = parseFloat(s.paddingBottom) || 0;
  const left = parseFloat(s.paddingLeft) || 0;
  // Turned: the top of the phone is the left side of the game
  phone.safe = phone.turned ? { left: top, right: bottom, top: right, bottom: left }
    : { left: left, right: right, top: top, bottom: bottom };
}

// Look at the window again. Called when it changes (and once per picture
// it is checked: some phones tell us too early, before the size is right).
function measurePhone() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  phone.seen = w + 'x' + h;
  const tall = h > w * 1.02;
  phone.turned = phone.on && tall && phone.wantsTurned;
  phone.upright = phone.on && tall && !phone.wantsTurned;
  readSafeEdges();
  const size = phoneWindow();
  phone.w = size.w;
  phone.h = size.h;
  // (a tablet is less wide: the picture keeps 16:9 there, see resizeCanvas in view.js)
  phone.unit = Math.min(size.h, size.w * 9 / 16) / PHONE.HIGH;
  const root = document.documentElement.style;
  root.setProperty('--u', phone.unit.toFixed(4) + 'px');
  root.setProperty('--gw', size.w + 'px');
  root.setProperty('--gh', size.h + 'px');
  root.setProperty('--vw', w + 'px');
  for (const side of ['left', 'right', 'top', 'bottom']) root.setProperty('--safe-' + side, phone.safe[side] + 'px');
  document.body.classList.toggle('turned', phone.turned);
}
// (measured first of all "resize" listeners: view.js and scene.js use the result)
window.addEventListener('resize', measurePhone);

// "My phone doesn't turn": the page lies down by itself
function turnThePage() {
  phone.wantsTurned = true;
  refitPhone();
}

// Measure again and fit both pictures into the window
function refitPhone() {
  measurePhone();
  window.dispatchEvent(new Event('resize'));
}

// ---------------------------------------------------------------------
//  Fingers, keys and mouse: who is playing?
// ---------------------------------------------------------------------
phone.device = madeForFingers();
if (phone.device) setPhone(true);

window.addEventListener('touchstart', function (e) {
  phone.mouseFrom = null;
  if (phone.on) return;
  // The first touch only brings the buttons for fingers: it must not press
  // something that wasn't there yet
  if (e.cancelable) e.preventDefault();
  setPhone(true);
  refitPhone();
}, { capture: true, passive: false });

function backToKeys() {
  if (!phone.on) return;
  setPhone(false);
  refitPhone();
}
// A real key: back to the laptop version (a phone's own buttons are not game keys)
window.addEventListener('keydown', function (e) {
  if (phone.on && e.isTrusted && /^(Key|Arrow|Space|Enter|Escape|Shift)/.test(e.code || '')) backToKeys();
}, true);
// A real mouse. (After a touch, browsers send pretend mouse messages; pointer messages tell them apart.)
window.addEventListener('pointerdown', function (e) {
  if (phone.on && e.pointerType === 'mouse') backToKeys();
}, true);
window.addEventListener('pointermove', function (e) {
  if (!phone.on || e.pointerType !== 'mouse') return;
  if (!phone.mouseFrom) phone.mouseFrom = { x: e.clientX, y: e.clientY };
  else if (Math.hypot(e.clientX - phone.mouseFrom.x, e.clientY - phone.mouseFrom.y) > PHONE.MOUSE_MOVES) backToKeys();
}, true);

// ---------------------------------------------------------------------
//  Things a phone does that a game doesn't want
// ---------------------------------------------------------------------
function stopIt(e) {
  if (phone.on && e.cancelable) e.preventDefault();
}
// Scrolling the page, pulling to refresh (lists in a menu may scroll, sliders may slide)
document.addEventListener('touchmove', function (e) {
  if (!phone.on) return;
  const t = e.target;
  if (e.touches.length < 2 && t && t.closest && t.closest('.scrolls, .sound-box, input[type=range]')) return;
  stopIt(e);
}, { passive: false });
document.addEventListener('gesturestart', stopIt);    // iPhone: pinch
document.addEventListener('dblclick', stopIt);
document.addEventListener('contextmenu', stopIt);     // holding a finger down
document.addEventListener('selectstart', stopIt);

// Full screen and "stay on your side", where that is allowed (Android; an
// iPhone doesn't let pages do it). Has to be asked for during a tap.
function phoneFullScreen() {
  if (!phone.device || phone.fullTries >= 4 || document.fullscreenElement || !document.fullscreenEnabled) return;
  phone.fullTries += 1;
  try {
    const asked = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (!asked || !asked.then) return;
    asked.then(function () {
      phone.fullTries = 0;
      const turn = window.screen && window.screen.orientation;
      if (!turn || !turn.lock) return;
      const locked = turn.lock('landscape');
      if (locked && locked.catch) locked.catch(function () { /* not on this phone: fine */ });
    }).catch(function () { /* not allowed here: play in the window */ });
  } catch (err) { /* the same */ }
}

// ---------------------------------------------------------------------
//  Words
// ---------------------------------------------------------------------
// The buttons a finger sees (pad.js) instead of the keys
const TOUCH_WORDS = [
  // Whole pieces of sentences first
  [/Shoot earlier, or press Q to fake/, 'Shoot earlier, or slide your thumb to FAKE'],
  [/Hold Q to shield it with your body/, 'Hold SHIELD: your body protects it'],
  [/Hold Q to shield it, or pass \(E\) sooner/, 'Hold SHIELD, or pass sooner'],
  [/Press Q when he/, 'Tap POKE when he'],
  [/Quick, a short SPACE: it goes over him/, 'Quick, a short SHOOT: it goes over him'],
  [/Hold SPACE longer, then let go/, 'Hold SHOOT longer, then let go'],
  [/Slower, weaker, less accurate\. X changes the lines/, 'Slower and weaker: tap LINES'],
  [/X always changes now/, 'The LINES button always changes now'],
  [/ENTER: the line and the pair/, 'The line and the pair'],
  [/ENTER: the referee\. /, 'The referee. '],
  [/ENTER: volumes/, 'Volumes'],
  [/W skates toward that net/, 'Stick up skates toward that net'],
  [/ \(C changes the camera during play\)/, ' (the CAMERA button changes it during play)'],
  [/ \(C changes\)/g, ''],
  [/Every key in the game\./, 'What your thumbs do.'],
  [/Press any key first \(sound is still off\)/, 'Tap once more: the sound is still off'],
  [/press M in the game to turn it on/, 'turn it on in SETTINGS'],
  [/3D COMES BACK WHEN THE LAPTOP IS READY/, '3D COMES BACK WHEN THE PHONE IS READY'],
  [/^Settings key/, 'Settings button'],
  [/your laptop/g, 'your phone'],
  [/old laptops/g, 'older phones'],
  [/on this computer/g, 'on this phone'],
  // A key in brackets behind a word
  [/ {1,2}\((?:Esc or P|Esc|[A-Z](?:, [A-Z])*|V to switch|G to change)\)/g, ''],
];

function touchWords(text) {
  if (!phone.on || !text) return text;
  let t = String(text);
  for (const w of TOUCH_WORDS) t = t.replace(w[0], w[1]);
  return t.trim();
}

NHL.phone = phone;
