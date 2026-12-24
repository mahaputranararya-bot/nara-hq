// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/frame.js
// =====================================================================
//  What this file does:
//    Draws one whole frame of the "Classic" 2D view: it picks the
//    current screen, and during a match paints the rink, nets, players,
//    puck, effects and scoreboard in the right order.
//    It only READS the game; drawing never changes the match.
//
//  Provides: draw2d, drawPlayScreen
//  Needs:    every other render2d file, game
// =====================================================================

'use strict';

// alpha = how far we are between the last two game steps (0..1)
// dt    = real seconds since the last frame (for menu animations)
function draw2d(alpha, dt) {
  VIEW2D.alpha = alpha;
  updateSmooth(alpha, dt);
  resetCanvasTransform();
  if (game.screen === 'title') drawTitleScreen();
  else if (game.screen === 'credits') drawCreditsScreen();
  else if (game.screen === 'select') drawSelectScreen(dt);
  else if (game.screen === 'end') drawEndScreen();
  else drawPlayScreen();
}

function drawPlayScreen() {
  drawBackground();
  ctx.save();
  applyScreenShake();   // the rink and players shake; the scoreboard stays still
  drawRink();
  // A loose puck is drawn under the nets (so in a net it sits under the
  // mesh); a carried puck is drawn on top of the stick so you can see it.
  const carried = game.puck.carrier !== null;
  if (!carried) drawPuck();
  for (const goal of GOALS) drawNet(goal);
  for (const s of game.skaters) {
    if (s === game.controlled) drawControlRing(s);
  }
  for (const g of game.goalies) drawGoalie(g);
  drawPenaltyBoxes();
  for (const s of game.everyone) drawSkater(s);
  if (carried) drawPuck();
  drawParticles();
  for (const s of game.skaters) drawPowerBar(s);
  ctx.restore();
  if (!replayActive()) drawAimAids(worldToScreen);   // shot and pass targets (aim.js)
  drawHud();
  drawPowerPlayClock(VIEW_W / 2 - 80, 87, 160, 26);   // (ui/rulecards.js)
  drawMatchMessages();
  if (!replayActive()) drawRefereeSigns(worldToScreen, game.penalties.length ? 154 : 106);
  drawRuleCard();   // why the referee stopped play (ui/rulecards.js)
  if (!game.paused && !replayActive()) {
    drawWhy();
    drawKeyHints();
  }
  if (game.paused) drawPauseOverlay();
  drawMuteIcon();
}
