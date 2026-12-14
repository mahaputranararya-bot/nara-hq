// Rework item 12 part 1: full playtest of the reworked game (game-tester, 14 Dec 2026).
// Plays like a student: Indonesia ~1 year (Desk, Build, Resources, Politics, report, sound), Russia in the
// Ukraine war ~5 months (front, war score, battles, War panel, strikes, Sea & air), Iran (Hormuz preview),
// Mali a few months, plus 1024x640 layout checks. Logs findings as JSON lines; screenshots rework-21-*.png.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   node scripts/playtest-rework/play.cjs <phase> [url] [outDir]     phase = idn | rus | irn | mli | small | all

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const phase = process.argv[2] || 'all';
const url = process.argv[3] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[4] || path.join(__dirname, '../../../screenshots'));
fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (tag, what, data) => console.log(JSON.stringify({ tag, what, data }));

async function session(browser, tag, country, size, body) {
  const page = await browser.newPage({ viewport: size });
  const errors = [];
  const warnings = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    if (m.type() === 'warning') warnings.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('dialog', (d) => d.accept());
  const game = (fn, arg) => page.evaluate(fn, arg);
  const bad = [];
  const settle = async () => {
    await page.waitForFunction(() => window.__daulat && !window.__daulat.map.isAnimating(), null, { timeout: 30000 }).catch(() => {});
    await sleep(350);
  };
  const shot = async (name, keepReport = false) => {
    if (!keepReport) await page.evaluate(() => window.__daulat.gameUi?.closeReport?.());
    await sleep(120);
    const t = await page.evaluate(() => document.getElementById('ui')?.innerText ?? '');
    const m = t.match(/.{0,40}\b(NaN|undefined|Infinity|null)\b.{0,40}/);
    if (m) bad.push(`${name}: ${m[0].replace(/\s+/g, ' ')}`);
    const f = `rework-21-${tag}-${name}.png`;
    await page.screenshot({ path: path.join(outDir, f) });
    log(tag, 'shot', f);
  };
  const modalOpen = () => game(() => !document.querySelector('.modal-wrap')?.classList.contains('hidden') && !!document.querySelector('.modal-wrap'));
  const events = [];
  const clearModal = async () => {
    for (let k = 0; k < 5; k++) {
      if (!(await modalOpen())) return;
      const title = await page.$eval('.modal-wrap', (e) => e.innerText.split('\n').slice(0, 2).join(' | ')).catch(() => '');
      events.push(title);
      const opt = await page.$('.modal-wrap [data-option]');
      if (opt) await opt.click();
      else await page.keyboard.press('Escape');
      await sleep(150);
    }
  };
  const reportOpen = () => game(() => !!document.querySelector('.report-wrap:not(.hidden)'));
  const reports = [];
  const pause = async () => {
    if (!(await game(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
    await sleep(100);
  };
  /** Runs to a game day; closes event popups (first option) and monthly reports (keeps the text). */
  const runTo = async (day, speed = 4, onReport) => {
    await page.keyboard.press(`Digit${speed}`);
    if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
    const t0 = Date.now();
    for (;;) {
      const st = await game(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused }));
      if (await modalOpen()) await clearModal();
      else if (await reportOpen()) {
        const txt = await page.$eval('.report-wrap', (e) => e.innerText).catch(() => '');
        reports.push(txt);
        if (onReport) await onReport(txt, reports.length);
        await page.click('[data-close-report]').catch(() => page.keyboard.press('Escape'));
        await sleep(100);
        if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
      } else if (st.day >= day) break;
      else if (st.paused) {
        await page.keyboard.press(`Digit${speed}`);
        await page.keyboard.press('Space');
      }
      if (Date.now() - t0 > 900000) {
        bad.push(`run timed out at day ${st.day}`);
        break;
      }
      await sleep(120);
    }
    await pause();
    await clearModal();
  };
  const look = async (lon, lat, zoom) => {
    await game(([lon, lat, zoom]) => window.__daulat.map.lookAt(lon, lat, zoom), [lon, lat, zoom]);
    await settle();
  };
  const canvasBox = () => page.$eval('canvas.map-canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const clickProvince = async (owner, name, button = 'left') => {
    const p = await game(([o, n]) => window.__daulat.game.provinces.findIndex((p) => p.owner === o && (p.econ?.name ?? '').startsWith(n)), [owner, name]);
    if (p < 0) return bad.push(`no province ${name}`), -1;
    const [x, y] = await game((p) => {
      const a = window.__daulat;
      const d = a.world.provinces[p];
      const [sx, sy] = a.map.toScreen(d.lx, d.ly);
      const r = document.querySelector('canvas.map-canvas').getBoundingClientRect();
      return [r.left + sx, r.top + sy];
    }, p);
    await page.mouse.click(x, y, { button });
    await sleep(400);
    return p;
  };
  const panelText = (sel = '.side-panel:not(.hidden)') => page.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
  /** Frames per second over ~3 s while the game runs at the given speed. */
  const fps = async (speed) => {
    await page.keyboard.press(`Digit${speed}`);
    if (await game(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
    const r = await page.evaluate(() => new Promise((res) => {
      const d0 = window.__daulat.game.day;
      let n = 0;
      const t0 = performance.now();
      const f = () => {
        n++;
        if (performance.now() - t0 < 3000) requestAnimationFrame(f);
        else res({ fps: (n * 1000) / (performance.now() - t0), days: window.__daulat.game.day - d0 });
      };
      requestAnimationFrame(f);
    }));
    await pause();
    await clearModal();
    return { fps: +r.fps.toFixed(1), daysPerSec: +(r.days / 3).toFixed(2) };
  };
  /** Checks if visible panels overflow the window or overlap each other. */
  const layout = async () => page.evaluate(() => {
    const W = innerWidth, H = innerHeight;
    const out = [];
    const vis = [...document.querySelectorAll('.side-panel:not(.hidden), .info-panel:not(.hidden), .topbar, .mode-bar, .rail')].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed');
    const boxes = vis.map((e) => ({ c: e.className.split(' ')[0], r: e.getBoundingClientRect() }));
    for (const b of boxes) if (b.r.right > W + 1 || b.r.bottom > H + 1) out.push(`${b.c} runs off the window (${Math.round(b.r.right)}x${Math.round(b.r.bottom)} in ${W}x${H})`);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].r, b = boxes[j].r;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 4 && oy > 4 && a.width && b.width) out.push(`${boxes[i].c} overlaps ${boxes[j].c} (${Math.round(ox)}x${Math.round(oy)})`);
    }
    // Text cut off: elements whose content is wider than the box and hidden.
    let clipped = 0;
    const samples = [];
    for (const e of document.querySelectorAll('.side-panel:not(.hidden) *, .info-panel:not(.hidden) *')) {
      const s = getComputedStyle(e);
      if (e.children.length === 0 && e.scrollWidth > e.clientWidth + 2 && (s.overflow === 'hidden' || s.overflowX === 'hidden') && s.textOverflow !== 'ellipsis' && e.clientWidth > 0) {
        clipped++;
        if (samples.length < 4) samples.push(`${e.className || e.tagName}: "${e.textContent.trim().slice(0, 40)}"`);
      }
    }
    if (clipped) out.push(`${clipped} text boxes clipped without ellipsis, e.g. ${samples.join('; ')}`);
    return out;
  });

  /** Decides every open Desk card (re-reads the panel after each click: it re-renders). */
  const decideDesk = async (pick, max = 9) => {
    let n = 0;
    for (let k = 0; k < max; k++) {
      const ok = await page.evaluate(([pick, k]) => {
        const card = document.querySelector('.dk-card:not(.chosen)');
        if (!card) return false;
        const opts = [...card.querySelectorAll('[data-dk-opt]:not([disabled])')];
        if (!opts.length) return false;
        opts[(pick + k) % opts.length].click();
        return true;
      }, [pick, k]);
      if (!ok) break;
      n++;
      await sleep(150);
    }
    return n;
  };

  const t0 = Date.now();
  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 90000 });
  log(tag, 'menu loaded s', (Date.now() - t0) / 1000);
  await sleep(1500);
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', country);
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await settle();
  await page.keyboard.press('Escape');
  await clearModal();
  await pause();
  log(tag, 'game started s', (Date.now() - t0) / 1000);
  try {
    await body({ decideDesk, page, game, shot, look, runTo, settle, pause, clickProvince, canvasBox, panelText, fps, layout, clearModal, bad, reports, events });
  } catch (e) {
    bad.push(`SCRIPT ERROR: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: path.join(outDir, `rework-21-${tag}-script-error.png`) }).catch(() => {});
  }
  log(tag, 'events seen', events);
  log(tag, 'NaN/undefined on screen', bad);
  log(tag, 'console errors', errors);
  log(tag, 'console warnings', [...new Set(warnings)].slice(0, 15));
  await page.close();
}

const BIG = { width: 1366, height: 768 };
const SMALL = { width: 1024, height: 640 };

// ------------------------------------------------------------------------------------------ Indonesia
async function indonesia(browser) {
  await session(browser, 'idn', 'indonesia', BIG, async (h) => {
    const { page, game, shot, look, runTo, clickProvince, canvasBox, panelText, fps, layout, reports } = h;
    await shot('start');
    log('idn', 'fps paused-ish speed2', await fps(2));
    // Real seconds per game day at speed 2 (normal) for 6 days.
    const d0 = await game(() => window.__daulat.game.day);
    let t = Date.now();
    await runTo(d0 + 6, 2);
    log('idn', 'speed 2: real s per game day', ((Date.now() - t) / 1000 / 6).toFixed(2));

    // Desk.
    await page.keyboard.press('j');
    await sleep(300);
    const desk = await panelText();
    log('idn', 'desk text', desk.slice(0, 900));
    await shot('desk');
    const decided = await h.decideDesk(1, 3);
    log('idn', 'desk decided', decided);
    await shot('desk-decided');
    await page.keyboard.press('j');

    // Build: railway + smelter in Central Sulawesi (nickel).
    await page.keyboard.press('p');
    await page.waitForSelector('[data-bd-root]');
    const opt = await page.$$eval('[data-bd-prov] option', (l) => l.map((o) => o.textContent));
    const sul = opt.find((o) => /^(Central|Southeast) Sulawesi/.test(o));
    log('idn', 'build province chosen', sul);
    if (sul) await page.selectOption('[data-bd-prov]', { label: sul });
    await sleep(200);
    await page.click('[data-bd-type="railway"]');
    await page.waitForSelector('.bp-card[data-bp="railway"]');
    log('idn', 'railway card', await page.$eval('.bp-card[data-bp="railway"]', (e) => e.innerText.replace(/\s+/g, ' ')));
    await page.$eval('.bp-card[data-bp="railway"]', (e) => e.scrollIntoView({ block: 'center' }));
    await shot('build-railway');
    await page.click('.bp-card [data-build="railway"]').catch((e) => log('idn', 'railway build click failed', e.message));
    await sleep(200);
    await page.evaluate(() => document.querySelector('[data-bd-catsum="industry"]')?.click());
    await sleep(150);
    await page.click('[data-bd-type="smelter"]').catch((e) => log('idn', 'smelter row missing', e.message));
    await page.waitForSelector('.bp-card[data-bp="smelter"]', { timeout: 5000 }).catch(() => {});
    const sm = await page.$eval('.bp-card[data-bp="smelter"]', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '(no smelter card)');
    log('idn', 'smelter card', sm);
    await page.$eval('.bp-card[data-bp="smelter"]', (e) => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await shot('build-smelter');
    await page.click('.bp-card [data-build="smelter"]').catch((e) => log('idn', 'smelter build click failed', e.message));
    await sleep(200);
    const orders = await game(() => window.__daulat.game.orders.filter((o) => o.kind === 'start_project').map((o) => `${o.type}@${o.province}`));
    log('idn', 'build orders queued', orders);
    log('idn', 'layout build 1366', await layout());
    await page.keyboard.press('p');

    // Resources map: icons and a site panel.
    await page.click('[data-mode="resources"]');
    await look(118, -2, 1.2);
    await shot('resources-world');
    await look(121.5, -2.5, 7);
    await shot('resources-sulawesi');
    const hits = await game(() => window.__daulat.map.siteHits.map((h) => ({ ...h, id: window.__daulat.game.resources.sites[h.i].id })));
    log('idn', 'site icons on Sulawesi view', hits.length);
    const target = hits.find((x) => /^minerals-idn/.test(x.id)) || hits[0];
    if (target) {
      const cb = await canvasBox();
      await page.mouse.move(cb.x + target.x, cb.y + target.y);
      await sleep(250);
      log('idn', 'site tooltip', await page.$eval('.tooltip', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => ''));
      await page.mouse.click(cb.x + target.x, cb.y + target.y);
      await sleep(500);
      const sp = await page.$eval('[data-site-panel]', (e) => e.closest('section').innerText.replace(/\s+/g, ' ')).catch(() => '(no site panel)');
      log('idn', 'site panel', sp.slice(0, 900));
      await shot('site-panel');
    }
    // Zoom far out and far in, drag.
    await look(0, 20, 0.5);
    await shot('zoom-far-out');
    await look(106.8, -6.2, 40);
    await shot('zoom-far-in');
    const cb = await canvasBox();
    await page.mouse.move(cb.x + cb.w / 2, cb.y + cb.h / 2);
    await page.mouse.down();
    await page.mouse.move(cb.x + cb.w / 2 + 300, cb.y + cb.h / 2 + 100, { steps: 10 });
    await page.mouse.up();
    await page.mouse.wheel(0, 2000);
    await sleep(600);
    await page.click('[data-mode="political"]');

    // Politics: compass, reform preview, law blocked by parliament + deal.
    await page.keyboard.press('g');
    await sleep(300);
    await shot('politics-ideology');
    await page.click('[data-pol-tab="government"]');
    await sleep(250);
    const firstReform = await page.$('[data-reform-open]');
    if (firstReform) {
      await firstReform.click();
      await sleep(300);
    }
    const rc = await page.$eval('[data-reform-card]', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '(no reform card)');
    log('idn', 'reform preview', rc);
    await page.$eval('[data-reform-card]', (e) => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await shot('politics-reform');
    await page.click('[data-pol-tab="parliament"]');
    await sleep(250);
    await shot('politics-parliament');
    await page.keyboard.press('g');
    await page.keyboard.press('l');
    await sleep(300);
    // Open every law and look for "make a deal".
    await page.$$eval('details[data-law]', (l) => l.forEach((d) => (d.open = true)));
    await sleep(300);
    const deal = await page.$$eval('[data-set-law]', (l) => l.filter((b) => /deal/i.test(b.textContent)).map((b) => `${b.dataset.setLaw}:${b.dataset.level}`));
    const blocked = await page.$$eval('.lg.no', (l) => l.map((e) => e.textContent.replace(/\s+/g, ' ')).slice(0, 6));
    log('idn', 'laws with Make a deal', deal);
    log('idn', 'law gates blocked', blocked);
    const dealBtn = await page.$('[data-set-law]:not([disabled])');
    let dealDone = false;
    for (const b of await page.$$('[data-set-law]:not([disabled])')) {
      if (/deal/i.test(await b.textContent())) {
        await b.evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await shot('laws-deal');
        await b.click();
        dealDone = true;
        await sleep(300);
        break;
      }
    }
    if (!dealDone && dealBtn) await shot('laws-no-deal');
    log('idn', 'deal clicked', dealDone);
    await page.keyboard.press('l');
    if (dealDone) {
      await page.keyboard.press('j');
      await sleep(300);
      log('idn', 'desk after deal', (await panelText()).slice(0, 600));
      await shot('desk-deal');
      await page.keyboard.press('j');
    }

    // Sound settings in the menu.
    await page.click('[data-menu]');
    await sleep(300);
    const sliders = await page.$$eval('[data-vol]', (l) => l.map((e) => `${e.dataset.vol}=${e.value}`));
    log('idn', 'sound sliders', sliders);
    const sl = await page.$('[data-vol="music"]');
    if (sl) await sl.fill('40').catch(() => sl.evaluate((e) => { e.value = '40'; e.dispatchEvent(new Event('input')); }));
    await shot('menu-sound');
    log('idn', 'audio state', await game(() => ({ ctx: window.__daulatAudio?.ctx?.state ?? 'n/a', settings: JSON.stringify(window.__daulatAudio?.settings ?? {}) })));
    await page.click('[data-menu]');
    await page.keyboard.press('Shift+KeyM');
    await page.keyboard.press('Shift+KeyM');

    // ~1 year at speeds 3-4, decide Desk cards each month, keep reports.
    const year0 = Date.now();
    let months = 0;
    const startDay = await game(() => window.__daulat.game.day);
    for (let m = 1; m <= 12; m++) {
      const target = startDay + Math.round(m * 30.4);
      await runTo(target, m <= 2 ? 3 : 4, async (txt, n) => {
        if (n === 1 || n === 6 || n === 12) await shot(`report-${n}`, true);
      });
      months++;
      // Desk: decide the open cards (second option, or the first).
      await page.keyboard.press('j');
      await sleep(250);
      await h.decideDesk(m);
      if (m === 6) await shot('desk-month6');
      await page.keyboard.press('j');
      if (m === 3) log('idn', 'fps at speed 4 (month 3)', await fps(4));
    }
    log('idn', 'year played: real minutes (speeds 3-4)', ((Date.now() - year0) / 60000).toFixed(1));
    log('idn', 'reports count', reports.length);
    const secs = reports.map((r) => (r.match(/^[A-Z][A-Za-z &]{2,30}$/gm) || []).slice(0, 14).join(' / '));
    log('idn', 'report headings (first, last)', [secs[0], secs[secs.length - 1]]);
    log('idn', 'report 1 text', (reports[0] || '').replace(/\s+/g, ' ').slice(0, 1500));
    log('idn', 'report last text', (reports[reports.length - 1] || '').replace(/\s+/g, ' ').slice(0, 1500));
    const proj = await game(() => {
      const g = window.__daulat.game;
      return g.projects.filter((x) => x.country === 'IDN').map((x) => `${x.type}@${g.provinces[x.province]?.econ?.name} ${x.status} ${Math.round((x.progress ?? 0) * 100)}%`).slice(-12);
    });
    log('idn', 'projects after a year', proj);
    const summ = await game(() => {
      const g = window.__daulat.game;
      const c = g.countries?.IDN ?? g.countries?.find?.((x) => x.id === 'IDN');
      return { date: document.querySelector('.tb-date')?.textContent, stats: document.querySelector('[data-stats]')?.innerText.replace(/\s+/g, ' ') };
    });
    log('idn', 'after a year', summ);
    await page.keyboard.press('j');
    await sleep(250);
    log('idn', 'desk log after year', (await panelText()).slice(0, 700));
    await page.keyboard.press('j');
    await page.keyboard.press('p');
    await sleep(250);
    await page.$eval('[data-bd-list]', (e) => e.scrollIntoView()).catch(() => {});
    await shot('build-after-year');
    await page.keyboard.press('p');
    await page.click('[data-mode="projects"]');
    await look(118, -2, 3.2);
    await shot('buildings-map-year');
  });
}

// ------------------------------------------------------------------------------------------ Russia
async function russia(browser) {
  await session(browser, 'rus', 'russia', BIG, async (h) => {
    const { page, game, shot, look, runTo, clickProvince, panelText, fps, layout, reports } = h;
    await look(35, 48.5, 5);
    await shot('start-front');
    log('rus', 'warbar', await page.$eval('[data-warbar]', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => ''));
    log('rus', 'fps speed 2 at front', await fps(2));
    const d0 = await game(() => window.__daulat.game.day);
    let t = Date.now();
    await runTo(d0 + 5, 2);
    log('rus', 'speed 2: real s per game day', ((Date.now() - t) / 1000 / 5).toFixed(2));
    // Strike tab.
    await page.keyboard.press('m');
    await page.waitForSelector('[data-mil-tab="strike"]');
    await page.click('[data-mil-tab="strike"]');
    await page.waitForSelector('.st-stocks');
    await look(30.5, 50.4, 9);
    await clickProvince('UKR', 'Kyiv City');
    if (!(await page.$('.side-panel[data-panel="military"]:not(.hidden)'))) {
      await page.keyboard.press('m');
      await page.click('[data-mil-tab="strike"]');
    }
    const rows = await page.$$eval('[data-st-target]', (l) => l.map((e) => e.innerText.replace(/\s+/g, ' ')));
    log('rus', 'strike targets', rows.slice(0, 10));
    const r = await page.$$('[data-st-target]');
    let picked = false;
    for (const row of r) if (/Energy|Air defence|Air base/.test(await row.innerText())) { await row.click(); picked = true; break; }
    if (!picked && r[0]) await r[0].click();
    await sleep(300);
    await page.selectOption('[data-st-type]', 'cruise').catch(() => {});
    await page.fill('[data-st-n]', '30').catch(() => {});
    await page.$eval('[data-st-n]', (e) => e.dispatchEvent(new Event('change'))).catch(() => {});
    await sleep(300);
    log('rus', 'strike preview', await page.$eval('.st-preview', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '(none)'));
    await page.$eval('.st-preview', (e) => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await shot('strike-preview');
    log('rus', 'layout strike 1366', await layout());
    await page.click('[data-st-launch]').catch((e) => log('rus', 'launch failed', e.message));
    const d1 = await game(() => window.__daulat.game.day);
    await runTo(d1 + 1, 2);
    log('rus', 'toast after launch', await page.$eval('.toast:not(.hidden)', (e) => e.textContent).catch(() => ''));
    log('rus', 'own strike log', await game(() => window.__daulat.game.missiles.log.filter((r) => r.by === 'RUS').slice(-2)));
    await shot('strike-after');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    // ~5 months at speed 4, watching the front.
    const score = [];
    const toasts = new Set();
    const startDay = await game(() => window.__daulat.game.day);
    const own0 = await game(() => window.__daulat.game.provinces.filter((p) => p.controller === 'RUS' && p.owner === 'UKR').length);
    for (let m = 1; m <= 5; m++) {
      for (let w = 1; w <= 4; w++) {
        await runTo(startDay + (m - 1) * 30 + w * 7, 4, async (txt, n) => { if (n === 1) await shot('report-war-bulletin', true); });
        const tx = await page.$$eval('.toast', (l) => l.map((e) => e.textContent)).catch(() => []);
        tx.forEach((x) => toasts.add(x.slice(0, 120)));
      }
      score.push(await page.$eval('[data-warbar]', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => ''));
      if (m === 2) { await look(36, 48.5, 5.5); await shot('front-month2'); log('rus', 'fps speed 4 at front', await fps(4)); }
    }
    const own1 = await game(() => window.__daulat.game.provinces.filter((p) => p.controller === 'RUS' && p.owner === 'UKR').length);
    log('rus', 'war score by month (top bar)', score);
    log('rus', 'Ukrainian provinces held by Russia start/end', [own0, own1]);
    log('rus', 'toasts seen', [...toasts].slice(0, 25));
    log('rus', 'enemy strikes', await game(() => window.__daulat.game.missiles.log.filter((r) => r.by === 'UKR').length));
    await look(36, 48.5, 5.5);
    await shot('front-month5');
    await look(37.5, 48, 9);
    await shot('front-zoomed');
    await page.keyboard.press('w');
    await sleep(400);
    log('rus', 'war panel', (await panelText()).slice(0, 1500));
    await shot('war-panel');
    await page.$eval('.ws-chart', (e) => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await shot('war-panel-chart');
    await page.$eval('.st-log', (e) => e.scrollIntoView()).catch(() => {});
    await shot('war-panel-reports');
    await page.keyboard.press('w');
    // Sea & air mode.
    await page.click('[data-mode="naval"]');
    await look(34, 46, 4);
    await shot('sea-air-blacksea');
    await look(20, 45, 2);
    await shot('sea-air-europe');
    await look(60, 20, 1);
    await shot('sea-air-world');
    const bos = await game(() => window.__daulat.game.navair.zones.findIndex((z) => /Bosporus/.test(z.name)));
    if (bos >= 0) {
      await game((z) => { const a = window.__daulat; const zz = a.game.navair.zones[z]; a.map.lookAt(zz.lon, zz.lat, 7); }, bos);
      await h.settle();
      const cb = await h.canvasBox();
      await page.mouse.click(cb.x + cb.w / 2, cb.y + cb.h / 2);
      await sleep(400);
      log('rus', 'Bosporus panel', await page.$eval('[data-sea-panel]', (e) => e.closest('section').innerText.replace(/\s+/g, ' ')).catch(() => '(none)'));
      await shot('sea-bosporus');
    }
    await look(37, 48.5, 5);
    const cb = await h.canvasBox();
    await page.mouse.click(cb.x + cb.w / 2, cb.y + cb.h / 2);
    await sleep(400);
    log('rus', 'click in Sea & air over the front', (await panelText('.info-panel:not(.hidden), .side-panel:not(.hidden)')).slice(0, 500));
    await shot('air-region');
  });
}

// ------------------------------------------------------------------------------------------ Iran
async function iran(browser) {
  await session(browser, 'irn', 'iran', BIG, async (h) => {
    const { page, game, shot, settle, canvasBox } = h;
    await page.click('[data-mode="naval"]');
    const z = await game(() => window.__daulat.game.navair.zones.findIndex((z) => z.name === 'Strait of Hormuz'));
    await game((z) => { const a = window.__daulat; const zz = a.game.navair.zones[z]; a.map.lookAt(zz.lon, zz.lat, 6); }, z);
    await settle();
    const cb = await canvasBox();
    await page.mouse.click(cb.x + cb.w / 2, cb.y + cb.h / 2);
    await sleep(500);
    const t = await page.$eval('[data-sea-panel]', (e) => e.closest('section').innerText.replace(/\s+/g, ' ')).catch(() => '(none)');
    log('irn', 'Hormuz panel', t.slice(0, 1500));
    await shot('hormuz-preview');
    await page.$eval('[data-strait]', (e) => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await shot('hormuz-preview-button');
    log('irn', 'close button', await page.$eval('[data-strait]', (e) => `${e.textContent.trim()} disabled=${e.disabled} title=${e.title}`).catch(() => '(none)'));
    await page.click('[data-mode="resources"]');
    await h.look(52, 27, 4);
    await shot('gulf-resources');
  });
}

// ------------------------------------------------------------------------------------------ Mali
async function mali(browser) {
  await session(browser, 'mli', 'mali', BIG, async (h) => {
    const { page, game, shot, look, runTo, panelText, reports } = h;
    await shot('start');
    await page.keyboard.press('g');
    await sleep(300);
    log('mli', 'politics', (await panelText()).slice(0, 900));
    await shot('politics');
    await page.click('[data-pol-tab="government"]').catch(() => {});
    await sleep(200);
    await page.$('[data-reform-open]').then((b) => b && b.click());
    await sleep(300);
    log('mli', 'reform card', await page.$eval('[data-reform-card]', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '(none)'));
    await shot('politics-reform');
    await page.keyboard.press('g');
    const d0 = await game(() => window.__daulat.game.day);
    for (let m = 1; m <= 3; m++) {
      await runTo(d0 + m * 30, 4, async (txt, n) => { if (n === 1) await shot('report-1', true); });
      await page.keyboard.press('j');
      await sleep(200);
      if (m === 1) { log('mli', 'desk', (await panelText()).slice(0, 800)); await shot('desk'); }
      await h.decideDesk(0);
      await page.keyboard.press('j');
    }
    await page.keyboard.press('p');
    await sleep(300);
    log('mli', 'build panel', (await panelText()).slice(0, 700));
    await shot('build');
    await page.keyboard.press('p');
    await page.click('[data-mode="resources"]');
    await look(-2, 17, 4);
    await shot('resources');
    log('mli', 'stats after 3 months', await page.$eval('[data-stats]', (e) => e.innerText.replace(/\s+/g, ' ')));
    log('mli', 'report 3', (reports[reports.length - 1] || '').replace(/\s+/g, ' ').slice(0, 1200));
  });
}

// ------------------------------------------------------------------------------------------ 1024x640
async function small(browser) {
  await session(browser, 'small', 'indonesia', SMALL, async (h) => {
    const { page, shot, layout, clickProvince, look } = h;
    for (const [key, name] of [['j', 'desk'], ['p', 'build'], ['g', 'politics'], ['m', 'military']]) {
      await page.keyboard.press(key);
      await sleep(350);
      log('small', `layout ${name}`, await layout());
      await shot(name);
      await page.keyboard.press(key);
    }
    await look(107.6, -6.9, 7);
    await clickProvince('IDN', 'West Java');
    log('small', 'layout province', await layout());
    await shot('province');
    await page.click('[data-menu]');
    await sleep(300);
    await shot('menu');
  });
  await session(browser, 'small-rus', 'russia', SMALL, async (h) => {
    const { page, shot, layout } = h;
    await page.keyboard.press('w');
    await sleep(400);
    log('small-rus', 'layout war', await layout());
    await shot('war');
    await page.keyboard.press('w');
    await page.keyboard.press('m');
    await page.click('[data-mil-tab="strike"]');
    await sleep(400);
    log('small-rus', 'layout strike', await layout());
    await shot('strike');
  });
}

(async () => {
  const browser = await chromium.launch();
  const t = Date.now();
  if (phase === 'idn' || phase === 'all') await indonesia(browser);
  if (phase === 'rus' || phase === 'all') await russia(browser);
  if (phase === 'irn' || phase === 'all') await iran(browser);
  if (phase === 'mli' || phase === 'all') await mali(browser);
  if (phase === 'small' || phase === 'all') await small(browser);
  await browser.close();
  log(phase, 'total minutes', ((Date.now() - t) / 60000).toFixed(1));
})();
