// Rework 8 play-check (war you can see). Russia in the existing war ~5 months at speed 4: front line, attack
// arrows with %, the war-score bar in the top bar moving, battle report toasts, War panel (score parts, generals,
// goals, chart, battle reports), the War bulletin in the monthly report, provinces changing hands. Ukraine ~3
// months. Venezuela declares war on Guyana (a small new land war) and watches it from day 1. 1366x768.
// No console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework18.cjs http://localhost:4173 ../screenshots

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
    await page.screenshot({ path: path.join(outDir, `rework-18-${tag}-${name}.png`) });
    console.log('saved', `rework-18-${tag}-${name}.png`);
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
  await steps({ page, game, shot, look, runTo, settle, pause, clickProvince, panelText });
  await page.close();
  if (errors.length) problems.push(...errors.map((e) => `${tag} console: ${e}`));
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const size = { width: 1366, height: 768 };
  const ctrl = (game) => game(() => window.__daulat.game.provinces.map((p) => p.controller));
  const watch = async (page, game, toasts, bars) => {
    const t = await page.$eval('.toast:not(.hidden)', (e) => e.textContent).catch(() => '');
    if (t && /Battle (won|lost)/.test(t) && !toasts.includes(t)) toasts.push(t);
    const b = await page.$eval('.tb-war .tbw-v', (e) => e.textContent).catch(() => '');
    if (b && bars[bars.length - 1] !== b) bars.push(b);
  };
  const runWatch = async (page, game, runTo, day, toasts, bars) => {
    for (let d = await game(() => window.__daulat.game.day); d < day; d = await game(() => window.__daulat.game.day)) {
      await runTo(Math.min(day, d + 6));
      await watch(page, game, toasts, bars);
    }
  };
  const checkWarPanel = async (page, tag, needBattles) => {
    await page.keyboard.press('w');
    await page.waitForSelector('.side-panel[data-panel="war"]');
    await sleep(300);
    const info = await page.evaluate(() => ({
      bar: !!document.querySelector('.war-card .wsb'),
      parts: document.querySelector('.ws-parts')?.innerText.replace(/\s+/g, ' ') ?? '',
      goals: document.querySelectorAll('.wg-row').length,
      head: document.querySelector('.wg-head')?.innerText ?? '',
      chart: !!document.querySelector('.ws-chart'),
      battles: document.querySelectorAll('.br-row').length,
      first: document.querySelector('.br-row')?.innerText.replace(/\s+/g, ' ') ?? '',
      generals: !!document.querySelector('[data-generals]'),
    }));
    console.log(tag, 'war panel:', JSON.stringify(info));
    if (!info.bar || !/War goals/.test(info.parts) || !info.generals) problems.push(`${tag}: war panel parts/generals missing`);
    if (!info.goals || !/held/.test(info.head)) problems.push(`${tag}: no war goals`);
    if (needBattles && (!info.battles || !/Why:/.test(info.first))) problems.push(`${tag}: no battle reports with why in the War panel`);
    return info;
  };
  // Russia.
  await run(browser, size, 'russia', 'russia', async ({ page, game, shot, look, runTo }) => {
    const c0 = await ctrl(game);
    await look(37, 48.3, 9);
    await shot('start');
    if (!(await page.$('.tb-war'))) problems.push('russia: no war bar in the top bar');
    const toasts = [];
    const bars = [];
    const t0 = Date.now();
    await runWatch(page, game, runTo, 45, toasts, bars);
    await look(37, 48.3, 9);
    await shot('front-arrows');
    const arrows = await game(() => window.__daulat.map.arrows.length);
    console.log('arrows on the map at day 45:', arrows);
    await runWatch(page, game, runTo, 150, toasts, bars);
    const days = await game(() => window.__daulat.game.day);
    console.log(`ran to day ${days} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    await look(37, 48.3, 9);
    await shot('front-month5');
    const c1 = await ctrl(game);
    const changed = await game(([a, b]) => b.map((x, i) => (x !== a[i] && ['RUS', 'UKR'].includes(window.__daulat.game.provinces[i].owner) ? window.__daulat.game.provinces[i].econ.name + ':' + a[i] + '->' + x : null)).filter(Boolean), [c0, c1]);
    console.log('russia: provinces changed hands (net, day 0 -> now):', changed.join(', ') || 'none');
    console.log('russia: battle toasts seen:', toasts.length, toasts.slice(0, 3));
    console.log('russia: war bar values seen:', bars.join(' '));
    if (!toasts.length) problems.push('russia: no battle toasts');
    if (bars.length < 3) problems.push(`russia: the war bar hardly moved: ${bars.join(' ')}`);
    await checkWarPanel(page, 'russia', true);
    await shot('war-panel');
    await page.evaluate(() => document.querySelector('.br-list')?.scrollIntoView());
    await sleep(200);
    await shot('war-panel-battles');
    await page.keyboard.press('w');
    // Monthly report: the War bulletin.
    await page.evaluate(() => window.__daulat.gameUi.openReport());
    await sleep(300);
    const bull = await page.$eval('.rp-war', (e) => e.innerText).catch(() => '');
    console.log('bulletin:', bull.replace(/\n+/g, ' | '));
    if (!/score/.test(bull)) problems.push('russia: no War bulletin in the report');
    await page.screenshot({ path: path.join(outDir, 'rework-18-russia-report.png') });
    await page.evaluate(() => window.__daulat.gameUi.closeReport());
  });
  // Ukraine.
  await run(browser, size, 'ukraine', 'ukraine', async ({ page, game, shot, look, runTo }) => {
    const toasts = [];
    const bars = [];
    await runWatch(page, game, runTo, 90, toasts, bars);
    await look(37, 48.3, 9);
    await shot('front');
    console.log('ukraine: toasts', toasts.length, 'bar', bars.join(' '));
    if (!toasts.length) problems.push('ukraine: no battle toasts');
    await checkWarPanel(page, 'ukraine', true);
    await shot('war-panel');
  });
  // A new small war: Venezuela on Guyana.
  await run(browser, size, 'newwar', 'venezuela', async ({ page, game, shot, look, runTo }) => {
    await page.keyboard.press('w');
    await page.waitForSelector('.side-panel[data-panel="war"]');
    await page.selectOption('[data-dtarget]', 'GUY');
    await sleep(100);
    await page.click('[data-declare]');
    await sleep(300);
    const conf = await page.$('[data-confirm-declare]');
    if (conf) await conf.click();
    await page.keyboard.press('w');
    await runTo(3);
    const war = await game(() => window.__daulat.game.wars.find((w) => w.mil && !w.mil.ended && w.mil.sideB.includes('GUY'))?.id);
    if (!war) problems.push('newwar: war on Guyana not declared');
    await look(-61, 6.5, 9);
    await shot('day3');
    const toasts = [];
    const bars = [];
    await runWatch(page, game, runTo, 40, toasts, bars);
    await look(-61, 6.5, 9);
    await shot('day40');
    const held = await game(() => window.__daulat.game.provinces.filter((p) => p.owner === 'GUY' && p.controller !== 'GUY').length);
    console.log('newwar: Guyana provinces held by Venezuela at day 40:', held, 'toasts', toasts.length, 'bar', bars.join(' '));
    await checkWarPanel(page, 'newwar', false);
    await shot('war-panel');
  });
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
