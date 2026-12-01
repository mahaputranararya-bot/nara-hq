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
Matches are shown in **3D** from a TV-style camera high on the side of the rink, which
slides along to follow the puck. Press **V** at any time to switch to the **Classic 2D**
top-down view and back. The game itself is exactly the same in both; only the look
changes. The browser remembers your choice.

If a computer can't draw 3D (very old graphics, or 3D turned off in the browser), the
game starts in Classic 2D by itself.

## Controls

| Key | What it does |
|---|---|
| **W A S D** or **arrow keys** | Skate (you glide on ice, so plan your turns) |
| **SPACE** (hold, then let go) | Charge a shot, then shoot. Full power takes about 1 second |
| **E** | Pass to your teammate |
| **SHIFT** | Speed burst. The ring around you shows when it's ready again |
| **P** | Pause (**Q** while paused quits to the title screen) |
| **M** | Sound on/off |
| **V** | Switch 3D view / Classic 2D view |
| **C** (title screen) | Credits |
| Team select | Arrow keys or WASD to choose, SPACE or Enter to play, Esc to go back |

Right now it is still 3 vs 3 (two skaters and a goalie per team). Real 5 vs 5 comes later.

---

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
- The **first** forward, the first defenceman and the first goalie are the ones who play.

If you make a mistake, the game still works. A broken team gets placeholder players, and
the bottom of the team-select screen says what to check. If **every** team shows
placeholders, the file has a typo the browser can't read: look for a missing quote or
comma near your last change.

## Change the teams: `data/teams.js`

`data/teams.js` has all 32 teams: name, short code, three colours and three game ratings.

- **Colours** are hex codes like `'#00A3AD'`. They were typed in from memory, so they are
  approximate. Fix any you like.
- **Ratings** (`speed`, `shooting`, `goalie`, from 1 to 99) are made-up game ratings for
  difficulty, not real stats. 60 is easy, 75 is medium, 90 is hard. The average decides
  the EASY / MEDIUM / HARD label.
- The Sharks (`SJS`) are always your team.

## Change how the game feels: `src/config.js`

All gameplay tuning numbers are at the top of `src/config.js`, each with a comment: period length,
skating speed, shot power, goalie speed and more. Distances are in **metres** (the rink is
a real NHL rink, 61 × 26 m), times in seconds.

The easiest ones to try:
- `PERIOD_SECONDS`: length of a period (120 = 2 minutes).
- `GOALIE_SPEED`: higher = goalies save more = fewer goals.
- `SKATE_MAX_SPEED`: how fast everyone skates.

The 3D camera's numbers (height, angle, how fast it follows) are at the top of
`src/render3d/camera.js`.

---

## How the code is organised (for Nara)

Every file starts with a comment that says what it does. The order the files load in is
explained in `index.html`.

| Folder / file | What's inside |
|---|---|
| `roster.js`, `data/teams.js` | The data you edit (players, teams) |
| `src/config.js` | All tuning numbers and colours, and the shared `NHL` object |
| `src/events.js` | The "announce / listen" system: the game announces things like `goal` or `shot`, and sounds and effects listen |
| `src/sim/` | The game logic: rink, skaters, puck, goalies, computer players, match rules. It never draws and never plays sounds |
| `src/render2d/` | The Classic top-down drawing, the menus and the scoreboard |
| `src/render3d/` | The 3D view: rink, nets, players, camera (uses `lib/three.min.js`) |
| `src/views.js` | Picks 3D or Classic 2D, and the V key |
| `lib/` | Three.js r159, the free 3D library (MIT licence in `lib/THREE-LICENSE.txt`). It is saved inside the folder, so no internet is needed |
| `src/audio/` | The sounds (made with code) |
| `src/ui/screens.js` | What the keys do on each screen |
| `src/main.js` | The main loop: the game logic always runs exactly 60 steps per second, so a slow laptop never changes what happens in the game |

Tip: open the browser console (**F12**) and type `NHL` to look inside the game.
