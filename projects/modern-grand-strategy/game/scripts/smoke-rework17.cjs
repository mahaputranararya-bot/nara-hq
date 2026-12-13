// Rework 7c play-check (air regions). Russia (at war with Ukraine): Sea & air mode over the front, see the
// contested air regions, click a front region (region panel), send a Russian wing there with the preview, run a
// few days and see the wing over the region, the share change and a battle there. Air tab of the Military panel
// (wings by region). Indonesia at peace: regions readable on the archipelago, click the Java region.
// Runs at 1366x768 (and Indonesia at 1024x640). No console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework17.cjs http://localhost:4173 ../screenshots

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const url = process.argv[2] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[3] || '../screenshots');
fs.mkdirSync(outDir, { recursive: true });
const problems = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(browser, size, tag, country, steps) {
  const page = await browser.newPage({ viewport: size });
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
    if (m) problems.push(`${tag} ${name}: ${m[0]}`);
    const r = await page.evaluate(() => {
      const p = document.querySelector('#panel:not(.hidden), .info-panel:not(.hidden)');
      if (!p) return null;
      const b = p.getBoundingClientRect();
      return { right: b.right, w: innerWidth };
    });
    if (r && r.right > r.w + 1) problems.push(`${tag} ${name}: panel off screen ${JSON.stringify(r)}`);
    await page.screenshot({ path: path.join(outDir, `rework-17-${tag}-${name}.png`) });
    console.log('saved', `rework-17-${tag}-${name}.png`);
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
  const runTo = async (day, speed = 4) => {
    if ((await game(() => window.__daulat.clock.speed)) !== speed) await page.keyboard.press(`Digit${speed}`);
    if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused }));
      if (await modalOpen()) await clearModal();
      else if (st.day >= day) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 300000) {
        problems.push(`${tag}: run timed out at day ${st.day}`);
        break;
      }
      await sleep(120);
    }
    await pause();
    await clearModal();
  };
  const look = async (lon, lat, zoom) => {
    await game(([lon, lat, zoom]) => window.__daulat.map.lookAt(lon, lat, zoom), [lon, lat, zoom]);
    await settle();
  };
  /** Clicks a province on the map like a player (at its label point). */
  const clickProvince = async (owner, name) => {
    const p = await game(([o, n]) => window.__daulat.game.provinces.findIndex((p) => p.owner === o && (p.econ?.name ?? '').startsWith(n)), [owner, name]);
    if (p < 0) return problems.push(`${tag}: no province ${name}`), -1;
    const [x, y] = await game((p) => {
      const a = window.__daulat;
      const d = a.world.provinces[p];
      const [sx, sy] = a.map.toScreen(d.lx, d.ly);
      const r = document.querySelector('canvas.map-canvas').getBoundingClientRect();
      return [r.left + sx, r.top + sy];
    }, p);
    await page.mouse.click(x, y);
    await sleep(400);
    return p;
  };
  const panelText = () => page.evaluate(() => document.querySelector('.air-panel')?.innerText ?? '');

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await sleep(2500);
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', country);
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();
  await page.keyboard.press('Escape');
  await clearModal();
  await page.click('[data-mode="naval"]');
  await sleep(400);
  await steps({ page, game, shot, look, runTo, settle, pause, clickProvince, panelText });
  await page.close();
  if (errors.length) problems.push(...errors.map((e) => `${tag} console: ${e}`));
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // Russia: the front with Ukraine.
  await run(browser, { width: 1366, height: 768 }, 'big', 'russia', async ({ page, game, shot, look, runTo, clickProvince, panelText }) => {
    await runTo(3);
    await look(35, 48.5, 3.2);
    await shot('front');
    // Region statuses along the front (Russian side's view).
    const legend = await page.$eval('[data-legend]', (e) => e.innerText).catch(() => '');
    if (!/Contested/.test(legend)) problems.push(`big: legend: ${legend}`);
    await look(38, 48, 5);
    const p = await clickProvince('UKR', 'Donetsk');
    let t = await panelText();
    if (!/Air region/i.test(t) || !/Send a wing/i.test(t)) problems.push(`big: region panel: ${t.slice(0, 200)}`);
    await shot('region-panel');
    const r = await game((p) => window.__daulat.game.navair.provRegion[p], p);
    // A Russian wing that is not over this region but can reach it.
    const btn = await page.$('[data-ar-send][data-ar-mission="superiority"]');
    if (!btn) {
      problems.push(`big: no wing can be sent to the region: ${t.slice(0, 400)}`);
      return;
    }
    const wid = Number(await btn.getAttribute('data-ar-send'));
    const before = (t.match(/Your side\s*\n?\s*(\d+%|—)/i) || [])[1];
    const preview = await page.$eval(`[data-ar-send="${wid}"]`, (b) => b.closest('.ar-send').innerText);
    console.log('wing', wid, 'preview:', preview.replace(/\s+/g, ' '));
    await btn.click();
    await sleep(300);
    const toast = await page.$eval('.toast', (e) => e.textContent).catch(() => '');
    console.log('order:', toast);
    if (!/fights for the sky over/.test(toast)) problems.push(`big: send toast: ${toast}`);
    await shot('wing-sent');
    // Move the pointer off the panel (it is not redrawn while the pointer is over it).
    await page.mouse.move(400, 400);
    const d0 = await game(() => window.__daulat.game.day);
    await runTo(d0 + 3);
    const w = await game((id) => window.__daulat.game.navair.wings.find((x) => x.id === id), wid);
    if (!w || w.region !== r) problems.push(`big: wing not over the region: ${JSON.stringify(w)}`);
    t = await panelText();
    const after = (t.match(/Your side\s*\n?\s*(\d+%|—)/i) || [])[1];
    console.log(`share ${before} -> ${after}`);
    if (!before || !after || before === after) problems.push(`big: share did not change (${before} -> ${after})`);
    if (!/Your side/i.test(t) || !t.includes(w?.name ?? '???')) problems.push(`big: wing not listed over the region`);
    // A battle in the region uses its share (the panel shows the land-combat effect).
    const battles = await game((r) => {
      const s = window.__daulat.game;
      return s.military.divisions.filter((d) => d.fighting > 0 && s.navair.provRegion[d.prov] === r).length;
    }, r);
    const land = (t.match(/Your land units\s*\n?\s*([+−-]\d+%)/i) || [])[1];
    console.log(`divisions fighting in the region: ${battles}, land combat ${land}`);
    if (!land) problems.push(`big: no land-combat effect shown`);
    await look(38, 48, 5);
    await shot('share-after');
    await look(35, 48.5, 3.2);
    await shot('front-after');
    // Military panel, Air tab: wings by region.
    await page.click('.rail-btn[data-panel="military"]');
    await sleep(300);
    await page.click('[data-mil-tab="air"]');
    await sleep(300);
    const groups = await page.$$eval('.ar-group', (g) => g.map((e) => e.innerText.replace(/\s+/g, ' ')));
    console.log('air tab groups:', groups.join(' | '));
    if (groups.length < 2) problems.push(`big: air tab groups: ${groups.join(' | ')}`);
    await shot('air-tab');
  });
  // Indonesia at peace.
  for (const [size, tag] of [
    [{ width: 1366, height: 768 }, 'big'],
    [{ width: 1024, height: 640 }, 'small'],
  ]) {
    await run(browser, size, tag, 'indonesia', async ({ shot, look, clickProvince, panelText }) => {
      await look(118, -2.5, 2.2);
      await shot('indonesia');
      await look(110, -6.5, 4.5);
      await shot('java');
      await clickProvince('IDN', 'Central Java');
      const t = await panelText();
      if (!/Air region/i.test(t) || !/Your wings, no enemy|No aircraft/i.test(t)) problems.push(`${tag}: Indonesia region panel: ${t.slice(0, 200)}`);
      await shot('java-region');
    });
  }
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
