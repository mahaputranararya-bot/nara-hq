// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/menus.js
// =====================================================================
//  What this file does:
//    The MENUS IN THE ARENA. With the 3D view on, the title screen, the
//    credits and the team select are drawn over the live 3D arena (the
//    crowd, the lights, the jumbotron and the players lined up at centre
//    ice), like a real hockey game's menus, instead of a flat background.
//      - TITLE: a broadcast-style panel on the left (NHL 27, FIRAS
//        EDITION, and the menu: PLAY, CUSTOM CONTENT, SOUND SETTINGS,
//        CREDITS) while a camera glides slowly along the boards.
//      - TEAM SELECT: the same grid of rivals over a dark glass layer;
//        the camera circles centre ice, and the team you highlight skates
//        out: its players line up against the Sharks.
//      - CREDITS: over a high, wide view of the whole arena.
//    The Classic 2D view keeps the flat menus (render2d/screens.js).
//    Menus never change the game.
//
//  Provides: MENU3D, isMenuScreen, menuCamera3d, drawMenus3d,
//            updateMenuPreview3d
//  Needs:    THREE, NHL.r3d, game, render2d (ctx, drawText, screens.js),
//            startMatch (sim/match.js), NHL.RIVALS
// =====================================================================

'use strict';

const MENU3D = {
  PREVIEW_DELAY: 0.35,   // seconds a team must stay highlighted before its players skate out
};

const menu3d = {
  previewTimer: 0,
  t: 0,
};

function isMenuScreen(screen) {
  return screen === 'title' || screen === 'credits' || screen === 'select';
}

// The camera for each menu screen (called by camera.js)
function menuCamera3d(cam, dt) {
  menu3d.t += dt;
  const t = menu3d.t;
  let fov = 40;
  if (game.screen === 'title') {
    // A slow glide along the near boards, low, looking across at the
    // benches, the crowd and the jumbotron
    const x = Math.sin(t * 0.07) * 16;
    cam.position.set(x, 3.4 + Math.sin(t * 0.11) * 0.4, 10.5);
    cam.lookAt(x * 0.55 + 4, 3.2, -8);
    fov = 46;
  } else if (game.screen === 'select') {
    // Circling centre ice, where the two teams line up
    const a = t * 0.1;
    cam.position.set(Math.sin(a) * 11, 3.2, Math.cos(a) * 9 + 1);
    cam.lookAt(0, 1.1, 0);
    fov = 44;
  } else {
    // Credits: high and wide, the whole arena
    const a = t * 0.05;
    cam.position.set(Math.sin(a) * 30, 17, Math.cos(a) * 24);
    cam.lookAt(0, 3, 0);
    fov = 50;
  }
  if (Math.abs(cam.fov - fov) > 0.01) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
}

// Team select: the highlighted rival's players skate out (the background
// match is set up again with that rival; the real match starts fresh
// when you choose, so this never changes a game)
function updateMenuPreview3d(dt) {
  if (game.screen !== 'select' || phoneOn()) return;   // (a phone's team page covers the ice)
  const rival = NHL.RIVALS[game.selectIndex];
  if (!rival || (game.teams[1] && game.teams[1].code === rival.code)) {
    menu3d.previewTimer = 0;
    return;
  }
  menu3d.previewTimer += dt;
  if (menu3d.previewTimer >= MENU3D.PREVIEW_DELAY) {
    menu3d.previewTimer = 0;
    startMatch(rival.code);
    if (typeof buildBenches3d === 'function') buildBenches3d();   // the rival's name on its bench
  }
}

// A key + label "tile" for the title menu. id and click: for the mouse
function drawMenuTile(x, y, key, label, sub, id, click, pulse) {
  const w = 430;
  const h = 50;
  const highlight = mouseIsOver(id) || pulse;
  clickArea(id, x, y, w, h, { click: click });
  ctx.fillStyle = highlight ? 'rgba(0, 109, 117, 0.92)' : 'rgba(8, 18, 20, 0.86)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = highlight ? COLORS.orange : COLORS.teal;
  ctx.fillRect(x, y, 6, h);
  // the key badge
  ctx.fillStyle = highlight ? COLORS.orange : '#1d3439';
  ctx.fillRect(x + 18, y + 10, 92, 30);
  drawText(key, x + 64, y + 26, 16, highlight ? '#0b0f10' : '#cfe9ec');
  drawText(label, x + 128, y + 21, 22, COLORS.white, 'left');
  if (sub) drawText(sub, x + 128, y + 40, 12, highlight ? '#d7f3f5' : '#7fa9ae', 'left', FONT_TEXT);
}

function drawTitle3d() {
  // A dark glass panel on the left, fading into the arena
  const g = ctx.createLinearGradient(0, 0, 820, 0);
  g.addColorStop(0, 'rgba(2, 10, 12, 0.94)');
  g.addColorStop(0.62, 'rgba(2, 10, 12, 0.78)');
  g.addColorStop(1, 'rgba(2, 10, 12, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 820, VIEW_H);
  const x = 70;
  // NHL 27 / FIRAS EDITION
  drawText('NHL 27', x + 5, 168, 128, COLORS.tealDark, 'left');
  drawText('NHL 27', x, 162, 128, COLORS.white, 'left');
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(x, 222, 430, 8);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(x, 230, 430, 3);
  drawText('FIRAS EDITION', x, 272, 50, COLORS.orange, 'left');
  drawText('Made exclusively for Firas 🦈', x, 318, 24, '#7fe3e8', 'left', FONT_TEXT);
  // The menu
  // (PLAY blinks, until the mouse points at another tile)
  const onTile = ['logos', 'sounds', 'credits'].some(mouseIsOver);
  const pulse = !onTile && Math.floor(game.menuTime * 1.6) % 2 === 0;
  drawMenuTile(x, 370, 'SPACE', 'PLAY', 'Sharks vs any of 31 rivals', 'play', TITLE_CLICKS.play, pulse);
  drawMenuTile(x, 430, 'L', 'CUSTOM CONTENT', 'Your team logos (and sounds)', 'logos', TITLE_CLICKS.logos);
  drawMenuTile(x, 490, 'O', 'SOUND SETTINGS', 'Volumes and the sound check', 'sounds', TITLE_CLICKS.sounds);
  drawMenuTile(x, 550, 'C', 'CREDITS', 'Made by Nara for Firas', 'credits', TITLE_CLICKS.credits);
  drawKeyChips([TITLE_CHIPS.mute, TITLE_CHIPS.view, TITLE_CHIPS.graphics, TITLE_CHIPS.fps], x, 650);
  // A small "live" broadcast bug in the corner
  ctx.fillStyle = 'rgba(8, 14, 16, 0.85)';
  ctx.fillRect(VIEW_W - 300, VIEW_H - 62, 270, 34);
  ctx.fillStyle = '#e8202a';
  ctx.beginPath();
  ctx.arc(VIEW_W - 280, VIEW_H - 45, 6, 0, Math.PI * 2);
  ctx.fill();
  drawText('LIVE  ·  TEAL ICE ARENA', VIEW_W - 160, VIEW_H - 44, 15, COLORS.white, 'center', FONT_TEXT);
  drawMuteIcon();
}

// The menu overlay over the 3D arena (frame.js)
function drawMenus3d(dt) {
  if (phoneOn()) return;   // (the menus for fingers: src/phone/pages.js)
  MENU.over3d = true;
  try {
    if (game.screen === 'title') drawTitle3d();
    else if (game.screen === 'credits') drawCreditsScreen();
    else if (game.screen === 'select') drawSelectScreen(dt);
  } finally {
    MENU.over3d = false;
  }
}

NHL.events.on('screenChange', function (e) {
  if (isMenuScreen(e.to) && !isMenuScreen(e.from)) menu3d.t = 0;
});
