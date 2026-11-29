# Teal Ice

An arcade ice-hockey game made by Nara for Firas. Top-down, 3 vs 3 (two skaters and a
goalie per team). You are the **San Jose Fins** (teal). It's an original fan project and is
not affiliated with the NHL, any NHL team, or EA.

The whole game is the `game` folder: `index.html`, `style.css` and `game.js`. No internet,
no installs, no images or sound files. Everything is drawn and played with code.

---

## How to run it

1. Open the `game` folder.
2. Double-click `index.html`. It opens in your browser (Chrome, Edge or Firefox all work).
3. Press **SPACE** to start.

Sound starts after your first key press (browsers don't allow sound before that).
If the keys do nothing, click once on the game, then try again.
Press **F11** for full screen.

## Controls

| Key | What it does |
|---|---|
| **W A S D** or **arrow keys** | Skate (you glide on ice, so plan your turns) |
| **SPACE** (hold, then let go) | Charge a shot, then shoot. A power bar shows above you. Full power takes about 1 second |
| **E** | Pass to your teammate |
| **SHIFT** | Speed burst. The ring around you shows when it's ready again |
| **P** | Pause (**Q** while paused quits to the title screen) |
| **M** | Sound on/off |
| **C** (on the title screen) | Credits |

You control the Fins skater with the orange ring. When you don't have the puck, control
switches by itself to the Fins skater closest to the puck. When you pass, control goes to
whoever you passed to.

**Tips:** Shots are easiest to score from around the faceoff circles. Charge to full power
and aim at a corner, away from the goalie. Weak or far shots usually get saved. Bump into
the skater who has the puck to try to poke it loose.

## The game

- Title, then choose your rival, then the game, then the result, then back to the title.
- 3 periods of 2 minutes each. If it's tied after period 3, there's sudden-death overtime
  (next goal wins) and the clock shows **OT**.
- Rivals, from easiest to hardest:
  - **Desert Coyotes** (EASY)
  - **Frost Kings** (MEDIUM)
  - **Nowhere Knights** (HARD)

## Changing the main settings

Open `game/game.js` in a text editor (VS Code, or even Notepad). Change a number, save,
then refresh the browser (F5).

**At the very top, in `CONFIG`:**

| Setting | What it does | Now |
|---|---|---|
| `PERIOD_SECONDS` | Length of each period, in seconds | `120` (2 minutes) |
| `NUM_PERIODS` | How many periods | `3` |
| `OVERTIME` | `true` = sudden-death overtime if tied; `false` = the game can end in a tie | `true` |
| `SKATE_MAX_SPEED` | How fast skaters go | `270` |
| `GLIDE_FRICTION` | Lower = more slidey ice | `0.75` |
| `BURST_COOLDOWN` | Seconds before you can use SHIFT again | `2.5` |
| `SHOT_MAX_SPEED` | Speed of a fully charged shot | `1500` |
| `AIM_ASSIST_STRENGTH` | How much your shots bend toward a goal corner (0 = none, 1 = perfect) | `0.75` |
| `GOALIE_SPEED` | How fast goalies slide. Higher = harder to score, for both teams | `175` |
| `VOLUME` | Sound volume, 0 to 1 | `0.6` |

**Just below, in `TEAMS`:** each team's name, short name, colours, and skills (`speed`,
`shotPower`, `accuracy`, `aggression`, `goalie`). The first team is always the Fins.
Changing a name or colour there changes it everywhere in the game. Small changes go a long
way: skating `speed` is the strongest one, so change it by 0.01 to 0.03 at a time.

Every section of `game.js` starts with a comment explaining what it does, and there's a
list of all the sections at the top of the file.

---

## How to send it to Firas

### Option 1: send the folder (simplest)

1. Right-click the `game` folder and choose **Compress** (Mac) or
   **Send to > Compressed (zipped) folder** (Windows). You get `game.zip`.
2. Send `game.zip` to Firas. **Don't use Gmail:** Gmail usually blocks zip files that
   contain `.js` files. Use one of these instead:
   - a **Google Drive** link (upload the zip, then share the link),
   - **WhatsApp** (send it as a document),
   - a **USB stick**.
3. Firas unzips it ("Extract all" on Windows: don't open it from inside the zip), opens the
   `game` folder, and double-clicks `index.html`.

### Option 2: a free link with GitHub Pages (Firas just clicks a link)

Make a **new, separate** repository just for the game. **Do not** host it from the `nara-hq`
repository: GitHub Pages would make Nara's whole office repository public.

1. On GitHub, click **+** (top right), then **New repository**. Name it `teal-ice`, set it
   to **Public**, and click **Create repository**.
2. Click **uploading an existing file**, and drag in the 3 files from the `game` folder:
   `index.html`, `style.css`, `game.js`. Put them at the top level, not inside a folder.
   Click **Commit changes**.
3. Go to **Settings**, then **Pages** (left menu). Under **Build and deployment**, set
   **Source** to **Deploy from a branch**, **Branch** to `main`, and the folder to `/ (root)`.
   Click **Save**.
4. Wait a minute or two, then refresh the Pages settings page. Your link appears there:
   `https://<your-github-username>.github.io/teal-ice/`
5. Send Firas the link. He clicks it and plays.

Note: **this link is public**. Anyone who has it can play the game.
To update the game later, upload the changed file(s) to the `teal-ice` repository again.
The link updates after a minute.

---

Made by Nara for Firas. Original fan project, not affiliated with the NHL, any NHL team, or EA.
