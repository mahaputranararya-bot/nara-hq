// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/ui/mouse.js
// =====================================================================
//  What this file does:
//    The MOUSE in the menus. (It never steers the match.)
//
//    HOW IT WORKS: while a screen draws a button, a list line or a card,
//    it calls clickArea(...) with the same numbers it draws with. So what
//    you see and what you can click are always the same thing. Every new
//    picture makes a new list of areas.
//
//      - Moving the mouse over an area "hovers" it (a menu line lights up).
//        A mouse that lies still never does anything, so it can't take the
//        selection away from the arrow keys.
//      - A click counts when the button goes down AND up on the same area.
//        It is kept until the next game step, like a key press (input.js),
//        so none is lost or counted twice.
//      - Pressing on a place that is not an area does nothing at all.
//
//    During a match the cursor hides after a moment. Moving the mouse
//    shows it again, with a small pause button.
//
//  Provides: mouse, clickArea, clearClickAreas, beginClickAreas,
//            finishClickAreas, mouseIsOver, mouseIsAwake, updateMouse,
//            drawButton, drawPauseButton, drawNextPeriodButton
//  Needs:    canvas / ctx / VIEW_W / VIEW_H / drawing helpers
//            (render2d/view.js), game, setPaused (ui/screens.js) when a
//            picture is drawn
// =====================================================================

'use strict';

const MOUSE = {
  SLEEP: 2,          // seconds without moving before the cursor hides in a match
  WHEEL_LINE: 30,    // some browsers count the wheel in lines: one line = this many pixels
};

const mouse = {
  x: -1, y: -1,          // where the cursor is, in the game's own 1280 x 720 picture
  onGame: false,         // over the game (not over a web panel like SOUND SETTINGS)
  idle: 99,              // seconds since it last moved
  moved: false,          // it moved since the last game step
  lastX: null, lastY: null,   // the last place in the window (to see real movement)
  areas: [],             // what can be clicked in the picture you see now
  drawing: [],           // the same list for the picture being drawn
  over: null,            // the id of the area under the cursor
  pressed: null,         // the area where the button went down
  clicked: null,         // a click waiting for the next game step: { area, x, y }
  wheel: 0,              // how far the wheel turned since the last game step (pixels)
  next: false,           // "next period" was clicked: goes to the match with the keys (readCommand)
};

// ---------------------------------------------------------------------
//  Areas (called while drawing)
// ---------------------------------------------------------------------
function beginClickAreas() {
  mouse.drawing = [];
}

// A box on top of everything (an "are you sure?") calls this first:
// nothing under it can be clicked.
function clearClickAreas() {
  mouse.drawing = [];
}

// This thing can be clicked. x, y, w, h: the numbers it is drawn with (a
// menu that slides in takes its areas along).
// what: { click(x, y), hover(), hold(x, y), wheel(pixels), arrow }, all of
// them if you like. x and y are in the game's picture (1280 x 720).
//   hold   called every step while the button is held down on it (sliders)
//   clip   [x, y, w, h]: only this part of the screen counts (a scrolled list)
//   arrow  true: no hand cursor here
function clickArea(id, x, y, w, h, what) {
  let left = x;
  let top = y;
  let right = x + w;
  let bottom = y + h;
  if (what.clip) {
    left = Math.max(left, what.clip[0]);
    top = Math.max(top, what.clip[1]);
    right = Math.min(right, what.clip[0] + what.clip[2]);
    bottom = Math.min(bottom, what.clip[1] + what.clip[3]);
    if (right <= left || bottom <= top) return;
  }
  // From "where it is drawn" to the canvas's real pixels, and back to 1280 x 720
  const m = ctx.getTransform();
  const kx = (VIEW_RIGHT - VIEW_LEFT) / canvas.width;
  const ky = VIEW_H / canvas.height;
  mouse.drawing.push({
    id: id, what: what,
    left: (left * m.a + m.e) * kx + VIEW_LEFT, right: (right * m.a + m.e) * kx + VIEW_LEFT,
    top: (top * m.d + m.f) * ky, bottom: (bottom * m.d + m.f) * ky,
  });
}

// The area at a place (the last one drawn is on top)
function areaAt(x, y) {
  for (let i = mouse.areas.length - 1; i >= 0; i--) {
    const a = mouse.areas[i];
    if (x >= a.left && x < a.right && y >= a.top && y < a.bottom) return a;
  }
  return null;
}

// The picture is ready: its list counts from now on. Called by views.js.
// dt = real seconds since the last picture
function finishClickAreas(dt) {
  mouse.areas = mouse.drawing;
  mouse.idle += dt;
  const a = mouse.onGame ? areaAt(mouse.x, mouse.y) : null;
  mouse.over = a ? a.id : null;
  const playing = game.screen === 'play' && !game.paused && !replay.free;
  let look = 'default';
  if (playing && mouse.idle > MOUSE.SLEEP) look = 'none';
  else if (a && !a.what.arrow) look = 'pointer';
  else if (game.screen === 'play' && replay.free && NHL.views.mode === '3d') look = freeCam.dragging ? 'grabbing' : 'grab';
  if (document.body.style.cursor !== look) document.body.style.cursor = look;
}

function mouseIsOver(id) {
  return mouse.over === id && mouseIsAwake();
}

// Moved a moment ago (or in a menu, where the cursor always shows)
function mouseIsAwake() {
  return mouse.onGame && (mouse.idle <= MOUSE.SLEEP || game.screen !== 'play' || game.paused || replay.free);
}

// ---------------------------------------------------------------------
//  The browser's mouse messages
// ---------------------------------------------------------------------
// From a place in the window to the game's 1280 x 720 picture
function placeMouse(e) {
  const box = canvas.getBoundingClientRect();
  mouse.x = box.width > 0 ? VIEW_LEFT + (e.clientX - box.left) / box.width * (VIEW_RIGHT - VIEW_LEFT) : -1;
  mouse.y = box.height > 0 ? (e.clientY - box.top) / box.height * VIEW_H : -1;
  mouse.onGame = e.target === canvas && !phoneOn();   // (after a touch, browsers send pretend mouse messages)
}

window.addEventListener('mousemove', function (e) {
  placeMouse(e);
  if (e.buttons === 0) mouse.pressed = null;   // let go outside the window
  // (Browsers also send this when only the page changed under a still mouse)
  if (e.clientX === mouse.lastX && e.clientY === mouse.lastY) return;
  mouse.lastX = e.clientX;
  mouse.lastY = e.clientY;
  mouse.moved = true;
  mouse.idle = 0;
});

window.addEventListener('mousedown', function (e) {
  placeMouse(e);
  mouse.idle = 0;
  if (e.button !== 0) return;
  mouse.pressed = mouse.onGame ? areaAt(mouse.x, mouse.y) : null;
});

window.addEventListener('mouseup', function (e) {
  placeMouse(e);
  if (e.button !== 0) return;
  const from = mouse.pressed;
  mouse.pressed = null;
  if (!from || !mouse.onGame) return;
  const a = areaAt(mouse.x, mouse.y);
  if (a && a.id === from.id) mouse.clicked = { area: a, x: mouse.x, y: mouse.y };
});

window.addEventListener('wheel', function (e) {
  if (e.target !== canvas) return;
  mouse.wheel += e.deltaMode === 1 ? e.deltaY * MOUSE.WHEEL_LINE : e.deltaMode === 2 ? e.deltaY * VIEW_H : e.deltaY;
}, { passive: true });

document.addEventListener('mouseleave', function () { mouse.onGame = false; });
window.addEventListener('blur', function () { mouse.pressed = null; mouse.clicked = null; });

// A new screen: a click meant for the old one must not count here
NHL.events.on('screenChange', function () {
  mouse.pressed = null;
  mouse.clicked = null;
  mouse.areas = [];
});

NHL.events.on('phoneChange', function () {   // fingers now, or a mouse again (src/phone/phone.js)
  mouse.onGame = false;
  mouse.pressed = null;
  mouse.clicked = null;
});

// ---------------------------------------------------------------------
//  One game step (called first by updateScreens, ui/screens.js).
//  Returns true when a click did something: the keys wait one step then.
// ---------------------------------------------------------------------
function updateMouse() {
  const moved = mouse.moved;
  const click = mouse.clicked;
  const wheel = mouse.wheel;
  mouse.moved = false;
  mouse.clicked = null;
  mouse.wheel = 0;
  if (click) {
    if (click.area.what.hover) click.area.what.hover();
    if (click.area.what.click) {
      click.area.what.click(click.x, click.y);
      return !mouse.next;
    }
  }
  if (mouse.pressed && mouse.pressed.what.hold) {
    mouse.pressed.what.hold(mouse.x, mouse.y);
    return false;
  }
  if (!mouse.onGame) return false;
  const a = moved || wheel ? areaAt(mouse.x, mouse.y) : null;
  if (!a) return false;
  if (moved && a.what.hover) a.what.hover();
  if (wheel && a.what.wheel) a.what.wheel(wheel);
  return false;
}

// ---------------------------------------------------------------------
//  Buttons
// ---------------------------------------------------------------------
// A button in the style of the menus. o (all optional):
//   key     the key that does the same, small on the right: 'ENTER'
//   on      lit up also without the mouse
//   size    letter size;  hover: called when the mouse comes over it
function drawButton(id, x, y, w, h, label, click, o) {
  o = o || {};
  const lit = o.on || mouseIsOver(id);
  ctx.fillStyle = lit ? 'rgba(0, 163, 173, 0.96)' : 'rgba(12, 26, 30, 0.94)';
  roundedRectPath(x, y, w, h, 5);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = lit ? COLORS.orange : '#2f5057';
  ctx.stroke();
  const size = o.size || 18;
  if (o.key) {
    ctx.font = (size - 5) + 'px ' + FONT_TEXT;
    const keyW = ctx.measureText(o.key).width;
    drawTextToFit(label, x + (w - keyW - 12) / 2, y + h / 2 + 1, size, w - keyW - 34, COLORS.white);
    drawText(o.key, x + w - 10, y + h / 2 + 1, size - 5, lit ? '#e9fbfc' : '#8fb4b9', 'right', FONT_TEXT);
  } else {
    drawTextToFit(label, x + w / 2, y + h / 2 + 1, size, w - 12, COLORS.white);
  }
  clickArea(id, x, y, w, h, { click: click, hover: o.hover });
}

// The small pause button in a match. It is only there (to see and to click)
// while the mouse is awake. Always in the same corner, in both views.
const PAUSE_BUTTON = { x: 1216, y: 98, size: 44 };

function drawPauseButton() {
  if (game.screen !== 'play' || game.paused || replay.free || !mouseIsAwake()) return;
  const b = PAUSE_BUTTON;
  const lit = mouseIsOver('pause');
  ctx.fillStyle = lit ? 'rgba(0, 163, 173, 0.96)' : 'rgba(8, 14, 16, 0.8)';
  roundedRectPath(b.x, b.y, b.size, b.size, 6);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = lit ? COLORS.orange : '#2f5057';
  ctx.stroke();
  ctx.fillStyle = COLORS.white;
  ctx.fillRect(b.x + 13, b.y + 12, 6, 20);
  ctx.fillRect(b.x + 25, b.y + 12, 6, 20);
  clickArea('pause', b.x, b.y, b.size, b.size, { click: function () { setPaused(true, false); } });
}

// The break between periods: a button to go on at once
function drawNextPeriodButton(y) {
  if (game.paused || !mouseIsAwake()) return;
  const more = game.period >= CONFIG.NUM_PERIODS ? 'ON TO OVERTIME' : 'NEXT PERIOD';
  drawButton('nextperiod', VIEW_W / 2 - 120, y, 240, 38, more, function () { mouse.next = true; });
}
