// Stage 5 smoke run (diplomacy screens), playing as Indonesia: open the Diplomacy panel, click
// Australia on the map and improve relations, propose a trade deal (the answer shows with its "why"),
// sanction North Korea, start a justification on Papua New Guinea, open the warning for a war without
// justification (and cancel it), switch to the Diplomacy map mode, then run a year at speed 5.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-stage5.cjs http://localhost:4173 ../screenshots [1366x768] [shots|noshots]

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
  // Every shot at 1366x768; the layout shots (small: true) also at other sizes, with the size in the name.
  const shot = async (name, small = false) => {
    await checkText(name);
    const file = mainSize ? name : small ? name.replace('.png', `-${vw}x${vh}.png`) : null;
    if (takeShots && file) await page.screenshot({ path: path.join(outDir, file) });
    console.log('shot', file ?? `(${name} skipped at this size)`);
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
      ['.rail', '.info-panel'],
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
    // Panels must stay inside the window.
    const out = await page.evaluate(() =>
      ['.side-panel', '.info-panel', '.modes', '.rail']
        .map((s) => {
          const el = document.querySelector(s);
          if (!el || el.closest('.hidden')) return null;
          const r = el.getBoundingClientRect();
          return r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1 || r.left < -1 || r.top < -1 ? s : null;
        })
        .filter(Boolean),
    );
    out.forEach((s) => problems.push(`${where}: ${s} goes off screen`));
  };
  const game = (fn, arg) => page.evaluate(fn, arg);
  const settle = () => page.waitForFunction(() => !window.__daulat.map.isAnimating());
  const provScreen = (p) => game((p) => { const d = window.__daulat.world.provinces[p]; return window.__daulat.map.toScreen(d.lx, d.ly); }, p);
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
  const panel = async (open) => {
    const on = await page.$('.side-panel[data-panel="diplomacy"]:not(.hidden)');
    if (!!on !== open) await page.keyboard.press('r');
    if (open) await page.waitForSelector('.side-panel[data-panel="diplomacy"]:not(.hidden)');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
  };
  /** Opens a country's card from the Diplomacy panel (search + click its row). */
  const openFromList = async (search, id) => {
    await panel(true);
    await page.fill('[data-search]', search);
    await page.click(`.dp-row[data-open-country="${id}"]`);
    await page.waitForSelector(`[data-diplo-card="${id}"] [data-dact]`);
    await page.fill('[data-search]', '');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
  };
  const act = async (id, action) => {
    const sel = `[data-diplo-card="${id}"] [data-dact="${action}"]`;
    const b = await page.$(sel);
    if (!b) return problems.push(`${id}: no "${action}" button`);
    if (await b.isDisabled()) return problems.push(`${id}: "${action}" disabled (${await b.getAttribute('title')})`);
    await b.scrollIntoViewIfNeeded();
    await b.click();
    await sleep(100);
  };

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
  const rel0 = await game(() => {
    const g = window.__daulat.game;
    const k = 'AUS|IDN';
    return { mod: g.military.relMod[k] ?? 0 };
  });

  // 1. The Diplomacy panel.
  await panel(true);
  const rows = await page.$$eval('.dp-row', (els) => els.length);
  if (rows < 150) problems.push(`relations list has only ${rows} rows`);
  await page.click('[data-sort="low"]');
  const first = await page.$eval('.dp-row .rel-chip', (e) => e.textContent);
  if (!/^−/.test(first)) problems.push(`"Worst" sort starts with ${first}`);
  await page.click('[data-sort="high"]');
  await overlaps('diplomacy panel');
  await shot('25-diplomacy-panel.png', true);
  await panel(false);

  // 2. Click Australia on the map: the card opens; improve relations.
  const aus = await game(() => {
    const g = window.__daulat.game;
    return [...g.countries.AUS.econ.provinces].sort((a, b) => g.provinces[b].econ.gdp - g.provinces[a].econ.gdp)[0];
  });
  await game((p) => { const a = window.__daulat; const d = a.world.provinces[p]; a.map.lookAt(...a.map.toLonLatOfMap(d.lx, d.ly), 5); }, aus);
  await settle();
  await sleep(200);
  const [ax, ay] = await provScreen(aus);
  await page.mouse.click(ax, ay);
  await page.waitForSelector('[data-diplo-card="AUS"] [data-dact]', { timeout: 5000 }).catch(() => problems.push('clicking Australia did not open its diplomacy card'));
  await act('AUS', 'improve');
  await page.focus('[data-diplo-card="AUS"] .dc-rel .why');
  await page.$eval('[data-diplo-card="AUS"]', (e) => e.scrollIntoView({ block: 'start' }));
  await overlaps('Australia card');
  await shot('26-country-card.png', true);
  await page.evaluate(() => document.activeElement.blur());

  // 3. Trade deal with Singapore, 4. sanctions on North Korea, 5. justification on Papua New Guinea.
  await openFromList('Singap', 'SGP');
  const likely = await page.$eval('[data-diplo-card="SGP"] [data-act-row="propose_trade_deal"]', (e) => e.innerText.replace(/\s+/g, ' '));
  console.log('trade deal preview:', likely);
  await act('SGP', 'propose_trade_deal');
  await openFromList('North Korea', 'PRK');
  await act('PRK', 'sanction');
  await openFromList('Papua', 'PNG');
  await page.selectOption('[data-diplo-card="PNG"] [data-dreason]', 'threat');
  await act('PNG', 'justify');
  // War without justification: the warning first; cancel it.
  await act('PNG', 'declare');
  await page.waitForSelector('.declare-dialog', { timeout: 3000 }).catch(() => problems.push('no warning before a war without justification'));
  const warn = await page.$eval('.declare-dialog', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
  if (!/Approval −20/.test(warn) || !/Stability −10/.test(warn)) problems.push(`warning does not show the costs: ${warn.slice(0, 120)}`);
  await overlaps('declare warning');
  await shot('28-declare-warning.png', true);
  await page.click('[data-cancel-declare]');
  if (await game(() => window.__daulat.game.orders.some((o) => o.kind === 'declare_war'))) problems.push('cancel still declared war');

  // The orders apply on the next day: the answer shows on the card with its why.
  await runTo(day0 + 2);
  await openFromList('Singap', 'SGP');
  const ans = await page.$eval('[data-diplo-card="SGP"] .dp-ans', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => null);
  console.log('Singapore answer:', ans);
  if (!ans) problems.push('no answer from Singapore on its card');
  else if (likely.includes('would say yes') !== /accepted/.test(ans)) problems.push(`answer (${ans}) differs from the preview (${likely})`);
  await page.focus('[data-diplo-card="SGP"] .dp-ans .why');
  await page.$eval('[data-diplo-card="SGP"]', (e) => e.scrollIntoView({ block: 'start' }));
  await shot('27-proposal-answer.png', true);
  await page.evaluate(() => document.activeElement.blur());
  const st = await game(() => {
    const g = window.__daulat.game;
    const d = g.diplomacy;
    return {
      effort: d.efforts.some((e) => e.country === 'IDN' && e.target === 'AUS'),
      sanction: d.sanctions.some((s) => s.by === 'IDN' && s.target === 'PRK'),
      justify: g.military.justifications.some((j) => j.country === 'IDN' && j.target === 'PNG' && j.reason === 'threat'),
      answers: d.answers.length,
    };
  });
  console.log('after the orders:', JSON.stringify(st));
  if (!st.effort) problems.push('improve relations with Australia not in force');
  if (!st.sanction) problems.push('sanctions on North Korea not in force');
  if (!st.justify) problems.push('justification on Papua New Guinea not started');
  await page.click('.info-panel [data-close]');

  // 6. The Diplomacy map mode.
  await panel(false);
  await page.click('[data-mode="diplomacy"]');
  await game(() => window.__daulat.map.lookAt(125, 0, 2.2));
  await settle();
  await sleep(400);
  const legend = await page.textContent('[data-legend]');
  if (!/Relations with you/.test(legend) || !/Sanctions/.test(legend)) problems.push(`diplomacy legend: ${legend}`);
  const colours = await game(() => {
    const a = window.__daulat;
    const g = a.game;
    const p = g.countries.PRK.econ.provinces[0];
    return { n: a.game.provinces.length, prkStripe: a.map.ctrlTex ? Array.from(a.map.ctrlTex.resource.slice(p * 4, p * 4 + 3)) : null };
  });
  if (colours.prkStripe && colours.prkStripe.join() !== [0x9b, 0x6a, 0xd8].join()) problems.push(`North Korea not striped as sanctioned: ${colours.prkStripe}`);
  // An Australian province on screen now.
  const [hx, hy] = await game(([w, h]) => {
    const a = window.__daulat;
    for (const p of a.game.countries.AUS.econ.provinces) {
      const d = a.world.provinces[p];
      const [x, y] = a.map.toScreen(d.lx, d.ly);
      const hit = a.map.picker.pick(...a.map.toMap(x, y));
      if (x > 560 && x < w - 20 && y > 80 && y < h - 120 && a.game.provinces[hit]?.owner === 'AUS') return [x, y];
    }
    return [w / 2, h / 2];
  }, [vw, vh]);
  // Hover somewhere else on the map first (the tooltip redraws when the province under the mouse changes).
  const [jx, jy] = await provScreen(await game(() => window.__daulat.game.countries.IDN.econ.provinces[0]));
  await page.mouse.move(jx, jy);
  await sleep(150);
  await page.mouse.move(hx, hy);
  await sleep(200);
  const tip = (await page.$('.tooltip:not(.hidden)')) ? await page.textContent('.tooltip') : '(no tooltip)';
  if (!/Relations with you/.test(tip)) problems.push(`map tooltip without relations at ${Math.round(hx)},${Math.round(hy)} (${await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [hx, hy])}): ${tip}`);
  await page.mouse.move(vw / 2, 20); // over the top bar: no map tooltip in the shot
  await overlaps('diplomacy map');
  await shot('29-diplomacy-map.png', true);

  // 7. A year at speed 5.
  await page.keyboard.press('5');
  const tYear = Date.now();
  await runTo(day0 + 366);
  console.log(`a year at speed 5 took ${((Date.now() - tYear) / 1000).toFixed(0)} s`);
  const y = await game(() => {
    const g = window.__daulat.game;
    const d = g.diplomacy;
    const ui = window.__daulat;
    return {
      day: g.day,
      ausMod: g.military.relMod['AUS|IDN'] ?? 0,
      news: d.log.length,
      aiWars: d.aiWars.length,
      deals: d.tradeDeals.length,
      sanctions: d.sanctions.length,
      justReady: g.military.justifications.some((j) => j.country === 'IDN' && j.target === 'PNG' && j.readyDay <= g.day),
      ticker: document.querySelector('[data-ticker]').textContent,
    };
  });
  console.log('after a year:', JSON.stringify(y));
  if (!(y.ausMod > rel0.mod + 10)) problems.push(`relations with Australia did not grow (${rel0.mod} -> ${y.ausMod})`);
  if (!y.justReady) problems.push('the justification on Papua New Guinea is not ready after a year');
  if (!y.news) problems.push('no diplomacy news after a year');
  await game(() => window.__daulat.map.lookAt(110, 5, 1.6));
  await settle();
  await panel(true);
  await overlaps('after a year');
  await shot('30-diplomacy-after-year.png', true);
  // The card of a country after a year (PNG: justification ready → "Declare war" without the warning).
  await openFromList('Papua', 'PNG');
  const decl = await page.$eval('[data-diplo-card="PNG"] [data-dact="declare"]', (e) => e.textContent);
  if (decl !== 'Declare war') problems.push(`declare button after the justification: ${decl}`);
  await overlaps('PNG card with panel');
  await shot('31-card-and-panel.png', true);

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
