// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/puck.js
// =====================================================================
//  What this file does:
//    The puck: carrying it, picking it up, shooting, passing, bouncing
//    off the boards and posts, and scoring.
//
//  Provides: makePuck, dropPuckAtCentre, updatePuck, movePuckSafely,
//            movePuckUpDown, landOnNetRoof, liftForHeight, distToGoalLine,
//            plannedHeight, shotHeightFor, puckTipsOffSticks, passLaneIsClear, saucerLift,
//            checkForGoal, goalScored, loosePuck, canPickUp, tryPickup,
//            givePuckTo, attackGoalOf, shoot, passPuck,
//            updateShooting
//
//  PUCK HEIGHT: puck.z is the height above the ice. Shots are lifted
//  (longer charge = higher), passes are lifted over a stick in the lane
//  (saucer), gravity brings the puck down and it bounces a little. A goal
//  needs the puck UNDER the 1.22 m crossbar; just above it rings off the
//  crossbar. Goalies are wide low and narrower up high (goalies.js).
//  Needs:    CONFIG, RINK, GOALS, game, wall maths (rink.js), helpers,
//            NHL.events, stickPoint / statsOf / setControlled (skaters.js),
//            goalieSave / goalieSeesShot (goalies.js), aimedShot
//            (shooting.js), passSpeedFor (tactics.js)
// =====================================================================

'use strict';

function makePuck(x, y) {
  return {
    x: x, y: y,
    vx: 0, vy: 0,
    z: 0, vz: 0,        // height above the ice (metres) and how fast it rises (+) or falls (-)
    px: x, py: y,       // position one step ago (for smooth drawing)
    pz: 0,
    shotTimer: 0,       // > 0 just after a shot: it can still be tipped (deflected) by a stick
    shooter: null,      // who took that shot
    passTeam: -1,       // the team whose PASS is on its way (-1 = none): harder to cut off (canPickUp)
    tipTried: [],       // skaters whose stick already had a go at tipping this shot
    radius: CONFIG.PUCK_RADIUS,
    carrier: null,      // the skater holding it, or null if it is loose
    heldBy: null,       // a goalie who has covered it, or null
    lastTouch: null,    // the last skater who had it
    lastTeam: -1,       // the team that touched it last (also counts passes by goalies and pokes)
    pickupTime: 0,      // when the current carrier got it
  };
}

function dropPuckAtCentre() {
  const puck = game.puck;
  puck.x = RINK.cx;
  puck.y = RINK.cy;
  puck.vx = 0;
  puck.vy = 0;
  puck.z = 0;
  puck.vz = 0;
  puck.carrier = null;
  puck.heldBy = null;
  puck.lastTouch = null;
  puck.lastTeam = -1;
  puck.shotTimer = 0;
  puck.shooter = null;
  puck.passTeam = -1;
}

function updatePuck(dt) {
  const puck = game.puck;
  const carrier = puck.carrier;
  puck.shotTimer = Math.max(0, puck.shotTimer - dt);

  // A goalie is holding it: it sits in front of the goalie's pads
  if (puck.heldBy) {
    const goal = GOALS[puck.heldBy.team];
    puck.x = puck.heldBy.x + goal.opens * (puck.heldBy.radius + 0.08);
    puck.y = puck.heldBy.y;
    puck.vx = 0;
    puck.vy = 0;
    puck.z = 0;
    puck.vz = 0;
    return;
  }

  if (carrier) {
    puck.z = 0;
    puck.vz = 0;
    // A carried puck is pulled to the stick blade. It still moves with
    // physics, so it can't pass through a net or the boards.
    const blade = stickPoint(carrier);
    puck.vx = (blade.x - puck.x) / dt;
    puck.vy = (blade.y - puck.y) / dt;
  } else if (puck.z > 0) {
    // Flying: no ice to rub on, only a little air
    puck.vx *= Math.max(0, 1 - 0.05 * dt);
    puck.vy *= Math.max(0, 1 - 0.05 * dt);
  } else {
    // A loose puck slowly loses speed (much faster if it's caught in a net)
    const friction = isInsideANet(puck) ? CONFIG.NET_FRICTION : CONFIG.PUCK_FRICTION;
    puck.vx *= Math.max(0, 1 - friction * dt);
    puck.vy *= Math.max(0, 1 - friction * dt);
    if (speedOf(puck) < 0.2) {
      puck.vx = 0;
      puck.vy = 0;
    }
  }

  movePuckSafely(dt);

  // (Check puck.carrier again: a goalie may have poked it loose while moving.)
  if (puck.carrier) {
    // If the puck got stuck (against a net, say), the carrier loses it
    if (distance(puck, stickPoint(puck.carrier)) > CONFIG.LOSE_PUCK_DISTANCE) {
      loosePuck();
    } else {
      puck.vx = puck.carrier.vx;   // so it keeps the carrier's speed when let go
      puck.vy = puck.carrier.vy;
    }
  } else if (!puck.heldBy) {
    tryPickup();
  }
}

// A hard shot moves over a metre per step, which could jump right
// through a thin net. So we move the puck in tiny steps (at most
// CONFIG.PUCK_MAX_STEP each) and check for walls after every one.
function movePuckSafely(dt) {
  const puck = game.puck;
  const steps = Math.max(1, Math.ceil(speedOf(puck) * dt / CONFIG.PUCK_MAX_STEP));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const oldX = puck.x;
    const oldY = puck.y;
    const oldZ = puck.z;
    puck.x += puck.vx * h;
    puck.y += puck.vy * h;
    if (!puck.carrier) movePuckUpDown(h);

    const boardHit = keepInsideRink(puck, puck.radius, CONFIG.PUCK_BOARD_BOUNCE);
    if (boardHit > 0.5 && !puck.carrier) {
      NHL.events.emit('boardHit', { impact: boardHit, x: puck.x, y: puck.y });
    }
    // The net's sides, back and posts only stop a puck lower than the
    // crossbar; a higher puck flies over them (and can land on the roof).
    const belowBar = puck.z < CONFIG.CROSSBAR_HEIGHT && oldZ < CONFIG.CROSSBAR_HEIGHT;
    for (let gi = 0; gi < GOALS.length; gi++) {
      const goal = GOALS[gi];
      if (!belowBar) continue;
      for (const wall of goal.walls) collideWithSegment(puck, puck.radius, wall, CONFIG.PUCK_NET_BOUNCE);
      for (const post of goal.posts) {
        const postHit = collideWithCircle(puck, puck.radius, post.x, post.y, RINK.postRadius, CONFIG.PUCK_POST_BOUNCE);
        if (postHit > 0.5) NHL.events.emit('post', { impact: postHit, goalTeam: gi, x: post.x, y: post.y, crossbar: false });
      }
    }
    if (!belowBar) landOnNetRoof(oldZ);
    puckHitsGoalies();
    if (!puck.carrier) {
      puckHitsBodies();
      puckTipsOffSticks();
    }

    if (game.phase === 'live') checkForGoal(oldX, oldY);
    if (puck.heldBy) return;   // a goalie smothered it: stop moving
  }
}

// Gravity, and bouncing on the ice. h = seconds of this small move.
function movePuckUpDown(h) {
  const puck = game.puck;
  if (puck.z <= 0 && puck.vz <= 0) {
    puck.z = 0;
    puck.vz = 0;
    return;
  }
  puck.vz -= CONFIG.GRAVITY * h;
  puck.z += puck.vz * h;
  if (puck.z <= 0) {
    // Landed. A hard fall bounces a little; a soft one just settles.
    puck.z = 0;
    const fall = -puck.vz;
    puck.vz = fall > 1.2 ? fall * CONFIG.PUCK_ICE_BOUNCE : 0;
    puck.vx *= CONFIG.PUCK_LAND_KEEP;
    puck.vy *= CONFIG.PUCK_LAND_KEEP;
  }
}

// A puck dropping onto the top of a net stays on the roof (it can't fall
// in from above) and slides off the back.
function landOnNetRoof(oldZ) {
  const puck = game.puck;
  if (puck.z >= CONFIG.CROSSBAR_HEIGHT || oldZ < CONFIG.CROSSBAR_HEIGHT || !isInsideANet(puck)) return;
  puck.z = CONFIG.CROSSBAR_HEIGHT;
  puck.vz = Math.max(0, -puck.vz * 0.2);
  // Slide toward the back so it falls off behind the net
  const goal = puck.x < 0 ? GOALS[0] : GOALS[1];
  if (-puck.vx * goal.opens < 2) puck.vx = -goal.opens * 2.5;
}

// Height helpers -------------------------------------------------------
// The upward speed that makes a puck fired at "speed" (along the ice)
// arrive "height" metres up after travelling "dist" metres.
function liftForHeight(dist, speed, height) {
  if (height <= 0.02 || speed <= 0) return 0;
  const t = Math.max(0.05, dist / speed);
  return clamp((height + 0.5 * CONFIG.GRAVITY * t * t) / t, 0, 9);
}

// How far a puck fired from where it is now, at "angle", travels before
// it reaches the line of the goal skater s attacks (12 m if it isn't
// going toward that goal at all).
function distToGoalLine(s, angle) {
  const goal = attackGoalOf(s);
  const puck = game.puck;
  const dx = goal.lineX - puck.x;
  const along = Math.cos(angle) * Math.sign(dx);
  if (along < 0.15) return 12;
  return clamp(Math.abs(dx) / along, 1, 45);
}

// How high a shot of this power (0..1) aims to be at the net. A short tap
// stays on the ice; a longer charge goes higher (and harder). Not every
// shot goes exactly where it should: weaker shooters miss by more.
// (over = the goalie is down on the ice: lift it over him, see shooting.js)
function plannedHeight(power, over) {
  if (over) return CONFIG.SHOT_HIGH;
  if (power < CONFIG.SHOT_LIFT_FROM) return 0;
  return lerp(CONFIG.SHOT_LOW, CONFIG.SHOT_HIGH, (power - CONFIG.SHOT_LIFT_FROM) / (1 - CONFIG.SHOT_LIFT_FROM));
}
function shotHeightFor(s, power, over) {
  if (power < CONFIG.SHOT_LIFT_FROM && !over) return 0;
  const t = (power - CONFIG.SHOT_LIFT_FROM) / (1 - CONFIG.SHOT_LIFT_FROM);
  const wobble = CONFIG.SHOT_HEIGHT_ERROR * (0.6 + t) * (1.4 - statsOf(s).accuracy);
  return Math.max(0, plannedHeight(power, over) + randomBetween(-1, 1) * wobble);
}

// Deflections: a shot that passes right by another player's stick blade
// can be tipped. A teammate of the shooter steers it toward the net
// (it is HIS goal if it goes in); a defender knocks it off line.
// Each stick gets one try per shot.
function puckTipsOffSticks() {
  const puck = game.puck;
  if (puck.shotTimer <= 0 || puck.z > 0.9 || game.phase !== 'live') return;
  for (const s of game.skaters) {
    if (s === puck.shooter || puck.tipTried.indexOf(s) >= 0) continue;
    if ((s.downTimer || 0) > 0) continue;   // knocked down (body check): no stick on the ice
    const blade = stickPoint(s);
    if (Math.hypot(puck.x - blade.x, puck.y - blade.y) > CONFIG.DEFLECT_REACH) continue;
    puck.tipTried.push(s);
    const teammate = puck.shooter && s.team === puck.shooter.team;
    const chance = teammate ? CONFIG.DEFLECT_TEAMMATE : CONFIG.DEFLECT_OPPONENT;
    if (randomBetween(0, 1) >= chance) continue;
    const speed = speedOf(puck);
    let angle = Math.atan2(puck.vy, puck.vx);
    let newSpeed;
    if (teammate) {
      // Redirect it toward a random spot in the goal
      const goal = attackGoalOf(s);
      const toNet = Math.atan2(RINK.cy + randomBetween(-0.85, 0.85) - puck.y, goal.lineX - puck.x);
      angle = angle + wrapAngle(toNet - angle) * 0.75 + randomBetween(-0.12, 0.12);
      newSpeed = speed * 0.8;
      puck.vz = randomBetween(-0.5, 2.8);
    } else {
      angle += randomBetween(-0.9, 0.9);
      newSpeed = speed * 0.6;
      puck.vz = randomBetween(0, 3.5);
    }
    puck.vx = Math.cos(angle) * newSpeed;
    puck.vy = Math.sin(angle) * newSpeed;
    puck.lastTouch = s;
    puck.lastTeam = s.team;
    puck.shotTimer = 0;   // one tip per shot
    // Both goalies have to read the new direction
    for (const g of game.goalies) goalieSeesShot(g, s, true);
    NHL.events.emit('deflection', { skater: s, team: s.team, teammate: teammate, x: puck.x, y: puck.y, z: puck.z });
    NHL.events.emit('puckHit', { by: s, power: 0.2 });
    return;
  }
}

// Goalies are solid. A shot that hits one is a save.
function puckHitsGoalies() {
  const puck = game.puck;
  for (const g of game.goalies) {
    if (g.ignorePuckTimer > 0) continue;
    // How wide the goalie is at the puck's height (goalies.js): wide pads
    // low, narrower at the shoulders, nothing above his head
    const reach = goalieReachAt(g, puck.z);
    if (reach <= 0) continue;
    const speedIn = speedOf(puck);
    if (distance(puck, g) < puck.radius + reach) {
      const offset = (puck.y - g.y) / reach;   // -1..1: how far from his middle it hit
      collideWithCircle(puck, puck.radius, g.x, g.y, reach, CONFIG.GOALIE_BOUNCE);
      goalieSave(g, speedIn, offset, false);
    } else if (!puck.carrier && goalieLimbReaches(g, reach)) {
      goalieSave(g, speedIn, Math.sign(puck.y - g.y) * 1.2, true);   // a stretched pad, glove or blocker
    }
  }
}

// A hard shot that hits a skater from the other team is blocked by
// their skates and shins (it bounces off). Teammates let it through.
function puckHitsBodies() {
  const puck = game.puck;
  const speed = speedOf(puck);
  // Slow loose pucks get picked up instead. A SHOT is never picked out of
  // the air by an opponent: he can only get his body (or his stick) in its way.
  if (puck.shotTimer > 0 ? speed < CONFIG.SHOT_STOP_SPEED : speed < CONFIG.CATCH_SPEED) return;
  if (puck.z > CONFIG.BODY_HEIGHT) return;            // over everyone's head
  const shooterTeam = puck.lastTouch ? puck.lastTouch.team : -1;
  for (const s of game.skaters) {
    if (s.team === shooterTeam) continue;
    // Down on one knee he covers much more, but only low
    const low = s.blocking && puck.z < 0.9;
    const hit = collideWithCircle(puck, puck.radius, s.x, s.y, low ? MOVES.BLOCK_RADIUS : CONFIG.SHOT_BLOCK_RADIUS, 0.3);
    if (hit > 2 && puck.shotTimer > 0) {
      puck.shotTimer = 0;
      puck.lastTeam = s.team;
      NHL.events.emit('shotBlock', { skater: s, team: s.team, shooter: puck.shooter, kneeling: s.blocking });
      return;
    }
  }
}

// A goal counts only if the puck's centre crosses the goal line from
// the front, between the posts. (The net's sides and back block every
// other way in.)
function checkForGoal(oldX, oldY) {
  const puck = game.puck;
  for (let i = 0; i < GOALS.length; i++) {
    const goal = GOALS[i];
    const wasInFront = (oldX - goal.lineX) * goal.opens > 0;
    const isBehind = (puck.x - goal.lineX) * goal.opens <= 0;
    if (wasInFront && isBehind) {
      // Find the y where it crossed the line
      const t = (goal.lineX - oldX) / (puck.x - oldX);
      const crossY = oldY + (puck.y - oldY) * t;
      if (crossY > goal.top && crossY < goal.bottom) {
        if (puck.z < CONFIG.CROSSBAR_HEIGHT) {
          // Under the crossbar: GOAL! The team that DEFENDS this goal is
          // i, so the other team scores.
          goalScored(1 - i);
          return;
        }
        if (puck.z < CONFIG.CROSSBAR_HEIGHT + CONFIG.CROSSBAR_THICK) {
          // Off the crossbar: "ding!" and it drops back out in front
          const impact = Math.abs(puck.vx);
          puck.x = oldX;
          puck.vx = -puck.vx * 0.45;
          puck.vy *= 0.7;
          puck.vz = -Math.abs(puck.vz) * 0.3 - 1;
          NHL.events.emit('post', { impact: impact, goalTeam: i, x: goal.lineX, y: crossY, crossbar: true });
        }
        // (higher: it flies over the net)
      }
    }
  }
}

function goalScored(team) {
  game.puck.shotTimer = 0;
  game.score[team] += 1;
  game.lastGoalTeam = team;
  // The scorer is the last skater to touch it, if they play for the scoring team
  const toucher = game.puck.lastTouch;
  game.lastScorer = toucher && toucher.team === team ? toucher : null;
  game.phase = 'goal';
  game.phaseTimer = CONFIG.GOAL_CELEBRATION_TIME;
  penaltyGoal(team);   // a power play goal ends the penalty (penalties.js)
  if (game.puck.carrier) loosePuck();
  game.puck.heldBy = null;   // even if the goalie grabbed it behind the line, it's in
  NHL.events.emit('goal', { team: team, scorer: game.lastScorer, score: game.score.slice(), overtime: game.overtime });
}

// The carrier drops the puck (it keeps moving with its current speed).
function loosePuck() {
  const puck = game.puck;
  if (!puck.carrier) return;
  puck.carrier.noPickupTimer = CONFIG.NO_PICKUP_TIME;
  puck.carrier.charging = false;
  puck.carrier.charge = 0;
  puck.carrier = null;
  puck.passTeam = -1;
}

// Can this skater grab the loose puck right now?
function canPickUp(s) {
  const puck = game.puck;
  if (puck.heldBy) return false;
  if (s.noPickupTimer > 0) return false;
  if (puck.z > CONFIG.STICK_HEIGHT) return false;   // flying over the sticks
  // A teammate doesn't stop his own team's hard shot: he tries to tip it
  if (puck.shotTimer > 0 && puck.shooter && s.team === puck.shooter.team && speedOf(puck) > 12) return false;
  // An opponent can't catch a shot either: he blocks it with his body (puckHitsBodies) or tips it
  if (puck.shotTimer > 0 && speedOf(puck) >= CONFIG.SHOT_STOP_SPEED) return false;
  if ((s.downTimer || 0) > 0) return false;         // knocked down (body check)
  const relSpeed = Math.hypot(puck.vx - s.vx, puck.vy - s.vy);
  if (relSpeed > CONFIG.CATCH_SPEED) return false;
  // Cutting off a pass at full speed: it has to run into his stick blade
  // or his skates, not just pass near him.
  if (puck.passTeam === 1 - s.team && speedOf(puck) > CONFIG.PASS_CUT_SPEED) {
    return distance(puck, stickPoint(s)) < CONFIG.PASS_CUT_REACH || distance(puck, s) < CONFIG.PASS_CUT_BODY;
  }
  const nearBlade = distance(puck, stickPoint(s)) < CONFIG.PICKUP_RADIUS;
  const touchingBody = distance(puck, s) < s.radius + puck.radius + 0.15;
  return nearBlade || touchingBody;
}

// The closest skater who can grab the puck gets it.
function tryPickup() {
  if (game.phase !== 'live') return;
  const puck = game.puck;
  let best = null;
  let bestDist = Infinity;
  for (const s of game.skaters) {
    if (!canPickUp(s)) continue;
    const d = distance(puck, s);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  if (best) givePuckTo(best);
}

function givePuckTo(s) {
  const puck = game.puck;
  puck.carrier = s;
  puck.lastTouch = s;
  puck.lastTeam = s.team;
  puck.pickupTime = game.time;
  puck.passTeam = -1;
  s.charge = 0;
  s.charging = false;
  if (s.team === 0) setControlled(s);   // you always control the Sharks skater with the puck
  NHL.events.emit('pickup', { skater: s, team: s.team });
}

// Which goal does this skater shoot at? Team 0 attacks GOALS[1].
function attackGoalOf(s) {
  return GOALS[1 - s.team];
}

// Fire the puck from the stick at an angle (radians).
// power goes from 0 (a tap) to 1 (full charge).
// height (optional): how high it should be when it reaches the goal line
// (metres). Left out: the longer the charge, the higher (shotHeightFor).
// (Aiming, and how far a shot can miss, is in shooting.js.)
function shoot(s, power, angle, height, oneTimer) {
  const puck = game.puck;
  if (puck.carrier !== s) return;
  const speed = lerp(CONFIG.SHOT_MIN_SPEED, CONFIG.SHOT_MAX_SPEED, power) * statsOf(s).shotPower * shotTiredFactor(s);
  if (height === undefined) height = shotHeightFor(s, power);
  loosePuck();
  s.facing = angle;
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  puck.z = 0;
  puck.vz = liftForHeight(distToGoalLine(s, angle), speed, height);
  puck.shotTimer = 0.8;
  puck.shooter = s;
  puck.passTeam = -1;
  puck.tipTried.length = 0;
  // Goalies need a moment to react to a new shot (goalies.js)
  for (const g of game.goalies) goalieSeesShot(g, s, oneTimer);
  NHL.events.emit('shot', { skater: s, team: s.team, power: power, speed: speed, x: puck.x, y: puck.y, angle: angle, lift: puck.vz, height: height, oneTimer: !!oneTimer });
  NHL.events.emit('puckHit', { by: s, power: 0.3 + power * 0.7 });
}

// Pass the puck to a teammate, aiming a little ahead of where they are
// skating. "from" can be a skater or a goalie clearing the puck.
function passPuck(from, to) {
  const puck = game.puck;
  const d = distance(puck, to);
  const speed = passSpeedFor(d);   // longer passes go faster (tactics.js)
  const lead = (d / speed) * CONFIG.PASS_LEAD;
  const aimX = to.x + to.vx * lead;
  const aimY = to.y + to.vy * lead;
  const angle = Math.atan2(aimY - puck.y, aimX - puck.x);
  const open = passValue(from.team, to).open;   // (only for the messages)
  if (puck.carrier) loosePuck();
  puck.heldBy = null;
  puck.lastTeam = from.team;
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  puck.z = 0;
  puck.shotTimer = 0;
  puck.passTeam = from.team;
  // SAUCER PASS: an opponent's stick in the passing lane? Flip the puck
  // just over it, so it lands flat again before the receiver.
  const saucer = d > 4 && !passLaneIsClear(from, { x: aimX, y: aimY });
  puck.vz = saucer ? saucerLift(d, speed) : 0;
  const bySkater = game.skaters.indexOf(from) >= 0;
  if (bySkater) from.facing = angle;   // turn the passer's stick toward the pass
  game.passTarget = to;
  game.passLockUntil = game.time + CONFIG.PASS_LOCK_TIME;
  if (to.team === 0) setControlled(to);   // your control follows your pass
  NHL.events.emit('pass', { from: from, to: to, team: to.team, speed: speed, byGoalie: !bySkater, saucer: saucer, open: open });
  NHL.events.emit('puckHit', { by: from, power: 0.25 });
}

// Is there an opponent's stick near the line from the puck to a spot?
function passLaneIsClear(from, spot) {
  const puck = game.puck;
  for (const o of game.skaters) {
    if (o.team === from.team) continue;
    const blade = stickPoint(o);
    if (distanceToSegment(blade, puck, spot) < 1.0 || distanceToSegment(o, puck, spot) < 1.0) return false;
  }
  return true;
}

// The upward speed for a saucer pass of d metres: it lands about two
// thirds of the way, flying between SAUCER_MIN_PEAK and SAUCER_MAX_PEAK high.
function saucerLift(d, speed) {
  const t = (0.65 * d) / speed;
  const g = CONFIG.GRAVITY;
  const lo = Math.sqrt(2 * g * CONFIG.SAUCER_MIN_PEAK);
  const hi = Math.sqrt(2 * g * CONFIG.SAUCER_MAX_PEAK);
  return clamp(g * t / 2, lo, hi);
}

// Hold SPACE to charge, let go to shoot. Charging only happens while you
// carry the puck, and only from a fresh press (see input.js).
function updateShooting(s, dt, cmd) {
  const hasPuck = game.puck.carrier === s;
  s.aimPush = cmd.moveY;   // up / down picks the corner (shooting.js)
  if (cmd.shootHeld && justInTime(s)) s.windup = dt;   // (a tiny bit late still counts)
  // Wound up before the pass came: ONE-TIMER, shoot it right away
  if (hasPuck && s.windup > 0) {
    if (cmd.shootHeld && game.phase === 'live' && wantsOneTimer(s)) {
      // The puck was quicker than his wind-up: he finishes it first
      if (s.windup < MOVES.ONE_TIMER_READY) { s.windup += dt; return; }
      const windup = s.windup;
      s.windup = 0;
      game.shootUsed = true;   // this press is used up: let go before the next shot
      aimedShot(s, clamp(0.45 + windup * 0.5, 0, 0.95), cmd.moveY, true);
      return;
    }
    s.windup = 0;
  }
  if (hasPuck && cmd.shootHeld && !game.shootUsed && game.phase === 'live') {
    if (!s.charging) s.heldTime = 0;
    s.charging = true;
    s.charge = Math.min(1, s.charge + dt / CONFIG.CHARGE_TIME);
    if (s.charge >= 1) s.heldTime += dt;   // holding a full charge too long: the aim starts to shake
  }
  if (cmd.shootReleased && s.charging) {
    if (hasPuck) aimedShot(s, s.charge, cmd.moveY);
    s.charging = false;
    s.charge = 0;
  }
  // The puck is gone, or SPACE went up without us seeing it (you paused, or
  // the window lost focus): no wind-up. (It used to hang there.)
  if (!hasPuck || (!cmd.shootHeld && !game.autoPlay)) {
    s.charging = false;
    s.charge = 0;
  }
}
