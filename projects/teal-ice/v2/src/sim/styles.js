// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/styles.js
// =====================================================================
//  What this file does:
//    The rival's PLAYING STYLE. Two rivals of the same strength should
//    not feel the same, so each one plays the way its three ratings
//    (data/teams.js) suggest:
//
//      the three ratings about equal          -> PASSERS
//      shooting is the best one               -> SHOOTERS
//      the goalie is the best one             -> WALL
//      speed is the best one                  -> RUSHERS
//      speed is the best, shooting the worst  -> HITTERS
//
//    Change the ratings and the style changes with them. It says nothing
//    about the real teams: the ratings are invented.
//    On top of that every rival has a few small habits of its own (HABITS),
//    so two teams with the same style are not twins.
//    The team screen shows all of it (render2d/screens.js).
//
//  Provides: STYLES, HABITS, styleNameFor, habitsOf, habitWords, styleOf, rivalPace
//  Needs:    game (state.js), strategyNameOf (tactics.js), at run time
// =====================================================================

'use strict';

// The numbers multiply what the computer normally does (1 = normal):
//   range    from how far it shoots        point     shots from far out, through traffic
//   pass     how readily it passes         breakout  long passes out of its own end
//   oneTimer shots straight from a pass    check     how often it throws body checks
//   think    time between decisions (more = slower: this makes the styles equally hard)
// plan = changes to its BALANCED strategy (see STRATEGIES in tactics.js).
// Its waiting man stands near the red line (wait: 1). At 9, like in ATTACK, he
// was behind your whole defence: one long pass, and he was alone with your goalie.
const STYLES = {
  plain: { range: 1, point: 1, pass: 1, breakout: 1, oneTimer: 1, check: 1, think: 1, plan: {} },
  passers: {
    label: 'PASSERS', line: 'They pass and pass until somebody is free',
    range: 0.9, point: 0.5, pass: 2, breakout: 1.3, oneTimer: 1.3, check: 0.7, think: 1.15, plan: {},
  },
  shooters: {
    label: 'SHOOTERS', line: 'They shoot from everywhere: get in the lane',
    range: 1.25, point: 3, pass: 0.8, breakout: 1, oneTimer: 1.3, check: 0.8, think: 0.9, plan: {},
  },
  wall: {   // (falls back into two lines, but one man waits up the ice for the long pass)
    label: 'WALL', line: 'They wait in front of a good goalie, then strike back',
    range: 1, point: 1, pass: 1, breakout: 3, oneTimer: 1, check: 1, think: 1.35,
    plan: { trap: true, cheat: true, wait: 1, join: true, block: 1.1 },
  },
  rushers: {
    label: 'RUSHERS', line: 'Fast up the ice, but they leave room behind them',
    range: 1, point: 0.6, pass: 0.7, breakout: 2.2, oneTimer: 1, check: 0.8, think: 1.1,
    plan: { cheat: true, wait: 1, join: true, pinch: 3 },
  },
  hitters: {
    label: 'HITTERS', line: 'Two men hunt you with body checks: pass early',
    range: 1, point: 1.2, pass: 0.9, breakout: 1, oneTimer: 1, check: 2.5, think: 1.05,
    plan: { chasers: 2, bold: 1.5 },
  },
};

// Which style suits these ratings?
function styleNameFor(team) {
  const best = Math.max(team.speed, team.shooting, team.goalie);
  const worst = Math.min(team.speed, team.shooting, team.goalie);
  if (best - worst <= 2) return 'passers';
  if (team.shooting === best) return 'shooters';
  if (team.goalie === best) return 'wall';
  return team.shooting === worst ? 'hitters' : 'rushers';
}

// ---------------------------------------------------------------------
//  HABITS: small fixed differences inside a style
// ---------------------------------------------------------------------
// Two rivals with the same style should still not be twins. Each one has
// its own habits, decided by its team code (so always the same).
// Each habit: [less, more]. by = times the number of its style; think =
// evens out the strength; say = the words on the team screen.
const HABITS = {
  pass:  [{ by: 0.6,  think: 0.97, say: 'carry the puck' },    { by: 1.6,  think: 1.08, say: 'quick passes' }],
  check: [{ by: 0.45, think: 1,    say: 'few body checks' },   { by: 2,    think: 1.04, say: 'more body checks' }],
  range: [{ by: 0.85, think: 1,    say: 'shoot from close' },  { by: 1.15, think: 1,    say: 'shoot from farther' }],
};
// (what a style is known for is not up for change)
const OWN_THING = { passers: 'pass', hitters: 'check', shooters: 'range' };
const HABIT_KEY = 2702;   // only mixes the letters (found by trying: with this one no two rivals are twins)

// The habits of a rival: { pass, check, range }, each less (-1), normal (0) or more (1)
function habitsOf(team) {
  let n = 0;
  for (const letter of team.code) n = (n * HABIT_KEY + letter.charCodeAt(0)) % 6007;
  const habits = {};
  for (const name in HABITS) {
    if (OWN_THING[team.style] === name) continue;
    habits[name] = n % 3 - 1;
    n = Math.floor(n / 3);
  }
  return habits;
}

// In words, for the team screen: "quick passes, few body checks" (or '')
function habitWords(team) {
  const habits = habitsOf(team);
  return Object.keys(habits).filter(function (k) { return habits[k] !== 0; })
    .map(function (k) { return HABITS[k][habits[k] < 0 ? 0 : 1].say; }).join(', ');
}

// The style a team plays with in this match, with its habits mixed in
// (the Sharks: yours to decide). Put together once per rival.
const mixedStyles = {};
function styleOf(team) {
  const rival = team === 1 && game.teams[1];
  if (!rival || !STYLES[rival.style]) return STYLES.plain;
  const key = rival.code + rival.style;
  if (!mixedStyles[key]) {
    const mix = Object.assign({}, STYLES[rival.style]);
    const habits = habitsOf(rival);
    for (const name in habits) {
      if (habits[name] === 0) continue;
      const h = HABITS[name][habits[name] < 0 ? 0 : 1];
      mix[name] *= h.by;
      mix.think *= h.think;
    }
    mixedStyles[key] = mix;
  }
  return mixedStyles[key];
}

// How slowly the rival decides because of its style (and on EASY). Behind at
// the end of the match (its coach calls ATTACK) even a patient team hurries.
function rivalPace() {
  const think = styleOf(1).think;
  const calm = NHL.gameSettings.difficulty === 'easy' ? CONFIG.EASY_THINK : 1;   // EASY: time to learn the keys
  return (strategyNameOf(1) === 'attack' ? Math.min(1, think) : think) * calm;
}
