/* 40 · Double the angle is not double the height: h = 10 sin(angle) */
const H = (d) => 10 * Math.sin(d * Math.PI / 180), PXM = 60, BX = 235, BY = 1000;
const truck = (c, ang, o = {}) => {
  const X = c.x, a = ang * Math.PI / 180, L = 10 * PXM, tx = BX + L * Math.cos(a), ty = BY - L * Math.sin(a);
  c.x.fillStyle = '#2b2e58'; X.fillRect(0, 1150, 1080, 60); X.fillStyle = '#8a90c8'; for (let i = 0; i < 8; i++) X.fillRect(i * 150 + 20, 1176, 80, 8);
  if (o.dash !== false) { c.line(BX, BY, BX + L + 60, BY, { color: '#8d95dd', w: 6, dash: [16, 12] }); c.line(tx, BY, tx, ty, { color: 'y', w: 9, dash: [18, 12] }); }
  if (o.ghost) o.ghost.forEach((g) => { const q = g * Math.PI / 180; c.line(BX, BY, BX + L * Math.cos(q), BY - L * Math.sin(q), { color: 'rgba(255,255,255,.3)', w: 14 }); });
  c.at(BX, BY, { r: -a }, () => { [-17, 17].forEach((q) => c.line(0, q, L, q, { color: '#e6e8ff', w: 11 })); for (let i = 1; i < 13; i++) c.line(i * L / 13, -17, i * L / 13, 17, { color: '#b9bfec', w: 8 }); });
  if (o.arc !== false) { const pts = []; for (let i = 0; i <= 24; i++) { const q = a * i / 24; pts.push([BX + 170 * Math.cos(q), BY - 170 * Math.sin(q)]); } c.path(pts, { color: 'a', w: 10 }); }
  c.box(BX + 5, 1080, 330, 120, { fill: '#e8443f', r: 20 }); c.box(BX + 215, 1062, 110, 156, { fill: '#c93430', r: 22 }); c.box(BX + 225, 1035, 74, 62, { fill: '#cfe9ff', r: 10, shadow: 0 }); c.box(BX + 5, 1085, 310, 16, { fill: '#fff', r: 6, shadow: 0 }); [-95, 60, 220].forEach((q) => { c.circle(BX + q, 1142, 36, { fill: '#1b1d38', line: '#8b90c4', lw: 9 }); }); c.circle(BX, BY, 24, { fill: '#8b90c4', line: 'w', lw: 6 });
  const n = o.person; if (n) c.person(tx, ty + 6, 120, { color: 'y', pose: 'cheer', mark: false }); return { tx, ty };
};
module.exports = {
  id: 40, family: 'trig', series: 'Break the Model', title: 'Double the angle. The height does NOT double.',
  idea: 'Height is length × sin(angle), and sine is a curve, so doubling the input does not double the output.',
  description: 'A 10 m fire ladder at 30° reaches 5 m up. At 60° it reaches only about 8.7 m, not 10. Height = 10 × sin(angle). Each extra 30° adds less: 5 m, then 3.7 m, then 1.3 m. So sin(2x) is not 2 sin(x).',
  tags: ['sine function', 'trigonometry', 'sin 30 and sin 60', 'common math mistakes', 'non linear functions'],
  vo: [
    'Double the angle. The height does not double!',
    'This fire ladder is 10 metres long. At 30 degrees, it reaches 5 metres up.',
    'Now double the angle: 60 degrees. So 10 metres, right? No! Only 8.7.',
    'Why? The height is 10 times sine of the angle. And sine is a curve, not a line.',
    'The first 30 degrees give you 5 metres. The next 30 only 3.7. The last 30 just 1.3.',
    'At 90 degrees the ladder stands straight up. It can never go above 10 metres.',
    'So [[sine of 2x|sin 2x]] is not [[2 times sine x|2 sin x]].',
    'Double in does not mean double out. That only works for lines through zero.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Fire truck', story: 'A fire truck lifts its ladder from 30° to 60°. The angle number doubles. The height goes from 5 to only 8.7 m.',
      draw(c, s) { const q = s.E.io(s.clamp((s.T - 0.35) / 1.4)), a = 30 + 30 * q, p = truck(c, a); c.text(`Angle {a|${Math.round(a)}°}`, 290, 262, { size: 92, w: 7 }); c.text(`Height {y|${H(a).toFixed(1)}}`, 780, 262, { size: 92, w: 7 }); c.text(`${H(a).toFixed(1)} m`, p.tx + 26, (p.ty + BY) / 2, { size: 66, w: 7, color: 'y', align: 'left' }); s.sfxAt('rise', 0.35); s.sfxAt('buzz', 1.8); } },
    { vo: [1, 2], name: '30 and 60', story: 'At 30°: 5 m. At 60°: the guess 10 m gets crossed out, the real height is 8.7 m.', tr: 'wipe',
      draw(c, s) { const r = s.w(1, '30', 0.8, 'io', 'rise'), h1 = s.w(1, '5', 0.4, 'back', 'ding'), q = s.w(2, 'double', 1.0, 'io', 'rise'), g = s.w(2, '10', 0.4, 'back', 'pop'), no = s.w(2, 'only', 0.35, 'back', 'buzz', -0.35), v = s.w(2, '8.7', 0.45, 'back', 'ding'), a = 30 * r + 30 * q; c.text(s.on(2) ? 'Double: {a|60°}' : 'Ladder: 10 m', 540, 262, { size: 108, w: 7 }); const p = truck(c, Math.max(0.5, a), { ghost: q > 0.2 ? [30] : null, dash: a > 5 }); if (!s.on(2)) { c.text('{a|30°}', BX + 270, BY - 65, { size: 66, w: 7, k: r >= 1 ? 1 : 0 }); c.text('5 m', p.tx + 26, (p.ty + BY) / 2, { size: 92, w: 7, color: 'y', align: 'left', k: h1 }); } else { c.text('10 m?', 830, 480, { size: 110, w: 7, color: no > 0 ? 's' : 'w', k: g }); if (no > 0) c.line(690, 490, 690 + 280 * Math.min(1, no), 470, { color: 'r', w: 16 }); c.card('8.7 m', 800, 680, { size: 130, w: 7, line: 'y', color: 'y', k: v, px: 34, py: 20 }); } } },
    { vo: [3, 5], name: 'The sine curve', story: 'The curve height = 10 sin(angle) from 0° to 90°. Three steps of 30°: +5, +3.7, +1.3. At the top: 10.', tr: 'zoom',
      draw(c, s) { const f = s.w(3, 'height', 0.4, 'back', 'pop'), ln = s.w(3, 'curve', 0.7, 'io', 'buzz'), t = s.w(5, 'never', 0.4, 'back', 'ding'); c.text(t > 0 ? 'Never above {y|10 m}' : s.on(4) ? 'Each step: {g|less}' : 'height = 10 · sin({a|angle})', 540, 262, { size: s.on(4) ? 100 : 76, w: 7, k: s.on(4) ? 1 : f || 0.001 }); if (!s.on(4) && !(f > 0)) c.text('Why?', 540, 262, { size: 120, w: 7 }); const g = c.graph({ x: 130, w: 820, xr: [0, 96], yr: [0, 11.6], y: 350, h: 800, xt: 30, yt: 1, ytl: 2, fmtx: (v) => v + '°', fmty: (v) => String(v), xl: '', yl: 'metres' }); g.fn(H, { from: 0, to: 90, w: 13, k: s.w(3, 'height', 1.6, 'io', 'rise') }); if (ln > 0 && !s.on(4)) { g.fn((x) => x / 6, { from: 0, to: 66, color: 'r', w: 8, dash: [18, 14], k: ln }); g.label('{r|not a line}', 27, 9.7, { size: 62, w: 7, k: ln }); } const st = (i, w, t0, d) => { const k = s.w(4, w, 0.45, 'back', 'pop'); if (k <= 0) return; const a = i * 30, y0 = H(a), y1 = H(a + 30); g.seg(a, y0, a + 30, y0, { color: 's', w: 6, dash: [12, 12] }); g.seg(a + 30, y0, a + 30, y0 + (y1 - y0) * Math.min(1, k), { color: 'g', w: 16 }); g.label(`{g|+${d}}`, a + 30, (y0 + y1) / 2, { size: 68, w: 7, k, dx: i === 2 ? -78 : 78, dy: i === 2 ? 88 : 0 }); }; st(0, '5', 0, '5'); st(1, '3.7', 0, '3.7'); st(2, '1.3', 0, '1.3'); g.pt(30, 5, { color: 'w', k: f > 0 ? 1 : 0 }); g.pt(60, H(60), { color: 'w', k: s.w(4, '3.7', 0.3) }); if (t > 0) g.hline(10, { color: 'y', w: 8, k: t }); g.pt(90, 10, { color: 'y', k: s.w(4, '1.3', 0.3), r: 18 }); } },
    { vo: [6, 7], name: 'Remember this', story: 'sin 2x ≠ 2 sin x. Double in is not double out. A small line through zero is the exception.', tr: 'wipe',
      draw(c, s) { const a = s.w(6, 'sin 2x', 0.4, 'back', 'pop'), b = s.w(6, '2 sin x', 0.45, 'back', 'buzz'); c.card('sin 2x {r|≠} 2 sin x', 540, 400, { size: 128, w: 7, line: 'r', k: Math.max(a, 0.001), px: 40, py: 30 }); void b; c.text('sin 60° = 0.87', 540, 580, { size: 74, w: 7, k: b }); c.text('2 · sin 30° = 1', 540, 680, { size: 74, w: 7, k: b }); if (s.on(7)) { c.text('double in ≠ double out', 540, 850, { size: 80, w: 7, color: 'y', k: s.at(7, 0, 0.4, 'back', 'pop') }); } c.ori(540, 1110, 108, { mood: s.on(7) ? 'happy' : 'wow' }); if (s.w(7, 'lines', 0.1) > 0) c.confetti(s.sinceW(7, 'lines'), 50, 540, 900); } }
  ]
};
