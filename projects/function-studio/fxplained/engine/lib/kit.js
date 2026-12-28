/* f(x)plained kit — scene pieces used by many videos. */
'use strict';
const { Pen } = require('./draw'); const { C, clamp, lerp, E } = require('./base');
/** Heading at the top of the stage. */
Pen.prototype.head = function (str, k = 1, o = {}) { return this.text(str, 540, o.y || 268, Object.assign({ size: 78, w: 7, maxW: 940, k, lh: 1.08, ol: 0 }, o)); };
/** Vertical scanner line on a graph that marks where it touches: ys = list of y values. */
Pen.prototype.scan = function (g, x, ys, o = {}) { const col = o.color || (ys.length > 1 ? 'r' : 't'); g.clip(() => { this.line(g.X(x), g.y, g.X(x), g.y + g.h, { color: col, w: 9 }); this.x.fillStyle = this.col(col); this.x.globalAlpha = this.alpha * 0.14; this.x.fillRect(g.X(x) - 34, g.y, 68, g.h); this.x.globalAlpha = this.alpha; }); ys.forEach((y) => { if (y > g.yr[0] && y < g.yr[1]) g.pt(x, y, { color: col, r: 19 }); }); };
/** Final scene: one big line to remember, with Ori. */
Pen.prototype.punch = function (s, i, big, o = {}) { const k = s.at(i, 0, 0.5, 'back', 'win'); if (o.confetti !== false) this.confetti(s.since(i, 0.05), 80, 540, 640); this.text(big, 540, o.y || 560, { size: o.size || 118, w: 7, k, maxW: 920, lh: 1.1 }); if (o.small) this.text(o.small, 540, o.sy || 830, { size: o.ss || 56, w: 6, k: s.at(i, 0.5), color: 's', maxW: 860, lh: 1.2 }); this.ori(o.ox || 540, o.oy || 1090, o.or || 120, { k: s.at(i, 0.15), mood: o.mood || 'laugh', arm: o.arm || [55, 55] }); };
/** A row  input → output  with small cards. */
Pen.prototype.inout = function (a, b, x, y, k, o = {}) { const w = o.gap || 170; this.card(a, x - w, y, { size: o.size || 60, k: clamp(k * 2), line: o.la || 's', px: 34, py: 18 }); this.arrow(x - w + 78 + (o.ax || 0), y, x + w - 82 - (o.bx || 0), y, { k: clamp(k * 2 - 0.5), color: 'a', w: 8 }); this.card(b, x + w, y, { size: o.size || 60, k: clamp(k * 2 - 1), line: o.lb || 'a', px: 34, py: 18 }); };
