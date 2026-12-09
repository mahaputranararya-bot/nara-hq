// Stage 6 step 1 smoke run (research), playing as Indonesia: open the Research panel (rail button), check
// the "why RP" tooltip, pick a tech (Research) and queue one with missing prerequisites, look at a
// branch and a tech tooltip, then run a year at speed 5 and check that research finished and the panel
// shows progress. Screenshots 53-* (+ -1024x640 versions).
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-stage6.cjs http://localhost:4173 ../screenshots [1366x768] [shots|noshots]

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
      ['.side-panel', '.modes', '.rail', '.rail-btn[data-panel="research"]']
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
      return [...side.querySelectorAll('.rs-tech, .rs-current, .rs-q, .rs-tabs')].filter((e) => e.getBoundingClientRect().right > r0.right + 1).map((e) => e.className);
    });
    wide.forEach((c) => problems.push(`${where}: ${c} wider than the panel`));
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
  const researchOpen = () => page.$('.side-panel[data-panel="research"]:not(.hidden)');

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
  const start = await game(() => {
    const r = window.__daulat.game.research;
    return r ? { n: Object.keys(r.countries.IDN.done).length, rp: r.countries.IDN.rp } : null;
  });
  console.log('start:', JSON.stringify(start));
  if (!start) problems.push('research is not on in a new game');

  // 1. The rail button opens the Research panel.
  await page.click('.rail-btn[data-panel="research"]');
  await page.waitForSelector('.side-panel[data-panel="research"]:not(.hidden)');
  const rpText = await page.$eval('.rs-rp .tot-v', (e) => e.textContent);
  if (!(Number(rpText) > 5)) problems.push(`research points shown: ${rpText}`);
  const tabs = await page.$$eval('.rs-tabs [data-branch]', (els) => els.length);
  if (tabs !== 6) problems.push(`${tabs} branch tabs`);
  await page.focus('.rs-rp .why');
  const why = await page.$eval('.rs-rp .why-tip', (e) => e.innerText.replace(/\s+/g, ' '));
  if (!/Research grants/.test(why) || !/efficiency/.test(why) || !/RP a month/.test(why)) problems.push(`RP why: ${why.slice(0, 160)}`);
  await overlaps('research panel');
  await shot('53-research-panel.png');
  await page.evaluate(() => document.activeElement.blur());

  // 2. Pick a tech: Energy → Cheap solar power → Research.
  await page.click('.rs-tabs [data-branch="energy"]');
  await page.click('[data-tech-row="n_solar"] [data-act="start"]');
  // Queue a tech whose prerequisites are missing (Digital → Applied AI is there; Society → AI tutors needs more).
  await page.click('.rs-tabs [data-branch="society"]');
  await page.click('[data-tech-row="s_vaccines"] [data-act="queue"]');
  await runTo(day0 + 2);
  const after = await game(() => {
    const cr = window.__daulat.game.research.countries.IDN;
    return { current: cr.current, queue: cr.queue };
  });
  console.log('after picking:', JSON.stringify(after));
  if (after.current !== 'n_solar') problems.push(`current research is ${after.current}, not n_solar`);
  if (!after.queue.includes('s_vaccines')) problems.push(`queue: ${after.queue.join(',')}`);
  const cur = await page.$eval('.rs-current .rs-cur-name', (e) => e.textContent);
  if (!/Cheap solar power/.test(cur)) problems.push(`current card shows ${cur}`);
  // A tech tooltip (effects, cost, prerequisites).
  await page.focus('[data-tech-row="s_ai_diagnosis"] .why');
  const tip = await page.$eval('[data-tech-row="s_ai_diagnosis"] .why-tip', (e) => e.innerText.replace(/\s+/g, ' '));
  if (!/Effects when researched/.test(tip) || !/Health/.test(tip) || !/Needs:/.test(tip)) problems.push(`tech tooltip: ${tip.slice(0, 160)}`);
  await page.$eval('[data-tech-row="s_ai_diagnosis"]', (e) => e.scrollIntoView({ block: 'center' }));
  await overlaps('tech tooltip');
  await shot('54-research-picked-tooltip.png');
  await page.evaluate(() => document.activeElement.blur());

  // 3. A year at speed 5 with the panel closed, then open it again.
  await page.keyboard.press('n');
  if (await researchOpen()) problems.push('N did not close the Research panel');
  await page.keyboard.press('5');
  const tYear = Date.now();
  await runTo(day0 + 366);
  console.log(`a year at speed 5 took ${((Date.now() - tYear) / 1000).toFixed(0)} s`);
  const y = await game(() => {
    const g = window.__daulat.game;
    const cr = g.research.countries.IDN;
    return {
      day: g.day,
      gained: Object.entries(cr.done).filter(([, d]) => d >= 0).map(([t]) => t),
      current: cr.current,
      queue: cr.queue,
      rp: cr.rp,
      techGrowth: g.countries.IDN.econ.tech ? g.countries.IDN.econ.tech.growth : null,
      energy: g.countries.IDN.econ.indicators.energy_security.terms.find((t) => t.key === 'tech')?.value ?? 0,
      world: g.research.stats.finished,
    };
  });
  console.log('after a year:', JSON.stringify(y));
  if (!y.gained.includes('n_solar')) problems.push('Cheap solar power not finished after a year');
  if (!(y.energy > 0)) problems.push('no technology term in energy security');
  if (y.world < 50) problems.push(`only ${y.world} techs finished worldwide in a year`);
  await page.keyboard.press('n');
  await page.waitForSelector('.side-panel[data-panel="research"]:not(.hidden)');
  await page.click('.rs-tabs [data-branch="energy"]');
  await overlaps('after a year');
  await shot('55-research-after-year.png');
  // Economy panel: the growth "why" lists new technologies when there is a growth effect.
  await page.click('.rs-tabs [data-branch="navy_air"]');
  await shot('56-research-navy-air.png');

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
