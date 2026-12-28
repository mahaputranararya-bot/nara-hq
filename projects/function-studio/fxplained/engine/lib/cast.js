/* f(x)plained cast — our own characters from the game Functionia, in a flat style:
 * Ori (the glowing point, the host), Delta (the bird of change), The Glitch (breaks models). r = body radius. */
'use strict';
const { Pen } = require('./draw'); const { C, clamp, lerp, hash, rgba, mix } = require('./base');
const blink = (T, seed = 0) => { const q = (T + seed * 1.7) % 3.4; return q > 3.2 ? Math.abs(q - 3.3) / 0.1 : 1; };

/** o: mood happy|wow|think|sad|smug|dizzy|sleepy|laugh, look [x, y] −1…1, k entrance, tilt, bob, arm: angle(s) in degrees [left, right] (0 = straight out, 90 = up) */
Pen.prototype.ori = function (x, y, r, o = {}) {
  const k = o.k === undefined ? 1 : o.k; if (k <= 0) return; const T = this.T, X = this.x, bob = o.bob === 0 ? 0 : Math.sin(T * 3 + (o.seed || 0)) * r * 0.05, sq = 1 + Math.sin(T * 6 + (o.seed || 0)) * 0.012, mood = o.mood || 'happy', L = o.look || [0, 0];
  this.at(x, y + bob, { sx: k * sq, sy: k / sq, r: (o.tilt || 0) + Math.sin(T * 1.7) * 0.02 }, () => {
    this.glow(0, 0, r * 2, C.y, 0.35);
    // scarf tail
    const w = Math.sin(T * 4) * r * 0.1; this.poly([[-r * 0.55, r * 0.5], [-r * 1.25, r * 0.72 + w], [-r * 1.62, r * 0.62 + w * 1.6], [-r * 1.5, r * 0.98 + w * 1.6], [-r * 1.1, r * 1.02 + w], [-r * 0.4, r * 0.82]], { fill: '#2f8fd6' });
    if (o.arm) o.arm.forEach((ang, i) => { if (ang === null) return; const s = i ? 1 : -1, a = ang * Math.PI / 180, ax = s * r * 0.9, ay = r * 0.15, bx = ax + s * Math.cos(a) * r * 0.55, by = ay - Math.sin(a) * r * 0.55; this.line(ax, ay, bx, by, { w: r * 0.16, color: '#e09a1c' }); this.circle(bx, by, r * 0.17, { fill: '#FFD24A', line: '#e09a1c', lw: r * 0.05 }); });
    const g = X.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r); g.addColorStop(0, '#FFF1A8'); g.addColorStop(0.55, '#FFD24A'); g.addColorStop(1, '#F3A71F');
    X.fillStyle = g; X.beginPath(); X.arc(0, 0, r, 0, 7); X.fill(); X.strokeStyle = '#d98c12'; X.lineWidth = r * 0.06; X.stroke();
    // scarf band
    X.save(); X.beginPath(); X.arc(0, 0, r * 1.02, 0, 7); X.clip(); X.strokeStyle = '#3FA7F0'; X.lineWidth = r * 0.27; X.beginPath(); X.ellipse(0, r * 0.38, r * 1.06, r * 0.36, 0, 0.05, Math.PI - 0.05); X.stroke(); X.strokeStyle = 'rgba(255,255,255,0.3)'; X.lineWidth = r * 0.05; X.beginPath(); X.ellipse(0, r * 0.32, r * 1.06, r * 0.36, 0, 0.05, Math.PI - 0.05); X.stroke(); X.restore();
    this.circle(-r * 0.52, r * 0.62, r * 0.17, { fill: '#2f8fd6' });
    // spark
    this.star(0, -r * 1.38, r * 0.3 * (1 + Math.sin(T * 5) * 0.12), '#FFF1A8');
    // face
    const ex = r * 0.33, ey = -r * 0.14, lx = L[0] * r * 0.1, ly = L[1] * r * 0.08, bl = blink(T, o.seed), big = mood === 'wow' ? 1.25 : 1, ink = '#3a2408';
    [-1, 1].forEach((s) => {
      const cx = s * ex + lx, cy = ey + ly;
      if (mood === 'laugh' || (mood === 'smug' && s > 0)) { X.strokeStyle = ink; X.lineWidth = r * 0.08; X.lineCap = 'round'; X.beginPath(); X.arc(cx, cy + r * 0.05, r * 0.14, Math.PI * 1.1, Math.PI * 1.9); X.stroke(); }
      else if (mood === 'sleepy') { X.strokeStyle = ink; X.lineWidth = r * 0.08; X.lineCap = 'round'; X.beginPath(); X.arc(cx, cy, r * 0.13, 0.2, Math.PI - 0.2); X.stroke(); }
      else if (mood === 'dizzy') { X.strokeStyle = ink; X.lineWidth = r * 0.055; X.beginPath(); for (let i = 0; i < 26; i++) { const a = i * 0.55 + T * 6, q = i / 26 * r * 0.17; X.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } X.stroke(); }
      else { X.fillStyle = ink; X.beginPath(); X.ellipse(cx, cy, r * 0.125 * big, r * 0.17 * big * bl, 0, 0, 7); X.fill(); if (bl > 0.5) { this.circle(cx + r * 0.04, cy - r * 0.06, r * 0.05 * big, { fill: '#fff' }); } }
    });
    if (mood === 'think' || mood === 'sad') { X.strokeStyle = ink; X.lineWidth = r * 0.06; X.lineCap = 'round'; [-1, 1].forEach((s) => { X.beginPath(); const u = mood === 'sad' ? -s : (s > 0 ? -1.6 : 0.2); X.moveTo(s * ex - r * 0.13 + lx, ey - r * 0.27 + u * r * 0.05); X.lineTo(s * ex + r * 0.13 + lx, ey - r * 0.27 - u * r * 0.05); X.stroke(); }); }
    X.fillStyle = 'rgba(255,110,90,0.4)'; [-1, 1].forEach((s) => { X.beginPath(); X.ellipse(s * r * 0.6, r * 0.08, r * 0.13, r * 0.08, 0, 0, 7); X.fill(); });
    X.strokeStyle = ink; X.fillStyle = '#7a2a1a'; X.lineWidth = r * 0.065; X.lineCap = 'round'; X.beginPath(); const mx = lx * 0.8, my = r * 0.1 + ly * 0.5;
    if (mood === 'wow') { X.ellipse(mx, my + r * 0.05, r * 0.1, r * 0.13, 0, 0, 7); X.fill(); }
    else if (mood === 'laugh') { X.arc(mx, my - r * 0.03, r * 0.17, 0.05, Math.PI - 0.05); X.closePath(); X.fill(); }
    else if (mood === 'sad') { X.arc(mx, my + r * 0.13, r * 0.12, Math.PI * 1.15, Math.PI * 1.85); X.stroke(); }
    else if (mood === 'think') { X.moveTo(mx - r * 0.09, my + r * 0.04); X.lineTo(mx + r * 0.1, my); X.stroke(); }
    else if (mood === 'dizzy') { for (let i = 0; i <= 8; i++) X.lineTo(mx - r * 0.16 + i * r * 0.04, my + r * 0.04 + (i % 2 ? 1 : -1) * r * 0.03); X.stroke(); }
    else { X.arc(mx, my - r * 0.04, r * 0.13, 0.25, Math.PI - 0.25); X.stroke(); }
    if (k > 0.8) this.mark('cast', -r * 0.95, -r * 0.95, r * 1.9, r * 1.9, { str: 'Ori' });
  });
};
/** Delta: a small red triangle bird. dir 1 faces right. */
Pen.prototype.delta = function (x, y, r, o = {}) {
  const k = o.k === undefined ? 1 : o.k; if (k <= 0) return; const T = this.T, f = Math.sin(T * (o.fly ? 22 : 5)) * (o.fly ? 0.7 : 0.12), d = o.dir || 1;
  this.at(x, y + Math.sin(T * 3.3) * r * 0.08, { sx: d * k, sy: k, r: o.tilt || 0 }, () => {
    this.poly([[-r * 1.05, r * 0.1], [-r * 1.6, -r * 0.18], [-r * 1.5, r * 0.4]], { fill: '#b93333' });
    this.line(-r * 0.12, r * 0.72, -r * 0.12, r * 1.08, { w: r * 0.09, color: '#f0b030' }); this.line(r * 0.2, r * 0.72, r * 0.2, r * 1.08, { w: r * 0.09, color: '#f0b030' });
    this.poly([[-r * 1.1, r * 0.75], [r * 0.12, -r], [r * 0.95, r * 0.75]], { fill: '#F0524F', line: '#b93333', lw: r * 0.09 });
    this.poly([[r * 0.42, -r * 0.18], [r * 1.25, r * 0.06], [r * 0.6, r * 0.32]], { fill: '#FFC83D', line: '#d98c12', lw: r * 0.05 });
    this.circle(r * 0.24, -r * 0.14, r * 0.2, { fill: '#fff' }); this.circle(r * 0.29, -r * 0.13, r * 0.11 * blink(T, 3), { fill: '#2a1020' });
    this.at(-r * 0.25, r * 0.1, { r: f }, () => this.poly([[r * 0.25, -r * 0.05], [-r * 0.95, -r * 0.15], [-r * 0.2, r * 0.42]], { fill: '#c93f3f', line: '#a52b2b', lw: r * 0.06 }));
    this.poly([[r * 0.12, -r * 0.92], [-r * 0.12, -r * 1.35], [r * 0.12, -r * 1.2], [r * 0.3, -r * 1.42], [r * 0.3, -r * 0.78]], { fill: '#FFC83D' });
    this.mark('cast', -r, -r, r * 2, r * 1.8, { str: 'Delta' });
  });
};
/** The Glitch: a hooded creature of broken pixels. mood evil|happy|hurt */
Pen.prototype.glitch = function (x, y, r, o = {}) {
  const k = o.k === undefined ? 1 : o.k; if (k <= 0) return; const T = this.T, X = this.x, st = Math.floor(T * 3), mood = o.mood || 'evil', nice = mood === 'happy', j = nice ? 0 : (hash(st, 5) > 0.6 ? 1 : 0.25);
  const body = (dx, col, a) => { X.save(); X.globalAlpha = this.alpha * a; X.translate(dx, 0); X.fillStyle = col; X.beginPath(); X.moveTo(r * 0.62, -r * 1.35); X.bezierCurveTo(r * 0.2, -r * 1.3, -r * 0.5, -r * 1.2, -r * 0.82, -r * 0.7); X.bezierCurveTo(-r * 1.05, -r * 0.3, -r, r * 0.3, -r * 1.08, r * 0.8); for (let i = 0; i < 9; i++) { const q = -r * 1.08 + i * r * 0.24, h = r * (0.72 + hash(i, 3) * 0.26); X.lineTo(q, h); X.lineTo(q + r * 0.24, h); } X.bezierCurveTo(r, r * 0.3, r * 1.02, -r * 0.4, r * 0.8, -r * 0.8); X.bezierCurveTo(r * 0.74, -r, r * 0.7, -r * 1.1, r * 0.62, -r * 1.35); X.fill(); X.restore(); };
  this.at(x, y + Math.sin(T * 2.4) * r * 0.06, { s: k, r: o.tilt || 0 }, () => {
    this.glow(0, 0, r * 2, nice ? C.p : C.r, 0.28); if (!nice) { body(-r * 0.09 * j - 3, '#ff2a55', 0.7); body(r * 0.09 * j + 3, '#22e6ff', 0.7); }
    body(0, nice ? '#7a5cff' : '#3a2a68', 1);
    X.fillStyle = nice ? '#a892ff' : '#56429a'; X.beginPath(); X.ellipse(0, -r * 0.15, r * 0.74, r * 0.6, 0, 0, 7); X.fill(); X.fillStyle = '#0c0820'; X.beginPath(); X.ellipse(0, -r * 0.12, r * 0.61, r * 0.48, 0, 0, 7); X.fill();
    [-1, 1].forEach((s) => { const cx = s * r * 0.25, cy = -r * 0.18, c = nice ? '#ffffff' : s < 0 ? '#ff4d6d' : '#3fe0ff'; if (nice) { this.circle(cx, cy, r * 0.14, { fill: c }); this.circle(cx + r * 0.02, cy + r * 0.02, r * 0.07, { fill: '#5a3cff' }); } else if (mood === 'hurt') { this.line(cx - s * r * 0.1, cy - r * 0.1, cx + s * r * 0.06, cy, { color: '#fff', w: r * 0.06 }); this.line(cx + s * r * 0.06, cy, cx - s * r * 0.1, cy + r * 0.1, { color: '#fff', w: r * 0.06 }); } else this.poly([[cx - s * r * 0.17, cy + r * 0.05], [cx + s * r * 0.15, cy - r * 0.14], [cx + s * r * 0.13, cy + r * 0.1]], { fill: c }); });
    X.strokeStyle = '#fff'; X.lineWidth = r * 0.05; X.lineCap = 'round'; X.lineJoin = 'round'; X.beginPath(); if (nice) X.arc(0, r * 0.02, r * 0.14, 0.2, Math.PI - 0.2); else for (let i = 0; i <= 8; i++) X.lineTo(-r * 0.28 + i * r * 0.07, r * 0.13 + (i % 2 ? -1 : 1) * r * 0.05); X.stroke();
    for (let i = 0; i < 8; i++) { const a = T * (nice ? 0.7 : 1.6) + i * 0.785, q = r * (1.35 + (i % 3) * 0.12), z = r * (0.08 + (i % 2) * 0.05); X.fillStyle = nice ? [C.y, C.k, C.p][i % 3] : i % 2 ? '#ff4d6d' : '#3fe0ff'; X.fillRect(Math.cos(a) * q - z / 2, Math.sin(a) * q * 0.75 - z / 2, z, z); }
    this.mark('cast', -r, -r * 1.2, r * 2, r * 2, { str: 'Glitch' });
  });
};
/** A simple student. h = height. o: color (shirt), skin, hair, pose 'stand'|'shrug'|'point'|'cheer', mood */
Pen.prototype.person = function (x, y, h, o = {}) { // (x, y) = feet
  const k = o.k === undefined ? 1 : o.k; if (k <= 0) return; const s = h / 100, sh = this.col(o.color) || '#6FB7FF', sk = o.skin || '#e0a678', hr = o.hair || '#2b1a1a', p = o.pose || 'stand', X = this.x;
  const lg = o.legs || 0; // extra leg length, for very tall people
  this.at(x, y, { sx: (o.dir || 1) * s * k, sy: s * k }, () => {
    this.line(-7, -30 - lg, -7, -3, { w: 9, color: '#31408a' }); this.line(7, -30 - lg, 7, -3, { w: 9, color: '#31408a' }); this.line(-8, -2, -13, -2, { w: 5, color: '#fff' }); this.line(8, -2, 13, -2, { w: 5, color: '#fff' }); X.translate(0, -lg);
    const arms = { stand: [[-15, -56, -20, -34], [15, -56, 20, -34]], shrug: [[-15, -56, -27, -52], [15, -56, 27, -52]], point: [[-15, -56, -20, -34], [15, -57, 36, -64]], cheer: [[-14, -57, -25, -80], [14, -57, 25, -80]] }[p] || []; arms.forEach((q) => { this.line(q[0], q[1], q[2], q[3], { w: 7, color: sh }); this.circle(q[2], q[3], 4, { fill: sk }); });
    X.fillStyle = sh; X.beginPath(); X.roundRect(-16, -63, 32, 36, 9); X.fill(); this.line(0, -66, 0, -61, { w: 7, color: sk });
    this.circle(0, -80, 16, { fill: sk }); X.fillStyle = hr; X.beginPath(); X.arc(0, -82, 16.6, Math.PI * 1.02, Math.PI * 1.98); X.quadraticCurveTo(6, -90, -15, -84); X.fill();
    if (o.long) { X.beginPath(); X.roundRect(-18, -84, 7, 26, 3); X.roundRect(11, -84, 7, 26, 3); X.fill(); }
    this.circle(-5.5, -79, 1.9, { fill: '#2a1a1a' }); this.circle(5.5, -79, 1.9, { fill: '#2a1a1a' }); X.strokeStyle = '#7a3324'; X.lineWidth = 1.7; X.lineCap = 'round'; X.beginPath(); if (o.mood === 'wow') { X.fillStyle = '#7a3324'; X.arc(0, -71.5, 2.8, 0, 7); X.fill(); } else if (o.mood === 'sad') { X.arc(0, -68, 4, Math.PI * 1.2, Math.PI * 1.8); X.stroke(); } else { X.arc(0, -74.5, 4.5, 0.3, Math.PI - 0.3); X.stroke(); }
    if (o.mark !== false) this.mark('cast', -16, -96, 32, 96, { str: 'person' });
  });
};
