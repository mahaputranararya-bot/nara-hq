/* 09 · The most expensive minute */
const fee = (m) => 3000 * Math.ceil(m / 60), rp = (n) => 'Rp' + n.toLocaleString('en-US');
function gate(c, x, y, open) { const X = c.x; X.fillStyle = '#4a4f86'; X.beginPath(); X.roundRect(x - 34, y - 150, 68, 150, 10); X.fill(); X.fillStyle = '#FFC83D'; X.fillRect(x - 34, y - 120, 68, 18); c.at(x, y - 118, { r: -open * 1.25 }, () => { for (let i = 0; i < 7; i++) { X.fillStyle = i % 2 ? '#ffffff' : '#FF5C72'; X.fillRect(-i * 62 - 62, -13, 62, 26); } }); }
module.exports = {
  id: 9, family: 'piece', series: 'Curiosity', title: 'The most expensive minute in the mall',
  idea: 'A step function stays flat, then jumps.',
  description: 'Rp3,000 for every hour you start. 60 minutes costs Rp3,000, 61 minutes costs Rp6,000. The graph looks like stairs, so it is called a step function. (The parking price is an example. Check the sign at your mall!)',
  tags: ['step function', 'piecewise function', 'ceiling function', 'open circle closed circle', 'parking fee math'],
  vo: [
    'This one minute costs you [[three thousand rupiah|Rp3,000]].',
    'The mall charges [[three thousand|Rp3,000]] for every hour you start.',
    'Stay 5 minutes, pay [[three thousand|3,000]]. Stay 60 minutes, still [[three thousand|3,000]].',
    'But stay 61 minutes, and you pay [[six thousand|6,000]]. You started a new hour!',
    'The graph looks like stairs. It is called a step function.',
    'At exactly 60 minutes, the filled dot says: you pay the lower price.',
    'The open dot says: not included. One second later, the price jumps up.',
    'So look at the clock before you buy one more snack.'
  ],
  scenes: [
    { vo: [0, 0], name: 'One minute', story: 'A parking exit. The timer turns from 60:00 to 61:00 and the price jumps from Rp3,000 to Rp6,000. The gate stays closed.',
      draw(c, s) {
        const T = s.T, sec = Math.floor(s.clamp(T / 1.5) * 60), late = T > 1.5, X = c.x, sh = late ? Math.sin(T * 60) * 14 * Math.exp(-(T - 1.5) * 5) : 0; X.fillStyle = '#2a2d55'; X.fillRect(0, 1170, 1080, 750); for (let i = 0; i < 5; i++) { X.fillStyle = '#5b60a0'; X.fillRect(40 + i * 230, 1250, 130, 14); }
        c.at(540 + sh, 520, () => { c.box(0, 0, 860, 520, { fill: '#0a0c20', line: late ? 'r' : 'g', lw: 12, r: 44 }); c.text('PARKING TIME', 0, -190, { size: 54, w: 7, color: 's' }); c.text(`${late ? 61 : 60}:${late ? '00' : String(sec).padStart(2, '0')}`, 0, -60, { size: 190, w: 7, color: late ? 'r' : 'g' }); c.text(late ? 'Rp6,000' : 'Rp3,000', 0, 140, { size: 140, w: 7, color: late ? 'y' : 'w' }); });
        for (let i = 0; i < 5; i++) s.sfxAt('tick', i * 0.3); s.sfxAt('buzz', 1.5); c.car(300, 1070, 380, { mark: false }); gate(c, 930, 1170, 0); if (late) c.text('+ Rp3,000!', 760, 880, { size: 84, w: 7, color: 'r', k: s.E.back(s.clamp((T - 1.6) / 0.3)), r: -0.06, ol: 8 });
      } },
    { vo: [1, 3], name: 'Hours are blocks', story: 'A bar of hour blocks. A marker moves to 5, 60 and 61 minutes. Each new block that lights up adds Rp3,000.', tr: 'wipe',
      draw(c, s) {
        c.text('{y|Rp3,000} per hour you start', 540, 268, { size: 70, w: 7, k: 1 }); const P = [[s.time(2, '5'), 0], [s.time(2, '5') + 0.4, 5], [s.time(2, '60') - 0.1, 5], [s.time(2, '60') + 0.5, 60], [s.time(3, '61'), 60], [s.time(3, '61') + 0.25, 61]]; let m = 0; for (let i = 0; i < P.length - 1; i++) if (s.T >= P[i][0]) m = s.lerp(P[i][1], P[i + 1][1], s.clamp((s.T - P[i][0]) / (P[i + 1][0] - P[i][0]))); const M = Math.round(m), n = Math.ceil(m / 60 - 1e-9), show = s.T >= P[0][0];
        const x0 = 120, W = 280, y = 640; [0, 1, 2].forEach((i) => { const on = i < n, k = s.at(1, 0.1 + i * 0.15, 0.4, 'back', 'tick'); c.at(x0 + W * i + W / 2, y, { s: (on && s.T - (i ? P[5][0] : P[1][0]) < 0.4 ? 1.08 : 1) * k }, () => { c.box(0, 0, W - 16, 200, { fill: on ? 'a' : '#23264f', r: 26, line: on ? 'w' : '#4a4f86', lw: 6 }); c.text(`hour ${i + 1}`, 0, -40, { size: 58, w: 7, color: on ? 'd' : 's', shadow: 0 }); c.text(on ? '+3,000' : '', 0, 38, { size: 58, w: 7, color: 'd', shadow: 0 }); }); });
        if (show) { const xx = x0 + W * m / 60; c.line(xx, y - 145, xx, y + 145, { color: 'y', w: 9 }); c.poly([[xx - 26, y - 170], [xx + 26, y - 170], [xx, y - 128]], { fill: 'y' }); c.text(`{y|${M} min}`, s.clamp(xx, 200, 880), y - 222, { size: 76, w: 7 }); } s.sfxAt('pop', P[1][0]); s.sfxAt('pop', P[3][0]); s.sfxAt('buzz', P[5][0]);
        if (show) c.at(540, 960, { s: 1 }, () => c.card(`You pay {${n > 1 ? 'r' : 'g'}|${rp(3000 * Math.max(1, n))}}`, 0, 0, { size: 96, w: 7, line: n > 1 ? 'r' : 'g', px: 50, py: 30 })); c.text('new hour!', 540, 1150, { size: 84, w: 7, color: 'r', k: s.w(3, 'new', 0.4) });
      } },
    { vo: [4, 6], name: 'Stairs', story: 'The graph of price against minutes: flat steps that jump at 60, 120 and 180 minutes. The filled and open dots at 60 minutes light up.', tr: 'zoom',
      draw(c, s) {
        c.text(s.on(5) ? 'What happens at {y|60}?' : 'A {a|step function}', 540, 262, { size: 84, w: 7, k: s.on(5) ? s.at(5, 0, 0.35) : 1 }); const z = s.at(5, 0, 0.9, 'io'), g = c.graph({ x: 150, w: 800, xr: [s.lerp(-24, 12, z), s.lerp(250, 118, z)], yr: [s.lerp(-1100, 700, z), s.lerp(14200, 8300, z)], y: 350, h: 760, axis: false, xt: z > 0.5 ? 20 : 60, yt: 3000, fmty: (v) => (v && z < 0.5 ? v / 1000 + 'k' : ''), xl: 'minutes', yl: 'Rp', k: s.at(4, -0.1, 0.4, 'lin') });
        [0, 1, 2, 3].forEach((i) => { const k = s.E.out(s.clamp((s.since(4) - 0.25 - i * 0.35) / 0.35)); if (k <= 0) return; s.sfx('pop', 4, 0.25 + i * 0.35); g.seg(i * 60, fee(i * 60 + 1), i * 60 + 60 * k, fee(i * 60 + 1), { color: 'a', w: 14 }); g.pt(i * 60, fee(i * 60 + 1), { open: true, k, r: 16 }); if (k > 0.95) g.pt((i + 1) * 60, fee(i * 60 + 1), { k: 1, r: 16 }); });
        const a = s.w(5, 'filled', 0.4, 'back', 'ding'), b = s.w(6, 'open', 0.4, 'back', 'pop'); if (a > 0) { c.ping(g.X(60), g.Y(3000), s.clamp(s.sinceW(5, 'filled') % 1.1), 'g', 90); g.pt(60, 3000, { color: 'g', r: 25, k: a }); g.label('{g|yes: Rp3,000}', 66, 3000, { size: 56, w: 7, k: a, align: 'left', dx: 24 }); } if (b > 0) { c.ping(g.X(60), g.Y(6000), s.clamp(s.sinceW(6, 'open') % 1.1), 'r', 90); g.pt(60, 6000, { color: 'r', r: 25, open: true, k: b }); g.label('{r|not included}', 54, 6000, { size: 50, w: 7, k: b, align: 'right', dx: -24 }); }
        const j = s.w(6, 'jumps', 0.5, 'out', 'rise'); if (j > 0) c.arrow(g.X(60), g.Y(3000) - 34, g.X(60), g.Y(6000) + 34, { color: 'y', k: j, w: 11 }); c.text('● included    ○ not included', 540, 1200, { size: 52, w: 6, color: 's', k: s.at(5, 0.2) });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Ori runs past a snack machine to the car. Text: 1 minute late = a whole hour more.', draw(c, s) {
        c.text('1 minute late\n= {a|1 more hour}', 540, 400, { size: 118, w: 7, k: s.at(7, 0, 0.45, 'back', 'win') }); const q = s.clamp(s.since(7) / 3), x = s.lerp(120, 720, s.E.io(q)); c.x.fillStyle = '#2a2d55'; c.x.fillRect(0, 1190, 1080, 730); c.car(850, 1105, 330, { mark: false, color: 'b' }); c.chips(200, 1080, 170, { mark: false }); c.ori(x, 1090 - Math.abs(Math.sin(s.T * 9)) * 50 * (1 - q), 92, { mood: q > 0.9 ? 'laugh' : 'wow', tilt: 0.12 * (1 - q), arm: [30, 60], bob: 0 }); c.clock(540, 760, 260, { h: 1, m: 0, k: s.at(7, 0.15), mark: false, color: 'y' });
      } }
  ]
};
