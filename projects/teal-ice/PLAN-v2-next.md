# Teal Ice v2: what comes next (Nara's decisions, 24 Dec 2026)

Order: finish round 7 -> 1 mouse -> 2 player models -> 3 the three rules. Then stop, so Nara can play.
After each part: test, push, new zip for Nara.

## 1. Mouse control in the menus
Nara: "I cannot just use my cursor, and that's something to fix."
- Everything that can be chosen with keys can also be clicked: title screen, choosing a rival
  (click, wheel to scroll, second click or a PLAY button to start), pause menu, settings (click left
  and right to change a value), lines & strategy, controls, instant replay, every "are you sure?"
  question, and going on after a period, a goal replay, the intro and the final score.
- The item under the cursor lights up, and the cursor becomes a hand on things you can click.
- During play the cursor hides after a moment. Moving the mouse shows it and a small pause button.
- The keyboard keeps working exactly as before. Works in 3D and Classic 2D, and at every window size.
- The mouse is for the menus only. It does not steer the match.

## 2. Player models first (not the lighting)
Nara: "just fix on the model itself first rather than trying to fix on the lighting."
Why they look like dolls: each player is built from separate tubes and balls. You see the ball at the
shoulder, the tube arms, and a torn-looking edge where the shirt meets the pants.
- **One body.** One continuous skin over bones (Three.js SkinnedMesh, already in `v2/lib`), so
  shoulders, elbows, hips and knees bend without gaps or balls.
- **Clothes.** A loose shirt that hangs over the pants with a clean edge, folds at the elbows, armpits and
  waist, a light fabric weave, pads that show through, real shapes for pants and socks.
- **Gear.** Gloves with fingers closed around the stick, a helmet with vents, visor and strap, skates
  with boot, holder and blade, a stick with tape.
- **Heads.** Generic faces with nose, jaw, ears, eyes and brows, a few variations and skin tones.
  Never a real person.
- **Body.** Athlete proportions and a real hockey crouch, both hands on the stick.
- **Goalies** get the same treatment.
- Stays the same: lighting, arena, ice, crowd, team colours, numbers, names, own-logo slot.
- Must stay fast: no more than 10% slower per level. LOW may use a simpler body.
- Own shapes made by code, no downloaded models.
- Checkpoint: one finished skater first (front, side, back, close-up, TV and BEHIND camera, before and
  after), then all the others.

## 3. Three real NHL rules
Nara: "just try to implement all of those real three rules." All three are ON from the start. Each gets its own
switch in SETTINGS, so a new player can turn one off.

**Penalties and power plays**
- Real rule: a minor penalty is 2 minutes in a 20-minute period. The team plays with one skater fewer, and it
  ends early if the other team scores.
- Our periods are 2 minutes, so the time must be shorter. Start with about 25 seconds and tune it.
- Only fouls that come from something a player really did, never by chance: a body check on somebody
  without the puck (interference), a hard check from behind into the boards (boarding), a poke that misses the puck and
  takes the legs from behind (tripping).
- The computer teams commit fouls too, and are judged by the same rules.
- The player sits in the penalty box, the clock shows the power play time, and a message says what the foul was.
- Never fewer than three skaters. The next faceoff is in the end of the team that made the foul.
- The computer needs a plan for 5 against 4 and for 4 against 5.

**Goalie whistle**
- Real rule: when the goalie covers the puck, play stops and there is a faceoff in his end.
- He covers it when a rival is close. With nobody near, he passes it on as he does now.

**Offside**
- Real rule: attackers may not be in the attacking zone before the puck. Play stops, and the faceoff is
  outside that zone, near the blue line.
- If the puck comes out and goes back in, players who are still inside may skate out first (delayed offside).
- Team-mates run by the computer must wait at the blue line by themselves: the player must not be punished for them.
- A clear picture and message the first times, so a new player understands why play stopped.

After the rules: measure the balance again (average player about even on MEDIUM), the number of stops per match
(it must not feel like whistle after whistle), and goals per match (about 5).

## Not now
Lighting, crowd and ice looks, icing, pulled goalie, shootout, season mode, 2 players, gamepad, online.

## Part 4: a phone version (Nara, 25 Dec 2026)
Nara has no laptop for 3 days and asked for a phone version so he can test the game.
- Same game, same code in `v2/`: touch controls and a phone layout are added. The laptop version stays as it is.
- One single HTML file (a phone can't open a folder of files).
- First a version he can really play, quickly. Polish after he has tried it.
- v2 stays private: nothing goes online without his clear yes.
