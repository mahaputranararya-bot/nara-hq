# Daulat (formerly Project Sovereign) — Status

Owner: Games CEO · Own project (not schoolwork) · Last updated: 3 Dec 2026

## ⏸ PAUSED 3 Dec 2026 (Nara's usage limit) — where Stage 2 stopped
Stage 2 plan: /root/.claude/plans/can-we-create-a-ethereal-eclipse.md (may be gone in a new session; summary below).
Nara's decisions: 1 Jan 2025 start; disputed places separate + playable; the 4 ongoing wars active;
3 taxes (income, corporate, VAT); 13 ministries with sub-budgets; approval by group; stability for
non-democracies; effects a bit faster than reality; REAL province data; regional projects in Stage 2;
name = **Daulat**. Azalea's defaults for designer questions: every country starts at 50 approval,
Nusantara under construction (~50%), projects more generous than real life, autopilot shrinks war
deficits at half speed, bad news counts double.

- ✅ Design v0.2 (design.md): taxes, ministries, group approval, projects, wars, autopilot, Indonesia example.
- ✅ Real data (commit a8c4bc6, tests passed then): province population/GDP, tax rates, WGI, fuel
  subsidies, wars.json, all 200 leaders verified. Details: data-notes.md.
- ✅ Faster zoom (Nara's feedback).
- 🟡 Economy engine (games-ceo): STOPPED mid-work. data/ministries.json, projects.json, economy-rules.json
  exist; src/sim/ changes are partial and UNTESTED. Next: finish state.ts + setup, economy/ and
  politics/ modules, orders queue, tests (design §3.14, §3.15).
- 🟡 Stage 3 events (game-designer): STOPPED; events.md / game/data/events/ may be partial or missing.
- 🟡 Logo + title screen (games-ceo): STOPPED near the end (public/brand/, src/ui/brand.ts, loading.ts,
  menuFx.ts, menu.ts). Next: Playwright screenshots 06/07, finish the rename to Daulat in README/index.html.
- ⏭ Then: Stage 2 UI (budget, taxes, economy charts, province projects, monthly report, map modes,
  save/load), game-tester pass, report to Nara.
- Play page for Nara (Stage 1 + faster zoom): https://claude.ai/artifact/JLRcvxLySsWjoszQLEwCCD
- ⚠ Tests/build were NOT re-run after the stop; run `npm test` and `npm run build` first when resuming.

## Where we are
**Stage 1 (world map): built and tested — waiting for Nara to look at it and answer the questions below.**
Next: Stage 2 (run a country: budget, tax, GDP, approval).

## What works now (Stage 1)
- Main menu → "Choose your nation" (search box + click on the map, sort by economy/population/A–Z)
  → game view.
- World map drawn with WebGL (PixiJS): 200 countries, 2,476 provinces, real borders (Natural Earth).
  Country borders are thicker than province borders; province borders fade in as you zoom.
- Pan by dragging, zoom with the mouse wheel / trackpad / + − buttons / keys; arrow keys or WASD pan.
- Country names on the map, province names appear when zoomed in, capital dots, Greenland labelled.
- Hover tooltip (province, country, "controlled by …"). Click → info panel: province (type, area,
  largest city) + country (leader, title, party, government type, population, GDP, GDP per person,
  growth, inflation, unemployment, debt, military spending, armed forces, alliances). Every number
  shows its year and source.
- Top bar: country colour + name + leader, date (1 Jan 2025), pause/play, speeds 1–5. The date ticks
  when unpaused (speed 1 = 1 day per second … speed 5 = 16 days per second). Space / 1–5 / Esc work.
- Crimea and Sevastopol: owner Ukraine, controller Russia, drawn with stripes.
- Simulation core (`game/src/sim`): seeded random, calendar, clock, `tick()`; no economy yet.
- Data & credits window lists every source and licence.

## Numbers
- **Countries:** 200 (sovereign states plus de facto states as in Natural Earth: Taiwan, Kosovo,
  Palestine, Western Sahara, Somaliland, Northern Cyprus). Dependencies belong to their country.
- **Provinces:** 2,476 (merged from 4,593 Natural Earth admin-1 units).
- **Leaders:** **197 named, 3 not named** (San Marino — rotating Captains Regent; Tonga — not sure who
  was PM on 1 Jan 2025; Western Sahara — disputed). All 200 are `"verified": false`, `"as_of": "2025"`.
  Rule used: the person in office on **1 January 2025**. 20 entries have a note about a change later in
  2025 (e.g. USA: Trump took office 20 Jan 2025).
- **GDP/population:** 195 countries have both. Missing (null with a written reason):
  Northern Cyprus, Western Sahara, Somaliland, Vatican City (both), North Korea (GDP only).
  Older GDP years: Cuba 2020, Eritrea 2019 (IMF), South Sudan 2015, Syria 2022, Yemen 2018.
  Taiwan's figures come from the IMF (the World Bank does not cover Taiwan).
- World totals check: population 8.14 billion, GDP $111.6 trillion (both close to real 2024 values).
- Processed data: 1.9 MB (limit 10 MB). Built game: 2.6 MB.

## Tests and checks (3 Dec 2026)
- `npm test`: **42 tests, all pass** (provinces all have owners; every country has GDP/population or a
  null with a reason; same seed → same result over 10 years; date ticks incl. month/leap year/new
  year; clock speeds; picking finds Jakarta, West Java, Paris, Kyiv, Tokyo, Mexico City; neighbours
  have different colours; NATO 32 / EU 27; data under 10 MB; world totals sane).
- `npm run build`: **passes** (type-check + Vite build).
- Playwright, 1366×768, headless Chromium: menu → picker → game all work, **0 console errors**.
  Warnings seen: only "GPU stall due to ReadPixels" from the software graphics driver used in the test
  machine (it comes from a Pixi start-up check and from taking screenshots; not a game bug).
- Speed: our own code takes ~0.5 ms per camera move. The test machine has no graphics card (software
  WebGL, ~14 fps while panning); a real laptop GPU should be much smoother. **Still to check on a real
  school laptop.**

Screenshots (`screenshots/`): `01-main-menu.png`, `02-country-picker.png`, `03-game-world.png`,
`04-game-indonesia.png`, `05-game-crimea-occupied.png`.

## How to run
In `projects/modern-grand-strategy/game/`: `npm install`, then `npm run dev` (open the link it prints),
`npm test`, `npm run build`. `npm run data` rebuilds the data files from the internet (needs curl).
Screenshots: see the top of `game/scripts/screenshots.cjs`.

## Team (agents hired)
- `game-designer` — systems, numbers, balance, events (no code).
- `game-tester` — tests, build, Playwright laptop-size checks, bug reports.
- `data-researcher` — sources, licences, fact checks (e.g. verifying leaders).
(This round the Games CEO did the work directly; the specialists are ready for Stage 2.)

## Known limitations
- Leaders and alliances are from the team's general knowledge (Wikidata was blocked): need checking
  by `data-researcher` before anything is published.
- Province population is not in the data yet (shows "No data yet").
- Occupied parts of Donetsk, Luhansk, Zaporizhzhia and Kherson are not shown (provinces are whole
  oblasts; see decision 3).
- Province shapes are simplified; at the deepest zoom coastlines look a bit angular.
- Small dependencies merged into their country (e.g. Cook Islands → New Zealand, Guantanamo → Cuba).

## What's next (Stage 2 plan)
1. Add the economy state per country (GDP, tax, budget split, debt, inflation, unemployment) and the
   monthly formulas from `design.md` §3.3 to `src/sim`.
2. Approval and a first stability value (§3.4).
3. Budget/tax panel with sliders, monthly report popup, charts of GDP and approval.
4. 10-year simulation test (growth stays sane, budget adds up). Tester run at laptop size.

## Decisions needed (for Nara)
1. **Start date and leaders.** The game starts on 1 Jan 2025, so the USA starts with **Joe Biden**
   (Trump takes office on 20 Jan), Germany with Scholz, Canada with Trudeau. Keep 1 Jan (and add
   these changes as optional events), or start on 20 Jan 2025?
2. **Disputed places.** Now: Taiwan, Kosovo, Palestine, Western Sahara, Somaliland and Northern
   Cyprus are separate countries (playable); Crimea = owned by Ukraine, controlled by Russia.
   Keep this? Should unrecognised ones (Somaliland, Northern Cyprus, Western Sahara) be playable?
3. **Wars already going on at the start** (Russia–Ukraine, Israel–Hamas, Sudan, Myanmar):
   start them as active wars (realistic, needs smaller provinces in eastern Ukraine) or start the
   world at peace?
4. **Taxes in Stage 2:** one simple "tax level" slider, or three taxes (income, business, sales/VAT)?
5. **Budget categories:** military, health, education, infrastructure, welfare, research,
   administration (+ automatic debt interest). Add or remove any?
6. **Non-democracies:** they have no elections — use "stability" (keeping power) instead of approval
   as their main score?
7. **Realistic or faster?** Real economies change slowly (growth 1–7% a year). Keep it realistic, or
   speed effects up so changes are visible within a few months?
8. **Province population:** estimate it (spread country population using city sizes and area) or
   collect real figures for important countries first (e.g. Indonesia's provinces from BPS)?
9. **Name:** keep "Project Sovereign"?
