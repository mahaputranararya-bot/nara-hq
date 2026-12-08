# Daulat — Stage 6 test report (research, navy/air, resources/trade, tutorial)

Tester: game-tester · 7–8 Dec 2026 · build from `game/` as of Stage 6 step 4 · Chromium headless (no launch options),
1366x768 and 1024x640, deviceScaleFactor 1, served with `npx vite preview --port 4173`.
(Report is written in parts; sections marked IN PROGRESS were not finished yet.)

## 1. Automatic checks

| Check | Result |
|---|---|
| `npx tsc --noEmit` | OK, no errors |
| `npm test` | 17 files, **212 / 212 pass** (74 s) |
| `npm run build` | OK (main chunk 857 kB, no warnings) |
| smoke-stage2 / 3 / 4 / 5 / 6 / 6-navy / 6-trade / tutorial | **all 16 runs (8 scripts x 2 sizes) exit 0, 0 console errors, 0 NaN/undefined, 0 problems** |

Console warnings: only the usual headless "GPU stall due to ReadPixels" (software WebGL). Smoke screenshots went to the
scratchpad so the project's 53–79 shots were not overwritten.

## 2. Tutorial as a new player — IN PROGRESS

## 3. Long play — IN PROGRESS

## 4. AI-only reports — IN PROGRESS

## 5. Bugs — IN PROGRESS
