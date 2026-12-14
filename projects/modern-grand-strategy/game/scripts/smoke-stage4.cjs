// Stage 4 smoke run (war screens). Part A as Ukraine (6 months): select a division on the map and
// move it (right-click), recruit one, the War panel shows the war with Russia, Military map mode,
// frame times with the unit chips. Part B as Indonesia: justify war on Timor-Leste, declare, occupy a
// province, propose peace (dialog shows the AI's likely answer), then Save + Continue keeps the war state.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-stage4.cjs http://localhost:4173 ../screenshots [1366x768] [shots|noshots]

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
  const overlaps = async (where) => {
    const pairs = [
      ['.modes', '.side-panel'],
      ['.modes', '.info-panel'],
      ['.side-panel', '.info-panel'],
      ['.badges', '.side-panel'],
      ['.badges', '.info-panel'],
      ['.rail', '.side-panel'],
      ['.rail', '.modes'],
      ['.rail', '.map-controls'],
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
  };
  const game = (fn, arg) => page.evaluate(fn, arg);
  const settle = () => page.waitForFunction(() => !window.__daulat.map.isAnimating());
  const provScreen = (p) => game((p) => { const d = window.__daulat.world.provinces[p]; return window.__daulat.map.toScreen(d.lx, d.ly); }, p);
  const runTo = async (day) => {
    // Rework item 2: new games start at speed 2 (4 s a day). Runs use at least speed 3 (1 day a second, the old speed 1).
    if ((await game(() => window.__daulat.clock.speed)) < 3) await page.keyboard.press('Digit3');
    const t0 = Date.now();
    if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused, modal: !document.querySelector('.modal-wrap').classList.contains('hidden') }));
      if (st.modal) {
        const opt = await page.$('.modal-wrap [data-option]');
        if (opt) await opt.click();
        else if (await page.$('[data-close-election]')) await page.click('[data-close-election]');
        await sleep(100);
      } else if (st.day >= day) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 400000) {
        problems.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(200);
    }
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(150);
    await clearModal();
  };
  // An event popup (it pauses the game) would cover the map: answer it first.
  const clearModal = async () => {
    for (let k = 0; k < 5; k++) {
      if (await game(() => document.querySelector('.modal-wrap').classList.contains('hidden'))) return;
      const opt = await page.$('.modal-wrap [data-option]');
      if (opt) await opt.click();
      else if (await page.$('[data-close-election]')) await page.click('[data-close-election]');
      await sleep(150);
    }
    if (await game(() => window.__daulat.clock.paused) === false) await page.keyboard.press('Space');
  };
  const frameTime = (pan) =>
    page.evaluate((pan) => new Promise((res) => {
      const t = [];
      let last = performance.now();
      let k = 0;
      const f = (now) => {
        t.push(now - last);
        last = now;
        window.__daulat.map.panBy(pan * (k++ % 20 < 10 ? 1 : -1), 0);
        if (t.length < 60) requestAnimationFrame(f);
        else res(t.slice(5).reduce((a, b) => a + b, 0) / (t.length - 5));
      };
      requestAnimationFrame(f);
    }), pan);
  const start = async (search) => {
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
    // Monthly report: badge only (the setting is remembered between games, so set it, not toggle it).
    await page.click('[data-menu]');
    if (await page.isChecked('.game-menu [data-autopause]')) await page.click('.game-menu [data-autopause]');
    await page.click('[data-resume]');
    await page.evaluate(() => document.activeElement.blur());
    await settle();
  };

  // ------------------------------------------------------------ A: Ukraine
  let movedId = null;
  if (!process.env.ONLY_B) {
  await start('ukrai');
  await game(() => window.__daulat.map.lookAt(31, 49, 6));
  await settle();
  await sleep(300);
  const chip = await game(() => window.__daulat.map.chipRects.find((r) => window.__daulat.game.military.divisions.some((d) => d.prov === r.prov && d.country === 'UKR' && d.fighting === 0)));
  if (!chip) problems.push('no Ukrainian unit chip on the map');
  else {
    await page.mouse.click((chip.x0 + chip.x1) / 2, (chip.y0 + chip.y1) / 2);
    await sleep(200);
    const sel = await game(() => window.__daulat.gameUi.selected.size);
    if (!sel) problems.push('clicking a chip did not select divisions');
    // Right-click a neighbouring Ukrainian province.
    const target = await game((p) => {
      const g = window.__daulat.game;
      const nb = g.military.map.nb[p].map(([q]) => q).filter((q) => g.provinces[q].controller === 'UKR');
      return nb.find((q) => !g.military.divisions.some((d) => d.prov === q)) ?? nb[0];
    }, chip.prov);
    const [tx, ty] = await provScreen(target);
    await page.mouse.click(tx, ty, { button: 'right' });
    await sleep(200);
    const ordered = await game(() => window.__daulat.game.orders.filter((o) => o.kind === 'move_division').map((o) => o.division));
    if (!ordered.length) problems.push('right-click did not queue a move order');
    movedId = { id: ordered[0], from: chip.prov, to: target };
    // Arrow keys still pan.
    const cam0 = await game(() => window.__daulat.map.camX);
    await page.keyboard.press('ArrowLeft');
    if ((await game(() => window.__daulat.map.camX)) === cam0) problems.push('arrow key did not pan');
    await page.keyboard.press('ArrowRight');
  }
  // Recruit (Military panel).
  await page.keyboard.press('m');
  await page.waitForSelector('.side-panel[data-panel="military"]');
  const div0 = await game(() => window.__daulat.game.military.divisions.filter((d) => d.country === 'UKR').length);
  // Highest division id now: a recruited division gets a higher one (divisions may also be lost in battle).
  const maxId0 = await game(() => Math.max(...window.__daulat.game.military.divisions.map((d) => d.id)));
  await page.click('[data-recruit]');
  const rec = await game(() => window.__daulat.game.orders.some((o) => o.kind === 'recruit'));
  if (!rec) problems.push('recruit did not queue an order');
  await overlaps('military panel');
  await checkText('military panel');
  await page.keyboard.press('m');
  // The moved division must set off soon after the order (checked early: after months of fighting it may
  // have come back to where it started, which made the old 6-month check fail now and then).
  let leftEarly = null;
  if (movedId) {
    await runTo(45);
    leftEarly = await game((m) => {
      const d = window.__daulat.game.military.divisions.find((x) => x.id === m.id);
      return d ? d.prov !== m.from || (d.path.length > 0 && d.prog > 0) : null;
    }, movedId);
    console.log('moved division left or walking by day 45:', leftEarly);
  }
  await runTo(182);
  const a = await game((maxId0) => {
    const g = window.__daulat.game;
    return {
      moved: g.military.divisions.filter((d) => d.country === 'UKR').length,
      recruiting: g.military.recruiting.filter((r) => r.country === 'UKR').length,
      built: g.military.divisions.filter((d) => d.country === 'UKR' && d.id > maxId0).length,
      wars: g.wars.filter((w) => w.mil && !w.mil.ended).map((w) => w.name),
    };
  }, maxId0);
  console.log('Ukraine after 6 months:', JSON.stringify(a), 'divisions at start', div0);
  if (a.recruiting === 0 && a.built === 0) problems.push('recruited division missing');
  if (movedId) {
    const where = await game((id) => window.__daulat.game.military.divisions.find((d) => d.id === id)?.prov ?? null, movedId.id);
    console.log('moved division', JSON.stringify(movedId), 'now in', where);
    if (leftEarly === false) problems.push('the moved division did not leave its province');
  }
  await page.keyboard.press('w');
  // Now and then something else has the keys at this moment (seen in run 22 and 23, also without the
  // run's changes): clear it and press again.
  if (!(await page.waitForSelector('.side-panel[data-panel="war"]', { timeout: 5000 }).catch(() => null))) {
    await clearModal();
    await page.evaluate(() => window.__daulat.gameUi?.closeReport?.());
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('w');
    await page.waitForSelector('.side-panel[data-panel="war"]');
  }
  const warTxt = await page.textContent('.side-panel');
  if (!/Russia/.test(warTxt)) problems.push('War panel does not show the war with Russia');
  await overlaps('war panel');
  await shot('22-war-panel.png');
  await page.keyboard.press('w');
  await page.click('[data-mode="military"]');
  await game(() => window.__daulat.map.lookAt(35, 48.5, 5));
  await settle();
  await sleep(400);
  const [kx, ky] = await provScreen(await game(() => window.__daulat.game.provinces.findIndex((p) => p.econ?.name === 'Donetsk')));
  await page.mouse.click(kx + 25, ky + 25);
  await sleep(300);
  await overlaps('military map');
  await shot('21-military-map.png');
  const ftZoom = await frameTime(6);
  await game(() => window.__daulat.map.fitWorld());
  const ftWorld = await frameTime(4);
  const chips = await game(() => window.__daulat.map.chipRects.length);
  await game(() => window.__daulat.map.setUnits([], [], []));
  const ftNone = await frameTime(4);
  console.log(`frame ms: zoomed ${ftZoom.toFixed(1)}, world ${ftWorld.toFixed(1)} (${chips} chips drawn), world without chips ${ftNone.toFixed(1)}`);
  if (ftWorld > ftNone * 1.5 + 5) problems.push(`unit chips slow the map: ${ftWorld.toFixed(1)} vs ${ftNone.toFixed(1)} ms`);

  }
  // ------------------------------------------------------------ B: Indonesia vs Timor-Leste
  await start('indones');
  await page.keyboard.press('w');
  await page.waitForSelector('.side-panel[data-panel="war"]');
  await page.selectOption('[data-jtarget]', 'TLS');
  await page.selectOption('[data-reason]', 'claim');
  await page.click('[data-justify]');
  await page.keyboard.press('w');
  await runTo(93);
  await page.keyboard.press('w');
  await page.waitForSelector('.side-panel[data-panel="war"]');
  await page.selectOption('[data-dtarget]', 'TLS');
  await sleep(100);
  const cost = await page.textContent('.declare-cost');
  console.log('declare cost:', cost.replace(/\s+/g, ' ').trim());
  if (!/Justified war/.test(cost)) problems.push('justification not ready after 90 days');
  await page.click('[data-declare]');
  await page.keyboard.press('w');
  await runTo(95);
  const war = await game(() => window.__daulat.game.wars.find((w) => w.mil && !w.mil.ended && w.mil.sideB.includes('TLS'))?.id);
  if (!war) problems.push('war on Timor-Leste not declared');
  // Select the 6 nearest Indonesian divisions that can reach Timor-Leste, then right-click its province.
  const tls = await game(() => window.__daulat.game.countries.TLS.econ.provinces[0]);
  const ids = await game((tls) => {
    const a = window.__daulat;
    const g = a.game;
    const { findPath } = a.sim ?? {};
    const lx = a.world.provinces[tls].lx;
    const ly = a.world.provinces[tls].ly;
    return g.military.divisions
      .filter((d) => d.country === 'IDN')
      .sort((p, q) => Math.hypot(a.world.provinces[p.prov].lx - lx, a.world.provinces[p.prov].ly - ly) - Math.hypot(a.world.provinces[q.prov].lx - lx, a.world.provinces[q.prov].ly - ly))
      .slice(0, 6)
      .map((d) => d.id);
  }, tls);
  await game((ids) => window.__daulat.gameUi.selectDivisions(ids), ids);
  await game((p) => { const d = window.__daulat.world.provinces[p]; window.__daulat.map.lookAt(...window.__daulat.map.toLonLatOfMap(d.lx, d.ly), 8); }, tls);
  await settle();
  await sleep(200);
  const [sx, sy] = await provScreen(tls);
  await clearModal();
  await page.mouse.click(sx, sy, { button: 'right' });
  await sleep(200);
  const moves = await game((tls) => window.__daulat.game.orders.filter((o) => o.kind === 'move_division').length + window.__daulat.game.military.divisions.filter((d) => d.country === 'IDN' && d.path.includes(tls)).length, tls);
  if (!moves) problems.push(`no move order towards Timor-Leste (${await page.textContent('.toast')}; picked ${await game(([x, y]) => window.__daulat.map.picker.pick(...window.__daulat.map.toMap(x, y)), [sx, sy])} want ${tls}; selected ${await game(() => window.__daulat.gameUi.selected.size)})`);
  await runTo(160);
  const occ = await game(() => window.__daulat.game.countries.TLS.econ.provinces.filter((p) => window.__daulat.game.provinces[p].controller === 'IDN').length);
  console.log('Timor-Leste provinces held by Indonesia:', occ);
  if (!occ) problems.push('no Timor-Leste province occupied');
  await page.keyboard.press('w');
  await page.waitForSelector('[data-peace]');
  await page.click('[data-peace]');
  await page.waitForSelector('.peace-dialog');
  const likely = await page.$$eval('.peace-dialog .ev-opt', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ')));
  console.log('peace options:', likely.join(' | '));
  await overlaps('peace dialog');
  await shot('23-peace.png');
  const takeLikely = /Likely accepted/.test(likely[1]);
  await page.click('.peace-dialog [data-deal="take_occupied"]');
  await runTo(162);
  const ended = await game((id) => window.__daulat.game.wars.find((w) => w.id === id)?.mil?.ended ?? null, war);
  console.log('peace result:', JSON.stringify(ended));
  if (!!ended !== takeLikely) problems.push(`peace answer (${!!ended}) does not match the shown likely answer (${takeLikely})`);
  await checkText('after peace');

  // Save + Continue keeps the military state.
  const snap = () => game(() => { const m = window.__daulat.game.military; return JSON.stringify({ d: m.divisions, o: m.occupation, j: m.justifications, r: m.recruiting, w: window.__daulat.game.wars.map((w) => w.mil), c: window.__daulat.game.provinces.map((p) => p.controller + p.owner).join() }); });
  const before = await snap();
  await page.click('[data-save]');
  await page.waitForFunction(() => /Game saved|Could not save/.test(document.querySelector('.toast')?.textContent ?? ''));
  await page.click('[data-menu]');
  await page.click('[data-exit]');
  await page.waitForSelector('[data-action="continue"]:not([disabled])', { timeout: 10000 });
  await page.click('[data-action="continue"]');
  await page.waitForSelector('.topbar');
  await sleep(500);
  if ((await snap()) !== before) problems.push('military state differs after Continue');
  await page.keyboard.press('m');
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
