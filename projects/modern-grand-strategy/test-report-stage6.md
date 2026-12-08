# Daulat — Stage 6 test report (research, navy/air, resources/trade, tutorial)

Tester: game-tester · 7–8 Dec 2026 · build from `game/` as of Stage 6 step 4 · Chromium headless (no launch options),
1366x768 and 1024x640, deviceScaleFactor 1, served with `npx vite preview --port 4173`.

**Result: checks PASS; gameplay PASS with 2 major balance bugs (B1 nickel shortage vs price, B10 USA cannot win an
overseas war against Cuba) and 14 minor.** 0 console errors in every run, 0 NaN/undefined/Infinity on screen, 0 panel
overlaps or off-screen panels at 1366x768 and 1024x640, save/load keeps everything (research, fleets, wings, export bans).

## 1. Automatic checks

| Check | Result |
|---|---|
| `npx tsc --noEmit` | OK, no errors |
| `npm test` | 17 files, **212 / 212 pass** (74 s) |
| `npm run build` | OK (main chunk 857 kB, no warnings) |
| smoke-stage2 / 3 / 4 / 5 / 6 / 6-navy / 6-trade / tutorial | **all 16 runs (8 scripts x 2 sizes) exit 0, 0 console errors, 0 NaN/undefined, 0 problems** |

Console warnings: only the usual headless "GPU stall due to ReadPixels" (software WebGL). Smoke screenshots went to the
scratchpad so the project's 53–79 shots were not overwritten.

## 2. Tutorial as a new player

Walked all 35 steps twice at 1366x768 and once at 1024x640 with my own script (not the smoke script), doing things the
way a new player might: pressing Space and 5 on the welcome card, picking speed 5 instead of 3, zooming with the wheel,
clicking Bali where it was on screen, pressing Esc on a reading step, clicking Malaysia in the Diplomacy list instead of
on the map. **Result: the tour can be finished, never got stuck, 0 console errors, the ring always matched the
step, `daulat.tutorial` = done at the end.** Reaching the 1 February report at speed 5 took about 1.2 s.

What a first-time player would notice (all minor, listed as bugs T1–T5 below):
- The province panel opened in step 7 stays open for the rest of the tour (steps 8–35). With a side panel open too, the
  map-mode bar is squeezed into 2 rows (1366) or a 6-row block in the middle of the map (1024): `screenshots/82-*`.
- Step 28 "click another country, for example Malaysia or Australia": after the earlier zoom and "Sea & air" steps the
  map shows Sulawesi; Malaysia is behind the Diplomacy panel and Australia is off screen (`screenshots/80-*`). Clicking
  the country's name in the Diplomacy list also works, but the card does not say so.
- Step 31 "Pick a technology" scrolls the Research panel down to the list, so the RP-per-month box the text talks about is
  out of view (`screenshots/81-*`).
- Esc on a reading step closes the province panel (still open from step 7) first, not the panel the step is about.
- Step 2–4: after "Play", the "Pause" step lets time run at the chosen speed while the player reads it (about 2 weeks went
  by at speed 5 in my run). Harmless, but the step says "Nothing happens while the game is paused".
- Step 3 "speed" is passed silently if the player already pressed 3–5 earlier (fine, just noted).


## 3. Long play (`scratchpad` script `play.cjs`: real clicks and keys, speed 5, events answered with the first option,
auto-pause off; every year it opens all 11 panels, checks overlaps / NaN, the Sea & air mode and a province)

| Game | What I did | Result |
|---|---|---|
| **Indonesia, 10 years** (1366x768) | +research and university budget, research picked each year, **nickel export ban**, coal export tax 10 %, commissioned a fleet and an air wing, trade deal Malaysia, improve relations Australia/China; save → main menu → Continue in year 5 | GDP $1.40T → $2.50T; growth 5.0 → 7.4 %; debt 40 → 39 %; inflation 2–4.5 %; approval 50 → 59, won 2 elections; techs 12 → 20 (RP 13 → 21); nickel exports 0 for all 10 years (ban kept after load); nickel price 1.77 → 1.12; navy 2 → 3.2 points, 3 wings; 28 popups in 10 years. Save/load: identical numbers and identical saved state size. |
| **USA, 3 years** (1366x768) | Declared war on Cuba (no justification), walked 10 divisions to Florida, landing on Havana, 4 air wings on air superiority | See B10: landing beaten back in ~20 days, Cuba grows 5 → 12 divisions in Havana, war never ends (2+ years), approval 50 → 37 → 49. Save/load identical. |
| **Taiwan, 3 years** (1024x640) | research, trade/navy/air screens, defence pact with USA, trade deal Japan | Quiet: growth 5–6 %, no Chinese pressure, 1 popup in 3 years (lost the Jan 2028 election at approval 52–54). Save/load identical. |

**Performance (headless software WebGL, so a real laptop will be faster):** 10 game years at speed 5 took 310 s of real
time including the yearly panel checks (about 14 game days per second, 30–90 ms per game day). JS heap **flat at 45 MB
for all 10 years** (no growth). Frame time median 17 ms over South-East Asia, 67–83 ms when the view showed China/Korea
with many unit chips (software rendering cost of chips, not a leak: it dropped back to 17 ms when the view moved).
Other checks: zoom far out / far in (x1 to x40), drag, Home, resize 1366 → 1024x640 → 800x600 → 1280x720 → 1366 with
panels open: nothing off screen except B9; typing in the Diplomacy search does not trigger panel keys.

**Balance notes (not bugs, for the Games CEO / Nara):**
- Research pace: Indonesia gets one tier-1 tech in ~5 months and a tier-2 in ~10 months at 13–15 RP; raising the science
  line by 10 slider steps only moved RP 13 → 15. Feels slow for a student unless the budget lever is stronger.
- The USA researches 1 tech in its first 15 months (tier-4 1,300 RP at 112 RP/month); AI USA/China finish the whole
  tree, incl. fusion power, by 2034.
- Indonesia's growth climbs to 7–7.5 % by 2034 with no special effort (real 2025: ~5 %).
- Approval is very flat in peace (Indonesia 50–59 for 10 years, Taiwan 49–54).
- Air strikes never happen in AI games (0 in 3 seeds); wings only defend.
- The deficit creeps 2.3 → 4.0 % of GDP in 10 years while debt stays at 39–40 %.


## 4. AI-only reports (10 years, seeds 1–3; trade with Indonesia's nickel ban, seed 4)

| Report | Result |
|---|---|
| `diplo-report` 1–3 | New AI wars per 10 years: 1 / 1 / 0 (Venezuela→Guyana 2030, Morocco→Western Sahara 2031). Russia–Ukraine ends 2027 in all seeds (Russia wins seeds 1–2, Ukraine seed 3). Odd pacts: **Taiwan + India defence pact (seed 1, 2029)**, Ethiopia + India, Cuba + Russia (all seeds). Taiwan's diplomacy growth effect −0.84 / −0.81 in seeds 2–3 (Chinese pressure), Philippines −0.81 (seed 3). |
| `navy-report` 1–3 | 3–5 naval battles in 10 years, 0 landings blocked, **0 air strikes in every seed** (wings only defend / fight for superiority). China's navy 53 → 69–71, Russia 13 → 20–21, US flat 162–168. Ukraine 2–10 provinces held by others after 10 years. No NaN. |
| `research-report` 1–3 | Same as status.md: USA/China 62/62 techs by 2034 (whole tree; incl. fusion power and 6th-gen jets), Indonesia 12 → 27, Nigeria 2 → 12. Tech growth effect median +0.11, max +0.62. No NaN. |
| `trade-report` 1–3 | Price indices end 1.01–1.15 (minerals 1.11–1.15 and chips 1.08–1.11 creep up slowly with no shocks); world shortages < 0.2 %. Venezuela shows state resource revenue **$0.0 bn** while exporting 0.7 mb/d of oil. |
| `trade-report 4 10 IDN:minerals` | See bug B2: the world nickel/minerals **shortage grows every quarter from 1 % to 11 % over 10 years while the price falls from 1.77 to 1.12**; every importer ends 12–16 % short. Indonesia's growth effect from resources ends −0.22 (net resource exports 90 → 23 $bn vs the no-ban run), not the "small long-term gain" of design decision 77. |
| `sim-report` 1–3 | 1 outlier per seed, always Kiribati (debt 9 % → 143–151 % of GDP, deficit ~20 % of GDP from the start data). Growth −3.7…8.0, no NaN. |
| `politics-report` 1 | Nothing absurd; Indonesia approval 58, stability 43 → 50. |


## 5. Bugs

### Major
**B1. Nickel ban: world shortage keeps growing while the price falls (balance / model).**
Steps: `npx tsx scripts/trade-report.ts 4 10 IDN:minerals` (Indonesia bans nickel & critical minerals on day 0).
What happens: world minerals price index 1.49 (3 months) → 1.77 (9 months) → 1.55 (2 years) → 1.26 (5 years) → 1.12
(10 years), while the world minerals **shortage** goes 1.2 % (1 year) → 3 % (3 years) → 5 % (5 years) → **11 % (10 years)**,
rising every quarter. At the end China, Japan, Germany, India, Egypt, Taiwan, Ukraine, the USA... are each 8–16 % short.
In the same seed without the ban: price 1.15, shortage 0.16 %.
Should: a growing shortage should push the price up (or capacity elsewhere should grow and close the gap); price and
shortage should not move in opposite directions for 10 years. Also check the shortage growth effect this causes.

**B10. The USA cannot win an overseas war against Cuba (balance, war + navy).**
Steps: new game as the USA, speed 5, auto-pause off; click Cuba → "Declare war..." → confirm; select 10 divisions
from DC/Virginia → right-click Florida (they arrive around day 110); select them → right-click Havana (also tried with 4
air wings on "Air superiority" over Cuba). What happens: the crossing takes ~70 days, the landing fights ~20 days
(organisation 46 → 12), then all divisions are back in Florida. Meanwhile Cuba goes from 5 to 12 divisions, all in
Havana. Then nothing for 2+ years: Cuba never offers peace even with its economy at −11.8 % a year, the war never ends,
US approval recovers from 37 back to 49 as if there were no war. `screenshots/86-usa-cuba-stalemate.png`.
Should: the world's strongest navy + air force with sea supremacy should be able to land, or the war should end in a
peace deal (Cuba asks for peace / white peace) instead of a frozen war.

### Minor
- **B2. Trade: the export-rule select jumps back to the old rule.** Trade panel → Coal → choose "Export tax 10%": the
  select shows "Open" again with "Ordered" next to it until the next day. Looks like the choice did not take.
  `screenshots/83-trade-select-shows-old-rule.png`. Should show the chosen rule (as Laws do with "pending").
- **B3. No reminder when research is idle.** When a tech finishes and the queue is empty, only a toast appears. In my
  10-year Indonesia game (picking once a year, as a busy player might) research sat idle about 40 % of the time; the
  player's Indonesia ended with 20 techs vs 27 for AI-run Indonesia. Should: a dot / badge on the Research rail button
  (like the "?" dot) while nothing is being researched.
- **B4. Research panel opens on a finished branch.** Playing the USA, the panel opens on Economy; after "Advanced
  materials" (the last Economy tech) is done, the tab has no Research buttons, so the panel looks like there is nothing
  to do. Should open on (or point to) a branch with available techs.
- **B5. One-off events make the top-bar deficit jump for a month.** Indonesia: deficit 2.3 % → **9.6 %** on 1 Oct 2025
  (after "A big bank is in trouble", first option), 9.3 % Feb 2029, 8.0 % Jul 2030, back to ~3 % the next month. The red
  number looks like a crisis. Should: show one-off costs separately or smooth the yearly figure.
- **B6. Venezuela earns $0.0 bn state resource revenue** while exporting ~0.7 mb/d of oil (trade-report seeds 1 and 4).
- **B7. Map clutter / labels covered.** At country zoom, foreign unit, fleet and air chips overlap each other and country
  labels (Korea, Thailand–Cambodia, Taiwan's two stacked wing chips, the "7" chip covering the "I" of INDONESIA, Aceh's
  name). `screenshots/84-map-chip-clutter.png`. Should: hide or merge other countries' chips at this zoom, keep labels clear.
- **B8. Diplomacy panel: "GROWTH EFFECT…" label is cut off** with an ellipsis (1366 and 1024). `screenshots/80-*`.
- **B9. 800x600 window: the "Menu" button is cut off** at the right of the top bar (below the target sizes, so low
  priority). `screenshots/85-800x600-menu-cut-off.png`.
- **B11. Odd AI defence pacts:** Taiwan + India (diplo-report seed 1, 2029), Ethiopia + India, Cuba + Russia (all seeds).
  Taiwan + India especially would never happen. Should: pacts need shared rivals / closeness, and China's reaction.
- **T1. Tutorial: province panel stays open from step 7 to the end**, squeezing the map-mode bar (2 rows at 1366, 6-row
  block at 1024). `screenshots/82-tutorial-panels-squeeze-modes-1024x640.png`. Close it when step 9 opens Budget, or ask.
- **T2. Tutorial step 28: Malaysia hidden, Australia off screen.** `screenshots/80-tutorial-malaysia-hidden.png`. Fly the
  map to show Malaysia + Australia, or add "or click a name in the list" (which already works).
- **T3. Tutorial step 31 scrolls the Research panel** so the RP box the text explains is out of view
  (`screenshots/81-tutorial-research-scrolled.png`).
- **T4. Tutorial: Esc on a reading step closes the leftover province panel**, not the panel being explained.
- **T5. Tutorial step 4 "Pause" runs time** at the chosen speed while the card says nothing happens while paused (about 2
  in-game weeks at speed 5 before the player finds the pause button).


## 6. Not tested / limits
- Real GPU frame rates (headless software WebGL only); a real laptop needs one manual check.
- Ukraine (chose Taiwan for the third game); a player-side naval battle and a player blockade (no player war at sea besides Cuba).
- Touch screens and real mouse-wheel feel.

## 7. Screenshots (`screenshots/`)
80-tutorial-malaysia-hidden, 81-tutorial-research-scrolled, 82-tutorial-panels-squeeze-modes-1024x640,
83-trade-select-shows-old-rule, 84-map-chip-clutter, 85-800x600-menu-cut-off, 86-usa-cuba-stalemate, 87-idn-air-tab,
88-taiwan-navy-1024x640. Test scripts used (not part of the game): scratchpad `pt/tut.cjs`, `tut2.cjs`, `play.cjs`,
`cuba.cjs`, `ui.cjs`, `rq.cjs`.
