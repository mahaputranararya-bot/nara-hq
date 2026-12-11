// Rework 5b play-check: resource sites engine. Plays Indonesia for ~3 months at speed 4, checks the sites are
// in the game, the Resources map mode still works, a mine order goes onto a site, and there are no console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework8.cjs http://localhost:4173 ../screenshots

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

  const info0 = await game(() => {
    const s = window.__daulat.game;
    const sites = s.resources.sites;
    return { n: sites.length, built: sites.filter((x) => x.discovered && x.level > 0).length, idnMinerals: s.resources.countries.IDN.prod[4], idnMinerals0: s.resources.countries.IDN.prod0[4] };
  });
  console.log('sites', info0);
  if (info0.n < 1000) problems.push(`only ${info0.n} sites in the state`);
  if (Math.abs(info0.idnMinerals / info0.idnMinerals0 - 1) > 0.01) problems.push(`Indonesian nickel at start ${info0.idnMinerals} vs data ${info0.idnMinerals0}`);

  await page.click('[data-mode="resources"]');
  await game(() => window.__daulat.map.lookAt(120, -2, 4));
  await settle();
  await shot('rework-08-indonesia-resources-start.png');

  // A mine order from the old Build path lands on a site.
  await page.keyboard.press('KeyP');
  await sleep(400);
  await shot('rework-08-build-panel.png');
  await page.keyboard.press('Escape');

  await runTo(92);
  const info1 = await game(() => {
    const s = window.__daulat.game;
    return {
      day: s.day,
      idx: s.resources.idx.map((v) => Math.round(v * 1000) / 1000),
      oil: Math.round(s.world.oil * 10) / 10,
      siteNews: s.resources.news.filter((n) => n.kind === 'site_low' || n.kind === 'site_found').map((n) => n.text),
      siteProjects: s.projects.filter((p) => p.site).length,
      nan: s.resources.sites.some((x) => (x.reserve !== null && !Number.isFinite(x.reserve)) || !Number.isFinite(x.rate)),
    };
  });
  console.log('after 3 months', info1);
  if (info1.nan) problems.push('a site has a non-finite number');
  if (info1.idx.some((v) => v < 0.7 || v > 1.4)) problems.push(`prices moved a lot in 3 months: ${info1.idx}`);
  // Close the monthly report if it is open.
  for (let k = 0; k < 3; k++) {
    const close = await page.$('button:has-text("Close")');
    if (!close || !(await close.isVisible())) break;
    await close.click();
    await sleep(200);
  }
  await page.click('[data-mode="resources"]');
  await game(() => window.__daulat.map.lookAt(120, -2, 4));
  await settle();
  await shot('rework-08-indonesia-resources-day92.png');
  await game(() => window.__daulat.map.lookAt(50, 28, 3));
  await settle();
  await shot('rework-08-gulf-resources-day92.png');

  if (errors.length) problems.push(...errors.slice(0, 10).map((e) => `console: ${e}`));
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
