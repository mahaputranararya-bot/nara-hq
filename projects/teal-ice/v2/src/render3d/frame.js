// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/frame.js
// =====================================================================
//  What this file does:
//    Draws one frame of a match in 3D:
//      1. moves the players, puck, ring, spray and camera to where the
//         game says they are (blended between steps, like the 2D view);
//      2. renders the 3D picture on the bottom canvas;
//      3. draws the OVERLAY on the top canvas (which is see-through):
//         the scoreboard, FACEOFF / period messages, the shot power bar
//         above your skater, the minimap (N), the pause screen, the
//         "sound off" note and the FPS counter (F). Most are the same
//         drawing functions the 2D view uses (render2d/hud.js). Two are
//         made for TV here: a compact "scorebug" in the corner instead
//         of the full-width scoreboard, and a slimmer GOAL banner (a
//         "lower third") so you still see the goal lamp, the crowd and
//         the celebration.
//    pointers.js adds the arrows that show where you and the puck are.
//    It only READS the game; drawing never changes the match.
//
//  Provides: start3dWorld, draw3d, projectToScreen
//  Needs:    everything else in src/render3d, render2d (ctx, hud.js,
//            minimap.js), game, CONFIG, COLORS
// =====================================================================

'use strict';

let world3dBuilt = false;

// Build the rink, nets, players and spray once. Returns true if 3D works.
function start3dWorld() {
  if (world3dBuilt) return true;
  if (!setup3d()) return false;
  buildLights3d();
  buildIce3d();
  buildRink3d();
  buildArena3d();
  buildCrowd3d();
  buildJumbotron3d();
  buildNets3d();
  buildBenches3d();
  buildEffects3d();
  buildPlayers3d();
  buildMirror3d();
  buildPost3d();
  resetCamera3d();
  world3dBuilt = true;
  return true;
}

// Where a point on the ice (game metres, plus a height) shows up on the
// screen, in the 1280 x 720 overlay's pixels.
// (The answer is written into one shared object, to avoid making a new
// one every frame. Copy it if you need to keep it.)
const projected = { x: 0, y: 0, behind: false };
let projectVector = null;   // a spare 3D point, made the first time it is needed
function projectToScreen(x, y, height) {
  if (!projectVector) projectVector = new THREE.Vector3();
  const v = simTo3d(x, y, height, projectVector).project(NHL.r3d.camera);
  projected.x = VIEW_LEFT + (v.x + 1) / 2 * (VIEW_RIGHT - VIEW_LEFT);
  projected.y = (1 - v.y) / 2 * VIEW_H;
  projected.behind = v.z > 1;   // behind the camera: don't draw it
  return projected;
}

// The shot power bar, drawn on the overlay just above the skater's head
function drawPowerBar3d(s, alpha) {
  if (!s.charging) return;
  const p = blendedSim(s, alpha);
  const top = PLAYER3D.HEAD_TOP + 0.35;
  const at = projectToScreen(p.x, p.y, top);
  if (at.behind) return;
  const w = phoneOn() ? 76 : 48;
  const h = phoneOn() ? 13 : 8;
  const x = at.x - w / 2;
  const y = at.y - h - 6;
  ctx.fillStyle = 'rgba(11, 15, 16, 0.8)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = s.charge >= 1 ? COLORS.orange : COLORS.teal;
  ctx.fillRect(x, y, w * s.charge, h);
}

// alpha = how far we are between the last two game steps (0..1)
// dt    = real seconds since the last frame
// The TV "scorebug": a compact scoreboard in the top-left corner, like
// on a real broadcast, so the 3D picture gets the whole screen. (The
// Classic 2D view keeps its full-width scoreboard, render2d/hud.js.)
//   [dot SJS  2] [dot LAK  1] [P2  1:41]
//   YOU: #9 Forward 1 · LAK HARD
function drawScorebug3d() {
  if (phoneOn()) {
    drawPhoneScore();   // bigger (src/phone/hud.js)
    return;
  }
  const home = game.teams[0];
  const away = game.teams[1];
  const x = 22;
  const y = 18;
  const h = 40;
  const teamW = 150;
  const clockW = 136;
  const w = teamW * 2 + clockW;
  // drop shadow and background
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(x + 3, y + 4, w, h + 24);
  const bg = ctx.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, '#16252a');
  bg.addColorStop(1, '#070d0f');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  const team = function (t, score, left) {
    ctx.fillStyle = t.primary;
    ctx.fillRect(left, y, 6, h);
    drawJerseyDot(left + 26, y + h / 2, t, 13);
    drawText(t.code, left + 70, y + h / 2 + 1, 22, COLORS.white);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(left + teamW - 46, y, 46, h);
    drawText(String(score), left + teamW - 23, y + h / 2 + 1, 26, COLORS.white);
  };
  team(home, game.score[0], x);
  team(away, game.score[1], x + teamW);
  // period + clock
  const cx = x + teamW * 2;
  ctx.fillStyle = COLORS.tealDark;
  ctx.fillRect(cx, y, clockW, h);
  drawText(game.overtime ? 'OT' : periodLabel(), cx + 28, y + h / 2 + 1, 18, COLORS.orange);
  drawText(game.overtime ? 'SUDDEN' : clockText(), cx + 88, y + h / 2 + 1, game.overtime ? 16 : 24, COLORS.white);
  // teal + orange edge along the bottom
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(x, y + h, w, 3);
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(x, y + h + 3, w * 0.35, 2);
  // second line: who you control, and the rival's level
  ctx.fillStyle = 'rgba(7, 13, 15, 0.82)';
  ctx.fillRect(x, y + h + 5, w, 19);
  const you = game.controlled ? 'YOU: ' + playerLabel(game.controlled.player) : 'COMPUTER vs COMPUTER';
  drawTextToFit(you, x + 10, y + h + 15, 13, w * 0.42, '#7fe3e8', 'left', FONT_TEXT);
  // your energy (stamina, sim/lines.js)
  if (game.controlled) drawEnergyBar(x + w * 0.46, y + h + 12, w * 0.2, 6, energyOf(game.controlled));
  // shots on goal (stats.js), like the TV scorebug
  const sog = typeof matchStats !== 'undefined' ? matchStats.shots : null;
  drawPowerPlayClock(x + w + 8, y, 158, h);   // (ui/rulecards.js)
  drawText(sog ? 'SOG ' + sog[0] + ' · ' + sog[1] : away.code + ' · ' + (game.difficultyLabel || away.difficulty), x + w - 10, y + h + 15, 13, '#9fc7cc', 'right', FONT_TEXT);
}

// The GOAL banner as a TV "lower third": a strip near the bottom of the
// screen, so the goal itself stays in view
function drawGoalBanner3d() {
  const sharksGoal = game.lastGoalTeam === 0;
  const shown = CONFIG.GOAL_CELEBRATION_TIME - game.phaseTimer;   // seconds since the goal
  const slide = Math.min(1, shown / 0.3);
  const ease = 1 - Math.pow(1 - slide, 3);
  const w = 760;
  const x = VIEW_W / 2 - w / 2 + (1 - ease) * -VIEW_W;
  const y = VIEW_H - 190;
  const stripe = sharksGoal ? COLORS.teal : game.teams[1].primary;
  ctx.fillStyle = 'rgba(8, 14, 16, 0.9)';
  ctx.fillRect(x, y, w, 120);
  ctx.fillStyle = stripe;
  ctx.fillRect(x, y, 12, 120);
  ctx.fillRect(x, y + 114, w, 6);
  if (sharksGoal) {
    ctx.fillStyle = COLORS.orange;
    ctx.fillRect(x + 12, y + 108, w - 12, 3);
  }
  drawBigText('GOAL!', x + 150, y + 52, 64, sharksGoal ? COLORS.orange : COLORS.white);
  const message = sharksGoal ? 'FIRAS WOULD BE PROUD!' : game.teams[1].name.toUpperCase() + ' SCORE';
  drawTextToFit(message, x + 500, y + 30, sharksGoal ? 28 : 24, 470, sharksGoal ? '#5ce8ef' : '#cfd8dc');
  // scorer (with his goals in this match) and the assists (stats.js)
  const goal = typeof matchStats !== 'undefined' ? matchStats.lastGoal : null;
  if (game.lastScorer) {
    const count = goal && goal.goals ? '  (' + goal.goals + ')' : '';
    drawTextToFit(playerLabel(game.lastScorer.player).toUpperCase() + count, x + 500, y + 64, 22, 470, COLORS.white);
    if (goal) drawTextToFit(assistText(goal), x + 500, y + 92, 15, 470, '#9fc7cc', 'center', FONT_TEXT);
  }
}

// The result screen over the 3D arena: a see-through panel with the
// same words as the 2D result screen (render2d/screens.js)
function drawEndOverlay3d() {
  if (phoneOn()) return;   // (a page for fingers: src/phone/pages.js)
  const g = ctx.createLinearGradient(0, 120, 0, 520);
  g.addColorStop(0, 'rgba(3, 16, 18, 0)');
  g.addColorStop(0.25, 'rgba(3, 16, 18, 0.82)');
  g.addColorStop(0.75, 'rgba(3, 16, 18, 0.82)');
  g.addColorStop(1, 'rgba(3, 16, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 120, VIEW_W, 400);
  let headline = "It's a tie! Rematch?";
  let color = COLORS.white;
  if (game.winner === 0) {
    headline = 'Sharks win! GG Firas 🏆';
    color = COLORS.teal;
  } else if (game.winner === 1) {
    headline = 'Rematch? Even sharks lose sometimes.';
    color = COLORS.orange;
  }
  drawTextToFit(headline, VIEW_W / 2, 185, 60, VIEW_W - 100, color);
  drawFinalScore(285);
  if (typeof matchStats !== 'undefined') {
    drawText('SHOTS ON GOAL   ' + matchStats.shots[0] + '  -  ' + matchStats.shots[1], VIEW_W / 2, game.overtime ? 385 : 362, 17, '#9fc7cc', 'center', FONT_TEXT);
    drawThreeStars(game.menuTime);
  }
  drawEndButton();   // (render2d/screens.js)
}

// The three stars of the match, one card each, appearing one by one
function drawThreeStars(t) {
  const stars = threeStars();
  if (!stars.length) return;
  const w = 300;
  const h = 84;
  const gap = 18;
  const total = stars.length * w + (stars.length - 1) * gap;
  const names = ['1ST STAR', '2ND STAR', '3RD STAR'];
  stars.forEach(function (p, i) {
    const show = Math.max(0, Math.min(1, (t - 0.4 - i * 0.35) / 0.3));
    if (show <= 0) return;
    const x = VIEW_W / 2 - total / 2 + i * (w + gap);
    const y = 418 + (1 - show) * 20;
    const team = game.teams[p.team];
    ctx.save();
    ctx.globalAlpha = show;
    ctx.fillStyle = 'rgba(8, 14, 16, 0.9)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = team.primary;
    ctx.fillRect(x, y, 6, h);
    ctx.fillStyle = i === 0 ? '#f2c14e' : i === 1 ? '#c9d3d8' : '#d08a4e';
    ctx.fillRect(x + 6, y, w - 6, 3);
    drawStar(x + 34, y + 30, i === 0 ? 15 : 12, ctx.fillStyle);
    drawText(names[i], x + 34, y + 62, 11, '#9fc7cc', 'center', FONT_TEXT);
    drawJerseyDot(x + 80, y + 42, team, 14);
    drawTextToFit(playerLabel(p.who.player).toUpperCase(), x + 102, y + 30, 18, w - 112, COLORS.white, 'left');
    drawTextToFit(team.code + '  ·  ' + starLine(p), x + 102, y + 58, 14, w - 112, '#cfe7ea', 'left', FONT_TEXT);
    ctx.restore();
  });
}

// A five-pointed star
function drawStar(cx, cy, r, color) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function draw3d(alpha, dt) {
  const r3d = NHL.r3d;
  const info = r3d.renderer.info;
  info.autoReset = false;   // count everything this frame: shadows, reflection, glow
  info.reset();
  updateMenuPreview3d(dt);
  updateSmooth(alpha, dt);   // no jumps in the picture (smooth.js)
  updatePlayers3d(alpha, dt);
  if (typeof updateNets3d === 'function') updateNets3d(dt);
  updateEffects3d(dt);
  updateIce3d(dt);
  updateCamera3d(dt, alpha);
  phoneLift(dt);   // a phone: the ice a bit higher, above the thumbs (src/phone/hud.js)
  updateSkins3d();   // the new players: who can the camera see, and how big? (skaterskin.js)
  updateLights3d(broadcastCam.x, broadcastCam.y);
  if (typeof updateArena3d === 'function') updateArena3d(dt);
  measureFps(dt);
  renderPost3d(dt);
  afterRenderIce3d();
  // How many separate things the graphics card drew this frame (for testing speed)
  r3d.drawCalls = info.render.calls;
  r3d.triangles = info.render.triangles;

  // The overlay on the see-through top canvas
  resetCanvasTransform();
  ctx.clearRect(VIEW_LEFT, 0, VIEW_RIGHT - VIEW_LEFT, VIEW_H);
  if (game.screen === 'end') {
    drawEndOverlay3d();
    drawFpsCounter();
    return;
  }
  if (isMenuScreen(game.screen)) {
    drawMenus3d(dt);
    drawFpsCounter();
    return;
  }
  if (NHL.intro && NHL.intro.active) {
    drawIntro3d();
    if (game.paused) drawPauseOverlay();
    drawFpsCounter();
    return;
  }
  if (!replayActive()) {
    drawPointers3d(alpha);   // where you and the puck are (pointers.js)
    drawAimAids(projectToScreen);   // shot and pass targets (render2d/aim.js)
  }
  for (const s of game.skaters) drawPowerBar3d(s, alpha);
  drawMinimap(alpha);   // N shows / hides it (render2d/minimap.js)
  drawScorebug3d();
  if (game.phase === 'goal') phoneBigger(1.3, VIEW_W / 2, VIEW_H - 40, drawGoalBanner3d);
  else drawBroadcast3d(dt);   // faceoff cards, intermission box (broadcast.js)
  if (!replayActive()) drawRefereeSigns(projectToScreen, 108);
  drawRuleCard();   // why the referee stopped play (ui/rulecards.js)
  if (!game.paused && !replayActive()) {
    drawWhy();
    drawKeyHints();
  }
  if (game.paused) drawPauseOverlay();
  drawMuteIcon();
  drawFpsCounter();
}
