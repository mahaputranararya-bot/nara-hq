/* 01 · What even IS a function? */
module.exports = {
  id: 1, family: 'base', series: 'Curriculum', title: 'What even IS a function?',
  idea: 'One input gives exactly one output.',
  description: 'A function is like a vending machine: press the same button, get the same snack. We test it with a machine, a graph and the vertical line test.',
  tags: ['what is a function', 'vertical line test', 'input output', 'function machine', 'algebra basics'],
  vo: [
    "A vending machine that gives you a random snack is broken. [[That's math.|That's math.]]",
    'Press [[B two|B2]], get chips. Press [[B two|B2]] again, and you must get chips again.',
    'A function works the same way. One input, exactly one output.',
    'Take [[f of x equals two x plus one|f(x) = 2x + 1]]. Put in 3, and you always get 7.',
    'On a graph, slide a vertical line across. It touches this curve only once. Function!',
    'Now try this one. At [[x equals 4|x = 4]], the line touches twice: 2 and [[minus 2|−2]].',
    'Two outputs for one input? That machine is broken. Not a function!',
    'One input, one output. That is the whole rule.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Broken machine', story: 'A vending machine shakes. Button B2 is pressed, but a sock, then a fish, then a coin falls out.',
      draw(c, s) {
        const t = s.T, i = Math.floor(t / 0.85), q = (t % 0.85) / 0.85, item = ['sock', 'fish', 'coin', 'ball', 'sock', 'fish'][i % 6];
        c.text('You press {y|B2} and get…', 540, 268, { size: 74, w: 7 });
        c.at(540 + Math.sin(t * 50) * 7 * Math.exp(-(t % 0.85) * 6), 750, () => c.vending(0, 0, 830, { hot: 'B2' }));
        c.at(540, 1055 + (1 - s.E.bounce(s.clamp(q * 2))) * -120, () => c[item](0, 0, 125, { mark: false }));
        for (let j = 0; j < 5; j++) s.sfxAt('pop', 0.1 + j * 0.85, 0.8);
        const k = s.w(0, 'broken', 0.4, 'back', 'buzz'); if (k > 0) c.at(540, 690, { s: 2 - k, a: k, r: -0.12 }, () => { c.box(0, 0, 640, 170, { fill: 'r', r: 24 }); c.text('BROKEN', 0, 0, { size: 140, w: 7, shadow: 0, grp: 'over' }); });
      } },
    { vo: [1, 1], name: 'Good machine', story: 'The good machine: B2 is pressed twice and chips fall both times.', tr: 'zoom',
      draw(c, s) {
        const a = s.w(1, 'B2', 0.5, 'lin'), b = s.w(1, 'B2#2', 0.5, 'lin'), hot = (a > 0 && s.sinceW(1, 'B2') < 0.9) || (b > 0);
        c.text('Same button, {a|same snack}', 540, 268, { size: 74, w: 7 }); c.vending(540, 690, 730, { hot: hot ? 'B2' : null });
        const d1 = s.w(1, 'chips', 0.5, 'bounce', 'pop'), d2 = s.w(1, 'chips#2', 0.5, 'bounce', 'pop');
        if (d1 > 0) c.chips(460, 958 - (1 - d1) * 120, 100, { color: '#FF5C72', mark: false }); if (d2 > 0) c.chips(600, 958 - (1 - d2) * 120, 100, { color: '#FF5C72', mark: false });
        const y = 1170; [[d1, 300], [d2, 780]].forEach(([k, x]) => { if (k > 0) { c.card('B2', x - 105, y, { size: 62, line: 'y', k, px: 30, py: 14 }); c.arrow(x - 35, y, x + 38, y, { color: 'a', k }); c.chips(x + 90, y, 92 * k, { color: '#FF5C72', mark: false }); c.check(x + 165, y - 42, 27, s.clamp(k * 2 - 1)); } });
      } },
    { vo: [2, 3], name: 'Function machine', story: 'A number machine f(x) = 2x + 1. The number 3 goes in and 7 comes out, twice.', tr: 'wipe',
      draw(c, s) {
        c.text('One input\n{a|exactly one} output', 540, 300, { size: 84, w: 7, k: s.w(2, 'one') });
        const run = (T0) => s.clamp((s.T - T0) / 1.5), T1 = s.time(3, 'put') - 0.1, r1 = run(T1), r2 = run(T1 + 1.7), busy = (r1 > 0.3 && r1 < 0.7) || (r2 > 0.3 && r2 < 0.7);
        c.machine(540, 710, 460, { label: s.T > s.time(3, 'two') - 0.2 ? '2x + 1' : 'f(x)', on: busy ? 1 : 0, ls: 21 });
        s.sfxAt('pop', T1); s.sfxAt('ding', T1 + 1.05); s.sfxAt('pop', T1 + 1.7); s.sfxAt('ding', T1 + 2.75);
        [r1, r2].forEach((r) => { if (r > 0 && r < 0.36) { const q = s.E.io(r / 0.36); c.card('3', s.lerp(90, 250, q), 700, { size: 84, line: 'y', px: 30, py: 10, k: Math.min(1, 1.3 - q * 0.4) }); } if (r > 0.64) { const q = s.E.out((r - 0.64) / 0.36); c.card('7', s.lerp(820, 960, q), 700, { size: 84, line: 'g', px: 30, py: 10, a: 1, k: r === r1 && r2 > 0.05 ? 1 - s.clamp((r2 - 0.05) * 8) : 1 }); } });
        const old = 1 - s.at(3, -0.1, 0.3, 'lin'); c.fade(old, () => { c.inout('B2', 'chips', 540, 1010, s.w(2, 'same', 0.8, 'lin', 'pop'), { gap: 190, la: 'y', lb: 'r', bx: 30 }); c.inout('x', 'f(x)', 540, 1160, s.w(2, 'one', 0.8, 'lin', 'pop'), { gap: 190, la: 'y', lb: 'g', bx: 10 }); });
        c.text('f({y|3}) = 2 · {y|3} + 1 = {g|7}', 540, 1010, { size: 82, w: 7, k: s.w(3, '3', 0.5, 'back', null, 0.5) });
        c.text('Every. Single. Time.', 540, 1160, { size: 60, color: 's', k: s.w(3, 'always', 0.4) });
      } },
    { vo: [4, 4], name: 'Vertical line test', story: 'A scanner line sweeps across y = x². It always touches the curve once.',
      draw(c, s) {
        c.head('Vertical line test', 1); const g = c.graph({ xr: [-4, 4], yr: [-1, 9], h: 690, y: 400, yt: 1, ytl: 2, k: s.at(4, -0.1, 0.5, 'lin') }); g.fn((x) => x * x, { k: s.at(4, 0.1, 0.9, 'io') });
        const q = s.clamp((s.T - s.time(4, 'slide')) / (s.end(4) - s.time(4, 'slide') + 0.2)), x = -2.7 + 5.4 * s.E.io(q); if (q > 0) c.scan(g, x, [x * x]);
        g.label('y = x^2', 2.2, 7.6, { color: 'a', size: 60, dx: -362, k: s.at(4, 0.9) });
        c.card('touches: {t|1}', 540, 1185, { size: 64, k: s.w(4, 'once', 0.4, 'back', 'ding'), line: 't', px: 36, py: 14 }); c.check(790, 1185, 42, s.w(4, 'function', 0.4));
      } },
    { vo: [5, 6], name: 'It fails', story: 'The sideways parabola x = y². At x = 4 the scanner touches 2 and −2. The Glitch laughs.', tr: 'zoom',
      draw(c, s) {
        c.text(s.on(6) ? '{r|NOT} a function' : 'Now this one…', 540, 268, { size: 84, w: 7, k: s.on(6) ? s.at(6, 0, 0.4, 'back', 'buzz') : 1 });
        const g = c.graph({ xr: [-2, 7], yr: [-4, 4], h: 720, y: 400, k: 1 }); g.par((t) => t * t, (t) => t, -3, 3, { k: s.at(5, 0, 0.8, 'io') });
        const q = s.E.io(s.clamp((s.T - s.time(5, 'at')) / 0.9)), x = 7 * (1 - q) + 4 * q; if (s.T > s.time(5, 'at')) c.scan(g, x, [Math.sqrt(x), -Math.sqrt(x)]);
        g.label('{y|2}', 4, 2, { dx: 48, dy: -46, size: 66, k: s.w(5, '2', 0.4, 'back', 'pop') }); g.label('{y|−2}', 4, -2, { dx: 58, dy: 50, size: 66, k: s.w(5, '−2', 0.4, 'back', 'pop') });
        g.label('x = y^2', 0, 3.2, { dx: 170, color: 'a', size: 58, k: s.at(5, 0.7) });
        const k = s.at(6, 0.2, 0.5, 'back', 'glitch'); c.glitch(230, 1100, 95, { k }); c.card('1 input → {r|2 outputs}', 640, 1190, { size: 58, line: 'r', k: s.at(6, 0.1), px: 32, py: 18 });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big text: one input, one output. Ori cheers with confetti.', draw(c, s) { c.punch(s, 7, '1 input\n{a|1 output}', { size: 170, y: 540, small: 'That is a function.', sy: 800 }); } }
  ]
};
