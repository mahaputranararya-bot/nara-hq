// Stage 6 step 2 smoke run (navy and air). As Indonesia: open the Military panel's Navy tab, select a fleet by
// clicking its marker, switch to the "Sea & air" map mode, right-click the Arafura Sea to sail there, set an
// air wing's mission in the Air force tab. As the USA: declare war on Cuba (the warning dialog for a war without
// justification), send divisions from Florida across the Gulf of Mexico (US fleets rule it) and watch the landing,
// with US air wings fighting for the sky over Cuba. Screenshots 57-* (+ -1024x640 versions).
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-stage6-navy.cjs http://localhost:4173 ../screenshots [1366x768] [shots|noshots]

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
      ['.side-panel', '.modes', '.rail', '.rail-btn[data-panel="military"]']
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
      return [...side.querySelectorAll('.nv-row, .nv-zone, .nv-wing, .mil-tabs, .totals')].filter((e) => e.getBoundingClientRect().right > r0.right + 1).map((e) => e.className);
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

  const newGame = async (search) => {
    await page.goto(url);
    await page.waitForSelector('.menu-panel', { timeout: 60000 });
    await page.click('[data-action="new"]');
    await page.waitForSelector('.picker-panel');
    await page.fill('.search', search);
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
  };
  const zoneIdx = (id) => game((id) => window.__daulat.game.navair.zones.findIndex((z) => z.id === id), id);
  const lookAtZone = (z, zoom) => game(([z, zoom]) => {
    const a = window.__daulat;
    const zz = a.game.navair.zones[z];
    a.map.lookAt(zz.lon, zz.lat, zoom);
  }, [z, zoom]);
  // Screen rectangle of a fleet / air marker (MapView keeps them for clicks).
  const markerAt = (key) => game((key) => {
    const r = window.__daulat.map.navRects.find((x) => x.key === key);
    return r ? [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2] : null;
  }, key);

  // ------------------------------------------------------------ Indonesia
  await newGame('indones');
  const day0 = await game(() => window.__daulat.game.day);
  const start = await game(() => {
    const n = window.__daulat.game.navair;
    return n ? { fleets: n.fleets.filter((f) => f.country === 'IDN').length, wings: n.wings.filter((w) => w.country === 'IDN').length, zones: n.zones.length } : null;
  });
  console.log('Indonesia:', JSON.stringify(start));
  if (!start || start.fleets < 1 || start.wings < 1) problems.push('no Indonesian fleets or air wings in a new game');

  // 1. Military panel → Navy tab.
  await page.click('.rail-btn[data-panel="military"]');
  await page.waitForSelector('.side-panel[data-panel="military"]:not(.hidden)');
  await page.click('[data-mil-tab="navy"]');
  await page.waitForSelector('.nv-row[data-fleet]');
  const rows = await page.$$eval('.nv-row[data-fleet]', (els) => els.length);
  if (rows !== start.fleets) problems.push(`${rows} fleet rows for ${start.fleets} fleets`);
  const seas = await page.$$eval('.nv-zone', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ')));
  if (!seas.some((t) => /Java Sea/.test(t))) problems.push(`seas list: ${seas.join(' | ')}`);
  await overlaps('navy tab');
  await shot('57-navy-panel.png');

  // 2. Click the fleet marker in the Java Sea, Sea & air map mode.
  const java = await zoneIdx('java_sea');
  await lookAtZone(java, 4);
  await sleep(300);
  const m = await markerAt(`f:${java}:IDN`);
  if (!m) problems.push('no Indonesian fleet marker in the Java Sea');
  else await page.mouse.click(m[0], m[1]);
  await sleep(200);
  const sel = await game(() => window.__daulat.gameUi.selFleets.size);
  if (sel < 1) problems.push('clicking the fleet marker did not select it');
  await page.click('[data-mode="naval"]');
  await sleep(300);
  const legend = await page.$eval('[data-legend]', (e) => e.innerText);
  if (!/Sea & air/.test(legend)) problems.push(`naval legend: ${legend}`);
  await overlaps('naval map mode');
  await shot('58-naval-map-fleet-selected.png');

  // 3. Right-click the Arafura Sea: the fleet sails.
  const ara = await zoneIdx('arafura_sea');
  await lookAtZone(ara, 3);
  await sleep(300);
  // Rework 7a: right-click the screen point of the area's centre (real sea shapes: the click picks the area under it).
  const box = await game((z) => {
    const a = window.__daulat;
    const zz = a.game.navair.zones[z];
    const RAD = Math.PI / 180;
    const y = -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * zz.lat * RAD))) / RAD;
    const [sx, sy] = a.map.toScreen(zz.lon, y);
    const r = document.querySelector('canvas.map-canvas').getBoundingClientRect();
    return [r.left + sx, r.top + sy];
  }, ara);
  await page.mouse.click(box[0], box[1], { button: 'right' });
  await sleep(200);
  const toast = await page.$eval('.toast', (e) => e.textContent);
  if (!/sailing to Arafura Sea/.test(toast)) problems.push(`fleet order toast: ${toast}`);
  await runTo(day0 + 2);
  const sailing = await game((ara) => window.__daulat.game.navair.fleets.filter((f) => f.country === 'IDN' && (f.to === ara || f.zone === ara)).length, ara);
  if (sailing < 1) problems.push('no Indonesian fleet sailing to the Arafura Sea');
  await lookAtZone(java, 2.2);
  await sleep(300);
  await shot('59-fleet-sailing.png');

  // 4. Air force tab: naval patrol mission for the first wing.
  await page.click('[data-mil-tab="air"]');
  await page.waitForSelector('.nv-wing');
  const wid = await page.$eval('[data-mission]', (e) => Number(e.dataset.mission));
  await page.selectOption(`[data-mission="${wid}"]`, 'naval');
  await sleep(150);
  await runTo(day0 + 4);
  const wing = await game((id) => { const w = window.__daulat.game.navair.wings.find((x) => x.id === id); return w ? { mission: w.mission, zone: w.zone } : null; }, wid);
  console.log('air wing:', JSON.stringify(wing));
  if (!wing || wing.mission !== 'naval' || wing.zone < 0) problems.push(`air mission not set: ${JSON.stringify(wing)}`);
  await page.click('[data-mil-tab="air"]');
  await overlaps('air tab');
  await shot('60-air-panel.png');

  // ------------------------------------------------------------ USA: a landing on Cuba
  await newGame('united states');
  const u0 = await game(() => window.__daulat.game.day);
  await game(() => window.__daulat.gameUi.openDeclare('CUB'));
  await page.waitForSelector('.declare-dialog');
  await page.click('[data-confirm-declare]');
  await runTo(u0 + 2);
  const atWar = await game(() => window.__daulat.game.wars.some((w) => w.mil && !w.mil.ended && w.mil.sideA.includes('USA') && w.mil.sideB.includes('CUB')));
  if (!atWar) problems.push('USA not at war with Cuba');
  // US fleets in the Gulf of Mexico; Cuba's navy hides in port.
  const gulf = await zoneIdx('gulf_of_mexico');
  const sea = await game((g) => {
    const a = window.__daulat.game;
    const z = a.navair.zp[g] || {};
    return { usa: z.USA || 0, cub: z.CUB || 0 };
  }, gulf);
  console.log('Gulf of Mexico power:', JSON.stringify(sea));
  if (!(sea.usa > 0)) problems.push('no US naval power in the Gulf of Mexico');
  // Shortcut (test only): 6 US divisions stand in Florida, then the player selects them and right-clicks Havana.
  const ids = await game(() => {
    const a = window.__daulat;
    const g = a.game;
    const fl = g.provinces.findIndex((p) => p.owner === 'USA' && p.econ && p.econ.name === 'Florida (Miami)');
    const ds = g.military.divisions.filter((d) => d.country === 'USA' && d.path.length === 0).slice(0, 6);
    for (const d of ds) d.prov = fl;
    a.gameUi.syncMilitary(true);
    return ds.map((d) => d.id);
  });
  const havana = await game(() => window.__daulat.game.provinces.findIndex((p) => p.owner === 'CUB' && p.econ && p.econ.name === 'Havana'));
  await game(([ids, h]) => {
    const a = window.__daulat;
    a.gameUi.selectDivisions(ids);
    a.gameUi.moveSelectedTo(h);
  }, [ids, havana]);
  // US air wings: air superiority over Cuba (Air force tab).
  await page.keyboard.press('m');
  await page.waitForSelector('.side-panel[data-panel="military"]:not(.hidden)');
  await page.click('[data-mil-tab="air"]');
  const usWings = await page.$$eval('[data-mission]', (els) => els.map((e) => Number(e.dataset.mission)));
  for (const w of usWings.slice(0, 3)) {
    await page.selectOption(`[data-mission="${w}"]`, 'superiority');
    await sleep(80);
  }
  await page.keyboard.press('5');
  // The crossing is slow (a landing on an enemy coast); run until the divisions reach the beach and fight.
  let landing = null;
  let crossing = 0;
  for (let k = 0; k < 40 && !(landing && (landing.fighting || landing.taken)); k++) {
    await runTo((await game(() => window.__daulat.game.day)) + 4);
    landing = await game((h) => {
      const g = window.__daulat.game;
      const ds = g.military.divisions.filter((d) => d.country === 'USA');
      const crossing = ds.filter((d) => d.path[0] === h).length;
      const fighting = ds.some((d) => d.path[0] === h && d.fighting > 0) || ds.some((d) => d.prov === h && d.fighting > 0);
      const inside = ds.some((d) => d.prov === h);
      const taken = g.provinces[h].controller === 'USA';
      return crossing || fighting || inside || taken ? { crossing, fighting, inside, taken, day: g.day } : null;
    }, havana);
    if (landing) crossing = Math.max(crossing, landing.crossing);
  }
  console.log('landing:', JSON.stringify(landing));
  if (!crossing) problems.push('no US divisions crossing to Havana');
  if (!landing || !(landing.fighting || landing.taken)) problems.push(`no landing battle at Havana: ${JSON.stringify(landing)}`);
  const air = await game(() => window.__daulat.game.navair.wings.filter((w) => w.country === 'USA' && w.target === 'CUB').length);
  if (air < 1) problems.push('no US air wing over Cuba');
  const share = await game(() => {
    const a = window.__daulat.game;
    const s = a.navair.ap.CUB || {};
    return s.USA || 0;
  });
  if (!(share > 0)) problems.push('no US air power over Cuba');
  await page.click('[data-mode="naval"]');
  await game((h) => {
    const a = window.__daulat;
    const d = a.world.provinces[h];
    const [lon, lat] = a.map.toLonLatOfMap(d.lx, d.ly);
    a.map.lookAt(lon - 1.5, lat + 1, 5);
    a.gameUi.showProvince(h);
  }, havana);
  await sleep(400);
  const hv = await game((h) => ({ rgb: Array.from(window.__daulat.map.ownerTex.resource.slice(h * 4, h * 4 + 3)), mode: window.__daulat.gameUi.mode, war: window.__daulat.game.wars.some((w) => w.mil && !w.mil.ended && w.mil.sideB.includes('CUB')) }), havana);
  console.log('Havana in the Sea & air mode:', JSON.stringify(hv));
  await overlaps('USA invasion');
  await shot('61-usa-landing-cuba.png');
  await page.click('[data-mil-tab="navy"]');
  await shot('62-usa-navy-tab.png');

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
