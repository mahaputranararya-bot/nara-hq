/* 06 · Fold paper 42 times and reach the Moon */
const thick = (n) => { const mm = 0.1 * 2 ** n; if (mm < 10) return +mm.toFixed(1) + ' mm'; if (mm < 1000) return (mm / 10).toFixed(1) + ' cm'; if (mm < 1e6) return (mm / 1000).toFixed(mm < 1e4 ? 1 : 0) + ' m'; return Math.round(mm / 1e6).toLocaleString('en-US') + ' km'; };
const stars = (c, s) => { for (let i = 0; i < 60; i++) c.circle(s.hash(i, 1) * 1080, 170 + s.hash(i, 2) * 1100, 2 + s.hash(i, 3) * 4, { fill: `rgba(255,255,255,${0.3 + 0.5 * Math.abs(Math.sin(s.T * 2 + i))})` }); };
const stack = (c, x, yb, h, w) => { const X = c.x; X.fillStyle = '#f4f6ff'; X.fillRect(x - w / 2, yb - h, w, h); X.strokeStyle = 'rgba(90,100,170,0.5)'; X.lineWidth = 2; X.beginPath(); for (let y = yb - 9; y > yb - h; y -= 9) { X.moveTo(x - w / 2, y); X.lineTo(x + w / 2, y); } X.stroke(); X.fillStyle = 'rgba(20,24,70,0.16)'; X.fillRect(x + w * 0.22, yb - h, w * 0.28, h); };
module.exports = {
  id: 6, family: 'exp', series: 'Curiosity', title: 'Fold paper 42 times and reach the Moon',
  idea: 'Doubling 42 times turns 0.1 mm into 440,000 km.',
  description: 'A sheet of paper is about 0.1 mm thick. Double that 42 times and the stack is taller than the distance to the Moon (about 384,000 km on average). In real life a normal sheet stops at about 7 folds, but the exponential function keeps going.',
  tags: ['paper folding', 'exponential growth', 'powers of 2', 'distance to the moon', 'math facts'],
  vo: [
    'Fold this paper 42 times, and it reaches the Moon.',
    'One sheet is about [[0.1 millimetres|0.1 mm]] thick. Every fold doubles it.',
    'After 10 folds, it is as tall as a mug: 10 centimetres.',
    'After 20 folds: 105 metres. That is a 30-floor building!',
    'After 30 folds: 107 kilometres. Hello, space.',
    'And 42 folds: [[440 thousand|440,000]] kilometres. The Moon is only [[384 thousand|384,000]] away!',
    'The rule is [[0.1 times 2 to the n|0.1 × 2^n]]. Every step multiplies by 2, so it is exponential.',
    'A real sheet stops at about 7 folds. The math never stops.'
  ],
  scenes: [
    { vo: [0, 0], name: 'To the Moon', story: 'Earth below, the Moon above. A white tower of paper shoots up from Earth while a counter runs to 42 folds.',
      draw(c, s) {
        stars(c, s); const q = s.E.in(s.clamp(s.T / 2.5)), n = Math.min(42, Math.floor(6 + 36 * s.clamp(s.T / 2.4))); c.earth(540, 1330, 620, { mark: false }); stack(c, 540, 1060, 90 + 560 * q, 74); c.moon(540, 400 + (q >= 1 ? Math.sin(s.T * 40) * 5 * Math.exp(-(s.T - 2.5) * 4) : 0), 210, { mark: false });
        c.text('{y|' + n + '}', 235, 700, { size: 190, w: 7 }); c.text('folds', 235, 830, { size: 80, w: 7 }); for (let i = 0; i < 12; i++) s.sfxAt('tick', 0.1 + i * 0.2, 0.7); s.sfxAt('ding', 2.5); c.ping(540, 500, s.clamp((s.T - 2.5) / 0.6), 'y', 260); c.ori(860, 860, 95, { mood: 'wow', look: [-0.4, -1] });
      } },
    { vo: [1, 1], name: 'One fold doubles', story: 'A sheet folds in half: 1 layer, 2, 4, 8. The thickness doubles each time.', tr: 'wipe',
      draw(c, s) {
        c.text('Every fold = {a|× 2}', 540, 280, { size: 104, w: 7, k: s.w(1, 'every', 0.4) || 0.001 }); const t0 = s.time(1, 'thick') - 0.2, f = s.clamp((s.T - t0) / 0.75, 0, 3.999), n = s.T < t0 ? 0 : Math.min(3, Math.floor(f) + (f % 1 > 0.6 ? 1 : 0)), a = f % 1, W0 = 640 / 2 ** Math.floor(f / 1 + 0), H0 = 560; void H0;
        const X = c.x, m = Math.floor(f), w = m % 2 ? 640 / 2 ** Math.ceil(m / 2) : 640 / 2 ** (m / 2), h = m % 2 ? 440 / 2 ** Math.floor(m / 2) : 440 / 2 ** (m / 2), fold = s.T < t0 || m >= 3 ? 0 : s.E.io(s.clamp(a / 0.6)); const cx = 540, cy = 640; void W0;
        const sheet = (x, y, ww, hh, sh) => { X.fillStyle = sh; X.beginPath(); X.roundRect(x, y, ww, hh, 6); X.fill(); X.strokeStyle = '#8d95dd'; X.lineWidth = 3; X.stroke(); }; const L = 2 ** m; for (let i = Math.min(8, L) - 1; i >= 0; i--) sheet(cx - w / 2 + i * 5, cy - h / 2 - i * 7, w, h, i % 2 ? '#dfe3fb' : '#f7f8ff');
        if (fold > 0) { if (m % 2 === 0) { const ww = w / 2 * Math.cos(fold * Math.PI); X.fillStyle = '#c9cfF5'.toLowerCase(); X.fillRect(cx, cy - h / 2, ww, h); X.strokeStyle = '#8d95dd'; X.strokeRect(cx, cy - h / 2, ww, h); } else { const hh = h / 2 * Math.cos(fold * Math.PI); X.fillStyle = '#c9cff5'; X.fillRect(cx - w / 2, cy, w, hh); X.strokeStyle = '#8d95dd'; X.strokeRect(cx - w / 2, cy, w, hh); } }
        [0.1, 0.2, 0.4, 0.8].forEach((v, i) => { const k = i === 0 ? s.w(1, '0.1') : s.E.back(s.clamp((s.T - t0 - i * 0.75 + 0.2) / 0.3)); s.sfxAt('pop', i ? t0 + i * 0.75 - 0.2 : s.time(1, '0.1')); c.card(v + ' mm', 160 + i * 253, 1080, { size: 60, w: 7, line: i === n ? 'y' : 'a', k, px: 26, py: 18 }); c.text(i + (i === 1 ? ' fold' : ' folds'), 160 + i * 253, 1185, { size: 44, color: 's', k }); });
      } },
    { vo: [2, 4], name: 'Mug, building, space', story: 'The paper stack stands next to a mug (10 folds), a 30-floor building (20 folds), and then above the edge of space (30 folds).', tr: 'zoom',
      draw(c, s) {
        const i = s.on(4) ? 4 : s.on(3) ? 3 : 2, n = [10, 20, 30][i - 2], k = s.at(i, 0, 0.45, 'back', 'pop'), g = s.at(i, 0.35, 0.7, 'out'); c.text(`{y|${n}} folds`, 540, 290, { size: 130, w: 7, k }); const txt = ['10 cm', '105 m', '107 km'][i - 2];
        if (i < 4) { c.x.fillStyle = '#3d4a7a'; c.x.fillRect(90, 1050, 900, 10); stack(c, 300, 1050, 560 * g, 190); if (i === 2) c.mug(660, 1050 - 294, 640, { k, mark: false }); else c.tower(730, 1050 - 280, 560, { k, mark: false }); }
        else { stars(c, s); const X = c.x; X.fillStyle = '#3a86ff'; X.beginPath(); X.arc(540, 2350, 1330, 0, 7); X.fill(); X.fillStyle = 'rgba(120,190,255,0.25)'; X.beginPath(); X.arc(540, 2350, 1400, 0, 7); X.fill(); stack(c, 350, 1050, 560 * g, 110); c.line(90, 527, 990, 527, { color: 'k', dash: [22, 16], w: 6, k: s.at(4, 0.2, 0.5, 'out') }); c.text('space starts (100 km)', 690, 580, { size: 50, w: 6, color: 'k', k: s.at(4, 0.4) }); }
        c.card(txt, i === 4 ? 720 : 540, 1190, { size: 100, w: 7, line: 'y', k: s.w(i, n === 10 ? '10#2' : n === 20 ? '105' : '107', 0.4, 'back', 'ding'), px: 44, py: 14 });
      } },
    { vo: [5, 5], name: 'Past the Moon', story: 'Two bars side by side: the distance to the Moon, 384,000 km, and the paper, 440,000 km. The paper wins.', tr: 'slide',
      draw(c, s) {
        stars(c, s); c.text('{y|42} folds', 540, 290, { size: 130, w: 7, k: s.at(5, 0, 0.4, 'back', 'pop') }); const H = 640, g = s.at(5, 0.4, 1.3, 'io'), m = s.w(5, 'Moon', 0.8, 'out'); stack(c, 320, 1090, H * g, 160); c.x.fillStyle = '#4b5599'; c.x.fillRect(680, 1090 - H * 384 / 440 * m, 160, H * 384 / 440 * m); if (m > 0) c.moon(760, 1090 - H * 384 / 440 * m, 120, { mark: false }); s.sfxAt('rise', s.start(5) + 0.4); c.line(250, 450, 960, 450, { color: 'y', w: 6, dash: [18, 14], k: s.w(5, 'away', 0.5, 'out') });
        c.text('440,000 km', 320, 1160, { size: 70, w: 7, color: 'y', k: s.w(5, '440', 0.4, 'back', 'ding') }); c.text('paper', 320, 1232, { size: 52, color: 's', k: s.w(5, '440', 0.4) }); c.text('384,000 km', 770, 1160, { size: 70, w: 7, k: s.w(5, '384', 0.4, 'back', 'pop') }); c.text('to the Moon', 770, 1232, { size: 52, color: 's', k: s.w(5, '384', 0.4) });
      } },
    { vo: [6, 6], name: 'The rule', story: 'The formula thickness = 0.1 × 2^n with its parts coloured. A curve shoots up behind it.',
      draw(c, s) {
        c.head('The rule', 1); c.text('{b|0.1} × {a|2}^{{y|n}}', 540, 450, { size: 190, w: 7, k: s.w(6, '0.1', 0.45, 'back', 'pop') }); const L = [['b', 'start (mm)', 250], ['a', 'doubles', 560], ['y', 'folds', 830]]; L.forEach(([q, t, x], i) => c.text(`{${q}|${t}}`, x, 610, { size: 56, w: 6, k: s.at(6, 1.0 + i * 0.3) }));
        const g = c.graph({ x: 190, y: 700, w: 700, h: 500, xr: [0, 10.5], yr: [0, 128], xt: 2, yt: 25, ytl: 50, xl: 'folds', yl: 'mm', k: s.at(6, 0.6, 0.4, 'lin') }); g.fn((x) => 0.1 * 2 ** x, { k: s.w(6, 'every', 1.6, 'io', 'rise'), to: 10 }); g.pt(10, 102.4, { k: s.w(6, 'exponential', 0.4, 'back', 'ding'), color: 'y', label: '102 mm', lp: 'l' });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Ori strains to fold a thick little square: 7 folds is the real limit. Text: paper stops, math doesn’t.', draw(c, s) {
        const k = s.w(7, 'math', 0.45, 'back', 'win'); c.text('Paper stops at {r|7}', 540, 330, { size: 104, w: 7, k: s.at(7, 0.05, 0.4) }); c.text('Math {a|never stops}', 540, 480, { size: 116, w: 7, k }); if (k > 0) c.confetti(s.sinceW(7, 'math'), 70, 540, 560); const push = k > 0 ? 0 : Math.sin(s.T * 30) * 5; stack(c, 540, 1150, 150, 170); c.ori(250 + push, 1010, 105, { mood: k > 0 ? 'laugh' : 'dizzy', arm: [30, 0] }); c.delta(830, 1060, 85, { dir: -1, fly: k > 0 }); c.text('7 folds = 128 layers', 540, 780, { size: 60, color: 's', k: s.w(7, 'folds') });
      } }
  ]
};
