/* 10 · The average speed trap */
const road = (c, y, h = 130) => { const X = c.x; X.fillStyle = '#2b2e58'; X.fillRect(0, y - h / 2, 1080, h); X.fillStyle = '#8a90c8'; for (let i = -1; i < 9; i++) X.fillRect(i * 140, y - 5, 80, 10); };
module.exports = {
  id: 10, family: 'rat', series: 'Break the Model', title: '30 going, 60 back. The average is NOT 45',
  idea: 'Average speed = total distance ÷ total time.',
  description: 'Drive 60 km at 30 km/h and come back at 60 km/h. The average speed is 40 km/h, not 45, because you spend more time being slow. Speed sits at the bottom of a fraction, so this is a rational function.',
  tags: ['average speed', 'harmonic mean', 'rational function', 'speed distance time', 'math trick question'],
  vo: [
    '30 going, 60 coming back. The average speed is not 45!',
    'The road is [[60 kilometres|60 km]] long. Going at 30, it takes 2 hours.',
    'Coming back at 60, it takes only 1 hour.',
    'That is [[120 kilometres|120 km]] in 3 hours. 120 divided by 3 is 40!',
    'Why? You spend more time driving slowly, so slow counts more.',
    'Time is distance over speed. Speed is at the bottom, so this is a rational function.',
    'After going at 30, even a rocket home can never get your average up to 60.',
    'So never average the speeds. Use total distance over total time.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Not 45', story: 'A car drives right past a 30 sign, then races back past a 60 sign. The sum (30 + 60) ÷ 2 = 45 gets a big red cross.',
      draw(c, s) {
        road(c, 560, 170); const T = s.T % 2.05, go = T < 1.15, x = go ? s.lerp(80, 960, T / 1.15) : s.lerp(960, 60, s.clamp((T - 1.15) / 0.75)); c.sign(300, 380, 170, { t: '30', color: 'y' }); c.sign(780, 380, 170, { t: '60', color: 'g' }); c.at(x, 550, { sx: go ? 1 : -1, sy: 1 }, () => c.car(0, 0, 230, { mark: false, color: go ? 'y' : 'g' })); s.sfxAt('whoosh', 0.05); s.sfxAt('whoosh', 1.15); s.sfxAt('whoosh', 2.05); s.sfxAt('whoosh', 3.2);
        c.text('@f{30 + 60}{2}  =  45', 540, 860, { size: 140, w: 7 }); const k = s.w(0, 'not', 0.35, 'back', 'buzz'); if (k > 0) { c.line(200, 980, 200 + 700 * k, 980 - 250 * k, { color: 'r', w: 24 }); } c.text('average speed = ?', 540, 1140, { size: 88, w: 7, color: 'a' });
      } },
    { vo: [1, 3], name: 'Count the hours', story: 'Two trips on the same 60 km road. The slow trip fills 2 hour-blocks, the fast trip fills 1. Then 120 km ÷ 3 h = 40 km/h.', tr: 'wipe',
      draw(c, s) {
        const trip = (i, y, v, col, n, dir) => { const k = s.at(i, 0, 0.35), q = s.clamp((s.T - s.time(i, v)) / (n * 0.75)); if (k <= 0) return; road(c, y, 110); c.house(110, y - 60, 150, { mark: false }); c.tower(975, y - 80, 190, { mark: false }); const e = dir > 0 ? s.lerp(200, 870, q) : s.lerp(870, 200, q); c.at(e, y - 8, { sx: dir, sy: 1 }, () => c.car(0, 0, 150, { mark: false, color: col })); c.text(`{${col}|${v} km/h}`, 540, y - 118, { size: 60, w: 7, k }); for (let j = 0; j < n; j++) { const f = s.clamp(q * n - j); c.box(200 + j * 250, y + 122, 226, 84, { fill: '#23264f', r: 18, shadow: 0 }); if (f > 0) { c.x.fillStyle = c.col(col); c.x.beginPath(); c.x.roundRect(87 + j * 250, y + 80, 226 * f, 84, 18); c.x.fill(); } c.text('1 hour', 200 + j * 250, y + 122, { size: 48, w: 7, color: f > 0.5 ? 'd' : 's', shadow: 0 }); if (f > 0.98) s.sfxAt('pop', s.time(i, v) + (j + 1) * 0.75, 1); } };
        c.text('60 km there, 60 km back', 540, 250, { size: 68, w: 7 }); trip(1, 480, '30', 'y', 2, 1); trip(2, 850, '60', 'g', 1, -1); const k = s.at(3, 0.2, 0.45, 'back', 'pop'), k2 = s.w(3, '40', 0.45, 'back', 'win'); c.text(`@f{120 km}{3 hours}  =  ${k2 > 0 ? '{a|40 km/h}' : '?'}`, 540, 1160, { size: 98, w: 7, k });
      } },
    { vo: [4, 4], name: 'Slow counts more', story: 'A time bar: two thirds is slow, one third is fast. The balance point is 40, closer to the slow speed.', tr: 'zoom',
      draw(c, s) {
        c.head('Where the time goes', 1); const k = s.at(4, 0.1, 0.8, 'out'), X = c.x; X.fillStyle = '#FFD24A'; X.beginPath(); X.roundRect(120, 430, 560 * k, 220, [30, 0, 0, 30]); X.fill(); X.fillStyle = '#6BE38A'; X.beginPath(); X.roundRect(120 + 560 * k, 430, 280 * k, 220, [0, 30, 30, 0]); X.fill(); c.text('2 hours slow', 400, 540, { size: 72, w: 7, color: 'd', shadow: 0, k: s.w(4, 'more', 0.4, 'back', 'pop') }); c.text('1 h fast', 820, 540, { size: 60, w: 7, color: 'd', shadow: 0, k: s.w(4, 'more', 0.4) });
        const y = 940; c.line(150, y, 930, y, { w: 10, color: '#8a90c8' }); [[30, 'y', '30'], [45, 'r', '45'], [60, 'g', '60']].forEach(([v, q, t]) => { const x = 150 + (v - 30) * 26; c.circle(x, y, 18, { fill: q }); c.text(t, x, y + 72, { size: 64, w: 7, color: q }); if (v === 45) c.cross(x, y - 62, 30, s.w(4, 'slow', 0.3)); }); const m = s.w(4, 'counts', 0.6, 'out', 'ding'); if (m > 0) { const x = 150 + (45 - 5 * m - 30) * 26; c.poly([[x - 30, y - 74], [x + 30, y - 74], [x, y - 24]], { fill: 'a' }); c.text('{a|40}', x, y - 124, { size: 92, w: 7 }); } c.text('pulled to the slow side', 540, 1160, { size: 60, color: 's', k: s.w(4, 'counts', 0.4) });
      } },
    { vo: [5, 5], name: 'Speed at the bottom', story: 'The formula time = distance / speed. The speed at the bottom of the fraction glows.', tr: 'wipe',
      draw(c, s) {
        const b = s.w(5, 'bottom', 0.4, 'back', 'ding'); c.text('Time is a fraction', 540, 268, { size: 84, w: 7 }); c.text(`time = @f{distance}{{${b > 0 ? 'a' : 'w'}|speed}}`, 540, 560, { size: 130, w: 7, k: s.at(5, 0, 0.4, 'back', 'pop') }); if (b > 0) c.arrow(990, 850, 860, 700, { color: 'a', k: b, w: 11, bend: -30 });
        c.text('variable at the bottom', 640, 900, { size: 58, color: 's', k: b }); c.card('rational function', 540, 1090, { size: 92, w: 7, line: 'a', color: 'a', k: s.w(5, 'rational', 0.45, 'back', 'pop'), px: 50, py: 26 });
      } },
    { vo: [6, 6], name: 'The ceiling', story: 'A graph: average speed against the speed home. A rocket rides the curve, which flattens under a ceiling at 60.', tr: 'zoom',
      draw(c, s) {
        c.text('Out at 30. Home at {a|x}.', 540, 262, { size: 78, w: 7 }); const zm = s.w(6, 'rocket', 2.2, 'io'), xm = s.lerp(130, 1150, zm), g = c.graph({ x: 140, w: 820, xr: [0, xm], yr: [0, 78], y: 350, h: 760, xt: zm > 0.45 ? 200 : 20, yt: 10, ytl: 20, xl: 'speed home', yl: 'average', k: s.at(6, -0.1, 0.4, 'lin') }), f = (x) => 60 * x / (30 + x); g.fn(f, { from: 0, k: s.at(6, 0.2, 0.9, 'io') }); g.hline(60, { color: 'k', w: 7, k: s.at(6, 0.8, 0.5, 'out') }); g.label('{k|60: never}', xm * 0.76, 60, { size: 58, w: 7, dy: -48, k: s.w(6, 'never', 0.4, 'back', 'ding') });
        const x = s.lerp(60, 1040, zm); if (s.since(6) > 0.9) { g.pt(x, f(x), { color: 'y' }); if (zm < 0.03) g.label('(60, 40)', 60, 40, { size: 50, color: 'y', dx: 120, dy: 46 }); else c.rocket(g.X(x) - 20, g.Y(f(x)) + 90, 150, { rot: 1.35, mark: false }); }
        c.card(`home {y|${Math.round(x).toLocaleString('en-US')}}  →  average {a|${f(x).toFixed(zm > 0.03 ? 1 : 0)}}`, 540, 1200, { size: 64, w: 7, line: 'a', k: s.at(6, 1), px: 36, py: 16 });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big fraction: total distance over total time. Ori nods.', draw(c, s) { c.punch(s, 7, '@f{total distance}{total time}', { size: 128, y: 500, small: 'Never just average the speeds.', sy: 800, ss: 60, mood: 'smug' }); } }
  ]
};
