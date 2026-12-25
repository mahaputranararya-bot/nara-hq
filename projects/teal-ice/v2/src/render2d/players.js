// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/players.js
// =====================================================================
//  What this file does:
//    Draws the skaters, goalies and puck seen from above, plus the ring
//    under the skater you control and the shot power bar.
//
//    Smooth movement: the game logic moves things exactly 60 times per
//    second, but the screen may refresh at a different rate. So each
//    thing is drawn part of the way between where it was one step ago
//    and where it is now (VIEW2D.alpha, from 0 to 1). That keeps motion
//    smooth on any screen.
//
//  Provides: blendedPos, blendedFacing, drawPuck, drawSkater, drawGoalie,
//            drawControlRing, drawPowerBar
//  Needs:    view.js, CONFIG, COLORS, game, teamOf (sim/skaters.js),
//            lerp / wrapAngle (helpers.js)
// =====================================================================

'use strict';

// Where to draw an object right now (screen pixels), blended between
// its last two positions. A big jump (a faceoff line-up) is not blended.
function blendedPos(o) {
  const a = VIEW2D.alpha;
  if (o.px === undefined || Math.hypot(o.x - o.px, o.y - o.py) > 2) return worldToScreen(o.x, o.y);
  return worldToScreen(lerp(o.px, o.x, a), lerp(o.py, o.y, a));
}

function blendedFacing(s) {
  return smoothFacing(s);   // (smooth.js)
}

function drawPuck() {
  const puck = game.puck;
  const spot = smoothPuck(VIEW2D.alpha);   // (smooth.js: it slides onto a blade instead of jumping)
  const p = worldToScreen(spot.x, spot.y);
  // Drawn a bit bigger than the puck really is (0.07 m = about 1.4 pixels), so you can see it
  const r = Math.max(4, toPixels(puck.radius));
  // Height (lifted shot, saucer pass): the shadow stays on the ice, the
  // puck is drawn higher up the screen and bigger (closer to you, seen
  // from above), and the shadow gets smaller and fainter
  const z = puck.pz === undefined || Math.abs((puck.z || 0) - puck.pz) > 1 ? (puck.z || 0) : lerp(puck.pz, puck.z || 0, VIEW2D.alpha);
  const lift = toPixels(z) * 0.6;
  const grow = 1 + Math.min(z, 2) * 0.45;
  const shadow = 1 / (1 + z * 0.8);
  ctx.beginPath();
  ctx.ellipse(p.x + 1.5, p.y + 2, r * shadow, r * 0.8 * shadow, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, ' + (z > 0.02 ? 0.4 * shadow : 0.25).toFixed(3) + ')';
  ctx.fill();
  fillCircle(p.x, p.y - lift, r * grow, '#111');
  strokeCircle(p.x, p.y - lift, r * grow - 1.2, 'rgba(255, 255, 255, ' + (z > 0.02 ? 0.6 : 0.25) + ')', 1);
}

// A skater knocked down by a body check: lying on the ice (a long shape
// in his team colour pointing the way he fell), his stick beside him
function drawDownSkater(s) {
  const team = teamOf(s);
  const p = blendedPos(s);
  const r = toPixels(s.radius);
  const a = Math.atan2(s.downY || 0, s.downX || 1);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.ellipse(r * 0.5 + 3, 4, r * 1.25, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(r * 0.5, 0, r * 1.2, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = team.primary;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.black;
  ctx.stroke();
  fillCircle(r * 1.75, 0, r * 0.38, team.secondary);   // helmet
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, r * 0.9);
  ctx.lineTo(r * 1.6, r * 1.2);
  ctx.stroke();
  ctx.restore();
}

// Power bar above a skater who is charging a shot: teal, turning orange when full.
function drawPowerBar(s) {
  if (!s.charging) return;
  const p = blendedPos(s);
  const w = phoneOn() ? 72 : 44;
  const h = phoneOn() ? 12 : 7;
  const x = p.x - w / 2;
  const y = p.y - toPixels(s.radius) - 24;
  ctx.fillStyle = 'rgba(11, 15, 16, 0.8)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = s.charge >= 1 ? COLORS.orange : COLORS.teal;
  ctx.fillRect(x, y, w * s.charge, h);
}

// A skater seen from above: shadow, stick, shoulders (jersey), helmet.
// The shapes are v1's skater (15 pixels wide), scaled by k to the real size.
// The penalty boxes behind the boards: only drawn while somebody sits there
function drawPenaltyBoxes() {
  for (const s of game.everyone) {
    if (s.y < RINK.bottom + 0.3) continue;   // (by place, not by penalty: it is right in a replay too)
    const mid = worldToScreen((s.team === 0 ? -1 : 1) * PENALTY.BOX_X, RINK.bottom);
    const w = toPixels(4.4);
    ctx.fillStyle = '#26343a';
    roundedRectPath(mid.x - w / 2, mid.y + 3, w, toPixels(1.7), 5);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = teamOf(s).accent || COLORS.teal;
    ctx.stroke();
  }
}

function drawSkater(s) {
  if ((s.downTimer || 0) > 0) {
    drawDownSkater(s);
    return;
  }
  const team = teamOf(s);
  const p = blendedPos(s);
  const facing = blendedFacing(s);
  const r = toPixels(s.radius);
  const k = r / 15;
  const fx = Math.cos(facing);
  const fy = Math.sin(facing);

  // Shadow
  ctx.beginPath();
  ctx.ellipse(p.x + 3 * k, p.y + 4 * k, r, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fill();

  // Stick: from the right hand forward, with the blade where the game
  // holds the puck (stickPoint)
  // (around the side of the body when he shields the puck, stretched out
  // in a poke check, flat on the ice when he blocks a shot)
  const poke = (s.pokeTimer || 0) / MOVES.POKE_TIME;
  const reach = toPixels(s.radius + CONFIG.STICK_REACH * (1 - 0.35 * Math.abs(s.shield || 0)) + 0.8 * poke);
  const stickAngle = facing + (s.shield || 0) * MOVES.SHIELD_TURN + (s.blocking ? 0.9 : 0);
  const sx = Math.cos(stickAngle);
  const sy = Math.sin(stickAngle);
  const handX = p.x - fy * 8 * k;
  const handY = p.y + fx * 8 * k;
  const bladeX = p.x + sx * (reach - k) - sy * 4 * k;
  const bladeY = p.y + sy * (reach - k) + sx * 4 * k;
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = Math.max(2, 3 * k);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(bladeX, bladeY);
  ctx.stroke();
  ctx.strokeStyle = COLORS.black;
  ctx.lineWidth = Math.max(2.5, 4 * k);
  ctx.beginPath();
  ctx.moveTo(bladeX, bladeY);
  ctx.lineTo(bladeX - fy * 7 * k, bladeY + fx * 7 * k);
  ctx.stroke();
  if (s.blocking) {
    // Down on one knee: the leg pads fill the lane
    ctx.strokeStyle = team.secondary;
    ctx.lineWidth = 7 * k;
    ctx.beginPath();
    ctx.moveTo(p.x + fx * 5 * k - fy * 15 * k, p.y + fy * 5 * k + fx * 15 * k);
    ctx.lineTo(p.x + fx * 5 * k + fy * 15 * k, p.y + fy * 5 * k - fx * 15 * k);
    ctx.stroke();
  }

  // Shoulders: an oval that is wide across the body, with a stripe
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(facing);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.72, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = team.primary;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = team.secondary;
  ctx.stroke();
  ctx.fillStyle = team.accent;
  ctx.fillRect(-4 * k, -r * 0.92, 3 * k, r * 1.84);
  // Gloves on the stick
  fillCircle(6 * k, r * 0.55, 3.5 * k, team.secondary);
  // Helmet, a bit forward of the shoulders
  ctx.beginPath();
  ctx.arc(2 * k, 0, r * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = team.secondary;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(4 * k, -2.5 * k, 2 * k, 5 * k);   // visor shine, shows which way the head points
  ctx.restore();
}

// A goalie from above: wide leg pads, body, blocker and glove, white mask.
// The shapes are v1's goalie (17 pixels wide), scaled to the real size.
function drawGoalie(g) {
  const team = game.teams[g.team];
  const p = blendedPos(g);
  const r = toPixels(g.radius);
  const k = r / 17;
  ctx.beginPath();
  ctx.ellipse(p.x + 3 * k, p.y + 4 * k, r + 2 * k, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(g.facing);
  ctx.scale(k, k);   // from here on, the numbers are v1's goalie
  // Stick blade lying across the front
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(13, -4, 4, 18);
  // Leg pads (white with a team-colour stripe), one on each side
  for (const padTop of [-16, 3]) {
    ctx.fillStyle = '#f4f4f4';
    ctx.fillRect(4, padTop, 9, 13);
    ctx.fillStyle = team.primary;
    ctx.fillRect(7, padTop, 3, 13);
  }
  // Body
  ctx.beginPath();
  ctx.ellipse(-2, 0, 17 * 0.6, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = team.primary;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = team.secondary;
  ctx.stroke();
  // Blocker and catching glove
  ctx.fillStyle = team.secondary;
  ctx.fillRect(-2, -17 - 3, 9, 7);
  fillCircle(2, 17 - 1, 5, team.secondary);
  // Mask: white with a dark cage
  fillCircle(0, 0, 6.5, '#ffffff');
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(3, -4);
  ctx.lineTo(3, 4);
  ctx.moveTo(5, -2.5);
  ctx.lineTo(5, 2.5);
  ctx.stroke();
  ctx.restore();
}

// The ring under the skater you control (orange, so it shows on white
// ice). The teal arc around it is the SHIFT burst: a full circle means
// the burst is ready, a part-circle means it is still recharging.
function drawControlRing(s) {
  const p = blendedPos(s);
  const r = toPixels(s.radius);
  const k = r / 15;
  fillCircle(p.x, p.y, r + 9 * k, 'rgba(245, 130, 32, 0.18)');
  strokeCircle(p.x, p.y, r + 9 * k, COLORS.orange, 3);
  const ready = 1 - s.burstCooldown / CONFIG.BURST_COOLDOWN;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r + 9 * k + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ready);
  ctx.strokeStyle = ready >= 1 ? COLORS.tealDark : 'rgba(0, 109, 117, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
}
