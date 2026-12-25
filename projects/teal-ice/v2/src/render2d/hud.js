// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/hud.js
// =====================================================================
//  What this file does:
//    Draws everything on top of the rink during a match: the scoreboard,
//    the FACEOFF / GOAL! / END OF PERIOD messages, the pause screen and
//    the "sound off" note.
//    (Phase 6 replaces the scoreboard with a TV-style "scoreboard bug".)
//
//  Provides: periodLabel, clockText, drawHud, drawMatchMessages,
//            drawGoalBanner, drawPauseOverlay, drawControlsHelp, drawMuteIcon,
//            CONTROLS_LIST, drawEnergyBar
//  Needs:    view.js, CONFIG, COLORS, game, NHL.audio
// =====================================================================

'use strict';

// Text for the period box in the HUD
function periodLabel() {
  if (game.overtime) return 'OT';
  return 'P' + game.period;
}

// Clock as M:SS, or "OT" in overtime
function clockText() {
  if (game.overtime) return 'OT';
  const secs = Math.ceil(game.clock);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

// "#9 Forward 1" (from roster.js)
function playerLabel(p) {
  return p ? '#' + p.number + ' ' + p.name : '';
}

// The scoreboard: [badge] HOME NAME  score | period + clock | score  AWAY NAME [badge]
function drawHud() {
  ctx.fillStyle = COLORS.black;
  ctx.fillRect(VIEW_LEFT, 0, VIEW_RIGHT - VIEW_LEFT, 84);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(VIEW_LEFT, 84, VIEW_RIGHT - VIEW_LEFT, 3);
  if (phoneOn()) {
    drawPhoneScore();   // (src/phone/hud.js)
    return;
  }

  const home = game.teams[0];
  const away = game.teams[1];
  drawJerseyDot(42, 38, home);
  drawTextToFit(home.name.toUpperCase(), 72, 34, 24, 400, COLORS.white, 'left');
  if (game.controlled) {
    drawTextToFit('YOU: ' + playerLabel(game.controlled.player), 72, 64, 15, 250, '#7fe3e8', 'left', FONT_TEXT);
    drawEnergyBar(330, 60, 100, 8, energyOf(game.controlled));
  }
  drawText(String(game.score[0]), 520, 44, 50, COLORS.white);

  drawJerseyDot(VIEW_W - 42, 38, away);
  drawTextToFit(away.name.toUpperCase(), VIEW_W - 72, 34, 24, 400, COLORS.white, 'right');
  drawText(away.code + '  ·  ' + (game.difficultyLabel || away.difficulty), VIEW_W - 72, 64, 15, '#9fc7cc', 'right', FONT_TEXT);
  drawText(String(game.score[1]), VIEW_W - 520, 44, 50, COLORS.white);

  // Centre box: period and clock
  ctx.fillStyle = '#16262a';
  ctx.fillRect(VIEW_W / 2 - 80, 8, 160, 68);
  ctx.strokeStyle = COLORS.orange;
  ctx.lineWidth = 2;
  ctx.strokeRect(VIEW_W / 2 - 80, 8, 160, 68);
  drawText(game.overtime ? 'SUDDEN DEATH' : periodLabel(), VIEW_W / 2, 24, game.overtime ? 14 : 18, COLORS.orange);
  drawText(clockText(), VIEW_W / 2, 55, 34, COLORS.white);
}

// Messages on top of the rink: FACEOFF, GOAL!, END OF PERIOD...
function drawMatchMessages() {
  const cy = VIEW2D.cy;
  if (game.phase === 'faceoff') {
    const label = game.overtime ? 'OVERTIME - NEXT GOAL WINS' : 'PERIOD ' + game.period;
    drawBigText(label, VIEW_W / 2, cy - 150, 26, COLORS.white);
    drawBigText('FACEOFF', VIEW_W / 2, cy - 105, 48, COLORS.orange);
  } else if (game.phase === 'goal') {
    drawGoalBanner();
  } else if (game.phase === 'break') {
    const tiedAfterLast = game.period >= CONFIG.NUM_PERIODS;
    drawBigText('END OF PERIOD ' + game.period, VIEW_W / 2, cy - 30, 52, COLORS.white);
    const next = tiedAfterLast ? 'Tied! Overtime: next goal wins' : 'Period ' + (game.period + 1) + ' coming up';
    drawBigText(next, VIEW_W / 2, cy + 30, 28, COLORS.orange);
    drawNextPeriodButton(cy + 62);   // (ui/mouse.js)
  }
}

// The GOAL! banner slides in across the middle of the rink.
// Sharks goals get teal and orange and "FIRAS WOULD BE PROUD!".
function drawGoalBanner() {
  const sharksGoal = game.lastGoalTeam === 0;
  const shown = CONFIG.GOAL_CELEBRATION_TIME - game.phaseTimer;   // seconds since the goal
  const slide = Math.min(1, shown / 0.25);                         // 0 -> 1 in a quarter second
  const offset = (1 - slide) * -VIEW_W;
  const stripe = sharksGoal ? COLORS.teal : game.teams[1].primary;
  const cy = VIEW2D.cy;
  const message = sharksGoal ? 'FIRAS WOULD BE PROUD!' : game.teams[1].name.toUpperCase() + ' SCORE';

  ctx.save();
  ctx.translate(offset, 0);
  ctx.fillStyle = 'rgba(8, 14, 16, 0.93)';
  ctx.fillRect(0, cy - 95, VIEW_W, 190);
  ctx.fillStyle = stripe;
  ctx.fillRect(0, cy - 95, VIEW_W, 8);
  ctx.fillRect(0, cy + 87, VIEW_W, 8);
  if (sharksGoal) {
    ctx.fillStyle = COLORS.orange;
    ctx.fillRect(0, cy - 85, VIEW_W, 3);
    ctx.fillRect(0, cy + 82, VIEW_W, 3);
  }
  drawBigText('GOAL!', VIEW_W / 2, cy - 28, 104, sharksGoal ? COLORS.orange : COLORS.white);
  drawText(message, VIEW_W / 2, cy + 40, sharksGoal ? 36 : 26, sharksGoal ? '#5ce8ef' : '#cfd8dc');
  if (game.lastScorer) {
    drawText('Scored by ' + playerLabel(game.lastScorer.player), VIEW_W / 2, cy + 70, 18, '#9fc7cc', 'center', FONT_TEXT);
  }
  ctx.restore();
}

// A small energy bar (stamina, sim/lines.js): green, orange when tired, red
function drawEnergyBar(x, y, w, h, energy) {
  const e = clamp(energy, 0, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = e > 0.5 ? '#5fd38d' : e > 0.25 ? COLORS.orange : '#ff5a5a';
  ctx.fillRect(x, y, w * e, h);
}

// The pause menu (Esc or P) is in ui/pausemenu.js
function drawPauseOverlay() {
  if (phoneOn()) return;   // (a page for fingers: src/phone/pages.js)
  drawPauseMenu();
}

// Every key in a match: [key, what it does]. Shown on the CONTROLS page
// of the pause menu. (Keep it the same as the Controls table in README.md.)
const CONTROLS_LIST = [
  ['WASD / ARROWS', 'Skate'],
  ['SPACE', 'Hold: charge, UP / DOWN picks the corner. Let go: shoot'],
  ['E', 'Pass the way you point (the ring shows to whom)'],
  ['Q  with the puck', 'Somebody close: hold to shield it. While charging: fake'],
  ['Q  without', 'Poke check: knock the puck off his stick'],
  ['E  without', 'Switch to the team-mate who defends best'],
  ['SPACE  without', 'Hold: guard the net and block, or wait for a pass or rebound'],
  ['SHIFT', 'Speed burst (with the puck it surprises defenders)'],
  ['R', 'Body check (knock the puck carrier down)'],
  ['X', 'Change lines now (forwards and defence)'],
  ['C', 'Camera: TV / Behind player / Overhead (3D view)'],
  ['ESC  or  P', 'Pause menu (settings, instant replay, restart, quit)'],
  ['M', 'Sound on / off'],
  ['V  /  N', '3D view or Classic 2D  /  Minimap on or off'],
  ['G  /  F', '3D graphics level  /  Frames-per-second counter'],
  ['O  (paused)', 'Sound settings  (SPACE skips the intro and goal replay)'],
  ['MOUSE', 'All menus. In a match: move it for a pause button'],
  ['INSTANT REPLAY camera', 'A/D orbit, W/S up/down, Q/E or wheel zoom, drag, C reset'],
  ['INSTANT REPLAY time', 'SPACE play/pause, , . step, R rewind, 1-4 speed, ESC back'],
];

// The list of controls, centred at height y (short version)
function drawControlsHelp(y) {
  for (let i = 0; i < CONTROLS_LIST.length; i++) {
    drawText(CONTROLS_LIST[i][0] + '  -  ' + CONTROLS_LIST[i][1], VIEW_W / 2, y + i * 26, 18, '#cfe9ec', 'center', FONT_TEXT);
  }
}

// Small "sound off" note in the corner when muted
function drawMuteIcon() {
  if (!NHL.audio.muted || phoneOn()) return;   // (on a phone: SOUND OFF in the menus)
  drawText('SOUND OFF (M)', VIEW_W - 20, VIEW_H - 18, 14, '#9fc7cc', 'right', FONT_TEXT);
}
