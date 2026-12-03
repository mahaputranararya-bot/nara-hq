# Daulat — game code

Modern-world grand strategy game (browser). Stage 2: economy and politics engine (in progress). Design: `../design.md`. Status: `../status.md`.

## Run it

```bash
npm install
npm run dev      # play in the browser (open the link it prints)
npm test         # Vitest: simulation, data and map tests
npm run build    # type-check + production build into dist/
npm run data     # re-download and rebuild public/data/*.json (needs internet, curl and unzip; first run ~0.7 GB)
```

Needs a browser with WebGL 2 (recent Chrome, Edge or Firefox).

## Folders

- `src/sim/` — the simulation: pure TypeScript, no DOM. Seeded random (`rng.ts`), calendar, game clock,
  game state and `tick()` (one call = one day).
- `src/map/` — the WebGL map (PixiJS): projection, triangle/line meshes, shaders, picking, camera, labels.
- `src/ui/` — HTML/CSS screens: menu, country picker, top bar, info panel.
- `src/data/` — types and loader for the processed data.
- `data/` — hand-edited inputs: `leaders.json`, `blocs.json`, `world-rules.json` (territories, names,
  disputed areas).
- `scripts/build-data.ts` — data pipeline (Natural Earth + World Bank + IMF → `public/data/`).
  Raw downloads are cached in `scripts/.cache/` (not committed).
- `scripts/screenshots.cjs` — Playwright check at 1366×768 (screenshots + console errors).
- `tests/` — Vitest tests.
