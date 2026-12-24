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
//  Provides: aiShotHeight, aiMaybeCheck, aiMaybePoke, aiMaybeBlock, aiOneTimer, opponentsOf, ownGoalOf, nearestOpponentDistance,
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

// How far the nearest opponent is from the line between two spots
// (not counting anyone right next to the shooter)
function laneWidth(from, to) {
  let room = 9;
  for (const o of game.skaters) {
    if (o.team !== from.team && distance(o, from) > 1.2) room = Math.min(room, distanceToSegment(o, from, to));
  }
  return room;
}

// Is this skater standing in front of the goalie he attacks?
function isScreening(o) {
  const goal = attackGoalOf(o);
  const front = (o.x - goal.lineX) * goal.opens;
  return front > 0.8 && front < 5 && Math.abs(o.y - RINK.cy) < 2;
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
  aiOneTimer(s);
  s.thinkTimer -= dt;
  if (s.thinkTimer <= 0) {
    s.thinkTimer = lerp(0.28, 0.1, statsOf(s).aggression) * randomBetween(0.8, 1.2) *
      (s.team === 1 && !game.autoPlay ? CONFIG.RIVAL_THINK * rivalPace() : 1);   // (slower in ARCADE: see PACES in config.js)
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
  } else if ((plan.presser === s || plan.helper === s) && carrier && carrier.team !== s.team) {
    aiPress(s, carrier);
    aiMaybeBlock(s);
  } else if ((plan.presser === s || (plan.helper === s && !carrier && strategyOf(s.team).loose)) && !puck.heldBy) {
    aiChasePuck(s);
  } else {
    let spot = positionSpot(s);
    const ours = carrier && carrier.team === s.team;
    // Get open for a pass (the forward in front of the net stays there)
    const netFront = ours && isNetFront(s, carrier) && uOf(s.team, carrier.x) > TACTICS.BLUE_U;
    if (ours && !netFront) spot = getOpenSpot(s, spot, carrier);
    // On the attack and when caught behind the play: hurry
    const far = Math.hypot(spot.x - s.x, spot.y - s.y) > (ours || uOf(s.team, s.x) > uOf(s.team, game.puck.x) + 1 ? 3.5 : 8);
    setAiTarget(s, spot.x, spot.y, far);
    aiMaybeBlock(s);
    // The puck is right here and nobody has poked it yet: try
    if (carrier && carrier.team !== s.team) aiMaybePoke(s, carrier);
  }
  if (carrier !== s && !s.changing) {
    keepSpace(s);
    aiMaybeFinish(s);
  }
}

// Two team-mates on the same spot are one team-mate too many: whoever has
// the less urgent job gives way (carrier, then first chaser, then second
// chaser, then the slot guard, then the rest). Not in a scramble at a net.
function jobRank(s) {
  const plan = game.plans[s.team];
  if (s === game.puck.carrier) return 0;
  if (s === plan.presser) return 1;
  if (s === plan.helper) return 2;
  if (s.slotGuard) return 3;
  return 4 + game.skaters.indexOf(s) / 10;
}

function keepSpace(s) {
  const puck = game.puck;
  const T = TACTICS;
  for (const goal of GOALS) {
    if (Math.hypot(puck.x - goal.lineX, puck.y - RINK.cy) < T.SCRAMBLE_RADIUS) return;
  }
  const rank = jobRank(s);
  let pushX = 0;
  let pushY = 0;
  for (const o of game.skaters) {
    if (o === s || o.team !== s.team || o.changing || jobRank(o) >= rank) continue;
    const d = distance(s, o);
    if (d >= T.SPACE || d < 0.01) continue;
    const k = (T.SPACE - d) * T.SPACE_PUSH / d;
    pushX += (s.x - o.x) * k;
    pushY += (s.y - o.y) * k;
  }
  if (pushX || pushY) setAiTarget(s, s.aiTargetX + pushX, s.aiTargetY + pushY, s.aiHurry);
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
  if (offsideTeam() === s.team) {
    // One of us is still offside: stay near the puck, but don't touch it yet
    const spot = teamPoint(s.team, uOf(s.team, puck.x) - 3, vOf(s.team, puck.y));
    setAiTarget(s, spot.x, spot.y, true);
    return;
  }
  const lead = Math.min(0.6, distance(s, puck) / 25.9);   // aim where the puck is going
  setAiTarget(s, puck.x + puck.vx * lead, puck.y + puck.vy * lead, true);
  aiMaybeBurst(s);
}

// Is s between the carrier and our net (or at least level with him)?
function isGoalSide(s, carrier) {
  const goal = ownGoalOf(s);
  return Math.hypot(s.x - goal.lineX, s.y - RINK.cy) < Math.hypot(carrier.x - goal.lineX, carrier.y - RINK.cy) + 0.4;
}

function aiPress(s, carrier) {
  // Aim a little ahead of the carrier, on our net's side, to cut them off
  const goal = ownGoalOf(s);
  const toNet = Math.atan2(RINK.cy - carrier.y, goal.lineX - carrier.x);
  // Two men on the carrier don't stand on top of each other: when one is
  // on him (close, and between him and our net), the other covers 3 m
  // behind, on the way to our net. A beaten chaser peels off the same way.
  const plan = game.plans[s.team];
  const other = s === plan.presser ? plan.helper : plan.presser;
  if (s === plan.helper && !strategyOf(s.team).hunt && !isGoalSide(s, carrier) && other && distance(other, carrier) < 5) {
    // Both beaten on their rush: one chases, I race back to the slot
    const spot = slotSpot(s);
    setAiTarget(s, spot.x, spot.y, true);
    aiMaybeBurst(s);
    return;
  }
  if (other && other !== s && other.downTimer <= 0 && distance(other, carrier) < 3.2 && isGoalSide(other, carrier) &&
      (s === plan.helper || !isGoalSide(s, carrier))) {
    setAiTarget(s, carrier.x + carrier.vx * 0.35 + Math.cos(toNet) * 3.4, carrier.y + carrier.vy * 0.35 + Math.sin(toNet) * 3.4, true);
    return;
  }
  const x = carrier.x + carrier.vx * 0.25 + Math.cos(toNet) * 0.62;
  const y = carrier.y + carrier.vy * 0.25 + Math.sin(toNet) * 0.62;
  setAiTarget(s, x, y, true);
  if (distance(s, carrier) > 7.8) aiMaybeBurst(s);
  else if (!aiMaybePoke(s, carrier) && !aiMaybeHook(s, carrier)) aiMaybeCheck(s, carrier);
}

// Beaten: he is right behind the man who skates at our net, and the stick goes
// out anyway. Often that is a TRIPPING penalty (penalties.js). Your own
// team-mates never do it.
function aiMaybeHook(s, carrier) {
  if (!ruleOn('penalties') || (s.team === 0 && !game.autoPlay)) return false;
  if (s.pokeCooldown > 0 || s.checkTimer > 0 || !isRush(s.team, carrier)) return false;
  if (!pokesFromBehind(s)) return false;
  if (randomBetween(0, 1) >= PENALTY.AI_HOOK * Math.min(0.6, statsOf(s).aggression) * styleOf(s.team).check) return false;
  tryPoke(s);
  return true;
}

// The man he was after has just passed the puck. Hitting teams sometimes
// finish the check: in time it is a fair hit, too late it is INTERFERENCE.
function aiMaybeFinish(s) {
  if (!ruleOn('penalties') || (s.team === 0 && !game.autoPlay) || s.checkCooldown > 0) return;
  for (const o of game.skaters) {
    if (o.team === s.team || o === game.puck.carrier || o.downTimer > 0) continue;
    const ago = game.time - o.hadPuckAt;
    if (ago > 1.6 || distance(s, o) > 2.4) continue;
    if (Math.abs(wrapAngle(Math.atan2(o.y - s.y, o.x - s.x) - s.facing)) > 0.6) continue;
    if (randomBetween(0, 1) < PENALTY.AI_LATE * Math.min(0.6, statsOf(s).aggression) * styleOf(s.team).check) tryCheck(s);
    return;
  }
}

// Stick close enough? Try a poke check. More often when the poke is
// likely to work: not into a shield, gladly at someone winding up a shot.
function aiMaybePoke(s, carrier) {
  if (s.pokeCooldown > 0 || s.checkTimer > 0 || distance(s, game.puck) > MOVES.POKE_REACH) return false;
  const off = Math.abs(wrapAngle(Math.atan2(game.puck.y - s.y, game.puck.x - s.x) - s.facing));
  if (off > MOVES.POKE_ANGLE) return false;
  const a = statsOf(s).aggression;
  let want = MOVES.POKE_AI * a * a * 2 * strategyOf(s.team).bold;
  if (isShielded(carrier, s) || onFarHip(carrier, s)) want *= 0.3;
  else if (carrier.charging) want *= 1.6;
  if (randomBetween(0, 1) >= want) return false;
  tryPoke(s);
  return true;
}

// Someone is winding up a shot and I'm in the lane to our net: go down
// on one knee and block it.
function aiMaybeBlock(s) {
  const shooter = game.puck.carrier;
  if (!shooter || shooter.team === s.team || !shooter.charging || s.aiBlock > 0) return;
  const d = distance(s, shooter);
  if (d < 1.4 || d > 9) return;
  const goal = ownGoalOf(s);
  if (distanceToSegment(s, shooter, { x: goal.lineX, y: RINK.cy }) > 0.95) return;
  if (randomBetween(0, 1) < statsOf(s).aggression * 0.55 * strategyOf(s.team).block) s.aiBlock = 0.7;
}

// The pass just arrived and the net is right there: shoot it at once,
// before the goalie is set (more often on HARD).
function aiOneTimer(s) {
  const puck = game.puck;
  if (puck.carrier !== s || game.passTarget !== s || game.time - puck.pickupTime > 0.03) return;
  const goal = attackGoalOf(s);
  const front = (s.x - goal.lineX) * goal.opens;
  const side = Math.abs(s.y - RINK.cy);
  if (front < 2 || side > front * 1.2 + 1.5 || Math.hypot(front, side) > 11) return;
  if (!laneIsOpen(s, { x: goal.lineX, y: RINK.cy })) return;
  if (randomBetween(0, 1) >= MOVES.ONE_TIMER_AI * statsOf(s).aggression * styleOf(s.team).oneTimer) return;
  s.charge = randomBetween(0.45, 0.75);
  aiReleaseShot(s, true);
}

// Close to the puck carrier and facing him? Sometimes throw a body check.
// Aggressive (HARD) teams check much more often than EASY ones.
function aiMaybeCheck(s, carrier) {
  if (s.checkCooldown > 0 || carrier.downTimer > 0) return;
  const d = distance(s, carrier);
  if (d > 2.6) return;
  const off = Math.abs(wrapAngle(Math.atan2(carrier.y - s.y, carrier.x - s.x) - s.facing));
  if (off > 0.8) return;
  // (Your team-mates don't hit anybody into the boards from behind)
  if (s.team === 0 && !game.autoPlay && ruleOn('penalties') && wouldBoard(s, carrier)) return;
  if (randomBetween(0, 1) < CONFIG.CHECK_AI_CHANCE * statsOf(s).aggression * statsOf(s).aggression * 2 * styleOf(s.team).check) tryCheck(s);
}

function aiWithPuck(s) {
  if (s.charging) return;   // already winding up a shot
  const stats = statsOf(s);
  const style = styleOf(s.team);   // the rival's way to play (styles.js)
  // An opponent close enough to poke? Put the body in between (HARD does it best)
  s.shieldWant = nearestOpponentDistance(s) < 2.3 && randomBetween(0, 1) < MOVES.SHIELD_AI * stats.aggression;
  const goal = attackGoalOf(s);
  const front = (s.x - goal.lineX) * goal.opens;   // distance out in front of the goal line
  const side = Math.abs(s.y - RINK.cy);
  const distToNet = Math.hypot(front, side);
  const hasAngle = front > 2.6 && side < front * 1.4 + 2.07;

  // 1. Close, with an angle and nobody blocking the way? Shoot!
  const netMiddle = { x: goal.lineX, y: RINK.cy };
  if (hasAngle && distToNet < CONFIG.AI_SHOOT_RANGE * style.range * randomBetween(0.85, 1.1) && laneIsOpen(s, netMiddle)) {
    s.shieldWant = false;
    s.charging = true;
    s.charge = 0;
    s.aiChargeGoal = clamp(lerp(0.35, 0.7, stats.aggression) + randomBetween(0, 0.25), 0, 1);
    return;
  }
  const pass = bestPassTarget(s);
  const pressure = nearestOpponentDistance(s);
  const plan = strategyOf(s.team);
  // Fewer men, in our own end, somebody comes: get it out, all the way down
  if (plan.box && uOf(s.team, s.x) < -TACTICS.BLUE_U + 1 && pressure < PENALTY.CLEAR_ROOM && randomBetween(0, 1) < PENALTY.CLEAR) {
    aiClear(s);
    return;
  }
  if (plan.powerPlay && uOf(s.team, s.x) > TACTICS.BLUE_U && aiPowerPlay(s, pass, pressure)) return;
  // 1b. Farther out with time and only a narrow gap: a POINT SHOT through
  //     the traffic, much more often with a team-mate in front of the goalie
  //     (a screen, a tip, a rebound). This is the answer to a packed slot.
  if (front > 8 && distToNet < CONFIG.AI_POINT_RANGE && side < front * 1.1 && pressure > 2.4 && laneWidth(s, netMiddle) > 0.75) {
    const screen = game.skaters.some(function (o) { return o !== s && o.team === s.team && isScreening(o); });
    if (randomBetween(0, 1) < (screen ? 0.3 : 0.07) * (0.5 + stats.aggression) * style.point) {
      s.shieldWant = false;
      s.charging = true;
      s.charge = 0;
      s.aiChargeGoal = randomBetween(0.6, 0.95);
      return;
    }
  }
  if (pass.target && pass.open) {
    // 2. A defender on you? Move the puck to the best open teammate.
    if (pressure < 3.0 && randomBetween(0, 1) < lerp(0.1, 0.25, stats.aggression) * style.pass) {
      passPuck(s, pass.target);
      return;
    }
    // 3. A teammate in a much better scoring spot? Sometimes pass.
    if (pass.quality - shotQuality(s.team, s.x, s.y) > 0.25 && randomBetween(0, 1) < 0.2 * style.pass) {
      passPuck(s, pass.target);
      return;
    }
    // 4. In our own end with someone coming? Break out with a pass up the ice.
    if (uOf(s.team, s.x) < -TACTICS.BLUE_U && pressure < 6 && pass.progress > 4 && randomBetween(0, 1) < 0.35 * style.breakout) {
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

// One man more, in their end, no shot yet: be patient. There is always
// somebody free: move the puck until he is in a good spot (a pass across the
// ice is a one-timer), and don't skate into the four in front of the net.
function aiPowerPlay(s, pass, pressure) {
  const mine = shotQuality(s.team, s.x, s.y);
  if (pass.target && pass.open && pass.quality > 0.15) {
    const better = pass.quality > mine - 0.05;
    if (randomBetween(0, 1) < (pressure < 3.5 ? 0.5 : better ? PENALTY.PP_PASS : 0.05)) {
      passPuck(s, pass.target);
      return true;
    }
  }
  const threat = nearestOpponent(s);
  if (!threat || pressure > 7) return false;   // room: go in
  // Along a ring around the net, away from the nearest of them
  const goal = attackGoalOf(s);
  const front = (s.x - goal.lineX) * goal.opens;
  const r = clamp(Math.hypot(front, s.y - RINK.cy), 7.5, 13);
  const a = Math.atan2(s.y - RINK.cy, Math.max(0.5, front));
  const his = Math.atan2(threat.y - RINK.cy, Math.max(0.5, (threat.x - goal.lineX) * goal.opens));
  let to = a + (a >= his ? 0.5 : -0.5);
  if (Math.abs(to) > 1.15) to = a - (a >= his ? 0.5 : -0.5);
  setAiTarget(s, goal.lineX + goal.opens * Math.cos(to) * r, RINK.cy + Math.sin(to) * r, true);
  return true;
}

// Clear the puck: hard along the boards on his side, past everybody
function aiClear(s) {
  const dir = attackDirOf(s);
  const side = s.y < RINK.cy ? -1 : 1;
  const y = RINK.cy + side * (RINK.width / 2 - 1.6);
  shoot(s, PENALTY.CLEAR_POWER, Math.atan2(y - s.y, dir * TACTICS.BLUE_U - s.x), 0.15);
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

function aiReleaseShot(s, oneTimer) {
  const goal = attackGoalOf(s);
  const goalie = game.goalies[1 - s.team];   // the goalie guarding that net
  // Aim for the corner the goalie is NOT covering
  let high;
  if (Math.abs(goalie.y - RINK.cy) < 0.076) high = randomBetween(0, 1) < 0.5;
  else high = goalie.y > RINK.cy;
  const inset = SHOOTING.CORNER_INSET;
  const cornerY = high ? goal.top + inset : goal.bottom - inset;
  const puck = game.puck;
  let angle = Math.atan2(cornerY - puck.y, goal.lineX - puck.x);
  // Less accurate teams spray their shots more, and everybody does when
  // pressed, tired or skating across (the same rules as for you, shooting.js)
  angle += spreadError((1 - statsOf(s).accuracy) * CONFIG.AI_AIM_ERROR * shotTrouble(s, oneTimer).factor);
  shoot(s, s.charge, angle, aiShotHeight(s, goalie), oneTimer);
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
  let wantVx = d > 0 ? dx / d * wantSpeed : 0;
  const wantVy = d > 0 ? dy / d * wantSpeed : 0;
  // Not over the blue line before the puck (rules.js)
  const most = onsideSpeed(s);
  if (wantVx * attackDirOf(s) > most) wantVx = most * attackDirOf(s);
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
  aiLook(s, dx, dy, d);
}

// Where a computer skater turns his body: the way he is going, or, once he
// is in position without the puck, at the puck (ready for a pass). Not
// toward every little push: that made them swing left and right all the time.
function aiLook(s, dx, dy, d) {
  const puck = game.puck;
  if (puck.carrier === s) s.watching = false;
  else if (d < 1.6) s.watching = true;
  else if (d > 3.2) s.watching = false;
  if (s.watching) { dx = puck.x - s.x; dy = puck.y - s.y; }
  const len = Math.hypot(dx, dy);
  if (len < 0.3) return;   // (keep looking the way he looked)
  // Follow it smoothly: a target that jumps for a moment doesn't turn him
  const k = CONFIG.AI_LOOK_SMOOTH;
  s.lookX += (dx / len - s.lookX) * k;
  s.lookY += (dy / len - s.lookY) * k;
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
