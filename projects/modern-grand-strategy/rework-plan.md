# Daulat depth & realism rework: automatic work queue (9–14 Dec 2026)

Nara is away for 5 days. Every 5 hours, a scheduled run does ONE item from this list in about 30 minutes, then stops. The work is based on Nara's feedback in `feedback-nara-2026-12-09.md` (lack of realism and depth).

## Rules for each run
- Work on the first item not marked [x]. If an item is too big for one run, split it into parts here and do the first part.
- Run one helper at a time: games-ceo for code, game-designer for design, data-researcher for data.
- Quality over quantity:
  - Before marking an item done, open the game in Playwright, take screenshots and judge it the way a player would, not just by whether the tests pass.
  - `npx tsc --noEmit`, `npm test` and `npm run build` must all pass.
- Commit and push after each run, even unfinished work (as WIP).
- Mark the item [x] or note its progress here. Add a line to `status.md` under "Rework log", and put any choices under "Decisions to review".
- Republish the play page once a day (only if the build passes). Don't touch Nara's past decisions.

## Queue (order follows design-v0.3 §11: fairer provinces before resources and sea/air; Nara can reorder)
1. [x] Design doc v0.3: one deep, realistic design for every item below (game-designer). It needs concrete mechanics, how each one connects to the others, and what the player does each month. All later items follow it. Done 9 Dec: `design-v0.3.md` (8 open questions for Nara in §12).
2. [x] Pace: slow down the clock so 1 game year takes about 20–30 minutes at normal speed. Add more meaningful monthly decisions, and adjust the speed settings. Split into:
   - 2a. [x] (run 2, 9 Dec) New speeds per design v0.3 §1.2 (speed 2 = normal, 4 s a day, ~24 min a year; speed 5 = ~30 s a year), new games start at speed 2, auto-slow (urgent card or a new war drops speeds 3–5 to 2). The Desk: engine (`game/src/sim/desk/`), 25 cards (ministries, group demands, regions, diplomacy, trade, war, election, building milestones), Desk panel (rail, key J) with every option's effects in numbers, defaults at the deadline, count badge on the rail, recent decisions list. Tests: `tests/desk.test.ts`.
   - 2b. [x] (run 3, 10 Dec) Done: (1), (2), (3), (5). Report sections Desk / Buildings / Factions, auto-slow for elections and battles near the capital, player event cap 8 (and events a bit more often), balance test `tests/pace-balance.test.ts`, Desk tutorial steps. **Left as a note for later items:** point (4) below. Original list: (1) monthly report sections from §1.4 (Desk decisions made/defaulted, Buildings, Factions; Resources once item 5 exists); (2) auto-slow when an election is 30 days away or a battle starts near the capital, plus a setting to turn auto-slow off; (3) random event cap 4 → 8 a year for the player (§1.6) and check the year's balance (25–40 cards, a skipped year slightly worse: about −0.3 growth, −3 approval); (4) more card sources as later items land: faction demands with real factions (item 6), building/resource milestones (items 3 and 5), missile/intelligence cards at war (item 9), parliament cards (item 6); (5) tutorial step for the Desk.
   - Note for items 3, 5, 6 and 9: add their Desk card sources (point 4) and the Resources report section (item 5) when they land.
3. [x] Projects + infrastructure as one building system:
   - Infrastructure grows through built projects, with the budget paying for maintenance.
   - Every project shows a full preview before you build it: cost, time, upkeep and each effect with numbers.
   Split (design v0.3 §2):
   - 3a. [x] (run 4, 10 Dec) Engine + data. Five infrastructure kinds per province (start split estimated; province infra = their average), `data/buildings.json` with 38 types (the 16 old projects keep their ids, 22 new), levels 1–5 with the level step, slots, kind and tech requirements, maintenance per kind through the budget lines (underfunded kinds lose condition 3% × (1 − f) a month, +2% back when funded; the budget no longer lifts infrastructure by itself), `previewBuilding()` with cost / time / payment line / upkeep / every effect in numbers / payback / slots / needs, AI building (civilian types, every 4 months when the budget allows), old saves migrated (save version 2). The old Projects panel and province picker run on the new engine (levels, short effect line, full preview as a tooltip). Tests: `tests/buildings.test.ts`. Engine files: `src/sim/economy/{infra,buildings,projects}.ts`.
   - 3b. [x] (run 5, 10 Dec) Done. Build panel `src/ui/build.ts` (key P, categories, full preview card with Build button, province picker, list of everything under way), province panel with five bars + slots + "Build here", Infrastructure map mode with a kind selector (Average / five kinds / Condition), Budget maintenance table, tutorial steps, smoke `scripts/smoke-rework4.cjs` (checks overlaps at 1366x768 and 1024x640). Original: UI: Build panel (key P) replacing the Projects panel, full preview card (§2.5) from `previewBuilding()`, five infrastructure bars and condition per province (orange below 60%), slots "5 / 7", a map mode per kind, buildings grouped by category, Budget panel showing maintenance per kind (needed / paid / funding ratio).
   - 3c. [x] (run 6, 10 Dec) Done: Desk gestures now have diminishing returns (funding every card ≈ +5.5 approval a year vs skipping, was +16; cheap player ≈ +1 to +2; skipped year −0.1 to −0.3 growth), Desk cards for worn infrastructure ("fund repairs?", one per kind), building opened and top level reached, indicator bonuses with diminishing returns, AI building with more variety (and big spenders like the USA now build), fair payback rows in the Build card (GDP payback, tax minus upkeep, interest saved if not built, what else it improves), under-maintained / recovering lines in the report's Buildings section. Balance note with numbers in `status.md`. **Leftovers (notes):** AI countries build little in big economies (USA/China ~0.1% of GDP in 10 years); social buildings stay rare for the AI; the year-end deficit figure jumps when a one-off Desk cost lands in December (shown as an annual rate). Original: Balance + Desk: (0) seen in 3b play: a railway's tax payback is ~73 years and a hospital's "never" (upkeep vs tax share), and West Java has 12 slots (the cap) — check these read sensibly; (1) Desk balance: a player who funds every Desk card gains ~+15 approval a year; target much smaller (about +3 to +5); (2) building milestone Desk cards (condition below 60% "fund repairs?", building opened, level 5 reached); (3) check AI building pace and GDP effects over 10 years, gains of high levels, indicator bonuses of many hospitals/schools, the maintenance share (0.6 of the starting lines), transport → army supply; (4) Buildings section of the monthly report with "under-maintained".
4. [ ] Fairer provinces: split very large admin-1 provinces and merge tiny ones, so province sizes are more even. Keep real names.
5. [ ] Resource extraction: real deposits shown as map markers, not whole provinces. The player builds mines, wells and refineries on them, with production chains (ore → processing → exports).
6. [ ] Politics depth:
   - Ideology and government type can change (reforms, revolutions, coups).
   - Parties and factions with demands.
   - Constitution and laws tied to ideology.
7. [ ] Sea areas: real sea regions (straits, seas, oceans) drawn from geography instead of circles. Air regions as larger areas that cover several provinces.
8. [ ] War visibility: a clear front line, a progress or war-score bar, battle reports, occupation shown on the map, and a war goals panel.
9. [ ] Missiles and strikes:
   - Missile stockpiles (ballistic and cruise), strike missions on provinces and buildings.
   - Air and missile defence.
   - Nuclear deterrence as a rule, without detailed nuclear war.
10. [ ] Research depth: a bigger tree (150+ techs) with real choices (doctrines, exclusive paths), and research tied to universities and companies.
11. [ ] Sound: ambient music plus UI and event sound effects, with a volume setting. Use only original or properly licensed audio, credited.
12. [ ] Full playtest of the reworked game (game-tester), then fixes.
