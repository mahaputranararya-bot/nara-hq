// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/skaters.js
// =====================================================================
//  What this file does:
//    Skaters: creating them, moving them on slidey ice, the speed burst,
//    which Sharks skater you control, bumping into each other, poking
//    the puck loose (stealing) and BODY CHECKS (R).
//
//  Provides: makeSkater, teamOf, statsOf, maxSpeedOf, tryBurst,
//            updateSkaterPhysics, stickPoint, setControlled,
//            updateControlSwitch, handlePlayerInput, passChoiceFor, updateContacts,
//            bump, tryToSteal, tryCheck, checkTargetFor, landCheck,
//            updateCheckTimers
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
    roleInfo: roleInfo,   // the job he does: { role, name, forward, lane } (see LINEUP_ROLES)
    home: roleInfo,       // his own position (with a man in the box others take over his job, penalties.js)
    box: null,            // his penalty while he sits in the box (penalties.js)
    pokeBehind: false,    // he pressed poke right behind the puck carrier (penalties.js)
    hadPuckAt: -99,       // when he last had the puck (game.time, for the referee)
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
    heldTime: 0,          // how long a FULL charge has been held (then the aim shakes)
    aimPush: 0,           // your up / down key while aiming (picks the corner, shooting.js)
    stealTimer: 0,        // > 0 while waiting to try another steal
    checkTimer: 0,        // > 0 while lunging into a body check (R)
    checkCooldown: 0,     // > 0 while the next check isn't ready yet
    checkTarget: null,    // who the check is aimed at
    downTimer: 0,         // > 0 while knocked down by a check (can't skate, shoot or take the puck)
    downX: 0, downY: 0,   // which way he was knocked (for the falling picture)
    offBalance: 0,        // > 0 after a missed check: slow to push and turn
    // The moves (moves.js):
    pokeTimer: 0,         // > 0 while the stick is stretched out in a poke check
    pokeOut: 0,           // > 0 while YOUR poke can still catch the puck
    pokeCooldown: 0,      // > 0 while the next poke isn't ready
    shield: 0,            // -1..1: the puck is carried around that side of the body
    shieldWant: false,    // wants to shield the puck (Q held)
    blocking: false,      // down on one knee to block a shot
    guard: false,         // SPACE held without the puck: he stays in the shooting lane
    windup: 0,            // how long SPACE has been held waiting for a pass (one-timer)
    aiBlock: 0,           // > 0 while a computer player blocks
    // Computer-player memory:
    thinkTimer: 0,        // counts down to the next decision
    aiTargetX: x,         // where the AI wants to skate
    aiTargetY: y,
    aiHurry: false,       // full speed, or cruise?
    lookX: Math.cos(facing), lookY: Math.sin(facing),   // which way the AI turns his body (ai.js aiLook)
    watching: false,      // in position: he looks at the puck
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
  let top = s.burstTimer > 0 ? CONFIG.BURST_MAX_SPEED : CONFIG.SKATE_MAX_SPEED;
  if (s.checkTimer > 0) top *= 1.15;   // the lunge of a body check
  if (s.shieldWant) top *= MOVES.SHIELD_SPEED;
  if (s.blocking) top *= MOVES.BLOCK_SPEED;
  else if (s.guard) top *= MOVES.GUARD_SPEED;
  return top * statsOf(s).speed * tiredFactor(s);   // tired = slower (lines.js)
}

// Start a speed burst if it has recharged.
function tryBurst(s) {
  if (s.burstCooldown > 0) return false;
  s.burstTimer = CONFIG.BURST_TIME;
  s.burstCooldown = CONFIG.BURST_COOLDOWN;
  spendEnergy(s, 'burst');
  // A quick shove in the facing direction makes the burst feel instant
  s.vx += Math.cos(s.facing) * CONFIG.BURST_KICK;
  s.vy += Math.sin(s.facing) * CONFIG.BURST_KICK;
  surpriseBurst(s);   // (moves.js)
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
  updateCheckTimers(s, dt);
  updateMoves(s, dt);   // poke, shield, block (moves.js)
  if (s.downTimer > 0) {
    // Knocked down: no skating, just sliding to a stop on the ice
    s.moveX = 0;
    s.moveY = 0;
  }

  const pushing = Math.hypot(s.moveX, s.moveY) > 0.1;
  const balance = s.offBalance > 0 ? 0.35 : 1;   // after a missed check

  // 1. Turn to face where we're pushing (not instantly, so turns take time)
  // Winding up a shot: keep facing the net, so up / down can pick the corner
  const aiming = s.charging && game.puck.carrier === s && canAimAtNet(s);
  // You: where you push. The computer: where it wants to look (ai.js aiLook).
  const byAI = CONFIG.AI_LOOK && (s !== game.controlled || game.autoPlay);
  const looking = byAI && s.downTimer <= 0;
  if (!looking) { s.lookX = Math.cos(s.facing); s.lookY = Math.sin(s.facing); s.watching = false; }
  // Your poke: he turns to the puck with his stick out, also when he skates back
  const poking = s.pokeOut > 0 && s.downTimer <= 0 && distance(s, game.puck) < MOVES.POKE_LOOK;
  if (pushing || aiming || looking || poking) {
    const wanted = poking ? Math.atan2(game.puck.y - s.y, game.puck.x - s.x) : aiming ? netAngleFor(s) : looking ? Math.atan2(s.lookY, s.lookX) : Math.atan2(s.moveY, s.moveX);
    s.facing = turnToward(s.facing, wanted, CONFIG.TURN_SPEED * balance * dt);
    if (aiming) { s.lookX = Math.cos(s.facing); s.lookY = Math.sin(s.facing); }   // (and stay that way after the shot)
  }

  // 2. Push: speed up in the direction of the input
  const accel = CONFIG.SKATE_ACCEL * statsOf(s).speed * balance * tiredFactor(s) * (aiming ? SHOOTING.CHARGE_PUSH : 1);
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

  const down = s.downTimer > 0 ? 3 : 1;   // a player on the ice slows down fast
  forward *= Math.max(0, 1 - CONFIG.GLIDE_FRICTION * down * dt);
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
// A carried puck sits here. When he shields the puck it is carried
// around the side of his body instead (moves.js).
function stickPoint(s) {
  const side = Math.abs(s.shield);
  const reach = s.radius + CONFIG.STICK_REACH * (1 - 0.35 * side);
  const angle = s.facing + s.shield * MOVES.SHIELD_TURN;
  return {
    x: s.x + Math.cos(angle) * reach,
    y: s.y + Math.sin(angle) * reach,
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
// When the RIVALS carry the puck, "closer" means better placed to stop
// them (defendCost in moves.js): a skater who is already beaten counts as
// farther away. E switches by hand, and then this leaves you alone a while.
function updateControlSwitch() {
  const puck = game.puck;
  if (puck.carrier && puck.carrier.team === 0) {
    setControlled(puck.carrier);
    return;
  }
  // Just passed? Stay on the receiver so you can skate them to the puck.
  if (game.passTarget && game.passTarget.team === 0 && game.time < game.passLockUntil) return;
  if (game.time < game.switchLockUntil) return;
  // Stay calm: a jump to another skater every moment is confusing. And
  // never take you off a duel: near the carrier, on your feet, you stay.
  const me = game.controlled;
  const canSkate = me.downTimer <= 0 && !me.changing;
  const since = game.time - game.lastSwitchTime;
  if (canSkate && since < CONFIG.SWITCH_FAR_WAIT) return;
  if (canSkate && puck.carrier && distance(me, puck.carrier) < (isGoalSide(me, puck.carrier) ? CONFIG.SWITCH_DUEL : 1.6)) return;
  // A rival pass on its way: look at the man who will get it. (Going to the
  // one near the flying puck and then on to the right one = two jumps.)
  const theirPass = !!rivalReceiver();
  // In a hurry (no waiting) only when somebody is MUCH better placed
  const hurry = canSkate && (theirPass || since < CONFIG.SWITCH_WAIT);

  const aimX = puck.x + puck.vx * 0.25;
  const aimY = puck.y + puck.vy * 0.25;
  const defending = !!puck.carrier || theirPass;   // (a rival: ours was handled above)
  const costOf = function (s) {
    // The last men back count as farther away: when you take them up the
    // ice, nobody is left in front of our net
    const last = s !== me && puck.x > -RINK.blueLineFromCentre && sharksBehind(s) === 0 ? CONFIG.SWITCH_LAST : 0;
    if (defending) return defendCost(s) + last;
    // A knocked-down player counts as far away (you get someone who can skate)
    return Math.hypot(s.x - aimX, s.y - aimY) + (s.downTimer > 0 || s.changing ? 20 : 0) + last;
  };
  const current = game.controlled;
  const currentDist = costOf(current);
  let best = current;
  let bestDist = currentDist;
  for (const s of game.skaters) {
    if (s.team !== 0) continue;
    const d = costOf(s);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  if (best !== current && bestDist + (hurry ? CONFIG.SWITCH_FAR : CONFIG.SWITCH_MARGIN) < currentDist) {
    setControlled(best);
    game.autoSwitchAt = game.time;
  }
}

// How many other Sharks are closer to our net than this one?
function sharksBehind(s) {
  let n = 0;
  for (const o of game.skaters) {
    if (o.team === 0 && o !== s && o.downTimer <= 0 && !o.changing && o.x < s.x) n++;
  }
  return n;
}

// Control just jumped to this skater by itself and you still hold the key
// you pressed for the last one? Then he first does his job (stay between
// the puck carrier and our net); a new key, or a short while, and he is yours.
function keepsHisPlace(me, cmd) {
  if (game.autoSwitchAt === game.time) game.oldKeys = { x: cmd.moveX, y: cmd.moveY };
  const old = game.oldKeys;
  const c = game.puck.carrier;
  if (!old) return false;
  // (a thumb on a stick is never quite still: there it has to move clearly)
  const moved = cmd.stick ? Math.hypot(cmd.moveX - old.x, cmd.moveY - old.y) > 0.5 : cmd.moveX !== old.x || cmd.moveY !== old.y;
  if ((!old.x && !old.y) || moved || (c && c.team === 0) ||
      game.time - game.autoSwitchAt > CONFIG.SWITCH_GRACE) {
    game.oldKeys = null;
    return false;
  }
  const p = game.puck;
  const spot = c ? defendSpot(me) : { x: p.x + p.vx * 0.25, y: p.y + p.vy * 0.25 };
  aiSteer(me, spot.x, spot.y, true);
  return true;
}

// The keyboard "command" for this step (see readCommand in input.js)
// -> the skater you control.
function handlePlayerInput(dt, cmd) {
  const me = game.controlled;
  me.moveX = cmd.moveX;
  me.moveY = cmd.moveY;
  keepsHisPlace(me, cmd);
  if (cmd.change) requestLineChange(0, 'both', true);   // X: change lines now (lines.js)
  if (me.downTimer > 0) return;   // knocked down: wait to get up
  if (cmd.burst) tryBurst(me);
  if (cmd.check) tryCheck(me);
  playerMoves(me, dt, cmd);   // Q, E and SPACE without the puck (moves.js)
  if (game.controlled !== me) return;   // switched to someone else
  meetPass(me);
  guardLane(me, cmd);
  updateShooting(me, dt, cmd);
  if (cmd.pass && game.puck.carrier === me && game.phase === 'live') {
    const choice = passChoiceFor(me, cmd.moveX, cmd.moveY);
    if (choice.target) passPuck(me, choice.target);
  }
}

// Who gets the pass if you press E now? Pass the way you're pushing the
// keys (or the way you face, if you aren't pushing): the best teammate in
// that direction. (The mark at his feet, render2d/aim.js, uses this too.)
function passChoiceFor(me, moveX, moveY) {
  const pushing = Math.hypot(moveX, moveY) > 0.1;
  return bestPassTarget(me, {
    dirX: pushing ? moveX : Math.cos(me.facing),
    dirY: pushing ? moveY : Math.sin(me.facing),
  });
}


// ---------------------------------------------------------------------
//  CONTACTS - bumping and stealing
// ---------------------------------------------------------------------
// Skaters bump into each other. If one of them has the puck and the
// other is on the other team, it sometimes comes loose in the contact.
function updateContacts() {
  const list = game.skaters;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      // Closing speed BEFORE the bump (a body check needs it)
      const closing = (a.vx - b.vx) * (b.x - a.x) + (a.vy - b.vy) * (b.y - a.y);
      if (bump(a, b)) {
        const d = Math.max(0.01, distance(a, b));
        if (a.checkTimer > 0 && a.team !== b.team) landCheck(a, b, closing / d);
        else if (b.checkTimer > 0 && a.team !== b.team) landCheck(b, a, closing / d);
        tryToSteal(a, b);
        tryToSteal(b, a);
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
  if (stealer.downTimer > 0) return;   // knocked down: no stick
  if (game.time - puck.pickupTime < CONFIG.POSSESSION_GRACE) return;
  stealer.stealTimer = CONFIG.STEAL_RETRY_TIME;
  // Just bumping him rarely works: poke (Q) or check (R) him
  const chance = CONFIG.STEAL_CHANCE * lerp(0.6, 1.4, statsOf(stealer).aggression) * (isShielded(carrier, stealer) ? 0.25 : onFarHip(carrier, stealer) ? 0.5 : 1);
  if (randomBetween(0, 1) < chance) {
    knockLoose(stealer, carrier, false);   // (moves.js)
  }
}


// ---------------------------------------------------------------------
//  BODY CHECKS (R for you; the computer checks too)
// ---------------------------------------------------------------------
// R: lunge at the nearest opponent roughly in front of you. Touch him
// hard enough while lunging and he goes down for about a second and
// loses the puck. Miss, and you are off balance for a moment (slow to
// turn and push): out of position. (Step 4 adds the stamina it costs.)
function tryCheck(s) {
  if (s.checkCooldown > 0 || s.downTimer > 0 || game.phase !== 'live') return false;
  const target = checkTargetFor(s);
  s.checkTimer = CONFIG.CHECK_TIME;
  s.checkCooldown = CONFIG.CHECK_COOLDOWN;
  s.checkTarget = target;
  // Lunge toward him (or straight ahead if nobody is there: a sure miss)
  const angle = target ? Math.atan2(target.y - s.y, target.x - s.x) : s.facing;
  s.facing = turnToward(s.facing, angle, 0.6);
  s.vx += Math.cos(angle) * CONFIG.CHECK_KICK;
  s.vy += Math.sin(angle) * CONFIG.CHECK_KICK;
  spendEnergy(s, 'check');   // stamina (lines.js)
  NHL.events.emit('checkStart', { skater: s, target: target });
  return true;
}

// The opponent to check: the closest one in front of you, within range
// (the puck carrier counts as a little closer, so he is preferred)
function checkTargetFor(s) {
  let best = null;
  let bestScore = Infinity;
  for (const o of game.skaters) {
    if (o.team === s.team || o.downTimer > 0) continue;
    const d = distance(s, o);
    if (d > CONFIG.CHECK_RANGE) continue;
    const off = Math.abs(wrapAngle(Math.atan2(o.y - s.y, o.x - s.x) - s.facing));
    if (off > CONFIG.CHECK_ANGLE) continue;
    const score = d + off - (game.puck.carrier === o ? 1 : 0);
    if (score < bestScore) {
      best = o;
      bestScore = score;
    }
  }
  return best;
}

// The checker touched an opponent while lunging
function landCheck(hitter, target, closing) {
  if (target.downTimer > 0) return;
  hitter.checkTimer = 0;
  if (closing < CONFIG.CHECK_MIN_IMPACT) {
    hitter.offBalance = CONFIG.CHECK_MISS_TIME * 0.5;   // bounced off him
    NHL.events.emit('checkMiss', { skater: hitter, bounced: true });
    return;
  }
  const power = clamp(closing / 8, 0.3, 1);
  const nx = (target.x - hitter.x) / Math.max(0.01, distance(hitter, target));
  const ny = (target.y - hitter.y) / Math.max(0.01, distance(hitter, target));
  target.downTimer = CONFIG.CHECK_DOWN_TIME * lerp(0.85, 1.25, power);
  target.downX = nx;
  target.downY = ny;
  target.vx += nx * closing * 0.6;
  target.vy += ny * closing * 0.6;
  target.charging = false;
  target.charge = 0;
  target.windup = 0;
  target.burstTimer = 0;
  spendEnergy(target, 'hit');
  const hadPuck = game.puck.carrier === target;
  if (hadPuck) {
    // He loses the puck: it squirts away
    const puck = game.puck;
    loosePuck();
    target.noPickupTimer = target.downTimer;
    const a = Math.atan2(ny, nx) + randomBetween(-1.0, 1.0);
    puck.vx = target.vx * 0.5 + Math.cos(a) * 4;
    puck.vy = target.vy * 0.5 + Math.sin(a) * 4;
    puck.lastTeam = hitter.team;
  }
  NHL.events.emit('bodyCheck', { hitter: hitter, target: target, power: power, hadPuck: hadPuck, x: target.x, y: target.y });
  judgeCheck(hitter, target, closing, hadPuck);   // a foul? (penalties.js)
}

function updateCheckTimers(s, dt) {
  s.checkCooldown = Math.max(0, s.checkCooldown - dt);
  s.downTimer = Math.max(0, s.downTimer - dt);
  s.offBalance = Math.max(0, s.offBalance - dt);
  if (s.checkTimer > 0) {
    s.checkTimer -= dt;
    if (s.checkTimer <= 0) {
      // The lunge ended without hitting anyone: a miss, off balance
      s.checkTimer = 0;
      s.offBalance = CONFIG.CHECK_MISS_TIME;
      NHL.events.emit('checkMiss', { skater: s, bounced: false });
    }
  }
}
