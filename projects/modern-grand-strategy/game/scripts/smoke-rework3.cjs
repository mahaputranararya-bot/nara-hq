// Rework 3a play-check as Indonesia: open West Java, look at the Build list (levels, effects, slots, five
// infrastructure kinds), build a railway, run a few months, check the project and the province.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework3.cjs http://localhost:4173 ../screenshots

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
  const settle = async () => {
    await page.waitForFunction(() => window.__daulat && !window.__daulat.map.isAnimating());
    await sleep(250);
  };
  const badText = [];
  const shot = async (name) => {
    const t = await page.evaluate(() => document.getElementById('ui').innerText);
    const m = t.match(/.{0,30}\b(NaN|undefined|Infinity)\b.{0,30}/);
    if (m) badText.push(`${name}: ${m[0]}`);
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

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'indo');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();
  await page.evaluate(() => (window.__daulat.game.politics.settings.maxEventsPlayer = 0));
  // Close any Desk card popup or tutorial that might cover the map.
  await page.keyboard.press('Escape');

  await page.evaluate(() => window.__daulat.map.lookAt(110.5, -4.5, 7.5));
  await settle();
  const java = await toScreen(107.6, -6.9);
  await page.mouse.click(java[0], java[1]);
  await page.waitForSelector('.info-panel:not(.hidden) [data-prov-projects]');
  const name = await page.evaluate(() => document.querySelector('.info-panel:not(.hidden) .panel-title')?.textContent ?? '');
  console.log('province:', name);
  // Rework 3b: the picker moved to the Build panel; the preview card replaces the tooltip.
  await page.click('[data-build-here]');
  await page.waitForSelector('.side-panel:not(.hidden) [data-bd-root]');
  await page.click('[data-bd-type="railway"]');
  await page.waitForSelector('.bp-card[data-bp="railway"]');
  await shot('rework-03-build-list.png');
  const rail = await page.evaluate(() => {
    const row = document.querySelector('[data-bd-type="railway"]');
    const card = document.querySelector('.bp-card[data-bp="railway"]');
    return row && card ? { text: row.innerText, title: card.innerText } : null;
  });
  console.log('railway row:', rail?.text.replace(/\s+/g, ' '));
  console.log('railway preview:\n' + (rail?.title ?? ''));
  if (!rail || !/Railway/.test(rail.text) || !/new/.test(rail.text) || !/Transport/.test(rail.title ?? '')) problems.push('railway row or preview missing');
  await page.click('.bp-card [data-build="railway"]');
  await page.keyboard.press('p');
  await page.keyboard.press('Digit5');
  for (let m = 1; m <= 3; m++) {
    await page.keyboard.press('Space');
    await page.waitForSelector('.report-wrap:not(.hidden)', { timeout: 90000 });
    console.log(`month ${m}: report on ${await page.textContent('.tb-date')}`);
    if (m === 3) await shot('rework-03-report.png');
    await page.click('[data-close-report]');
  }
  const st = await page.evaluate(() => {
    const g = window.__daulat.game;
    const p = g.projects.find((x) => x.country === 'IDN' && x.type === 'railway');
    const ai = g.projects.filter((x) => x.country !== 'IDN').length;
    return { p: p && { level: p.level, progress: p.progress, paid: p.paid, status: p.status }, ai, maint: g.countries.IDN.econ.maint };
  });
  console.log('railway project:', JSON.stringify(st.p), 'AI projects:', st.ai);
  console.log('maintenance f:', Object.entries(st.maint).map(([k, v]) => `${k} ${v.f.toFixed(2)}`).join(', '));
  if (!st.p || st.p.status !== 'building' || !(st.p.paid > 0)) problems.push('railway is not being built and paid');
  if (!(st.ai > 0)) problems.push('no AI buildings after 3 months');
  await page.keyboard.press('p');
  await sleep(200);
  await shot('rework-03-projects-panel.png');
  await page.keyboard.press('p');
  await page.mouse.click(java[0], java[1]);
  await page.waitForSelector('.info-panel:not(.hidden) [data-prov-projects]');
  await sleep(200);
  await shot('rework-03-province.png');

  console.log('console errors:', errors.length, errors.slice(0, 3));
  console.log('NaN/undefined on screen:', badText.length, badText);
  console.log('problems:', problems.length, problems);
  await browser.close();
  process.exit(errors.length || badText.length || problems.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
