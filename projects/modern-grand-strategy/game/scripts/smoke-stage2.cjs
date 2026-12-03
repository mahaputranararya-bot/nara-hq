// Stage 2 smoke run at 1366x768 as Indonesia: every panel, 3 months of play, map mode, save + continue.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-stage2.cjs http://localhost:4173 ../screenshots

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const url = process.argv[2] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[3] || '../screenshots');
fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  const warnings = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    if (m.type() === 'warning') warnings.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('dialog', (d) => d.accept());

  const app = () => page.evaluate(() => !!window.__daulat);
  const settle = async () => {
    await page.waitForFunction(() => window.__daulat && !window.__daulat.map.isAnimating());
    await sleep(250);
  };
  const badText = [];
  const checkText = async (where) => {
    const t = await page.evaluate(() => document.getElementById('ui').innerText);
    const m = t.match(/.{0,30}\b(NaN|undefined|Infinity)\b.{0,30}/);
    if (m) badText.push(`${where}: ${m[0]}`);
  };
  const shot = async (name) => {
    await checkText(name);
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
  const setSlider = (sel, value) =>
    page.evaluate(
      ([sel, value]) => {
        const el = document.querySelector(sel);
        el.value = String(value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      },
      [sel, value],
    );

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await app();
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'indo');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();

  // Budget: open Health and Social protection, raise hospitals, cut the fuel subsidy, show a "why" tip.
  await page.keyboard.press('b');
  await page.click('[data-min="health"] > summary');
  await page.click('[data-min="energy"] > summary');
  const hosp = await page.evaluate(() => window.__daulat.game.countries.IDN.econ.lines.health_hospitals.share);
  await setSlider('[data-line="health_hospitals"] [data-slider]', hosp + 0.4);
  await setSlider('[data-line="en_fuel_subsidy"] [data-slider]', 0.15);
  await page.hover('[data-line="health_public"] .why');
  await sleep(200);
  await shot('08-budget.png');

  // Taxes: VAT 11 -> 12.
  await page.keyboard.press('t');
  await setSlider('.tax[data-tax="vat"] [data-slider]', 12);
  await sleep(100);
  await shot('09-taxes.png');
  await page.keyboard.press('t');

  // Province: West Java, start a project from the picker.
  await page.evaluate(() => window.__daulat.map.lookAt(110.5, -4.5, 7.5));
  await settle();
  const java = await toScreen(107.6, -6.9);
  await page.mouse.click(java[0], java[1]);
  await page.waitForSelector('.info-panel:not(.hidden) [data-prov-projects]');
  await page.click('.pick > summary');
  const started = await page.evaluate(() => {
    const b = document.querySelector('.pick-list [data-start]:not([disabled])');
    if (!b) return null;
    const t = b.dataset.start;
    b.click();
    return t;
  });
  console.log('project ordered:', started);

  // Run 3 months at top speed; the report pauses the game on each 1st.
  await page.keyboard.press('Digit5');
  for (let m = 1; m <= 3; m++) {
    await page.keyboard.press('Space');
    await page.waitForSelector('.report-wrap:not(.hidden)', { timeout: 60000 });
    const date = await page.textContent('.tb-date');
    console.log(`month ${m}: report open on ${date}`);
    if (m < 3) await page.click('[data-close-report]');
  }
  await sleep(150);
  await shot('12-monthly-report.png');
  await page.click('[data-close-report]');

  await page.keyboard.press('e');
  await sleep(150);
  await shot('10-economy.png');

  await page.keyboard.press('p');
  await page.mouse.click(java[0], java[1]);
  await page.waitForSelector('.info-panel:not(.hidden) [data-prov-projects]');
  await sleep(150);
  await shot('11-province-projects.png');
  await page.keyboard.press('p');
  await page.keyboard.press('Escape');

  await page.click('[data-mode="gdp"]');
  await page.evaluate(() => window.__daulat.map.lookAt(112, 0, 2.2));
  await settle();
  const hov = await toScreen(106.8, -6.2);
  await page.mouse.move(hov[0], hov[1]);
  await sleep(250);
  await shot('13-mapmode-gdp.png');
  for (const m of ['density', 'infra', 'projects', 'political']) {
    await page.click(`[data-mode="${m}"]`);
    await sleep(120);
    await checkText(`mode ${m}`);
  }

  // Save, go to the menu, continue.
  const savedDate = await page.textContent('.tb-date');
  await page.click('[data-save]');
  await page.waitForFunction(() => /Game saved|Could not save/.test(document.querySelector('.toast')?.textContent ?? ''));
  console.log('save toast:', await page.textContent('.toast'));
  await page.click('[data-menu]');
  await page.click('[data-exit]');
  await page.waitForSelector('[data-action="continue"]:not([disabled])', { timeout: 10000 });
  await page.click('[data-action="continue"]');
  await page.waitForSelector('.topbar');
  const loadedDate = await page.textContent('.tb-date');
  console.log(`saved on ${savedDate}, loaded ${loadedDate}`);
  await checkText('after load');

  console.log(`console errors: ${errors.length}`);
  errors.forEach((e) => console.log('  ERROR', e));
  warnings.forEach((w) => console.log('  warning', w.slice(0, 160)));
  console.log(`NaN/undefined on screen: ${badText.length}`);
  badText.forEach((b) => console.log('  ', b));
  await browser.close();
  process.exit(errors.length || badText.length || savedDate !== loadedDate ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
