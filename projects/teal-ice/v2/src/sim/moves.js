// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/moves.js
// =====================================================================
//  What this file does:
//    The small moves that make a duel between two players interesting:
//
//      Q  without the puck   POKE CHECK: reach out and knock the puck off
//                            his stick. Miss, and you are slow for a moment.
//      Q  with the puck      SHIELD it (hold): your body goes between the
//                            puck and the nearest opponent. Slower, though.
//      Q  winding up a shot  FAKE: keep the puck. The goalie (and a
//                            defender in front of you) may fall for it.
//      E  without the puck   SWITCH to the team-mate who defends best.
//      SPACE without the puck, held:
//           rivals have it   BLOCK: down on one knee in the shooting lane
//           we have it       ONE-TIMER: shoot the pass the moment it arrives
//                            (a rebound off the goalie too)
//
//    They answer each other: a poke beats someone who winds up a shot, a
//    shield beats a poke, a body check (R) beats a shield, and quick
//    skating or a pass beats a body check.
//    The computer players use the same moves (ai.js), more on HARD.
//
//  Provides: MOVES, updateMoves, tryPoke, pokeChance, isShielded,
//            updateShield, tryFakeShot, switchDefender, defendCost,
//            wantsOneTimer, justInTime, meetPass, resetMoves
//  Needs:    CONFIG, game, helpers, NHL.events, puck.js, skaters.js,
//            shooting.js, tactics.js
// =====================================================================

'use strict';

const MOVES = {
  // Poke check
  POKE_REACH: 2.1,        // from the middle of the skater to the puck (metres)
  POKE_ANGLE: 1.15,       // the puck must be within this angle of where you face (about 65 degrees)
  POKE_CHANCE: 0.55,      // against someone just carrying it (a bit more for aggressive teams)
  POKE_CHARGING: 0.9,     // against someone winding up a shot
  POKE_SHIELDED: 0.1,     // his body is in the way
  POKE_GRACE: 0.2,        // he just got the puck: safe this long
  POKE_COOLDOWN: 0.9,     // wait before the next poke...
  POKE_MISS: 0.35,        // ...and a miss makes you slow to push and turn this long
  POKE_TIME: 0.22,        // how long the stick stays stretched out (for the picture)
  POKE_AI: 0.15,          // the computer's chance per decision when it is close (x aggression, squared)
  // Shield
  SHIELD_TURN: 1.25,      // how far around his body he carries the puck (radians)
  SHIELD_SPEED: 0.74,     // top speed while shielding
  SHIELD_RATE: 7,         // how fast the puck moves across (per second)
  SHIELD_AI: 0.9,         // the computer shields this often when pressed (x aggression)
  SHIELD_LOOK: 5,         // away from the nearest opponent closer than this (metres)
  // Block
  BLOCK_RADIUS: 0.68,     // down on one knee he covers this much (standing: SHOT_BLOCK_RADIUS)
  BLOCK_SPEED: 0.4,       // and is this slow
  // Fake shot
  FAKE_MIN: 0.2,          // the wind-up must have been this long
  FAKE_GOALIE: 0.65,      // chance the goalie bites
  FAKE_DEFENDER: 0.6,     // chance a defender in front (within 3.2 m) bites
  // One-timer
  ONE_TIMER_READY: 0.12,  // the wind-up takes at least this long (the puck may arrive before it is done)
  ONE_TIMER_LATE: 0.12,   // SPACE pressed this soon after the pass arrived still counts (nobody can REACT that fast: he meant it)
  ONE_TIMER_AI: 0.7,      // the computer's chance to take one (x aggression)
  ONE_TIMER_RANGE: 20,    // farther out he just takes the pass
  // Switching by hand
  SWITCH_LOCK: 1.3,       // the automatic switch leaves you alone this long
};

// Put every move timer back to zero (new match, faceoff, line change)
function resetMoves(s) {
  s.pokeTimer = 0;
  s.pokeCooldown = 0;
  s.shield = 0;
  s.shieldWant = false;
  s.blocking = false;
  s.windup = 0;
  s.aiBlock = 0;
}

// Your keys -> moves. Called every step for the skater you control.
function playerMoves(me, dt, cmd) {
  const puck = game.puck;
  const mine = puck.carrier === me;
  const live = game.phase === 'live';
  me.shieldWant = mine && !!cmd.protect && !me.charging;
  // E without the puck: a better placed team-mate (not while a pass is on its way to you)
  if (cmd.switchTo && live && !mine && game.time >= game.passLockUntil) {
    if (switchDefender()) return;
  }
  if (cmd.poke && live) {
    if (mine && me.charging) tryFakeShot(me);
    else if (!mine) tryPoke(me);
  }
  // SPACE without the puck
  const theirs = puck.carrier ? puck.carrier.team !== me.team : puck.lastTeam === 1 - me.team;
  if (!cmd.shootHeld) game.shootUsed = false;
  else if (mine && me.blocking) game.shootUsed = true;   // you blocked it and got it: don't start a shot by accident
  const holding = live && !mine && cmd.shootHeld && !game.shootUsed;
  me.blocking = holding && theirs;
  if (holding && !theirs) me.windup += dt;
  else if (!mine) me.windup = 0;
}

// You hold SPACE and a pass to you is on its way: he goes to meet it by
// himself, so UP / DOWN only picks the corner. (With those keys you used to
// skate him out of the way of the pass.)
function meetPass(me) {
  const puck = game.puck;
  if (me.windup <= 0 || puck.carrier || game.passTarget !== me || game.time >= game.passLockUntil) return;
  const speed = speedOf(puck);
  if (speed < 1) return;
  // The spot on the way of the puck that is nearest to him
  const ahead = Math.max(0, ((me.x - puck.x) * puck.vx + (me.y - puck.y) * puck.vy) / speed);
  aiSteer(me, puck.x + puck.vx / speed * ahead, puck.y + puck.vy / speed * ahead, true);
}

// Timers for every skater, once per step (from updateSkaterPhysics)
function updateMoves(s, dt) {
  s.pokeTimer = Math.max(0, s.pokeTimer - dt);
  s.pokeCooldown = Math.max(0, s.pokeCooldown - dt);
  s.aiBlock = Math.max(0, s.aiBlock - dt);
  if (s !== game.controlled || game.autoPlay) {
    s.windup = 0;
    s.blocking = s.aiBlock > 0;
  }
  if (s.downTimer > 0 || game.puck.carrier === s) s.blocking = false;
  updateShield(s, dt);
}

// ---------------------------------------------------------------------
//  SHIELD: the puck goes to the side away from the nearest opponent
// ---------------------------------------------------------------------
// s.shield: -1..1 = how far around to his right / left (see stickPoint)
function updateShield(s, dt) {
  let want = 0;
  if (s.shieldWant && game.puck.carrier === s && s.downTimer <= 0) {
    const o = nearestOpponent(s);
    if (o && distance(o, s) < MOVES.SHIELD_LOOK) {
      const side = wrapAngle(Math.atan2(o.y - s.y, o.x - s.x) - s.facing);
      want = side > 0 ? -1 : 1;
      // Right in front or right behind: keep the side he already has
      if (s.shield !== 0 && (Math.abs(side) < 0.35 || Math.abs(side) > 2.8)) want = Math.sign(s.shield);
    } else {
      want = 0.4;   // nobody near: just a little to the side
    }
  } else if (game.puck.carrier !== s) {
    s.shieldWant = false;
  }
  const step = MOVES.SHIELD_RATE * dt;
  s.shield += clamp(want - s.shield, -step, step);
}

// Is the carrier's body between this opponent and the puck?
function isShielded(carrier, from) {
  return distanceToSegment(carrier, from, game.puck) < 0.42;
}

// ---------------------------------------------------------------------
//  POKE CHECK
// ---------------------------------------------------------------------
function pokeChance(s, carrier) {
  if (isShielded(carrier, s)) return MOVES.POKE_SHIELDED;
  if (carrier.charging) return MOVES.POKE_CHARGING;
  return MOVES.POKE_CHANCE * lerp(0.8, 1.15, statsOf(s).aggression);
}

// Returns true when the stick got the puck.
function tryPoke(s) {
  if (s.pokeCooldown > 0 || s.downTimer > 0 || game.phase !== 'live') return false;
  const puck = game.puck;
  s.pokeTimer = MOVES.POKE_TIME;
  s.pokeCooldown = MOVES.POKE_COOLDOWN;
  const toPuck = Math.atan2(puck.y - s.y, puck.x - s.x);
  const inReach = !puck.heldBy && puck.z < CONFIG.STICK_HEIGHT && distance(s, puck) < MOVES.POKE_REACH &&
    Math.abs(wrapAngle(toPuck - s.facing)) < MOVES.POKE_ANGLE;
  const carrier = puck.carrier;
  let why = 'reach';
  if (inReach && carrier && carrier.team !== s.team) {
    if (game.time - puck.pickupTime < MOVES.POKE_GRACE) why = 'early';
    else if (randomBetween(0, 1) < pokeChance(s, carrier)) {
      knockLoose(s, carrier, true);
      return true;
    } else why = isShielded(carrier, s) ? 'shield' : 'stick';
  } else if (inReach && !carrier) {
    // A loose puck (or a pass going by): knock it ahead of you
    puck.vx = puck.vx * 0.2 + Math.cos(s.facing) * 7;
    puck.vy = puck.vy * 0.2 + Math.sin(s.facing) * 7;
    puck.shotTimer = 0;
    puck.lastTouch = s;
    puck.lastTeam = s.team;
    NHL.events.emit('puckHit', { by: s, power: 0.15 });
    return true;
  }
  s.offBalance = Math.max(s.offBalance, MOVES.POKE_MISS);
  NHL.events.emit('pokeMiss', { skater: s, why: why });
  return false;
}

// The puck pops loose, roughly toward the stealer
// (poke = a poke check with the stick; otherwise it came loose in the contact)
function knockLoose(stealer, carrier, poke) {
  const puck = game.puck;
  const wasCharging = carrier.charging;
  loosePuck();
  puck.lastTeam = stealer.team;   // the poke touched it
  carrier.noPickupTimer = 0.5;
  const angle = Math.atan2(stealer.y - puck.y, stealer.x - puck.x) + randomBetween(-0.7, 0.7);
  puck.vx = carrier.vx * 0.5 + Math.cos(angle) * 8.3;
  puck.vy = carrier.vy * 0.5 + Math.sin(angle) * 8.3;
  NHL.events.emit('steal', { stealer: stealer, from: carrier, poke: !!poke, charging: wasCharging });
  NHL.events.emit('puckHit', { by: stealer, power: 0.15 });
}

// ---------------------------------------------------------------------
//  FAKE SHOT
// ---------------------------------------------------------------------
function tryFakeShot(s) {
  if (!s.charging || s.charge < MOVES.FAKE_MIN) return false;
  s.charging = false;
  s.charge = 0;
  s.heldTime = 0;
  const g = game.goalies[1 - s.team];
  const near = distance(s, g) < 14 && canAimAtNet(s);
  const goalieBit = near && randomBetween(0, 1) < MOVES.FAKE_GOALIE;
  if (goalieBit) {
    // He drops into the butterfly and leans to the side you aimed at
    g.down = 1;
    g.downTimer = 0.75;
    g.set = 0;
    g.targetY = clamp(g.y + Math.sign(aimSpot(s, s.aimPush) - g.y) * 0.45, -1.1, 1.1);
    g.lookTimer = 0.32;
  }
  let defender = null;
  for (const o of game.skaters) {
    if (o.team === s.team || distance(o, s) > 3.2 || o === game.controlled) continue;
    if (Math.abs(wrapAngle(Math.atan2(o.y - s.y, o.x - s.x) - s.facing)) > 1.2) continue;
    if (randomBetween(0, 1) >= MOVES.FAKE_DEFENDER) continue;
    o.offBalance = Math.max(o.offBalance, 0.5);
    o.aiBlock = 0.45;   // he goes down to block a shot that never comes
    defender = o;
  }
  NHL.events.emit('fakeShot', { skater: s, team: s.team, goalieBit: goalieBit, defender: defender });
  return true;
}

// ---------------------------------------------------------------------
//  SWITCHING BY HAND
// ---------------------------------------------------------------------
// A rival pass is on its way: the man who will get it (or null)
function rivalReceiver() {
  const to = game.passTarget;
  return !game.puck.carrier && to && to.team === 1 && game.time < game.passLockUntil ? to : null;
}
// The spot to stop him: just in front of the puck carrier, on our net's side
function defendSpot(s) {
  const target = game.puck.carrier || rivalReceiver() || game.puck;
  const goal = GOALS[s.team];
  const ax = target.x + target.vx * 0.3;
  const ay = target.y + target.vy * 0.3;
  const toNet = Math.atan2(RINK.cy - ay, goal.lineX - ax);
  return { x: ax + Math.cos(toNet) * 1.4, y: ay + Math.sin(toNet) * 1.4, ax: ax };
}
// How well placed is this Sharks skater to stop the attack? (smaller = better)
// Someone already beaten (on the wrong side) has to catch up: worse.
function defendCost(s) {
  const puck = game.puck;
  const spot = defendSpot(s);
  let cost = Math.hypot(spot.x - s.x, spot.y - s.y);
  if ((puck.carrier ? puck.carrier.team !== s.team : rivalReceiver()) && uOf(s.team, s.x) > uOf(s.team, spot.ax) + 0.5) cost += CONFIG.SWITCH_BEATEN;
  if (s.downTimer > 0 || s.changing) cost += 20;
  return cost;
}

function switchDefender() {
  let best = null;
  let bestCost = Infinity;
  for (const s of game.skaters) {
    if (s.team !== 0 || s === game.controlled || s.downTimer > 0 || s.changing) continue;
    const c = defendCost(s);
    if (c < bestCost) {
      best = s;
      bestCost = c;
    }
  }
  if (!best) return false;
  setControlled(best);
  game.switchLockUntil = game.time + MOVES.SWITCH_LOCK;
  NHL.events.emit('manualSwitch', { skater: best });
  return true;
}

// ---------------------------------------------------------------------
//  ONE-TIMER
// ---------------------------------------------------------------------
// SPACE went down just after a pass to him arrived?
function justInTime(s) {
  const puck = game.puck;
  return puck.carrier === s && s.windup <= 0 && !s.charging && !game.shootUsed && game.passTarget === s &&
    game.time - puck.pickupTime < MOVES.ONE_TIMER_LATE && puck.pickupTime < game.passLockUntil && wantsOneTimer(s);
}

// Is the net in reach for a one-timer?
function wantsOneTimer(s) {
  const goal = attackGoalOf(s);
  const front = (s.x - goal.lineX) * goal.opens;
  return front > 0.8 && Math.hypot(front, s.y - RINK.cy) < MOVES.ONE_TIMER_RANGE;
}
