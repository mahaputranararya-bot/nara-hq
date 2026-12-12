// Stage 6 step 3 smoke run (resources and trade), playing as Indonesia: open the Trade panel (rail button),
// check the rows (nickel exports to China, coal, grain imports), open the nickel row (deposits, price chart),
// ban nickel ore exports, look at the Resources map mode with trade lines and a province with deposits, then
// run a year at speed 5 and check the effects (no exports, world price up, processing at home, news).
// Screenshots 63-* (+ -1024x640 versions).
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-stage6-trade.cjs http://localhost:4173 ../screenshots [1366x768] [shots|noshots]

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const url = process.argv[2] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[3] || '../screenshots');
fs.mkdirSync(outDir, { recursive: true });
const [vw, vh] = (process.argv[4] || '1366x768').split('x').map(Number);
const takeShots = process.argv[5] !== 'noshots';
const mainSize = vw === 1366 && vh === 768;
const problems = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  // Rework item 2: auto-slow off, so runs at speed 5 stay at speed 5 (urgent Desk cards would drop them to 2).
  await page.addInitScript(() => localStorage.setItem('daulat.autoSlow', '0'));
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('dialog', (d) => d.accept());
  const badText = [];
  const checkText = async (where) => {
    const t = await page.evaluate(() => document.getElementById('ui').innerText);
    const m = t.match(/.{0,30}\b(NaN|undefined|Infinity)\b.{0,30}/);
    if (m) badText.push(`${where}: ${m[0]}`);
  };
  const shot = async (name) => {
    await checkText(name);
    const file = mainSize ? name : name.replace('.png', `-${vw}x${vh}.png`);
    if (takeShots) await page.screenshot({ path: path.join(outDir, file) });
    console.log('shot', file);
  };
  const overlaps = async (where) => {
    const pairs = [
      ['.modes', '.side-panel'],
      ['.badges', '.side-panel'],
      ['.rail', '.side-panel'],
      ['.rail', '.modes'],
      ['.rail', '.map-controls'],
      ['.map-controls', '.modes'],
    ];
    for (const [a, b] of pairs) {
      const r = await page.evaluate(([a, b]) => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el || el.closest('.hidden')) return null;
          const r = el.getBoundingClientRect();
          return r.width && r.height ? r : null;
        };
        const p = box(a);
        const q = box(b);
        if (!p || !q) return null;
        return Math.max(0, Math.min(p.right, q.right) - Math.max(p.left, q.left)) * Math.max(0, Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top));
      }, [a, b]);
      if (r) problems.push(`${where}: ${a} overlaps ${b} (${Math.round(r)} px²)`);
    }
    const out = await page.evaluate(() =>
      ['.side-panel', '.modes', '.rail', '.rail-btn[data-panel="trade"]', '.mode-legend']
        .map((s) => {
          const el = document.querySelector(s);
          if (!el || el.closest('.hidden')) return null;
          const r = el.getBoundingClientRect();
          return r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1 || r.left < -1 || r.top < -1 ? s : null;
        })
        .filter(Boolean),
    );
    out.forEach((s) => problems.push(`${where}: ${s} goes off screen`));
    // Tech rows: nothing spills out of the panel sideways.
    const wide = await page.evaluate(() => {
      const side = document.querySelector('.side-panel .side-body');
      if (!side) return [];
      const r0 = side.getBoundingClientRect();
      return [...side.querySelectorAll('.tr-row, .tr-line, .tr-head, .tr-partners, .totals, .tr-short')].filter((e) => e.getBoundingClientRect().right > r0.right + 1).map((e) => e.className);
    });
    wide.forEach((c) => problems.push(`${where}: ${c} wider than the panel`));
    // The rail's last button stays above the zoom buttons.
    const railLow = await page.evaluate(() => {
      const b = document.querySelector('.rail-btn[data-panel="trade"]');
      const z = document.querySelector('.map-controls');
      if (!b || !z) return false;
      const r = b.getBoundingClientRect();
      const q = z.getBoundingClientRect();
      return r.bottom > q.top && r.right > q.left && r.left < q.right;
    });
    if (railLow) problems.push(`${where}: Trade rail button runs into the zoom buttons`);
  };
  const game = (fn, arg) => page.evaluate(fn, arg);
  const settle = () => page.waitForFunction(() => !window.__daulat.map.isAnimating());
  const clearModal = async () => {
    for (let k = 0; k < 5; k++) {
      if (await game(() => document.querySelector('.modal-wrap').classList.contains('hidden'))) return;
      const opt = await page.$('.modal-wrap [data-option]');
      if (opt) await opt.click();
      else if (await page.$('[data-close-election]')) await page.click('[data-close-election]');
      else if (await page.$('[data-cancel-declare]')) await page.click('[data-cancel-declare]');
      else if (await page.$('[data-answer]')) await page.click('[data-answer][data-yes="0"]');
      await sleep(150);
    }
  };
  const runTo = async (day) => {
    // Rework item 2: new games start at speed 2 (4 s a day). Runs use at least speed 3 (1 day a second, the old speed 1).
    if ((await game(() => window.__daulat.clock.speed)) < 3) await page.keyboard.press('Digit3');
    const t0 = Date.now();
    if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused, modal: !document.querySelector('.modal-wrap').classList.contains('hidden') }));
      if (st.modal) await clearModal();
      else if (st.day >= day) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 500000) {
        problems.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(200);
    }
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(150);
    await clearModal();
  };
  const provScreen = (p) => game((p) => { const d = window.__daulat.world.provinces[p]; return window.__daulat.map.toScreen(d.lx, d.ly); }, p);
  const provIdx = (owner, name) => game(([o, n]) => window.__daulat.game.provinces.findIndex((p) => p.owner === o && p.econ && p.econ.name === n), [owner, name]);

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'indones');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden) [data-start]');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await sleep(600);
  await page.click('[data-menu]');
  if (await page.isChecked('.game-menu [data-autopause]')) await page.click('.game-menu [data-autopause]');
  await page.click('[data-resume]');
  await page.evaluate(() => document.activeElement.blur());
  await settle();
  const day0 = await game(() => window.__daulat.game.day);
  const M = 4; // minerals index in RES_IDS
  const start = await game((M) => {
    const r = window.__daulat.game.resources;
    if (!r) return null;
    const cr = r.countries.IDN;
    return { exp: cr.exp[M], to: cr.to[M].map((x) => x[0]), idx: r.idx[M], rev: window.__daulat.game.countries.IDN.econ.revenue.resource };
  }, M);
  console.log('start:', JSON.stringify(start));
  if (!start) problems.push('resources are not on in a new game');
  else if (start.to[0] !== 'CHN' || !(start.exp > 15)) problems.push(`Indonesia nickel at the start: ${JSON.stringify(start)}`);

  // 1. The rail button opens the Trade panel.
  await page.click('.rail-btn[data-panel="trade"]');
  await page.waitForSelector('.side-panel[data-panel="trade"]:not(.hidden)');
  const rows = await page.$$eval('.tr-row', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ')));
  console.log('rows:', rows.length);
  if (rows.length !== 7) problems.push(`${rows.length} resource rows`);
  const nickel = rows.find((r) => /Nickel/.test(r)) ?? '';
  if (!/Exports/.test(nickel) || !/China/.test(nickel)) problems.push(`nickel row: ${nickel.slice(0, 160)}`);
  if (!/Grain[\s\S]*Imports/.test(rows.find((r) => /Grain/.test(r)) ?? '')) problems.push('grain row does not say Imports');
  if (!/Coal[\s\S]*Exports/.test(rows.find((r) => /Coal/.test(r)) ?? '')) problems.push('coal row does not say Exports');
  await page.focus('.totals .why');
  const gtip = await page.$eval('.totals .why-tip', (e) => e.innerText.replace(/\s+/g, ' '));
  if (!/growth points/.test(gtip)) problems.push(`growth tip: ${gtip.slice(0, 120)}`);
  await page.evaluate(() => document.activeElement.blur());
  await overlaps('trade panel');
  await shot('63-trade-panel.png');

  // 2. Open the nickel row: deposits by province, a bigger price chart, sources.
  await page.click(`[data-tr-row="${M}"] .tr-name`);
  const det = await page.$eval(`[data-tr-row="${M}"] .tr-detail`, (e) => e.innerText.replace(/\s+/g, ' '));
  if (!/Central Sulawesi/.test(det) || !/North Maluku/.test(det) || !/USGS/.test(det)) problems.push(`nickel detail: ${det.slice(0, 200)}`);
  await page.$eval(`[data-tr-row="${M}"]`, (e) => e.scrollIntoView({ block: 'center' }));
  await overlaps('nickel detail');
  await shot('64-trade-nickel-detail.png');

  // 3. Ban nickel ore exports (the select in the row).
  await page.selectOption(`[data-tr-policy="minerals"]`, 'ban');
  await sleep(150);
  const ordered = await game(() => window.__daulat.game.orders.some((o) => o.kind === 'set_trade_policy' && o.resource === 'minerals' && o.ban));
  if (!ordered) problems.push('ban did not queue an order');
  await runTo(day0 + 2);
  const banned = await game((M) => window.__daulat.game.resources.countries.IDN.ban[M], M);
  if (banned !== 1) problems.push('ban not applied the next day');
  const rel = await game(() => window.__daulat.game.resources.news.filter((n) => n.kind === 'ban').map((n) => n.text));
  console.log('news:', JSON.stringify(rel));

  // 4. Resources map mode, trade lines, a province with deposits.
  await page.keyboard.press('k');
  await page.click('[data-mode="resources"]');
  await sleep(300);
  const legend = await page.$eval('.mode-legend', (e) => e.innerText.replace(/\s+/g, ' '));
  // Rework 5c: the legend shows the site icons (chips have no sites).
  if (!/Oil/.test(legend) || !/Minerals/.test(legend)) problems.push(`legend: ${legend.slice(0, 120)}`);
  await game(() => window.__daulat.map.lookAt(120, -2, 3.2));
  await settle();
  await sleep(300);
  const cs = await provIdx('IDN', 'Central Sulawesi');
  const [cx, cy] = await provScreen(cs);
  await page.mouse.click(cx, cy);
  await page.waitForSelector('.info-panel:not(.hidden)');
  const prov = await page.$eval('.info-panel', (e) => e.innerText.replace(/\s+/g, ' '));
  // Rework 5c: "Deposits" became the list of resource sites.
  if (!/Resource sites/i.test(prov) || !/Nickel/i.test(prov)) problems.push(`province panel: ${prov.slice(0, 200)}`);
  await overlaps('resources map');
  await shot('65-resources-map.png');
  await page.keyboard.press('Escape');
  await game(() => window.__daulat.map.lookAt(105, 15, 1.3));
  await settle();
  await sleep(300);
  await shot('66-trade-routes-world.png');

  // 5. A year at speed 5, then the panel again.
  await page.keyboard.press('5');
  const tYear = Date.now();
  await runTo(day0 + 366);
  console.log(`a year at speed 5 took ${((Date.now() - tYear) / 1000).toFixed(0)} s`);
  const y = await game((M) => {
    const g = window.__daulat.game;
    const r = g.resources;
    const cr = r.countries.IDN;
    const e = g.countries.IDN.econ;
    return {
      exp: cr.exp[M],
      idx: r.idx[M],
      proc: cr.proc,
      terms: e.res.terms.map((t) => `${t.key} ${t.value.toFixed(3)}`),
      rev: e.revenue.resource,
      chinaFrom: r.countries.CHN.from[M].map((x) => x[0]),
      growth: e.growth.terms.find((t) => t.key === 'res')?.value ?? 0,
    };
  }, M);
  console.log('after a year:', JSON.stringify(y));
  if (y.exp > 0.001) problems.push(`Indonesia still exports nickel: ${y.exp}`);
  if (!(y.idx > 1.25)) problems.push(`world nickel price index only ${y.idx}`);
  if (!(y.proc > 0)) problems.push('no processing at home');
  if (y.chinaFrom.includes('IDN')) problems.push('China still buys nickel from Indonesia');
  await page.keyboard.press('k');
  await page.waitForSelector('.side-panel[data-panel="trade"]:not(.hidden)');
  await page.click(`[data-tr-row="${M}"] .tr-name`);
  const row = await page.$eval(`[data-tr-row="${M}"]`, (e) => e.innerText.replace(/\s+/g, ' '));
  if (!/Ban/.test(row)) problems.push(`nickel row after a year: ${row.slice(0, 160)}`);
  await overlaps('after a year');
  await shot('67-trade-after-year.png');
  await page.focus('.totals .why');
  await shot('68-trade-growth-why.png');
  await page.evaluate(() => document.activeElement.blur());

  console.log(`console errors: ${errors.length}`);
  errors.forEach((e) => console.log('  ERROR', e));
  console.log(`NaN/undefined on screen: ${badText.length}`);
  badText.forEach((b) => console.log('  ', b));
  console.log(`problems: ${problems.length}`);
  problems.forEach((p) => console.log('  ', p));
  await browser.close();
  process.exit(errors.length || badText.length || problems.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
