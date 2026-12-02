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
//    The 3D broadcast graphics (render3d/frame.js) read matchStats, and
//    pick the THREE STARS of the match for the result screen.
//
//  Provides: matchStats, statsPeriodIndex, assistText, threeStars, starLine
//  Needs:    NHL.events, game, CONFIG.NUM_PERIODS, playerLabel (hud.js, at run time)
// =====================================================================

'use strict';

const matchStats = {
  shots: [0, 0],        // shots on goal (saves + goals) for home, away
  periods: [[], []],    // goals in each period: periods[team][periodIndex]
  goalsBy: {},          // goals in this match per skater ("team/number")
  players: [],          // per player: { who, team, goalie, goals, assists, shots, saves } (three stars)
  lastGoal: null,       // { team, scorer, assists: [..], goals: scorer's goals so far }
  chain: { team: -1, skaters: [] },   // who had the puck, in order, since the other team last did
};

function resetMatchStats() {
  matchStats.shots = [0, 0];
  matchStats.periods = [[], []];
  matchStats.goalsBy = {};
  matchStats.players = [];
  matchStats.lastGoal = null;
  matchStats.chain = { team: -1, skaters: [] };
}

// The stats line of one skater or goalie (made the first time it is needed)
function playerStats(who, team, goalie) {
  for (const p of matchStats.players) if (p.who === who) return p;
  const p = { who: who, team: team, goalie: !!goalie, goals: 0, assists: 0, shots: 0, saves: 0 };
  matchStats.players.push(p);
  return p;
}

// The THREE STARS of the match (an NHL tradition at the final horn):
// goals count most, then assists, shots, and a goalie's saves.
// Returns up to 3 stats lines, best first.
function threeStars() {
  const conceded = [0, 0];
  conceded[0] = game.score[1];
  conceded[1] = game.score[0];
  const rate = function (p) {
    if (p.goalie) return p.saves * 0.35 + (p.saves >= 5 && conceded[p.team] === 0 ? 2.5 : 0) - conceded[p.team] * 0.4;
    return p.goals * 3 + p.assists * 2 + p.shots * 0.4;
  };
  return matchStats.players
    .filter(function (p) { return rate(p) > 0.5; })
    .sort(function (a, b) { return rate(b) - rate(a) || b.goals - a.goals; })
    .slice(0, 3);
}

// "2 G, 1 A" or "24 SV"
function starLine(p) {
  if (p.goalie) return p.saves + ' SAVES';
  const bits = [];
  if (p.goals) bits.push(p.goals + (p.goals > 1 ? ' GOALS' : ' GOAL'));
  if (p.assists) bits.push(p.assists + (p.assists > 1 ? ' ASSISTS' : ' ASSIST'));
  if (!bits.length) bits.push(p.shots + (p.shots === 1 ? ' SHOT' : ' SHOTS'));
  return bits.join(', ');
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
  if (e.goalie) playerStats(e.goalie, e.team, true).saves += 1;
});

NHL.events.on('shot', function (e) {
  if (e.skater) playerStats(e.skater, e.team, false).shots += 1;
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
  if (scorer) playerStats(scorer, team, false).goals += 1;
  for (const a of assists) playerStats(a, team, false).assists += 1;
  matchStats.lastGoal = { team: team, scorer: scorer, assists: assists, goals: goals };
  matchStats.chain = { team: -1, skaters: [] };
});

NHL.events.on('faceoff', function () {
  matchStats.chain = { team: -1, skaters: [] };
});
