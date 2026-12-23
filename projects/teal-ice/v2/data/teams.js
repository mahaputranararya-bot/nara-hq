// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  data/teams.js   (YOU CAN EDIT THIS FILE)
// =====================================================================
//  All 32 NHL teams: full name, short code, colours and game ratings.
//  The San Jose Sharks (SJS) are always the home team: you.
//
//  COLOURS are written as hex codes ('#RRGGBB'). They are approximate,
//  typed in from memory of each team's look, so correct any you like.
//    primary   = main jersey colour
//    secondary = second colour (jersey trim)
//    accent    = third colour (the stripe)
//
//  RATINGS (speed, shooting, goalie) go from 1 to 99. They are INVENTED
//  GAME RATINGS for difficulty, not real NHL stats. Change them freely:
//    60 = like v1's Easy team, 75 = Medium, 90 = Hard.
//    The average of the three ("overall") sets the label on the
//    team-select screen: below 70 = EASY, 70 to 81 = MEDIUM, 82+ = HARD.
//    (The exact rules are in src/config.js, under RATINGS.)
//    They also decide how a rival plays: the STYLE on the team-select
//    screen (see src/sim/styles.js).
//
//  Rules so the game can read this file:
//    - Keep the commas, quotes and brackets exactly like the lines below.
//    - Each code must be 3 capital letters and different from the others.
//    - If something is wrong, the game still starts, fixes what it can,
//      and shows a short note at the bottom of the team-select screen.
//
//  This is a private fan-made gift: team names and colours are written
//  as text only. No logos are drawn.
//
//  Provides: NHL.TEAMS
//  Needs:    NHL (src/config.js)
// =====================================================================

NHL.TEAMS = [
  // code     full name                                primary               secondary               accent               speed   shooting   goalie
  { code: 'ANA', name: 'Anaheim Ducks',          primary: '#FC4C02', secondary: '#111111', accent: '#B9975B', speed: 66, shooting: 64, goalie: 62 },
  { code: 'BOS', name: 'Boston Bruins',          primary: '#111111', secondary: '#FFB81C', accent: '#FFFFFF', speed: 76, shooting: 74, goalie: 80 },
  { code: 'BUF', name: 'Buffalo Sabres',         primary: '#003087', secondary: '#FFB81C', accent: '#FFFFFF', speed: 70, shooting: 68, goalie: 62 },
  { code: 'CGY', name: 'Calgary Flames',         primary: '#C8102E', secondary: '#F1BE48', accent: '#111111', speed: 70, shooting: 68, goalie: 74 },
  { code: 'CAR', name: 'Carolina Hurricanes',    primary: '#CE1126', secondary: '#111111', accent: '#A2AAAD', speed: 90, shooting: 84, goalie: 84 },
  { code: 'CHI', name: 'Chicago Blackhawks',     primary: '#CF0A2C', secondary: '#111111', accent: '#FFFFFF', speed: 60, shooting: 60, goalie: 60 },
  { code: 'COL', name: 'Colorado Avalanche',     primary: '#6F263D', secondary: '#236192', accent: '#A2AAAD', speed: 92, shooting: 92, goalie: 82 },
  { code: 'CBJ', name: 'Columbus Blue Jackets',  primary: '#002654', secondary: '#CE1126', accent: '#A4A9AD', speed: 70, shooting: 66, goalie: 64 },
  { code: 'DAL', name: 'Dallas Stars',           primary: '#006847', secondary: '#8F8F8C', accent: '#111111', speed: 88, shooting: 88, goalie: 88 },
  { code: 'DET', name: 'Detroit Red Wings',      primary: '#CE1126', secondary: '#FFFFFF', accent: '#FFFFFF', speed: 72, shooting: 72, goalie: 68 },
  { code: 'EDM', name: 'Edmonton Oilers',        primary: '#041E42', secondary: '#FF4C00', accent: '#FFFFFF', speed: 94, shooting: 95, goalie: 80 },
  { code: 'FLA', name: 'Florida Panthers',       primary: '#C8102E', secondary: '#041E42', accent: '#B9975B', speed: 90, shooting: 90, goalie: 90 },
  { code: 'LAK', name: 'Los Angeles Kings',      primary: '#111111', secondary: '#A2AAAD', accent: '#FFFFFF', speed: 86, shooting: 84, goalie: 88 },
  { code: 'MIN', name: 'Minnesota Wild',         primary: '#154734', secondary: '#A6192E', accent: '#EAAA00', speed: 80, shooting: 80, goalie: 84 },
  { code: 'MTL', name: 'Montréal Canadiens',     primary: '#AF1E2D', secondary: '#192168', accent: '#FFFFFF', speed: 78, shooting: 76, goalie: 72 },
  { code: 'NSH', name: 'Nashville Predators',    primary: '#FFB81C', secondary: '#041E42', accent: '#FFFFFF', speed: 68, shooting: 66, goalie: 74 },
  { code: 'NJD', name: 'New Jersey Devils',      primary: '#CE1126', secondary: '#111111', accent: '#FFFFFF', speed: 84, shooting: 80, goalie: 78 },
  { code: 'NYI', name: 'New York Islanders',     primary: '#00539B', secondary: '#F47D30', accent: '#FFFFFF', speed: 72, shooting: 70, goalie: 80 },
  { code: 'NYR', name: 'New York Rangers',       primary: '#0038A8', secondary: '#CE1126', accent: '#FFFFFF', speed: 78, shooting: 78, goalie: 86 },
  { code: 'OTT', name: 'Ottawa Senators',        primary: '#DA1A32', secondary: '#111111', accent: '#B79257', speed: 80, shooting: 78, goalie: 76 },
  { code: 'PHI', name: 'Philadelphia Flyers',    primary: '#F74902', secondary: '#111111', accent: '#FFFFFF', speed: 70, shooting: 66, goalie: 66 },
  { code: 'PIT', name: 'Pittsburgh Penguins',    primary: '#111111', secondary: '#FCB514', accent: '#FFFFFF', speed: 66, shooting: 74, goalie: 62 },
  // The home team. Its teal is a bit brighter than the official deep teal
  // (#006D75) so it pops on the white ice, the same teal as v1.
  { code: 'SJS', name: 'San Jose Sharks',        primary: '#00A3AD', secondary: '#0B0F10', accent: '#F58220', speed: 90, shooting: 75, goalie: 75 },
  { code: 'SEA', name: 'Seattle Kraken',         primary: '#001628', secondary: '#99D9D9', accent: '#E9072B', speed: 68, shooting: 64, goalie: 66 },
  { code: 'STL', name: 'St. Louis Blues',        primary: '#002F87', secondary: '#FCB514', accent: '#FFFFFF', speed: 74, shooting: 74, goalie: 76 },
  { code: 'TBL', name: 'Tampa Bay Lightning',    primary: '#002868', secondary: '#FFFFFF', accent: '#111111', speed: 86, shooting: 90, goalie: 88 },
  { code: 'TOR', name: 'Toronto Maple Leafs',    primary: '#00205B', secondary: '#FFFFFF', accent: '#FFFFFF', speed: 84, shooting: 90, goalie: 80 },
  { code: 'UTA', name: 'Utah Mammoth',           primary: '#111111', secondary: '#6CACE4', accent: '#FFFFFF', speed: 80, shooting: 76, goalie: 74 },
  { code: 'VAN', name: 'Vancouver Canucks',      primary: '#00205B', secondary: '#00843D', accent: '#FFFFFF', speed: 74, shooting: 72, goalie: 76 },
  { code: 'VGK', name: 'Vegas Golden Knights',   primary: '#B4975A', secondary: '#333F42', accent: '#C8102E', speed: 88, shooting: 86, goalie: 86 },
  { code: 'WSH', name: 'Washington Capitals',    primary: '#C8102E', secondary: '#041E42', accent: '#FFFFFF', speed: 80, shooting: 82, goalie: 80 },
  { code: 'WPG', name: 'Winnipeg Jets',          primary: '#041E42', secondary: '#004C97', accent: '#AC162C', speed: 84, shooting: 82, goalie: 92 },
];

// The code of the team you always play as.
NHL.HOME_CODE = 'SJS';
