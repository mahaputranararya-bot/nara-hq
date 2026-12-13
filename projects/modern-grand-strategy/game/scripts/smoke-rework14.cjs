// Rework 6d play-check (politics balance and the last Desk cards). Indonesia for about a game year at speed 4:
// answer the Desk (faction demands met, others the first option), try a law change parliament blocks and make the
// deal, start a reform and watch it progress, then mass protests (injected: real ones need a failing state) where
// "negotiate" brings the protest leaders' terms to the Desk. Then Mali (military government) for a few months:
// coup risk and protest pressure. 1366x768. No console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework14.cjs http://localhost:4173 ../screenshots

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const url = process.argv[2] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[3] || '../screenshots');
fs.mkdirSync(outDir, { recursive: true });
const problems = [];
const notes = [];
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
    await page.evaluate(() => window.__daulat.gameUi?.closeReport?.());
    await sleep(100);
    const t = await page.evaluate(() => document.getElementById('ui').innerText);
    const m = t.match(/.{0,30}\b(NaN|undefined|Infinity)\b.{0,30}/);
    if (m) problems.push(`${name}: ${m[0]}`);
    await page.screenshot({ path: path.join(outDir, name) });
    console.log('saved', name);
  };
  const modalOpen = () => game(() => !document.querySelector('.modal-wrap')?.classList.contains('hidden'));
  const clearModal = async (prefer) => {
    for (let k = 0; k < 5; k++) {
      if (!(await modalOpen())) return;
      const opt = (prefer && (await page.$(`.modal-wrap [data-option="${prefer}"]`))) || (await page.$('.modal-wrap [data-option]'));
      if (opt) await opt.click();
      else await page.keyboard.press('Escape');
      await sleep(150);
    }
  };
  const pause = async () => {
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(120);
  };
  const run = async (speed) => {
    if ((await game(() => window.__daulat.clock.speed)) !== speed) await page.keyboard.press(`Digit${speed}`);
    if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
  };
  const runTo = async (day, speed = 4) => {
    await run(speed);
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused }));
      if (await modalOpen()) await clearModal();
      else if (st.day >= day) break;
      else if (st.paused) await page.keyboard.press('Space');
      if (Date.now() - t0 > 600000) {
        problems.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(250);
    }
    await pause();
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
  const panelIs = (p) => game((p) => { const s = document.querySelector('.side-panel'); return s && !s.classList.contains('hidden') && s.dataset.panel === p; }, p);
  const openPanel = async (key, p) => {
    if (!(await panelIs(p))) await page.keyboard.press(key);
    await sleep(350);
  };
  const tab = async (t) => {
    await page.click(`[data-pol-tab="${t}"]`);
    await sleep(250);
  };
  const deskCards = () => game(() => window.__daulat.game.desk?.cards.map((c) => ({ uid: c.uid, def: c.def, title: c.title })) ?? []);
  /** Answers every waiting Desk card like a player: meet demands, take deals, first option otherwise. */
  const answerDesk = async (log) => {
    await openPanel('KeyJ', 'desk');
    for (let k = 0; k < 8; k++) {
      const c = await game(() => {
        const s = window.__daulat.game;
        const done = new Set(s.orders.filter((o) => o.kind === 'choose_desk_option').map((o) => o.uid));
        const x = (s.desk?.cards ?? []).find((c) => !done.has(c.uid));
        return x ? { uid: x.uid, def: x.def, title: x.title, opts: x.options.map((o) => o.id) } : null;
      });
      if (!c) break;
      const want = c.def.startsWith('desk_demand_') ? 'meet' : c.def === 'desk_parliament_deal' ? 'programme' : c.def === 'desk_protest_deal' ? 'full' : c.opts[0];
      let b = await page.$(`[data-dk-card="${c.uid}"][data-dk-opt="${want}"]`);
      if (!b) {
        // The panel redraws on the next frame after a new card: close and reopen it once.
        await page.keyboard.press('KeyJ');
        await sleep(300);
        await openPanel('KeyJ', 'desk');
        b = await page.$(`[data-dk-card="${c.uid}"][data-dk-opt="${want}"]`);
      }
      if (!b) {
        problems.push(`desk option button missing: ${c.def} ${want}`);
        break;
      }
      await b.scrollIntoViewIfNeeded();
      await b.click();
      log.push(`${c.def}:${want}`);
      await sleep(120);
    }
  };

  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await sleep(2500);

  // ---------------------------------------------------------------- 1. Indonesia, about a year
  await newGame('indonesia', 'IDN');
  const day0 = await game(() => window.__daulat.game.day);
  const answered = [];
  const pol0 = await game(() => { const p = window.__daulat.game.countries.IDN.pol; return { stab: p.stability, appr: p.approval }; });

  // 1a. A law change parliament blocks -> deal card. Find an option the Laws panel marks "Make a deal".
  await openPanel('KeyL', 'laws');
  await sleep(300);
  let dealLaw = await game(() => {
    for (const d of document.querySelectorAll('details[data-law]')) d.setAttribute('open', '');
    const b = [...document.querySelectorAll('[data-set-law]:not([disabled])')].find((x) => x.textContent.trim() === 'Make a deal');
    return b ? { law: b.dataset.setLaw, level: b.dataset.level } : null;
  });
  console.log('deal law', JSON.stringify(dealLaw));
  if (dealLaw) {
    await page.evaluate((d) => document.querySelector(`[data-set-law="${d.law}"][data-level="${d.level}"]`).scrollIntoView({ block: 'center' }), dealLaw);
    await sleep(150);
    await shot('rework-14-idn-law-blocked.png');
    await page.click(`[data-set-law="${dealLaw.law}"][data-level="${dealLaw.level}"]`);
    await runTo(day0 + 2, 2);
    const cards = await deskCards();
    const deal = cards.find((c) => c.def === 'desk_parliament_deal');
    if (!deal) problems.push('no parliament deal card after a blocked law');
    else {
      await openPanel('KeyJ', 'desk');
      await page.evaluate(() => [...document.querySelectorAll('.dk-card')].find((a) => /Parliament: deal/.test(a.textContent))?.scrollIntoView({ block: 'start' }));
      await sleep(200);
      await shot('rework-14-idn-deal-card.png');
      await page.click(`[data-dk-card="${deal.uid}"][data-dk-opt="programme"]`);
      answered.push('desk_parliament_deal:programme');
      await runTo(day0 + 5, 2);
      const lv = await game((d) => window.__daulat.game.countries.IDN.pol.laws[d.law].level, dealLaw);
      notes.push(`deal: ${dealLaw.law} now level ${lv} (asked ${dealLaw.level})`);
      if (String(lv) !== String(dealLaw.level)) problems.push(`the deal did not pass ${dealLaw.law}`);
    }
  } else notes.push('no "Make a deal" law option at the start');

  // 1b. Start a reform if any target passes its checks.
  await openPanel('KeyG', 'politics');
  await tab('government');
  const reformTargets = await game(() => [...document.querySelectorAll('[data-reform-open]')].map((b) => b.dataset.reformOpen));
  let reformStarted = false;
  for (const t of reformTargets) {
    await page.click(`[data-reform-open="${t}"]`);
    await sleep(250);
    const info = await game(() => {
      const c = document.querySelector('[data-reform-card]');
      const b = c?.querySelector('[data-reform]:not([disabled])');
      return { act: c?.querySelector('.bp-act')?.textContent.trim().slice(0, 200), can: !!b, deal: b ? /Ask parliament/.test(b.textContent) : false };
    });
    notes.push(`reform -> ${t}: ${info.act}`);
    await page.evaluate(() => document.querySelector('[data-reform-card]')?.scrollIntoView({ block: 'center' }));
    await shot(`rework-14-idn-reform-${t}.png`);
    if (info.can) {
      await page.click(`[data-reform-card] [data-reform]`);
      if (info.deal) {
        // "Ask parliament (make a deal)": the deal card comes to the Desk; take the programme.
        const dd = await game(() => window.__daulat.game.day);
        await runTo(dd + 2, 2);
        const deal = (await deskCards()).find((c) => c.def === 'desk_parliament_deal');
        if (!deal) {
          problems.push('no deal card after "Ask parliament" for a reform');
          continue;
        }
        await openPanel('KeyJ', 'desk');
        await page.evaluate(() => [...document.querySelectorAll('.dk-card')].find((a) => /Parliament: deal/.test(a.textContent))?.scrollIntoView({ block: 'start' }));
        await sleep(200);
        await shot('rework-14-idn-reform-deal.png');
        await page.click(`[data-dk-card="${deal.uid}"][data-dk-opt="programme"]`);
        await runTo(dd + 5, 2);
        const r = await game(() => window.__daulat.game.countries.IDN.pol.gov.reform);
        notes.push(`reform after the deal: ${JSON.stringify(r)}`);
        if (!r) problems.push('the reform did not start after the deal');
        else reformStarted = true;
      } else reformStarted = true;
      break;
    }
  }

  // 1c. Play about a year at speed 4, answering the Desk every ~20 days.
  const monthly = [];
  for (let d = day0 + 20; d <= day0 + 365; d += 20) {
    await runTo(d, 4);
    await answerDesk(answered);
    const s = await game(() => {
      const g = window.__daulat.game;
      const p = g.countries.IDN.pol;
      return { day: g.day, stab: +p.stability.toFixed(1), appr: +p.approval.toFixed(1), reform: p.gov.reform ? `${p.gov.reform.target} ${p.gov.reform.done}/${p.gov.reform.months}` : null, coup: p.gov.coupChance, desk: g.desk.stats.arrived };
    });
    monthly.push(s);
    if (!reformStarted && s.stab >= 40) {
      // try again later in the year when stability allows
      await openPanel('KeyG', 'politics');
      await tab('government');
      for (const t of reformTargets) {
        await page.click(`[data-reform-open="${t}"]`);
        await sleep(200);
        const b = await page.$('[data-reform-card] [data-reform]:not([disabled])');
        if (b && !/Ask parliament/.test(await b.textContent())) {
          await b.click();
          reformStarted = true;
          notes.push(`reform started on day ${s.day} toward ${t}`);
          break;
        }
      }
    }
    if (d === day0 + 180) {
      await openPanel('KeyG', 'politics');
      await tab('factions');
      await shot('rework-14-idn-factions-6m.png');
    }
  }
  console.log('IDN year', JSON.stringify(monthly));
  console.log('IDN answered', answered.length, answered.slice(0, 40).join(', '));
  await openPanel('KeyG', 'politics');
  await tab('government');
  await shot('rework-14-idn-government-1y.png');
  await tab('history');
  await page.evaluate(() => { const c = [...document.querySelectorAll('.side-panel input[type=checkbox]')].pop(); if (c && !c.checked) c.click(); });
  await sleep(200);
  await shot('rework-14-idn-history-1y.png');
  const year = await game(() => {
    const g = window.__daulat.game;
    const p = g.countries.IDN.pol;
    return { stab: p.stability, appr: p.approval, arrived: g.desk.stats.arrived, reform: p.gov.reform, type: p.gov.type, history: p.gov.history };
  });
  notes.push(`IDN after a year: stability ${pol0.stab.toFixed(1)} -> ${year.stab.toFixed(1)}, approval ${pol0.appr.toFixed(1)} -> ${year.appr.toFixed(1)}, Desk cards ${year.arrived}, reform ${JSON.stringify(year.reform)}, type ${year.type}`);

  // 1d. Mass protests (injected), negotiate -> the terms on the Desk.
  await game(() => {
    const s = window.__daulat.game;
    const wp = s.politics;
    const gov = s.countries.IDN.pol.gov;
    gov.revoFaction = 'workers';
    const e = { uid: wp.nextUid++, country: 'IDN', event: 'depth_revolution', title: 'Mass protests', text: 'Hundreds of thousands are in the streets, led by workers (test: injected by the smoke script).', province: null, day: s.day, deadline: s.day + 30, options: [
      { id: 'concede', text: 'Concede: start the reform they want' },
      { id: 'negotiate', text: 'Negotiate: open talks (their terms come to your Desk)' },
      { id: 'crackdown', text: 'Send in the security forces (needs army loyalty 50+; if it fails, the government falls)' },
    ] };
    wp.pending.push(e);
  });
  await run(2);
  await page.waitForSelector('.modal-wrap:not(.hidden) [data-option="negotiate"]', { timeout: 30000 });
  await pause();
  await shot('rework-14-idn-protests.png');
  await page.click('.modal-wrap [data-option="negotiate"]');
  const dp = await game(() => window.__daulat.game.day);
  await runTo(dp + 2, 2);
  const pd = (await deskCards()).find((c) => c.def === 'desk_protest_deal');
  if (!pd) problems.push('no protest terms card after negotiate');
  else {
    await openPanel('KeyJ', 'desk');
    await page.evaluate(() => [...document.querySelectorAll('.dk-card')].find((a) => /Protest leaders/.test(a.textContent))?.scrollIntoView({ block: 'start' }));
    await sleep(200);
    await shot('rework-14-idn-protest-terms.png');
    await page.click(`[data-dk-card="${pd.uid}"][data-dk-opt="full"]`);
    await runTo(dp + 4, 2);
    const left = await game(() => window.__daulat.game.countries.IDN.pol.gov.protestDeal);
    if (left) problems.push('protest deal still open after answering');
  }
  await page.click('[data-menu]');
  await page.click('[data-exit]');
  await page.waitForSelector('.menu-panel');
  await sleep(800);

  // ---------------------------------------------------------------- 2. Mali, a few months
  await newGame('mali', 'MLI');
  const mali = [];
  const m0 = await game(() => window.__daulat.game.day);
  for (let d = m0 + 30; d <= m0 + 120; d += 30) {
    await runTo(d, 4);
    await answerDesk(answered);
    mali.push(await game(() => { const p = window.__daulat.game.countries.MLI.pol; const g = p.gov; return { stab: +p.stability.toFixed(1), milLoy: Math.round(g.factions.military.loyalty), milPow: +g.factions.military.power.toFixed(2), coupPerMonth: +(g.coupChance * 100).toFixed(2), lowStab: g.lowStab, type: g.type }; }));
  }
  console.log('MLI', JSON.stringify(mali));
  await openPanel('KeyG', 'politics');
  await tab('government');
  await shot('rework-14-mli-government.png');
  await tab('factions');
  await shot('rework-14-mli-factions.png');
  await tab('ideology');
  await shot('rework-14-mli-ideology.png');

  console.log('NOTES:\n' + notes.join('\n'));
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
