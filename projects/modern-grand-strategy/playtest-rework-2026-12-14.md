# Daulat rework playtest (item 12, part 1), 14 Dec 2026

Game-tester. Report only: no game code was changed. Script: `game/scripts/playtest-rework/play.cjs` (phases `idn`, `rus`, `irn`, `mli`, `small`).
Screenshots: `screenshots/rework-21-*.png` (53). Played on the production build (`npm run build`, `vite preview`), headless Chromium, 1366x768 (and 1024x640 for layout).

What was played:
- **Indonesia, 1 full game year** (1 Jan 2025 to 7 Jan 2026) at speeds 2, 3 and 4: decided Desk cards every month, built a railway and a smelter in Central Sulawesi, opened Resources icons and a nickel site panel, Politics (compass, reform preview, parliament), Laws (blocked laws, "Make a deal"), Menu sound sliders, monthly reports, zoomed far out and in, dragged.
- **Russia in the Ukraine war, 5 months** (to 4 Jun 2025) at speed 4: front line, arrows, war-score bar, battle toasts, War panel (goals, chart, battle and strike reports), a cruise strike on the Kyiv air-defence site with the preview, Ukrainian strikes arriving, Sea & air mode (Black Sea, Europe, world, Bosporus panel).
- **Iran**: Strait of Hormuz panel and the "If you close it" preview (not closed).
- **Mali** (military government), 3 months: Politics, reform preview, Desk, Build, Resources.
- **1024x640**: Desk, Build, Politics, Military, province panel, Menu (Indonesia); War and Strike tab (Russia).

## Checks
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass (0 errors) |
| `npm run build` | pass (only the usual chunk-size warning) |
| `npm test` | **381 / 381 pass** on an idle machine (35 files, 210 s). In my first run, done while Playwright ran in parallel, 1 failed: `tests/ui.test.ts > monthly report and map modes > the "why" terms of every change add up to the change (Indonesia and Saudi Arabia, 2 years)`, `TestTimeoutError: Test timed out in 5000ms`. It takes about 4.5 s alone, so it is flaky on a busy machine. |
| Console errors | **0** in all 6 sessions |
| Console warnings | only the WebGL driver note "GPU stall due to ReadPixels" (headless software GL, not a game problem) |
| NaN / undefined / Infinity on screen | **none** found (every screenshot's UI text checked) |
| Game-day time | speed 2 (normal) = **4.0 s a game day** (about 24.5 min a game year); speed 4 = 4 days a second. My year at speeds 3 to 4 took 5.7 real minutes |
| Frame rate (software WebGL, so a real laptop should be higher) | 60 fps paused; **33 fps** at speed 4 over Indonesia; **26 fps** at speed 4 over the Ukraine front |
| Layout at 1024x640 | no panel overflows or overlaps in Desk, Build, Politics, Military, War, Strike or the province panel (automatic check + screenshots `rework-21-small-*.png`) |

## Nara's 10 points

| # | Nara's complaint (9 Dec) | Verdict | Evidence |
|---|---|---|---|
| 1 | Too fast | **Fixed** | Normal speed is 4.0 s a game day (about 24.5 min a year), and the Desk brings 2 to 4 cards a month with every option's numbers shown (`rework-21-idn-desk.png`, `-desk-month6.png`). There are 8 events a year, plus building progress. One worry: the year feels flat. Most reports said "A quiet month: nothing moved more than usual", and approval stayed between 48 and 50 all year. |
| 2 | Can't change ideology or government | **Fixed** | Compass with G/S/factions/parties, "How to change your ideology", and a reform ladder with a full preview: checks ✓/✗, time, stability, who gains/loses power, forced laws, and "Ask parliament (make a deal)" (`rework-21-idn-politics-reform.png`). Mali's reform is correctly blocked ("Stability 10 is under 40"). |
| 3 | Infrastructure separate from projects; no preview | **Fixed** | One Build panel with five infrastructure bars per province. The railway and smelter cards show cost, overrun, time, payment line, upkeep, every effect in numbers, payback and needs (`rework-21-idn-build-railway.png`, `-build-smelter.png`). Both were still being built after a year (25% / 33%). |
| 4 | Provinces unfair in size | **Fixed (mostly)** | 2,711 provinces, and big units are split ("West Java (Bandung)", "Ontario (Toronto)"). Sparse places stay big by design: Mali's Kidal and Timbuktu provinces are still huge next to Senegal's (`rework-21-mli-politics.png`). |
| 5 | Can't see war progress | **Fixed** | Front line, gold/red arrows with % pills, war-score bar in the top bar (+0 → +16 → +6 → +17 → +26 → +4), battle toasts with the "why", War panel with goals held/contested, a monthly chart, battle reports and the War bulletin in the report (`rework-21-rus-front-month5.png`, `-war-panel.png`). |
| 6 | No sound | **Fixed** (by checks only) | Menu has Master/Music/Effects sliders (70/50/70), an On switch and Shift+M. The AudioContext was `running` and there were no console errors (`rework-21-idn-menu-sound.png`). I could not listen in headless Chromium. |
| 7 | Seas are circles; air zones = land provinces | **Partly** | Seas are real shapes with named straits, and the Hormuz and Bosporus panels are rich (`rework-21-irn-hormuz-preview.png`). Air regions are bigger than provinces, but **their labels sit hundreds of km away from the regions** ("Kyiv City" is drawn over Smolensk, "Odessa" over Belarus): see bug B1 (`rework-21-rus-sea-air-blacksea.png`). |
| 8 | Can't build for resources; resources per province | **Fixed** | Site icons by resource (49 in the Sulawesi view) with a tooltip and a site panel (level, output, reserve, years left, transport/power factors, chain hint, upgrade), and a smelter that uses nickel ×3 (`rework-21-idn-resources-sulawesi.png`, `-site-panel.png`). |
| 9 | Research too shallow | **Not yet** | Item 10 is deferred until Nara's review, so the research tree is unchanged. |
| 10 | No missiles or strikes | **Fixed** | Strike tab: targets in the clicked province, salvo type/size, preview (cover 84%, can engage 20, stopped 10, get through 20, expected damage, diplomatic cost, the formula). The launch gave the toast "30 fired, 10 stopped, 20 hit". Ukraine fired 22 strikes on Russia in 5 months, each with a toast and a War panel report (`rework-21-rus-strike-preview.png`, `-war-panel-reports.png`). |

Overall: **pass with bugs**. 7 points fixed, 1 fixed mostly, 1 partly, 1 not yet. No blockers.

## Bugs

**B1 (major): air-region labels and centres are in the wrong place (projected y used as latitude).**
Steps: play Russia, choose the Sea & air map mode, look at the Black Sea (`rework-21-rus-sea-air-blacksea.png`). "Kyiv City" is printed over Russia north of Belarus, "Odessa" near Gomel, "Donetsk" near Voronezh, and "Rostov" and "Krasnodar Krai" north of their real places.
Cause (seen in the data): `public/data/military-map.json` stores `lat = -ly`, which is the **Miller-projected y**, not latitude (`scripts/build-military-map.ts` line 347). Kyiv City is stored at 55.2 (real 50.45), and Ireland's provinces at 57 to 61 (real 52 to 55). `scripts/build-air-regions.ts` averages those values, so `air-regions.json` has Ireland at 58.9, Iceland at 76.2 and Kyiv City at 55.35. The map then projects them a second time.
The same "lat" feeds the sim too: march and sea-crossing distances (`sim/military/map.ts` `dist`), sea-zone nearest/crossing (`sim/navair/zones.ts`), and the latitude-based terrain guess (forest at |lat| ≥ 50 starts at about 46° real). The strike preview says Kyiv is "369 km away"; the true distance from the Russian border is about 230 km, which may be the same error. Distances get worse the further a place is from the equator.
Should: use `unproject(lx, ly)` for lat (rebuild military-map, air-regions and anything derived from them), then re-check the travel-time balance.

**B2 (minor): an internal id is shown to the player in the monthly report.** Steps: Indonesia, Laws, click "Make a deal" on Minimum wage → Generous, then wait for the 1 Feb report. Its BUILDINGS section has a line that starts "**set_law:** Parliament: only 48% of seats back Minimum wage…". It should read like "Law vote: …" and sit in its own Politics/Laws section, not under Buildings (`rework-21-idn-report-1.png`).

**B3 (minor): the Politics panel can open already scrolled down, with the compass cut off.** Steps: Indonesia, open Build and scroll a card into view, close it, press G. The Ideology tab opens near the bottom: the compass top and the panel title are hidden (`rework-21-idn-politics-ideology.png`). A newly opened panel should start at the top.

**B4 (minor): a level 5/5 site says "One more level would add +$300 M a year".** Steps: Resources mode, click PT Central Omega Resources (Level 5 / 5). The chain box at the bottom offers a level that cannot be built (`rework-21-idn-site-panel.png`). At the top level it should talk about the smelter only.

**B5 (minor): a military government at stability 10 shows coup risk 0.0% a year.** Steps: start Mali, press G (`rework-21-mli-politics.png`). Stability 10 ("Stability is below 35" warning), yet coup risk is 0.0%. A grade 10 player will find this odd, given that Mali has had two coups since 2020. Either the number is wrong or it needs a "why" (for example: the army is the government).

**B6 (minor): the "Make a deal" button wraps into three lines** ("Make / a / deal") in the Laws panel at 1366x768 (`rework-21-idn-laws-deal.png`).

**B7 (minor): toasts cover open panels.** Ukrainian strike toasts and "Under attack" toasts sit over the War panel's war-score chart and the top of the map (`rework-21-rus-war-panel.png`). A long war means a toast almost every few days.

**B8 (minor): clutter.** In Russia's Political view at country zoom, unit, fleet and air chips crowd Europe, and fleets sit in neat straight rows across the Mediterranean and Black Sea (`rework-21-rus-start-front.png`). In Resources mode, trade-route lines run straight across land (Java → over Borneo and Sulawesi; Iran's line crosses Iran) (`rework-21-idn-resources-sulawesi.png`, `rework-21-irn-gulf-resources.png`).

**B9 (minor): the Hormuz name label is crowded by chips.** In Sea & air mode, "Strait of Hormuz" and "United Arab Emirates, Iran +1" are half covered by fleet and air chips (`rework-21-irn-hormuz-preview.png`).

**B10 (minor, tests): flaky timeout.** The `ui.test.ts` "why terms add up" test runs close to the 5 s default limit; give it a longer timeout.

Also noted, but not bugs: the nickel site panel stays open on the right through mode changes and panel switches for the whole year (it must be closed by hand). "Make a deal" put the deal on the Desk only once time ran, not at once; the report then says "see the deal on the Desk", which works.

## Balance worries (realism, which matters most to Nara)

1. **The Ukraine war is far too fluid.** At the start Russia holds only Crimea, Sevastopol and Luhansk (3 provinces), and Donetsk, Zaporizhzhia and Kherson are "contested" or "not held". In reality, in Jan 2025 Russia held most of Donetsk too, plus large parts of Zaporizhzhia and Kherson. Within 5 months **Ukraine retook Crimea and Sevastopol and contested Luhansk**, while a 36-division Russian stack took all of Kharkiv. Casualties after 5 months were 159k Russian to 49k Ukrainian. The real 2025 front barely moved.
2. **Ukrainian strikes almost only hit air-defence sites** (about 20 of 22 strikes): repetitive, and unlike the real refinery, airbase and energy strikes.
3. **Closing Hormuz moves oil only "+9%"** ("6% of world trade cannot get through"). Real estimates for a closure are far bigger (about 20% of world oil passes Hormuz). Also, Iran cannot close it at the start (no fleet in the strait), which is fine.
4. **Indonesia starts with no smelter**, so all nickel is "sold raw", although the real Indonesia has dozens of nickel smelters (that is the point of its export ban; the "nickel export ban" event fired in Jan 2026).
5. **Prabowo's parliament support is low** (30 to 62% on votes). In reality his coalition holds a large majority (well over two thirds). Many laws need deals that the real government would not need.
6. **A flat peace year:** approval between 48 and 50, growth 4.9% → 4.6%, and most months "nothing moved". Nara asked for depth while slow, so more visible consequences per month would help.
7. **Mali starts at stability 10** with every reform blocked (needs 40+). A new player there has few options at the start; a hint card ("how to raise stability") would help.

## Confusing for a grade 10 player
- Sea & air map: misplaced air-region labels (B1) make it hard to tell which sky is which.
- The report's "set_law:" line (B2).
- Coup risk 0% at stability 10 (B5).
- War score +26 one month and +4 the next with no clear reason in the top bar (the tooltip explains it, but a student may not hover).

## Could not test
- Hearing the music and effects (headless: only checked that the sliders work, the AudioContext runs and there are no errors).
- Real-laptop frame rate (software WebGL here: 26 to 33 fps at speed 4).
- Closing Hormuz itself (asked to preview only).
- My script captured 4 of the 12 monthly reports in the Indonesia year, because event popups closed some of them first. The 4 I read all had the Desk / Buildings / Resources / Factions sections.

## Top 5 fixes for the next session
1. **B1:** use real latitude in `military-map.json` (unproject), rebuild the air regions, then re-check the distance-based balance (marches, sea crossings, strike ranges, terrain).
2. **Ukraine war realism:** set the 2025 occupation (most of Donetsk and Luhansk, south Zaporizhzhia and Kherson left bank, Crimea), and make fortified fronts much stickier so 5 months do not flip Crimea or Kharkiv. Vary AI strike targets (energy, refineries, air bases).
3. **Real starting assets:** Indonesian (and Chinese/other) smelters and refineries at the start; Prabowo's real coalition size in parliament; a bigger Hormuz price shock.
4. **Report and politics polish:** B2 (`set_law:` text and its section), B5 (coup risk at low stability), B4 (level 5/5 text), B3 (panels open at the top), B6 (button wrap).
5. **Calm the screen:** fewer and smaller toasts over panels (group strike toasts per week), less chip clutter at country zoom and on Hormuz, and trade routes that follow the sea. Also raise the flaky test's timeout.
