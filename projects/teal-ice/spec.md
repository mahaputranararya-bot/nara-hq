# Project: "Teal Ice" — A Hockey Game Prototype (Made exclusively for Firas)

## What I want you to build
A playable **arcade-style ice hockey game prototype** that runs in a web browser (laptop/desktop). It's a gift for my friend Firas, who's a huge San Jose Sharks fan. It should feel like a mini "NHL-style" game, but it's an **original fan project**, not an official NHL or EA product.

## Important rules (read first)
- **No official logos, trademarks or real player likenesses.** Don't use the NHL logo, the Sharks logo, EA branding or the name "NHL 27" inside the game. Draw all art yourself with code (canvas shapes).
- Use a **teal / black / white / orange** color theme as a nod to Firas's favorite team.
- Team names should be original. Home team: **"San Jose Fins"** (teal). Opponent: pick from a few original rival teams (e.g. "Desert Coyotes", "Golden Knights of Nowhere", "Frost Kings").
- Keep the code simple and well commented so a student can read and change it.

## Tech
- One folder with `index.html`, `style.css`, `game.js` (vanilla JavaScript + HTML5 Canvas, no frameworks, no build step).
- Open `index.html` in a browser and it just works, offline.

## Personal touches for Firas
- **Title screen:** big text "TEAL ICE" with the subtitle **"Made exclusively for Firas 🦈"**, plus "Press SPACE to start".
- A small shark-fin graphic (drawn with simple shapes, original) gliding across the title screen.
- When the home team scores: a "GOAL!" banner, a short horn sound (generated with the Web Audio API, no audio files), and a message like **"Firas would be proud!"**
- Win screen: **"Fins win! GG Firas 🏆"**. Loss screen: "Rematch? Even sharks lose sometimes."
- Credits screen: "Made by Nara for Firas".

## Gameplay (prototype scope — keep it small)
- Top-down view of a rink with boards, center line, blue lines, faceoff circles and two goals.
- **3v3** (2 skaters + 1 goalie per team) to keep it simple.
- Player controls the skater closest to the puck (auto-switch), highlighted with a ring.
- Controls:
  - `WASD` or arrow keys: skate
  - `SPACE`: shoot (hold to charge a stronger shot, show a power bar)
  - `E`: pass to teammate
  - `SHIFT`: speed burst (with a short cooldown)
- Skating should feel slidey (momentum + friction), like ice.
- Puck bounces off the boards realistically.
- Simple AI: opponents chase the puck, pass sometimes and shoot when close; goalies slide side to side to track the puck.
- 3 periods of 2 minutes each (configurable at the top of `game.js`), scoreboard and clock at the top.
- Faceoff at center after each goal.

## Menus
- Title → Team select (pick opponent) → Game → Win/Lose screen → back to Title.
- `P` to pause.

## Build order (do these one at a time and tell me when each works)
1. Rink drawing + one skater I can move with slidey physics.
2. Puck, picking it up, shooting, board bounces, goals and score.
3. Teammates, opponents, goalies and basic AI.
4. Clock, periods, faceoffs, menus.
5. Firas touches: title screen, sounds, messages, credits.
6. Polish: screen shake on goals, simple particle effects for ice spray.

## When you finish
- Tell me how to run it and how to send it to Firas (e.g. zip the folder, or host it free on GitHub Pages so he can just open a link).
- List 3 ideas for the next version (e.g. 2-player same keyboard, online play, season mode).
