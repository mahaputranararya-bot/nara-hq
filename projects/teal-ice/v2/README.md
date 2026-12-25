# NHL 27 — Firas Edition

A hockey game made by Nara for Firas. You are the **San Jose Sharks**, against any of the
other 31 NHL teams.

> **PRIVATE GIFT: please don't post this online.**
> This version uses real NHL team names and colours, so it is only for Firas and friends.
> Don't upload it to a public website, GitHub Pages, itch.io or social media.
> It is a private fan-made gift, not affiliated with the NHL, any NHL team, or EA.
> (The public version is "Teal Ice", in the `game` folder next to this one.)

Everything is made with code: no internet, no installs, no pictures or sound files needed.

---

## How to run it

1. Open the `v2` folder.
2. Double-click `index.html`. It opens in your browser (Chrome or Edge are best).
3. Press **SPACE** to start, choose a rival, and play.

Sound starts after your first key press (browsers don't allow sound before that).
If the keys do nothing, click once on the game. Press **F11** for full screen.

### 3D view and Classic 2D view
Matches are shown in **3D** from a TV-style camera in the stands on the side of the rink,
like a real NHL broadcast. Each match opens with a short **TV intro** (the camera swings from
the players lined up at centre ice up to the TV camera, with the matchup card; **SPACE**
skips it). The TV graphics show shots on goal (SOG) on the scorebug, the scorer, his goals in
the match and the assists on the GOAL banner, a small strip at each faceoff and a box score
(goals per period, total, SOG) at the end of each period. The result screen names the
**three stars** of the match. When a goal goes in, the net bulges. The camera glides after the puck on a smooth "spring", looks a little
ahead of the play, zooms in slightly on shots and on breakaways, and after a goal it cuts to
a close camera on the scorer's celebration. Then the **goal replay** plays in slow motion
from a low camera by the glass (**SPACE** skips it), and the game goes back to the faceoff. Press **V** at any time to switch to the **Classic 2D**
top-down view and back. The game itself is exactly the same in both; only the look
changes. The browser remembers your choice.

If a computer can't draw 3D (very old graphics, or 3D turned off in the browser), the
game starts in Classic 2D by itself.

In 3D the players are hockey players built from rounded shapes, in their team's colours:
a jersey with hem and sleeve stripes over shoulder pads, hockey pants, striped socks,
skates with a white holder and a steel blade, gloves, a helmet with a visor. Each player
has his **name and number on the back**, the **number on both shoulders** and a **team
crest on the chest** (from `roster.js`; the crest is the team's logo if you loaded one,
see "Custom Content" below). They skate in a real hockey stance with strides (faster =
longer strides), do **crossovers** in hard turns, glide, swing a free arm at full speed,
lean into turns, do hockey stops, **stickhandle** the puck (the blade stays on it), wind
up before a shot (a harder shot = a bigger wind-up), sweep the stick on passes, and after
a goal the scorer celebrates (arms up and jump, a fist pump, or a one-knee slide) while
his teammates skate over. Goalies crouch, shuffle across the crease and drop into the
butterfly on shots and saves. Five players of each team sit on the **benches** on the far
side; they watch the puck and jump up when their team scores.

The arena around the rink: a full crowd (mostly in Sharks teal) that stands up, throws its
arms up and jumps when the Sharks score (the rival's fans in one corner do the same when
their team scores), white boards with **made-up sponsor ads**, a yellow kick plate and a rounded teal rail,
see-through glass with a bright edge, team benches and penalty boxes, a glowing
LED ribbon around the stands, suites, a roof full of lamps, hanging banners and a
**jumbotron** over centre ice with the score, the clock and "FIRAS WOULD BE PROUD!" after
Sharks goals. The ice is brightest in the middle (where the lights aim) with crisp red and
blue lines and the Sharks badge (or your logo) at centre ice; the players, boards and nets
show faintly **mirrored in the ice** (MEDIUM and HIGH); and **skate marks build up** during
the game (hockey stops leave big snowy marks). The crowd is made of thousands of little
people of different sizes, some with caps; fans near the ice wave and stand up. Goals light the **red goal lamp**,
shake the camera and put a TV-style banner at the bottom of the screen. Hard shots leave a
puck trail, stops and shots throw up ice spray, and when the Sharks win the result screen
shows the arena with **confetti** falling. Every sponsor, banner and message is made up.

### Graphics levels (G) and the FPS counter (F)
Press **G** during a match to switch the 3D graphics: **AUTO → LOW → MEDIUM → HIGH**. The
browser remembers it. **F** shows how many pictures per second (FPS) the laptop draws.

| Level | What you get | For |
|---|---|---|
| **LOW** | Soft round shadows under the players, a smaller crowd of flat painted "card" people that sits still, no mirror image in the ice, smooth edges by a cheap filter (FXAA). About 70 draw calls, about 0.22M triangles | Old or slow laptops |
| **MEDIUM** | Real soft shadows, the full moving crowd (round people in the first rows, card people further back: they still wave and cheer), the mirror image of players, boards and nets in the ice, proper smooth edges (MSAA). About 136 draw calls, about 0.63M triangles | A normal school laptop (the target: 60 FPS) |
| **HIGH** | Everything, plus sharper shadows, a second blurred reflection of the arena in the ice, glow around the lights, a sharper picture on high-resolution screens, round people in every seat. About 210 draw calls, about 1.5M triangles | Gaming laptops |
| **AUTO** | Starts at the level that worked last time. The very first time it guesses from the graphics chip's name (a gaming chip HIGH, a laptop chip MEDIUM). It measures the FPS for a few seconds and steps down if the game is slower than 50 FPS (two levels if very slow). If even LOW is slow, it draws fewer pixels (80%, then 65%: a little softer picture) | The default |

If the game feels slow, press **F** to see the FPS, then **G** to try a lower level, or **V**
for the Classic 2D view. What each level turns on is in `CONFIG.GRAPHICS` in `src/config.js`.

### Menus and Custom Content (L)
With the 3D view on, the menus are shown over the live arena (the crowd, the lights and the
players at centre ice). On the team-select screen the team you highlight skates out against
the Sharks.

Press **L** on the title screen for **Custom Content**: load a logo picture (PNG, JPG, WEBP
or SVG) for any of the 32 teams. It then shows on the scoreboard, on the team cards, on the
front of that team's jerseys and (for the Sharks) at centre ice. The browser keeps it for
next time, even when you double-click `index.html` again; **Remove** goes back to the
badge with the team's code. If you run the game from a small web server, pictures in
`assets/logos/` named after the team's code (for example `assets/logos/SJS.png`) are used
too. The game never draws official logos itself: only load pictures you are allowed to use,
and keep this game private.

### Sound (O = sound settings)
Every sound is made by code: skates that scrape louder the faster everyone skates, stick hits
and slapshot cracks, the post "ding", board thuds and glass rattles, hockey-stop sprays, the
referee's whistle, a crowd that murmurs, builds up on shots and breakaways, **roars** on Sharks
goals, groans on big saves, boos rival goals and chants **"Let's go Sharks!"** with claps, an
**arena organ** with short jingles at faceoffs, the **goal horn** and an original **Sharks goal
song**, and relaxed music on the menus. Everything echoes a little, like in a big arena.

Press **O** on the title screen (or while paused) for the **sound settings**:
- sliders for **Master, Music, Game sounds and Crowd** (the browser remembers them);
- the **sound check**: every sound with its name, a **Play** button, and **Load file** to use
  your own sound file (mp3, wav, ogg) instead. The browser keeps your file for next time, even
  when you double-click `index.html`. **Remove** goes back to the sound made by code.
- If you run the game from a small web server (not double-clicked), you can also put files in
  `assets/sounds/`, named after the sound, e.g. `assets/sounds/goal_horn.mp3`.

Only use sounds you are allowed to use (your own recordings, or free sounds whose licence
allows it).

## Controls

| Key | What it does |
|---|---|
| **W A S D** or **arrow keys** | Skate (you glide on ice, so plan your turns) |
| **SPACE** (hold, then let go) | Charge a shot, then shoot. While you hold it, **up / down picks the corner** (no key = a safer spot; in the BEHIND PLAYER camera it is left / right). Full power takes about 1 second. A quick tap stays on the ice; the longer you hold, the **harder and higher** the shot. The circle in the net shows where it goes and how far it can miss |
| **E** | Pass. Hold a direction (or face it) and the best teammate that way gets the puck: the ring at his feet shows who (teal = open, orange and broken = a stick in the lane). You then control the receiver. If an opponent's stick is in the way, the pass is flipped over it (a **saucer pass**) |
| **Q** with the puck (hold) | **Shield** the puck: your body goes between it and the nearest opponent, also when he comes from the front. Hold it when somebody is close: earlier it only slows you down. A body check still beats it |
| **Q** while charging a shot | **Fake**: you keep the puck. The goalie (and a defender in front of you) may fall for it. Then he is down on the ice for a moment: a short, quick shot goes over him |
| **Q** without the puck | **Poke check**: knock the puck off his stick. Press when he is a stick length away. A bit early still counts (your stick stays out for a moment), but then he sees it coming. A miss makes you slow, and the next poke takes longer. Hammering Q does not help |
| **E** without the puck | **Switch** to the team-mate who is best placed to defend. If the game switched for you just before, the first press keeps that man; press again for the next one |
| **SPACE** without the puck (hold) | They have it: he stays between the puck and our net by himself and goes down on one knee to **block the shot**. Hold it early: nobody can react to a quick shot. A pass is coming to you: a **one-timer**, shot the moment it arrives (up / down picks the corner) |
| **SHIFT** | Speed burst. With the puck, defenders close to you react a moment late. The ring around you shows when it's ready again |
| **X** | **Change lines now**: your line and defence pair skate to the bench and the fresh ones jump on (see Lines below) |
| **R** | **Body check**: lunge at the closest opponent in front of you. Hit him hard and he goes down for about a second and loses the puck. Miss and you are off balance for a moment |
| **C** (during a match) | Camera: **TV**, **BEHIND PLAYER**, **OVERHEAD** (3D view; also in Esc -> Settings -> CAMERA; the browser remembers it) |
| **Esc** or **P** | Pause menu: Resume, Settings, Lines & strategy, Instant replay, Controls, Restart, Quit to menu (**Q** while paused also asks to quit) |
| **INSTANT REPLAY** (in the pause menu) | The last 7 seconds with a camera you move. **A/D** or arrows: orbit. **W/S**: camera up / down. **Q/E** or the mouse wheel: zoom. **Mouse drag**: orbit and tilt. **SPACE**: play / pause. **,** and **.**: one step back / forward. **R**: rewind (R again: forwards). **1 2 3 4**: speed 1x, 1/2, 1/4, 1/10. **C**: camera back to the start spot. **Esc**: back to the pause menu |
| **Mouse** (menus only) | Everything you can choose with keys can also be clicked: the title screen, the rivals (the wheel scrolls; click a team, then click it again or click PLAY), the pause menu, the settings (click the left half of a line for the value before, the right half for the next one), the instant replay (also the timeline), YES / NO, and SKIP. During a match the cursor hides after 2 seconds; move the mouse and a small **pause button** appears at the top right. The mouse never steers the match |
| **M** | Sound on/off |
| **V** | Switch 3D view / Classic 2D view |
| **N** | Minimap on/off (a small top-down rink in the corner of the 3D view; the browser remembers it) |
| **G** | 3D graphics level: AUTO, LOW, MEDIUM, HIGH (the browser remembers it) |
| **O** (title screen, or while paused) | Sound settings: volumes, sound check, your own sound files |
| Pause menu | **W/S** or arrows to choose, **ENTER/SPACE** to select, **A/D** or arrows to change a setting, **Esc** to go back |
| **F** | Show/hide the FPS counter (how smoothly your laptop runs the 3D view) |
| **C** (title screen) | Credits |
| **L** (title screen) | Custom Content: load a logo picture for any team |
| **SPACE** or **Enter** (during the TV intro or a goal replay) | Skip it (**Esc** now pauses instead) |
| Team select | Arrow keys or WASD to choose, SPACE or Enter to play, Esc to go back |

**Good to know:** closing the tab during a match asks first. Ctrl and the Windows / Cmd key never leave a
key stuck. If the laptop drops the 3D picture, the match pauses and goes on in Classic 2D; 3D comes back
by itself when it can.

### Pause menu and settings (Esc)
Press **Esc** (or **P**) during a match for the TV-style pause menu over the frozen game:
**Resume**, **Settings**, **Controls** (every key), **Restart** (a new match against the same
team; it asks first) and **Quit to menu** (asks first). Settings work right away and the
browser remembers them:

| Setting | Choices |
|---|---|
| **Game speed** | **BROADCAST** (the default): close to a real NHL game on TV. Top skating speed about 11 m/s (40 km/h), a small burst (about 13 m/s), the hardest slapshot about 48 m/s (173 km/h, near the real record). **ARCADE**: the original fast feel (14 m/s, a big burst to 23 m/s, rocket shots up to 78 m/s). The rivals react a bit slower here, because you have less time too |
| **Difficulty** | **BY TEAM** (the rival's own ratings, the EASY / MEDIUM / HARD on the team cards), or **EASY / MEDIUM / HARD** for every rival. Each rival keeps its own playing style and what it is good and bad at |
| **View** | 3D or Classic 2D (same as **V**) |
| **Camera** | TV / BEHIND PLAYER / OVERHEAD (same as **C**; 3D view only) |
| **3D graphics** | AUTO / LOW / MEDIUM / HIGH (same as **G**) |
| **Sound** | On / off (same as **M**); **Sound settings...** opens the sound screen (same as **O**) |
| **Key hints** | On / off: the small strip at the bottom that shows what SPACE, E, Q and R do right now (with and without the puck). A key you have never tried is orange until you press it once |
| **Minimap** | On / off (same as **N**) |
| **FPS counter** | On / off (same as **F**) |

Both game speeds were balanced with hundreds of computer-vs-computer matches, so EASY,
MEDIUM and HARD feel about the same in both (numbers in `projects/teal-ice/status.md`). The
speed numbers are in `PACES` in `src/config.js`.

### Cameras (C) and the instant replay
Three cameras for the 3D view; **C** changes it during play:
- **TV** (the default): the broadcast camera in the stands. It follows the puck, and turns and
  zooms out a little to keep your own skater in the picture too.
- **BEHIND PLAYER**: low behind your skater, looking at the net you attack. The keys turn with it:
  **W** skates toward that net, **A / D** go left / right on the screen. When the puck is behind
  you, the camera backs up and rises until you can see it. When the puck comes into your end it
  glides to a spot above the glass behind your own net, so you can defend: you see your net, the
  puck and everyone coming at you. It never turns around, so the keys always mean the same.
- **OVERHEAD**: straight above the ice, the whole width of the rink in view. The puck is drawn wider here, so you can follow it.

A small teal arrowhead floats over your skater, and an orange one over the puck when you don't
have it. If you or the puck are outside the picture, an arrow at the edge of the screen
points the way: "YOU", or "PUCK 14 m".

**Esc -> INSTANT REPLAY** plays the last 7 seconds again with a camera you fly around the puck
(keys in the table above). It never changes the match. In Classic 2D the time keys work and the
camera keys do nothing.

### Lifted shots, saucer passes, the crossbar and tips
The puck can fly. A quick tap of SPACE is a shot along the ice; the longer you charge, the
harder AND higher it goes, up to top shelf at full power. Goalies read the height: for a low
shot they drop into the butterfly (pads flat on the ice), for a high one they stay up with
the glove ready (and sometimes catch it). So go high when the goalie is down, and low when he
stays up. Just above the 1.22 m crossbar the puck rings off it ("ding!"); higher, it flies
over the net (it can land on top of the net and slide off the back, but never drops in from
above). Passes through a stick get flipped over it (saucer pass). A hard shot that passes
right by a teammate's stick in front of the net can be tipped toward the goal (his goal if it
goes in); a defender's stick can knock it off line. In 3D you see the puck fly with its
shadow on the ice; in Classic 2D a flying puck is drawn bigger and higher, with a small
shadow where it is over the ice. The numbers are in "Puck height" in `src/config.js`.

### Shooting, goalies and the small moves
- **Where to shoot from:** close and in the middle is best; from the side or far away the chance is
  small. No spot always scores. Against a MEDIUM goalie, all alone with a full charge and a corner
  picked: about 6 of 10 from 5 to 7 m, 3 of 10 from 9 m, 2 of 10 from 12 m.
- **A good shot in a match:** pick a corner and fill the power bar about three quarters. In the computer's
  tests that scored about 4 times as often as a short press and 1.6 times as often as the same shot
  without a corner.
- **What makes a shot worse** (the circle in the net grows, with the reason): an opponent on you,
  skating fast across, being off balance or tired, holding a full charge too long.
- **One-timer:** press **E**, and right after it hold **SPACE**. Your man goes to meet the pass by himself and
  shoots it as soon as it arrives; up / down picks the corner. It goes in about twice as often as a normal
  shot, because the goalie is still looking at the passer. The quicker you hold SPACE, the harder the shot.
  A moment late still counts. The key hints show it when a team-mate stands well for it.
- **How to beat the goalie:** make him move (skate or pass across, then shoot at once: a
  one-timer), get close and lift it (he gets low and wide when you are close, so the top is more
  open), put a team-mate in front of him (a **screen**: he reacts later), or fake (Q). A fake
  pays from 10-15 m out: closer, you skate into him before you can shoot again.
  Many saves leave a **rebound**, off the pads to the side it hit, and he needs a moment to get his
  balance back: shoot, then **hold SPACE again** and a rebound that comes to you goes straight back at
  him. He covers soft shots, and falls on a loose puck in his crease. When he plays a held puck out,
  you can cut that pass off, but not while you stand right on top of him. Carry the puck right up to him and he pokes it away about half the
  time (not when he fell for a fake, or when you shield it).
- **The duel:** a poke (Q) beats someone winding up a shot. A shield (hold Q) beats a poke. A body
  check (R) beats a shield. Skating away or a pass (E) beats a check. A burst
  (SHIFT) with the puck beats a defender who stands waiting for you.
- **Short messages** (on the bottom row, next to the key hints) tell you why you lost the puck, why a pass was cut off, or that your legs are
  tired. The first times they add a tip with the key. They go away as soon as they are over.
- The computer players use the same moves; HARD teams use them more.

### Body checks (R)
Press **R** near an opponent (in front of you, within about 3 m) to lunge into a body check.
If you hit him while lunging, hard enough, he goes down on the ice for about a second (he
can't skate, shoot or touch the puck) and loses the puck if he had it. You hear the hit, the
crowd goes "ooh" and the camera shakes a little. A miss (nobody there, or too soft) leaves
you off balance for about half a second: slow to turn and push, so you are out of position.
After a check you wait about 1.4 s before the next one. The computer checks too, mostly the
puck carrier, and HARD teams check much more than EASY ones. A knocked-down Shark is skipped
when the game picks who you control. The numbers are in "Body checks" in `src/config.js`.

### The referee: real NHL rules (Esc -> Settings -> RULES)
Every rule has its own switch. They are ON from the start, the browser remembers your choice, and you can
switch one at any time, also in the middle of a match. The rules are the same for both teams. When the referee
stops play, a message says why (the first time with a drawing, longer to read, and what to do next time) and after about 3 seconds
there is a faceoff at one of the red dots. **SPACE**, Enter or a click goes on at once.

- **Goalie whistle:** a goalie holds the puck and a rival is close to him: play stops, with a faceoff next to
  his net. When nobody is close he passes it on. A loose puck is never whistled: bang it in.
- **Offside:** the puck goes over the blue line first, then the skaters. Somebody was there too early? Play goes
  on, but he has to skate back out before his team touches the puck again; if not, there is a faceoff outside the
  zone. Your team-mates wait at the line by themselves and you are never blamed for them. For your own skater there
  is a warning first ("WAIT FOR THE PUCK").
- **Penalties:** three fouls. **Tripping:** a poke (Q) from right behind him that misses the puck and takes his
  legs. **Interference:** a body check (R) on a man who does not have the puck. A hit just after his pass and a fight
  for a loose puck are fair. **Boarding:** a hard hit in the back close to the boards. First you see "PENALTY COMING":
  play goes on until the team that made the foul touches the puck (when the others score first, the penalty is gone).
  Then the man sits in the penalty box for 25 seconds of play and his team has one skater less. The power play clock
  is next to the score. A goal by the team with more players ends it early; a goal by the short team does not. A team
  never has fewer than 3 skaters: a third penalty is served after the others. When your own man goes to the box you
  get another one. One man less? Stay close together in front of your net, and shoot the puck far away when you
  get it. One man more? Pass quickly until somebody is free.

### Energy and line changes (X)
Every player has **energy** (the small bar next to YOU on the scoreboard). Skating drains
it (more at full speed); bursts, checks and getting hit cost a chunk; sitting on the bench
fills it up again (empty to full in about 30 seconds). A tired player (under half) skates
slower and shoots weaker.

Each team has 6 forwards and 4 defence in `roster.js`, so it has **2 forward lines** (forwards
1-3 and 4-6) and **2 defence pairs** (defence 1-2 and 3-4). One line and one pair play; the
others sit on the bench (in 3D you see them there, and they really swap: the names and
numbers on the bench change).
- **Automatic** (on by default): when the players on the ice get tired and the bench is
  rested, the tired ones skate to their bench door and fresh ones jump on, but only when the
  puck is out of your own zone (or you have it). At a faceoff the change is instant.
- **X** (or CHANGE LINES NOW in the pause menu) changes the line AND the pair right away. It also works while everyone waits for a faceoff.
- The skater you control is never taken off while he has the puck; otherwise you are switched
  to a teammate who stays on. The computer changes its lines the same way.
- **Esc -> LINES & STRATEGY** shows who is on the ice and everyone's energy, turns
  AUTO LINE CHANGES on or off, and sets the STRATEGY: BALANCED, ATTACK or DEFEND.
  - **ATTACK**: two players hunt the puck in their end and poke boldly, two go for loose pucks, a
    second man comes to the net for rebounds, the defence come in deep and one joins the rush. More
    goals for you if you pass and use them, and more for the other team: beaten hunters don't race
    back, and everybody tires faster. Best when you are behind late.
  - **DEFEND**: one player chases, the others fall back in two lines and only two go deep on the
    attack. Far fewer goals at both ends. Good when you protect a lead.
  - The rival's coach does the same in the last 50 seconds of the third period.
- Real NHL teams dress 4 lines and 3 pairs; this roster has 2 + 2, which also fits the 5
  seats on each 3D bench exactly. The numbers are at the top of `src/sim/lines.js`.

### 5 vs 5
Each team has 5 skaters and a goalie: three forwards (left wing, centre, right wing) and two
defence (left and right). You control one Sharks skater at a time (the orange ring):

- When the Sharks have the puck, you control whoever carries it.
- Otherwise you control the Sharks skater nearest the puck. Control only switches when
  another skater is clearly closer, so it doesn't jump around.
- When control jumps by itself while you still hold a key, that key doesn't drag the new man out of
  position: he keeps his place between the puck and your net. Press any other direction and he is
  yours at once (after about a second he follows the old key too).
- Do you take a defenceman up the ice, or are you beaten? Then a teammate drops back to cover.
- After a pass, you control the receiver.

The computer plays your 4 teammates and the whole rival team like a real team: one player
chases the puck, the others keep their positions. Defence hold the blue line when
attacking and guard the front of the net when defending; forwards spread out, get open for
passes and go to the net. Without the puck, each player marks an opponent.

---

## The phone version

The same game, the same rules, played with your thumbs on a phone or tablet.

**How to get it:** a phone can't open a folder with many files, so the whole game is packed into
**one file** first. On the laptop, in the `v2` folder (it needs Node.js, nothing else):

```
node tools/build-phone.js ../NHL27-Firas-phone.html
```

That file (about 1.8 MB) is the whole game. It needs no internet. Build it again after you change
something in the game. It is still a **private gift**: send it to yourself or to Firas, don't put it online.

**How to hold it:** on its side. Held upright it says "TURN YOUR PHONE" and the match waits. If your
phone never turns (the turn lock is on), tap **MY PHONE DOESN'T TURN** on that screen.

| Button | You have the puck | You don't have the puck |
|---|---|---|
| **Left thumb** (anywhere on the left) | Skate, every direction | Skate |
| **SHOOT / BLOCK** (the big one) | Hold = harder, let go = shoot. The left thumb aims: up or down | Hold: down on one knee to block a shot |
| **PASS / SWITCH** | Pass to where you skate | Take the player closest to the puck |
| **SHIELD / POKE** | Hold: guard the puck | Poke the puck off his stick |
| **FAKE** (the same button while you hold SHOOT) | Slide your thumb up from SHOOT to FAKE: a fake shot | |
| **CHECK** | (does nothing) | Body check |
| **BURST** | Sprint | Sprint |
| **LINES, CAM, pause** (small, at the top right) | New legs, another camera, the pause menu | The same |

- The word on a button is what it does right now. A dark button does nothing at this moment.
- **Settings:** pause -> SETTINGS. There you also find GRAPHICS and the **FPS counter**.
- **Instant replay:** drag to look around, two fingers to zoom, buttons for the rest.
- It starts with the LOW graphics so the phone stays cool. AUTO goes one level up by itself if the phone is quick enough.
- Another app, a call or a locked screen pauses the match. Come back and tap RESUME.
- **It stays on "Building the arena"?** Then the app only shows a preview of the file (mail, chat and file apps
  often do). It has to be opened in a real browser: Safari or Chrome.
- **No sound on an iPhone?** Look at the silent switch on its side, and tap once.

**On a laptop nothing changes.** A laptop with a touch screen shows the thumb buttons after the first
touch, and hides them again as soon as you use a key or the mouse.

## Change the players: `roster.js`

`roster.js` has every team's players: name, jersey number and position. They are
placeholders now ("Forward 1"...). To put in real names:

1. Open `roster.js` in a text editor (Notepad, or VS Code).
2. Find the team by its 3-letter code, for example `"SJS"` for the Sharks.
3. Change a name between the quotes, or a number:
   ```
   { "name": "Forward 1", "number": 9,  "position": "F" },
   ```
   becomes
   ```
   { "name": "Firas", "number": 71, "position": "F" },
   ```
4. Save, then reload the game in the browser (**F5**).

Rules:
- Keep all the quotes, commas, colons and brackets. Each player line ends with a comma,
  except the last one in a team.
- Positions are `"F"` (forward), `"D"` (defence) and `"G"` (goalie). Each team has about
  6 forwards, 4 defence and 2 goalies.
- Numbers go from 0 to 99, all different inside one team.
- Who plays: the **first 3 forwards** (left wing, centre, right wing, in that order), the
  **first 2 defence** (left, right) and the **first goalie**. Change the order of the lines
  to change who starts. Forwards 4-6 are **line 2** and defence 3-4 are **pair 2** (they
  come on in line changes). A team with too few forwards or defence gets placeholder players
  for the missing spots.

If you make a mistake, the game still works. A broken team gets placeholder players, and
the bottom of the team-select screen says what to check. If **every** team shows
placeholders, the file has a typo the browser can't read: look for a missing quote or
comma near your last change.

## Change the teams: `data/teams.js`

`data/teams.js` has all 32 teams: name, short code, three colours and three game ratings.
The game checks this file and `roster.js` when it starts. Did a mistake slip in? Then an orange line at the
bottom of the team screen says where.

- **Colours** are hex codes like `'#00A3AD'`. They were typed in from memory, so they are
  approximate. Fix any you like.
- **Ratings** (`speed`, `shooting`, `goalie`, from 1 to 99) are made-up game ratings for
  difficulty, not real stats. 60 is easy, 75 is medium, 90 is hard. The average decides
  the EASY / MEDIUM / HARD label. How much each rating matters is in `RATINGS` in
  `src/config.js`.
- **The ratings also decide how a rival plays** (HOW THEY PLAY on the team screen). All three
  about equal: PASSERS. Shooting is the best one: SHOOTERS. Goalie is the best one: WALL.
  Speed is the best one: RUSHERS, or HITTERS when shooting is also the worst one. It says
  nothing about the real teams. The numbers behind each style are in `src/sim/styles.js`.
  Every rival also has one to three small habits of its own ("Also: quick passes"), decided by its
  short code and the same in every match, so two teams with the same ratings still play differently.
- The Sharks (`SJS`) are always your team.

## The new player models

All skaters, the benches and the goalies are much more human now: one body that bends, instead of loose tubes and
balls. The old players are still in the game. To compare, open `src/config.js`, find `NEW_SKATER` and change `'all'` to

- `'off'`: the old players and goalies are back;
- `'one'`: only the first player of your team is new.

Save the file and open the game again. Nothing in the match changes, only the picture.

## Change how the game feels: `src/config.js`

All gameplay tuning numbers are at the top of `src/config.js`, each with a comment: period length,
skating speed, shot power, goalie speed and more. Distances are in **metres** (the rink is
a real NHL rink, 61 × 26 m), times in seconds.

The easiest ones to try:
- `PERIOD_SECONDS`: length of a period (120 = 2 minutes).
- `GOALIE_SPEED`: higher = goalies save more = fewer goals.
- `SKATE_MAX_SPEED`: how fast everyone skates.
- Important: the speed numbers (skating, burst, shots, passes, `GOALIE_SPEED`...) have one
  set per **game speed** in `PACES`, further down in the same file. Those replace the
  numbers at the top when a match starts, so change them in `PACES` (`broadcast` or `arcade`).

The 3D camera's numbers (height, angle, how fast it follows, the breakaway zoom) are at
the top of `src/render3d/camera.js`. The lights are at the top of
`src/render3d/lighting.js`, and the ice's colour, shine and skate marks at the top of
`src/render3d/ice.js`.

---

## How the code is organised (for Nara)

Every file starts with a comment that says what it does. The order the files load in is
explained in `index.html`.

| Folder / file | What's inside |
|---|---|
| `roster.js`, `data/teams.js` | The data you edit (players, teams) |
| `src/config.js` | All tuning numbers and colours, and the shared `NHL` object |
| `src/events.js` | The "announce / listen" system: the game announces things like `goal` or `shot`, and sounds and effects listen |
| `src/sim/` | The game logic: rink, skaters, puck, goalies, computer players, match rules. It never draws and never plays sounds. `tactics.js` is each team's "coach" (who chases the puck, who marks whom, where each position stands, who is the best pass); `ai.js` is each computer player; `shooting.js` is aiming and how sure a shot is; `styles.js` is how each rival likes to play; `moves.js` is the poke check, shield, fake, block, one-timer and switching by hand; `rules.js` is the referee (whistles, goalie whistle, offside); `penalties.js` is the fouls, the penalty box and the power play |
| `src/render2d/` | The Classic top-down drawing, the menus, the scoreboard and the minimap. `aim.js` draws the shot and pass targets and the WHY messages (both views) |
| `src/render3d/` | The 3D view (uses `lib/three.min.js`). `scene.js` the renderer and "camera film", `quality.js` the graphics levels (G) and FPS counter (F), `lighting.js` the arena lights, shadows and reflections, `ice.js` the ice and skate marks, `rink.js` the boards, ads and glass, `arena.js` the stands, LED ribbon and roof, `crowd.js` the fans, `jumbotron.js`, `nets.js`, `models.js` builds the players from shapes, `animate.js` moves their arms, legs and sticks, `clay.js` (makes smooth shapes) + `skaterbody.js` + `goaliebody.js` (the shapes of the new players) + `goaliemoves.js` (how the goalie moves) + `skinpaint.js` (their colours) + `skaterskin.js` (draws them) the new player models (`models.js` and `animate.js` still make the old ones), `players.js` puts them on the ice (and on the benches), `mirror.js` their mirror image in the ice, `benches.js` the team benches and penalty boxes, `effects.js` spray, puck trail, goal lamps and confetti, `camera.js` the TV camera, the intro, celebration and replay cameras, `menus.js` the menus over the live arena, `playcams.js` the BEHIND PLAYER and OVERHEAD cameras, `pointers.js` the arrows that show where you and the puck are, `broadcast.js` the TV graphics (matchup card, faceoff strip, period box score), `post.js` glow and smooth edges, `frame.js` draws each frame |
| `src/smooth.js` | Takes the jumps out of the picture: the drawn puck slides onto a blade, bodies turn quickly instead of snapping round (the match itself never uses it) |
| `src/views.js` | Picks 3D or Classic 2D, and the V key |
| `lib/` | Three.js r159, the free 3D library, and `three-examples.js` (extra Three.js tools for glow, smooth edges and the ice reflection, converted to a plain script). MIT licence in `lib/THREE-LICENSE.txt`. Saved inside the folder, so no internet is needed |
| `src/audio/` | The sounds, all made with code. `synth.js` the mixer (volumes, arena echo, limiter) and the list of every named sound, `sfx.js` game sounds, `crowd.js` the crowd you hear, `music.js` organ, goal horn, goal song and menu music, `custom.js` your own sound files |
| `src/ui/soundmenu.js` | The sound settings screen (O) |
| `src/ui/logos.js` | Team logos and the Custom Content screen (L) |
| `src/replay.js` | The goal replay: records the last 7 seconds and plays them back in slow motion (the match waits) |
| `src/replaycam.js` | The best angle for the goal replay, and the free-camera INSTANT REPLAY |
| `src/intro.js` | The TV intro before the opening faceoff (3D only; the match waits) |
| `src/stats.js` | Match stats for the TV graphics: shots on goal, goals per period, scorers, assists and the three stars (it only listens, never changes the game) |
| `src/ui/screens.js` | What the keys do on each screen |
| `src/ui/mouse.js` | The mouse: every screen tells it what can be clicked while it draws; buttons; the pause button |
| `src/phone/phone.js` | The phone version: is this a phone, the size of its screen, turned or upright, and the button names in the texts |
| `src/phone/pad.js` | The thumbs: the stick and the buttons in a match, and what happens when a finger gets lost |
| `src/phone/hud.js` | Score, clock, power play and messages, big enough for a phone |
| `src/phone/pages.js` | The menus to tap: title, teams, pause, settings, replay, referee, breaks, result |
| `tools/build-phone.js` | Packs the whole game into one file for a phone |
| `src/ui/pausemenu.js` | The pause menu (Esc) and the game settings (game speed, difficulty...) |
| `src/ui/rulecards.js` | The referee's messages and the RULES page |
| `tests/gameplay-tests.html` | Double-click it to run the game-logic tests (PASS / FAIL list) |
| `tests/unbreakable-tests.html` | Double-click it to try to break the whole game: keys at bad moments, losing the window, blocked storage, a lost 3D picture, strange window sizes, many matches, every menu with only the mouse, the phone version with fingers. Takes a few minutes and doesn't touch your saved settings |
| `src/main.js` | The main loop: the game logic always runs exactly 60 steps per second, so a slow laptop never changes what happens in the game |

Tip: open the browser console (**F12**) and type `NHL` to look inside the game.
