/* 27 · Which ride is cheaper? */
const a = (x) => 10 + 2 * x, b = (x) => 2 + 4 * x; // thousands of rupiah
const road = (c, y, h = 130) => { const X = c.x, o = (c.T * 260) % 140; X.fillStyle = '#2b2e58'; X.fillRect(0, y - h / 2, 1080, h); X.fillStyle = '#8a90c8'; for (let i = -1; i < 10; i++) X.fillRect(i * 140 - o, y + h / 2 - 34, 80, 8); };
module.exports = {
  id: 27, family: 'lin', series: 'Curiosity', title: 'Which ride app is cheaper?',
  idea: 'Two lines cross at one point. That point is where the better deal changes.',
  description: 'App Blue: Rp10,000 to start plus Rp2,000 per km. App Green: Rp2,000 to start plus Rp4,000 per km. The lines cross at 4 km (Rp18,000). Shorter trip: Green. Longer trip: Blue. That is a system of linear equations. (Example prices.)',
  tags: ['system of equations', 'intersection of two lines', 'linear functions', 'real life math', 'break even point'],
  vo: [
    'Two ride apps. The cheaper one changes at 4 kilometres!',
    'App Blue costs [[10 thousand|10,000]] to start, plus [[2 thousand|2,000]] per kilometre.',
    'App Green costs only [[2 thousand|2,000]] to start, but [[4 thousand|4,000]] per kilometre.',
    'A 2 kilometre trip: Blue is [[14 thousand|14,000]]. Green is [[10 thousand|10,000]]. Green wins!',
    'A 7 kilometre trip: Blue is [[24 thousand|24,000]]. Green is [[30 thousand|30,000]]. Blue wins!',
    'Where does it change? Make them equal: 10 plus 2x equals 2 plus 4x. So x is 4.',
    'That is the point where the two lines cross.',
    'Low start or low slope? Now you know: it depends on how far you go.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Two apps', story: 'Two scooters, blue and green, race. Their price meters run. At 4 km the crown jumps from green to blue.',
      draw(c, s) { const km = Math.min(8, s.T * 2.2), w = km < 4 ? 1 : 0; c.text(`${km.toFixed(1)} km`, 540, 262, { size: 120, w: 7, color: Math.abs(km - 4) < 0.35 ? 'y' : 'w' }); [[520, 'b', a(km), 0], [900, 'g', b(km), 1]].forEach(([y, q, p, i]) => { road(c, y + 90); const x = 300 + Math.sin(s.T * 1.7 + i * 2) * 60; c.scooter(x, y + 30, 230, { color: q }); c.card(`Rp${(Math.round(p * 2) / 2 * 1000).toLocaleString('en-US')}`, 770, y, { size: 74, w: 7, line: q, color: q, px: 26, py: 14, width: 400 }); if (w === i) c.crown(x - 35, y - 145, 90, { mark: false }); }); c.text('Which one is {y|cheaper}?', 540, 1170, { size: 84, w: 7 }); s.sfxAt('rise', 0.1); s.sfxAt('ding', 4 / 2.2); } },
    { vo: [1, 2], name: 'The prices', story: 'Two price cards: Blue 10,000 + 2,000 per km, Green 2,000 + 4,000 per km.', tr: 'wipe',
      draw(c, s) { c.text('Two kinds of price', 540, 262, { size: 96, w: 7 }); const card = (y, q, n, A, B, k, u, v) => { if (k <= 0) return; c.at(540, y, { s: k }, () => { c.box(0, 0, 900, 360, { fill: '#1b1d47', line: q, r: 36 }); c.scooter(-310, 20, 200, { color: q }); c.text(n, 120, -120, { size: 66, w: 7, color: q }); }); c.text(`start: {y|${A}}`, 660, y - 10, { size: 68, w: 7, k: u }); c.text(`per km: {k|${B}}`, 660, y + 90, { size: 68, w: 7, k: v }); }; card(550, 'b', 'App Blue', '10,000', '2,000', s.at(1, 0, 0.4, 'back', 'pop'), s.w(1, '10,000', 0.4, 'back', 'tick'), s.w(1, '2,000', 0.4, 'back', 'tick')); card(970, 'g', 'App Green', '2,000', '4,000', s.at(2, 0, 0.4, 'back', 'pop'), s.w(2, '2,000', 0.4, 'back', 'tick'), s.w(2, '4,000', 0.4, 'back', 'tick')); } },
    { vo: [3, 4], name: 'Two trips', story: 'Bars for a 2 km trip (14 vs 10) and a 7 km trip (24 vs 30). The winner gets a crown.', tr: 'slide',
      draw(c, s) {
        const L = s.on(4), i = L ? 4 : 3, W = L ? ['24,000', '30,000', 24, 30] : ['14,000', '10,000', 14, 10]; c.text(`Trip: {y|${L ? 7 : 2} km}`, 540, 262, { size: 120, w: 7, k: s.at(i, 0, 0.35) }); const y0 = 1090, k1 = s.w(i, W[0], 0.5, 'back', 'pop'), k2 = s.w(i, W[1], 0.5, 'back', 'pop'), win = s.w(i, 'wins', 0.45, 'back', 'win'); [[300, 'b', k1, W[2], W[0], L], [780, 'g', k2, W[3], W[1], !L]].forEach(([x, q, k, v, t, best]) => { const h = v * 18.5 * Math.min(1.05, k); if (h > 2) { c.x.fillStyle = c.col(q); c.x.beginPath(); c.x.roundRect(x - 130, y0 - h, 260, h, 24); c.x.fill(); } c.text(t, x, y0 - h - 56, { size: 78, w: 7, k }); c.text(q === 'b' ? 'Blue' : 'Green', x, y0 + 62, { size: 72, w: 7, color: q }); if (best && win > 0) c.crown(x, y0 - h / 2, 170, { k: win, mark: false }); }); if (win > 0) c.confetti(s.sinceW(i, 'wins'), 40, L ? 300 : 780, 700);
      } },
    { vo: [5, 6], name: 'The crossing', story: 'The equation 10 + 2x = 2 + 4x, solved, and the two lines crossing at (4, 18).', tr: 'zoom',
      draw(c, s) {
        const v = s.w(5, '4', 0.4), x4 = s.w(5, '4#2', 0.45, 'back', 'ding'), cr = s.w(6, 'cross', 0.45, 'back', 'win'); c.text(x4 > 0 ? '10 + 2x = 2 + 4x  →  {y|x = 4}' : '{b|10 + 2x} = {g|2 + 4x}', 540, 262, { size: x4 > 0 ? 66 : 96, w: 7, k: x4 > 0 ? 1 : s.w(5, '10', 0.4) || 0.001 }); void v; const g = c.graph({ x: 140, w: 800, xr: [0, 8.6], yr: [0, 36], y: 350, h: 780, xt: 1, yt: 2, ytl: 10, fmty: (q) => q + 'k', xl: 'km', yl: 'price' }); const k = s.at(5, 0.1, 1.2, 'io', 'rise'); g.fn(a, { from: 0, color: 'b', k, w: 12 }); g.fn(b, { from: 0, color: 'g', k, w: 12 }); g.label('{b|Blue}', 7.3, 20.5, { size: 60, w: 7, k }); g.label('{g|Green}', 5.7, 30.5, { size: 60, w: 7, k }); if (x4 > 0) { g.seg(4, 0, 4, 18, { color: 'y', w: 6, dash: [16, 12] }); } g.pt(4, 18, { color: 'y', r: 22, k: x4 }); if (cr > 0) { c.ping(g.X(4), g.Y(18), s.clamp(s.sinceW(6, 'cross') / 0.7), 'y', 200); g.label('{y|(4 km, 18k)}', 2.1, 23, { size: 58, w: 7, k: cr }); } c.text('{g|← Green cheaper}    {b|Blue cheaper →}', 540, 1195, { size: 54, w: 7, k: cr });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Text: short trip = low start, long trip = low slope.', draw(c, s) { c.text('Short trip:\n{g|low start} wins', 540, 420, { size: 104, w: 7, k: s.at(7, 0, 0.4, 'back', 'pop') }); c.text('Long trip:\n{b|low slope} wins', 540, 720, { size: 104, w: 7, k: s.w(7, 'slope', 0.45, 'back', 'win') }); if (s.sinceW(7, 'slope') > 0) c.confetti(s.sinceW(7, 'slope'), 70, 540, 640); road(c, 1140, 120); c.scooter(s.lerp(-200, 1300, (s.since(7) / 3.2) % 1), 1075, 210, { color: 'g', mark: false }); c.scooter(s.lerp(-200, 1300, ((s.since(7) + 1.4) / 3.2) % 1), 1075, 210, { color: 'b', mark: false }); } }
  ]
};
