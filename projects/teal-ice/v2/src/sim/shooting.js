// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/shooting.js
// =====================================================================
//  What this file does:
//    AIMING A SHOT, and how sure that shot is.
//
//    - Hold SPACE to charge. While you hold it, you keep facing the net,
//      and UP / DOWN (across the rink) picks the CORNER. No up / down key:
//      a safer shot, not all the way in the corner.
//    - The longer the charge, the harder and HIGHER the shot (puck.js).
//    - Every shot has a SPREAD: how far it can miss the spot you picked.
//      It is small when you stand calm in front of the net, and grows
//      with: skating fast across the net, an opponent on you, being
//      off balance or tired, holding a full charge too long, and shooting
//      a pass right out of the air. The target in the net (drawn by
//      render2d/aim.js) shows both the spot and the spread, so you always
//      know what you are about to do.
//    - The computer's shots use the same spread rules.
//
//  Provides: SHOOTING, netAngleFor, canAimAtNet, aimSpot, shotSpread,
//            shotTrouble, spreadError, aimedShot, aimPreview
//  Needs:    CONFIG, RINK, game, helpers, attackGoalOf / shoot (puck.js),
//            statsOf (skaters.js), tiredFactor (lines.js),
//            nearestOpponentDistance (ai.js)
// =====================================================================

'use strict';

const SHOOTING = {
  FACE_LIMIT: 1.35,       // you can aim at the net when you face within about 77 degrees of it
  MAX_RANGE: 36,          // from farther out you just shoot the way you face (a dump-in)
  PICK_KEY: 0.3,          // how much up / down push picks a corner
  CORNER_INSET: 0.21,     // a picked corner: this far inside the post (metres)
  SAFE_SHARE: 0.66,       // no key: this share of the way from the middle to the post
  // The spread: the biggest miss, as an angle (radians). 0.04 = 28 cm at 7 m
  SPREAD: 0.075,
  SPREAD_ACCURACY: 1.7,   // a shooter with accuracy A gets (this - A) times the spread
  ACROSS: 0.10,           // +10% per m/s you skate across the net
  PRESSED: 0.55,          // +55% with an opponent within PRESS_DIST
  PRESS_DIST: 1.9,
  OFF_BALANCE: 0.6,       // +60% off balance (after a missed check or a big turn)
  TIRED: 2.2,             // +31% when completely out of energy
  OVER_FROM: 0.15,        // over a goalie who is down: with at least this much wind-up
  HELD_FROM: 0.5,         // holding a FULL charge longer than this makes your aim shake...
  HELD: 0.6,              // ...up to +60% (after one more second)
  ONE_TIMER: 0.35,        // +35% for shooting a pass right out of the air
  CHARGE_PUSH: 0.3,       // while charging you mostly glide: up / down is for aiming then
};

// The way from the puck to the middle of the net this skater attacks
function netAngleFor(s) {
  const goal = attackGoalOf(s);
  return Math.atan2(RINK.cy - game.puck.y, goal.lineX - game.puck.x);
}

// Can he aim at the net from here? (in front of the goal line, not too
// far, and roughly facing it)
function canAimAtNet(s) {
  const goal = attackGoalOf(s);
  const front = (game.puck.x - goal.lineX) * goal.opens;
  if (front < 0.6 || front > SHOOTING.MAX_RANGE) return false;
  return Math.abs(wrapAngle(netAngleFor(s) - s.facing)) < SHOOTING.FACE_LIMIT;
}

// The y on the goal line that he aims at. pushY = the up / down part of
// the keys (rink y: negative = up the screen in the TV camera).
function aimSpot(s, pushY) {
  const goal = attackGoalOf(s);
  const A = SHOOTING;
  if (pushY < -A.PICK_KEY) return goal.top + A.CORNER_INSET;
  if (pushY > A.PICK_KEY) return goal.bottom - A.CORNER_INSET;
  // No corner picked: a safe shot at the side where the goalie leaves more room
  const goalie = game.goalies[1 - s.team];
  const side = goalie.y > RINK.cy ? -1 : 1;
  return RINK.cy + side * RINK.goalHalfWidth * A.SAFE_SHARE;
}

// What makes this shot harder right now: 1 = nothing. Also says why
// (used by the messages: "PRESSURED", "OFF BALANCE"...).
const shotWhy = { factor: 1, reason: '' };
function shotTrouble(s, oneTimer) {
  const A = SHOOTING;
  let f = 1;
  let worst = 0;
  shotWhy.reason = '';
  const add = function (amount, reason) {
    f += amount;
    if (amount > worst && amount > 0.25) { worst = amount; shotWhy.reason = reason; }
  };
  const a = netAngleFor(s);
  add(Math.abs(-Math.sin(a) * s.vx + Math.cos(a) * s.vy) * A.ACROSS, 'ON THE MOVE');
  if (nearestOpponentDistance(s) < A.PRESS_DIST) add(A.PRESSED, 'PRESSURED');
  if (s.offBalance > 0) add(A.OFF_BALANCE, 'OFF BALANCE');
  add((1 - tiredFactor(s)) * A.TIRED, 'TIRED');
  if (s.heldTime > A.HELD_FROM) add(Math.min(1, s.heldTime - A.HELD_FROM) * A.HELD, 'HELD TOO LONG');
  if (oneTimer) add(A.ONE_TIMER, 'ONE-TIMER');
  shotWhy.factor = f;
  return shotWhy;
}

// The biggest miss (radians) of a shot by this skater right now
function shotSpread(s, oneTimer) {
  const A = SHOOTING;
  return A.SPREAD * (A.SPREAD_ACCURACY - statsOf(s).accuracy) * shotTrouble(s, oneTimer).factor;
}

// A random miss inside the spread: small misses are more likely than big ones
function spreadError(spread) {
  return (randomBetween(-1, 1) + randomBetween(-1, 1)) * 0.5 * spread;
}

// YOU let go of SPACE (or hit a one-timer): shoot at the spot you picked.
function aimedShot(s, power, pushY, oneTimer) {
  if (!canAimAtNet(s) && !oneTimer) {   // facing away: it goes where you face
    shoot(s, power, s.facing);
    return;
  }
  const goal = attackGoalOf(s);
  const y = aimSpot(s, pushY);
  const spread = shotSpread(s, oneTimer);
  const angle = Math.atan2(y - game.puck.y, goal.lineX - game.puck.x) + spreadError(spread);
  shoot(s, power, angle, shotHeightFor(s, power, goalieIsDown(s, power)), oneTimer);
}

// The goalie is down on the ice (a fake, a rebound)? Then your shooter lifts
// the puck over his pads, just like the computer's shooters do. (Not with a
// quick tap: that one always stays on the ice.)
function goalieIsDown(s, power) {
  return power >= SHOOTING.OVER_FROM && !!game.goalies[1 - s.team].down;
}

// For the drawing: where would the shot of this charging skater go?
// Returns null, or { x, y, height, miss (metres to each side), charge }.
// (No random numbers here, so looking never changes the match.)
const preview = { x: 0, y: 0, height: 0, miss: 0, charge: 0, reason: '' };
function aimPreview(s) {
  if (!s || !s.charging || game.puck.carrier !== s || !canAimAtNet(s)) return null;
  const goal = attackGoalOf(s);
  preview.x = goal.lineX;
  preview.y = aimSpot(s, s.aimPush || 0);
  preview.height = plannedHeight(s.charge, goalieIsDown(s, s.charge));
  preview.miss = shotSpread(s) * Math.hypot(goal.lineX - game.puck.x, preview.y - game.puck.y);
  preview.charge = s.charge;
  preview.reason = shotWhy.reason;
  return preview;
}
