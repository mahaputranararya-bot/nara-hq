// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/phone/hud.js
// =====================================================================
//  What this file does:
//    The score, the clock and the messages during a match, for a phone.
//    The laptop's picture is 1280 wide; on a phone it is about half that
//    size on the glass, and its small words would be too small to read.
//    So here the same things are drawn bigger and between the thumbs.
//
//    Everything is drawn in "phone units": the picture is always 390 units
//    high, on every phone. The other drawing files call these functions
//    instead of their own when phoneOn() is true.
//
//  Provides: inPhoneUnits, phoneBigger, drawPhoneScore, drawPhoneSign,
//            drawPhoneWhy, drawPhoneFps, phoneLift
//  Needs:    ctx / drawText (render2d/view.js), phone (phone.js), game,
//            powerPlay (ui/rulecards.js), why (render2d/aim.js), GFX
//            (render3d/quality.js), matchStats (stats.js)
// =====================================================================

'use strict';

const PHONE_HUD = {
  SCORE: { x: 10, y: 8, h: 30, team: 88, clock: 86 },   // the scoreboard (units)
  POWER_W: 84,         // the power play clock next to it
  SIGN_Y: 76,          // "PENALTY COMING...", "OFFSIDE..."
  WHY_Y: 366,          // the bottom line with "why did that go wrong"
  WHY_SIDE: { left: 190, right: 226 },   // room for the thumbs beside it
  LIFT: 0.07,          // the picture moves up by this share of its height while you play
};

// Your thumbs cover the bottom corners, and the top of the TV picture is
// only crowd: so during play the whole 3D picture moves up a little.
let lifted = 0;
function phoneLift(dt) {
  const cam = NHL.r3d.camera;
  const playing = phoneOn() && game.screen === 'play' && !introActive() && !replayActive() && game.phase !== 'goal' && !cameraTurnsKeys();
  lifted += ((playing ? PHONE_HUD.LIFT : 0) - lifted) * Math.min(1, dt * 4);
  if (lifted > 0.001) cam.setViewOffset(cam.aspect * 1000, 1000, 0, lifted * 1000, cam.aspect * 1000, 1000);
  else if (cam.view && cam.view.enabled) cam.clearViewOffset();
}

// Draw in phone units. draw(W, H, edge): W = how wide the picture is, H =
// 390, edge = the notch and the home bar in units.
function inPhoneUnits(draw) {
  const k = VIEW_H / PHONE.HIGH;
  const u = phone.unit || 1;
  // (a tablet has black bars above and below: the notch is not in the picture)
  const wide = VIEW_LEFT < 0;
  const edge = { left: wide ? phone.safe.left / u : 0, right: wide ? phone.safe.right / u : 0,
    top: wide ? phone.safe.top / u : 0, bottom: wide ? phone.safe.bottom / u : 0 };
  ctx.save();
  ctx.translate(VIEW_LEFT, 0);
  ctx.scale(k, k);
  draw((VIEW_RIGHT - VIEW_LEFT) / k, PHONE.HIGH, edge);
  ctx.restore();
}

// Draw something of the laptop's picture bigger, growing from the point x, y.
// (On a laptop: just draw it.)
function phoneBigger(times, x, y, draw) {
  if (!phoneOn()) {
    draw();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(times, times);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

// The scoreboard, the power play clock and your skater
function drawPhoneScore() {
  if (game.paused || replay.free) return;   // (the pause page has the score)
  inPhoneUnits(function (W, H, edge) {
    const S = PHONE_HUD.SCORE;
    const x = S.x + edge.left;
    const y = S.y + edge.top;
    const w = S.team * 2 + S.clock;
    const h = S.h;
    ctx.fillStyle = 'rgba(7, 13, 15, 0.92)';
    ctx.fillRect(x, y, w, h);
    game.teams.forEach(function (t, i) {
      const left = x + i * S.team;
      ctx.fillStyle = t.primary;
      ctx.fillRect(left, y, 5, h);
      drawText(t.code, left + 31, y + h / 2 + 1, 17, COLORS.white);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(left + S.team - 32, y, 32, h);
      drawText(String(game.score[i]), left + S.team - 16, y + h / 2 + 1, 20, COLORS.white);
    });
    const cx = x + S.team * 2;
    ctx.fillStyle = COLORS.tealDark;
    ctx.fillRect(cx, y, S.clock, h);
    drawText(game.overtime ? 'OT' : periodLabel(), cx + 17, y + h / 2 + 1, 13, COLORS.orange);
    drawText(game.overtime ? 'SUDDEN' : clockText(), cx + 56, y + h / 2 + 1, game.overtime ? 11 : 18, COLORS.white);
    ctx.fillStyle = COLORS.teal;
    ctx.fillRect(x, y + h, w, 2);
    // Who you are, his energy, and the shots
    ctx.fillStyle = 'rgba(7, 13, 15, 0.82)';
    ctx.fillRect(x, y + h + 2, w, 17);
    const you = game.controlled ? 'YOU: ' + playerLabel(game.controlled.player) : 'COMPUTER vs COMPUTER';
    drawTextToFit(you, x + 7, y + h + 11, 12, 124, '#7fe3e8', 'left', FONT_TEXT);
    if (game.controlled) drawEnergyBar(x + 138, y + h + 8, 48, 6, energyOf(game.controlled));
    drawText('SHOTS ' + matchStats.shots[0] + ' - ' + matchStats.shots[1], x + w - 6, y + h + 11, 11, '#9fc7cc', 'right', FONT_TEXT);
    drawPhonePowerPlay(x + w + 6, y, PHONE_HUD.POWER_W, h);
  });
}

function drawPhonePowerPlay(x, y, w, h) {
  const p = powerPlay();
  if (!p || game.phase === 'over') return;
  const color = p.up === 0 ? COLORS.teal : p.up === 1 ? COLORS.orange : '#8aa0a6';
  ctx.fillStyle = 'rgba(7, 13, 15, 0.92)';
  ctx.fillRect(x, y, w, h + 19);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * 0.56, h);
  ctx.fillRect(x, y + h, w, 2);
  drawText(p.men.replace(' ON ', '-'), x + w * 0.28, y + h / 2 + 1, 18, p.up === 0 ? COLORS.white : COLORS.black);
  const blink = p.secs <= 5 && game.phase === 'live' && Math.floor(game.time * 4) % 2 === 0;
  drawText(p.clock, x + w * 0.78, y + h / 2 + 1, 15, blink ? COLORS.orange : COLORS.white);
  const label = p.up === 0 ? 'POWER PLAY' : p.up === 1 ? (game.short[0] - game.short[1] > 1 ? '2 MEN LESS' : '1 MAN LESS') : 'BOTH TEAMS';
  drawText(label, x + w / 2, y + h + 11, 11, '#dff4f6', 'center', FONT_TEXT);
}

// A strip under the scoreboard, in the middle (the referee's arm is up)
function drawPhoneSign(text, color) {
  inPhoneUnits(function (W, H, edge) {
    const y = PHONE_HUD.SIGN_Y + edge.top;
    let size = 14;
    ctx.font = 'bold ' + size + 'px ' + FONT_TEXT;
    while (size > 11 && ctx.measureText(text).width > W - 60) {
      size -= 1;
      ctx.font = 'bold ' + size + 'px ' + FONT_TEXT;
    }
    const w = ctx.measureText(text).width + 26;
    ctx.fillStyle = 'rgba(8, 14, 16, 0.9)';
    ctx.fillRect(W / 2 - w / 2, y - 13, w, 26);
    ctx.fillStyle = color;
    ctx.fillRect(W / 2 - w / 2, y - 13, 5, 26);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.white;
    ctx.fillText(text, W / 2 + 2, y + 1);
  });
}

// The WHY message: between the thumbs, the tip on a second line
function drawPhoneWhy() {
  if (why.timer <= 0 || game.phase !== 'live' || !why.text) return;
  inPhoneUnits(function (W, H, edge) {
    const S = PHONE_HUD.WHY_SIDE;
    const from = S.left + edge.left;
    const room = W - S.right - edge.right - from;
    const tip = touchWords(why.tip);
    const sizeOf = function (text, size, bold) {
      ctx.font = bold + size + 'px ' + FONT_TEXT;
      while (size > 11 && ctx.measureText(text).width > room - 22) {
        size -= 1;
        ctx.font = bold + size + 'px ' + FONT_TEXT;
      }
      return { size: size, w: ctx.measureText(text).width };
    };
    const a = sizeOf(why.text, 16, 'bold ');
    // A long tip goes on two lines
    const lines = [];
    if (tip) {
      ctx.font = '13px ' + FONT_TEXT;
      if (ctx.measureText(tip).width <= room - 22) lines.push(tip);
      else {
        const words = tip.split(' ');
        let first = '';
        while (words.length && ctx.measureText(first + ' ' + words[0]).width <= room - 22) first = (first + ' ' + words.shift()).trim();
        lines.push(first);
        if (words.length) lines.push(words.join(' '));
      }
    }
    let widest = a.w;
    for (const l of lines) {
      ctx.font = '13px ' + FONT_TEXT;
      widest = Math.max(widest, ctx.measureText(l).width);
    }
    const w = Math.min(room, widest + 22);
    const h = 26 + lines.length * 17;
    const x = from + room / 2 - w / 2;
    const y = PHONE_HUD.WHY_Y - edge.bottom / 2 - h + 13;
    const color = why.good ? AIM.GOOD : AIM.BAD;
    ctx.globalAlpha = Math.min(1, why.timer / AIM.FADE);
    ctx.fillStyle = 'rgba(6, 12, 14, 0.88)';
    roundedRectPath(x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(x, y + 4, 4, h - 8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + a.size + 'px ' + FONT_TEXT;
    ctx.fillStyle = why.good ? AIM.GOOD : COLORS.white;
    ctx.fillText(why.text, x + w / 2 + 2, y + 14);
    lines.forEach(function (l, i) {
      drawTextToFit(l, x + w / 2 + 2, y + 32 + i * 17, 13, room - 16, '#cfe9ec', 'center', FONT_TEXT);
    });
  });
}

// The FPS counter: under the scoreboard
function drawPhoneFps() {
  inPhoneUnits(function (W, H, edge) {
    const x = PHONE_HUD.SCORE.x + edge.left;
    const y = PHONE_HUD.SCORE.y + edge.top + 56;
    const text = Math.round(GFX.fps) + ' FPS  ·  ' + gfx().label + (GFX.choice === 'auto' ? ' (AUTO)' : '') +
      (GFX.renderScale < 1 ? ' ' + Math.round(GFX.renderScale * 100) + '%' : '');
    ctx.font = 'bold 13px ' + FONT_TEXT;
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = 'rgba(8, 14, 16, 0.85)';
    ctx.fillRect(x, y, w, 21);
    ctx.fillStyle = GFX.fps >= 55 ? '#7fe0a0' : GFX.fps >= 28 ? COLORS.orange : '#ff6b6b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 8, y + 11);
  });
}
