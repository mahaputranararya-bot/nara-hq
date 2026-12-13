// Rework 7a play-check (real sea areas). Indonesia: Sea & air map mode around Indonesia (real sea shapes, the
// Malacca / Sunda / Lombok straits), the Gulf and Hormuz, the whole world; right-click the Banda Sea to sail
// a fleet there along the area graph; then 3 game months at speed 5. 1366x768. No console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework15.cjs http://localhost:4173 ../screenshots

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
    await sleep(400);
  };
  const shot = async (name) => {
    await page.evaluate(() => window.__daulat.gameUi?.closeReport?.());
    await sleep(150);
    const t = await page.evaluate(() => document.getElementById('ui').innerText);
    const m = t.match(/.{0,30}\b(NaN|undefined|Infinity)\b.{0,30}/);
    if (m) problems.push(`${name}: ${m[0]}`);
    await page.screenshot({ path: path.join(outDir, name) });
    console.log('saved', name);
  };
  const modalOpen = () => game(() => !document.querySelector('.modal-wrap')?.classList.contains('hidden'));
  const clearModal = async () => {
    for (let k = 0; k < 5; k++) {
      if (!(await modalOpen())) return;
      const opt = await page.$('.modal-wrap [data-option]');
      if (opt) await opt.click();
      else await page.keyboard.press('Escape');
      await sleep(150);
    }
  };
  const pause = async () => {
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(120);
  };
  const runTo = async (day, speed = 5) => {
    if ((await game(() => window.__daulat.clock.speed)) !== speed) await page.keyboard.press(`Digit${speed}`);
    if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused }));
      if (await modalOpen()) await clearModal();
      else if (st.day >= day) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 600000) {
        problems.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(250);
    }
    await pause();
    await clearModal();
  };
  const look = async (lon, lat, zoom) => {
    await game(([lon, lat, zoom]) => window.__daulat.map.lookAt(lon, lat, zoom), [lon, lat, zoom]);
    await settle();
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

  const info = await game(() => {
    const n = window.__daulat.game.navair;
    return { zones: n.zones.length, graph: Array.isArray(n.zones[0].links), straits: n.zones.filter((z) => z.kind === 'strait' || z.kind === 'canal').map((z) => z.name) };
  });
  console.log('sea areas:', JSON.stringify(info));
  if (info.zones < 150 || !info.graph) problems.push(`sea areas not loaded: ${JSON.stringify(info)}`);

  await page.click('[data-mode="naval"]');
  await sleep(400);
  await look(115, -3, 3.2);
  await shot('rework-15-indonesia-seas.png');
  await look(104, 2, 6);
  await shot('rework-15-malacca-sunda.png');
  await look(54, 25.5, 5.5);
  await shot('rework-15-gulf-hormuz.png');
  await look(30, 38, 4.5);
  await shot('rework-15-turkish-straits.png');
  await look(60, 10, 1.2);
  await shot('rework-15-world-seas.png');

  // Right-click the Banda Sea with Indonesia's first fleet selected: it sails along the area graph.
  const banda = await game(() => window.__daulat.game.navair.zones.findIndex((z) => z.id === 'banda_sea'));
  const fid = await game(() => window.__daulat.game.navair.fleets.find((f) => f.country === 'IDN').id);
  await game((id) => window.__daulat.gameUi.selectFleets([id]), fid);
  await game((z) => { const a = window.__daulat; const zz = a.game.navair.zones[z]; a.map.lookAt(zz.lon, zz.lat, 3.2); }, banda);
  await settle();
  const box = await page.$eval('canvas.map-canvas', (c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.click(box[0], box[1], { button: 'right' });
  await sleep(300);
  const toast = await page.$eval('.toast', (e) => e.textContent).catch(() => '');
  console.log('order:', toast);
  if (!/Banda Sea/.test(toast)) problems.push(`fleet order toast: ${toast}`);
  await runTo(4);
  const f = await game((id) => { const n = window.__daulat.game.navair; const f = n.fleets.find((x) => x.id === id); return { at: n.zones[f.zone].name, to: n.zones[f.to].name, days: f.days, path: (f.path || []).length }; }, fid);
  console.log('fleet:', JSON.stringify(f));
  await look(122, -5, 3.2);
  await shot('rework-15-fleet-route.png');

  // Three months.
  const d0 = await game(() => window.__daulat.game.day);
  await runTo(d0 + 92);
  const after = await game(() => {
    const n = window.__daulat.game.navair;
    let bad = 0;
    for (const f of n.fleets) if (!(f.zone >= 0 && f.zone < n.zones.length) || !Number.isFinite(f.str)) bad++;
    return { day: window.__daulat.game.day, fleets: n.fleets.length, bad };
  });
  console.log('after 3 months:', JSON.stringify(after));
  if (after.bad) problems.push(`${after.bad} fleets with bad numbers`);
  await page.click('[data-mode="naval"]').catch(() => {});
  await look(115, -3, 3.2);
  await shot('rework-15-indonesia-3-months.png');

  await browser.close();
  if (errors.length) problems.push(...errors.map((e) => `console: ${e}`));
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
