/* 26 · The function that kills minus signs */
module.exports = {
  id: 26, family: 'piece', series: 'Curriculum', title: 'This function kills every minus sign',
  idea: 'Absolute value = distance from zero, and a distance is never negative.',
  description: '|−5| = 5 and |5| = 5. Absolute value is the distance from zero. Its graph is a V, made of two rules: y = x on the right and y = −x on the left.',
  tags: ['absolute value', 'piecewise function', 'V graph', 'distance from zero', 'absolute value equation'],
  vo: [
    'This function kills every minus sign.',
    'Put in [[minus 5|−5]]: out comes 5. Put in 5: still 5!',
    'It is called absolute value. It asks one thing: how far are you from zero?',
    'Five steps left or five steps right, you walked five steps. A distance is never negative.',
    'Now the graph. Start with the line y = x. Then fold the negative part up. You get a V!',
    'So it is two rules in one. If x is 0 or more, keep it. If x is negative, flip the sign.',
    'Quick test: which numbers have absolute value 3? Two of them: 3 and [[minus 3|−3]].',
    'Remember: absolute value is distance from zero.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Slice!', story: 'Numbers −7, −2, −9 fly by. A bright blade slices off every minus sign.',
      draw(c, s) { const N = [['7', 0.25], ['2', 0.95], ['9', 1.65]]; c.text('No more {r|minus}!', 540, 262, { size: 110, w: 7 }); N.forEach(([n, t], i) => { const y = 480 + i * 240, k = s.clamp((s.T - t) / 0.18), f = Math.max(0, s.T - t - 0.12); c.text(n, 600, y, { size: 230, w: 7, color: k >= 1 ? 'g' : 'w' }); const mx = 430 - f * 330, my = y - f * 160 + f * f * 900; if (my < 1450) c.at(mx, my, { r: -f * 5 }, () => c.box(0, 0, 105, 30, { fill: 'r', r: 12 })); if (k > 0 && k < 1) c.line(300, y - 190, 300 + 330 * k, y - 190 + 380 * k, { color: 'w', w: 16 }); if (f > 0 && f < 0.35) c.line(330, y - 160, 560, y + 150, { color: `rgba(255,255,255,${0.8 - f * 2.2})`, w: 14 }); s.sfxAt('whoosh', t); s.sfxAt('pop', t + 0.15); }); } },
    { vo: [1, 1], name: 'The machine', story: 'A machine with two bars |x|. −5 goes in, 5 comes out. 5 goes in, 5 comes out.', tr: 'wipe',
      draw(c, s) { const a = s.w(1, '−5', 1.2, 'io'), b = s.w(1, '5', 0.4, 'back', 'ding'), d = s.w(1, '5#2', 0.9, 'io'), e = s.w(1, 'still', 0.5, 'back', 'ding'); const X = (q) => s.lerp(-140, 400, q); if (a > 0 && a < 1) c.card('−5', X(a), 640, { size: 110, w: 7, line: 'r', color: 'r', px: 26 }); if (d > 0 && d < 1) c.card('5', X(d), 640, { size: 110, w: 7, line: 'b', color: 'b', px: 36 }); c.machine(520, 620, 460, { label: '|x|', on: (a > 0 && a < 1) || (d > 0 && d < 1) ? 1 : 0, ls: 36 }); const out = d > 0 ? e : b; c.card('5', 905, 640, { size: 120, w: 7, line: 'g', color: 'g', k: out, px: 38 }); c.text(d > 0 ? '|5| = {g|5}' : '|−5| = {g|5}', 540, 262, { size: 130, w: 7, k: Math.max(0.001, d > 0 ? s.clamp(d * 3) : b) }); if (!(b > 0)) c.text('What comes out?', 540, 262, { size: 92, w: 7 }); c.ori(540, 1090, 115, { mood: e > 0 ? 'wow' : 'think' }); } },
    { vo: [2, 3], name: 'Distance', story: 'A number line street with a house at 0. Two walkers go 5 steps left and 5 steps right. Both step counters show 5.', tr: 'zoom',
      draw(c, s) {
        const y = 830, u = 84, X = (v) => 540 + v * u; c.text(s.on(3) ? 'Both walked {y|5}' : 'How far from {a|0}?', 540, 262, { size: 100, w: 7 }); c.line(X(-5.7), y, X(5.7), y, { w: 12, color: '#8d95dd' }); for (let v = -5; v <= 5; v++) { c.line(X(v), y - 14, X(v), y + 14, { w: 6, color: '#8d95dd' }); c.text(String(v).replace('-', '−'), X(v), y + 62, { size: 48, w: 7, color: v ? 's' : 'a' }); } c.house(540, y - 95, 190, { mark: false }); const l = s.w(3, 'left', 1.0, 'io', 'rise'), r = s.w(3, 'right', 1.0, 'io', 'rise'), al = s.at(2, 0.9, 0.5, 'back', 'pop'), W = (q, d) => { if (s.on(3) || al > 0) { const x = X(d * 5 * q); c.person(x + d * (1 - q) * 105, y - 6, 235, { color: d < 0 ? 'o' : 'b', dir: d, mark: false }); } }; W(l, -1); W(r, 1);
        [[l, -1, 'o'], [r, 1, 'b']].forEach(([q, d, col]) => { if (q > 0.02) { c.arrow(540, y + 140, X(d * 5 * q), y + 140, { color: col, w: 13 }); c.text(`${Math.round(5 * q)} steps`, 540 + d * 210, y + 212, { size: 68, w: 7, color: col }); } }); c.text('distance is never negative', 540, 1180, { size: 62, w: 6, color: 'y', k: s.w(3, 'never', 0.4) });
      } },
    { vo: [4, 5], name: 'Fold it', story: 'The line y = x. The part under the x-axis is folded up like paper: a V. Then the two rules are written on the two arms.', tr: 'wipe',
      draw(c, s) {
        const q = s.w(4, 'fold', 1.1, 'io', 'whoosh'), v = s.w(4, 'v', 0.4, 'back', 'win'); c.text(v > 0 || s.on(5) ? 'y = {a||x|}' : 'y = x', 540, 262, { size: 130, w: 7 }); const g = c.graph({ x: 160, w: 760, xr: [-6, 6], yr: [-6, 6], y: 350, h: 760, xt: 1, xtl: 2, yt: 1, ytl: 2 }); const k = s.at(4, 0.2, 1, 'io', 'rise'); g.fn((x) => x, { from: 0, color: 'g', k: s.clamp(k * 2 - 1), w: 13 }); if (q > 0) g.fn((x) => x, { to: 0, color: 's', w: 6, dash: [14, 14], a: 0.6 }); g.fn((x) => x * (1 - 2 * q), { to: 0, color: 'o', k: q > 0 ? 1 : s.clamp(k * 2), w: 13 }); g.pt(0, 0, { color: 'w' }); if (s.on(5)) { const a = s.w(5, 'keep', 0.4, 'back', 'ding'), b = s.w(5, 'flip', 0.4, 'back', 'ding'); g.label('{g|y = x}', 3.3, 1.3, { size: 66, w: 7, k: a, dx: 40 }); g.label('{o|y = −x}', -3.6, 1.3, { size: 66, w: 7, k: b, dx: -20 }); c.text('{o|x < 0: flip}     {g|x ≥ 0: keep}', 540, 1190, { size: 62, w: 7, k: a > 0 ? 1 : 0 }); }
      } },
    { vo: [6, 6], name: 'Quick test', story: 'The V with a flat line at height 3. It hits the V at −3 and 3.', tr: 'slide',
      draw(c, s) { const a = s.w(6, '3#2', 0.4, 'back', 'ding'), b = s.w(6, '−3', 0.4, 'back', 'ding'), l = s.w(6, '3', 0.8, 'out', 'pop'); c.text('|x| = {y|3}', 540, 262, { size: 140, w: 7 }); const g = c.graph({ x: 160, w: 760, xr: [-6, 6], yr: [-1.5, 7], y: 350, h: 700, xt: 1, xtl: 2, yt: 1, ytl: 2 }); g.fn(Math.abs, { w: 13 }); g.hline(3, { color: 'y', w: 9, k: l }); if (a > 0) g.seg(3, 3, 3, 0, { color: 'g', w: 7, dash: [14, 10] }); if (b > 0) g.seg(-3, 3, -3, 0, { color: 'o', w: 7, dash: [14, 10] }); g.pt(3, 3, { color: 'g', k: a }); g.pt(-3, 3, { color: 'o', k: b }); c.card('{o|x = −3}  or  {g|x = 3}', 540, 1165, { size: 82, w: 7, line: 'a', k: b, px: 40, py: 18 }); if (l > 0 && !(b > 0)) c.text(a > 0 ? '1 found…' : 'Think…', 540, 1165, { size: 76, w: 7, color: 's' }); } },
    { vo: [7, 7], name: 'Remember this', story: 'Text: |x| = distance from 0.', draw(c, s) { c.punch(s, 7, '{a||x|} = distance\nfrom {y|0}', { size: 128, y: 480, small: 'That is why it is never negative.', sy: 790, ss: 58 }); } }
  ]
};
