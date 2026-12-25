// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/broadcast.js
// =====================================================================
//  What this file does:
//    The TV BROADCAST GRAPHICS drawn over the 3D picture (on the 2D top
//    canvas), instead of big words in the middle of the ice:
//
//    - MATCHUP CARD at the first faceoff: both teams' colours, badges
//      (or logos) and names, the period and the rival's level.
//    - FACEOFF STRIP at every other faceoff: a small "lower third" at the
//      bottom of the screen, so the players stay in view.
//    - INTERMISSION BOX at the end of a period: goals in each period,
//      total, and shots on goal (SOG), like a TV box score.
//    - The TV INTRO overlay (intro.js): LIVE bug, matchup card, skip hint.
//    Cards slide in and fade out. The numbers come from src/stats.js.
//    (The scorebug and the GOAL lower third are in frame.js.)
//
//  Provides: drawBroadcast3d, drawIntro3d, periodName
//  Needs:    ctx, drawText, drawTextToFit, drawJerseyDot, COLORS,
//            FONT_TEXT (render2d/view.js), game, CONFIG, matchStats
//            (stats.js)
// =====================================================================

'use strict';

const BROADCAST3D = {
  SLIDE: 0.35,      // seconds for a card to slide in
  STRIP_TIME: 2.2,  // the faceoff strip stays this long, then fades
};

const broadcast3d = {
  introShown: false, // the intro showed the matchup card this game
  phase: '',        // the game phase last frame (a change restarts the cards)
  t: 0,             // seconds since the phase changed (real time, drawing only)
};

const PERIOD_NAMES = ['1ST', '2ND', '3RD'];

// "1ST PERIOD", "2ND PERIOD", "OVERTIME"
function periodName(index) {
  if (index >= CONFIG.NUM_PERIODS) return 'OVERTIME';
  return (PERIOD_NAMES[index] || (index + 1) + 'TH') + ' PERIOD';
}

// 0 -> 1 with an ease-out, for slides
function slideIn(t) {
  const k = Math.max(0, Math.min(1, t / BROADCAST3D.SLIDE));
  return 1 - Math.pow(1 - k, 3);
}

// A dark broadcast panel with a soft drop shadow
function panel(x, y, w, h, alpha) {
  ctx.fillStyle = 'rgba(0, 0, 0, ' + (0.3 * alpha) + ')';
  ctx.fillRect(x + 4, y + 5, w, h);
  const bg = ctx.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, 'rgba(22, 37, 42, ' + (0.94 * alpha) + ')');
  bg.addColorStop(1, 'rgba(7, 13, 15, ' + (0.94 * alpha) + ')');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
}

// The first faceoff of the match: who plays who
function drawMatchupCard(t) {
  const home = game.teams[0];
  const away = game.teams[1];
  const e = slideIn(t);
  const w = 760;
  const h = 118;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H - 170 + (1 - e) * 60;
  ctx.save();
  ctx.globalAlpha = e;
  panel(x, y, w, h, 1);
  // each team's half: its colour along the edge, badge, code and name
  const half = function (team, left, align) {
    const edge = align === 'left' ? left : left + w / 2 - 8;
    ctx.fillStyle = team.primary;
    ctx.fillRect(edge, y, 8, h - 30);
    ctx.fillStyle = team.secondary;
    ctx.fillRect(edge, y + h - 34, 8, 4);
    const bx = align === 'left' ? left + 52 : left + w / 2 - 52;
    drawJerseyDot(bx, y + 44, team, 26);
    const tx = align === 'left' ? left + 92 : left + w / 2 - 92;
    drawText(team.code, tx, y + 34, 34, COLORS.white, align);
    drawTextToFit(team.name.toUpperCase(), tx, y + 66, 15, w / 2 - 130, '#9fc7cc', align, FONT_TEXT);
  };
  half(home, x, 'left');
  half(away, x + w / 2, 'right');
  drawText('VS', VIEW_W / 2, y + 46, 26, COLORS.orange);
  // bottom strip: period and level
  ctx.fillStyle = COLORS.tealDark;
  ctx.fillRect(x, y + h - 30, w, 30);
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(x, y + h - 30, w, 2);
  drawText(periodName(0) + '   ·   FACEOFF   ·   ' + away.code + ' ' + String(game.difficultyLabel || away.difficulty).toUpperCase(),
    VIEW_W / 2, y + h - 14, 16, COLORS.white, 'center', FONT_TEXT);
  ctx.restore();
}

// Every other faceoff: a small strip at the bottom
function drawFaceoffStrip(t) {
  const fade = t > BROADCAST3D.STRIP_TIME ? Math.max(0, 1 - (t - BROADCAST3D.STRIP_TIME) / 0.4) : 1;
  if (fade <= 0) return;
  const e = slideIn(t);
  const w = 430;
  const h = 46;
  const x = VIEW_W / 2 - w / 2 + (1 - e) * -120;
  const y = VIEW_H - 92;
  ctx.save();
  ctx.globalAlpha = e * fade;
  panel(x, y, w, h, 1);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(x, y, 170, h);
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(x, y + h - 3, w, 3);
  const label = game.overtime ? 'OVERTIME' : periodName(game.period - 1);
  drawTextToFit(label, x + 85, y + h / 2, 18, 156, '#061416', 'center');
  drawText(game.overtime ? 'NEXT GOAL WINS' : 'FACEOFF', x + 170 + (w - 170) / 2, y + h / 2, 22, COLORS.white);
  ctx.restore();
}

// End of a period: the box score
function drawIntermission(t) {
  const e = slideIn(t);
  const periods = Math.max(CONFIG.NUM_PERIODS, game.overtime ? CONFIG.NUM_PERIODS + 1 : 0);
  const colW = 64;
  const nameW = 250;
  const w = nameW + colW * (periods + 2) + 30;
  const h = 196;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2 + 40 + (1 - e) * 40;
  ctx.save();
  ctx.globalAlpha = e;
  panel(x, y, w, h, 1);
  // title strip
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(x, y, w, 40);
  const last = game.period >= CONFIG.NUM_PERIODS && !game.overtime;
  const tied = game.score[0] === game.score[1];
  const title = 'END OF ' + (game.overtime ? 'OVERTIME' : periodName(game.period - 1));
  drawText(title, x + 20, y + 21, 20, '#061416', 'left');
  // column headings
  const colX = function (k) { return x + nameW + 20 + colW * k + colW / 2; };
  const headY = y + 58;
  for (let k = 0; k < periods; k++) {
    drawText(k >= CONFIG.NUM_PERIODS ? 'OT' : PERIOD_NAMES[k] || String(k + 1), colX(k), headY, 13, '#9fc7cc', 'center', FONT_TEXT);
  }
  drawText('T', colX(periods), headY, 13, COLORS.orange, 'center', FONT_TEXT);
  drawText('SOG', colX(periods + 1), headY, 13, '#9fc7cc', 'center', FONT_TEXT);
  // one row per team
  const nowIndex = statsPeriodIndex();
  [0, 1].forEach(function (side) {
    const team = game.teams[side];
    const ry = y + 76 + side * 48;
    ctx.fillStyle = side === 0 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.02)';
    ctx.fillRect(x + 8, ry, w - 16, 44);
    ctx.fillStyle = team.primary;
    ctx.fillRect(x + 8, ry, 6, 44);
    drawJerseyDot(x + 40, ry + 22, team, 15);
    drawText(team.code, x + 66, ry + 23, 24, COLORS.white, 'left');
    drawTextToFit(team.name, x + 136, ry + 23, 14, nameW - 130, '#9fc7cc', 'left', FONT_TEXT);
    for (let k = 0; k < periods; k++) {
      const played = k <= nowIndex;
      const goals = matchStats.periods[side][k] || 0;
      drawText(played ? String(goals) : '-', colX(k), ry + 23, 20, played ? COLORS.white : '#4d6166', 'center');
    }
    ctx.fillStyle = 'rgba(255, 140, 40, 0.14)';
    ctx.fillRect(colX(periods) - colW / 2 + 6, ry + 4, colW - 12, 36);
    drawText(String(game.score[side]), colX(periods), ry + 23, 24, COLORS.white, 'center');
    drawText(String(matchStats.shots[side]), colX(periods + 1), ry + 23, 20, '#cfe7ea', 'center');
  });
  // what comes next
  const next = last ? (tied ? 'TIED: OVERTIME NEXT, NEXT GOAL WINS' : 'FINAL') : periodName(game.period) + ' COMING UP';
  drawText(next, VIEW_W / 2, y + h - 14, 14, COLORS.orange, 'center', FONT_TEXT);
  ctx.restore();
  drawNextPeriodButton(y + h + 14);   // (ui/mouse.js)
}

// The TV intro (intro.js): a "LIVE" bug, the matchup card and a skip hint
function drawIntro3d() {
  const t = NHL.intro.t;
  broadcast3d.introShown = true;
  // fade to and from black at the very start (a TV cut-in)
  if (t < 0.4) {
    ctx.fillStyle = 'rgba(0, 0, 0, ' + (1 - t / 0.4) + ')';
    ctx.fillRect(VIEW_LEFT, 0, VIEW_RIGHT - VIEW_LEFT, VIEW_H);
  }
  // top left: LIVE bug with the arena name
  const a = Math.min(1, t / 0.5);
  ctx.save();
  ctx.globalAlpha = a;
  if (phoneOn()) {   // bigger, and beside the notch
    ctx.translate(VIEW_LEFT + phone.safe.left / phone.unit * VIEW_H / PHONE.HIGH, 0);
    ctx.scale(1.4, 1.4);
  }
  panel(22, 18, 300, 38, 1);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(22, 18, 6, 38);
  fillCircle(46, 37, 6, Math.floor(t * 2) % 2 ? '#ff3b3b' : '#a31d1d');
  drawText('LIVE', 60, 38, 18, COLORS.white, 'left');
  drawText('TEAL ICE ARENA', 118, 38, 14, '#9fc7cc', 'left', FONT_TEXT);
  ctx.restore();
  if (t > 0.7) phoneBigger(1.25, VIEW_W / 2, VIEW_H - 40, function () { drawMatchupCard(t - 0.7); });
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, (t - 1.2) / 0.5)) * 0.85;
  if (phoneOn()) { /* SKIP is a button for fingers: src/phone/pages.js */ }
  else if (game.paused) drawText('SPACE to skip', VIEW_W - 30, VIEW_H - 24, 14, '#cfe7ea', 'right', FONT_TEXT);
  else drawButton('skip', VIEW_W - 154, VIEW_H - 48, 132, 32, 'SKIP', endIntro, { key: 'SPACE', size: 16 });
  ctx.restore();
}

// Called by draw3d every frame during play (after the scorebug)
function drawBroadcast3d(dt) {
  if (broadcast3d.phase !== game.phase) {
    broadcast3d.phase = game.phase;
    broadcast3d.t = 0;
  }
  if (!game.paused) broadcast3d.t += Math.min(dt || 0, 0.1);
  const t = broadcast3d.t;
  if (game.phase === 'faceoff') {
    // (after the intro, the matchup card was already shown: just the strip)
    const first = !broadcast3d.introShown && !game.faceoffSpot && game.period === 1 && !game.overtime && game.score[0] + game.score[1] === 0 && matchStats.shots[0] + matchStats.shots[1] === 0;
    if (first) phoneBigger(1.2, VIEW_W / 2, VIEW_H - 20, function () { drawMatchupCard(t); });
    else phoneBigger(1.25, VIEW_W / 2, VIEW_H - 20, function () { drawFaceoffStrip(t); });
  } else if (game.phase === 'break') {
    phoneBigger(1.45, VIEW_W / 2, VIEW_H / 2 + 30, function () { drawIntermission(t); });
  }
}

NHL.events.on('gameStart', function () { broadcast3d.introShown = false; });
