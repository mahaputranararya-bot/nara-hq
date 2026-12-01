// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  roster.js   (YOU CAN EDIT THIS FILE)
// =====================================================================
//  The players of all 32 teams: name, jersey number and position.
//  Right now they are placeholders ("Forward 1"...). Type in the real
//  names whenever you like.
//
//  HOW TO EDIT
//    1. Open this file in a text editor (Notepad, VS Code...).
//    2. Change a name between the quotes:  "name": "Forward 1"
//       becomes                            "name": "Firas"
//    3. Change a number:                   "number": 71   (0 to 99, no quotes)
//    4. Position is "F" (forward), "D" (defence) or "G" (goalie).
//    5. Save, then reload the game in the browser (F5).
//
//  RULES
//    - Keep every quote, comma, colon and bracket exactly like the lines
//      below. Each player line ends with a comma, except the last one in
//      a team. (An extra comma at the end is also fine.)
//    - Each team needs about 6 forwards, 4 defence and 2 goalies. Numbers
//      inside a team should all be different.
//    - Who starts the game (5 skaters + 1 goalie):
//        the first 3 forwards play left wing, centre and right wing,
//        the first 2 defence play left and right defence,
//        the first goalie is in net.
//      To change who starts, change the order of the lines.
//
//  IF SOMETHING IS WRONG
//    The game never crashes because of this file. A team that is missing
//    or broken gets automatic placeholder players instead, and the
//    team-select screen shows a short note at the bottom saying which
//    team to check. If the whole file has a typo the browser can't read,
//    every team uses placeholders and the note says "roster.js could not
//    be read": look for a missing quote or comma near your last change.
//
//  Team codes are the 3-letter codes from data/teams.js (SJS = Sharks).
// =====================================================================

ROSTER = {
  // San Jose Sharks
  "SJS": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Anaheim Ducks
  "ANA": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Boston Bruins
  "BOS": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Buffalo Sabres
  "BUF": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Carolina Hurricanes
  "CAR": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Columbus Blue Jackets
  "CBJ": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Calgary Flames
  "CGY": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Chicago Blackhawks
  "CHI": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Colorado Avalanche
  "COL": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Dallas Stars
  "DAL": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Detroit Red Wings
  "DET": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Edmonton Oilers
  "EDM": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Florida Panthers
  "FLA": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Los Angeles Kings
  "LAK": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Minnesota Wild
  "MIN": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Montréal Canadiens
  "MTL": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // New Jersey Devils
  "NJD": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Nashville Predators
  "NSH": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // New York Islanders
  "NYI": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // New York Rangers
  "NYR": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Ottawa Senators
  "OTT": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Philadelphia Flyers
  "PHI": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Pittsburgh Penguins
  "PIT": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Seattle Kraken
  "SEA": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // St. Louis Blues
  "STL": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Tampa Bay Lightning
  "TBL": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Toronto Maple Leafs
  "TOR": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Utah Mammoth
  "UTA": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Vancouver Canucks
  "VAN": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Vegas Golden Knights
  "VGK": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Winnipeg Jets
  "WPG": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ],
  // Washington Capitals
  "WSH": [
    { "name": "Forward 1", "number": 9,  "position": "F" },
    { "name": "Forward 2", "number": 12, "position": "F" },
    { "name": "Forward 3", "number": 16, "position": "F" },
    { "name": "Forward 4", "number": 19, "position": "F" },
    { "name": "Forward 5", "number": 21, "position": "F" },
    { "name": "Forward 6", "number": 27, "position": "F" },
    { "name": "Defence 1", "number": 2,  "position": "D" },
    { "name": "Defence 2", "number": 4,  "position": "D" },
    { "name": "Defence 3", "number": 5,  "position": "D" },
    { "name": "Defence 4", "number": 44, "position": "D" },
    { "name": "Goalie 1", "number": 30, "position": "G" },
    { "name": "Goalie 2", "number": 31, "position": "G" }
  ]
};
