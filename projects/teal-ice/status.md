# Teal Ice: status

## Start here (last updated 25 Dec 2026: there is a phone version; now Nara plays on his phone)
**What it is:** "NHL 27 — Firas Edition", a 3D ice hockey game for the browser, a private gift from Nara
to his friend Firas. You play the Sharks, 5 against 5, against any of 31 rivals. It lives in `v2/`.
(`game/` is version 1, "Teal Ice": finished, simple, shareable. Leave it alone.)

**How to open it:** double-click `v2/index.html`. No internet, no installs. All keys are in `v2/README.md`
and in the game under Esc -> CONTROLS.

**On a phone:** the same game packed into ONE file (about 1.8 MB), played with thumb buttons, phone on its side.
Make the file with `node tools/build-phone.js <where>` in `v2/` (not kept in the project; build it again after a change).
Buttons and tips: "The phone version" in `v2/README.md`. Private: nothing online except the owner-only link below, which Nara approved on 25 Dec.

**Finished:** 3D arena, players and crowd (plus Classic 2D on V) · three cameras (C) · pause menu with
settings · aimed and lifted shots, passes, one-timers, fakes, shield, poke, body check, shot block ·
stamina and line changes · three strategies · 31 rivals with five playing styles and
habits of their own · goalies with their own moves, real rebounds · goal replay and a free-camera
instant replay · crowd, music and sounds · own logos and sounds · hints for new players · the mouse works in every menu ·
a referee with three real NHL rules: goalie whistle, offside, penalties (each with its own switch).

**Balance now, with all three rules ON** (how often a computer stand-in for a person wins; average player MEDIUM
1200 matches, HARD 600, EASY 400, the others 200 to 400). About 5 goals a match, both sides together:

| | EASY | MEDIUM | HARD |
|---|---|---|---|
| Average player | 88% | 50% | 25% |
| Beginner | 57% | 19% | 6% |
| Good player | 94% | 74% | 48% |

**Still weak:** often nobody is open for the puck carrier (three ideas tried, none helped: leave it) ·
speed is measured without a real graphics card · everything is measured with stand-ins, nobody has
played it for real yet.

**Waiting for Nara (phone, 25 to 28 Dec):**
(Azalea checked the built file and sent it to him in the chat on 25 Dec. He has an iPhone 12 Pro Max and the file would not open there. He said yes to a private link, so the game is now a claude.ai page that only he can open: https://claude.ai/artifact/BQWiV5a6zByge4KbwX7WaX . Don't share it wider without his yes; offer to delete it after his test days.)
- Does it open, turn, and make sound? Which phone is it?
- The FPS number: pause -> SETTINGS -> FPS COUNTER -> ON, play a minute, tell the number. This decides what we polish first.
- Are the buttons in the right place for his thumbs? Does a thumb ever hide the puck?

**Waiting for Nara (any time):**
1. Play 2-3 matches on MEDIUM and say what feels wrong. Try: hold SPACE early when they have the puck,
   Q when a rival comes within a stick length, and a fake (Q while charging) from 10-15 m out.
2. Say if he and Firas like the new players and goalies (he got before/after pictures and a zip on 24 Dec; no answer yet). The old models are still there: `NEW_SKATER: 'off'` in `v2/src/config.js`.
3. Do the whistles feel right? About 7 stops a match. A rule that annoys can be switched off: Esc -> SETTINGS -> RULES.

**Pressing R (body check) again and again** is no longer the best way to win: 49% on MEDIUM (it was 71%), 23% on HARD (it was 32%).

**The plan in `PLAN-v2-next.md`:** parts 1-3 finished 24 Dec (mouse in the menus, new player models, three real NHL rules),
part 4 (the phone version) finished 25 Dec as a first playable version. Nothing else is planned until Nara has played. Not now (his decision): lighting, crowd and ice looks, icing, pulled
goalie, shootout, season, 2 players, gamepad, online.

**Run the tests:** double-click `v2/tests/gameplay-tests.html` (111, the match and its rules, about a minute) and
`v2/tests/unbreakable-tests.html` (33, the whole game and the phone version, some minutes). Both must say all passed.

**Where the details are:** `v2/README.md` (keys, settings, what each file does) · below in this file:
"Deeper gameplay", Rounds 2-7, "Mouse in the menus", "The new skater", "Everybody new", "The referee" and "The phone version" (newest at the end) · the plans `PLAN-v2.md`, `PLAN-v2-gameplay.md`, `PLAN-v2-next.md`.
Everything under this line is the old diary, oldest first.

---

**CEO:** Games CEO · **Started:** 29 Nov 2026 · **Last updated:** 2 Dec 2026 (v2 Phase 5 done, Phase 4 audio built)
**Spec (source of truth):** `projects/teal-ice/spec.md` · **Guide for Nara:** `projects/teal-ice/README.md`

A browser arcade ice-hockey game, a gift from Nara to his friend Firas (Sharks fan).
**State: all 6 build steps done and tested. Ready for Nara to play-test.**

## What's built
- [x] 1. Rink + one skater with slidey physics: rounded-corner boards, glide plus sideways
  grip (turns carve), SHIFT burst with a cooldown ring.
- [x] 2. Puck, pickup, shooting, board bounces, goals and score. Hold SPACE to charge (power
  bar), aim assist toward goal corners. Nets with posts: a goal only counts across the goal
  line from the front; the sides and back block.
- [x] 3. Teammates, rivals, goalies, AI: 2 skaters + 1 goalie per team, E to pass (leads
  the receiver), stealing by contact or stick, auto-switch with hysteresis, and AI that
  presses, defends, gets open, passes and shoots. Goalies slide in the crease with reaction
  time and top speed; saves deflect or get covered, then passed out.
- [x] 4. Clock, periods, faceoffs, menus: 3 x 2:00, sudden-death OT (clock shows "OT"). Flow
  is title, team select, game, result, title. P to pause, auto-pause when the window loses
  focus.
- [x] 5. Firas touches:
  - Title "TEAL ICE" / "Made exclusively for Firas 🦈" with an original shark fin gliding
    over water.
  - Credits on C.
  - GOAL! banner with "Firas would be proud!" on every Fins goal.
  - Exact win/loss texts.
  - Web Audio horn, whistle, buzzer, puck clicks, board thuds, post ding. M mutes.
- [x] 6. Polish: screen shake on goals, ice spray (hockey stops, hard turns, bursts, shots),
  a teal/orange goal burst, and confetti on the win screen.

Commits (branch `claude/friendly-hawking-db67du`, not pushed):
- Step 1: b3d28eb
- Step 2: 92c8705
- Step 3: cf4b9ec
- Step 4: 0d4ab21
- Step 5: caa8159
- Step 6: 6c6e8aa
- README + final status: the commit after these.

## How to run
Double-click `projects/teal-ice/game/index.html`. It works offline, with no installs.
Details are in the README.

## Controls
- WASD / arrows: skate.
- SPACE: hold to charge, release to shoot.
- E: pass.
- SHIFT: burst.
- P: pause (Q while paused quits to the title).
- M: mute.
- C: credits (title screen).
- Team select: W/S or arrows, then SPACE/Enter. Esc goes back.

## Main settings (top of `game/game.js`)
- `CONFIG`:
  - Match rules: `PERIOD_SECONDS` 120, `NUM_PERIODS` 3, `OVERTIME` true.
  - Skating: `SKATE_MAX_SPEED`, `GLIDE_FRICTION`, `SIDE_FRICTION`, `TURN_SPEED`.
  - Burst: `BURST_*`.
  - Puck: `PUCK_*`, `CATCH_SPEED`, `NO_PICKUP_TIME`.
  - Shooting: `CHARGE_TIME`, `SHOT_MIN/MAX_SPEED`, `AIM_ASSIST_*`.
  - Passing: `PASS_*`.
  - Stealing: `STEAL_*`.
  - Switching: `SWITCH_*`.
  - Goalies: `GOALIE_*`.
  - AI: `AI_SHOOT_RANGE`, `AI_AIM_ERROR`.
  - Goals: `GOAL_*`.
  - Effects: `SHAKE_*`, `SPRAY_*`, `MAX_PARTICLES`.
  - Sound: `VOLUME`.
  - Technical: `MAX_DT` (1/30 s cap).
- `TEAMS`: name, short name, difficulty label, colours, and stats (speed, shotPower,
  accuracy, aggression, goalie).
  - Fins: teal / black / orange.
  - Desert Coyotes (EASY): sand / brown.
  - Frost Kings (MEDIUM): purple / silver.
  - Nowhere Knights (HARD): crimson / black.
- The code is in 19 numbered sections, listed at the top of the file.
- `window.game` is a debug handle for testing; `game.autoPlay` (off) lets the computer play
  the Fins in tests.

## How it was tested
- Every step was tested in headless Chromium with Playwright, driven by real key presses,
  with zero console errors. Screenshots were reviewed after each step.
- Final full play-through: title, credits, team select, a 3-period game (shortened in the
  test only), pause/resume, result screen, title. Zero errors or warnings.
- 1366x768 laptop window at 1x and 2x pixel density: 16:9 kept, no scrollbars, sharp.
- Robustness sweep: 864,000 simulated frames with uneven frame times. No NaN, nothing
  escapes the rink, no skater inside a net, no missed goals.
- Balance: AI-vs-AI simulations (the computer also plays the Fins). Fins results:

  | Rival | W-L-T | Goals per game, Fins vs rival |
  |---|---|---|
  | Easy | about 40-0 | 7.8 vs 1 |
  | Medium | about even | 5.4 vs 5.4 |
  | Hard | about 8-28 | 4.5 vs 6.6 |

- Shot test: a full-charge shot at a corner from the top of the faceoff circles scores
  reliably. Half-power and long shots are usually saved. Being about 9 degrees off the
  corner halves the scoring chance.

## Known rough edges
- Balance was tuned with computer-vs-computer games. A human plays differently, so it needs
  Nara's play-test.
- Fonts: titles use Arial Black (Windows/Mac). Other systems fall back to a plain bold font.
- Emoji (🦈 🏆) depend on the computer's emoji font. They're fine on Windows 10/11 and Mac.
- The AI sometimes bunches up in scrums and passes a lot. Steals are partly luck (a chance
  per touch).
- Arcade simplifications, on purpose: no offside, icing or body checks, and the puck never
  leaves the ice. Goalies only slide sideways.
- Overtime has no time limit.
- Keyboard only (no gamepad).

## What's next
- Nara play-tests and tells us what feels off (too easy/hard, too fast/slow, too many goals).
- After that: tune numbers in `CONFIG` / `TEAMS`, then send to Firas (zip or GitHub Pages;
  see the README).
- Ideas for v2:
  - 2 players on one keyboard (WASD vs arrows, or co-op vs the AI).
  - Online 1v1 (needs a small server or WebRTC; hire `multiplayer-checker`).
  - Season mode: play all three rivals, with a standings table and trophy, saved in the
    browser.

## Open questions for Nara
- Overtime has no time limit (sudden death until someone scores). Keep it, or add e.g. a
  5-minute OT and then a shootout?
- Happy with the rival colours and the "Nowhere Knights" name?
- The game is high-scoring (around 8-11 goals in a full game between equal teams) so the
  "Firas would be proud!" moment comes often. Fewer goals? Raise `GOALIE_SPEED` a little.

---

# v2: "NHL 27 — Firas Edition" (private version)

**Plan:** `PLAN-v2.md` (approved by Nara, 29 Nov 2026) · **Nara's request:** `v2-request.md`
**Folder:** `projects/teal-ice/v2/`. v1 in `game/` stays untouched and is the shareable version.

Nara's decisions:
- Firas starts it by double-clicking: no server, Three.js r159, and `roster.js` instead of `roster.json`.
- Logos and sounds are added through an in-game Custom Content menu.
- Real 5v5, and all 32 NHL teams.
- Private only: real NHL names are used, so it must not be posted publicly.
- v1 was uploaded to Nara's Google Drive as "Teal Ice.zip" (private link, not shared yet).

| Phase | What | Status |
|---|---|---|
| 0 | Move house: split into files, event system, metres, 32 teams, roster.js, new title | **Done** |
| 1 | 3D rink + broadcast camera (capsule players), V toggles 2D/3D | **Done** |
| 2 | Real 5v5 + positional AI, minimap (N) | **Done** |
| 3 | Player models + animations | **Done** |
| 4 | Audio system (mixer, reactive crowd, organ, goal song, custom sounds) | **Built and tested** (2 Dec 2026, after Phase 5); Nara to listen |
| 5 | Arena, crowd, effects (visual overhaul) | **Done** (2 Dec 2026) |
| 6 | Replays, menus, logos, polish | Not started |
| 7 | Laptop performance pass | Not started |

Rule: after each phase, Nara plays it on his laptop before the next phase starts.

## Phase 0: done (night run, 1 Dec 2026)
How to run: double-click `projects/teal-ice/v2/index.html`. Guide: `v2/README.md`.

What was built:
- v1's single 2,761-line file split into ~25 plain-script files (no modules, no fetch, so
  double-click works). Every file starts with a plain-English header.
- One shared `NHL` object, and an event system (`src/events.js`). The game logic only
  announces events (`goal`, `shot`, `post`, `save`, `boardHit`, `puckDrop`...). Sounds and
  effects listen. The game logic never draws and never plays sounds.
- Simulation in metres on a real NHL rink (60.96 × 25.91 m, 8.53 m corners, real lines,
  circles, crease, trapezoid) and the real 1.83 m goal. Goalie and aiming numbers were
  re-tuned for the smaller goal (marked "GOAL-SIZED" in `src/config.js`).
- Fixed 60 steps per second with an accumulator (`src/main.js`). A slow frame runs extra
  steps; after a freeze, at most 5 steps per frame, then the rest is dropped.
- Seeded random numbers for the game logic, so the same seed gives the same match
  (needed for replays later). Looks-only effects use their own random numbers.
- `data/teams.js`: all 32 teams (name, code, approximate colours, invented 1-99 ratings).
  Sharks are home. 60/75/90 ratings = v1's Easy/Medium/Hard.
- `roster.js` (`ROSTER = {`...): 6F/4D/2G placeholders per team. Broken or missing teams
  fall back to placeholders and a note shows on the team-select screen.
- Team select: a scrolling 3-column grid of the 31 rivals plus a panel with colours,
  ratings and starting goalie.
- New texts: title "NHL 27 — FIRAS EDITION", "Made exclusively for Firas 🦈",
  "FIRAS WOULD BE PROUD!", "Sharks win! GG Firas 🏆", credits "Made by Nara for Firas" +
  "Private fan-made gift. Not affiliated with the NHL, any NHL team, or EA."
- `v2/README.md`: how to run, edit the roster/teams/config, and "private, don't post online".
- Small fix in testing: a new match now resets the control-switch timers, so a seed always
  replays exactly.

How it was tested (headless Chromium, 1280x720):
- Zero console errors or warnings.
- Full flow with real key presses: title, credits, team select (right arrow through all 31
  rivals, wraps; down arrow to the last row), game, skating/shooting/passing/burst, pause
  (time stops), a goal, result screen "Sharks win! GG Firas 🏆", back to title.
- Events: all match and menu events fired in the flow, and shot/pass/steal/burst/boardHit/
  post/save in a 4-minute computer-vs-computer stretch. Sound + effect listeners attached.
- Fixed timestep: 2,000 uneven fake frames (1 to 70 ms) gave exactly 3,416 steps for
  56.9 s; 200 ms frames run 5 steps each and drop the rest; the same seeded match at
  60 fps, 20 fps and mixed frame times ends in exactly the same positions and score.
- Balance, computer vs computer, 100 full matches per level (3 × 2:00 + OT), no overrides:

  | Rival | v1 W-L | v1 goals/game | v2 W-L | v2 goals/game |
  |---|---|---|---|---|
  | Easy (60) | 100-0 | 7.7 : 1.1 | 100-0 | 7.8 : 0.7 |
  | Medium (75) | 67-33 | 6.4 : 5.4 | 67-33 | 6.5 : 5.0 |
  | Hard (90) | 20-80 | 4.7 : 7.3 | 14-86 | 4.1 : 7.2 |

  Across 7.4 million steps: puck never left the rink, no skater inside a net, no missed
  goals, no NaN. (Skaters can overlap the boards by up to 4 cm for one step after a body
  bump, the same as v1; it is fixed the next step.)
- Shot accuracy (aim assist 0.88): full-power corner shots score 88/100/56% at 0/5/9
  degrees off, v1 100/100/47%.
- Broken roster test (a team missing, a team not a list, a bad number, an unknown team):
  the game runs, placeholders are used, 7 problems listed.
- `git diff projects/teal-ice/game` empty: v1 untouched.

### Questions for Nara (Phase 0)
- Team colours and ratings in `data/teams.js` are typed from memory and invented. Check
  your favourite teams' colours, and whether the EASY/MEDIUM/HARD labels feel right.
- The Sharks are rated speed 90 / shooting 75 / goalie 75, so they play exactly like v1's
  Fins. Change them in `data/teams.js` if you want the Sharks stronger or weaker.
- The puck and players are real size now, so they look small in the 2D view. The 3D view
  (Phase 1) is where they get bigger on screen.

## Phase 1: done (night run, 1 Dec 2026)
Matches are now shown in 3D from a TV-style camera. **V** switches to the Classic 2D view
and back. Menus are still the 2D canvas screens.

What was built:
- `v2/lib/three.min.js`: Three.js r159 from npm (`three@0.159.0`, `build/three.min.js`),
  saved in the folder (no internet needed), licence in `v2/lib/THREE-LICENSE.txt`.
  One change: its first line printed a "this build is deprecated" console warning, which
  was swapped for `void 0,` (does nothing). A note at the top of the file says so.
- `v2/src/render3d/` (every file has a plain-English header):
  - `scene.js`: WebGL check, renderer, scene, lights, and `simTo3d(x, y, height)`, the one
    place where game metres become 3D: game (x, y) becomes 3D (x, height, y).
  - `rink.js`: the ice picture is painted by the 2D view's own `drawRinkLines()` onto a
    2048-pixel canvas (`paintOnOtherCanvas` in `render2d/view.js`) and laid on the 3D ice.
    White boards with a yellow kick strip and a teal rail, built from the same
    rounded-corner shape the puck bounces off.
  - `nets.js`: red posts and crossbar, frame, see-through white mesh, real 1.83 × 1.22 m.
  - `players.js`: capsule skaters (team colour, stripe, darker helmet with a visor that
    shows facing, stick whose blade sits where the game holds the puck, gloves, soft
    shadow), wider goalies with white pads and mask, the puck, and the orange control ring
    with the teal burst arc.
  - `effects.js`: the ice spray and goal bursts as dots (same particle list as 2D).
  - `camera.js`: the broadcast camera, 23 m up and 28 m back, looking down about 39°,
    FOV 38°. It follows the puck along the rink with smoothing and 0.3 s of look-ahead,
    is clamped at ±12.5 m so it barely shows past the end boards, and shakes after goals.
  - `frame.js`: draws a 3D frame, then the overlay on the see-through 2D canvas:
    scoreboard, FACEOFF/GOAL!/period messages, the power bar above your skater, pause,
    "sound off".
- `v2/src/views.js`: 3D is the default; V toggles (a short note shows "3D VIEW" or
  "CLASSIC 2D VIEW"); the choice is remembered by the browser. If WebGL is missing or
  `three.min.js` is missing, it uses Classic 2D and writes a `console.info` line, not an
  error.
- The game logic is unchanged: both views read the same `NHL.game`.

How it was tested (headless Chromium, 1280x720, scripts in the scratchpad):
- Full flow in 3D mode with real keys (title, credits, team select through all 31 rivals,
  game, skate/shoot/pass/burst, pause, goal, result, title): 42 checks pass.
- Up is up: holding W for 0.6 s moved your skater 50-100 px up the screen, S down,
  D right, A left (checked twice).
- Camera: in two runs of computer play (900 and 1,800 steps), the camera's x followed the
  puck's x with a correlation of 0.98, never went past ±12.5 m, and stayed on average
  0.4-0.5 m from the (clamped) puck position.
- Screenshots: puck at the left end, centre and right end, a natural 3D goal, the goal
  banner, the power bar, V to 2D and back, title and team select.
- Same match whether drawn in 3D at 20 fps or 2D at 60 fps: identical positions and score
  after 60 s (the view never changes the game).
- Fallbacks: with WebGL switched off, and with `three.min.js` missing, the game starts in
  Classic 2D with one `console.info` line and zero errors; V then shows "3D is not
  available on this computer". A saved "2D" choice is remembered.
- Full computer-vs-computer match in 3D through the real game loop (requestAnimationFrame,
  3 × 2:00, Sharks vs Carolina, HARD): reached the result screen, 5-11, in 517 s of
  real time. 25,926 game steps + 85 s of dropped catch-up time = exactly the real time.
  Zero errors.
- Console: zero errors and zero warnings from the game. Headless Chromium itself prints
  4 "GPU stall due to ReadPixels" driver messages whenever any WebGL canvas is on screen.
  A bare test page that only clears a WebGL canvas prints the same 4, so they come from
  headless software rendering, not from the game; a real laptop GPU doesn't print them.
- FPS in headless: about 11 FPS in 3D (6-12), 53 FPS on the 2D menus. That is software
  rendering with no GPU, so it says nothing about a real laptop. At 11 FPS the game hits
  its catch-up limit (5 steps per frame) and runs a bit slower than real time instead of
  jumping.
- Laptop window 1366x657 at 1x and 2x pixel density: both canvases fill the 16:9 area, no
  scrollbars, 3D drawn at full sharpness (2336x1314 pixels at 2x).
- `git diff projects/teal-ice/game` is empty: v1 untouched.

### Questions for Nara (Phase 1)
- **Please play both phases on your laptop now** (the plan's rule was to play after each
  phase; this night run did Phase 0 and 1 together). Check that it feels smooth in 3D. If
  it stutters, press V for Classic 2D and tell us; Phase 7 adds graphics settings.
- **Camera:** it looks down about 39° and shows about 44 m of the 61 m rink. Want it
  closer (bigger players, less rink) or wider? The numbers are at the top of
  `src/render3d/camera.js`.
- The shot power bar is drawn on the see-through 2D layer, just above your skater's head
  (the plan allowed "HTML or a sprite"; this is the same idea and reuses the 2D drawing).
- The arena outside the rink is plain dark for now. Crowd, glass, lights and ads come in
  Phase 5; real player models in Phase 3.
- The puck is drawn 24 cm wide (a real one is 7.6 cm) so you can follow it from the TV
  camera. OK?
- Decision made: Three.js r159's file prints a "deprecated" warning on every start. I
  removed only that warning line (MIT licence allows it, and it's noted in the file),
  because the rule is zero console warnings.

## What Phase 2 (real 5v5) needs to know
- Everything 3v3-specific is in the game logic (`src/sim`), not in the views:
  - `FACEOFF_SPOTS` in `sim/match.js` has 2 spots per team;
  - `team.lineup.skaters` in `sim/teams.js` takes the first F and the first D;
  - `teammateOf()` in `sim/ai.js` returns the ONE other teammate. It is used by passing
    (`E`), control switching (`updateControlSwitch` in `sim/skaters.js`), goalie clears
    and the AI.
- The 3D view rebuilds itself when the number of skaters changes (`buildKey` in
  `render3d/players.js`), and the ring follows `game.controlled`, so 10 skaters need no
  render changes. 10 capsule skaters is about 100 small meshes: fine for now. Phase 3's
  models may need merging.
- On 2x screens the 3D is drawn at 2x (`resize3d` in `render3d/scene.js`). If laptops
  struggle, Phase 7 can lower that.
- The minimap (N) can reuse `paintOnOtherCanvas()` (render2d/view.js), which already draws
  the 2D rink onto another canvas at any size.
- Testing approach that worked: run `updateMatch(1/60)` in a loop inside the page for
  fast computer-vs-computer matches; `game.autoPlay = true` lets the computer play the
  Sharks; same seed = same match. Compare against v1 or against Phase 1 numbers.

## Phase 2: done (night run, 1 Dec 2026)
Real 5 vs 5: each team has 3 forwards (LW, C, RW), 2 defence (LD, RD) and a goalie, and the
computer plays like a team with positions, not 5 players chasing the puck.

What was built:
- **Line-up** (`src/sim/teams.js`, `pickLineup`): the first 3 forwards in `roster.js` play
  LW, C, RW, the first 2 defence play LD, RD, and the first goalie is in net. A team with too
  few forwards or defence gets placeholder players with free numbers (a note shows on the
  team-select screen). The `roster.js` header explains it.
- **The coach** (new file `src/sim/tactics.js`), once per game step for each team:
  - Team mode: attack / defend / loose puck (whose loose puck = who touched it last,
    new `puck.lastTeam`).
  - ONE presser chases the carrier or the loose puck. Chosen by "who gets there first"
    (distance, minus closing speed, plus a cost for a beaten skater or a defenceman deep in
    the other end), with hysteresis: someone else must be 2.5 m "closer" and the presser
    keeps the job at least 0.4 s. A pass receiver chases his own pass. For the Sharks with
    you playing, YOU are the presser (the AI teammates leave the puck to you).
  - Marking: the others pair up with one attacker each (cheapest pairs first, old pairs get
    a 2.5 m bonus so they don't swap). Defence take the attackers deep in our zone,
    forwards take the points. The marking spot is goal-side of the attacker, closer near
    our net, and leaning into the passing lane from the puck.
  - Slot guard: when the puck is in our zone, the defenceman nearest our net stands
    between the puck and the net (2.6 to 6 m out).
  - Shape with the puck: defence hold the blue line at the points in the attacking zone
    (or trail the play, wide near our net on a breakout); forwards fill lanes ahead of the
    puck, wingers wide on the boards for the breakout, and in the attacking zone one
    forward goes to the net (the centre, or the weak-side winger if the centre has it)
    while the others take the circles.
  - Getting open: when a teammate carries, each player tests 7 spots around his position
    and picks the one with the clearest passing lane and the most room.
  - At most 2 per team near the puck (5 m): anyone else's spot is pushed out, except in a
    scramble within 7 m of a net.
  - `bestPassTarget()` replaces the old `teammateOf()`: scores every teammate on lane room
    (opponents and goalie, skipping the first 0.9 m), how open the receiver is, forward
    progress, scoring spot, distance (too short / too long), and never across our own net.
    Used by the AI, by your E key, and by goalie clears.
- **The player** (`src/sim/ai.js`, rewritten top half): carrier shoots with an angle and a
  clear lane, passes to the best open teammate when pressured (under 3 m), when a teammate
  has a much better scoring spot, or to break out of our own end; otherwise carries to the
  slot and dodges. Presser chases or cuts off the carrier. Everyone else goes to the
  coach's spot. AI targets are now kept inside the rounded corners too.
- **Your control** (`src/sim/skaters.js`): E passes to the best teammate in the direction
  you hold (or face if you hold nothing), within 60 degrees; if nobody is that way it
  picks the best open teammate. Auto-switch picks the Sharks skater nearest where the puck
  will be in 0.25 s, only when 3.1 m closer than your current one (hysteresis), and control
  goes to the pass receiver. You start each faceoff on the centre.
- **Faceoffs** (`src/sim/match.js`, `FACEOFF_LINEUP`): centres 1.9 m from the dot, wingers
  just outside the centre circle (5.8 m out) beside them, defence back near their own blue
  line (10.5 m). The faceoff is a fair 50/50 (whichever centre the dropped puck rolls toward).
- **Minimap** (new file `src/render2d/minimap.js`): N toggles a 250-pixel top-down rink in
  the bottom-right corner of the 3D view (painted once with `paintOnOtherCanvas`, then only
  dots each frame: team colours, bigger goalies, puck, orange ring for you). Off by default;
  the browser remembers the choice. In the 2D view N still toggles it (note says "shows in
  the 3D view").
- **Balance** (`src/config.js`): `AI_AIM_ERROR` 0.14 to 0.30 (computer shots only; your
  shots unchanged). Ratings table: speed 75 = 90 = 1.00, aggression [0.30, 0.40, 0.62,
  0.68, 0.76], goalie [0.85, 0.90, 1.00, 1.10, 1.14]. Lane room for a pass 1.9 m.
- Pause help and README: E and N described, 5v5 section, roster rules.
- The 3D view rebuilt itself for 10 skaters with no changes (as planned in Phase 1).

How it was tested (headless Chromium 1280x720; scripts in the scratchpad `p2/`):
- **Balance, computer vs computer, 100 full matches per level** (3 x 2:00 + OT; the rival is
  set to 60/75/90 in all three ratings; Sharks unchanged at 90/75/75). Two independent
  seed sets:

  | Rival | Sharks W-L (set A) | Goals/game (A) | Sharks W-L (set B) | Goals/game (B) |
  |---|---|---|---|---|
  | Easy (60) | 100-0 | 7.3 : 0.5 | 100-0 | 6.9 : 0.6 |
  | Medium (75) | 66-34 | 4.2 : 3.3 | 49-51 | 4.1 : 3.6 |
  | Hard (90) | 24-76 | 2.6 : 4.1 | 28-72 | 2.5 : 4.0 |

  Medium over 200 games: 115-85 (58%). The two sets differ by 17 points: 100 games carry
  about +-10 points of luck. A separate 200-game test of a Medium rival gave 101-99.
  Goals per game: 7.5 on average at every level; the median game has 7 goals; 71-80% of
  games have 4-9 goals, 0-6% more than 12 (v1/Phase 0 had 11-12 per game in 3v3).
- **Bunching** (50 Medium matches, live play only), with what I expected beforehand:

  | Measure | Expected | Got |
  |---|---|---|
  | Skaters of a team within 5 m of the puck | 1.0-1.6 (presser + sometimes one more) | 1.32 (1.56 with the puck, 1.48 without, 0.85 loose) |
  | 3 or more of a team within 5 m | under 10% (scrambles only) | 6.3% |
  | All 5 of a team in one zone | 30-50% (normal during zone time) | 39.6% |
  | ...of which all 5 in the neutral zone (real bunching) | under 10% | 4.1% |
  | Average distance of a skater from his team's centre | 6-9 m | 7.0 m |

- **Safety, 14.4 million game steps** (the two 300-match runs): puck never left the rink, no
  skater inside a net, no missed goals, no NaN.
- **Speed of the game logic**: 0.016 ms per step for 12 bodies (timed over whole matches),
  about 1 ms per second of play. Worst case, all 10 skaters re-thinking every step: 0.0075 ms
  for tactics + AI.
- **Full flow with real keys in 3D and in 2D**: 66 checks pass in each, zero console errors.
  New checks: 10 skaters with roles LW, C, RW, LD, RD per team; centres at the dot on their
  own side, wingers outside the centre circle, defence behind their blue line, LW on the
  team's left; you start on the centre; E while holding S / W / A passes to RW / LW / a
  defenceman and control follows the receiver; a loose puck next to the Sharks RD switches
  control to him; N shows the minimap. Same match at 60 fps (2D), 20 fps (3D) and mixed
  frame times: identical. The only console lines are the 4 known headless "GPU stall"
  driver messages in 3D (0 in 2D).
- Minimap remembered after a reload (on and off), in 3D and 2D.
- Short and broken rosters (1 forward, 1 defence; not a list; goalie only): every team still
  gets 5 skaters with different numbers, the match runs, the problems are listed.
- Mirror test (Sharks vs a copy of the Sharks, 100 games): 50-50, so neither side has a
  built-in advantage.
- A scripted "human" (skates at the puck, carries to the slot, holds SPACE half a second
  aimed at the net, passes when someone is on him) with the computer playing his 4
  teammates: beats Easy 20-0, Medium 20-0, Hard 17-3, scoring 4-5 a game on about 40 shots
  (11% shooting). Zero errors, the puck never got stuck.
- Screenshots (looked at): 3D faceoff, attack (defence at the points, a forward at the net),
  defence (one presser, the rest marking), a rush, the same with the minimap, and 2D.
- `git diff projects/teal-ice/game` is empty: v1 untouched.

### Questions for Nara (Phase 2)
- **Please play it.** 5v5 is the biggest change so far. Does the team feel smart? Does
  the control ring switch to the right player? Is E sending the puck where you point?
- **Hard may be too easy for a person.** The computer-vs-computer numbers are right (Hard
  wins about 3 of 4), but my simple scripted player beat Hard 17-3 just by charging the net
  and shooting. A real player is less relentless than a script, but if Hard feels easy,
  tell us: the next step would be a smarter Hard defence (or slightly less aim assist on
  your shots, `AIM_ASSIST_STRENGTH`).
- **Easy is very easy** (the computer Sharks win 7-0 on average). Fine for Firas's first
  games, or should Easy fight back a bit more?
- The minimap starts hidden (the plan called it a debug tool). Want it on by default?
- Decision made: when you play, the computer teammates never chase the puck for you; you
  are always the one who presses (control switching keeps you nearest). That is how NHL
  games work. If you'd rather a teammate helps chase, it is one line in
  `choosePresser()` (`src/sim/tactics.js`).

## What Phase 3 (player models) needs to know
- Every skater now has `s.role` ('LW', 'C', 'RW', 'LD', 'RD') and `s.player` (name,
  number). Goalies have `g.player`.
- Useful per-skater numbers for animations: `vx/vy` (speed), `facing`, `skid` (hockey-stop
  spray), `charging` + `charge` (shot wind-up 0..1), `burstTimer`. Events: `shot` (power),
  `pass`, `save` (goalie, covered), `goal` (scorer), `pickup`, `steal`.
- 10 capsule skaters still render fine; the 3D view rebuilds on `buildKey()` changes.

## What Phase 4 (audio) needs to know
- Event list (in `src/events.js`) is the same as Phase 1 plus `minimapToggle` (N, a UI
  key: maybe a soft blip). No sim events were added or removed.
- New in 5v5: many more `pass` (about 110-160 per game), `steal` (about 60), `pickup`
  (about 220-270) and `burst` (about 90-125) events than in 3v3, so those sounds must stay
  short and quiet, or be rate-limited. About 50 `shot`, 35 `save`, 11 `post` and 53
  `boardHit` per game.
- `pass.byGoalie` tells goalie clears apart; `puck.lastTeam` (read from NHL.game) says who
  touched the loose puck last (handy for crowd reactions).

## Phase 3: done (night run, 1 Dec 2026)
The capsules are replaced by low-poly hockey players built from shapes, with code-made
animations. Only the 3D view changed (plus one small game-logic change for the
celebration, below). The Classic 2D view is unchanged.

What was built:
- **`src/render3d/models.js`** (new):
  - Skaters: skates (boot + steel blade), socks in the team colour with stripes, pants
    and helmet in the team's darker colour, a jersey with a stripe in the second colour
    and an accent line, shoulder pads, a neck and face, a helmet with a dark visor,
    sleeves, gloves and a stick with taped blade.
  - **Name + number on the back** and the number on the chest, from `roster.js`, drawn on
    one 256x128 canvas per player (white on dark jerseys, team colour on light ones,
    outlined in the accent colour).
  - Goalies: big white pads with team stripes, chest protector, blocker, catching glove,
    a white mask with a team-colour top and a cage, a goalie stick, and name + number.
  - Rig: hips, two legs (thigh + knee), torso, head, a stick that pivots at the top hand,
    and two arm tubes stretched every frame from the shoulders to the hands on the stick.
  - Speed: the small shapes of each body part are merged into ONE mesh with vertex
    colours; ONE material is shared by every body part of every player; body-part shapes
    are cached per team and shared by its players; each player has exactly one texture
    (name/number). Changing teams frees the old name textures.
- **`src/render3d/animate.js`** (new), driven only by game numbers and events:
  - Stride: legs push out and back in turn; stride length 3 m to 7 m per cycle with
    speed, so faster = longer and quicker strides; forward lean 0.12 to 0.55 rad.
    Not pushing = gliding pose.
  - Lean into turns, and the hockey stop (from `skater.skid`, the same number as the
    spray): roll against the slide, deeper knees.
  - Shot: wind-up while charging (bigger with more charge: stick back and up, body
    twists), then a 0.38 s swing through the puck and a follow-through that goes higher
    with more power. Pass: a 0.26 s stick sweep. Carrying: small stickhandling.
  - Goalie: ready crouch, shuffle steps when sliding, butterfly (knees down, pads flat out
    to the sides) on every shot at him and every save, slumped after a goal against.
  - Celebration: the scorer's arms and stick go up with a little hop; teammates raise
    their sticks; the other team's heads drop.
- **Game logic, celebration only** (`aiCelebrate` in `src/sim/ai.js`): during the goal
  celebration the scorer's teammates skate over to him (team hug). It uses no random
  numbers and the faceoff resets everyone, so match results are unchanged: the 100-match
  balance run gives exactly the same numbers and steps as Phase 2.
- **Test-only camera** (`NHL.r3d.testCamera` in `src/render3d/camera.js`): tests can put
  the camera anywhere for close-ups. The game never sets it and there is no key for it.
- `render3d/frame.js` records `NHL.r3d.drawCalls` and `NHL.r3d.triangles` every frame.
- README: what the players look like and do.

How it was tested (headless Chromium 1280x720; scripts in the scratchpad `p3/`):
- **Draw calls** (`renderer.info`), broadcast camera: 131-160 per frame during a full
  match (average 154), about 14,700-16,200 triangles. The Phase 2 capsules drew 91 calls
  and 11,900 triangles in the same view, so the real models cost about 40-70 more calls.
- **Memory**: 40 matches in a row against 8 teams: 12 textures all the time (one per
  player), geometries stop growing once each team has been seen (94).
- **Animation cost**: 0.023 ms per frame to pose all 12 players.
- **Full computer-vs-computer match in 3D through the real game loop** (3 x 2:00, Sharks
  vs Carolina, HARD): reached the result screen 2-5 in 414 s real time; game steps +
  dropped catch-up time = the real time; zero errors. Headless software rendering ran at
  about 13 FPS (Phase 1 capsules: about 11), which says nothing about a real laptop GPU.
- Screenshots from several angles with the test camera (looked at): centre ice, behind a
  player (name and number on the back), the goalie, wide, and poses found in a real
  match: wind-up, follow-through, fast stride, hockey stop, goalie butterfly, goal
  celebration. Plus broadcast-camera attack / defence / rush with and without minimap.
- Regression: full flow in 3D and 2D (66 checks each), minimap reload, short rosters,
  balance identical to Phase 2. Zero console errors (only the 4 known headless "GPU stall"
  driver messages in 3D).
- `git diff projects/teal-ice/game` is empty: v1 untouched.

### Questions for Nara (Phase 3)
- From the TV camera the players are small (about 50-60 pixels tall), so names and numbers
  are mostly visible in close-ups. A closer camera, or a replay camera (Phase 6), shows
  them best. Want the broadcast camera a bit closer now?
- Everyone shoots left (blade on the left). Should some players shoot right? It could
  come from a new `"shoots": "L"` / `"R"` in `roster.js`.
- Pants and helmets use each team's darker colour; jerseys use the main colour. Some teams
  might look better the other way round (e.g. a white away jersey). Tell us which.

## What Phase 4 (audio) needs to know (after Phase 3)
- No new events. The animations listen to `shot`, `pass`, `save` and `faceoff`, like the
  sounds will. Audio can use the same moments: wind-up = `skater.charging` + `charge`
  (read from NHL.game), release = `shot` (power 0..1), butterfly = `save` / `shot`.
- During the goal celebration the scorer's teammates skate toward him (positions change
  during the `goal` phase now), which is handy for crowd and skate sounds.

## Phase 5 (visual overhaul): done (2 Dec 2026)

**Decision (Nara, via Azalea, 2 Dec 2026): Phase 5 (visuals) comes BEFORE Phase 4 (audio).**
Nara's words: "the 3D still looks bad. Keep improving until it looks very clean and ultra
realistic, highly engaging." Phase 4 starts after Phase 5 is done.

### Step 1: critique of the Phase 3 look (art-director eye, TV hockey broadcast)
Screenshots of the old look (same moments are re-taken after each improvement, scratchpad
`teal-ice-shots/before-*.png`): wide gameplay, ice-level close-up, arena view, behind the
net, and a goal. The 10 biggest reasons it looks "cheap", worst first:

1. **The void.** Outside the boards there is nothing: a flat dark-teal floor, no stands, no
   crowd, no glass, no lights. It looks like a rink floating in space or a table-top game.
2. **Broken boards.** The inside face of the boards is wound the wrong way, so the graphics
   card skips it and you see the dark floor through it: the far boards read as a black band.
   The near boards are a plain grey slab at the bottom of the screen. No glass, no
   stanchions, no ads.
3. **Flat lighting, no shadows, no colour management.** One sky light plus one sun-like light,
   no tone mapping (bright things just clip to white), no real shadows. Players float on the
   ice with only a faint round blob under them.
4. **Plain white ice with no depth.** Matte, one flat colour, no shine, no reflections of the
   lights or players, no skate marks. The lines are razor-sharp stickers ON the ice instead of
   paint seen through it.
5. **Camera too high, too far and too steep** (23 m up, about 39 degrees down). Players are
   only 50-60 pixels tall and it reads like a board game seen from above; the far stands
   (which make a broadcast feel like a broadcast) are never in the picture.
6. **Players read as dark silhouettes.** Every material is the same matte plastic (no glossy
   helmets, no fabric feel), dark pants plus dark jerseys (LA) become one black blob, and
   there is no light on the side facing the camera.
7. **No reflections at all.** Nothing reflects anything: no environment, so helmets, posts and
   the ice have no highlights. That is the single biggest "video game from 2005" signal.
8. **Nets look like wire cages.** Thin red tubes, a coarse white grid, 15 separate pieces each;
   no white base frame, no depth to the mesh.
9. **Goals have no drama.** No goal lamp, no crowd, no camera move, no glow; the GOAL! banner
   covers the middle of the screen so you can't even see the celebration. Ice spray is tiny dots.
10. **Jagged thin lines and no finishing.** Sticks, net mesh and far lines shimmer; no
    vignette/grading; the bottom edge (near boards) looks unfinished; no jumbotron.

Plan: fix in order of impact: renderer + lighting + shadows + environment reflections +
board fix (3, 7, 2) -> camera (5) -> arena: stands, crowd, glass, ads, jumbotron (1) -> ice
(4) -> players (6) -> nets (8) -> effects, goal lamp, bloom (9) -> presets/AA/vignette (10).

### What was built (Phase 5)
All in `v2/src/render3d/` unless noted. Only the 3D view changed; the game logic did not.

- **Renderer** (`scene.js`, `post.js`): sRGB colours, ACES filmic tone mapping, physically
  based lights (Three.js r159 default), a dark arena background with light fog for depth.
  Smooth edges: MSAA on MEDIUM/HIGH, FXAA on LOW. Sharpness capped per level (pixel ratio 1
  / 1.25 / 2). HIGH adds glow (bloom) on lamps, the goal lamp, the LED ribbon and jumbotron.
- **Lighting** (`lighting.js`): a cool, bright overhead key light (casts the shadows), sky +
  ice-bounce fill, and a rim light from the far side. Soft PCF shadows on MEDIUM (1024) and
  HIGH (2048), in a shadow box that follows the TV camera in whole-pixel steps (no
  shimmer). LOW keeps soft blob shadows; MEDIUM/HIGH keep a small contact blob under the
  skates. Reflections come from a little arena built in code (dark bowl, bright ice, rows of
  ceiling lamps) turned into a reflection map (PMREM): no picture files.
- **Ice** (`ice.js`): cool blue-white, faint cloudy patches, lines painted softly "under"
  the ice (slight blur + haze). A roughness map makes the middle glossy and the edges more
  matte. **Skate marks build up**: two blade lines per skater, swaying with the stride;
  hockey stops leave wide snowy marks; goalies scrape the crease. Fresh ice every game. Only
  the changed rectangle is sent to the graphics card, 4 times a second. HIGH adds a faint,
  slightly blurred reflection of players and boards (Three.js Reflector at half size, with a
  Fresnel fade: stronger at low angles).
- **Boards and glass** (`rink.js`): rebuilt from scratch so every face points the right way
  (fixes the black band). White boards with **made-up ads** (TEAL WAVE, ORCA BANK, FINS &
  FRIES, SKATE-O-MATIC, KTB ROBOTICS, PACIFIC PIZZA, ZAMBONI-ISH, NARA MOTORS, GLACIER
  WATER, SHARK BITE), puck scuffs, a yellow kick plate, a teal top rail; see-through glass
  (taller behind the nets) with metal stanchions and a top edge. The near-side glass is on
  a layer the TV camera skips (a real broadcast camera shoots over it).
- **Nets** (`nets.js`): real NHL shape: red posts and crossbar, a top shelf, a white base
  frame rounded like a D, a white skirt, fine diamond netting. Both nets = 2 draw calls.
- **Arena** (`arena.js`): an 18-row lower bowl and a 16-row upper bowl following the rink's
  shape, dark stair aisles, a railing, a glowing **LED ribbon** (made-up messages, changes
  every 6 s) with lit suites above it, a dark back wall and roof, catwalk trusses with
  **68 bright lamps**, and **hanging banners** ("FIRAS 27 · TEAL ICE LEGEND", "NARA 10 · MADE
  THIS GAME", ...). Stands get darker higher up (bright ice, dimmer seats = depth).
- **Crowd** (`crowd.js`): about 13,000 people on MEDIUM (7,000 on LOW, 15,500 on HIGH),
  drawn with instancing in 14 sectors (unseen sectors are skipped), 28 triangles each. Mostly
  Sharks teal, some black/white/orange, plus a block of rival fans in the rival's colours.
  All movement is done on the graphics card: a gentle bob; on a Sharks goal they **stand up,
  throw their arms up and jump** (rival fans do it when their team scores); shots, saves,
  posts and breakaways lift them a little. LOW = smaller crowd that sits still.
- **Jumbotron** (`jumbotron.js`): four screens over centre ice: teams, score, period, clock,
  FACEOFF / END OF PERIOD; a flashing **GOAL! + "FIRAS WOULD BE PROUD!"** after Sharks goals.
  Redrawn 4 times a second (2 on LOW).
- **Camera** (`camera.js`): lower and closer (12.5 m up, 24 m back, FOV 33, about 27 degrees
  down): players about 80 px tall instead of 50-60, far glass and crowd in the top of the
  picture. It slides 62% of the way and turns the rest (like a camera operator), tilts toward
  the puck's side, looks 0.35 s ahead, **zooms in on breakaways and odd-man rushes**, eases
  toward the net and pushes in after a goal, with a smooth (not jittery) shake. W is still
  "away from the camera". On the result screen it slowly circles centre ice.
- **Players** (`models.js`, `players.js`): every body part is now drawn with **instancing**
  (all copies of one shape in one draw call): 12 players + shadows cost about 20 draw calls
  instead of about 280. Materials: matte cloth jerseys/socks, semi-gloss pants and gloves,
  **glossy helmets**, a curved tinted **visor**, steel blades, white skate holders, rounder
  shapes (more segments), a collar. Pure black is lifted to a believable dark cloth, so the
  all-black LA kit shows its shape.
- **Effects** (`effects.js`): 3D ice spray (white flakes that arc up and fall), a **puck
  trail** on hard shots, **red goal lamps** on the glass behind each net that spin and flash
  for 3 s and (MEDIUM/HIGH) wash that end in red light, smooth screen shake, and **3D
  confetti** on the result screen when the Sharks win.
- **Result screen in 3D** (`views.js`, `frame.js`): with the 3D view on, the result screen
  shows the arena behind a see-through panel: slow orbiting camera, cheering crowd,
  confetti, jumbotron "SHARKS WIN! GG FIRAS".
- **TV overlay** (`frame.js`): a compact **scorebug** in the top-left corner (teams, score,
  period, clock, who you control) instead of the full-width bar, so the 3D picture fills the
  screen; the GOAL banner is a **lower third**. A light **vignette** (CSS, free for the GPU).
  The Classic 2D view keeps its old scoreboard and banner.
- **Graphics levels** (`quality.js`, `CONFIG.GRAPHICS` in `config.js`): LOW / MEDIUM / HIGH /
  AUTO. **G** cycles (remembered), **F** shows FPS, level, draw calls and triangles
  (remembered). AUTO starts at the level that worked last time (HIGH the first time),
  measures 3 s of play after a 1 s warm-up, steps down one level below 50 FPS, re-checks
  every 10 s, never steps up by itself, and remembers its level.
- `lib/three-examples.js`: EffectComposer, RenderPass, ShaderPass, MaskPass, UnrealBloomPass,
  OutputPass, CopyShader, LuminosityHighPassShader, OutputShader, FXAAShader and Reflector
  from three@0.159.0 `examples/jsm`, converted by a small script (imports -> `const { X } =
  THREE`, exports -> `THREE.X = X`), nothing else changed, MIT credit in the header.
- README: what the 3D shows, the G and F keys, a table of the graphics levels, where the
  camera/light/ice numbers are.

### Decisions made (Phase 5)
- **Phase 5 before Phase 4** (Nara's request, above).
- The 3D view gets a compact TV scorebug and a lower-third GOAL banner (the plan had the
  scorebug in Phase 6; it was the most "cheap"-looking thing left on screen, so it came
  early). The Classic 2D view is unchanged.
- The result screen shows the 3D arena (confetti, orbiting camera) when the 3D view is on.
- The near-side glass is hidden from the TV camera only (layer 2), like a real broadcast
  camera that shoots over it.
- The canvas's own smooth edges (MSAA) are chosen at start-up from the saved level (it can't
  change later). If you switch levels during a game, `post.js` fills the gap (an MSAA
  picture or FXAA), so every level always has smooth edges.
- All sponsors, banners, LED messages are invented. No real logos or brands.

### How Phase 5 was tested (headless Chromium, file://, 1280x720; scripts in the scratchpad `p5/`)
- **A full computer-vs-computer match in 3D on each level** (Sharks vs Carolina, HARD, seed
  2026), from the faceoff to the 3D result screen. Headless Chromium draws 3D in software
  (no GPU): with three matches in parallel it managed 0.3-0.8 FPS through the real game loop,
  so a real-time match would take hours. Instead each match runs the normal fixed 1/60 s
  game steps and effects in the page and draws a 3D frame every 30 steps (782 frames per
  match, every system exercised the whole way):

  | Level | Result | Draw calls avg / max | Triangles avg | Console errors | GPU memory start -> end |
  |---|---|---|---|---|---|
  | LOW | 2-4 | 70 / 74 | 167k | 0 | 79 -> 78 shapes, 22 textures |
  | MEDIUM | 2-4 | 99 / 103 | 308k | 0 | 78 -> 77 shapes, 21 textures |
  | HIGH | 2-4 | 171 / 178 | 381k | 0 | 83 -> 82 shapes, 36 textures |

  Same score on every level: the graphics never change the game. (HIGH counts the shadow
  pass, the ice-reflection pass and the glow passes.) Phase 3 drew 131-160 calls with no
  arena at all; MEDIUM is now 99 with the whole arena, thanks to instancing.
- **Step-for-step identical**: seed 99, 4,800 steps (80 s, includes a goal): game logic only
  vs. drawn in 3D on HIGH every 12 steps with all effects: identical positions and speeds
  (9 decimals), score, clock and the count of every game event.
- **Graphics keys**: no saved choice -> AUTO starts on HIGH with an MSAA canvas; on the slow
  headless "computer" it stepped HIGH -> MEDIUM -> LOW one level at a time and remembered LOW;
  G cycles LOW, MEDIUM, HIGH, AUTO; MEDIUM = real shadows, no reflection, no glow; F shows the
  counter; after a reload the choice and the counter are remembered. Zero console errors.
- **Full flow with real keys** (title, credits, all 31 rivals, game, line-ups, E passes,
  auto-switch, minimap, pause, goal, result, title, events, fixed timestep, same match at
  60/20/mixed FPS): **2D 66/66, 3D 66/66**, zero console errors (only the 4 known headless
  "GPU stall" driver lines in 3D). On the first 3D run "SPACE returns to the title" was
  pressed before the result screen's deliberate 0.8 s guard had passed (the new 3D result
  screen is slow in software rendering); the test now waits for the guard, then passes.
- **Crowd**: same camera before/after a Sharks goal: they stand, arms up (screenshots).
- **Screenshots** (`teal-ice-shots/`): `before-*.png` (Phase 3) vs `after-*.png` (Phase 5),
  same moments: wide, close-up, arena, jumbotron, behind the net, goal, goal lamp, result.
  Also `l1-*` (LOW), `h1-*` (HIGH), `p5-crowd-calm/goal`, `p5-full-*-midgame/result`.
- **FPS**: headless software rendering says nothing about a real laptop (about 1-10 FPS
  here). The real target (60 FPS on MEDIUM on a school laptop) needs Nara's laptop: press F.

### What improved, and what still looks off (art-director check, after Phase 5)
Improved (critique items): 1 the void -> a full arena (fixed); 2 boards -> fixed, with ads and
glass; 3 flat lighting -> filmic colours, light rig, soft shadows (fixed); 4 ice -> glossy,
soft lines, skate marks (fixed; the mirror image only on HIGH); 5 camera -> lower, closer,
pans, zooms (fixed); 6 players -> materials and darker kits fixed, shapes smoother; 7 no
reflections -> reflection map everywhere (fixed); 8 nets -> real shape (fixed); 9 goals ->
lamp, red light, crowd, jumbotron, lower third, camera move (fixed); 10 finishing -> smooth
edges, vignette, scorebug (fixed).
Still off (biggest first):
1. Players are still "toy" shapes in close-ups (no faces, simple limbs). Real skinned models
   are a later full-3D job (plan section 7).
2. Fans are little boxes: fine from the TV camera, blocky when the camera is near the corner
   stands at the ends.
3. On MEDIUM the ice has no mirror image of the players (HIGH only), so it is a little less
   "wet".
4. Menus (title, team select) are still the old 2D screens: Phase 6.
5. Real-laptop speed is unmeasured (needs Nara's laptop, F key).

### Progress log (Phase 5)
- **Checkpoint 1 (`52b1086`)**: new files in `v2/src/render3d/`: `quality.js` (LOW / MEDIUM /
  HIGH / AUTO, G cycles, F = FPS counter; levels in `CONFIG.GRAPHICS`), `lighting.js` (arena
  light rig, soft shadows that follow the play, code-made reflection map), `ice.js` (glossy
  blue-white ice, lines softened under the ice, skate marks that build up, reflection on
  HIGH), `arena.js` (stands, aisles, LED ribbon, suites, roof lamps, banners), `crowd.js`
  (instanced crowd that stands/jumps on goals), `jumbotron.js`, `post.js` (glow on HIGH,
  FXAA on LOW, filmic colours). `lib/three-examples.js` = Three.js r159 example tools
  converted to a plain script (MIT). Boards rebuilt (the black-band bug fixed) with made-up
  ads; glass + stanchions. Camera: 12.5 m up, 24 m back, about 27 degrees down, pans and
  tilts, zooms on breakaways, eases toward the net on goals. GOAL banner is a lower third in 3D.
  - Improved: critique items 1, 2, 3, 5, 7 (mostly), 10 (partly). Still off: blocky,
    flat-shaded players; all-black kits (LA) read as one blob; nets; no goal lamp/effects;
    ice is clean but a little flat on MEDIUM; draw calls about 290 on MEDIUM (players are
    drawn twice with shadows), next step instancing the players.

## Phase 4 (audio): built and tested (2 Dec 2026, after Phase 5)
Everything is made by code (no sound files needed); any sound can be replaced by your own file.

What was built (`v2/src/audio/`, `v2/src/ui/soundmenu.js`):
- **Mixer** (`synth.js`): Music / SFX / Crowd buses -> master -> limiter (fast compressor) ->
  soft clipper (output can never pass 0.98, so no crackle). An **arena echo** (reverb made from
  fading noise with early wall bounces, about 2.4 s) fed from each bus (most from the crowd).
- **Sound list**: every sound has a name (35 of them, e.g. `goal_horn`, `crowd_roar`,
  `post_ping`), a bus, a label and a recipe. `playSound(name)` plays your file if you loaded
  one, otherwise the recipe. Recipes take (mixer, time, options), so tests render them offline.
- **Rate limits**: each sound can have a minimum gap; pass, pickup, steal and burst also share
  a budget of 9 per second. 60 passes at once -> 1 sound; 200 frequent events in 1.2 s -> 17.
- **Left and right**: game sounds that happen on the ice (shots, passes, board hits, posts,
  saves, hockey stops, the net) come from that side of the picture (stereo panning: in 3D
  relative to where the camera looks, in 2D relative to centre ice).
- **Game sounds** (`sfx.js`): stick hit (louder with power) + a slapshot crack for hard shots,
  soft pass tap, pickup "tock", poke check, burst, board thud, **glass rattle** (hard hits near
  the ends), **post "ding"** (inharmonic metal ring), **net swish** on goals, pad thump and glove
  cover on saves, **hockey-stop spray** (when a skater digs in), a **skate scrape loop** whose
  volume and pitch follow everyone's speed, pea whistle at the puck drop, period buzzer,
  menu and settings-key blips.
- **Reactive crowd** (`crowd.js`): crowd voices = detuned buzzy waves + breath noise through
  vowel filters ("formants"). Always-on murmur that rises with shots and breakaways and calms
  down; big **roar** (with applause and whistles) on Sharks goals; quieter **boos** on rival
  goals; **"ohhh" groan** when the rival goalie saves a Sharks shot; **gasp** on a post;
  **"Let's go Sharks!" chant with claps** every 28-50 s of play; applause at period ends; a
  roar when the Sharks win.
- **Music** (`music.js`, all original): an **organ** made from drawbar harmonics with a
  spinning-speaker wobble; 4 short **organ jingles** (about half of the faceoffs, never right
  after a goal) and an end-of-period riff; a deeper 3 s **goal horn**; an original 8-bar
  **Sharks goal song** (drums, bass, square lead doubled by the organ, crowd claps) that starts
  1.6 s after the horn and fades out when the puck drops; sad organ notes for rival goals; a
  relaxed 8-bar **menu music** loop on the title/credits/team-select screens.
- **Your own sounds** (`custom.js`): in the sound settings, "Load file" next to any sound;
  the file is kept in the browser (IndexedDB) and comes back next time, even on a
  double-clicked page; "Remove" goes back to the code sound. If the game is served by a web
  server, files in `assets/sounds/<name>.mp3|ogg|wav` are used too (never fetched on file://).
- **Sound settings** (`ui/soundmenu.js`, **O** on the title screen or while paused): Master,
  Music, Game sounds, Crowd sliders (remembered), and the **sound check** list (Play / Load file
  / Remove for every sound). While it is open the game ignores the keyboard. The title screen
  and pause screen mention O; the pause help also lists G and F.

How it was tested (`p5/audiotest.js`, `p5/soundmenu-test.js`):
- Every one of the 35 sounds rendered offline (OfflineAudioContext, through the real mixer at
  normal volumes): none silent, no NaN, all peaks below 1 (loudest: goal song 0.69, buzzer 0.50).
- The loudest possible moment (shot + slapshot + glass + post + board + net + horn + roar +
  goal song + murmur + skates, every volume at maximum): peak 0.968, no NaN.
- Live: the first key press starts the sound system; rate limits as above; volumes remembered
  after a reload. Left/right: a post hit at x = -28 m is more than twice as loud in the left
  speaker, at +28 m in the right. Full 2D flow (66/66) with the new sounds: zero errors.
- Sound settings: O opens it on the title screen and while paused; it lists all 35 sounds;
  sliders work; Play works; loading a WAV for `goal_horn` replaces it, survives a reload
  (IndexedDB), Remove restores the code horn; keys don't reach the game while it is open.
- Zero console errors.

Honest limits: a crowd made by maths sounds like a crowd, not like a recording; the chant has
the rhythm and vowels of "Let's go Sharks", not clear words. Real recordings you are allowed
to use can be loaded for any sound (O -> Load file).

### Questions for Nara (Phases 4 and 5)
- **Please play it on your laptop** (Phase 4 + 5 together): press **F** to see the FPS and
  tell us the number on MEDIUM and HIGH, and whether AUTO picked a level that feels smooth.
- Is the TV camera now the right distance? (`CAMERA3D` at the top of `src/render3d/camera.js`)
- Listen to the goal horn, goal song, organ and crowd (O -> sound check). Which ones should be
  louder, quieter or different? Do you have real recordings you want to load?
- The scorebug moved to the top-left corner in 3D (Classic 2D keeps the big bar). OK?
- Banners say "FIRAS 27 · TEAL ICE LEGEND" and "NARA 10 · MADE THIS GAME". Want different text?

### What's next
- Nara play-tests Phases 4 + 5 on his laptop (FPS on MEDIUM/HIGH, sound balance).
- Then Phase 6 (goal replay, broadcast-style menus, team select for all 32, logos, Custom
  Content for logos), then Phase 7 (laptop performance pass with Nara's numbers).
- Possible polish if Nara wants it: smarter crowd shapes near the camera; the ice mirror
  image on MEDIUM (if his laptop is fast); real recordings for the crowd and horn.

## Realism pass 2 + Phases 6-7 + (D) extras (night run 2-3 Dec 2026): DONE, waiting for Nara's play-test
Brief (Azalea, from Nara's "the 3D still looks bad, keep improving until it looks very clean
and ultra realistic"): fix the 5 weakest things (players, crowd, ice, boards/benches, camera),
then Phase 6, then Phase 7. Screenshots: scratchpad `teal-ice-shots/r2-before-*` vs `r2-after-*`
(scripts in scratchpad `r2/`: `shots.js PREFIX level`, `studio.js PREFIX level`).

### Progress log (newest last)
- `ba98832` Ice: less washed out (cooler blue-white, arena light falloff baked into the ice
  picture: brightest at centre ice, darker and bluer at the boards and ends), crisp deep TV-red
  and blue lines (less blur and haze), and a cheap MIRROR IMAGE (new `src/render3d/mirror.js`):
  players, boards (ads + kick plate) and goal frames drawn a second time upside down, only
  where the ice is, faint and fading with depth. On MEDIUM and HIGH (`mirror` in
  `CONFIG.GRAPHICS`), about +20-28 draw calls.
- `b1b2435` Players rebuilt (`models.js`, `animate.js`): lathe ("potter's wheel") jersey with
  hem stripes and padded shoulders, bulky pants, socks over shin guards with stripes, skates
  with boot/cuff/tendon guard/white holder/steel blade, two-part arms (elbow IK) with sleeve
  stripes, padded glove cuffs and gloves, helmet with ear pieces and chin strap. Names, back
  and shoulder numbers and a chest crest (team-code badge) for ALL players on one shared
  picture, so all plates are 1 draw call. Animation: deeper stance, skates stay flat (ankles),
  crossovers on hard turns, a glide pose, the bottom hand swings free at speed, the stick
  follows the puck (the drawn puck stickhandles side to side with it), the stick reaches for
  a loose puck, bigger shot coil, 3 scorer celebrations (arms up + jump, fist pump, one-knee).
- `07e28d8` Crowd: rounded people (6-sided body wider at the shoulders, round head with hair
  or a cap, arms, lap), smooth shading, slim/broad/tall/small (some kids), people look a
  little left or right, empty seats in small clusters, denser on MEDIUM (93%), upper rows much
  dimmer near the roof, lower-bowl fans wave an arm (13% at a time) and half-stand when
  something happens, a few always stand. 10 sectors = at most 10 draw calls.
- `3ce6742` Boards: rounded teal cap rail (light rolls over it), raised yellow kick plate,
  bright glass top edge. New `src/render3d/benches.js`: team benches on the far side (team
  name on the back wall, padded seat, glass behind and at the ends, doors, no glass in front)
  with 5 real player models per team (from the roster's spare players) who watch the puck,
  and jump up with sticks raised when their team scores; penalty boxes and timekeeper's box on
  the near side. Bench players share the players' batches (no extra draw calls).
- `147bfcc` Camera: a smooth spring follow with a smoothed look-ahead, a slight zoom toward
  the net on every shot, and after a goal a quick CUT to a close ice-level celebration
  camera on the scorer, cutting back to the TV camera for the faceoff.
- `605ad4a` Ice a little darker/cooler (centre ice now about RGB 224,228,232 in the TV shot,
  was 232,234,236; the boards end about 216,221,226).
- Tested: seeded "same match with or without 3D" on MEDIUM: PASS (identical positions,
  score, clock and event counts after 4,800 steps). Zero console errors.
- `3aa736a` Phase 6: GOAL REPLAY (new `src/replay.js`): records the last 7 s (positions,
  speeds, pose numbers, shots/passes/saves) in a small ring buffer; at the faceoff after a
  goal the match WAITS (exactly like a pause, no game steps) and the last 2.8 s before the goal
  + 0.6 s after play at half speed from a low camera by the glass, with a teal "NHL 27 REPLAY"
  wipe, a REPLAY bug and a whoosh. SPACE/Enter/Esc skips. Works in 3D and Classic 2D. The
  recorded numbers are copied onto the players only while drawing and put back exactly.
- `687867c` Phase 6: MENUS OVER THE LIVE ARENA (new `src/render3d/menus.js`): broadcast-style
  title (NHL 27 / FIRAS EDITION, tiles PLAY / CUSTOM CONTENT / SOUND SETTINGS / CREDITS, LIVE
  bug) with a camera gliding along the boards; credits over a high orbit; team select over
  dark glass while the camera circles centre ice and the highlighted rival skates out
  (the background match is set up with that rival; the real match starts fresh). Classic 2D
  keeps the flat menus. CUSTOM CONTENT (L, new `src/ui/logos.js`): load a logo picture for
  any of the 32 teams, kept in the browser (IndexedDB, works on double-click), Remove goes
  back to the badge; `assets/logos/<CODE>.png` used too when served from a web server.
  Logos show on the scorebug, team cards, result screen, jersey crests and (Sharks) centre
  ice; without one, a badge with the team code (centre ice: a big SJS badge).
- `4e2178a` Phase 7: LOW uses a simpler crowd shape (40 instead of 64 triangles a person).
- `5079c96` Phase 7: graphics memory stays flat (shapes of teams not playing are forgotten:
  about 65 shapes / 13 pictures over 12 matches and 36 team previews); centres crouch lower
  at faceoffs; softer centre-ice badge.
- Tested (night run): HIGH "same match with or without 3D": PASS. Flow 2D and 3D: 70/70 PASS
  each (includes "replay starts after the celebration", "clock waits during the replay",
  "SPACE skips the replay"). Zero console errors.

### Morning run (3 Dec 2026, from 04:00 WIB)
- `e6b4272` Phase 7: smarter AUTO. The very first time, AUTO guesses a level from the
  graphics chip's name (gaming chip HIGH, laptop chip such as Intel MEDIUM, software LOW;
  the name never leaves the computer) instead of always starting on HIGH. Very slow (under
  30 FPS) skips a level. Still slow on LOW: draws fewer pixels (80%, then 65%), remembered;
  picking a level by hand with G goes back to full sharpness. MEDIUM crowd: the far upper
  bowl uses the simpler person shape (crowd 976k -> 766k triangles, still at most 10 draws:
  6 lower-bowl + 4 upper-bowl sectors). Test: scratchpad `r2/autotest.js` 13/13 PASS.
- `1369789` (D) TV broadcast package: new `src/stats.js` (listens only) counts shots on
  goal, goals per period, the scorer's goals and up to 2 assists. New
  `src/render3d/broadcast.js`: matchup card at the opening faceoff, small faceoff strip at
  later faceoffs, intermission box score (1ST/2ND/3RD/T/SOG) at period end. Scorebug shows
  SOG, GOAL lower third shows "#9 FORWARD 1 (2)" and the assists, result screen shows shots
  on goal. Goal close-up camera now picks a side where nobody blocks the scorer. Ice mirror
  skips bench players (MEDIUM about 1.09M triangles). Shots: `r2-bc-before-sheet.png` vs
  `r2-bc-after-sheet.png`, `r2-bc-after2-goal.png`.
- `bf2ed89` (D) Faces and masks: skaters get a generic face under the visor (jaw, chin,
  nose), three made-up skin tones (picked from the shirt number, never anyone real); goalie
  masks get a dark face opening behind a thin steel cage and a team-colour stripe (was a
  white ball with a "#"). Shots: `r2-face-sheet.png`, `r2-face-goalies.png`.
- `d6da146` (D) L-shaped faceoff marks around the end-zone dots on the 3D ice (like real
  NHL ice). Shot: `r2-p7b-wide.png` vs `r2-p7-wide.png`.
- `0fc37dd` (D) TV INTRO before the opening faceoff (new `src/intro.js`, 3D only): about 5 s,
  camera from low beside the players up to the TV camera (ends exactly where it starts),
  LIVE bug, matchup card, cheering home fans; SPACE/Enter/Esc skips; the match waits like a
  pause. Tested (`r2/introtest.js` 7/7, `r2/introdet.js`: same match with or without the
  intro). Shots: `r2-intro-sheet.png`.
- `cb84c42` (D) The NET BULGES when a goal goes in (netting cut into rows; the graphics card
  pushes it out where the puck hits, it wobbles back; also in the replay). Drawing only.
  Test `r2/bulge.js` 3/3 PASS. Shot: `r2-bulge-sheet.png` (still vs peak).
- Tests after all of the above: flow 2D 71/71 PASS, flow 3D 72/72 PASS (includes "the TV
  intro plays", "SPACE skips the intro", "Classic 2D: no intro"), "same match with or
  without 3D" MEDIUM and HIGH PASS, same match with or without the intro PASS, zero console
  errors. Draw calls (TV camera): LOW about 66, MEDIUM about 132-141, HIGH about 200-232
  (MEDIUM about 1.09M triangles, was 1.19M).
- `cb9d9f0` (D) THREE STARS of the match on the 3D result screen (goals, assists, shots, a
  goalie's saves; cards appear one by one). Test `r2/endstars.js` (a full match) PASS. Shot:
  `r2-end-stars.png`.

- `2d680fa` (D) Helmet numbers (back of every skater's helmet) and short hair under the
  helmet. Shot: `r2-helmet-sheet2.png`.
- FINAL TESTS (3 Dec, after every change above): flow 3D 72/72 PASS, flow 2D 71/71 PASS,
  same match with or without 3D (MEDIUM) PASS (HIGH PASS earlier this run), same match with
  or without replays PASS, with or without the intro PASS, logos 6/6, AUTO 13/13, memory
  flat (about 73 shapes / 13 pictures over 12 matches), zero console errors everywhere.
  Draw calls (TV camera): LOW about 71, MEDIUM about 137 (1.12M triangles), HIGH about
  209-232. All far under the 300 limit.

### Decisions made (this run)
- Intro, broadcast graphics, three stars, faces, net bulge and the replay are 3D-only
  presentation: Classic 2D stays simple. The match always WAITS (no game steps) during the
  intro and replay, so results never change.
- AUTO's first guess comes from the graphics chip's name, read on the computer only.
- Made-up skin tones are picked from the shirt number (never a real person).
- The centre-ice badge stays a team-code badge unless a logo is loaded in Custom Content (L).

### Questions for Nara (after this run)
- **Play it on your school laptop** and press **F**: what FPS on AUTO, and which level did AUTO
  pick? Is it smooth? (If LOW is still slow, AUTO now draws fewer pixels by itself.)
- The TV intro is about 5 seconds (SPACE skips). Keep it, shorten it, or turn it off
  (`INTRO.ON` / `INTRO.TIME` in `src/intro.js`)?
- Goal replay: right length and speed? (`REPLAY` in `src/replay.js`.)
- HIGH has two ice reflections (the mirror image and the blurred one). Keep both?
- The roster names are still "Forward 1", "Defence 2"... Do you want to type real (made-up)
  names and numbers into `roster.js`? They now show on jerseys, the GOAL banner and the three stars.
- Centre ice: team-code badge, or will you load a logo picture (L on the title screen)?

### What's next
- Nara's laptop FPS numbers -> tune `CONFIG.GRAPHICS` (Phase 7 final step).
- Still a little off (honest): arms/shoulders look like padded tubes in close-ups; faces are
  plain (generic on purpose); bench players are mostly hidden by the boards (realistic, but
  little to see); MEDIUM still draws about 1.1M triangles (the crowd is about 0.77M).
- Possible next polish: helmet numbers, sleeve shape, hits/body-check reactions (drawing only),
  a jumbotron replay picture.


## Round 3 (D), 3 Dec 2026 (Azalea: arms/shoulders, goalies, crowd cost, less flat)
Shots: scratchpad `teal-ice-shots/r3-before-*` vs `r3-after-*`, comparison sheets `r3-cmp-*.png`
("before" studio/goalie shots were taken from a copy of the code at f025232).
- Crowd: far people are flat painted CARDS that turn to the camera (2 triangles instead of
  64; 4 poses picked on the graphics card so they still wave and cheer; masks for shirt,
  skin, hair, so every person keeps their own colours). LOW: everyone is a card; MEDIUM: from
  lower-bowl row 7 back plus the upper bowl; HIGH: round people everywhere. Brightness matched
  to the round people by measuring the pictures. MEDIUM crowd 766k -> about 160k triangles.
  Shots: `r3-cmp-crowd.png`, `r3-cmp-crowd-zoom.png`, `r3-cmp-arena.png`.
- Skaters: V-shaped torso, broader shoulder pads, baggy sleeves wider than the arm with an
  elbow-pad bulge, a round arm top that moves with the arm, flared glove cuffs, gloves with
  rolled fingers. Team-mates of the scorer now raise their free arm and hold the stick high.
  Shots: `r3-cmp-studio.png`, `r3-cmp-goal.png`.
- Goalies: flat-faced leg pads with rolled edges, stitched channels, knee stack and toe
  bridge; flat blocker board with a team panel; round trapper with rolled rim, pocket and
  lacing; chest protector under the jersey. Shot: `r3-cmp-goalie.png`.
- Less flat, cheap: a soft dark seam on the ice along the base of the boards (baked into the
  ice picture: free), tighter darker contact shadows under the skates on MEDIUM/HIGH, and a
  crisper, stronger mirror image right at the ice (skate blades, puck, board bottoms).
  Shots: `r3-cmp-wide.png`, `r3-cmp-close.png`.
- Draw calls / triangles (TV camera): LOW 70 / 0.22M (was 71 / 0.45M), MEDIUM 136 / 0.63M
  (was 137 / 1.12M), HIGH 209 / 1.46M (was 209 / 1.54M).

**Round 3 is PARKED (3 Dec 2026).** Nara switched to gameplay. Commits `1dd15ba` and `a0ef7e1`
(card crowd, sleeves and shoulders, goalie gear) stay as they are: they work (zero console
errors) and are only to be touched again if something breaks.

## Gameplay round (3 Dec 2026): plan in `PLAN-v2-gameplay.md`
Order (Nara's decision): 1 Esc pause + game speed, 2 lifted shots, 3 body checks (R),
4 stamina + line changes, 5 camera modes + free-camera replay. Each step ends playable,
tested, committed and pushed. Screenshots: scratchpad `teal-ice-shots/g-*`. Test scripts:
scratchpad `gp/` (`simtests.js`, `pause.js`, `balance.js`, `flow.js`, `determinism.js`), plus a
new test page IN the repo: `v2/tests/gameplay-tests.html` (double-click: PASS / FAIL list of
the game-logic tests).

### Step 1: Esc pause menu + game speed: DONE
- **Esc** (or P) opens a TV-style **pause menu** over the frozen match (score, period and
  clock at the top): RESUME, SETTINGS, CONTROLS, RESTART (asks first), QUIT TO MENU (asks
  first; Q still quits too). W/S choose, ENTER select, A/D change a setting, Esc back.
  New file `src/ui/pausemenu.js`; works the same in 3D and Classic 2D. Esc during the TV intro
  or a goal replay now PAUSES them (SPACE/Enter still skip).
- **SETTINGS** (work right away, remembered): GAME SPEED, DIFFICULTY, VIEW, 3D GRAPHICS,
  SOUND, SOUND SETTINGS..., MINIMAP, FPS COUNTER. (CAMERA comes in step 5; LINES & STRATEGY
  in step 4; INSTANT REPLAY in step 5.)
- **GAME SPEED** (`PACES` in `src/config.js`): **BROADCAST is the default**: top speed 11 m/s,
  burst about 13 m/s, shots 20-48 m/s, passes 15-26 m/s. **ARCADE** = the old numbers
  (14 m/s, burst 22.8, shots up to 77.7). Re-tuned for BROADCAST: goalies slide slower (2.3
  instead of 4.0 m/s; 2.45 after step 2) and react a bit later (0.17 s), smaller "can't catch it" speed (30), and
  a speed rating of 90 is 1.5% faster than 75 (in ARCADE they are equal: with a small burst,
  raw speed has to matter a little).
- **DIFFICULTY**: BY TEAM (default, the rival's own ratings) or EASY / MEDIUM / HARD for every
  rival (60 / 75 / 90 ratings). The Sharks always keep their own ratings.
- Found and fixed while testing: with a gentle "slow down after a burst" number the skaters
  slowly crept past the top speed (up to 14 m/s); the BROADCAST number is now high enough
  that 11 m/s really is the top (test checks it).

Balance (computer vs computer, Sharks vs a rival with all ratings 60 / 75 / 90, full 3 x 2:00
matches + OT):

| Game speed | EASY (W-L) | MEDIUM (W-L) | HARD (W-L) | Goals per game (E / M / H) |
|---|---|---|---|---|
| ARCADE (100 each, unchanged) | 100-0 | 66-34 | 24-76 | 7.8 / 7.5 / 6.7 |
| BROADCAST (200 each, 2 seed sets) | 200-0 | 134-66 (67%) | 58-142 (29%) | 6.5 / 7.1 / 7.3 |

Tests (step 1): `gameplay-tests.html` 7/7 (broadcast default, arcade numbers, real top
speed 11.16 m/s for the Sharks and burst 13.1, a full shot leaves at 48 m/s, difficulty
override, same seed = same match in both speeds); `pause.js` 3D and 2D 27/27 each (Esc
pauses, also in the intro, time stands still, settings change right away and are remembered
after a reload, restart/quit ask first, P still works); flow 3D 72/72; balance: no escapes,
no skater in a net, no missed goals, no NaN; zero console errors.
Shots: `g-s1-3d-pause-main.png`, `g-s1-3d-settings.png`, `g-s1-3d-controls.png`,
`g-s1-3d-confirm.png`, `g-s1-2d-*.png`.
Also passed after the commit: flow 2D 71/71, "same match with or without 3D" (MEDIUM) PASS.

### Step 2: lifted shots, crossbar, saucer passes, deflections: DONE
- The puck has a HEIGHT now (`puck.z`, gravity, small bounces on the ice; numbers in "Puck
  height" in `src/config.js`). Drawn in 3D (the disc flies, its shadow stays on the ice, the
  trail follows it, the net bulges where the puck hits, high or low) and in Classic 2D (the
  flying puck is drawn higher and bigger, with a smaller shadow on the ice).
- **Shots:** a tap stays on the ice; the longer the charge, the harder AND higher (aimed
  height at the net from about 0.3 m up to 1.05 m at full charge, with a little error: weaker
  shooters miss the height by more). The computer mixes low (40%), middle (25%) and top-shelf
  (35%) shots and always goes high when the goalie is down in the butterfly.
- **Crossbar:** a puck crossing the goal line just above 1.22 m rings off the crossbar
  ("ding": the post sound, `post` event with `crossbar: true`) and drops back out. Higher, it
  flies over the net; it can land on the net roof and slide off the back, never drops in.
- **Goalies and height:** when a shot comes, the goalie reads how high it will arrive. Low:
  he drops into the butterfly (pads wider on the ice, top corners open). High: he stays up
  with glove and blocker ready (wider up high) and catches some high shots in the glove
  (45%). A goalie already down can't jump back up in time (rebound goals go top shelf). The
  3D goalie now drops only for low shots and low saves.
- **Saucer passes:** a pass with an opponent's stick in the lane is flipped over it (0.35-0.5 m
  high), lands before the receiver; nobody can pick up a puck above 0.25 m.
- **Deflections:** a hard shot passing right by another player's stick can be tipped: a
  teammate of the shooter steers it at the net (40%, he gets the goal credit), a defender
  knocks it off line (30%). Teammates no longer "catch" their own team's hard shot.
- New event `deflection`; `shot` has `height`/`lift`, `pass` has `saucer`, `save` has
  `glove`/`height`, `post` has `crossbar`. The replay records the puck height and the goalie's
  butterfly.
- Shot results by aimed height (computer vs computer, 30 matches): on the ice 18% goals,
  low 13%, middle 21%, top shelf 21%, glove saves only on high shots; about 0.2 crossbar
  hits, 2 deflections and 17-27 saucer passes per match.
- Balance after step 2 (100 matches each): BROADCAST EASY 100-0, MEDIUM 67-33 / 70-30 (two seed
  sets), HARD 28-72 / 25-75, 7.5-8.2 goals per match (BROADCAST goalies slide 2.45 m/s now,
  was 2.3). ARCADE 100-0, 60-40, 32-68, 7.2 / 7.5 / 6.8 goals.
- Tests (step 2): `gameplay-tests.html` 17/17 (10 new: tap stays on the ice and a full charge
  lifts; gravity; top shelf beats a goalie in the butterfly while the same spot low is saved;
  crossbar ding and no goal; over the net is no goal; the net roof; goalies read low/high;
  no pickup above stick height; saucer pass over a stick to the receiver; a teammate's tip
  gives him the credit). Flow 3D 72/72, flow 2D 71/71, same match with or without 3D PASS,
  zero console errors. Shots: `g-s2-3d-topshelf.png` (puck in the air with its shadow,
  goalie standing up for a high shot), `g-s2-2d-topshelf.png`, `g-s2-*-low.png`.

### Step 3: body checks (R): DONE
- **R** lunges at the closest opponent in front of you (within about 3.2 m, about 70 degrees;
  the puck carrier is preferred). Contact during the 0.35 s lunge with a closing speed of at
  least 1.2 m/s knocks him down for about 1 s (longer for a harder hit): he can't skate,
  shoot, poke or take the puck, and loses the puck if he had it (it squirts away). A miss
  (nobody there, or too soft) leaves you off balance for 0.7 s (pushing and turning at 35%):
  out of position. 1.4 s between checks. Costs energy (step 4).
- The computer checks too: mostly the player pressing the carrier, when close and facing him;
  the chance goes with the team's aggression squared, so HARD teams check about 2-3x as much
  as EASY ones. About 12-20 hits per match (both teams together).
- Hit sound (new `body_check`, also in the sound check list), crowd "ooh" (new `crowd_ooh`),
  a small camera shake (2D and 3D, a third of a goal's). In 3D the checked player tips over
  onto the ice toward where he was hit and gets back up; in Classic 2D he is drawn lying on
  the ice. A knocked-down Shark is skipped when the game picks who you control.
- New events `checkStart`, `bodyCheck`, `checkMiss`. The replay records who is down.
- Tests (step 3): `gameplay-tests.html` 22/22 (5 new: a check knocks the carrier down about
  1 s and he loses the puck and can't pick it up; he gets back up; a miss leaves you off
  balance; the cooldown; the computer checks and HARD more than EASY: 16 vs 5 rival hits in
  4 x 2 min). Flow 3D 72/72, flow 2D 71/71, same match with or without 3D PASS. Shots:
  `g-s3-3d-hit.png` (a Bruin lying on the ice after a Sharks check), `g-s3-2d-hit.png`.
- Balance after step 3 (100 matches each): BROADCAST EASY 100-0 / 98-2, MEDIUM 69-31 / 72-28,
  HARD 21-79 / 29-71, 7.5-8.4 goals. ARCADE EASY 100-0, MEDIUM 54-46 / 61-39, HARD 21-79,
  7-8 goals.

### Step 4: stamina + line changes: DONE
- New `src/sim/lines.js`. **Energy** per player (0-1): skating drains it (0.0035/s standing,
  up to about 0.017/s at full speed), a burst costs 0.035, a check 0.05, being hit 0.04; the
  bench refills 0.035/s. Under half = slower (down to 86% top speed) and weaker shots (down to
  88%). Energy bar next to YOU on the scoreboard (3D and 2D).
- **Lines (my choice, explained):** the roster has 6F/4D/2G, so each team has **2 forward lines**
  (F1-3, F4-6) and **2 defence pairs** (D1-2, D3-4); forwards and defence change separately,
  like real hockey. Real teams dress 4 lines + 3 pairs, but 2 + 2 is what the roster holds,
  and the 5 bench seats in 3D fit exactly the 3F + 2D who are off.
- **Automatic changes:** when the unit on the ice averages under 45% and the bench unit is
  over 70%, the coach calls a change; it starts only when safe (puck out of our zone, or we
  have it). Tired players skate to their bench door (x = -8 / +8 on the far boards) and swap
  there; after 7 s they swap anyway. At a faceoff, changes are instant (also for a unit under
  60% when the bench is fresher). About 4 forward and 4 defence changes per team per match.
- **Manual key: X** ("eXchange"; free in a match, easy to reach next to the movement keys):
  changes the line AND the pair now. Also "CHANGE LINES NOW" in the pause menu.
- Your skater is never taken off while he has the puck; otherwise you are switched to the
  teammate nearest the puck who stays on (if everyone is leaving, you wait for a fresh one).
- The computer changes lines the same way (always automatic).
- **3D benches:** the bench shows the 5 players who are off right now; when someone changes,
  the names and numbers on the ice and on the bench are repainted (no rebuild, no hitch).
- **Pause -> LINES & STRATEGY:** both lines and pairs with ON ICE tags and everyone's energy
  bar; AUTO LINE CHANGES on/off; CHANGE LINES NOW; STRATEGY BALANCED / ATTACK (defence pinch
  4 m deeper) / DEFEND (defence 1.2 m further back). Remembered by the browser. Honest note:
  in computer-vs-computer tests the strategy changes little (vs MEDIUM: ATTACK 4.5-3.1 goals,
  DEFEND 4.3-2.8, BALANCED 4.5-3.0 per match).
- New events `lineChangeCall`, `lineChange`; a "LINE CHANGE" note shows when the Sharks change.
- Tests (step 4): `gameplay-tests.html` 28/28 (6 new: energy drains more at full speed and the
  bench refills; tired = slower (11.16 -> 9.76 m/s) and weaker shots (48 -> 42.8 m/s); auto
  change brings line 2 on; X changes line and pair; a faceoff changes a tired unit instantly;
  both teams change, and AUTO OFF stops only the Sharks). `lines-ui.js` 3D 12/12 (X, the
  bench shows who came off, the LINES & STRATEGY page, settings remembered).
  Shots: `g-s4-3d-linespage2.png`, `g-s4-3d-afterchange.png`, `g-s4-3d-tired.png`.
- Balance after step 4 (BROADCAST, 200 matches per level): EASY 200-0, MEDIUM 143-57 (72%),
  HARD 43-157 (22%), 7.3-7.9 goals per match. ARCADE (200): EASY 200-0, MEDIUM 111-89 (56%),
  HARD 60-140 (30%), 7.0-8.3 goals.
- One tiny "escape" in 600 ARCADE test matches: a skater squeezed 0.101 m into the end boards
  behind a net for one step (the test limit is 0.1 m; his centre stayed inside). Harmless, it
  fixes itself the next step; noted, not changed.

### Step 5: camera modes + free-camera replay: DONE (23 Dec 2026)
**Nara accepted (23 Dec):** the Broadcast speed, how the body checks feel, how often the lines
change and the free replay camera ("Those feels okay"). So the pace, the check strength and the
line-change frequency are NOT to be re-tuned.

Built before the break (commit `37fd385`): **C** cycles TV / BEHIND PLAYER / OVERHEAD (also in
Settings > CAMERA, remembered); the goal replay picks the clearest of 4 angles; **Esc > INSTANT
REPLAY**: the last 7 seconds with a camera you move (orbit, zoom, slow motion, pause, step, rewind).

Fixed after Azalea played it (23 Dec):
- **OVERHEAD**: the roof beams, lamps, banners and jumbotron hung between the camera and the ice.
  That camera hides them now; the other cameras still show them (`showRoof3d` in `arena.js`).
- **TV**: the camera turns and zooms out (up to 8 degrees) to keep YOUR skater in the picture
  together with the puck. For a player who just holds one direction: outside the picture 5.6% ->
  2.8% of the time; for a player who chases the puck 0%.
- **BEHIND PLAYER**: when the puck is behind you or wide, the camera backs up and rises until you
  see it. Puck outside the picture: 26% -> 16% of the time (39% -> 18% for the "hold one
  direction" player; what is left is mostly by the end boards, where it can't back up further).
- New `src/render3d/pointers.js`: a teal arrowhead over your skater (all cameras), an orange one
  over the puck (BEHIND and OVERHEAD), and an arrow at the screen edge ("YOU", or "PUCK 14 m") for
  anything outside the picture.
- **Ring vs label:** checked 218 times over 170 s with 20 line-change swaps: the ring is always
  under the skater on the "YOU:" label, with the right jersey number. In the screenshot #2 simply
  stood in front of #4. The teal arrowhead makes that clear now.
- README: C, INSTANT REPLAY and all its keys, CAMERA in Settings, a "Cameras" chapter. The in-game
  CONTROLS page already had them (checked in a picture).
- Tests: gameplay-tests 33/33; flow 3D 72/72, 2D 71/71; pause 3D 27/27, 2D 25/25; lines 3D 12/12,
  2D 10/10; free replay with real keys 3D 13/13, 2D 10/10; same match with or without 3D PASS (LOW
  and MEDIUM); zero console errors. All suites now run at the same time, 4 at once: 3.7 minutes
  together. (One pause check failed once because the test reloaded the page too quickly on a busy
  machine; it passes alone 2 of 2 and the test now waits half a second.)
  Shots: `h-c-*.png`, `h-r-*.png`, `h-a2-ring-overlap.png`.

## Deeper gameplay (23 Dec 2026)
Goal (Nara): make what is there deep and good to play before adding anything new. Judged by playing
(real key events, all three cameras, pictures at the key moments: `h-p0-sheet-*.png`), a shooting
lab, and hundreds of matches. Besides computer-vs-computer there is now an **"average human"
stand-in**: a simple bot that plays through the real key commands, sees the ice 0.27 s late, only
has 8 directions, sometimes presses the wrong way and never passes perfectly. It is a stand-in,
NOT data from real people. (Scripts: scratchpad `h/`: `bench.js`, `bot.js`, `lab.js`, `probe.js`,
`play.js`, `runall.sh`.)

**The 10 biggest gameplay weaknesses, worst first (measured before any change):**
1. **Shooting is all or nothing.** Standing in the exact middle 5-9 m out with a 0.8 s charge
   scores 100% of the time, also against HARD; from almost every other spot 0%. You can't choose a
   corner. Of about 650 shots from farther than 11 m, almost none went in. The goalie saved only 17%
   of the stand-in's close shots.
2. **Defending = bumping into people.** Touching the carrier pops the puck loose at random; no
   poke check, no shot block, no key to switch skater. While defending you are on the wrong side
   of the puck carrier 49% of the time.
3. **Carrying the puck is pinball.** An average hold is 1.2 s, 54% are under 0.75 s, and you have
   no way to protect or fake with the puck.
4. **Half of your passes get cut off** (24.5 of 46 per match), and nothing shows who will get the
   pass or whether the lane is open.
5. **No one-timers:** the puck has to arrive first, then you start charging.
6. **Team-mates don't help enough:** somebody at the front of the net only 18% of the time in the
   attacking zone, two Sharks closer than 2.5 m 20% of the time, nobody open 22% of the time.
7. **STRATEGY changes almost nothing** (4.65-2.87 vs 4.56-3.20 goals).
8. **EASY is hopeless for the rival:** 196-4 computer vs computer, 199-1 for the stand-in.
9. **You never learn why:** no message when you are poked, checked, cut off or tired.
10. **Goalies are simple:** they never come out, never stretch, and a soft shot is always smothered.

**Before (HEAD `37fd385`, 200 matches each):** computer vs computer EASY 98% wins (6.7-0.5 goals),
MEDIUM 68% (4.5-3.3), HARD 26% (3.2-4.9). Average-human stand-in: EASY 100% (8.4-1.6), MEDIUM 70%
(7.0-5.0), HARD 42% (6.1-6.9).

### What was done about each weakness (23 Dec 2026)
New rules live in two small files, `src/sim/shooting.js` and `src/sim/moves.js`; the numbers are at
the top of each. **Only one new key: Q.** E and SPACE now also do something without the puck, and up
/ down picks the corner while you charge. "Before" is HEAD `37fd385`, "now" is the final code.
Unless it says otherwise: MEDIUM, Broadcast speed, 24-30 matches per number.

| # | Weakness | What changed | Evidence |
|---|---|---|---|
| 1 | Shooting all or nothing | You pick the corner. Every shot has a spread that grows under pressure, on the move, off balance, tired, or held too long; a circle in the net shows it. Point shots through traffic work | Alone against the goalie, standing in the middle, 0.8 s charge, UP (60 shots each): 68% at 5 m, 52% at 7 m, 28% at 9 m, 7% at 12 m (was 100% at 5-9 m, about 0% elsewhere). In matches the best spot (close slot) scores 24-26% |
| 2 | Defending = bumping | Q pokes, SPACE without the puck blocks shots, E switches to the best placed team-mate, bumping rarely takes the puck. A beaten helper races back to the slot | On the wrong side of the carrier: computer team 51% -> 38% of the time, stand-in only 49% -> 45%. Pucks lost to pokes and bumps per match: 27 -> 16 (computer), 13 -> 8 (stand-in) |
| 3 | Pinball | Hold Q to shield the puck (a check beats it), Q while charging is a fake | An average hold is still about 1.2 s, but short holds are now mostly quick passes you chose |
| 4 | Half your passes cut off | A fast pass is only cut off by a stick or skates in its way. A ring shows who gets the pass; orange and broken = risky | Passes that reach a team-mate: 46% -> 63% (stand-in) |
| 5 | No one-timers | Hold SPACE while the pass comes | Works with real keys in 3D and 2D |
| 6 | Team-mates don't help | A forward screens the goalie, team-mates give way to each other, the control switch is calmer | Two Sharks within 2.5 m: 25% -> about 19% of the moments (60 matches). Net front filled: computer team 20% -> 45%, stand-in's team only 16% -> 22%. Double control switches within 0.6 s: 15 -> 3 per match. **Worse:** the computer carrier has nobody open 40% of the time (was 30%), because the rivals cover better |
| 7 | STRATEGY did nothing | ATTACK: two chasers, defence deep, one joins the rush, one waits up the ice. DEFEND: one chases, two lines fall back. The rival coach also changes late in the match | See the balance table: ATTACK and DEFEND look different and cost something, but see "What still feels weak" |
| 8 | EASY hopeless for the rival | EASY ratings raised a little | Rival goals per match on EASY: 1.6 -> 2.0 against the stand-in, 0.5 -> 0.9 against the computer. The stand-in now wins 78% (was 100%), the computer 96% (was 98%) |
| 9 | You never learn why | One short message ("POKED WHILE WINDING UP", "TIRED LEGS"...) with a tip the first 3 times, and a small KEY HINTS strip with what the keys do right now (Settings turns it off) | Pictures `h-p1-sheet-*.png`, `h-strip-sheet.png` |
| 10 | Simple goalies | They come out to cut the angle, get "set", can be screened, stretch a pad or glove, leave rebounds to the side, fall on loose pucks, poke when you come too close | Tests on the test page |

Also fixed on the way: **X did nothing during a faceoff.** Now the fresh players take the spots at
once; in the break between periods it is remembered for the next faceoff.

The skating pace, the check strength and how often lines change were NOT touched. ARCADE keeps its
skating, shot and pass speeds, but its goalies are slower now (3.0 m/s and 0.16 s reaction, was 4.0
and 0.12), because the new goalie made ARCADE too low-scoring.

**Balance on the final code** (wins, goals for-against; the stand-ins are bots, NOT real people):

| Sharks played by | EASY | MEDIUM | HARD | matches each |
|---|---|---|---|---|
| Computer | 96% (4.1-0.9) | 64% (2.0-1.5) | 38% (1.5-2.0) | 200 |
| Average stand-in | 78% (4.1-2.0) | 49% (3.4-3.3) | 25% (2.7-4.1) | 200 |
| Beginner stand-in | 46% (2.7-2.7) | 10% (1.9-5.2) | 6% (1.3-5.9) | 100 |
| Good stand-in | 95% (6.2-1.5) | 85% (5.2-2.4) | 66% (4.5-3.1) | 100 |
| ARCADE: computer | 100% (5.7-0.8) | 50% (1.8-1.8) | 30% (1.5-2.4) | 60 |
| ARCADE: average stand-in | 73% (4.4-2.8) | 20% (3.3-5.6) | 5% (2.2-6.6) | 60 |

| STRATEGY on MEDIUM (200 matches each) | ATTACK | BALANCED | DEFEND |
|---|---|---|---|
| Computer | 65% (2.6-1.8) | 64% (2.0-1.5) | 53% (1.1-1.0) |
| Average stand-in | 49% (3.5-3.3) | 49% (3.4-3.3) | 62% (3.4-2.8) |

A win rate from 100 matches can be 10 points off by luck, from 200 matches 7 points.

### What still feels weak
(After round 1. Most of these were worked on in round 2, see the end of this file.)
- **ARCADE is too hard for an average player** on MEDIUM (20%) and HARD (5%). It was 40% on MEDIUM
  before this round (40 matches). BROADCAST, the default, is fine.
- **One trick still works too often:** alone against the goalie, cutting across the slot and shooting
  low scores 68-73% (best of 144 tricks, 60 tries each; the best were 97-98% before). In a match a
  defender is usually there.
- **STRATEGY for a human:** ATTACK gives the stand-in no better result than BALANCED, and DEFEND
  looks like the best choice on MEDIUM. For the computer the trade is real (fewer goals both ways).
- While you defend, you are still on the wrong side 45% of the time, and your own team fills the net
  front much less than the computer's does.
- Computer skaters change direction sharply about 20% more often than before (129 against 108 per
  minute). It may look nervous; only watching can tell.
- All of this is measured with bots. Nobody has played it for real yet.

### How it was tested (23 Dec)
Full run on the final code, all in headless Chromium from file://: 18 suites, 0 failures, 6 minutes
(4 at a time): test page 54/54, flow 3D 72 and 2D 71, pause 27 / 25, lines 12 / 10, instant replay
13 / 10, new moves with real keys 9 / 9 / 9 (3D TV, 3D behind, 2D), the same match with or without 3D
(LOW and MEDIUM), all three cameras, ring under the right skater. Zero console errors.
Test page `tests/gameplay-tests.html`: 54 tests (33 before this round).
Three checks in the scratchpad scripts were changed, none to hide a game bug: "post is hit" now
looks at 7 stretches instead of 1 (aimed shots hit the post 1.4 times per 4 minutes, was 5.7);
"settings remembered" no longer touches the storage before the page exists (that made Chrome lose it
in 13 of 40 reloads; without it the game kept its settings in 80 of 80); "X calls a line change"
also accepts a change that is already finished. The ARCADE test now expects the new goalie numbers.

### Questions for Nara (after this round)
1. **Is it fun?** Please play 2-3 matches on MEDIUM. Is choosing the corner with up / down easy, and
   is Q (poke / shield / fake) useful or one key too many?
2. **ARCADE:** should it be made easier? It is now harder than BROADCAST for an average player.
3. **Not started, needs your OK:** penalties with power plays (they would give a real price to
   checking everybody), offside (more like real hockey, but it stops play more often and
   takes away the long pass to a waiting forward).

### What's next
- Nara's play-test, then fix what he feels first.
- ARCADE balance, the slot trick, and a clearer reason to choose ATTACK.
- Graphics round 3 stays parked.

## Deeper gameplay, round 2 (23 Dec 2026)
Azalea played round 1 (`d9b0a87`) and named three problems; after that came the weak spots listed
above. "Before" is `d9b0a87`. The stand-ins are bots that play through the real keys, NOT people.
A win rate from 200 matches can be 7 points off by luck, from 100 matches 10.

| Problem | What changed | Before -> now |
|---|---|---|
| The WHY message sat on top of the play | It is one line on the bottom row now, next to the key hints | If it were always on screen, it would cover the puck / your skater / the carrier: TV 3.5 / 7.5 / 6.1% -> 1.2 / 1.4 / 1.3% of the time; behind 7.9 / 44.8 / 19.3% -> under 1%; overhead and 2D 3-6% -> 0. Pictures: it doesn't touch the note bar, minimap or key hints |
| Messages stayed after the moment was over | Every message has its own "is this still true?" rule and fades at once when it isn't, or when you wind up a shot | "You lost it" while you already have the puck again: 0% of the message time |
| BEHIND PLAYER: defending was blind | When the puck comes into your end, the camera glides behind and above your own net. It never turns round, so the arrow keys keep their meaning | Rival carries it in your end (1894 pictures): your net in the picture 0% -> 79%, puck 85% -> 100%. The camera also turns slower (37 -> 23 degrees per second at its fastest 5%). Players are smaller there (128 -> 58 pixels tall; TV has 78) |
| ARCADE too hard | The rivals think slower in ARCADE while a person plays. Speeds, shots and passes are untouched | Average stand-in EASY / MEDIUM / HARD: 73 / 20 / 5% (60 matches) -> 86 / 42 / 31% (200 each) |
| One trick scored too often | The goalie stays out longer and gets low and wide when you carry it close; shooting while cutting across is less exact | Best 3 of 144 tricks alone against the MEDIUM goalie, tried again 200 times each: 65 / 61 / 56% -> 52 / 45 / 38%. (Round 1 said 68-73%: that was partly luck of picking the best) |
| ATTACK was not worth choosing | Two hunt the puck in their half and poke boldly, two go for loose pucks, a second man comes to the net. The price: beaten hunters don't race back, and legs tire 1.6 times as fast | See the table below |
| Computer skaters looked nervous | They turn their body to where they are going, or to the puck once they are in position, not to every small push | Swings left and right within 0.6 s: 54 -> about 21 per skater per minute (40 matches; 48 in the version before round 1) |
| You couldn't tell which rival has the puck (TV camera) | The small orange arrowhead over the puck now shows in the TV camera too | In TV the puck is about 7 pixels wide, fully hidden 10% of the time while a rival carries it, and 30% of the time another player is right next to it. Seen in pictures only, not measured with people |
| Control jumped to another skater, and then again | While a rival pass is on its way you keep your skater, so control moves once, to the right man | Jumps you didn't ask for: 22 -> 19 per minute; those within a second of the last one: about 5 -> 2 per minute (40 matches, average stand-in) |

**One goal BEHIND with 90 seconds left, MEDIUM: how often the Sharks still tie it or better**
(600 tries each on the final code; 4 points off is luck)

| Sharks played by | ATTACK | BALANCED | DEFEND |
|---|---|---|---|
| Good stand-in | 45% | 40% | 33% |
| Average stand-in | 27% | 27% | 26% |
| Computer | 33% | 29% | 14% |

So ATTACK pays off a little for somebody who passes to the extra men. For the average stand-in it only
means more goals at both ends. One goal AHEAD, how often they keep the lead (ATTACK / BALANCED /
DEFEND): average 65 / 69 / 74%, good 82 / 84 / 85%, computer 75 / 76 / 81%.

**Balance on the final code** (wins, goals for-against, STRATEGY BALANCED)

| Sharks played by | EASY | MEDIUM | HARD | matches each |
|---|---|---|---|---|
| Computer | 97% (3.8-0.8) | 66% (2.2-1.5) | 38% (1.4-2.1) | 200 |
| Average stand-in | 83% (3.7-1.7) | 53% (3.0-3.0) | 23% (2.2-4.0) | 200 |
| Beginner stand-in | 56% (2.5-2.4) | 13% (1.6-4.1) | 2% (1.1-5.8) | 100 |
| Good stand-in | 91% (5.8-1.5) | 83% (4.6-2.0) | 69% (3.7-2.7) | 100 |
| ARCADE: computer | 96% (5.3-0.9) | 51% (2.2-1.8) | 38% (1.9-2.3) | 100 |
| ARCADE: average stand-in | 86% (4.5-2.1) | 42% (3.3-3.7) | 31% (3.1-4.4) | 200 |

BROADCAST was meant to stay the same, and does within luck. There are about 10% fewer goals, because
the goalie is better in close. The steadier skaters helped the rivals more than you, so the rivals now
also think 1.17 times slower in BROADCAST (only while a person plays).

### What still feels weak (after round 2)
- **Nobody open for the computer carrier: not solved** (35-38% of the time, was 40% by the same count,
  30% before round 1). Tried: a wider search for free ice, sticking to a choice, and a man who comes
  close for a short pass. None helped, the last made it worse, so all three were taken out again. Lanes
  narrower than the limit (1.9 m) do get cut off more: of the computer's passes about 80% arrive above
  2 m, about half below 1.2 m. Part of the reason is the forward who now stands in front of the net.
- The computer's steering itself still flips as often as before (about 125 per minute); you no longer
  see it because the body doesn't follow every flip.
- STRATEGY makes no difference for an average player who is behind.
- A beginner has almost no chance on MEDIUM (13%) and HARD (2%); EASY is right for him.
- In the BEHIND camera players are small while you defend, and your own net is out of the picture 21%
  of the time.
- All of this is measured with bots. Nobody has played it for real yet.

### How it was tested (round 2)
Test page `tests/gameplay-tests.html`: 64 tests (54 before). Full run on the final code:
18 suites, 0 failures, 5 minutes, headless Chromium from file:// (3D in three cameras, Classic 2D, pause,
lines, instant replay, real keys, the same match with or without 3D), zero console errors.

Changed tests: "ARCADE: the rivals think slower..." now allows a little in BROADCAST, because that is
the new rule; `duel()` also sets where the parked opponent looks (he turned away before shooting).

### Questions for Nara
1. **Please play 2-3 matches on MEDIUM** (TV camera, then BEHIND). Is defending fun now? Do the orange
   arrowhead over the puck and the one-line messages help, or are they too much?
2. **ARCADE:** does it feel fair now?
3. **Still waiting for your OK:** penalties with power plays, offside.

### What's next
- Nara's play-test, then fix what he feels first.
- Better support for the puck carrier (needs a different idea: moving together, not only standing free).
- Graphics round 3 stays parked.

## Round 3 (23 Dec 2026): no free breakaways, unbreakable, easier to learn
"Before" is HEAD `2108513` (end of round 2). All numbers come from bots, MEDIUM and Broadcast speed
unless it says otherwise.

### 1. Free breakaways after a lost faceoff
A "free shot" = a rival shoots with no Shark between him and the net, within 6 seconds. 60 matches per number.

| Sharks played by | after a faceoff: before | now | after a lost puck: before | now |
|---|---|---|---|---|
| Average stand-in who keeps holding the attack key | 69% | 12% | 39% | 15% |
| Good stand-in who keeps holding it | 53% | 10% | 29% | 13% |
| Average stand-in | 24-25% | 18% | 22% | 17% |
| Computer (for comparison) | 8% | 10% | 11-12% | 12% |

**Cause:** the game gave you the last man back, and the key you were still holding for the man before
skated him away from your own net. In about 95% of the free shots you had that last man just before.
**Fix:** after a jump you didn't ask for, the key you still hold is ignored for up to 1.5 s (he guards
his spot; any new key makes him yours at once). When you take a defenceman up the ice, a team-mate drops
back to cover. Control also jumps to the last man less easily.

**You control somebody far from the play:** 5.0% of defending time before, 4.6-5.0% now, so about the
same. Quick double jumps went down from 2.6 to about 2 per minute. Jumping earlier did help, but
brought the double jumps back (7-10 per minute), so it was taken out.

### 2. Unbreakable: what was tried
**Broken, now fixed (each has a test in the new page):**
- A wind-up kept hanging when the window lost focus, or when SPACE was let go during a pause.
- Keys stayed stuck after a Cmd / Windows key combination.
- Ctrl + S / D / E / R opened browser functions in the middle of play.
- Ctrl + W threw the match away. The browser now asks first (only during play).
- Q in the pause menu threw the match away at once. It asks first now.
- When the laptop drops the 3D picture, the match went on in the dark. Now it pauses, Classic 2D takes
  over, and 3D comes back by itself.
- The automatic graphics note covered the keys on the team screen and the FACEOFF bar.

**Fine from the start:**
- 33 matches in one page, against all 31 rivals: memory 8 to 10.5 MB and levelling off, frames not slower.
  3D shapes went from 72 to 81 and stopped there (my limit was stricter, so the script says FAIL; the
  repo test with 8 matches shows no growth).
- Every key and losing focus at 21 moments (goal, replay, faceoff, intro, break, final horn, line change,
  pause...): 567 pairs in Classic 2D, 546 in 3D (there without G, which reloads the graphics and is slow).
- A random key masher: 160,000 steps in 2D and 3D.
- All 1,536 combinations of settings and views, changed during a match.
- 9 window sizes from 50x50 to 3840x2160, size zero, and resizing at 8 moments.
- Storage blocked, full, missing or full of rubbish; no sound device; a whole match with sound off; no 3D.

### 3. Nobody open for the carrier: tried, didn't work, taken out
Fixed support lanes (one short, one wide, one far, one safety, chosen by where the puck is), 40 matches
per number: nobody open went UP from 37% to 48% for the computer, and from 25% to 33% for the average
stand-in. Two variants did the same. Fixed spots are easy to cover. The code is removed completely.

### 4. First-time players
A fresh start uses difficulty BY TEAM with Anaheim (EASY) highlighted, so pressing SPACE twice gives an
EASY match. What was improved, without a tutorial and without new keys:
- The team screen now names all the main keys (Q, R and Esc were missing).
- The key strip also shows during the faceoff and starts with WASD.
- A key you have never tried is orange until you press it once (the browser remembers).
- A tap on SPACE says "SOFT SHOT: hold SPACE longer", twice a match at most.

### Balance on the final code (200 matches each; before in brackets)

| Sharks played by | EASY | MEDIUM | HARD |
|---|---|---|---|
| Average stand-in | 89% (83) | 47% (53) | 25% (23) |
| Beginner stand-in | 55% (56) | 21% (13) | 4% (2) |
| Good stand-in | 96% (91) | 81% (83) | 59% (69) |
| Computer | 94% (97) | 75% (66) | 28% (38) |
| ARCADE: average stand-in | 85% (86) | 45% (42) | 27% (31) |

MEDIUM for the average stand-in is 49% over 600 matches. Without the free goals you won too much, so the
rivals think faster again (`RIVAL_THINK` 0.9, was 1.17; ARCADE 1.3, was 2.05), the strongest are a bit
less aggressive on HARD, and EASY rivals are calmer (otherwise the beginner fell to 44%).

### What got worse
- About 0.5 fewer goals per match on MEDIUM, because the free breakaways are gone.
- EASY is a little easier than planned for an average player (89%). Holding him at 83% made EASY too
  hard for a beginner, and a new player starts on EASY.
- HARD is harder for a good player (59%, was 69%).

### What still feels weak, or is not sure
- Nobody open for the carrier: still 37% for the computer, 25% for the average stand-in.
- An average player still gives away more free shots after a faceoff (18%) than the computer (10%).
- Always holding the attack key won 63% on MEDIUM, normal play 52% (60 matches each, so it may be luck).
  If it is real, the help after a jump is a bit too good.
- The lost 3D picture was tested by dropping it on purpose in a headless browser, not on a real laptop.
- Nobody has played it for real yet.

### How it was tested
`tests/gameplay-tests.html`: 67 tests (64 before). New page `tests/unbreakable-tests.html`: 15 tests with
the whole game (the round 2 code passes only 5 of them). Full run on the final game code: 19 suites, 0
failures, 5 minutes, zero console errors. After it only one test and the notes were added.

Changed tests: the ARCADE test compares the paces differently because the thinking times changed;
"while a rival pass is on its way, you keep your skater" allows a jump when you are over 10 m from the
receiver, because that is the new rule.

### Questions for Nara
1. **Please play 2-3 matches on MEDIUM.** Hold D after a lost faceoff: does your defenceman feel
   helpful, or as if he doesn't listen for a moment?
2. **ARCADE:** does it feel fair now?
3. **Still waiting for your OK:** penalties with power plays, offside.

### What's next
- Nara's play-test, then fix what he feels first.
- The open man: probably needs team-mates who react to their marker, not better spots.
- Graphics round 3 stays parked.

## Round 4 (23 Dec 2026): smooth to watch, no key trick, last try for the open man
"Before" is HEAD `511c99a` (end of round 3).

### 1. Motion
Two whole matches per camera were recorded as drawn, 60 frames a second, before and after, and looked
at as picture strips (rush, defending, goal, check, one-timer, line change).

| What | before | now |
|---|---|---|
| Biggest jump of the puck in one frame (a pickup) | 2.0 m | 0.4 m |
| Puck jumps per minute | 37-39 | 6-9, all small |
| Biggest turn of a body in one frame (pass, one-timer) | about 165 degrees | 14 degrees |
| Computer skaters turning to and fro (each, per minute) | 13-15 | 8-10 |
| BEHIND camera: top speed when control jumps | 360-427 m/s | 66-76 m/s |
| BEHIND camera: hardest jerk | 21,000-24,000 m/s2 | about 1,100 m/s2 |
| Goal close-up: somebody right in front of the lens | 15% of the time | 4% (21 goals) |

- New file `src/smooth.js`: the drawn puck slides onto the blade, the drawn body turns quickly instead
  of snapping. Only the picture; the match never reads it.
- BEHIND: a spring instead of a whip, and once it is behind your net it waits until the puck is 5 m
  farther out before it leaves (no more swinging when the puck crosses the blue line to and fro).
- The goal camera steps aside or lifts when a team-mate gets in the way.
- **Fine from the start:** the TV and OVERHEAD cameras; checks and line changes; the time from a key to
  something visible (12 actions measured: 1 to 5 frames, under a tenth of a second, same as before).
- **Price:** in BEHIND, right after control jumps you are out of the picture a little longer (1.3% ->
  2-3% of the time, at most about a third of a second at a time).

### 2. Holding the attack key
The doubt was right, but small: over 300 matches each, holding for a moment won 57%, normal play 51%.
Now 48% against 49%. Somebody who ALWAYS holds it wins 29% (38% before), so it never was a winning
trick. The help after a jump now lasts 1.1 s (was 1.5).

### 3. Open man, last try: taken out
Team-mates who cut away from their marker, and come short when the carrier is under pressure (8
versions, 40 matches each). Cutting made it worse: nobody open 37% -> 42-52% for the computer, 25% ->
30-35% for the average stand-in. Coming short changed nothing (37-39%, 25-26%). The marker simply
follows, and a man who runs away from him also runs out of the passing lane. It was never in the game.

### 4. Free shots after a lost faceoff: hardly any gain in the end
| Average stand-in, MEDIUM, the same 300 matches | before | now |
|---|---|---|
| Free shot after a faceoff | 15.0% | 16.0% |
| Free shot after a lost puck | 17.4% | 15.1% |
| The same, holding the attack key (faceoff / lost puck) | 11.5% / 14.4% | 14.7% / 14.0% |

Control now goes much less readily to your last man back (`SWITCH_LAST` 8, was 3). With the rivals
unchanged that helped (17.7% -> 14.6% and 16.5% -> 14.2%), but then you won too much, and the faster
rivals that bring MEDIUM back to even took most of it away again. (Round 3 said 18%: only 60 matches.)
The computer team: 9-11%.

### Balance on the final code (200 matches each, average MEDIUM 300; round 3 in brackets)

| Sharks played by | EASY | MEDIUM | HARD |
|---|---|---|---|
| Average stand-in | 86% (89) | 49% (47) | 20% (25) |
| Beginner stand-in | 53% (55) | 18% (21) | 7% (4) |
| Good stand-in | 93% (96) | 79% (81) | 57% (59) |
| ARCADE: average stand-in | 86% (85) | 44% (45) | 26% (27) |

Fewer free shots made it easier for you, so the rivals think a bit faster (`RIVAL_THINK` 0.79, was 0.9;
ARCADE 1.2, was 1.3), and the strongest are a touch calmer (aggression .71, was .73).

### What got worse, or is not sure
- HARD: 20% for the average stand-in, was 25% (it may be luck, but it is not easier).
- While holding the attack key there are more free shots after a faceoff than in round 3 (14.7%, was 11.5%).
- "Smooth" is measured and seen in strips, not felt by a person on a real laptop.
- Seen once in 200 ARCADE matches: a skater overlapping the boards by some centimetres for 1/60 s. Left.

### How it was tested
`gameplay-tests.html` 67, `unbreakable-tests.html` 18 (three new: nothing jumps in the picture, the
BEHIND camera glides, a key press shows something at once). Full run on the final code: 19 suites, 0
failures, 5 minutes, zero console errors.
Changed tests: the ARCADE thinking-time test follows the new times; "while a rival pass is on its way"
now counts a beaten man as 4 m farther, like the rule itself does.

## Round 5 (23 Dec 2026): rivals that differ, goals from more places, a real last push
"Before" is `cd65068` (end of round 4). All numbers are computer stand-ins, not people.

### 1. The 31 rivals
On MEDIUM every rival was exactly the same team. On BY TEAM they were stronger or weaker, but played
the same way. Now each has a style that follows from its three ratings (`src/sim/styles.js`), shown in
one line on the team screen: PASSERS (6 teams), SHOOTERS (6), WALL (9), RUSHERS (7), HITTERS (3).

| How far 10 rivals are apart, BY TEAM (100 matches each) | before | now |
|---|---|---|
| Passes per shot | 4% | 112% |
| Share of long shots | 20% | 94% |
| How far out they shoot | 3% | 22% |
| Hits | 98% | 255% |

(Apart = most minus least, as a share of the average.) On MEDIUM: shots 15 to 27 a match, hits 2 to 6,
passes 57 to 93. You win 40% to 61% against them, 52% on average.
EASY / MEDIUM / HARD now set a rival's AVERAGE to 60 / 75 / 90; it keeps its strong and weak sides.

### 2. Where goals come from
Found: a quarter of the average stand-in's goals were a gift. It stood next to the goalie and took his
pass. In a test that worked 40 times out of 40, now 0 out of 40.

| Average stand-in, MEDIUM | before (300) | now (600) |
|---|---|---|
| Goalie's pass stolen | 24% | 0% |
| Alone, nobody in front | 46% | 39% |
| Close | 8% | 23% |
| Rebound | 1% | 11% |
| Past his man | 14% | 11% |
| Middle distance | 2% | 11% |
| Deflection | 2% | 5% |

Rivals now: alone 42% (29% before), one-timer 21% (28%), middle 10%, close 7%, deflection 5%, rebound 4%,
long 4%. So "alone" is still right around the 40% line, and for the rivals it went UP.
- Goalies hold fewer pucks (56% -> 38% of saves) and are off balance for a moment after a save.
- Your last man backs up in front of a rush. The goalie's pass can't be taken right next to him.
- After your own shot, hold SPACE: a rebound goes straight at the net. A stand-in that does this wins
  9 to 11 points more often. A new key hint shows it.
- Trick shots (200 tries each, best trick): MEDIUM 52% -> 56%, HARD 43% -> 45-53%. No sure one.
- **Tried, taken out:** defenders who back up earlier, more screens, slower goalies.

### 3. The last 50 seconds, rival one goal behind
It already switched to ATTACK, and that works: it ties 31% of the time, 27% if it doesn't (1200 matches).
Only the WALL teams hardly pressed (26% against 25%). Now they hurry too: 32%. All rivals: 35% (800 each).

### 4. Two small things
- OVERHEAD: the puck is drawn 1.6 times as wide and its arrow is bigger. The camera did not come closer:
  players would be 5-18% bigger but out of the picture 2 to 7 times as often.
- The white spot with a jagged edge on the ice is not in the game: in the full-size picture it is
  smooth. The edge came from shrinking the picture for viewing. Nothing changed.

### 5. Reading everything again
- Fixed: clearing the puck out of your own end said "WIDE" (461 of 473 of those messages, for a beginner
  stand-in that clears a lot). A shot after a save now says ON THE REBOUND! instead of ONE-TIMER!.
- Fixed: a skater could keep an old "guard the net" note after getting another job. Comments updated.
- Left alone: some small unused functions from before this work (`darkerColor`, `tubeBetween`,
  `opponentsOf`, `drawControlsHelp`, `CAMERA_NAMES`). They do no harm.

### Balance on the final code (200 matches each, average MEDIUM 600, average BY TEAM 400; round 4 in brackets)

| Sharks played by | EASY | MEDIUM | HARD | BY TEAM |
|---|---|---|---|---|
| Average stand-in | 86% (86) | 54% (49) | 24% (20) | 48% |
| Beginner stand-in | 53% (53) | 15% (18) | 6% (7) | 19% |
| Good stand-in | 98% (93) | 80% (79) | 56% (57) | not measured |
| ARCADE: average stand-in | 84% (86) | 56% (44) | 33% (26) | 53% |

`RIVAL_THINK` is 1.3 (was 0.79), ARCADE 1.6 (was 1.2): without the free goals you scored less, so the
rivals think slower. Earlier samples of nearly the same code gave 46% and 48% on MEDIUM, so read it as
"about 50%".

### What got worse, or is not sure
- A little less scoring: about 4.7 goals a match, was 5.1.
- ARCADE is easier than it was (MEDIUM 56%, was 44%).
- The best trick shot may be a few points better on HARD.
- The average stand-in never tries a one-timer, so its 0% there says nothing about people.

### How it was tested
`gameplay-tests.html` 76 (9 new), `unbreakable-tests.html` 18. Full run on the final code: 19 suites.
17 passed at once; the two pause-menu suites failed one check that still expected the old HARD rule
(every goalie the same). It now works out the right number for that rival, and fails on the old code.
Changed tests: "ARCADE: rivals think slower than BROADCAST" asks for 1.15 times (was 1.35), because the
BROADCAST rivals now think slower too; "nothing piles up" got stricter (no growth at all, was +2).
One slip: `2265fdb` was pushed with a failing pile-up test. It was no real leak; fixed in `5cdf4d6`.

## Round 6 (23 Dec 2026): one-timers for people, no hiccups, rivals that are not twins
"Before" is `85799a1` (end of round 5) unless it says otherwise. All numbers are computer stand-ins.
From now on all 19 test suites run before every push that changes the game.

### 1. What round 5 made worse
- **Free goals of the rivals.** The cause was one long pass. The WALL and RUSHERS styles leave a man up
  the ice, and he stood 9 m past the red line, behind your whole defence. That gave 0.85 goals a match,
  against 0.10 in round 4. Now he waits at the red line. Goals with nobody in front: 42% -> 29%
  (600 matches), the same as before round 5.
- One-timers are 26% of the rivals' goals, middle distance 13%, close 7%, deflection 7%, rebound 5%.
- The styles are equally hard again: 45% to 55% wins each (1240 matches together).
- **ARCADE:** 56% -> 51% on MEDIUM (600 matches).
- **Tried, taken out:** fewer long passes (hardly helped); your last man staying near the waiting man
  (made it worse: 39% wins).

### 2. One-timers
They hardly worked for a person. The passes were on their way for about 0.3 s, and SPACE had to be down
0.12 s before the puck came: 91% of the passes were too quick. And the corner key made your man skate
out of the pass (38% arrived, 69% normally).
- Now he goes to meet the pass by himself while you hold SPACE. If the puck is quicker than his wind-up,
  he finishes the wind-up first. SPACE up to 0.12 s too late still counts.
- The key hints show "E, SPACE quickly: one-timer" while you still have the puck.

| At every chance: goal within 4 s (about 300 each) | before | now |
|---|---|---|
| Quick hands (SPACE 0.08-0.2 s after E) | not measured | 17% |
| Average hands (0.15-0.35 s) | 4% | 13-14% |
| Slow hands (0.27-0.45 s) | not measured | 5% |
| Just carrying on instead | 7% | 6-11% |

- A one-timer that is really shot goes in 18-24% of the time, a normal shot from the same distance 8-9%.
- No sure trick: with perfect timing 22% of the tries. From 4-6 m about 30-50% go in, but that is rare.
- An average stand-in that uses them wins 56-58% instead of 51% (600 matches). A good one: 78%, was 77%.

### 3. Speed (the game's own work per frame, no graphics card, LOW)
| Camera | `2108513` | now |
|---|---|---|
| TV | 2.38 ms | 2.40 ms |
| BEHIND | 2.35 ms | 2.55 ms |
| OVERHEAD | 2.70 ms | 2.56 ms |

(Two runs of 3600 frames each. The same code twice already differs by 6-15%.) So nothing is more than
10% slower. A frame may take 16.7 ms. The rules take 0.2 ms, Classic 2D 0.7 ms.
Two hiccups found, both older than round 3, both gone:
- The first replay loaded the banners and the scoreboard at that moment (15-27 ms). Now the title screen
  loads everything.
- Every line change sent all 22 names and numbers again (9 ms). Now only the new ones (4 ms).

### 4. The team screen
No colour codes and file names any more. HOW THEY PLAY is a box right under the team's name. The line
about the data files only shows when something is wrong in them. The README explains how to change both.

### 5. No more twins
Every rival has one to three small habits, decided by its team code: quick passes or carrying the puck,
more or fewer body checks, shooting from close or farther. Never against its own style.

| MEDIUM, 200 matches each (they were the same team) | Dallas | Chicago | Florida |
|---|---|---|---|
| Shots | 18 | 14 | 17 |
| Body checks tried | 1.9 | 4.1 | 7.8 |
| You win | 51% | 51% | 47% |

### Balance on the final code (200 matches each, average MEDIUM 1240, ARCADE MEDIUM 600; round 5 in brackets)

| Sharks played by | EASY | MEDIUM | HARD | BY TEAM |
|---|---|---|---|---|
| Average stand-in | 89% (86) | 51% (54) | 27% (24) | 49% (48) |
| Beginner stand-in | 51% (53) | 18% (15) | 9% (6) | not measured |
| Good stand-in | 95% (98) | 77% (80) | 57% (56) | not measured |
| ARCADE: average stand-in | 89% (84) | 51% (56) | 33% (33) | 56% (53) |

`RIVAL_THINK` is 1.22 (was 1.3), ARCADE still 1.6; the styles' own `think` numbers changed too.

### What got worse, or is not sure
- About 4.4 goals a match (4.7 in round 5, 5.1 in round 4).
- HARD may be getting a little easier for the average player: 20%, 24%, 27% in three rounds.
- With slow hands a one-timer is not worth it: half of the passes do not arrive.
- BEHIND may be a little slower (3-8%, at most 0.2 ms).
- The hiccups are measured here, not seen on a real laptop.

### How it was tested
`gameplay-tests.html` 78 (2 new), `unbreakable-tests.html` 19 (1 new). All 19 suites clean before each
of the five pushes. Once 18 of 19 were clean, so nothing was pushed: a check waited 0.4 s by the clock,
too short when the computer is busy. It now waits for 0.4 s of the match. The rule itself was right 300
times out of 300.
Changed test: "a rival that is one goal behind" now adds the rival's own habits to the number it expects.

## Round 7 (24 Dec 2026): moves that work for human hands, five goals again
"Before" is `7cf8a36` (end of round 6). All numbers are computer stand-ins with human reaction times
(quick 0.2-0.28 s, average 0.27-0.42 s, slow 0.38-0.58 s). Nara decided this is the last gameplay round
for now.

### 1. Every move with human hands (MEDIUM, quick / average / slow hands)
| Move | Before | Now | Doing nothing special |
|---|---|---|---|
| Poke (Q): you win the puck | 7 / 9 / 9% | 12 / 13 / 13% | 8 / 8 / 8% |
| Guard (hold SPACE early): they get a shot away | 52 / 54 / 55% | 34 / 37 / 39% | 55 / 53 / 56% |
| Block at the wind-up | 35 / 33 / 31% | 38 / 37 / 30% | 30 / 28 / 29% |
| Body check (R) works | 24 / 26 / 28% | 25 / 26 / 29% | (not changed) |
| Fake, then a short shot from 10-15 m: goal | 8 / 8 / 7% | 21 / 19 / 12% | 18 / 17 / 18% (best normal shot) |
| E: the new man stands between them and the net | 38 / 38 / 36% | 64 / 63 / 60% | |

(700 to 3700 tries per number.)
- **Poke:** your stick stays out for 0.3 s and reaches a little farther. Too early: he sees it.
  A miss makes you wait 2.2 s, so pressing Q all the time does not pay much (see "not sure").
- **Guard:** hold SPACE early and he stays between the puck and the net by himself, and kneels when they
  wind up. It costs winning the puck back (29% instead of 37%), so do not hold it all the time.
- **Fake:** a goalie who bites is stuck for a moment, and a short shot goes over him.
- **Shield (Q with the puck):** holds off pokes much better (2.3 lost per 100 s, was 6.8). A body check
  still beats it. Only worth it when somebody is close; earlier it only slows you down.
- **Burst (SHIFT) past a defender:** he reacts a human moment late. Goals 6.8% instead of 5.2% when you just
  skate on (2000 tries). Before, a burst gained nothing.
- **E:** answers 89% of the presses (55% before). It did nothing while a rival's pass was on its way.
- **A good shot:** corner picked, bar about three quarters full (0.7 s): 17%. Without a corner 11%, a short
  press 4%. From close a shorter wind-up is better.
- **Rebound:** SPACE after your own shot works 10-11% of the time and costs nothing. Not changed.

### 2. Goals per match
4.3 -> 4.8 (600 matches before, 1200 now). More goals through a screen, from rebounds and from tips. The
goalie holds fewer pucks (39% -> 30%), and moves a little quicker but reacts a little later.

### 3. HARD
It was luck: 600 matches of the round 6 game gave 24%, not 27%. Now 21% (600).

### 4. Dull stretches: rare, nothing changed
A quiet stretch (no shot, hit, steal or chance) lasts 3.2 s on average, 9 of 10 end within 6.6 s. The longest
one per match is 14 s on average, the worst in 200 matches 26 s. Over 15 s: 0.4 times per match, 2% of the
play. The puck is then mostly loose near one of the nets.

### Balance on the final code (round 6 in brackets)
| Sharks played by | EASY | MEDIUM | HARD | BY TEAM |
|---|---|---|---|---|
| Average stand-in | 89% (89) | 49% (51) | 21% (27) | 51% (49) |
| Beginner stand-in | 56% (51) | 12% (18) | 5% (9) | not measured |
| Good stand-in | 96% (95) | 71% (77) | 51% (57) | not measured |
| ARCADE: average stand-in | 88% (89) | 48% (51) | 22% (33) | 42% (56) |

200 matches each, but average MEDIUM 1200, average HARD, ARCADE MEDIUM 600, BY TEAM 400, beginner EASY 800.
The MEDIUM, HARD and BY TEAM rows were measured just before the EASY change, which does not touch them.
- `RIVAL_THINK` is 1.12 (was 1.22), ARCADE 1.4 (was 1.6): the better moves made the player stronger.
- That made EASY harder for beginners (48%, the same 800 matches), so on EASY the rivals now react 10%
  slower (`EASY_THINK`): 56%.

### What got worse, or is not sure
- **MEDIUM and HARD look a bit harder for beginners and good players** (4 to 6 points). Each number can
  be 6 or 7 points off, but they all point the same way. ARCADE HARD and BY TEAM fell by 11 and 14.
- **R again and again is too strong**, and was already: 71% wins on MEDIUM (300 matches, before and now),
  32% on HARD (300, before 40%). Not changed: Nara decides.
- **Q again and again** won 58% in one measurement (300) and 54% in another (400). Perhaps a small help.
- **Best trick shot:** 62% in one search on MEDIUM (200 tries; 56% in round 6). A steadier check of the
  same kind of shot (3000 tries) says nothing changed: 58%.
- Holding SPACE (24% wins) or Q (28% wins) all the time is a bad idea, as it should be.

### How it was tested
`gameplay-tests.html` 85 (7 new), `unbreakable-tests.html` 19. All 19 suites clean before each push that
changed the game. Three times a push was stopped by them. Twice for a real reason (below), once because the
test page needed more than 30 s to open on the busy computer; it now gets 150 s to open.
Changed tests:
- "a missed poke costs balance and has a cooldown": the miss now comes when the stick comes back, and the
  longer wait is checked too.
- "the styles really play differently": it failed 3 of 12 times on the old game too, by luck. Now 16 matches,
  long shots count from 14 m instead of 12 m, and hits are compared per match. Same limits.
- "HARD teams check more than EASY ones": 12 matches instead of 4, and it now asks for 1.3 times more (stricter).
- In the goal test, 96 of 150 went in (limit 95). The limit stayed, the goalie was changed: now 90.

## Mouse in the menus (24 Dec 2026, plan part 1): DONE
Nara: "I cannot just use my cursor". Now every screen works with the mouse alone, in 3D and in Classic 2D.

**How it works.** Every screen says "this part can be clicked" while it draws that part (`src/ui/mouse.js`),
so what you see and what you can click are always the same thing, at any window size.
- Moving the mouse selects, a click does what ENTER does. A click counts only when the button goes down AND
  up on the same thing.
- A mouse that lies still never takes the selection away from the keys.
- Settings: click the left or right half to change a value. Rivals: the wheel scrolls, one click selects, a
  second click or PLAY starts.
- "Quit?" and "Restart?" have YES and NO buttons. No single stray click can throw a match away.
- In a match: the cursor hides after 2 seconds. Moving the mouse shows it, with a small pause button.
  Clicking on the ice does nothing.
- Replay: play/pause, speed, exit and the rest are buttons, and dragging still turns the camera.
- The breaks and the TV intro have NEXT PERIOD and SKIP buttons.

**How it was tested.** 4 new tests in `unbreakable-tests` (now 23): every screen reached and left with the mouse
alone, at 3 window sizes, in 3D and 2D; stray clicks; a still mouse next to the keys; the mouse never changes a
match. Two more suites use a real browser mouse. All 21 suites passed before the push (`af2495e`).

## The new skater (24 Dec 2026, plan part 2, checkpoint): MADE, SWITCHED OFF, WAITING FOR APPROVAL
Nara: the players look like dolls (ball at the shoulder, tube arms, torn shirt edge). Only the player model was
changed. Lighting, ice, crowd and arena were not touched.

**What he is.** One closed body that bends over 25 bones, instead of loose tubes and balls. All shapes are made by
code, nothing downloaded. Loose shirt with a clean edge and folds, pads that show through, real pants, socks,
skates with laces and steel, gloves with fingers around the stick, helmet with air holes, visor and strap, taped
stick. A made-up face (several shapes, 6 skin tones, never a real person). Deeper hockey crouch.
All moves still work. Colours, names, numbers and the own logo still work.

**The switch:** `NEW_SKATER` in `v2/src/config.js`: `'off'` (now), `'one'` (first player of your team) or `'all'`
(every skater and the bench; goalies are still old). The old model code is still there.

**Files:** `clay.js` (makes smooth shapes from formulas), `skaterbody.js` (the body), `skaterskin.js` (paint, bones,
drawing), all in `v2/src/render3d/`. Three versions of the body: fine (64,000 triangles, only the ONE nearest
player, never on LOW), middle (17,000) and light (5,000, most of the time). The old player had 8,300.

**Speed, old -> new** (10 new skaters + the bench, old goalies; time for one picture on a computer WITHOUT a graphics
card, so only compare old with new):

| | TV | BEHIND | Close-up of a group (replay) |
|---|---|---|---|
| LOW | 164 -> 167 ms (+2%) | 182 -> 182 ms (same) | 179 -> 195 ms (+8%) |
| MEDIUM | 285 -> 281 ms (-1%) | 312 -> 305 ms (-2%) | 292 -> 322 ms (+9 to 10%) |
| HIGH | 504 -> 523 ms (+4%) | 507 -> 525 ms (+4%) | 482 -> 521 ms (+8%) |

Fewer draw calls everywhere (LOW 74 -> 57, MEDIUM 141 -> 92, HIGH 216 -> 151). LOW does not need a simpler body
of its own: it already uses the light one. The numbers move a few % from run to run.

**Still weak:**
- The first match of a session starts about 0.9 s later when he is switched on (his shapes are made then).
- Small bits of sock show between the laces; the folds on the lower back look a bit lumpy from very near.
- The light body (far away, and LOW) has almost no folds.
- Old goalies next to new skaters look odd. They are next, after approval.
- Never tried on a real graphics card.

**Tests:** 1 new test (switched off = old player; switched on = follows every move, hand on the stick, the match
stays exactly the same). `unbreakable-tests` has 24 now. All 21 suites passed before every push.

**Next, only after approval:** give him to everybody, make the goalies the same way, make the shapes while the title
screen is shown, then the three NHL rules (part 3).

## Everybody new: skaters, benches, goalies (24 Dec 2026, plan part 2): DONE
Azalea approved the look of the skater. Nara has not seen the pictures yet. `NEW_SKATER` is now `'all'`. The old model
code and the switch are still there. Lighting, ice, crowd, arena, Classic 2D and the match itself were not changed.

**The skater, made better.** Softer and thinner eyebrows, more natural eyes, clean and even air holes in the helmet, no
dot pattern on the shirt, a taped stick blade, a big back number (a third of the back) with the name above it, sleeve
numbers that fade away when they are too small to read, painted folds on the light body, a smoother lower back.
Players differ a little in height (3.5%) and width (5%). That is only the picture.

**The goalie.** One body that bends, big leg pads with rolls and seams, blocker, catching glove with a pocket and laces, a
mask with a cage (own simple design in team colours), a wide stick. He crouches like a real goalie. All his moves work,
and some are new to see: the glove and the blocker go to the puck, he pokes, passes, loses his balance, looks for
the puck, and a caught puck is really in his glove.

**Does he stop the puck where you see him?** 431 saves measured in many matches. In front of him (353): half of them
within 3 cm, 95% within 17 cm, the worst 25 cm. When the puck touches him from behind (78 saves) it stops about 27 cm
before his back. That is a rule of the match (a circle around him), so it was not touched. Of 60 goals, 1 went a few
cm through his arm. His pads never touch each other and never go more than 1 cm into the ice.

**Speed, old -> new, everybody new** (time for one picture on a computer WITHOUT a graphics card, so only compare old with new):

| | TV | BEHIND | Close-up of a group | Crowd in front of the net |
|---|---|---|---|---|
| LOW | 173 -> 182 ms (+5%) | 173 -> 168 ms (-3%) | 185 -> 188 ms (+2%) | 253 -> 260 ms (+2%) |
| MEDIUM | 308 -> 323 ms (+5%) | 318 -> 307 ms (-4%) | 302 -> 322 ms (+7%) | 453 -> 482 ms (+6%) |
| HIGH | 519 -> 547 ms (+5%) | 518 -> 525 ms (+1%) | 520 -> 558 ms (+7%) | 617 -> 669 ms (+9%) |

One run can be a few % off. The crowd (10 skaters and the goalie right in front of the camera) was 13 to 18% slower at
first, so in a crowd nobody gets the finest shape now. The computer has far fewer things to draw per picture:
LOW 74 -> 44, MEDIUM 141 -> 57, HIGH 217 -> 105.

**Start.** The shapes are made in small pieces while the title is shown (longest title picture about 0.02 s). The first
match starts as quickly as before (about 0.05 s). The page itself opens about half a
second later than with the old models (HIGH 1.2 -> 1.75 s, LOW 0.7 -> 1.2 s on this computer).

**Files (all in `v2/src/render3d/`):** new `goaliebody.js` (his shapes), `goaliemoves.js` (his moves), `skinpaint.js` (all colours).

**Not good yet:**
- Never tried on a real graphics card. Nobody has played with the new models yet.
- Close up on LOW: the edge of the mask opening is a bit rough and the collar is angular.
- From far away the goalie's cage is only painted, and skaters' eyes are simple dark spots.
- When you click PLAY within the first seconds, players look simpler for a moment, until the finer shapes are ready.
- After a goal against him the goalie's glove lies with the palm up.

**Tests:** 2 new ones, 1 changed. New: the goalie (pads, saves, caught puck), and a match that starts before the shapes are
ready. Changed: "the new skater is switched off" now says "everybody is new, the old models come back with the switch",
because the default changed. All 21 suites passed before every push. Once the tests stopped a push: a check about
automatic switching had left it to luck whether a defenceman was the last man back. It now puts everybody on a fixed
spot, and a second check for the last man was added.

**Next:** Azalea checks this and sends Nara a new zip. Then the three NHL rules (part 3).

## The referee: three real NHL rules (24 Dec 2026, plan part 3): DONE
Nara said: do all three. Each rule was built, tested and pushed on its own. All three are ON from the start, each with a
switch (Esc -> SETTINGS -> RULES, keys or mouse, remembered, also in the middle of a match). Same rules for both teams.

**What the referee does.** He blows, a message says what happened and what to do next time (the first time with a small
drawing, up to 9 seconds because there is more to read; later short, about 2 seconds), then a faceoff at the right red dot. SPACE, Enter or a click goes on at once.
1. **Goalie whistle.** A goalie holds the puck and a rival is within 1.6 m: play stops, faceoff next to his net. Nobody
   close: he passes on, as before. A loose rebound is never whistled.
2. **Offside.** Somebody is over the blue line before the puck: play goes on, but his team may not touch the puck until
   everybody was out again. Skating in with the puck is never offside; there is a metre of mercy; when the other
   team brings the puck in itself nothing is called. Computer players wait at the line. Your own skater gets a warning first.
3. **Penalties.** Tripping (a poke from right behind that misses), interference (a hit on a man without the puck),
   boarding (a hard hit in the back at the boards). "PENALTY COMING": play goes on until the team that made the foul
   touches the puck. Then 25 seconds of play in the penalty box and one skater less. Clock next to the score. A goal by
   the team with more players ends it, a goal by the short team does not. It goes on in the next period and in overtime.

**Choices made for Nara (easy to change, `RULES` in `rules.js`, `PENALTY` in `penalties.js`):**
- 25 seconds in the box. Real: 2 minutes of a 20 minute period. It is about the same share of a match.
- Never fewer than 3 skaters. A third foul is served afterwards, by a man who already sits there.
- Fouls by both teams at once: both sit, 4 against 4, faceoff in the middle.
- You are never blamed for a team-mate: he waits at the line, and your computer team-mates make no fouls.
- Not a foul: a hit up to 0.9 s after his pass, a hit within 3.5 m of a loose puck, bumping into somebody else than you aimed at.
- Your man goes to the box: you get the centre at the faceoff.

**Numbers** (stand-ins; average player, MEDIUM, seeds from 610000):

| | Wins | Goals | Stops per match |
|---|---|---|---|
| No rules (exactly the old game) | 51% (600) | 4.8 | 0 |
| Only goalie whistle | 51% (600) | 4.9 | 3.6 |
| Only offside | 48% (600) | 4.8 | 0.9 |
| Only penalties | 45% (600) | 5.0 | 2.9 |
| All three | 50% (1200) | 4.9 | 7.5: goalie 3.6, offside 0.8, penalties 3.0 |

One number can be 2% off with 600 matches. EASY average 87 -> 88%, EASY beginner 51 -> 57%, HARD average 21 -> 25%, BY TEAM 51 -> 44%,
ARCADE 88 / 47 / 23%.
- **Stops:** usually 7 a match (4 to 11 in 8 of 10 matches, 16 the most). Half of the time more than 32 seconds of play between two.
  About one a match comes within 10 seconds of the one before. All messages together take 14 seconds. A match takes 7.1 minutes.
- **Power play:** from the faceoff the team with more players scores within 25 seconds in 22% (you) or 32% (rival) of the cases.
  With five each it is 14% and 18%. Two men more: 27% and 38%. The short team scores in 4% to 8%. Computer against
  computer 25% for both teams.
- **Fouls:** 1.5 a match by the average stand-in, 1.5 by the rival. Of these 3 penalties about 0.7 end early with a goal.
- **R again and again** (six times a second): MEDIUM 71 -> 49%, HARD 32 -> 23%. **Q again and again:** MEDIUM 58 -> 51%.
  A robot that presses R at the perfect moment every time still wins 82% (88% without rules). No person can do that. If it
  should go down too: call every hit from behind a foul, not only at the boards (a real NHL rule too, "checking from
  behind"). Tried only on paper: robot 45%, but the average player drops to 42%. Not built.
- **Attacks did not get slower:** the man with the puck enters the zone at 8.0 to 8.4 m/s (8.6 before), as often as before.

**Not good yet:**
- Power plays help the rival a little more than the stand-in. BY TEAM went from 51% to 44% for the average player.
- Boarding is almost never called (less than once in 10 matches). It is there, but few hits are really from behind at the boards.
- In the TV camera you see the man skate to the box, but the box itself is at the bottom edge of the picture. You see him sit in the
  free camera replay, and always in Classic 2D.
- Everything was measured with stand-ins. Whether a whistle feels fair, only Nara and Firas can say.

**Small things on the models:** darker eyelids (they were too pale, most of all on LOW), the goalie's pads lie a little wider in the
butterfly. The glove after a goal: checked from close, the palm does face down; its back is white too, that looked like the inside.

**Bugs found on the way and fixed:** in a line change with a man in the box some players could be changed twice; a man who
came out of the box could step on top of somebody at the door and push him 30 cm into the boards (once in 600 matches; now he steps on beside him).

**Tests:** gameplay 85 -> 111, unbreakable 26 -> 29. One of the new ones plays whole matches with all rules OFF and
compares them with the game from before (f1064cd): exactly the same (also 60 more matches outside the page). Others play whole matches with random keys and all rules ON:
always the right number of players, nobody lost in the box, every match ends.
Old tests changed: (1) "everybody is a new model" and "no hiccup during play" compared the drawn players with the players on the ice; a man in the box is
drawn too, so they now count all ten. (2) The mouse test and the saved-settings test also visit the RULES page. Nothing was made easier.
The tests stopped a push twice: once because of (1), once because the wider goalie pads touched each other by 1 cm (his knees are now 2 cm further apart).

**Files:** `v2/src/sim/rules.js` (referee, goalie whistle, offside), `v2/src/sim/penalties.js` (fouls, box, power play), `v2/src/ui/rulecards.js` (messages, RULES page).

**Next:** nothing until Nara has played.

## The phone version (25 Dec 2026, plan part 4)
**Why:** Nara has no laptop for three days and wants to test the game on his phone.
**What it is:** the same game and the same match; only the controls, the menus and the size of the words are different.
All of it sits in `src/phone/` (four files), the end of `style.css`, and small "is this a phone?" branches elsewhere.

- **Controls:** a stick wherever the left thumb lands (every direction; turned for the BEHIND camera like the keys), five
  big buttons for the right thumb, three small ones at the top. A button says what it does right now. They feed the same
  keys as the keyboard, so a thumb and a key play exactly the same match (there is a test for that). One thing is new:
  while you hold SHOOT a thumb is never exactly level, so up / down only counts when you push clearly.
- **Nothing gets stuck:** a call, another app, turning the phone, a whistle or a menu lets go of everything, and never shoots.
- **Upright:** "TURN YOUR PHONE" and the match waits. For phones with the turn lock on: MY PHONE DOESN'T TURN.
- **Graphics:** starts on LOW. AUTO may go to MEDIUM when the title screen runs smoothly on a phone with enough memory.
- **A touch laptop** starts as a laptop. The first touch shows the buttons, a key or the mouse hides them again.
- **One file:** `tools/build-phone.js` puts everything into one page. It also works inside a locked frame (no saving, no
  other files, strict page rules); then it only forgets the settings.

**Checked (in an emulator, NOT on a real phone, and never in Safari):** whole matches with fingers only on five screen
sizes, random fingers, turning in the middle, another app, a lost 3D picture, every text on every screen for key names.
The laptop: all 21 suites, and 160 matches exactly the same as `b959dd6`.

**Not known yet:** the real speed and heat, how it feels in the hand, everything that is special about an iPhone.
**Small things left for the polish round:** Classic 2D: the right net is partly under SHIELD · a long match drains the battery (not measured).
