/* 17 · 10% off, then 10% up */
const rp = (v) => 'Rp' + Math.round(v).toLocaleString('en-US');
module.exports = {
  id: 17, family: 'lin', series: 'Break the Model', title: '10% off, then 10% up. Not the same price!',
  idea: 'Percent changes multiply, they don’t add. The second 10% is taken from a smaller number.',
  description: 'A Rp100,000 shoe gets 10% off and then goes up 10%. The new price is Rp99,000, not Rp100,000, because 0.9 × 1.1 = 0.99. Two linear functions in a row make one new linear function.',
  tags: ['percent trick', 'composite functions', 'linear function', 'discount math', 'percentage increase and decrease'],
  vo: [
    'Price down [[10 percent|10%]], then up [[10 percent|10%]]. You do not get the same price!',
    'These shoes cost [[100 thousand rupiah|Rp100,000]]. Take off [[10 percent|10%]]: [[90 thousand|90,000]].',
    'Now add [[10 percent|10%]]. But [[10 percent|10%]] of what? Of [[90 thousand|90,000]], so only [[9 thousand|9,000]].',
    'We land on [[99 thousand|99,000]]. One thousand is gone!',
    'Down [[10 percent|10%]] means times 0.9. Up [[10 percent|10%]] means times 1.1. Together: times 0.99.',
    'With [[50 percent|50%]] it is much worse. 100 goes down to 50, then up to only 75!',
    'On a graph, the new price line always stays below the old one.',
    'So never add percents. Multiply them.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Not the same', story: 'Two shoes with price tags. The left says before, the right after −10% and +10%. The = sign turns into ≠.',
      draw(c, s) {
        const b = Math.sin(s.T * 4) * 10; c.text('Same price again?', 540, 262, { size: 100, w: 7 }); c.shoe(250, 540 + b, 330, { rot: -0.1 }); c.shoe(830, 540 - b, 330, { rot: 0.1, color: 'b' }); const k = s.w(0, 'not', 0.35, 'back', 'buzz'); c.text(k > 0 ? '{r|≠}' : '=', 540, 540, { size: 190, w: 7, s: 1 + 0.25 * Math.sin(Math.min(1, k) * Math.PI) }); c.card('before', 250, 740, { size: 60, w: 6, line: 's' }); c.card('after', 830, 740, { size: 60, w: 6, line: 's' }); c.arrow(330, 850, 330, 1040, { color: 'g', w: 26, k: Math.max(0.5, s.at(0, 0.0, 0.3, 'out', 'pop')) }); c.text('{g|−10%}', 330, 1120, { size: 120, w: 7 }); c.arrow(750, 1040, 750, 850, { color: 'r', w: 26, k: s.w(0, 'up', 0.35, 'out', 'pop') }); c.text('{r|+10%}', 750, 1120, { size: 120, w: 7, k: s.w(0, 'up', 0.35, 'back') });
      } },
    { vo: [1, 3], name: 'Follow the money', story: 'A price bar: 100,000 shrinks to 90,000, then grows by only 9,000 and stops at 99,000, just under the starting line.', tr: 'wipe',
      draw(c, s) {
        const a = s.w(1, '90,000', 0.6, 'io', 'whoosh'), b = s.w(2, '9,000', 0.7, 'io', 'rise'), p = 100000 - 10000 * a + 9000 * b, X = c.x, H = (v) => v / 100000 * 560, y0 = 1090; c.text(rp(p), 540, 262, { size: 130, w: 7, color: b > 0 ? 'y' : a > 0 ? 'g' : 'w' }); X.fillStyle = '#23264f'; X.beginPath(); X.roundRect(120, y0 - 560, 250, 560, 22); X.fill(); X.fillStyle = '#6FB7FF'; X.beginPath(); X.roundRect(120, y0 - H(90000) - (a < 1 ? H(p) - H(90000) : 0), 250, H(90000) + (a < 1 ? H(p) - H(90000) : 0), 22); X.fill(); if (b > 0) { X.fillStyle = '#FF5C72'; X.beginPath(); X.roundRect(120, y0 - H(p), 250, H(p) - H(90000) + 12, [18, 18, 0, 0]); X.fill(); } c.line(90, y0 - 560, 940, y0 - 560, { color: 'w', w: 6, dash: [20, 14] }); c.text('start: 100,000', 940, y0 - 612, { size: 52, w: 6, align: 'right', color: 's' });
        c.card('10% of 100,000 = {g|10,000}', 670, 640, { size: 46, w: 6, line: 'g', k: s.w(1, '90,000', 0.4, 'back', 'pop'), px: 22, py: 18 }); c.card('10% of {y|90,000} = {r|9,000}', 670, 800, { size: 46, w: 6, line: 'r', k: s.w(2, '90,000', 0.4, 'back', 'pop'), px: 22, py: 18 }); c.text('{y|1,000} is gone!', 680, 955, { size: 74, w: 7, k: s.w(3, 'one', 0.4, 'back', 'buzz') }); c.ori(680, 1155, 80, { mood: s.on(3) ? 'dizzy' : 'think', k: s.at(1, 0.3) });
      } },
    { vo: [4, 4], name: 'Two machines', story: 'Two machines in a row: × 0.9 and × 1.1. They join into one machine: × 0.99.', tr: 'slide',
      draw(c, s) {
        const j = s.w(4, 'together', 0.7, 'io', 'whoosh'); c.text(j > 0.5 ? 'Really: {y|1% off}' : 'Percents are machines', 540, 262, { size: 84, w: 7 }); if (j < 1) { c.fade(1 - j, () => { c.machine(280 + 250 * j, 560, 330, { label: '× 0.9', on: 1, ls: 26, k: s.w(4, '0.9', 0.4, 'back', 'pop') || 0.001 }); c.machine(800 - 250 * j, 560, 330, { label: '× 1.1', on: 1, ls: 26, color: 'r', k: s.w(4, '1.1', 0.4, 'back', 'pop') || 0.001 }); }); c.fade(1 - j, () => { c.text('−10%', 280, 800, { size: 76, w: 7, color: 'g', k: s.w(4, '0.9', 0.4) }); c.text('+10%', 800, 800, { size: 76, w: 7, color: 'r', k: s.w(4, '1.1', 0.4) }); }); } if (j > 0) c.fade(j, () => c.machine(540, 610, 470, { label: '× 0.99', on: 0, ls: 24, color: 'y' })); c.text('0.9 × 1.1 = {y|0.99}', 540, 990, { size: 112, w: 7, k: s.w(4, '0.99', 0.45, 'back', 'ding') }); c.text('f(x) = 0.99x', 540, 1170, { size: 84, w: 7, color: 'a', k: s.w(4, '0.99', 0.4, 'back', null, 0.3) });
      } },
    { vo: [5, 6], name: 'It gets worse', story: 'Bars for the 50% version: 100, 50, 75. Then the graph: y = x on top, y = 0.75x and y = 0.99x below.', tr: 'zoom',
      draw(c, s) {
        if (!s.on(6)) { c.text('{g|−50%} then {r|+50%}', 540, 262, { size: 100, w: 7 }); const y0 = 1080; [[230, 100, '100', 's', s.w(5, '100', 0.4, 'back', 'pop')], [540, 50, '50', 'g', s.w(5, '50', 0.4, 'back', 'pop')], [850, 75, '75', 'y', s.w(5, '75', 0.5, 'back', 'ding')]].forEach(([x, v, t, q, k]) => { if (k <= 0) return; const h = v * 6 * k; c.x.fillStyle = c.col(q); c.x.beginPath(); c.x.roundRect(x - 100, y0 - h, 200, h, 20); c.x.fill(); c.text(t, x, y0 - h - 56, { size: 92, w: 7, k }); }); c.line(100, y0 - 600, 980, y0 - 600, { w: 5, color: 'w', dash: [20, 14] }); c.text('× 0.5', 385, 1160, { size: 62, w: 7, color: 'g', k: s.w(5, '50', 0.4) }); c.text('× 1.5', 695, 1160, { size: 62, w: 7, color: 'r', k: s.w(5, '75', 0.4) }); }
        else { c.text('New price vs old price', 540, 262, { size: 80, w: 7 }); const g = c.graph({ xr: [0, 105], yr: [0, 105], x: 140, w: 800, y: 350, h: 800, xt: 25, yt: 25, xl: 'old price', yl: 'new price' }), k = s.at(6, 0.2, 0.9, 'io', 'rise'); g.fn((x) => x, { from: 0, color: 's', w: 8, dash: [22, 14], k: s.at(6, 0, 0.5) }); g.fn((x) => 0.99 * x, { from: 0, color: 't', w: 9, k }); g.fn((x) => 0.75 * x, { from: 0, color: 'y', w: 12, k }); g.label('{s|no change}', 47, 72, { size: 54, w: 6, k }); g.label('{y|50% trick: 0.75x}', 72, 19, { size: 58, w: 7, k }); c.text('10% trick: 0.99x, just below the line', 540, 1205, { size: 50, w: 6, color: 't', k: s.w(6, 'below', 0.4) }); }
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big text: don’t add percents, multiply them.', draw(c, s) { c.punch(s, 7, 'Don’t {r|add} percents.\n{a|Multiply} them.', { size: 104, y: 480, small: '0.9 × 1.1 = 0.99', sy: 800, ss: 84 }); } }
  ]
};
