// Stage 3 smoke run as Indonesia: 2 years at speed 5 with the politics screens. Every event popup is
// answered with its first option (one is first closed to check the badge), one law is changed, an
// election is forced (test hook: Indonesia's vote moved to Feb 2026), then save + Continue.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-stage3.cjs http://localhost:4173 ../screenshots [1366x768] [shots]

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const url = process.argv[2] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[3] || '../screenshots');
fs.mkdirSync(outDir, { recursive: true });
const [vw, vh] = (process.argv[4] || '1366x768').split('x').map(Number);
const takeShots = process.argv[5] !== 'noshots';
const problems = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: vw, height: vh } });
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
    if (takeShots) await page.screenshot({ path: path.join(outDir, name) });
    console.log('shot', name);
  };
  const noOverlap = async (a, b, where) => {
    const r = await page.evaluate(
      ([a, b]) => {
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
      },
      [a, b],
    );
    if (r) problems.push(`${where}: ${a} overlaps ${b} (${Math.round(r)} px²)`);
  };
  const overlaps = async (where) => {
    for (const [a, b] of [
      ['.modes', '.side-panel'],
      ['.modes', '.info-panel'],
      ['.side-panel', '.info-panel'],
      ['.badges', '.side-panel'],
      ['.badges', '.info-panel'],
      ['.rail', '.side-panel'],
    ])
      await noOverlap(a, b, where);
  };
  const game = (fn, arg) => page.evaluate(fn, arg);

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'indo');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden) [data-historical]');
  if (await page.isChecked('[data-historical]')) problems.push('Historical events toggle is on by default');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await sleep(600);
  if (await game(() => window.__daulat.game.politics.settings.historicalEvents)) problems.push('historicalEvents setting on');

  // Monthly report: badge only (so the run is not stopped every month).
  await page.click('[data-menu]');
  await page.click('.game-menu [data-autopause]');
  await page.click('[data-resume]');
  await page.evaluate(() => document.activeElement.blur());

  // Test hook: Indonesia's election moved to Feb 2026 so the result popup shows during the run.
  await game(() => (window.__daulat.game.countries.IDN.pol.election.next = 13));

  // Change one law: Minimum wage, first other level.
  await page.keyboard.press('l');
  await page.click('details[data-law="minimum_wage"] > summary');
  // Rework 6c: options parliament cannot pass are disabled; click the first one that is not.
  await page.click('details[data-law="minimum_wage"] [data-set-law]:not([disabled])');
  // Rework 6b: this checks the law mechanics, so the parliament vote is taken as won (deal: true); parliament
  // votes are checked in smoke-rework12.cjs and tests/politics-parties.test.ts.
  const lawOrder = await game(() => {
    const o = window.__daulat.game.orders.find((x) => x.kind === 'set_law');
    if (o) o.deal = true;
    return o;
  });
  if (!lawOrder) problems.push('law change did not queue an order');
  await overlaps('laws open');
  await page.keyboard.press('l');

  // Open a province panel next to the side panels during the run.
  await page.waitForFunction(() => !window.__daulat.map.isAnimating());
  await page.evaluate(() => window.__daulat.map.lookAt(110.5, -4.5, 7.5));
  await page.waitForFunction(() => !window.__daulat.map.isAnimating());
  const java = await page.evaluate(() => {
    const RAD = Math.PI / 180;
    const y = -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * -6.9 * RAD))) / RAD;
    return window.__daulat.map.toScreen(107.6, y);
  });
  await page.mouse.click(java[0], java[1]);
  await page.waitForSelector('.info-panel:not(.hidden)');

  await page.keyboard.press('Digit5');
  await page.keyboard.press('Space');
  const endDay = 730;
  let events = 0;
  let elections = 0;
  let badgeChecked = false;
  let lawShot = false;
  let t0 = Date.now();
  for (;;) {
    const st = await game(() => {
      const a = window.__daulat;
      const m = document.querySelector('.modal-wrap');
      return {
        day: a.game.day,
        paused: a.clock.paused,
        modal: m.classList.contains('hidden') ? null : m.querySelector('[data-option]') ? 'event' : 'election',
      };
    });
    if (st.modal === 'event') {
      events++;
      await sleep(150);
      const date0 = await page.textContent('.tb-date');
      if (events === 1) {
        await overlaps('event popup');
        await shot('16-event-popup.png');
        // Close without choosing: the badge appears and the game stays paused; reopen from the badge.
        await page.keyboard.press('Escape');
        await page.waitForSelector('.event-badge:not(.hidden)');
        await sleep(400);
        if ((await page.textContent('.tb-date')) !== date0 && !(await game(() => window.__daulat.clock.paused))) {
          // the game was resumed by closing; that is fine, but the badge must be there
        }
        await page.click('[data-open-event]');
        await page.waitForSelector('.modal-wrap:not(.hidden) [data-option]');
        badgeChecked = true;
      }
      if (!(await game(() => window.__daulat.clock.paused))) problems.push('game not paused while an event is open');
      await page.click('.modal-wrap [data-option]');
      await sleep(100);
      if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
    } else if (st.modal === 'election') {
      elections++;
      await sleep(150);
      await checkText('election');
      if (elections === 1) await shot('19-election.png');
      await page.click('[data-close-election]');
      await sleep(100);
      if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
    } else if (st.paused) {
      await page.keyboard.press('Space');
    }
    if (!lawShot && st.day > 150) {
      lawShot = true;
      await page.keyboard.press('l');
      await page.evaluate(() => document.querySelector('details[data-law="minimum_wage"]').setAttribute('open', ''));
      await sleep(200);
      await overlaps('laws during run');
      await shot('17-laws.png');
      await page.keyboard.press('l');
    }
    if (st.day >= endDay) break;
    if (Date.now() - t0 > 600000) {
      problems.push(`run timed out at day ${st.day}`);
      break;
    }
    await sleep(250);
  }
  if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
  console.log(`events answered: ${events}, election popups: ${elections}, badge checked: ${badgeChecked}`);
  if (elections === 0) problems.push('no election result popup');
  const law = await game(() => window.__daulat.game.countries.IDN.pol.laws.minimum_wage);
  if (lawOrder && law.level !== lawOrder.level) problems.push('law change was not applied');

  await page.keyboard.press('g');
  await sleep(200);
  await overlaps('politics open');
  await shot('18-politics.png');
  const ticker = await page.evaluate(() => {
    const t = document.querySelector('[data-ticker]');
    return t.classList.contains('hidden') ? null : t.textContent;
  });
  console.log('ticker:', ticker);
  if (!ticker) problems.push('no world news ticker');

  // Save, menu, Continue.
  const before = await game(() => {
    const g = window.__daulat.game;
    return JSON.stringify({ d: g.day, l: g.countries.IDN.pol.laws, n: g.politics.news.length, p: g.politics.pending.length, leader: g.countries.IDN.pol.leader });
  });
  await page.click('[data-save]');
  await page.waitForFunction(() => /Game saved|Could not save/.test(document.querySelector('.toast')?.textContent ?? ''));
  await page.click('[data-menu]');
  await page.click('[data-exit]');
  await page.waitForSelector('[data-action="continue"]:not([disabled])', { timeout: 10000 });
  await page.click('[data-action="continue"]');
  await page.waitForSelector('.topbar');
  await sleep(500);
  const after = await game(() => {
    const g = window.__daulat.game;
    return JSON.stringify({ d: g.day, l: g.countries.IDN.pol.laws, n: g.politics.news.length, p: g.politics.pending.length, leader: g.countries.IDN.pol.leader });
  });
  if (before !== after) problems.push('politics state differs after Continue');
  await page.keyboard.press('g');
  await sleep(200);
  await checkText('after load');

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
