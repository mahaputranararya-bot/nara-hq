# PLAN: Teal Ice v2 gameplay round (approved by Nara, 3 Dec 2026)

Nara: "Graphics already look great by now. Focus on gameplay now." Graphics work pauses
(round 3 is left as a pushed WIP that works; only fix it if something breaks).

## Nara's decisions
- **Game speed:** a setting. **Broadcast** (close to real NHL speed) is the default, and
  **Arcade** (today's speed) stays as an option. Right now: top speed 14 m/s (real about
  11), burst 22.8 m/s, hardest shot 77.7 m/s (real record about 48). Re-tune the
  difficulty levels after the change.
- **Body check key:** R.
- **Line changes:** automatic when tired, plus a manual key to change now.
- **Order:** steps 1 → 5 below.

## Steps (each one ends playable, tested and pushed)
1. **Esc pause + game speed.**
   - Esc pauses (P still works).
   - New TV-style pause menu: Resume, Settings (game speed, difficulty, camera, graphics,
     sound, minimap), Lines & strategy (after step 4), Instant replay (free camera after
     step 5), Controls help, Restart, Quit to menu.
   - Settings apply right away and are remembered.
2. **Lifted shots.**
   - Puck height in the sim. Longer charge = higher and harder.
   - Top-shelf goals; goalies react to high and low shots; crossbar and post "ding".
   - Saucer passes; deflections.
3. **Body checks (R).**
   - Knocks the puck carrier down about 1 s and they lose the puck.
   - Costs stamina; a miss leaves you out of position.
   - The AI checks too (more on Hard).
   - Hit sound, crowd "ooh", small camera shake.
4. **Stamina + line changes.**
   - Energy bars: skating and bursts drain them, the bench refills them.
   - Tired = slower and weaker shots.
   - Auto line changes, plus a manual key. Bench players in 3D really swap on and off.
   - The AI changes lines too.
5. **Camera modes + free-camera replays.**
   - Play cameras: TV, Behind-player, Overhead.
   - Replay camera you control: orbit, zoom, slow motion, pause and step, rewind.
   - The auto goal replay picks the best angle.

## Rules (same as before)
- Double-click (file://) must work. No modules and no internet at runtime.
- v1 `game/` untouched. Nothing deleted. v2 stays private.
- Deterministic seeded matches. Zero console errors.
- 2D Classic view keeps working.
- New sim features must have tests. Balance re-checked after each step.
