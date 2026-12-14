# Daulat (formerly Project Sovereign) — Status

Owner: Games CEO · Own project (not schoolwork) · Last updated: 12 Dec 2026 (rework item 6a: politics engine)

## Stage 6 step 6: fixes (8 Dec 2026) — Stage 6 gameplay done (hosting still to do)
From the game-tester's Stage 6 report (`test-report-stage6.md`: 2 major, 14 minor; screenshots 80–88).
- **B1 (major) Nickel ban: shortage grew while the price fell.** Cause: the price rule counted a banned country's growing mine
  capacity as world supply. Fix (`sim/resources/index.ts`): under a ban only home use counts; unmet demand also pushes the price up.
  Indonesia's 10-year nickel ban now: price 1.73 after a year, 1.22 after 10 years (investment elsewhere brings it down); world
  shortage stays under 1% (was 11%). Same rule for every resource (grain bans by Russia + Ukraine checked in a test).
- **B6 Venezuela $0 resource revenue:** countries with no rent data get an estimated state share of their resource exports, moved out
  of "other" revenue (same total and start budget). Venezuela now ~$2.3 bn a year.
- **B10 (major) USA could not beat Cuba.** Fixes (`sim/military/{combat,ai,rules}.ts`, `sim/navair/rules.ts`, `sim/diplomacy/{ai,rules}.ts`):
  a landing with our naval supremacy on the route crosses 4× faster (Florida–Havana ~19 days instead of ~74); landing forces sail as
  one convoy (they land together, not one division at a time); naval gunfire support removes 50% of the sea-crossing penalty (was 25%);
  full air superiority gives ±25% (was ±15%). AI armies at war grow to at most max(start + 2, 1.5 × start) (Cuba 5 → 8 max, was 12).
  War weariness now also grows with a collapsing economy and when the enemy's army is 4× bigger. Result: 10 US divisions take Havana in
  ~40–60 days; Cuba then offers "hand over occupied land"; if the USA never lands, Cuba offers white peace within a year.
- **Minors fixed:** B2 Trade export rule shows the chosen rule ("from tomorrow") instead of jumping back to "Open"; B3 gold dot on the
  Research rail button while nothing is researched (also on day 1); B4 Research panel opens on the branch being researched or one with
  techs to start; B5 top-bar deficit leaves out one-off event costs (tooltip shows them); B7 other countries' unit chips appear one zoom
  step later (fleets/wings two), less clutter at country zoom; B8 Diplomacy "Growth" label no longer cut off; B9 at 800x600 the Menu
  button fits (leader name hidden below 900 px); B11 AI defence pacts need closeness (neighbours or their neighbours) or a P5 power
  that is already a close friend (no more Taiwan–India, Ethiopia–India); T1/T4 the tutorial closes the province panel when the Budget
  step starts (no squeezed map-mode bar, Esc closes the right panel); T2 step 28 flies the map to Malaysia and says a name in the list
  works too; T3 step 31 no longer scrolls the RP box away; T5 the Pause step says time is running.
- **Not fixed (left for later):** chips covering country labels at some zooms (B7, partly), approval flat in peace, research pace for
  small countries, AI air strikes never used, Kiribati debt outlier (balance notes in the report).
- **Checks:** tsc OK, **226 tests pass** (new: 2 in resources.test.ts for B1/B6, 3 in navair.test.ts for B10, new
  tests/stage6-fixes.test.ts with 9 for the minors). Build OK. All smoke scripts (stage2, 3, 4, 5, 6, 6-navy, 6-trade, tutorial) pass at
  1366x768 and 1024x640, 0 console errors.
- **Next:** hosting (play on the web; was planned as step 5, the playtest came first), then Nara plays. A quick real-laptop check of
  frame rate is still open.
- **Open questions for Nara:** decision 88 (how easy overseas wins should be) and the older open decisions (75, 77, 83).

### Decisions to review (Stage 6 step 6, made without Nara, 8 Dec 2026)
87. Resource prices: a banned country's ore does not count as world supply; unmet demand raises the price. After a long ban the price
    stays ~20% above the start (new mines elsewhere), the shortage under 1%.
88. Overseas landings: with naval supremacy 4× faster crossing, landing as one convoy, gunfire support halves the sea penalty; air
    superiority ±25%. **Nara: should a superpower win this easily against a small island (10 divisions, ~2 months)?**
89. AI armies at war grow to at most 1.5× their start size (at least +2 divisions).
90. War weariness also from a collapsing economy (growth below −3%) and from fighting a 4× stronger army, so hopeless wars end.
91. AI defence pacts only with neighbours (or their neighbours), or with the USA, Russia, China, UK or France when already close friends.
92. The top-bar deficit leaves out one-off event costs (they still add to the debt); other countries' unit chips show from a closer zoom.

## Stage 6 step 4: tutorial (7 Dec 2026)
Code: `game/src/ui/tutorialSteps.ts` (new: the 35 steps as data + saved progress), `game/src/ui/tutorial.ts` (new: card, highlight
ring, arrow, help overlay), `game/src/ui/keys.ts` (new: one list of keyboard shortcuts used by main.ts, the rail and the help),
hooks in `ui/game.ts` ("?" button, help overlay, "Tutorial" in the game menu, small getters), `ui/menu.ts` (Tutorial button), `main.ts`, `styles.css`.
- **Guided tutorial, playing as Indonesia.** Main menu: new "Tutorial" button (says "New here? Start here" until the player has
  started it once). It starts a new Indonesia game with a card that walks through 35 short steps: play/speed/pause, zoom, map modes,
  click a province, province panel, Budget, Taxes, Projects (Nusantara), wait for the 1 February monthly report and read it, Laws,
  Politics/approval, Military (select divisions), Navy tab + Sea & air map mode, War (justify, peace, calls to arms), Diplomacy
  (click Malaysia/Australia, the country card), Research (pick a tech), Trade (the nickel row), Save, and "press ? for help".
- Each step moves on when the player really does it (clicks the button, presses the key, the report opens...); reading steps have a
  Next button; every action step also has a quiet "Skip this step", plus Back and "Skip tutorial". If the player closes the panel
  a reading step talks about, the tutorial goes back one step. The game stays paused on reading steps (only the play/speed/pause
  and "wait for the report" steps let time run). Event popups and the help overlay hide the card until they close.
- The card places itself next to the highlighted button (gold pulsing ring + arrow) where it covers the least, and never on the
  top bar, the panel rail or the zoom buttons. Texts: short sentences (a test keeps every sentence at 24 words or fewer).
- **Help overlay ("?")**: round "?" button in the top bar, keys **?** or **H**, Esc closes. Lists all panel keys (B T E P L G M W R N K)
  with what each panel is for, time/map/unit controls, and a "Start / Restart the tutorial" button. Playing another country, the
  button offers "Tutorial (new game as Indonesia)" (asks first, because unsaved progress is lost). Game menu: "Tutorial" too.
- **First-time hint (light):** in a first normal game (tutorial never started) the "?" button has a small pulsing gold dot until opened.
- **Saved progress:** `localStorage` key `daulat.tutorial` = started / done / skipped, wrapped in try/catch; with storage blocked
  everything still works (the tutorial is just offered again next time).
- Fix found on the way: a game started straight from the menu (no country picker) had a non-clickable map; `startGame` now turns
  map input on itself.
- **Checks:** tsc OK, **212 tests pass** (new tests/tutorial.test.ts: 8: unique ids and every topic covered; every highlighted
  element / panel / map mode / tab / nickel row exists in the code; short sentences; a scripted walk where each action step is NOT
  done before its action and IS done after; reading steps go back when their panel closes; localStorage missing / throwing /
  round-trip; panel keys unique and shared by main.ts and the rail; help lists every key). Build OK.
  New `scripts/smoke-tutorial.cjs` (1366x768 and 1024x640): walks all 35 steps with real clicks and keys (incl. running to the
  February report), checks at every step that the card is on screen and does not cover the ring, time controls, rail or zoom
  buttons, and that the game is paused while reading; help overlay fits without scrolling, ? / H / Esc, restart and skip; menu
  no longer says "New here"; storage blocked: tutorial still runs; Brazil game shows the help dot and the tutorial button switches
  to a new Indonesia game. 0 console errors, 0 NaN/undefined, 0 problems. All older smoke scripts (stage2, 3, 4, 5, 6, 6-navy, 6-trade) re-run at both sizes: all pass, 0 console errors.
- Screenshots: `screenshots/70-menu-tutorial.png`, `71-tutorial-welcome.png`, `72-tutorial-speed.png`, `73-tutorial-budget.png`,
  `74-tutorial-report.png`, `75-tutorial-navy.png`, `76-tutorial-diplomacy.png`, `77-tutorial-trade.png`, `78-tutorial-finish.png`,
  `79-help.png` (+ `-1024x640` versions).
- **Next:** Stage 6 step 5 = hosting (play on the web). A game-tester pass with a "first-time player" eye on the tutorial would help;
  Nara (or a friend his age) trying it once is the real test.

### Decisions to review (Stage 6 step 4, made without Nara, 7 Dec 2026)
83. The tutorial is one fixed tour as Indonesia (35 short steps, about 10 minutes), offered from the main menu, not forced. **Nara: OK, or shorter?**
84. It starts a fresh Indonesia game (not your saved one); restarting it while playing another country starts a new Indonesia game (after a confirm).
85. Reading steps keep the game paused; the tour runs real time only to reach the first monthly report (1 February).
86. Help key is **?** or **H** (H was free); the first-time hint is only a small dot on the "?" button, no popups.

## Stage 6 step 3: resources and trade (7 Dec 2026)
Code: `game/src/sim/resources/` (new: data, types, index), `game/data/resources.json` (new), `game/src/ui/trade.ts` (new), hooks in
`sim/economy/{month,budget,projects,types}.ts`, `sim/politics/approval.ts`, `sim/military/combat.ts`, `sim/{state,orders,input,scenario,defs,index}.ts`,
`data/projects.json` (new "Mine or oil/gas wells"), `map/MapView.ts` (trade lines), `ui/{game,mapModes,panels}.ts`, `main.ts`, `styles.css`.
Option `resources` (new games from the menu; old saves get it on Continue, neutral from the loaded day). Design: design.md §3.17.
- **7 resources:** oil, natural gas, coal, iron ore, nickel & critical minerals, grain, chips. Production and use per country from rounded
  2023/24 figures (Energy Institute, USGS, FAO/USDA, WSTS/SIA), **all marked estimated** (no download possible this session; see data-notes.md §9).
  Start (checked in tests): Indonesia exports ~28 $bn of nickel (mainly to China) and ~555 Mt of coal; Saudi ~7.8 mb/d oil; Taiwan ~110 $bn of
  chips (China the top buyer); Russia and Ukraine export grain; Australia ~925 Mt iron ore; China imports ~1.2 bn t of iron ore; Russian oil
  goes to China/India, not to the EU or USA (sanctions in force). World use = world production on 1 Jan 2025; nobody is short at the start.
- **Provinces:** named deposits for the main producers (Central Sulawesi 45% / North Maluku 35% of Indonesia's nickel, East Kalimantan coal, Saudi
  Eastern Province oil, Western Australia iron...); the rest spread by rural population. Occupied land and war zones produce less.
- **World prices** per resource from world demand against the supply that can actually reach buyers, so wars, sanctions that strand exports,
  blockades and export bans raise prices for everyone. **Oil stays consistent:** oil price = the old random walk × the oil index.
- **Trade flows:** surplus countries sell to deficit ones, preferring trade-deal partners, land neighbours, EU members and friends; sanctions
  (either way) and war block trade; a naval blockade cuts sea trade (land neighbours still trade). Shortage = what does not arrive.
- **Effects (vs the start):** growth term "Resources and trade" (export earnings: prices and volumes; processing at home after a ban;
  shortages); approval and stability hit by grain and fuel shortages; fuel shortages weaken land units; grain prices feed inflation; resource
  revenue now uses real volumes sold and each resource's price; export taxes add to tariff income.
- **Player levers:** per resource: open, export tax 10/25/50%, or ban (buyers' relations drop). **Mines / wells** project on a named deposit (+20%).
- **AI:** poorer grain exporters may ban grain exports in a grain price spike and lift the ban later; countries with a new vital shortage seek a
  trade deal with a seller and may lift their own sanctions on an oil/gas/grain seller (not on a war enemy).
- **Screens:** Trade panel (rail button "Trade", key **K**): exports, imports, state take, growth effect with why; shortages with plain reasons;
  one row per resource (exports/imports badge, world price with a 3-year chart and % change, export rule select, top partners; click for
  produce/use/export/import, a bigger chart, provinces with deposits, sources); trade news. "Resources" map mode: deposits in strong colours,
  each country's main export faint, curved trade lines from your capital to your 10 biggest partners. Province panel: "Deposits" line.
- **Indonesia bans nickel ore exports (smoke run, one year):** exports 28 $bn -> 0; world nickel/minerals price +72%; China buys from Australia,
  DR Congo and Russia; China's relations with Indonesia drop (fading); state resource income ~-16%; growth: first months about -0.7 points,
  then "processing at home" +0.2 points a year as smelters build up.
- **Checks:** tsc OK, **204 tests pass** (new tests/resources.test.ts: 16: world balance, real-looking start, deposits, neutral start, option off,
  sanctions raise the oil price, Taiwan blockade raises chip prices, war blocks trade, Egypt grain shortage hurts growth/approval, fuel shortage
  weakens units, nickel ban, mines, AI grain bans, AI-only 10 years (growth −5…9 outside wars, prices 0.6–2, no NaN, wars rare), determinism +
  save/load + old saves, screen helpers), build OK. New `scripts/smoke-stage6-trade.cjs` at 1366x768 and 1024x640: 0 console errors, 0 NaN/undefined,
  0 problems. All older smoke scripts (stage2, 3, 4, 5, 6, 6-navy) re-run at both sizes: all pass, 0 console errors. Dev report: `npx tsx scripts/trade-report.ts <seed> <years> [IDN:minerals]`.
- **Smoke-stage4 flaky check fixed:** "the moved division did not leave its province" was checked after 6 months, when the division could already
  have come back after fighting; it is now checked at day 45 (left, or walking with progress), so the random seed cannot fail it.
- 10-year AI runs (seeds 1–3): price indices stay 0.95–1.16 (no big wars), world shortages under 0.3%, no NaN.
- Screenshots: `screenshots/63-trade-panel.png`, `64-trade-nickel-detail.png`, `65-resources-map.png`, `66-trade-routes-world.png`,
  `67-trade-after-year.png`, `68-trade-growth-why.png` (+ `-1024x640` versions).
- **Next (done 7 Dec 2026):** Stage 6 step 4 = tutorial (see above), then hosting. data-researcher should check the resource tables (data-notes.md §9) before publishing.
  A game-tester pass on trade would help.

### Decisions to review (Stage 6 step 3, made without Nara, 7 Dec 2026)
74. Seven resources; nickel, lithium, cobalt, rare earths and graphite are one "Nickel & critical minerals" resource in US$ (copper left out
    so nickel stays the story). Indonesia's "ban nickel ore exports" bans this whole resource.
75. All resource figures are rounded estimates from known sources (no download this session); countries not in the tables use proxies
    (World Bank oil/gas rents for output, GDP for use). **Nara: OK to publish with an "estimated" label, or have data-researcher check first?**
76. One world price per resource; prices move 35% of the way to the new balance each month; Indonesia's nickel ban raises the world
    price by about 70-80% in a year (supply 0.3 + demand 0.35 elasticity), then investment slowly brings it back.
77. A ban keeps the surplus at home: the ore is still mined and 45% of its value comes back as "processing at home" over 3 years
    (Indonesia's downstreaming policy). Short-term loss, small long-term gain. **Nara: stronger or weaker?**
78. Effects are measured against 1 January 2025 (neutral start), like sanctions and blockades. Shortages: up to −5 growth points; grain
    shortage −30 approval at 100%; fuel shortage lowers land attack (−50% at a full oil shortage).
79. Land neighbours keep trading during a naval blockade; sea neighbours (e.g. China–Taiwan) do not.
80. The AI only bans grain exports (in a price spike, poorer exporters), never other resources; it lifts sanctions that starve it of oil,
    gas or grain (not on a war enemy). Countries with a new shortage seek a trade deal with a seller.
81. Mines / wells: a regional project only on a named deposit (+20% output there); countries without province data cannot build them yet.
82. Trade panel key **K**; the Resources map mode shows trade lines only for your country (top 10 partners by value).

## Stage 6 step 2: navy and air (7 Dec 2026)
Code: `game/src/sim/navair/` (new: types, zones, rules, index, ai), `game/src/ui/navair.ts` (new), hooks in `sim/military/{combat,map,ai}.ts`,
`sim/economy/{month,budget,types}.ts`, `sim/{state,tick,orders,index,input}.ts`, `map/MapView.ts`, `ui/{game,military,mapModes}.ts`, `main.ts`,
`styles.css`; `data/research.json` (navy & air techs now say what they do). Option `navy` (new games from the menu; old saves get it on Continue).
- **Sea zones:** 51 named seas (Java Sea, Strait of Malacca, Gulf of Mexico, Black Sea, Caspian (closed) ...). Each of the 458 sea links
  and every coastal province joins the nearest zone centre (estimated, hand-made centre list).
- **Starting forces:** 1 ship / aircraft point = US$1 billion a year of the Navy / Air force budget line (capped at 0.6% / 0.8% of GDP), split
  into 1–7 fleets and 1–8 air wings. USA 162 ship points in 7 fleets (3 forward: Philippine Sea, Persian Gulf, Mediterranean), China 53,
  Russia 13, UK 15, Indonesia 2 (2 fleets, 2 air wings), Cuba 0.5. All sizes are estimates from the budget, not real ship counts.
- **Navy:** fleets sail between zones (600 km/day x 1.4 detour), can stay in port (safe, but do not count). Naval supremacy = our side's
  share of the power in a zone (>= 60% ours, <= 40% enemy). **A land unit may cross a sea link only if the enemy does NOT have supremacy
  there** (landings, transport and sea supply); with our supremacy a landing loses 25% less to the sea-crossing penalty. Fleets at war in
  the same zone fight daily; at organisation 0.2 a fleet breaks off and sails home (counts as a won battle). **Blockade:** enemy supremacy
  off your coast cuts growth (up to -3 points a year) and tariffs (up to -80%), measured against the start (Ukraine's 2025 blockade is neutral).
- **Air:** wings defend home, fight for air superiority or strike over an enemy country (range 1,500 km, 2,400 with aerial refuelling; carriers
  let wings reach coasts where your fleets are) or patrol a sea zone (half power at sea). Air share over a country gives land combat
  up to +15% / -15% for both sides. Ground air defence (army + procurement money) and missile defence / EW techs shoot down 30% / 10%.
  Strikes cost enemy front divisions organisation and slow the bombed economy (up to -1.5 growth points).
- **Money and techs:** upkeep from the Navy / Air force lines; spare money slowly builds points (18 / 12 months of upkeep per point), too
  little money retires them; new fleets / wings can be ordered (paid from Procurement over 12 / 6 months). Navy techs +5–20% each,
  air techs +10–25%; no patrol boats = 70%, no modern jets = 60%.
- **AI:** in peace fleets go home and wings defend. At war: home waters first, then landing routes, then blockading enemy coasts, only
  where it can bring 1.5x the enemy's power; outmatched fleets stay in port. Wings: some defend when the enemy flies over home, the rest
  fight for the sky over the main enemy and switch to strikes at 65% share.
- **Screens:** fleet markers (ship icon) at sea zone centres and air wing markers (plane icon) above their bases, like unit chips (yours and
  countries at war always; others from a closer zoom). Click to select; right-click the sea to sail; with a wing selected right-click own land
  = move base, enemy land = air superiority, sea = naval patrol. Military panel has Army / Navy / Air force tabs (fleets with Port/Sail,
  seas with supremacy, commission a fleet; wings with mission and target selects, skies, build a wing). New "Sea & air" map mode (coasts by
  naval status, land by your air share, zone discs with names). Province panel: sea zone status and air share. Toasts for naval battles
  and blocked landings.
- Checks: tsc OK, **188 tests pass** (new tests/navair.test.ts: 15: zones, starting forces, supremacy, landing blocked without it, sea supply,
  naval battle, air bonus + air defence, missions, budget/building, blockade, AI, 10-year AI-only world, determinism + save/load + old saves,
  UI helpers), build OK. New `scripts/smoke-stage6-navy.cjs` (1366x768 and 1024x640): Indonesia Navy tab, click fleet, Sea & air mode,
  sail to the Arafura Sea, naval patrol mission; USA declares on Cuba, 6 divisions cross from Florida (US supremacy in the Gulf) and
  fight at Havana around day 80 with 3 air wings over Cuba; 0 console errors, 0 NaN/undefined, 0 overlaps. smoke-stage4/5/6 re-run at both sizes: all pass, 0 console errors (smoke-stage4 at 1366x768 once reported "the moved
  division did not leave its province": random seed, the division had come back after 6 months of fighting; passed on the re-run).
- 10-year AI check: Russia-Ukraine front stays in the same range as without navy/air (0–9 Ukrainian provinces held, seeds 1–2).
  Dev report: `npx tsx scripts/navy-report.ts <seed> <years>`.
- Screenshots: `screenshots/57-navy-panel.png`, `58-naval-map-fleet-selected.png`, `59-fleet-sailing.png`, `60-air-panel.png`,
  `61-usa-landing-cuba.png`, `62-usa-navy-tab.png` (+ `-1024x640` versions).
- **Next (done 7 Dec 2026):** Stage 6 step 3 = trade routes/resources (see above).

### Decisions to review (Stage 6 step 2, made without Nara, 7 Dec 2026)
66. Sea zones are 51 hand-placed sea centres; links and coasts join the nearest one. Rough at the edges (a few coasts sit in a
    neighbouring sea). Fleets sail straight between zone centres (x1.4 for going around land), no sea-lane map.
67. Strength comes from the budget (US$1 billion a year = 1 point), not real ship / aircraft counts (no such data in the game yet).
    Start sizes are capped at 0.6% (navy) and 0.8% (air) of GDP so war budgets (Ukraine 34% of GDP) do not give huge fleets.
68. Rule for landings: allowed unless the ENEMY has naval supremacy on that sea link (nobody's ships there = allowed). The landing itself
    stays slow (the Stage 4 rule): Florida to Havana takes about 80 days. **Nara: faster landings with your own supremacy?**
69. Air superiority is per country (its whole airspace), max +/-15% in land battles. Ukraine gets "Missile defence" as a 2025 start
    tech (Patriot systems delivered in 2023), so Russia does not rule Ukraine's sky (real situation: contested).
70. Blockade and bombing effects are measured against the start (neutral 1 Jan 2025), like occupation.
71. Outmatched AI fleets stay in port ("fleet in being") instead of fighting; the player's fleets only move when ordered.
72. The US keeps three forward fleets (Philippine Sea, Persian Gulf, Mediterranean) as their home ports.
73. Other countries' fleet and air markers show from a closer zoom than land units (many small navies would clutter the map).

## Stage 6 step 1: research (6 Dec 2026)
Stage 6 = research, navy and air, trade routes/resources, tutorial, hosting. This step: research only.
Code: `game/data/research.json` (new), `game/src/sim/research/` (new), `game/src/ui/research.ts` (new), small hooks in
`sim/economy/month.ts`, `sim/politics/approval.ts`, `sim/military/combat.ts`, `sim/tick.ts`, `sim/orders.ts`, `ui/game.ts`, `main.ts`, `styles.css`.
- **Tech tree:** 62 techs in 6 branches (Economy 10, Energy 10, Health & society 10, Digital & AI 11, Land 9, Navy & air 12),
  tiers 1–4 (120 / 300 / 650 / 1,300 RP). Each has prerequisites, a plain text, start rule and effects (growth, indicators,
  budget efficiency, stability, group approval, unemployment, RP bonus, division attack/defence, sea-crossing penalty).
  Navy & air techs say what they will unlock in the next step. Start on 1 Jan 2025 by GDP per person, research points or
  a country list (general knowledge, `verified: false`): USA 47, China 45, Germany/Japan 35, India 25, Indonesia 12, Nigeria 2.
- **Engine:** RP a month = design formula (30 × effective research spending^0.4) × (1 + tech bonus); one research slot +
  a queue (max 8); picking a tech with missing prerequisites queues them first; switching keeps progress; unused RP saved
  up to 6 months; catch-up discount up to −50% (full when countries with half of world GDP have it). AI picks by need
  (war → land techs, low energy/health → those branches) and cost, with a fixed per-country taste. Effects count only
  for techs gained in the game, with caps (growth +0.8, attack/defence +15%). Saved with the game; older saves get the
  2025 start techs. New games from the menu have research on; the engine default is off (old test worlds unchanged).
- **10-year AI run** (`npx tsx scripts/research-report.ts <seed> <years>`): USA/China finish the tree around 2034,
  Indonesia 12 → 27 techs, Nigeria 2 → 12; tech growth effect median +0.1, max +0.6 points; no NaN.
- **Research panel** (rail button "Research", key **N**): RP a month with a "why" (budget lines × weights, efficiency,
  formula, bonus, a Budget link), technologies count, current research with progress bar and ready date, Stop, queue
  with dates and remove; 6 branch tabs with counts; techs by tier with status (Had in 2025 / Researched / Researching /
  Queued), cost and catch-up %, months, missing prerequisites, short effects, a full tooltip, Research / Queue buttons.
  Toast when research finishes. Rail buttons are a bit smaller on laptop screens so ten fit above the zoom buttons.
- Checks: `npx tsc --noEmit` OK, **173 tests pass** (new tests/research.test.ts: 13), `npm run build` OK; smoke-stage5 and
  new `scripts/smoke-stage6.cjs` at 1366x768 and 1024x640: 0 console errors, 0 NaN/undefined, 0 overlaps (Indonesia:
  Cheap solar power done in ~5 months, Disease surveillance next; 156 techs finished worldwide in the year).
- Screenshots: `screenshots/53-research-panel.png`, `54-research-picked-tooltip.png`, `55-research-after-year.png`,
  `56-research-navy-air.png` (+ `-1024x640` versions).
- **Next:** Stage 6 step 2 = navy and air (uses the Navy & air techs), then trade routes/resources, tutorial, hosting.

### Decisions to review (Stage 6 step 1, made without Nara, 6 Dec 2026)
59. One research slot plus a queue (not two slots): simpler to read; RP is not split.
60. Tech costs 120 / 300 / 650 / 1,300 RP (design said 600 / 1,500 / 3,000, which with the real RP numbers would take
    Indonesia ~4 years per tier-1 tech). Pace now: Indonesia ~2 techs a year at the start budget (more with more research
    money); the USA finishes the tree in about 10 years. **Nara: faster or slower?**
61. Catch-up discount grows smoothly: −50% × (share of world GDP that has it ÷ 50%), not all-or-nothing.
62. Neutral start: techs a country had in 2025 give no effect (the real 2025 numbers already include them); only new
    techs help. Start lists are general knowledge (e.g. Indonesia has digital payments, geothermal, 4th-gen jets).
63. Effects are small and capped: each tech ≤ +0.15 growth points, ≤ +6 on an indicator, ≤ +6% attack/defence; totals
    capped (growth +0.8, research +40%, attack/defence +15%, efficiency +0.06). Some techs cost jobs (automation, AI:
    unemployment +0.2, workers' approval −1).
64. Unused RP is saved for up to 6 months when nothing is being researched (so forgetting to pick is not a big loss).
65. Research panel key **N** (R is Diplomacy). AI countries do not send news about their techs; only yours get a toast.

## Stage 5 step 4: fixes (6 Dec 2026) — Stage 5 done
From `test-report-stage5.md` (5 major, 14 minor). Code: `sim/military/war.ts`, `sim/diplomacy/{ai,proposals,relations,power,rules}.ts`,
`data/diplomacy.json`, `ui/{diplomacy,military,game}.ts`, `styles.css`. New tests: `tests/stage5-fixes.test.ts` (15).
- **M1 peace:** the AI weighs land it holds (incl. land held before 2025, like Crimea), war score, weariness and a
  180-day minimum. Russia now refuses white peace, ceasefire and "take occupied" from Ukraine on day 1; a weary
  Russia takes a ceasefire but still will not hand back land at an even score. Attackers don't drop a fresh war.
- **M2 pacts:** need relations +50, a reason (shared rival/bloc/partner, or protection from our own threat), a
  score above 0; an open case for war counts −20. Signing: +5 now, pact part grows to +30 over a year (not +60).
- **M3:** no war or justification against a pact partner, military ally or fellow EU member ("end the pact first";
  ending costs −20 with them, −10 with their allies). War panel no longer lists them; card button disabled with why.
- **M4 AI wars:** none before 2027; great powers ×0.25, democracies ×0.25 and only against old rivals; cautious
  leaders hold back; random target among valid ones; EU membership with a nuclear member deters; Russia now a
  partner of Cuba and Venezuela (deters the USA). Attack on an EU/alliance member: partners −20 relations, non-allies
  sanction (80%). The AI counts a human ally at 25% (may decline), so a call to arms can happen.
- **M5:** Russia–Ukraine rivalry −50 (lasting) + "occupied land (frozen conflict)" −30 outside war. After the
  ceasefire Russia–Ukraine stays at −88…−100. Card shows "Frozen conflict · ceasefire since … · they hold N".
- **Minors fixed:** m1 (all answers of the day on the card), m2 (map-mode bar fits at 1366/1024), m3 (call to arms
  / peace offer: toast, pause, War panel opens), m4 (truce blocks a new case), m5 (forgotten war: white peace offer
  every 6 months), m6 (justified war −10 everyone, −30 their friends), m7 (protection credit), m8 (size in hint),
  m10 (take-occupied text), m11 (diplomats at max hint), m12 (no AI trade deals inside the EU), m13 (pact reason),
  m14 (allies no threat). **Left:** m9 (list opens biggest province), m12 India+Kosovo, "threatened" count still ~137
  (non-allied strong neighbours), Guyana/W. Sahara have no army so those wars end fast (decision 44).
- **10-year AI runs (seeds 1–5):** VEN→GUY 2030 | MAR→ESH 2031 | none | RUS→GEO 2030 | none. Russia–Ukraine
  ends 2027–2029 (ceasefire; seed 1 Ukraine cedes occupied land 2027); Israel–Hamas ceasefire 2026–2031.
  Pacts: CHN+PAK, CUB+RUS, ISR+USA, DZA+EGY/ESH, BTN/NPL+IND, plus odd IND+TWN (2/5), ETH+IND (1/5).
- Checks: `npx tsc --noEmit` OK, **160 tests pass**, `npm run build` OK, smoke-stage4 and smoke-stage5 (1366x768,
  1024x640): 0 console errors, 0 problems.
- **Next:** Nara plays a test game; Stage 6 per design. Open: decisions 52–58.

### Decisions to review (Stage 5 step 4 fixes, made without Nara, 6 Dec 2026)
52. Peace: an AI never hands back held land in its first 180 days unless losing by 50; later only when losing by
    max(25, 0.8 × land value) (weary: max(10, 0.5 ×)). Ceasefire accepted by the side holding land only when weary,
    or after 180 days when its score is below 0.
53. Pacts: relations ≥ +50 (else −30), a reason (else −25), yes only above 0; pact relation part 30 over 12 months.
54. EU counts as a "close union": members cannot attack each other, and a nuclear member (France) deters attacks.
55. AI wars: first possible Jan 2027; justify chance 5% × aggression × (1 − 0.9 × caution) × 0.25 for democracies
    × 0.25 for nuclear powers; relations needed ≤ −40 (was −50). Result: 0–1 new wars per 10 years, all different.
56. New partners Russia–Cuba (30) and Russia–Venezuela (25); partner deterrence from 25 (was 30); Russia–Ukraine
    rivalry −50. General knowledge, `verified: false`, source notes in `data/diplomacy.json`.
57. Frozen conflict: −30 relations while one holds the other's land outside a war; the player gets the same 5-year
    truce as the AI (no new case for war).
58. A justified war costs −10 relations with everyone and −30 with the target's friends (relations ≥ 40); an
    unjustified one still −30 with everyone.

## Stage 5 step 2 done (6 Dec 2026): diplomacy SCREENS
Code: `game/src/ui/diplomacy.ts` (new), small changes in `game.ts`, `military.ts`, `mapModes.ts`, `main.ts`, `styles.css`.
- **Diplomacy panel** (rail button / key **R**): diplomats used, trade deals, growth effect (with why); answers to
  your proposals (with why); relations list (all countries, sort Best/Worst/A–Z, filter neighbours/treaties/
  unfriendly, search; coloured chips and tags Ally/Pact/Trade/Sanctioned/War/Diplomats; click opens the card);
  your treaties, blocs, sanctions both ways; diplomats at work (Recall); war justifications with progress
  (yours and cases against you); world diplomacy news (only-about-you filter).
- **Country card**: click any other country on the map (or a list row). Relation with a "why" tooltip, links
  (pact, alliance, blocs, trade deal, sanctions, war, justification bars), the last answer with its why, and
  buttons: improve relations / recall, propose defence pact, propose trade deal, ask to lift their sanctions,
  impose / lift sanctions, justify war (with reason), declare war, end pact / end trade deal. Proposals show
  "They would say yes/no (score)" with the AI's why before sending. Disabled buttons say why next to them.
- **War without justification**: a warning dialog with all costs (approval −20, stability −10, relations −30
  with everyone and −40 with their allies, who joins); needs "Declare war anyway". Also used by the War panel.
- **Diplomacy map mode**: red–grey–green by relation to you; you gold; allies blue; at war dark red; sanctions
  purple stripes, trade deals teal stripes; map tooltip shows "Relations with you".
- **News**: toasts for answers and sanctions on you; the world ticker shows AI wars, peace/ceasefires, pacts
  and sanctions (click opens the Diplomacy panel). **Ceasefire** added to the player's peace dialog.
- Checks: `npx tsc --noEmit` OK, **145 tests pass** (new tests/diplomacy-ui.test.ts: 5), `npm run build` OK,
  `scripts/smoke-stage5.cjs` at 1366x768 and 1024x640: 0 console errors, 0 NaN/undefined, 0 overlaps
  (Indonesia: diplomats to Australia, trade deal with Singapore accepted, sanctions on North Korea,
  justification on Papua New Guinea, warning dialog, map mode, one year at speed 5 ≈ 25 s). smoke-stage4 still OK.
- Screenshots: `screenshots/25-diplomacy-panel.png`, `26-country-card.png`, `27-proposal-answer.png`,
  `28-declare-warning.png`, `29-diplomacy-map.png`, `30-diplomacy-after-year.png`, `31-card-and-panel.png`
  (+ `-1024x640` versions).
- **Next:** game-tester + game-designer review of Stage 5 (balance: decisions 30–42; AI proposals to the player).

## Stage 5 step 1 done (6 Dec 2026): diplomacy + AI ENGINE (simulation + tests, no screens yet)
Design: design.md §3.5, §3.8. Code: `game/src/sim/diplomacy/` (types, rules, relations, power, economy,
proposals, ai, hooks, orders, index). Start data: `game/data/diplomacy.json` (40 rivalries, 14 informal
partners, 9 sanctions regimes in force on 1 Jan 2025 = 196 country pairs; general knowledge, `verified: false`).
- **Relations** −100…100 with a "why" list that adds up: blocs (design), rivalry/partner, government type,
  trade deal, sanctions, at war / same side, plus a fading part (recent events, 1 point a month). Rivals
  have random **border incidents** (relations dip, then fade back).
- **Alliances:** NATO etc. from blocs.json as before; new **defence pacts** can be made in the game and pull
  the ally into a defensive war (AI joins, the player gets a call to arms; Stage 4 code).
- **Trade deals** (+0.2 growth scaled by partner size, max +1, −3% tariff revenue each) and **sanctions**
  (target −4 × sanctioning share of world GDP, sanctioner ≈ −0.1, tariff revenue down) in the economy as a
  new growth term "Trade deals and sanctions", measured against 1 Jan 2025 (neutral start).
- **War justification** as in Stage 4 (90 days); now also −10 relations with the target; unjustified wars cost
  as the design says. New peace deal **ceasefire** (lines frozen, occupied land stays occupied).
- **AI nations:** personality from `aiSeed`; threat score (§3.8); quarterly defence/tax steering after the
  autopilot; alliance seeking; relation efforts; sanctions (also on attackers of their friends); trade deals;
  answers to proposals with a "why"; **rare wars** (bad relations, power > 1.8×, justification first, no
  nuclear target, no nuclear-armed or great-power protector, max one AI war a year worldwide, truce after
  peace); **peace** by war weariness (ceasefire) or by a clear win.
- **Player orders:** `improve_relations`, `propose` (alliance / trade_deal / lift_sanctions; answer +
  terms in `state.diplomacy.answers`), `end_treaty`, `impose_sanctions`, `lift_sanctions`; `justify_war`,
  `declare_war`, `offer_peace` (now also `ceasefire`) from Stage 4.
- **Saves:** `state.diplomacy` is part of the saved game; Continue on an older save switches diplomacy on.
  New games from the menu have it on (`options.diplomacy`); the engine default is off so the old Stage 2–4
  test worlds stay unchanged.
- **10-year AI-only runs** (`npx tsx scripts/diplo-report.ts <seed> <years>`, ~8 s):
  - seed 1: 3 new wars — Venezuela→Guyana (Feb 2031), Türkiye→Cyprus (Feb 2032), Russia→Georgia (Mar 2033);
    each ended within 2–4 months with the attacker keeping the provinces it held.
  - seed 2: no new wars. seed 3: USA→Cuba (Aug 2025), Israel→Syria (Jul 2029, ceasefire 2031),
    Russia→Georgia (Oct 2033).
  - Starting wars: Russia–Ukraine ends in a **ceasefire** Dec 2026–Feb 2027 (Russia keeps holding Crimea,
    Sevastopol, Luhansk and what it took; Ukraine still owns them on paper); Israel–Hamas ceasefire in 2026
    (Gaza stays Israeli-held). Kyiv never falls.
  - 50–70 trade deals, 3–7 game-made defence pacts (e.g. USA+Israel, USA+Guyana, Algeria+Western Sahara),
    1–13 new sanctions; diplomacy growth effects between −1.1 and +0.8 points.
- Checks: `npx tsc --noEmit` OK, **140 tests pass** (new tests/diplomacy.test.ts: 12 — relations + parts add
  up, start sanctions + neutral start, deterrence, good/bad proposals with why, relation efforts + slots,
  pact call-to-arms (AI and player), sanctions cut growth/tariffs, justification cost + weary ceasefire, AI
  defence steering at war, determinism, save/load + old saves, 10-year AI-only world), `npm run build` OK,
  smoke-stage4 still 0 console errors / 0 problems.
- **Next:** Stage 5 step 2 = screens (Diplomacy panel: relations with why, proposals with the answer's why,
  sanctions, trade deals, map mode for relations; ceasefire in the peace dialog), then game-tester and
  game-designer balance review. **Open questions for Nara:** see decisions 37 (starting wars end in a
  ceasefire ~2027) and 35 (how often the AI should start wars).

### Decisions to review (Stage 5, made without Nara, 6 Dec 2026)
28. Diplomacy is a game option (`options.diplomacy`): on for new games and for loaded older saves; off by
    default in the engine so the existing Stage 2–4 tests keep their pure baselines (same pattern as before).
29. Start data `data/diplomacy.json` is from general knowledge (not verified): rivalries (e.g. India–Pakistan
    −60, Venezuela–Guyana −50), informal partners (e.g. USA–Taiwan 30, Türkiye–Northern Cyprus 50) and
    sanctions regimes (Russia, Belarus, Iran, North Korea, Syria, Venezuela, Cuba, Myanmar, Nicaragua);
    "EU" = every EU member. data-researcher should check it.
30. Relation parts: government both free democracies +10, both not +5, mixed −5 (the 24 "not competitive"
    countries count as not democracies); trade deal +15 (over 12 months); sanctions −25 each way (over
    3 months); at war −60; same side +15. Shared political blocs (SCO, AU, Arab League) give +25 as the
    design says, which softens India–Pakistan to −25 and Morocco–Algeria: worth a design look.
31. Border incidents: each rival pair has a 4% chance a month of a −10…−25 dip (fades 1 point a month).
32. Trade deal growth scales with the partner's size: 0.2 × min(1, 4 × partner GDP / own GDP), max +1 in
    total, phased in over 12 months; each deal costs 3% of tariff revenue.
33. Sanctions: design formula measured against the start, phased in over 6 months; sanctioner cost
    0.1 × min(1, 3 × target GDP / own GDP), max 0.5 points; target loses 50% × (change in sanctioning
    share of world GDP) of its tariff revenue; sanctions end a trade deal; an AI target at least 30% of the
    sanctioner's size answers with its own sanctions.
34. Building a justification costs −10 relations with the target; an unused justification expires one year
    after it is ready.
35. AI war rule (design §3.8 plus my numbers): relations ≤ −50; power ratio > 1.8 counting half the power of
    the target's defensive allies; no nuclear target; no nuclear-armed defensive ally; no protector partner
    (nuclear or stronger, partner value ≥ 30); attacker not already at war, stability ≥ 25, main score ≥ 30,
    deficit ≤ 8%; monthly chance 3% × aggression (× 0.3 for free democracies); at most one AI war a year
    worldwide; none while world tension > 40; 5-year truce after a peace; targets only land/sea neighbours.
    Result: 0–3 new wars per 10 years.
36. Personality from `aiSeed`: aggression = product of two random numbers (most countries low); caution is
    stored but not used yet.
37. **Peace by exhaustion:** new deal "ceasefire" (lines frozen, owners unchanged, like Crimea at the start).
    Weariness per war: +1 a month, + casualties (max 3), + 3 × share of own GDP occupied, + 1 if the main score
    is below 30; tired at 48 + 36 × aggression. A tired AI leader offers a ceasefire (white peace if nobody
    holds land); a tired AI accepts more (white peace up to score 50; losing deals if −score ≥ 0.4 × value − 10).
    A winner (score ≥ 50, war ≥ 6 months) demands the land it holds. So Russia–Ukraine and Israel–Hamas end
    in ceasefires around late 2026–early 2027.
38. AI defence pacts: only threatened countries without allies (threat ≥ 1.5 from a hostile neighbour), 3% a
    month; the partner judges with terms (relations/2, −25 commitment, −50 if at war, risk of facing the rival,
    −40 if the rival is nuclear-armed, −15 far away, −20 if friendly with the rival, + strength, ±5 government,
    −5 per pact). Otherwise the AI sends diplomats to the strongest friendly power. Some results look odd
    (Ethiopia+India); game-designer to review.
39. AI sanctions: economies ≥ 1% of world GDP on countries at relations ≤ −70 (without sanctions), 3% a
    month; friends of an attacked country sanction the attacker (70% unjustified / 30% justified, × 0.4 for
    non-democracies). Lifting: game-made after 2 years once relations ≥ −40; start regimes only at ≥ +20.
40. AI trade deals: 0.4% chance a month per country, max 4 per AI country, partners among neighbours and
    the top-25 economies, relations ≥ 25, both sides must accept.
41. AI budget steering (quarterly, after the autopilot): army and procurement lines +10% a quarter up to 1.5×
    start at war, 1.25× when threatened; back down 5% a quarter when calm; VAT −0.5 pt if unpopular with room
    in the budget (down to start − 2); corporate tax +0.5 pt in a debt crisis (> 120% GDP, up to start + 5).
42. Improve relations: 2 + diplomacy indicator / 25 diplomats (usually 4); +3 points a month at indicator 50;
    the fading part stops at +40; no money cost yet.
43. AI countries do not send proposals to the player yet (screens first). Game-made pacts can be ended;
    start blocs (NATO etc.) cannot be left yet. Guarantees are not in the design and were not built.
44. Taiwan, Kosovo, Guyana, Somaliland, Western Sahara and Northern Cyprus have no divisions (armed forces
    missing or under 5,000 in the data), so their military power is 0; Taiwan's missing forces are a data gap.

### Decisions to review (Stage 5 step 2 screens, made without Nara, 6 Dec 2026)
45. The Diplomacy panel uses key **R** (D already pans the map).
46. The country card sits in the province panel (above the province numbers) for every country but yours;
    opening a country from the list selects its biggest province by GDP.
47. Proposals preview the answer with the exact AI rule ("They would say yes/no"); the real answer comes the
    next game day (orders queue like every other action), so it can differ if something changed meanwhile.
48. A justified war is declared at once (as in the War panel); a war without a ready justification always
    shows the warning dialog first, from the card and from the War panel.
49. Map mode: military allies (incl. NATO-type blocs) blue, sanctions either way purple stripes, trade deals
    teal stripes; relation colour ramp red (−100) – grey (0) – green (+100).
50. Ceasefire is now offered in the player's peace dialog (lines frozen; likely answer by the same AI rule).
51. AI countries still do not send proposals to the player (decision 43), so "incoming" shows answers to
    your proposals, sanctions on you and world diplomacy news; leaving start blocs is shown disabled with why.

## ✅ Stage 4 done (6 Dec 2026): land war
**Playtest fixes (test-report-stage4.md): 2 major + 7 minor, all fixed.**
- **Sea links (major):** new rule in `scripts/build-military-map.ts`: coasts on different land masses
  ≤ 250 km apart are linked (nearest first, max 6 per province and 2 per province and other country;
  ≤ 60 km always), plus curated straits on the same land mass (Gibraltar, Bab-el-Mandeb, Hormuz, Tiran,
  Otranto), islands of one country ≤ 350 km, and countries with no foreign link get their nearest one
  ≤ 600 km. 458 sea links (was 186). Florida–Havana/Matanzas, Dover strait, Japan–Korea, Taiwan–China,
  Malacca strait all exist. Only Marshall Islands and Nauru have no foreign link (too remote).
- **Player auto-defend (major), on by default**, checkbox in the Military panel (order `set_auto_defend`):
  idle divisions away from the front move to own provinces next to the enemy (same logic as the AI's
  defence, max 85% of the army, keeps 15% in the capital, sends no more than needed), and win back the
  player's own occupied land when strong enough. Red toast + red badge "Under attack: X" / "Province
  lost: X" (click opens the War panel).
- **Balance:** home-soil defence +20%, forts only help the owner's side (not an occupier), supply over a
  sea hop 0.6 (was 0.8), the AI does not advance where its supply is below 25% (no deep raids), ships
  move divisions 3x faster between friendly ports (a landing on enemy coast stays slow).
  Indonesia vs Malaysia (the playtest): with auto-defend Indonesia never loses a Java province in a year
  and only a few provinces at a time (was 12).
- **Ukraine front alive:** offensive windows (each side, 25 days every 120, seeded): the AI attacks at a
  1.2 power ratio and concentrates divisions from all neighbouring fronts on one target. A side holding
  all its war goals may push into ONE province beyond them. AI-vs-AI over 3 years: battles every
  quarter, Ukraine loses 0–8 of 27 provinces at a time, Kyiv never falls.
- Crimea: no Ukrainian division starts in Russian-held provinces. Military panel cards fixed (177k /
  445k). "No route" now says why (war starts tomorrow / not at war / justification ready in N days /
  no land or short sea route). Peace terms costing the player ≥ 10% of GDP are red, say "You give up 12
  provinces ($708B GDP, 48% of your economy)" and need a second click. Unit chips sit centred below the
  province name. Declare-war costs hidden when already at war.
- Checks: tsc, **128 tests** (new tests/stage4-fixes.test.ts: 7), build OK, smoke-stage2, -3, -4: 0
  console errors, 0 NaN, 0 problems. Fixed a badge bug found by smoke-stage2 (the new war badge was
  picked up as the report badge).
- **Next: Stage 5 (diplomacy + AI).** Still open: a real school-laptop frame-rate check.

**Step 1 done (5 Dec 2026): the war ENGINE** (simulation + tests, no screens yet). Design: design.md §3.6.
Code: `game/src/sim/military/` (types, rules, map, combat, war, setup, ai, orders, index).
- **Province graph** `public/data/military-map.json` (115 KB, `npx tsx scripts/build-military-map.ts`):
  5,810 land links, 186 sea links (naval crossing −50%), Kerch bridge, capital provinces, terrain
  (estimated). Every province reaches its capital inside its own country except real exclaves/far
  islands (Kaliningrad, Alaska, Hawaii, Gaza, Sabah/Sarawak, overseas territories...).
- **Armies:** 1,824 divisions worldwide (armed forces / 15,000), 5 unit types, manpower from the
  conscription law, upkeep from Army + Procurement lines, recruiting = order (months, money, manpower).
- **Combat** daily: terrain, dig-in, forts, supply from the capital, equipment, organisation, retreat,
  casualties -> manpower and approval. **Occupation:** controller, tax loss/gain, resistance, revolts.
- **War and peace:** justify (90 days, reason) / declare (approval, stability, relations matrix),
  defensive alliances join, nuclear capitals protected, war score, white peace / take occupied /
  reparations, AI accepts by score and asks for peace below −40. AI never declares new wars.
- **Starting wars have fronts** (Russia–Ukraine, Israel–Hamas); Sudan/Myanmar stay economic only.
  10 years, seeds 1–3: no war ends; the Russia–Ukraine front moves only inside the eastern/southern
  oblasts; Kyiv, Lviv, Moscow never fall.
- **New orders:** `recruit`, `move_division`, `justify_war`, `declare_war`, `offer_peace`, `answer_offer`.
  Player gets peace offers and calls to arms in `state.military.offers` (expire after 30 days).
- Checks: tsc, **121 tests** (new tests/military.test.ts: 13 — graph symmetric + reachable, stronger /
  dug-in side wins, terrain, supply, occupation + tax, justified war + peace, unjustified war + allies +
  nuclear capital, AI peace below −40, starting fronts, 10-year all-countries run, determinism), build
  OK (dist 4.0 MB). Old economy/politics tests unchanged (they run without the war map).
  Dev report: `npx tsx scripts/war-report.ts <seed> <years>`.
**Step 2 done (5 Dec 2026): the war SCREENS.** Every action is an order in the queue.
- **Units on the map:** one PixiJS chip per country per province (count + country colour; your chips
  have a gold edge). Your chips and those of countries at war show at every zoom, the rest from zoom 3.
  Click a chip (Shift = add) or Shift + drag a box to select; right-click a province to move (the path
  is drawn); red battle markers on provinces in combat. Esc clears the selection.
- **Military panel (M):** manpower, divisions, readiness and funding, defence-budget link, recruit
  (type, place, cost, months), units in training, division list (strength, organisation, equipment).
- **War panel (W):** wars with war score bar, provinces held each way, battles won/lost, casualties;
  allies; offers to you (accept/decline); Justify war (target + reason, 90-day progress bar); Declare
  war with the approval/stability/relations cost and the allies who will join. **Propose peace** dialog:
  white peace / take occupied / reparations, each with "Likely accepted/refused" (same rule as the AI).
- **Military map mode** (controllers, occupied stripes, fronts in red, others dimmed); the political map
  now shows live occupation stripes. Province panel: units there, terrain (estimated), your supply,
  resistance/forts. Battle-result toasts, peace toasts, refused-order toasts, war news in the news line.
- Save/load: the military state is part of the saved game (checked: identical after Continue).
- Checks: tsc, 121 tests, build OK. New `scripts/smoke-stage4.cjs` (Ukraine 6 months: chip click
  select, right-click move, recruit, War panel shows Russia; Indonesia: justify Timor-Leste, declare,
  occupy Bobonaro, peace "take occupied" accepted as predicted; Save + Continue). Screenshots
  `21-military-map.png`, `22-war-panel.png`, `23-peace.png`.
  Results (1366x768 and 1024x640): 0 console errors, no NaN/undefined, no overlaps (rail is compact on
  short screens), the moved division arrived, peace answer matched the dialog's prediction, military state
  identical after Continue. Old smoke-stage2 and smoke-stage3 still pass. Frame time with unit chips on
  the test machine (software graphics, no GPU): ~83 ms vs ~79 ms without chips, so the chips cost little;
  the slowness itself is the GPU-less test machine. Still to check on a real school laptop.
- **Next:** game-tester playtest of the war screens; then step 3 (balance with game-designer).

### Decisions to review (Stage 4, made without Nara, 5–6 Dec 2026)
1. **Donetsk is contested** (Ukraine holds it, 6 Russian divisions fight inside); Luhansk, Crimea and
   Sevastopol are Russian-held; Zaporizhzhia and Kherson stay Ukrainian-held (their regional capitals
   were Ukrainian on 1 Jan 2025). Kursk stays Russian-held (Ukraine's incursion is not modelled).
2. **Gaza starts Israeli-held** with resistance 60; Hamas is resistance, not divisions (data has 0
   armed forces for Palestine). Israel may only attack Gaza; the West Bank is not a target.
3. **Sudan and Myanmar civil wars stay economic only** (no rebel faction yet; Stage 5).
4. **Stabilisers for the starting wars:** fort levels (Donetsk/Zaporizhzhia/Kherson/Kharkiv/Sumy/
   Luhansk/Crimea 3, others 1–2), limited war goals (Russia only the 5 front oblasts + Crimea; Ukraine
   only its own land), war score counts only changes since 1 Jan 2025, North Korea commits only 2%.
5. Russia sends 50% of its divisions to the front, Ukraine 90% (AI commit shares, estimates).
6. **Terrain is estimated** (no elevation data); marsh only from a short name list; no river crossings.
7. Unit stats, starting army mix, quality from spending per soldier, front attrition 0.1%/day, supply
   loss per 100 km, resistance numbers, casualty-approval formula: all my estimates (game-designer
   to review). Battles last days to weeks; casualties ~15–25k/month Russia, ~10–17k Ukraine.
8. Countries with no defence budget in the data (Costa Rica, Panama...) pay army upkeep as if 0.5% GDP.
9. Same-owner islands up to **350 km** apart are linked by sea (so Indonesia's islands connect).
10. **Relations stored as a sparse matrix** (base from blocs + changes), not a full 200×200 table.
11. A player who is called to arms by an ally gets an offer (AI allies join automatically); declining
    costs −30 relations with that ally. Unanswered offers expire after 30 days (declined).
12. "Total mobilisation 5%" from the design is not a law level yet (laws.json has 3 levels).
13. After peace, divisions left in foreign land walk home (teleported to the capital if no route).
14. Occupier tax: 10% of an estimated 15%-of-GDP tax take, times (1 − resistance).
15. The new 10-year war test checks sums, NaN, approval range and growth −5…+9 for countries not at
    war; the three old economy 10-year runs stay without the war map (pure economy baseline).
16. (step 2) **W now opens the War panel**, so W no longer pans the map up in the game (arrow keys and
    A/S/D still pan; W still pans on the country picker).
17. **Box select is Shift + drag** (plain drag still pans the map). Esc clears the selection first.
18. Unit chips group all divisions of one country in a province (no single-division counters);
    other countries' chips appear from zoom level 3 (about one country fills the screen).
19. Country borders on the map are not redrawn when a peace deal moves a province (the colour and
    the owner change; the thick border line stays where it was). Fix later if it looks wrong.
20. The peace dialog's "Likely accepted/refused" uses exactly the AI's rule, so it is always right
    unless the war changes before the next day. The answer arrives the next game day as a toast.
21. A small battle log was added to the engine state (`military.log`, last 60 battles) only for the
    toasts and news; the simulation does not read it.
22. (fixes) Sea-link numbers: 250 km between land masses, cap 6 per province / 2 per other country,
    600 km for isolated countries; straits list is mine. Marshall Islands and Nauru stay unreachable.
23. Auto-defend is ON by default for the player; it moves idle divisions even if the player parked them
    on purpose (switch it off to stop that). It never attacks foreign land and never launches the big
    concentrated offensives (the player decides those); it does retake the player's own land.
24. Balance numbers (all estimates): home defence +20%, sea supply hop 0.6, AI min supply 25% to advance,
    sea transport 3x speed, offensive windows 25 of every 120 days at ratio 1.2, one province beyond war
    goals. Forts now only help the owner's side.
25. A passive player Ukraine (no recruiting) still slowly loses divisions to Russia (about 0–6 in 6
    months); the AI Ukraine recruits. The Russian side stops once it holds its goals + 1 province, so
    with a passive player the front can go quiet; AI-vs-AI it stays active.
26. Peace warning threshold: ≥ 10% of the player's GDP. Losing reparations (2% GDP x 5 years = 10%)
    therefore always shows the red warning.
27. smoke-stage4's "recruited division" check now looks for a new division id (divisions can die now).

## ✅ Stage 3 done (5 Dec 2026): politics
Elections (172 democracies), 12 laws, 60 events with popups, Politics (G) and Laws (L) panels, election
result popup, world news ticker; all saved. The game-tester's playtest (test-report-stage3.md) found
1 major + 6 minor bugs; **all fixed**:
- **B1 (major):** the election result popup stopped after ~2 years (news list capped at 120). News items
  now carry a never-reused number (`seq`), and the UI tracks that, not the list length.
- B2: a new leader after a lost election is named after the winning party, e.g. "President (PDI-P)", with
  the party marked "(estimated)". Main opposition parties for 7 countries in `data/elections.json`
  (`opposition`), else "Opposition alliance" (presidential) / "Opposition coalition" (parliamentary).
- B3: month-only historical dates show "May 2025".
- B4: the mudik event only fires in the month before Eid al-Fitr (`data/eid.json`, approximate dates
  2025–2035, new event condition `eidMonth`).
- B5: "X and Y take office"; no repeated "Ghana: new President" after the news line.
- B6: 24 electoral autocracies (Belarus, Russia, Venezuela...) hold elections the ruling side always wins
  (`competitive: false` in elections.json).
- B7: "Decide later" is saved with the event, so after Continue it comes back as the badge.
- Checks: tsc, **108 tests** (new tests/stage3-fixes.test.ts: 7, incl. the news-cap regression), build,
  smoke-stage2 and smoke-stage3: 0 console errors, 0 NaN, 0 problems.
- **Next: Stage 4 (land war).** Still open from the playtest notes: groups all start at the same approval;
  Australia's May 2025 election is random even with historical events on.

### Stage 3 build log
**Step 2 done: the politics SCREENS** (every action is an order: `choose_event_option`, `set_law`).
- **Event popup:** title, text, 2–3 options with effects in words ("Workers +2, Deficit +0.02% GDP (once)").
  The game pauses while it is open and resumes after the choice. "Decide later" / Esc closes it and a red
  badge "Decision needed: ..." stays at the top until you open it again (advisers choose after 30 days).
- **Laws panel (key L):** 12 laws, current level, the other levels with their effects (compared with now),
  cost of a change, phase-in and lock times, a progress bar while phasing in, "Locked N mo" badge.
- **Politics panel (key G):** government type, leader + party + since, approval/stability, next election
  with countdown and win chance "if held today", approval by group, political history (world, or "only
  my country"). Top-bar leader name updates after a change.
- **Election result popup** for your country (won / lost, the new leader takes over, you keep playing),
  and a one-line **World news** ticker above the map modes (click = Politics panel).
- **New game:** "Historical events" checkbox in the country card, off by default. Saves already hold all
  politics state; new `politics.news` list (last 120 elections/leader changes) is saved too.
- Checks: tsc, build, **101 tests** (new tests/politics-ui.test.ts: 5), smoke `scripts/smoke-stage3.cjs`
  (Indonesia 2 years at speed 5, every event answered, one law changed, forced election, save + Continue):
  0 console errors, 0 NaN/undefined, 0 overlaps at 1366x768 and 1024x640. Stage 2 smoke still passes.
  Screenshots 16-event-popup, 17-laws, 18-politics, 19-election.
- **Next:** game-tester playtest of Stage 3 (balance of events and elections), then war (Stage 4).

**Step 1 done: the politics ENGINE** (simulation + tests, no screens yet). Design: design.md §3.16.
- Elections for all 172 democracies (AI countries too): `game/data/elections.json` (39 real dates as known
  on 1 Jan 2025, the rest estimated by government type; built by `game/scripts/build-elections.py`).
  Incumbent win chance `1/(1+e^(−(A−48)/6))`. Losing = new leader ("New Prime Minister of Australia",
  party from the two main parties where known), one law shifted, honeymoon towards 55.
- Non-democracies: no elections; new events "Unrest spreads" (stability < 30) and "Government in crisis"
  (< 15, may bring a new leader) in `game/data/events/politics.json`.
- 12 laws, 3–4 levels each (`game/data/laws.json`), start levels estimated by government type / income /
  a short country list. Change = order `set_law`: costs stability/approval at once, phases in over months,
  then locked (cooldown).
- Events engine: loads all 60 events, monthly triggers with MTTH, cooldowns, max 4/year player, 2/year AI;
  player gets a pending event (answer = order `choose_event_option`, auto-choice after 30 days); AI picks
  by weight. Historical events off by default (setting `historicalEvents`).
- Balance: oil-state stability cushion (economy-rules.json `stability.rentierCushion`): Qatar now 74 → ~64
  over 10 years (was 57); Libya 17 → ~10 (was 3).
- Checks: `npx tsc --noEmit`, **96 tests pass** (new tests/politics.test.ts: 13), `npm run build` OK.
  10 years, 200 countries, seed 1: ~380 elections, ~165 leader changes, ~220 events a year in total, no NaN.
  Dev report: `npx tsx scripts/politics-report.ts <seed>`.
- The old economy 10-year tests now run with politics **off** (pure economy baseline); the new test
  runs it on.
- **Next:** Stage 3 step 2 = screens (event popup with pause, laws panel, election news/results, leader
  in the top bar), then the game-tester. Then war (Stage 4).

### Decisions to review (made without Nara, 5 Dec 2026)
1. At most **4 events a year** for the player, 2 for AI countries (events.md default).
2. **Historical events off** by default (new-game setting).
3. **Oil-state softening:** resource-rich countries offset up to half of their stability loss
   (full at 25% of GDP in resource rents). Qatar −10 instead of −17 over 10 years.
4. **Kiribati data check still pending** (IMF revenue/spending gap vs balance; debt climbs to ~144%).
5. Election dates = the schedule **as known on 1 Jan 2025** (e.g. Canada Oct 2025, not the snap April
   2025 vote; Netherlands 2028). 133 of 172 democracies have estimated dates/terms.
6. War on own soil or civil war **postpones elections** by a year (Ukraine, Palestine).
7. A losing **player** keeps playing; the new government's policy shift is only *promised* to the player
   (AI countries apply it). Election losers in constitutional monarchies are replaced by a "Prime Minister".
8. All **law start levels are estimates** (government type, income group, ~30 countries for conscription).
   "Religion and state" has no good/bad level: changing it only costs stability and mood.
9. In the 10-year politics test, democracies' approval floor is **30** (not 35) because random events and
   elections add noise (Iraq ended at 33 in one seed); non-democracies use the normal rule.
10. Province disasters/booms are capped at **1% of national GDP** (tiny one-province countries like Monaco
   were breaking the growth limits).
11. Two new events written by me (unrest, regime crisis): game-designer should review them.
12. Unknown capital province: "capital" events use the province with the most city dwellers.
13. (UI) Closing an event popup without choosing lets the game run on (the red badge reminds you; advisers
    choose after 30 days). With the popup open, Space does nothing (you must choose or close it).
14. (UI) When an event and the monthly report arrive together, the event wins; the report waits as a badge.
15. (UI) Politics panel key is **G** (government); P was taken by Projects.
16. (UI) World news ticker shows elections/leader changes worldwide and events in countries with GDP over
    $500B; it shows one line (the newest), the full list is in the Politics panel.
17. (UI) Smoke tests use a test hook to force Indonesia's election to Feb 2026 for the screenshot.
18. (Fixes) Main opposition parties (IDN PDI-P, BRA PL, MEX PAN, KOR Democratic Party, TUR CHP, POL PiS,
    ITA PD) are my estimate as of 1 Jan 2025.
19. (Fixes) The 24 "not competitive" election countries come from Freedom House "Not Free" ratings (estimate):
    AZE BLR BDI CAF CMR COG DJI DZA EGY GNQ KAZ KHM NIC RUS RWA SSD TCD TGO TJK TKM UGA UZB VEN ZWE.
    They keep approval as their main score; only the election result is fixed.
20. (Fixes) Mudik fires with a high chance (MTTH 0.5 months) in the mudik month, never in other months.
21. (Fixes) Month-only historical events still fire on the last day of the month; only the shown date changed.

## ✅ Stage 2 done (3 Dec 2026): run a country
You can now run any country: set 3 taxes and 38 budget lines, start projects in provinces, watch GDP,
inflation, debt, approval (or stability) and 6 groups react month by month, read a monthly report, and
save / continue. The game-tester played Indonesia 2025 → 2030 (test-report-stage2.md): PASS, 0 console
errors, numbers believable (GDP $1.40T → $1.82T, debt 40% → 35%). All 2 major + 5 minor bugs it found
are fixed (see "Playtest fixes" below). **Next: Stage 3 (events, then war).**

### Playtest fixes (3 Dec 2026)
- Monthly report with auto-pause **off**: no popup any more; a small badge "May report ready" appears
  at the top (click to open, × to dismiss) and the game keeps running.
- The report now sits in the free map space between the open panels and never covers them; it stacks
  into one column when narrow. If there is no room (1024 wide + Budget + province panel), the province
  panel steps aside until the report closes. The in-game Menu now draws above the province panel.
- Speed is saved and restored on Continue (older saves load at speed 1).
- Report "why" terms always add up to the change: an extra line ("other", "other groups" or "earlier
  changes sinking in") holds the rest. Root cause of the Saudi "Core inflation +1.5" fixed: the
  start-of-game breakdowns were empty, so month 1 compared against nothing.
- Budget cards: "$21.6B/mo" (full text on hover). Country card in the province panel shows live numbers
  ("now · date"). Map-mode bar stays between the panels at 1024 wide (wraps if needed).
- Budget panel: **autopilot on/off checkbox** for the player (shows the deficit target when on).
- Checks: tsc, build, **83 tests pass** (new: why-terms add up for Indonesia + Saudi 2 years, speed in
  saves, autopilot order). Smoke script now also checks overlaps, the badge, autopilot and speed after
  Continue: 0 console errors and 0 problems at 1366x768 and 1024x640. New screenshots/12-monthly-report.png.

### Stage 2 log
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
- ✅ Economy engine (games-ceo, finished 3 Dec 2026; simulation only, no UI yet). Files in game/src/sim:
  orders.ts (set tax / budget line / entitlement / autopilot, start/cancel project; applied at the start
  of each tick, rejected orders become events with the reason), scenario.ts (real data -> engine input;
  main.ts now uses it), economy/setup.ts, budget.ts, month.ts, projects.ts, autopilot.ts,
  politics/approval.ts. Covers: 3 taxes with Laffer curve + automatic income; 13 ministries / 38 lines
  with indicators, delays, efficiency, oil price; growth, inflation, unemployment, debt + interest;
  provinces (national GDP = sum of provinces, every month); projects (daily progress, Nusantara starts
  at 50%); the 4 wars (economy only); autopilot (war countries half speed, defence never cut);
  group approval + stability with "why" term lists. Dev report: `npx tsx scripts/sim-report.ts <seed>`.
  - Tests: 70 pass (4 files; new tests/economy.test.ts has 12). tsc and build pass.
  - 10 years, all 200 countries, seeds 1–3: calendar-year growth always within −3.2…+7.3%; sums add up;
    no NaN; all ranges OK; same seed + same orders = identical state. Debt at the end: −181% (Kuwait,
    big surpluses pile up as savings) to 166% (Bahrain, started at 134%). Debt rule passes for every
    country starting below 90% except a documented exception: starting deficit above 15% GDP
    (Kiribati, Ukraine) — Ukraine actually stays inside the limits (90% -> 140%); Kiribati reaches ~144%
    with +20.7 pts in year 1.
  - Indonesia worked example (§3.15) reproduced within tolerance (revenue 17.34, deficit 1.74%, debt
    562.3, inflation 3.85%, workers 47.5, approval 48.2, stability 46.9).
  - Open questions: (1) Kiribati data clash: moved to Decisions needed; (2) approval after 10 years on autopilot ranges 21–66
    (oil exporters and big-deficit cutters fall below 35), so design target §3.14 #6 "neutral start
    keeps 35–65" is not met for all and is not tested yet — game-designer to tune; (3) projects.json
    still says Nusantara 25% (placeholder); the engine uses 50% from economy-rules.json.
- ✅ Stage 3 events design (game-designer, 3 Dec 2026): `events.md` (format, triggers, MTTH, effects
  with engine ids, AI weights, cooldowns, max 4 events/year for the player and 2 for AI countries,
  worked example) + `game/data/events/` with **58 events**: disasters 8, economy 10, society/politics
  14, Indonesia 8, historical 18 (2025 leader changes from leaders.json, off by default, one shared
  neutral effect; names/parties not in our notes are null + toVerify). Engine code for events: not
  started (Stage 3).
- ✅ Balance fix steps 1 + 2 (design §3.4.7), verified 3 Dec 2026. Step 1: economy-rules.json
  `refFollowMonths` 18 → 12, `budgetTotalCapPerGroup` 20 → 12. Step 2 (code, politics/approval.ts):
  taxes, inflation, unemployment and growth are now judged against "what people are used to"
  (`pol.habit`, follows the real value over `habitFollowMonths` = 36). Month 1 unchanged, so the §3.15
  Indonesia example still passes. After 10 years on autopilot (seeds 1–3): **democracies' approval
  35.0–63.1** (was 22.8–65.6); every non-war country's main score passes the new test.
  - New test (tests/economy.test.ts, per seed): §3.14 #6 checks each country's **main score** (approval
    for democracies, stability for non-democracies), skipping countries at war or in civil war. Start
    inside 35–65 → must end ≥ 35 (and ≤ 70); start outside → within 15 points of start or end inside 35–65.
  - Open questions for game-designer: (1) the design says ≤ 65, but Viet Nam's stability drifts to ~67
    (its indicators improve under autopilot), so the test allows 70 for now; (2) Qatar and Libya
    stability: moved to Decisions needed.
- ✅ projects.json: Nusantara start progress 0.25 → 0.5 (matches economy-rules.json; the engine reads
  economy-rules.json, so no behaviour change).
- ✅ Logo + title screen (games-ceo, 3 Dec 2026): logo/emblem/wordmark/favicon in public/brand/, title
  screen (logo, tagline "Lead any nation. 1 January 2025.", New Game, Continue disabled until save/load,
  Data & credits, About, animated map background), loading screen with 23 rotating tips, version text
  "Stage 2 · v0.2". Rename to Daulat finished (index.html, README, package.json, map font names).
  Screenshots: screenshots/06-title-screen.png, 07-loading.png; 0 console errors (only 2 software-GPU
  driver warnings from the headless browser).
- Tests: **73 pass** (4 files); tsc and build pass.
- ✅ Stage 2 UI (games-ceo, 3 Dec 2026). All player actions are sim orders (src/ui/actions.ts: a slider
  replaces its own waiting order; panels show the pending value). New files in game/src/ui: actions.ts,
  panels.ts (Budget, Taxes, Economy, Projects), report.ts (monthly report), charts.ts (SVG), mapModes.ts,
  save.ts (IndexedDB, try/catch). Small hooks: MapView.setProvinceColours(), main.ts (save/continue,
  stops the tick batch on the 1st, keys B/T/E/P), menu Continue enabled when a save exists. Sim: history
  now also records approval by group (`history.groups`).
  - Top bar: GDP, approval (or stability), deficit/surplus, Save. Left rail: Budget (13 ministries ->
    38 lines, sliders % GDP, pensions/benefit level and fuel subsidy share, live totals + debt in 1 year,
    "Next month" projected effect, "?" why tip, interest warning), Taxes (3 real rates with source,
    Laffer warning, automatic income read-only), Economy (8 monthly charts incl. groups), Projects
    (progress bars, cost, cancel). Province panel: live population/GDP with start value + source basis,
    infrastructure "estimated", projects here, "Start a project" picker (cost, months, upkeep, reason
    when blocked). Monthly report: key numbers (month / 12 months), top changes with 2 "why" terms,
    projects, warnings, auto-pause toggle (on by default). Map modes: political, GDP per person,
    density, infrastructure, your projects (with legend and hover value).
  - Tests: **80 pass** (5 files; new tests/ui.test.ts has 7: save round-trip plays on identically,
    bad saves rejected, slider orders, budget preview/effects, project start/cancel, report, map mode).
    tsc and build pass.
  - Smoke run (scripts/smoke-stage2.cjs, 1366x768, Indonesia, 3 months, save -> menu -> Continue): 0
    console errors, no NaN/undefined on screen. Screenshots: screenshots/08-budget.png … 13-mapmode-gdp.png.
  - Known gaps left: projected effects are rough (ignore the per-group cap and delays); one save slot.
    (Autopilot toggle, live country card and map-mode placement: fixed in the playtest round.)
- ✅ game-tester pass on the Stage 2 UI (test-report-stage2.md), bugs fixed.
- Play page for Nara (Stage 1 + faster zoom): https://claude.ai/artifact/JLRcvxLySsWjoszQLEwCCD
- Tests/build re-run 3 Dec 2026 after the engine was finished: all pass.

## Where we are
**Stages 1–4 done. Stage 5 (diplomacy + AI): engine done (6 Dec 2026), screens next.**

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

## What's next (Stage 3)
1. Nara answers the open decisions below (events per year, historical events default).
2. Events engine (events.md + game/data/events/, 58 events designed), then war.
3. A new play page for Nara with Stage 2.

## Decisions needed (for Nara)
Open now:
- **Rework design v0.3 (9 Dec 2026):** 8 open questions in `design-v0.3.md` §12 (speed, Desk cards, province
  split/merge, coups on your country, party names, missiles on cities, doctrines, build order).
- **Events per year (Stage 3):** about 2–4 random events a year for your country (design max 4; 2 for
  AI countries), and the game pauses when one opens. OK, or more/fewer? (item 10 below)
- **Historical events default:** real 2025 leader changes are off by default; if on, your own country
  gets a choice "Follow history" or "no change". OK? (item 11 below)
- **Qatar / Libya stability:** softened on 5 Dec 2026 (oil-state cushion): Qatar 74 → ~64, Libya 17 → ~10.
  OK? (see "Decisions to review" item 3)
- **Kiribati data:** IMF revenue 76.1% and spending 98.1% of GDP (22% gap) but IMF balance −14.1%; its
  debt climbs to ~144%. Ask data-researcher to check, or accept for now?

Earlier questions (1–9 answered; see "Nara's decisions" at the top):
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
9. ~~**Name:** keep "Project Sovereign"?~~ Answered: the game is called **Daulat**.
10. **Events (Stage 3):** about 2–4 random events a year for your country, and the game pauses when one
    opens. OK, or more/fewer?
11. **Historical events** (real 2025 leader changes) are off by default and, if on, your own country
    gets a choice "Follow history" or "no change". OK?

## ⏸ Paused 6 Dec 2026, 21:00 WIB (Nara's schedule)
Stage 4 done and published (play page v5). Next at 22:00 WIB: Stage 5 (diplomacy + AI, design §3.5 and §3.8).

## 9 Dec 2026: Nara's play-test verdict, depth and realism rework needed
After playing v7, Nara said the game lacks realism and depth. His points are in `feedback-nara-2026-12-09.md`. No new features until the rework plan is agreed with him.

## Rework log (automatic runs every 5 hours, 9–14 Dec 2026)
See `rework-plan.md`. Each run adds one line here.
- 9 Dec 21:00 WIB, run 1: design v0.3 written (`design-v0.3.md`). It covers a slower pace with a monthly "Desk" of decision cards, one building system, changeable politics, resource sites, war visibility, missiles, real seas and air regions, fairer provinces, deeper research, and sound. The queue was reordered to follow its build order. 8 questions for Nara are in §12.
- 9 Dec, run 2 (item 2a): slower clock (normal speed = 4 s a game day, about 24 min a year; speeds 6 s / 4 s / 1 s a day, 4 and 12 days a second) and the Desk: 2–4 decision cards a month (25 kinds) in a new Desk panel (key J), each option showing its effects in numbers. Played as Indonesia for 4 months in the browser (screenshots `screenshots/rework-01-*.png`). Item 2b (report sections, more auto-slow triggers, event cap) is left, see `rework-plan.md`.
- 10 Dec, run 3 (item 2b): the monthly report has new Desk (decided / defaulted / waiting), Buildings and Factions sections; auto-slow now also fires 30 days before an election and when a battle starts within 2 provinces of the capital (menu setting to turn it off checked); player events up to 8 a year and a bit more frequent (4–6 a year in tests); new tutorial steps for the Desk; new balance test `tests/pace-balance.test.ts`. Played as Indonesia Jan–Apr 2025 in the browser (screenshots `screenshots/rework-02-*.png`). Item 2 done; point (4) (more card sources) waits for items 3, 5, 6 and 9.
- 10 Dec, run 4 (item 3a): one building system engine. Every province now has five infrastructure levels (transport, power, water, digital, social); only buildings raise them and the budget pays their upkeep (cut it and they slowly decay). 38 building types with levels 1–5 (the 16 old projects plus 22 new: wind, grid, water treatment, schools, mobile towers, data centres, bases, factories, refinery, chip fab and more), slots per province, a full preview of every number before building, AI countries build too, old saves load. The old Projects list shows levels and effects until 3b builds the new Build panel. Played as Indonesia (built a railway in West Java, 3 months; screenshots `screenshots/rework-03-*.png`). Next: 3b (UI), 3c (balance + Desk).
- 10 Dec, run 5 (item 3b): the new **Build** panel (key P) replaces Projects: pick a province, open a group (Transport, Power, Water, Digital, Social, Industry, Resources, Military, Special) and click a building to see its full card (cost, build time, who pays, upkeep, every effect in numbers, payback, slots, what it needs and why it is blocked) with a Build button. Provinces show five infrastructure bars with condition (orange below 60%), slots "1 / 12" and a "Build here" button; the Infrastructure map mode has buttons for each kind and for condition; the Budget panel shows maintenance per kind (needed / paid / funded). Played as Indonesia: railway in West Java, hospital in Central Java, 3 months (screenshots `screenshots/rework-04-*.png`, also at 1024x640). Next: 3c (balance + Desk cards).
- 10 Dec, run 6 (item 3c): balance of the Desk and buildings. Funding every Desk card used to buy about +16 approval a year; now gestures to one group have diminishing returns and "raise the budget" options no longer count twice, so it is about +5.5 (a cheap player about +2, a skipped year about −3 approval and −0.1 to −0.3 growth). New Desk cards: "{kind} in {province} is wearing out: fund repairs?" (below 60% condition), "Ready to open" now names the building and level, and "Top level reached" for level 5. The Build card now explains payback fairly: years of extra national output, tax minus upkeep a year, how much interest you would save by not building, and what else it improves (health, approval). Stacked hospitals/schools give less each (half effect after +10 index points); AI countries build more kinds of things. The report lists under-maintained and recovering infrastructure. Played as Indonesia 6 months, funding 17 cards (screenshots `screenshots/rework-05-*.png`). Item 3 done.
- 10 Dec, run 7 (item 4a): fairer provinces, data only (not in the game yet). The data pipeline now cuts the 149 biggest provinces (by area and people) into 2–6 parts named after their main city, e.g. Western Australia (Perth / Kalgoorlie / Roebourne / Kununurra), Sakha (Yakutsk, Neryungri, Tiksi, Udachny), Uttar Pradesh into 6, Texas into 4, and joins 46 very small ones to a neighbour (e.g. Limassol–Paphos). New set: 2,711 provinces (was 2,476); the biggest is now 0.96 million km² (was 3.05 million, Sakha); provinces "heavier" than 15 fell from 56 to 4. Written to `game/data/fair/`; the live game is unchanged until 4b wires it in. Before/after numbers in `data-notes.md` §10. Next: 4b (wire in, military map, save break), 4c (play-check).
- 11 Dec, run 8 (item 4b): the fairer provinces are now in the game: 2,711 provinces instead of 2,476 (e.g. Western Australia in 4 parts, West Java in 3: Bandung, Bogor, Cirebon). The war map was rebuilt for them (land and sea links, terrain), and every place the game looks up a province by name (the Russia–Ukraine front, Crimea, Nusantara in East Kalimantan, Indonesian events, where oil, nickel and coal come from) now finds the new parts. Old saved games cannot load any more (province numbers changed): the menu now says so in a short message instead of breaking. Played as Indonesia, looked at Australia and ran the Russia–Ukraine war for 60 days in the browser (screenshots `screenshots/rework-06-*.png`). All tests (255) and smoke scripts pass. Next: 4c (play-check and balance on the new map).
- 11 Dec, run 9 (item 4c, WIP): natural cut lines for split provinces, built but **not live yet**. `scripts/build-fair-split.ts --organic` cuts along real district borders (geoBoundaries admin-2) in 21 countries whose licence allows reuse (110 of 149 cut provinces, e.g. Australia, USA, China, Brazil, Canada, Indonesia) and along a wobbly Voronoi mosaic where it does not (India, Russia, Iran, Ethiopia, Saudi Arabia: ODbL / share-alike; Greenland: no data). Not switched on because a full rebuild still changed things it should not: 2 parts came out empty (Rangpur, Tianjin), about 15 part names changed (e.g. Darwin, Kochi, Belo Horizonte parts renamed), and Choiseul (Solomon Islands) appeared as an extra province (2,712), which would break this week's saves. The game is unchanged (still straight cuts). Play-check (item 4c part 2) not done. Next run: fix those three, switch on, screenshots `rework-07-*.png`.
- 11 Dec, run 10 (item 4c): the cut provinces now have natural borders. In Australia, the USA, Canada, China, Brazil, Indonesia and 14 more countries the cut lines follow real local districts; in India, Russia, Iran, Ethiopia and Saudi Arabia (licences we may not use yet) they follow an irregular made-up grid that looks natural. Still 2,711 provinces with the same numbers, so saves keep working; 9 parts got a new name because their city ended up in the next part (e.g. Arizona (Glendale) is now Arizona (Flagstaff)). Looked at Australia, Russia, India, Canada and Indonesia and ran the Russia–Ukraine war for 60 days (screenshots `screenshots/rework-07-*.png`). Item 4 done.
- 11 Dec, run 11 (item 5a, data only): a new list of resource sites, `game/data/sites.json`: 879 real places where oil, gas, coal, iron ore, minerals and grain come from (592 are real named oil fields and mines, like Ghawar in Saudi Arabia, Carajás in Brazil or Sorowako in Sulawesi), plus 300 hidden "prospects" that surveys can find later. Each country's real output is shared out over its sites, so the start of the game stays the same. Names and places come from Wikidata (free to use, CC0); sizes, quality and reserves are our estimates. The game does not use the list yet: items 5b–5d add mining, map icons and production chains.
- 11 Dec, run 12 (item 5b): the game now gets its oil, gas, coal, iron, minerals and grain from those sites instead of whole provinces. Each site has a level (1–5), a reserve that slowly runs out, and a quality; output also depends on the province's roads and power. The start of the game is exactly as before. Old sites slow down when less than a fifth of their reserve is left, and you get a news line when one of yours has 10 years left (in a 10-year test, 15 sites fell below a fifth). The Survey office now finds hidden sites nearby (40% chance plus 5% for each level of digital infrastructure), and "Mine or oil/gas wells" now adds a level to a real site, with a preview of the extra output, years left and money. Computer countries build on their sites when their output drops or prices are high. Saves from before still load. Played Indonesia for 3 months (screenshots `screenshots/rework-08-*.png`). Next: 5c (site icons and site panel on the map).
- 12 Dec, run 13 (item 5c): resources now show as small icons on the map instead of coloured provinces. In the Resources map mode every known oil field, gas field, coal mine, iron mine, mineral mine and farm belt has its own icon (a drop, a flame, a lump, a pick, a crystal, a wheat sheaf); bigger icons produce more, your own have a gold ring, nearly-empty ones are faded, and small ones appear as you zoom in so the world map stays calm. Hovering shows the name, output and years left; clicking opens a site card with the reserve, years left, output and its value, quality, how roads and power help, and an Upgrade button with the full cost, who pays, extra output and money, and years left after. The province panel lists its sites, and the Build panel has a "Resource sites" list plus the Survey office's chance of finding something. Played Indonesia: upgraded the Pomalaa nickel mine on Sulawesi (it shows under construction), looked at the Gulf and Australia (screenshots `screenshots/rework-09-*.png`). Next: 5d (refineries and smelters, Desk cards, monthly report).
- 12 Dec, run 14 (item 5d): mines now feed factories. A smelter turns nickel ore into metal worth 3 times as much, a refinery turns crude oil into fuel (×1.6) and a steel mill turns iron ore into steel (×2.5). Each plant first uses your own ore, then buys from abroad; if it cannot get any it stands idle (shown in red). The site card now says "this nickel ore can go to a smelter: ×3 value", and the Build card shows the extra money a year, jobs and where the ore comes from. Home steel makes all buildings up to 10% cheaper, home fuel softens fuel shortages. World output no longer grows by itself: it only rises when someone builds or finds a mine (in 10 years +6% to +22%, while old fields run down and prices rise a bit). Computer countries now build survey offices and processing plants too. New Desk cards: a field running dry, a survey find, farmers and young people protesting at a new mine, a plant short of ore. The monthly report has a Resources part. Played Indonesia: built a smelter in Southeast Sulawesi and ran 3 years until it opened and was fully fed (screenshots `screenshots/rework-10-*.png`). Item 5 done.
- 12 Dec, run 15 (item 6a, politics engine): countries now have a real government type (for example presidential democracy, dominant-party system, military government, ruling monarchy) and it can change: by a slow reform you order, by a revolution when the country is in deep trouble, or by a coup when the army is unhappy and strong. Laws now place the government on two lines (state-led vs market-led, freedom vs order), and the six groups became factions with power, loyalty and real demands that arrive on the Desk (meet +10 loyalty, ignore −8, refuse −12). In a 10-year test of the whole world there were about 0–4 coups, 0–2 revolutions and 3–5 changes of government type, almost all in fragile countries. The new screens (compass, reform button) come in 6c.
- 12 Dec, run 16 (item 6b, parties and parliament): democracies now have 2 to 6 parties with simple names like "Party A (centre-left)" (real names later, if Nara wants), each with a colour and a place on the two politics lines. Every month people's votes move: groups unhappy with the government drift to other parties, and each group votes most for the parties closest to what it wants; seats in a 300-seat parliament follow the votes. Elections can now really change who rules: the biggest party takes over, its leader comes in and it changes up to 2 laws its way (in a 10-year test, about 37% of free elections changed the ruling party). Parliament now has a say: a law needs more than half of the seats and the 5 new constitution laws (Elections, Press, Term limits, Courts, Regions) or a change of government type need two thirds; if you are short, the order is refused with the reason, and when one more party could tip it, a "make a deal" card arrives on the Desk. Each government type allows only some constitution levels (for example a military government has no elections), and changing type moves them automatically. Played Indonesia for 3 months: federal regions were blocked (45% of seats), then stronger labour rights passed after a deal with Party F (screenshots `screenshots/rework-12-*.png`). The full Politics screen comes in 6c.
- 13 Dec, run 17 (item 6c, Politics screen): the Politics panel (G) now has five tabs. **Ideology** shows a compass with two lines (state-led to market-led, open to order) and a dot for your government (the average of your laws), society, each faction and each party; point at a dot to read what it is. Below it: the ideology strain and how much stability it costs, the law steps that would bring you closer to society, and a short "How to change your ideology" list (change laws, change the government type, elections, or protests and coups). **Government** explains your type (elections, main score, reform speed, coup risk) and lists the types you can reform to; each one opens a card with every check (✓/✗ with the numbers), time, stability cost, who loses and gains power and the laws that will be forced, plus a Reform button (or "Ask parliament (make a deal)", or the reason it cannot start). **Parliament** draws the seats as a half circle with the majority and two-thirds lines and each party's vote trend; **Factions** shows power, loyalty, position and current demand; **History** lists type and ruling-party changes. The Laws panel now groups the constitution laws and shows under each option whether your government type allows it and whether parliament has enough votes. Coup and protest choices are worded more clearly, and fleeing a coup now ends the game with a proper screen (start again / main menu / keep watching). Checked as Indonesia, Myanmar and Saudi Arabia at 1366x768 and 1024x640 (screenshots `screenshots/rework-13-*.png`).
- 13 Dec, run 18 (item 6d, politics balance): politics is now finished (item 6 done). Losing land in a war makes the army unhappy (and winning cheers it up), which can lead to a coup. When mass protests break out and you choose to negotiate, the protest leaders now send their terms to your Desk: pay for a big programme and change one law their way, offer a smaller package, or walk away (then the protests can come back). A ruling party that wins a second term in a row with a big majority may propose changing the system. Computer countries now make sensible choices on deals and reforms (for example, they no longer abolish their kings). We fixed a bug where any reform that took power from its own supporters fell apart a month later. In a 10-year test of the whole world there were 0-3 coups and 0-2 revolutions per run, all in fragile countries, none in stable democracies. Playing Indonesia for a year gave 35 Desk cards (target 25-40), a parliament deal that passed a blocked law, and a reform to a parliamentary democracy that was 11 of 18 months along. The Politics screen now also shows how close the country is to mass protests.
- 13 Dec, run 19 (item 7a, real seas): the sea is no longer 51 circles. It is now 211 real sea areas with their real shapes (Java Sea, Banda Sea, Persian Gulf, Black Sea and so on, and the big oceans cut into parts like "North Pacific (off Japan)"), plus 15 real straits and canals (Malacca, Sunda, Lombok, Hormuz, Suez, Bosporus, Panama...). Fleets now sail from sea to sea along the shortest way, and a country that rules a strait with its navy can close it: trade then goes the long way round (costing more) or stops. Example: if Iran closes Hormuz, Kuwait's, Iraq's and Qatar's oil cannot get out and the world oil price goes up. Old saves still load (fleets move to the nearest new sea). The nicer map drawing comes in 7b.
- 13 Dec, run 20 (item 7b, sea screens): the Sea & air map now looks finished: each sea has its real shape in soft colours, names show big seas first and smaller ones as you zoom in, and straits have their own little diamond icon with their name and who owns the coasts (a closed one turns red and says "Closed by Iran"). Click any sea or strait to see its size, the fleets there, who rules it, which coasts touch it and how much trade passes through. On a strait you get a Close button with a preview first: how much trade is hit, how much prices should rise, which countries will be angry, and why you can't close it yet if you can't. Fleets now show their route and arrival time and move across the map day by day; on the Resources map, trade lines follow the sea, and when a strait closes you see the new long way and the old way as a dashed red line. Also fixed a slowdown: with a strait closed the game got about 6 times slower; now it is normal again. Screenshots `screenshots/rework-16-*.png`. Next: 7c (air regions).
- 13 Dec, run 21 (item 7c, air regions): the sky is no longer just "each country". Every country is now cut into air regions (639 in the world, each a group of up to 8 neighbouring provinces, about the size of a big province group; small countries are one region). Ukraine, for example, has 4: Lviv, Kyiv City, Odessa and Donetsk. Air wings now fight over one region at a time, and a land battle gets the air bonus (up to +25% or −25%) from the region it is in, so the sky over the front can be yours while the sky over the enemy's capital is not. Wings can only fly as far as their range from their base (airbases add range, aircraft carriers off the coast too), and air-defence sites protect the provinces around them. In the Sea & air map, land shows each region in green (your sky), yellow (contested), red (enemy sky) or blue (your wings, no enemy); click a region to see its provinces, the wings of each side, your bases in range, and to send a wing there with a preview ("your side here: 0% → 49%"). The Air tab lists your wings by region. Played as Russia: sent the 1st Air Wing from Moscow to the Donetsk region and the sky there went from 0% to 49% (contested) while 12 divisions fought there; Indonesia at peace shows its 7 regions clearly (screenshots `screenshots/rework-17-*.png`).
- 14 Dec, run 22 (item 8, war you can see): wars now show their progress. A red line is drawn on the map where the two armies meet, arrows show every attack with a % that fills up as it goes, and the top bar has a war-score bar made of four parts (war goals held, battles, casualties, sea and air) that moves as you win or lose. Every battle ends with a short report (who attacked, how many divisions, losses, and why it went that way, like "forts level 3: defence +45%"), shown as a pop-up and listed in the War panel (last 50), next to the war goals (held / contested / not held) and a chart of the score by month. The monthly report starts with a War bulletin. We also found why the Russia-Ukraine front never moved when you played Russia: your own army never attacked on its own. Now a "Generals advance" switch (on at the start) lets it fight; in 6 months the front changed hands about 20 times instead of 0.
- 14 Dec, run 23 (item 9, missiles and strikes): you can now launch missiles and drones. The Military panel has a new Strike tab: it shows your stocks of 4 kinds (cheap drones, cruise missiles, short and long-range ballistic; the starting numbers are estimates because the real ones are secret), your missile plants and what they build each month, and a button that colours the map by air-defence cover. Click an enemy province (or a suggested target) and pick what to hit in it: an air-defence site, a factory, the power grid, rail and ports, an oil field or mine, troops, an air base, a fleet, or the city itself. Choose a salvo and the game tells you before you fire how many will be shot down, how many get through, what the damage will be, and the diplomatic cost (hitting a city makes every other country like you less and makes the enemy rally). Results come back as reports (toasts, the Strike tab and the War panel) and a burst on the map. Computer countries at war strike about once a week and build air defence; the strike damage counts in the war score. Nuclear powers: their capital can never be taken, the computer stops advancing after taking 20% of their land, and they can declare a "nuclear alert" once per war (no nuclear weapon is ever used). Tests `tests/missiles.test.ts` (11), play-check `scripts/smoke-rework19.cjs`, screenshots `rework-19-*.png`.
- 14 Dec, run 24 (item 11, sound): the game now has sound. Quiet background music that changes with the mood (main menu, peace with 3 variations, tension, war with soft drums, crisis), and short sounds for clicks, orders, new Desk cards (a stronger bell when urgent), the monthly report (page turn), finished buildings, your own battles won or lost, missiles hitting you, and elections, coups and revolutions. Sounds are limited so fast speeds don't spam. The game menu has Master / Music / Effects sliders, Shift+M or the speaker button mutes, and the main menu has a Sound on/off button. All the music and sounds are original, made by code (no downloaded files, nothing to license). Research depth (item 10) waits until Nara is back.

## Decisions to review (rework)
Made without Nara during the automatic runs. Say if any should change.
- **Run 24 (item 11, sound):**
  - **Azalea's choice: all audio is original, generated in code** with the Web Audio API (procedural music and synthesized effects): no licence questions and no download size; no external audio files and no paid generation services. (Design §10.4 allowed CC0 / CC BY files; none were used.)
  - **Item 10 (research depth) deferred by Azalea (14 Dec) until after Nara's review.**
  - **Music is made phrase by phrase** (4 slow chords, about 25-35 s) instead of 2-4 minute tracks; the mood can change only at the end of a phrase (with a 4 s crossfade), except into War (at once). Peace switches to another of its 3 variations about every 2 minutes. The main menu and the picker use the Menu music.
  - **Mood rule (§10.2):** War if you are in any war; else Crisis if stability < 25; else Tension if world tension > 40 or someone builds a case for war against you; else Peace.
  - **Default volumes:** master 70%, music 50%, effects 70%; sound is on by default but starts only after the first click (browser rule). Shift+M, the speaker button in the top bar and the main menu "Sound" button are one on/off switch.
  - **Which sounds play:** only your own land battles (not allies'), missiles landing on your country, your elections and your coups / revolutions (also failed ones); every button gives a very soft click. Limits: one battle sound per 5 s, one strike per 4 s, at most 3 news sounds in 2 s.
  - **Checks:** tsc, tests, build and all 27 smoke scripts pass (`smoke-rework18` failed once on its random "Ukraine battle toast" check and passed on the re-run; sound does not touch toasts); an offline render of every mood at full volume peaks around -7 to -11 dBFS with no clipping (much quieter at the default volumes).
- **Run 23 (item 9, missiles and strikes):**
  - **Azalea's default for question 6 (missiles on cities):** allowed but costly exactly as design §6.5 says (enemy rally +5 stability for 6 months, relations −2 a hit ×2 for cities = −4 a hit with every country not on your side, at most −30 a strike). No nuclear use is ever modelled (§6.6). The computer never strikes cities.
  - **Starting stocks, plants and air-defence sites are estimates** (real numbers are secret): stocks = procurement money (US$ bn a year) × 40 drones / 6 cruise / 3 short ballistic / 1 long ballistic, only with the right research (Combat drones; long range needs Hypersonic missiles or a known ballistic programme: the nuclear powers and Iran). Russia starts with 1,442 drones, 216 cruise, 108 + 36 ballistic; Ukraine 562 / 84 / 42 / 0. Plants: 1 level per US$10 bn of procurement (max 5), in the capital (Russia 3, Ukraine 1). Air-defence sites (no buildings existed at the start before this run): about one level per ground air-defence point, capital 2 (3 from 8 levels), then the biggest cities 1 each, only with the Missile defence research (Russia 11 levels, Ukraine 5: Kyiv 2, Kharkiv, Donetsk, Dnipropetrovsk). They use building slots like any building.
  - **Interception follows §6.4 exactly**; daily capacity: 10 per site level in the province plus 5 per level next door (the design only said "10 per site level"). The worked example gives 10 stopped / 30 hits; with 4 levels it stops 23 (the design text said "~19", which does not follow its own formula). Fleets defend themselves with 50% cover and 10 a day. No randomness: the preview is exactly what happens if nothing changes first.
  - **Damage per point, spread over size (new):** §6.5 says "condition −2% a point"; a level-2 site now loses 1% a point and an infrastructure kind loses 2% × 5 ÷ its level (level 5 or less: 2%; level 10: 1%), otherwise one drone salvo turned off a whole city's power for years. Troops in the field take at most 2 points per division per strike (−6% organisation, −1% strength) (otherwise one salvo broke a whole army and wars ended in weeks). Damaged military buildings repair 2% a month; a site's lost output comes back over 3 months.
  - **What can be hit:** troops, every building in the province, the power grid, rail/roads/ports, resource sites, the air base (wings based there lose strength), fleets at sea (−1% strength a point), the city. Bases do not exist as buildings at the start, so "Russian base" = an air base with wings or a resource site.
  - **Range:** from the nearest province you hold (or, for drones and cruise missiles, a fleet of yours at sea).
  - **Production:** paid from Procurement (no extra money line); output scales with military funding; ballistic missiles also scale with the chip supply. The computer rotates drones / cruise / ballistic month by month.
  - **Computer strikes:** each country at war fires one salvo a week (5% of the stock of a type, 3-60), at the best target by its own list (air defence near the front, plants, power in big cities, troops at the front, resource sites, fleets), never cities or a nuclear capital. In the computer-vs-computer test Russia and Ukraine each fire 13 salvos a quarter until the war ends; that war still ends after 7-9 months (it did before this run too: a balance item for 12). It builds one air-defence site at a time at war, where it was hit most.
  - **War score:** strike balance (damage dealt by each side) is averaged into the sea/air part.
  - **Deterrence line:** the computer does not advance into a nuclear power's land once its side holds 20% of it (retaking its own land is allowed). A nuclear power losing 20% of its land declares the alert by itself.
  - **Launch is an order** like every other: it flies at the start of the next day (pause-friendly, keeps games repeatable).
  - **Checks:** tsc, 366 tests, build and all 25 smoke scripts pass; sim day ~11 ms in Node. `smoke-stage4` sometimes could not open the War panel with the W key at day 182 (it also failed once without this run's changes); it now clears the focus and presses again.
  - **Not done (notes):** no Desk cards for missiles yet; the province panel's condition numbers refresh monthly, not right after a strike; no separate missile ships (any fleet at sea can launch drones and cruise missiles).
- **Run 22 (item 8, war visibility):**
  - **Azalea's decision (14 Dec):** with 4 runs left before Nara is back, item 7d (sea/air balance) is deferred until after items 8, 9 and 11 (marked in rework-plan.md, notes kept).
  - **Generals advance is ON by default** (also for old saves and for wars you declare): your army attacks the war goals like a computer player, sends divisions to the front and uses offensive windows. Your own move orders come first; switch it off in the War panel to hold the line and give every order yourself. Without it, playing Russia, nothing moved in 6 months (that was the "stuck front" bug: not a real stalemate, the player's army just never attacked).
  - **War score follows design §5.2 exactly:** goals 50 (each side's held goals as a share of its own goal value; goal value = province GDP), battles 20 × (won − lost) ÷ max(5, fought), casualties 15, sea/air 15 (average of sea share on both leaders' home seas and air share over the front regions). Starting wars still begin at 0 (the goals part counts changes since 1 Jan 2025). Old saves re-base the goals part on the day they load.
  - **Peace numbers re-scaled to the new score:** land counts 50 points (was 100), reparations cost 10 (was 20). The AI asks for peace below −50 only if it also lost 25% of its economy or is war-weary, or when 60% of its economy is held and it is below −25 (otherwise Ukraine sued for peace in months on a few lost provinces).
  - **Russia and Ukraine's goals:** Russia's are the 7 named provinces, Ukraine's are its own land, so "24 held" in Ukraine's goal list means its own provinces it still holds.
  - **Battle "why" list:** up to 4 facts, biggest first: terrain, forts, dug in, home soil, low supply (below 90%), air share, attack from the sea, division odds (1.5× or more).
  - **Peace cost per goal:** 50 × the province's share of its owner's GDP (same scale as the peace deals).
  - **Seen in play (not changed):** fronts now swing a lot with both sides attacking (Russia sometimes loses Crimea/Sevastopol while pushing at Kharkiv); worth a balance look in item 12. Sim day ~12 ms (was ~11 ms) with navy and resources.
- **Run 21 (item 7c, air regions):**
  - **How regions are made:** provinces of one country that touch by land or by a sea crossing of up to 400 km, grown to about 450,000 km² with at most 8 provinces; small leftovers join a touching neighbour when the 8-province and 600,000 km² limits allow. Result 639 regions (design target ~600). Big empty areas can be larger (single provinces up to ~1 M km², a few 600-800k groups like Patagonia, Mongolia, the Sahel). Dense places give small regions (Java has 3; Central Java (Semarang) is only 2 provinces) because of the 8-province rule. Exclaves and islands far away stay their own region (Kaliningrad, Hawaii, Cabinda).
  - **Names:** the country name for one-region countries, a territory's name for a whole territory, otherwise the main (most populous) province, e.g. "Donetsk" (which also holds Kharkiv, Luhansk, Crimea and Zaporizhzhia). Two unnamed island groups are called "Colombia (islands)" and "Venezuela (islands)".
  - **Missions:** Defend (only your own or an ally's region), Air superiority and Ground support (the old "Strike") over enemy regions or your own regions where the enemy fights. Ground support bombs enemy divisions inside that region.
  - **Range:** country range (1,500 km, ×1.6 with tankers) +10% per airbase level at the wing's base; a carrier group (carrier tech, fleet at sea, not sailing) in a sea area that touches the region lets every wing of that country reach it. Airbases do not yet limit where wings can be based (any held province, as before).
  - **Air defence per province (§6.4):** each air-defence site level covers its province 60% and land neighbours 30% (1 − Π(1 − c)); enemy air power over a region is cut by half its average cover. The old country-wide ground defence points are now spread over the country's regions (ad ÷ number of regions), otherwise a big country's defence would count again in every region and no one could ever win its sky.
  - **AI:** guards home regions the enemy flies over (all wings if heavily outmatched), sends the rest to the three hottest front regions in range, each wing where it raises the share most times how hot the front is; switches to ground support at 65%+. In the Russia–Ukraine test war (AI on both sides) Russia holds about 83% of the sky over the Donetsk region and Kyiv stays contested (about 50%). Ground support is rare there, because the second wing over a region only switches to it once the share is already 65%+ without it.
  - **Saves:** version 7; older saves load and get regions.
  - **Map:** in the Sea & air mode the land shows only the air (the 7b coastal tint of land by sea status is dropped, since the seas themselves are now coloured). Clicking land in this mode opens the air region (a "Province details" button opens the province).
- **Run 20 (item 7b, sea UI):**
  - **Closing a strait now costs relations** (new, the design did not say how much): −10 with each country whose trade must take the long way, −25 if its trade stops (game values). For Hormuz closed by Iran that is 9 countries (China, India, Japan, Germany...), for Malacca about 40.
  - **Price preview is an estimate:** price up ≈ 0.6 × the extra distance share (the 7a freight rule) + 1.5 × the share of world trade that cannot get through. In play, Iran closing Hormuz took oil from about $75 to about $100 in 2 months (more than the preview's +9%, because the lost Gulf oil also leaves buyers short). Worth balancing in 7d.
  - **"Trade through" a sea** counts each exporter's top 3 buyers per resource (the data the trade model keeps), and only trade by sea (neighbours that share a land border are left out). So it is the main trade, not all of it.
  - **Clicking the sea** opens the sea panel only in the Sea & air mode (or with fleets selected); in other modes a sea click still just closes the panel. Strait icons can be clicked even when a fleet sits next to them.
  - **Routes are drawn through the crossings** between seas (a point on their shared border), not through the centres of big seas, so the line does not swing to the middle of the South China Sea. Travel times are unchanged (still from the 7a centre-to-centre graph).
  - **Sea & air mode hides other countries' land units** (they covered the straits, e.g. Myanmar and Thailand near Malacca). Your own and those at war still show.
  - **World zoom labels:** oceans get one plain name ("Indian", "North Pacific"); the numbered parts ("Indian (off Indonesia 1)") show from zoom 4.
  - **Tutorial smoke script:** in one run an event was open on 1 February, so the report came as a "report ready" badge (the game's normal rule). The tutorial text already says to click that badge; the smoke script now does too.
  - **Speed:** a normal game day with navy + resources is about 12-14 ms in Node (the sea code is about 1 ms of it; the rest is economy, war AI and trade). The real slowdown was with a strait closed: ~76 ms a day (a path search for every exporter-buyer pair each month), now ~12 ms. On the map, sea shapes are built once and only re-coloured (7a rebuilt every polygon whenever a colour changed).
- **Run 19 (item 7a, real sea areas):**
  - **Source:** Natural Earth 10m marine polygons (public domain). Marine Regions IHO areas were not used (licence CC BY, but not needed; nothing share-alike).
  - **Size rules:** named pieces under 40,000 km² join their neighbours (kept: Sea of Azov, Sea of Marmara, Gulf of Finland, Gulf of Riga); oceans and seas over 4 M km² are cut into parts of about 3 M km². Result 211 areas (target 150-250); open-ocean parts are big (2-4 M km²) because few coasts touch them. Names: "off <country with most coast there>" or a compass word, numbered when two parts share a name (e.g. "Indian (off Indonesia 1/2)"); "Indian (off France)" = near Réunion / French Southern Lands.
  - **Strait list (15):** Malacca (with Singapore Strait), Sunda, Lombok, Hormuz, Bab-el-Mandeb, Suez Canal, Bosporus, Dardanelles, Kerch, Gibraltar, Dover, Danish Straits (Øresund + Great Belt as one), Panama Canal, Taiwan Strait, Otranto. Each is a small disc (25-70 km) over the narrows; the two seas at its ends link only through it.
  - **Closing rule:** you need coast on the strait, your own fleet in it (at sea, not in port) and supremacy (60%+, or no enemy there). It closes for everyone except the closer's war allies; it opens again by itself when you lose any of the three. A flow is let through when the seller or the buyer is a friend of the closer. **The AI never closes straits yet** (item 7d), and there is no button yet (7b): only the order exists.
  - **Trade:** a flow that must take the long way keeps (direct km ÷ long km)² of its weight; the world price target rises by 0.6 × the average extra sea distance of all traded volume; a flow with no way round is cut like a blockade. Landlocked buyers need the seller to reach open ocean.
  - **Fleets:** speed unchanged (600 km a day) with a 1.15 detour on the area graph (was 1.4 straight-line between circle centres). Starting fleets: biggest coastal economy first, but seas under 150,000 km² count a third, and never inside a strait unless the country has no other sea (Singapore). Russia starts with a Black Sea and a Northern fleet (real bases), like the US forward fleets.
  - **Blockade:** a province on several seas counts as cut off by the share of its seas the enemy rules (before: its one nearest circle).
  - **Old saves (version 3-5):** load, with fleets moved to the new area of the same name or the nearest centre; a sailing fleet re-plans its route.
  - **Tests changed:** the Cuba war test now sends US home fleets to all of Cuba's seas (Cuba touches 4 real seas; before it was all "Gulf of Mexico"), zone ids in the navy tests and the navy smoke follow the new names.
- **Run 2 (pace + Desk):**
  - Speeds follow design v0.3 §1.2 exactly. New games start at speed 2 (normal). Old saves without a speed load at 2.
  - The Desk is a side panel at the top of the left rail (key J) with a number badge, not a popup: cards do not pause the game. A short message appears when a card arrives; urgent ones (deficit, floods, dock strike, munitions at war) drop speeds 3–5 back to normal.
  - If you ignore a card, its "if you do nothing" option happens at the deadline (15–60 days). That option is usually the worst one.
  - Money in the previews is in US dollars (like the rest of the game). "Budget +8%" means that budget line goes up 8% for good (the yearly cost is shown); "costs X once" is a one-off payment.
  - Some card numbers are first guesses (e.g. a minimum-wage rise of 6% gives workers +6 approval and inflation +0.3 points). They are game values to balance in play-testing, not real data.
  - Cards are only for the player; AI countries do not get them.
  - Auto-slow can be turned off in the game menu ("Slow to normal speed when something urgent happens"). The smoke scripts turn it off and use speed 3 or more, since new games now start at the slower speed 2.
- **Run 3 (item 2b):**
  - "Factions" in the report are the six approval groups for now (biggest moves and the group demands waiting on the Desk). Real factions come with item 6.
  - "Near the capital" = the capital province or up to 2 provinces away. The election warning comes once, 30 days before the 1st of the election month.
  - Player events: the cap is 8 a year (design §1.6), and they also come about 3 times as often as before (MTTH × 0.35), because at the old rate only about 3 a year happened and the cap never mattered. Tests now see 4–6 a year. AI countries are unchanged (cap 2, normal rate).
  - Balance check (1 year as Indonesia, 2 seeds): 33–34 cards a year. Skipping every card vs a careful cheap player: about −3 to −7 approval and −0.1 to −0.3 growth (on target). Vs a player who funds every request: about −15 approval and −0.3 growth, for a deficit about 0.3–0.7 points higher. Funding everything may be too strong; to look at again when the budget gets more pressure (item 3).
- **Run 4 (item 3a, buildings engine):**
  - Starting levels of the five kinds are estimates: transport = power = the old infrastructure number; water, digital and social lean on the national food security, education (+ city share) and health indexes, then are shifted so their average equals the old number (so the start plays the same).
  - Province infrastructure = average of the five, so a toll road (+1 transport) now adds +0.2 to the province number instead of +1. Power plants keep the same effect as before (old +0.2 = new +1 power / 5).
  - Maintenance: each kind needs 60% of its budget lines' starting money (for what exists at the start) plus the upkeep of its buildings. Lines per kind: transport = roads, rail, ports; power = grid, renewables; water = water and sanitation, farm support; digital = digital; social = hospitals, schools, universities, public housing. Below that, condition falls 3% × the shortfall a month (min 20%), and comes back 2% a month when funded. A bigger budget no longer builds infrastructure by itself.
  - The old "repeat" rule (half effect for the same project again) is replaced by levels: each level costs more (×1.0, 1.2, 1.5, 1.9, 2.4) and gains less as the kind fills up. One opening can add at most 10% to a province's GDP (stops tiny provinces from exploding).
  - Military and resource buildings (bases, air defence, missile plant, shipyard, smelter, refinery...) exist now with their cost, upkeep, small GDP and readiness effects; their real jobs come with items 5, 7 and 9 (the preview says "Later: ...").
  - Some new buildings need a technology (data centre, chip factory, air-defence site, missile plant) or a minimum level of a kind (e.g. chip factory: power 6, digital 5, water 5).
  - AI countries now build: every 4 months, if their deficit is under 5% of GDP and debt under 110%, they pick one civilian building (best GDP return, weak kinds first), at most 0.4% of GDP each. Their buildings make no news (so the player's news list is not flooded). About 100 a year worldwide.

- **Run 5 (item 3b, Build panel):**
  - One Infrastructure map mode with a row of buttons (Average, Transport, Power, Water, Digital, Social, Condition) instead of six separate modes, so the mode bar does not get longer. Kinds are shown as level × condition; "Condition" shows the worst kind and turns orange below 60%.
  - The Build panel shows one province at a time (chosen from a list or by clicking the map) and starts with the Transport and Social groups open. Clicking a building opens its card under it; the Build button is in the card, so nothing is built without seeing the preview.
  - The province panel no longer has its own build list: it shows what is built, what is under way and a "Build here (P)" button.
  - The Budget maintenance table shows last month's numbers per kind (needed and paid a year, funded %, worst province condition).
  - On short screens (640 px high) the left buttons are a little more compact and the zoom buttons smaller, so they no longer touch.

- 10 Dec ~03:00 WIB: play page republished (v8) with the slower clock and the Desk.

- **Run 6 (item 3c, balance):**
  - Desk gestures (the approval part of Desk choices) to one group add up with diminishing returns: the net total still fading is squeezed to at most +1.2 (good) or −3 (bad) approval per group (`politics/mods.ts`, `DESK_MOOD_CAP`). The card still shows the full number for that one choice; the group's "why" list shows what is left after the squeeze.
  - Options that raise a budget line for good (hospitals, schools, pensions, army pay...) now give about half the one-off approval they did, because the higher budget line already raises approval on its own.
  - Repair cards (one per kind) appear when a province's condition is below 60%: raise that kind's maintenance budgets 8% (+10% condition there now), emergency repairs in that province (0.01% of GDP, +25%), or let it wear (default: −2 approval for the group that uses it most, −0.3% of that province's economy). The group per kind is a game choice: transport and water = farmers, power = business, digital = youth, social = retirees.
  - "Top level reached" (level 5): showcase to investors (0.003% of GDP, +0.03 growth, business +2) or train staff from poorer provinces (0.004% of GDP, education +1, youth +1). "Ready to open" no longer comes for level-5 openings.
  - Lasting indicator points from buildings: each new one counts for 10 ÷ (10 + points already added by earlier buildings), so the 10th hospital adds about half of the 1st (the card says "x% of full").
  - New buildings' GDP gain uses the built level of the kind, not level × condition (letting roads wear out no longer makes a new road look more profitable). The lowest "gap" factor is 0.3 (was 0.4), so a level-5 railway in a well-built province returns 15% of its cost a year in GDP, not 20%.
  - Build card payback rows: "Payback ~3.3 years of extra national output", "Budget +tax − upkeep = net a year · repays its cost in taxes in ~N years / taxes never repay it", "If you save: not building cuts interest by $X a year", "Also improves: Health, Retirees approval...", and a short note that public works pay back in growth and well-being, not budget profit. Tax payback stays in the card, so the trade-off is visible.
  - AI countries: "can afford it" is now judged against their own usual deficit (+1.5 points) and debt (+15), and each building of a type they already have makes that type 30% less attractive. Result: the USA, China and India build (they built 0–14 before), and the mix is wider (ports, toll roads, schools, grids, data centres), though fibre and mobile towers still lead.
  - The report's Buildings section shows "Under-maintained: transport funded 80% (worst X 55%, 2 provinces below 60%)" and, when funding is back, "Recovering: ... +2% a month".
  - **Balance note (run 6, numbers from `game/scripts/desk-report.ts`, `buildings-report.ts`, `build-vs-save.ts`, seed 1 / 11 / 12):**
    - Desk, one year as Indonesia vs skipping every card: fund everything +5.5 approval (was +16), +0.26 to +0.31 growth, deficit +0.4 to +0.6 points; cheap one-off options −0.7 to +2.2 approval (events add noise), +0.1 to +0.24 growth. A skipped year: about −3 approval from Desk defaults.
    - Payback, West Java (Indonesia): railway $2.21 bn, GDP +$0.66 bn a year (GDP payback 3.3 years), tax +$96 M − upkeep $66 M (tax payback ~73 years); toll road 2.8 / 31 years; port 2.4 / 24; hospital $0.29 bn, GDP payback 8 years, taxes never (upkeep $24 M > tax $6 M), health +0.21. Saving the railway money instead would cut interest by about $110 M a year.
    - Railway levels in West Java: GDP gain per $ 0.30, 0.25, 0.20, 0.15, 0.15 (levels 1–5; payback 3.3 → 6.7 years).
    - Hospitals stacked in Indonesia's 10 richest provinces: +0.23 health for the first, +0.09 for the tenth (total +1.5). Small countries now top out around +9 (was +13.5).
    - Building vs saving, Indonesia 6 years (8 orders a year, 16 opened): GDP $1,833 bn vs $1,828 bn, debt 41.9% vs 42.1%, approval 51.8 vs 50.4, $13 bn more spent. Building is the better choice on every number, but not by a huge margin.
    - AI only, 10 years: about 70–130 buildings opened a year worldwide (≈4.6 per country in 10 years), adding about 0.3% to GDP on average (1% in small poor countries, 0.03–0.06% for the USA, China, India). Maintenance needed is about 15–22% of government spending (60% of the infrastructure, health and school lines, plus 0.08% for new buildings). Five countries (Somalia, South Sudan, Sudan, Guyana, Iraq) end with worn infrastructure.
    - West Java's 12 slots (the cap: 3 + 50 million people) read fine: one slot per building type, and the best types fit easily.
- 10 Dec ~22:30 WIB: play page republished (v9) with the building system (item 3).
- **Run 7 (item 4a, fairer provinces data):**
  - Cuts are straight lines (north/south or east/west, placed so the parts have similar weight), because the only free admin-2 source checked (geoBoundaries) has borders that do not match Natural Earth's, and Wikidata is blocked here. Parts therefore look like rectangles inside the state (e.g. Australia, see 4c). Real district borders could replace them later.
  - Part names = the province name + the biggest Natural Earth populated place inside the part, e.g. "Texas (Houston)"; 24 parts with no listed place get a compass name, e.g. "Nunavut (North)".
  - Design rule max 6 parts kept: Uttar Pradesh's six parts still have ~24–50 million people each (weight up to 16.4), and Chinese/Indian provinces stay heavy (median weight ~9.5). Raising the cap (or the 6-per-part divisor) would add more provinces; the total (2,711) is below the design's 3,000–3,500 budget, so there is room.
  - Large empty areas are still big: Sakha's parts are ~0.7–0.85 million km² each, because the weight uses √area (design §8.2). Fine for the rule, but far bigger than European provinces.
  - Light merges only with a land neighbour in the same country (islands and overseas territories stay: 103 provinces are still under weight 1.2, 44 of them territories, the rest island nations, city-states like Monaco, and small islands). Capitals, Crimea/Sevastopol, all of Ukraine, Palestine and Israel, Russia's front regions (Belgorod, Kursk, Bryansk, Rostov, Voronezh) and East Kalimantan (Nusantara) are never cut or merged.
  - Merged names: "A–B" (heavier first), e.g. "Limassol–Paphos"; when a third joins, the name stays (Daraa absorbed "Quneitra–Western al-Samadania" and is just "Daraa").
  - Old saves will not load once 4b switches the game to the new set (province numbers change).
- **Run 8 (item 4b, fair provinces live):**
  - The fair set replaces the old one outright (no switch back in the game). The old set can still be built for comparison with `npm run data -- --legacy` (into `data/legacy/`, not committed).
  - Old saves (version 1–2) cannot be loaded: Continue is greyed out with "Old save: new map" and a short notice under the title. Converting them was not attempted (province ids and shapes changed).
  - A name in the data that was cut into parts: war placements and the Nusantara site use the most populous part; event triggers, war zones and war goals use every part; a resource deposit named for the unit is shared across its parts (rural people and area; chips by GDP). So "nickel in Central Sulawesi" or "oil in Texas" now shows on every part of the unit, not on one point; item 5 (deposits as map markers) will place them precisely.
  - Terrain lists (mountains, marsh) apply to every part of a listed unit (e.g. all four Sichuan parts are mountains).
- **Run 9 (item 4c, natural cut lines, WIP):**
  - Cut lines follow real admin-2 districts only where geoBoundaries' licence is attribution-only (public domain, CC BY 3.0/4.0 incl. IGO, Open Government Canada, Data licence Germany). **For Nara:** India, Russia, Iran and Ethiopia data are ODbL and Saudi Arabia CC BY-SA (share-alike: our map file would have to carry the same licence). I used a made-up wobbly mosaic there instead. Using ODbL would give India real district lines but put the province map under ODbL; your call.
  - Each district goes to the old rectangle that holds its centre, and the district of each part's named city stays with that part, so parts keep their names, ids and roughly their people; balance (weight) is not re-optimised.
  - A 3 km buffer fills small gaps where geoBoundaries and Natural Earth coastlines differ; it never takes land from a neighbouring part.
  - Province borders with other provinces and countries stay exactly Natural Earth; only the inside cut lines change.
- **Run 10 (item 4c, switched on):**
  - Share-alike sources are not used (Azalea's note): India, Russia, Iran, Ethiopia and Saudi Arabia get the irregular grid. If Nara accepts ODbL for the map file, they can get real districts in one rebuild.
  - Names and ids are kept from 4b; only 9 parts whose named city moved to a sibling part were renamed (list in `rework-plan.md` 4c), because a name pointing at the wrong place is worse than a new name.
  - Save version not bumped: the province count and ids are the same, so this week's saves load (with the new part shapes and their people).
  - People and GDP of the cut parts are measured again from the grid for the new shapes (country totals unchanged); thinly populated parts can differ a lot from 4b.
  - Where admin-2 districts left a part without land (6 units), the grid is used instead of straight lines.
  - geoBoundaries is credited in the game's data credits (meta.json) and in design.md §6.
- **Run 11 (item 5a, resource sites data):**
  - Main source is Wikidata (CC0, like public domain). Global Energy Monitor is blocked from here (403) and its download needs a name and e-mail form, so it was not used; USGS MRDS is reachable but old (mostly closed or U.S. mines), so not used either.
  - Sites cover oil, gas, coal, iron, minerals and food (as in resources.json). Chips get no sites (made in factories). Copper and bauxite have no sites because they are not separate resources yet; **for Nara / game-designer:** add them as resources in 5b–5d?
  - A country's output is split with the province shares already in resources.json; inside a province, better-known fields (more Wikipedia articles) get a slightly bigger share. These shares are guesses, not real per-field output.
  - Where the source has no named site, the game uses an "area" site ("South Kalimantan coal area") inside the province, never a made-up mine name. Farmland sites are the most rural provinces.
  - Reserve life is a typical figure per resource (oil 45, gas 50, coal 70, iron 55, minerals 35 years) varied per site, so most big sites last 30–80 years and about 40 small ones run out in under 20.
  - Five well-known but not producing Wikidata items were removed by hand (list and reasons in `scripts/build-sites.ts`); the site's country is whoever owns the province in the game (disputed areas follow the game's owner rule).

- **Run 12 (item 5b, resource sites engine):**
  - The "base rate" of design §3.3 is set per site, not one number per resource: each site starts at its own data output, so the shares inside a country (e.g. Central Sulawesi 45% of Indonesian nickel) stay. Quality then matters for building cost (higher quality = cheaper level) and for hidden sites' output.
  - Hidden sites get the extraction rate per unit of reserve of the country's own sites (world median if none), so a find at the usual level lasts about as long as that country's usual field.
  - Cost of one level = years of the extra output's value (oil and gas 1.5, coal and iron 2, minerals 2.5) × the level step ÷ quality, at least $30 M; build 24–30 months; upkeep 3% a year. Game estimates.
  - Site projects use no building slot (the site is its own place), and the old 20% "mine bonus" and its generic GDP yield are gone: the value of new output comes through trade (export earnings, fewer imports, royalties).
  - Farmland sites cannot be upgraded (irrigation dams and farm policy do that); site condition stays 100% until missile strikes exist (item 9).
  - The old "capacity trend" (new fields nobody models, e.g. minerals +5% a year) is still on top of the sites, so world output still grows over 10 years (oil +13%, minerals +83%) while single sites run down. To rebalance in 5d.
  - AI rule: every 6 months, if its output of a resource fell below 98% of the start, prices are 15% above the start, or it found a new site, it builds one level on its best site (half the time; at most one at a time; cost under 1% of GDP). AI countries do not build survey offices yet.
  - Save version 4; old saves are migrated (no "start a new game" message needed).
- **Run 13 (item 5c, resource sites on the map):**
  - Icon size follows the value of a site's output a year (log scale, $20 M → smallest, ~$60 bn → biggest). At the whole-world view only the bigger sites show and icons never overlap (about 210 of 879); the rest appear as you zoom in. Your own sites are always placed first.
  - In the Resources map mode the provinces are plain grey (yours a little lighter), and other countries' army, fleet and air counters are hidden so they do not cover the icons (your own and those at war with you still show).
  - The site card shows cost, who pays (the Energy & grid budget line), output, value, state revenue, national GDP gain, years left now and after, and payback. Cost and reserves are labelled "estimated". Only the owner can build; farmland has no upgrade (irrigation does that).
  - The province panel's old "Deposits" line (share of national output) only remains for places without sites (e.g. chips).

- **Run 14 (item 5d, production chains):**
  - **No double growth.** The old "capacity trend" (e.g. minerals +5% a year) no longer touches mines and oil/gas fields: their output changes only through levels, depletion, survey finds and new building. Farmland keeps its trend (crop yields; farmland cannot be upgraded), and so do chips and producers estimated from rents (no sites). Headless 10-year run (seed 1, all countries, `npx tsx scripts/sites-report.ts 1 10`): world output vs start oil 1.10, gas 1.13, coal 1.07, iron 1.09, minerals 1.22, food 1.14 (chips 1.60, factory good); prices oil index 1.20 ($86), gas 1.30, coal 1.17, iron 1.25, minerals 1.50; 79 sites under 10 years left, 9 under a fifth of their reserve; 73 found by surveys; 196 site levels built; 95 processing plant levels worldwide adding $61 bn a year; no plant idle. Seed 7 gives the same picture (minerals 1.23, price 1.45).
  - To get there: minerals demand grows with income elasticity 0.8 (was 1.5, which was matched by the +5% capacity trend; with sites only it pushed the price to 2.5×). AI site building responds to prices: a country whose resource is 25% dearer than at the start looks every 3 months (not 6), may run up to 3 site projects (one per resource), and accepts levels with 10 years left (not 15) costing up to 2% of GDP (not 1%); the chance rises from 50% to 90% with the price.
  - With Indonesia's nickel export ban the world stays about 3–4% short of minerals for years at about twice the start price (before: new capacity closed the gap). The old test threshold (3%) is now 5%; prices still follow shortages.
  - **Chains (design §3.6), game numbers:** refinery: $1.0 bn of crude a level a year → fuel ×1.6; smelter: $0.15 bn of ore → refined metal ×3.0; steel mill: $0.5 bn of iron ore plus coking coal worth 40% of it → steel ×2.5. All plants of one kind in a country share one pool: home output first, then imports as far as the market allows (imports cost 10% extra). Value added = processed value − input. It becomes national GDP over 6 months; the state takes 15% of it as tax; jobs −0.05 unemployment points per fed level (cap −0.5). Below 50% fed a plant counts as idle (red, Desk card). Home steel worth 0.5% of GDP gives the full 10% cut in building costs; fuel from home crude covers that share of oil use in shortages. A level-1 smelter in Southeast Sulawesi: $377 M, +$300 M a year value added (GDP payback ~1.3 years, tax payback ~10 years).
  - Simplification: the ore a plant uses is not taken out of world trade (raw exports stay); only the value added is booked. Refinery, smelter and steel mill lost their generic GDP "yield" (their value now comes from the chain); the chip factory is unchanged (chips stay their own traded good). No separate copper/bauxite resources yet ("minerals" covers them).
  - **Who pays for site projects:** the "Technology and industry programmes" line (the industry capital line) instead of "Power grid". In small budgets (e.g. Indonesia $0.5 bn a year) a mine uses up that line and the rest is extra borrowing (shown on the card); a new "state mining companies" line would be cleaner but changes the budget layout, so it is left for Nara/game-designer.
  - AI: processing plants when they have the raw output (next level ≥ 80% fed, at least half from home, plants using at most half of their own output, in the province of their biggest site, cost under 0.4% of GDP); survey offices with a 25% chance every 6 months in the province of their most valuable site (~10 a year worldwide).
  - Desk cards (source "Resources"): field running dry (explore: +15% of the start reserve for 0.02% of GDP / build a survey office / accept the decline), survey found (open it now / sell the rights for 0.005% of GDP / later), protest at a new mine (compensation / stricter rules −10% output / side with the company), plant short of input (buy through middlemen for a year at +25% / send workers home / wait). Each card comes once per site. Because output slows below a fifth of the reserve, big fields rarely show "10 years left"; small fields do.

- **Run 15 (item 6a, politics engine):**
  - **Nara's open questions (design §12 q4–5), Azalea defaults until he decides:** coups and revolutions CAN happen to the player's country, but only under the design's conditions (a coup needs military loyalty under 40, and its chance grows with the army's share of power; a stable democracy has a near-zero chance: Indonesia at the start 0%). You keep playing as the new government unless you choose "flee" (then the game is over and the country runs on its own). Party names stay neutral until Nara decides (parties come in 6b).
  - **Start types** come from the leader data's government type plus `elections.json` "competitive": presidential and semi-presidential → presidential democracy; parliamentary → parliamentary democracy; directorial (Switzerland) → parliamentary; one-party → single-party state; absolute monarchy → monarchy (ruling); theocracy → religious-led republic; any democracy type whose elections are not competitive → dominant-party system (24 countries, e.g. Russia, Egypt, Venezuela, Cambodia). Count: presidential 62, parliamentary 51, constitutional monarchy 35, dominant-party 24, military 7, ruling monarchy 6, single-party 6, interim 6, religious 3. **Uncertain** (listed in `politics-depth.json`): Afghanistan (emirate with no elections, as religious-led republic), Vatican, Cambodia (keeps its monarch), Singapore (left parliamentary), Switzerland, and the six transitional countries.
  - **New ninth type "Interim government"** (not in the design table) for the six countries the data calls transitional (Bangladesh, Haiti, Libya, Syria, Yemen, Western Sahara): no elections, fast reform, coup risk 1.2, promises elections. Forcing them into "military government" seemed wrong.
  - **Ideology strain is measured from the start:** each country's own start gap between its laws and its society counts as normal, so the game starts unchanged. Moving laws further from society costs up to −8 stability; moving closer wins back up to what the start gap was. Positions are game estimates (e.g. "Press: controlled" = authority +75). Society leans state-led in most countries (workers are the biggest faction).
  - **Faction power** uses the group sizes × a voice table per government type (e.g. military voice 1 in democracies, 30 under a military government). It is separate from the old Stage 3 approval/support weights for now (to unify in 6d).
  - **Loyalty** = the group's approval + fading terms (demands, reforms, coups) + one extra term from stability (my addition, so coups and revolutions come mostly in fragile states): below stability 35 every faction loses 0.6 per point (max −20); above 60 it gains 0.25 per point (max +8).
  - **Demands:** 56 (8–10 per faction), one at a time per faction, each standing 6 months, new one 2–6 months after. Law demands move the law one step (and count as met if the law already stands there at the end). If a demand never reached your Desk (Desk full), it lapses with no penalty. The six old fixed group-demand cards (minimum wage, fertiliser, youth jobs, business tax, officers' pay, pensions) became demands.
  - **AI countries** use the same coup and revolution rules. They meet demands with chance 0.25 + 0.6 × faction power (+0.2 if loyalty < 40), refuse 10% × (1 − power), ignore the rest; they pay a one-off cost instead of lasting budget/tax changes and skip law steps that would raise their strain or cost stability. AI reforms are rare: only military or interim governments with stability ≥ 50, 1% a month, toward dominant-party / presidential democracy. When protests break out, an AI with a loyal army (≥ 50) and no elections cracks down; otherwise it negotiates (60%) or concedes. AI always resists coups.
  - **Reform support:** a faction supports a reform if its loyalty, plus up to ±20 for power gained or lost, plus 15/10/5 if the target is its 1st/2nd/3rd preferred type, minus 10 if the current type is its favourite, reaches 50. Free democracies need factions with ⅔ of power (a stand-in for "⅔ of parliament" until parliaments exist in 6b); others 50%. Reform takes 12 / 18 / 24 months (fast / medium / slow types).
  - **Coup outcome:** if the government resists, the coup still wins with 30% + military power + (50 − stability)/200 (between 15% and 85%). A failed coup: −5 stability, plotters purged (military loyalty +15). A coup within a military government is a new junta (counted as a coup, not a type change).
  - **Revolution outcome:** concede = a forced reform one step toward what the protest faction prefers (no checks, cannot be cancelled), negotiate = one-off 0.3% of GDP and +15 loyalty, crack down = needs military loyalty ≥ 50 (then 50% + military power to succeed; −8 relations with every democracy, youth loyalty −20); a failed crackdown brings the faction's favourite type and a new leader.
  - **Law gates (minimal for now):** e.g. democracies cannot pick "Press: controlled" or "Internet: controlled", military governments cannot have "Emergency powers: none". Changing type moves such laws to the nearest allowed level. Full constitution laws in 6b.
  - **10-year numbers (all countries, AI only, `npx tsx scripts/politics-depth-report.ts <seed>`):** seed 7: 3 coups (Guinea, Niger, Gabon; all inside military governments), 0 revolutions, 3 reforms, 3 type changes, 14 mass-protest crises (most ended by a deal or a concession); seed 8: 0 coups, 2 revolutions (Libya, Niger), 1 reform, 3 type changes; seed 9: 4 coup attempts / 3 coups (South Sudan, Egypt, Syria), 1 failed (Bahrain), 2 reforms, 5 type changes. Countries with protests again and again: Iraq, Somalia, Libya, Sudan, Yemen. No NaN; a 10-year world run takes about 7 s.
  - Save version 5: older saves load and get their government types added (no "new game" message needed).

- **Run 16 (item 6b, parties, parliament, constitution laws):**
  - **Party names (Nara's open question):** neutral "Party A (centre-left, open)" until Nara decides. The letter goes left to right on the economy line; "open" or "order" is added when the party is 20+ from the middle on the authority line. There is a `realName` field and an empty `realNames` table in `politics-depth.json` for real names later. The old real names in `elections.json` (e.g. PDI-P, the two US parties) are now only used where a country has no parties (fallback).
  - **How many parties:** free democracies 3-6 (seeded by the country, the same every game), 2 in USA, Jamaica, Malta, Bahamas, Barbados (data list); dominant-party systems 3 (ruling one ~70%), religious-led republics 2 (ruling one 60%); military governments, single-party states, ruling monarchies and interim governments have none. Positions come from the factions (blended 30% toward society), the ruling party sits at the government's position. Because society leans state-led in most countries (6a), many parties are "centre-left"; that follows the faction data.
  - **Start:** the ruling party starts as the largest party (30%, at least 100/n + 4) because it won the last election; its "core vote" is solved so the start is steady.
  - **Votes each month:** 45% core vote (the coalition keeps less of it when overall approval is low: (approval/50)^1.5, 0.4-1.5) + 55% from the six groups by their size, split between parties by closeness (exp(-distance/35)), with the coalition's share scaled by that group's approval (approval/50, 0.35-1.7). Shares move a third of the way each month. 300 seats, proportional (largest remainder).
  - **Elections:** votes = shares × a random swing (about ±18%); the largest party leads the government and forms a coalition with its nearest parties until it has more than half of the seats. A new ruling party brings **a short list of law changes** (up to 2 one-step changes of ordinary laws that bring the laws closest to its position; applied for AI countries, promised for the player, who decides), rather than a slow drift: easier to see and explain. Not-free elections (dominant-party) keep the ruling party.
  - **10-year numbers (all countries, `npx tsx scripts/parties-report.ts <seed> 10`):** seed 1: 333 elections in 150 free democracies, the ruling party changed 127 times (38%), in 92 countries; seed 7: 36%. No NaN. (Real-world incumbents lose roughly 35-50% of elections, so this is in range.) Test seed 11 must stay between 20% and 55%.
  - **Parliament support:** the ruling party always backs its government; coalition partners back a law unless the new level is 20+ further from them; other parties back it if it moves toward them. Laws need more than half of the seats; constitution laws and type reforms two thirds (200 of 300 is enough). Big budget changes (a tax ±3 points, a budget line ±25% (at least 0.1% of GDP), a pension/benefit setting ±0.15) need the coalition's majority; smaller changes pass without a vote. Desk options and faction-demand law steps are treated as already negotiated (no vote). Reforms: with parties, factions need 50% of power plus 2/3 of seats (design §4.4); the 6a stand-in (factions with 2/3 of power) only remains without parties.
  - **Deal card:** when one more party would tip the vote, the smallest such party offers a deal: fund a programme for its voters (0.03% of GDP once, +2 approval of the group closest to it) or back one law step toward its position; "no deal" is the default. The card can go one over the Desk limit (you asked for the change). AI countries take a deal half the time (one-off cost).
  - **Constitution laws (game estimates):** Elections free / restricted / none; Press = the existing "Press freedom" law; Term limits yes / no; Courts independent / appointed; Regions federal / devolved / central. Small effects, e.g. appointed courts: growth −0.1, business −3, clean government −4, stability +0.5; no term limits: youth −2, business −1, stability +0.5; federal: farmers +2, stability −0.5; central: farmers −2, stability +0.5, growth −0.05. Change cost: stability −2, then locked 36 months. Start: federal for 26 countries known as federations (USA, Germany, India, Brazil, Russia, Nigeria, ...), devolved for other democracies (Indonesia: devolved), central otherwise; term limits in presidential systems.
  - **Allowed levels by type (`politics-depth.json` constitution):** free democracies: free elections, press free or limited, independent or appointed courts (presidential: term limits required); dominant-party: restricted elections, press limited or state-run, appointed courts; single-party / military: no elections, appointed courts, regions devolved or central; ruling monarchy: restricted or no elections, no term limits; religious-led republic: restricted elections; interim: open. The 6a gates for internet control, emergency powers and religion are kept in the same table. Every country's start levels are moved to the nearest allowed level (no effect at the start).
  - **Save:** version stays 5; saves from 6a get the four new laws and parties when loaded (strain unchanged).
  - **Known gap:** the leader keeps the real party name from the leader data (e.g. Prabowo, Gerindra) while the parliament shows neutral parties (Indonesia: Party E rules); after the first change of ruling party the leader is named after the neutral party. Real names would fix this (Nara decides).
  - **Seen in play:** Germany's first election (Feb 2025) changed the ruling party in the test run (as happened in reality); in Indonesia, "Regions: federal" got only 45% of seats (no single party could tip it).

- **Run 17 (item 6c, Politics screen):**
  - **Tabs instead of one long page:** Ideology / Government / Parliament / Factions / History. The leader and the three score boxes stay on top. The old "Approval by group" bars were dropped from Politics (each faction's loyalty, which starts from its approval, is in Factions; approval by group is still in the monthly report).
  - **Compass direction:** order (central authority) at the top, open at the bottom, state-led left, market-led right. It zooms in (edges at ±50 or ±75) when every dot is near the middle, with a small "zoomed" note, otherwise most dots overlapped. Factions are circles with 2 letters (Wo, Bu, Fa, Yo, Re, Mi), parties are squares with their letter, G = government, S = society, with a dashed line between G and S (the strain).
  - **Law suggestions:** the Ideology tab lists up to 3 one-step law changes that cut the strain most (only levels your type allows). It does not check parliament (the Laws panel does).
  - **Reform button with a short parliament:** when every other check passes but parliament is under two thirds and one party could tip it, the button says "Ask parliament (make a deal)" and the order puts the deal on the Desk (6b rule). With no party able to tip it, the button is disabled with the reason.
  - **Vote trend** = where the party's share is heading this month (the target the shares move toward), shown as ▲/▼ points; flat at the start of a game.
  - **Laws panel:** options blocked by the government type are disabled with "change the government type first"; options parliament cannot pass and no party can tip are disabled; options one party could tip say "Make a deal".
  - **Event wording:** coup: "If it succeeds (or you go along), the country becomes a military government and you keep playing it as the new leadership. If you flee, your game ends."; option texts say the same. Protests: say what conceding and a deal do; "Crack down" became "Send in the security forces (needs army loyalty 50+; if it fails, the government falls)".
  - **Game over (after fleeing):** shows what happened, time played, type changes, last stability/approval; buttons Start again (same country, new game), Back to the main menu, Keep watching (the country runs on its own, no orders). The smoke script injects a coup event to test it (a real one needs a disloyal army).
  - **Not done here (6d):** non-democracies show "No elected parliament" (no inner-circle view); demand cards link to the Desk panel, not to the exact card.

- **Run 18 (item 6d, politics balance and the last Desk cards):**
  - **War and the army (design §4.8):** each own province newly lost to the enemy in a month: military loyalty −2 (max −8 a month); each province won back or taken: +1 (max +4); casualties above 1% of the armed forces in a month: −1 per point (max −4). All fade over 12 months. Combined with the turmoil term, a losing war can bring a coup in a country with a strong army voice.
  - **One approval/power model:** national approval = groups weighted by size × the democracy voice table (the "popular" weights). "Support of powerful groups" (which drives stability in non-democracies) = the faction power shares of the government type (size × that type's voices in `politics-depth.json`). In a free democracy the two are the same. The old Stage 3 "nonDemocracy" voice in `economy-rules.json` is now only a fallback for a country without a government type. Effect in the 10-year runs: no visible change in the counts.
  - **Protest talks as a Desk deal (§4.4 road 3):** "Negotiate" gives +2 stability for 3 months and puts "Protest leaders send their terms" on the Desk at once (urgent, 20 days, not counted in the month's 2-4 cards): full terms = 0.3% of GDP once, one law step that brings the laws closest to the protest faction, its loyalty +15, stability +5, no new protests for 36 months; smaller package = 0.12% of GDP, +6, +2, 12 months; walk away (the default) = loyalty −6 and protests can return after 3 more months of stability under 20. AI: full terms 60%, else the small package.
  - **Reform offer (§4.4 road 2):** now when the ruling party is re-elected into its **2nd term in a row** with 60%+ of seats for its coalition (6b needed a 3rd term, which almost never happened inside 10 years). The card says whether the checks pass right now. **AI** takes the offer only for a switch between presidential and parliamentary democracy, with stability 50+, 10% of the time (first try without these limits: 13-19 AI reforms a decade, including the UK, Sweden and New Zealand abolishing their monarchies and Turkmenistan becoming a free democracy; unrealistic).
  - **AI parliament deals:** the AI pays for a deal when the faction asking has 25%+ of power or loyalty under 40; otherwise half the time (6b rule).
  - **Bug fixed (found in play):** factions that supported a reform also got the −15 "loses power" loyalty hit when it began, so their support fell and every such reform was cancelled the next month (Indonesia → dominant-party system was cancelled after 1 month). Now only factions that opposed it and lose power get −15. A forced reform (conceding to protests) still hits every loser.
  - **Deal card wording:** says how many seats short, the cost on the option ("0.03% of GDP once"), "Back their law in return", and what happens if you do nothing. A deal for an ordinary law still costs 0.03% of GDP; a deal for a two-thirds vote (constitution law or a change of government type) now costs 4 times as much, 0.12% of GDP (in play, a whole change of system for $419 million felt too cheap). Both may still be cheap; raise them if deals feel too easy.
  - **Balance numbers (`npx tsx scripts/politics-balance-report.ts world <seed> 10`, land war on; before → after 6d):**
    - Coups per decade: 3 / 0 / 3 → 3 / 0 / 3 (seeds 7/8/9), all in fragile states (military, interim or start stability under 40); none in stable democracies. Revolutions: 0 / 2 / 0 → 0 / 2 / 0. Mass-protest crises ending in a deal or concession: 12 / 13 / 15 → 11 / 14 / 17, all fragile.
    - AI reforms per decade: 3 / 1 / 2 → 5 / 2 / 3 (now including 1-2 presidential ↔ parliamentary switches such as Lithuania, South Korea, Slovenia).
    - Ideology strain: the median country ends 1.2-1.4 points of strain **below** its start (AI only takes law steps that bring laws closer to society), so the strain term is a small bonus: median +1.3 stability, 90th percentile +2.5; nobody near the −8 cap. Strain matters for the player who moves laws away from society.
    - Ruling party changed in 36-38% of free elections (unchanged).
    - Player, Indonesia, 2 years, no answers (`player 7 2 IDN`): 33 Desk cards a year (ministry 14.5, faction demands 8, regional 4.5, trade 3.5, diplomacy 2.5): inside the 25-40 target; demands are a quarter, not a flood. A random one-step law change is blocked by parliament 29-42% of the time, about half of those can be fixed with a deal.
  - **Play-check (`scripts/smoke-rework14.cjs`, 1366x768):** Indonesia a year at speed 4, answering every card: 35 cards; Minimum wage → Generous was blocked (48% of seats), the deal with Party F (0.03% of GDP) passed it; the reform to parliamentary democracy needed a deal too (62% of seats) and was 11/18 months along after a year; stability 42.8 → 39-41, approval 50 → 50-54. Mali (military government): stability ~10, army loyalty 34-50, coup chance ~0.3% a month; in one run a new junta took over in month 4; no mass protests because no faction has 35% of power under a military government (the screen now explains this).
  - **Open points:** Indonesia starts at stability 42.8, just above the reform line (40), and a skipped year drifts to ~40, so reforms are often closed to a passive player (that is the design's line; lower it if Nara finds reforms too hard). Under military governments protests almost never happen (only the army is strong enough); coups are the road there. The protest law step can look odd (e.g. workers asking for a "partly independent" central bank: it is the step that moves the laws closest to them on the two axes).
- Decision to review (rework, Azalea, 11 Dec): district borders that use share-alike data (ODbL for India, Russia, Iran and Ethiopia; CC BY-SA for Saudi Arabia) are left out until Nara decides. Those countries get irregular made-up cut lines instead.
- 11 Dec ~22:00 WIB: play page republished (v10) with the fairer provinces and natural borders (item 4).
- 12 Dec ~10:00 WIB: play page republished (v11) with resource sites on the map (items 5b and 5c).
- 13 Dec ~01:00 WIB: play page republished (v12) with production chains, the politics engine and parties (items 5d, 6a, 6b).
- 14 Dec ~01:10 WIB: play page republished (v13) with the full Politics screen and real sea areas with straits (items 6c, 6d, 7a, 7b).
- 14 Dec, run 25 (item 12a): a game tester played the reworked game like Nara would (Indonesia 1 year, Russia at war, Iran at Hormuz, Mali) and checked his 10 complaints: 7 fixed (speed, politics, building previews, war progress, sound, resources, missiles), provinces mostly fixed (Mali's desert provinces still big), sea/air partly (a map bug puts air-region names and distances in the wrong place), research not done yet (waiting for Nara). No crashes or console errors; 381 tests pass. Report: `playtest-rework-2026-12-14.md`. The automatic runs end here; the fixes list is in `rework-plan.md` item 12b.
