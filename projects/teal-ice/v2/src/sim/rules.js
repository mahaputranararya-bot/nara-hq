// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/rules.js
// =====================================================================
//  What this file does:
//    The REFEREE: real NHL rules, each with its own switch
//    (Esc -> SETTINGS -> RULES, ui/rulecards.js):
//
//      GOALIE WHISTLE  a goalie holds the puck and a rival is close to him:
//                      play stops. (Nobody close: he passes on, as always.)
//                      Faceoff in his end. A loose puck is never whistled.
//
//      PENALTIES       (penalties.js) tripping, interference, boarding.
//
//      OFFSIDE         nobody may be over the blue line before the puck. When
//                      a team brings the puck in while one of them already is
//                      there, play goes on as long as he skates out first; it
//                      stops when his team touches the puck. Computer players
//                      wait at the line and time it. YOU are only to blame for
//                      your own skater, and only when you were warned first:
//                      never for a team-mate, never for a man you just got.
//
//    When the referee stops play the match goes to the phase 'whistle':
//    everybody glides out, a message says why (ui/rulecards.js draws it),
//    and after a moment (or SPACE, or a click) they line up for a faceoff at
//    one of the red dots.
//
//    With a switch OFF nothing in here does anything: the match is exactly
//    the one without that rule.
//
//  Provides: RULES, RULE_NAMES, ruleOn, blowWhistle, updateWhistle,
//            goalieKeepsIt, endDot, neutralDot, faceoffPlaces, updateReferee,
//            updateOffside, isOverLine, puckIsIn, teamHasIt, onsideSpeed,
//            offsideTeam
//  Needs:    CONFIG, RINK, GOALS, game, helpers, NHL.events, NHL.gameSettings,
//            teamPoint / uOf / vOf (tactics.js), updateSkaterPhysics, bump
//            (skaters.js), startFaceoff, FACEOFF_SPOTS (match.js), at run time
// =====================================================================

'use strict';

const RULES = {
  MESSAGE: 1.9,         // the message stays this long, then the faceoff (seconds)...
  MESSAGE_FIRST: 9,     // ...the first time ever longer: there is more to read (SPACE goes on)
  MESSAGE_MIN: 0.6,     // SPACE counts from here: you may still be pressing it for the shot
  // Goalie whistle
  GOALIE_ROOM: 1.6,     // a rival this close to a goalie who holds the puck (metres): he keeps it...
  GOALIE_WAIT: 0.4,     // ...and the referee blows after this moment (seconds)
  // Offside
  LINE_PUCK: 0.22,      // the puck is over the blue line this far past its middle (the line is 0.3 m wide)
  LINE_MAN: 1.0,        // a skater is over it when the middle of his body is this far past it: a metre of mercy
  LINE_WARN: 0.9,       // you skate over it before the puck within this time (seconds): a warning...
  LINE_WARNED: 0.55,    // ...and only after you could read it this long are you to blame
  LINE_STAY: 1.6,       // ...or when you just stay there with the warning on
  LINE_WAIT: 0.6,       // computer players wait this far before the line (metres)
  LINE_HOLD: 2.2,       // ...and slow down for it: this many metres per second for every metre left
  LINE_OUT: 7,          // over the line too early: they skate out this fast (metres per second)
};
const RULE_NAMES = ['goalie', 'offside', 'penalties'];

// Which messages were shown before (the browser remembers it, ui/rulecards.js).
// It only decides how long a message stays, never what happens in the match.
NHL.rulesTold = {};

function ruleOn(name) {
  const rules = NHL.gameSettings.rules;
  return !!rules && !!rules[name];
}

// ---------------------------------------------------------------------
//  The whistle
// ---------------------------------------------------------------------
// kind = what happened: 'goalie', 'offside' or the foul (the words are in ui/rulecards.js)
// spot = where the faceoff will be
// who  = more about it, for the message: { team, skater, goalie, victim, calls }
function blowWhistle(kind, spot, who) {
  // Play stops anyway: then the penalty that was waiting comes first
  if (game.delayed.length && !(who && who.calls)) { penaltyWhistle(); return; }
  const first = !NHL.rulesTold[kind];
  NHL.rulesTold[kind] = true;
  game.whistle = Object.assign({ kind: kind, spot: spot, first: first, age: 0, wait: first && !game.autoPlay ? RULES.MESSAGE_FIRST : RULES.MESSAGE }, who);
  game.phase = 'whistle';
  game.phaseTimer = game.whistle.wait;
  if (game.puck.carrier) loosePuck();
  game.puck.shotTimer = 0;
  for (const s of game.skaters) {
    s.charging = false;
    s.charge = 0;
    s.burstTimer = 0;
    s.checkTimer = 0;
    resetMoves(s);
  }
  NHL.events.emit('whistle', game.whistle);
}

// One step while play is stopped. Nobody plays: they glide, and nothing here
// uses random numbers or legs. So it never matters how long you read.
function updateWhistle(dt, cmd) {
  const w = game.whistle;
  const list = game.skaters;
  for (const s of list) {
    s.moveX = 0;
    s.moveY = 0;
    if (w.calls && !w.served && s.downTimer <= 0 && w.calls.some(function (c) { return c.skater === s; })) {
      aiSteer(s, penaltyBox(s.team, 0).x, RINK.bottom - s.radius, false);   // off to the penalty box
    } else {
      s.vx *= 1 - 1.2 * dt;
      s.vy *= 1 - 1.2 * dt;
    }
    updateSkaterPhysics(s, dt);
  }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) bump(list[i], list[j]);
  const puck = game.puck;
  if (!puck.heldBy) {
    puck.z = Math.max(0, puck.z - 3 * dt);
    puck.vx *= 1 - 4 * dt;
    puck.vy *= 1 - 4 * dt;
    puck.x += puck.vx * dt;
    puck.y += puck.vy * dt;
    keepInsideRink(puck, puck.radius, CONFIG.PUCK_BOARD_BOUNCE);
  }
  if (cmd.change) requestLineChange(0, 'both', true);   // done at the faceoff
  w.age += dt;
  game.phaseTimer -= dt;
  const skip = (cmd.skip || cmd.next) && w.age > RULES.MESSAGE_MIN;
  if (skip) game.shootUsed = true;   // this SPACE was for the message: no shot
  if (skip || game.phaseTimer <= 0) startFaceoff(w.spot);
}

// ---------------------------------------------------------------------
//  Faceoff dots
// ---------------------------------------------------------------------
// The dot in the end of this team, on the side where the puck is
function endDot(team, y) {
  const x = GOALS[team].lineX + GOALS[team].opens * RINK.endDotFromGoalLine;
  return { x: x, y: y < 0 ? -RINK.dotSideOffset : RINK.dotSideOffset };
}

// The dot just outside the zone this team attacks, on the side where the puck is
function neutralDot(team, y) {
  return { x: teamDir(team) * (TACTICS.BLUE_U - RINK.neutralDotFromBlueLine), y: y < 0 ? -RINK.dotSideOffset : RINK.dotSideOffset };
}

// Where everyone stands for a faceoff at a dot: places[team][i], in the order
// of team.lineup.skaters (LW, C, RW, LD, RD). No spot = centre ice.
function faceoffPlaces(spot) {
  if (!spot) return FACEOFF_SPOTS;
  return [0, 1].map(function (team) {
    const du = uOf(team, spot.x);
    const dv = vOf(team, spot.y);
    const side = dv < 0 ? -1 : 1;
    return LINEUP_ROLES.map(function (r) {
      const at = FACEOFF_LINEUP[r.role];
      let u = du + at.u;
      let v = dv + at.v;
      if (!r.forward && du > TACTICS.BLUE_U) {
        // In their end: our defence wait inside the blue line
        u = TACTICS.BLUE_U + 2;
        v = dv * 0.35 + at.v * 1.3;
      } else if (!r.forward && du < -TACTICS.BLUE_U) {
        // In our end: one behind the centre, one in front of our net
        const near = (at.v > 0 ? 1 : -1) === side;
        u = near ? du - 4.4 : du + 0.4;
        v = near ? dv - side * 2 : -side * 0.8;
      }
      return teamPoint(team, u, v);
    });
  });
}

// ---------------------------------------------------------------------
//  GOALIE WHISTLE
// ---------------------------------------------------------------------
// Called every step while goalie g holds the puck. A rival comes close: he
// keeps it, and the referee blows. Returns true when play was stopped.
function goalieKeepsIt(g) {
  if (!ruleOn('goalie') || game.phase !== 'live') return false;
  if (!g.keeps) {
    for (const s of game.skaters) {
      if (s.team !== g.team && !(s.downTimer > 0) && distance(s, g) < RULES.GOALIE_ROOM) g.keeps = s;
    }
  }
  if (!g.keeps || CONFIG.GOALIE_HOLD_TIME - g.holdTimer < RULES.GOALIE_WAIT) return false;
  blowWhistle('goalie', endDot(g.team, g.heldFrom), { team: g.team, goalie: g, skater: g.keeps });
  g.keeps = null;
  return true;
}

// ---------------------------------------------------------------------
//  Every step while the puck is live (from updateMatch)
// ---------------------------------------------------------------------
function updateReferee(dt) {
  updatePenalties(dt);   // (penalties.js)
  if (game.phase === 'live') updateOffside(dt);
}

// ---------------------------------------------------------------------
//  OFFSIDE
// ---------------------------------------------------------------------
// game.offside: is the puck in the zone each team attacks (in), and who went
// in before it (late)? you / warn / blame: your own skater, see watchYou.
function newOffside() {
  const u = [uOf(0, game.puck.x), uOf(1, game.puck.x)];
  return {
    in: [u[0] > TACTICS.BLUE_U + RULES.LINE_PUCK, u[1] > TACTICS.BLUE_U + RULES.LINE_PUCK],
    late: [[], []],
    u: u,
    you: null, warn: 0, blame: false,
  };
}

// The puck is in the zone this team attacks
function puckIsIn(team) {
  const o = game.offside;
  // (moved far since the referee last looked: only a faceoff or a test does that)
  if (!o || Math.abs(uOf(0, game.puck.x) - o.u[0]) > 3) return uOf(team, game.puck.x) > TACTICS.BLUE_U;
  return o.in[team];
}
// This skater is over the blue line he attacks
function isOverLine(s) {
  return uOf(s.team, s.x) > TACTICS.BLUE_U + RULES.LINE_MAN;
}
// This team has the puck, or touched it last
function teamHasIt(team) {
  const holder = game.puck.carrier || game.puck.heldBy;
  return holder ? holder.team === team : game.puck.lastTeam === team;
}
// Seconds until the puck is over the line this team attacks (Infinity: not coming)
function puckInTime(team) {
  const v = game.puck.vx * teamDir(team);
  return v < 0.5 ? Infinity : Math.max(0, TACTICS.BLUE_U + RULES.LINE_PUCK - uOf(team, game.puck.x)) / v;
}
// The team that is offside right now and must not touch the puck (-1 = nobody)
function offsideTeam() {
  const o = game.offside;
  return !o ? -1 : o.late[0].length ? 0 : o.late[1].length ? 1 : -1;
}

function updateOffside(dt) {
  if (!ruleOn('offside')) { game.offside = null; return; }
  if (!game.offside) game.offside = newOffside();
  const o = game.offside;
  const puck = game.puck;
  // The puck was put somewhere else (a faceoff, a test): look afresh
  if (Math.abs(uOf(0, puck.x) - o.u[0]) > 3) { game.offside = newOffside(); return; }
  o.u[0] = uOf(0, puck.x);
  watchYou(o, dt);
  for (let team = 0; team < 2; team++) {
    const u = uOf(team, puck.x) - TACTICS.BLUE_U;
    const was = o.in[team];
    o.in[team] = was ? u > -RULES.LINE_PUCK : u > RULES.LINE_PUCK;
    const late = o.late[team];
    if (!o.in[team]) { late.length = 0; continue; }
    // The puck just came in, and this team brought it: is somebody there already?
    // (The man with the puck never counts. The other team brought it in
    // itself: no offside.)
    if (!was && teamHasIt(team)) {
      for (const s of game.skaters) {
        if (s.team === team && s !== puck.carrier && isOverLine(s) && isToBlame(s)) late.push(s);
      }
    }
    // Back over the line, or not your man any more: forgiven
    for (let i = late.length - 1; i >= 0; i--) {
      if (!isOverLine(late[i]) || !isToBlame(late[i])) late.splice(i, 1);
    }
    if (late.length && puck.carrier && puck.carrier.team === team) {
      blowWhistle('offside', neutralDot(team, puck.y), { team: team, skater: late[0] });
      return;
    }
  }
}

// With a person playing, the computer team-mates are never a reason to stop
// play, and your own skater only when watchYou says so.
function isToBlame(s) {
  if (s.team === 1 || game.autoPlay) return true;
  return s === game.controlled && game.offside.blame;
}

// YOUR skater without the puck, on his way over the line before it: a warning
// first (ui/rulecards.js draws it). You are only to blame when you saw it for a
// while and went on. A new man (pass, E, the automatic switch) starts afresh.
function watchYou(o, dt) {
  const me = game.controlled;
  if (game.autoPlay || !me) { o.warn = 0; o.blame = false; return; }
  if (o.you !== me) { o.you = me; o.warn = 0; o.blame = false; }
  const puck = game.puck;
  const room = TACTICS.BLUE_U + RULES.LINE_MAN - uOf(0, me.x);
  let danger = false;
  if (!o.in[0] && puck.carrier !== me && teamHasIt(0) && me.downTimer <= 0 && !me.changing) {
    const mine = room <= 0 ? 0 : me.vx < 0.5 ? Infinity : room / me.vx;
    // A pass that gets to you before the line is no problem
    const toMe = game.passTarget === me && speedOf(puck) > 5 ? distance(me, puck) / speedOf(puck) : Infinity;
    danger = mine < RULES.LINE_WARN && mine < Math.min(puckInTime(0), toMe);
  }
  o.warn = danger ? o.warn + dt : Math.max(0, o.warn - 2 * dt);
  if (room > 0 || (o.in[0] && !o.late[0].length)) o.blame = false;
  else if (danger && !o.blame) o.blame = o.wasRoom > 0 ? o.warn > RULES.LINE_WARNED : o.warn > RULES.LINE_STAY;
  o.wasRoom = room;
}

// How fast may this computer skater go toward the net he attacks right now
// (metres per second)? He may not be over the blue line before the puck: he
// slows down so that he gets there together with it. Already over it: out!
function onsideSpeed(s) {
  if (!ruleOn('offside') || game.phase !== 'live' || !game.offside) return Infinity;
  const team = s.team;
  const o = game.offside;
  if (puckIsIn(team)) return o.late[team].indexOf(s) >= 0 ? -RULES.LINE_OUT : Infinity;
  if (!teamHasIt(team)) return Infinity;
  if (s === game.puck.carrier) {
    // He has it, but somebody is still in there: wait for him at the line
    for (const m of game.skaters) {
      if (m.team === team && m !== s && isOverLine(m)) return Math.max(0, TACTICS.BLUE_U - 0.4 - uOf(team, game.puck.x)) * RULES.LINE_HOLD;
    }
    return Infinity;
  }
  const room = TACTICS.BLUE_U - uOf(team, s.x);
  if (room < -0.3) return -RULES.LINE_OUT;
  const t = puckInTime(team);
  return Math.max((room + 0.3) / Math.max(t, 0.05), Math.max(0, room - RULES.LINE_WAIT) * RULES.LINE_HOLD);
}
