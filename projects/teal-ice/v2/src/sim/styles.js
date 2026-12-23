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
//    The team screen shows the style and its line (render2d/screens.js).
//
//  Provides: STYLES, styleNameFor, styleOf, rivalPace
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

// The style a team plays with in this match (the Sharks: yours to decide)
function styleOf(team) {
  const rival = team === 1 && game.teams[1];
  return (rival && STYLES[rival.style]) || STYLES.plain;
}

// How slowly the rival decides because of its style. Behind at the end of
// the match (its coach calls ATTACK) even a patient team hurries.
function rivalPace() {
  const think = styleOf(1).think;
  return strategyNameOf(1) === 'attack' ? Math.min(1, think) : think;
}
