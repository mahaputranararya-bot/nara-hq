# PLAN v2: "NHL 27 — Firas Edition"

Written by Azalea (with the Games CEO's code in mind) on 29 Nov 2026. **Planning only: no code is written until Nara approves.**
Your spec: `projects/teal-ice/v2-request.md` (I'll save it there after approval).

## Context
v1 ("Teal Ice") is a working top-down 2D hockey game with 3v3, AI, Web Audio sounds and the Firas touches. You now want a private gift version with:
- a TV-broadcast 2.5D camera that can grow into full 3D
- amazing visuals and audio
- real NHL names, 5v5, and an editable roster

The game must stay playable after every phase.

**Your answers so far:**
- Firas opens it by **double-clicking** `index.html` (no server).
- v2 goes in a **new folder** (`projects/teal-ice/v2/`). v1 stays untouched and shareable.
- **Real 5v5** (5 skaters + 1 goalie per team).
- **All 32 NHL teams.**

**Honest notes before you approve:**
- **There is no logo slot in v1** (your request says "keep the logo slot from v1"). v2 will add one; see Phase 6.
- **Real NHL names, "NHL 27" and the Sharks name are OK only because this stays private.** Don't post v2 online or upload it to a public place. Keep sharing the v1 Teal Ice version for anything public. All names live in one data file, so a public version could be renamed later.
- **Double-click limits.** Chrome won't let a double-clicked game read files from its own folder into 3D or audio: PNG logos, MP3 sounds, `.json`. So:
  - The roster becomes **`roster.js`**. It looks almost the same as JSON; it only starts with `ROSTER = `.
  - Your own logos and sounds are loaded once through an in-game **"Custom Content" menu** (a file picker). The browser then remembers them. This works with double-click.
  - If someone runs it from a local server, the `assets/` folder is also read automatically.

## 1. What v1 has, and what we reuse
`game/game.js` (2,761 lines) is cleanly split into 19 sections. Most importantly, **the game logic never draws**: physics, AI and rules (sections 9–15) only change numbers in the `game` object, and drawing (section 18) only reads them. That makes swapping the renderer realistic.

| v1 part | v2 plan |
|---|---|
| Physics: skating, walls, rounded corners, posts, nets (sections 9–11) | **Keep**. Convert to real metres (NHL rink 61 × 26 m) |
| Puck, shooting, passing, stealing, goals (sections 11, 13) | **Keep**, small changes for 5 skaters |
| Goalies (section 12) | **Keep** the logic; new 3D look |
| AI (section 14) | **Partly rewrite**: 5v5 needs positions (2 defence, 3 forwards) and team shape |
| Match, clock, periods, OT, faceoffs (section 15) | **Keep** |
| Sounds (section 6) | **Rebuild** as a full audio system; v1's horn/whistle become the starting point |
| 2D drawing (section 18) | **Keep as "Classic view"** and a debug minimap. It is our safety net while the 3D view is built |
| Menus drawn on canvas | **Replace** with HTML/CSS menus and a broadcast-style scoreboard bug (sharper and easier to style) |
| Particles, shake (section 17) | **Keep the logic**; draw them in 3D |

The only real coupling to remove: the logic calls sounds directly (e.g. `playGoalHorn()` inside `goalScored()`). In v2, the logic will **announce events** ("goal", "shot", "post", "save", "boardHit", "whistle"…). Audio, crowd, camera, jumbotron and replay all listen to those events. This is a small, safe change.

## 2. Tech approach

**Recommended: Three.js (real 3D) with a fixed broadcast camera.**
- Three.js is the standard free 3D library for browsers. We save a copy of it **inside the folder** (`lib/three.min.js`), so no internet is needed.
- Because of double-click, we use **Three.js version r159**: the last version that ships as a plain script file and not a "module". Newer versions only work through a server.
- The extras we need, glow (bloom) and the ice reflection (Reflector), only ship as modules. We copy those few files and convert them to plain scripts (allowed by Three.js's MIT licence; credit kept in the files).
- The camera sits high on the side, like TV. Because the world is real 3D, **full 3D later is mostly "move the camera and add height"**, not a rewrite.
- All art is made in code: canvas-drawn textures (rink lines, ads, jersey numbers, jumbotron) and low-poly models built from shapes. No art files are needed, but logos can be added.

**Not picked: fake 3D on the 2D canvas (isometric sprites).**
- Easier to start, and it works anywhere.
- But shine, reflections, lighting, a moving camera and replay angles would all be faked by hand.
- It can't grow into 3D, so we'd throw it away later.

## 3. Folder structure (`projects/teal-ice/v2/`)
```
index.html        loads everything in order (plain <script> tags, no modules)
style.css         menus, scoreboard bug, sliders (teal/black/white/orange)
roster.js         ← YOU EDIT: players' names + numbers for all 32 teams (placeholders for now)
data/teams.js     32 NHL team names, short codes (SJS, LAK…) and colours, as text only
lib/              three.min.js (r159) + converted extras (bloom, reflector)
src/
  config.js       all tuning numbers (period length, speeds, graphics presets)
  events.js       the tiny "announce / listen" system
  input.js        keyboard (from v1)
  sim/            game logic from v1, split up: rink, skaters, puck, goalies, ai, match
  render2d/       v1 drawing = "Classic view" + debug minimap
  render3d/       scene, camera, rink, arena, crowd, players, effects, jumbotron, quality
  audio/          mixer, synth, sfx, crowd, organ, music, custom sounds
  ui/             menus, scoreboard bug, settings, Custom Content
  replay.js       records the last seconds, plays back in slow motion
  main.js         starts everything, main loop
assets/           optional: logos/SJS.png, sounds/goal_horn.mp3… (read only when using a server)
README.md         how to play, edit the roster, add logos/sounds, change settings
```
All files share one global object, `NHL`, instead of modules. Every file gets a header comment saying what it does.

## 4. Phases (each one ends with a playable game, a test and its own commit)

**Phase 0: Move house (Easy–Medium).**
- Copy v1 into `v2/`, split it into the files above, and add the event system.
- Switch distances to metres.
- Add the 32 teams, `roster.js` and the new title text.
- Still drawn with the 2D view.

*Test:* plays exactly like v1, but with real team names and "NHL 27 — FIRAS EDITION" on the title.

**Phase 1: 3D rink + broadcast camera (Medium).**
- A Three.js scene with ice, lines (drawn from v1's `drawRinkLines` onto a texture), boards, nets and a puck.
- Players are simple coloured capsules for now.
- The camera follows the puck smoothly from the TV angle.
- Key `V` switches between 3D and Classic 2D.

*Test:* a full 3v3 game in 3D; arrow keys still move "up/down" on screen as you'd expect.

**Phase 2: Real 5v5 (Medium–Hard).**
- 5 skaters per side.
- AI with positions: defence stays back, forwards attack, one player presses the puck, and the others keep shape and get open.
- Control switching across 5 players.
- Faceoff line-ups.
- Rebalance the easy/medium/hard difficulty levels.
- Minimap toggle (`N`) for debugging.

*Test:* computer-vs-computer games, then human play-testing, with no bunching in one corner.

**Phase 3: Player models + animations (Medium–Hard).**
- Low-poly skaters made from shapes: helmet, jersey in team colours, **name + number on the back** from `roster.js`, pants, skates, stick.
- Animations made in code:
  - skating stride (faster = longer strides)
  - gliding
  - hockey stop lean
  - shot wind-up and follow-through
  - pass
  - goalie butterfly save
  - goal celebration (arms up, team hug)

*Test:* screenshots from several angles, and watch a full game.

**Phase 4: Audio system (Medium–Hard).** Your "really care" item.
- **Mixer**: Master / Music / SFX / Crowd volumes, plus arena reverb (echo generated in code) and a limiter so loud moments never crackle.
- **SFX**:
  - skate scrape (pitch follows speed)
  - hockey-stop spray
  - stick on puck (stronger for slapshots)
  - post "ping!"
  - board thud
  - glass rattle
  - net swish
- **Reactive crowd**:
  - an always-on murmur
  - builds on shots and breakaways
  - big roar on Sharks goals, groan on misses and saves
  - "Let's go Sharks" clap rhythm
  - quieter boos when the rival scores
- **Arena organ** between whistles: original jingles from an organ sound made in code.
- **Goal horn + a short original Sharks goal song.**
- **Menu music** and button sounds.
- **Your own sounds**: every sound has a name (e.g. `goal_horn`). Load a file for it in Custom Content, or put it in `assets/sounds/` (server only), and it replaces the generated one.

*Test:* a sound checklist page in the settings, with a "play" button per sound.

*Honest limit:* a crowd made by maths sounds good, not like a real recording. The custom-sound slot is there so you can drop in real crowd and horn recordings that you are allowed to use.

**Phase 5: Arena, crowd, effects (Hard).**
- Glossy ice (shine, and a real reflection on High graphics).
- **Skate scratch marks that build up** all game: the game logic already knows every skater's path, so we draw it onto an ice texture.
- Boards with made-up sponsor ads, see-through glass, net mesh.
- Stands with an **animated crowd**: thousands of simple "people" drawn cheaply in one batch, who stand and jump on goals.
- Arena lights and a **jumbotron** showing score, clock and "FIRAS WOULD BE PROUD!".
- **Effects**:
  - 3D ice spray
  - puck trail on hard shots
  - red goal lamp + glow
  - screen shake
  - confetti on win

*Test:* screenshots, and FPS on Low vs High.

**Phase 6: Replays, menus, polish (Medium–Hard).**
- **Goal replay**: the game records the last ~6 seconds (positions only, tiny), then plays them back in slow motion from a lower angle. SPACE skips.
- **Camera**: slight zoom on breakaways.
- **Menus**:
  - teal broadcast-style menus and the scoreboard bug
  - team select for all 32 teams
  - settings (volumes, graphics quality)
  - **Custom Content** (load logos per team, load sounds)
  - credits "Made by Nara for Firas"
  - win screen "Sharks win! GG Firas 🏆"
- **Logos** show on the scoreboard, at center ice and on jerseys. Without a logo, a coloured badge with the team's short code is shown. I never draw official logos.

*Test:* full flow, title → team select → game → replay → result → title.

**Phase 7: Laptop performance pass (Medium).** Measure, tune, and finalise the graphics presets. Nara tests on his real school laptop.

**Rough size:** v2 will probably be 6,000–9,000 lines over ~30 files. This is a multi-session project, and each phase is a good place to stop and play.

## 5. Performance plan (target 60 FPS on a school laptop)
- **Graphics presets: Low / Medium / High**, plus **Auto**: measure FPS for the first few seconds and step down if it's slow.
  - **Low**: no reflection, no glow, blob shadows instead of real shadows, a small static crowd, lower resolution.
  - **High**: everything on.
- **Cheap tricks**:
  - one batch for the whole crowd (InstancedMesh)
  - static arena parts merged into a few meshes
  - textures drawn once, not every frame (except the jumbotron, a few times per second)
  - the scratch-mark texture updated in small pieces
- **FPS counter** on `F`.
- **The game logic runs at a fixed 60 steps per second**, separate from drawing. A slow frame never changes the physics, and the replay can rerun it exactly.

## 6. Risks
1. **Old laptops and WebGL**: some school laptops have weak graphics chips. Auto quality + Classic 2D view as the fallback.
2. **5v5 AI** is the hardest gameplay part (team shape, not everyone chasing the puck). That's why it gets its own phase, tested in 2D first.
3. **The double-click rule** keeps us on Three.js r159 (fine for this game, but newer Three.js features need converting by hand). If you later switch to a server, we can upgrade.
4. **Generated audio has a quality ceiling**: hence custom sound slots.
5. **Scope creep**: the wishlist is big. Phases are ordered so that each one alone already improves the game.
6. **Readability**: 3D code is harder for a student. Every file starts with a plain-English header, and the tuning numbers stay in `config.js`.
7. **Private use**: real NHL names are fine for a private gift, not for posting publicly (see Context).

## 7. Ideas for the full-3D version later
- **Puck height**: lifted shots, saucer passes, top-shelf goals, deflections. The biggest gameplay jump.
- **Free/rotating camera**, behind-the-player view, and replays from any angle (the world is already 3D).
- **Real animated 3D models** (glTF files with skeletons) replacing the code-built ones.
- **Line changes and stamina**, penalties/power plays, icing and offside as options.
- **Gamepad support** and 2-player mode on one keyboard.
- **Season / playoff mode** with standings, saved in the browser.

## After you approve
1. Save this plan as `projects/teal-ice/PLAN-v2.md` and your request as `projects/teal-ice/v2-request.md`.
2. Update `status.md` and `board.md`.
3. Hand Phase 0 to the Games CEO, and report back after each phase.

**How each phase is checked:** headless-browser tests (zero console errors, a full computer-vs-computer game, screenshots), then **you play it** on your laptop before the next phase starts.
