// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/goalies.js
// =====================================================================
//  What this file does:
//    The two goalies: sliding in the crease, saves, covering the puck
//    and passing it back out.
//
//    A goalie only slides sideways in front of the goal. Every so often
//    (its reaction time) it looks at the puck and picks a spot to slide
//    to, then slides there no faster than its top speed. That's why a
//    quick, hard shot to a corner can beat it, but a slow shot usually
//    can't.
//
//  Provides: makeGoalie, resetGoalie, updateGoalie, goalieTargetY,
//            goalieSave, goalieClear
//  Needs:    CONFIG, RINK, GOALS, game, helpers, NHL.events,
//            loosePuck / passPuck (puck.js), nearestOpponentDistance (ai.js),
//            bestPassTarget (tactics.js)
// =====================================================================

'use strict';

// player = the goalie's { name, number, position } from roster.js
function makeGoalie(team, player) {
  const goal = GOALS[team];
  const x = goal.lineX + goal.opens * CONFIG.GOALIE_OFFSET;
  return {
    team: team,
    player: player,
    x: x,
    y: RINK.cy,
    vx: 0, vy: 0,
    px: x, py: RINK.cy,  // position one step ago (for smooth drawing)
    radius: CONFIG.GOALIE_RADIUS,
    facing: goal.opens > 0 ? 0 : Math.PI,   // always faces out of the net
    targetY: RINK.cy,
    lookTimer: 0,        // counts down to the next look at the puck
    holdTimer: 0,        // counts down while holding a covered puck
    ignorePuckTimer: 0,  // right after clearing the puck, don't block our own pass
  };
}

function resetGoalie(g) {
  const goal = GOALS[g.team];
  g.x = goal.lineX + goal.opens * CONFIG.GOALIE_OFFSET;
  g.y = RINK.cy;
  g.vy = 0;
  g.targetY = RINK.cy;
  g.holdTimer = 0;
}

function updateGoalie(g, dt) {
  const goal = GOALS[g.team];
  const quickness = game.stats[g.team].goalie;
  g.ignorePuckTimer = Math.max(0, g.ignorePuckTimer - dt);

  // Holding a covered puck? Pass it out after a moment.
  if (game.puck.heldBy === g) {
    g.holdTimer -= dt;
    if (g.holdTimer <= 0) goalieClear(g);
    return;
  }

  // 1. Look at the puck every now and then (reaction time)
  g.lookTimer -= dt;
  if (g.lookTimer <= 0) {
    g.lookTimer = CONFIG.GOALIE_REACTION / quickness;
    g.targetY = goalieTargetY(g);
  }

  // 2. Slide toward that spot, but no faster than top speed
  const maxStep = CONFIG.GOALIE_SPEED * quickness * dt;
  const step = clamp(g.targetY - g.y, -maxStep, maxStep);
  g.y += step;
  g.vy = dt > 0 ? step / dt : 0;

  // 3. Stand a bit further out when in the middle (following the crease's curve)
  const t = (g.y - RINK.cy) / CONFIG.GOALIE_RANGE;
  g.x = goal.lineX + goal.opens * CONFIG.GOALIE_OFFSET * (1 - t * t / 3);
}

// Where should the goalie be?
function goalieTargetY(g) {
  const goal = GOALS[g.team];
  const puck = game.puck;
  const front = (puck.x - g.x) * goal.opens;     // how far out in front the puck is
  const speedAtNet = -puck.vx * goal.opens;      // how fast it's coming toward the net
  let y;
  if (!puck.carrier && speedAtNet > CONFIG.GOALIE_READ_SPEED && front > 0) {
    // A shot is coming: slide to where it will cross our line
    y = puck.y + puck.vy * (front / speedAtNet);
  } else if (front > 0.15) {
    // "Play the angle": shift toward the puck's side, more when the puck
    // is close. (GOALIE_ANGLE says how strongly; see config.js.)
    const fromLine = front + CONFIG.GOALIE_OFFSET;   // puck's distance from the goal line
    y = RINK.cy + (puck.y - RINK.cy) * CONFIG.GOALIE_ANGLE / fromLine;
  } else {
    // The puck is behind us: hug the post on the puck's side
    y = puck.y < RINK.cy ? RINK.cy - CONFIG.GOALIE_RANGE : RINK.cy + CONFIG.GOALIE_RANGE;
  }
  return clamp(y, RINK.cy - CONFIG.GOALIE_RANGE, RINK.cy + CONFIG.GOALIE_RANGE);
}

// The puck touched a goalie: a save!
function goalieSave(g) {
  const puck = game.puck;
  if (puck.carrier) {
    // Someone tried to skate the puck past the goalie: he pokes it away
    loosePuck();
    const away = Math.atan2(puck.y - g.y, puck.x - g.x);
    puck.vx = Math.cos(away) * 11.4;
    puck.vy = Math.sin(away) * 11.4;
    NHL.events.emit('goaliePoke', { goalie: g });
    return;
  }
  // Deflect the shot at a slightly random angle, like a real rebound
  const speed = speedOf(puck);
  const angle = Math.atan2(puck.vy, puck.vx) + randomBetween(-0.5, 0.5);
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  // A slow puck gets smothered instead
  const covered = speed < CONFIG.GOALIE_COVER_SPEED;
  if (covered) {
    puck.heldBy = g;
    puck.vx = 0;
    puck.vy = 0;
    g.holdTimer = CONFIG.GOALIE_HOLD_TIME;
  }
  NHL.events.emit('save', { goalie: g, team: g.team, speed: speed, covered: covered });
}

// After holding the puck, the goalie passes it to the best open teammate
// (the same choice a skater makes, see bestPassTarget in tactics.js).
function goalieClear(g) {
  const choice = bestPassTarget(g);
  let best = choice.target;
  if (!best) {
    // Nobody to pass to (should not happen): the teammate with the most space
    for (const s of game.skaters) {
      if (s.team !== g.team) continue;
      if (!best || nearestOpponentDistance(s) > nearestOpponentDistance(best)) best = s;
    }
  }
  g.ignorePuckTimer = 0.4;
  passPuck(g, best);
}
