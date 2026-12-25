// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/view.js
// =====================================================================
//  What this file does:
//    Sets up the drawing area (the canvas), and is the ONE place where
//    the game's metres turn into screen pixels:
//      worldToScreen(x, y)  a point on the ice (metres) -> pixels on screen
//      toPixels(m)          a length in metres         -> pixels
//    Plus small drawing helpers (text, circles, rounded boxes) used by
//    every other render2d file.
//
//    The game is always drawn at 1280 x 720 "logical" pixels, then
//    scaled to fit the window. The top 87 pixels are the scoreboard.
//    (A phone is wider than 16:9: there the picture fills the whole window,
//    and VIEW_LEFT / VIEW_RIGHT say how far it goes on beside those 1280.)
//
//    paintOnOtherCanvas() lets the 3D view borrow these drawing functions
//    to paint the rink lines onto the 3D ice (src/render3d/rink.js).
//
//  Provides: canvas, ctx, VIEW_W, VIEW_H, VIEW_LEFT, VIEW_RIGHT, VIEW2D,
//            worldToScreen, toPixels,
//            resizeCanvas, resetCanvasTransform, paintOnOtherCanvas,
//            FONT_BIG, FONT_TEXT,
//            drawText, drawBigText, drawTextToFit, roundedRectPath,
//            fillCircle, strokeCircle, drawJerseyDot
//  Needs:    COLORS (config.js), RINK (sim/rink.js, only when painting
//            on another canvas)
// =====================================================================

'use strict';

const canvas = document.getElementById('game');
// "let", not "const": paintOnOtherCanvas() below swaps it for a moment.
let ctx = canvas.getContext('2d');

const VIEW_W = 1280;
const VIEW_H = 720;
// The left and right end of the picture: 0 and 1280, or further out on a phone
let VIEW_LEFT = 0;
let VIEW_RIGHT = VIEW_W;

// How the rink sits on the screen. 19.3 pixels per metre makes the rink
// 1177 pixels long, the same length as v1's rink, so everything moves
// across the screen at the same speed as in v1. (A real rink is longer
// and thinner than v1's was, so it is a bit less tall on screen.)
const VIEW2D = {
  scale: 19.3,                // pixels per metre
  cx: VIEW_W / 2,             // where centre ice is drawn: the middle of
  cy: (87 + VIEW_H) / 2,      // the area under the scoreboard
  alpha: 1,                   // how far we are between the last two game steps (0..1), see players.js
};

function worldToScreen(x, y) {
  return { x: VIEW2D.cx + x * VIEW2D.scale, y: VIEW2D.cy + y * VIEW2D.scale };
}

function toPixels(metres) {
  return metres * VIEW2D.scale;
}

// Fit the 16:9 game into the window as big as possible without
// stretching it, and match the screen's pixel density (devicePixelRatio)
// so lines and text stay sharp on high-resolution laptop screens.
function resizeCanvas() {
  const room = phoneWindow();   // (src/phone/phone.js; on a laptop simply the window)
  const scale = Math.min(room.w / VIEW_W, room.h / VIEW_H);
  let cssWidth = Math.floor(VIEW_W * scale);
  const cssHeight = Math.floor(VIEW_H * scale);
  VIEW_LEFT = 0;
  VIEW_RIGHT = VIEW_W;
  if (phoneOn() && room.w > cssWidth) {
    cssWidth = Math.floor(room.w);
    const extra = (cssWidth / scale - VIEW_W) / 2;
    VIEW_LEFT = -extra;
    VIEW_RIGHT = VIEW_W + extra;
  }
  // The stage holds this canvas and the 3D canvas; both fill it (style.css)
  const stage = document.getElementById('stage') || canvas;
  stage.style.width = cssWidth + 'px';
  stage.style.height = cssHeight + 'px';

  const dpr = phoneOn() ? Math.min(PHONE.SHARP_2D, window.devicePixelRatio || 1) : window.devicePixelRatio || 1;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  resetCanvasTransform();
}

// After this, every drawing command can use 1280 x 720 coordinates.
function resetCanvasTransform() {
  const k = canvas.width / (VIEW_RIGHT - VIEW_LEFT);
  ctx.setTransform(k, 0, 0, canvas.height / VIEW_H, -VIEW_LEFT * k, 0);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Run drawFn with every 2D drawing helper pointed at ANOTHER canvas.
// The whole rink is scaled so that it is "rinkPixels" wide and its top-left
// corner (RINK.left, RINK.top) lands at (0, 0) of that canvas.
// Line widths grow with the scale, so the picture looks exactly like the
// 2D view, only bigger. Afterwards everything is put back.
function paintOnOtherCanvas(otherCtx, rinkPixels, drawFn) {
  const saved = { ctx: ctx, scale: VIEW2D.scale, cx: VIEW2D.cx, cy: VIEW2D.cy };
  const k = rinkPixels / (RINK.length * VIEW2D.scale);   // how much bigger than the 2D view
  ctx = otherCtx;
  // In "2D view pixels", put the rink's top-left corner at (0, 0)
  VIEW2D.cx = -RINK.left * VIEW2D.scale;
  VIEW2D.cy = -RINK.top * VIEW2D.scale;
  ctx.save();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  try {
    drawFn();
  } finally {
    ctx.restore();
    ctx = saved.ctx;
    VIEW2D.scale = saved.scale;
    VIEW2D.cx = saved.cx;
    VIEW2D.cy = saved.cy;
  }
}


// ---------------------------------------------------------------------
//  Drawing helpers
// ---------------------------------------------------------------------
const FONT_BIG = '"Arial Black", "Arial Bold", Impact, sans-serif';
const FONT_TEXT = 'Arial, Helvetica, sans-serif';

// (Phones have no "Arial Black": there the big letters are made extra bold instead)
function bigWeight(font) {
  return phoneOn() && (!font || font === FONT_BIG) ? '900 ' : '';
}

function drawText(text, x, y, size, color, align, font) {
  ctx.font = bigWeight(font) + size + 'px ' + (font || FONT_BIG);
  ctx.fillStyle = color;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

// Big text with a dark outline, so it reads well on top of the white ice
function drawBigText(text, x, y, size, color) {
  ctx.font = bigWeight() + size + 'px ' + FONT_BIG;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size / 9);
  ctx.strokeStyle = COLORS.black;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// Like drawText, but shrinks the font until the text fits in maxWidth
function drawTextToFit(text, x, y, size, maxWidth, color, align, font) {
  const family = font || FONT_BIG;
  const weight = bigWeight(family);
  ctx.font = weight + size + 'px ' + family;
  while (size > 10 && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = weight + size + 'px ' + family;
  }
  drawText(text, x, y, size, color, align, family);
}

// A rectangle with rounded corners (drawn by hand so it works in older browsers too)
function roundedRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - r);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

function fillCircle(x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function strokeCircle(x, y, r, color, width) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// A round team badge in the team's three colours (no logos are ever drawn).
// r = radius in pixels (18 if left out).
function drawJerseyDot(x, y, team, r) {
  r = r || 18;
  // A logo loaded in Custom Content (ui/logos.js) replaces the dot
  const logo = typeof teamLogo === 'function' ? teamLogo(team.code) : null;
  if (logo) {
    drawLogoInCircle(ctx, logo, x, y, r * 1.1);
    return;
  }
  fillCircle(x, y, r, team.secondary);
  fillCircle(x, y, r * 0.83, team.primary);
  ctx.fillStyle = team.accent;
  ctx.fillRect(x - r * 0.83, y - r * 0.17, r * 1.66, r * 0.34);
}
