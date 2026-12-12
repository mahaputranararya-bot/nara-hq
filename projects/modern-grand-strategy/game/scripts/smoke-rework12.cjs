// Rework 6b play-check: parties, parliament and constitution laws in the browser. Plays Indonesia
// (presidential democracy) for 3 months with decisions left to their defaults, checks the parties and seats,
// then tries a constitution law change (Regions -> Federal states, needs two thirds of parliament) through the
// Laws panel: either it passes or it is blocked with a reason and a "make a deal" Desk card, which is then
// accepted. No console errors. The full politics UI (compass, reform card) is 6c.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework12.cjs http://localhost:4173 ../screenshots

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


  // 1. Indonesia: presidential democracy with parties and seats.
  const p0 = await game(() => {
    const pol = window.__daulat.game.countries.IDN.pol;
    const ps = pol.parties;
    return ps && { type: pol.gov.type, n: ps.list.length, shares: ps.list.reduce((a, p) => a + p.share, 0), seats: ps.list.reduce((a, p) => a + p.seats, 0), names: ps.list.map((p) => `${p.name} ${p.share.toFixed(1)}% ${p.seats}`), ruling: ps.ruling, coalition: ps.coalition, elections: pol.laws.elections.level, regions: pol.laws.regions.level };
  });
  if (!p0) problems.push('no parties for Indonesia');
  else {
    console.log('start', JSON.stringify(p0));
    if (p0.type !== 'presidential') problems.push(`Indonesia type ${p0.type}`);
    if (p0.n < 2 || p0.n > 6) problems.push(`party count ${p0.n}`);
    if (Math.abs(p0.shares - 100) > 1e-6 || p0.seats !== 300) problems.push(`shares ${p0.shares} seats ${p0.seats}`);
  }
  await page.keyboard.press('KeyG');
  await sleep(500);
  await shot('rework-12-politics-start.png');
  await page.keyboard.press('Escape');
  // 2. Play 3 months.
  await runTo(92);
  const p1 = await game(() => {
    const ps = window.__daulat.game.countries.IDN.pol.parties;
    return { day: window.__daulat.game.day, names: ps.list.map((p) => `${p.name} ${p.share.toFixed(1)}% ${p.seats}`), coalition: ps.coalition };
  });
  console.log('after 3 months', JSON.stringify(p1));
  // 3. A big law change: Regions -> Federal states (constitution law: two thirds of parliament).
  const closeBtn = await page.$('.modal-wrap:not(.hidden) .btn-primary, .report-panel:not(.hidden) [data-close]');
  if (closeBtn) await closeBtn.click().catch(() => {});
  await page.keyboard.press('Escape');
  await sleep(200);
  await page.keyboard.press('KeyL');
  await sleep(400);
  await page.evaluate(() => document.querySelector('details[data-law="regions"]').setAttribute('open', ''));
  await sleep(200);
  // Rework 6c: the button is disabled when parliament cannot pass it and no party can tip it; then send the order directly.
  const regionsBtn = await page.$('details[data-law="regions"] [data-set-law][data-level="0"]:not([disabled])');
  if (regionsBtn) await regionsBtn.click();
  else await game(() => window.__daulat.game.orders.push({ kind: 'set_law', country: 'IDN', law: 'regions', level: 0 }));
  await game(() => document.activeElement && document.activeElement.blur());
  // One day so the order is applied.
  const d0 = await game(() => window.__daulat.game.day);
  await runTo(d0 + 2);
  const r = await game(() => {
    const s = window.__daulat.game;
    const ev = s.events.filter((e) => e.country === 'IDN' && (e.kind === 'order_rejected' || e.kind === 'law_changed')).slice(-2);
    return { ev, level: s.countries.IDN.pol.laws.regions.level, deal: s.countries.IDN.pol.parties.deal, card: (s.desk?.cards ?? []).find((c) => c.def === 'desk_parliament_deal') };
  });
  console.log('law change', JSON.stringify({ ev: r.ev, level: r.level, card: r.card && { title: r.card.title, text: r.card.text, options: r.card.options.map((o) => o.text) } }));
  if (!r.ev.length) problems.push('the law order left no trace (no rejection, no change)');
  await shot('rework-12-law-blocked.png');
  await page.keyboard.press('Escape');
  // If no single party could tip it, try ordinary law changes (more than half needed) until one brings a deal card.
  let card = r.card;
  if (!card) {
    const tries = [['labour_rights', 2], ['minimum_wage', 2], ['trade_openness', 0], ['foreign_investment', 0], ['environment', 2], ['central_bank', 0], ['retirement_age', 2], ['conscription', 2], ['labour_rights', 0], ['minimum_wage', 0]];
    for (const [law, level] of tries) {
      const before = await game(() => window.__daulat.game.day);
      const ok = await game(([law, level]) => {
        const s = window.__daulat.game;
        if (s.countries.IDN.pol.laws[law].level === level) return false;
        s.orders.push({ kind: 'set_law', country: 'IDN', law, level });
        return true;
      }, [law, level]);
      if (!ok) continue;
      await runTo(before + 1);
      card = await game(() => (window.__daulat.game.desk?.cards ?? []).find((c) => c.def === 'desk_parliament_deal'));
      const last = await game(() => window.__daulat.game.events.filter((e) => e.country === 'IDN' && (e.kind === 'order_rejected' || e.kind === 'law_changed')).slice(-1)[0]);
      console.log('try', law, level, '->', last && last.text);
      if (card) break;
    }
  }
  if (card) {
    r.card = card;
    r.law = card.text;
    await page.keyboard.press('KeyJ');
    await sleep(500);
    await page.evaluate((uid) => document.querySelector(`[data-dk-card="${uid}"]`)?.closest('.dk-card, div')?.parentElement?.scrollIntoView({ block: 'start' }), card.uid);
    await sleep(200);
    await shot('rework-12-deal-card.png');
    // Accept the deal (programme) through the Desk panel button if present, else through the game.
    const btn = await page.$(`[data-dk-card="${r.card.uid}"][data-dk-opt="programme"]`);
    if (btn) await btn.click();
    else await game((uid) => window.__daulat.game.orders.push({ kind: 'choose_desk_option', country: 'IDN', uid, option: 'programme' }), r.card.uid);
    await page.keyboard.press('Escape');
    const d1 = await game(() => window.__daulat.game.day);
    await runTo(d1 + 3);
    const res = await game(() => window.__daulat.game.events.filter((e) => e.country === 'IDN' && (e.kind === 'order_rejected' || e.kind === 'law_changed')).slice(-1)[0]);
    console.log('after the deal:', res && res.text);
    if (!res || res.kind !== 'law_changed') problems.push('deal accepted but the law did not change');
  } else if (r.level !== 0 && !r.ev.some((e) => /Parliament/.test(e.text))) problems.push('law not changed and no parliament reason');
  await page.keyboard.press('KeyG');
  await sleep(500);
  await page.click('[data-pol-tab="parliament"]').catch(() => {});
  await sleep(200);
  await shot('rework-12-politics-after.png');
  await page.keyboard.press('Escape');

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
