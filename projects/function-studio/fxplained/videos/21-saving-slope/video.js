/* 21 · Your savings are a straight line */
const f = (x) => 20000 * x + 50000, rp = (v) => 'Rp' + Math.round(v).toLocaleString('en-US');
module.exports = {
  id: 21, family: 'lin', series: 'Curriculum', title: 'Your savings are a straight line',
  idea: 'Slope = how much it grows each step. Intercept = where it starts.',
  description: 'Start with Rp50,000 and save Rp20,000 every week. Your money is y = 20,000x + 50,000: a straight line. The slope is the weekly saving, the y-intercept is what you had on day one.',
  tags: ['slope intercept form', 'y = mx + b', 'linear function', 'saving money', 'slope meaning'],
  vo: [
    'Save [[20 thousand rupiah|Rp20,000]] a week, and your money becomes a straight line.',
    'You already have [[50 thousand|50,000]]. That is week 0.',
    'Week 1: [[70 thousand|70,000]]. Week 2: [[90 thousand|90,000]]. Week 3: [[110 thousand|110,000]].',
    'Every step is the same size, so the dots make a straight line.',
    'The step is [[20 thousand|20,000]]. That is the slope. The start is [[50 thousand|50,000]]. That is the intercept.',
    'So y = [[20 thousand x plus 50 thousand|20,000x + 50,000]].',
    'Now you can see the future. Week 10? [[250 thousand|250,000]]!',
    'Want it faster? Save more, and the line gets steeper.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Coins to line', story: 'Coins drop into a jar. The coin stacks next to it grow and a straight line appears on top of them.',
      draw(c, s) {
        c.text('+ {y|Rp20,000} every week', 540, 262, { size: 84, w: 7 }); const y0 = 1080, n = Math.min(6, 1.6 + s.T * 2); for (let i = 0; i < 6; i++) { const k = s.clamp(n - i); if (k <= 0) continue; const x = 150 + i * 150, m = Math.round((50 + 20 * i) / 10); for (let j = 0; j < m; j++) { const q = s.clamp(k * 1.6 * m - j); if (q > 0) { const X = c.x; X.globalAlpha = q; X.fillStyle = j % 2 ? '#FFC83D' : '#FFB01F'; X.strokeStyle = '#b87a10'; X.lineWidth = 3; X.beginPath(); X.ellipse(x, y0 - j * 38 - (1 - q) * 120, 58, 24, 0, 0, 7); X.fill(); X.stroke(); X.globalAlpha = 1; } } } for (let i = 0; i < 5; i++) s.sfxAt('tick', 0.05 + i * 0.42); const k = s.at(0, 0.9, 1.6, 'io', 'rise'); const yy = (i) => y0 - (5 + 2 * i) * 38 - 30; c.line(150 - 60, yy(0) + 30.4, 150 + 5 * 150 + 60, yy(5) - 30.4, { color: 'a', w: 16, k }); c.text('week', 540, 1185, { size: 58, w: 6, color: 's' }); [0, 1, 2, 3, 4, 5].forEach((i) => c.text(String(i), 150 + i * 150, 1130, { size: 50, w: 7, color: 's', k: s.clamp(n - i) }));
      } },
    { vo: [1, 3], name: 'Week by week', story: 'A graph: dots at 50, 70, 90, 110 thousand appear, each step the same height. A line runs through them.', tr: 'wipe',
      draw(c, s) {
        const W = [[1, '50,000'], [2, '70,000'], [2, '90,000'], [2, '110,000']], ks = W.map(([i, w], q) => s.w(i, w, 0.4, 'back', 'pop')); let last = -1; ks.forEach((k, i) => { if (k > 0) last = i; }); const line = s.w(3, 'straight', 0.9, 'io', 'rise'); c.text(line > 0 ? 'Same step = {a|straight line}' : last < 0 ? 'What do you have?' : `Week ${last}: {y|${W[last][1]}}`, 540, 262, { size: line > 0 ? 78 : 96, w: 7 }); const g = c.graph({ x: 140, w: 800, xr: [0, 5.6], yr: [0, 165], y: 350, h: 800, xt: 1, yt: 10, ytl: 50, fmty: (v) => v + 'k', xl: 'week', yl: 'rupiah' }); g.fn((x) => 20 * x + 50, { from: 0, k: line });
        for (let i = 1; i < 4; i++) { const k = s.clamp(ks[i]); if (k > 0) { g.seg(i - 1, 50 + 20 * (i - 1), i, 50 + 20 * (i - 1), { color: 's', dash: [12, 10], w: 5 }); g.seg(i, 50 + 20 * (i - 1), i, 50 + 20 * (i - 1) + 20 * k, { color: 'g', w: 10 }); g.label('{g|+20k}', i, 60 + 20 * (i - 1), { dx: 82, size: 50, w: 7, k }); } } ks.forEach((k, i) => g.pt(i, 50 + 20 * i, { color: 'y', k })); if (last < 0) c.savings(540, 760, 330, { n: 2 });
      } },
    { vo: [4, 5], name: 'Slope and start', story: 'The formula is built: 20,000 (slope, green) · x + 50,000 (start, yellow). Arrows explain both parts.', tr: 'slide',
      draw(c, s) {
        const a = s.w(4, '20,000', 0.4, 'back', 'pop'), b = s.w(4, '50,000', 0.4, 'back', 'pop'), f = s.w(5, 'y', 0.45, 'back', 'win'); c.text('y = {g|20,000}x + {y|50,000}', 540, 640, { size: 94, w: 7, k: f }); if (f <= 0) { c.text('step', 290, 480, { size: 72, w: 7, k: 1 }); c.text('start', 790, 480, { size: 72, w: 7 }); c.card('{g|+20,000}', 290, 640, { size: 86, w: 7, line: 'g', k: a, px: 30 }); c.card('{y|50,000}', 790, 640, { size: 86, w: 7, line: 'y', k: b, px: 30 }); } c.text(f > 0 ? 'Your money machine' : 'Two numbers', 540, 280, { size: 96, w: 7 }); const u = s.w(4, 'slope', 0.4, 'back', 'ding'), v = s.w(4, 'intercept', 0.4, 'back', 'ding'), sx = f > 0 ? 440 : 290, vx = f > 0 ? 820 : 790; c.arrow(290, 850, sx, 745, { color: 'g', w: 11, k: u }); c.text('{g|slope}', 290, 910, { size: 86, w: 7, k: u }); c.arrow(790, 850, vx, 745, { color: 'y', w: 11, k: v }); c.text('{y|intercept}', 790, 910, { size: 78, w: 7, k: v }); c.savings(290, 1110, 170, { n: 1 + ((s.T * 0.8) % 1) * 4, k: u, mark: false }); c.savings(790, 1110, 170, { n: 2.5, k: v, mark: false });
      } },
    { vo: [6, 6], name: 'See the future', story: 'The line runs on to week 10. A star marks 250,000.', tr: 'zoom',
      draw(c, s) {
        const k = s.at(6, 0.1, 1.6, 'io', 'rise'), w = s.w(6, '250,000', 0.45, 'back', 'win'); c.text(w > 0 ? 'Week 10: {y|Rp250,000}' : 'Week 10 = ?', 540, 262, { size: 88, w: 7, k: w > 0 ? w : 1 }); const g = c.graph({ x: 140, w: 800, xr: [0, 11.4], yr: [0, 290], y: 350, h: 800, xt: 1, xtl: 2, yt: 25, ytl: 50, fmty: (v) => v + 'k', xl: 'week', yl: 'rupiah' }); g.fn((x) => 20 * x + 50, { from: 0, to: 10.6, k }); const x = Math.min(10, 10.6 * k); if (w > 0) { g.seg(10, 0, 10, 250, { color: 'y', dash: [16, 12], w: 6 }); g.seg(0, 250, 10, 250, { color: 'y', dash: [16, 12], w: 6 }); c.star(g.X(10), g.Y(250), 44 * w, { fill: 'y' }); c.confetti(s.sinceW(6, '250,000'), 50, g.X(10), g.Y(250)); } else g.pt(x, 20 * x + 50, { color: 'y' }); c.text('20,000 × 10 + 50,000', 540, 1210, { size: 72, w: 7, color: 's', k: s.w(6, '10', 0.4) });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Two lines from the same start: 20k a week and 40k a week. The second is steeper. Ori slides down it.', tr: 'wipe',
      draw(c, s) { const k = s.w(7, 'more', 0.9, 'io', 'win'); c.text('More per week = {g|steeper}', 540, 262, { size: 78, w: 7 }); const g = c.graph({ x: 140, w: 800, xr: [0, 5.6], yr: [0, 270], y: 350, h: 800, xt: 1, yt: 50, fmty: (v) => v + 'k', xl: 'week', yl: '' }); g.fn((x) => 20 * x + 50, { from: 0, to: 5.3 }); g.fn((x) => 40 * x + 50, { from: 0, to: 5.1, color: 'g', k, w: 13 }); g.label('{a|20k a week}', 4.2, 88, { size: 54, w: 7 }); g.label('{g|40k a week}', 1.9, 198, { size: 54, w: 7, k }); g.pt(0, 50, { color: 'y' }); const x = s.lerp(0.4, 4.4, k); if (k > 0) c.ori(g.X(x) - 40, g.Y(40 * x + 50) - 62, 52, { bob: 0, mood: 'laugh', tilt: -0.5 }); if (s.sinceW(7, 'steeper') > 0) c.confetti(s.sinceW(7, 'steeper'), 50, 540, 500); } }
  ]
};
