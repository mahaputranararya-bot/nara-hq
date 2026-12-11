// Rework 3b play-check as Indonesia: the province panel (five infrastructure bars, slots), the Build panel
// (categories, full preview card, a railway in West Java and a hospital elsewhere), a blocked building,
// three months of play, the Budget panel maintenance table and the Infrastructure map mode by kind.
// Checks no panel overlaps another at 1366x768 and 1024x640.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework4.cjs http://localhost:4173 ../screenshots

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

  // 1. Province panel: West Java, five bars and slots.
  await page.evaluate(() => window.__daulat.map.lookAt(110.5, -4.5, 7.5));
  await settle();
  const java = await toScreen(107.6, -6.9);
  await page.mouse.click(java[0], java[1]);
  await page.waitForSelector('.info-panel:not(.hidden) [data-prov-projects]');
  const bars = await page.evaluate(() => document.querySelectorAll('.info-panel .ib-row').length);
  if (bars !== 5) problems.push(`province panel shows ${bars} infrastructure bars, not 5`);
  await scrollTo('.info-panel .ib');
  await shot('rework-04-province.png');

  // 2. Build here -> Build panel on West Java; railway preview card.
  await page.click('[data-build-here]');
  await page.waitForSelector('.side-panel:not(.hidden) [data-bd-root]');
  const prov = await page.evaluate(() => document.querySelector('[data-bd-prov]')?.selectedOptions[0]?.textContent);
  console.log('build panel province:', prov);
  if (!String(prov).startsWith('West Java')) problems.push(`Build panel opened on ${prov}, not West Java`);
  await page.click('[data-bd-type="railway"]');
  await page.waitForSelector('.bp-card[data-bp="railway"]');
  await scrollTo('[data-bd-type="railway"]');
  await sleep(150);
  await shot('rework-04-build-railway.png');
  const rc = await card('railway');
  console.log('railway card:\n' + rc);
  for (const want of ['Cost', 'Build time', 'Paid from', 'Upkeep', 'Province GDP', 'Transport', 'Army supply', 'Payback', 'Needs'])
    if (!rc.toLowerCase().includes(want.toLowerCase())) problems.push(`railway card has no "${want}"`);
  await page.click('.bp-card [data-build="railway"]');
  await sleep(100);
  if (!(await page.evaluate(() => window.__daulat.game.orders.some((o) => o.kind === 'start_project' && o.type === 'railway')))) problems.push('railway order not queued');

  // 3. Hospital in another province (picked from the list).
  await page.selectOption('[data-bd-prov]', { label: 'Central Java (Semarang)' });
  await sleep(150);
  await page.click('[data-bd-type="hospital"]');
  await page.waitForSelector('.bp-card[data-bp="hospital"]');
  await scrollTo('[data-bd-type="hospital"]');
  await sleep(150);
  await shot('rework-04-build-hospital.png');
  const hc = await card('hospital');
  console.log('hospital card:\n' + hc);
  if (!/Health/i.test(hc)) problems.push('hospital card shows no health effect');
  await page.click('.bp-card [data-build="hospital"]');

  // 4. A building that cannot be built: the card says why.
  await page.evaluate(() => document.querySelector('[data-bd-catsum="industry"]')?.click());
  await page.click('[data-bd-type="chip_fab"]');
  await page.waitForSelector('.bp-card[data-bp="chip_fab"]');
  await scrollTo('[data-bd-type="chip_fab"]');
  await sleep(150);
  await shot('rework-04-build-blocked.png');
  const bc = await card('chip_fab');
  if (!/Cannot build/.test(bc) || !/✗/.test(bc)) problems.push('blocked chip factory card does not say why');

  // 5. Three months at a fast speed.
  await page.keyboard.press('p');
  await page.keyboard.press('Digit5');
  for (let m = 1; m <= 3; m++) {
    await page.keyboard.press('Space');
    await page.waitForSelector('.report-wrap:not(.hidden)', { timeout: 120000 });
    console.log(`month ${m}: report on ${await page.textContent('.tb-date')}`);
    await page.click('[data-close-report]');
  }
  const st = await page.evaluate(() => {
    const g = window.__daulat.game;
    return g.projects.filter((x) => x.country === 'IDN' && x.status === 'building').map((x) => `${x.type}@${g.provinces[x.province].econ.name} ${Math.round(x.progress * 100)}%`);
  });
  console.log('building:', st.join(', '));
  if (!st.some((s) => s.startsWith('railway@West Java'))) problems.push('railway in West Java is not under construction');
  if (!st.some((s) => s.startsWith('hospital@Central Java'))) problems.push('hospital in Central Java is not under construction');
  await page.keyboard.press('p');
  await sleep(150);
  await scrollTo('[data-bd-list]');
  await shot('rework-04-build-after.png');

  // 6. Budget: maintenance per kind.
  await page.keyboard.press('b');
  await sleep(150);
  const mt = await page.evaluate(() => document.querySelectorAll('.mt-tab tbody tr').length);
  if (mt !== 5) problems.push(`maintenance table has ${mt} rows, not 5`);
  await shot('rework-04-budget.png');
  await page.keyboard.press('b');

  // 7. Infrastructure map mode, by kind.
  await page.keyboard.press('Escape');
  await page.click('[data-mode="infra"]');
  await page.evaluate(() => window.__daulat.map.lookAt(112, -2, 3.2));
  await settle();
  await page.click('[data-infra-view="transport"]');
  await sleep(200);
  const hov = await toScreen(107.6, -6.9);
  await page.mouse.move(hov[0], hov[1]);
  await sleep(250);
  const tt = await page.textContent('.tooltip .tt-val').catch(() => '');
  console.log('tooltip:', tt);
  if (!/Transport/.test(tt ?? '')) problems.push('Transport map mode tooltip missing');
  await shot('rework-04-map-transport.png');
  await page.click('[data-infra-view="cond"]');
  await sleep(200);
  await shot('rework-04-map-condition.png');
  await page.click('[data-mode="political"]');

  // 8. Small laptop: 1024x640, province panel and Build panel open together.
  await page.setViewportSize({ width: 1024, height: 640 });
  await sleep(300);
  await page.evaluate(() => window.__daulat.map.lookAt(108.5, -5.5, 7.5));
  await settle();
  const j2 = await toScreen(107.6, -6.9);
  console.log('West Java at', j2.map(Math.round).join(', '));
  await page.mouse.click(j2[0], j2[1]);
  await page.waitForSelector('.info-panel:not(.hidden) [data-prov-projects]', { timeout: 8000 }).catch(async () => {
    await page.screenshot({ path: path.join(outDir, 'rework-04-debug.png') });
    throw new Error('no province panel at 1024x640');
  });
  await page.click('[data-build-here]');
  await page.waitForSelector('.side-panel:not(.hidden) [data-bd-root]');
  await page.click('[data-bd-type="toll_road"]');
  await page.waitForSelector('.bp-card[data-bp="toll_road"]');
  await scrollTo('[data-bd-type="toll_road"]');
  await sleep(150);
  await shot('rework-04-small-build.png');
  await page.keyboard.press('p');
  await page.keyboard.press('b');
  await sleep(150);
  await shot('rework-04-small-budget.png');

  console.log('console errors:', errors.length, errors.slice(0, 3));
  console.log('NaN/undefined on screen:', badText.length, badText);
  console.log('problems:', problems.length, problems);
  await browser.close();
  process.exit(errors.length || badText.length || problems.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
