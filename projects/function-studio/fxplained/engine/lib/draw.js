/* f(x)plained engine — the drawing pen. Everything a scene draws goes through this, so the layout checker
 * can record where every piece of text and every character sits. */
'use strict';
const B = require('./base'); const { W, H, C, clamp, lerp, E, rgba, mix, layout, hash } = B;

class Pen {
  constructor(ctx, accent) { this.x = ctx; this.accent = accent; this.alpha = 1; this.log = null; this.T = 0; }
  col(c) { return !c ? null : c === 'a' ? this.accent : C[c] || c; }
  /** Draw fn in a moved / scaled / rotated / faded space. */
  at(x, y, o, fn) {
    if (typeof o === 'function') { fn = o; o = {}; }
    const a = o.a === undefined ? 1 : o.a; if (a <= 0.003 || (o.s !== undefined && Math.abs(o.s) < 0.02)) return;
    const X = this.x, pa = this.alpha; X.save(); X.translate(x, y); if (o.r) X.rotate(o.r); if (o.s !== undefined || o.sx !== undefined) X.scale(o.sx === undefined ? o.s : o.sx, o.sy === undefined ? (o.s === undefined ? 1 : o.s) : o.sy);
    this.alpha = pa * a; X.globalAlpha = this.alpha; fn(this); this.alpha = pa; X.restore(); X.globalAlpha = pa;
  }
  fade(a, fn) { this.at(0, 0, { a }, fn); }
  mark(kind, x, y, w, h, extra) {
    if (!this.log || this.alpha < 0.45) return;
    const m = this.x.getTransform(), P = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => [m.a * a + m.c * b + m.e, m.b * a + m.d * b + m.f]);
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    this.log.push(Object.assign({ kind, x: Math.min(...xs), y: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys), scale: Math.hypot(m.a, m.b) }, extra));
  }
  /**
   * Rich text. (x, y) is the centre (or left/right edge with align) of the block.
   * o: size, w (weight 5|6|7), color, align, maxW, k (0…1 entrance), anim 'pop'|'rise'|'fade'|'drop', ol (outline px), v 'mid'|'top'|'base', fit (shrink to this width)
   */
  text(str, x, y, o = {}) {
    const k = o.k === undefined ? 1 : o.k; if (k <= 0 || str === '') return { w: 0, h: 0 };
    let size = o.size || 60; const wt = o.w || 6, fam = o.fam; let L = layout(str, size, wt, o.maxW, o.lh, fam);
    if (o.fit && L.w > o.fit) { size = size * o.fit / L.w; L = layout(str, size, wt, o.maxW, o.lh, fam); }
    const al = o.align || 'center', an = o.anim || 'pop', s = an === 'pop' ? lerp(0.55, 1, k) : 1, dy = an === 'rise' ? (1 - k) * size * 0.8 : an === 'drop' ? -(1 - k) * size * 1.2 : 0;
    const cx = al === 'left' ? L.w / 2 : al === 'right' ? -L.w / 2 : 0, base = this.col(o.color) || '#fff';
    this.at(x + cx, y + dy, { s, a: clamp(k * 1.6) * (o.a === undefined ? 1 : o.a), r: o.r }, () => {
      const X = this.x, top = o.v === 'top' ? 0 : o.v === 'base' ? -L.rows[0].a : -L.h / 2;
      X.textAlign = 'left'; X.textBaseline = 'alphabetic'; X._ol = o.ol ? o.ol * 2 : 0; X._olc = this.col(o.olc) || C.ink;
      const inner = o.inner || (o.align === 'left' ? 'left' : o.align === 'right' ? 'right' : 'center');
      const go = (co) => L.rows.forEach((r) => r.draw(X, inner === 'left' ? -L.w / 2 : inner === 'right' ? L.w / 2 - r.w : -r.w / 2, top + r.y, co));
      if (o.shadow !== 0) { const ol = X._ol; X._ol = 0; X.save(); X.translate(0, Math.max(3, size * 0.06)); X.globalAlpha = this.alpha * 0.45; go(() => '#05061a'); X.restore(); X._ol = ol; }
      go((c) => this.col(c) || base); X._ol = 0;
      if (k > 0.9) this.mark('text', -L.w / 2, top + size * 0.06, L.w, L.h - size * 0.12, { str: str.replace(/\n/g, ' '), size, grp: o.grp });
    });
    return { w: L.w, h: L.h, size };
  }
  box(x, y, w, h, o = {}) { // (x, y) = centre
    const k = o.k === undefined ? 1 : o.k; if (k <= 0) return;
    this.at(x, y, { s: lerp(0.7, 1, k), a: clamp(k * 1.8), r: o.rot }, () => {
      const X = this.x, r = o.r === undefined ? 34 : o.r;
      if (o.shadow !== 0) { X.fillStyle = 'rgba(4,5,20,0.4)'; X.beginPath(); X.roundRect(-w / 2, -h / 2 + 10, w, h, r); X.fill(); }
      X.beginPath(); X.roundRect(-w / 2, -h / 2, w, h, r);
      if (o.fill !== null) { X.fillStyle = this.col(o.fill) || C.panel; X.fill(); }
      if (o.line) { X.strokeStyle = this.col(o.line); X.lineWidth = o.lw || 6; if (o.dash) X.setLineDash(o.dash); X.stroke(); X.setLineDash([]); }
    });
  }
  /** A card with text in it. */
  card(str, x, y, o = {}) {
    const L = layout(str, o.size || 60, o.w || 6, o.maxW, o.lh), pw = o.width || L.w + (o.px || 44) * 2, ph = o.height || L.h + (o.py || 28) * 2;
    this.box(x, y, pw, ph, { k: o.k, fill: o.fill, line: o.line, lw: o.lw, r: o.r, shadow: o.boxShadow, dash: o.dash });
    this.text(str, x, y, { size: o.size || 60, w: o.w, color: o.color, k: o.k, maxW: o.maxW, lh: o.lh, shadow: o.shadow === undefined ? 0 : o.shadow, align: 'center', grp: o.grp });
    return { w: pw, h: ph };
  }
  line(x1, y1, x2, y2, o = {}) {
    const k = o.k === undefined ? 1 : o.k; if (k <= 0) return; const X = this.x;
    X.save(); X.strokeStyle = this.col(o.color) || '#fff'; X.lineWidth = o.w || 8; X.lineCap = o.cap || 'round'; if (o.dash) { X.setLineDash(o.dash); X.lineDashOffset = -(o.off || 0); }
    X.beginPath(); X.moveTo(x1, y1); X.lineTo(lerp(x1, x2, k), lerp(y1, y2, k)); X.stroke(); X.restore();
  }
  path(pts, o = {}) {
    const k = o.k === undefined ? 1 : o.k; if (k <= 0 || pts.length < 2) return; const X = this.x, n = Math.max(2, Math.ceil(pts.length * k));
    const go = (w, a) => { X.save(); X.globalAlpha = this.alpha * a; X.strokeStyle = this.col(o.color) || '#fff'; X.lineWidth = w; X.lineCap = 'round'; X.lineJoin = 'round'; if (o.dash) X.setLineDash(o.dash); X.beginPath(); pts.slice(0, n).forEach((p, i) => (i ? X.lineTo(p[0], p[1]) : X.moveTo(p[0], p[1]))); if (o.close) X.closePath(); if (o.fill) { X.fillStyle = this.col(o.fill); X.fill(); } if (w) X.stroke(); X.restore(); };
    if (o.glow) go((o.w || 8) * 2.6, 0.18); go(o.w || 8, 1);
  }
  circle(x, y, r, o = {}) { const X = this.x; if (r <= 0) return; X.beginPath(); X.arc(x, y, r, 0, 7); if (o.fill !== null) { X.fillStyle = this.col(o.fill) || '#fff'; X.fill(); } if (o.line) { X.strokeStyle = this.col(o.line); X.lineWidth = o.lw || 5; X.stroke(); } }
  poly(pts, o = {}) { const X = this.x; X.beginPath(); pts.forEach((p, i) => (i ? X.lineTo(p[0], p[1]) : X.moveTo(p[0], p[1]))); X.closePath(); X.lineJoin = 'round'; if (o.fill) { X.fillStyle = this.col(o.fill); X.fill(); } if (o.line) { X.strokeStyle = this.col(o.line); X.lineWidth = o.lw || 6; X.stroke(); } }
  /** Arrow with an optional curve (bend in px). */
  arrow(x1, y1, x2, y2, o = {}) {
    const k = o.k === undefined ? 1 : o.k; if (k <= 0) return; const X = this.x, b = o.bend || 0, mx = (x1 + x2) / 2 - (y2 - y1) / Math.hypot(x2 - x1, y2 - y1) * b, my = (y1 + y2) / 2 + (x2 - x1) / Math.hypot(x2 - x1, y2 - y1) * b;
    const P = (t) => [(1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * mx + t * t * x2, (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * my + t * t * y2];
    const w = o.w || 9, hs = o.head || w * 3.2, e = P(k), q = P(Math.max(0, k - 0.06)), an = Math.atan2(e[1] - q[1], e[0] - q[0]), pts = []; for (let i = 0; i <= 24; i++) pts.push(P(k * i / 24));
    const bx = e[0] - Math.cos(an) * hs * 0.75, by = e[1] - Math.sin(an) * hs * 0.75; pts[24] = [bx, by]; const keep = pts.filter((p, i) => i === 24 || Math.hypot(p[0] - e[0], p[1] - e[1]) > hs * 0.75);
    this.path(keep, { color: o.color, w, dash: o.dash });
    X.save(); X.translate(e[0], e[1]); X.rotate(an); X.fillStyle = this.col(o.color) || '#fff'; X.beginPath(); X.moveTo(0, 0); X.lineTo(-hs, -hs * 0.58); X.lineTo(-hs, hs * 0.58); X.closePath(); X.fill(); X.restore();
  }
  check(x, y, r, k = 1) { if (k <= 0) return; this.at(x, y, { s: lerp(0.4, 1, k), a: clamp(k * 2) }, () => { this.circle(0, 0, r, { fill: 'g' }); this.path([[-r * 0.45, r * 0.02], [-r * 0.12, r * 0.36], [r * 0.48, -r * 0.34]], { color: C.ink, w: r * 0.24 }); }); }
  cross(x, y, r, k = 1) { if (k <= 0) return; this.at(x, y, { s: lerp(0.4, 1, k), a: clamp(k * 2) }, () => { this.circle(0, 0, r, { fill: 'r' }); const q = r * 0.36; this.line(-q, -q, q, q, { w: r * 0.24, color: '#fff' }); this.line(q, -q, -q, q, { w: r * 0.24, color: '#fff' }); }); }
  star(x, y, r, col, rot = 0, n = 4, inn = 0.32) { if (col && col.fill) { n = col.n || 5; inn = 0.45; col = col.fill; } const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + i / (n * 2) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * inn : r; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } this.poly(p, { fill: col }); }
  glow(x, y, r, col, a = 0.5) { const X = this.x, g = X.createRadialGradient(x, y, 0, x, y, r), c = this.col(col); g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0)); X.fillStyle = g; X.fillRect(x - r, y - r, r * 2, r * 2); }
  confetti(t, n = 70, x = W / 2, y = 560) { if (t < 0 || t > 3) return; const X = this.x, cs = [this.accent, C.y, C.k, C.b, C.g]; for (let i = 0; i < n; i++) { const a = hash(i, 1) * 6.283, v = 300 + hash(i, 2) * 900, px = x + Math.cos(a) * v * t * (1 - t * 0.18), py = y + Math.sin(a) * v * t * 0.8 + 620 * t * t - 300 * t; X.save(); X.globalAlpha = this.alpha * clamp((3 - t) * 1.2); X.translate(px, py); X.rotate(t * 6 * (hash(i, 3) - 0.5) * 3 + i); X.fillStyle = cs[i % 5]; X.fillRect(-11, -7, 22, 14 * Math.abs(Math.cos(t * 7 + i))); X.restore(); } }
  /** Ring that spreads out and fades: use it when something lands or appears. */
  ping(x, y, k, col = 'a', r = 120) { if (k <= 0 || k >= 1) return; const X = this.x; X.save(); X.globalAlpha = this.alpha * (1 - k); X.strokeStyle = this.col(col); X.lineWidth = 12 * (1 - k) + 1; X.beginPath(); X.arc(x, y, r * E.out(k), 0, 7); X.stroke(); X.restore(); }

  // ---------------------------------------------------------------- graphs
  graph(o) { return new Graph(this, o); }
}

class Graph {
  /** o: x, y, w, h (left/top corner), xr [min, max], yr, k (entrance), xt / yt tick step, xl / yl axis names, labels, panel, grid, fmtx, fmty */
  constructor(p, o) {
    Object.assign(this, { x: 140, y: 470, w: 800, h: 760, xr: [-5, 5], yr: [-5, 5], k: 1, xt: 1, yt: 1, xl: 'x', yl: 'y', labels: true, panel: true, grid: true, ts: 32 }, o); this.p = p; if (!this.flush) { if (this.yr[0] === 0) this.yr = [-0.085 * this.yr[1], this.yr[1]]; if (this.xr[0] === 0) this.xr = [-0.128 * this.xr[1], this.xr[1]]; } this.base(); // leave room for the numbers next to the axes
  }
  X(v) { return this.x + (v - this.xr[0]) / (this.xr[1] - this.xr[0]) * this.w; }
  Y(v) { return this.y + this.h - (v - this.yr[0]) / (this.yr[1] - this.yr[0]) * this.h; }
  clip(fn) { const X = this.p.x; X.save(); X.beginPath(); X.roundRect(this.x, this.y, this.w, this.h, 30); X.clip(); fn(X); X.restore(); }
  base() {
    const p = this.p, X = p.x, k = E.out(clamp(this.k)); if (k <= 0) return;
    p.fade(clamp(k * 1.5), () => {
      if (this.panel) { X.fillStyle = 'rgba(4,5,20,0.4)'; X.beginPath(); X.roundRect(this.x, this.y + 12, this.w, this.h, 30); X.fill(); X.fillStyle = '#181b40'; X.beginPath(); X.roundRect(this.x, this.y, this.w, this.h, 30); X.fill(); }
      this.clip(() => {
        X.lineCap = 'butt';
        const ax0 = clamp(0, this.xr[0], this.xr[1]), ay0 = clamp(0, this.yr[0], this.yr[1]), axY = this.Y(ay0), axX = this.X(ax0);
        if (this.grid) { X.strokeStyle = 'rgba(130,140,230,0.17)'; X.lineWidth = 2; X.beginPath(); const n = this.xt, m = this.yt; for (let v = Math.ceil(this.xr[0] / n) * n; v <= this.xr[1] + 1e-9; v += n) { const q = this.X(v); X.moveTo(q, this.y + this.h); X.lineTo(q, this.y + this.h * (1 - k)); } for (let v = Math.ceil(this.yr[0] / m) * m; v <= this.yr[1] + 1e-9; v += m) { const q = this.Y(v); X.moveTo(this.x, q); X.lineTo(this.x + this.w * k, q); } X.stroke(); }
        X.strokeStyle = '#8d95dd'; X.lineWidth = 5; X.beginPath();
        if (this.yr[0] <= 0 && this.yr[1] >= 0 || this.axis) { X.moveTo(this.x, axY); X.lineTo(this.x + this.w * k, axY); }
        if (this.xr[0] <= 0 && this.xr[1] >= 0 || this.axis) { X.moveTo(axX, this.y + this.h); X.lineTo(axX, this.y + this.h * (1 - k)); } X.stroke();
        if (this.labels && k > 0.6) {
          p.fade((k - 0.6) / 0.4, () => {
            const fx = this.fmtx || ((v) => String(+v.toFixed(4)).replace('-', '−')), fy = this.fmty || fx, s = this.ts, T = (st, a, b, al) => { X.font = B.font(5, s); X.textAlign = al; X.textBaseline = 'middle'; X.lineWidth = 8; X.lineJoin = 'round'; X.strokeStyle = '#181b40'; X.strokeText(st, a, b); X.fillStyle = '#a9b0ee'; X.fillText(st, a, b); };
            const xt = this.xtl || this.xt, yt = this.ytl || this.yt;
            for (let v = Math.ceil(this.xr[0] / xt) * xt; v <= this.xr[1] + 1e-9; v += xt) { v = +v.toFixed(9); if (Math.abs(v) < 1e-9 && this.zero !== true) continue; const q = this.X(v); if (q < this.x + 26 || q > this.x + this.w - 40) continue; T(fx(v), q, clamp(axY + s * 0.85, this.y + s, this.y + this.h - s * 0.6), 'center'); }
            for (let v = Math.ceil(this.yr[0] / yt) * yt; v <= this.yr[1] + 1e-9; v += yt) { v = +v.toFixed(9); if (Math.abs(v) < 1e-9 && this.zero !== true) continue; const q = this.Y(v); if (q < this.y + 40 || q > this.y + this.h - 24) continue; const left = axX - 16 > this.x + s * 1.2; T(fy(v), left ? axX - 14 : axX + 14, q, left ? 'right' : 'left'); }
            if (this.xl) { X.font = B.font(6, s * 1.15); X.textAlign = 'right'; X.fillStyle = '#d5d8ff'; X.lineWidth = 8; X.strokeStyle = '#181b40'; const ty = clamp(axY + s * 0.85, this.y + s, this.y + this.h - s * 0.6), yy = Math.max(this.y + s, Math.min(axY - s * 0.8, ty - s * 1.25)); X.strokeText(this.xl, this.x + this.w - 16, yy); X.fillText(this.xl, this.x + this.w - 16, yy); }
            if (this.yl) { X.font = B.font(6, s * 1.15); X.textAlign = 'left'; X.fillStyle = '#d5d8ff'; X.lineWidth = 8; X.strokeStyle = '#181b40'; const xx = axX + 16; X.strokeText(this.yl, xx, this.y + s * 0.95); X.fillText(this.yl, xx, this.y + s * 0.95); }
          });
        }
      });
    });
  }
  /** Plot y = f(x). o: color, w, k (draws left → right), from, to, dash, glow, a */
  fn(f, o = {}) {
    const k = o.k === undefined ? 1 : o.k; if (k <= 0) return; const a = Math.max(o.from === undefined ? this.xr[0] : o.from, this.xr[0] - (this.xr[1] - this.xr[0])), b = Math.min(o.to === undefined ? this.xr[1] : o.to, this.xr[1] + (this.xr[1] - this.xr[0])), n = 480, span = this.yr[1] - this.yr[0], runs = [[]]; let prev = null;
    for (let i = 0; i <= n * k; i++) { const v = a + (b - a) * i / n, y = f(v); if (!isFinite(y) || Math.abs(y - this.yr[0]) > span * 30) { if (runs[runs.length - 1].length) runs.push([]); prev = null; continue; } if (prev !== null && Math.abs(y - prev) > span * (o.jump || 1.2)) runs.push([]); runs[runs.length - 1].push([this.X(v), this.Y(y)]); prev = y; }
    this.clip(() => this.p.fade(o.a === undefined ? 1 : o.a, () => runs.forEach((r) => this.p.path(r, { color: o.color || 'a', w: o.w || 10, glow: o.glow !== false, dash: o.dash }))));
  }
  par(fx, fy, t0, t1, o = {}) { const k = o.k === undefined ? 1 : o.k, pts = []; for (let i = 0; i <= 300; i++) { const t = lerp(t0, t1, i / 300); pts.push([this.X(fx(t)), this.Y(fy(t))]); } this.clip(() => this.p.path(pts, { color: o.color || 'a', w: o.w || 10, glow: true, k, dash: o.dash })); }
  seg(x1, y1, x2, y2, o = {}) { const go = () => this.p.line(this.X(x1), this.Y(y1), this.X(x2), this.Y(y2), Object.assign({ w: 6 }, o)); if (o.clip === false) go(); else this.clip(go); }
  vline(v, o = {}) { this.seg(v, this.yr[0], v, this.yr[1], Object.assign({ dash: [20, 16], color: 'k' }, o)); }
  hline(v, o = {}) { this.seg(this.xr[0], v, this.xr[1], v, Object.assign({ dash: [20, 16], color: 'k' }, o)); }
  area(f, a, b, o = {}) { const X = this.p.x; this.clip(() => { X.save(); X.globalAlpha = this.p.alpha * (o.a === undefined ? 0.28 : o.a); X.fillStyle = this.p.col(o.color || 'a'); X.beginPath(); X.moveTo(this.X(a), this.Y(o.base || 0)); for (let i = 0; i <= 120; i++) { const v = lerp(a, b, i / 120); X.lineTo(this.X(v), this.Y(f(v))); } X.lineTo(this.X(b), this.Y(o.base || 0)); X.closePath(); X.fill(); X.restore(); }); }
  /** A point. o: color, k, r, open (hollow), label, lp: 'tr' 'tl' 'br' 'bl' 't' 'b' 'l' 'r', ls label size */
  pt(x, y, o = {}) {
    const k = o.k === undefined ? 1 : o.k; if (k <= 0) return; const p = this.p, a = this.X(x), b = this.Y(y), r = (o.r || 17) * k; if (a < this.x - 4 || a > this.x + this.w + 4 || b < this.y - 4 || b > this.y + this.h + 4) return; // off the graph
    if (o.open) p.circle(a, b, r, { fill: '#181b40', line: o.color || 'a', lw: 7 }); else { p.circle(a, b, r * 1.75, { fill: rgba(p.col(o.color || 'a'), 0.28) }); p.circle(a, b, r, { fill: o.color || 'a', line: '#ffffff', lw: 4 }); }
    if (o.label) { const q = o.lp || 'tr', s = o.ls || 42, dx = q.includes('r') ? r + 16 : q.includes('l') ? -r - 16 : 0, dy = q.includes('t') ? -r - s * 0.62 : q.includes('b') ? r + s * 0.66 : 0; p.text(o.label, a + dx, b + dy, { size: s, align: dx > 0 ? 'left' : dx < 0 ? 'right' : 'center', color: o.lc || o.color || 'a', ol: 6, olc: '#181b40', k: o.lk === undefined ? k : o.lk, shadow: 0 }); }
  }
  label(str, x, y, o = {}) { this.p.text(str, this.X(x) + (o.dx || 0), this.Y(y) + (o.dy || 0), Object.assign({ size: 44, ol: 6, olc: '#181b40', shadow: 0 }, o)); }
}
module.exports = { Pen, Graph };
