# Teal Ice: status

**CEO:** Games CEO · **Started:** 29 Nov 2026 · **Last updated:** 29 Nov 2026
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
| 0 | Move house: split into files, event system, metres, 32 teams, roster.js, new title | In progress |
| 1 | 3D rink + broadcast camera (capsule players), V toggles 2D/3D | Not started |
| 2 | Real 5v5 + positional AI | Not started |
| 3 | Player models + animations | Not started |
| 4 | Audio system (mixer, reactive crowd, organ, goal song, custom sounds) | Not started |
| 5 | Arena, crowd, effects | Not started |
| 6 | Replays, menus, logos, polish | Not started |
| 7 | Laptop performance pass | Not started |

Rule: after each phase, Nara plays it on his laptop before the next phase starts.
