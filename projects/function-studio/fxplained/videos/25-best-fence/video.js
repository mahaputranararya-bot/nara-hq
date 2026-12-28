/* 25 · The best shape for 20 m of fence */
const A = (x) => x * (10 - x);
/** garden seen from above: w × h metres, u px per metre */
function garden(c, cx, cy, w, h, u, o = {}) { const X = c.x, W = w * u, H = h * u, x0 = cx - W / 2, y0 = cy - H / 2; X.fillStyle = '#5a3a22'; X.fillRect(x0, y0, W, H); X.save(); X.beginPath(); X.rect(x0, y0, W, H); X.clip(); const nw = Math.max(1, Math.round(w)), nh = Math.max(1, Math.round(h)); for (let i = 0; i < nw; i++) for (let j = 0; j < nh; j++) { const x = x0 + (i + 0.5) * W / nw, y = y0 + (j + 0.5) * H / nh; X.fillStyle = (i + j) % 2 ? '#7fd06a' : '#5fb84f'; X.beginPath(); X.arc(x, y, u * 0.3, 0, 7); X.fill(); X.fillStyle = 'rgba(255,255,255,0.25)'; X.beginPath(); X.arc(x - u * 0.08, y - u * 0.08, u * 0.1, 0, 7); X.fill(); } X.restore(); X.strokeStyle = '#e8c48a'; X.lineWidth = 14; X.lineJoin = 'round'; X.strokeRect(x0, y0, W, H); X.fillStyle = '#fff2d8'; const post = (x, y) => { X.beginPath(); X.arc(x, y, 9, 0, 7); X.fill(); }; for (let i = 0; i <= Math.round(w); i++) { post(x0 + W * i / Math.round(w || 1), y0); post(x0 + W * i / Math.round(w || 1), y0 + H); } for (let j = 0; j <= Math.round(h); j++) { post(x0, y0 + H * j / Math.round(h || 1)); post(x0 + W, y0 + H * j / Math.round(h || 1)); } if (o.dims) { c.text(o.dims[0], cx, y0 + H + 52, { size: 60, w: 7, ol: 6 }); c.text(o.dims[1], x0 + W + (o.dx || 70), cy, { size: 60, w: 7, ol: 6 }); } }
module.exports = {
  id: 25, family: 'par', series: 'Curiosity', title: 'You have 20 m of fence. Which garden is biggest?',
  idea: 'Area against width is a parabola, and its top is the best answer.',
  description: 'Same fence, very different gardens: 1 × 9 gives 9 m², 5 × 5 gives 25 m². Area = x(10 − x) is a parabola, so the best rectangle is at the vertex: a square. (A circle is even better: about 31.8 m².)',
  tags: ['optimization', 'quadratic function', 'vertex of a parabola', 'maximum area', 'perimeter and area'],
  vo: [
    'You have [[20 metres|20 m]] of fence. Make the biggest garden!',
    '1 by 9 uses all the fence. But the area is only 9.',
    '2 by 8 gives 16. 3 by 7 gives 21.',
    'Same fence, more garden! So where is the best one?',
    'Call the width x. The other side is 10 minus x. The area is x times 10 minus x.',
    'That is a parabola, and it opens down. So it has a highest point!',
    'The roots are 0 and 10, so the top is in the middle, at 5. A 5 by 5 square, area 25.',
    'For a rectangle, nothing beats the square. But psst: a circle gives almost 32!'
  ],
  scenes: [
    { vo: [0, 0], name: 'Same fence', story: 'One garden with 20 m of fence changes its shape all the time: long and thin, then almost square. The area number jumps.',
      draw(c, s) { const x = 4 - 3 * Math.cos(s.T * 2.1); c.text('Fence: {y|20 m}', 540, 262, { size: 116, w: 7 }); garden(c, 540, 720, 10 - x, x, 76); c.text(`area ${A(x).toFixed(0)} m^2`, 540, 1180, { size: 100, w: 7, color: 'a' }); s.sfxAt('rise', 0.1); s.sfxAt('pop', 1.5); } },
    { vo: [1, 3], name: 'Try some', story: 'Three gardens to scale: 1×9 = 9, 2×8 = 16, 3×7 = 21. All with the same 20 m of fence.', tr: 'wipe',
      draw(c, s) {
        const w = [[1, 9, s.w(1, '9', 0.5, 'back', 'pop'), 'area#1', 1], [2, 8, s.w(2, '8', 0.5, 'back', 'pop')], [3, 7, s.w(2, '7', 0.5, 'back', 'pop')]], b = [s.w(1, '9#2', 0.4, 'back', 'ding'), s.w(2, '16', 0.4, 'back', 'ding'), s.w(2, '21', 0.4, 'back', 'ding')]; c.text(s.on(3) ? 'Which one is the {y|best}?' : 'Same fence: {y|20 m}', 540, 262, { size: 86, w: 7 }); const ys = [420, 680, 1000]; w.forEach(([p, q, k], i) => { if (k > 0) { c.at(390, ys[i], { s: k }, () => garden(c, 0, 0, q, p, 62)); c.text(`${p} × ${q}`, 390, ys[i] + p * 31 + 50, { size: 52, w: 7, k, color: 's' }); } c.text('{a|' + [9, 16, 21][i] + '}', 850, ys[i], { size: 120, w: 7, k: b[i] }); });
      } },
    { vo: [4, 4], name: 'Name it x', story: 'One garden with sides x and 10 − x. The formula A = x(10 − x) appears.', tr: 'slide',
      draw(c, s) { const x = 3.4 + Math.sin(s.T * 1.6) * 0.9, a = s.w(4, 'x', 0.4, 'back', 'pop'), b = s.w(4, '10', 0.4, 'back', 'pop'), f = s.w(4, 'area', 0.45, 'back', 'win'), H = x * 78, W = (10 - x) * 78; garden(c, 500, 610, 10 - x, x, 78); c.text('{y|x}', 500 + W / 2 + 60, 610, { size: 110, w: 7, k: a, ol: 8 }); c.text('{t|10 − x}', 500, 610 + 215, { size: 88, w: 7, k: b, ol: 8 }); void H; c.text('Half the fence: 10 m', 540, 262, { size: 86, w: 7 }); c.card('A = {y|x} · {t|(10 − x)}', 540, 1060, { size: 116, w: 7, line: 'a', k: f, px: 46, py: 24 }); } },
    { vo: [5, 6], name: 'The top', story: 'The parabola A = x(10 − x). A dot rides up to the top (5, 25); a little garden next to it turns into a square.', tr: 'zoom',
      draw(c, s) {
        const m = s.w(6, '5', 0.8, 'io'), x = s.on(6) ? s.lerp(1.2 + 0, 5, s.E.io(s.clamp((s.T - s.start(6)) / Math.max(0.4, s.time(6, '5') - s.start(6) + 0.3)))) : 1.2, tp = s.w(6, '5', 0.4, 'back', 'win', 0.3), sq = s.w(6, '25', 0.4); c.text(sq > 0 ? 'Best: {y|5 × 5 = 25}' : s.on(6) ? 'Top = the middle' : 'It opens {a|down}', 540, 262, { size: 100, w: 7 }); const g = c.graph({ x: 140, w: 800, xr: [-0.9, 11], yr: [-3, 30], y: 350, h: 780, xt: 1, xtl: 5, yt: 5, xl: 'x', yl: 'area' }); g.fn(A, { from: 0, to: 10, k: s.at(5, 0.1, 1.2, 'io', 'rise') }); const r = s.w(6, '10', 0.4, 'back', 'pop'); g.pt(0, 0, { color: 'g', k: s.w(6, '0', 0.4, 'back', 'pop') }); g.pt(10, 0, { color: 'g', k: r }); g.pt(x, A(x), { color: 'y', r: 20, k: s.at(5, 1.2, 0.3) }); g.seg(5, 0, 5, 25 * s.clamp(m), { color: 'y', w: 6, dash: [16, 12] }); g.label('(5, 25)', 5, 25, { dy: -60, size: 60, color: 'y', w: 7, k: tp }); if (s.on(6)) c.at(g.X(5), g.Y(9.5), { s: 1 }, () => garden(c, 0, 0, 10 - x, x, 34));
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Square 25 against circle 31.8, both with 20 m of fence, to scale.', tr: 'wipe',
      draw(c, s) { const k = s.w(7, 'circle', 0.5, 'back', 'win'), u = 70; c.text('Best rectangle: {y|square}', 540, 280, { size: 78, w: 7 }); garden(c, 270, 640, 5, 5, u); c.text('25', 270, 900, { size: 110, w: 7, color: 'y' }); if (k > 0) { const R = 10 / Math.PI * u; c.at(760, 640, { s: k }, () => { c.x.save(); c.x.beginPath(); c.x.arc(0, 0, R, 0, 7); c.x.clip(); garden(c, 0, 0, 9, 9, u); c.x.restore(); c.circle(0, 0, R, { fill: null, line: '#e8c48a', lw: 14 }); }); c.text('31.8', 760, 930, { size: 110, w: 7, color: 'a', k }); c.confetti(s.sinceW(7, 'circle'), 70, 760, 640); } c.ori(540, 1130, 100, { mood: k > 0 ? 'wow' : 'smug', arm: [40, 40] }); } }
  ]
};
