// Rework 11 play-check (sound). Renders every music mood and all effects offline (OfflineAudioContext) and
// checks levels (quiet, no clipping); main menu Sound switch; Indonesia: first click starts the AudioContext,
// the game menu shows the volume sliders (gains change, saved in localStorage), Shift+M mutes and unmutes,
// the monthly report turns a page; Russia at war: war music, and battle / strike cues fire for the player.
// 1366x768. No console errors.
//
// Usage (from the game folder):
//   npm run build && npx vite preview --port 4173 &
//   NODE_PATH="$(npm root -g)" node scripts/smoke-rework20.cjs http://localhost:4173 ../screenshots

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const url = process.argv[2] || 'http://localhost:4173';
const outDir = path.resolve(process.argv[3] || '../screenshots');
fs.mkdirSync(outDir, { recursive: true });
const problems = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(browser, tag) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.addInitScript(() => {
    localStorage.setItem('daulat.autoSlow', '0');
    localStorage.setItem('daulat.reportPause', '0');
  });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.waitForSelector('.menu-panel', { timeout: 60000 });
  await sleep(1500);
  return { page, errors, tag };
}

const shot = async (page, name) => {
  await page.screenshot({ path: path.join(outDir, `rework-20-${name}.png`) });
  console.log('saved', `rework-20-${name}.png`);
};
const status = (page) => page.evaluate(() => window.__daulatAudio.status());
const modalOpen = (page) => page.evaluate(() => !document.querySelector('.modal-wrap')?.classList.contains('hidden'));
async function clearModal(page) {
  for (let k = 0; k < 5; k++) {
    if (!(await modalOpen(page))) return;
    const opt = await page.$('.modal-wrap [data-option]');
    if (opt) await opt.click();
    else await page.keyboard.press('Escape');
    await sleep(150);
  }
}
async function startAs(page, country) {
  await page.click('[data-action="new"]');
  await page.waitForSelector('.picker-panel');
  await page.fill('.search', country);
  await page.press('.search', 'Enter');
  await page.waitForSelector('.details-panel:not(.hidden)');
  await page.click('[data-start]');
  await page.waitForSelector('.topbar');
  await page.waitForFunction(() => window.__daulat && !window.__daulat.map.isAnimating());
  await sleep(400);
  await page.keyboard.press('Escape');
  await clearModal(page);
}
async function runDays(page, days, speed = 4) {
  const start = await page.evaluate(() => window.__daulat.game.day);
  await page.keyboard.press(`Digit${speed}`);
  if (await page.evaluate(() => window.__daulat.clock.paused)) await page.keyboard.press('Space');
  const t0 = Date.now();
  for (;;) {
    const st = await page.evaluate(() => ({ day: window.__daulat.game.day, paused: window.__daulat.clock.paused }));
    if (await modalOpen(page)) await clearModal(page);
    else if (st.day >= start + days) break;
    else if (st.paused) await page.keyboard.press('Space');
    if (Date.now() - t0 > 240000) {
      problems.push(`run timed out at day ${st.day}`);
      break;
    }
    await sleep(80);
  }
  if (!(await page.evaluate(() => window.__daulat.clock.paused))) await page.keyboard.press('Space');
  await clearModal(page);
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

  // 1. Listen-check: render each mood (and all effects) offline at full volume and measure.
  {
    const { page, errors } = await open(browser, 'render');
    const moods = [['menu', 0], ['peace', 0], ['peace', 1], ['peace', 2], ['tension', 0], ['war', 0], ['crisis', 0]];
    for (const [m, v] of moods) {
      const r = await page.evaluate(([m, v]) => window.__daulatAudio.renderCheck(m, 12, [], v), [m, v]);
      console.log(`render ${m}${v ? ' ' + v : ''}: peak ${r.peakDb.toFixed(1)} dBFS, rms ${r.rmsDb.toFixed(1)} dBFS, clipped ${r.clipped}`);
      if (r.clipped > 0 || r.peak > 0.9) problems.push(`${m} ${v}: too loud (peak ${r.peak.toFixed(2)})`);
      if (r.rmsDb > -16 || r.rmsDb < -48) problems.push(`${m} ${v}: level out of range (rms ${r.rmsDb.toFixed(1)} dB)`);
    }
    const fx = await page.evaluate(() => window.__daulatAudio.renderCheck('peace', 16, ['click', 'confirm', 'desk', 'desk_urgent', 'page', 'building', 'battle_won', 'battle_lost', 'strike', 'sting_election', 'sting_upheaval']));
    console.log(`render effects over peace: peak ${fx.peakDb.toFixed(1)} dBFS, rms ${fx.rmsDb.toFixed(1)} dBFS, clipped ${fx.clipped}`);
    if (fx.clipped > 0 || fx.peak > 0.95) problems.push(`effects: too loud (peak ${fx.peak.toFixed(2)})`);
    // Main menu: the Sound switch; first click starts the menu music.
    const before = await status(page);
    if (before.ctx !== 'none') problems.push(`AudioContext made before any click (${before.ctx})`);
    await page.mouse.click(1200, 700);
    await sleep(1500);
    let s = await status(page);
    console.log('menu after click:', JSON.stringify(s));
    if (s.ctx !== 'running' || s.playing !== 'menu') problems.push(`menu music not running (${s.ctx}, ${s.playing})`);
    const label = await page.$eval('[data-menu-sound]', (e) => e.innerText.replace(/\s+/g, ' '));
    if (!/Sound\s*On/i.test(label)) problems.push(`menu Sound button says "${label}"`);
    await page.click('[data-menu-sound]');
    await sleep(200);
    const off = await page.$eval('[data-menu-sound]', (e) => e.innerText.replace(/\s+/g, ' '));
    await shot(page, 'menu-sound-off');
    if (!/Off/i.test(off) || (await status(page)).on) problems.push('menu Sound switch did not turn sound off');
    await page.click('[data-menu-sound]');
    await sleep(200);
    if (!(await status(page)).on) problems.push('menu Sound switch did not turn sound back on');
    await page.click('[data-action="credits"]');
    await sleep(300);
    const cred = await page.$eval('.modal', (e) => e.innerText);
    if (!/original, made in code/.test(cred)) problems.push('credits: no sound line');
    await page.keyboard.press('Escape');
    if (errors.length) problems.push(...errors.map((e) => `render console: ${e}`));
    await page.close();
  }

  // 2. Indonesia: sliders, Shift+M, page turn.
  {
    const { page, errors } = await open(browser, 'indonesia');
    await startAs(page, 'indonesia');
    await sleep(2500);
    let s = await status(page);
    console.log('indonesia:', JSON.stringify(s));
    if (s.ctx !== 'running') problems.push(`indonesia: AudioContext ${s.ctx}`);
    if (!['peace', 'tension', 'crisis'].includes(s.mood)) problems.push(`indonesia: mood ${s.mood}`);
    await page.click('[data-menu]');
    await sleep(300);
    const g0 = (await status(page)).gains;
    await page.$eval('[data-vol="music"]', (e) => {
      e.value = '20';
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.$eval('[data-vol="effects"]', (e) => {
      e.value = '90';
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await sleep(400);
    const g1 = (await status(page)).gains;
    console.log('gains before', JSON.stringify(g0), 'after', JSON.stringify(g1));
    if (Math.abs(g1.music - 0.2) > 0.02 || Math.abs(g1.effects - 0.9) > 0.02) problems.push('indonesia: sliders did not change the gains');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daulat.audio')));
    if (!saved || Math.abs(saved.music - 0.2) > 0.01) problems.push('indonesia: volume not saved');
    await shot(page, 'indonesia-menu-sliders');
    await page.click('[data-resume]');
    await page.keyboard.press('Shift+KeyM');
    await sleep(500);
    s = await status(page);
    const offCls = await page.$eval('[data-sound]', (e) => e.classList.contains('off'));
    console.log('after Shift+M:', JSON.stringify(s), 'speaker off:', offCls);
    if (s.on || !offCls || s.gains.master > 0.01) problems.push('indonesia: Shift+M did not mute');
    if (await page.$('.side-panel:not(.hidden)')) problems.push('indonesia: Shift+M opened a panel');
    await page.hover('[data-sound]');
    await sleep(300);
    await shot(page, 'indonesia-muted');
    await page.click('[data-sound]');
    await sleep(500);
    s = await status(page);
    if (!s.on || s.gains.master < 0.5) problems.push('indonesia: speaker button did not unmute');
    await runDays(page, 33);
    const cues = await page.evaluate(() => window.__daulatAudio.log.map((x) => x.cue + (x.passed ? '' : '(skip)')));
    console.log('indonesia cues:', cues.join(' '));
    if (!cues.includes('page')) problems.push('indonesia: no page-turn cue at the monthly report');
    if (!cues.includes('click')) problems.push('indonesia: no click cue');
    if (errors.length) problems.push(...errors.map((e) => `indonesia console: ${e}`));
    await page.close();
  }

  // 3. Russia at war: war music, battle and strike cues for the player only.
  {
    const { page, errors } = await open(browser, 'russia');
    await startAs(page, 'russia');
    await sleep(2500);
    let s = await status(page);
    console.log('russia:', JSON.stringify(s));
    if (s.mood !== 'war' || s.playing !== 'war') problems.push(`russia: mood ${s.mood}, playing ${s.playing}`);
    const seq0 = await page.evaluate(() => ({ b: window.__daulat.game.military.logSeq ?? 0, m: window.__daulat.game.missiles?.seq ?? 0 }));
    await runDays(page, 21, 4);
    const res = await page.evaluate((seq0) => {
      const g = window.__daulat.game;
      const me = g.player;
      return {
        battles: (g.military.log ?? []).filter((b) => b.seq > seq0.b && (b.winner === me || b.loser === me)).length,
        strikesOnMe: (g.missiles?.log ?? []).filter((r) => r.seq > seq0.m && r.target === me).length,
        log: window.__daulatAudio.log.map((x) => ({ cue: x.cue, passed: x.passed })),
        phrases: window.__daulatAudio.phrases.map((p) => p.mood),
      };
    }, seq0);
    const passed = res.log.filter((x) => x.passed).map((x) => x.cue);
    const skipped = res.log.filter((x) => !x.passed).length;
    console.log(`russia: ${res.battles} own battles, ${res.strikesOnMe} strikes on Russia; cues played: ${passed.join(' ')}; skipped by the rate limit: ${skipped}; phrases: ${res.phrases.join(' ')}`);
    if (res.battles > 0 && !passed.some((c) => c === 'battle_won' || c === 'battle_lost')) problems.push('russia: battles but no battle cue');
    if (res.strikesOnMe > 0 && !res.log.some((x) => x.cue === 'strike')) problems.push('russia: strikes on Russia but no strike cue');
    if (res.battles === 0) problems.push('russia: no battles in 3 weeks (check the test)');
    await page.click('[data-menu]');
    await sleep(300);
    await shot(page, 'russia-war-menu');
    if (errors.length) problems.push(...errors.map((e) => `russia console: ${e}`));
    await page.close();
  }

  await browser.close();
  if (problems.length) {
    console.log('PROBLEMS:\n' + problems.join('\n'));
    process.exit(1);
  }
  console.log('OK');
})();
