/* 20 · The line with a missing point */
const G = { x: 160, w: 760, xr: [-3.4, 5], yr: [-1.6, 6.8], y: 350, h: 760, xt: 1, yt: 1 };
const L = (x) => x + 2;
module.exports = {
  id: 20, family: 'rat', series: 'Curriculum', title: 'This line has a hole in it',
  idea: 'If a factor cancels, the graph gets a hole, not a wall.',
  description: 'y = (x² − 4)/(x − 2) simplifies to y = x + 2, a straight line. But x = 2 is still banned, because it makes the bottom zero. So the line has a hole at (2, 4).',
  tags: ['hole in a graph', 'removable discontinuity', 'rational function', 'factoring', 'domain'],
  vo: [
    'This looks like a normal line. But one point is missing!',
    'Its rule is [[x squared minus 4|x^2 − 4]], over x minus 2.',
    'Factor the top: x minus 2, times x plus 2.',
    'The x minus 2 cancels. We are left with y = x + 2. Just a line!',
    'But try x equals 2 in the first rule. 0 over 0! That is not allowed.',
    'So 2 is still banned. The line has a tiny hole at 2, 4.',
    'Come close, and you get 3.9, 3.99, 3.999. So close to 4, but never there.',
    'If it cancels, it is a hole. If it does not, it is a wall.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Something is missing', story: 'A straight line. Ori walks along it and suddenly falls through a tiny hole. The camera marks the hole.',
      draw(c, s) {
        c.text('A normal line?', 540, 262, { size: 110, w: 7 }); const g = c.graph(Object.assign({ labels: false }, G)); g.fn(L, {}); const t = s.T, X = 2, u = Math.min(1, t / 1.15), x = s.lerp(-2.4, X, u), drop = t > 1.25 ? Math.pow(t - 1.25, 2) * 1500 : 0, hx = g.X(2), hy = g.Y(4); const k = s.at(0, 1.1, 0.35, 'back', 'buzz'); g.pt(2, 4, { color: 'y', open: true, k: Math.max(0.55, k), r: 24 }); s.sfxAt('rise', 0.05); s.sfxAt('whoosh', 1.3);
        const oy = g.Y(L(x)) - 74 + drop; if (oy < 1500) g.clip(() => c.ori(g.X(x) - (t < 1.25 ? 22 : 0), oy, 58, { bob: 0, mood: t > 1.1 ? 'wow' : 'happy', tilt: t < 1.15 ? Math.sin(t * 12) * 0.15 : (t - 1.15) * 3 })); if (k > 0) { c.ping(hx, hy, s.clamp((t - 1.15) / 0.7), 'y', 170); c.arrow(hx + 190, hy + 210, hx + 32, hy + 36, { color: 'y', w: 12, k }); c.text('{y|missing!}', 750, 890, { size: 84, w: 7, ol: 10, k: s.w(0, 'missing', 0.35, 'back') || s.at(0, 1.4, 0.35) }); }
      } },
    { vo: [1, 3], name: 'Cancel it', story: 'The rule (x² − 4)/(x − 2). The top is factored, the two (x − 2) cards get crossed out, and y = x + 2 is left.', tr: 'wipe',
      draw(c, s) {
        const a = s.w(1, 'x^2', 0.4, 'back', 'pop'), b = s.w(2, 'x', 0.45, 'back', 'pop'), x = s.w(3, 'cancels', 0.4, 'out', 'whoosh'), r = s.w(3, 'y', 0.45, 'back', 'win'); c.text('y = @f{x^2 − 4}{x − 2}', 540, 380, { size: 130, w: 7, k: Math.max(a, 0.001) || 0.001 }); if (a <= 0) c.text('What is the rule?', 540, 380, { size: 88, w: 7 }); c.arrow(540, 520, 540, 600, { color: 's', w: 9, k: b }); if (b > 0.25) c.at(540, 760, { s: b }, () => { c.text('y =', -390, 0, { size: 110, w: 7 }); c.line(-270, 0, 400, 0, { w: 9 }); c.card('x − 2', -105, -90, { size: 88, w: 7, line: x > 0 ? 'r' : 'a', px: 26, py: 14 }); c.card('x + 2', 235, -90, { size: 88, w: 7, line: 'g', px: 26, py: 14 }); c.card('x − 2', 65, 90, { size: 88, w: 7, line: x > 0 ? 'r' : 'a', px: 26, py: 14 }); if (x > 0) { c.line(-230, -40, 20, -140, { color: 'r', w: 15, k: x }); c.line(-60, 140, 190, 40, { color: 'r', w: 15, k: x }); } });
        c.card('y = {g|x + 2}', 540, 1080, { size: 124, w: 7, line: 'g', k: r, px: 50, py: 22 }); c.text('just a line!', 540, 1215, { size: 64, w: 6, color: 's', k: s.w(3, 'just', 0.4) });
      } },
    { vo: [4, 4], name: 'Zero over zero', story: 'x = 2 is dropped into the rule machine: (4 − 4)/(2 − 2) = 0/0. The machine shakes and shows an error.', tr: 'slide',
      draw(c, s) {
        const z = s.w(4, '0', 0.4, 'back', 'buzz'), sh = z > 0 && s.sinceW(4, '0') < 0.8 ? Math.sin(s.T * 80) * 9 : 0; c.text('Try {y|x = 2}', 540, 262, { size: 110, w: 7 }); c.at(sh, 0, () => c.text(`@f{2^2 − 4}{2 − 2}  =  ${z > 0 ? '{r|@f{0}{0}}' : '?'}`, 540, 580, { size: 150, w: 7, k: s.w(4, '2', 0.4, 'back', 'pop') || 0.001 })); c.card('{r|0 ÷ 0} is not allowed', 540, 880, { size: 76, w: 7, line: 'r', k: s.w(4, 'not', 0.4, 'back', 'pop'), px: 36, py: 20 }); c.glitch(540, 1110, 95, { mood: 'happy', k: s.w(4, '0', 0.4) });
      } },
    { vo: [5, 6], name: 'The hole', story: 'Zoom on the hole at (2, 4). A dot walks closer: 3.9, 3.99, 3.999, but never reaches 4.', tr: 'zoom',
      draw(c, s) {
        const q = s.on(6) ? s.E.io(s.clamp(s.since(6) / 1.2)) : 0, w = s.lerp(4.2, 0.42, q), g = c.graph({ x: 160, w: 760, y: 350, h: 760, xr: [s.lerp(0.8, 2, q) - w, s.lerp(0.8, 2, q) + w], yr: [s.lerp(2.6, 4, q) - w, s.lerp(2.6, 4, q) + w], xt: q > 0.5 ? 0.1 : 1, yt: q > 0.5 ? 0.1 : 1, xtl: q > 0.5 ? 0.2 : 1, ytl: q > 0.5 ? 0.2 : 1, fmtx: (v) => +v.toFixed(1), fmty: (v) => +v.toFixed(1), axis: q < 0.5 }); const vals = [['3.9', 1.9], ['3.99', 1.99], ['3.999', 1.999]]; let cur = null; vals.forEach(([t, x], i) => { const k = s.w(6, t, 0.35, 'out', i === 2 ? 'ding' : 'tick'); if (k > 0) cur = [t, x, k, i]; }); g.fn(L, {}); g.pt(2, 4, { color: 'y', open: true, r: 24, label: s.on(6) ? null : 'hole (2, 4)', lp: 'tl', ls: 64, k: s.at(5, 0, 0.3) });
        if (s.on(5) && !s.on(6)) c.ping(g.X(2), g.Y(4), (s.since(5) * 0.9) % 1, 'y', 150); if (cur) { g.pt(cur[1], L(cur[1]), { color: 'g', r: 13 }); c.text(`y = {g|${cur[0]}…}`.replace('…', ''), 540, 262, { size: 110, w: 7 }); } else c.text(s.on(6) ? 'Come closer…' : '2 is still {r|banned}', 540, 262, { size: 96, w: 7 }); c.text('close to 4, but never there', 540, 1200, { size: 62, w: 6, color: 'y', k: s.w(6, 'never', 0.4) });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Two small graphs: a line with a hole (it cancels) and a curve with a wall (it does not cancel).', tr: 'wipe',
      draw(c, s) {
        const a = s.w(7, 'hole', 0.4, 'back', 'pop'), b = s.w(7, 'wall', 0.4, 'back', 'win'); c.text('Hole or wall?', 540, 262, { size: 110, w: 7 }); const o = { w: 430, h: 480, y: 420, xr: [-1, 5], yr: [-1, 7], xt: 1, yt: 1, labels: false, xl: '', yl: '' }; const g = c.graph(Object.assign({}, o, { x: 80 })); g.fn(L, { from: -1, to: 5, w: 11 }); g.pt(2, 4, { open: true, color: 'y', r: 20 }); const g2 = c.graph(Object.assign({}, o, { x: 570, yr: [-4, 4] })); g2.fn((x) => 1 / (x - 2), { from: -1, to: 1.98, w: 11 }); g2.fn((x) => 1 / (x - 2), { from: 2.02, to: 5, w: 11 }); g2.vline(2, { color: 'r', w: 8 }); c.text('@f{(x − 2)(x + 2)}{x − 2}', 295, 985, { size: 58, w: 7 }); c.text('@f{1}{x − 2}', 785, 985, { size: 58, w: 7 }); c.card('{y|hole}', 295, 1150, { size: 88, w: 7, line: 'y', k: a, px: 40, py: 14 }); c.card('{r|wall}', 785, 1150, { size: 88, w: 7, line: 'r', k: b, px: 40, py: 14 }); if (b > 0) c.confetti(s.sinceW(7, 'wall'), 50, 540, 640);
      } }
  ]
};
