// Rework 9 play-check (missiles and strikes). Russia in the Ukraine war: open the Strike tab, show the defence
// cover on the map, click Kyiv, target its air-defence site, read the preview, launch, see the report; then a
// power grid and a city (diplomatic cost in the preview); then run two weeks and see Ukrainian strikes arrive
// (red bursts, toasts, reports in the War panel). Ukraine: strike a Russian air base / resource site / grid
// near the border. 1366x768. No console errors, no NaN.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework19.cjs http://localhost:4173 ../screenshots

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
    await page.screenshot({ path: path.join(outDir, `rework-19-${tag}-${name}.png`) });
    console.log('saved', `rework-19-${tag}-${name}.png`);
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
      await sleep(60);
    }
    await pause();
    await clearModal();
  };
  const look = async (lon, lat, zoom) => {
    await game(([lon, lat, zoom]) => window.__daulat.map.lookAt(lon, lat, zoom), [lon, lat, zoom]);
    await settle();
  };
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
  const strikeTab = async () => {
    if (!(await page.$('.side-panel[data-panel="military"]:not(.hidden)'))) await page.keyboard.press('m');
    await page.waitForSelector('[data-mil-tab="strike"]');
    await page.click('[data-mil-tab="strike"]');
    await page.waitForSelector('.st-stocks');
    await sleep(200);
  };
  const pickTarget = async (re) => {
    const rows = await page.$$('[data-st-target]');
    for (const r of rows) {
      const t = await r.innerText();
      if (re.test(t.replace(/\s+/g, ' '))) {
        await r.click();
        await sleep(300);
        return t.replace(/\s+/g, ' ');
      }
    }
    return null;
  };
  const setSalvo = async (type, n) => {
    await page.selectOption('[data-st-type]', type);
    await sleep(150);
    await page.fill('[data-st-n]', String(n));
    await page.press('[data-st-n]', 'Enter');
    await page.$eval('[data-st-n]', (e) => e.dispatchEvent(new Event('change')));
    await sleep(250);
  };
  const preview = () => page.$eval('.st-preview', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
  const launch = async () => {
    const before = await game(() => window.__daulat.game.missiles.seq);
    await page.click('[data-st-launch]');
    await sleep(150);
    const day = await game(() => window.__daulat.game.day);
    await runTo(day + 1, 2);
    const me = await game(() => window.__daulat.game.player);
    const log = await game((me) => window.__daulat.game.missiles.log.filter((r) => r.by === me).slice(-3), me);
    const toast = await page.$eval('.toast:not(.hidden)', (e) => e.textContent).catch(() => '');
    const after = await game(() => window.__daulat.game.missiles.seq);
    return { fired: after > before, toast, last: log[log.length - 1] };
  };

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
  await pause();
  await steps({ page, game, shot, look, runTo, settle, pause, clickProvince, strikeTab, pickTarget, setSalvo, preview, launch });
  await page.close();
  if (errors.length) problems.push(...errors.map((e) => `${tag} console: ${e}`));
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const size = { width: 1366, height: 768 };
  // Russia.
  await run(browser, size, 'russia', 'russia', async ({ page, game, shot, look, runTo, clickProvince, strikeTab, pickTarget, setSalvo, preview, launch }) => {
    await strikeTab();
    await look(33, 49, 5);
    await shot('strike-tab');
    await page.click('[data-st-cover]');
    await sleep(500);
    await shot('cover-map');
    await page.click('[data-st-cover]');
    await sleep(200);
    // Kyiv: the air-defence site.
    await look(30.5, 50.4, 9);
    await clickProvince('UKR', 'Kyiv City');
    if (!(await page.$('.side-panel[data-panel="military"]:not(.hidden)'))) await strikeTab();
    const ad = await pickTarget(/Air defence.*Kyiv/);
    if (!ad) problems.push('russia: no Kyiv air-defence target listed');
    await setSalvo('cruise', 40);
    const pv1 = await preview();
    console.log('russia: preview on Kyiv air defence:', pv1);
    if (!/Defence cover/i.test(pv1) || !/Get through/i.test(pv1) || !/Expected damage/i.test(pv1)) problems.push('russia: preview incomplete');
    await page.evaluate(() => document.querySelector('.st-preview')?.scrollIntoView({ block: 'center' }));
    await sleep(200);
    await shot('preview-air-defence');
    const r1 = await launch();
    console.log('russia: strike 1:', JSON.stringify(r1.last), '| toast:', r1.toast);
    if (!r1.fired || !/strike on/.test(r1.toast)) problems.push('russia: strike 1 not reported');
    await shot('report-air-defence');
    // Kyiv power grid with drones.
    await pickTarget(/Energy.*Kyiv/);
    await setSalvo('drone', 60);
    console.log('russia: preview on Kyiv power:', await preview());
    const r2 = await launch();
    console.log('russia: strike 2:', r2.last && `${r2.last.label} ${r2.last.n} fired ${r2.last.stopped} stopped ${r2.last.hits} hit: ${r2.last.result}`);
    // A city: diplomatic cost shows in the preview (do not launch it).
    await pickTarget(/City.*Kyiv/);
    await setSalvo('drone', 30);
    const pv3 = await preview();
    console.log('russia: preview on the city:', pv3);
    if (!/Civilian harm/.test(pv3)) problems.push('russia: city preview shows no diplomatic cost');
    await page.evaluate(() => document.querySelector('.st-preview')?.scrollIntoView({ block: 'center' }));
    await sleep(200);
    await shot('preview-city');
    // Two weeks: enemy strikes arrive.
    const mine = await game(() => window.__daulat.game.missiles.log.length);
    const t0 = Date.now();
    const d0 = await game(() => window.__daulat.game.day);
    let seen = '';
    for (let d = d0 + 2; d <= d0 + 16; d += 2) {
      await runTo(d, 3);
      const t = await page.$eval('.toast:not(.hidden)', (e) => e.textContent).catch(() => '');
      if (/Ukraine strike/.test(t) && !seen) {
        seen = t;
        await look(36, 50.5, 6);
        await shot('enemy-strike-arrives');
      }
    }
    const days = (await game(() => window.__daulat.game.day)) - d0;
    console.log(`russia: ${days} days in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const enemy = await game(() => window.__daulat.game.missiles.log.filter((r) => r.by === 'UKR'));
    console.log('russia: Ukrainian strikes in two weeks:', enemy.length, enemy.slice(-2).map((r) => `${r.label}: ${r.n} fired, ${r.hits} hit`));
    console.log('russia: enemy strike toast seen:', seen || '(none caught)');
    if (!enemy.length) problems.push('russia: no enemy strikes arrived');
    const last = enemy[enemy.length - 1];
    await look(34, 49.5, 6);
    const marks = await game(() => window.__daulat.map.strikes?.length ?? -1);
    console.log('russia: strike markers on the map:', marks, '(log total', mine, ')');
    await shot('enemy-strikes');
    await page.keyboard.press('w');
    await page.waitForSelector('.side-panel[data-panel="war"]');
    await sleep(300);
    await page.evaluate(() => document.querySelector('.st-log')?.scrollIntoView());
    await sleep(200);
    const rows = await page.$$eval('.side-panel .st-rep', (l) => l.length);
    if (!rows) problems.push('russia: no strike reports in the War panel');
    await shot('war-panel-strikes');
  });
  // Ukraine.
  await run(browser, size, 'ukraine', 'ukraine', async ({ page, game, shot, look, clickProvince, strikeTab, pickTarget, setSalvo, preview, launch }) => {
    await strikeTab();
    await look(38, 50, 6);
    const sugg = await page.$$eval('[data-st-target]', (l) => l.map((e) => e.innerText.replace(/\s+/g, ' ')));
    console.log('ukraine: suggested targets:', sugg.slice(0, 8).join(' | '));
    let picked = await pickTarget(/Air base|Resource|Factory/);
    if (!picked) {
      await clickProvince('RUS', 'Belgorod');
      picked = (await pickTarget(/Air base|Resource/)) ?? (await pickTarget(/Energy.*Belgorod/));
    }
    console.log('ukraine: target', picked);
    if (!picked) problems.push('ukraine: no Russian base / site target');
    await setSalvo('drone', 40);
    const pv = await preview();
    console.log('ukraine: preview:', pv);
    await page.evaluate(() => document.querySelector('.st-preview')?.scrollIntoView({ block: 'center' }));
    await sleep(200);
    await shot('preview');
    const r = await launch();
    console.log('ukraine: strike:', r.last && `${r.last.label} ${r.last.n} fired ${r.last.stopped} stopped ${r.last.hits} hit: ${r.last.result}`, '| toast:', r.toast);
    if (!r.fired) problems.push('ukraine: strike not launched');
    await shot('report');
  });
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
