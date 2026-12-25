// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/minimap.js
// =====================================================================
//  What this file does:
//    The MINIMAP: a small top-down picture of the whole rink in the
//    bottom-right corner during a 3D match, with a dot for every player
//    and the puck. Handy to see the whole 5 vs 5 at once (the 3D camera
//    only shows part of the rink).
//
//    - Press N to show or hide it. The browser remembers your choice.
//    - It only shows in the 3D view (the Classic 2D view already shows
//      the whole rink).
//    - The rink picture is painted ONCE by the 2D view's own
//      drawRinkLines() (through paintOnOtherCanvas, like the 3D ice), and
//      then just copied every frame. Only the dots are drawn each frame.
//    - Dots: each team's main colour with an outline in its second colour,
//      goalies a bit bigger, the puck black with a white edge, and an
//      orange ring around the skater you control.
//
//  Provides: MINIMAP, minimap (on, picture), toggleMinimap, drawMinimap
//  Needs:    view.js (ctx, paintOnOtherCanvas, drawText...), rink.js
//            (rinkPath, drawRinkLines), RINK, game, COLORS,
//            blendedSim (render3d/players.js), showNote (views.js),
//            NHL.events
// =====================================================================

'use strict';

const MINIMAP = {
  SAVE_KEY: 'nhl27-firas-minimap',  // where the browser remembers on/off
  WIDTH: 250,          // pixels (of the 1280 x 720 screen) from end board to end board
  MARGIN: 14,          // gap to the screen edges
  BOTTOM_GAP: 30,      // extra room at the bottom for the "SOUND OFF" note
  SHARPNESS: 2,        // the rink picture is painted at 2x, so it stays sharp on 2x screens
  OPACITY: 0.9,
};

const minimap = {
  on: false,           // shown or hidden (N)
  picture: null,       // the rink, painted once
};

function loadMinimapChoice() {
  try {
    minimap.on = window.localStorage.getItem(MINIMAP.SAVE_KEY) === 'on';
  } catch (err) {
    minimap.on = false;   // saving not allowed for double-clicked files in some browsers: just start hidden
  }
}

function toggleMinimap() {
  minimap.on = !minimap.on;
  try {
    window.localStorage.setItem(MINIMAP.SAVE_KEY, minimap.on ? 'on' : 'off');
  } catch (err) {
    // not saved: fine, it just forgets after closing the browser
  }
  const where = NHL.views.mode === '3d' ? '' : '  (shows in the 3D view)';
  showNote((minimap.on ? 'MINIMAP ON' : 'MINIMAP OFF') + where);
}

// Paint the rink once: ice, all the lines, the boards' outline
function makeMinimapPicture() {
  const w = MINIMAP.WIDTH * MINIMAP.SHARPNESS;
  const h = Math.round(w * RINK.width / RINK.length);
  const picture = document.createElement('canvas');
  picture.width = w;
  picture.height = h;
  const pctx = picture.getContext('2d');
  paintOnOtherCanvas(pctx, w, function () {
    rinkPath();
    ctx.fillStyle = COLORS.ice;
    ctx.fill();
    ctx.save();
    rinkPath();
    ctx.clip();
    drawRinkLines();
    ctx.restore();
    rinkPath();
    ctx.lineWidth = 9;        // (2D view pixels: shrinks with the picture)
    ctx.strokeStyle = COLORS.teal;
    ctx.stroke();
  });
  return picture;
}

// Where the minimap sits on the screen
function minimapBox() {
  const w = MINIMAP.WIDTH;
  const h = w * RINK.width / RINK.length;
  // A phone: under the small buttons at the top (the thumbs are at the bottom)
  if (phoneOn()) return { x: VIEW_RIGHT - MINIMAP.MARGIN - phone.safe.right / phone.unit * VIEW_H / PHONE.HIGH - w, y: 118, w: w, h: h };
  return {
    x: VIEW_W - MINIMAP.MARGIN - w,
    y: VIEW_H - MINIMAP.MARGIN - MINIMAP.BOTTOM_GAP - h,
    w: w,
    h: h,
  };
}

// alpha = how far we are between the last two game steps (0..1)
function drawMinimap(alpha) {
  if (!minimap.on || !game.puck) return;
  if (!minimap.picture) minimap.picture = makeMinimapPicture();
  const box = minimapBox();
  const k = box.w / RINK.length;   // screen pixels per metre on the minimap
  const toMap = function (o) {
    const p = blendedSim(o, alpha);
    return { x: box.x + (p.x - RINK.left) * k, y: box.y + (p.y - RINK.top) * k };
  };

  ctx.save();
  ctx.globalAlpha = MINIMAP.OPACITY;
  ctx.fillStyle = 'rgba(8, 14, 16, 0.75)';
  ctx.fillRect(box.x - 6, box.y - 6, box.w + 12, box.h + 12);
  ctx.drawImage(minimap.picture, box.x, box.y, box.w, box.h);
  ctx.globalAlpha = 1;

  for (const g of game.goalies) {
    const team = game.teams[g.team];
    const p = toMap(g);
    dot(p.x, p.y, 4.6, team.primary, team.secondary);
  }
  for (const s of game.skaters) {
    const team = game.teams[s.team];
    const p = toMap(s);
    dot(p.x, p.y, 3.8, team.primary, team.secondary);
    if (s === game.controlled) strokeCircle(p.x, p.y, 7, COLORS.orange, 2);
  }
  const p = toMap(game.puck);
  dot(p.x, p.y, 2.4, '#111111', '#ffffff');
  ctx.restore();
}

function dot(x, y, r, fill, edge) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = edge;
  ctx.stroke();
}

loadMinimapChoice();
NHL.events.on('minimapToggle', toggleMinimap);
