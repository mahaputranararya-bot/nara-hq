/* 19 · Where will it land? (roots of a parabola) */
const f = (x) => -x * x + 8 * x;
function field(c, x0, y0, u, uy, k, t, o = {}) { // shared picture: 1 unit = u px across, uy px up
  const X = c.x; X.fillStyle = '#7a4a2a'; X.fillRect(0, y0, 1080, 1920 - y0); X.fillStyle = '#4f9a4a'; X.fillRect(0, y0, 1080, 26); if (o.castle) c.castle(x0 + o.castle * u, y0 - 88, 190, { mark: false }); c.catapult(x0 - 28, y0 - 60, 150, { arm: t > 0 ? 1 : 0, mark: false }); if (k > 0) { const P = []; for (let i = 0; i <= 60 * k; i++) { const x = 8 * i / 60; P.push([x0 + x * u, y0 - f(x) * uy]); } if (P.length > 1) c.path(P, { color: o.col || 'a', w: 11, dash: [4, 26], glow: false }); } if (t > 0) { const x = Math.min(8, t); c.rock(x0 + x * u, y0 - f(x) * uy - (t >= 8 ? 14 : 0), 62, { mark: false, rot: t * 2 }); } }
module.exports = {
  id: 19, family: 'par', series: 'Curriculum', title: 'A catapult fires. Where does it land?',
  idea: 'Landing means height zero, and that is what a root is.',
  description: 'The rock flies along h = −x² + 8x. To find where it lands, set the height to 0 and factor: x(8 − x) = 0, so x = 0 or x = 8. Roots are the places where a graph touches the ground.',
  tags: ['roots of a quadratic', 'factoring', 'parabola', 'projectile', 'zero product rule'],
  vo: [
    'A catapult fires! Where will the rock land?',
    'Its height is h = [[minus x squared plus 8 x|−x^2 + 8x]]. x is the distance, h is the height.',
    'On the ground, the height is zero. So we just solve: height equals zero.',
    'Take out an x: x times 8 minus x equals 0.',
    'Two things multiply to zero? Then one of them must be zero.',
    'So x is 0. That is the start. Or x is 8. That is the landing!',
    'And the top? Exactly halfway, at 4. The height there is 16.',
    'Roots tell you where a graph hits the ground.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Fire!', story: 'A catapult shoots a rock over a field. It freezes in the air. Three flags stand on the ground: 6, 8, 10?',
      draw(c, s) {
        const t = s.T < 0.12 ? 0 : Math.min(6.1, (s.T - 0.12) * 4.6), y0 = 1130; field(c, 120, y0, 82, 40, s.clamp(t / 8), t); s.sfxAt('whoosh', 0.1); c.text('Where will it land?', 540, 262, { size: 100, w: 7 }); [[6, 'b'], [8, 'g'], [10, 'k']].forEach(([x, q], i) => { const k = s.at(0, 0.5 + i * 0.2, 0.35, 'back', 'tick'); if (k > 0) { c.flag(120 + x * 82 + 8, y0 - 62 * k, 130 * k, { color: q, mark: false }); c.text(String(x), 120 + x * 82, y0 + 66, { size: 66, w: 7, k }); } }); if (t >= 6.1) { const p = Math.sin(s.T * 5) * 0.12 + 1; c.text('?', 120 + 6.1 * 82 + 95, y0 - f(6.1) * 40 - 20, { size: 150 * p, w: 7, color: 'y', ol: 12 }); }
      } },
    { vo: [1, 2], name: 'Height = 0', story: 'The formula h = −x² + 8x over the flying rock, with a height arrow. At the ground the arrow is zero.', tr: 'wipe',
      draw(c, s) {
        const y0 = 1130, z = s.w(2, 'zero', 0.4, 'back', 'ding'); const t = s.on(2) ? s.lerp(5, 8, s.E.in(s.clamp(s.since(2) / Math.max(0.5, s.time(2, 'zero') - s.start(2))))) : s.lerp(0.01, 5, s.E.out(s.clamp(s.since(1) / 4))); field(c, 130, y0, 100, 34, t / 8, t); c.text('h = {a|−x^2 + 8x}', 540, 262, { size: 116, w: 7, k: s.w(1, 'h', 0.4, 'back', 'pop') || 0.001 }); const X = 130 + t * 100, Y = y0 - f(t) * 34; if (f(t) > 1.2) c.arrow(X, y0 - 4, X, Y + 40, { color: 'y', w: 9 }); if (f(t) > 3) c.text('h', X + (t > 4 ? 50 : 50), (y0 + Y) / 2, { size: 72, w: 7, color: 'y', ol: 8, k: s.w(1, 'height', 0.3) || s.w(1, 'h', 0.3) }); if (t > 0.8) { c.arrow(130, y0 + 60, X, y0 + 60, { color: 't', w: 9 }); c.text('x', (130 + X) / 2, y0 + 112, { size: 64, w: 7, color: 't', ol: 6 }); } c.text('On the ground: {y|h = 0}', 540, 430, { size: 84, w: 7, k: z });
      } },
    { vo: [3, 5], name: 'Solve it', story: 'The equation is solved line by line: −x² + 8x = 0, x(8 − x) = 0, then two doors: x = 0 (start) and x = 8 (landing).', tr: 'slide',
      draw(c, s) {
        c.text('−x^2 + 8x = 0', 540, 280, { size: 104, w: 7 }); c.arrow(540, 350, 540, 430, { color: 's', w: 9, k: s.at(3, 0.2) }); const h = s.on(4) ? 1 : 0; c.text(`{${h ? 'y' : 'a'}|x} · {${h ? 'g' : 'a'}|(8 − x)} = 0`, 540, 510, { size: 124, w: 7, k: s.w(3, 'x#2', 0.45, 'back', 'pop') || s.w(3, 'x', 0.45) }); c.text('one of them is zero', 540, 640, { size: 64, w: 6, color: 's', k: s.w(4, 'one', 0.4) }); const a = s.w(5, '0', 0.4, 'back', 'pop'), b = s.w(5, '8', 0.4, 'back', 'win'); c.arrow(420, 700, 290, 780, { color: 'y', w: 10, k: s.w(4, 'must', 0.4) }); c.arrow(640, 700, 780, 780, { color: 'g', w: 10, k: s.w(4, 'must', 0.4) }); c.card('x = 0', 280, 870, { size: 108, w: 7, line: 'y', color: 'y', k: a, px: 46 }); c.card('x = 8', 790, 870, { size: 108, w: 7, line: 'g', color: 'g', k: b, px: 46 }); if (a > 0) c.catapult(280, 1080, 170, { k: a, arm: 1 }); if (b > 0) { c.rock(790, 1110, 110, { k: b }); c.ping(790, 1110, s.clamp(s.sinceW(5, '8') / 0.6), 'g', 200); } c.text('start', 280, 1215, { size: 62, w: 6, k: a }); c.text('landing!', 790, 1215, { size: 62, w: 6, k: b });
      } },
    { vo: [6, 6], name: 'The top', story: 'The graph with roots 0 and 8, the middle line at x = 4 and the peak (4, 16).', tr: 'zoom',
      draw(c, s) {
        c.text('Top: halfway, at {y|4}', 540, 262, { size: 92, w: 7 }); const g = c.graph({ x: 140, w: 800, xr: [-1, 9.4], yr: [-2, 19], y: 350, h: 800, xt: 1, xtl: 2, yt: 2, ytl: 4, xl: 'x', yl: 'h' }); g.fn(f, { from: 0, to: 8, k: s.at(6, 0, 0.9, 'io') }); g.pt(0, 0, { color: 'g' }); g.pt(8, 0, { color: 'g' }); const k = s.w(6, 'halfway', 0.6, 'out', 'pop'), t = s.w(6, '16', 0.4, 'back', 'win'); if (k > 0) { g.seg(4, 0, 4, 16 * k, { color: 'y', w: 8, dash: [18, 12] }); g.label('4', 2, 1.3, { size: 64, color: 'y', w: 7, k }); g.label('4', 6, 1.3, { size: 64, color: 'y', w: 7, k }); } g.pt(4, 16, { color: 'y', k: t, label: '(4, 16)', lp: 't', ls: 62 }); c.text('−16 + 32 = 16', 540, 1205, { size: 76, w: 7, color: 's', k: t });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Text: root = where the height is 0. A rock lands next to Ori.', draw(c, s) { c.punch(s, 7, '{a|Root} = where the\nheight is {y|0}', { size: 108, y: 470, small: '−x^2 + 8x = 0  →  x = 0 or x = 8', sy: 790, ss: 58, mood: 'laugh' }); } }
  ]
};
