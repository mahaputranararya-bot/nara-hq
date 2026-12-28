/* 18 · Magnitude 8 is not a bit bigger than 6 */
/** seismograph trace; amp in px, x0..x1 */
function trace(c, x0, x1, y, amp, col, w = 7, k = 1, ph = 0) { const P = []; for (let x = x0; x <= x0 + (x1 - x0) * k; x += 3) { const u = (x - x0) / (x1 - x0), e = Math.exp(-Math.pow((u - 0.42) / 0.22, 2)) + 0.05; P.push([x, y + amp * e * (0.6 * Math.sin(x * 0.12 + ph) + 0.4 * Math.sin(x * 0.29 + 1 + ph * 1.7))]); } if (P.length > 1) c.path(P, { color: col, w }); }
module.exports = {
  id: 18, family: 'log', series: 'Curiosity', title: 'Magnitude 8 is not a bit bigger than 6',
  idea: 'On a log scale, every step means × 10.',
  description: 'Each step on the magnitude scale means ground waves 10 times bigger and about 32 times more energy. So magnitude 8 makes waves 100 times bigger than magnitude 6, with about 1,000 times more energy. That is a logarithm at work.',
  tags: ['earthquake magnitude', 'logarithm', 'log scale', 'richter scale math', 'powers of 10'],
  vo: [
    'Magnitude 8 is not a little stronger than magnitude 6. It is a monster!',
    'Every step up means the ground waves are 10 times bigger.',
    'So from 6 to 7: 10 times. From 7 to 8: 10 times again.',
    '10 times 10 is 100. The waves are 100 times bigger!',
    'And the energy? Each step is about 32 times more. Two steps: 1,000 times!',
    'Why use such a strange scale? Because the real numbers are too big to draw.',
    'A logarithm squeezes them. The log of 10 is 1. The log of 100 is 2. The log of 1,000 is 3.',
    'So on a log scale, one small step is a giant jump.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Not a little', story: 'Two seismograph lines: magnitude 6 is almost flat, magnitude 8 fills the screen and shakes it.',
      draw(c, s) {
        const m = s.w(0, 'monster', 0.4, 'back', 'boom'), sh = Math.sin(s.T * 70) * (m > 0 ? 9 * Math.max(0, 1 - s.sinceW(0, 'monster') / 1.2) : 3); c.at(sh, 0, () => { c.text('6 vs {a|8}', 540, 262, { size: 150, w: 7 }); c.box(540, 480, 940, 170, { fill: '#181b40', r: 26 }); c.text('6', 130, 480, { size: 96, w: 7 }); trace(c, 190, 990, 480, 2.25, 'w', 6, 1, s.T * 6); c.box(540, 860, 940, 520, { fill: '#181b40', r: 26 }); trace(c, 190, 990, 860, 225, 'a', 9, s.clamp(s.T / 1.1 + 0.25), s.T * 6); c.text('8', 130, 860, { size: 96, w: 7, color: 'a', ol: 8 }); }); s.sfxAt('buzz', 0.1); c.text('real size difference', 540, 1180, { size: 60, w: 6, color: 's', k: s.at(0, 0.6) });
      } },
    { vo: [1, 3], name: 'Times ten, twice', story: 'Three rulers for magnitude 6, 7, 8. The bar for 7 is 10 times longer than for 6; the camera zooms out and 8 is 10 times longer again.', tr: 'wipe',
      draw(c, s) {
        const z = s.w(2, '8', 1.0, 'io', 'whoosh'), u = s.lerp(70, 7.4, z), k7 = s.w(1, '10', 0.8, 'io', 'rise') || (s.on(2, 9) ? 1 : 0), k8 = s.w(2, '8', 1.3, 'io'), X = c.x, t = s.w(3, '100', 0.45, 'back', 'boom'); c.text(t > 0 ? '10 × 10 = {a|100 ×}' : 'One step = {a|× 10}', 540, 262, { size: 104, w: 7, k: t > 0 ? t : 1 }); [['6', 1, 's', 1], ['7', 10, 'y', k7], ['8', 100, 'a', k8]].forEach(([l, v, q, k], i) => { const y = 460 + i * 240; c.text('magnitude ' + l, 130, y - 82, { size: 56, w: 7, align: 'left', color: q, k: i === 2 ? s.w(2, '8', 0.3) : 1 }); if (k > 0) { X.fillStyle = c.col(q); X.beginPath(); X.roundRect(130, y - 45, Math.max(6, v * u * k), 96, Math.min(16, v * u * k / 2)); X.fill(); } });
        [['× 10', 590, s.w(2, '10', 0.4, 'back', 'pop')], ['× 10', 830, s.w(2, '10#2', 0.4, 'back', 'pop')]].forEach(([l, y, k]) => { if (k > 0) { c.text(l, 840, y, { size: 78, w: 7, k, ol: 8 }); } }); c.text('size of the ground waves', 540, 1190, { size: 54, w: 6, color: 's' });
      } },
    { vo: [4, 4], name: 'Energy', story: 'Three balls of energy grow: 1, 32, 1,000. Each step × 32.', tr: 'zoom',
      draw(c, s) {
        c.text('Energy: {o|× 32} per step', 540, 262, { size: 88, w: 7, k: s.at(4, 0) }); const a = s.w(4, '32', 0.5, 'back', 'pop'), b = s.w(4, '1,000', 0.6, 'back', 'boom'), r = 9.2, B = (x, y, R, k, t, l) => { if (k <= 0) return; c.at(x, y, { s: k }, () => { c.glow(0, 0, R * 1.5, 'o', 0.35); const g = c.x.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R); g.addColorStop(0, '#FFE08A'); g.addColorStop(1, '#FF6A3D'); c.x.fillStyle = g; c.x.beginPath(); c.x.arc(0, 0, R, 0, 7); c.x.fill(); }); void t; void l; }; B(110, 760, r, 1); B(290, 760, r * Math.sqrt(32), a); B(710, 720, r * Math.sqrt(1000), b); [['6', 110, 1], ['7', 290, a], ['8', 710, b]].forEach(([t, x, k]) => c.text(t, x, 1080, { size: 90, w: 7, k })); c.text('× 1,000', 710, 720, { size: 120, w: 7, ol: 12, k: b }); c.text('32 × 32 ≈ 1,000', 540, 1200, { size: 76, w: 7, color: 'y', k: b }); c.text('area = energy', 215, 560, { size: 44, color: 's', k: a });
      } },
    { vo: [5, 6], name: 'The squeeze', story: 'A normal ruler where 10 and 100 are stuck at the left. A press squeezes it into a log ruler with equal steps 1, 10, 100, 1,000.', tr: 'slide',
      draw(c, s) {
        const q = s.w(6, 'squeezes', 1.0, 'io', 'whoosh'), V = [1, 10, 100, 1000], x0 = 130, W = 800; c.text(q > 0 ? 'Log ruler: equal steps' : 'Normal ruler: no space!', 540, 262, { size: 80, w: 7 }); const px = (v) => s.lerp(x0 + W * v / 1000, x0 + W * Math.log10(v) / 3, q); c.line(x0 - 20, 640, x0 + W + 20, 640, { w: 12, color: '#8d95dd' }); V.forEach((v, i) => { const x = px(v), up = q > 0.5 ? 0 : i; c.circle(x, 640, 20, { fill: ['s', 'y', 'o', 'a'][i], line: '#fff', lw: 4 }); c.text(v.toLocaleString('en-US'), s.lerp([110, 160, 260, 930][i], x, q), s.lerp([740, 540, 740, 740][i], 560, q), { size: s.lerp(56, 72, q), w: 7, color: ['s', 'y', 'o', 'a'][i] }); void up; });
        for (let i = 0; i < 3; i++) { const L = ['10', '100', '1,000'][i], k = s.w(6, L, 0.35, 'back', ['pop', 'pop', 'ding'][i]); c.card(`log ${L} = {a|${i + 1}}`, 540, 830 + i * 145, { size: 78, w: 7, line: 'a', k, px: 40, py: 16, width: 560 }); if (k > 0) c.text(String(i + 1), px(V[i + 1]), 724, { size: 64, w: 7, color: 'w', k }); } if (!s.on(6)) { c.ori(540, 980, 130, { mood: 'dizzy' }); }
      } },
    { vo: [7, 7], name: 'Remember this', story: 'A small stair step for Ori becomes a giant jump. Text: +1 step = × 10.', draw(c, s) { c.punch(s, 7, '{a|+1} step = {y|× 10}', { size: 124, y: 500, small: 'That is how a log scale works.', sy: 760, ss: 62, mood: 'wow' }); } }
  ]
};
