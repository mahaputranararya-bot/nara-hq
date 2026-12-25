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
//    - AUTO starts at the level that worked last time. The very first
//      time it guesses from the graphics chip's name (guessStartLevel):
//      a big gaming chip starts at HIGH, a laptop chip (Intel, ...) at
//      MEDIUM, software drawing at LOW. After the first second it
//      measures the FPS for 3 seconds. Below CONFIG.AUTO_MIN_FPS it steps
//      down one level (two if it is very slow) and measures again. On
//      LOW, if it is still slow, it draws fewer pixels (sharpness 80%,
//      then 65%). It keeps checking every 10 seconds, and remembers what
//      worked for next time. It never steps up by itself (that would
//      make the picture flicker between levels).
//    - F shows a small counter: FPS, the level, and how many things the
//      graphics card drew this frame ("draw calls").
//
//    Other 3D files ask "what's on?" with gfx() (for example
//    gfx().shadows), and are told about a change through
//    onGraphicsChange(function () { ... }).
//
//  Provides: GFX, gfx, onGraphicsChange, startingGraphicsLevel, guessStartLevel,
//            applyGraphics, cycleGraphics, measureFps, drawFpsCounter
//  Needs:    CONFIG.GRAPHICS, CONFIG.AUTO_MIN_FPS, NHL.events,
//            ctx / drawText (render2d), showNote (views.js, at run time)
// =====================================================================

'use strict';

const GRAPHICS_SAVE_KEY = 'nhl27-firas-graphics';    // 'auto', 'low', 'medium' or 'high'
const AUTO_SAVE_KEY = 'nhl27-firas-auto-level';      // the level AUTO settled on last time
const FPS_SAVE_KEY = 'nhl27-firas-fps';
const SCALE_SAVE_KEY = 'nhl27-firas-auto-scale';     // AUTO on LOW: share of the pixels drawn (1, 0.8 or 0.65)
const AUTO_SCALES = [1, 0.8, 0.65];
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
  renderScale: 1,       // AUTO on a slow computer: draw fewer pixels (resize3d in scene.js)
  chip: '',             // the graphics chip's name, if the browser tells us (for the F counter)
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

// The very first time AUTO runs: a sensible starting level from the
// graphics chip's name (WebGL tells us, on this computer only; nothing
// is sent anywhere). AUTO still measures and steps down if it is wrong.
function guessStartLevel() {
  let name = '';
  try {
    const test = document.createElement('canvas');
    const gl = test.getContext('webgl2') || test.getContext('webgl');
    if (gl) {
      name = String(gl.getParameter(gl.RENDERER) || '');
      // Chrome and Safari only say "WebKit WebGL" here; ask for the real name
      if (/^webkit/i.test(name)) {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || name);
      }
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();   // give the spare canvas's memory back
    }
  } catch (err) { name = ''; }
  GFX.chip = name;
  if (phoneOn()) return 'low';   // a phone starts light; a smooth title takes it up (src/phone/pages.js)
  const cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name) || cores <= 2) return 'low';
  if (/nvidia|geforce|quadro|rtx|gtx|radeon rx|radeon pro|apple m\d/i.test(name)) return 'high';
  return 'medium';   // Intel, AMD laptop chips, phones/tablets, or unknown
}

// Read the saved choice. Called once, before the renderer is made,
// because the renderer's smooth-edges setting must be chosen up front.
function startingGraphicsLevel() {
  const saved = readSaved(GRAPHICS_SAVE_KEY);
  GFX.choice = GRAPHICS_ORDER.indexOf(saved) >= 0 ? saved : 'auto';
  if (GFX.choice === 'auto') {
    const autoLevel = readSaved(AUTO_SAVE_KEY);
    GFX.level = LEVELS.indexOf(autoLevel) >= 0 ? autoLevel : guessStartLevel();
    const scale = Number(readSaved(SCALE_SAVE_KEY));
    GFX.renderScale = GFX.level === 'low' && AUTO_SCALES.indexOf(scale) > 0 ? scale : 1;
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
  GFX.renderScale = 1;   // a level picked by hand is drawn at full sharpness
  if (next === 'auto') {
    const autoLevel = readSaved(AUTO_SAVE_KEY);
    level = LEVELS.indexOf(autoLevel) >= 0 ? autoLevel : guessStartLevel();
    const scale = Number(readSaved(SCALE_SAVE_KEY));
    if (level === 'low' && AUTO_SCALES.indexOf(scale) > 0) GFX.renderScale = scale;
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
  const scaleStep = AUTO_SCALES.indexOf(GFX.renderScale);
  if (fps < CONFIG.AUTO_MIN_FPS && i > 0) {
    // very slow (under 60% of the target): skip a level
    const lower = LEVELS[fps < CONFIG.AUTO_MIN_FPS * 0.6 ? Math.max(0, i - 2) : i - 1];
    writeSaved(AUTO_SAVE_KEY, lower);
    GFX.autoWindow = 3;
    applyGraphics(lower);
    if (typeof showNote === 'function' && !phoneOn()) showNote('GRAPHICS: AUTO -> ' + CONFIG.GRAPHICS[lower].label);
  } else if (fps < CONFIG.AUTO_MIN_FPS && scaleStep < AUTO_SCALES.length - 1) {
    // already LOW: draw fewer pixels (the picture gets a little softer)
    GFX.renderScale = AUTO_SCALES[Math.max(0, scaleStep) + 1];
    writeSaved(SCALE_SAVE_KEY, String(GFX.renderScale));
    GFX.autoWindow = 3;
    applyGraphics('low');
    if (typeof showNote === 'function' && !phoneOn()) showNote('GRAPHICS: AUTO -> LOW, sharpness ' + Math.round(GFX.renderScale * 100) + '%');
  } else if (fps >= CONFIG.AUTO_MIN_FPS) {
    writeSaved(AUTO_SAVE_KEY, GFX.level);   // this level works: start here next time
    writeSaved(SCALE_SAVE_KEY, String(GFX.renderScale));
  }
}

// The small counter in the bottom-left corner (F)
function drawFpsCounter() {
  if (!GFX.showFps) return;
  if (phoneOn()) {
    drawPhoneFps();
    return;
  }
  const r3d = NHL.r3d;
  const text = Math.round(GFX.fps) + ' FPS  ·  ' + gfx().label + (GFX.choice === 'auto' ? ' (AUTO)' : '') +
    (GFX.renderScale < 1 ? ' ' + Math.round(GFX.renderScale * 100) + '%' : '') +
    '  ·  ' + (r3d.drawCalls || 0) + ' draws  ·  ' + Math.round((r3d.triangles || 0) / 1000) + 'k triangles';
  ctx.fillStyle = 'rgba(8, 14, 16, 0.75)';
  ctx.fillRect(10, VIEW_H - 34, 470, 26);
  drawText(text, 20, VIEW_H - 21, 14, GFX.fps >= 55 ? '#7fe0a0' : GFX.fps >= 40 ? COLORS.orange : '#ff6b6b', 'left', FONT_TEXT);
}

NHL.events.on('graphicsToggle', cycleGraphics);
NHL.events.on('fpsToggle', function () {
  GFX.showFps = !GFX.showFps;
  writeSaved(FPS_SAVE_KEY, GFX.showFps ? 'on' : 'off');
});
