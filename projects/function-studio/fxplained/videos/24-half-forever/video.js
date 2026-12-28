/* 24 · Halving forever never hits zero */
const f = (x) => 8 * Math.pow(0.5, x);
module.exports = {
  id: 24, family: 'exp', series: 'Curriculum', title: 'Half of the pizza, forever',
  idea: 'Halving again and again gets close to zero but never reaches it: that is an asymptote.',
  description: 'Start with 8 slices and always eat half of what is left: 4, 2, 1, ½, ¼ … You never hit zero. The curve y = 8·(½)^x comes closer and closer to the line y = 0. That line is called an asymptote.',
  tags: ['exponential decay', 'asymptote', 'half life', 'halving', 'exponential function'],
  vo: [
    'Cut a pizza in half, again and again. Will it ever hit zero?',
    'Start with 8 slices. Every day, you eat half of what is left.',
    'Day 1: 4. Day 2: 2. Day 3: 1.',
    'Day 4: half a slice. Day 5: a quarter. It gets tiny, but it is never zero!',
    'Half of something is always something.',
    'The rule is y = [[8 times one half to the power x|8 · (1/2)^x]].',
    'The graph comes closer and closer to the zero line, but never touches it. That line is called an asymptote.',
    'Many medicines fade in your body like this too. They halve, and halve, and halve.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Half, half, half', story: 'A pizza is cut in half with every beat: 1, ½, ¼, ⅛, 1/16 … Tiny slice, big question mark.',
      draw(c, s) { const n = Math.min(6, Math.floor(s.T / 0.42)), fr = Math.pow(0.5, n), pop = 1 + 0.1 * Math.max(0, 1 - (s.T % 0.42) / 0.2) * (n < 6 ? 1 : 0); for (let i = 1; i <= 6; i++) s.sfxAt('tick', i * 0.42); c.text('Will it hit {r|zero}?', 540, 262, { size: 104, w: 7 }); c.circle(540, 700, 300, { fill: 'rgba(255,255,255,0.07)', line: 'rgba(255,255,255,0.25)', lw: 5 }); c.at(540, 700, { s: pop }, () => c.pizza(0, 0, 610, { frac: fr, mark: false })); c.text(['1', '1/2', '1/4', '1/8', '1/16', '1/32', '1/64'][n], 540, 1130, { size: 150, w: 7, color: 'y' }); } },
    { vo: [1, 3], name: 'Eat half', story: 'Plates in a row: 8, 4, 2, 1, ½, ¼ slices. The bar under each plate halves.', tr: 'wipe',
      draw(c, s) {
        const D = [['8', 8, s.w(1, '8', 0.4, 'back', 'pop')], ['4', 4, s.w(2, '4', 0.4, 'back', 'pop')], ['2', 2, s.w(2, '2#2', 0.4, 'back', 'pop')], ['1', 1, s.w(2, '1#2', 0.4, 'back', 'pop')], ['1/2', 0.5, s.w(3, 'half', 0.4, 'back', 'pop')], ['1/4', 0.25, s.w(3, 'quarter', 0.4, 'back', 'pop')]]; let last = 0; D.forEach((d, i) => { if (d[2] > 0) last = i; }); const nv = s.w(3, 'never', 0.4, 'back', 'ding'); c.text(nv > 0 ? 'Tiny, but {r|never 0}' : `Day {y|${last}}`, 540, 262, { size: 116, w: 7, k: nv > 0 ? nv : 1 }); const cur = D[last]; if (cur[2] > 0) c.at(540, 580, { s: 0.8 + 0.2 * cur[2] }, () => { c.circle(0, 0, 195, { fill: '#dfe4ff' }); c.circle(0, 0, 165, { fill: '#c9d0f5' }); c.pizza(0, 0, 320, { frac: cur[1] / 8, mark: false }); });
        const y0 = 1130; c.line(80, y0, 985, y0, { w: 6, color: '#8d95dd' }); D.forEach((d, i) => { if (d[2] <= 0) return; const x = 150 + i * 150, h = d[1] * 33 * d[2]; c.x.fillStyle = c.accent; c.x.beginPath(); c.x.roundRect(x - 50, y0 - h, 100, h, Math.min(12, h / 2)); c.x.fill(); c.text(d[0], x, y0 - h - 46, { size: 58, w: 7, k: d[2] }); c.text('day ' + i, x, y0 + 46, { size: 42, w: 6, color: 's', k: d[2] }); });
      } },
    { vo: [4, 5], name: 'The rule', story: 'Half of something = something. Then the rule y = 8 · (½)^x with labels: start and “half each day”.', tr: 'slide',
      draw(c, s) {
        const r = s.on(5); if (!r) { c.text('half of {y|something}\n= {y|something}', 540, 480, { size: 112, w: 7, k: s.at(4, 0, 0.4, 'back', 'pop') }); c.pizza(290, 920, 300, { frac: 0.25, mark: false }); c.arrow(500, 860, 620, 860, { w: 13, color: 's', k: s.at(4, 0.6) }); c.pizza(720, 920, 300, { frac: 0.125, k: s.at(4, 0.9, 0.4, 'back', 'pop'), mark: false }); } else { const a = s.w(5, '8', 0.4, 'back', 'pop'), b = s.w(5, '(1/2)^x', 0.4, 'back', 'ding'); c.text('The rule', 540, 280, { size: 100, w: 7 }); c.text('y = {y|8} · {g|(1/2)}^{x}', 540, 560, { size: 160, w: 7, k: a || 0.001 }); c.arrow(400, 830, 465, 665, { color: 'y', w: 11, k: a }); c.text('{y|start}', 370, 895, { size: 84, w: 7, k: a }); c.arrow(760, 830, 700, 665, { color: 'g', w: 11, k: b }); c.text('{g|half, x times}', 720, 895, { size: 72, w: 7, k: b }); c.ori(540, 1100, 110, { mood: 'happy', arm: [50, 50], k: s.at(5, 0.2) }); }
      } },
    { vo: [6, 6], name: 'The asymptote', story: 'The graph of y = 8·(½)^x flattens. Zoom in: still above zero. Zoom again: still above zero.', tr: 'zoom',
      draw(c, s) {
        const z = s.w(6, 'never', 1.5, 'io', 'whoosh'), as = s.w(6, 'asymptote', 0.4, 'back', 'win'), yM = s.lerp(9, 0.09, z), x0 = s.lerp(0, 6, z), x1 = s.lerp(6.6, 12.6, z); c.text(as > 0 ? 'y = 0 is an {a|asymptote}' : z > 0.1 ? 'Zoom in: {g|still above 0}' : 'Closer and closer…', 540, 262, { size: 78, w: 7, k: as > 0 ? as : 1 }); const g = c.graph({ x: 140, w: 800, xr: [x0 - (x1 - x0) * 0.11 * (1 - z), x1], yr: [-yM * 0.13, yM], y: 350, h: 780, xt: 1, xtl: 2, yt: yM > 1 ? 1 : 0.01, ytl: yM > 1 ? 2 : 0.04, fmty: (v) => +v.toFixed(2), xl: '', yl: '', labels: z < 0.02 || z > 0.98 }); g.fn(f, { from: Math.max(0, x0), k: s.at(6, 0, 1.4, 'io', 'rise'), w: 13 }); g.seg(x0, 0, x1, 0, { color: 'k', w: 9, dash: [22, 14] }); if (z < 0.05) [0, 1, 2, 3, 4, 5].forEach((d) => g.pt(d, f(d), { color: 'y', r: 15, k: s.at(6, 0.3 + d * 0.15, 0.3, 'back') })); if (z > 0.95) { g.pt(8, f(8), { color: 'y', k: s.clamp((z - 0.95) * 20), label: 'day 8: 0.03', lp: 'tr', ls: 58 }); } c.text('zero line, day by day →', 540, 1200, { size: 62, w: 6, color: 'k', k: s.w(6, 'zero', 0.4) });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'A pill jar and Ori: it halves, halves, halves, never exactly zero.', draw(c, s) { c.punch(s, 7, 'Half, half, half…\n{r|never 0}', { size: 116, y: 480, small: 'Many medicines fade like this.', sy: 780, ss: 60, mood: 'wow' }); } }
  ]
};
