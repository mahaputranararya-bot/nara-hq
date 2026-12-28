/* 16 · Is a circle a function? */
const top = (x) => Math.sqrt(Math.max(0, 25 - x * x)), bot = (x) => -top(x);
module.exports = {
  id: 16, family: 'base', series: 'Break the Model', title: 'A circle is NOT a function',
  idea: 'A function gives exactly one output for each input. A circle gives two.',
  description: 'The circle x² + y² = 25 has an equation and a graph, but it is not a function: at x = 3 it gives y = 4 and y = −4. Use the vertical line test to see it, then split the circle into two halves that both are functions.',
  tags: ['is a circle a function', 'vertical line test', 'function definition', 'relation vs function', 'equation of a circle'],
  vo: [
    'A circle is not a function. Fight me.',
    'But wait, it has an equation! [[x squared plus y squared equals 25|x^2 + y^2 = 25]].',
    'Yes, but a function has one strict rule: one input gives exactly one output.',
    'Try x equals 3. We get y equals 4. And also y equals [[minus 4|−4]]!',
    'Slide a vertical line across. If it ever hits the graph twice, it is not a function.',
    'Can we fix it? Yes! Cut the circle in half.',
    'The top half is a function. The bottom half is a function too.',
    'One input, one output. Break that rule, and you are out.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Fight me', story: 'A big circle wearing boxing gloves faces Ori. A red stamp says NOT a function.',
      draw(c, s) {
        const j = Math.abs(Math.sin(s.T * 6)) * 26, X = c.x; c.at(330, 700 - j, { r: Math.sin(s.T * 6) * 0.05 }, () => { c.circle(0, 0, 225, { fill: '#1b2150', line: 'a', lw: 26 }); [-70, 70].forEach((x) => { c.circle(x, -40, 36, { fill: '#fff' }); c.circle(x + 12, -34, 17, { fill: '#0d0f26' }); }); c.line(-115, -105, -35, -72, { w: 16 }); c.line(115, -105, 35, -72, { w: 16 }); X.strokeStyle = '#fff'; X.lineWidth = 13; X.lineCap = 'round'; X.beginPath(); X.arc(0, 120, 48, Math.PI * 1.2, Math.PI * 1.8); X.stroke(); });
        const g = (x, y) => { c.circle(x, y, 58, { fill: '#FF5C72' }); c.circle(x - 34, y + 22, 26, { fill: '#e04560' }); c.box(x, y + 62, 78, 34, { fill: '#fff', r: 10, shadow: 0 }); }; const q = Math.max(0, Math.sin(s.T * 6)) * 60; g(130 - 40, 880 - j * 0.6); g(560 + q, 760 - q * 0.6); c.ori(845, 800, 130, { mood: 'smug', look: [-1, 0], arm: [50, 20] }); c.text('Circle = function?', 540, 262, { size: 96, w: 7 });
        const k = s.w(0, 'not', 0.35, 'back', 'boom'); if (k > 0) c.at(540, 1130, { r: -0.05 }, () => c.card('{r|NOT} a function', 0, 0, { size: 104, w: 7, line: 'r', k, px: 44, py: 22 })); s.sfxAt('ding', 0.05); s.sfxAt('ding', 1.9);
      } },
    { vo: [1, 2], name: 'The rule', story: 'The equation of the circle with its graph. Then the rule card: 1 input → exactly 1 output.', tr: 'zoom',
      draw(c, s) {
        const e = s.w(1, 'x^2', 0.4, 'back', 'pop'); c.text(e > 0 ? 'x^2 + y^2 = {a|25}' : 'I have an equation!', 540, 262, { size: e > 0 ? 108 : 88, w: 7, k: e > 0 ? e : 1 }); const g = c.graph({ x: 200, w: 680, xr: [-7, 7], yr: [-7, 7], y: 340, h: 680, xt: 1, xtl: 3, yt: 1, ytl: 3 }); g.par((t) => 5 * Math.cos(t), (t) => 5 * Math.sin(t), 0, 2 * Math.PI, { k: s.at(1, 0, 1.2, 'io') }); const m = s.w(2, 'rule', 0.4); const a = s.since(1) * 1.3; c.circle(g.X(5 * Math.cos(a)), g.Y(5 * Math.sin(a)), 20, { fill: 'y', line: '#fff', lw: 5 });
        if (s.on(2)) { const k = s.w(2, 'one#2', 0.4) || s.w(2, 'one', 0.4); c.inout('1 input', '1 output', 540, 1150, k || 0, { gap: 250, size: 66, ax: 50, bx: 60 }); c.text('the strict rule', 540, 1062, { size: 50, w: 6, color: 'y', k: m }); }
      } },
    { vo: [3, 4], name: 'Two answers', story: 'x = 3 gives 4 and −4: two dots. Then a scanner line slides over the circle and turns red wherever it hits twice.', tr: 'wipe',
      draw(c, s) {
        const l = s.on(4); c.text(l ? 'Vertical line test' : 'Input {t|x = 3}', 540, 262, { size: 96, w: 7, k: l ? s.at(4, 0, 0.35) : 1 }); const g = c.graph({ xr: [-7, 7], yr: [-7, 7], x: 160, w: 760, y: 340, h: 760, xt: 1, xtl: 3, yt: 1, ytl: 3 }); g.par((t) => 5 * Math.cos(t), (t) => 5 * Math.sin(t), 0, 2 * Math.PI);
        if (!l) { const a = s.w(3, '4', 0.4, 'back', 'ding'), b = s.w(3, '−4', 0.4, 'back', 'buzz'), k = s.w(3, '3', 0.6, 'out', 'pop'); if (k > 0) g.seg(3, 0, 3, 4 * k, { color: 't', w: 8 }); g.pt(3, 0, { color: 't', k, label: '3', lp: 'br', ls: 60 }); g.pt(3, 4, { color: 'g', k: a, label: 'y = 4', lp: 'tr', ls: 60 }); if (b > 0) g.seg(3, 0, 3, -4 * s.clamp(b), { color: 'r', w: 8 }); g.pt(3, -4, { color: 'r', k: b, label: 'y = −4', lp: 'br', ls: 60 }); c.text('9 + 16 = 25  both work!', 540, 1200, { size: 74, w: 7, color: 'y', k: s.w(3, 'also', 0.4) }); }
        else { const tw = s.time(4, 'twice') + 0.1, x = s.T < tw ? s.lerp(-6.5, 6.4, s.E.io(s.clamp((s.T - s.start(4)) / (tw - s.start(4) - 0.7)))) + s.lerp(0, -3.4, s.E.io(s.clamp((s.T - tw + 0.7) / 0.7))) : 3, h = Math.abs(x) < 4.98; c.scan(g, x, h ? [top(x), bot(x)] : []); c.text(h ? '{r|2 hits} = not a function' : '0 hits', 540, 1200, { size: 78, w: 7 }); s.sfxAt('rise', s.start(4)); }
      } },
    { vo: [5, 6], name: 'Cut it', story: 'The circle is cut along the x-axis. The halves move apart and get their formulas: y = √(25 − x²) and y = −√(25 − x²).', tr: 'slide',
      draw(c, s) {
        const q = s.w(5, 'cut', 0.8, 'io', 'whoosh'), t = s.w(6, 'top', 0.4, 'back', 'ding'), b = s.w(6, 'bottom', 0.4, 'back', 'ding'), u = 62, d = 95 * q, X = c.x; c.text(q > 0 ? 'Two halves, {g|two functions}' : 'Can we fix it?', 540, 262, { size: q > 0 ? 74 : 96, w: 7 }); const half = (sg, col, k) => { const y0 = 740 + sg * d; X.strokeStyle = c.col(k > 0 ? 'g' : 'a'); X.lineWidth = 17; X.lineCap = 'round'; X.beginPath(); X.arc(540, y0, 5 * u, sg < 0 ? Math.PI : 0, sg < 0 ? 2 * Math.PI : Math.PI); X.stroke(); }; half(-1, 'g', t); half(1, 'g', b); c.line(150, 740, 930, 740, { w: 5, color: '#8d95dd', dash: q > 0 ? [20, 16] : null }); if (q > 0 && q < 1) c.star(150 + 780 * q, 740, 46, { fill: 'y' });
        c.text('y = @r{25 − x^2}', 540, 545, { size: 78, w: 7, k: t }); c.check(905, 470, 46, t); c.text('y = −@r{25 − x^2}', 540, 925, { size: 78, w: 7, k: b }); c.check(905, 1000, 46, b);
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big: 1 input → 1 output. The two halves become hats for Ori.', draw(c, s) { c.punch(s, 7, '1 input → {a|1 output}', { size: 98, y: 500, small: 'Break the rule and you are out.', sy: 740, ss: 60, mood: 'smug' }); } }
  ]
};
