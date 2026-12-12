// Rework 6c play-check: the Politics screen. Indonesia: compass with hover, reform preview card, parliament
// hemicycle, factions, the Laws panel's type and parliament checks (Regions -> Federal needs two thirds), a smaller
// window (1024x640), an injected coup where the player flees (game-over screen); then Myanmar (military government)
// and Saudi Arabia (ruling monarchy). No console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework13.cjs http://localhost:4173 ../screenshots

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


  const newGame = async (search, pick) => {
    await page.click('[data-action="new"]');
    await page.waitForSelector('.picker-panel');
    await page.fill('.search', search);
    await page.press('.search', 'Enter');
    await page.waitForSelector('.details-panel:not(.hidden)');
    await page.click('[data-start]');
    await page.waitForSelector('.topbar');
    await settle();
    await page.keyboard.press('Escape');
    await clearModal();
    const id = await game(() => window.__daulat.game.player);
    if (pick && id !== pick) problems.push(`picked ${id}, wanted ${pick}`);
    return id;
  };
  const toMenu = async () => {
    await page.click('[data-menu]');
    await page.click('[data-exit]');
    await page.waitForSelector('.menu-panel');
    await sleep(800);
  };
  const tab = async (t) => {
    await page.click(`[data-pol-tab="${t}"]`);
    await sleep(250);
  };
  const openPolitics = async () => {
    if ((await game(() => document.querySelector('.side-panel')?.dataset.panel)) !== 'politics' || (await game(() => document.querySelector('.side-panel')?.classList.contains('hidden')))) await page.keyboard.press('KeyG');
    await sleep(400);
  };

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await sleep(2500);

  // 1. Indonesia (presidential democracy): compass, strain, reform preview, parliament, factions.
  await newGame('indonesia', 'IDN');
  await openPolitics();
  const dots = await game(() => document.querySelectorAll('.pc-dot').length);
  if (dots < 8) problems.push(`compass has ${dots} dots`);
  await page.hover('.pc-dot.pc-government');
  await sleep(200);
  const tip = await game(() => document.querySelector('[data-pc-tip]').textContent);
  if (!/government/i.test(tip)) problems.push(`hover tip: ${tip}`);
  await shot('rework-13-idn-ideology.png');
  await tab('government');
  const targets = await game(() => [...document.querySelectorAll('[data-reform-open]')].map((b) => b.dataset.reformOpen));
  console.log('IDN reform targets', targets);
  if (!targets.length) problems.push('no reform targets for Indonesia');
  await page.click(`[data-reform-open="${targets.includes('parliamentary') ? 'parliamentary' : targets[0]}"]`);
  await sleep(250);
  const card = await game(() => {
    const c = document.querySelector('[data-reform-card]');
    return c && { checks: [...c.querySelectorAll('.bp-needs li')].map((li) => li.textContent.trim()), act: c.querySelector('.bp-act').textContent.trim() };
  });
  console.log('reform card', JSON.stringify(card));
  if (!card || card.checks.length < 4) problems.push('reform card without checks');
  await page.evaluate(() => document.querySelector('[data-reform-card]').scrollIntoView({ block: 'center' }));
  await sleep(150);
  await shot('rework-13-idn-reform.png');
  await tab('parliament');
  if (!(await page.$('.pp-svg path'))) problems.push('no hemicycle');
  await shot('rework-13-idn-parliament.png');
  await tab('factions');
  const fac = await game(() => document.querySelectorAll('.pf').length);
  if (fac !== 6) problems.push(`factions listed: ${fac}`);
  await shot('rework-13-idn-factions.png');

  // 2. Laws: a constitution law change that needs two thirds (Regions -> Federal states).
  await page.keyboard.press('KeyL');
  await sleep(400);
  await page.evaluate(() => document.querySelector('details[data-law="regions"]').setAttribute('open', ''));
  await sleep(200);
  const gate = await game(() => document.querySelector('details[data-law="regions"] [data-level="0"]').closest('.law-opt').textContent.replace(/\s+/g, ' '));
  console.log('regions gate', gate);
  if (!/Parliament/.test(gate)) problems.push('no parliament line on the Regions law');
  await page.evaluate(() => document.querySelector('details[data-law="regions"]').scrollIntoView({ block: 'start' }));
  await sleep(150);
  await shot('rework-13-idn-laws.png');
  const btn = await page.$('details[data-law="regions"] [data-set-law][data-level="0"]:not([disabled])');
  if (btn) {
    await btn.click();
    const d0 = await game(() => window.__daulat.game.day);
    await runTo(d0 + 2);
    const ev = await game(() => window.__daulat.game.events.filter((e) => e.country === 'IDN' && (e.kind === 'order_rejected' || e.kind === 'law_changed')).slice(-1)[0]);
    console.log('regions order ->', ev && ev.text);
    if (!ev) problems.push('regions order left no trace');
  }
  // 3. Smaller window.
  await page.setViewportSize({ width: 1024, height: 640 });
  await sleep(400);
  await openPolitics();
  await tab('ideology');
  await shot('rework-13-idn-1024.png');
  await tab('government');
  await shot('rework-13-idn-1024-gov.png');
  await page.setViewportSize({ width: 1366, height: 768 });
  await sleep(300);

  // 4. Game over after fleeing a coup (the coup is injected; the real trigger needs a disloyal army).
  await game(() => {
    const s = window.__daulat.game;
    const wp = s.politics;
    wp.pending.push({ uid: wp.nextUid++, country: 'IDN', event: 'depth_coup', title: 'Coup attempt', text: 'Test coup (smoke script).', province: null, day: s.day, deadline: s.day + 30, options: [{ id: 'resist', text: 'Resist' }, { id: 'support', text: 'Go along' }, { id: 'flee', text: 'Flee the country (your game ends)' }] });
  });
  const d1 = await game(() => window.__daulat.game.day);
  if ((await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
  await page.waitForSelector('.modal-wrap:not(.hidden) [data-option="flee"]', { timeout: 30000 });
  await shot('rework-13-coup-event.png');
  await page.click('.modal-wrap [data-option="flee"]');
  if ((await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
  await page.waitForSelector('.go-dialog', { timeout: 30000 });
  await sleep(300);
  await shot('rework-13-game-over.png');
  const go = await game(() => ({ text: document.querySelector('.go-dialog').innerText, type: window.__daulat.game.countries.IDN.pol.gov.type }));
  console.log('game over', JSON.stringify(go).slice(0, 300), 'days', d1);
  if (go.type !== 'military') problems.push(`after the coup the type is ${go.type}`);
  await page.click('[data-go-menu]');
  await page.waitForSelector('.menu-panel');
  await sleep(800);

  // 5. Non-democracies: a military government (Myanmar) and a ruling monarchy (Saudi Arabia).
  for (const [q, id, name] of [['myanmar', 'MMR', 'mmr'], ['saudi', 'SAU', 'sau']]) {
    await newGame(q, id);
    await openPolitics();
    const ty = await game((id) => window.__daulat.game.countries[id].pol.gov.type, id);
    console.log(id, ty);
    await shot(`rework-13-${name}-ideology.png`);
    await tab('government');
    const t = await game(() => document.querySelector('[data-reform-open]')?.dataset.reformOpen);
    if (t) await page.click(`[data-reform-open="${t}"]`);
    await sleep(250);
    await shot(`rework-13-${name}-government.png`);
    await tab('parliament');
    await tab('factions');
    await shot(`rework-13-${name}-factions.png`);
    await toMenu();
  }

  if (errors.length) problems.push(...errors.map((e) => `console: ${e}`));
  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
