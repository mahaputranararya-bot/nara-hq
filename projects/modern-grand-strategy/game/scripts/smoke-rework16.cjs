// Rework 7b play-check (sea UI). Indonesia: Sea & air mode at world zoom and on the archipelago, click the
// Strait of Malacca and the Java Sea (sea panel), sail a fleet from the Java Sea to the Strait of Malacca and
// watch its path and arrival time. Iran: click Hormuz (close preview), bring a fleet in, close it, see the trade
// reroute on the Resources map and the oil price; Trade panel. Runs at 1366x768 and 1024x640. No console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework16.cjs http://localhost:4173 ../screenshots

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
    // The info panel must stay inside the window.
    const r = await page.evaluate(() => {
      const p = document.querySelector('.info-panel:not(.hidden), #panel:not(.hidden)');
      if (!p) return null;
      const b = p.getBoundingClientRect();
      return { bottom: b.bottom, right: b.right, h: innerHeight, w: innerWidth };
    });
    if (r && (r.right > r.w + 1)) problems.push(`${tag} ${name}: panel off screen ${JSON.stringify(r)}`);
    await page.screenshot({ path: path.join(outDir, `rework-16-${tag}-${name}.png`) });
    console.log('saved', `rework-16-${tag}-${name}.png`);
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
        problems.push(`${tag}: run timed out at day ${st.day}`);
        break;
      }
      await sleep(150);
    }
    await pause();
    await clearModal();
  };
  const look = async (lon, lat, zoom) => {
    await game(([lon, lat, zoom]) => window.__daulat.map.lookAt(lon, lat, zoom), [lon, lat, zoom]);
    await settle();
  };
  const zoneId = (name) => game((n) => window.__daulat.game.navair.zones.findIndex((z) => z.name === n), name);
  const centre = () => page.$eval('canvas.map-canvas', (c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  /** Centres the map on a sea area and clicks (or right-clicks) its centre, like a player. */
  const clickZone = async (name, zoom, button = 'left', dx = 0) => {
    const z = await zoneId(name);
    if (z < 0) return problems.push(`${tag}: no sea area ${name}`);
    await game(([z, zoom]) => { const a = window.__daulat; const zz = a.game.navair.zones[z]; a.map.lookAt(zz.lon, zz.lat, zoom); }, [z, zoom]);
    await settle();
    const [x, y] = await centre();
    await page.mouse.click(x + dx, y, { button });
    await sleep(350);
    return z;
  };
  const panelText = () => page.evaluate(() => document.querySelector('[data-sea-panel]')?.closest('section')?.innerText ?? '');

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
  await steps({ page, game, shot, look, runTo, clickZone, panelText, zoneId, settle, pause, centre });
  await page.close();
  if (errors.length) problems.push(...errors.map((e) => `${tag} console: ${e}`));
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [size, tag] of [
    [{ width: 1366, height: 768 }, 'big'],
    [{ width: 1024, height: 640 }, 'small'],
  ]) {
    // Indonesia.
    await run(browser, size, tag, 'indonesia', async ({ page, game, shot, look, runTo, clickZone, panelText }) => {
      await look(60, 15, 1);
      await shot('world');
      await look(115, -3, 3.2);
      await shot('archipelago');
      await clickZone('Strait of Malacca', 4.5);
      let t = await panelText();
      if (!/Strait of Malacca/.test(t) || !/Coasts held by/i.test(t)) problems.push(`${tag}: Malacca panel: ${t.slice(0, 120)}`);
      await shot('malacca-panel');
      await clickZone('Java Sea', 3.2, 'left', 60);
      t = await panelText();
      if (!/Java Sea/.test(t) || !/Fleets here/i.test(t)) problems.push(`${tag}: Java Sea panel: ${t.slice(0, 120)}`);
      await shot('java-sea-panel');
      // A fleet in the Java Sea (move one there first if none) sails to the Strait of Malacca.
      const java = await game(() => window.__daulat.game.navair.zones.findIndex((z) => z.name === 'Java Sea'));
      let fid = await game((z) => window.__daulat.game.navair.fleets.find((f) => f.country === 'IDN' && f.zone === z)?.id ?? -1, java);
      if (fid < 0) {
        fid = await game(() => window.__daulat.game.navair.fleets.find((f) => f.country === 'IDN').id);
        await game(([id, z]) => { const s = window.__daulat.game; const f = s.navair.fleets.find((x) => x.id === id); f.zone = z; f.days = 0; delete f.path; }, [fid, java]);
      }
      await game((id) => window.__daulat.gameUi.selectFleets([id]), fid);
      await clickZone('Strait of Malacca', 3.2, 'right');
      const toast = await page.$eval('.toast', (e) => e.textContent).catch(() => '');
      console.log(tag, 'order:', toast);
      if (!/Strait of Malacca/.test(toast)) problems.push(`${tag}: fleet order toast: ${toast}`);
      await look(108, -1, 3.4);
      await shot('fleet-ordered');
      const d0 = await game(() => window.__daulat.game.day);
      await runTo(d0 + 4, 3);
      const f = await game((id) => { const n = window.__daulat.game.navair; const f = n.fleets.find((x) => x.id === id); return { at: n.zones[f.zone].name, to: n.zones[f.to].name, days: f.days }; }, fid);
      console.log(tag, 'fleet:', JSON.stringify(f));
      if (f.to !== 'Strait of Malacca') problems.push(`${tag}: fleet not sailing to Malacca: ${JSON.stringify(f)}`);
      await look(108, -1, 3.4);
      await shot('fleet-sailing');
      // Trade map with routes along the sea.
      await game(() => window.__daulat.gameUi?.closeReport?.());
      await sleep(150);
      await page.click('[data-mode="resources"]');
      await sleep(300);
      await look(100, 10, 1.6);
      await shot('trade-routes');
    });
    // Iran and the Strait of Hormuz.
    await run(browser, size, tag, 'iran', async ({ page, game, shot, look, runTo, clickZone, panelText }) => {
      const hz = await clickZone('Strait of Hormuz', 6);
      let t = await panelText();
      if (!/If you close it/i.test(t)) problems.push(`${tag}: Hormuz preview missing: ${t.slice(0, 200)}`);
      await shot('hormuz-preview');
      // Bring an Iranian fleet into the strait.
      const fid = await game(() => window.__daulat.game.navair.fleets.find((f) => f.country === 'IRN' && !window.__daulat.game.navair.zones[f.zone].closed)?.id ?? -1);
      if (fid < 0) return problems.push(`${tag}: Iran has no fleet`);
      await game((id) => window.__daulat.gameUi.selectFleets([id]), fid);
      await clickZone('Strait of Hormuz', 6, 'right');
      const d0 = await game(() => window.__daulat.game.day);
      await runTo(d0 + 1, 3);
      const days = await game((id) => window.__daulat.game.navair.fleets.find((x) => x.id === id).days, fid);
      await runTo(d0 + days + 2, 3);
      await game(() => window.__daulat.gameUi.selectFleets([]));
      await clickZone('Strait of Hormuz', 6);
      const btn = await page.$('[data-strait][data-close-it="1"]');
      const enabled = btn ? await btn.evaluate((b) => !b.disabled) : false;
      if (!enabled) problems.push(`${tag}: Close Hormuz button not enabled: ${(await panelText()).slice(0, 400)}`);
      await shot('hormuz-can-close');
      const oil0 = await game(() => window.__daulat.game.world.oil);
      if (btn && enabled) await btn.click();
      await sleep(200);
      const d1 = await game(() => window.__daulat.game.day);
      await runTo(d1 + 2, 3);
      const closed = await game((z) => window.__daulat.game.navair.closed?.[z], hz);
      if (closed !== 'IRN') problems.push(`${tag}: Hormuz not closed (${closed})`);
      await clickZone('Strait of Hormuz', 6);
      await shot('hormuz-closed');
      await look(58, 22, 1.8);
      await shot('hormuz-closed-wide');
      const d2 = await game(() => window.__daulat.game.day);
      await runTo(d2 + 62, 5);
      const oil1 = await game(() => window.__daulat.game.world.oil);
      console.log(tag, `oil ${oil0.toFixed(1)} -> ${oil1.toFixed(1)}`);
      if (!(oil1 > oil0)) problems.push(`${tag}: oil price did not rise after closing Hormuz (${oil0} -> ${oil1})`);
      await game(() => window.__daulat.gameUi?.closeReport?.());
      await sleep(150);
      await page.click('[data-mode="resources"]');
      await sleep(300);
      await look(65, 15, 1.5);
      await shot('trade-reroute');
      await page.keyboard.press('Escape');
      await page.keyboard.press('k');
      await sleep(400);
      await shot('trade-panel');
    });
  }
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
