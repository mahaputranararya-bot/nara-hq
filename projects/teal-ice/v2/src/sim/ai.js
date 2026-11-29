// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/ai.js
// =====================================================================
//  What this file does:
//    How the computer plays (your teammate, and the whole rival team).
//
//    Every computer skater "thinks" a few times per second (more often
//    for aggressive teams, like a quicker reaction time). Thinking picks
//    a spot to skate to. Between thoughts it steers toward that spot.
//
//    The plan, in plain words:
//      - Has the puck?       Skate at the net, shoot when close with an angle,
//                            pass if a defender is on you and your mate is open.
//      - Teammate has it?    Get open: ahead of the puck, on the other side.
//      - Other team has it?  The closer skater presses, the other guards the net.
//      - Puck is loose?      The closer skater chases it, the other gets ready.
//
//    All distances are in metres (v1 pixels / 19.3). Phase 2 (5v5) will
//    rewrite parts of this with real positions (defence and forwards).
//
//  Provides: teammateOf, opponentsOf, ownGoalOf, nearestOpponentDistance,
//            nearestOpponent, laneIsOpen, updateAI, aiThink, attackDirOf,
//            and the ai... helpers below
//  Needs:    CONFIG, RINK, GOALS, game, helpers, skaters.js, puck.js
// =====================================================================

'use strict';

function teammateOf(s) {
  return game.skaters.find(function (o) { return o.team === s.team && o !== s; });
}

function opponentsOf(s) {
  return game.skaters.filter(function (o) { return o.team !== s.team; });
}

function ownGoalOf(s) {
  return GOALS[s.team];
}

function nearestOpponentDistance(s) {
  let best = Infinity;
  for (const o of opponentsOf(s)) best = Math.min(best, distance(s, o));
  return best;
}

function nearestOpponent(s) {
  let best = null;
  for (const o of opponentsOf(s)) {
    if (!best || distance(s, o) < distance(s, best)) best = o;
  }
  return best;
}

// Is there room to pass from one skater to another without an opponent in the way?
function laneIsOpen(from, to) {
  for (const o of opponentsOf(from)) {
    if (distanceToSegment(o, from, to) < 1.55) return false;
  }
  return true;
}

function updateAI(s, dt) {
  if (game.phase !== 'live') {   // during celebrations, just glide
    s.moveX = 0;
    s.moveY = 0;
    return;
  }
  s.thinkTimer -= dt;
  if (s.thinkTimer <= 0) {
    s.thinkTimer = lerp(0.28, 0.1, statsOf(s).aggression) * randomBetween(0.8, 1.2);
    aiThink(s);
  }
  // Count how long we've carried the puck while barely moving (see aiWithPuck)
  if (game.puck.carrier === s && speedOf(s) < 3.1) s.stuckTime += dt;
  else s.stuckTime = 0;
  if (s.charging && aiChargeShot(s, dt)) return;
  const target = routeAroundNets(s, s.aiTargetX, s.aiTargetY);
  aiSteer(s, target.x, target.y, s.aiHurry);
}

function aiThink(s) {
  const puck = game.puck;
  const carrier = puck.carrier;
  const mate = teammateOf(s);
  const iAmCloser = distance(s, puck) <= distance(mate, puck);

  if (carrier === s) {
    aiWithPuck(s);
  } else if (carrier && carrier.team === s.team) {
    aiGetOpen(s, carrier);
  } else if (carrier) {
    if (iAmCloser) aiPress(s, carrier);
    else aiDefend(s);
  } else if (puck.heldBy) {
    if (puck.heldBy.team === s.team) aiGetOpen(s, puck.heldBy);
    else aiDefend(s);
  } else if (iAmCloser || game.passTarget === s) {
    aiChasePuck(s);
  } else if ((puck.x - RINK.cx) * attackDirOf(s) < 0) {
    aiDefend(s);          // loose puck in our half: be ready to defend
  } else {
    aiGetOpen(s, puck);   // loose puck in their half: get into a scoring spot
  }
}

// +1 if this skater's team attacks to the right, -1 if to the left
function attackDirOf(s) {
  return s.team === 0 ? 1 : -1;
}

// Never aim closer to the boards than your own body allows. (v1 kept
// 1.55 m away, but the v2 puck rests closer to the boards, so a puck on
// the boards could end up just out of reach, with two skaters staring at it.)
function setAiTarget(s, x, y, hurry) {
  const margin = s.radius + 0.25;
  s.aiTargetX = clamp(x, RINK.left + margin, RINK.right - margin);
  s.aiTargetY = clamp(y, RINK.top + margin, RINK.bottom - margin);
  s.aiHurry = hurry;
}

function aiChasePuck(s) {
  const puck = game.puck;
  const lead = Math.min(0.6, distance(s, puck) / 25.9);   // aim where the puck is going
  setAiTarget(s, puck.x + puck.vx * lead, puck.y + puck.vy * lead, true);
  aiMaybeBurst(s);
}

function aiPress(s, carrier) {
  // Aim a little ahead of the carrier, on our net's side, to cut them off
  const goal = ownGoalOf(s);
  const toNet = Math.atan2(RINK.cy - carrier.y, goal.lineX - carrier.x);
  const x = carrier.x + carrier.vx * 0.25 + Math.cos(toNet) * 0.62;
  const y = carrier.y + carrier.vy * 0.25 + Math.sin(toNet) * 0.62;
  setAiTarget(s, x, y, true);
  if (distance(s, carrier) > 7.8) aiMaybeBurst(s);
}

function aiDefend(s) {
  // Stand between the puck and our net, about a third of the way out,
  // but stay out of the goalie's crease
  const goal = ownGoalOf(s);
  const puck = game.puck;
  let x = lerp(goal.lineX, puck.x, 0.35);
  const y = lerp(RINK.cy, puck.y, 0.35);
  if ((x - goal.lineX) * goal.opens < 4.15) x = goal.lineX + goal.opens * 4.15;
  setAiTarget(s, x, y, false);
}

// Get open for a pass: ahead of the puck, on the other side of the ice
function aiGetOpen(s, holder) {
  const goal = attackGoalOf(s);
  const dir = attackDirOf(s);
  let x = holder.x + dir * 7.8;
  const slot = goal.lineX + goal.opens * 5.7;   // don't go deeper than the slot
  x = dir > 0 ? Math.min(x, slot) : Math.max(x, slot);
  const y = holder.y < RINK.cy ? RINK.cy + 6.2 : RINK.cy - 6.2;
  setAiTarget(s, x, y, false);
}

function aiWithPuck(s) {
  if (s.charging) return;   // already winding up a shot
  const stats = statsOf(s);
  const goal = attackGoalOf(s);
  const mate = teammateOf(s);
  const front = (s.x - goal.lineX) * goal.opens;   // distance out in front of the goal line
  const side = Math.abs(s.y - RINK.cy);
  const distToNet = Math.hypot(front, side);
  const hasAngle = front > 2.6 && side < front * 1.4 + 2.07;

  // 1. Close, with an angle and nobody blocking the way? Shoot!
  const netMiddle = { x: goal.lineX, y: RINK.cy };
  if (hasAngle && distToNet < CONFIG.AI_SHOOT_RANGE * randomBetween(0.85, 1.1) && laneIsOpen(s, netMiddle)) {
    s.charging = true;
    s.charge = 0;
    s.aiChargeGoal = clamp(lerp(0.35, 0.7, stats.aggression) + randomBetween(0, 0.25), 0, 1);
    return;
  }
  // 2. A defender on you and your mate is open? Pass.
  const pressured = nearestOpponentDistance(s) < 4.15;
  if (pressured && laneIsOpen(s, mate) && randomBetween(0, 1) < lerp(0.1, 0.3, stats.aggression)) {
    passPuck(s, mate);
    return;
  }
  // 3. Mate much closer to the net and open? Sometimes pass.
  const mateFront = (mate.x - goal.lineX) * goal.opens;
  if (mateFront > 3.1 && mateFront < front - 6.2 && nearestOpponentDistance(mate) > 4.66 &&
      laneIsOpen(s, mate) && randomBetween(0, 1) < 0.15) {
    passPuck(s, mate);
    return;
  }
  // 4. Stuck in a scrum (pinned on the boards)? Get rid of it.
  if (s.stuckTime > 1.2) {
    s.stuckTime = 0;
    if (laneIsOpen(s, mate) || randomBetween(0, 1) < 0.5) passPuck(s, mate);
    else shoot(s, 0.5, Math.atan2(RINK.cy - s.y, goal.lineX - s.x));
    return;
  }
  // 5. Otherwise carry it toward the slot, dodging the nearest defender
  const x = goal.lineX + goal.opens * 7.8;
  let y = RINK.cy + (s.y < RINK.cy ? -2.6 : 2.6);
  const threat = nearestOpponent(s);
  if (threat && distance(threat, s) < 7.25 && (threat.x - s.x) * attackDirOf(s) > 0) {
    // Swerve away from the defender... unless that would run us into the boards
    let dodge = s.y > threat.y ? 6.2 : -6.2;
    const roomBelow = RINK.bottom - s.y;
    const roomAbove = s.y - RINK.top;
    if ((dodge > 0 && roomBelow < 5.7) || (dodge < 0 && roomAbove < 5.7)) dodge = -dodge;
    y = s.y + dodge;
  }
  setAiTarget(s, x, y, true);
  if (nearestOpponentDistance(s) > 8.3) aiMaybeBurst(s);
}

// While winding up: glide (don't skate in closer), turn toward the net,
// then let it go at the planned power. Returns true while still winding up.
function aiChargeShot(s, dt) {
  if (game.puck.carrier !== s) {
    s.charging = false;
    s.charge = 0;
    return false;
  }
  const goal = attackGoalOf(s);
  const toNet = Math.atan2(RINK.cy - s.y, goal.lineX - s.x);
  s.moveX = Math.cos(toNet) * 0.15;   // a tiny push: enough to turn, not to speed up
  s.moveY = Math.sin(toNet) * 0.15;
  s.charge = Math.min(1, s.charge + dt / CONFIG.CHARGE_TIME);
  const rushed = nearestOpponentDistance(s) < 1.97;   // a defender is right on us
  if (s.charge >= s.aiChargeGoal || (rushed && s.charge > 0.3)) {
    aiReleaseShot(s);
  } else if (rushed) {
    s.charging = false;   // too early for a real shot: protect the puck instead
    s.charge = 0;
    return false;
  }
  return true;
}

function aiReleaseShot(s) {
  const goal = attackGoalOf(s);
  const goalie = game.goalies[1 - s.team];   // the goalie guarding that net
  // Aim for the corner the goalie is NOT covering
  let high;
  if (Math.abs(goalie.y - RINK.cy) < 0.076) high = randomBetween(0, 1) < 0.5;
  else high = goalie.y > RINK.cy;
  const inset = CONFIG.AIM_CORNER_INSET * 0.92;   // v1 aimed 11 px inside the post (aim assist uses 12)
  const cornerY = high ? goal.top + inset : goal.bottom - inset;
  const puck = game.puck;
  let angle = Math.atan2(cornerY - puck.y, goal.lineX - puck.x);
  // Less accurate teams spray their shots more
  angle += randomBetween(-1, 1) * (1 - statsOf(s).accuracy) * CONFIG.AI_AIM_ERROR;
  shoot(s, s.charge, angle);
  s.charging = false;
  s.charge = 0;
}

function aiMaybeBurst(s) {
  if (s.burstCooldown > 0) return;
  // Only burst when already facing roughly the right way
  const want = Math.atan2(s.aiTargetY - s.y, s.aiTargetX - s.x);
  if (Math.abs(wrapAngle(want - s.facing)) > 0.5) return;
  if (randomBetween(0, 1) < statsOf(s).aggression * 0.5) tryBurst(s);
}

// Steering on slidey ice: work out the velocity we WANT, then push in
// the direction that turns our current velocity into it. This lets the
// AI slow down and arrive at a spot instead of sliding past it.
function aiSteer(s, tx, ty, hurry) {
  const dx = tx - s.x;
  const dy = ty - s.y;
  const d = Math.hypot(dx, dy);
  const top = maxSpeedOf(s) * (hurry ? 1 : 0.75);
  const slowDownZone = 4.66;
  const wantSpeed = d > slowDownZone ? top : top * d / slowDownZone;
  const wantVx = d > 0 ? dx / d * wantSpeed : 0;
  const wantVy = d > 0 ? dy / d * wantSpeed : 0;
  const pushX = wantVx - s.vx;
  const pushY = wantVy - s.vy;
  const len = Math.hypot(pushX, pushY);
  if (len < 0.62) {
    s.moveX = 0;
    s.moveY = 0;
  } else {
    s.moveX = pushX / len;
    s.moveY = pushY / len;
  }
}

// If a net is in the way, go around it: first out to its side, then
// along it. (Otherwise computer skaters get stuck on the back of a net.)
function routeAroundNets(s, tx, ty) {
  const clear = s.radius + 1.4;   // how far from the net to pass by
  for (const goal of GOALS) {
    if (!pathHitsNet(s.x, s.y, tx, ty, goal, s.radius)) continue;
    const sideY = s.y < RINK.cy ? goal.top - clear : goal.bottom + clear;
    const frontX = goal.lineX + goal.opens * clear;
    // Behind the net there is only 2.25 m of ice on a real rink, so pass
    // through the middle of that gap
    const endBoardsX = goal.opens > 0 ? RINK.left : RINK.right;
    const backX = (goal.backX + endBoardsX) / 2;
    const inLine = Math.abs(s.y - RINK.cy) < RINK.goalHalfWidth + s.radius + 0.6;
    let waypoint;
    if (inLine) {
      const nearEnd = (s.x - goal.lineX) * goal.opens > 0 ? frontX : backX;
      if (Math.abs(s.x - nearEnd) < 3.1) waypoint = { x: s.x, y: sideY };   // step out sideways
      else waypoint = { x: nearEnd, y: sideY };
    } else {
      const targetInFront = (tx - goal.lineX) * goal.opens > 0;
      waypoint = { x: targetInFront ? frontX : backX, y: sideY };
    }
    // Already at the waypoint? Then go straight for the target (sliding along the net if needed)
    if (distance(s, waypoint) < 1.3) break;
    return waypoint;
  }
  return { x: tx, y: ty };
}

// Check a few points along the path: would a skater following it bump into the net?
// The last bit of the path (closer than one body to the target) is not
// checked, so a puck lying against the net doesn't count as "blocked":
// the skater can slide along the net to it.
function pathHitsNet(x1, y1, x2, y2, goal, radius) {
  const margin = radius * 0.8;   // a bit less than a skater's radius
  const minX = Math.min(goal.lineX, goal.backX) - margin;
  const maxX = Math.max(goal.lineX, goal.backX) + margin;
  const minY = goal.top - margin;
  const maxY = goal.bottom + margin;
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const x = lerp(x1, x2, t);
    const y = lerp(y1, y2, t);
    if (Math.hypot(x2 - x, y2 - y) < radius) break;
    if (x > minX && x < maxX && y > minY && y < maxY) return true;
  }
  return false;
}
