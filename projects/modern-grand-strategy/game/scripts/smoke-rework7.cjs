// Rework 4c play-check: natural cut lines (admin-2 districts / mosaic) on the live map.
// Looks at Australia, Russia, India, Canada, Indonesia, long labels up close, frame rate over the
// world, and the Russia-Ukraine front for 60 days (playing Russia).
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework7.cjs http://localhost:4173 ../screenshots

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
  const toScreen = (lon, lat) =>
    page.evaluate(
      ([lon, lat]) => {
        const RAD = Math.PI / 180;
        const y = -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD))) / RAD;
        return window.__daulat.map.toScreen(lon, y);
      },
      [lon, lat],
    );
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
  const runTo = async (day) => {
    if ((await game(() => window.__daulat.clock.speed)) < 5) await page.keyboard.press('Digit5');
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused, modal: !document.querySelector('.modal-wrap').classList.contains('hidden') }));
      if (st.modal) await clearModal();
      else if (st.day >= day) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 300000) {
        problems.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(200);
    }
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(150);
    await clearModal();
  };

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await sleep(2500);
  // Play as Russia (front + big country), then look at the other countries.
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'russia');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();
  await game(() => (window.__daulat.game.politics.settings.maxEventsPlayer = 0));
  await page.keyboard.press('Escape');
  const n = await game(() => window.__daulat.game.provinces.length);
  if (n !== 2711) problems.push(`${n} provinces, expected 2,711`);
  const seed = await game(() => window.__daulat.game.seed);
  console.log('provinces', n, 'game seed', seed);
  const views = [
    ['australia', 134, -27, 3.2, 'AUS'],
    ['russia', 95, 62, 2.2, 'RUS'],
    ['india', 80, 23, 4.2, 'IND'],
    ['canada', -97, 60, 2.4, 'CAN'],
    ['indonesia', 118, -2, 4, 'IDN'],
  ];
  for (const [name, lon, lat, z, c] of views) {
    await page.mouse.move(683, 760);
    await game(([lon, lat, z]) => window.__daulat.map.lookAt(lon, lat, z), [lon, lat, z]);
    await settle();
    const parts = await game((c) => window.__daulat.game.countries[c].econ.provinces.length, c);
    console.log(name, 'provinces', parts);
    await shot(`rework-07-${name}.png`);
  }
  // Long labels up close (Western Australia, Uttar Pradesh).
  await game(() => window.__daulat.map.lookAt(80.5, 27, 7));
  await settle();
  await shot('rework-07-india-close.png');
  // Performance: frame time while panning over the whole world.
  await game(() => window.__daulat.map.lookAt(20, 30, 1.2));
  await settle();
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let f = 0;
        const t0 = performance.now();
        const step = () => {
          f++;
          if (performance.now() - t0 < 2000) requestAnimationFrame(step);
          else resolve(Math.round((f * 1000) / (performance.now() - t0)));
        };
        requestAnimationFrame(step);
      }),
  );
  console.log('world view frames a second (software GL):', fps);
  // Russia–Ukraine front, 60 days.
  await page.click('[data-mode="military"]');
  await game(() => window.__daulat.map.lookAt(36, 48.5, 7));
  await settle();
  const held0 = await game(() => window.__daulat.game.provinces.filter((p) => p.owner === 'UKR' && p.controller === 'RUS').map((p) => p.econ.name));
  console.log('front at start:', held0.join(', '));
  for (const nm of ['Luhansk', 'Crimea']) if (!held0.includes(nm)) problems.push(`${nm} not held by Russia at the start`);
  await shot('rework-07-ukraine-front-start.png');
  await runTo(60);
  for (let k = 0; k < 3; k++) {
    const close = await page.$('[data-close-report]:visible');
    if (!close) break;
    await close.click().catch(() => {});
    await sleep(200);
  }
  await page.mouse.move(683, 760);
  await game(() => window.__daulat.map.lookAt(36, 48.5, 7));
  await settle();
  const after = await game(() => window.__daulat.game.provinces.filter((p) => p.owner === 'UKR' && p.controller !== 'UKR').map((p) => p.econ.name));
  console.log('Ukrainian land held by Russia after 60 days:', after.join(', '));
  await shot('rework-07-ukraine-front-day60.png');
  // AI building on split provinces.
  const builds = await game(() => {
    const g = window.__daulat.game;
    let all = 0, split = 0; // prettier-ignore
    g.provinces.forEach((p) => {
      const nb = Object.values(p.econ?.buildings ?? {}).filter((l) => l > 0).length;
      all += nb;
      if (/\(/.test(p.econ.name)) split += nb;
    });
    return { all, split };
  });
  console.log('buildings after 60 days (all / on split parts):', JSON.stringify(builds));
  console.log('console errors:', errors.length, errors.slice(0, 5));
  console.log('problems:', problems.length, problems);
  await browser.close();
  process.exit(errors.length + problems.length > 0 ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
