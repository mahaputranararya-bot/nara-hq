// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/input.js
// =====================================================================
//  What this file does:
//    Reads the keyboard.
//
//    The game logic never looks at the keyboard itself. Once per step,
//    readCommand() packs what the keys say into a small "command"
//    (which way to skate, shoot, pass, burst) and hands it to the match.
//    That keeps the game logic separate from the keyboard (handy later
//    for replays and a gamepad).
//
//    On a phone the buttons on the glass (src/phone/pad.js) press the same
//    keys with pressKey() and releaseKey(), and the thumb stick gives the
//    direction.
//
//    We use e.code (the physical key, like "KeyW") instead of e.key, so
//    the controls work the same on any keyboard layout.
//
//  Provides: isDown, wasPressed, menuPressed, confirmPressed, readMoveInput,
//            readCommand, endInputStep, releaseAllKeys, pressKey, releaseKey,
//            touchStick, NHL.input
//  Needs:    game (sim/state.js), NHL.events
// =====================================================================

'use strict';

const keys = {};           // keys that are held down right now
const justPressed = {};    // keys pressed since the last step (cleared after every step)
const repeatPressed = {};  // like justPressed, but also counts the auto-repeat of a held key (menus)

// Keys that would scroll the page if we didn't stop them.
const NO_SCROLL_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

// The SPACE (shoot) button needs extra care: a shot only charges from a
// FRESH press made during play. That way the SPACE press that started the
// game from a menu can't fire a shot by accident.
const STICK_CORNER = 0.42;    // this much up or down on the thumb stick picks a corner
const shootButton = {
  held: false,      // true from a fresh SPACE press until it is let go
  released: false,  // true until the next step after SPACE is let go
};

// The thumb stick of the phone version: -1..1 each way (0, 0 = nobody touches it)
const touchStick = { x: 0, y: 0 };

// A key goes down. "again" = the auto-repeat of a key that is held.
function pressKey(code, again) {
  if (!again) justPressed[code] = true;  // holding a key repeats keydown; ignore repeats
  repeatPressed[code] = true;
  keys[code] = true;
  if (again) return;
  if (code === 'KeyM') NHL.events.emit('muteToggle');
  if (code === 'KeyV') NHL.events.emit('viewToggle');
  if (code === 'KeyN') NHL.events.emit('minimapToggle');
  if (code === 'KeyG') NHL.events.emit('graphicsToggle');   // 3D graphics quality
  if (code === 'KeyF') NHL.events.emit('fpsToggle');        // frames-per-second counter
  // Only a press made DURING a match can charge a shot
  if (code === 'Space' && game.screen === 'play') shootButton.held = true;
}

function releaseKey(code) {
  keys[code] = false;
  if (code === 'Space') {
    if (shootButton.held) shootButton.released = true;
    shootButton.held = false;
  }
}

window.addEventListener('keydown', function (e) {
  if (NO_SCROLL_KEYS.indexOf(e.code) >= 0) e.preventDefault();
  // Keys together with Cmd / Windows belong to the computer, and on a Mac
  // the browser never tells us when they go up: let go of everything, or a
  // skater would keep skating on his own.
  if (e.metaKey || e.code === 'MetaLeft' || e.code === 'MetaRight') {
    releaseAllKeys();
    return;
  }
  // Ctrl sits right under SHIFT (burst). In a match Ctrl + S / D / E / R must
  // not open "save page" or reload: they count as S / D / E / R. In the
  // menus these are browser shortcuts, not game keys.
  if (e.ctrlKey || e.altKey) {
    if (game.screen !== 'play' || game.paused) return;
    e.preventDefault();
  }
  pressKey(e.code, e.repeat);
});

window.addEventListener('keyup', function (e) { releaseKey(e.code); });

// If the window loses focus we never get the keyup events, so let go of
// every key. Otherwise a skater could keep skating on their own.
window.addEventListener('blur', function () {
  releaseAllKeys();
  NHL.events.emit('focusLost');
});

// Switching to another browser tab also pauses the match
document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    releaseAllKeys();
    NHL.events.emit('focusLost');
  }
});

// Ctrl + W (skating up with a finger on Ctrl) closes the tab and no page can
// stop that, but the browser asks first if we want it to. Only while a match
// is really being played: paused, or in the menus, closing is just closing.
window.addEventListener('beforeunload', function (e) {
  if (game.screen !== 'play' || game.paused || game.phase === 'over') return;
  e.preventDefault();
  e.returnValue = '';
});

function releaseAllKeys() {
  for (const code in keys) keys[code] = false;
  shootButton.held = false;
  shootButton.released = false;
  NHL.events.emit('keysReleased');   // (a phone lets go of its fingers too: src/phone/pad.js)
}

function isDown(code) {
  return keys[code] === true;
}

function wasPressed(code) {
  return justPressed[code] === true;
}

// For moving through menus: a held arrow key keeps moving (key repeat).
function menuPressed(code) {
  return repeatPressed[code] === true;
}

function confirmPressed() {
  return wasPressed('Space') || wasPressed('Enter') || wasPressed('NumpadEnter');
}

// Called by main.js after every simulation step. A key press that
// happens between two steps is kept until a step has seen it, so no
// press is ever lost or counted twice, however fast or slow the frames are.
function endInputStep() {
  for (const code in justPressed) delete justPressed[code];
  for (const code in repeatPressed) delete repeatPressed[code];
  shootButton.released = false;
}

// Direction the player is pushing (WASD, arrows or the thumb stick), as an x/y pair.
function readMoveInput() {
  if (touchStick.x || touchStick.y) return { x: touchStick.x, y: touchStick.y };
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

// The BEHIND PLAYER camera (render3d/playcams.js) looks toward the net
// you attack, so "up the screen" means toward that net: turn the keys
// the same way (W = toward the net, D = to the right on the screen).
// The Sharks attack +x, so W -> +x and D -> +y.
function turnForCamera(move) {
  if (typeof cameraTurnsKeys !== 'function' || !cameraTurnsKeys()) return move;
  const dir = teamDir(0);
  return { x: -move.y * dir, y: move.x * dir };
}

// Everything the keyboard says for this step, in one small object.
// (Same shape as NO_COMMAND in sim/match.js.)
function readCommand() {
  const stick = touchStick.x !== 0 || touchStick.y !== 0;
  const move = turnForCamera(readMoveInput());
  // While you hold SHOOT, up / down picks a corner. A thumb is never exactly
  // level, so a stick has to be pushed clearly up or down for that.
  if (stick && shootButton.held && Math.abs(move.y) < STICK_CORNER) move.y = 0;
  const next = typeof mouse !== 'undefined' && mouse.next;   // the NEXT PERIOD button (ui/mouse.js)
  if (next) mouse.next = false;
  return {
    moveX: move.x,
    moveY: move.y,
    stick: stick,                // from a thumb: it trembles a little (sim/skaters.js keepsHisPlace)
    burst: wasPressed('ShiftLeft') || wasPressed('ShiftRight'),
    pass: wasPressed('KeyE'),
    check: wasPressed('KeyR'),   // body check
    poke: wasPressed('KeyQ'),    // poke check (without the puck), or fake a shot (while charging)
    protect: isDown('KeyQ'),     // hold with the puck: shield it
    switchTo: wasPressed('KeyE'),// without the puck E switches skater (sim/moves.js decides)
    change: wasPressed('KeyX'),  // change lines now
    shootHeld: shootButton.held,
    shootReleased: shootButton.released,
    next: next,
    skip: confirmPressed(),      // on after a whistle (sim/rules.js)
  };
}

NHL.input = { keys: keys, shootButton: shootButton, readCommand: readCommand };
