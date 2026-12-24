// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/tactics.js
// =====================================================================
//  What this file does:
//    The "coach" of each team in 5 vs 5: team shape, not just players.
//    Once per game step it decides, for each team:
//
//      1. WHO HAS THE PUCK? (the team "mode")
//           'attack'  - one of us carries it (or our goalie holds it)
//           'defend'  - one of them carries it (or their goalie holds it)
//           'loose'   - nobody has it (a pass, a shot, a rebound...)
//
//      2. WHO PRESSES? Exactly ONE player chases the puck carrier or the
//         loose puck: the one who can get there first. The job only
//         moves to someone else if they are clearly closer
//         (PRESS_MARGIN), so it doesn't flicker back and forth. For the
//         Sharks, YOU are the presser (the computer leaves the puck to you).
//
//      3. WHO MARKS WHOM? Without the puck, each other player picks one
//         attacker to stay with (between that attacker and our net, and a
//         little into the passing lane). Defence take the attackers near
//         our net; forwards take the ones further out (the "points").
//         When the puck is in our zone, the defenceman nearest our net
//         guards the slot instead (in front of the net, facing the puck).
//
//      4. WHERE SHOULD EVERYONE STAND? positionSpot() gives each player a
//         spot that depends on their position (LW, C, RW, LD, RD):
//           with the puck:    defence hold the blue line (or stay behind
//                             the play), forwards spread out in lanes ahead
//                             of the puck, and one forward goes to the net;
//           without the puck: mark your attacker, or cover the slot.
//         The STRATEGY setting changes this shape (STRATEGIES below).
//         And never more than 2 of a team near the puck (except in a
//         scramble in front of a net).
//
//      5. WHO IS THE BEST PASS? bestPassTarget() scores every teammate:
//         is the passing lane free, is the receiver open, is it forward,
//         is it a good scoring spot? Used by computer passes, by YOUR
//         E key (it prefers teammates in the direction you're facing),
//         and by goalies clearing the puck.
//
//  TEAM-RELATIVE DIRECTIONS ("u" and "v")
//    Each team attacks a different way, so the coach thinks in the team's
//    own directions:  u = metres from centre ice toward the goal WE attack
//    (negative = our own end),  v = metres toward OUR left side.
//    teamPoint(team, u, v) turns them back into rink x / y.
//
//  Provides: TACTICS, teamDir, uOf, vOf, teamPoint, roleOf, makePlan,
//            resetPlans, updateTactics, possessionMode, looseIsOurs,
//            pressCost, markSpot, slotSpot, positionSpot, getOpenSpot,
//            shotQuality, passValue, bestPassTarget, passSpeedFor,
//            chooseHelper, chooseRunners, trapSpot, STRATEGIES,
//            strategyNameOf, strategyOf
//  Needs:    CONFIG, RINK, GOALS, game, helpers, LINEUP_ROLES (teams.js),
//            keepInsideRink (rink.js)
// =====================================================================

'use strict';

const TACTICS = {
  PRESS_MARGIN: 2.5,     // another skater must be this many metres "closer" to take over pressing
  PRESS_MIN_TIME: 0.4,   // ...and the presser keeps the job at least this many seconds
  MARK_EVERY: 0.3,       // seconds between re-deciding who marks whom
  MARK_KEEP_BONUS: 2.5,  // keep the same marking pairs unless a new pair is this much better (metres)
  CROWD_RADIUS: 5,       // "near the puck" means closer than this (metres)
  SCRAMBLE_RADIUS: 7,    // a puck this close to a net is a scramble: crowding is allowed there
  SPACE: 4,              // team-mates closer than this give way to each other (ai.js keepSpace)...
  SPACE_PUSH: 3,         // ...by this many metres for every metre too close
  HELP_BEATEN: 7,        // the second man: a player already beaten counts as this much farther (metres)
  CHASE_FROM: -2,        // ATTACK: two players chase the carrier from here up the ice (u, metres)
  RUSH_SPEED: 3,         // the puck carrier comes at our net faster than this: a RUSH
  LANE_CLEAR: 1.9,       // a passing lane is open if no opponent is closer than this to it (metres).
                         // A stick reaches about 2 m from a skater's middle, so less would get picked off.
  // Landmarks in team-relative u (metres from centre ice toward the goal we attack)
  BLUE_U: RINK.blueLineFromCentre,                    // 7.62: the blue line we attack over
  GOAL_U: RINK.length / 2 - RINK.goalLineFromEnd,     // 27.13: the goal line we shoot at
};

// +1 if this team attacks to the right (+x), -1 if to the left
function teamDir(team) {
  return team === 0 ? 1 : -1;
}
function uOf(team, x) {
  return x * teamDir(team);
}
function vOf(team, y) {
  return -y * teamDir(team);
}
function teamPoint(team, u, v) {
  return { x: u * teamDir(team), y: -v * teamDir(team) };
}

// The position info of a skater: { role, forward, lane } (see LINEUP_ROLES)
function roleOf(s) {
  return s.roleInfo;
}

// ---------------------------------------------------------------------
//  THE TEAM PLAN (one per team, updated every step)
// ---------------------------------------------------------------------
function makePlan() {
  return { mode: 'loose', presser: null, pressSince: 0, markTimer: 0, helper: null, helpSince: 0, cheater: null, joiner: null };
}

function resetPlans() {
  game.plans = [makePlan(), makePlan()];
  for (const s of game.skaters) s.markTarget = null;
}

function updateTactics(dt) {
  for (let team = 0; team < 2; team++) {
    const plan = game.plans[team];
    plan.mode = possessionMode(team);
    choosePresser(plan, team);
    chooseHelper(plan, team);
    chooseRunners(plan, team);
    plan.markTimer -= dt;
    if (plan.markTimer <= 0) {
      plan.markTimer = TACTICS.MARK_EVERY;
      assignMarks(plan, team);
    }
  }
}

function possessionMode(team) {
  const puck = game.puck;
  const holder = puck.carrier || puck.heldBy;
  if (holder) return holder.team === team ? 'attack' : 'defend';
  return 'loose';
}

// A loose puck is "ours" if we touched it last (our pass, our shot, our poke)
function looseIsOurs(team) {
  return game.puck.lastTeam === team;
}

// ---------------------------------------------------------------------
//  WHO PRESSES
// ---------------------------------------------------------------------
function setPresser(plan, s) {
  if (plan.presser === s) return;
  plan.presser = s;
  plan.pressSince = game.time;
}

function choosePresser(plan, team) {
  const puck = game.puck;
  // A goalie holds the puck: nobody can take it, so nobody presses
  if (puck.heldBy) { setPresser(plan, null); return; }
  // We carry it ourselves: no presser needed
  if (puck.carrier && puck.carrier.team === team) { setPresser(plan, null); return; }
  // A pass to one of us is on its way: the receiver goes to get it
  const receiver = game.passTarget;
  if (!puck.carrier && receiver && receiver.team === team && game.time < game.passLockUntil) {
    setPresser(plan, receiver);
    return;
  }
  // The Sharks with a human playing: YOU are the presser. The computer
  // teammates keep their shape and leave the puck to you (the control
  // switch always gives you the Sharks skater nearest the puck).
  if (team === 0 && !game.autoPlay && game.controlled) {
    setPresser(plan, game.controlled);
    return;
  }
  // Otherwise: whoever gets there first, with hysteresis (no flicker)
  let best = null;
  let bestCost = Infinity;
  for (const s of game.skaters) {
    if (s.team !== team) continue;
    const cost = pressCost(s, team);
    if (cost < bestCost) {
      best = s;
      bestCost = cost;
    }
  }
  const current = plan.presser;
  if (current && current.team === team && current !== best) {
    const tooSoon = game.time - plan.pressSince < TACTICS.PRESS_MIN_TIME;
    if (tooSoon || pressCost(current, team) < bestCost + TACTICS.PRESS_MARGIN) return;
  }
  setPresser(plan, best);
}

// A SECOND player on the puck carrier:
//   - ATTACK strategy: always, in the other team's half (two chasers);
//   - when the presser (YOU, for the Sharks) is beaten or far away, the
//     best placed team-mate steps up, so you never defend alone.
function chooseHelper(plan, team) {
  const carrier = game.puck.carrier;
  const p = plan.presser;
  let need = false;
  if (carrier && carrier.team !== team && p) {
    const goal = GOALS[team];
    const beaten = Math.hypot(p.x - goal.lineX, p.y - RINK.cy) > Math.hypot(carrier.x - goal.lineX, carrier.y - RINK.cy) + 0.8;
    need = beaten || distance(p, carrier) > 5.5 || p.downTimer > 0 ||
      (strategyOf(team).chasers > 1 && uOf(team, carrier.x) > TACTICS.CHASE_FROM);
  }
  // ATTACK: two go for a loose puck in their half (not for our own pass)
  const free = !carrier && !game.puck.heldBy && p && strategyOf(team).loose;
  if (free && uOf(team, game.puck.x) > 0 && !(game.passTarget && game.passTarget.team === team && game.time < game.passLockUntil)) need = true;
  // DEFEND: only one player goes after the puck outside our half, the rest fall back
  if (need && strategyOf(team).trap && carrier && uOf(team, carrier.x) > 0) need = false;
  if (!need) {
    if (plan.helper && game.time - plan.helpSince > 0.6) plan.helper = null;
    return;
  }
  if (plan.helper && plan.helper !== p && plan.helper.downTimer <= 0 && !plan.helper.changing && game.time - plan.helpSince < 0.6) return;
  let best = null;
  let bestCost = Infinity;
  for (const s of game.skaters) {
    if (s.team !== team || s === p || s.slotGuard) continue;
    // Someone still in front of the carrier is worth much more than another
    // player chasing him from behind
    const cost = pressCost(s, team) - (s === plan.helper ? 1.5 : 0) + (!carrier || isGoalSide(s, carrier) ? 0 : TACTICS.HELP_BEATEN);
    if (cost < bestCost) {
      best = s;
      bestCost = cost;
    }
  }
  if (best !== plan.helper) plan.helpSince = game.time;
  plan.helper = best;
}

// ATTACK strategy, and some rival styles (styles.js: WALL, RUSHERS):
//   cheater = while defending, the forward farthest up the ice waits near
//             the red line for a long pass (so we defend with one less);
//   joiner  = on our rush, one defenceman skates up as an extra attacker.
function chooseRunners(plan, team) {
  const st = strategyOf(team);
  plan.cheater = null;
  plan.joiner = null;
  if (!st.cheat && !st.join) return;
  let best = -Infinity;
  for (const s of game.skaters) {
    if (s.team !== team || s === plan.presser || s === plan.helper || s === game.puck.carrier) continue;
    const u = uOf(team, s.x);
    if (st.cheat && plan.mode === 'defend' && roleOf(s).forward && u > best) {
      best = u;
      plan.cheater = s;
    }
    if (st.join && plan.mode === 'attack' && !roleOf(s).forward && u > best) {
      best = u;
      plan.joiner = s;
    }
  }
}

// How "far" a skater is from pressing the puck (smaller = better).
// It is the distance, made smaller if already skating toward the puck,
// and bigger for a skater who is already beaten (on the wrong side of the
// carrier) or for a defenceman far up the ice.
function pressCost(s, team) {
  const puck = game.puck;
  const target = puck.carrier || puck;
  const dx = target.x - s.x;
  const dy = target.y - s.y;
  const d = Math.hypot(dx, dy);
  let cost = d;
  if (s.downTimer > 0 || s.changing) cost += 20;   // knocked down, or going to the bench: let someone else go
  if (d > 0.01) cost -= ((s.vx * dx + s.vy * dy) / d) * 0.25;   // closing speed helps
  if (puck.carrier && uOf(team, s.x) > uOf(team, target.x) + 1) cost += 3;
  if (!roleOf(s).forward && uOf(team, target.x) > TACTICS.BLUE_U) cost += 4;
  return cost;
}

// ---------------------------------------------------------------------
//  WHO MARKS WHOM
// ---------------------------------------------------------------------
// Pairs every free player of ours with one attacker. Cheapest pairs are
// picked first ("greedy"); pairs that already existed get a bonus so the
// marking doesn't keep swapping.
function assignMarks(plan, team) {
  const puck = game.puck;
  const mine = [];
  const theirs = [];
  let nearestTheirs = null;
  if (plan.mode === 'loose') {
    // The opponent nearest a loose puck is left to our presser
    let best = Infinity;
    for (const o of game.skaters) {
      if (o.team === team) continue;
      const d = distance(o, puck);
      if (d < best) { best = d; nearestTheirs = o; }
    }
  }
  for (const s of game.skaters) {
    if (s.team === team) {
      if (s !== plan.presser && s !== plan.helper && s !== plan.cheater) mine.push(s);
      else { s.markTarget = null; s.slotGuard = false; }
    } else if (s !== puck.carrier && s !== nearestTheirs) {
      theirs.push(s);
    }
  }
  for (const s of mine) s.slotGuard = false;
  if (plan.mode === 'attack') {
    for (const s of mine) s.markTarget = null;
    return;
  }
  // The puck is in our zone: the defenceman nearest our net guards the
  // slot (the dangerous area right in front of it) instead of marking
  const guard = puckInOurZone(team) ? nearestDefenceToNet(mine, team) : mustCover(plan, team) ? lastFreeMan(mine, team) : null;
  if (guard) {
    guard.slotGuard = true;
    guard.markTarget = null;
  }
  const pairs = [];
  for (const d of mine) {
    if (d === guard) continue;
    for (const a of theirs) {
      const spot = markSpot(d, a);
      let cost = Math.hypot(spot.x - d.x, spot.y - d.y);
      const attackerDeep = uOf(team, a.x) < -TACTICS.BLUE_U;   // attacker inside our zone
      if (!roleOf(d).forward) cost += attackerDeep ? -3 : 3;   // defence take the deep attackers
      else if (!roleOf(a).forward) cost -= 1.5;                // forwards take their defence (the points)
      if (d.markTarget === a) cost -= TACTICS.MARK_KEEP_BONUS;
      pairs.push({ d: d, a: a, cost: cost });
    }
  }
  pairs.sort(function (p, q) { return p.cost - q.cost; });
  const takenD = [];
  const takenA = [];
  for (const p of pairs) {
    if (takenD.indexOf(p.d) >= 0 || takenA.indexOf(p.a) >= 0) continue;
    p.d.markTarget = p.a;
    takenD.push(p.d);
    takenA.push(p.a);
  }
  for (const d of mine) {
    if (takenD.indexOf(d) < 0) d.markTarget = null;
  }
}

// Must somebody guard the way to our net already, before the puck is in our
// zone? Yes when the puck carrier rushes at us: our last man backs up and
// stays in front of him (he used to skate at him and got passed). And for
// your team also when YOUR skater is a defenceman, or already beaten.
function mustCover(plan, team) {
  const c = game.puck.carrier;
  if (!c || c.team === team) return false;
  if (isRush(team, c)) return true;
  if (team !== 0 || game.autoPlay) return false;
  const p = plan.presser;
  return !!p && (!roleOf(p).forward || !isGoalSide(p, c));
}
// Does this puck carrier come at our net with speed?
function isRush(team, carrier) {
  return -carrier.vx * teamDir(team) > TACTICS.RUSH_SPEED;
}
function lastFreeMan(list, team) {
  let best = null;
  for (const s of list) {
    if (s.downTimer > 0 || s.changing) continue;
    if (!best || uOf(team, s.x) < uOf(team, best.x)) best = s;
  }
  return best;
}

function puckInOurZone(team) {
  return uOf(team, game.puck.x) < -TACTICS.BLUE_U;
}

function nearestDefenceToNet(list, team) {
  const goal = GOALS[team];
  let best = null;
  let bestDist = Infinity;
  for (const s of list) {
    if (roleOf(s).forward) continue;
    const d = Math.hypot(s.x - goal.lineX, s.y - RINK.cy);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

// The slot guard stands on the line from our net to the puck, a few
// metres out (never in the goalie's crease): shots and drives to the net
// have to go through them.
function slotSpot(s) {
  const goal = GOALS[s.team];
  const puck = game.puck;
  const dx = puck.x - goal.lineX;
  const dy = puck.y - RINK.cy;
  const d = Math.hypot(dx, dy) || 1;
  const out = clamp(d * 0.45, 2.6, puckInOurZone(s.team) ? 6 : 14);
  return { x: goal.lineX + (dx / d) * out, y: RINK.cy + (dy / d) * out };
}

// Where to stand to mark attacker "a": goal side of them (between them and
// our net), closer when they are near our net, and leaning a little into
// the passing lane from the puck to them.
function markSpot(d, a) {
  const team = d.team;
  const goal = GOALS[team];   // the net we defend
  const puck = game.puck;
  const ax = a.x + a.vx * 0.3;   // where they will be in a moment
  const ay = a.y + a.vy * 0.3;
  const toNetX = goal.lineX - ax;
  const toNetY = RINK.cy - ay;
  const netDist = Math.hypot(toNetX, toNetY) || 1;
  const gap = clamp(netDist * 0.12, 1.2, 3.0);
  let x = ax + (toNetX / netDist) * gap;
  let y = ay + (toNetY / netDist) * gap;
  // Lean into the passing lane (a quarter of the way from them to the puck)
  const laneX = lerp(ax, puck.x, 0.25);
  const laneY = lerp(ay, puck.y, 0.25);
  x = lerp(x, laneX, 0.3);
  y = lerp(y, laneY, 0.3);
  // Defence never follow an attacker deep into the other team's end
  if (!roleOf(d).forward) {
    const u = Math.min(uOf(team, x), TACTICS.BLUE_U + 1.5);
    x = u * teamDir(team);
  }
  return { x: x, y: y };
}

// ---------------------------------------------------------------------
//  WHERE TO STAND
// ---------------------------------------------------------------------
// (waiting for the puck: just before the blue line, for the offside rule, rules.js)
const T_LINE = TACTICS.BLUE_U - 1;
// The spot for a skater who is not carrying and not pressing.
function positionSpot(s) {
  const team = s.team;
  const plan = game.plans[team];
  const puck = game.puck;
  let spot;
  if (plan.mode === 'attack' || (plan.mode === 'loose' && looseIsOurs(team))) {
    spot = attackSpot(s, puck.carrier || puck.heldBy || puck);
  } else if (s === plan.cheater && uOf(team, puck.x) < 0) {
    // Waiting up the ice, on the side away from the puck
    // (with the offside rule: not past the blue line)
    const wait = ruleOn('offside') ? Math.min(strategyOf(team).wait, T_LINE) : strategyOf(team).wait;
    return teamPoint(team, wait, (vOf(team, puck.y) > 0 ? -1 : 1) * 6);
  } else if (strategyOf(team).box && puckInOurZone(team)) {
    return boxSpot(s);
  } else if (s.slotGuard) {
    return slotSpot(s);
  } else if (strategyOf(team).trap && !(s.markTarget && puckInOurZone(team))) {
    return trapSpot(s);
  } else if (s.markTarget) {
    spot = markSpot(s, s.markTarget);
  } else {
    spot = coverSpot(s);
  }
  return keepAwayFromPuck(s, spot);
}

// ---------------------------------------------------------------------
//  STRATEGY (pause menu -> LINES & STRATEGY)
// ---------------------------------------------------------------------
// Three real ways to play, each with a price:
//   ATTACK    two players hunt the puck carrier in their half and poke
//             boldly, two go for loose pucks there, a second man comes to
//             the net for rebounds, the defence come in off the blue line
//             and one joins the rush, and one forward waits up the ice.
//             More goals... for both teams: beaten hunters don't race
//             back, and everybody tires faster. Best when you are behind.
//   DEFEND    one player chases, the others fall back into two lines
//             between the puck and our net and block more shots; on the
//             attack only two go deep.
//             Few chances for them... and few for you.
//   BALANCED  in between.
// The rival's coach reacts too: behind late in the match he plays ATTACK,
// protecting a lead he plays DEFEND.
//   (pinch = metres the defence stand inside the blue line; chasers,
//   cheat, join, trap, high = who goes where; block = how often they block
//   shots; bold = how often they try a poke; legs = how fast they tire;
//   loose = two go for a loose puck; crash = a second man at the net;
//   hunt = a beaten second chaser keeps chasing; wait = how far past the
//   red line the waiting forward stands, in metres)
const STRATEGIES = {
  balanced: { pinch: 0,    chasers: 1, cheat: false, join: false, trap: false, high: false, block: 1,   bold: 1, legs: 1 },
  attack:   { pinch: 6,    chasers: 2, cheat: true,  join: true,  trap: false, high: false, block: 0.7, bold: 3, legs: 1.6, loose: true, crash: true, hunt: true, wait: 9 },
  defend:   { pinch: -1.8, chasers: 1, cheat: false, join: false, trap: true,  high: true,  block: 1.2, bold: 1, legs: 1 },
};
// With more or fewer men on the ice (penalties.js) both teams do this,
// whatever the strategy is:
//   powerPlay  the defence come in, pass until somebody is free (ai.js aiPowerPlay);
//   short      a box in front of our net (nobody follows an attacker out of
//              it), one chaser, block shots, and clear the puck down the ice.
const SPECIAL = {
  powerPlay: { pinch: 5,  chasers: 2, cheat: false, join: false, trap: false, high: false, block: 1,   bold: 1.3, legs: 1, loose: true, powerPlay: true },
  short:     { pinch: -3, chasers: 1, cheat: false, join: false, trap: true,  high: true,  block: 1.5, bold: 0.5, legs: 1, box: true },
};
const RIVAL_LATE = 50;   // the rival's coach changes his plan in the last seconds of the last period

function strategyNameOf(team) {
  if (team === 0) return STRATEGIES[NHL.gameSettings.strategy] ? NHL.gameSettings.strategy : 'balanced';
  if (NHL.gameSettings.rivalStrategy) return NHL.gameSettings.rivalStrategy;   // (tests)
  const late = game.period >= CONFIG.NUM_PERIODS && !game.overtime && game.clock < RIVAL_LATE;
  if (!late || game.score[0] === game.score[1]) return 'balanced';
  return game.score[1] < game.score[0] ? 'attack' : 'defend';
}
function strategyOf(team) {
  // Somebody is in the penalty box: both coaches have a plan for that
  const more = manAdvantage(team);
  if (more) return more > 0 ? SPECIAL.powerPlay : SPECIAL.short;
  const name = strategyNameOf(team);
  // A rival has its own way to play BALANCED (its style, styles.js)
  if (team === 1 && name === 'balanced') return stylePlan();
  return STRATEGIES[name];
}
// (put together once per rival, not every time somebody asks)
const stylePlans = {};
function stylePlan() {
  const key = game.teams[1] ? game.teams[1].style : '';
  if (!stylePlans[key]) stylePlans[key] = Object.assign({}, STRATEGIES.balanced, styleOf(1).plan);
  return stylePlans[key];
}

// DEFEND strategy (and the WALL style): two lines between the puck and our net. Forwards in the
// first line, defence in the second. (In our own end they mark as usual.)
function trapSpot(s) {
  const team = s.team;
  const role = roleOf(s);
  const pu = uOf(team, game.puck.x);
  const pv = vOf(team, game.puck.y);
  if (pu < -TACTICS.BLUE_U) {   // in our end with nobody to mark: near the slot
    return teamPoint(team, -TACTICS.GOAL_U + (role.forward ? 9.5 : 4.5), role.lane * (role.forward ? 3.8 : 2.2) + pv * 0.3);
  }
  if (role.forward) return teamPoint(team, clamp(pu - 6, -13, 4), role.lane * 5.5 + pv * 0.25);
  return teamPoint(team, clamp(pu - 13, -19, -6), role.lane * 3.5 + pv * 0.25);
}

// One man short, in our own end: a box in front of our net that slides with
// the puck: the defence low, the forwards high.
function boxSpot(s) {
  const role = roleOf(s);
  const P = PENALTY;
  const pv = clamp(vOf(s.team, game.puck.y), -9, 9);
  const lane = role.lane || (pv > 0 ? 1 : -1);   // (the centre: on the side of the puck)
  if (role.forward) return teamPoint(s.team, -TACTICS.GOAL_U + P.BOX_HIGH, lane * P.BOX_WIDE + pv * 0.3);
  return teamPoint(s.team, -TACTICS.GOAL_U + P.BOX_LOW, lane * (P.BOX_WIDE - 1) + pv * 0.2);
}

// Is this skater the forward who goes to the front of the net?
// The centre, unless the centre has the puck: then the winger on the
// side away from the puck.
function isNetFront(s, holder) {
  if (!roleOf(s).forward) return false;
  const holderRole = holder && holder.roleInfo ? holder.roleInfo.role : '';
  if (holderRole !== 'C') return roleOf(s).role === 'C';
  const puckSide = vOf(s.team, holder.y) >= 0 ? 1 : -1;
  return roleOf(s).lane === -puckSide;
}

// Our team has the puck (or it is our loose puck): spread out.
function attackSpot(s, holder) {
  const team = s.team;
  const role = roleOf(s);
  const T = TACTICS;
  const hu = uOf(team, holder.x);
  const hv = vOf(team, holder.y);
  const holderRole = holder.roleInfo || null;
  const st = strategyOf(team);
  let u;
  let v;
  if (s === game.plans[team].joiner && hu > -T.BLUE_U) {
    // ATTACK: this defenceman joins the rush through the middle lane
    u = Math.min(hu + 1, T.GOAL_U - 8);
    v = role.lane * 2.5 - hv * 0.3;
    return teamPoint(team, u, v);
  }
  if (!role.forward) {
    if (holderRole && !holderRole.forward && holder !== s) {
      // My defence partner has it: stay back and cover the middle
      u = clamp(hu - 6, -24, T.BLUE_U - 1);
      v = role.lane * 2 + hv * 0.3;
    } else if (hu > T.BLUE_U) {
      // In their zone: hold the blue line, at "the point". ATTACK pinches
      // the defence in deeper, DEFEND keeps them outside the line.
      // (With the offside rule a step farther in: when the puck comes back over
      // the line everybody has to skate out.)
      u = T.BLUE_U + (ruleOn('offside') ? Math.max(2.4, 1.4 + st.pinch) : 1.4 + st.pinch);
      v = role.lane * (st.pinch > 0 ? 5 : 6.5) + hv * 0.2;
    } else {
      // Further back: stay behind the play, wide near our own net
      u = clamp(hu - 7 + st.pinch * 0.5, -24, T.BLUE_U - 1);
      v = role.lane * (hu < -15 ? 8.5 : 5.5);
    }
  } else if (hu > T.BLUE_U) {
    // Forwards in their zone: one to the net, the others to the circles
    if (isNetFront(s, holder)) {
      // Right in front of the goalie, on the line from the puck: he can't
      // see the shot (a screen), and tips and rebounds are yours
      const far = Math.hypot(T.GOAL_U - hu, hv);
      const out = Math.min(2.7, far * 0.4);
      u = T.GOAL_U - out * Math.max(0.75, (T.GOAL_U - hu) / far);
      v = hv / far * out + (far < 8 ? (hv > 0 ? -1.2 : 1.2) : 0);   // puck close: slide to the far post
    } else if (st.crash && Math.hypot(T.GOAL_U - hu, hv) < 17) {
      // ATTACK: a second man for the rebounds. The puck far out: he waits
      // at the far post. The puck close: he comes in through the slot
      const near = Math.hypot(T.GOAL_U - hu, hv) < 8;
      u = T.GOAL_U - (near ? 6.5 : 3.6);
      v = (hv > 0 ? -1 : 1) * (near ? 1.5 : 2.8);
    } else if (st.high) {
      // DEFEND: only the puck carrier and the net-front forward go deep;
      // this one stays high, ready to skate back
      u = T.BLUE_U + 3.5;
      v = role.lane * 4;
    } else {
      u = T.GOAL_U - 8.5;
      v = (role.lane !== 0 ? role.lane : (hv >= 0 ? -1 : 1)) * 7;
    }
  } else if (hu < -12) {
    // Breaking out of our own end: wingers wide on the boards, centre low in the middle
    if (role.lane !== 0) {
      u = -15;
      v = role.lane * 10.5;
    } else {
      u = clamp(hu + 6, -18, -8);
      v = hv * 0.3;
    }
  } else {
    // Through the middle of the rink: lanes ahead of the puck (DEFEND: level
    // with it, so there are fewer long passes but nobody is caught ahead)
    u = Math.min(hu + (st.high ? 1.5 : 8), T.GOAL_U - 6);
    v = role.lane !== 0 ? role.lane * 7.5 : hv * 0.3;
  }
  return teamPoint(team, u, v);
}

// Nobody to mark: stand between the puck and our net, about a third of
// the way out (defence a bit deeper, in the slot), out of the crease.
function coverSpot(s) {
  const goal = GOALS[s.team];
  const puck = game.puck;
  const share = roleOf(s).forward ? 0.45 : 0.3;
  let x = lerp(goal.lineX, puck.x, share);
  const y = lerp(RINK.cy, puck.y, share) + roleOf(s).lane * -teamDir(s.team) * 1.5;
  if ((x - goal.lineX) * goal.opens < 4.15) x = goal.lineX + goal.opens * 4.15;
  return { x: x, y: y };
}

// At most 2 players of a team near the puck: the presser (or carrier)
// plus the one teammate already closest. Anyone else's spot is pushed
// out to just beyond CROWD_RADIUS. In front of a net (a scramble) the
// rule is off.
function keepAwayFromPuck(s, spot) {
  const T = TACTICS;
  const puck = game.puck;
  for (const goal of GOALS) {
    if (Math.hypot(puck.x - goal.lineX, puck.y - RINK.cy) < T.SCRAMBLE_RADIUS) return spot;
  }
  if (Math.hypot(spot.x - puck.x, spot.y - puck.y) >= T.CROWD_RADIUS) return spot;
  const plan = game.plans[s.team];
  const myDist = distance(s, puck);
  for (const o of game.skaters) {
    if (o.team !== s.team || o === s || o === plan.presser || o === puck.carrier) continue;
    if (distance(o, puck) < Math.min(myDist, T.CROWD_RADIUS)) {
      // Someone else is already the "second" player near the puck: back off
      let dx = spot.x - puck.x;
      let dy = spot.y - puck.y;
      let d = Math.hypot(dx, dy);
      if (d < 0.01) {
        dx = s.x - puck.x;
        dy = s.y - puck.y;
        d = Math.hypot(dx, dy) || 1;
      }
      const r = T.CROWD_RADIUS + 0.5;
      return { x: puck.x + (dx / d) * r, y: puck.y + (dy / d) * r };
    }
  }
  return spot;
}

// A teammate has the puck: look around the spot for a place where a pass
// can reach us (open lane) and nobody is too close. Tries 7 places.
const GET_OPEN_TRIES = [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5], [2, 2], [-2, -2]];
function getOpenSpot(s, spot, carrier) {
  let best = spot;
  let bestScore = -Infinity;
  for (const t of GET_OPEN_TRIES) {
    const p = { x: spot.x + t[0], y: spot.y + t[1] };
    if (Math.abs(p.x) > RINK.length / 2 - 4 || Math.abs(p.y) > RINK.width / 2 - 1.2) continue;
    const lane = laneRoom(s.team, carrier, p);
    const room = nearestOpponentTo(s.team, p);
    const score = Math.min(lane, 3) + Math.min(room, 5) * 0.6 - Math.hypot(t[0], t[1]) * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

// ---------------------------------------------------------------------
//  PASSING: who is the best pass?
// ---------------------------------------------------------------------
// How good a spot is for scoring, from 0 (no chance) to 1 (right in the
// slot): closer is better, and straight in front is better than from the side.
function shotQuality(team, x, y) {
  const goal = GOALS[1 - team];   // the goal this team attacks
  const front = (x - goal.lineX) * goal.opens;
  if (front < 0.5) return 0;
  const dist = Math.hypot(front, y - RINK.cy);
  return clamp(1 - dist / 22, 0, 1) * (front / dist);
}

// How far the nearest opponent (skater or goalie) is from the passing
// lane between two points. The first 0.9 m of the lane is skipped: a
// defender right next to the passer can't block a pass that has already left.
function laneRoom(team, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const skip = Math.min(0.9, len * 0.5);
  const start = { x: from.x + (dx / len) * skip, y: from.y + (dy / len) * skip };
  let room = Infinity;
  for (const o of game.skaters) {
    if (o.team !== team) room = Math.min(room, distanceToSegment(o, start, to));
  }
  room = Math.min(room, distanceToSegment(game.goalies[1 - team], start, to));
  return room;
}

function nearestOpponentTo(team, p) {
  let best = Infinity;
  for (const o of game.skaters) {
    if (o.team !== team) best = Math.min(best, Math.hypot(o.x - p.x, o.y - p.y));
  }
  return best;
}

// The pass speed for a pass of d metres (used by passPuck in puck.js too)
function passSpeedFor(d) {
  return clamp(15.5 + d * 1.1, CONFIG.PASS_MIN_SPEED, CONFIG.PASS_MAX_SPEED);
}

// How good a pass from the puck to receiver r would be.
function passValue(team, r) {
  const puck = game.puck;
  const d0 = distance(puck, r);
  const lead = (d0 / passSpeedFor(d0)) * CONFIG.PASS_LEAD;
  const to = { x: r.x + r.vx * lead, y: r.y + r.vy * lead };
  const dist = Math.hypot(to.x - puck.x, to.y - puck.y);
  const lane = laneRoom(team, puck, to);
  const open = nearestOpponentTo(team, to);
  const progress = uOf(team, to.x) - uOf(team, puck.x);
  const quality = shotQuality(team, to.x, to.y);
  let score = Math.min(lane, 3) * 0.8 + Math.min(open, 6) * 0.5 + clamp(progress, -10, 15) * 0.12 + quality * 4;
  if (dist < 3) score -= 3;                              // too close to bother
  if (dist > 26) score -= (dist - 26) * 0.25;            // very long passes are risky
  if (uOf(team, to.x) < -20 && Math.abs(to.y) < 6) score -= 3;   // never across the front of our own net
  return { score: score, open: lane >= TACTICS.LANE_CLEAR, quality: quality, progress: progress, x: to.x, y: to.y };
}

// The best teammate to pass to. "from" is a skater or a goalie.
// options.dirX / dirY: a direction the passer wants (your keys, or the way
//   you face). Teammates within 60 degrees of it are strongly preferred.
// Returns { target, score, open, quality, progress } (target null = nobody).
function bestPassTarget(from, options) {
  const opts = options || {};
  const puck = game.puck;
  const hasDir = opts.dirX !== undefined && Math.hypot(opts.dirX, opts.dirY) > 0.1;
  let bestOpen = null;
  let bestAny = null;
  const offside = ruleOn('offside') && game.offside && !puckIsIn(from.team);
  for (const r of game.skaters) {
    if (r.team !== from.team || r === from) continue;
    if (offside && isOverLine(r)) continue;   // he is over the blue line before the puck: no use
    const value = passValue(from.team, r);
    let score = value.score;
    if (hasDir) {
      const dx = value.x - puck.x;
      const dy = value.y - puck.y;
      const cos = (dx * opts.dirX + dy * opts.dirY) / ((Math.hypot(dx, dy) || 1) * Math.hypot(opts.dirX, opts.dirY));
      score += cos >= 0.5 ? 6 + cos * 6 : -20;           // in the cone you aim at, or not
    }
    const entry = { target: r, score: score, open: value.open, quality: value.quality, progress: value.progress };
    if (value.open && (!bestOpen || score > bestOpen.score)) bestOpen = entry;
    if (!bestAny || score > bestAny.score) bestAny = entry;
  }
  // You aimed at someone whose lane is blocked, but nobody open is that way:
  // you still get the pass you asked for (your choice, your risk).
  if (hasDir && bestAny && bestAny.score > 0 && (!bestOpen || bestOpen.score < 0)) return bestAny;
  return bestOpen || bestAny || { target: null, score: -Infinity, open: false, quality: 0, progress: 0 };
}
