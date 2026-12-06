# Daulat — Stage 5 test report (diplomacy + AI)

Tester: game-tester · 6 Dec 2026 · build from `game/` as of Stage 5 step 2 · Chromium headless, 1366x768
(plus one 1024x640 check), deviceScaleFactor 1, served with `npx vite preview --port 4173`.

**Result: checks PASS, gameplay FAIL (5 major bugs).** 0 console errors, 0 warnings except the usual
headless "GPU stall due to ReadPixels", 0 NaN/undefined/null on screen, save/load keeps diplomacy state.

## 1. Automatic checks

| Check | Result |
|---|---|
| `npm test` | 12 files, **145 / 145 pass** (25 s) |
| `npx tsc --noEmit` | OK, no errors |
| `npm run build` | OK (main chunk 689 kB, no warnings) |
| `scripts/smoke-stage2.cjs` | exit 0, 0 errors, 0 problems |
| `scripts/smoke-stage3.cjs` | exit 0, 0 errors, 0 problems |
| `scripts/smoke-stage4.cjs` | exit 0, 0 errors, 0 problems |
| `scripts/smoke-stage5.cjs` | exit 0, 0 errors, 0 problems (a year at speed 5 = 25 s) |

(Smoke screenshots were written to the scratchpad so the project's 10–31 shots were not overwritten.)

## 2. AI-only world, 10 years (`npx tsx scripts/diplo-report.ts <seed> 10`, seeds 1–5)

| Seed | New AI wars | Pacts made by the game | New sanctions | Trade deals in force |
|---|---|---|---|---|
| 1 | Venezuela→Guyana 2031, Türkiye→Cyprus 2032, Russia→Georgia 2033 | ISR+USA, DZA+ESH, ETH+IND, DMA+USA | 5 | 50 |
| 2 | none | DZA+EGY, DZA+ESH, GUY+USA, ISR+USA | 1 | 53 |
| 3 | **USA→Cuba Aug 2025**, Israel→Syria 2029, Russia→Georgia 2033 | ISR+USA, GUY+USA, ETH+IND | 7 | 68 |
| 4 | Venezuela→Guyana 2031 | DZA+ESH, ISR+USA, ETH+IND | 1 | 50 |
| 5 | **USA→Cuba Jun 2027**, Russia→Georgia 2033 | DZA+EGY, ISR+USA, GUY+USA, DZA+ESH | 5 | 58 |

Starting wars: Russia–Ukraine ends in a ceasefire Nov 2026 – May 2027 in every seed; Israel–Hamas ceasefire 2026.

**Judgement**
- **Rare: yes** (0–3 new wars per 10 years, never two in one year). Sanctions are rare and sensible
  (Russia on Baltic states/UK/US, China on Taiwan/Philippines, Türkiye on Cyprus). **No allies sanctioned each
  other** in any seed (checked every sanction against military alliances).
- **Plausible: partly.** USA invading Cuba (2 of 5 seeds, once in the first year) is absurd. Türkiye invading
  Cyprus (an EU member) brings no EU reaction at all (no new sanctions on Türkiye). Odd pacts: Ethiopia+India
  (3 of 5 seeds), Dominica+USA, Western Sahara+Algeria. Trade deals between EU members (Austria+Belgium,
  Estonia+Latvia, Belgium+Luxembourg) and India+Kosovo (India does not recognise Kosovo).
- **Varied: weak.** The same 5 wars repeat (Russia→Georgia 3/5, USA→Cuba 2/5, Venezuela→Guyana 2/5).
  AI wars end in 2–4 months with the attacker annexing what it holds, even at war score 0.0 (Venezuela–Guyana:
  Guyana has no divisions, decision 44).
- **Relations drift oddly:** Russia–Ukraine goes from −65 to about −5 within a year of the ceasefire (no
  Russia–Ukraine rivalry in `data/diplomacy.json`); USA–Russia ends at −95/−100. ~150 countries count as
  "threatened (≥ 1.5)", including by their own allies (Belgium←France, Austria←Italy, Australia←Indonesia).
- Growth effects: Belgium is the top winner in every seed (+0.68–0.78); Taiwan/Philippines −0.8 when China
  sanctions them (plausible); Russia +0.6–0.74 in some seeds (sanctions are measured against the start, so
  trade deals with friends make it a net winner).

## 3. Browser play

- **Indonesia, 5 years at speed 5:** diplomats to Australia and Malaysia, defence pact + trade deal with both,
  sanctions on Myanmar, justified war on Timor-Leste, divisions moved in, ceasefire, then 5 years with yearly
  checks, map modes, 1024x640 resize, save + Continue.
- **Ukraine, 2 years:** pact/trade/diplomats with Poland and the USA, sanctions on Belarus, peace dialog with Russia.
- **USA, 2 years:** pact to Taiwan, trade deal + diplomats with India, lift sanctions on Venezuela, sanctions on
  China, unjustified-war warning on Cuba, call to arms (Russia→Estonia war **added by the test script** through
  `game.orders`, because the AI never attacks NATO by itself).

What worked: every button has a clear hint or a disabled reason ("Already allies", "You cannot sanction an
ally.", "You are at war with them: make peace first.", "Alliances from the start (like NATO) cannot be left in
this version."); previews ("They would say yes (+17)") matched the real answers every time; the "why" tooltips
add up; sanctions and counter-sanctions show on both sides (Belarus and China sanctioned back); the unjustified-war
warning lists all costs; justified war costs −5 approval and −30 relations as described; the ceasefire option
works; news shows in the ticker and the panel; call to arms appears and Accept puts you in the war;
**save + Continue gave an identical diplomacy state** (diplomacy, alliances, relation changes compared as JSON);
Diplomacy and Military map modes draw correctly; 0 console errors in all 3 games.

## 4. Bugs

### Major

**M1. Ukraine can end the war with Russia on day 1 and get Crimea back.**
Steps: New game → Ukraine → War panel (W) → Russia–Ukraine war → Propose peace. The dialog shows war score +0 and
"White peace … Likely accepted" and "Ceasefire … Likely accepted". Choose White peace, run 1 day.
Happens: Russia accepts on 1 Jan 2025; Crimea, Sevastopol and Luhansk go back to Ukraine (confirmed in the sim
too). Ceasefire is also accepted on day 1.
Should: a winning Russia that holds Ukrainian land refuses (the score should count land held from before the
start, or the AI should not accept a white peace while it holds land). Screenshot: `screenshots/44-ukr-peace-dialog.png`.

**M2. Defence pacts are far too easy, and one gives +60 relations at once.**
Steps: Indonesia, 1 Jan 2025 → click Australia (relations +10) → "Propose defence pact" shows "They would say
yes (0)" (relations +5, commitment −25, your army +15, government +5 = 0, and "yes from 0 up"). Run 1 day.
Happens: Australia and Malaysia both sign on day 1, even though Indonesia is at the same moment building a case
for war on Timor-Leste. Relations jump +10 → +80 in 3 days and stay at +99 for years. Timor-Leste would also
say yes (0).
Should: a pact needs real friendship (e.g. score > 0 with relations ≥ 40, as AI pacts already need,
decision 38), and an ongoing war case should count against you. Screenshots: `33-idn-malaysia-card-proposals.png`,
`34-idn-answers.png`.

**M3. You can declare war on your own ally; the alliance stays.**
Steps: (a) USA → Canada card → "Declare war…" is enabled → Declare war anyway. (b) Indonesia with the
Australia pact → War panel: the Justify/Declare target list starts on Australia, the text says "Their allies will
join: United Kingdom, New Zealand, United States".
Happens: the USA–Canada war starts, NATO stays in force, no NATO member joins either side (confirmed in the sim).
Should: disable "Declare war" and "Justify war" against allies ("End the pact first" / "You cannot attack an
ally"), and do not pick an ally as the default target. Screenshot: `36-idn-peace-dialog.png` (War panel behind
the dialog shows target Australia).

**M4. Absurd AI wars, and the same few repeat.**
Steps: `npx tsx scripts/diplo-report.ts 3 10` (also seed 5; also happened in the Indonesia browser game in 2026).
Happens: USA declares war on Cuba (Aug 2025, inside the first year) and annexes Cuban provinces 7 months later.
Türkiye invades EU member Cyprus with no EU sanctions. Russia→Georgia in 3/5 seeds.
Should: great powers and free democracies should almost never start wars of conquest against weak neighbours
(e.g. a big extra penalty for democracies/superpowers, the 0.3 factor is not enough for the USA), EU/bloc partners
of the victim should react, and the first 1–2 years should have no new wars.

**M5. Russia–Ukraine relations become "Neutral" a year after the ceasefire.**
Steps: Ukraine game (or any seed in diplo-report), run 1 year after the Russia–Ukraine ceasefire, open Russia's card.
Happens: Russia −65 → −5 "Neutral"; Russia "would say no (−3)" to a trade deal, i.e. almost accepts, while it
still occupies Crimea, Sevastopol and Luhansk. The card says "No treaties between you" with no word about the
ceasefire or occupied land.
Should: add a Russia–Ukraine rivalry to `data/diplomacy.json` (and a relations penalty while a country occupies
your land), and show "Ceasefire since … · they hold N of your provinces" on the card. Screenshot: `43-ukr-russia-card.png`
(start), log in tester scratch.

### Minor

- **m1. Card shows only the newest answer.** Propose a pact and a trade deal to Malaysia on the same day: the
  card shows only "Malaysia accepted a trade deal"; the pact answer is only in the panel. `34-idn-answers.png`.
- **m2. Map-mode bar wraps.** At 1366x768, whenever the province/country panel is open, "Diplomacy" drops to a
  second line (`33`, `34`, `37`, `46`). At 1024x640 the bar becomes a tall column in the middle of the map, a
  toast covers the Diplomacy panel title and the "Jan report ready" badge overlaps the toast; the news ticker is
  cut to "San Mari…" (`41-idn-card-panel-1024x640.png`).
- **m3. Call to arms is easy to miss.** It only appears in the War panel ("Offers to you") with a number on the
  War button; no popup or toast, and the game keeps running at speed 5. `50-usa-call-to-arms.png`.
- **m4. No truce for the player after a ceasefire.** Right after the Timor-Leste ceasefire, "Justify war" is
  available again (the AI has a 5-year truce). The occupied province stays occupied forever with nothing shown on
  the card. `37-idn-panel-after-ceasefire.png`.
- **m5. Forgotten wars last 5 years.** Declare a justified war on Timor-Leste and move nobody: the war sits at
  score 0.0 for ~60 months before Timor-Leste offers white peace (sim check).
- **m6. Relations after one small justified war are flat.** After the Timor-Leste war ~150 countries sit at exactly
  −18 (sorted A–Z in the list); the world map turns uniformly grey. −30 with every country for a justified war on
  a tiny neighbour feels heavy and makes the list useless. `37-idn-panel-after-ceasefire.png`.
- **m7. Taiwan refuses a US defence pact** (−40, later −90) because "Risk of war with nuclear-armed Russia"
  (a neighbour of the USA). The rule does not credit protection against Taiwan's own rival (China).
- **m8. Sanctioning China costs the USA −0.70 growth a year** for as long as China sanctions back (relations
  −100). Maybe right, but the hint only says "They are big enough to sanction you back" with no size. `49-usa-china-after-sanctions.png`.
- **m9. Opening a country from the list jumps the map to its biggest province** (USA → zoomed into California)
  instead of showing the country. `46-ukr-after-2-years.png`.
- **m10. "Take occupied provinces" text is confusing for Ukraine:** "Nobody holds enemy land, so this ends the
  war like a white peace" while Russia holds 3 Ukrainian provinces. `44-ukr-peace-dialog.png`.
- **m11. Diplomats stay at work forever** once relations are at +99 (4 years with Australia/Malaysia); no hint
  that they are wasted.
- **m12. Trade deals inside the EU and India+Kosovo** (AI); Belgium always the biggest growth winner.
- **m13. Odd AI pacts:** Ethiopia+India (3/5 seeds), Dominica+USA, Western Sahara+Algeria (decision 38).
- **m14. Threat score ignores alliances:** allies "threaten" each other (Belgium←France 5.0, Australia←Indonesia 4.7).

## 5. Balance notes for the game-designer
- Pact rule: "yes from 0" plus +60 relations at signing makes pacts a day-1 click; suggest yes from +10, a
  relations floor of 40, a penalty for open war cases, and +60 phased in.
- AI war targets: block wars by free democracies/great powers on non-rivals, and block wars inside a shared
  bloc (EU) or on EU members without a bloc reaction; consider a global "no new AI wars before 2027".
- Peace: the AI should never accept white peace while holding the other side's land (fixes M1).
- After a ceasefire: keep a "frozen conflict" relation part (−40 or so) while land is occupied.
- −30 relations with everyone for a justified war could scale with the target's friends instead.

## 6. Not tested / limits
- AI proposals to the player (not built yet, decision 43/51); leaving start blocs (disabled by design).
- A real AI-started call to arms on the player (the AI never attacked a player ally in 5+2+2 browser years);
  the call-to-arms test used a war added by the script.
- Only one browser seed per country; frame rate on a real laptop (headless uses software WebGL).
- Other: the USA leader is still Joe Biden in Jan 2027 (politics/data, not Stage 5).

Screenshots: `screenshots/32-*.png` to `52-*.png` (no 45: neither Ukraine nor the USA got a peace offer popup).
