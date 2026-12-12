// Rework 5c play-check: resource sites in the interface. Plays Indonesia: Resources map mode at world zoom and on
// Sulawesi / Kalimantan, hovers and clicks a nickel site, upgrades it, checks it starts and shows under
// construction, the province panel's site list, the Build panel's Resources group, the Gulf and Australia, and the
// same at 1024x640. Also times the icon placement (performance) and checks for console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework9.cjs http://localhost:4173 ../screenshots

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
  const runTo = async (day) => {
    if ((await game(() => window.__daulat.clock.speed)) !== 4) await page.keyboard.press('Digit4');
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused, modal: !document.querySelector('.modal-wrap').classList.contains('hidden') }));
      if (st.modal) await clearModal();
      else if (st.day >= day) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 420000) {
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

  const canvasBox = async () => game(() => {
    const r = document.querySelector('.map-canvas').getBoundingClientRect();
    return { x: r.left, y: r.top };
  });
  const hits = async () => game(() => window.__daulat.map.siteHits.map((h) => ({ ...h, id: window.__daulat.game.resources.sites[h.i].id, level: window.__daulat.game.resources.sites[h.i].level })));
  const look = async (lon, lat, z) => {
    await game(([a, b, c]) => window.__daulat.map.lookAt(a, b, c), [lon, lat, z]);
    await settle();
  };
  const prefix = (w) => (w === 1366 ? 'rework-09' : 'rework-09-small');

  await page.click('[data-mode="resources"]');
  await game(() => window.__daulat.map.fitWorld());
  await settle();
  const world = await hits();
  console.log('icons at world zoom', world.length);
  if (world.length < 40) problems.push(`only ${world.length} site icons at world zoom`);
  if (world.length > 400) problems.push(`${world.length} site icons at world zoom: cluttered`);
  // Overlap check: no two placed icons may overlap much.
  for (let a = 0; a < world.length; a++)
    for (let b = a + 1; b < world.length; b++) {
      const d = Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y);
      if (d < (world[a].r + world[b].r) * 0.8) problems.push(`icons overlap at world zoom: ${world[a].id} / ${world[b].id}`);
    }
  await shot('rework-09-world.png');
  // Performance: placing icons on 60 camera moves.
  const perf = await game(() => {
    const m = window.__daulat.map;
    const t0 = performance.now();
    for (let k = 0; k < 30; k++) m.panBy(5, 0);
    for (let k = 0; k < 30; k++) m.panBy(-5, 0);
    const t1 = performance.now();
    for (let k = 0; k < 10; k++) m.app.render();
    return { moveMs: (t1 - t0) / 60, renderMs: (performance.now() - t1) / 10 };
  });
  console.log('perf', perf);
  if (perf.moveMs > 8) problems.push(`camera move with icons takes ${perf.moveMs.toFixed(1)} ms`);

  await look(121.5, -2.5, 7);
  await shot('rework-09-sulawesi.png');
  await look(114, 0.5, 5);
  await shot('rework-09-kalimantan.png');

  // Hover and click a nickel site on Sulawesi that can be upgraded.
  await look(121.5, -2.5, 7);
  const target = (await hits()).find((h) => /^minerals-idn/.test(h.id) && h.level > 0 && h.level < 5);
  if (!target) problems.push('no upgradable Indonesian minerals site icon on Sulawesi');
  else {
    const cb = await canvasBox();
    await page.mouse.move(cb.x + target.x, cb.y + target.y);
    await sleep(250);
    const tip = await game(() => document.querySelector('.tooltip').innerText);
    if (!/Level \d/.test(tip)) problems.push(`site tooltip: ${tip}`);
    await shot('rework-09-tooltip.png');
    await page.mouse.click(cb.x + target.x, cb.y + target.y);
    await sleep(300);
    const panel = await game(() => document.querySelector('.info-panel').innerText);
    if (!/Years left/i.test(panel) || !/Reserve left/i.test(panel)) problems.push('site panel did not open');
    await shot('rework-09-site-panel.png');
    const btn = await page.$('[data-build-site]:not([disabled])');
    if (!btn) problems.push('no enabled Upgrade button on the site panel');
    else {
      await btn.click();
      await sleep(200);
      const day0 = await game(() => window.__daulat.game.day);
      await page.keyboard.press('Space');
      await page.waitForFunction((d) => window.__daulat.game.day >= d + 2, day0);
      await page.keyboard.press('Space');
      await sleep(300);
      await clearModal();
      const st = await game((id) => window.__daulat.game.projects.filter((p) => p.site === id && p.status === 'building').length, target.id);
      if (!st) problems.push('the site upgrade did not start');
      const txt = await game(() => document.querySelector('.info-panel').innerText);
      if (!/Under construction/i.test(txt)) problems.push('site panel does not show under construction');
      await shot('rework-09-site-building.png');
    }
    // Province panel: the list of sites.
    await page.click('[data-site-prov]');
    await sleep(300);
    const pp = await game(() => document.querySelector('.info-panel').innerText);
    if (!/Resource sites/i.test(pp)) problems.push('province panel has no site list');
    await shot('rework-09-province-sites.png');
    // Build panel: Resources group.
    await page.keyboard.press('KeyP');
    await sleep(300);
    await page.click('summary[data-bd-catsum="resource"]');
    await sleep(200);
    const row = await page.$('[data-bd-site]');
    if (!row) problems.push('Build panel lists no sites');
    else {
      await row.click();
      await sleep(200);
      await page.evaluate(() => document.querySelector('[data-bd-site]').scrollIntoView({ block: 'start' }));
    }
    await shot('rework-09-build-resources.png');
    const surv = await page.$('[data-bd-type="survey_office"]');
    if (surv) {
      await surv.click();
      await sleep(200);
      const t = await game(() => document.querySelector('.side-panel').innerText);
      if (!/find chance \d+%/.test(t)) problems.push('survey office shows no find chance');
    } else problems.push('no survey office row');
    await page.click('[data-close-side]');
    await page.click('.info-panel [data-close]');
    await sleep(200);
  }

  await look(50, 26, 4);
  await shot('rework-09-gulf.png');
  await look(134, -25, 2.6);
  await shot('rework-09-australia.png');

  // Smaller laptop screen.
  await page.setViewportSize({ width: 1024, height: 640 });
  await sleep(500);
  await game(() => window.__daulat.map.fitWorld());
  await settle();
  await shot('rework-09-small-world.png');
  await look(121.5, -2.5, 7);
  const t2 = (await hits()).find((h) => /^minerals-idn/.test(h.id));
  if (t2) {
    const cb = await canvasBox();
    await page.mouse.click(cb.x + t2.x, cb.y + t2.y);
    await sleep(300);
  }
  await shot('rework-09-small-site-panel.png');
  // The site panel must fit: its bottom inside the window or scrollable.
  const fit = await game(() => {
    const p = document.querySelector('.info-panel');
    const r = p.getBoundingClientRect();
    return { bottom: r.bottom, h: window.innerHeight, scroll: p.scrollHeight > p.clientHeight ? getComputedStyle(p).overflowY : 'none' };
  });
  if (fit.bottom > fit.h + 1) problems.push(`site panel runs off the screen at 1024x640 (${fit.bottom} > ${fit.h})`);

  if (errors.length) problems.push(...errors.slice(0, 10).map((e) => `console: ${e}`));
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.slice(0, 30).join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
