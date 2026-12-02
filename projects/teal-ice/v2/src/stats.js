// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/stats.js
// =====================================================================
//  What this file does:
//    Keeps the MATCH STATS a TV broadcast shows: shots on goal for each
//    team, goals in each period, and who scored and who got the assists
//    (the last one or two team-mates who had the puck before the
//    scorer, like the real NHL rule).
//
//    It only LISTENS to the game's events (events.js). It never changes
//    the game, so a match plays out exactly the same with or without it.
//    The 3D broadcast graphics (render3d/frame.js) read matchStats.
//
//  Provides: matchStats, statsPeriodIndex, assistText
//  Needs:    NHL.events, game, CONFIG.NUM_PERIODS, playerLabel (hud.js, at run time)
// =====================================================================

'use strict';

const matchStats = {
  shots: [0, 0],        // shots on goal (saves + goals) for home, away
  periods: [[], []],    // goals in each period: periods[team][periodIndex]
  goalsBy: {},          // goals in this match per skater ("team/number")
  lastGoal: null,       // { team, scorer, assists: [..], goals: scorer's goals so far }
  chain: { team: -1, skaters: [] },   // who had the puck, in order, since the other team last did
};

function resetMatchStats() {
  matchStats.shots = [0, 0];
  matchStats.periods = [[], []];
  matchStats.goalsBy = {};
  matchStats.lastGoal = null;
  matchStats.chain = { team: -1, skaters: [] };
}

// 0, 1, 2 for the periods; 3 for overtime
function statsPeriodIndex() {
  return game.overtime ? CONFIG.NUM_PERIODS : Math.max(0, Math.min(CONFIG.NUM_PERIODS - 1, game.period - 1));
}

// "Assists: #9 Forward 1, #4 Defence 2" or "Unassisted"
function assistText(goal) {
  if (!goal || !goal.assists.length) return 'Unassisted';
  return (goal.assists.length > 1 ? 'Assists: ' : 'Assist: ') +
    goal.assists.map(function (s) { return playerLabel(s.player); }).join(', ');
}

NHL.events.on('gameStart', resetMatchStats);

NHL.events.on('pickup', function (e) {
  const c = matchStats.chain;
  if (c.team !== e.team) {
    c.team = e.team;
    c.skaters = [e.skater];
  } else if (c.skaters[c.skaters.length - 1] !== e.skater) {
    c.skaters.push(e.skater);
    if (c.skaters.length > 4) c.skaters.shift();
  }
});

NHL.events.on('save', function (e) {
  matchStats.shots[1 - e.team] += 1;   // a save is a shot on goal by the other team
});

NHL.events.on('goal', function (e) {
  const team = e.team;
  matchStats.shots[team] += 1;
  const p = statsPeriodIndex();
  matchStats.periods[team][p] = (matchStats.periods[team][p] || 0) + 1;
  const scorer = e.scorer || null;
  // the assists: walk back along the chain, skipping the scorer, at most two
  const assists = [];
  const c = matchStats.chain;
  if (scorer && c.team === team) {
    for (let i = c.skaters.length - 1; i >= 0 && assists.length < 2; i--) {
      const s = c.skaters[i];
      if (s !== scorer && assists.indexOf(s) < 0) assists.push(s);
    }
  }
  let goals = 0;
  if (scorer && scorer.player) {
    const key = team + '/' + scorer.player.number;
    goals = matchStats.goalsBy[key] = (matchStats.goalsBy[key] || 0) + 1;
  }
  matchStats.lastGoal = { team: team, scorer: scorer, assists: assists, goals: goals };
  matchStats.chain = { team: -1, skaters: [] };
});

NHL.events.on('faceoff', function () {
  matchStats.chain = { team: -1, skaters: [] };
});
