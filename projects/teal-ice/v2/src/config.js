// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/config.js
// =====================================================================
//  What this file does:
//    1. Creates NHL, the one shared object that every other file puts
//       its things on (type NHL in the browser console to look inside).
//    2. Holds CONFIG: all the numbers you can change to tune the game.
//    3. Holds COLORS: the teal / black / white / orange theme.
//
//  UNITS (important!):
//    distances in METRES, times in SECONDS, speeds in METRES PER SECOND,
//    angles in RADIANS (3.14 radians = half a turn).
//
//  How the v1 numbers were converted:
//    v1 measured everything in screen pixels. The v1 rink was 1176 pixels
//    long and a real NHL rink is 60.96 m long, so 1 metre = about 19.3 v1
//    pixels. Most numbers below are "the v1 number divided by 19.3", which
//    keeps the speeds and distances feeling the same as v1.
//    The goal is the exception: v1's goal was 5 m wide (a giant arcade
//    goal); v2 uses the real 1.83 m NHL goal. Everything that is about
//    the goal (goalie size and speed, aiming) was re-tuned for the smaller
//    goal, so scoring stays about as easy as in v1. Those lines say
//    "GOAL-SIZED". If goals feel too easy or too hard, these are the
//    numbers to change (GOALIE_SPEED is the simplest one).
//
//  Provides: NHL (the shared object), CONFIG (= NHL.CONFIG),
//            COLORS (= NHL.COLORS), PACES, PACE_ORDER, applyPace,
//            NHL.gameSettings
//  Needs:    nothing. This file must load first (see index.html).
// =====================================================================

'use strict';

// "var" (not const) so NHL is also window.NHL, easy to inspect.
var NHL = {};

const CONFIG = {
  // --- Match rules ---
  PERIOD_SECONDS: 120,      // length of one period (120 = 2 minutes)
  NUM_PERIODS: 3,
  OVERTIME: true,           // tied after the last period? true = sudden-death overtime (next goal wins)
  FACEOFF_TIME: 1.2,        // how long everyone waits at the faceoff before the puck drops
  PERIOD_BREAK_TIME: 2.5,   // pause between periods
  GOAL_CELEBRATION_TIME: 2.5, // seconds between a goal and the next faceoff

  // --- The simulation clock (see main.js) ---
  SIM_RATE: 60,             // the game logic always runs exactly 60 steps per second
  MAX_STEPS_PER_FRAME: 5,   // after a very slow frame, catch up at most this many steps
                            // (then the game slows down a little instead of freezing)

  // NOTE: the speed numbers below (skating, burst, shots, passes, goalies,
  // computer shooting) are the ARCADE values. GAME SPEED in the pause menu
  // swaps in a set from PACES (further down): BROADCAST is the default.

  // --- Skaters ---
  SKATER_RADIUS: 0.6,       // body size. A real player is about 0.5 m across the shoulders;
                            // we use a bigger circle (1.2 m across) so bumps, pokes and pickups
                            // feel like v1 and skaters are easy to see in the 2D view.
  SHOT_BLOCK_RADIUS: 0.3,   // only the skates and shins block a puck sliding on the ice,
                            // so a shot is blocked by this smaller circle, not the whole body
  STICK_REACH: 0.57,        // how far the stick blade reaches past the body
  SKATE_ACCEL: 39.4,        // how quickly you speed up while holding a direction (v1: 760 px/s²)
  SKATE_MAX_SPEED: 14.0,    // normal top speed (v1: 270 px/s). Faster than real (about 11 m/s): arcade!
  GLIDE_FRICTION: 0.75,     // slowing down while gliding forward (lower = more slidey)
  SIDE_FRICTION: 2.8,       // skates grip sideways more than forwards, so turns "carve"
  OVERSPEED_SLOWDOWN: 46.6, // how fast you lose extra speed after a burst ends
  TURN_SPEED: 11,           // how fast a skater turns to face a new direction (radians/second)
  SKATER_BOARD_BOUNCE: 0.35,// how much speed a skater keeps when hitting the boards (0..1)

  // --- Speed burst (SHIFT) ---
  BURST_MAX_SPEED: 22.8,    // top speed during a burst (v1: 440 px/s)
  BURST_KICK: 8.8,          // instant push forward when the burst starts
  BURST_TIME: 0.35,         // how long the burst lasts
  BURST_COOLDOWN: 2.5,      // wait time before you can burst again

  // --- Puck ---
  PUCK_RADIUS: 0.07,        // a real puck is 0.038 m; ours is a bit bigger so it is easy to see
  PUCK_FRICTION: 0.5,       // the puck glides much further than a skater
  PUCK_BOARD_BOUNCE: 0.72,  // share of speed kept after hitting the boards
  PUCK_NET_BOUNCE: 0.1,     // the net's mesh soaks up most of the speed
  NET_FRICTION: 8,          // a puck inside a net gets tangled in the mesh and stops fast
  PUCK_POST_BOUNCE: 0.85,   // the metal posts are bouncy ("ding!")
  PUCK_MAX_STEP: 0.04,      // a hard shot moves over 1 m per step, so the puck is moved in tiny
                            // steps of at most this far (less than its radius) and checked for
                            // walls after each one. Otherwise it could jump through a net.
  PICKUP_RADIUS: 0.93,      // how close the puck must be to your stick blade to grab it
  CATCH_SPEED: 42.5,        // pucks faster than this can't be caught
  NO_PICKUP_TIME: 0.35,     // after a shot or pass, the shooter can't re-grab the puck for this long
  LOSE_PUCK_DISTANCE: 1.24, // if the puck gets stuck this far from your stick, you lose it

  // --- Puck height: lifted shots, saucer passes, the crossbar, deflections ---
  // The puck flies: "z" is its height above the ice (metres), pulled down
  // by gravity. On the ice z = 0.
  GRAVITY: 9.81,            // metres per second per second, like the real world
  CROSSBAR_HEIGHT: 1.22,    // the goal is 1.22 m (4 feet) high
  CROSSBAR_THICK: 0.07,     // a puck crossing the line this close above the crossbar hits it ("ding!")
  PUCK_ICE_BOUNCE: 0.3,     // share of the falling speed kept when the puck bounces on the ice
  PUCK_LAND_KEEP: 0.85,     // share of the sliding speed kept when a flying puck lands
  STICK_HEIGHT: 0.25,       // nobody can pick up (or poke) a puck flying higher than this
  BODY_HEIGHT: 1.8,         // flying lower than this, a hard shot can hit a skater's body
  SHOT_LIFT_FROM: 0.25,     // a shot charged less than this stays on the ice; more lifts it...
  SHOT_LOW: 0.3,            // ...from about this high at the net...
  SHOT_HIGH: 1.05,          // ...to about this high at full charge (top shelf, under the 1.22 m bar)
  SHOT_HEIGHT_ERROR: 0.22,  // how far (metres) a shot's height can be off (more for weak shooters)
  SAUCER_MIN_PEAK: 0.35,    // a saucer pass (lifted over a stick in the lane) flies at least this high...
  SAUCER_MAX_PEAK: 0.5,     // ...and at most this high
  DEFLECT_REACH: 0.4,       // a shot passing this close to another player's stick blade can be tipped
  DEFLECT_TEAMMATE: 0.55,   // chance a teammate in front of the net tips it (toward the net)
  DEFLECT_OPPONENT: 0.3,    // chance a defender's stick knocks it off line
  GLOVE_CATCH: 0.45,        // chance a goalie catches a high shot (above 0.75 m) in his glove

  // --- Shooting (hold SPACE) ---
  CHARGE_TIME: 1.0,         // seconds of holding SPACE for a full-power shot
  SHOT_MIN_SPEED: 29,       // a quick tap
  SHOT_MAX_SPEED: 77.7,     // a fully charged slapshot (the real record is about 48 m/s: arcade!)
  SHOT_STOP_SPEED: 12,      // a shot slower than this can be picked up like any loose puck
                            // (aiming and how far a shot can miss: SHOOTING in src/sim/shooting.js)

  // --- Passing (E) ---
  PASS_MIN_SPEED: 24.9,
  PASS_MAX_SPEED: 39.4,     // keep below CATCH_SPEED so passes can be caught
  PASS_CUT_SPEED: 9,        // a pass faster than this can only be cut off when it runs into...
  PASS_CUT_REACH: 0.5,      // ...an opponent's stick blade (this close to it, metres)
  PASS_CUT_BODY: 0.42,      // ...or his skates
  PASS_LEAD: 0.8,           // aim ahead of a moving teammate (0 = at them, 1 = exactly where they'll be)

  // --- Contact (the puck comes loose when they bump; the POKE CHECK is in moves.js) ---
  STEAL_CHANCE: 0.06,       // chance per try (changed a bit by each team's aggression)
  STEAL_RETRY_TIME: 0.6,    // wait between tries
  POSSESSION_GRACE: 0.45,   // someone who just got the puck can't be robbed for this long

  // --- Body checks (R) ---
  CHECK_RANGE: 3.2,         // R looks for an opponent this close (metres), roughly in front of you
  CHECK_ANGLE: 1.2,         // ...within this angle of where you face (radians, about 70 degrees)
  CHECK_KICK: 4.0,          // the lunge: a push toward him (metres per second)
  CHECK_TIME: 0.35,         // how long the lunge lasts; hit him in this time or it's a miss
  CHECK_COOLDOWN: 1.4,      // wait before the next check
  CHECK_MIN_IMPACT: 1.2,    // closing speed (m/s) needed for the hit to knock him down
  CHECK_DOWN_TIME: 1.0,     // a checked player is down this long (a hard hit: a bit longer)
  CHECK_MISS_TIME: 0.7,     // a missed check leaves you off balance this long (slow to turn and push)
  CHECK_AI_CHANCE: 0.06,    // the computer's chance to try a check when it's close (x aggression;
                            // aggressive = HARD teams check most)

  // --- Switching which Sharks skater you control ---
  SWITCH_MARGIN: 3.1,       // the other skater must be this much closer to the puck to switch (stops flicker)
  SWITCH_WAIT: 1.0,         // and at least this long since the last switch
  SWITCH_FAR: 13,           // somebody is THIS much closer (you are far from the play): don't wait for a rival
  SWITCH_FAR_WAIT: 0.6,     // pass to land, and wait only this long
  SWITCH_LAST: 8,           // outside our zone the last man back counts as this much farther away (he should stay back)
  SWITCH_GRACE: 1.1,        // control jumped by itself: a key you still hold from before doesn't move the new
                            // man for this long, he keeps his place (press any other direction: he is yours at once)
  SWITCH_DUEL: 3,           // this close to the puck carrier you keep your skater
  SWITCH_BEATEN: 4,         // while defending, a skater the carrier already passed counts as this much farther away
  PASS_LOCK_TIME: 1.2,      // after a pass, control stays on the receiver for this long

  // --- Goalies (GOAL-SIZED) ---
  // Tuned with thousands of shots from every spot (the shooting table in
  // status.md): close and in the middle is best, but no spot always scores.
  GOALIE_RADIUS: 0.40,      // body size: 0.8 m across, about a real goalie in the butterfly
  GOALIE_OFFSET: 0.93,      // how far in front of the goal line he stands when the puck is close or wide
  GOALIE_OUT: 1.2,          // ...and how far he comes OUT to cut the angle when it is in front, farther away
  GOALIE_DEEP_AT: 1.3,      // the puck this close: he stands deep...
  GOALIE_FAR_AT: 3,         // ...this far: all the way out
  GOALIE_LOW_AT: 4.5,       // someone carries the puck this close to the net: he gets low and wide...
  GOALIE_LOW_TIME: 0.35,    // ...in this many seconds...
  GOALIE_LOW_WIDER: 0.12,   // ...and covers this much more along the ice, but less up high
  GOALIE_OUT_SPEED: 2.0,    // how fast he moves out and back in (metres per second)
  GOALIE_RANGE: 0.85,       // how far the goalie can slide sideways (stays inside the posts)
  GOALIE_SPEED: 4.0,        // top sliding speed (low enough that a quick corner shot can beat them)
  GOALIE_ANGLE: 0.95,       // how well he stands on the line from the puck to the middle of the net (1 = perfectly)
  GOALIE_REACTION: 0.12,    // seconds before a goalie reacts to a new shot (each shot a bit more or less)
  GOALIE_SET: 0.4,          // a goalie who is SET (standing still, square to the puck) reacts this much quicker
  GOALIE_SET_TIME: 0.7,     // seconds of standing still to get completely set
  GOALIE_SCREEN: 0.14,      // ...plus this for every player blocking his view (a SCREEN), up to two
  GOALIE_SURPRISE: 0.05,    // ...plus this for a one-timer or a tip
  GOALIE_LIMB: 0.20,        // how far a pad, glove or blocker can stretch out from his body (metres)
  GOALIE_LIMB_SPEED: 3.0,   // how fast it stretches (metres per second), after he has reacted
  GOALIE_LIMB_MISS: 0.95,   // at full stretch he misses it this often (less when it is closer to him)
  GOALIE_MISREAD: 1.2,      // the biggest mistake (metres) in guessing where a shot goes
  GOALIE_READ_SPEED: 13,    // a loose puck coming at the net faster than this is "a shot": the goalie slides to meet it
  GOALIE_BOUNCE: 0.22,      // rebounds keep this share of the shot's speed (they stay in front of the net)
  GOALIE_COVER_SPEED: 30,   // shots slower than this are easy: he smothers them...
  GOALIE_HOLD_SOFT: 0.32,   // ...this often; at top shot speed only GOALIE_HOLD_HARD
  GOALIE_HOLD_HARD: 0.05,
  GOALIE_SAVE_SET: 1,       // after a rebound he is this much off balance (0 = not at all)...
  GOALIE_SAVE_LOOK: 0.2,    // ...and needs this many seconds more before he looks up again
  GOALIE_POKE_REACH: 1.35,  // someone carries the puck this close to him: he lunges with his stick...
  GOALIE_POKE_CHANCE: 0.5,  // ...and gets it this often...
  GOALIE_POKE_WAIT: 0.9,    // ...once in this many seconds
  GOALIE_FALL_SPEED: 5,     // a loose puck slower than this in his crease...
  GOALIE_FALL_REACH: 1.15,  // ...and this close to him (metres)...
  GOALIE_FALL_TIME: 0.35,   // ...for this long: he falls on it
  GOALIE_HOLD_TIME: 0.8,    // how long a goalie holds a covered puck before passing it out
  GOALIE_CLEAR_ROOM: 2.2,   // an opponent this close to him (metres) can't grab that pass...
  GOALIE_CLEAR_TIME: 0.25,  // ...for the first moment (seconds)

  // --- Computer players ---
  AI_SHOOT_RANGE: 16.6,     // the AI shoots when about this close to the goal (and has an angle)
  AI_POINT_RANGE: 21,       // point shots (through traffic) from up to this far
  EASY_THINK: 1.1,          // on EASY the rivals take this much longer to react (on top of RIVAL_THINK below)
  AI_LOOK_SMOOTH: 0.1,      // how fast that look follows (per step): lower = calmer
  AI_LOOK: true,            // computer skaters look where they go, or at the puck (not at every little push)
  AI_AIM_ERROR: 0.30,       // biggest aiming mistake (radians) for a team with accuracy 0.
                            // Phase 2 (5v5) raised it from 0.14: with 5 attackers the
                            // computer reached the slot so often that games had 15-20 goals.
                            // It only changes COMPUTER shots, never yours.

  // --- Team ratings (data/teams.js) -> game numbers ---
  // Each team has three ratings from 1 to 99: speed, shooting, goalie.
  // This table turns a rating into the numbers the game uses. Between two
  // columns the game blends smoothly. 60 / 75 / 90 = Easy / Medium / Hard.
  // Re-tuned for 5v5 (Phase 2) with 100 computer-vs-computer matches per
  // level: speed 75 and 90 are now equal and "aggression" is flatter (a
  // tiny difference there decides 5v5 games), and the goalie rating
  // matters more (90 = 10% quicker than 75).
  // The EASY column (60) was raised a little in Dec 2026: an EASY rival now
  // scores about 2 goals a match instead of being hopeless.
  RATINGS: {
    points:     [50,   60,   75,   90,   99],
    speed:      [0.94, 0.96, 1.00, 1.00, 1.01],  // skating speed (1 = normal)       <- "speed" rating
    shotPower:  [0.87, 0.95, 1.00, 1.03, 1.05],  // how hard they shoot (1 = normal) <- "shooting" rating
    accuracy:   [0.57, 0.72, 0.80, 0.83, 0.86],  // computer aim (0 = wild, 1 = perfect) <- "shooting"
    goalie:     [0.85, 0.92, 1.00, 1.10, 1.14],  // goalie quickness (1 = normal)    <- "goalie" rating
    aggression: [0.26, 0.44, 0.62, 0.71, 0.77],  // how hard the computer chases, pokes and shoots
                                                 //   <- the average of the three ratings ("overall")
  },
  EASY_BELOW: 70,           // overall rating below this = EASY
  HARD_FROM: 82,            // overall rating from this up = HARD (in between = MEDIUM)

  // --- Effects (only for the looks, they never change the game) ---
  SHAKE_TIME: 0.45,         // how long the screen shakes after a goal
  SHAKE_STRENGTH: 9,        // how far it shakes (screen pixels)
  SPRAY_SIDEWAYS_SPEED: 4.66, // skidding sideways faster than this throws up ice spray
  MAX_PARTICLES: 500,       // safety limit so old laptops stay smooth

  // --- Sound ---
  VOLUME: 0.6,              // 0 = silent, 1 = loudest (M mutes in the game)

  // --- 3D graphics quality (only the looks; never changes the game) ---
  // Press G in the game to switch: AUTO -> LOW -> MEDIUM -> HIGH -> AUTO.
  // The browser remembers your choice. F shows the frames per second.
  // AUTO starts at the level that worked last time (HIGH the first time),
  // measures the frames per second for a few seconds of play, and steps
  // down one level if it is below AUTO_MIN_FPS.
  // The new player models (render3d/skaterbody.js and goaliebody.js). 'all' = everybody: skaters, benches and
  // goalies; 'off' = the old models, still complete; 'one' = only the first player of your team is new.
  NEW_SKATER: 'all',
  GRAPHICS: {
    low: {
      label: 'LOW',
      maxPixelRatio: 1,     // never draw more pixels than the screen's CSS size
      msaa: false,          // smooth edges with FXAA (a cheap blur of jagged edges) instead
      shadows: 0,           // 0 = soft round "blob" shadows only; a number = real shadow map size
      reflection: false,    // the blurred "real" reflection in the ice (a second camera: costly)
      mirror: false,        // the cheap mirror image of players, boards and nets in the ice (mirror.js)
      bloom: false,         // the glow around bright lights
      crowd: 0.45,          // share of seats with a person in them (0..1)
      crowdMoves: false,    // people bob and jump (cheap, done by the graphics card)
      crowdCards: 0,        // from this lower-bowl row back (and the whole upper bowl), people are flat
                            // painted "cards" (2 triangles) instead of round shapes (64): 0 = everyone, 99 = nobody
      scratchSize: 512,     // skate-mark picture size (pixels across)
      iceSize: 2048,        // ice picture size (pixels across)
    },
    medium: {
      label: 'MEDIUM',
      maxPixelRatio: 1.25,
      msaa: true,           // proper smooth edges (multisampling)
      shadows: 1024,
      reflection: false,
      mirror: true,
      bloom: false,
      crowd: 0.93,
      crowdMoves: true,
      crowdCards: 7,
      scratchSize: 1024,
      iceSize: 2048,
    },
    high: {
      label: 'HIGH',
      maxPixelRatio: 2,
      msaa: true,
      shadows: 2048,
      reflection: true,
      mirror: true,
      bloom: true,
      crowd: 1,
      crowdMoves: true,
      crowdCards: 99,
      scratchSize: 2048,
      iceSize: 4096,
    },
  },
  AUTO_MIN_FPS: 50,         // AUTO steps down when a few seconds of play average below this
};
NHL.CONFIG = CONFIG;

// ---------------------------------------------------------------------
//  GAME SPEED (the "pace"): Esc -> Settings -> GAME SPEED
// ---------------------------------------------------------------------
//  Two sets of speed numbers. applyPace() copies one set over the
//  numbers in CONFIG above, so the rest of the game just reads CONFIG.
//    BROADCAST (the default): close to a real NHL game on TV. Top speed
//      about 11 m/s (40 km/h), a small burst, the hardest slapshot about
//      48 m/s (173 km/h, near the real record).
//    ARCADE: the original, faster v1 feel (the numbers above).
//  Every number not listed here is the same in both.
//  The goalie, steal and computer numbers in BROADCAST were re-tuned with
//  computer-vs-computer matches so Easy / Medium / Hard still feel right
//  (see the "balance" notes in status.md).
const PACES = {
  arcade: {
    label: 'ARCADE',
    SKATE_ACCEL: 39.4, SKATE_MAX_SPEED: 14.0, TURN_SPEED: 11, OVERSPEED_SLOWDOWN: 46.6,
    BURST_MAX_SPEED: 22.8, BURST_KICK: 8.8, BURST_TIME: 0.35, BURST_COOLDOWN: 2.5,
    SHOT_MIN_SPEED: 29, SHOT_MAX_SPEED: 77.7,
    PASS_MIN_SPEED: 24.9, PASS_MAX_SPEED: 39.4, CATCH_SPEED: 42.5,
    GOALIE_SPEED: 3.0, GOALIE_REACTION: 0.16, GOALIE_COVER_SPEED: 30, GOALIE_READ_SPEED: 13,
    AI_SHOOT_RANGE: 16.6, AI_AIM_ERROR: 0.30,
    RATING_SPEED: [0.94, 0.96, 1.00, 1.00, 1.01],   // = RATINGS.speed above
    // How long the rivals take to react when you play (1 = normal). ARCADE is
    // much faster, but YOUR reaction time stays the same. So the rivals react
    // slower here; without this an average player hardly ever won.
    RIVAL_THINK: 1.4,
  },
  broadcast: {
    label: 'BROADCAST',
    SKATE_ACCEL: 31.0, SKATE_MAX_SPEED: 11.0, TURN_SPEED: 10, OVERSPEED_SLOWDOWN: 40,
    BURST_MAX_SPEED: 12.8, BURST_KICK: 2.6, BURST_TIME: 0.45, BURST_COOLDOWN: 3.0,
    SHOT_MIN_SPEED: 20, SHOT_MAX_SPEED: 48,
    PASS_MIN_SPEED: 15, PASS_MAX_SPEED: 26, CATCH_SPEED: 30,
    // Slower shots give goalies more time, so they slide slower and react
    // a little later (otherwise almost nothing goes in)
    GOALIE_SPEED: 2.65, GOALIE_REACTION: 0.225, GOALIE_COVER_SPEED: 21, GOALIE_READ_SPEED: 9,
    AI_SHOOT_RANGE: 15.0, AI_AIM_ERROR: 0.30,
    // With a small burst, raw skating speed matters more: a speed rating of
    // 90 is 1.5% quicker than 75 (in ARCADE they are equal)
    RATING_SPEED: [0.94, 0.98, 1.00, 1.015, 1.025],
    // A touch slower than normal, so that an average player wins about half
    // of the matches on MEDIUM
    RIVAL_THINK: 1.12,
  },
};
const PACE_ORDER = ['broadcast', 'arcade'];
NHL.PACES = PACES;

// The settings that change the GAME (not just the looks). The pause menu
// (ui/pausemenu.js) changes them and the browser remembers them; the game
// logic only reads them here, so a test can set them and get the same
// match every time.
//   pace:       'broadcast' or 'arcade'
//   difficulty: 'team' (the rival's own ratings) or 'easy' / 'medium' / 'hard'
//   autoLines:  true = the Sharks change lines by themselves when tired (X always works)
//   strategy:   the Sharks' style: 'balanced', 'attack' or 'defend' (tactics.js)
//   rules:      the real NHL rules, each on or off (sim/rules.js)
NHL.gameSettings = { pace: 'broadcast', difficulty: 'team', autoLines: true, strategy: 'balanced', camera: 'tv', keyHints: true,
  rules: { goalie: true, offside: true, penalties: true } };

// Copy one pace's numbers into CONFIG. Called when a match starts and
// when you change GAME SPEED in the pause menu.
function applyPace(name) {
  const pace = PACES[name] || PACES.broadcast;
  NHL.gameSettings.pace = PACES[name] ? name : 'broadcast';
  for (const key in pace) {
    if (key === 'RATING_SPEED') CONFIG.RATINGS.speed = pace[key].slice();
    else if (key !== 'label') CONFIG[key] = pace[key];
  }
}
applyPace('broadcast');

// Colours used all over the game (teal / black / white / orange theme)
const COLORS = {
  teal: '#00a3ad',
  tealDark: '#006d75',
  orange: '#f58220',
  black: '#0b0f10',
  white: '#ffffff',
  ice: '#eef7fa',
  iceShade: '#dcebf1',
  hockeyRed: '#d2262f',
  hockeyBlue: '#1f56b5',
  crease: 'rgba(110, 180, 235, 0.45)',
  boards: '#0b0f10',
};
NHL.COLORS = COLORS;
