// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/moves.js
// =====================================================================
//  What this file does:
//    The small moves that make a duel between two players interesting:
//
//      Q  without the puck   POKE CHECK: reach out and knock the puck off
//                            his stick. The stick stays out for a moment,
//                            but best is to press when he is a stick length
//                            away. Miss, and you are slow for a moment.
//      Q  with the puck      SHIELD it (hold): your body goes between the
//                            puck and the nearest opponent. Slower, though.
//      Q  winding up a shot  FAKE: keep the puck. The goalie (and a
//                            defender in front of you) may fall for it.
//      E  without the puck   SWITCH to the team-mate who defends best.
//      SPACE without the puck, held:
//           rivals have it   BLOCK: he stays between the puck and our net
//                            and goes down on one knee when they wind up
//           we have it       ONE-TIMER: shoot the pass the moment it arrives
//                            (a rebound off the goalie too)
//
//    They answer each other: a poke beats someone who winds up a shot, a
//    shield beats a poke, a body check (R) beats a shield, and quick
//    skating or a pass beats a body check. A burst (SHIFT) with the puck
//    catches the computer's defenders by surprise.
//    The computer players use the same moves (ai.js), more on HARD.
//
//  Provides: MOVES, updateMoves, tryPoke, pokeChance, isShielded,
//            updateShield, tryFakeShot, switchDefender, defendCost,
//            wantsOneTimer, justInTime, meetPass, guardLane,
//            surpriseBurst, onFarHip, resetMoves
//  Needs:    CONFIG, game, helpers, NHL.events, puck.js, skaters.js,
//            shooting.js, tactics.js
// =====================================================================

'use strict';

const MOVES = {
  // Poke check
  POKE_REACH: 2.1,        // from the middle of the skater to the puck (metres)
  POKE_STRETCH: 2.4,      // at full stretch it still counts (the computer pokes from POKE_REACH)
  POKE_LOOK: 5,           // he turns to a puck this close while his stick is out
  POKE_ANGLE: 1.15,       // the puck must be within this angle of where you face (about 65 degrees)
  POKE_CHANCE: 0.55,      // against someone just carrying it (a bit more for aggressive teams)
  POKE_CHARGING: 0.9,     // against someone winding up a shot
  POKE_SHIELDED: 0.1,     // his body is in the way
  POKE_FAR_HIP: 0.22,     // he shields it on the far side of his body: only a long reach around him
  POKE_GRACE: 0.2,        // he just got the puck: safe this long
  POKE_OUT: 0.3,          // your stick stays out this long: the puck may still come within reach
  POKE_SEEN: 0.1,         // ...but he sees a stick that waits for him: down to this share of the chance
  POKE_COOLDOWN: 0.9,     // wait before the next poke...
  POKE_MISS_WAIT: 2.2,    // ...longer for you after a miss: pick your moment
  POKE_MISS: 0.5,         // ...and a miss makes you slow to push and turn this long
  POKE_TIME: 0.22,        // how long the stick stays stretched out (for the picture)
  POKE_AI: 0.15,          // the computer's chance per decision when it is close (x aggression, squared)
  // Shield
  SHIELD_TURN: 1.25,      // how far around his body he carries the puck (radians)
  SHIELD_SPEED: 0.74,     // top speed while shielding
  SHIELD_RATE: 7,         // how fast the puck moves across (per second)
  SHIELD_AI: 0.9,         // the computer shields this often when pressed (x aggression)
  SHIELD_LOOK: 5,         // away from the nearest opponent closer than this (metres)
  SHIELD_FAR: 1.05,       // the puck is on the far side from an opponent beyond this angle (radians)
  // Block
  BLOCK_RADIUS: 0.68,     // down on one knee he covers this much (standing: SHOT_BLOCK_RADIUS)
  BLOCK_SPEED: 0.4,       // and is this slow
  GUARD_SPEED: 0.75,      // SPACE held, nobody winds up yet: he guards the lane at this speed
  BLOCK_STEP: 1.8,        // this close to the shooting lane he stays in it by himself (metres)
  BLOCK_NEAR: 9,          // when the shooter is at most this far away
  // Fake shot
  FAKE_MIN: 0.2,          // the wind-up must have been this long
  FAKE_GOALIE: 0.65,      // chance the goalie bites...
  FAKE_DOWN: 0.95,        // ...and is down on the ice this long
  FAKE_STUCK: 0.75,       // ...and can hardly push across this long: go around him
  FAKE_DEFENDER: 0.6,     // chance a defender in front (within 3.2 m) bites
  // One-timer
  ONE_TIMER_READY: 0.12,  // the wind-up takes at least this long (the puck may arrive before it is done)
  ONE_TIMER_LATE: 0.12,   // SPACE pressed this soon after the pass arrived still counts (nobody can REACT that fast: he meant it)
  ONE_TIMER_AI: 0.7,      // the computer's chance to take one (x aggression)
  ONE_TIMER_RANGE: 20,    // farther out he just takes the pass
  // Burst with the puck: a change of speed. Computer defenders this close
  // need this much longer to see it (like you would).
  BURST_SURPRISE: 0.45,
  BURST_FOOLS: 6,
  // Switching by hand
  SWITCH_LOCK: 1.3,       // the automatic switch leaves you alone this long
  SWITCH_SAME: 0.45,      // E this soon after an automatic switch: you both meant the same man
};

// Put every move timer back to zero (new match, faceoff, line change)
function resetMoves(s) {
  s.pokeTimer = 0;
  s.pokeCooldown = 0;
  s.pokeOut = 0;
  s.shield = 0;
  s.shieldWant = false;
  s.blocking = false;
  s.guard = false;
  s.windup = 0;
  s.aiBlock = 0;
}

// Your keys -> moves. Called every step for the skater you control.
function playerMoves(me, dt, cmd) {
  const puck = game.puck;
  const mine = puck.carrier === me;
  const live = game.phase === 'live';
  me.shieldWant = mine && !!cmd.protect && !me.charging;
  // E without the puck: a better placed team-mate (not while OUR pass is on its way to you)
  const ourPass = game.time < game.passLockUntil && !!game.passTarget && game.passTarget.team === me.team;
  if (cmd.switchTo && live && !mine && !ourPass) {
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
  me.guard = holding && theirs;
  // Down on his knee when somebody winds up or the shot is on its way
  me.blocking = me.guard && (puck.carrier ? puck.carrier.charging : puck.shotTimer > 0);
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

// You hold SPACE and a rival near you has the puck: he stays in the shooting
// lane by himself (between the puck and our net), so you can hold it EARLY.
// Nobody can react to a quick shot. Your own keys come first until he winds up.
function guardLane(me, cmd) {
  const shooter = game.puck.carrier;
  if (!me.guard || !shooter || distance(me, shooter) > MOVES.BLOCK_NEAR) return;
  if (!shooter.charging && Math.hypot(cmd.moveX, cmd.moveY) > 0.1) return;
  const goal = GOALS[me.team];
  const puck = game.puck;
  const lx = goal.lineX - puck.x;
  const ly = RINK.cy - puck.y;
  const part = clamp(((me.x - puck.x) * lx + (me.y - puck.y) * ly) / (lx * lx + ly * ly), 0, 1);
  const x = puck.x + lx * part;
  const y = puck.y + ly * part;
  if (part <= 0 || part >= 1 || Math.hypot(x - me.x, y - me.y) > MOVES.BLOCK_STEP) return;
  aiSteer(me, me.x + (x - me.x) * 3, me.y + (y - me.y) * 3, true);   // (x 3: he keeps up with a moving shooter)
}

// A burst with the puck: a change of speed. The computer defenders close to
// him keep doing what they were doing for a moment.
function surpriseBurst(s) {
  if (game.puck.carrier !== s) return;
  for (const o of game.skaters) {
    if (o.team !== s.team && distance(o, s) < MOVES.BURST_FOOLS) o.thinkTimer += MOVES.BURST_SURPRISE;
  }
}

// Timers for every skater, once per step (from updateSkaterPhysics)
function updateMoves(s, dt) {
  s.pokeTimer = Math.max(0, s.pokeTimer - dt);
  if (s.pokeOut > 0) {
    s.pokeOut = Math.max(0, s.pokeOut - dt);
    if (s.downTimer > 0 || game.puck.carrier === s || s !== game.controlled) s.pokeOut = 0;
    else pokeNow(s, s.pokeOut <= 0);
  }
  s.pokeCooldown = Math.max(0, s.pokeCooldown - dt);
  s.aiBlock = Math.max(0, s.aiBlock - dt);
  if (s !== game.controlled || game.autoPlay) {
    s.windup = 0;
    s.guard = false;
    s.blocking = s.aiBlock > 0;
  }
  if (s.downTimer > 0 || game.puck.carrier === s) s.blocking = s.guard = false;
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

// Or does he at least carry it (Q) on the far side of his body? That is all
// he can do about someone who comes from the front.
function onFarHip(carrier, from) {
  if (Math.abs(carrier.shield) < 0.6) return false;
  const puck = game.puck;
  const toPuck = Math.atan2(puck.y - carrier.y, puck.x - carrier.x);
  const toHim = Math.atan2(from.y - carrier.y, from.x - carrier.x);
  return Math.abs(wrapAngle(toPuck - toHim)) > MOVES.SHIELD_FAR;
}

// ---------------------------------------------------------------------
//  POKE CHECK
// ---------------------------------------------------------------------
function pokeChance(s, carrier) {
  if (isShielded(carrier, s)) return MOVES.POKE_SHIELDED;
  if (onFarHip(carrier, s)) return MOVES.POKE_FAR_HIP;
  if (carrier.charging) return MOVES.POKE_CHARGING;
  return MOVES.POKE_CHANCE * lerp(0.8, 1.15, statsOf(s).aggression);
}

// Q. Returns true when the stick got the puck at once. YOUR stick stays out
// for a moment, so you don't have to press at the exact instant he is in
// reach. (The computer only pokes when he is.)
function tryPoke(s) {
  if (s.pokeCooldown > 0 || s.downTimer > 0 || game.phase !== 'live') return false;
  s.pokeTimer = MOVES.POKE_TIME;
  s.pokeCooldown = MOVES.POKE_COOLDOWN;
  s.pokeOut = s === game.controlled && !game.autoPlay ? MOVES.POKE_OUT : 0;
  s.pokeBehind = pokesFromBehind(s);   // (penalties.js: only then it can be a foul)
  return pokeNow(s, s.pokeOut <= 0);
}

// Pressed at the right moment: 1. The longer your stick was already out when
// he arrives, the better he sees it coming (down to POKE_SEEN).
function pokeTiming(s) {
  return s.pokeOut > 0 ? lerp(MOVES.POKE_SEEN, 1, s.pokeOut / MOVES.POKE_OUT) : s.pokeCooldown >= MOVES.POKE_COOLDOWN ? 1 : MOVES.POKE_SEEN;
}

// Is the puck in reach now? One try, and it can miss. (last = the stick
// comes back now: nothing was in reach, so it is a miss)
function pokeNow(s, last) {
  const puck = game.puck;
  const toPuck = Math.atan2(puck.y - s.y, puck.x - s.x);
  const inReach = !puck.heldBy && puck.z < CONFIG.STICK_HEIGHT && distance(s, puck) < MOVES.POKE_STRETCH &&
    Math.abs(wrapAngle(toPuck - s.facing)) < MOVES.POKE_ANGLE;
  const carrier = puck.carrier;
  let why = 'reach';
  if (inReach && carrier && carrier.team !== s.team) {
    if (game.time - puck.pickupTime < MOVES.POKE_GRACE) why = 'early';
    else if (randomBetween(0, 1) < pokeChance(s, carrier) * pokeTiming(s)) {
      s.pokeOut = 0;
      knockLoose(s, carrier, true);
      return true;
    } else {
      why = isShielded(carrier, s) || onFarHip(carrier, s) ? 'shield' : pokeTiming(s) < 0.6 ? 'seen' : 'stick';
      last = true;
    }
  } else if (inReach && !carrier && !(puck.lastTeam === s.team && s.pokeOut > 0)) {
    // A loose puck (or a pass going by): knock it ahead of you
    puck.vx = puck.vx * 0.2 + Math.cos(s.facing) * 7;
    puck.vy = puck.vy * 0.2 + Math.sin(s.facing) * 7;
    puck.shotTimer = 0;
    puck.lastTouch = s;
    puck.lastTeam = s.team;
    s.pokeOut = 0;
    NHL.events.emit('puckHit', { by: s, power: 0.15 });
    return true;
  }
  if (!last) {
    s.pokeTimer = MOVES.POKE_TIME;   // (the stick is still out)
    return false;
  }
  // A miss costs: slow for a moment, and YOU wait longer for the next one
  // (your stick stays out, so just hammering Q must not be the way to play)
  if (s === game.controlled && !game.autoPlay) s.pokeCooldown = MOVES.POKE_MISS_WAIT;
  s.pokeOut = 0;
  s.offBalance = Math.max(s.offBalance, MOVES.POKE_MISS);
  NHL.events.emit('pokeMiss', { skater: s, why: why });
  if (carrier && carrier.team !== s.team) judgePoke(s, carrier);   // from behind: his legs? (penalties.js)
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
    g.downTimer = MOVES.FAKE_DOWN;
    g.stuck = MOVES.FAKE_STUCK;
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
  // The game switched for you just before your finger came down: you have the
  // man you wanted. Stay on him (press again for the next one).
  if (game.time - game.autoSwitchAt < MOVES.SWITCH_SAME && game.controlled.downTimer <= 0) {
    game.autoSwitchAt = -99;
    game.switchLockUntil = game.time + MOVES.SWITCH_LOCK;
    NHL.events.emit('manualSwitch', { skater: game.controlled });
    return true;
  }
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
