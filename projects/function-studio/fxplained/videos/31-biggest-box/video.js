/* 31 · The biggest box from one sheet */
const V = (x) => x * (12 - 2 * x) * (12 - 2 * x);
const iso = (cx, cy, u) => (X, Y, Z = 0) => [cx + (X - Y) * 0.866 * u, cy + (X + Y) * 0.5 * u - Z * u];
/* paper sheet 12 × 12, cut x, flaps at angle th (0 flat … 1 upright), n little cubes inside, off = how far the corners flew */
const sheet = (c, cx, cy, u, x, th, n = 0, off = null) => {
  const P = iso(cx, cy, u), h = (12 - 2 * x) / 2, a = th * Math.PI / 2, ox = h + x * Math.cos(a), z = x * Math.sin(a), line = '#7a4b18';
  const F = (pts, fill, al = 1) => c.fade(al, () => c.poly(pts.map((p) => P(...p)), { fill, line, lw: 5 }));
  F([[-h, -h], [h, -h], [h, h], [-h, h]], '#e9b872');
  F([[-h, -h], [-h, h], [-ox, h, z], [-ox, -h, z]], '#d79f55'); F([[-h, -h], [h, -h], [h, -ox, z], [-h, -ox, z]], '#c98f45');
  let left = n; const b = Math.round(h * 2), L = Math.ceil(x); for (let k = 0; k < L && left > 0; k++) { const m = Math.min(left, b * b); left -= m; for (let q = 0; q < m; q++) { const i = q % b, j = Math.floor(q / b), X = -h + i, Y = -h + j; c.poly([P(X, Y, k + 1), P(X + 1, Y, k + 1), P(X + 1, Y + 1, k + 1), P(X, Y + 1, k + 1)], { fill: '#8ff0e0', line: '#1d6f66', lw: 2 }); c.poly([P(X, Y + 1, k + 1), P(X + 1, Y + 1, k + 1), P(X + 1, Y + 1, k), P(X, Y + 1, k)], { fill: '#3fc7b3', line: '#1d6f66', lw: 2 }); c.poly([P(X + 1, Y, k + 1), P(X + 1, Y + 1, k + 1), P(X + 1, Y + 1, k), P(X + 1, Y, k)], { fill: '#2ba492', line: '#1d6f66', lw: 2 }); } }
  const fa = n > 0 ? 0.45 : th > 0.5 ? 0.86 : 1; F([[-h, h], [h, h], [h, ox, z], [-h, ox, z]], '#f3cb8d', fa); F([[h, -h], [h, h], [ox, h, z], [ox, -h, z]], '#e2ad63', fa);
  if (off !== null && off < 1) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { const d = off * 5, q = (X, Y) => [sx * (h + X * x) + sx * d, sy * (h + Y * x) + sy * d, 0]; c.fade(1 - off, () => c.poly([q(0, 0), q(1, 0), q(1, 1), q(0, 1)].map((p) => P(...p)), { fill: off > 0 ? '#ff8f8f' : '#e9b872', line, lw: 5 })); });
};
module.exports = {
  id: 31, family: 'cub', series: 'Curiosity', title: 'Cut 4 corners. Which cut makes the biggest box?',
  idea: 'The volume of a folded box is a cubic function of the cut. Its hill top is the best cut.',
  description: 'Take a 12 cm by 12 cm sheet. Cut a square of side x from every corner and fold. The volume is V = x(12 − 2x)², a cubic. x = 1 gives 100, x = 5 gives only 20, and the best cut is x = 2 with 128 cubic centimetres.',
  tags: ['cubic function', 'volume of a box', 'optimization', 'maximum of a cubic', 'open box problem'],
  vo: [
    'Cut four corners. Which cut makes the biggest box?',
    'Take a square sheet, 12 by 12 centimetres. Cut a square from every corner. Fold it up!',
    'Cut 1 centimetre. The box is 10 by 10 by 1. It holds 100 cubes.',
    'Cut 5 centimetres. The box is 2 by 2 by 5. Only 20! Tall, but far too thin.',
    'So call the cut x. The volume is [[x times 12 minus 2x, squared|x(12 − 2x)^2]].',
    'That is a cubic. The volume goes up, then down. The top is at x = 2.',
    'Cut 2 centimetres: 8 by 8 by 2. It holds 128. The winner!',
    'Not the tallest box. Not the widest box. The best one is in between.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Changing box', story: 'A paper box changes shape: flat and wide, then tall and thin. The volume number runs up and down.',
      draw(c, s) { const x = 3 - 2.4 * Math.cos(s.T * 2.2); c.text('Biggest box?', 540, 262, { size: 124, w: 7 }); sheet(c, 540, 700, 44, x, 1); c.card(`volume {a|${Math.round(V(x))}}`, 540, 1140, { size: 96, w: 7, line: 'a', width: 620, py: 18 }); s.sfxAt('rise', 0.1); s.sfxAt('whoosh', 1.4); } },
    { vo: [1, 1], name: 'Cut and fold', story: 'A flat 12 × 12 sheet. Four corner squares fly away. The four sides fold up.', tr: 'wipe',
      draw(c, s) { const cut = s.w(1, 'cut', 0.9, 'io', 'whoosh', 0.15), f = s.w(1, 'fold', 0.8, 'io', 'pop'), x = 3; c.text(f > 0 ? 'Fold it up' : cut > 0 ? 'Cut the corners' : 'One sheet of paper', 540, 262, { size: 100, w: 7 }); sheet(c, 540, 680, 44, x, f, 0, cut); if (!(cut > 0)) { c.text('12 cm', 270, 900, { size: 72, w: 7, color: 'y', k: s.w(1, '12', 0.35, 'back', 'tick') }); c.text('12 cm', 810, 900, { size: 72, w: 7, color: 'y', k: s.w(1, '12#2', 0.35, 'back', 'tick') }); } } },
    { vo: [2, 3], name: 'Count the cubes', story: 'Box 10 × 10 × 1 fills with 100 little cubes. Box 2 × 2 × 5 fills with only 20.', tr: 'slide',
      draw(c, s) { const L = s.on(3), i = L ? 3 : 2, x = L ? 5 : 1, tot = L ? 20 : 100, n = s.w(i, L ? 'only' : 'holds', L ? 0.6 : 1.0, 'lin', 'rise'), d = s.w(i, L ? '2' : '10', 0.4, 'back', 'pop'); c.text(`Cut {y|${x} cm}`, 540, 262, { size: 124, w: 7, k: s.at(i, 0, 0.3) }); sheet(c, 540, L ? 820 : 680, L ? 74 : 44, x, 1, Math.floor(tot * n)); c.text(L ? '2 × 2 × 5' : '10 × 10 × 1', 540, 1030, { size: 88, w: 7, color: 's', k: d }); c.card(`{a|${Math.floor(tot * n)}} cubes`, 540, 1170, { size: 96, w: 7, line: L && n >= 1 ? 'r' : 'a', k: n > 0 ? 1 : 0, width: 520, py: 14 }); } },
    { vo: [4, 5], name: 'The cubic', story: 'The formula V = x(12 − 2x)² and its curve from 0 to 6. Points (1, 100), (5, 20) and the top (2, 128).', tr: 'zoom',
      draw(c, s) { const k = s.w(4, 'x', 0.4), f = s.w(4, 'x(12 − 2x)^2', 0.45, 'back', 'pop'), t = s.w(5, '2', 0.45, 'back', 'win'); c.text(f > 0 ? 'V = x(12 − 2x)^2' : 'Cut = {y|x}', 540, 262, { size: 104, w: 7, k: f > 0 ? f : 1 }); void k; const g = c.graph({ x: 140, w: 800, xr: [0, 6.5], yr: [0, 152], y: 350, h: 760, xt: 1, yt: 20, ytl: 40, xl: 'cut x', yl: 'volume' }); g.fn(V, { from: 0, to: 6, k: s.w(4, 'volume', 2.4, 'io', 'rise'), w: 14 }); g.pt(1, 100, { color: 's', k: s.w(4, 'volume', 0.3, 'out', null, 1.0), label: '100', lp: 'r', ls: 56 }); g.pt(5, 20, { color: 's', k: s.w(4, 'volume', 0.3, 'out', null, 2.0), label: '20', lp: 'tr', ls: 56 }); if (t > 0) g.seg(2, 0, 2, 128, { color: 'y', dash: [16, 12], w: 7 }); g.pt(2, 128, { color: 'y', r: 22, k: t }); g.label('{y|top: x = 2}', 3.55, 140, { size: 60, w: 7, k: t }); c.text('up, then down', 540, 1190, { size: 78, w: 7, k: s.w(5, 'down', 0.4) }); } },
    { vo: [6, 6], name: 'The winner', story: 'The 8 × 8 × 2 box fills with 128 cubes. Crown and confetti.', tr: 'wipe',
      draw(c, s) { const n = s.w(6, 'holds', 1.0, 'lin', 'rise'), win = s.w(6, 'winner', 0.45, 'back', 'win'); c.text('Cut {y|2 cm}', 540, 262, { size: 124, w: 7 }); sheet(c, 540, 720, 52, 2, 1, Math.floor(128 * n)); c.text('8 × 8 × 2', 540, 1030, { size: 88, w: 7, color: 's', k: s.w(6, '8', 0.4, 'back', 'pop') }); c.card(`{a|${Math.floor(128 * n)}} cubes`, 540, 1170, { size: 96, w: 7, line: 'y', k: n > 0 ? 1 : 0, width: 520, py: 14 }); if (win > 0) { c.crown(540, 430, 170, { k: win, mark: false }); c.confetti(s.sinceW(6, 'winner'), 80, 540, 600); } } },
    { vo: [7, 7], name: 'Remember this', story: 'Three small boxes: tall, best, wide. The middle one wins.', draw(c, s) { c.text('The best is\n{y|in between}', 540, 360, { size: 122, w: 7 }); const T = [[150, 5, 20, 'tallest', s.w(7, 'tallest', 0.4, 'back', 'pop')], [800, 1, 100, 'widest', s.w(7, 'widest', 0.4, 'back', 'pop')], [400, 2, 128, 'cut 2', s.w(7, 'best', 0.4, 'back', 'win')]]; T.forEach(([x, q, v, l, k]) => { if (k <= 0) return; sheet(c, x, q === 5 ? 830 : 790, 24, q, 1, v); c.text(l, x, 960, { size: 60, w: 7, color: q === 2 ? 'y' : 's', k }); c.text(String(v), x, 1050, { size: 90, w: 7, color: q === 2 ? 'y' : 'w', k }); }); if (T[2][4] > 0) { c.crown(400, 640, 110, { mark: false }); c.confetti(s.sinceW(7, 'best'), 60, 540, 700); } } }
  ]
};
