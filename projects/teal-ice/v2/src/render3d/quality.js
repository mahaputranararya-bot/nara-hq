// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/quality.js
// =====================================================================
//  What this file does:
//    The 3D GRAPHICS LEVEL: LOW, MEDIUM, HIGH or AUTO, and the
//    frames-per-second (FPS) counter.
//
//    - G cycles AUTO -> LOW -> MEDIUM -> HIGH -> AUTO. The browser
//      remembers the choice. What each level turns on is listed in
//      CONFIG.GRAPHICS (src/config.js).
//    - AUTO starts at the level that worked last time (HIGH the very
//      first time). After the first second of play it measures the FPS
//      for 3 seconds. Below CONFIG.AUTO_MIN_FPS it steps down one level
//      and measures again. It keeps checking every 10 seconds, and
//      remembers the level that worked for next time. It never steps up
//      by itself (that would make the picture flicker between levels).
//    - F shows a small counter: FPS, the level, and how many things the
//      graphics card drew this frame ("draw calls").
//
//    Other 3D files ask "what's on?" with gfx() (for example
//    gfx().shadows), and are told about a change through
//    onGraphicsChange(function () { ... }).
//
//  Provides: GFX, gfx, onGraphicsChange, startingGraphicsLevel,
//            applyGraphics, cycleGraphics, measureFps, drawFpsCounter
//  Needs:    CONFIG.GRAPHICS, CONFIG.AUTO_MIN_FPS, NHL.events,
//            ctx / drawText (render2d), showNote (views.js, at run time)
// =====================================================================

'use strict';

const GRAPHICS_SAVE_KEY = 'nhl27-firas-graphics';    // 'auto', 'low', 'medium' or 'high'
const AUTO_SAVE_KEY = 'nhl27-firas-auto-level';      // the level AUTO settled on last time
const FPS_SAVE_KEY = 'nhl27-firas-fps';
const GRAPHICS_ORDER = ['auto', 'low', 'medium', 'high'];
const LEVELS = ['low', 'medium', 'high'];            // from cheapest to best

const GFX = {
  choice: 'auto',       // what the player picked with G
  level: 'high',        // the level in use right now (AUTO picks this itself)
  showFps: false,
  listeners: [],        // functions to call when the level changes
  // FPS measuring
  frames: 0,
  time: 0,
  fps: 0,               // the last measured frames per second (updated twice a second)
  // AUTO
  autoWarmup: 1,        // seconds to wait before measuring (new pictures are being prepared)
  autoFrames: 0,
  autoTime: 0,
  autoWindow: 3,        // seconds per measurement
};

function readSaved(key) {
  try { return window.localStorage.getItem(key); } catch (err) { return null; }
}
function writeSaved(key, value) {
  try { window.localStorage.setItem(key, value); } catch (err) { /* blocked: fine, just not remembered */ }
}

// The settings of the level in use (see CONFIG.GRAPHICS)
function gfx() {
  return CONFIG.GRAPHICS[GFX.level];
}

function onGraphicsChange(fn) {
  GFX.listeners.push(fn);
}

// Read the saved choice. Called once, before the renderer is made,
// because the renderer's smooth-edges setting must be chosen up front.
function startingGraphicsLevel() {
  const saved = readSaved(GRAPHICS_SAVE_KEY);
  GFX.choice = GRAPHICS_ORDER.indexOf(saved) >= 0 ? saved : 'auto';
  if (GFX.choice === 'auto') {
    const autoLevel = readSaved(AUTO_SAVE_KEY);
    GFX.level = LEVELS.indexOf(autoLevel) >= 0 ? autoLevel : 'high';
  } else {
    GFX.level = GFX.choice;
  }
  GFX.showFps = readSaved(FPS_SAVE_KEY) === 'on';
  return GFX.level;
}

// Switch to a level and tell every 3D file to update itself
function applyGraphics(level) {
  GFX.level = level;
  GFX.autoWarmup = 1;
  GFX.autoFrames = 0;
  GFX.autoTime = 0;
  for (const fn of GFX.listeners) fn(gfx());
}

// G was pressed: the next choice
function cycleGraphics() {
  const next = GRAPHICS_ORDER[(GRAPHICS_ORDER.indexOf(GFX.choice) + 1) % GRAPHICS_ORDER.length];
  GFX.choice = next;
  writeSaved(GRAPHICS_SAVE_KEY, next);
  let level = next;
  if (next === 'auto') {
    const autoLevel = readSaved(AUTO_SAVE_KEY);
    level = LEVELS.indexOf(autoLevel) >= 0 ? autoLevel : 'high';
  }
  if (NHL.r3d.ready) applyGraphics(level);
  else GFX.level = level;
  if (typeof showNote === 'function') {
    showNote('GRAPHICS: ' + (next === 'auto' ? 'AUTO (' + CONFIG.GRAPHICS[level].label + ')' : CONFIG.GRAPHICS[level].label) + '  (G to change)');
  }
}

// Called every 3D frame with the real seconds since the last frame
function measureFps(dt) {
  if (!(dt > 0)) return;
  GFX.frames += 1;
  GFX.time += dt;
  if (GFX.time >= 0.5) {
    GFX.fps = GFX.frames / GFX.time;
    GFX.frames = 0;
    GFX.time = 0;
  }
  if (GFX.choice !== 'auto' || game.paused) return;
  if (GFX.autoWarmup > 0) {
    GFX.autoWarmup -= dt;
    return;
  }
  GFX.autoFrames += 1;
  GFX.autoTime += dt;
  if (GFX.autoTime < GFX.autoWindow) return;
  const fps = GFX.autoFrames / GFX.autoTime;
  GFX.autoFrames = 0;
  GFX.autoTime = 0;
  GFX.autoWindow = 10;   // after the first check, check every 10 seconds
  const i = LEVELS.indexOf(GFX.level);
  if (fps < CONFIG.AUTO_MIN_FPS && i > 0) {
    const lower = LEVELS[i - 1];
    writeSaved(AUTO_SAVE_KEY, lower);
    GFX.autoWindow = 3;
    applyGraphics(lower);
    if (typeof showNote === 'function') showNote('GRAPHICS: AUTO -> ' + CONFIG.GRAPHICS[lower].label);
  } else if (fps >= CONFIG.AUTO_MIN_FPS) {
    writeSaved(AUTO_SAVE_KEY, GFX.level);   // this level works: start here next time
  }
}

// The small counter in the bottom-left corner (F)
function drawFpsCounter() {
  if (!GFX.showFps) return;
  const r3d = NHL.r3d;
  const text = Math.round(GFX.fps) + ' FPS  ·  ' + gfx().label + (GFX.choice === 'auto' ? ' (AUTO)' : '') +
    '  ·  ' + (r3d.drawCalls || 0) + ' draws  ·  ' + Math.round((r3d.triangles || 0) / 1000) + 'k triangles';
  ctx.fillStyle = 'rgba(8, 14, 16, 0.75)';
  ctx.fillRect(10, VIEW_H - 34, 420, 26);
  drawText(text, 20, VIEW_H - 21, 14, GFX.fps >= 55 ? '#7fe0a0' : GFX.fps >= 40 ? COLORS.orange : '#ff6b6b', 'left', FONT_TEXT);
}

NHL.events.on('graphicsToggle', cycleGraphics);
NHL.events.on('fpsToggle', function () {
  GFX.showFps = !GFX.showFps;
  writeSaved(FPS_SAVE_KEY, GFX.showFps ? 'on' : 'off');
});
