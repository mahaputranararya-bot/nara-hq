# Daulat Stage 2: game-tester report (3 Dec 2026)

**Result: PASS.** No blockers. 2 major and 5 minor bugs, all UI or explanation problems. The economy runs well.

- `npx vitest run`: 80/80 pass (5 files). `npm run build`: passes (tsc plus vite).
- Playwright run at 1366x768 with headless Chromium and software WebGL. Scripts are in the session scratchpad (`play5y.cjs`, `shots2.cjs`).
- Console: **0 errors**. Warnings: only the headless GPU driver message "GPU stall due to ReadPixels", which comes from software rendering and is not a game problem.
- No NaN, "undefined", "Infinity" or "null" appeared in the UI text. I checked at every year, in every panel, after loading a save, and as the USA and Saudi Arabia.

## What was played
1. Menu → New Game → searched "indonesia" → Start.
2. Raised VAT from 11% to 12%. Cut the fuel subsidy slider from 34% to 24% of the price (cost fell from 1.10% to 0.78% of GDP after 2 months). Started a toll road in West Java (the panel showed "Queued", then the toast "Project ordered").
3. Speed 5. Closed the monthly report by hand twice, then turned off "Pause when the monthly report opens" in the Menu. Ran until **24 Jan 2030** (about 111 s of real time).
4. Saved, reloaded the page, clicked Continue: **every checked value matched**, including the date, GDP, debt, inflation, approval, tax and fuel settings, the project list and 60 months of history.
5. Played 1 month as the USA and 1 month as Saudi Arabia.

## Indonesia, 1 Jan 2025 → Jan 2030 (VAT 12%, fuel subsidy 24%, toll road)
| | Start | Jan 2030 |
|---|---|---|
| GDP | $1.40T | **$1.82T** |
| Growth (annual rate) | 5.0% | **5.4%** (calendar years 5.3 / 5.5 / 5.8 / 5.5 / 5.5%) |
| Debt (% GDP) | 40.2% | **35.2%** |
| Deficit (% GDP) | 2.3% | 2.3% |
| Inflation | 2.2% | **2.6%** (VAT plus fuel shock peaked at 3.9% in Mar 2025, back to 1.8% by Jan 2026) |
| Unemployment | 3.3% | 3.1% |
| Approval | 50.0 | **52.0** (fell to 47.0 after the tax and fuel changes, then recovered) |

All of these look believable for Indonesia.

- **Toll road:** opened on day 1096 (1 Jan 2028), exactly 36 months. West Java's infrastructure went from 7.0 to 8.2/10, it shows "finished: toll_road", and its GDP went from $182B to $240B (+32%, compared with +31% for Indonesia as a whole). The province panel and the Projects panel both show it as "Open". Nusantara also opened.
- **Charts:** all 8 Economy charts show Feb 2025 to Jan 2030 (60 monthly points).
- **Speed and lag:** frame time averaged 16.7 ms (60 fps, worst single frame 33 ms) while running at speed 5, even with software WebGL. Opening Economy or Budget while the game ran took 12–21 ms. Rapid key presses (B/T/E/P/Esc) while running caused no errors.

## Other countries (1 month each)
- **USA:** GDP $29.44T → $29.51T, approval 50.1, deficit 8.0%, debt 122%, VAT shows 0 (correct). Fine.
- **Saudi Arabia:** the top bar and the monthly report show **STABILITY 54.4** instead of approval (correct for a non-democracy). Inflation went from 1.5% to 0.9% in one month (see bug 4).

## Bugs (most serious first)

### 1. MAJOR: with auto-pause off, the monthly report still opens every month and stays in the middle of the screen
- Repro: start any country → Menu → untick "Pause when the monthly report opens" → Resume → speed 5.
- What happens: on every 1st of the month, the report opens over the centre of the map and over the open Budget or Economy panel. It stays there until the player clicks Close, so at speed 5 the map is covered almost all the time. It also opens again straight after a new game or a loaded game starts.
- What should happen: when auto-pause is off, show a small toast or a corner badge (for example "Report: Feb 2025, click to open"), or close the report by itself after a few seconds. It should never cover the panels.
- Screenshot: the first take of 14 and 15 had the report covering both panels. The clean versions were retaken in a second run.

### 2. MAJOR (UX): when the game is running, the report covers the side panel, so the panels are hard to use
- This is the same root cause as bug 1, but it also happens with auto-pause **on**. The report window (about 760 px wide, centred) overlaps the right part of the left side panel at 1366x768. At 1024x640 it covers the budget panel almost completely.
- Repro: open Budget (B) → run until the 1st of the month.
- Screenshot: `/tmp/claude-0/-home-user-nara-hq/5d17263d-ee1e-5c7f-bc4c-15725d1b0519/scratchpad/i-resize-1024.png`
- What should happen: move the report to the right of the side panel, or close the side panel while the report is open.

### 3. MINOR: speed resets to 1 after Continue
- Repro: play at speed 5 → Save → reload → Continue → press Space.
- What happens: the date moves about 1 day per second. The speed bar shows speed 1.
- What should happen: keep the saved speed, or at least make it clear that the speed was reset. This is a small surprise, not something that breaks the game.

### 4. MINOR: the "why" terms in the report do not add up (Saudi Arabia, 1 Feb 2025)
- The report says "Inflation −0.6 pts — Core inflation (+1.5), Fuel price changes (−0.6)". +1.5 and −0.6 do not make −0.6. "Core inflation" seems to show a level, not a change.
- Also, inflation 1.5% → 0.9% in a single month is a big jump for month 1.
- Repro: New Game → Saudi Arabia → speed 5 → Space → wait for the 1 Feb report.
- Screenshot: `/tmp/claude-0/-home-user-nara-hq/5d17263d-ee1e-5c7f-bc4c-15725d1b0519/scratchpad/g-SAU.png`

### 5. MINOR: the Budget summary cards cut off text
- Under REVENUE, SPENDING and DEFICIT, the text reads "$21.6B a m…", "$25.0B a m…", "$3.4B a mo…" at 1366x768.
- Repro: press B in any game. Visible in `screenshots/15-indonesia-2030-budget.png`.
- Fix idea: write "/mo" or let the line wrap.

### 6. MINOR: the province panel's country card still shows 1 Jan 2025 numbers
- In Jan 2030, West Java's panel shows Indonesia's GDP as about $1.40 trillion, while the top bar says $1.82T. The status file already lists this as a known gap.
- Repro: run some years → click any province → scroll the info panel to the country card.
- Screenshot: `/tmp/claude-0/-home-user-nara-hq/5d17263d-ee1e-5c7f-bc4c-15725d1b0519/scratchpad/e-westjava-end.png`

### 7. MINOR: at 1024x640, the map-mode bar overlaps the bottom of the Budget panel
- Repro: resize the window to 1024x640 → press B. The "Political / GDP per person / …" buttons sit on top of the panel's last rows.

## Could not test or not checked
- Real-GPU frame rates. Headless software WebGL already gave 60 fps, so a real laptop should be fine.
- Drag, zoom and search had already been covered by earlier smoke runs, so I only checked them lightly here.
- The 2030 screenshots 14 and 15 come from a second run with the same VAT and fuel settings but **no toll road**, so their numbers differ slightly: GDP $1.79T, approval 52.7. The table above comes from the main run with the toll road.
