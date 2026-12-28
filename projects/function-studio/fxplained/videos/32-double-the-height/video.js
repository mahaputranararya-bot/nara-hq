/* 32 · Twice the height is not twice the time (g ≈ 10 m/s², so h = 5t²) */
const T = (h) => Math.sqrt(h / 5), PX = 62, GY = 1090;
const ground = (c, y = GY) => { c.x.fillStyle = '#3a7d44'; c.x.fillRect(0, y, 1080, 16); c.x.fillStyle = '#27432f'; c.x.fillRect(0, y + 16, 1080, 40); };
const tower = (c, x, h, col, o = {}) => { const y0 = o.y || GY, p = o.px || PX, H = h * p, X = c.x; X.fillStyle = '#39407e'; X.fillRect(x - 60, y0 - H, 120, H); X.fillStyle = '#ffd86b55'; for (let y = y0 - H + 26; y < y0 - 30; y += 52) for (const q of [-34, 8]) X.fillRect(x + q, y, 26, 28); X.fillStyle = col; X.fillRect(x - 72, y0 - H - 12, 190, 14); if (o.label !== false) c.text(`${h} m`, x - 0, y0 - H - 62, { size: 62, w: 7, color: 'w', k: 1 }); };
const fall = (c, x, h, t, col, o = {}) => { const y0 = (o.y || GY) - 34, p = o.px || PX, y = y0 - Math.max(0, h - 5 * t * t) * p + (t <= 0 ? 0 : 0); c.ball(x, Math.min(y0, y), 68, { color: col, mark: false }); return t >= T(h); };
module.exports = {
  id: 32, family: 'root', series: 'Break the Model', title: 'Twice as high does NOT take twice as long',
  idea: 'Fall time is a square root of height, so doubling the height multiplies the time by only 1.41.',
  description: 'From 5 m a ball falls for about 1 second. From 10 m: only about 1.4 seconds, not 2. Fall time is t = √(h ÷ 5) (no air drag, gravity rounded to 10 m/s²). To double the time you need 4 times the height. The falls in the video play in real time.',
  tags: ['square root function', 'falling objects', 'free fall', 'physics and math', 'gravity'],
  vo: [
    'Drop it from twice as high. It does not take twice as long!',
    'From 5 metres, a ball falls for about 1 second.',
    'And from 10 metres? Most people say 2 seconds. Nope! Only about 1.4.',
    'Why? A falling ball gets faster and faster. The first 5 metres take 1 second. The last 5 take only 0.4.',
    'So time is a square root function. Divide the height by 5, then take the root.',
    'It starts steep, then gets flatter. More height adds less and less time.',
    'Want to double the time? You need 4 times the height: 20 metres for 2 seconds.',
    'Under a square root, double is only times 1.4.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Two drops', story: 'Two towers, 5 m and 10 m, true to scale. Two balls drop at the same moment, in real time. Two timers.',
      draw(c, s) { const t = Math.max(0, s.T - 0.25); c.text('{o|×2} height, {r|×2} time?', 540, 240, { size: 88, w: 7 }); ground(c); [[190, 5, 'b'], [660, 10, 'o']].forEach(([x, h, q]) => { tower(c, x, h, c.col(q)); const d = fall(c, x + 90, h, t, q); c.text(`${Math.min(t, T(h)).toFixed(1)} s`, x + 215, 1010, { size: 82, w: 7, color: d ? 'y' : 'w' }); }); s.sfxAt('whoosh', 0.25); s.sfxAt('boom', 1.25); s.sfxAt('boom', 0.25 + T(10)); } },
    { vo: [1, 2], name: 'The guess', story: 'The 5 m drop: 1 second. Then 10 m: people guess 2 seconds, a red cross, the real drop shows 1.4.', tr: 'wipe',
      draw(c, s) {
        const L = s.on(2), i = L ? 2 : 1, h = L ? 10 : 5, w0 = L ? 'nope' : 'ball', t = Math.max(0, s.sinceW(i, w0)), x = 330; ground(c); tower(c, x, h, c.col(L ? 'o' : 'b')); const d = fall(c, x + 90, h, t, L ? 'o' : 'b'); c.text(L ? 'From {o|10 m}' : 'From {b|5 m}', 540, 240, { size: 110, w: 7, k: s.at(i, 0, 0.3) }); if (t > 0) c.text(`${Math.min(t, T(h)).toFixed(1)} s`, 720, 760, { size: 170, w: 7, color: d ? 'y' : 'w' }); s.sfx('whoosh', i, s.time(i, w0) - s.start(i)); s.sfx('boom', i, s.time(i, w0) - s.start(i) + T(h)); if (L) { const g = s.w(2, '2', 0.4, 'back', 'pop'), no = s.w(2, 'nope', 0.35, 'back', 'buzz'); c.text('guess: 2 s', 740, 520, { size: 84, w: 7, color: no > 0 ? 's' : 'w', k: g }); if (no > 0) c.line(560, 525, 560 + 360 * Math.min(1, no), 515, { color: 'r', w: 14 }); } } },
    { vo: [3, 3], name: 'Why', story: 'A strobe photo: the ball at every 0.2 seconds. The gaps get bigger. Brackets: first 5 m = 1.0 s, last 5 m = 0.4 s.', tr: 'slide',
      draw(c, s) {
        const q = s.at(3, 0.2, 2.4, 'lin'), a = s.w(3, 'first', 0.4, 'back', 'ding'), b = s.w(3, 'last', 0.4, 'back', 'ding'), px = 72, gy = 1160, Y = (m) => gy - 34 - (10 - m) * px; c.text('One photo every {y|0.2 s}', 540, 240, { size: 80, w: 7 }); ground(c, gy); for (let i = 0; i <= 7; i++) { const t = i * 0.2; if (q * 1.45 < t) break; c.ball(300, Y(5 * t * t), 50, { color: 'o', mark: false }); if (i !== 1) c.text(t.toFixed(1) + ' s', 220, Y(5 * t * t) + (i === 0 ? -8 : i === 2 ? 6 : 0), { size: 48, w: 7, color: 's', align: 'right' }); s.sfx('tick', 3, 0.2 + 2.4 * t / 1.45); } const br = (y1, y2, k, col, t1, t2) => { if (k <= 0) return; c.line(400, y1, 400, y2, { color: col, w: 12 }); c.line(375, y1, 425, y1, { color: col, w: 10 }); c.line(375, y2, 425, y2, { color: col, w: 10 }); c.text(t1, 460, (y1 + y2) / 2 - 40, { size: 70, w: 7, color: col, k, align: 'left' }); c.text(t2, 460, (y1 + y2) / 2 + 55, { size: 104, w: 7, k, align: 'left' }); }; br(Y(0), Y(5) - 8, a, 'b', 'first 5 m', '1.0 s'); br(Y(5) + 8, Y(10), b, 'g', 'last 5 m', '0.4 s');
      } },
    { vo: [4, 6], name: 'Root graph', story: 'The formula t = √(h ÷ 5) and its curve. Points (5, 1), (10, 1.4) and (20, 2).', tr: 'zoom',
      draw(c, s) {
        const f = s.w(4, 'square', 0.4, 'back', 'pop'), k = s.w(4, 'divide', 2.2, 'io', 'rise'), d = s.w(6, '4', 0.45, 'back', 'pop'), e = s.w(6, '20', 0.45, 'back', 'win'); c.text(s.on(6) ? '{o|×4} height = {y|×2} time' : f > 0 ? 't = @r{h ÷ 5}' : 'Time = ?', 540, 262, { size: s.on(6) ? 80 : 124, w: 7, k: s.on(6) ? s.at(6, 0, 0.3) : f > 0 ? f : 1 }); void d; const g = c.graph({ x: 140, w: 800, xr: [0, 24], yr: [0, 2.6], y: 350, h: 720, xt: 5, yt: 0.5, ytl: 1, xl: 'height (m)', yl: 'seconds' }); g.fn(T, { from: 0, k, w: 14 }); const p5 = s.w(4, 'divide', 0.3, 'out', null, 1.0), p10 = s.w(4, 'divide', 0.3, 'out', null, 1.4); g.pt(5, 1, { color: 'b', k: p5, label: '1 s', lp: 'br', ls: 60 }); g.pt(10, T(10), { color: 'o', k: p10, label: '1.4 s', lp: 'br', ls: 60 }); if (e > 0) { g.seg(20, 0, 20, 2, { color: 'y', dash: [16, 12], w: 7 }); g.seg(5, 0, 5, 1, { color: 'b', dash: [16, 12], w: 7 }); } g.pt(20, 2, { color: 'y', r: 22, k: e, label: '2 s', lp: 'tl', ls: 66 }); c.text(s.on(6) ? '{b|5 m} → {y|20 m}' : 'steep, then flatter', 540, 1180, { size: 84, w: 7, k: s.on(6) ? e : s.w(5, 'flatter', 0.4) });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Text: double under a root = × 1.4.', draw(c, s) { c.punch(s, 7, '@r{{o|2} × h} = {y|1.4} × @r{h}', { size: 104, y: 480, small: 'Double inside, only × 1.4 outside.', sy: 720, ss: 54, mood: 'wow' }); } }
  ]
};
