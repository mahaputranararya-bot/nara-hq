/* f(x)plained engine — basics: size, colours, easing, fonts, rich text + math layout. */
'use strict';
const path = require('path');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const FD = path.join(__dirname, '..', 'fonts');
[['F5', 'fredoka-500.ttf'], ['F6', 'fredoka-600.ttf'], ['F7', 'fredoka-700.ttf'], ['N7', 'nunito-700.ttf'], ['N8', 'nunito-800.ttf'], ['N9', 'nunito-900.ttf'], ['Sym', 'Inter-Bold.otf']]
  .forEach(([a, f]) => GlobalFonts.registerFromPath(path.join(FD, f), a));

const W = 1080, H = 1920, FPS = 30;
/* One colour per function family (the same colours as the kingdoms in our game Functionia). */
const FAM = {
  base: { name: 'Function basics', c: '#6FB7FF', d: '#14264d', tag: '#functions' },
  lin: { name: 'Linear', c: '#FFC83D', d: '#33280f', tag: '#linear' },
  par: { name: 'Quadratic', c: '#FF8A4C', d: '#3a1c18', tag: '#quadratic' },
  cub: { name: 'Cubic & powers', c: '#2ED3BE', d: '#0c3337', tag: '#cubic' },
  exp: { name: 'Exponential', c: '#A6E84F', d: '#1b3418', tag: '#exponential' },
  log: { name: 'Logarithm', c: '#5FE3A1', d: '#0f3328', tag: '#logarithm' },
  rat: { name: 'Rational', c: '#A696FF', d: '#271f55', tag: '#rational' },
  trig: { name: 'Trigonometric', c: '#FF7DB2', d: '#3c1633', tag: '#trigonometry' },
  root: { name: 'Square root', c: '#5AD7F2', d: '#0e2f42', tag: '#squareroot' },
  piece: { name: 'Piecewise & absolute value', c: '#FF9FD0', d: '#381a3d', tag: '#piecewise' }
};
const C = { ink: '#0d0f26', bg: '#12142f', panel: '#1b1e44', line: '#3b4080', white: '#ffffff', soft: '#c9cdf2', dim: '#8b90c4',
  y: '#FFD24A', o: '#FF8A4C', r: '#FF5C72', g: '#6BE38A', b: '#6FB7FF', t: '#2ED3BE', p: '#A696FF', k: '#FF7DB2', w: '#ffffff', s: '#c9cdf2', l: '#A6E84F', d: '#0d0f26' };

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;
const E = {
  lin: (x) => x, out: (x) => 1 - Math.pow(1 - x, 3), in: (x) => x * x * x, io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => { const c = 1.70158; return x <= 0 ? 0 : x >= 1 ? 1 : 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  elastic: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * 2 * Math.PI / 3) + 1),
  bounce: (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) { x -= 1.5 / d; return n * x * x + 0.75; } if (x < 2.5 / d) { x -= 2.25 / d; return n * x * x + 0.9375; } x -= 2.625 / d; return n * x * x + 0.984375; }
};
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const rgb = (h) => { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); };
const rgba = (h, a) => { const c = rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(lerp(v, y[i], k)).toString(16).padStart(2, '0')).join(''); };

// ------------------------------------------------------------------ rich text + math
/* Markup:  {y|text} colour   ^2 or ^{n+1} power   _{n} index   @f{a}{b} fraction   @r{x} square root   \n new line
 * Colour keys are the one-letter keys of C, or 'a' for the video's accent colour. */
const M = createCanvas(10, 10).getContext('2d'), mcache = new Map();
const font = (w, s, fam) => { if (!fam && !(w >= 5 && w <= 7)) { font.bad = (font.bad || 0) + 1; w = w > 7 ? 7 : 5; } return `${s}px ${fam || 'F' + w}, Sym`; };
function mw(str, w, s, fam) { const k = (fam || w) + '|' + str; let v = mcache.get(k); if (v === undefined) { M.font = font(w, 100, fam); v = M.measureText(str).width; mcache.set(k, v); } return v * s / 100; }
function group(s, i) { // s[i] === '{' → [inside, next]
  let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}') { d--; if (!d) break; } }
  return [s.slice(i + 1, j), j + 1];
}
function parse(s, col) {
  const out = []; let buf = '', i = 0;
  const flush = () => { if (buf) { buf.split(/( |\n)/).forEach((w) => { if (w) out.push({ k: w === ' ' ? 'sp' : w === '\n' ? 'nl' : 'tx', s: w, col }); }); buf = ''; } };
  while (i < s.length) {
    const ch = s[i];
    if (ch === '{') { flush(); const [g, n] = group(s, i); const m = /^(\w|#[0-9a-fA-F]{6})\|/.exec(g); if (m) out.push(...parse(g.slice(m[0].length), m[1])); else out.push(...parse(g, col)); i = n; }
    else if (ch === '^' || ch === '_') { flush(); let g, n; if (s[i + 1] === '{') [g, n] = group(s, i + 1); else { g = s[i + 1]; n = i + 2; } out.push({ k: ch === '^' ? 'sup' : 'sub', c: parse(g, col), col }); i = n; }
    else if (ch === '@' && s[i + 1] === 'f') { flush(); const [a, n] = group(s, i + 2), [b, m] = group(s, n); out.push({ k: 'frac', a: parse(a, col), b: parse(b, col), col }); i = m; }
    else if (ch === '@' && s[i + 1] === 'r') { flush(); const [a, n] = group(s, i + 2); out.push({ k: 'sqrt', c: parse(a, col), col }); i = n; }
    else { buf += ch; i++; }
  }
  flush(); return out;
}
/** Lay one atom out: { w, a (above baseline), d (below), draw(ctx, x, y, colourOf) } */
function atom(n, size, w, fam) {
  if (n.k === 'tx' || n.k === 'sp') { const ww = n.k === 'sp' ? size * 0.27 : mw(n.s, w, size, fam); return { w: ww, a: size * 0.74, d: size * 0.2, sp: n.k === 'sp', draw(x, X, Y, co) { if (n.k === 'sp') return; x.font = font(w, size, fam); x.fillStyle = co(n.col); if (x._ol) { x.lineJoin = 'round'; x.strokeStyle = x._olc; x.lineWidth = x._ol; x.strokeText(n.s, X, Y); } x.fillText(n.s, X, Y); } }; }
  if (n.k === 'sup' || n.k === 'sub') { const r = row(n.c, size * 0.64, w, fam), dy = n.k === 'sup' ? -size * 0.38 : size * 0.18; return { w: r.w + size * 0.03, a: r.a - dy, d: Math.max(0, r.d + dy), draw(x, X, Y, co) { r.draw(x, X + size * 0.015, Y + dy, co); } }; }
  if (n.k === 'frac') { const A = row(n.a, size * 0.8, w, fam), B = row(n.b, size * 0.8, w, fam), W2 = Math.max(A.w, B.w) + size * 0.24, bar = -size * 0.27, th = Math.max(3, size * 0.07), ya = bar - size * 0.15 - A.d, yb = bar + size * 0.15 + B.a;
    return { w: W2 + size * 0.1, a: -ya + A.a, d: yb + B.d, draw(x, X, Y, co) { X += size * 0.05; A.draw(x, X + (W2 - A.w) / 2, Y + ya, co); B.draw(x, X + (W2 - B.w) / 2, Y + yb, co); x.fillStyle = co(n.col); x.beginPath(); x.roundRect(X, Y + bar - th / 2, W2, th, th / 2); x.fill(); } }; }
  const R = row(n.c, size, w, fam), sw = size * 0.52, th = Math.max(3, size * 0.075), top = -R.a - size * 0.12;
  return { w: R.w + sw + size * 0.12, a: -top + th, d: R.d, draw(x, X, Y, co) { x.strokeStyle = co(n.col); x.lineWidth = th; x.lineJoin = 'round'; x.lineCap = 'round'; x.beginPath(); x.moveTo(X + size * 0.05, Y - size * 0.24); x.lineTo(X + size * 0.15, Y - size * 0.3); x.lineTo(X + size * 0.28, Y + size * 0.06); x.lineTo(X + sw * 0.86, Y + top); x.lineTo(X + sw + R.w + size * 0.06, Y + top); x.stroke(); R.draw(x, X + sw, Y, co); } };
}
function row(nodes, size, w, fam) {
  const A = nodes.filter((n) => n.k !== 'nl').map((n) => atom(n, size, w, fam)); let W2 = 0, a = size * 0.74, d = size * 0.2;
  A.forEach((q) => { q.x = W2; W2 += q.w; a = Math.max(a, q.a); d = Math.max(d, q.d); });
  return { w: W2, a, d, draw(x, X, Y, co) { A.forEach((q) => q.draw(x, X + q.x, Y, co)); } };
}
const lcache = new Map();
/** Lay out a block with wrapping. Returns { lines, w, h, size }. */
function layout(str, size, w, maxW, lh, fam) {
  const key = [str, size, w, maxW, lh, fam].join('|'); if (lcache.has(key)) return lcache.get(key);
  const nodes = parse(str, null), lines = []; let cur = [], cw = 0, word = [], ww = 0;
  const pushWord = () => { if (!word.length) return; if (maxW && cur.length && cw + ww > maxW) { while (cur.length && cur[cur.length - 1].k === 'sp') cur.pop(); lines.push(cur); cur = []; cw = 0; } cur.push(...word); cw += ww; word = []; ww = 0; };
  nodes.forEach((n) => {
    if (n.k === 'nl') { pushWord(); lines.push(cur); cur = []; cw = 0; return; }
    const aw = atom(n, size, w, fam).w;
    if (n.k === 'sp') { pushWord(); if (cur.length) { cur.push(n); cw += aw; } } else { word.push(n); ww += aw; }
  });
  pushWord(); lines.push(cur);
  const rows = lines.map((l) => row(l, size, w, fam)), gap = size * (lh || 1.18) - size * 0.94; let y = 0;
  rows.forEach((r, i) => { r.y = y + r.a; y += r.a + r.d + (i < rows.length - 1 ? gap : 0); });
  const L = { rows, w: Math.max(...rows.map((r) => r.w)), h: y, size }; if (lcache.size > 4000) lcache.clear(); lcache.set(key, L); return L;
}
module.exports = { W, H, FPS, FAM, C, clamp, lerp, E, hash, rgb, rgba, mix, layout, font, mw, createCanvas };
