// Rework 4b play-check: the fair province map (2,711 provinces) in the live game.
// 1. An old save (version 2, from before the new map) gives a friendly message in the menu, not a crash.
// 2. Indonesia: Java's cut parts ("West Java (Bandung)") on the map and in the province panel.
// 3. Australia: the cut states (Western Australia (Perth) ...).
// 4. Russia–Ukraine: the starting front (Luhansk and Crimea held by Russia), then 60 days of war.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework6.cjs http://localhost:4173 ../screenshots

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
  const toScreen = (lon, lat) =>
    page.evaluate(
      ([lon, lat]) => {
        const RAD = Math.PI / 180;
        const y = -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RAD))) / RAD;
        return window.__daulat.map.toScreen(lon, y);
      },
      [lon, lat],
    );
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
    if ((await game(() => window.__daulat.clock.speed)) < 5) await page.keyboard.press('Digit5');
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused, modal: !document.querySelector('.modal-wrap').classList.contains('hidden') }));
      if (st.modal) await clearModal();
      else if (st.day >= day) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 300000) {
        problems.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(200);
    }
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(150);
    await clearModal();
  };

  // 1. Old save -> friendly message.
  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('daulat', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('saves');
        req.onsuccess = () => {
          const tx = req.result.transaction('saves', 'readwrite');
          const st = tx.objectStore('saves');
          st.put({ savedAt: '2026-12-09T10:00:00Z', player: 'IDN', day: 120 }, 'main:info');
          st.put(JSON.stringify({ format: 'daulat-save', version: 2, savedAt: '2026-12-09T10:00:00Z', player: 'IDN', day: 120, state: { version: 2, day: 120, player: 'IDN', countries: { IDN: {} }, provinces: [] } }), 'main');
          tx.oncomplete = () => (req.result.close(), resolve(null));
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );
  await page.reload();
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await page.waitForSelector('.menu-notice:not([hidden])', { timeout: 8000 }).catch(() => problems.push('no old-save notice in the menu'));
  await sleep(2500); // the menu fades in
  const menu = await game(() => ({
    disabled: document.querySelector('[data-action="continue"]').disabled,
    label: document.querySelector('[data-action="continue"]').innerText,
    notice: document.querySelector('.menu-notice')?.innerText ?? '',
    facts: document.querySelector('.menu-facts')?.innerText ?? '',
  }));
  console.log('menu:', JSON.stringify(menu));
  if (!menu.disabled) problems.push('Continue is enabled for an old save');
  if (!/new province map/.test(menu.notice)) problems.push('old-save notice text missing');
  if (!/2,711 provinces/.test(menu.facts)) problems.push(`menu facts: ${menu.facts}`);
  await shot('rework-06-menu-old-save.png');

  // 2. Indonesia.
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'indo');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();
  await game(() => (window.__daulat.game.politics.settings.maxEventsPlayer = 0));
  await page.keyboard.press('Escape');
  const idn = await game(() => window.__daulat.game.countries.IDN.econ.provinces.length);
  console.log('Indonesia provinces:', idn);
  if (idn !== 41) problems.push(`Indonesia has ${idn} provinces, expected 41`);
  await game(() => window.__daulat.map.lookAt(110.5, -6.5, 7.5));
  await settle();
  await shot('rework-06-indonesia-java.png');
  const java = await toScreen(107.6, -6.9);
  await page.mouse.click(java[0], java[1]);
  await page.waitForSelector('.info-panel:not(.hidden)');
  await sleep(300);
  const title = await game(() => (document.querySelector('.info-panel')?.innerText ?? '').split('\n').find((l) => /Java/.test(l)) ?? '');
  console.log('province panel:', title);
  if (!/West Java/.test(title)) problems.push(`clicked West Java, panel says ${title}`);
  await shot('rework-06-indonesia-province.png');
  await page.keyboard.press('Escape');
  await game(() => window.__daulat.map.lookAt(118, -2, 4));
  await settle();
  await shot('rework-06-indonesia.png');

  // 3. Australia.
  await page.mouse.move(683, 760);
  await game(() => window.__daulat.map.lookAt(134, -27, 3.2));
  await settle();
  const aus = await game(() => window.__daulat.game.countries.AUS.econ.provinces.map((i) => window.__daulat.game.provinces[i].econ.name).filter((n) => n.includes('(')));
  console.log('Australia parts:', aus.length, aus.slice(0, 6).join(', '));
  if (aus.length < 10) problems.push(`Australia has only ${aus.length} cut parts`);
  await shot('rework-06-australia.png');

  // 4. Russia–Ukraine front.
  await page.click('[data-mode="military"]');
  await game(() => window.__daulat.map.lookAt(36, 48.5, 7));
  await settle();
  const front = await game(() => {
    const g = window.__daulat.game;
    const held = g.provinces.map((p, i) => (p.owner === 'UKR' && p.controller === 'RUS' ? p.econ.name : null)).filter(Boolean);
    const divs = g.military.divisions.filter((d) => d.country === 'RUS' || d.country === 'UKR');
    const near = divs.filter((d) => ['UKR'].includes(g.provinces[d.prov].owner) || ['Belgorod', 'Kursk', 'Bryansk', 'Rostov', 'Voronezh'].includes(g.provinces[d.prov].econ.name)).length;
    return { held, near, total: divs.length };
  });
  console.log('front at start:', JSON.stringify(front));
  for (const n of ['Luhansk', 'Crimea']) if (!front.held.includes(n)) problems.push(`${n} not held by Russia at the start`);
  if (front.near < 50) problems.push(`only ${front.near} divisions near the Ukraine front`);
  await shot('rework-06-ukraine-front-start.png');
  await runTo(60);
  for (let k = 0; k < 3; k++) {
    const close = await page.$('[data-close-report]:visible');
    if (!close) break;
    await close.click().catch(() => {});
    await sleep(200);
  }
  await page.mouse.move(683, 760);
  await game(() => window.__daulat.map.lookAt(36, 48.5, 7));
  await settle();
  const after = await game(() => window.__daulat.game.provinces.map((p) => (p.owner === 'UKR' && p.controller !== 'UKR' ? p.econ.name : null)).filter(Boolean));
  console.log('Ukrainian land held by Russia after 60 days:', after.join(', '));
  await shot('rework-06-ukraine-front-day60.png');
  await page.click('[data-mode="political"]');

  console.log('console errors:', errors.length, errors.slice(0, 5));
  console.log('problems:', problems.length, problems);
  await browser.close();
  process.exit(errors.length + problems.length > 0 ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
