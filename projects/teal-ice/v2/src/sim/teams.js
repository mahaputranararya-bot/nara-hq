// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/sim/teams.js
// =====================================================================
//  What this file does:
//    Gets the 32 teams ready to play:
//      1. Checks data/teams.js (codes, colours, ratings) and fixes what
//         it can.
//      2. Turns each team's 1-99 ratings into the numbers the game logic
//         uses (skating speed, shot power, aim, goalie quickness and how
//         aggressive the computer is), using CONFIG.RATINGS.
//      3. Reads roster.js, checks every player, and gives any missing or
//         broken team automatic placeholder players instead.
//    Every problem found is written to NHL.dataProblems and shown on the
//    team-select screen, so a typo never crashes the game.
//
//  After prepareTeams() each team object has these extra parts:
//    team.stats      { speed, shotPower, accuracy, aggression, goalie }
//    team.overall    the average rating;  team.difficulty  'EASY' / 'MEDIUM' / 'HARD'
//    team.players    the checked roster [{ name, number, position }]
//    team.lineup     who starts (5v5): { skaters: [LW, C, RW, LD, RD], goalie,
//                    lines: { forwards: [[LW, C, RW], [LW, C, RW]], defence: [[LD, RD], [LD, RD]] } }
//                    (the 2 forward lines and 2 defence pairs for line changes)
//                    Each skater entry is { player, role }. Role is the
//                    position on the ice: LW / C / RW (the 3 forwards) and
//                    LD / RD (the 2 defence). See LINEUP_ROLES below.
//
//  Provides: prepareTeams, findTeam, statsFromRatings, checkRoster,
//            matchStatsFor, matchDifficultyLabel, applyMatchDifficulty,
//            DIFFICULTY_RATINGS,
//            LINEUP_ROLES, pickLineup,
//            NHL.HOME_TEAM, NHL.RIVALS, NHL.ROSTER, NHL.dataProblems
//  Needs:    CONFIG (config.js), NHL.TEAMS (data/teams.js),
//            ROSTER (roster.js, optional)
// =====================================================================

'use strict';

// Blend smoothly through a table: points [50, 60, 75...] and values
// [0.94, 0.96, 0.99...]. Ratings outside the table use the end values.
function rateFromTable(points, values, rating) {
  if (rating <= points[0]) return values[0];
  for (let i = 1; i < points.length; i++) {
    if (rating <= points[i]) {
      const t = (rating - points[i - 1]) / (points[i] - points[i - 1]);
      return lerp(values[i - 1], values[i], t);
    }
  }
  return values[values.length - 1];
}

// { speed: 80, shooting: 70, goalie: 75 } -> the numbers the game logic uses
function statsFromRatings(r) {
  const R = CONFIG.RATINGS;
  const overall = (r.speed + r.shooting + r.goalie) / 3;
  return {
    speed: rateFromTable(R.points, R.speed, r.speed),
    shotPower: rateFromTable(R.points, R.shotPower, r.shooting),
    accuracy: rateFromTable(R.points, R.accuracy, r.shooting),
    goalie: rateFromTable(R.points, R.goalie, r.goalie),
    aggression: rateFromTable(R.points, R.aggression, overall),
  };
}

function difficultyOf(overall) {
  if (overall < CONFIG.EASY_BELOW) return 'EASY';
  if (overall < CONFIG.HARD_FROM) return 'MEDIUM';
  return 'HARD';
}

// --- Placeholder players, used when roster.js has no (good) team ---
const PLACEHOLDER_NUMBERS = { F: [9, 12, 16, 19, 21, 27], D: [2, 4, 5, 44], G: [30, 31] };
const POSITION_NAMES = { F: 'Forward', D: 'Defence', G: 'Goalie' };

function placeholderPlayers() {
  const list = [];
  for (const pos of ['F', 'D', 'G']) {
    PLACEHOLDER_NUMBERS[pos].forEach(function (number, i) {
      list.push({ name: POSITION_NAMES[pos] + ' ' + (i + 1), number: number, position: pos, placeholder: true });
    });
  }
  return list;
}

// Check one team's list from roster.js. Bad players are skipped and
// reported. Returns the good players (with placeholders added if a
// position is missing, so there is always someone to put on the ice).
function checkRosterTeam(code, list, problems) {
  if (list === undefined) {
    problems.push('roster.js has no team "' + code + '": using placeholder players');
    return placeholderPlayers();
  }
  if (!Array.isArray(list)) {
    problems.push('roster.js team "' + code + '" is not a list [ ... ]: using placeholder players');
    return placeholderPlayers();
  }
  const players = [];
  const numbersUsed = {};
  list.forEach(function (p, i) {
    const where = code + ' player ' + (i + 1);
    if (!p || typeof p !== 'object') {
      problems.push(where + ' is not written like { "name": ..., "number": ..., "position": ... }');
      return;
    }
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    const number = Number(p.number);
    const position = typeof p.position === 'string' ? p.position.trim().toUpperCase() : '';
    if (!name) { problems.push(where + ' has no name'); return; }
    if (!Number.isInteger(number) || number < 0 || number > 99) {
      problems.push(where + ' (' + name + '): number must be 0 to 99');
      return;
    }
    if (['F', 'D', 'G'].indexOf(position) < 0) {
      problems.push(where + ' (' + name + '): position must be "F", "D" or "G"');
      return;
    }
    if (numbersUsed[number]) problems.push(code + ': two players wear #' + number);
    numbersUsed[number] = true;
    players.push({ name: name.slice(0, 30), number: number, position: position });
  });
  // Make sure there is at least one forward, one defenceman and one goalie
  for (const pos of ['F', 'D', 'G']) {
    if (players.some(function (p) { return p.position === pos; })) continue;
    problems.push(code + ' has no ' + POSITION_NAMES[pos].toLowerCase() + ': added a placeholder');
    let number = PLACEHOLDER_NUMBERS[pos][0];
    while (numbersUsed[number]) number = (number + 1) % 100;
    numbersUsed[number] = true;
    players.push({ name: POSITION_NAMES[pos] + ' 1', number: number, position: pos, placeholder: true });
  }
  return players;
}

// Check the whole of roster.js. "roster" is whatever roster.js made
// (or undefined if the file is missing or has a typo the browser can't read).
// Returns { teams: { code: players }, problems: [...] }.
function checkRoster(roster, codes) {
  const problems = [];
  const result = {};
  const readable = roster !== null && typeof roster === 'object' && !Array.isArray(roster);
  if (!readable) {
    problems.push('roster.js could not be read (look for a missing quote or comma): using placeholder players');
  }
  for (const code of codes) {
    if (!readable) result[code] = placeholderPlayers();
    else result[code] = checkRosterTeam(code, roster[code], problems);
  }
  if (readable) {
    for (const code in roster) {
      if (codes.indexOf(code) < 0) problems.push('roster.js has a team "' + code + '" that is not in data/teams.js');
    }
  }
  return { teams: result, problems: problems };
}

// The 5 skater positions, in the order they are put on the ice.
// "forward" = plays up front; "lane" = which side of the ice the player
// plays on, seen from the team's own bench looking at the goal they
// attack: +1 = left side, 0 = middle, -1 = right side.
const LINEUP_ROLES = [
  { role: 'LW', name: 'left wing',      forward: true,  lane: +1 },
  { role: 'C',  name: 'centre',         forward: true,  lane: 0 },
  { role: 'RW', name: 'right wing',     forward: true,  lane: -1 },
  { role: 'LD', name: 'left defence',   forward: false, lane: +1 },
  { role: 'RD', name: 'right defence',  forward: false, lane: -1 },
];

// Who starts: the first 3 forwards play LW, C, RW (in roster.js order),
// the first 2 defence play LD, RD, and the first goalie is in net.
// A team with too few forwards or defence gets placeholder players for the
// missing spots (and a note on the team-select screen), so 5 always skate.
function pickLineup(code, players, problems) {
  const forwards = players.filter(function (p) { return p.position === 'F'; });
  const defence = players.filter(function (p) { return p.position === 'D'; });
  const used = {};
  players.forEach(function (p) { used[p.number] = true; });
  function fill(list, pos, needed) {
    if (list.length < needed) {
      const word = pos === 'F' ? 'forward(s)' : 'defence';
      problems.push(code + ' has only ' + list.length + ' ' + word + ' for 5v5: added placeholder(s) to make ' + needed);
    }
    while (list.length < needed) {
      let number = PLACEHOLDER_NUMBERS[pos][list.length] || 50;
      while (used[number]) number = (number + 1) % 100;
      used[number] = true;
      list.push({ name: POSITION_NAMES[pos] + ' ' + (list.length + 1), number: number, position: pos, placeholder: true });
    }
  }
  fill(forwards, 'F', 3);
  fill(defence, 'D', 2);
  const picks = [forwards[0], forwards[1], forwards[2], defence[0], defence[1]];
  // LINES (for line changes, sim/lines.js): 2 forward lines of 3 and 2
  // defence pairs. A short roster gets quiet placeholders for line 2.
  const lineF = forwards.slice(0, 6);
  const lineD = defence.slice(0, 4);
  function fillQuiet(list, pos, needed) {
    while (list.length < needed) {
      let number = PLACEHOLDER_NUMBERS[pos][list.length] || 60 + list.length;
      while (used[number]) number = (number + 1) % 100;
      used[number] = true;
      list.push({ name: POSITION_NAMES[pos] + ' ' + (list.length + 1), number: number, position: pos, placeholder: true });
    }
  }
  fillQuiet(lineF, 'F', 6);
  fillQuiet(lineD, 'D', 4);
  return {
    skaters: LINEUP_ROLES.map(function (r, i) { return { player: picks[i], role: r.role }; }),
    goalie: players.find(function (p) { return p.position === 'G'; }),
    lines: { forwards: [lineF.slice(0, 3), lineF.slice(3, 6)], defence: [lineD.slice(0, 2), lineD.slice(2, 4)] },
  };
}

// Built-in teams, used only if data/teams.js is missing a team the game needs.
const FALLBACK_HOME = { code: 'SJS', name: 'San Jose Sharks', primary: '#00A3AD', secondary: '#0B0F10',
  accent: '#F58220', speed: 90, shooting: 75, goalie: 75 };
const FALLBACK_RIVAL = { code: 'RIV', name: 'Rival Team', primary: '#888888', secondary: '#222222',
  accent: '#FFFFFF', speed: 75, shooting: 75, goalie: 75 };

const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;

// Check data/teams.js and fix what can be fixed.
function checkTeamList(list, problems) {
  if (!Array.isArray(list)) {
    problems.push('data/teams.js could not be read: using built-in teams');
    list = [];
  }
  const good = [];
  const seen = {};
  list.forEach(function (t, i) {
    if (!t || typeof t !== 'object') { problems.push('data/teams.js team ' + (i + 1) + ' is not written like { code: ... }'); return; }
    const code = typeof t.code === 'string' ? t.code.trim().toUpperCase() : '';
    if (!/^[A-Z]{3}$/.test(code)) { problems.push('data/teams.js team ' + (i + 1) + ': code must be 3 letters'); return; }
    if (seen[code]) { problems.push('data/teams.js has "' + code + '" twice: the second one is skipped'); return; }
    seen[code] = true;
    t.code = code;
    if (typeof t.name !== 'string' || !t.name.trim()) { problems.push(code + ' has no name'); t.name = code; }
    for (const key of ['primary', 'secondary', 'accent']) {
      if (!HEX_COLOUR.test(t[key])) { problems.push(code + ' ' + key + ' colour must look like #12AB34'); t[key] = '#888888'; }
    }
    for (const key of ['speed', 'shooting', 'goalie']) {
      const value = Number(t[key]);
      if (!isFinite(value)) { problems.push(code + ' ' + key + ' rating must be a number'); t[key] = 75; }
      else t[key] = clamp(Math.round(value), 1, 99);
    }
    good.push(t);
  });
  return good;
}

// Get every team ready. Called once by main.js when the page opens
// (and again by tests after they change the data).
function prepareTeams() {
  const problems = [];
  const teams = checkTeamList(NHL.TEAMS, problems);
  if (!teams.some(function (t) { return t.code === NHL.HOME_CODE; })) {
    problems.push('data/teams.js has no ' + NHL.HOME_CODE + ' team: using the built-in Sharks');
    teams.push(Object.assign({}, FALLBACK_HOME, { code: NHL.HOME_CODE }));
  }
  if (teams.length < 2) teams.push(Object.assign({}, FALLBACK_RIVAL));

  const roster = typeof ROSTER === 'undefined' ? undefined : ROSTER;
  const codes = teams.map(function (t) { return t.code; });
  const checked = checkRoster(roster, codes);
  for (const p of checked.problems) problems.push(p);

  for (const t of teams) {
    t.stats = statsFromRatings(t);
    t.overall = Math.round((t.speed + t.shooting + t.goalie) / 3);
    t.difficulty = difficultyOf((t.speed + t.shooting + t.goalie) / 3);
    t.style = styleNameFor(t);   // (styles.js)
    t.players = checked.teams[t.code];
    t.lineup = pickLineup(t.code, t.players, problems);
  }

  NHL.TEAMS = teams;
  NHL.ROSTER = checked.teams;
  NHL.HOME_TEAM = teams.find(function (t) { return t.code === NHL.HOME_CODE; });
  NHL.RIVALS = teams.filter(function (t) { return t !== NHL.HOME_TEAM; })
    .sort(function (a, b) { return a.name.localeCompare(b.name); });
  NHL.dataProblems = problems;
  if (problems.length > 0) {
    console.warn('NHL 27: found ' + problems.length + ' problem(s) in the data files:\n  ' + problems.join('\n  '));
  }
}

// The DIFFICULTY setting (Esc -> Settings): 'team' plays the rival with
// its own ratings from data/teams.js; EASY / MEDIUM / HARD give every rival
// 60 / 75 / 90 on average instead. It keeps what it is good and bad at: a
// team whose goalie is 5 better than its average still has that on EASY.
// Only the rival changes: the Sharks always play with their own ratings.
const DIFFICULTY_RATINGS = { easy: 60, medium: 75, hard: 90 };

// The game numbers a team plays with in this match (see game.stats)
function matchStatsFor(team, isRival) {
  const level = isRival ? DIFFICULTY_RATINGS[NHL.gameSettings.difficulty] : undefined;
  if (level) {
    const shift = level - (team.speed + team.shooting + team.goalie) / 3;
    return statsFromRatings({ speed: team.speed + shift, shooting: team.shooting + shift, goalie: team.goalie + shift });
  }
  return statsFromRatings(team);
}

// The rival's difficulty label for this match
function matchDifficultyLabel(team) {
  const level = DIFFICULTY_RATINGS[NHL.gameSettings.difficulty];
  return level ? difficultyOf(level) : team.difficulty;
}

// Use the current DIFFICULTY setting for the match being played (called
// when a match starts, and when the setting changes during a match).
function applyMatchDifficulty() {
  if (!game.teams[0]) return;
  game.stats = [matchStatsFor(game.teams[0], false), matchStatsFor(game.teams[1], true)];
  game.difficultyLabel = matchDifficultyLabel(game.teams[1]);
}

function findTeam(code) {
  return NHL.TEAMS.find(function (t) { return t.code === code; }) || null;
}
