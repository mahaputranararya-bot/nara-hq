// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/goalies.js
// =====================================================================
//  What this file does:
//    The two goalies: sliding in the crease, saves, covering the puck
//    and passing it back out.
//
//    A goalie slides sideways, and comes OUT of his net to cut the angle
//    when the puck is in front of him (and back in when it gets close or
//    wide). Every so often (his reaction time) he looks at the puck and
//    picks a spot to slide to, no faster than his top speed.
//    How to beat him:
//      - make him move: skate or pass across the net, then shoot at once
//        (he is "set" only after standing still for a moment: g.set);
//      - screen him: with bodies between him and the puck he reacts later;
//      - pick the corner: he can stretch a pad or a glove, but not far.
//    A save is not the end: more than half of them leave a REBOUND (off the
//    pads it goes to the side it hit) and he is off balance for a moment.
//    Glove catches and many soft shots are covered, and he falls on a
//    loose puck in his crease. With a rival close by he keeps it and play
//    stops (rules.js); otherwise he passes on.
//
//  Provides: makeGoalie, resetGoalie, updateGoalie, goalieTargetY,
//            goalieTargetOut, goalieSeesShot, goalieScreens,
//            goalieReachAt, goalieLimbReaches, readShotHeight, goalieSave,
//            goalieCovers, goaliePokes, goalieClear
//  Needs:    CONFIG, RINK, GOALS, game, helpers, NHL.events,
//            loosePuck / passPuck (puck.js), nearestOpponentDistance (ai.js),
//            bestPassTarget (tactics.js), goalieKeepsIt (rules.js)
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
    stuck: 0,            // > 0: he fell for a fake and can hardly push across
    readHeight: 0,       // how high he thinks the shot will arrive (metres)
    out: CONFIG.GOALIE_OFFSET, // how far in front of the goal line he stands
    shotComing: false,   // he has seen a shot and is trying to stop it
    set: 1,              // 1 = standing ready, square to the puck; 0 = still moving across
    limb: 0,             // how far a pad or glove is stretched out (metres)
    limbTried: false,    // one stretch per shot
    misread: 0,          // how wrong he guesses where this shot goes (metres)
    screens: 0,          // players who blocked his view of the last shot
    low: 0,              // 1 = low and wide for someone in close
    pokeWait: 0,         // > 0 until he can lunge at the puck again
    looseTime: 0,        // how long a loose puck has been lying in his crease
    keeps: null,         // the rival who is so close that he keeps the puck for a whistle (rules.js)
    heldFrom: 0,         // where the puck was (y) when he took it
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
  g.stuck = 0;
  g.readHeight = 0;
  g.out = CONFIG.GOALIE_OFFSET;
  g.shotComing = false;
  g.set = 1;
  g.limb = 0;
  g.limbTried = false;
  g.screens = 0;
  g.pokeWait = 0;
  g.low = 0;
  g.looseTime = 0;
}

// A shot (or a tip) at this goalie: he needs a moment to react, longer
// when players stand between him and the puck (a screen), and longer when
// it comes from a one-timer or a tip (he was still looking at the passer).
function goalieSeesShot(g, shooter, surprise) {
  g.limb = 0;
  g.limbTried = false;
  g.screens = 0;
  if (g.team === shooter.team) return;
  g.screens = goalieScreens(g, shooter);
  const quickness = game.stats[g.team].goalie;
  g.lookTimer = CONFIG.GOALIE_REACTION * randomBetween(0.5, 1.3) * (1.3 - CONFIG.GOALIE_SET * g.set) / quickness +
    g.screens * CONFIG.GOALIE_SCREEN + (surprise ? CONFIG.GOALIE_SURPRISE : 0);
  // He never reads a shot perfectly; worse through a screen or off balance
  g.misread = spreadError(CONFIG.GOALIE_MISREAD * (1.7 - quickness) * (1 + 0.5 * g.screens) * (1.3 - 0.3 * g.set));
  g.shotComing = true;
}

// How many players stand in the way between the goalie's eyes and the puck?
// (At most 2 count. The shooter himself doesn't.)
function goalieScreens(g, shooter) {
  const puck = game.puck;
  let n = 0;
  for (const s of game.skaters) {
    if (s === shooter || (s.downTimer || 0) > 0) continue;
    if (distance(s, puck) < 1.2) continue;
    if (distanceToSegment(s, g, puck) < 0.45) n++;
  }
  return Math.min(2, n);
}

// How wide the goalie is at height z (metres), as a radius around him.
//   Standing ready: pads low, body in the middle, shoulders/glove high
//   (a bit wider up high if he has READ a high shot: glove and blocker up).
//   In the butterfly: pads flat on the ice (wider than standing), but the
//   top corners are open. That's why a high shot beats a goalie who
//   dropped, and a low shot beats one who stayed up too late.
//   Someone in close with the puck: he gets low with his pads spread
//   (g.low 0..1). Along the ice he covers more, up high less.
function goalieReachAt(g, z) {
  const R = g.radius;
  if (z > CONFIG.CROSSBAR_HEIGHT + 0.2) return 0;   // over his head
  if (g.down) {
    if (z < 0.45) return R * 1.15;
    if (z < 0.85) return R * 0.85;
    return R * 0.5;
  }
  const low = g.low * CONFIG.GOALIE_LOW_WIDER;
  if (z < 0.45) return R * (1 + low);
  if (z < 0.9) return R * (0.9 + low * 0.4);
  return (g.readHeight > 0.7 ? R * 0.85 : R * 0.6) * (1 - low * 0.6);
}

function updateGoalie(g, dt) {
  const goal = GOALS[g.team];
  const quickness = game.stats[g.team].goalie;
  g.ignorePuckTimer = Math.max(0, g.ignorePuckTimer - dt);

  // Holding a covered puck? Pass it out after a moment.
  if (game.puck.heldBy === g) {
    g.holdTimer -= dt;
    if (goalieKeepsIt(g)) return;   // a rival is close: play stops (rules.js)
    if (g.holdTimer <= 0) goalieClear(g);
    return;
  }

  // 1. Look at the puck every now and then (reaction time)
  g.downTimer = Math.max(0, g.downTimer - dt);
  g.stuck = Math.max(0, g.stuck - dt);
  if (g.downTimer <= 0) g.down = 0;
  g.lookTimer -= dt;
  if (g.lookTimer <= 0) {
    g.lookTimer = CONFIG.GOALIE_REACTION / quickness;
    g.targetY = goalieTargetY(g);
    readShotHeight(g);
  }
  // A shot he has seen: stretch a pad or a glove toward it
  if (g.shotComing) {
    if (game.puck.shotTimer <= 0 && speedOf(game.puck) < CONFIG.GOALIE_READ_SPEED) g.shotComing = false;
    else if (g.readHeight > 0 || g.down) {
      const most = CONFIG.GOALIE_LIMB * (0.6 + 0.4 * g.set);   // off balance: he can't stretch as far
      g.limb = Math.min(most, g.limb + CONFIG.GOALIE_LIMB_SPEED * quickness * dt);
    }
  } else {
    g.limb = Math.max(0, g.limb - CONFIG.GOALIE_LIMB_SPEED * dt);
  }
  if (goalieCovers(g, dt)) return;
  goaliePokes(g, dt);
  // Someone in close with the puck: low and wide (he stays so while the shot is on its way)
  if (!g.shotComing) {
    const c = game.puck.carrier;
    const front = (game.puck.x - goal.lineX) * goal.opens;
    const close = c && c.team !== g.team && front > 0 && Math.hypot(front, game.puck.y - RINK.cy) < CONFIG.GOALIE_LOW_AT;
    g.low = clamp(g.low + (close ? dt : -dt) / CONFIG.GOALIE_LOW_TIME, 0, 1);
  }

  // 2. Slide toward that spot, but no faster than top speed
  const maxStep = CONFIG.GOALIE_SPEED * quickness * (g.stuck > 0 ? 0.25 : 1) * dt;
  const step = clamp(g.targetY - g.y, -maxStep, maxStep);
  g.y += step;
  g.vy = dt > 0 ? step / dt : 0;
  // Standing still (square to the puck) he gets set; sliding across he isn't
  if (!g.shotComing) g.set = clamp(g.set + (Math.abs(g.vy) > 0.6 ? -dt / 0.2 : dt / CONFIG.GOALIE_SET_TIME), 0, 1);

  // 3. Come out to cut the angle, or back in (never while a shot is on its way)
  if (!g.shotComing) {
    const outStep = CONFIG.GOALIE_OUT_SPEED * dt;
    g.out += clamp(goalieTargetOut(g) - g.out, -outStep, outStep);
  }
  // ...always on an arc around the middle of the net, so he is deeper at the posts
  g.x = goal.lineX + goal.opens * goalieDepth(g.out, g.y);
}

// On his arc: how far from the goal line he is when he stands at this y
function goalieDepth(out, y) {
  return Math.max(0.35, Math.sqrt(Math.max(0, out * out - (y - RINK.cy) * (y - RINK.cy))));
}

// How far out should he stand? Far for a puck in front of him at some
// distance (a bigger goalie to shoot at), deep when it is close (or he
// gets skated around), wide, or behind the net.
function goalieTargetOut(g) {
  const goal = GOALS[g.team];
  const puck = game.puck;
  const front = (puck.x - goal.lineX) * goal.opens;
  if (front <= 0.5) return CONFIG.GOALIE_OFFSET * 0.8;
  const d = Math.hypot(front, puck.y - RINK.cy);
  const straight = front / d;                      // 1 = right in front, 0 = along the goal line
  // Close: deep. From about 3 m: all the way out. (He used to back up
  // earlier, and that opened both corners for a shot from 2-4 m.)
  const far = clamp((d - CONFIG.GOALIE_DEEP_AT) / (CONFIG.GOALIE_FAR_AT - CONFIG.GOALIE_DEEP_AT), 0, 1);
  return lerp(CONFIG.GOALIE_OFFSET, CONFIG.GOALIE_OUT, far * clamp(straight * 1.6 - 0.4, 0, 1));
}

// A loose, slow puck lying in his crease: he falls on it after a moment.
// (Get there first and bang it in!)
function goalieCovers(g, dt) {
  const puck = game.puck;
  const near = !puck.carrier && !puck.heldBy && game.phase === 'live' && g.ignorePuckTimer <= 0 &&
    speedOf(puck) < CONFIG.GOALIE_FALL_SPEED && puck.z < 0.3 && distance(puck, g) < CONFIG.GOALIE_FALL_REACH;
  g.looseTime = near ? g.looseTime + dt : 0;
  if (g.looseTime < CONFIG.GOALIE_FALL_TIME) return false;
  g.looseTime = 0;
  holdPuck(g);
  NHL.events.emit('goalieCover', { goalie: g, team: g.team });
  return true;
}

// An opponent carries the puck right up to him: he lunges with his stick.
// One try every GOALIE_POKE_WAIT seconds; it can miss. Down in the
// butterfly (a fake!) or with a shielded puck he can't reach it.
function goaliePokes(g, dt) {
  g.pokeWait = Math.max(0, g.pokeWait - dt);
  const puck = game.puck;
  const carrier = puck.carrier;
  if (!carrier || carrier.team === g.team || g.down || g.pokeWait > 0 || g.ignorePuckTimer > 0) return;
  const goal = GOALS[g.team];
  if ((puck.x - goal.lineX) * goal.opens < 0.2 || distance(puck, g) > CONFIG.GOALIE_POKE_REACH) return;
  if (game.time - puck.pickupTime < 0.35 || isShielded(carrier, g)) return;   // a rebound: too quick for him
  g.pokeWait = CONFIG.GOALIE_POKE_WAIT;
  if (randomBetween(0, 1) >= CONFIG.GOALIE_POKE_CHANCE * game.stats[g.team].goalie) return;
  pokeAway(g);
}

function pokeAway(g) {
  const puck = game.puck;
  loosePuck();
  const away = Math.atan2(puck.y - g.y, puck.x - g.x);
  puck.vx = Math.cos(away) * 11.4;
  puck.vy = Math.sin(away) * 11.4;
  NHL.events.emit('goaliePoke', { goalie: g });
}

function holdPuck(g) {
  const puck = game.puck;
  puck.heldBy = g;
  g.heldFrom = puck.y;   // (the side of the faceoff, if play stops)
  puck.vx = 0;
  puck.vy = 0;
  puck.vz = 0;
  puck.z = 0;
  puck.shotTimer = 0;
  g.shotComing = false;
  g.keeps = null;
  g.holdTimer = CONFIG.GOALIE_HOLD_TIME;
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
    y = puck.y + puck.vy * (front / speedAtNet) + (g.shotComing ? g.misread : 0);
  } else if (front > 0.15) {
    // "Play the angle": stand on the line from the puck to the middle of
    // the net. (GOALIE_ANGLE says how well; see config.js.)
    const d = Math.hypot((puck.x - goal.lineX), puck.y - RINK.cy);
    y = RINK.cy + g.out * CONFIG.GOALIE_ANGLE * (puck.y - RINK.cy) / d;
  } else {
    // The puck is behind us: hug the post on the puck's side
    y = puck.y < RINK.cy ? RINK.cy - CONFIG.GOALIE_RANGE : RINK.cy + CONFIG.GOALIE_RANGE;
  }
  const range = Math.max(CONFIG.GOALIE_RANGE, g.out * 0.8);   // farther out he may stand wider
  return clamp(y, RINK.cy - range, RINK.cy + range);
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

// Can a stretched pad, glove or blocker get to this shot? reach = how wide
// his body is at the puck's height. One try per shot, and it can miss.
function goalieLimbReaches(g, reach) {
  if (!g.shotComing || g.limbTried || g.limb <= 0.02) return false;
  const puck = game.puck;
  if (Math.abs(puck.x - g.x) > 0.35 || puck.z > CONFIG.CROSSBAR_HEIGHT) return false;
  const stretch = distance(puck, g) - puck.radius - reach;   // how far he has to stretch
  if (stretch > g.limb) return false;
  g.limbTried = true;
  // Close to his body: nearly sure. At full stretch: about half.
  return randomBetween(0, 1) < 1 - CONFIG.GOALIE_LIMB_MISS * clamp(stretch / CONFIG.GOALIE_LIMB, 0, 1);
}

// The puck touched a goalie: a save!
//   speedIn = how fast it came in; offset = where it hit him (-1..1, past 1
//   for a stretched limb); limb = it was a stretched pad, glove or blocker.
// Many soft shots and pucks in the middle of his chest are covered. The
// rest is a rebound: off the pads it goes out to the side it hit, so a
// shot at the far pad gives a team-mate on that side a chance.
function goalieSave(g, speedIn, offset, limb) {
  const puck = game.puck;
  const goal = GOALS[g.team];
  if (puck.carrier) {
    // Someone tried to skate the puck past the goalie: he pokes it away
    pokeAway(g);
    return;
  }
  const height = puck.z;
  const hard = clamp((speedIn - CONFIG.GOALIE_COVER_SPEED) / (CONFIG.SHOT_MAX_SPEED - CONFIG.GOALIE_COVER_SPEED), 0, 1);
  // Will he hold on to it?
  const glove = height > 0.75 && randomBetween(0, 1) < CONFIG.GLOVE_CATCH * (limb ? 0.6 : 1);
  let hold = lerp(CONFIG.GOALIE_HOLD_SOFT, CONFIG.GOALIE_HOLD_HARD, hard);
  if (Math.abs(offset) < 0.35) hold += 0.2;   // right in the middle: into his chest
  if (limb) hold *= 0.3;                      // a stretched pad can't hold it
  const covered = randomBetween(0, 1) < hold || glove;
  if (covered) {
    holdPuck(g);
  } else {
    // The rebound: away from the net, toward the side it hit
    const speed = speedIn * CONFIG.GOALIE_BOUNCE * randomBetween(0.7, 1.15);
    const side = clamp(offset * 0.95 + randomBetween(-0.35, 0.35), -1.25, 1.25);
    puck.vx = goal.opens * Math.cos(side) * speed;
    puck.vy = Math.sin(side) * speed;
    // Off the pads it stays low; off the body or blocker it can pop up
    puck.vz = height < 0.45 ? randomBetween(0, 1.5) : randomBetween(-1, 2.5);
    puck.shotTimer = 0;
    g.shotComing = false;
    // The save cost him his balance: the next shot, right away, is harder
    g.set = Math.max(0, g.set - CONFIG.GOALIE_SAVE_SET);
    g.lookTimer += CONFIG.GOALIE_SAVE_LOOK;
  }
  NHL.events.emit('save', { goalie: g, team: g.team, speed: speedIn, covered: covered, glove: glove, limb: limb, screens: g.screens, height: height });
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
  // Someone standing on top of him doesn't get the puck for free in front of
  // an empty net: the goalie plays it past him. (Farther out: yours to steal.)
  for (const s of game.skaters) {
    if (s.team !== g.team && distance(s, g) < CONFIG.GOALIE_CLEAR_ROOM) {
      s.noPickupTimer = Math.max(s.noPickupTimer, CONFIG.GOALIE_CLEAR_TIME);
    }
  }
  g.ignorePuckTimer = 0.4;
  passPuck(g, best);
}
