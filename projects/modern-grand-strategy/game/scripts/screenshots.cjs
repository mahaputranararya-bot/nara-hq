// Takes laptop-size screenshots of the built game and checks the browser console for errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/screenshots.cjs http://localhost:4173 ../screenshots
//
// Needs Playwright with Chromium (require('playwright')).

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const url = process.argv[2] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[3] || '../screenshots');
fs.mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const problems = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`[console.${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

  const settle = async () => {
    await page.waitForFunction(() => window.__sovereign && !window.__sovereign.map.isAnimating());
    await sleep(250);
  };
  const shot = async (name) => {
    const file = path.join(outDir, name);
    await page.screenshot({ path: file });
    console.log('saved', file);
  };

  const t0 = Date.now();
  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  console.log(`menu ready after ${Date.now() - t0} ms`);
  await settle();
  const beforeShots = problems.length;
  console.log(`console problems during load, before any screenshot: ${beforeShots}`);
  await shot('01-main-menu.png');

  // Country picker: search for Indonesia.
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'indo');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await settle();
  await shot('02-country-picker.png');

  // Clicking on the map should select the clicked country (centre of the view is Indonesia now).
  const picked = await page.evaluate(() => window.__sovereign.picker.getSelected());
  console.log('picker selected', picked);

  // Start the game as the selected country.
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();
  const date0 = await page.textContent('.tb-date');

  // Zoomed-out game view, with a hover tooltip over Europe.
  await page.click('[data-world]');
  await settle();
  const pos = await page.evaluate(() => {
    const m = window.__sovereign.map;
    // Paris area (lon 2.35, lat 48.85) -> screen.
    const RAD = Math.PI / 180;
    const y = -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * 48.85 * RAD))) / RAD;
    return m.toScreen(2.35, y);
  });
  await page.mouse.move(pos[0], pos[1]);
  await sleep(300);
  await shot('03-game-world.png');

  // Unpause at speed 3 for 2 seconds: the date must move forward.
  await page.keyboard.press('Digit3');
  await page.keyboard.press('Space');
  await sleep(2000);
  await page.keyboard.press('Space');
  const date1 = await page.textContent('.tb-date');
  console.log(`date before: ${date0}, after 2 s at speed 3: ${date1}`);

  // Zoom in on Indonesia (Java) and click West Java to open the info panel.
  await page.evaluate(() => window.__sovereign.map.lookAt(110.5, -4.5, 7.5));
  await settle();
  const java = await page.evaluate(() => {
    const m = window.__sovereign.map;
    const RAD = Math.PI / 180;
    const y = -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * -6.9 * RAD))) / RAD;
    return m.toScreen(107.6, y);
  });
  await page.mouse.click(java[0], java[1]);
  await sleep(300);
  await page.mouse.move(java[0] + 140, java[1] - 10);
  await sleep(300);
  await shot('04-game-indonesia.png');
  const panelTitle = await page.textContent('.prov-name').catch(() => null);
  console.log('info panel province:', panelTitle);

  // Crimea check: owner Ukraine, controller Russia (striped).
  await page.evaluate(() => window.__sovereign.map.lookAt(34, 46.5, 9));
  await settle();
  const crimea = await page.evaluate(() => {
    const m = window.__sovereign.map;
    const RAD = Math.PI / 180;
    const y = -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * 45.3 * RAD))) / RAD;
    return m.toScreen(34.2, y);
  });
  await page.mouse.click(crimea[0], crimea[1]);
  await sleep(300);
  await shot('05-game-crimea-occupied.png');

  // Quick frame-time check while panning (software rendering here, so real laptops are faster).
  const fps = await page.evaluate(async () => {
    const m = window.__sovereign.map;
    let frames = 0;
    const start = performance.now();
    await new Promise((resolve) => {
      const step = () => {
        m.panBy(6, 2);
        frames++;
        if (performance.now() - start < 1500) requestAnimationFrame(step);
        else resolve(null);
      };
      requestAnimationFrame(step);
    });
    return frames / ((performance.now() - start) / 1000);
  });
  console.log(`pan frames per second (headless, software GL): ${fps.toFixed(1)}`);

  console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'console: no errors or warnings');
  await browser.close();
  const errors = problems.filter((p) => p.startsWith('[console.error]') || p.startsWith('[pageerror]') || p.startsWith('[requestfailed]'));
  console.log(`errors: ${errors.length}`);
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
