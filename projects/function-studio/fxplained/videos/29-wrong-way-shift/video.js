/* 29 · Why x − 3 moves the graph RIGHT */
const sq = (x) => x * x, G = { x: 140, w: 800, xr: [-4.4, 6.4], yr: [-1.2, 9.6], y: 350, h: 760, xt: 1, yt: 1, ytl: 2 };
module.exports = {
  id: 29, family: 'base', series: 'Break the Model', title: 'You subtract 3. The graph moves RIGHT?!',
  idea: 'Changes inside the brackets work on x, so the graph needs a later x to do the same thing.',
  description: 'y = (x − 3)² is the graph of y = x² moved 3 to the RIGHT, not left. Why? To get the old value at 0, the new graph needs x = 3. It does everything 3 steps later.',
  tags: ['horizontal shift', 'transformations of functions', 'translation', 'parent function', 'parabola shift'],
  vo: [
    'You subtract 3, but the graph moves to the right. What?!',
    'This is y = [[x squared|x^2]]. Its lowest point is at x = 0.',
    'Now look at [[x minus 3, squared|(x − 3)^2]]. Where is it lowest?',
    'When the bracket is 0. And x minus 3 is 0 when x is 3. Not [[minus 3|−3]]!',
    'Check it. Old graph: 2 gives 4. New graph: you need 5 to get 4.',
    'Think of a bus that is 3 minutes late. Everything still happens, just 3 later.',
    'So inside the bracket, it works backwards. Minus goes right. Plus goes left.',
    'Outside the bracket, no surprise: [[x squared minus 3|x^2 − 3]] simply goes down 3.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Wrong way', story: 'A parabola with a big “−3” sign pointing left. The curve slides to the right instead. Ori is confused.',
      draw(c, s) { const q = s.E.io(s.clamp((s.T - 0.45) / 0.9)); c.text(`y = (x {r|− 3})^2`, 540, 262, { size: 122, w: 7 }); const g = c.graph(G); g.fn(sq, { color: 's', w: 7, dash: [18, 14], a: 0.7 }); g.fn((x) => sq(x - 3 * q), { w: 14 }); g.pt(3 * q, 0, { color: 'y' }); c.arrow(430, 1190, 170, 1190, { color: 'r', w: 18, k: s.at(0, 0, 0.3) || 0.4 }); c.text('{r|left?}', 300, 1130, { size: 60, w: 7 }); c.arrow(620, 1190, 910, 1190, { color: 'g', w: 18, k: s.w(0, 'right', 0.4, 'back') }); c.text('{g|RIGHT!}', 760, 1130, { size: 66, w: 7, k: s.w(0, 'right', 0.4, 'back', 'boom') }); s.sfxAt('whoosh', 0.45); } },
    { vo: [1, 3], name: 'Find the zero', story: 'y = x² with its lowest point at 0. Then y = (x − 3)²: the bracket is zero at x = 3, and the new vertex appears there.', tr: 'wipe',
      draw(c, s) {
        const n = s.on(2), z = s.w(3, '3#2', 0.45, 'back', 'ding'), z0 = s.w(3, '0', 0.4); c.text(n ? 'y = {a|(x − 3)^2}' : 'y = x^2', 540, 262, { size: 112, w: 7, k: n ? s.at(2, 0, 0.35) : 1 }); const g = c.graph(G); g.fn(sq, { color: n ? 's' : 'a', w: n ? 7 : 13, dash: n ? [18, 14] : null, a: n ? 0.7 : 1, k: s.at(1, 0, 1, 'io') }); g.pt(0, 0, { color: n ? 's' : 'y', k: s.w(1, 'lowest', 0.4, 'back', 'pop'), }); c.text('lowest: {y|x = 0}', 540, 1195, { size: 76, w: 7, k: n ? 0 : s.w(1, 'lowest', 0.4) }); if (z > 0) { g.fn((x) => sq(x - 3), { k: s.w(3, '3#2', 1.1, 'io', 'rise'), w: 13 }); g.pt(3, 0, { color: 'y', k: z }); g.arrow ? 0 : 0; c.arrow(g.X(0.25), g.Y(0.9), g.X(2.75), g.Y(0.9), { color: 'g', w: 11, k: s.w(3, 'not', 0.4) }); } if (n && !(z > 0)) { c.text('?', g.X(-3), g.Y(0.9), { size: 90, w: 7, color: 'r' }); c.text('?', g.X(3), g.Y(0.9), { size: 90, w: 7, color: 'g' }); } c.card(z > 0 ? 'x − 3 = 0  →  {y|x = 3}' : 'x − 3 = 0', 540, 1195, { size: 74, w: 7, line: 'y', k: z0, px: 36, py: 14 });
      } },
    { vo: [4, 4], name: 'Check it', story: 'The points (2, 4) on the old and (5, 4) on the new graph at the same height, 3 apart.', tr: 'zoom',
      draw(c, s) { const a = s.w(4, '2', 0.4, 'back', 'pop'), b = s.w(4, '5', 0.4, 'back', 'ding'); c.text('Same height, {g|3 later}', 540, 262, { size: 92, w: 7 }); const g = c.graph(G); g.fn(sq, { color: 's', w: 9 }); g.fn((x) => sq(x - 3), { w: 13 }); if (a > 0) g.seg(2, 4, 2, 0, { color: 's', dash: [14, 10], w: 6 }); g.pt(2, 4, { color: 's', k: a }); g.label('2 → 4', -0.5, 4, { size: 56, w: 7, k: a }); if (b > 0) { g.seg(5, 4, 5, 0, { color: 'y', dash: [14, 10], w: 6 }); c.arrow(g.X(2.25), g.Y(4), g.X(4.75), g.Y(4), { color: 'g', w: 11, k: s.w(4, '5', 0.5, 'out') }); g.label('{g|+3}', 3.5, 4.9, { size: 66, w: 7, k: b }); } g.pt(5, 4, { color: 'y', k: b }); c.text('(5 − 3)^2 = 2^2 = 4', 540, 1195, { size: 80, w: 7, k: s.w(4, '4#2', 0.4) }); } },
    { vo: [5, 5], name: 'The late bus', story: 'Two buses on two timelines. The late bus does the same trip, 3 minutes later.', tr: 'slide',
      draw(c, s) {
        c.text('The late bus', 540, 262, { size: 110, w: 7 }); const t = Math.min(8.6, s.since(5) * 2.3), X = (m) => 150 + m * 92, bus = (x, y, col, k) => c.at(x, y, { s: k || 1 }, () => { c.box(0, 0, 190, 100, { fill: col, r: 20 }); for (let i = 0; i < 4; i++) c.box(-66 + i * 44, -14, 34, 36, { fill: '#cfe9ff', r: 6, shadow: 0 }); [-55, 55].forEach((q) => { c.circle(q, 52, 20, { fill: '#1b1d38', line: '#8b90c4', lw: 6 }); }); }); [[540, 0, 's', '#8b90c4', 'on time'], [880, 3, 'a', '#6FB7FF', '3 min late']].forEach(([y, d, q, col, l]) => { c.line(X(0) - 30, y + 80, X(9), y + 80, { w: 8, color: '#565c9a' }); for (let m = 0; m <= 8; m++) { c.line(X(m), y + 68, X(m), y + 92, { w: 5, color: '#8d95dd' }); c.text(String(m), X(m), y + 126, { size: 42, w: 7, color: m === d || m === d + 5 ? q : 's' }); } c.text(l, 150, y - 150, { size: 62, w: 7, color: q, align: 'left' }); const stop = X(d + 5); c.flag(stop + 4, y - 10, 185, { mark: false, color: 'r' }); const m = s.clamp((t - d) / 5) * 5 + d; bus(X(Math.min(m, d + 5)) + (m >= d + 5 ? -0 : 0), y + 8, col); if (t > d + 5) c.check(stop - 60, y - 88, 32, 1); }); s.sfxAt('whoosh', s.start(5) + 0.1); s.sfxAt('ding', s.start(5) + 5 / 2.3); s.sfxAt('ding', s.start(5) + 8 / 2.3);
      } },
    { vo: [6, 6], name: 'Inside = backwards', story: 'Two curves: (x − 3)² slides right, (x + 3)² slides left.', tr: 'wipe',
      draw(c, s) { const a = s.w(6, 'minus', 0.7, 'io', 'whoosh'), b = s.w(6, 'plus', 0.7, 'io', 'whoosh'); c.text('Inside = {y|backwards}', 540, 262, { size: 94, w: 7 }); const g = c.graph(Object.assign({}, G, { xr: [-6.2, 6.2], xtl: 3 })); g.fn(sq, { color: 's', w: 7, dash: [18, 14], a: 0.7 }); if (a > 0) g.fn((x) => sq(x - 3 * a), { color: 'g' }); if (b > 0) g.fn((x) => sq(x + 3 * b), { color: 'o' }); g.pt(3 * a, 0, { color: 'g', k: s.clamp(a * 4) }); g.pt(-3 * b, 0, { color: 'o', k: s.clamp(b * 4) }); c.text('{o|(x + 3)^2 ←}', 290, 1195, { size: 68, w: 7, k: b }); c.text('{g|(x − 3)^2 →}', 770, 1195, { size: 68, w: 7, k: a }); } },
    { vo: [7, 7], name: 'Remember this', story: 'x² − 3 drops down. Rule: inside = sideways and backwards, outside = up and down, as you expect.', tr: 'zoom',
      draw(c, s) { const q = s.w(7, 'down', 0.8, 'io', 'win'); c.text('y = x^2 {r|− 3}', 540, 262, { size: 112, w: 7 }); const g = c.graph(Object.assign({}, G, { xr: [-4.4, 4.4], yr: [-4, 6], h: 560 })); g.fn(sq, { color: 's', w: 7, dash: [18, 14], a: 0.7 }); g.fn((x) => sq(x) - 3 * q, { w: 13 }); g.pt(0, -3 * q, { color: 'y' }); c.card('inside: {y|sideways, backwards}', 540, 1010, { size: 62, w: 7, line: 'y', px: 34, py: 16 }); c.card('outside: {g|up and down}', 540, 1155, { size: 62, w: 7, line: 'g', px: 34, py: 16, k: s.w(7, 'surprise', 0.4, 'back') }); if (q > 0) c.confetti(s.sinceW(7, 'down'), 60, 540, 600); } }
  ]
};
