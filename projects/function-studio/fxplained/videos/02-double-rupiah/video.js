/* 02 · Rp1 that doubles beats Rp1 million */
const fmt = (n) => 'Rp' + Math.round(n).toLocaleString('en-US');
module.exports = {
  id: 2, family: 'exp', series: 'Curriculum', title: 'Rp1 that doubles beats Rp1 million',
  idea: 'Exponential growth starts slow, then beats adding by a mile.',
  description: 'Would you take Rp1,000,000 now, or Rp1 that doubles every day for 30 days? On day 20 it still looks like a bad deal. Then exponential growth wakes up.',
  tags: ['exponential growth', 'doubling every day', 'exponential function', 'linear vs exponential', 'powers of 2'],
  vo: [
    '[[One million rupiah|Rp1,000,000]] now, or [[one rupiah|Rp1]] that doubles every day for 30 days?',
    'On day 10, the doubling money is only [[512 rupiah|Rp512]]. You feel silly.',
    'Day 20: [[524 thousand rupiah|Rp524,288]]. Still losing!',
    'Day 21: more than one million. You just won.',
    'And day 30? [[537 million rupiah|Rp537 million]]!',
    'Adding the same amount makes a straight line. Multiplying makes a curve that explodes.',
    'The rule is [[y equals 2 to the x|y = 2^x]]. The x sits up in the power. That is an exponential function.',
    'Exponential growth is slow at first, then unstoppable.'
  ],
  scenes: [
    { vo: [0, 0], name: 'The choice', story: 'Two cards: a pile of money now, or one tiny coin that doubles every day. Ori has to choose.',
      draw(c, s) {
        c.text('Which one do you take?', 540, 262, { size: 76, w: 7 });
        const pick = s.w(0, 'or', 0.4), L = 1 + 0.05 * Math.sin(s.T * 6) * (1 - pick);
        c.at(300, 640, { s: L }, () => { c.box(0, 0, 420, 560, { fill: '#1f3a2b', line: 'g', r: 44 }); for (let i = 0; i < 6; i++) c.note(-30 + (i % 2) * 60, 92 - i * 38, 205, { rot: (i % 2 ? 1 : -1) * 0.12, mark: false }); c.text('NOW', 0, -222, { size: 58, w: 7, color: 'g' }); c.text('Rp1,000,000', 0, 215, { size: 62, w: 7 }); });
        c.at(780, 640, { s: s.lerp(0.92, 1, pick) + 0.03 * Math.sin(s.T * 6) * pick }, () => { c.box(0, 0, 420, 560, { fill: '#3a3212', line: 'y', r: 44 }); c.coin(0, -20, 150 + 12 * Math.sin(s.T * 5), { t: '1' }); c.text('30 DAYS', 0, -222, { size: 58, w: 7, color: 'y' }); c.text('Rp1  × 2  daily', 0, 215, { size: 58, w: 7 }); });
        c.card('OR', 540, 640, { size: 64, w: 7, fill: '#0d0f26', line: 'w', k: s.at(0, -0.3, 0.4), px: 26, py: 16 });
        c.ori(540, 1110, 112, { mood: 'think', look: [Math.sin(s.T * 2.6), -0.6], arm: [70, null] });
      } },
    { vo: [1, 4], name: '30 days', story: 'A calendar fills up day by day while the money counter doubles. On day 21 it passes one million.', tr: 'wipe',
      draw(c, s) {
        const T = s.T, P = [[s.start(1), 1], [s.time(1, '512') + 0.1, 10], [s.start(2), 10], [s.time(2, '524'), 20], [s.start(3) - 0.05, 20], [s.start(3) + 0.35, 21], [s.start(4), 21], [s.time(4, '537'), 30]];
        let d = 1; for (let i = 0; i < P.length - 1; i++) if (T >= P[i][0]) d = s.lerp(P[i][1], P[i + 1][1], s.clamp((T - P[i][0]) / (P[i + 1][0] - P[i][0]))); const D = Math.floor(d + 1e-6), money = Math.pow(2, D - 1), win = D >= 21;
        for (let i = 2; i <= 30; i++) { let q = 0; for (let j = 0; j < P.length - 1; j++) if (i > P[j][1] && i <= P[j + 1][1]) q = P[j][0] + (P[j + 1][0] - P[j][0]) * (i - P[j][1]) / (P[j + 1][1] - P[j][1]); if (q) s.sfxAt('tick', q, 0.7); } s.sfxAt('win', s.start(3) + 0.4);
        c.text(`Day ${D}`, 540, 250, { size: 76, w: 7, color: 's' }); const pl = 1 + 0.12 * Math.max(0, 1 - (d - D) * 3) * (D > 1 ? 1 : 0); c.at(540, 372, { s: pl }, () => c.text(fmt(money), 0, 0, { size: 118, w: 7, color: win ? 'y' : 'w', fit: 900 }));
        for (let i = 1; i <= 30; i++) { const x = 200 + ((i - 1) % 6) * 136, y = 530 + Math.floor((i - 1) / 6) * 120, on = i <= D, now = i === D; c.at(x, y, { s: now ? 1.14 : 1 }, () => { c.box(0, 0, 118, 102, { r: 20, fill: on ? (i >= 21 ? '#FFC83D' : '#5f8f28') : '#1d2038', line: now ? 'w' : null, lw: 6, shadow: 0 }); c.text(String(i), 0, 0, { size: 50, w: 7, color: on && i >= 21 ? 'd' : on ? 'w' : '#6e75a8', shadow: 0 }); }); }
        const m = D >= 21 ? `{y|WINNING}` : `still under Rp1,000,000`; c.card(m, 540, 1190, { size: 58, line: win ? 'y' : 'r', px: 40, py: 16 }); if (T > s.start(3) + 0.4) c.confetti(T - s.start(3) - 0.4, 60, 540, 420);
      } },
    { vo: [5, 5], name: 'Line against curve', story: 'A graph: adding Rp50,000 a day is a straight line; doubling is a flat curve that suddenly shoots up. The camera zooms out and the line looks flat.', tr: 'zoom',
      draw(c, s) {
        c.text('{b|Adding}  vs  {a|multiplying}', 540, 268, { size: 80, w: 7 });
        const z = s.w(5, 'explodes', 1.3, 'io'), top = 2e6 * Math.pow(300, z), st = [5e5, 1e6, 5e6, 2e7, 5e7, 1e8, 2e8].find((q) => top / q < 6.5);
        const g = c.graph({ x: 180, w: 760, xr: [0, 31], yr: [0, top], y: 380, h: 760, xt: 5, yt: st, fmty: (v) => (v ? v / 1e6 + 'M' : ''), xl: 'day', yl: '', k: s.at(5, -0.1, 0.4, 'lin') });
        g.fn((x) => 50000 * x, { color: 'b', k: s.at(5, 0.1, 1.6, 'io') }); g.fn((x) => Math.pow(2, x - 1), { from: 1, to: 30, k: s.w(5, 'multiplying', 1.4, 'io'), w: 12 });
        const k1 = s.at(5, 0.9), k2 = s.w(5, 'curve'); g.label('+ Rp50,000 a day', 11, 50000 * 11, { color: 'b', size: 50, dy: -230 * (1 - z) - 70 * z, k: k1 }); if (z > 0.75) g.label('× 2 a day', 20, top * 0.62, { color: 'a', size: 62, k: s.clamp((z - 0.75) * 4) }); else if (z < 0.1) g.label('× 2 a day', 24, 2.6e5, { color: 'a', size: 50, k: k2 * (1 - s.clamp(z * 10)) });
        s.sfxAt('rise', s.time(5, 'explodes'));
      } },
    { vo: [6, 6], name: 'The rule', story: 'The formula y = 2^x, big. The 2 glows (doubling), then the x in the power glows. A little table shows 1, 2, 4, 8, 16.',
      draw(c, s) {
        c.head('The rule', 1); const px = s.w(6, 'power', 0.5); c.text(`y = 2^{{${px > 0 ? 'y' : 'w'}|x}}`, 540, 520, { size: 250, w: 7, k: s.at(6, 0, 0.5, 'back', 'pop') });
        c.arrow(840, 300, 748, 408, { color: 'y', k: px, w: 11, bend: 30 }); c.text('x = how many times it doubled', 540, 705, { size: 54, color: 's', k: s.w(6, 'sits') });
        const k0 = s.w(6, 'sits', 0.4); ['0', '1', '2', '3', '4', '5'].forEach((q, i) => { const k = s.at(6, 1.3 + i * 0.22, 0.35, 'back', 'tick'), x = 170 + i * 148; c.card(q, x, 830, { size: 56, line: 'y', k, width: 126, py: 14 }); c.text('2^{' + q + '}', x, 948, { size: 56, color: 's', k }); c.card(String(2 ** i), x, 1060, { size: 56, line: 'a', k, width: 126, py: 14 }); if (i) c.text('×2', x - 74, 1146, { size: 40, color: 'a', k }); }); void k0;
        c.text('Exponential function', 540, 1222, { size: 66, w: 7, color: 'a', k: s.w(6, 'exponential', 0.45, 'back', 'ding') });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big text with a curve that crawls and then shoots up, and Ori riding it.', draw(c, s) {
        const g = c.graph({ x: 90, y: 760, w: 900, h: 480, xr: [0, 11.6], yr: [0, 10], panel: false, grid: false, labels: false, axis: true, k: 0 }); const q = s.at(7, 0.1, 2.0, 'in'), f = (x) => 0.35 * Math.pow(1.42, x); g.fn(f, { k: q, w: 16, to: 10 }); c.ori(g.X(10 * q), g.Y(f(10 * q)) - 60, 62, { mood: q > 0.7 ? 'wow' : 'happy', bob: 0 });
        c.text('Slow at first…', 540, 340, { size: 92, w: 7, k: s.at(7, 0) }); c.text('then {a|unstoppable}', 540, 480, { size: 104, w: 7, k: s.w(7, 'then', 0.5, 'back', 'win') }); if (s.sinceW(7, 'unstoppable') > 0) c.confetti(s.sinceW(7, 'unstoppable'), 70, 540, 600);
      } }
  ]
};
