/* 41 · Every parabola has a mirror: y = x² − 6x + 5 */
const f = (x) => x * x - 6 * x + 5, GR = { x: 140, w: 800, xr: [-1.2, 7.2], yr: [-5, 9], y: 350, h: 780, xt: 1, yt: 1, ytl: 2 };
/* the right half turned around the fold line by angle q (0 … 1 = 180°) */
const fold = (c, g, q, col = 'k') => { const m = Math.cos(Math.PI * q), pts = []; for (let i = 0; i <= 80; i++) { const x = 3 + 3.75 * i / 80; pts.push([g.X(3 + (x - 3) * m), g.Y(f(x))]); } const L = g.X(3), R = g.X(3 + 4.2 * m); if (q > 0.01 && q < 0.99) { c.x.fillStyle = m > 0 ? 'rgba(255,127,184,.12)' : 'rgba(255,127,184,.2)'; c.x.fillRect(Math.min(L, R), 350, Math.abs(R - L), 780); } c.x.save(); c.x.beginPath(); c.x.rect(140, 350, 800, 780); c.x.clip(); c.path(pts, { color: col, w: 13, glow: 18 }); c.x.restore(); };
module.exports = {
  id: 41, family: 'par', series: 'Curriculum', title: 'Fold this curve: both sides match perfectly',
  idea: 'A parabola is symmetric in a vertical line, so points come in pairs at equal height.',
  description: 'y = x² − 6x + 5 has its mirror line at x = 3. Pairs like x = 1 and x = 5 have the same height. Find the axis halfway between the roots, (1 + 5) ÷ 2 = 3, or with −b ÷ 2a = 3. The vertex (3, −4) sits on it.',
  tags: ['axis of symmetry', 'vertex of a parabola', 'quadratic function', 'minus b over 2a', 'parabola graph'],
  vo: [
    'Fold this curve here, and both sides match perfectly!',
    'This is [[y = x squared minus 6x plus 5|y = x^2 − 6x + 5]]. The fold line is x = 3. It is called the axis of symmetry.',
    'Check it. At 1 and at 5, the height is 0. At 2 and at 4, it is [[minus 3|−3]].',
    'So every point has a mirror twin at the same height.',
    'Only one point has no twin: the lowest one. It sits on the fold, at [[3, minus 4|(3, −4)]].',
    'Want to find the fold? Go halfway between the roots. 1 plus 5, divided by 2, is 3.',
    'Or use [[minus b over 2a|−b ÷ 2a]]. That is 6 over 2. Again 3!',
    'Find the mirror, and you get half of the graph for free.'
  ],
  scenes: [
    { vo: [0, 0], name: 'The fold', story: 'The parabola on a sheet. A dashed line in the middle. The right half folds over like paper and lands exactly on the left half.',
      draw(c, s) { const q = s.E.io(s.clamp((s.T - 0.35) / 1.7)); c.text(q >= 1 ? '{g|Perfect match!}' : 'Fold it here', 540, 262, { size: 118, w: 7 }); const g = c.graph(Object.assign({}, GR, { axis: false })); c.fade(q > 0.5 ? 1 : 1, () => g.fn(f, { to: 3, color: 'a', w: q >= 1 ? 22 : 13 })); fold(c, g, q); c.line(g.X(3), 350, g.X(3), 1130, { color: 'y', w: 8, dash: [22, 16] }); if (q >= 1) c.confetti(s.T - 2.05, 60, 340, 640); s.sfxAt('whoosh', 0.35); s.sfxAt('win', 2.05); } },
    { vo: [1, 1], name: 'Axis of symmetry', story: 'The equation and its graph with numbers. The line x = 3 appears.', tr: 'wipe',
      draw(c, s) { const l = s.w(1, '3', 0.6, 'out', 'ding'), n = s.w(1, 'axis', 0.4, 'back', 'pop'); c.text(n > 0 ? '{y|Axis} of symmetry' : 'y = x^2 − 6x + 5', 540, 262, { size: 100, w: 7 }); const g = c.graph(GR); g.fn(f, { w: 13, k: s.at(1, 0, 1.4, 'io', 'rise') }); if (l > 0) c.line(g.X(3), 350, g.X(3), 350 + 780 * l, { color: 'y', w: 9, dash: [22, 16] }); c.card('{y|x = 3}', 540, 1200, { size: 92, w: 7, line: 'y', k: l, px: 36, py: 12 }); } },
    { vo: [2, 4], name: 'Twins', story: 'Pairs of points at the same height: 1 and 5 at 0, 2 and 4 at −3. Arrows from the axis have equal length. Then the vertex, alone on the fold.', tr: 'slide',
      draw(c, s) {
        const a = s.w(2, '1', 0.35, 'back', 'pop'), a2 = s.w(2, '5', 0.35, 'back', 'pop'), b = s.w(2, '2', 0.35, 'back', 'pop'), b2 = s.w(2, '4', 0.35, 'back', 'pop'), v = s.w(4, '(3, −4)', 0.45, 'back', 'win'), t = s.w(3, 'twin', 0.4, 'back', 'ding'); c.text(s.on(4) ? 'No twin: the {y|vertex}' : t > 0 ? 'Mirror {g|twins}' : 'Check the heights', 540, 262, { size: 96, w: 7 }); const g = c.graph(GR); g.fn(f, { w: 12 }); c.line(g.X(3), 350, g.X(3), 1130, { color: 'y', w: 7, dash: [22, 16] });
        if (s.on(3)) { const y = 2 + 3 * Math.sin((s.T - s.start(3)) * 1.6), d = Math.sqrt(y + 4); [-1, 1].forEach((m) => { g.seg(3, y, 3 + m * d, y, { color: 'g', w: 7, dash: [12, 10] }); g.pt(3 + m * d, y, { color: 'g' }); }); }
        const pair = (d, y, q, k1, k2) => { if (k2 > 0) c.arrow(g.X(3), g.Y(y), g.X(3 + d - 0.18), g.Y(y), { color: q, w: 9 }), c.arrow(g.X(3), g.Y(y), g.X(3 - d + 0.18), g.Y(y), { color: q, w: 9 }); g.pt(3 - d, y, { color: q, k: k1 }); g.pt(3 + d, y, { color: q, k: k2 }); }; if (!s.on(3)) { pair(2, 0, 'b', a, a2); pair(1, -3, 'k', b, b2); } g.pt(3, -4, { color: 'y', r: 20, k: s.on(4) ? s.w(4, 'lowest', 0.4, 'back', 'pop') : 0 });
        if (s.on(4)) c.card('vertex {y|(3, −4)}', 540, 1200, { size: 86, w: 7, line: 'y', k: v, px: 34, py: 12 }); else if (!s.on(3)) { c.text('{b|1 and 5 → 0}', 290, 1195, { size: 70, w: 7, k: a2 }); c.text('{k|2 and 4 → −3}', 770, 1195, { size: 70, w: 7, k: b2 }); } else c.text('same height, same distance', 540, 1195, { size: 72, w: 7, k: t });
      } },
    { vo: [5, 6], name: 'Find the fold', story: 'Two ways: (1 + 5) ÷ 2 = 3 and −b ÷ 2a = 6 ÷ 2 = 3.', tr: 'wipe',
      draw(c, s) { c.text('Find the fold', 540, 262, { size: 116, w: 7 }); const h = s.w(5, 'halfway', 0.4, 'back', 'pop'), r = s.w(5, '3', 0.45, 'back', 'ding'), b = s.w(6, '−b ÷ 2a', 0.4, 'back', 'pop'), z = s.w(6, '3', 0.45, 'back', 'win'); const X = (v) => 250 + (v - 1) * 145; c.line(170, 560, 910, 560, { color: '#8d95dd', w: 10 }); [1, 5].forEach((v) => { c.circle(X(v), 560, 24, { fill: 'b', line: 'w', lw: 6 }); c.text(String(v), X(v), 640, { size: 84, w: 7, color: 'b' }); }); if (h > 0) { c.arrow(X(1) + 30, 500, X(3) - 16, 500, { color: 'y', w: 10, k: Math.min(1, h) }); c.arrow(X(5) - 30, 500, X(3) + 16, 500, { color: 'y', w: 10, k: Math.min(1, h) }); c.circle(X(3), 560, 26, { fill: 'y', line: 'w', lw: 6 }); c.text('3', X(3), 640, { size: 84, w: 7, color: 'y', k: h }); } c.text('(1 + 5) ÷ 2 = {y|3}', 540, 770, { size: 100, w: 7, k: r }); if (b > 0) c.card('@f{−b}{2a}', 330, 1010, { size: 104, w: 7, line: 'a', k: b, px: 44, py: 18 }); if (b > 0) c.text('a = 1,  b = −6', 730, 940, { size: 66, w: 6, color: 's', k: b }); c.text('= @f{6}{2} = {y|3}', 730, 1080, { size: 96, w: 7, k: z }); } },
    { vo: [7, 7], name: 'Remember this', story: 'Half a parabola is drawn, then the mirror draws the other half for free.', draw(c, s) { const q = s.w(7, 'half', 1.0, 'io', 'win'); c.text('Half for {g|free}', 540, 262, { size: 124, w: 7 }); const g = c.graph(Object.assign({}, GR, { h: 700 })); g.fn(f, { to: 3, w: 14 }); c.line(g.X(3), 350, g.X(3), 1050, { color: 'y', w: 9, dash: [22, 16] }); if (q > 0) g.fn((x) => f(x), { from: 3, color: 'g', w: 14, k: q }); if (q >= 1) c.confetti(s.sinceW(7, 'half') - 1, 60, 700, 600); c.text('Mirror line: x = {y|@f{−b}{2a}}', 540, 1165, { size: 84, w: 7, k: s.at(7, 0.3, 0.4, 'back') }); } }
  ]
};
