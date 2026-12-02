// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/skaters.js
// =====================================================================
//  What this file does:
//    Skaters: creating them, moving them on slidey ice, the speed burst,
//    which Sharks skater you control, bumping into each other, and
//    poking the puck loose (stealing).
//
//  Provides: makeSkater, teamOf, statsOf, maxSpeedOf, tryBurst,
//            updateSkaterPhysics, stickPoint, setControlled,
//            updateControlSwitch, handlePlayerInput, updateContacts,
//            bump, tryToSteal
//  Needs:    CONFIG, game, GOALS, keepInsideRink, collideWithSegment,
//            collideWithCircle, helpers, NHL.events,
//            updateShooting / passPuck / loosePuck (puck.js),
//            bestPassTarget (tactics.js), LINEUP_ROLES (teams.js)
// =====================================================================

'use strict';

// entry = one line of team.lineup.skaters: { player, role }
//   player = { name, number, position } from roster.js
//   role   = 'LW', 'C', 'RW', 'LD' or 'RD' (see LINEUP_ROLES in teams.js)
function makeSkater(team, x, y, facing, entry) {
  const roleInfo = LINEUP_ROLES.find(function (r) { return r.role === entry.role; }) || LINEUP_ROLES[1];
  return {
    team: team,           // 0 = Sharks, 1 = the rival team
    player: entry.player, // name, number and position from roster.js
    role: roleInfo.role,  // where this skater plays: LW, C, RW, LD or RD
    roleInfo: roleInfo,   // { role, name, forward, lane } (see LINEUP_ROLES)
    markTarget: null,     // the attacker this skater is marking (see tactics.js)
    slotGuard: false,     // true while guarding the slot in front of our net (tactics.js)
    x: x, y: y,           // position (metres)
    vx: 0, vy: 0,         // velocity (metres per second)
    px: x, py: y,         // position one step ago (the drawing blends between the two)
    facing: facing,       // direction the skater (and stick) points, in radians
    radius: CONFIG.SKATER_RADIUS,
    moveX: 0, moveY: 0,   // which way this skater wants to go this step
    skid: 0,              // how hard the blades dig in (0 = not at all). Used for ice spray.
    burstTimer: 0,        // > 0 while bursting
    burstCooldown: 0,     // > 0 while the burst is recharging
    noPickupTimer: 0,     // > 0 right after shooting/passing (can't re-grab the puck)
    charge: 0,            // shot power being charged, 0..1
    charging: false,
    stealTimer: 0,        // > 0 while waiting to try another steal
    // Computer-player memory:
    thinkTimer: 0,        // counts down to the next decision
    aiTargetX: x,         // where the AI wants to skate
    aiTargetY: y,
    aiHurry: false,       // full speed, or cruise?
    aiChargeGoal: 0,      // how much the AI will charge its next shot
    stuckTime: 0,         // how long the AI has been carrying the puck without getting anywhere
  };
}

// The team this skater plays for
function teamOf(s) {
  return game.teams[s.team];
}

// That team's game numbers (speed, shotPower, accuracy, aggression, goalie)
function statsOf(s) {
  return game.stats[s.team];   // set when the match starts (matchStatsFor in teams.js)
}

function maxSpeedOf(s) {
  const top = s.burstTimer > 0 ? CONFIG.BURST_MAX_SPEED : CONFIG.SKATE_MAX_SPEED;
  return top * statsOf(s).speed;
}

// Start a speed burst if it has recharged.
function tryBurst(s) {
  if (s.burstCooldown > 0) return false;
  s.burstTimer = CONFIG.BURST_TIME;
  s.burstCooldown = CONFIG.BURST_COOLDOWN;
  // A quick shove in the facing direction makes the burst feel instant
  s.vx += Math.cos(s.facing) * CONFIG.BURST_KICK;
  s.vy += Math.sin(s.facing) * CONFIG.BURST_KICK;
  NHL.events.emit('burst', { skater: s });   // (the effects throw up ice behind the skates)
  return true;
}

// Move one skater for one time step, like a real skater on ice:
// you push to speed up, then glide, and you can't stop instantly.
function updateSkaterPhysics(s, dt) {
  s.burstTimer = Math.max(0, s.burstTimer - dt);
  s.burstCooldown = Math.max(0, s.burstCooldown - dt);
  s.noPickupTimer = Math.max(0, s.noPickupTimer - dt);
  s.stealTimer = Math.max(0, s.stealTimer - dt);

  const pushing = Math.hypot(s.moveX, s.moveY) > 0.1;

  // 1. Turn to face where we're pushing (not instantly, so turns take time)
  if (pushing) {
    const wanted = Math.atan2(s.moveY, s.moveX);
    s.facing = turnToward(s.facing, wanted, CONFIG.TURN_SPEED * dt);
  }

  // 2. Push: speed up in the direction of the input
  const accel = CONFIG.SKATE_ACCEL * statsOf(s).speed;
  s.vx += s.moveX * accel * dt;
  s.vy += s.moveY * accel * dt;

  // 3. Friction. Split the velocity into "forward" (along the blades)
  //    and "sideways". Blades glide forward easily but grip sideways,
  //    which is why sharp turns scrub off speed (a hockey stop).
  const fx = Math.cos(s.facing);
  const fy = Math.sin(s.facing);
  let forward = s.vx * fx + s.vy * fy;
  let sideways = -s.vx * fy + s.vy * fx;

  // How hard the blades dig in: skidding sideways in a hard turn, or
  // pushing against your own motion to stop (a hockey stop). The game
  // logic only stores the number; the effects turn it into ice spray.
  const speedNow = speedOf(s);
  const braking = pushing && speedNow > 7.8 && (s.moveX * s.vx + s.moveY * s.vy) < -0.3 * speedNow;
  let dig = (Math.abs(sideways) - CONFIG.SPRAY_SIDEWAYS_SPEED) / 2.6;
  if (braking) dig = Math.max(dig, speedNow / 7.8);
  s.skid = Math.max(0, dig);

  forward *= Math.max(0, 1 - CONFIG.GLIDE_FRICTION * dt);
  sideways *= Math.max(0, 1 - CONFIG.SIDE_FRICTION * dt);
  s.vx = forward * fx - sideways * fy;
  s.vy = forward * fy + sideways * fx;

  // 4. Speed limit. Extra speed (after a burst) fades away smoothly
  //    instead of stopping dead, so it still feels like gliding.
  const maxSpeed = maxSpeedOf(s);
  const speed = speedOf(s);
  if (speed > maxSpeed) {
    const newSpeed = Math.max(maxSpeed, speed - CONFIG.OVERSPEED_SLOWDOWN * dt);
    s.vx *= newSpeed / speed;
    s.vy *= newSpeed / speed;
  }

  // 5. Move, then bump off the boards and the nets
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  keepInsideRink(s, s.radius, CONFIG.SKATER_BOARD_BOUNCE);
  for (const goal of GOALS) {
    for (const wall of goal.walls) collideWithSegment(s, s.radius, wall, 0.2);
    collideWithSegment(s, s.radius, goal.front, 0.2);
  }
}

// Where the blade of the stick is: just in front of the skater.
// A carried puck sits here.
function stickPoint(s) {
  const reach = s.radius + CONFIG.STICK_REACH;
  return {
    x: s.x + Math.cos(s.facing) * reach,
    y: s.y + Math.sin(s.facing) * reach,
  };
}


// ---------------------------------------------------------------------
//  CONTROL - which Sharks skater you control
// ---------------------------------------------------------------------
function setControlled(s) {
  if (game.controlled === s) return;
  if (game.controlled) {
    game.controlled.thinkTimer = 0;   // the AI takes over the old one right away
    game.controlled.charging = false;
    game.controlled.charge = 0;
  }
  game.controlled = s;
  game.lastSwitchTime = game.time;
}

// You control the Sharks skater who has the puck. When nobody on the
// Sharks has it, you control whoever is closest to the puck (where it
// will be in a quarter of a second), but only switch if that skater is
// clearly closer than the one you have now (SWITCH_MARGIN). Without that,
// the ring would flicker back and forth when two are about the same
// distance. After a pass, control stays on the receiver for a moment.
function updateControlSwitch() {
  const puck = game.puck;
  if (puck.carrier && puck.carrier.team === 0) {
    setControlled(puck.carrier);
    return;
  }
  // Just passed? Stay on the receiver so you can skate them to the puck.
  if (game.passTarget && game.passTarget.team === 0 && game.time < game.passLockUntil) return;
  if (game.time - game.lastSwitchTime < CONFIG.SWITCH_MIN_TIME) return;

  const aimX = puck.x + puck.vx * 0.25;
  const aimY = puck.y + puck.vy * 0.25;
  const current = game.controlled;
  const currentDist = Math.hypot(current.x - aimX, current.y - aimY);
  let best = current;
  let bestDist = currentDist;
  for (const s of game.skaters) {
    if (s.team !== 0) continue;
    const d = Math.hypot(s.x - aimX, s.y - aimY);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  if (best !== current && bestDist + CONFIG.SWITCH_MARGIN < currentDist) setControlled(best);
}

// The keyboard "command" for this step (see readCommand in input.js)
// -> the skater you control.
function handlePlayerInput(dt, cmd) {
  const me = game.controlled;
  me.moveX = cmd.moveX;
  me.moveY = cmd.moveY;
  if (cmd.burst) tryBurst(me);
  updateShooting(me, dt, cmd);
  if (cmd.pass && game.puck.carrier === me && game.phase === 'live') {
    // Pass the way you're pushing the keys (or the way you face, if you
    // aren't pushing): the best teammate in that direction gets it.
    const pushing = Math.hypot(cmd.moveX, cmd.moveY) > 0.1;
    const choice = bestPassTarget(me, {
      dirX: pushing ? cmd.moveX : Math.cos(me.facing),
      dirY: pushing ? cmd.moveY : Math.sin(me.facing),
    });
    if (choice.target) passPuck(me, choice.target);
  }
}


// ---------------------------------------------------------------------
//  CONTACTS - bumping and stealing
// ---------------------------------------------------------------------
// Skaters bump into each other. If one of them has the puck and the
// other is on the other team, the other gets a chance to poke it loose.
function updateContacts() {
  const list = game.skaters;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (bump(list[i], list[j])) {
        tryToSteal(list[i], list[j]);
        tryToSteal(list[j], list[i]);
      }
    }
    // Goalies are like solid posts for skaters
    for (const g of game.goalies) {
      collideWithCircle(list[i], list[i].radius, g.x, g.y, g.radius, 0.2);
    }
  }
  // A stick reaching the carrier's puck also counts as a poke check
  const carrier = game.puck.carrier;
  if (carrier) {
    for (const s of list) {
      if (s.team !== carrier.team && distance(stickPoint(s), game.puck) < CONFIG.PICKUP_RADIUS) {
        tryToSteal(s, carrier);
      }
    }
  }
}

// Push two touching skaters apart and trade some speed (a soft bounce).
// Returns true if they were touching (or within 10 cm).
function bump(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const minD = a.radius + b.radius;
  if (d >= minD + 0.1 || d === 0) return false;
  if (d < minD) {
    const nx = dx / d;
    const ny = dy / d;
    const overlap = (minD - d) / 2;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing > 0) {
      const push = closing * 0.65;   // 0.5 = they just stop, more = they bounce a little
      a.vx -= nx * push;
      a.vy -= ny * push;
      b.vx += nx * push;
      b.vy += ny * push;
    }
  }
  return true;
}

function tryToSteal(stealer, carrier) {
  const puck = game.puck;
  if (puck.carrier !== carrier || stealer.team === carrier.team) return;
  if (stealer.stealTimer > 0 || game.phase !== 'live') return;
  if (game.time - puck.pickupTime < CONFIG.POSSESSION_GRACE) return;
  stealer.stealTimer = CONFIG.STEAL_RETRY_TIME;
  const chance = CONFIG.STEAL_CHANCE * lerp(0.6, 1.4, statsOf(stealer).aggression);
  if (randomBetween(0, 1) < chance) {
    // Poke! The puck pops loose, roughly toward the stealer
    loosePuck();
    puck.lastTeam = stealer.team;   // the poke touched it
    carrier.noPickupTimer = 0.5;
    const angle = Math.atan2(stealer.y - puck.y, stealer.x - puck.x) + randomBetween(-0.7, 0.7);
    puck.vx = carrier.vx * 0.5 + Math.cos(angle) * 8.3;
    puck.vy = carrier.vy * 0.5 + Math.sin(angle) * 8.3;
    NHL.events.emit('steal', { stealer: stealer, from: carrier });
    NHL.events.emit('puckHit', { by: stealer, power: 0.15 });
  }
}
