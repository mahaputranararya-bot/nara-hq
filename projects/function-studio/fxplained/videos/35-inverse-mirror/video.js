/* 35 · Every function has a mirror twin: f(x) = 2x + 3, inverse (x − 3) / 2 */
const F = (x) => 2 * x + 3, G = (x) => (x - 3) / 2;
const undo = (c, x, y, r, press) => { const d = press * 26; c.circle(x, y + 34, r, { fill: '#8f2437' }); c.circle(x, y + d, r, { fill: 'r', line: '#ffb3c0', lw: 8 }); const X = c.x, R = r * 0.46; X.strokeStyle = '#fff'; X.lineWidth = r * 0.15; X.lineCap = 'round'; X.beginPath(); X.arc(x, y + d + 4, R, -Math.PI * 0.85, Math.PI * 0.62); X.stroke(); const ax = x + R * Math.cos(-Math.PI * 0.85), ay = y + d + 4 + R * Math.sin(-Math.PI * 0.85); c.poly([[ax - r * 0.24, ay - r * 0.12], [ax + r * 0.16, ay - r * 0.22], [ax - r * 0.02, ay + r * 0.24]], { fill: 'w' }); };
const bump = (t, t0) => t > t0 && t < t0 + 0.3 ? Math.sin((t - t0) / 0.3 * Math.PI) : 0;
module.exports = {
  id: 35, family: 'base', series: 'Curriculum', title: 'Every function has an undo button. Almost.',
  idea: 'The inverse function reverses every step, and its graph is the mirror image in y = x.',
  description: 'f(x) = 2x + 3 doubles and adds 3. Its inverse (x − 3) ÷ 2 undoes it: subtract 3, then halve. Points swap, (1, 5) becomes (5, 1), so the graphs are mirror images in the line y = x. x² has no full undo, because 3 and −3 both give 9.',
  tags: ['inverse function', 'one to one function', 'y = x mirror', 'reflection', 'grade 10 functions'],
  vo: [
    'Every function has a secret undo button. Almost!',
    'This function doubles, then adds 3. Put in 1, get 5.',
    'To undo it, go backwards. First subtract 3, then halve. 5 becomes 1 again!',
    'That is the inverse function. In and out swap places. So the point [[1, 5|(1, 5)]] becomes [[5, 1|(5, 1)]].',
    'Do that for the whole line, and you get its mirror twin.',
    'The mirror is the line y = x.',
    'So why almost? Look at [[x squared|x^2]]. 3 gives 9. But [[minus 3|−3]] gives 9 too. Undo 9, and you get two answers!',
    'A perfect undo needs one input for every output.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Undo', story: 'A big red undo button. It is pressed: 5 jumps back to 1. Pressed again on 9: two answers, 3 or −3?',
      draw(c, s) { const t1 = 0.55, t2 = s.time(0, 'almost'), p = Math.max(bump(s.T, t1), bump(s.T, t2 + 0.05)), al = s.T > t2 - 0.25, dn = s.T > t2 + 0.2; c.text(al ? 'Almost!' : 'Undo button', 540, 262, { size: 124, w: 7, color: al ? 'r' : 'w' }); const big = al ? (dn ? '{y|3} or {y|−3}?' : '9') : s.T > t1 + 0.15 ? '{g|1}' : '5'; c.text(big, 540, 530, { size: al && dn ? 170 : 300, w: 7, k: 1 + 0.12 * Math.max(bump(s.T, t1 + 0.15), bump(s.T, t2 + 0.2)) }); undo(c, 540, 960, 190, p); s.sfxAt('pop', t1); s.sfxAt('ding', t1 + 0.15); s.sfxAt('pop', t2 + 0.05); s.sfxAt('buzz', t2 + 0.25); } },
    { vo: [1, 2], name: 'Steps and back', story: 'A chain: 1 → ×2 → 2 → +3 → 5. Below it the same chain backwards: 5 → −3 → 2 → ÷2 → 1.', tr: 'wipe',
      draw(c, s) {
        c.text(s.on(2) ? 'Now {r|undo} it' : 'The function', 540, 262, { size: 108, w: 7 }); const X = [150, 345, 540, 735, 930], row = (y, items, ks, rev) => { items.forEach((it, i) => { const k = ks[i]; if (k <= 0) return; if (i % 2) c.card(it, X[i], y, { size: 80, w: 7, line: rev ? 'r' : 'a', fill: rev ? '#3a1730' : '#1b2f5c', k, width: 170, height: 150 }); else c.text(it, X[i], y, { size: 130, w: 7, k, color: i === 0 ? (rev ? 'g' : 'w') : i === 4 ? 'y' : 's' }); }); const p = (ks[0] + ks[1] + ks[2] + ks[3] + ks[4]) / 5; if (p > 0.15) { const L = 740 * Math.min(1, p); rev ? c.arrow(910, y + 130, 910 - L, y + 130, { color: 'r', w: 13 }) : c.arrow(170, y + 130, 170 + L, y + 130, { color: 'a', w: 13 }); } };
        const q = [s.w(1, '1', 0.35, 'back', 'pop'), s.w(1, 'doubles', 0.35, 'back', 'pop'), s.w(1, '1', 0.35, 'back', null, 0.2), s.w(1, 'adds', 0.35, 'back', 'pop'), s.w(1, '5', 0.35, 'back', 'ding')]; row(520, ['1', '× 2', '2', '+ 3', '5'], q, false);
        if (s.on(2)) { const r = [s.w(2, '1', 0.4, 'back', 'ding'), s.w(2, 'halve', 0.35, 'back', 'pop'), s.w(2, 'subtract', 0.35, 'back', null, 0.35), s.w(2, 'subtract', 0.35, 'back', 'pop'), s.w(2, 'backwards', 0.35, 'back', 'whoosh')]; row(920, ['1', '÷ 2', '2', '− 3', '5'], r, true); }
      } },
    { vo: [3, 5], name: 'Mirror twins', story: 'Graph of y = 2x + 3 and point (1, 5). It swaps to (5, 1). The whole line flips over the mirror y = x.', tr: 'zoom',
      draw(c, s) {
        const a = s.w(3, '(1, 5)', 0.4, 'back', 'pop'), b = s.w(3, '(5, 1)', 0.7, 'io', 'ding'), m = s.w(4, 'line,', 1.3, 'io', 'whoosh', -0.2), y = s.w(5, 'mirror', 0.6, 'out', 'win'); c.text(y > 0 ? 'Mirror: {y|y = x}' : s.on(4) ? 'Mirror {r|twin}' : 'Swap {b|in} and {y|out}', 540, 262, { size: 104, w: 7 }); const g = c.graph({ x: 150, w: 780, xr: [-5, 8], yr: [-5, 8], y: 350, h: 780, xt: 1, xtl: 2, yt: 1, ytl: 2 }); g.fn((x) => x, { color: 'y', w: y > 0 ? 10 : 5, dash: [18, 14], a: y > 0 ? 1 : 0.45 }); g.fn(F, { w: 13, k: s.at(3, 0, 0.8, 'io') }); if (m > 0) { const L = (x) => [x + (F(x) - x) * m, F(x) + (x - F(x)) * m]; g.clip ? 0 : 0; c.x.save(); c.x.beginPath(); c.x.rect(150, 350, 780, 780); c.x.clip(); const p = L(-6), q = L(4); c.line(g.X(p[0]), g.Y(p[1]), g.X(q[0]), g.Y(q[1]), { color: 'r', w: 13 }); c.x.restore(); } g.pt(1, 5, { color: 'a', k: a, label: '(1, 5)', lp: 'l', ls: 60 }); if (b > 0) { const e = 1 + 4 * b, f = 5 - 4 * b; if (b < 1) g.pt(e, f, { color: 'r' }); else { g.pt(5, 1, { color: 'r' }); g.label('{r|(5, 1)}', 5.7, 2.95, { size: 60, w: 7 }); } g.seg(1, 5, e, f, { color: '#ffffff88', w: 5, dash: [12, 12] }); } if (m >= 1) { c.text('{a|2x + 3}', 300, 1185, { size: 80, w: 7 }); c.text('{r|(x − 3) ÷ 2}', 740, 1185, { size: 80, w: 7 }); } else if (b >= 1) c.text('(1, 5) ↔ (5, 1)', 540, 1185, { size: 84, w: 7 });
      } },
    { vo: [6, 6], name: 'Almost', story: 'The parabola x². 3 and −3 both land on 9. The undo from 9 goes two ways.', tr: 'slide',
      draw(c, s) { const p = s.w(6, '3', 0.4, 'back', 'pop'), n = s.w(6, '−3', 0.4, 'back', 'pop'), u = s.w(6, 'undo', 0.6, 'out', 'buzz'); c.text(u > 0 ? 'Undo 9: {r|which one?}' : 'y = x^2', 540, 262, { size: u > 0 ? 96 : 124, w: 7 }); const g = c.graph({ x: 150, w: 780, xr: [-4.4, 4.4], yr: [-1, 12], y: 350, h: 740, xt: 1, yt: 3, ytl: 3, fmty: (v) => v === 9 ? '' : String(v) }); g.fn((x) => x * x, { w: 13 }); if (u > 0) { c.arrow(g.X(0.2), g.Y(9), g.X(2.7 * u + 0.1), g.Y(9), { color: 'r', w: 13 }); c.arrow(g.X(-0.2), g.Y(9), g.X(-2.7 * u - 0.1), g.Y(9), { color: 'r', w: 13 }); g.pt(0, 9, { color: 'r', label: '9', lp: 'tr', ls: 72 }); } if (p > 0) g.seg(3, 0, 3, 9, { color: 'g', dash: [14, 12], w: 7 }); if (n > 0) g.seg(-3, 0, -3, 9, { color: 'o', dash: [14, 12], w: 7 }); g.pt(3, 9, { color: 'g', k: p }); g.pt(-3, 9, { color: 'o', k: n }); c.text('{o|−3 → 9}', 300, 1175, { size: 84, w: 7, k: n }); c.text('{g|3 → 9}', 770, 1175, { size: 84, w: 7, k: p }); } },
    { vo: [7, 7], name: 'Remember this', story: 'Text: undo works when every output has one input.', draw(c, s) { c.punch(s, 7, 'One {y|output},\none {b|input}', { size: 136, y: 470, small: 'Then the undo is perfect.', sy: 780, ss: 58 }); } }
  ]
};
