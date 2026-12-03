# Project Sovereign — Design Document

Version 0.1 · 3 Dec 2026 · Owner: Games CEO (design help: `game-designer`) · Working title, Nara can rename.

**One line:** lead any real country from **1 January 2025** in a real-time-with-pause grand strategy game
where running the country (economy, budget, politics, diplomacy) matters as much as war.

**Originality rule:** same genre and mechanics as other grand strategy games are fine. We never copy
another game's name, art, UI look, music, text or content (e.g. Hearts of Iron IV). Our look: deep navy
map, muted atlas colours, gold accent, clean modern panels.

All numbers below are **first-pass guesses** to be balanced with play-testing. "pts" = percentage points.

---

## 1. Pillars

1. **Run the country.** Budget, taxes, growth, approval and elections are a full game on their own.
   A player who never fights a war should still have a good game.
2. **War is real, never free.** War is a core pillar, but declaring it costs approval, money,
   relations and stability, and losing has consequences at home.
3. **The real world on 1 January 2025.** Real borders, real figures, real leaders, neutral tone.
   Anything uncertain is marked as such (e.g. leaders are "unverified" until checked).
4. **Easy to read, fast on a school laptop.** Every number can be explained in one tooltip. The map
   stays smooth on integrated graphics.
5. **Built in playable stages.** Each stage ends with something Nara can play and show.

## 2. Core loop

Pause → look at the map and the monthly report → change budget, laws, diplomacy or armies →
unpause → watch the month unfold (events pop up and pause the game) → react.

---

## 3. The 8 systems

### 3.1 Map & provinces (Stage 1: done)

- **2,476 provinces** in **200 countries**, made from 4,593 Natural Earth admin-1 units.
- Countries with many tiny units are merged into bigger provinces. Target per country:
  `target = round(0.8 × (√(area km² / 1000) + 2 × √(population in millions)))`.
  Example: Indonesia (1.9M km², 283M people) → 0.8 × (43.6 + 33.7) = 62 → keeps all 33 provinces.
  UK (243k km², 70M) → 0.8 × (15.6 + 16.7) = 26 → its 232 councils become 16 regions.
- Territories under 50,000 km² (e.g. Bermuda, Hong Kong) and countries under 2,000 km² (e.g. Singapore,
  Malta) are one province each.
- Each province has an **owner** and a **controller** (occupied provinces are drawn with stripes in the
  controller's colour). At start only Crimea and Sevastopol differ (owner Ukraine, controller Russia).
- Planned province attributes (Stage 2–6): population share, terrain (plains, forest, hills,
  mountains, desert, jungle, marsh, urban), infrastructure 1–10, resources (oil, gas, minerals,
  farmland), factories (civilian, military).

### 3.2 Time (Stage 1: done)

- One tick = one day. Day 0 = 1 January 2025. Pure integer calendar (leap years correct).
- Speeds: **1, 2, 4, 8, 16 days per real second** for speeds 1–5. At most 4 days are simulated per
  frame, so slow laptops slow down instead of freezing.
- Monthly systems run on the 1st of each month; yearly systems on 1 January.
- The game starts paused. Space = pause, keys 1–5 = speed.

### 3.3 Economy (Stage 2)

State per country: GDP `Y` (US$/year), population `P`, tax take `τ` (% of GDP), spending `σ` (% of GDP)
split into categories, debt `B` (% of GDP), inflation `π` (%/year), unemployment `u` (%).

Starting values come from the data (`countries.json`): GDP, population, growth, inflation,
unemployment, IMF government revenue (→ `τ`), spending (→ `σ`), debt (→ `B`), military % of GDP.

**Budget categories** (player sliders, % of GDP): military, health, education, infrastructure,
welfare, research, administration (police, courts, civil service). Debt interest is automatic.
Starting split when only the total is known: military from data, the rest split
health 20%, education 18%, infrastructure 12%, welfare 30%, research 3%, administration 17%.

**Monthly formulas** (annual rates applied as /12 or ^(1/12)):

- Tax actually collected: `τ_eff = τ × (0.8 + 0.2 × stability/100)`.
- Interest rate: `i = 2% + 3% × max(0, B/100 − 0.6) + 0.5 × max(0, π − 3%)`.
- Deficit (% of GDP): `d = σ + i × B − τ_eff`.  Debt: `B ← B + d/12 − B × g_nominal/12`.
- GDP growth (pts per year):
  `g = g_trend + g_invest + g_tax + g_stability + g_war + g_events`, clamped to −15…+12%.
  - `g_trend`: starts at the country's real 2024 growth and moves 10% per year towards its potential
    `1.5% + 4% × (1 − min(1, GDP per person / $50,000))` (poorer countries can grow faster).
  - `g_invest = 0.15 × (infrastructure − 2.5) + 0.10 × (education − 4.5) + 0.25 × (research − 1.0)`,
    using the 12-month average of each (% of GDP), capped at ±1.5 pts.
  - `g_tax = −0.10 × max(0, τ − 35)` (very high taxes slow growth).
  - `g_stability = 0.04 × (stability − 60)`, capped −2.0…+0.4.
  - `g_war = −1.5` per war fought on own soil, `−0.5` per war abroad.
  - Then `Y ← Y × (1 + g)^(1/12)`.
- Inflation: `π ← π + 0.10 × (π_target − π) + 0.8 × (d − 3)/12`, with `π_target` 2.5% (rich) or 3.5%.
- Unemployment (Okun's law): `u ← u − 0.35 × (g − g_potential)/12`, kept within 2–40%.
- Trade income, factories and resource shortages: Stage 6.

*Sanity target:* with no player changes, 10 simulated years should keep every country's growth
between −5% and +9% per year and no debt explosion for countries starting below 90% debt
(this becomes a Vitest test).

### 3.4 Domestic politics (Stages 2–3)

- **Approval** 0–100 (how much people like the government) and **stability** 0–100 (how calm and
  orderly the country is). Starting values: 50 approval; stability by government type and data
  (first pass 65; transitional/civil-war countries 30).
- Monthly approval: `A ← A + 0.10 × (A_target − A)` where
  `A_target = 50 + 3 × (g − 2) − 2 × max(0, π − 3) − 1.5 × max(0, u − 5) − 0.8 × (τ − τ_start)
  + 0.6 × (health + welfare + education − their start values) + war + events`.
- Stability target: democracies `0.6 × A + 28`; non-democracies `0.4 × A + 0.5 × (administration
  and military effect) + 25`. Below 40: protests; below 20: unrest events, growth penalty.
- **Elections** (democracies, Stage 3): on a term schedule from data. Incumbent wins with chance
  `1 / (1 + e^(−(A − 48)/6))`. Losing changes the leader and party (new policy priorities).
- **Laws/policies** (Stage 3), each with a trade-off, e.g. conscription (manpower vs approval),
  trade openness (growth vs vulnerability), emergency powers (stability vs approval and relations).
- **Events** (Stage 3): JSON files with trigger, mean time to happen, text and 2–3 options with
  effects. Disasters, scandals, protests, crises. Real-world events after 1 Jan 2025 can be optional
  "historical" events (e.g. scheduled leader changes), off by default.

### 3.5 Diplomacy (Stage 5)

- **Relations** −100…+100 between every pair. Start: shared military alliance +50, shared bloc +25,
  defence pact +60, otherwise 0 (rivalries added as data, sourced). Drift 1 pt/month to the base.
- **Alliances/blocs** from `game/data/blocs.json` (NATO, EU, CSTO, ASEAN, SCO, BRICS, GCC, AU, …).
  Military alliances and defence pacts can call members into wars.
- **Trade deals:** +0.2 pts growth each for both sides, max +1 pt.
- **Sanctions:** target loses `4 pts × (GDP of sanctioning countries / world GDP)` of growth;
  each sanctioner loses 0.1 pts.
- **War justification:** building a justification takes 90 days and needs a reason (claim, threat,
  ally request). Declaring war: −5 approval with justification, −20 without; −10 stability without;
  relations −30 with everyone and −40 with the target's allies. World tension rises.
- **UN-style votes** (Stage 6): yearly resolutions; voting against your friends costs relations.

### 3.6 Military (Stage 4; navy and air Stage 6)

- **Manpower:** available = population × recruitable share: volunteer 0.25%, limited conscription
  1%, extensive conscription 2.5%, total mobilisation 5% (each step costs approval and growth).
- **Divisions** of ~10,000 soldiers; templates: infantry, mechanised, armour, artillery, special
  forces. Starting divisions = armed forces personnel / 15,000 (data year shown).
- **Production:** military factories make equipment; efficiency starts at 30% and rises 1%/week to
  100%. Factories at start ≈ military spending.
- **Daily combat:** damage dealt = attack × equipment level × supply (0–1) × organisation/100 ×
  terrain modifier × random 0.9–1.1. Terrain penalties for the attacker: plains 0%, desert −10%,
  hills −25%, forest/jungle −30%, marsh −40%, urban −40%, mountains −50%, river crossing −30%.
  Defender dug in for 5+ days: +25%. A side whose organisation reaches 0 retreats.
- **Supply:** from the capital along infrastructure; supply factor = min(1, infrastructure / need).
- **Occupation:** controller changes; occupied provinces give little tax and have resistance.
- **Peace conference:** war score from occupied provinces (weighted by GDP share) and battles; demands
  (provinces, reparations, regime change) cost points.
- **Nuclear weapons:** only an abstract deterrence rule. Nuclear-armed states (list to be sourced in
  Stage 4) cannot be fully conquered; pushing them too far raises world tension to crisis level.

### 3.7 Research (Stage 6)

- Research points per month `RP = 30 × (research spending, $ billions per month)^0.4`.
  Example: USA ≈ 177 RP, Indonesia ≈ 20 RP.
- Tech costs: tier 1 600 RP, tier 2 1,500, tier 3 3,000. Catch-up: −50% if countries with half of
  world GDP already have the tech.
- Branches: economy (automation, AI, renewables, biotech), military (drones, cyber, missile defence,
  hypersonics, electronic warfare), society (healthcare, education tech, e-government).

### 3.8 AI nations (Stage 5)

- Each country has an `aiSeed` (already in the game state) → personality: aggression, caution,
  ideology weights.
- Monthly: budget AI keeps the deficit near 3% of GDP and adjusts taxes by ±0.5 pts per quarter;
  raises military spending when threatened.
- Threat score for each neighbour = their military power / ours × (1.5 if relations < 0, else 0.5).
- War only when: a justification exists, power ratio > 1.8, aggression check passes, and the target is
  not protected by a stronger alliance or nuclear deterrence.
- At war: assign divisions to fronts by threat; ask for peace when war score < −40.

---

## 4. Build stages

| Stage | What becomes playable | Done when |
|---|---|---|
| **1. World map** ✅ | Real borders, 2,476 provinces, pan/zoom, hover/click info, menu → choose nation → game view, date ticks | Tests + build pass; screenshots at 1366×768 with no console errors |
| **2. Run a country** | Budget and tax sliders, GDP growth, debt, inflation, unemployment, approval, monthly report; peaceful sandbox | 10-year sim test keeps numbers sane; Nara can play 5 years without anything breaking |
| **3. Politics** | Stability, laws/policies, elections, data-driven events | Elections can change the leader; at least 30 events |
| **4. Land war** | Divisions, recruitment, movement, combat, occupation, war declaration, peace conference | Combat test: stronger/dug-in side wins; a war can be started and ended |
| **5. Diplomacy + AI** | Relations, alliances, sanctions, trade; AI runs economy, diplomacy and armies | AI-only world runs 10 years without crashing; AI declares wars rarely and sensibly |
| **6. Depth** | Research, navy and air, resources and trade routes, save/load, tutorial, balance, hosting (e.g. GitHub Pages) | Full game playable from the web on a school laptop |

## 5. Technology

- Browser game: TypeScript + Vite, PixiJS (WebGL 2) for the map, plain HTML/CSS for panels, Vitest.
- `game/src/sim/` is pure TypeScript (seeded random, `tick()` per day, no DOM) so it can be tested and
  later run in a Web Worker. `game/src/map/` and `game/src/ui/` only read state.
- Map drawing: one triangle mesh for all province fills, colours looked up from small data textures
  (so recolouring a province costs bytes, not a rebuild); borders are thick-line meshes with a
  constant on-screen width; picking uses a grid + point-in-polygon. Renders only when something
  changes (saves laptop battery).
- Save/load (Stage 6): JSON in IndexedDB, with try/catch so the game still works without it.

## 6. Data sources and licences

| Data | Source | Licence | Used for | Credit in game |
|---|---|---|---|---|
| Province and country borders | Natural Earth 1:10m admin-1 and admin-0 (v5.x, via GitHub `nvkelso/natural-earth-vector`) | Public domain | provinces, countries, names | "Map: Natural Earth" (optional, shown) |
| Cities | Natural Earth populated places | Public domain | capitals, largest city per province | — |
| Population, GDP, growth, inflation, unemployment, tax revenue, debt, military % of GDP, armed forces | World Bank Open Data (World Development Indicators API) | CC BY 4.0 | country starting values | **Required**: "Data: World Bank (CC BY 4.0)" (shown) |
| Military spending (original source) | SIPRI Military Expenditure Database, via World Bank | SIPRI terms (free use with attribution); **check before any commercial release** | military % of GDP | credited in Data & credits |
| Armed forces personnel (original source) | IISS Military Balance, via World Bank | via World Bank CC BY 4.0; IISS copyright on the original | starting army size | credited in Data & credits |
| Government revenue, spending, balance, debt; GDP/population for Taiwan and Eritrea | IMF World Economic Outlook and Public Finances in Modern History (DataMapper API) | IMF copyright and usage terms: free use with attribution; **check before any commercial release** | budget starting values, gaps | "IMF" (shown) |
| Leaders, alliances, disputed-territory rules | Compiled by the team (no Wikidata access); every leader `verified: false` | Our own work | leaders, blocs, owner/controller | marked "unverified" in game |
| Libraries/tools | PixiJS (MIT), topojson-client (ISC), earcut (ISC), polylabel (ISC, build only), mapshaper (MPL-2.0, build only), Vite (MIT), Vitest (MIT) | as listed | code | — |

Data rules: economy figures are the latest year from 2015–2024 (what was known on 1 Jan 2025), with the
year and source shown next to every number. Missing figures are `null` with a written reason.
Borders follow Natural Earth's default ("de facto") view, except Crimea (see status.md decisions).
