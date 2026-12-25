// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/views.js
// =====================================================================
//  What this file does:
//    Chooses which view draws the match: the 3D broadcast view (the
//    default) or the Classic top-down 2D view. Press V to switch.
//
//    - The SAME game logic runs underneath both, so switching in the
//      middle of a match changes nothing about the game, only the look.
//    - Menus (title, team select) are drawn by the 2D canvas in both
//      views. In 3D, the RESULT screen shows the arena behind it (slow
//      camera orbit, cheering crowd, confetti when the Sharks win).
//    - If this computer can't draw 3D (no WebGL, or lib/three.min.js is
//      missing), the game quietly uses the Classic 2D view. It writes a
//      short note in the console (an "info" line, not an error).
//    - Your choice is remembered by the browser for next time.
//
//  Provides: NHL.views (mode, has3d, toggle), startViews, drawFrame
//  Needs:    start3dWorld / draw3d / resetCamera3d (render3d),
//            draw2d (render2d/frame.js), ctx / drawText (render2d),
//            game, NHL.events, ui/mouse.js
// =====================================================================

'use strict';

const VIEW_SAVE_KEY = 'nhl27-firas-view';   // where the browser remembers your choice

NHL.views = {
  mode: '2d',        // the view in use right now: '3d' or '2d'
  has3d: false,      // true when the 3D view works on this computer
  tried3d: false,    // we only try to start 3D once
  shown: '',         // which canvas is showing (so we only change the page when needed)
  noteText: '',      // the short "3D VIEW" / "CLASSIC 2D VIEW" note after pressing V
  noteTimer: 0,
  wait3d: false,     // the laptop dropped the 3D picture: go back to 3D when it returns
};

// A laptop can drop the 3D picture at any time (after sleep, or when the
// graphics driver restarts) and give it back a moment later. Without this
// you would play on in the dark: so the match pauses, the Classic 2D view
// takes over, and 3D returns by itself.
function watchFor3dLoss() {
  const canvas = NHL.r3d.canvas;
  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();   // "yes, please give it back"
    NHL.r3d.lost = true;
    if (NHL.views.mode !== '3d') return;
    NHL.views.mode = '2d';
    NHL.views.wait3d = true;
    if (game.screen === 'play') setPaused(true, true);
    showNote('3D PICTURE LOST: CLASSIC 2D FOR NOW');
  });
  // (Three.js listens too, and has already set itself up again here)
  canvas.addEventListener('webglcontextrestored', function () {
    NHL.r3d.lost = false;
    relight3d();
    if (!NHL.views.wait3d) return;
    NHL.views.wait3d = false;
    NHL.views.mode = '3d';
    resetCamera3d();
    showNote('3D PICTURE IS BACK');
  });
}

function tryStart3d() {
  const views = NHL.views;
  if (views.tried3d) return views.has3d;
  views.tried3d = true;
  views.has3d = start3dWorld();
  if (views.has3d) watchFor3dLoss();
  if (!views.has3d) {
    console.info('NHL 27: the 3D view is not available (' + NHL.r3d.failReason + '). Using the Classic 2D view.');
  }
  return views.has3d;
}

function rememberView(mode) {
  try {
    window.localStorage.setItem(VIEW_SAVE_KEY, mode);
  } catch (err) {
    // Some browsers block saving for double-clicked files. Not a problem:
    // the game just starts in 3D next time.
  }
}

function savedView() {
  try {
    return window.localStorage.getItem(VIEW_SAVE_KEY);
  } catch (err) {
    return null;
  }
}

// Called once by main.js when the page opens
function startViews() {
  const wanted = savedView() === '2d' ? '2d' : '3d';
  if (wanted === '3d' && tryStart3d()) NHL.views.mode = '3d';
  else NHL.views.mode = '2d';
}

function showNote(text) {
  NHL.views.noteText = text;
  NHL.views.noteTimer = 1.8;
}

// V was pressed: switch views
function toggleView() {
  const views = NHL.views;
  if (views.mode === '3d') {
    views.mode = '2d';
    showNote('CLASSIC 2D VIEW  (V to switch)');
  } else if (NHL.r3d.lost) {
    views.wait3d = !views.wait3d;
    showNote(views.wait3d ? '3D COMES BACK WHEN THE LAPTOP IS READY' : 'STAYING IN CLASSIC 2D');
    rememberView(views.wait3d ? '3d' : '2d');
    return;
  } else if (tryStart3d()) {
    views.mode = '3d';
    resetCamera3d();   // start right at the puck instead of swooping across the rink
    showNote('3D VIEW  (V to switch)');
  } else {
    showNote('3D is not available on this computer');
  }
  rememberView(views.mode);
}

// Show the 3D canvas only while it is in use (saves work for the browser)
function showCanvas3d(visible) {
  const want = visible ? '3d' : '2d';
  if (NHL.views.shown === want) return;
  NHL.views.shown = want;
  if (NHL.r3d.canvas) NHL.r3d.canvas.style.visibility = visible ? 'visible' : 'hidden';
  const vignette = document.getElementById('vignette');   // the soft dark edge (style.css)
  if (vignette) vignette.style.visibility = visible ? 'visible' : 'hidden';
}

// The little note at the bottom after pressing V, fading out
function drawViewNote(dt) {
  const views = NHL.views;
  if (phoneOn()) return;   // (src/phone/pages.js shows it)
  if (views.noteTimer <= 0) return;
  views.noteTimer -= dt;
  ctx.globalAlpha = Math.min(1, views.noteTimer / 0.4);
  ctx.fillStyle = 'rgba(8, 14, 16, 0.85)';
  // In a match: above the bottom row with the key hints and the WHY messages (render2d/aim.js).
  // It never covers what a new player has to read: below the keys on the team screen,
  // and at the top while the 3D view shows the intro or the FACEOFF bar.
  const busyBelow = views.mode === '3d' && game.screen === 'play' && (introActive() || game.phase === 'faceoff' || game.phase === 'whistle');
  const y = game.screen === 'select' ? 694 : busyBelow ? 30 : VIEW_H - 58;
  ctx.fillRect(VIEW_W / 2 - 220, y - 20, 440, 40);
  drawText(views.noteText, VIEW_W / 2, y, 18, COLORS.orange);
  ctx.globalAlpha = 1;
}

// Draw one frame with the view in use. Called by main.js.
// alpha = how far we are between the last two game steps (0..1)
// dt    = real seconds since the last frame
function drawFrame(alpha, dt) {
  if (phoneRests()) {   // a phone's menu covers the ice: save the battery (src/phone/pages.js)
    updatePhone(dt);
    return;
  }
  beginClickAreas();   // the mouse: what can be clicked in this picture (ui/mouse.js)
  // 3D: the match, the result screen and (render3d/menus.js) the menus over the live arena
  const use3d = NHL.views.mode === '3d' && NHL.views.has3d && (game.screen === 'play' || game.screen === 'end' || isMenuScreen(game.screen));
  showCanvas3d(use3d);
  if (game.screen === 'play' && replayActive()) {
    // The goal replay draws recorded moments with the same views (replay.js)
    drawReplayFrame(dt, use3d ? draw3d : draw2d);
  } else {
    if (use3d) draw3d(alpha, dt);
    else draw2d(alpha, dt);
    if (game.screen === 'play') drawReplayOutro(dt);
  }
  drawViewNote(dt);
  drawPauseButton();
  finishClickAreas(dt);
  updatePhone(dt);   // (src/phone/pages.js; nothing on a laptop)
}

NHL.views.toggle = toggleView;
NHL.events.on('viewToggle', toggleView);
