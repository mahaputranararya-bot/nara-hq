// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/state.js
// =====================================================================
//  What this file does:
//    Creates "game": the one object that holds everything about the
//    current screen and match. The game logic (the other src/sim files)
//    only changes numbers in here. The drawing code (src/render2d) only
//    reads them. That split is what lets v2 add a 3D view later without
//    touching the game logic.
//
//  Provides: game (= NHL.game)
//  Needs:    NHL (config.js)
// =====================================================================

'use strict';

const game = {
  // --- Screens (see src/ui/screens.js) ---
  screen: 'title',   // 'title', 'credits', 'select', 'play' or 'end'
  paused: false,
  menuTime: 0,       // seconds on the current menu screen (for animations)
  selectIndex: 0,    // which rival is highlighted on the team-select screen
  stepCount: 0,      // how many fixed simulation steps have run since the page opened

  // --- The match ---
  seed: 0,           // the random seed this match started with (same seed = same match)
  time: 0,           // seconds of match time (stops while paused)
  phase: 'faceoff',  // 'faceoff', 'live', 'goal', 'whistle' or 'break' (see match.js)
  phaseTimer: 0,     // counts down how long the current phase lasts
  period: 1,         // 1, 2, 3...
  overtime: false,   // true during sudden-death overtime
  clock: 0,          // seconds left in this period
  winner: -1,        // after the match: 0 = Sharks, 1 = rival, -1 = tie
  score: [0, 0],     // [Sharks, rival]
  lastGoalTeam: 0,   // which team scored last
  lastScorer: null,  // the skater who scored last (or null)
  teams: [null, null], // [home, rival]: team objects from NHL.TEAMS (see sim/teams.js)
  stats: [null, null], // the game numbers each team plays with this match (matchStatsFor in teams.js)
  difficultyLabel: '', // the rival's EASY / MEDIUM / HARD for this match (the DIFFICULTY setting can change it)
  skaters: [],       // the skaters on the ice: 5 Sharks (LW, C, RW, LD, RD), then 5 rivals
  everyone: [],      // the same, with the men in the penalty box (always ten)
  plans: [null, null], // each team's "coach" plan: who presses, etc. (sim/tactics.js)
  lines: null,       // each team's lines, pairs and energy (sim/lines.js)
  goalies: [],       // [Sharks goalie, rival goalie]
  controlled: null,  // the Sharks skater the keyboard is moving
  switchLockUntil: 0, // after switching by hand (E): the automatic switch waits until this time
  shootUsed: false,  // this SPACE press already fired a one-timer: let go first
  autoSwitchAt: -1,   // when it last jumped by itself, and the keys you were holding then
  oldKeys: null,      // (skaters.js keepsHisPlace)
  lastSwitchTime: 0, // when control last jumped to another Sharks skater
  passTarget: null,  // who the last pass was meant for
  passLockUntil: 0,  // keep control on the pass receiver until this time
  autoPlay: false,   // testing only: lets the computer play for you too
  puck: null,

  // --- The referee (rules.js) ---
  whistle: null,     // why play stopped: { kind, team, spot, first, age, wait... } (phase 'whistle')
  faceoffSpot: null, // the dot of this faceoff { x, y } (null = centre ice)
  penalties: [],     // the men in the penalty box (penalties.js)
  delayed: [],       // fouls the referee has seen, not served yet
  short: [0, 0],     // how many men of each team are in the box
  offside: null,     // who is over the blue line too early (updateOffside), null = the rule is off
};
NHL.game = game;
