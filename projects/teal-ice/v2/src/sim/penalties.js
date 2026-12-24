// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/penalties.js
// =====================================================================
//  What this file does:
//    PENALTIES (a switch of its own: Esc -> SETTINGS -> RULES).
//
//    THREE FOULS, always from something a skater really did, never by chance:
//      TRIPPING      a poke check (Q) from behind that misses the puck and
//                    takes his legs: he falls;
//      INTERFERENCE  a body check (R) on somebody without the puck. Not when
//                    he just passed it, and not in a fight for a loose puck;
//      BOARDING      a hard body check from behind into the boards.
//
//    WHAT HAPPENS THEN (like the real rule, with shorter times):
//      1. Play goes on until the team that made the foul has the puck (a
//         DELAYED penalty): the other team keeps its chance. If it scores,
//         the penalty is cancelled.
//      2. The man skates to the penalty box for PENALTY.TIME seconds of play.
//         His team plays with one man less: the others have a POWER PLAY.
//         Faceoff in the end of the team that made the foul.
//      3. A goal by the team with more men ends the penalty. A goal by the
//         team with fewer men doesn't.
//      4. Both teams at once: one man less each. At most two men of a team
//         sit in the box, so there are never fewer than three skaters: the
//         man in the box serves the next one after his own.
//      5. The clock of a penalty only runs while the puck is live. It goes on
//         in the next period and in overtime.
//
//    game.everyone = all ten skaters, always (the drawing uses it);
//    game.skaters  = the ones on the ice right now (the game uses it).
//    Nobody in the box: it is the same list.
//
//    With fewer men the others take over the jobs that are missing
//    (s.roleInfo; his own position stays in s.home).
//
//  Provides: PENALTY, FOULS, setupPenalties, updatePenalties, judgeCheck,
//            judgePoke, pokesFromBehind, callFoul, penaltyWhistle, penaltyGoal,
//            settlePenalties, countMen, manAdvantage, penaltyBox,
//            nextOutOfBox, wouldBoard, isBehind
//  Needs:    game, RINK, helpers, NHL.events, rules.js, keepInsideRink
//            (rink.js), loosePuck (puck.js), resetMoves (moves.js),
//            LINEUP_ROLES (teams.js), at run time
// =====================================================================

'use strict';

const PENALTY = {
  TIME: 25,            // seconds of play in the box (real: 2 minutes of a 20 minute period)
  MOST: 2,             // men of one team in the box at the same time
  // Interference
  JUST_HAD: 0.9,       // he had the puck less than this ago (seconds): a fair hit, just late
  NEAR_PUCK: 3.5,      // a loose puck this close to him (metres): a fair fight for it
  // Boarding
  BOARD_SPEED: 3.6,    // how hard the hit must be (metres per second)
  BOARD_BEHIND: 1.15,  // hit in the back: his back within this angle of the hit (radians)
  BOARD_NEAR: 2.6,     // with the boards this close in front of him (metres)
  // Tripping
  TRIP_REACH: 1.65,    // this close behind him your stick goes between his legs (metres)
  TRIP_BEHIND: 2.2,    // behind = more than this angle from where he looks (radians)
  TRIP_SPEED: 3,       // he must be skating (metres per second)
  TRIP_DOWN: 0.8,      // he is down this long (seconds)
  // The box
  BOX_X: 4.35,         // the middle of the penalty boxes (left and right of the timekeeper)
  BOX_OUT: 0.95,       // the man in it is this far behind the boards
  WALK: 0.6,           // from the seat back onto the ice (seconds)
  // Computer players make fouls too, from what they really do (ai.js)
  AI_HOOK: 0.12,       // beaten, right behind him: the stick goes out anyway (chance per decision x aggression)
  AI_LATE: 0.10,       // he passed, and they finish the hit too late
  // One man less, in our own end: a box in front of the net (tactics.js boxSpot)
  BOX_HIGH: 13,        // the forwards are this far out from the goal line (metres)
  BOX_LOW: 5.5,        // the defence this far
  BOX_WIDE: 5,         // and this far to the sides
  CLEAR_ROOM: 3.5,     // a rival this close (metres): the puck goes down the ice...
  CLEAR: 0.07,         // ...with this chance per decision
  CLEAR_POWER: 0.55,
  // One man more
  PP_PASS: 0.25,       // a pass to somebody just as well placed (chance per decision)
};
const FOULS = ['tripping', 'interference', 'boarding'];

function setupPenalties() {
  game.everyone = game.skaters;
  game.penalties = [];   // the men in the box: { skater, team, foul, left, more, out }
  game.delayed = [];     // fouls the referee has seen, not served yet: { skater, team, foul, victim }
  game.short = [0, 0];   // how many men of each team are in the box
}

// Who is on the ice? Called when somebody goes in or comes out.
function countMen() {
  const out = game.everyone.some(function (s) { return s.box; });
  game.skaters = out ? game.everyone.filter(function (s) { return !s.box; }) : game.everyone;
  for (let team = 0; team < 2; team++) {
    game.short[team] = game.everyone.filter(function (s) { return s.box && s.team === team; }).length;
    giveJobs(team);
  }
}

// How many men more than the others this team has on the ice (-2 to 2)
function manAdvantage(team) {
  return game.short[1 - team] - game.short[team];
}

// Fewer than five: two defenders and a centre are always there, a winger
// takes over when one of them is in the box.
function giveJobs(team) {
  const men = game.skaters.filter(function (s) { return s.team === team; });
  for (const s of men) s.roleInfo = s.home;
  if (men.length >= 5) return;
  const wings = men.filter(function (s) { return s.home.forward && s.home.lane !== 0; });
  for (const r of LINEUP_ROLES) {
    if (r.forward && r.lane !== 0) continue;                                 // (a wing may stay empty)
    if (men.some(function (s) { return s.home === r; }) || !wings.length) continue;
    const i = Math.max(0, wings.findIndex(function (s) { return s.home.lane === r.lane; }));
    wings.splice(i, 1)[0].roleInfo = r;
  }
}

// ---------------------------------------------------------------------
//  IS IT A FOUL?
// ---------------------------------------------------------------------
// The angle between where he looks and the one who comes: is that behind him?
function isBehind(target, from, angle) {
  return Math.abs(wrapAngle(Math.atan2(from.y - target.y, from.x - target.x) - target.facing)) > angle;
}

// Would a hit on him from here send him into the boards from behind?
const boardProbe = { x: 0, y: 0, vx: 0, vy: 0 };
function wouldBoard(hitter, target) {
  if (!isBehind(target, hitter, Math.PI - PENALTY.BOARD_BEHIND)) return false;
  const d = Math.max(0.01, distance(hitter, target));
  const x = target.x + (target.x - hitter.x) / d * PENALTY.BOARD_NEAR;
  const y = target.y + (target.y - hitter.y) / d * PENALTY.BOARD_NEAR;
  boardProbe.x = x;
  boardProbe.y = y;
  boardProbe.vx = boardProbe.vy = 0;
  keepInsideRink(boardProbe, target.radius, 0);
  return Math.hypot(boardProbe.x - x, boardProbe.y - y) > 0.01;
}

// A body check just knocked somebody down (landCheck in skaters.js)
function judgeCheck(hitter, target, closing, hadPuck) {
  if (!ruleOn('penalties') || game.phase !== 'live') return;
  if (closing >= PENALTY.BOARD_SPEED && wouldBoard(hitter, target)) {
    callFoul('boarding', hitter, target);
    return;
  }
  if (hadPuck || hitter.checkTarget !== target) return;                       // (he aimed at somebody else)
  if (game.time - target.hadPuckAt < PENALTY.JUST_HAD) return;                // he just had it
  const puck = game.puck;
  if (!puck.carrier && !puck.heldBy) {
    if (distance(puck, target) < PENALTY.NEAR_PUCK) return;                   // both want the loose puck
    if (game.passTarget === target && game.time < game.passLockUntil && distance(puck, target) < 2 * PENALTY.NEAR_PUCK) return;   // the pass is almost there
  }
  callFoul('interference', hitter, target);
}

// Is his stick going between the legs of the puck carrier, from behind?
function pokesFromBehind(s) {
  const carrier = game.puck.carrier;
  return !!carrier && carrier.team !== s.team && carrier.downTimer <= 0 && speedOf(carrier) >= PENALTY.TRIP_SPEED &&
    distance(s, carrier) <= PENALTY.TRIP_REACH && isBehind(carrier, s, PENALTY.TRIP_BEHIND);
}

// A poke check at the puck carrier just missed the puck (pokeNow in moves.js).
// Your stick stays out for a moment: it is only a foul when he was right
// behind him when you pressed AND still is now.
function judgePoke(s, carrier) {
  if (!ruleOn('penalties') || game.phase !== 'live') return;
  if (carrier !== game.puck.carrier || !s.pokeBehind || !pokesFromBehind(s)) return;
  // The stick takes his legs: down he goes, and the puck slides on
  const v = Math.max(0.01, speedOf(carrier));
  carrier.downTimer = PENALTY.TRIP_DOWN;
  carrier.downX = carrier.vx / v;
  carrier.downY = carrier.vy / v;
  carrier.windup = 0;
  carrier.burstTimer = 0;
  loosePuck();
  carrier.noPickupTimer = carrier.downTimer;
  callFoul('tripping', s, carrier);
}

// The referee's arm goes up
function callFoul(foul, s, victim) {
  if (s.box) return;
  // His team already waits for a penalty: one at a time
  if (game.delayed.some(function (c) { return c.team === s.team; })) return;
  const call = { foul: foul, team: s.team, skater: s, victim: victim, yours: s === game.controlled && !game.autoPlay };
  game.delayed.push(call);
  NHL.events.emit('foul', call);
}

// ---------------------------------------------------------------------
//  EVERY STEP while the puck is live (from updateReferee)
// ---------------------------------------------------------------------
function updatePenalties(dt) {
  if (!ruleOn('penalties')) {
    // Switched off in the middle of a match: everybody may come back
    if (game.delayed.length) game.delayed = [];
    for (const p of game.penalties.slice()) walkOut(p, dt);
    return;
  }
  const puck = game.puck;
  if (puck.carrier) puck.carrier.hadPuckAt = game.time;
  for (const p of game.penalties.slice()) {
    if (p.left > 0) {
      p.left -= dt;
      if (p.left <= 0) endMinor(p, 'time');
    }
    if (p.left <= 0) walkOut(p, dt);
  }
  // The team that made the foul has the puck (or both teams made one): stop
  if (!game.delayed.length) return;
  const holder = puck.carrier || puck.heldBy;
  if (game.delayed.length > 1 || (holder && holder.team === game.delayed[0].team)) penaltyWhistle();
}

function penaltyWhistle() {
  const call = game.delayed[game.delayed.length - 1];
  // Faceoff in the end of the team that made the foul (both teams: centre ice)
  const spot = game.delayed.length > 1 ? { x: 0, y: 0 } : endDot(call.team, game.puck.y);
  blowWhistle(call.foul, spot, { team: call.team, skater: call.skater, victim: call.victim, calls: game.delayed.slice(),
    served: boxFull(call), yours: call.yours });
}
// Two men in the box already: one of them serves this penalty after his own
function boxFull(call) {
  return !!call.skater.box || game.penalties.filter(function (p) { return p.team === call.team; }).length >= PENALTY.MOST;
}

// His time is up (or a goal against his team ended it): the next one starts, if any
function endMinor(p, why) {
  NHL.events.emit('penaltyEnd', { skater: p.skater, team: p.team, foul: p.foul, why: why });
  if (p.more.length) {
    p.foul = p.more.shift();
    p.left = PENALTY.TIME;
  } else {
    p.left = 0;
  }
}

// From the seat through the door onto the ice
function walkOut(p, dt) {
  p.left = 0;
  p.out += dt;
  const s = p.skater;
  const seat = penaltyBox(p.team, p.seat);
  const k = Math.min(1, p.out / PENALTY.WALK);
  const y = RINK.bottom - s.radius - 0.05;
  s.y = lerp(seat.y, y, k);
  // Somebody stands right at the door: he steps onto the ice beside him
  const taken = function (x) {
    return game.skaters.some(function (o) { return Math.hypot(o.x - x, o.y - y) < o.radius + s.radius; });
  };
  const aside = [0, 1.1, -1.1, 2.2, -2.2].find(function (d) { return !taken(seat.x + d); }) || 0;
  s.x += clamp(seat.x + aside - s.x, -5 * dt, 5 * dt);
  if (k < 1 || (taken(s.x) && p.out < PENALTY.WALK + 1)) return;
  freeMan(p);
  s.vy = -4;   // he jumps on
}

function freeMan(p) {
  const s = p.skater;
  game.penalties.splice(game.penalties.indexOf(p), 1);
  s.box = null;
  s.vx = s.vy = 0;
  s.thinkTimer = 0;
  s.markTarget = null;
  s.slotGuard = false;
  s.downTimer = 0;
  s.noPickupTimer = 0;
  resetMoves(s);
  countMen();
  NHL.events.emit('outOfBox', { skater: s, team: s.team });
}

// Where a man in the box is (seat 0 or 1), game metres
function penaltyBox(team, seat) {
  return { x: (team === 0 ? -1 : 1) * PENALTY.BOX_X + (seat ? 0.75 : -0.75), y: RINK.bottom + PENALTY.BOX_OUT };
}

// The man of this team who comes back first (or null)
function nextOutOfBox(team) {
  let best = null;
  for (const p of game.penalties) {
    if (p.team === team && (!best || p.left + p.more.length * PENALTY.TIME < best.left + best.more.length * PENALTY.TIME)) best = p;
  }
  return best;
}

// ---------------------------------------------------------------------
//  A GOAL (goalScored in puck.js)
// ---------------------------------------------------------------------
function penaltyGoal(team) {
  // They scored while the referee's arm was up: that penalty is cancelled
  game.delayed = game.delayed.filter(function (c) { return c.team === team; });
  // More men on the ice: the other team gets its man back
  if (manAdvantage(team) <= 0) return;
  const p = nextOutOfBox(1 - team);
  if (p && p.left > 0) endMinor(p, 'goal');
}

// ---------------------------------------------------------------------
//  A FACEOFF (lineUpForFaceoff in match.js): into the box, and out of it
// ---------------------------------------------------------------------
function settlePenalties() {
  if (!ruleOn('penalties')) {
    game.delayed = [];
    for (const p of game.penalties) p.left = 0;
  }
  for (const p of game.penalties.slice()) {
    if (p.left <= 0) freeMan(p);
  }
  for (const call of game.delayed) {
    if (boxFull(call)) {
      nextOutOfBox(call.team).more.push(call.foul);
      continue;
    }
    const s = call.skater;
    const p = { skater: s, team: s.team, foul: call.foul, left: PENALTY.TIME, more: [], out: 0, seat: 0 };
    if (game.penalties.some(function (q) { return q.team === s.team && q.seat === 0; })) p.seat = 1;
    game.penalties.push(p);
    s.box = p;
    NHL.events.emit('penalty', { skater: s, team: s.team, foul: call.foul, victim: call.victim });
  }
  if (game.delayed.length) {
    game.delayed = [];
    countMen();
  }
  for (const p of game.penalties) {
    const s = p.skater;
    const at = penaltyBox(p.team, p.seat);
    s.x = at.x;
    s.y = at.y;
    s.vx = s.vy = 0;
    s.moveX = s.moveY = 0;
    s.facing = -Math.PI / 2;   // he looks at the ice
    s.charging = false;
    s.charge = 0;
    s.changing = false;
    s.skid = 0;
    s.downTimer = s.checkTimer = s.offBalance = s.burstTimer = 0;
    resetMoves(s);
  }
}
