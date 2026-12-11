// Rework 3c play-check as Indonesia: the Build card's payback rows (GDP payback, budget side, what saving
// would give, what else it improves), six months funding Desk cards, a "fund repairs?" card for worn
// transport in West Java (test setup: condition set to 45%), and under-maintained lines in the report.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework5.cjs http://localhost:4173 ../screenshots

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
  /** Panels that must not overlap each other, and nothing may stick out sideways inside them. */
  const layout = async (where) => {
    const res = await page.evaluate(() => {
      const vis = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null && !e.classList.contains('hidden'));
      const boxes = [];
      for (const [name, sel] of [
        ['side', '.side-panel'],
        ['info', '.info-panel'],
        ['legend', '.mode-legend'],
        ['modes', '.modes-btns'],
        ['topbar', '.topbar'],
        ['rail', '.rail'],
        ['zoom', '.map-controls'],
      ])
        for (const e of vis(sel)) boxes.push([name, e.getBoundingClientRect()]);
      const out = [];
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const [a, r] = boxes[i];
          const [b, s] = boxes[j];
          const w = Math.min(r.right, s.right) - Math.max(r.left, s.left);
          const h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
          if (w > 2 && h > 2 && !(a === 'modes' && b === 'legend') && !(a === 'legend' && b === 'modes')) out.push(`${a} overlaps ${b} (${Math.round(w)}x${Math.round(h)})`);
        }
      for (const [name, r] of boxes) if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${name} goes off screen`);
      for (const e of vis('.side-body, .info-panel')) if (e.scrollWidth > e.clientWidth + 1) out.push(`${e.className} scrolls sideways (${e.scrollWidth} > ${e.clientWidth})`);
      return out;
    });
    for (const r of res) problems.push(`${where}: ${r}`);
  };
  const shot = async (name) => {
    const t = await page.evaluate(() => document.getElementById('ui').innerText);
    const m = t.match(/.{0,30}\b(NaN|undefined|Infinity)\b.{0,30}/);
    if (m) badText.push(`${name}: ${m[0]}`);
    await layout(name);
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
  const card = (type) => page.evaluate((t) => document.querySelector(`.bp-card[data-bp="${t}"]`)?.innerText ?? '', type);
  // Scroll only the panel's own scroller (scrollIntoView would also shift the panel box itself).
  const scrollTo = (sel) =>
    page.evaluate((s) => {
      const el = document.querySelector(s);
      const box = el?.closest('.side-body, .info-panel');
      if (el && box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
    }, sel);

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
  await page.keyboard.press('Escape');
  // Test setup: West Java's transport is worn (45%), so a "fund repairs?" card can come.
  await page.evaluate(() => {
    const g = window.__daulat.game;
    const i = g.provinces.findIndex((p) => p.econ && p.econ.name === 'West Java (Bandung)' && p.owner === 'IDN');
    g.provinces[i].econ.cond.transport = 0.45;
  });

  // 1. Build a railway in West Java: the card shows GDP payback, the budget side, saving instead.
  await page.keyboard.press('p');
  await page.waitForSelector('.side-panel:not(.hidden) [data-bd-root]');
  await page.selectOption('[data-bd-prov]', { label: 'West Java (Bandung)' });
  await sleep(150);
  await page.click('[data-bd-type="railway"]');
  await page.waitForSelector('.bp-card[data-bp="railway"]');
  await scrollTo('.bp-card[data-bp="railway"] .bp-sub');
  await sleep(150);
  await shot('rework-05-build-railway.png');
  const rc = await card('railway');
  console.log('railway card:\n' + rc);
  for (const want of ['Payback', 'of extra national output', 'Budget', 'If you save', 'interest'])
    if (!rc.includes(want)) problems.push(`railway card has no "${want}"`);
  await page.click('.bp-card [data-build="railway"]');
  await page.selectOption('[data-bd-prov]', { label: 'Central Java (Semarang)' });
  await sleep(150);
  await page.click('[data-bd-type="hospital"]');
  await page.waitForSelector('.bp-card[data-bp="hospital"]');
  await scrollTo('.bp-card[data-bp="hospital"] .bp-sub');
  await sleep(150);
  await shot('rework-05-build-hospital.png');
  const hc = await card('hospital');
  console.log('hospital card:\n' + hc);
  if (!/Also improves/.test(hc) || !/Health/.test(hc)) problems.push('hospital card does not say it improves health');
  await page.click('.bp-card [data-build="hospital"]');
  await page.keyboard.press('p');

  // 2. Six months at a fast speed; fund the first non-default option of every Desk card on the 1st.
  await page.keyboard.press('Digit5');
  const chosen = [];
  let repairSeen = '';
  for (let m = 1; m <= 6; m++) {
    await page.keyboard.press('Space');
    await page.waitForSelector('.report-wrap:not(.hidden)', { timeout: 120000 });
    const rep = await page.evaluate(() => document.querySelector('.report-wrap').innerText);
    if (m === 2 || m === 6) await shot(`rework-05-report-m${m}.png`);
    const um = rep.split('\n').filter((l) => /Under-maintained|Recovering/.test(l));
    console.log(`month ${m}: ${await page.textContent('.tb-date')}`, um.join(' | '));
    await page.click('[data-close-report]');
    await page.keyboard.press('j');
    await sleep(150);
    const cards = await page.evaluate(() => (window.__daulat.game.desk?.cards ?? []).map((c) => ({ uid: c.uid, def: c.def, title: c.title, opt: c.options.filter((o) => !o.default)[0]?.id })));
    for (const c of cards) if (c.def.startsWith('desk_repair_') && !repairSeen) {
      repairSeen = c.title;
      await scrollTo(`[data-dk-card="${c.uid}"]`);
      await sleep(100);
      await shot('rework-05-desk-repair.png');
    }
    if (m === 1) await shot('rework-05-desk.png');
    for (const c of cards) {
      if (!c.opt) continue;
      const b = await page.$(`[data-dk-card="${c.uid}"][data-dk-opt="${c.opt}"]`);
      if (b) {
        await b.click();
        chosen.push(c.title);
        await sleep(60);
      }
    }
    await page.keyboard.press('j');
    await page.keyboard.press('Space');
    await sleep(100);
    await page.keyboard.press('Space');
  }
  console.log('funded:', chosen.length, chosen.slice(0, 12).join(' / '));
  console.log('repair card:', repairSeen || 'did not come in 6 months');
  if (chosen.length < 6) problems.push(`only ${chosen.length} Desk cards funded`);
  const st = await page.evaluate(() => {
    const g = window.__daulat.game;
    const c = g.countries.IDN;
    return { approval: c.pol.approval.toFixed(1), deficit: c.econ.deficitPct.toFixed(2), log: (g.desk?.log ?? []).slice(-6).map((l) => `${l.title}: ${l.choice}${l.auto ? ' (default)' : ''}`), projects: g.projects.filter((x) => x.country === 'IDN' && x.status !== 'cancelled').map((x) => `${x.type}@${g.provinces[x.province].econ.name} ${x.status} ${Math.round(x.progress * 100)}%`) };
  });
  console.log(JSON.stringify(st, null, 1));
  if (!st.projects.some((s) => s.startsWith('railway@West Java'))) problems.push('railway in West Java missing');
  await page.keyboard.press('p');
  await sleep(150);
  await scrollTo('[data-bd-list]');
  await shot('rework-05-build-after.png');

  console.log('console errors:', errors.length, errors.slice(0, 3));
  console.log('NaN/undefined on screen:', badText.length, badText);
  console.log('problems:', problems.length, problems);
  await browser.close();
  process.exit(errors.length || badText.length || problems.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
