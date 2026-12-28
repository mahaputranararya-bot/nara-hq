/* 36 · Why anything to the power 0 is 1 */
const COL = ['#d4f7a0', '#A6E84F', '#78b32f'], ONE = ['#fff0b0', '#FFD44D', '#d9a21c'];
module.exports = {
  id: 36, family: 'exp', series: 'Curiosity', title: '5 to the power 0 is NOT 0',
  idea: 'Each step down in the exponent divides by the base, so the step after 5 is 5 ÷ 5 = 1.',
  description: '5³ = 125, 5² = 25, 5¹ = 5. Every step down means ÷ 5. So 5⁰ = 5 ÷ 5 = 1. The pattern even continues: 5⁻¹ = 1/5. It works for every base except 0, and that is why every graph y = bˣ goes through (0, 1).',
  tags: ['zero exponent', 'laws of exponents', 'power of zero', 'negative exponents', 'exponential function'],
  vo: [
    '5 to the power 0 is not 0. It is 1! Here is why.',
    'Look at the pattern. 5 to the 3 is 125. 5 squared is 25. 5 to the 1 is 5.',
    'Every step down, we divide by 5. So the next step is 5 divided by 5. That is 1!',
    'And it keeps going. One more step: one fifth. Then 1 over 25.',
    'It works for any number except 0. 2 to the 0? 1. A million to the 0? Also 1!',
    'That is why every exponential graph goes through the same point: [[0, 1|(0, 1)]].',
    'Think of it like this: you start at 1, and the power counts how often you multiply.',
    'Power 0: you have not multiplied yet. So you are still at 1.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Not zero', story: 'Huge 5⁰ = 0. A red cross smashes the 0. It turns into a glowing 1.',
      draw(c, s) { const x = s.w(0, 'not', 0.25, 'back', 'buzz'), o = s.w(0, '1', 0.45, 'elastic', 'win'); c.text('5^{{y|0}}', 540, 480, { size: 330, w: 7 }); c.text('=', 300, 860, { size: 220, w: 7, color: 's' }); if (o > 0) { c.glow(620, 860, 260 * o, '#FFD44D', 0.7); c.text('1', 620, 860, { size: 400, w: 7, color: 'y', k: o }); } else { c.text('0', 620 + (x > 0 ? Math.sin(s.T * 60) * 12 : 0), 860 - Math.abs(Math.sin(s.T * 5)) * 26, { size: 400, w: 7, color: x > 0 ? 'r' : 'w' }); if (x > 0) { c.line(470, 1030, 470 + 300 * Math.min(1, x), 1030 - 340 * Math.min(1, x), { color: 'r', w: 26 }); } } s.sfxAt('pop', 0.02); } },
    { vo: [1, 2], name: 'The pattern', story: 'Blocks: a cube of 125, a plate of 25, a stick of 5, and one single cube. Between them: ÷ 5.', tr: 'wipe',
      draw(c, s) {
        c.text(s.on(2) ? 'Each step: {o|÷ 5}' : 'See the pattern', 540, 262, { size: 104, w: 7 }); const X = [165, 430, 680, 900], N = [[5, 5, 5], [5, 5, 1], [1, 5, 1], [1, 1, 1]], V = ['125', '25', '5', '1'], K = [s.w(1, '125', 0.4, 'back', 'pop'), s.w(1, '25', 0.4, 'back', 'pop'), s.w(1, '5#3', 0.4, 'back', 'pop'), s.w(2, '1', 0.45, 'back', 'win')]; [0, 1, 2, 3].forEach((i) => { const k = K[i]; if (k > 0) { c.at(X[i], 780, { s: Math.max(0.05, k) }, () => c.cubes(0, 0, 27, ...N[i], { col: i === 3 ? ONE : COL })); c.text(V[i], X[i], 860, { size: 92, w: 7, k, color: i === 3 ? 'y' : 'w' }); } if (i < 3 || s.on(2)) c.text(`5^${3 - i}`, X[i], 980, { size: 84, w: 7, color: 'a', k: i < 3 ? Math.max(k, 0) : 1 }); });
        if (s.on(2)) [0, 1, 2].forEach((i) => { const k = s.w(2, i < 2 ? 'divide' : 'divided', 0.4, 'back', i === 1 ? null : 'tick', i === 1 ? 0.2 : 0); if (k > 0) { c.arrow(X[i] + 30, 1050, X[i + 1] - 30, 1050, { color: 'o', w: 10, k: Math.min(1, k), bend: 34 }); c.text('÷ 5', (X[i] + X[i + 1]) / 2, 1140, { size: 62, w: 7, color: 'o', k }); } });
      } },
    { vo: [3, 3], name: 'It keeps going', story: 'A ladder: 5¹ = 5, 5⁰ = 1, 5⁻¹ = 1/5, 5⁻² = 1/25. Each step ÷ 5.', tr: 'slide',
      draw(c, s) { c.text('Keep going down', 540, 262, { size: 100, w: 7 }); const R = [['5^1', '5', 1], ['5^0', '{y|1}', 1], ['5^{−1}', '@f{1}{5}', s.w(3, 'fifth', 0.4, 'back', 'ding')], ['5^{−2}', '@f{1}{25}', s.w(3, '25', 0.4, 'back', 'ding')]]; R.forEach(([a, b, k], i) => { const y = 430 + i * 220; if (k <= 0) return; c.text(a, 300, y, { size: 110, w: 7, color: 'a', k, align: 'center' }); c.text('=', 480, y, { size: 90, w: 7, color: 's', k }); c.text(b, 660, y, { size: i > 1 ? 88 : 120, w: 7, k }); if (i) { c.arrow(800, y - 190, 800, y - 20, { color: 'o', w: 10, k: Math.min(1, k), bend: -40 }); c.text('÷ 5', 915, y - 105, { size: 60, w: 7, color: 'o', k }); } }); } },
    { vo: [4, 4], name: 'Any number', story: 'Cards: 2⁰ = 1, 7⁰ = 1, 1,000,000⁰ = 1. A small note: 0⁰ is a special case.', tr: 'wipe',
      draw(c, s) { c.text('Any number? {g|Yes!}', 540, 262, { size: 100, w: 7 }); [['2^0', 'g', s.w(4, '2', 0.4, 'back', 'pop'), 460], ['7^0', 'b', s.w(4, '1', 0.4, 'back', 'pop', 0.25), 670], ['1,000,000^0', 'k', s.w(4, 'million', 0.4, 'back', 'pop'), 880]].forEach(([t, q, k, y]) => c.card(`${t} = {y|1}`, 540, y, { size: 118, w: 7, line: q, k, width: 880, py: 26 })); c.text('except base 0', 540, 1080, { size: 66, w: 7, color: 's', k: s.w(4, 'except', 0.4) }); } },
    { vo: [5, 5], name: 'Same point', story: 'Four curves: 2ˣ, 3ˣ, 5ˣ and 0.5ˣ. All cross at (0, 1).', tr: 'zoom',
      draw(c, s) { const p = s.w(5, '(0, 1)', 0.45, 'back', 'win'); c.text('All meet at {y|(0, 1)}', 540, 262, { size: 96, w: 7 }); const g = c.graph({ x: 140, w: 800, xr: [-3, 3], yr: [-0.6, 6], y: 350, h: 760, xt: 1, yt: 1, fmty: (v) => v === 1 ? '' : String(v) }); [[2, 'g'], [3, 'b'], [5, 'k'], [0.5, 'o']].forEach(([b, q], i) => g.fn((x) => Math.pow(b, x), { color: q, w: 11, k: s.at(5, 0.1 + i * 0.35, 1.1, 'io', i % 2 ? null : 'rise') })); if (s.sinceW(5, 'same') > 0) c.ping(g.X(0), g.Y(1), (s.sinceW(5, 'same') % 0.9) / 0.9, 'y', 150); g.pt(0, 1, { color: 'y', r: 22, k: Math.max(p, s.w(5, 'same', 0.35, 'back')) }); c.text('{g|2^x}   {b|3^x}   {k|5^x}   {o|0.5^x}', 540, 1185, { size: 88, w: 7 }); } },
    { vo: [6, 7], name: 'Count the multiplying', story: 'Start at 1. ×5 gives 5, ×5 gives 25. Then back: power 0 means no ×5 at all, so 1.', tr: 'slide',
      draw(c, s) { const L = s.on(7); if (!L) { c.text('Start at {y|1}', 540, 262, { size: 116, w: 7 }); const st = s.start(6), n = [s.w(6, 'start', 0.4, 'back', 'pop'), s.w(6, 'power', 0.4, 'back', 'tick'), s.w(6, 'multiply', 0.4, 'back', 'tick')]; void st; [['5^0', '1'], ['5^1', '1 {o|× 5}'], ['5^2', '1 {o|× 5 × 5}']].forEach(([a, b], i) => { const y = 520 + i * 230; c.text(a, 180, y, { size: 116, w: 7, color: 'a', k: n[i] }); c.text(`= ${b}`, 320, y, { size: 110, w: 7, k: n[i], align: 'left' }); }); } else c.punch(s, 7, '5^{{y|0}} = 1', { size: 200, y: 500, small: 'No multiplying yet: still at 1.', sy: 760, ss: 58 }); } }
  ]
};
