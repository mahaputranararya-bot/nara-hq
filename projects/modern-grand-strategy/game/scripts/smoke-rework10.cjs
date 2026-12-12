// Rework 5d play-check: production chains, resource Desk cards and the Resources section of the report.
// Plays Indonesia: opens a nickel site on Sulawesi (the chain box: "can go to a smelter: x3 value"), builds a smelter
// in Southeast Sulawesi from there, checks the Build card (value added, input from home, supply), runs the game until
// the smelter opens (36 months) and checks it is fed and adds value (site panel and the monthly report's Resources
// section), and waits for a Resources card on the Desk. Console errors fail the check.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework10.cjs http://localhost:4173 ../screenshots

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
  const runTo = async (day, watch) => {
    if ((await game(() => window.__daulat.clock.speed)) !== 5) await page.keyboard.press('Digit5');
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused, modal: !document.querySelector('.modal-wrap').classList.contains('hidden') }));
      if (st.modal) await clearModal();
      else if (st.day >= day) break;
      else if (watch && (await watch())) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 600000) {
        problems.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(250);
    }
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(150);
    await clearModal();
  };

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await sleep(2500);
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', 'indonesia');
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();
  await page.keyboard.press('Escape');
  await clearModal();

  const canvasBox = async () => game(() => {
    const r = document.querySelector('.map-canvas').getBoundingClientRect();
    return { x: r.left, y: r.top };
  });
  const hits = async () => game(() => window.__daulat.map.siteHits.map((h) => ({ ...h, id: window.__daulat.game.resources.sites[h.i].id, level: window.__daulat.game.resources.sites[h.i].level, prov: window.__daulat.game.resources.sites[h.i] && h.i })));
  const look = async (lon, lat, z) => {
    await game(([a, b, c]) => window.__daulat.map.lookAt(a, b, c), [lon, lat, z]);
    await settle();
  };
  const ui = () => game(() => window.__daulat.gameUi);
  void ui;

  // 1. Nickel site on Sulawesi: the chain box.
  await page.click('[data-mode="resources"]');
  await look(122, -3.5, 7);
  const sites = await hits();
  const nickel = sites.find((h) => /^minerals-idn/.test(h.id) && h.level > 0) ?? sites.find((h) => /^minerals-idn/.test(h.id));
  if (!nickel) problems.push('no Indonesian nickel site icon on Sulawesi');
  else {
    const cb = await canvasBox();
    await page.mouse.click(cb.x + nickel.x, cb.y + nickel.y);
    await sleep(400);
    const panel = await game(() => document.querySelector('.info-panel').innerText);
    if (!/can go to a smelter: ×3 value/i.test(panel)) problems.push(`site panel has no chain box: ${panel.slice(0, 200)}`);
    if (!/sold raw/i.test(panel)) problems.push('chain box does not say the ore is sold raw');
    await page.evaluate(() => document.querySelector('.site-chain')?.scrollIntoView({ block: 'center' }));
    await shot('rework-10-site-chain.png');
  }
  // 2. Build a smelter in Southeast Sulawesi (from the chain box, then pick the province).
  const se = await game(() => window.__daulat.game.provinces.findIndex((p) => p.econ && p.econ.name === 'Southeast Sulawesi'));
  if (se < 0) problems.push('no Southeast Sulawesi');
  const chainBtn = await page.$('[data-site-chain]');
  if (!chainBtn) problems.push('no "Build a smelter here" button');
  else await chainBtn.click();
  await sleep(400);
  await game((i) => window.__daulat.gameUi.sidePanel.setProvince(i), se);
  await sleep(300);
  await page.click('summary[data-bd-catsum="industry"]').catch(() => problems.push('no Industry group'));
  await sleep(200);
  await page.click('[data-bd-type="smelter"]').catch(() => problems.push('no smelter row'));
  await sleep(300);
  const card = await game(() => document.querySelector('.side-panel').innerText);
  for (const re of [/value added/i, /×3/, /all from home output/i, /100% of the input found/i, /Unemployment/i])
    if (!re.test(card)) problems.push(`smelter card misses ${re}`);
  await page.evaluate(() => document.querySelector('[data-build="smelter"]')?.scrollIntoView({ block: 'end' }));
  await shot('rework-10-smelter-card.png');
  const b = await page.$('[data-build="smelter"]:not([disabled])');
  if (!b) problems.push('smelter Build button missing or disabled');
  else await b.click();
  await sleep(200);
  // Also order a survey office in Central Sulawesi (a find there is a Desk card source).
  const cs = await game(() => window.__daulat.game.provinces.findIndex((p) => p.econ && p.econ.name === 'Central Sulawesi'));
  await game((i) => window.__daulat.gameUi.sidePanel.setProvince(i), cs);
  await sleep(300);
  await page.click('summary[data-bd-catsum="resource"]').catch(() => {});
  await sleep(200);
  await page.click('[data-bd-type="survey_office"]').catch(() => problems.push('no survey office row'));
  await sleep(200);
  const sb = await page.$('[data-build="survey_office"]:not([disabled])');
  if (sb) await sb.click();
  else problems.push('survey office cannot be built in Central Sulawesi');
  await page.click('[data-close-side]').catch(() => {});
  const day0 = await game(() => window.__daulat.game.day);
  await runTo(day0 + 3);
  const started = await game(() => window.__daulat.game.projects.filter((p) => p.country === 'IDN' && p.type === 'smelter' && p.status === 'building').length);
  if (!started) problems.push('the smelter did not start');

  // 3. Run until the smelter opens; stop on the way when a Resources card is on the Desk.
  let deskShot = false;
  const resCard = () => game(() => (window.__daulat.game.desk?.cards ?? []).some((c) => c.source === 'resources'));
  const open = () => game(() => window.__daulat.game.provinces.some((p) => p.owner === 'IDN' && (p.econ?.buildings?.smelter ?? 0) > 0));
  const deskCheck = async () => {
    if (deskShot || !(await resCard())) return;
    await page.keyboard.press('KeyJ');
    await sleep(400);
    const t = await game(() => document.querySelector('.side-panel')?.innerText ?? '');
    if (!/resources/i.test(t)) problems.push('Resources card not shown in the Desk panel');
    if (!/\$|%/.test(t)) problems.push('Desk card options show no numbers');
    await page.evaluate(() => [...document.querySelectorAll('.dk-src')].find((e) => /resources/i.test(e.textContent))?.closest('.dk-card, div')?.scrollIntoView({ block: 'start' }));
    await shot('rework-10-desk.png');
    await page.keyboard.press('KeyJ');
    deskShot = true;
  };
  for (let k = 0; k < 12 && !(await open()); k++) {
    await runTo(day0 + 1130, async () => (!deskShot && (await resCard())) || (await open()));
    await deskCheck();
    if ((await game(() => window.__daulat.game.day)) >= day0 + 1130) break;
  }
  if (!(await open())) problems.push('the smelter did not open in 37 months');
  // Let a month pass so the plant is fed and the report has the Resources section.
  const d1 = await game(() => window.__daulat.game.day);
  await runTo(d1 + 32);
  const plant = await game(() => window.__daulat.game.resources.countries.IDN.chain?.plants.find((p) => p.building === 'smelter'));
  console.log('smelter', JSON.stringify(plant));
  if (!plant || plant.fed < 0.99 || plant.added <= 0) problems.push(`smelter not fed / no value added: ${JSON.stringify(plant)}`);
  // Site panel: "Your smelters: 1 level, 100% fed, value added".
  await page.click('[data-mode="resources"]').catch(() => {});
  await look(122, -3.5, 7);
  const n2 = (await hits()).find((h) => nickel && h.id === nickel.id) ?? (await hits()).find((h) => /^minerals-idn/.test(h.id));
  if (n2) {
    const cb = await canvasBox();
    await page.mouse.click(cb.x + n2.x, cb.y + n2.y);
    await sleep(400);
    const t = await game(() => document.querySelector('.info-panel').innerText);
    if (!/100% fed, value added/i.test(t)) problems.push(`site panel does not show the fed smelter: ${t.slice(0, 300)}`);
    await page.evaluate(() => document.querySelector('.site-chain')?.scrollIntoView({ block: 'center' }));
    await shot('rework-10-fed.png');
  }
  // 4. The monthly report: Resources section.
  await game(() => window.__daulat.gameUi.openReport());
  await sleep(400);
  const rep = await game(() => document.querySelector('.report-wrap').innerText);
  if (!/resources/i.test(rep)) problems.push('report has no Resources section');
  if (!/Smelter \(1 level\): 100% fed/.test(rep)) problems.push(`report does not show the smelter line: ${rep.slice(0, 400)}`);
  await page.evaluate(() => [...document.querySelectorAll('.report-wrap .sp-sec')].find((e) => e.textContent === 'Resources')?.scrollIntoView({ block: 'start' }));
  await shot('rework-10-report.png');

  await game(() => window.__daulat.gameUi.closeReport?.());
  await page.keyboard.press('Escape');
  // 5. Keep playing (up to 2 more years) until a Resources card reaches the Desk, if none came yet.
  const d2 = await game(() => window.__daulat.game.day);
  for (let k = 0; k < 20 && !deskShot; k++) {
    await runTo(d2 + 730, async () => resCard());
    await deskCheck();
    if ((await game(() => window.__daulat.game.day)) >= d2 + 730) break;
  }
  if (!deskShot) {
    const log = await game(() => (window.__daulat.game.desk?.log ?? []).map((l) => l.title).join(' | '));
    problems.push(`no Resources Desk card seen in 5 years (log: ${log.slice(0, 300)})`);
  }
  if (errors.length) problems.push(...errors.slice(0, 10).map((e) => `console: ${e}`));
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.slice(0, 30).join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
