// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/puck.js
// =====================================================================
//  What this file does:
//    The puck: carrying it, picking it up, shooting, passing, bouncing
//    off the boards and posts, and scoring.
//
//  Provides: makePuck, dropPuckAtCentre, updatePuck, movePuckSafely,
//            checkForGoal, goalScored, loosePuck, canPickUp, tryPickup,
//            givePuckTo, attackGoalOf, aimAssist, shoot, passPuck,
//            updateShooting
//  Needs:    CONFIG, RINK, GOALS, game, wall maths (rink.js), helpers,
//            NHL.events, stickPoint / statsOf / setControlled (skaters.js),
//            goalieSave (goalies.js), passSpeedFor (tactics.js)
// =====================================================================

'use strict';

function makePuck(x, y) {
  return {
    x: x, y: y,
    vx: 0, vy: 0,
    px: x, py: y,       // position one step ago (for smooth drawing)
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
  puck.carrier = null;
  puck.heldBy = null;
  puck.lastTouch = null;
  puck.lastTeam = -1;
}

function updatePuck(dt) {
  const puck = game.puck;
  const carrier = puck.carrier;

  // A goalie is holding it: it sits in front of the goalie's pads
  if (puck.heldBy) {
    const goal = GOALS[puck.heldBy.team];
    puck.x = puck.heldBy.x + goal.opens * (puck.heldBy.radius + 0.08);
    puck.y = puck.heldBy.y;
    puck.vx = 0;
    puck.vy = 0;
    return;
  }

  if (carrier) {
    // A carried puck is pulled to the stick blade. It still moves with
    // physics, so it can't pass through a net or the boards.
    const blade = stickPoint(carrier);
    puck.vx = (blade.x - puck.x) / dt;
    puck.vy = (blade.y - puck.y) / dt;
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
    puck.x += puck.vx * h;
    puck.y += puck.vy * h;

    const boardHit = keepInsideRink(puck, puck.radius, CONFIG.PUCK_BOARD_BOUNCE);
    if (boardHit > 0.5 && !puck.carrier) {
      NHL.events.emit('boardHit', { impact: boardHit, x: puck.x, y: puck.y });
    }
    for (let gi = 0; gi < GOALS.length; gi++) {
      const goal = GOALS[gi];
      for (const wall of goal.walls) collideWithSegment(puck, puck.radius, wall, CONFIG.PUCK_NET_BOUNCE);
      for (const post of goal.posts) {
        const postHit = collideWithCircle(puck, puck.radius, post.x, post.y, RINK.postRadius, CONFIG.PUCK_POST_BOUNCE);
        if (postHit > 0.5) NHL.events.emit('post', { impact: postHit, goalTeam: gi, x: post.x, y: post.y });
      }
    }
    puckHitsGoalies();
    if (!puck.carrier) puckHitsBodies();

    if (game.phase === 'live') checkForGoal(oldX, oldY);
    if (puck.heldBy) return;   // a goalie smothered it: stop moving
  }
}

// Goalies are solid. A shot that hits one is a save.
function puckHitsGoalies() {
  const puck = game.puck;
  for (const g of game.goalies) {
    if (g.ignorePuckTimer > 0) continue;
    const touching = distance(puck, g) < puck.radius + g.radius;
    if (!touching) continue;
    collideWithCircle(puck, puck.radius, g.x, g.y, g.radius, CONFIG.GOALIE_BOUNCE);
    goalieSave(g);
  }
}

// A hard shot that hits a skater from the other team is blocked by
// their skates and shins (it bounces off). Teammates let it through.
function puckHitsBodies() {
  const puck = game.puck;
  if (speedOf(puck) < CONFIG.CATCH_SPEED) return;   // slow pucks get caught instead
  const shooterTeam = puck.lastTouch ? puck.lastTouch.team : -1;
  for (const s of game.skaters) {
    if (s.team === shooterTeam) continue;
    collideWithCircle(puck, puck.radius, s.x, s.y, CONFIG.SHOT_BLOCK_RADIUS, 0.3);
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
        // The team that DEFENDS this goal is i, so the other team scores
        goalScored(1 - i);
        return;
      }
    }
  }
}

function goalScored(team) {
  game.score[team] += 1;
  game.lastGoalTeam = team;
  // The scorer is the last skater to touch it, if they play for the scoring team
  const toucher = game.puck.lastTouch;
  game.lastScorer = toucher && toucher.team === team ? toucher : null;
  game.phase = 'goal';
  game.phaseTimer = CONFIG.GOAL_CELEBRATION_TIME;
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
}

// Can this skater grab the loose puck right now?
function canPickUp(s) {
  const puck = game.puck;
  if (puck.heldBy) return false;
  if (s.noPickupTimer > 0) return false;
  const relSpeed = Math.hypot(puck.vx - s.vx, puck.vy - s.vy);
  if (relSpeed > CONFIG.CATCH_SPEED) return false;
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
  s.charge = 0;
  s.charging = false;
  if (s.team === 0) setControlled(s);   // you always control the Sharks skater with the puck
  NHL.events.emit('pickup', { skater: s, team: s.team });
}

// Which goal does this skater shoot at? Team 0 attacks GOALS[1].
function attackGoalOf(s) {
  return GOALS[1 - s.team];
}

// Gentle aim assist: if the shooter is roughly facing one of the two top
// corners of the goal, bend the shot part of the way toward that corner.
function aimAssist(s, angle) {
  const goal = attackGoalOf(s);
  const puck = game.puck;   // the shot starts from the puck, so aim from there
  if ((puck.x - goal.lineX) * goal.opens < 1.04) return angle;  // behind the goal line: no help
  const inset = CONFIG.AIM_CORNER_INSET;   // aim a little inside the posts
  let best = angle;
  let bestDiff = CONFIG.AIM_ASSIST_ANGLE;
  for (const cornerY of [goal.top + inset, goal.bottom - inset]) {
    const toCorner = Math.atan2(cornerY - puck.y, goal.lineX - puck.x);
    const diff = wrapAngle(toCorner - angle);
    if (Math.abs(diff) < Math.abs(bestDiff)) {
      bestDiff = diff;
      best = angle + diff * CONFIG.AIM_ASSIST_STRENGTH;
    }
  }
  return best;
}

// Fire the puck from the stick at an angle (radians).
// power goes from 0 (a tap) to 1 (full charge).
function shoot(s, power, angle) {
  const puck = game.puck;
  if (puck.carrier !== s) return;
  const speed = lerp(CONFIG.SHOT_MIN_SPEED, CONFIG.SHOT_MAX_SPEED, power) * statsOf(s).shotPower;
  loosePuck();
  s.facing = angle;
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  // Goalies need a moment to react to a new shot (see GOALIE_REACTION)
  for (const g of game.goalies) g.lookTimer = CONFIG.GOALIE_REACTION / game.teams[g.team].stats.goalie;
  NHL.events.emit('shot', { skater: s, team: s.team, power: power, speed: speed, x: puck.x, y: puck.y, angle: angle });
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
  if (puck.carrier) loosePuck();
  puck.heldBy = null;
  puck.lastTeam = from.team;
  puck.vx = Math.cos(angle) * speed;
  puck.vy = Math.sin(angle) * speed;
  const bySkater = game.skaters.indexOf(from) >= 0;
  if (bySkater) from.facing = angle;   // turn the passer's stick toward the pass
  game.passTarget = to;
  game.passLockUntil = game.time + CONFIG.PASS_LOCK_TIME;
  if (to.team === 0) setControlled(to);   // your control follows your pass
  NHL.events.emit('pass', { from: from, to: to, team: to.team, speed: speed, byGoalie: !bySkater });
  NHL.events.emit('puckHit', { by: from, power: 0.25 });
}

// Hold SPACE to charge, let go to shoot. Charging only happens while you
// carry the puck, and only from a fresh press (see input.js).
function updateShooting(s, dt, cmd) {
  const hasPuck = game.puck.carrier === s;
  if (hasPuck && cmd.shootHeld && game.phase === 'live') {
    s.charging = true;
    s.charge = Math.min(1, s.charge + dt / CONFIG.CHARGE_TIME);
  }
  if (cmd.shootReleased && s.charging) {
    if (hasPuck) shoot(s, s.charge, aimAssist(s, s.facing));
    s.charging = false;
    s.charge = 0;
  }
  if (!hasPuck) {
    s.charging = false;
    s.charge = 0;
  }
}
