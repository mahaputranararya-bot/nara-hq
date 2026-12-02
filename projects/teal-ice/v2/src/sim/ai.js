// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/ai.js
// =====================================================================
//  What this file does:
//    How each computer skater plays (your 4 teammates, and the whole
//    rival team). The TEAM decisions (who presses, who marks whom, where
//    each position stands, who is the best pass) are made by the "coach"
//    in tactics.js. This file is the single PLAYER: what to do right now,
//    and how to skate there on slidey ice.
//
//    Every computer skater "thinks" a few times per second (more often
//    for aggressive teams, like a quicker reaction time). Thinking picks
//    a spot to skate to. Between thoughts it steers toward that spot.
//
//    The plan, in plain words:
//      - I have the puck?   Shoot if I'm close with an angle and a clear
//                           shot. Pass to the best open teammate if I'm
//                           under pressure, or if a teammate is in a much
//                           better spot, or to break out of our own end.
//                           Otherwise carry it toward the slot, dodging.
//      - I'm the presser?   Chase the carrier (cut them off on the way to
//                           our net) or race to the loose puck.
//      - Anything else?     Go to my spot from the coach (positionSpot):
//                           keep the team's shape, mark my attacker, or get
//                           open for a pass when a teammate has the puck.
//      - We just scored?    Skate over to the scorer to celebrate.
//
//  Provides: aiShotHeight, aiMaybeCheck, opponentsOf, ownGoalOf, nearestOpponentDistance,
//            nearestOpponent, laneIsOpen, updateAI, aiThink, attackDirOf,
//            and the ai... helpers below
//  Needs:    CONFIG, RINK, GOALS, game, helpers, skaters.js, puck.js,
//            tactics.js (positionSpot, bestPassTarget, ...)
// =====================================================================

'use strict';

function opponentsOf(s) {
  return game.skaters.filter(function (o) { return o.team !== s.team; });
}

function ownGoalOf(s) {
  return GOALS[s.team];
}

function nearestOpponentDistance(s) {
  let best = Infinity;
  for (const o of game.skaters) {
    if (o.team !== s.team) best = Math.min(best, distance(s, o));
  }
  return best;
}

function nearestOpponent(s) {
  let best = null;
  let bestDist = Infinity;
  for (const o of game.skaters) {
    if (o.team === s.team) continue;
    const d = distance(s, o);
    if (d < bestDist) {
      best = o;
      bestDist = d;
    }
  }
  return best;
}

// Is there room to shoot or pass from a skater to a spot without an opponent in the way?
function laneIsOpen(from, to) {
  for (const o of game.skaters) {
    if (o.team !== from.team && distanceToSegment(o, from, to) < 1.55) return false;
  }
  return true;
}

function updateAI(s, dt) {
  if (game.phase === 'goal') {   // goal! the scorer's teammates skate over to celebrate
    aiCelebrate(s);
    return;
  }
  if (game.phase !== 'live' || s.downTimer > 0) {   // between periods, or knocked down: just glide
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
  const plan = game.plans[s.team];

  if (carrier === s) {
    aiWithPuck(s);
  } else if (s.changing) {
    // Line change: skate to our bench door (lines.js swaps him there)
    const door = benchDoor(s.team);
    setAiTarget(s, door.x, door.y, true);
  } else if (plan.presser === s && carrier) {
    aiPress(s, carrier);
  } else if (plan.presser === s && !puck.heldBy) {
    aiChasePuck(s);
  } else {
    let spot = positionSpot(s);
    if (carrier && carrier.team === s.team) spot = getOpenSpot(s, spot, carrier);
    const far = Math.hypot(spot.x - s.x, spot.y - s.y) > 8;
    setAiTarget(s, spot.x, spot.y, far);
  }
}

// After a goal: the scorer glides (arms up, see render3d/animate.js) and his
// teammates skate over for a team hug. Everyone else glides. This only
// happens during the celebration; the faceoff puts everyone back after.
function aiCelebrate(s) {
  const scorer = game.lastScorer;
  s.moveX = 0;
  s.moveY = 0;
  if (!scorer || s === scorer || s.team !== scorer.team) return;
  if (distance(s, scorer) < 1.5) return;
  const target = routeAroundNets(s, scorer.x, scorer.y);
  aiSteer(s, target.x, target.y, false);
}

// +1 if this skater's team attacks to the right, -1 if to the left
function attackDirOf(s) {
  return teamDir(s.team);
}

// Never aim closer to the boards than your own body allows (in the rounded
// corners too). Otherwise a target on the boards could be just out of
// reach, with skaters pushing into the wall forever.
const aiTargetSpot = { x: 0, y: 0, vx: 0, vy: 0 };
function setAiTarget(s, x, y, hurry) {
  aiTargetSpot.x = x;
  aiTargetSpot.y = y;
  aiTargetSpot.vx = 0;
  aiTargetSpot.vy = 0;
  keepInsideRink(aiTargetSpot, s.radius + 0.25, 0);
  s.aiTargetX = aiTargetSpot.x;
  s.aiTargetY = aiTargetSpot.y;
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
  else aiMaybeCheck(s, carrier);
}

// Close to the puck carrier and facing him? Sometimes throw a body check.
// Aggressive (HARD) teams check much more often than EASY ones.
function aiMaybeCheck(s, carrier) {
  if (s.checkCooldown > 0 || carrier.downTimer > 0) return;
  const d = distance(s, carrier);
  if (d > 2.6) return;
  const off = Math.abs(wrapAngle(Math.atan2(carrier.y - s.y, carrier.x - s.x) - s.facing));
  if (off > 0.8) return;
  if (randomBetween(0, 1) < CONFIG.CHECK_AI_CHANCE * statsOf(s).aggression * statsOf(s).aggression * 2) tryCheck(s);
}

function aiWithPuck(s) {
  if (s.charging) return;   // already winding up a shot
  const stats = statsOf(s);
  const goal = attackGoalOf(s);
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
  const pass = bestPassTarget(s);
  const pressure = nearestOpponentDistance(s);
  if (pass.target && pass.open) {
    // 2. A defender on you? Move the puck to the best open teammate.
    if (pressure < 3.0 && randomBetween(0, 1) < lerp(0.1, 0.25, stats.aggression)) {
      passPuck(s, pass.target);
      return;
    }
    // 3. A teammate in a much better scoring spot? Sometimes pass.
    if (pass.quality - shotQuality(s.team, s.x, s.y) > 0.25 && randomBetween(0, 1) < 0.2) {
      passPuck(s, pass.target);
      return;
    }
    // 4. In our own end with someone coming? Break out with a pass up the ice.
    if (uOf(s.team, s.x) < -TACTICS.BLUE_U && pressure < 6 && pass.progress > 4 && randomBetween(0, 1) < 0.35) {
      passPuck(s, pass.target);
      return;
    }
  }
  // 5. Stuck in a scrum (pinned on the boards)? Get rid of it.
  if (s.stuckTime > 1.2) {
    s.stuckTime = 0;
    if (pass.target && (pass.open || randomBetween(0, 1) < 0.5)) passPuck(s, pass.target);
    else shoot(s, 0.5, Math.atan2(RINK.cy - s.y, goal.lineX - s.x));
    return;
  }
  // 6. Otherwise carry it toward the slot, dodging the nearest defender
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
  if (pressure > 8.3) aiMaybeBurst(s);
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
  shoot(s, s.charge, angle, aiShotHeight(s, goalie));
  s.charging = false;
  s.charge = 0;
}

// How high to shoot: over a goalie who is down in the butterfly; otherwise
// a mix of low, middle and top-shelf shots. Less accurate teams miss the
// height by more (top-shelf tries sometimes ring off the crossbar or go over).
function aiShotHeight(s, goalie) {
  let h;
  const pick = randomBetween(0, 1);
  if (goalie.down) h = 1.05;
  else if (pick < 0.4) h = 0.08;
  else if (pick < 0.65) h = 0.55;
  else h = 1.08;   // top shelf, just under the bar: sometimes it rings off it or flies over
  h *= lerp(0.8, 1, s.charge);
  h += randomBetween(-1, 1) * (1.15 - statsOf(s).accuracy) * 0.6;
  return Math.max(0, h);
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
