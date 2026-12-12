// Rework 6a play-check: the politics engine (government types, factions, demands) runs in the browser.
// Plays Indonesia for 3 months with every decision left to its default, checks the government state,
// that a faction demand reaches the Desk, and that there are no console errors. The full politics UI is 6c.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework11.cjs http://localhost:4173 ../screenshots

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const url = process.argv[2] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[3] || '../screenshots');
fs.mkdirSync(outDir, { recursive: true });
const problems = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.addInitScript(() => localStorage.setItem('daulat.autoSlow', '0'));
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('dialog', (d) => d.accept());
  const game = (fn, arg) => page.evaluate(fn, arg);
  const settle = async () => {
    await page.waitForFunction(() => window.__daulat && !window.__daulat.map.isAnimating());
    await sleep(300);
  };
  const shot = async (name) => {
    const t = await page.evaluate(() => document.getElementById('ui').innerText);
    const m = t.match(/.{0,30}\b(NaN|undefined|Infinity)\b.{0,30}/);
    if (m) problems.push(`${name}: ${m[0]}`);
    await page.screenshot({ path: path.join(outDir, name) });
    console.log('saved', name);
  };
  const clearModal = async () => {
    for (let k = 0; k < 5; k++) {
      const open = await game(() => !document.querySelector('.modal-wrap')?.classList.contains('hidden'));
      if (!open) return;
      const opt = await page.$('.modal-wrap [data-option]');
      if (opt) await opt.click();
      else await page.keyboard.press('Escape');
      await sleep(150);
    }
  };
  const runTo = async (day, watch) => {
    if ((await game(() => window.__daulat.clock.speed)) !== 5) await page.keyboard.press('Digit5');
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused, modal: !document.querySelector('.modal-wrap').classList.contains('hidden') }));
      if (st.modal) await clearModal();
      else if (st.day >= day) break;
      else if (watch && (await watch())) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 600000) {
        problems.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(250);
    }
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(150);
    await clearModal();
  };

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await sleep(2500);
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'indonesia');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();
  await page.keyboard.press('Escape');
  await clearModal();


  // 1. Indonesia starts as a presidential democracy with six factions.
  const g0 = await game(() => {
    const g = window.__daulat.game.countries.IDN.pol.gov;
    return g && { type: g.type, power: Object.values(g.factions).reduce((a, f) => a + f.power, 0), strain: g.strain };
  });
  if (!g0) problems.push('no government state (pol.gov) for Indonesia');
  else {
    if (g0.type !== 'presidential') problems.push(`Indonesia type ${g0.type}`);
    if (Math.abs(g0.power - 1) > 1e-6) problems.push(`power shares sum ${g0.power}`);
    console.log('start', JSON.stringify(g0));
  }
  await shot('rework-11-start.png');
  // 2. Play 3 months (decisions left to their defaults), watching for a faction demand card.
  let sawDemand = false;
  await runTo(92, async () => {
    if (!sawDemand) sawDemand = await game(() => (window.__daulat.game.desk?.cards ?? []).some((c) => c.def.startsWith('desk_demand_')));
    return false;
  });
  const after = await game(() => {
    const s = window.__daulat.game;
    const g = s.countries.IDN.pol.gov;
    return {
      day: s.day,
      type: g.type,
      demands: Object.entries(g.factions).map(([k, f]) => `${k}:${f.demand ? f.demand.id : '-'}:${Math.round(f.loyalty)}`).join(' '),
      log: (s.desk?.log ?? []).map((l) => l.title).slice(-8),
      depth: s.politics.depth,
    };
  });
  console.log('after', JSON.stringify(after));
  if (!sawDemand && !after.log.some((t) => /want|demand|ask/i.test(t))) problems.push('no faction demand reached the Desk in 3 months');
  // 3. Desk panel and Politics panel.
  await page.keyboard.press('KeyJ');
  await sleep(500);
  await shot('rework-11-desk.png');
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyG');
  await sleep(500);
  await shot('rework-11-politics.png');
  await page.keyboard.press('Escape');

  if (errors.length) problems.push(...errors.map((e) => `console: ${e}`));
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
