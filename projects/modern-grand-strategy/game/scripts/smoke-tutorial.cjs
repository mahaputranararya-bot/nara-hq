// Stage 6 step 4 smoke run: the guided tutorial and the help overlay.
// 1. Fresh browser (no storage): the main menu offers the tutorial ("New here? Start here").
// 2. Tutorial: walks every step with the real action (clicks, keys, map clicks, waiting for the monthly
//    report), checking at each step that the card is on screen, does not cover the highlighted thing or
//    the time controls, the game is paused while reading, and nothing else overlaps.
// 3. Help overlay ("?"): lists the keys, fits the screen, restarts the tutorial; "Skip tutorial" closes it.
// 4. Back on the menu the tutorial is no longer marked new. A browser with localStorage blocked still runs it.
// Screenshots 70-* (+ -1024x640 versions).
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-tutorial.cjs http://localhost:4173 ../screenshots [1366x768] [shots|noshots]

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

const SHOTS = {
  welcome: '71-tutorial-welcome.png',
  speed: '72-tutorial-speed.png',
  'budget-read': '73-tutorial-budget.png',
  'report-read': '74-tutorial-report.png',
  'navy-tab': '75-tutorial-navy.png',
  'diplomacy-card': '76-tutorial-diplomacy.png',
  'trade-read': '77-tutorial-trade.png',
  finish: '78-tutorial-finish.png',
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const badText = [];

  async function newPage(blockStorage) {
    const context = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    if (blockStorage)
      await context.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new Error('localStorage blocked');
          },
        });
      });
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
    page.on('dialog', (d) => d.accept());
    return page;
  }

  let page = await newPage(false);
  const game = (fn, arg) => page.evaluate(fn, arg);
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
  const rectOf = (sel) =>
    page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el || el.closest('.hidden') || el.classList.contains('hidden')) return null;
      const r = el.getBoundingClientRect();
      return r.width && r.height ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    }, sel);
  const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const overlaps = async (where) => {
    const pairs = [
      ['.modes', '.side-panel'],
      ['.badges', '.side-panel'],
      ['.rail', '.side-panel'],
      ['.rail', '.modes'],
      ['.rail', '.map-controls'],
      ['.map-controls', '.modes'],
      ['.tut-card', '.tut-ring'],
      ['.tut-card', '.tb-time'],
      ['.tut-card', '.rail'],
      ['.tut-card', '.map-controls'],
    ];
    for (const [a, b] of pairs) {
      const p = await rectOf(a);
      const q = await rectOf(b);
      if (p && q && area(p, q) > 0) problems.push(`${where}: ${a} overlaps ${b} (${Math.round(area(p, q))} px²)`);
    }
    for (const s of ['.tut-card', '.side-panel', '.modes', '.rail', '.tb-help', '.help']) {
      const r = await rectOf(s);
      if (r && (r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1 || r.top < -1)) problems.push(`${where}: ${s} goes off screen`);
    }
  };
  const settle = () => page.waitForFunction(() => !window.__daulat.map.isAnimating());
  const clearModal = async () => {
    for (let k = 0; k < 5; k++) {
      if (await game(() => document.querySelector('.modal-wrap').classList.contains('hidden'))) return;
      const opt = await page.$('.modal-wrap [data-option]');
      if (opt) await opt.click();
      else if (await page.$('[data-close-election]')) await page.click('[data-close-election]');
      else if (await page.$('[data-answer]')) await page.click('[data-answer][data-yes="0"]');
      await sleep(150);
    }
  };
  const step = () => game(() => document.querySelector('.tut-card')?.dataset.step ?? null);
  const status = () => game(() => {
    try {
      return localStorage.getItem('daulat.tutorial');
    } catch {
      return 'blocked';
    }
  });
  /** Centres a province on the map and clicks it (checks nothing covers that point). */
  const clickProvince = async (owner, name) => {
    const p = await game(([o, n]) => window.__daulat.world.provinces.findIndex((p) => p.owner === o && (!n || p.name === n)), [owner, name]);
    if (p < 0) return problems.push(`no province ${owner} ${name}`);
    await game((p) => {
      const d = window.__daulat.world.provinces[p];
      const [lon, lat] = window.__daulat.map.toLonLatOfMap(d.lx, d.ly);
      window.__daulat.map.lookAt(lon, lat, 4);
    }, p);
    await settle();
    await sleep(250);
    const [x, y] = await game((p) => { const d = window.__daulat.world.provinces[p]; return window.__daulat.map.toScreen(d.lx, d.ly); }, p);
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [x, y]);
    if (top !== 'CANVAS') problems.push(`${name ?? owner}: the province is covered by a ${top}`);
    await page.mouse.click(x, y);
  };
  const next = () => page.click('.tut-card [data-tut="next"]');
  const press = (k) => page.keyboard.press(k);

  const actions = {
    welcome: next,
    play: () => page.click('[data-pause]'),
    speed: () => page.click('[data-speed="3"]'),
    pause: () => press('Space'),
    zoom: () => page.click('[data-zoom-in]'),
    modes: () => page.click('[data-mode="gdp"]'),
    'province-click': () => clickProvince('IDN', 'West Java (Bandung)'),
    'province-panel': next,
    'budget-open': () => page.click('.rail-btn[data-panel="budget"]'),
    'budget-read': next,
    'taxes-open': () => press('t'),
    'taxes-read': next,
    'projects-open': () => page.click('.rail-btn[data-panel="projects"]'),
    'projects-read': next,
    'report-wait': async () => {
      if (await game(() => window.__daulat.clock.paused)) await page.click('[data-pause]');
    },
    'report-read': () => page.click('[data-close-report]'),
    'desk-open': () => press('j'),
    'desk-read': next,
    'laws-open': () => press('l'),
    'laws-read': next,
    'politics-open': () => page.click('.rail-btn[data-panel="politics"]'),
    'politics-read': next,
    'military-open': () => press('m'),
    'military-select': () => page.click('.side-panel [data-sel-all]'),
    'navy-tab': () => page.click('.side-panel [data-mil-tab="navy"]'),
    'navy-map': () => page.click('[data-mode="naval"]'),
    'war-open': () => press('w'),
    'war-read': next,
    'diplomacy-open': () => press('r'),
    'diplomacy-click': () => clickProvince('MYS', null),
    'diplomacy-card': next,
    'research-open': () => press('n'),
    'research-pick': () => page.click('.side-panel [data-act="start"]'),
    'trade-open': () => press('k'),
    'trade-read': next,
    save: () => page.click('[data-save]'),
    finish: next,
  };

  // 1. Main menu offers the tutorial.
  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await sleep(900);
  const offer = await page.$eval('[data-action="tutorial"]', (e) => e.innerText.replace(/\s+/g, ' '));
  if (!/New here/i.test(offer)) problems.push(`menu tutorial button: ${offer}`);
  const mp = await rectOf('.menu-panel');
  if (!mp || mp.bottom > vh || mp.top < 0) problems.push(`menu panel off screen: ${JSON.stringify(mp)}`);
  await shot('70-menu-tutorial.png');

  // 2. Walk the tutorial.
  await page.click('[data-action="tutorial"]');
  await page.waitForSelector('.tut-card', { timeout: 60000 });
  await settle();
  await sleep(500);
  const player = await game(() => window.__daulat.game.player);
  if (player !== 'IDN') problems.push(`tutorial plays as ${player}`);
  if ((await status()) !== 'started') problems.push(`status after start: ${await status()}`);
  const n = await game(() => document.querySelector('.tut-count').textContent);
  console.log('steps:', n);
  const seen = [];
  const runSteps = new Set(['play', 'speed', 'pause', 'report-wait']);
  for (let guard = 0; guard < 60; guard++) {
    await clearModal();
    const id = await step();
    if (!id) break;
    seen.push(id);
    if (seen.filter((x) => x === id).length > 2) {
      problems.push(`step ${id} came back more than twice: stopping`);
      break;
    }
    await sleep(350); // the card's layout runs every 200 ms
    if (!runSteps.has(id) && !(await game(() => window.__daulat.clock.paused))) problems.push(`${id}: the game runs while reading`);
    await overlaps(`step ${id}`);
    const card = await rectOf('.tut-card');
    if (!card) problems.push(`${id}: card not visible`);
    if (SHOTS[id]) await shot(SHOTS[id]);
    const act = actions[id];
    if (!act) {
      problems.push(`no smoke action for step ${id}`);
      break;
    }
    await act();
    await page.evaluate(() => document.activeElement?.blur?.());
    // Wait for the next step (the report step needs the game to reach 1 February).
    const t0 = Date.now();
    const limit = id === 'report-wait' ? 90000 : 4000;
    while ((await step()) === id && Date.now() - t0 < limit) {
      await clearModal();
      // Auto-slow (rework item 2) may drop the speed to 2 when an urgent card arrives: speed up again, as a player would.
      if (id === 'report-wait' && (await game(() => window.__daulat.clock.speed < 3))) await page.click('[data-speed="3"]');
      // The step says: if a "report ready" badge appears (e.g. an event was open on the 1st), click it.
      if (id === 'report-wait') {
        const badge = await page.$('.badges .report-badge:not(.event-badge):not(.war-badge):not(.hidden) [data-open-report]');
        if (badge) await badge.click().catch(() => {});
      }
      await sleep(150);
    }
    if ((await step()) === id) {
      problems.push(`step ${id} did not move on after its action`);
      await next().catch(() => {});
      await sleep(300);
    }
  }
  console.log('walked:', seen.length, 'steps');
  if ((await status()) !== 'done') problems.push(`status after finishing: ${await status()}`);
  if (await page.$('.tut-card')) problems.push('card still there after Finish');
  const day = await game(() => window.__daulat.game.day);
  console.log('game day at the end:', day);
  if (day < 31) problems.push(`the report step did not run to February (day ${day})`);

  // 3. Help overlay.
  await page.click('[data-help]');
  await page.waitForSelector('.help-wrap:not(.hidden) .help');
  const help = await page.$eval('.help', (e) => e.innerText.replace(/\s+/g, ' '));
  for (const k of ['Diplomacy', 'Research', 'Trade', 'Budget', 'Space', 'Home']) if (!help.includes(k)) problems.push(`help is missing ${k}`);
  const hb = await rectOf('.help');
  const sc = await game(() => { const h = document.querySelector('.help'); return h.scrollHeight - h.clientHeight; });
  if (sc > 2) problems.push(`help needs scrolling (${sc} px)`);
  if (hb && (hb.top < 52 || hb.bottom > vh)) problems.push(`help box: ${JSON.stringify(hb)}`);
  await overlaps('help');
  await shot('79-help.png');
  await press('Escape');
  if (await rectOf('.help')) problems.push('Esc did not close the help');
  await press('?');
  if (!(await rectOf('.help'))) problems.push('? did not open the help');
  await press('h');
  if (await rectOf('.help')) problems.push('H did not close the help');
  // Restart from the help overlay, then skip.
  await press('h');
  await page.click('[data-help-tutorial]');
  await page.waitForSelector('.tut-card');
  if ((await step()) !== 'welcome') problems.push(`restart opened ${await step()}`);
  await page.click('.tut-card [data-tut="skip"]');
  await sleep(300);
  if (await page.$('.tut-card')) problems.push('Skip did not close the tutorial');
  if ((await status()) !== 'skipped') problems.push(`status after skip: ${await status()}`);

  // 4. Menu: no longer "new".
  await page.click('[data-menu]');
  await page.click('[data-exit]');
  await page.waitForSelector('.menu-panel');
  const offer2 = await page.$eval('[data-action="tutorial"]', (e) => e.innerText.replace(/\s+/g, ' '));
  if (/New here/i.test(offer2)) problems.push('menu still says New here after the tutorial');

  // 5. Storage blocked: the tutorial still starts and moves on; a normal new game shows the help dot.
  await page.context().close();
  page = await newPage(true);
  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await page.click('[data-action="tutorial"]');
  await page.waitForSelector('.tut-card', { timeout: 60000 });
  await next();
  await sleep(300);
  if ((await step()) !== 'play') problems.push(`blocked storage: step ${await step()}`);
  await page.click('[data-pause]');
  await sleep(500);
  if ((await step()) !== 'speed') problems.push(`blocked storage: play did not advance (${await step()})`);
  await page.click('[data-menu]');
  await page.click('[data-exit]');
  await page.waitForSelector('.menu-panel');
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'brazil');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden) [data-start]');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await sleep(400);
  if (!(await page.$('.tb-help-new'))) problems.push('no help dot in a first normal game');
  if (await page.$('.tut-card')) problems.push('tutorial opened in a normal game');
  await page.click('[data-help]');
  const lbl = await page.$eval('[data-help-tutorial]', (e) => e.textContent);
  if (!/Indonesia/.test(lbl)) problems.push(`help tutorial button for Brazil: ${lbl}`);
  await page.click('[data-help-tutorial]'); // confirm() is accepted: new Indonesia game with the tutorial
  await page.waitForSelector('.tut-card', { timeout: 60000 });
  if ((await game(() => window.__daulat.game.player)) !== 'IDN') problems.push('tutorial from Brazil did not switch to Indonesia');
  await overlaps('restart from another country');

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
