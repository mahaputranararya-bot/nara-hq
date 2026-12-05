# Daulat Stage 3 playtest (game tester, 5 Dec 2026)

**Result: FAIL, because of one major bug (B1).** Everything else works.

- `npx vitest run`: 101/101 pass. `npm run build`: OK (only the usual >500 kB chunk note).
- Playwright, 1366x768, swiftshader. 0 console errors in every run. The only warnings are 4 WebGL "GPU stall due to ReadPixels" driver messages, which come from headless Chromium.
- No NaN, "undefined", "null" or Infinity text on screen in any run.
- Scripts: scratchpad `play.cjs` (play a country) and `save.cjs` (save/reload, plus the news-cap repro).

## What was played
| Run | Result |
|---|---|
| Indonesia, historical OFF, 1 Jan 2025 to 8 Jan 2030, speed 5, options rotated (1st/2nd/3rd), 2 laws changed (Trade openness, Minimum wage) | **12 events** (3/2/4/2/1 a year, never more than 4). Effects apply: each choice added its mood modifiers, and the 2 laws phased in and locked. **1 election** (1 Feb 2029): the government lost and "New President of Indonesia (Opposition)" took office, **but no result popup appeared** (B1). The news ticker shows foreign elections (59 different headlines). |
| USA, historical ON, 6 months | "United States: new President" popup on **20 Jan 2025**. Neutral wording ("Donald Trump of the Republican Party takes office..., taking over from Joe Biden"). "Follow history" changes the leader in the top bar and panel. |
| Saudi Arabia, 2 years | Politics panel: "Absolute monarchy", Stability 53.5, "Elections: None, not a democracy", Risk Calm. 3 events. 2 law changes applied and locked for 24 months. |
| Save, reload, Continue (Indonesia) | A deferred pending event and a law halfway through its phase-in are identical after the reload. |
| 1024x640 | Event popup, laws panel and politics panel all fit and are readable. The laws list scrolls. |
| Panel lag | L and G open in under 40 ms. 60 fps with the panels open while the game runs. |

## Bugs (most serious first)

### B1. MAJOR: the election result popup never shows after about 2 years of play
- **Repro:** Start Indonesia and play at speed 5 until Feb 2029. The election is held (the leader changes to "New President of Indonesia") but no "You won/lost the election" popup appears.
- **Faster repro:** In `save.cjs`, fill `politics.news` up to 120 items, then set `IDN.pol.election.next` to next month. The election is held and the popup does not appear.
- **Cause:** `checkPolitics()` in `src/ui/game.ts` (~line 494) only looks at news past `newsSeen`. Once the news list reaches its cap (`NEWS_MAX = 120` in `src/sim/orders.ts`), the length stays at 120. So `news.slice(newsSeen)` is always empty, and the trimming check `news.length < newsSeen` never fires. With about 55 world elections and leader changes a year, the cap is reached early in 2027, so every player election after that is silent. The smoke test missed this because it forces the election in Feb 2026, before the cap.
- **Expected:** The result popup shows for every player election. For example, track the last-seen news item by day/identity instead of by list length.

### B2. MINOR: the player's new leader has a placeholder name
After you lose an election, the top bar and the Politics panel say "New President of Indonesia", party "Opposition", for the rest of the game. This is fine for AI countries, but it looks unfinished for your own country. A generated name or the real main parties would look better. Screenshot: `screenshots/20-indonesia-2030-politics.png`.

### B3. MINOR: month-precision historical events show the wrong day
Events with only a month in the data appear in the news on the last day of the month: "31 May 2025 Germany: Friedrich Merz takes office" (really 6 May) and "30 Jun 2025 South Korea: Lee Jae-myung" (really 4 June). Either use the 1st of the month or add the real days.

### B4. MINOR: the "Mudik: going home for Eid" event fires in any month
It fired in Nov 2027 and Dec 2029. Its trigger has no month limit. Eid al-Fitr is in Feb to Mar in 2025 to 2029. The event also came up 4 times in 5 years and is the most repeated one.

### B5. MINOR: news text problems
- Grammar: "San Marino: Denise Bronzetti and Italo Righi takes office" should be "take office".
- Repeated title: "Ghana: John Mahama takes office. Ghana: new President".

### B6. MINOR (balance): unlikely election results
- Belarus is treated as a democracy and loses elections to "the Opposition" (in the news in 2025 and 2029).
- With historical events ON, Australia's May 2025 election is random (in one run the Coalition won, but in reality Labor kept power).

### B7. MINOR: a deferred event comes back as a popup after loading
An event you put off with "Decide later" reopens as a popup after Continue, not as the badge. Its data is kept correctly.

### Notes (not bugs)
- At the start, all six groups have the same approval (USA: all 51). The groups only spread apart after events and laws.
- After you choose an option, approval does not change right away; the mood modifiers move it over the following months. This works as designed, but players may think the choice did nothing.

## Not tested
- Real-GPU frame rate.
- An AI-chosen event after 30 days without a decision.
- Election postponement for the player's own country.
