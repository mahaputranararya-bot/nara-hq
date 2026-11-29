# NHL 27 — Firas Edition: Version 2 Upgrade (PLANNING ONLY)

## Context
You already built version 1 of this game in this folder: a working top-down 2D hockey game in HTML/JS/Canvas. It plays well. Now I want a big upgrade. This is a **private, personal-use gift** for my friend Firas (San Jose Sharks fan). It will not be shared or hosted online.

**Do not write code yet.** First read the existing code, then write a plan to `PLAN-v2.md` and wait for my approval. Ask me questions if anything is unclear.

## Goals for v2 (in priority order)
1. **2.5D look.** Move from top-down to an angled, TV-broadcast-style camera (like watching a real NHL game on TV). Firas eventually wants full 3D, so pick an approach that can grow into 3D later.
2. **Visuals that look amazing.** This is the top priority after the camera.
3. **Audio that sounds amazing.** I really care about this one.
4. **Keep it playable the whole time.** The game should still work after every phase.

## Things I want your recommendation on in the plan
- **Rendering approach:** e.g. Three.js with a fixed angled camera (real 3D rendering that looks 2.5D, easy path to full 3D) vs. a fake-3D Canvas approach (isometric sprites). Compare them, then recommend one. It must still run offline by just opening a file or a simple local server (tell me which, and how).
- Whether to keep the existing game logic (physics, AI, rules) and only replace the rendering, or rewrite parts.

## Visual wishlist
- Rink with glossy ice, reflections/shine, skate scratch marks that build up over the game, boards with ads (made-up sponsor names), glass, nets with mesh.
- Players as simple 3D/low-poly models with team-colored jerseys, numbers on the back, helmets and sticks. Skating animation, shooting animation, celebrations after goals.
- Arena atmosphere: crowd in the stands (can be simple/animated sprites), arena lights, jumbotron showing the score.
- Camera: follows the puck smoothly, zooms slightly on breakaways, goal replay (a short slow-motion replay after each goal would be amazing).
- Effects: ice spray when stopping, puck trail on hard shots, goal light + red goal lamp flash, screen shake, confetti on win.
- Sharks theme: teal/black/white/orange menus and UI. Clean broadcast-style scoreboard bug (team names, score, period, clock).
- Logos: keep the logo slot from v1 — if `assets/home-logo.png` / `assets/away-logo.png` exist, use them on scoreboard, center ice and jerseys; otherwise a simple colored badge with the team name. Don't draw official logos yourself.

## Audio wishlist
- Crowd ambience that reacts: gets louder on shots and breakaways, a big roar on goals, groans on misses.
- Skate sounds (scraping, stopping), stick on puck, puck hitting post (ping!), boards, glass, net.
- Goal horn + short goal song moment for the Sharks.
- Arena organ jingles between whistles (original, generated).
- Menu music and button sounds.
- Plan for both: sounds generated with the Web Audio API (works with no files), **and** an `assets/sounds/` folder where I can drop my own sound files to replace any of them. Include volume sliders (music / SFX / crowd).

## Real stuff
- Use real NHL team names and color schemes as text.
- Add a `roster.json` file with player names and numbers for each team, which I can edit myself. Fill it with placeholder names for now; I'll put the real names in.
- No real player faces or likenesses.

## Personal touches (keep from v1, upgrade them)
- Title screen: "NHL 27 — FIRAS EDITION", "Made exclusively for Firas 🦈".
- Jumbotron messages like "FIRAS WOULD BE PROUD!" after Sharks goals.
- Win: "Sharks win! GG Firas 🏆". Credits: "Made by Nara for Firas".

## What the plan should contain
1. Short summary of the current code and what can be reused.
2. Recommended tech approach + why (and the alternative you didn't pick).
3. New folder/file structure.
4. Phases, each one small and testable, e.g.:
   - Phase 1: new camera + 3D rink, old gameplay still working
   - Phase 2: player models + animations
   - Phase 3: audio system
   - Phase 4: arena, crowd, effects
   - Phase 5: replays, menus, polish
   For each phase: what changes, how I can test it, and rough difficulty.
5. Performance plan: it must run smoothly on a normal school laptop (target 60 FPS, a "low graphics" option).
6. Risks and things that might be hard.
7. Ideas for the later full-3D version.
