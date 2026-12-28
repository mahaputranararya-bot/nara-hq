/* 60 · Name that graph! A quiz with 6 function families, 3 seconds each, plus a bonus */
const G = [
  { n: 'Linear', c: '#FFC83D', e: 'x + 1', f: (x) => x + 1 },
  { n: 'Quadratic', c: '#FF8A4C', e: 'x^2 − 3', f: (x) => x * x - 3 },
  { n: 'Absolute value', c: '#FF9FD0', e: '|x| − 2', f: (x) => Math.abs(x) - 2 },
  { n: 'Exponential', c: '#A6E84F', e: '2^x', f: (x) => Math.pow(2, x) },
  { n: 'Sine', c: '#FF7DB2', e: '3 sin x', f: (x) => 3 * Math.sin(x) },
  { n: 'Rational', c: '#A696FF', e: '@f{4}{x}', f: (x) => 4 / x, gap: true }
];
const mini = (c, q, cx, cy, w, h, k) => { if (k <= 0) return; c.at(cx, cy, { s: Math.min(1.08, k) }, () => { c.box(0, 0, w, h, { fill: '#1b1d47', line: q.c, r: 30 }); const u = h / 10; c.line(-w / 2 + 14, 0, w / 2 - 14, 0, { color: '#8d95dd', w: 5 }); c.line(0, -h / 2 + 12, 0, h / 2 - 12, { color: '#8d95dd', w: 5 }); const parts = q.gap ? [[-w / 2 / u, -0.05], [0.05, w / 2 / u]] : [[-w / 2 / u, w / 2 / u]]; parts.forEach(([a, b]) => { const p = []; for (let i = 0; i <= 120; i++) { const x = a + (b - a) * i / 120, y = q.f(x); if (Math.abs(y) < 4.7 && Math.abs(x * u) < w / 2 - 12) p.push([x * u, -y * u]); } c.path(p, { color: q.c, w: 11 }); }); }); };
const grid = (c, k, names) => G.forEach((q, i) => { const x = 285 + (i % 2) * 510, y = 480 + Math.floor(i / 2) * 285; mini(c, q, x, y, 470, names ? 200 : 255, k(i)); if (names) c.text(q.n, x, y + 138, { size: 54, w: 7, color: q.c, k: k(i) }); });
const quiz = (n) => ({ vo: [2 * n - 1, 2 * n], name: `Graph ${n}: ${G[n - 1].n}`, story: `The graph of y = ${G[n - 1].e.replace('@f{4}{x}', '4/x')} is drawn. A 3-second timer runs. Then the name “${G[n - 1].n}” and the equation appear.`, tr: ['wipe', 'slide', 'zoom'][n % 3],
  draw(c, s) {
    const q = G[n - 1], L = 2 * n - 1, A = L + 1, t0 = s.start(A) - 3.05, left = 3 - (s.T - t0), z = s.at(A, 0, 0.45, 'back', 'win'), k = s.at(L, 0.05, 0.75, 'out', 'rise');
    c.text(z > 0 ? `y = ${/^@f/.test(q.e) ? '@f{4}{x}' : q.e}` : `Graph ${n} of 6`, 540, 262, { size: z > 0 && q.gap ? 82 : 118, w: 7, color: z > 0 ? q.c : 'w' });
    const g = c.graph({ x: 127, w: 826, xr: [-5.9, 5.9], yr: [-5, 5], y: 375, h: 700, xt: 1, yt: 1, xl: '', yl: '', labels: false });
    if (q.gap && z > 0) { g.vline(0, { color: 'y', w: 9 }); g.hline(0, { color: 'y', w: 9 }); }
    if (q.gap) { g.fn(q.f, { from: -5.9, to: -0.6, color: q.c, w: 19, k }); g.fn(q.f, { from: 0.6, to: 5.9, color: q.c, w: 19, k }); } else g.fn(q.f, { color: q.c, w: 19, k });
    if (n === 2 && z > 0) g.pt(0, -3, { color: 'y', r: 20, k: z });
    if (n === 3 && z > 0) { c.ping(g.X(0), g.Y(-2), s.clamp(s.since(A) / 0.8), 'y', 110); g.pt(0, -2, { color: 'y', r: 20, k: z }); }
    if (n === 4 && z > 0) c.arrow(g.X(3.4), g.Y(1), g.X(3.4), g.Y(4.2), { color: 'y', w: 16, k: s.at(A, 0.6, 0.5, 'out') });
    if (n === 5 && z > 0) { const m = s.at(A, 0.6, 0.8, 'io'); [[-Math.PI * 1.5, 0], [Math.PI / 2, 1]].forEach(([x, i]) => g.pt(x, 3, { color: 'y', r: 18, k: i ? s.clamp(m * 2 - 1) : s.clamp(m * 3) })); if (m > 0) c.arrow(g.X(-4.6), g.Y(4), g.X(-4.6 + 6.1 * m), g.Y(4), { color: 'y', w: 13 }); }
    if (n === 1 && z > 0) { c.line(g.X(1), g.Y(2), g.X(3), g.Y(2), { color: 'w', w: 11 }); c.line(g.X(3), g.Y(2), g.X(3), g.Y(4), { color: 'w', w: 11 }); }
    if (z <= 0) { const u = s.clamp(left / 3), d = Math.max(1, Math.min(3, Math.ceil(left))), p = []; for (let i = 0; i <= 60; i++) { const a = -Math.PI / 2 - 2 * Math.PI * u * i / 60; p.push([540 + 84 * Math.cos(a), 1200 + 84 * Math.sin(a)]); } c.circle(540, 1200, 92, { fill: '#1b1d47', line: '#4b5199', lw: 8 }); if (u > 0.01) c.path(p, { color: left < 1 ? 'r' : 'y', w: 16 }); c.text(String(d), 540, 1202, { size: 120, w: 7 }); } else { c.card(q.n + '!', 540, 1195, { size: 118, w: 7, line: q.c, color: q.c, k: z, px: 46, py: 14 }); if (n === 6) c.confetti(s.since(A), 70, 540, 700); }
    [0, 1, 2].forEach((i) => s.sfxAt('tick', t0 + i));
  } });
module.exports = {
  id: 60, family: 'base', series: 'Curriculum', title: 'Name that graph! 6 graphs, 3 seconds each',
  idea: 'Every function family has a shape that you can recognise in seconds.',
  description: 'A quick quiz: linear, quadratic, absolute value, exponential, sine and rational. You have 3 seconds for each graph. Then try the bonus graph and write the name in the comments! (Bonus answer: it is a logarithm, y = log₂ x.)',
  tags: ['function quiz', 'graphs of functions', 'math quiz', 'function families', 'name the graph'],
  vo: [
    '6 graphs, 3 seconds each. Can you name them all?',
    { v: 'Number 1!', pad: 2.9 }, 'Linear! It is a straight line.',
    { v: 'Number 2!', pad: 2.9 }, 'Quadratic! It is a U shape.',
    { v: 'Number 3!', pad: 2.9 }, 'Absolute value! A sharp V.',
    { v: 'Number 4!', pad: 2.9 }, 'Exponential! It grows faster and faster.',
    { v: 'Number 5!', pad: 2.9 }, 'Sine! A wave that repeats.',
    { v: 'Number 6!', pad: 2.9 }, 'Rational! 2 parts that never meet.',
    { v: 'How many did you get?', pad: 1 },
    { v: 'Bonus round: name this one in the comments!', pad: 1.4 }
  ],
  scenes: [
    { vo: [0, 0], name: 'Six graphs', story: 'Six small graphs in six colours. A timer of 3 seconds.',
      draw(c, s) { c.text('Name that {y|graph}!', 540, 262, { size: 116, w: 7 }); grid(c, (i) => 1 + 0.06 * Math.max(0, Math.sin((s.T * 1.5 - i * 0.35) * 3)), false); [0, 1, 2, 3, 4, 5].forEach((i) => s.sfxAt('pop', 0.12 + i * 0.35)); c.text('{y|3 seconds} each', 540, 1265, { size: 84, w: 7, k: s.w(0, 'seconds', 0.4, 'back', 'ding') }); } },
    quiz(1), quiz(2), quiz(3), quiz(4), quiz(5), quiz(6),
    { vo: [13, 13], name: 'Your score', story: 'All six graphs with their names.', tr: 'wipe',
      draw(c, s) { c.text('Your {y|score}?', 540, 262, { size: 118, w: 7 }); grid(c, (i) => s.at(13, 0.05 + i * 0.12, 0.35, 'back', 'pop'), true); } },
    { vo: [14, 14], name: 'Bonus', story: 'A mystery graph (a logarithm) with a question mark. “Comment!”', tr: 'zoom',
      draw(c, s) { c.text('Bonus: {y|name it}!', 540, 262, { size: 112, w: 7 }); const g = c.graph({ x: 127, w: 826, xr: [-1.6, 10.2], yr: [-4, 6], y: 375, h: 700, xt: 1, yt: 1, xl: '', yl: '', labels: false }); g.fn((x) => Math.log2(x), { from: 0.06, color: 'a', w: 19, k: s.at(14, 0.05, 1.1, 'out', 'rise') }); g.pt(1, 0, { color: 'y', r: 20, k: s.at(14, 0.9, 0.4, 'back', 'pop') }); c.text('?', g.X(7.6), g.Y(-1.4), { size: 260, w: 7, color: 'y', k: s.at(14, 0.6, 0.4, 'back', 'ding') }); c.card('{y|comment} your answer', 540, 1195, { size: 82, w: 7, line: 'y', k: s.w(14, 'name', 0.45, 'back', 'win'), px: 40, py: 16 }); } }
  ]
};
