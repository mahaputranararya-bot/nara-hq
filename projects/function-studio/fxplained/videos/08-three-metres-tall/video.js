/* 08 · You will be 3 metres tall at 40 */
const h = (a) => 140 + 6 * (a - 12);
module.exports = {
  id: 8, family: 'lin', series: 'Break the Model', title: 'You will be 3 metres tall at 40',
  idea: 'A linear model only works inside a real-life range.',
  description: 'Growing 6 cm a year is a straight line. Follow that line to age 40 and you are 308 cm tall! The math is right, but the model has an expiry date. (140 cm and 6 cm a year are example numbers.)',
  tags: ['linear function', 'math model', 'extrapolation', 'slope', 'straight line graph'],
  vo: [
    'Keep growing like you did at 12, and you will be 3 metres tall.',
    'Say you are [[140 centimetres|140 cm]] at age 12, and you grow [[6 centimetres|6 cm]] every year.',
    'That makes a straight line. At 15, it says [[158 centimetres|158 cm]]. Looks right!',
    'At 40, it says [[308 centimetres|308 cm]]. You cannot fit through the door.',
    'The math is correct. But real people stop growing at around 18.',
    'So this line only works from about 12 to 18.',
    'Every model has an expiry date. Always ask: where does it stop working?'
  ],
  scenes: [
    { vo: [0, 0], name: 'Too tall', story: 'A student stands next to a 2-metre door and keeps growing until the head is far above it, at the 3-metre mark.',
      draw(c, s) {
        const yb = 1180, px = 2.72, q = s.E.io(s.clamp(s.T / 3)), cm = 140 + 168 * q, X = c.x; X.fillStyle = '#3a3f7a'; X.fillRect(0, yb, 1080, 740); X.fillStyle = '#262a5c'; X.fillRect(0, yb, 1080, 12);
        [1, 2, 3].forEach((m) => { const y = yb - m * 100 * px; c.line(70, y, 1010, y, { w: 3, color: 'rgba(200,205,255,0.25)', dash: [10, 14] }); c.text(m + ' m', 76, y - 34, { size: 56, w: 7, align: 'left', color: m === 3 ? 'y' : 's' }); });
        c.door(765, yb - 100 * px, 200 * px, { mark: false }); const H0 = 140 * px / 0.966; c.person(430, yb, H0, { legs: (cm - 140) * px / (H0 / 100), pose: 'shrug', mood: 'wow', color: 'a', }); const top = yb - cm * px; c.arrow(610, yb, 610, top + 4, { color: 'y', w: 8 }); c.card(`{y|${Math.round(cm)} cm}`, 610, Math.max(top + 330, 700), { size: 64, w: 7, line: 'y', px: 24, py: 12 }); s.sfxAt('rise', 0.1); s.sfxAt('rise', 1.2); s.sfxAt('boom', 3);
        c.text('You at age {y|' + Math.round(12 + 28 * q) + '}', 540, 252, { size: 88, w: 7 });
      } },
    { vo: [1, 3], name: 'The line', story: 'A graph of height against age. The line starts at 12 years and 140 cm and climbs 6 cm each year: 158 cm at 15 looks fine, 308 cm at 40 does not.', tr: 'wipe',
      draw(c, s) {
        const wide = s.at(3, -0.1, 1, 'io'), xmax = s.lerp(19.5, 43, wide), ymax = s.lerp(200, 340, wide); const two = s.at(2, 0, 0.4); c.text(wide > 0.5 ? 'Age 40…' : two > 0 ? 'h = 140 + 6(age − 12)' : 'Grow {y|6 cm} a year', 540, 262, { size: 80, w: 7, k: wide > 0.5 || !two ? 1 : two });
        const g = c.graph({ x: 130, w: 830, xr: [s.lerp(10.6, 8, wide), xmax], yr: [s.lerp(125, 100, wide), ymax], y: 350, h: 780, axis: true, xt: wide > 0.4 ? 5 : 1, yt: wide > 0.4 ? 50 : 10, ytl: wide > 0.4 ? 50 : 20, xl: 'age', yl: 'cm', k: s.at(1, -0.1, 0.4, 'lin') });
        g.fn(h, { from: 12, to: s.lerp(12, 40, wide > 0 ? s.lerp(0.25, 1, wide) : 0.25 * s.at(2, 0, 1, 'io')), w: 12 }); g.pt(12, 140, { k: s.w(1, '12', 0.4, 'back', 'pop'), color: 'g', label: wide < 0.3 ? '140' : '', lp: 'tl' });
        for (let i = 0; i < 3; i++) { const k = s.w(1, '6', 0.35, 'out', i ? null : 'tick', i * 0.32) * (1 - wide); if (k > 0) c.fade(1 - wide, () => { g.seg(12 + i, h(12 + i), 13 + i, h(12 + i), { color: 's', k, w: 6 }); g.seg(13 + i, h(12 + i), 13 + i, h(13 + i), { color: 'y', k, w: 8 }); g.label('+6', 13 + i, h(12 + i) + 3, { dx: 52, color: 'y', size: 46, k }); }); }
        g.pt(15, 158, { k: s.w(2, '158', 0.4, 'back', 'ding'), color: 'g', label: wide > 0.3 ? '158' : '15 years: 158 cm', lp: 'tl', ls: 48 }); g.pt(40, 308, { k: s.w(3, '308', 0.4, 'back', 'buzz'), color: 'r', label: '308 cm', lp: 'l', ls: 60 }); c.check(860, 1200, 46, s.w(2, 'looks', 0.4) * (1 - wide)); c.text('Looks right!', 560, 1200, { size: 70, w: 7, color: 'g', k: s.w(2, 'looks', 0.4) * (1 - wide) }); c.text('Really?!', 540, 1200, { size: 84, w: 7, color: 'r', k: s.w(3, 'door', 0.4) });
      } },
    { vo: [4, 4], name: 'Real people', story: 'The line keeps climbing in red dashes, but the real height (green) goes flat at about 18.', tr: 'zoom',
      draw(c, s) {
        c.text('{r|Model}  vs  {g|real life}', 540, 262, { size: 84, w: 7 }); const g = c.graph({ x: 130, w: 830, xr: [8, 43], yr: [100, 340], y: 350, h: 780, axis: true, xt: 5, yt: 50, xl: 'age', yl: 'cm' }); g.fn(h, { from: 12, to: 40, color: 'r', dash: [22, 16], w: 9 });
        const real = (a) => (a < 16.5 ? h(a) : 176 - 9 * Math.exp(-(a - 16.5) / 1.5)); g.fn(real, { from: 12, to: 41, color: 'g', w: 14, k: s.w(4, 'real', 1.6, 'io', 'rise') }); g.vline(18, { color: 'y', k: s.w(4, '18', 0.4, 'out', 'pop') }); g.label('18', 18, 118, { color: 'y', size: 64, dx: 56, k: s.w(4, '18', 0.4) }); c.text('growing stops here', 540, 1200, { size: 60, w: 6, color: 'y', k: s.w(4, '18', 0.4) });
      } },
    { vo: [5, 5], name: 'The safe zone', story: 'Only the part from 12 to 18 is lit in green with a tick. The rest is crossed out.', tr: 'wipe',
      draw(c, s) {
        c.text('Where the line works', 540, 262, { size: 80, w: 7 }); const g = c.graph({ x: 130, w: 830, xr: [8, 43], yr: [100, 340], y: 350, h: 780, axis: true, xt: 5, yt: 50, xl: 'age', yl: 'cm' }), k = s.w(5, '12', 0.9, 'io', 'pop'), X = c.x; g.clip(() => { X.fillStyle = 'rgba(107,227,138,0.24)'; X.fillRect(g.X(12), g.y, (g.X(18) - g.X(12)) * k, g.h); if (k > 0.9) { X.fillStyle = 'rgba(255,92,114,0.13)'; X.fillRect(g.X(18), g.y, 900, g.h); } }); g.fn(h, { from: 12, to: 40, color: 'r', dash: [22, 16], w: 7, a: 0.6 }); g.fn(h, { from: 12, to: 12 + 6 * k, color: 'g', w: 15 });
        c.check(g.X(15), 470, 48, s.w(5, '18', 0.4, 'back', 'ding')); c.cross(g.X(31), 470, 48, s.w(5, '18', 0.4)); c.card('{g|12 ≤ age ≤ 18}', 540, 1205, { size: 72, w: 7, line: 'g', k: s.w(5, '18', 0.4), px: 40, py: 14 });
      } },
    { vo: [6, 6], name: 'Remember this', story: 'A label that says "Best before: age 18" is stamped on the line. Text: every model has an expiry date.', draw(c, s) {
        c.text('Every model has an\n{a|expiry date}', 540, 370, { size: 104, w: 7, k: s.at(6, 0, 0.45, 'back', 'win') }); c.confetti(s.since(6, 0.05), 60, 540, 600); const k = s.w(6, 'expiry', 0.45); c.at(640, 760, { r: -0.07, s: k, a: k }, () => { c.box(0, 0, 560, 250, { fill: '#f4f6ff', r: 26 }); c.text('h = 140 + 6(age − 12)', 0, -62, { size: 46, w: 6, color: 'd', shadow: 0 }); c.text('BEST BEFORE: 18', 0, 40, { size: 60, w: 7, color: '#c22a44', shadow: 0 }); }); c.ori(290, 1060, 120, { mood: 'smug', arm: [40, 70], k: s.at(6, 0.2) }); c.text('Where does\nit stop?', 720, 1060, { size: 72, w: 7, color: 's', k: s.w(6, 'where', 0.4) });
      } }
  ]
};
