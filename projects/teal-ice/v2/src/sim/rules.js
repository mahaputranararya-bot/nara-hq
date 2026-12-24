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
//    When the referee stops play the match goes to the phase 'whistle':
//    everybody glides out, a message says why (ui/rulecards.js draws it),
//    and after a moment (or SPACE, or a click) they line up for a faceoff at
//    one of the red dots.
//
//    With a switch OFF nothing in here does anything: the match is exactly
//    the one without that rule.
//
//  Provides: RULES, RULE_NAMES, ruleOn, blowWhistle, updateWhistle,
//            goalieKeepsIt, endDot, neutralDot, faceoffPlaces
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
  GOALIE_ROOM: 2.0,     // a rival this close to a goalie who holds the puck (metres): he keeps it...
  GOALIE_WAIT: 0.4,     // ...and the referee blows after this moment (seconds)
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
// kind = what happened: 'goalie'... (the words are in ui/rulecards.js)
// spot = where the faceoff will be
// who  = more about it, for the message: { team, skater, goalie }
function blowWhistle(kind, spot, who) {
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
    s.vx *= 1 - 1.2 * dt;
    s.vy *= 1 - 1.2 * dt;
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
