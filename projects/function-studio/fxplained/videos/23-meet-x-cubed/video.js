/* 23 · Meet y = x³ */
const f = (x) => x * x * x, G = { x: 160, w: 760, xr: [-3.2, 3.2], yr: [-11, 11], y: 350, h: 780, xt: 1, yt: 2, ytl: 4 };
module.exports = {
  id: 23, family: 'cub', series: 'Curriculum', title: 'Meet y = x³, the graph that never ends',
  idea: 'x³ keeps the sign: negative in, negative out. Spin it 180° and nothing changes.',
  description: 'The cubic parent function y = x³ falls forever on the left and rises forever on the right. f(2) = 8 and f(−2) = −8, so it has 180° spin symmetry around (0, 0): it is an odd function.',
  tags: ['cubic function', 'parent function', 'odd function', 'rotational symmetry', 'end behavior'],
  vo: [
    'This graph falls forever on one side and rises forever on the other.',
    'Meet y = [[x cubed|x^3]]. It means x times x times x.',
    'Put in 2: 2 times 2 times 2 is 8.',
    'Put in [[minus 2|−2]]: minus times minus is plus, times minus again is minus. So [[minus 8|−8]]!',
    'Compare it with [[x squared|x^2]]. That one hides the minus sign. [[x cubed|x^3]] keeps it.',
    'Now the magic trick. Spin the graph half a turn, and it lands exactly on itself!',
    'That is why it is called an odd function.',
    'Left side down, right side up, and a perfect spin. That is [[x cubed|x^3]].'
  ],
  scenes: [
    { vo: [0, 0], name: 'No floor, no ceiling', story: 'Camera flight along the curve y = x³: Ori rides from deep below, over the flat middle, up out of the picture.',
      draw(c, s) {
        c.text('No floor. No ceiling.', 540, 262, { size: 92, w: 7 }); const z = s.lerp(1, 1.9, s.E.io(s.clamp(s.T / 3))), g = c.graph(Object.assign({}, G, { h: 860, xr: [-3.2 * z ** 0.5, 3.2 * z ** 0.5], yr: [-13 * z, 13 * z], labels: false, xt: 1, yt: 4 })); g.fn(f, { w: 14 }); const u = s.clamp(s.T / 3.2), m = Math.cbrt(9.6 * z), x = s.lerp(-m * 1.1, m, u); const X = g.X(x), Y = g.Y(f(x)); g.clip(() => c.ori(X - 45, Y - 46, 50, { bob: 0, mood: u > 0.55 ? 'laugh' : 'wow', tilt: -0.4 })); c.arrow(g.X(-2.0), g.Y(-9 * z), g.X(-2.35), g.Y(-12.4 * z), { color: 'r', w: 12 }); c.arrow(g.X(1.7), g.Y(9 * z), g.X(2.0), g.Y(12.4 * z), { color: 'g', w: 12 }); c.text('{r|falls forever}', 640, g.Y(-9.6 * z), { size: 62, w: 7, ol: 8, k: s.at(0, 0) || 1 }); c.text('{g|rises forever}', 350, g.Y(8 * z), { size: 62, w: 7, ol: 8, k: s.w(0, 'rises', 0.35, 'back', 'pop') }); s.sfxAt('rise', 0.1);
      } },
    { vo: [1, 3], name: 'Try two numbers', story: 'x³ = x · x · x. Cards: 2 · 2 · 2 = 8 and (−2) · (−2) · (−2) = −8. Points appear on the graph.', tr: 'wipe',
      draw(c, s) {
        const h = s.on(3) ? `(−2)(−2)(−2) = {r|${s.w(3, '−8', 0.1) > 0 ? '−8' : s.w(3, 'plus', 0.1) > 0 ? '4 · (−2)' : '?'}}` : s.on(2) ? `2 · 2 · 2 = {g|${s.w(2, '8', 0.1) > 0 ? '8' : '?'}}` : 'x^3 = {a|x · x · x}'; c.text(h, 540, 262, { size: s.on(3) ? 74 : 104, w: 7, k: s.on(3) ? s.at(3, 0, 0.35) : s.on(2) ? s.at(2, 0, 0.35) : s.at(1, 0) }); const g = c.graph(G); g.fn(f, { k: s.w(1, 'x^3', 1.6, 'io', 'rise') }); const a = s.w(2, '8', 0.4, 'back', 'ding'), b = s.w(3, '−8', 0.4, 'back', 'ding'); if (a > 0) g.seg(2, 0, 2, 8 * s.clamp(a), { color: 'g', w: 7, dash: [16, 12] }); g.pt(2, 8, { color: 'g', k: a, label: '(2, 8)', lp: 'l', ls: 62 }); if (b > 0) g.seg(-2, 0, -2, -8 * s.clamp(b), { color: 'r', w: 7, dash: [16, 12] }); g.pt(-2, -8, { color: 'r', k: b, label: '(−2, −8)', lp: 'r', ls: 62 }); c.text('negative in → negative out', 540, 1205, { size: 62, w: 6, color: 'y', k: s.w(3, '−8', 0.4, 'back', null, 0.4) });
      } },
    { vo: [4, 4], name: 'x² hides it', story: 'x² and x³ side by side for x = −2: x² gives +4 (sign hidden), x³ gives −8 (sign kept).', tr: 'slide',
      draw(c, s) { c.text('Where does {y|−2} go?', 540, 262, { size: 96, w: 7 }); const o = { w: 440, h: 560, y: 390, xr: [-3, 3], yr: [-10, 10], xt: 1, yt: 2, labels: false, xl: '', yl: '' }, k2 = s.w(4, 'x^2', 0.6, 'io', 'pop'), k3 = s.w(4, 'x^3', 0.6, 'io', 'pop'); const p = c.graph(Object.assign({}, o, { x: 70 })); p.fn((x) => x * x, { color: 'o', w: 12, k: Math.max(0.01, k2) }); p.pt(-2, 4, { color: 'y', k: s.w(4, 'hides', 0.4, 'back', 'ding') }); const q = c.graph(Object.assign({}, o, { x: 570 })); q.fn(f, { w: 12, k: Math.max(0.01, k3) }); q.pt(-2, -8, { color: 'y', k: s.w(4, 'keeps', 0.4, 'back', 'ding') }); c.text('{o|x^2}', 290, 1010, { size: 92, w: 7 }); c.text('{a|x^3}', 790, 1010, { size: 92, w: 7 }); c.card('+4  hidden', 290, 1150, { size: 66, w: 7, line: 'o', k: s.w(4, 'hides', 0.4), px: 28, py: 14 }); c.card('−8  kept', 790, 1150, { size: 66, w: 7, line: 'a', k: s.w(4, 'keeps', 0.4), px: 28, py: 14 }); } },
    { vo: [5, 6], name: 'The spin', story: 'A ghost copy of the curve turns 180° around the origin and lands exactly on the graph. Stamp: odd function.', tr: 'zoom',
      draw(c, s) { const r = s.w(5, 'spin', 1.9, 'io', 'whoosh'), d = s.w(5, 'exactly', 0.4, 'back', 'win'), o = s.w(6, 'odd', 0.45, 'back', 'ding'); c.text(o > 0 ? '{y|Odd} function' : `Spin: {y|${Math.round(180 * r)}°}`, 540, 262, { size: 110, w: 7, k: o > 0 ? o : 1 }); const g = c.graph(Object.assign({}, G, { yr: [-9, 9], xr: [-3.2, 3.2] })); g.fn(f, { a: 0.55 }); const cx = g.X(0), cy = g.Y(0); g.clip(() => { c.at(cx, cy, { r: r * Math.PI }, () => c.at(-cx, -cy, () => { const P = []; for (let x = -2.08; x <= 2.081; x += 0.04) P.push([g.X(x), g.Y(f(x))]); c.path(P, { color: 'y', w: 13, dash: [26, 16] }); c.circle(g.X(2), g.Y(8), 20, { fill: 'g', line: '#fff', lw: 5 }); })); }); g.pt(0, 0, { color: 'w' }); if (d > 0) { c.ping(cx, cy, s.clamp(s.sinceW(5, 'exactly') / 0.7), 'y', 380); g.label('(−2, −8)', -2, -8, { size: 54, dx: 160, color: 'g', k: d }); g.label('(2, 8)', 2, 8, { size: 54, dx: -105, dy: 62, color: 'g', k: d }); } c.text('f(−x) = −f(x)', 540, 1205, { size: 84, w: 7, k: o }); } },
    { vo: [7, 7], name: 'Remember this', story: 'A big x³ curve with Ori spinning in the middle.', draw(c, s) { const P = []; for (let x = -1.35; x <= 1.351; x += 0.03) P.push([540 + x * 340, 760 - f(x) * 210]); c.path(P, { color: 'a', w: 20, glow: true }); c.text('y = {a|x^3}', 330, 400, { size: 170, w: 7, k: s.at(7, 0, 0.45, 'back', 'win') }); c.confetti(s.since(7, 0.1), 60, 540, 700); c.ori(540, 760, 105, { bob: 0, tilt: s.w(7, 'spin', 1.1, 'io') * Math.PI * 2, mood: 'laugh', arm: [50, 50] }); c.text('{r|down}', 270, 1230, { size: 76, w: 7, k: s.w(7, 'down', 0.35) }); c.text('{g|up}', 800, 480, { size: 90, w: 7, k: s.w(7, 'up', 0.35) }); } }
  ]
};
