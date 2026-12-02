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
//            goalieReachAt, readShotHeight, goalieSave, goalieClear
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
    down: 0,             // 1 = dropped into the butterfly (for a low shot), 0 = standing ready
    downTimer: 0,        // how long he stays down
    readHeight: 0,       // how high he thinks the shot will arrive (metres)
  };
}

function resetGoalie(g) {
  const goal = GOALS[g.team];
  g.x = goal.lineX + goal.opens * CONFIG.GOALIE_OFFSET;
  g.y = RINK.cy;
  g.vy = 0;
  g.targetY = RINK.cy;
  g.holdTimer = 0;
  g.down = 0;
  g.downTimer = 0;
  g.readHeight = 0;
}

// How wide the goalie is at height z (metres), as a radius around him.
//   Standing ready: pads low, body in the middle, shoulders/glove high
//   (a bit wider up high if he has READ a high shot: glove and blocker up).
//   In the butterfly: pads flat on the ice (wider than standing), but the
//   top corners are open. That's why a high shot beats a goalie who
//   dropped, and a low shot beats one who stayed up too late.
function goalieReachAt(g, z) {
  const R = g.radius;
  if (z > CONFIG.CROSSBAR_HEIGHT + 0.2) return 0;   // over his head
  if (g.down) {
    if (z < 0.45) return R * 1.15;
    if (z < 0.85) return R * 0.85;
    return R * 0.5;
  }
  if (z < 0.45) return R;
  if (z < 0.9) return R * 0.9;
  return g.readHeight > 0.7 ? R * 0.85 : R * 0.6;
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
  g.downTimer = Math.max(0, g.downTimer - dt);
  if (g.downTimer <= 0) g.down = 0;
  g.lookTimer -= dt;
  if (g.lookTimer <= 0) {
    g.lookTimer = CONFIG.GOALIE_REACTION / quickness;
    g.targetY = goalieTargetY(g);
    readShotHeight(g);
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

// A shot is coming: how high will it be when it gets to me? Low = drop
// into the butterfly; high = stay up with the glove and blocker ready.
function readShotHeight(g) {
  const goal = GOALS[g.team];
  const puck = game.puck;
  const front = (puck.x - g.x) * goal.opens;
  const speedAtNet = -puck.vx * goal.opens;
  if (puck.carrier || puck.heldBy || speedAtNet <= CONFIG.GOALIE_READ_SPEED || front <= 0) {
    if (g.downTimer <= 0) g.readHeight = 0;
    return;
  }
  const t = front / speedAtNet;
  const z = Math.max(0, puck.z + puck.vz * t - 0.5 * CONFIG.GRAVITY * t * t);
  g.readHeight = z;
  // Already down in the butterfly (from the last shot)? He can't jump up
  // in time: that's when a quick high shot on the rebound goes in.
  if (g.down && g.downTimer > 0.3) return;
  g.down = z < 0.45 ? 1 : 0;
  g.downTimer = 0.9;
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
  const height = puck.z;
  const angle = Math.atan2(puck.vy, puck.vx) + randomBetween(-0.5, 0.5);
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  // Off the pads it stays low; off the body or blocker it can pop up
  puck.vz = height < 0.45 ? randomBetween(0, 1.5) : randomBetween(-1, 2.5);
  puck.shotTimer = 0;
  // A slow puck gets smothered instead; a high one may be caught in the glove
  const glove = height > 0.75 && randomBetween(0, 1) < CONFIG.GLOVE_CATCH;
  const covered = speed < CONFIG.GOALIE_COVER_SPEED || glove;
  if (covered) {
    puck.heldBy = g;
    puck.vx = 0;
    puck.vy = 0;
    puck.vz = 0;
    puck.z = 0;
    g.holdTimer = CONFIG.GOALIE_HOLD_TIME;
  }
  NHL.events.emit('save', { goalie: g, team: g.team, speed: speed, covered: covered, glove: glove, height: height });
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
