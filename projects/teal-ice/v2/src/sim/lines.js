// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/lines.js
// =====================================================================
//  What this file does:
//    STAMINA (energy) and LINE CHANGES.
//
//    Each team has 6 forwards and 4 defence in roster.js, so it has
//      - 2 forward LINES of 3 (line 1 = forwards 1-3, line 2 = 4-6), and
//      - 2 defence PAIRS of 2 (pair 1 = defence 1-2, pair 2 = 3-4).
//    One line and one pair are on the ice; the others sit on the bench.
//    (Real NHL teams dress 4 lines and 3 pairs; this roster has enough
//    for 2 + 2, which also fits the 5 seats on each 3D bench exactly.)
//
//    ENERGY (0 = empty, 1 = fresh) belongs to each player:
//      - skating drains it (more at full speed), bursts, checks and
//        being hit cost a chunk;
//      - the bench refills it.
//      - Tired (under half) = slower skating and weaker shots.
//
//    LINE CHANGES:
//      - AUTOMATIC: when the forwards (or the defence) on the ice get
//        tired and the ones on the bench are rested, the coach calls a
//        change. It only happens when it is safe (the puck is out of our
//        own zone, or we have it), or at the next faceoff.
//      - MANUAL: press X (or CHANGE LINES NOW in the pause menu) to
//        change both the line and the pair right away.
//      - "On the fly": the tired players skate to their bench door and
//        the fresh ones jump on there. At a faceoff it is instant.
//      - The player YOU control is never taken away while he has the
//        puck; otherwise you are switched to a teammate who stays on.
//      - The computer changes its lines the same way.
//
//    The skater objects stay the same (5 per team, by position); a change
//    gives a skater a new player and that player's energy.
//
//  Provides: LINES, setupLines, updateLines, energyOf, tiredFactor,
//            shotTiredFactor, spendEnergy, requestLineChange,
//            changeLinesAtStoppage, unitOf, unitAverage, benchAverage,
//            offIcePlayers, benchDoor
//  Needs:    CONFIG, RINK, game, helpers, NHL.events, TACTICS / uOf
//            (tactics.js, at run time), setControlled (skaters.js)
// =====================================================================

'use strict';

const LINES = {
  DRAIN_BASE: 0.0035,   // energy lost per second on the ice, standing still
  DRAIN_SPEED: 0.013,   // ...plus this much more per second at full speed
  BURST_COST: 0.035,    // a speed burst
  CHECK_COST: 0.05,     // throwing a body check
  HIT_COST: 0.04,       // being knocked down
  REST_RATE: 0.035,     // energy back per second on the bench (empty -> full in about 30 s)
  TIRED_FROM: 0.5,      // under this, a player gets slower and shoots weaker...
  TIRED_SPEED: 0.86,    // ...down to this share of his speed when empty
  TIRED_SHOT: 0.88,     // ...and this share of his shot power
  AUTO_AT: 0.45,        // the coach calls a change when the unit on the ice averages under this...
  BENCH_READY: 0.7,     // ...and the unit on the bench averages over this
  STOPPAGE_AT: 0.6,     // at a faceoff, change a unit under this if the bench is fresher
  DOOR_REACH: 2.4,      // a changing player swaps when this close to his bench door (metres)
  GIVE_UP: 7,           // ...or after this many seconds (he got stuck): swap anyway
  // The bench doors on the far boards (the same x as the 3D benches)
  DOOR_X: [-8, 8],
};

const FORWARD_SLOT = { LW: 0, C: 1, RW: 2 };
const DEFENCE_SLOT = { LD: 0, RD: 1 };

// Which unit a skater belongs to: 'F' (forwards) or 'D' (defence)
function unitOf(s) {
  return s.home.forward ? 'F' : 'D';
}

function slotOf(s) {
  return s.home.forward ? FORWARD_SLOT[s.role] : DEFENCE_SLOT[s.role];
}

// Called by startMatch after the skaters are made
function setupLines() {
  game.lines = [0, 1].map(function (team) {
    const L = game.teams[team].lineup.lines;
    const entry = function (p) { return { player: p, energy: 1 }; };
    return {
      forwards: L.forwards.map(function (line) { return line.map(entry); }),
      defence: L.defence.map(function (pair) { return pair.map(entry); }),
      fOn: 0,            // which forward line is on the ice (0 or 1)
      dOn: 0,            // which defence pair is on the ice
      wantF: false,      // a forward change has been called
      wantD: false,      // a defence change has been called
      auto: team === 0 ? NHL.gameSettings.autoLines !== false : true,
    };
  });
  for (const s of game.skaters) {
    const lines = game.lines[s.team];
    s.entry = unitOf(s) === 'F' ? lines.forwards[0][slotOf(s)] : lines.defence[0][slotOf(s)];
    s.player = s.entry.player;
    s.changing = false;
    s.changeTime = 0;
  }
}

function energyOf(s) {
  return s.entry ? s.entry.energy : 1;
}

// 1 when fresh; down to TIRED_SPEED when empty (skating speed and push)
function tiredFactor(s) {
  const e = energyOf(s);
  if (e >= LINES.TIRED_FROM) return 1;
  return lerp(LINES.TIRED_SPEED, 1, e / LINES.TIRED_FROM);
}

function shotTiredFactor(s) {
  const e = energyOf(s);
  if (e >= LINES.TIRED_FROM) return 1;
  return lerp(LINES.TIRED_SHOT, 1, e / LINES.TIRED_FROM);
}

// A burst, a check or a hit costs a chunk of energy
function spendEnergy(s, what) {
  if (!s.entry) return;
  const cost = what === 'burst' ? LINES.BURST_COST : what === 'check' ? LINES.CHECK_COST : LINES.HIT_COST;
  s.entry.energy = Math.max(0, s.entry.energy - cost);
}

// The entries of a unit: which = 'on' (on the ice) or 'bench'
function unitEntries(lines, unit, which) {
  const on = unit === 'F' ? lines.fOn : lines.dOn;
  const list = unit === 'F' ? lines.forwards : lines.defence;
  return list[which === 'on' ? on : 1 - on];
}

function averageEnergy(list) {
  let sum = 0;
  for (const e of list) sum += e.energy;
  return list.length ? sum / list.length : 1;
}

// Average energy of the players of a unit on the ice right now
function unitAverage(team, unit) {
  let sum = 0;
  let n = 0;
  for (const s of game.skaters) {
    if (s.team === team && unitOf(s) === unit) { sum += energyOf(s); n += 1; }
  }
  return n ? sum / n : 1;
}

function benchAverage(team, unit) {
  return averageEnergy(unitEntries(game.lines[team], unit, 'bench'));
}

// The players sitting on the bench right now (forwards first): used by the
// 3D benches and the pause menu
function offIcePlayers(team) {
  if (!game.lines || !game.lines[team]) return [];
  // (the men in the penalty box are not on the bench either)
  const onIce = game.everyone.filter(function (s) { return s.team === team; }).map(function (s) { return s.entry; });
  const lines = game.lines[team];
  const all = lines.forwards[0].concat(lines.forwards[1], lines.defence[0], lines.defence[1]);
  return all.filter(function (e) { return onIce.indexOf(e) < 0; });
}

// Where a team's bench door is (on the ice, just in front of the boards)
function benchDoor(team) {
  return { x: LINES.DOOR_X[team], y: RINK.top + 1.0 };
}

// Call a change. unit = 'F', 'D' or 'both'. manual = pressed X / the menu.
function requestLineChange(team, unit, manual) {
  const lines = game.lines && game.lines[team];
  if (!lines) return;
  if (unit === 'F' || unit === 'both') lines.wantF = true;
  if (unit === 'D' || unit === 'both') lines.wantD = true;
  NHL.events.emit('lineChangeCall', { team: team, unit: unit, manual: !!manual });
}

// Is it safe for this team to change on the fly? The puck is out of our
// own zone, or we have it.
function safeToChange(team) {
  const puck = game.puck;
  const holder = puck.carrier || puck.heldBy;
  if (holder && holder.team === team) return true;
  return uOf(team, puck.x) > -TACTICS.BLUE_U;
}

// One step (only while the puck is live or after a goal)
function updateLines(dt) {
  if (!game.lines) return;
  for (const s of game.skaters) {
    // Skating drains energy, more at full speed
    const k = clamp(speedOf(s) / CONFIG.SKATE_MAX_SPEED, 0, 1.3);
    s.entry.energy = Math.max(0, s.entry.energy - (LINES.DRAIN_BASE + LINES.DRAIN_SPEED * k * k) * strategyOf(s.team).legs * dt);
  }
  for (const p of game.penalties) {   // so does a man in the penalty box
    const e = p.skater.entry;
    e.energy = Math.min(1, e.energy + LINES.REST_RATE * dt);
  }
  for (let team = 0; team < 2; team++) {
    const lines = game.lines[team];
    // The bench rests
    for (const e of offIcePlayers(team)) e.energy = Math.min(1, e.energy + LINES.REST_RATE * dt);
    if (game.phase !== 'live') continue;
    // The coach calls a change when a unit is tired and the bench is ready
    if (lines.auto) {
      if (!lines.wantF && unitAverage(team, 'F') < LINES.AUTO_AT && benchAverage(team, 'F') > LINES.BENCH_READY) requestLineChange(team, 'F', false);
      if (!lines.wantD && unitAverage(team, 'D') < LINES.AUTO_AT && benchAverage(team, 'D') > LINES.BENCH_READY) requestLineChange(team, 'D', false);
    }
    if ((lines.wantF || lines.wantD) && safeToChange(team)) startChanging(team);
  }
  // Players heading to the bench swap at the door
  for (const s of game.skaters) {
    if (!s.changing) continue;
    s.changeTime += dt;
    if (game.puck.carrier === s) continue;   // he picked the puck up on the way: not now
    const door = benchDoor(s.team);
    if (Math.hypot(s.x - door.x, s.y - door.y) < LINES.DOOR_REACH || s.changeTime > LINES.GIVE_UP) swapSkater(s);
  }
}

// Send the players of the called units to the bench
function startChanging(team) {
  const lines = game.lines[team];
  const leaving = function (o) {
    return (unitOf(o) === 'F' ? lines.wantF : lines.wantD) && !isOnBenchLine(o);
  };
  let you = null;
  for (const s of game.skaters) {
    if (s.team !== team || s.changing || !leaving(s)) continue;
    if (game.puck.carrier === s) continue;               // not while carrying the puck
    if (s === game.controlled && !game.autoPlay) { you = s; continue; }
    s.changing = true;
    s.changeTime = 0;
    s.thinkTimer = 0;
  }
  if (!you) return;
  // Your skater goes off too: you get the teammate nearest the puck who
  // stays on (if everyone else is leaving, you wait for a fresh one)
  const stay = game.skaters.filter(function (o) {
    return o.team === team && o !== you && !o.changing && !leaving(o) && !(o.downTimer > 0);
  });
  if (stay.length === 0) return;
  stay.sort(function (a, b) { return distance(a, game.puck) - distance(b, game.puck); });
  setControlled(stay[0]);
  game.lastSwitchTime = game.time;
  you.changing = true;
  you.changeTime = 0;
  you.thinkTimer = 0;
}

// Is this skater's player from the unit that was on the bench when the
// change was called? (Then he is the fresh one: he stays.)
function isOnBenchLine(s) {
  const lines = game.lines[s.team];
  const unit = unitOf(s);
  return unitEntries(lines, unit, 'bench').indexOf(s.entry) >= 0;
}

// The fresh player takes over this skater's spot (at the bench door)
function swapSkater(s) {
  const lines = game.lines[s.team];
  const unit = unitOf(s);
  const fresh = unitEntries(lines, unit, 'bench')[slotOf(s)];
  const tired = s.entry;
  s.entry = fresh;
  s.player = fresh.player;
  resetMoves(s);   // (moves.js)
  s.changing = false;
  s.changeTime = 0;
  s.thinkTimer = 0;
  s.charging = false;
  s.charge = 0;
  s.burstTimer = 0;
  s.checkTimer = 0;
  s.downTimer = 0;
  s.offBalance = 0;
  NHL.events.emit('lineChange', { team: s.team, skater: s, unit: unit, on: fresh.player, off: tired.player });
  finishChange(s.team, unit);
}

// Everyone of the unit swapped? Then that line/pair is now the one on the ice
function finishChange(team, unit) {
  const lines = game.lines[team];
  const men = game.skaters.filter(function (o) { return o.team === team && unitOf(o) === unit; });
  const benchList = unitEntries(lines, unit, 'bench');
  if (!men.length || !men.every(function (o) { return benchList.indexOf(o.entry) >= 0; })) return;
  if (unit === 'F') { lines.fOn = 1 - lines.fOn; lines.wantF = false; }
  else { lines.dOn = 1 - lines.dOn; lines.wantD = false; }
  // A man in the penalty box comes back onto the ice, not to the bench: from
  // now on he belongs to the unit that is on the ice, and his replacement to
  // the other one.
  for (const p of game.penalties) {
    const o = p.skater;
    if (o.team !== team || unitOf(o) !== unit) continue;
    const k = slotOf(o);
    const off = unitEntries(lines, unit, 'bench');
    if (off[k] !== o.entry) continue;
    const on = unitEntries(lines, unit, 'on');
    off[k] = on[k];
    on[k] = o.entry;
  }
}

// A faceoff (lineUpForFaceoff): finish any change at once, and change a
// tired unit if the bench is fresher. Instant: no skating to the bench.
function changeLinesAtStoppage() {
  if (!game.lines) return;
  for (let team = 0; team < 2; team++) {
    const lines = game.lines[team];
    for (const unit of ['F', 'D']) {
      const tired = unitAverage(team, unit) < LINES.STOPPAGE_AT && benchAverage(team, unit) > unitAverage(team, unit) + 0.15;
      const want = unit === 'F' ? lines.wantF : lines.wantD;
      const halfway = game.skaters.some(function (s) { return s.team === team && unitOf(s) === unit && (s.changing || isOnBenchLine(s)); });
      if (!(want || halfway || (lines.auto && tired))) continue;
      if (!want) {
        if (unit === 'F') lines.wantF = true; else lines.wantD = true;
      }
      const old = function (s) { return s.team === team && unitOf(s) === unit && !isOnBenchLine(s); };
      // (Who goes off is decided before the first one goes: when he was the last
      // one of a change, the others would go off again. Without the penalty rule
      // that can still happen: those matches stay exactly as they always were.)
      const list = ruleOn('penalties') ? game.skaters.filter(old) : game.skaters;
      for (const s of list) {
        if (list !== game.skaters || old(s)) swapSkater(s);
      }
      if (game.penalties.length) finishChange(team, unit);   // (the last old man may sit in the box)
    }
  }
}
