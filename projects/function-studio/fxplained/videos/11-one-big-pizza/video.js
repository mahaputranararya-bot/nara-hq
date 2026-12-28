/* 11 · One big pizza beats two small ones */
const cm = 12.2; // px per cm of pizza width; the pizza icon is 96 units wide at size 100
const P = (c, x, y, d, o = {}) => c.pizza(x, y, d * cm / 0.96, Object.assign({ mark: false }, o));
module.exports = {
  id: 11, family: 'par', series: 'Curiosity', title: 'One big pizza beats two small ones',
  idea: 'Area uses the radius squared, so twice as wide means four times as much.',
  description: 'Two 20 cm pizzas or one 40 cm pizza for the same price? The 40 cm pizza is twice as much food as both small ones together, because area = πr² and squares grow fast.',
  tags: ['pizza math', 'area of a circle', 'quadratic function', 'squared', 'pi r squared'],
  vo: [
    'Two [[20 centimetre|20 cm]] pizzas, or one [[40 centimetre|40 cm]] pizza? Same price. Which is more food?',
    'Many people say: 20 plus 20 is 40, so it is the same.',
    'But look. Both small pizzas fit inside the big one, with lots of space left!',
    'You need four small pizzas to make one big pizza.',
    'Why? Area is [[pi r squared|πr^2]], and the radius is squared. Double the width, and you get 2 times 2: four times the pizza.',
    'The graph is a parabola. Radius 10 gives [[314 square centimetres|314 cm^2]]. Radius 20 gives [[one thousand 257|1,257]].',
    'Three times as wide? Nine times the pizza!',
    'So when something is squared, a little wider means a lot more.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Pick one', story: 'Two small pizzas on the left, one big pizza on the right, true to scale. They bounce in turn. Same price. Ori thinks.',
      draw(c, s) {
        c.text('Same price. {a|Which one?}', 540, 262, { size: 84, w: 7 }); const w = Math.sin(s.T * 3) * 0.04, a = Math.sin(s.T * 4.2), L = 1 + 0.07 * Math.max(0, a), R = 1 + 0.07 * Math.max(0, -a); [520, 790].forEach((y, i) => c.at(200, y, { s: L }, () => { P(c, 0, 0, 20, { rot: i ? -w : w }); c.text('20 cm', 0, 0, { size: 58, w: 7, ol: 9 }); })); c.at(730, 655, { s: R }, () => { P(c, 0, 0, 40, { rot: w }); c.text('40 cm', 0, 0, { size: 96, w: 7, ol: 12 }); }); c.text('or', 385, 655, { size: 84, w: 7, color: 's' }); [0.1, 0.85, 1.6, 2.35, 3.1].forEach((t) => s.sfxAt('tick', t));
        c.card('Rp80,000', 200, 985, { size: 56, w: 7, line: 'y', px: 28, py: 12 }); c.card('Rp80,000', 730, 985, { size: 56, w: 7, line: 'y', px: 28, py: 12 }); c.ori(455, 1125, 100, { mood: 'think', look: [a > 0 ? -1.2 : 1.2, -1], arm: [a > 0 ? 60 : 5, a > 0 ? 5 : 60] });
      } },
    { vo: [1, 1], name: 'The trap', story: 'The two small pizzas stand side by side. Together they are exactly as wide as the big one. So… the same? A red cross appears.', tr: 'slide',
      draw(c, s) {
        c.text('20 + 20 = 40, so the same?', 540, 262, { size: 74, w: 7 }); const k = s.w(1, '20', 0.4, 'back', 'pop'), k2 = s.w(1, '20#2', 0.4, 'back', 'pop'), k3 = s.w(1, '40', 0.45, 'back', 'pop'); P(c, 418, 480, 20, { k }); P(c, 662, 480, 20, { k: k2 }); c.line(296, 640, 784, 640, { color: 'y', w: 10, k: k3 }); c.text('40 cm wide', 540, 690, { size: 60, w: 7, color: 'y', k: k3 }); P(c, 540, 980, 40, { k: k3 }); c.text('40 cm wide', 540, 980, { size: 68, w: 7, ol: 11, k: k3 }); c.cross(870, 800, 80, s.w(1, 'same', 0.4, 'back', 'buzz'));
      } },
    { vo: [2, 3], name: 'They fit inside', story: 'The two small pizzas slide on top of the big one and leave big gaps. Then four small pizzas = one big pizza.', tr: 'zoom',
      draw(c, s) {
        const four = s.on(3); if (!four) { c.text('Both fit {a|inside}!', 540, 262, { size: 96, w: 7, k: s.w(2, 'both', 0.4) || 0.001 }); const D = 40 * 1.55; P(c, 540, 750, D, { a: 0.45 }); const q = s.w(2, 'both', 1.1, 'io', 'whoosh'), e = (a, b) => s.lerp(a, b, q); P(c, e(90, 540 - 10 * 1.55 * cm), e(420, 750), 20 * 1.55); P(c, e(990, 540 + 10 * 1.55 * cm), e(1080, 750), 20 * 1.55); c.x.strokeStyle = '#fff'; c.x.lineWidth = 7; c.x.setLineDash([24, 16]); c.x.beginPath(); c.x.arc(540, 750, D * cm / 2, 0, 7); c.x.stroke(); c.x.setLineDash([]); const k = s.w(2, 'space', 0.4, 'back', 'pop'); c.text('empty', 540, 490, { size: 74, w: 7, ol: 9, k }); c.text('empty', 540, 1010, { size: 74, w: 7, ol: 9, k }); }
        else { c.text('{a|4} small = 1 big', 540, 262, { size: 104, w: 7, k: s.at(3, 0) }); [[155, 560], [365, 560], [155, 780], [365, 780]].forEach(([x, y], i) => P(c, x, y, 16, { k: s.at(3, 0.1 + i * 0.22, 0.35, 'back', 'pop') })); c.text('=', 510, 670, { size: 130, w: 7, k: s.at(3, 1) }); P(c, 785, 670, 32, { k: s.at(3, 1.1, 0.45, 'back', 'ding') }); c.text('2 small pizzas = only half of the big one', 540, 1040, { size: 62, w: 6, color: 'y', maxW: 760, k: s.w(3, 'big', 0.4) }); }
      } },
    { vo: [4, 4], name: 'Squared', story: 'The formula A = πr² with the little 2 glowing. Below, a square doubles its side: 1 tile becomes 4 tiles.', tr: 'wipe',
      draw(c, s) {
        const b = s.w(4, 'squared#2', 0.4, 'back', 'ding'); c.text(`Area = π r^{{${b > 0 ? 'y' : 'w'}|2}}`, 540, 380, { size: 170, w: 7, k: s.at(4, 0, 0.45, 'back', 'pop') }); const k = s.w(4, 'double', 0.4), u = 150, k0 = s.w(4, 'area', 0.4) * (1 - s.clamp(k * 3)); if (k0 > 0.02) c.fade(k0, () => { P(c, 540, 830, 40); c.line(540, 830, 773, 830, { color: '#0d0f26', w: 16 }); c.line(540, 830, 773, 830, { color: 'y', w: 9 }); c.circle(540, 830, 14, { fill: 'y' }); c.text('r', 660, 770, { size: 90, w: 7, color: 'y', ol: 10 }); }); if (k > 0) { c.at(230, 780, { s: k }, () => { c.box(0, 0, u, u, { fill: 'a', r: 14 }); }); c.text('width 1', 230, 930, { size: 54, w: 6, k }); }
        c.arrow(350, 780, 480, 780, { k: s.w(4, 'width', 0.4), w: 12, color: 's' }); const cols = ['#FF8A4C', '#FFC83D', '#FF7DB2', '#6FB7FF']; for (let i = 0; i < 4; i++) { const q = s.w(4, '2#1', 0.35, 'back', 'tick', i * 0.18); if (q > 0) c.at(630 + (i % 2) * (u + 10), 700 + Math.floor(i / 2) * (u + 10), { s: q }, () => { c.box(0, 0, u, u, { fill: cols[i], r: 14 }); c.text(String(i + 1), 0, 0, { size: 84, w: 7, color: 'd', shadow: 0 }); }); } c.text('width 2', 710, 1005, { size: 54, w: 6, k: s.w(4, '2#1') }); c.text('2 × 2 = {y|4 times} more', 540, 1160, { size: 92, w: 7, k: s.w(4, 'four', 0.45, 'back', 'pop') });
      } },
    { vo: [5, 5], name: 'The parabola', story: 'The graph of area against radius. Points at radius 10 (314) and radius 20 (1,257), with pizzas growing on the curve.', tr: 'zoom',
      draw(c, s) {
        c.text('A = πr^2 is a {a|parabola}', 540, 262, { size: 80, w: 7 }); const f = (r) => Math.PI * r * r, g = c.graph({ x: 130, w: 830, xr: [-3.8, 24], yr: [0, 1600], y: 350, h: 800, xt: 5, yt: 250, ytl: 500, fmty: (v) => v.toLocaleString('en-US'), xl: 'r (cm)', yl: 'area (cm²)', k: s.at(5, -0.1, 0.4, 'lin') }); g.fn(f, { from: 0, to: 22.3, k: s.at(5, 0.2, 1.4, 'io', 'rise') });
        const a = s.w(5, '314', 0.4, 'back', 'pop'), b = s.w(5, '1,257', 0.4, 'back', 'ding'); [[10, 314, a, 'tl'], [20, 1257, b, 'l']].forEach(([r, v, k, lp]) => { if (k > 0) { g.seg(r, 0, r, f(r), { color: 'y', dash: [12, 10], w: 5 }); g.pt(r, f(r), { color: 'y', k, label: v.toLocaleString('en-US') + ' cm^2', lp, ls: 52 }); c.pizza(g.X(r) + (r === 10 ? 90 : -160), g.Y(f(r) / 2) + (r === 10 ? 0 : 60), r * 11, { k, mark: false }); } }); c.text('{y|× 4}', 540, 1215, { size: 92, w: 7, k: b });
      } },
    { vo: [6, 6], name: 'Nine times', story: 'A tiny pizza next to a giant one, three times as wide. Text: 3 × 3 = 9 times.', tr: 'slide',
      draw(c, s) { const k = s.at(6, 0.2, 0.6, 'back', 'whoosh'); P(c, 170, 960, 15); c.text('1', 170, 960, { size: 90, w: 7, ol: 10 }); P(c, 690, 780, 45 * k + 0.01, { rot: s.T * 0.1 }); c.text('3 × wider', 540, 300, { size: 100, w: 7, k: s.at(6, 0) }); c.text('{y|9 ×} the pizza', 690, 780, { size: 86, w: 7, ol: 12, k: s.w(6, 'nine', 0.45, 'back', 'win') }); if (s.sinceW(6, 'nine') > 0) c.confetti(s.sinceW(6, 'nine'), 60, 690, 760); } },
    { vo: [7, 7], name: 'Remember this', story: 'Big text: wider × 2 = area × 4. Ori hugs the big pizza.', draw(c, s) { c.text('Width × 2', 540, 350, { size: 120, w: 7, k: s.at(7, 0) }); c.text('{a|Area × 4}', 540, 500, { size: 140, w: 7, k: s.w(7, 'little', 0.45, 'back', 'win') }); if (s.sinceW(7, 'little') > 0) c.confetti(s.sinceW(7, 'little'), 70, 540, 620); P(c, 640, 930, 40, { rot: s.T * 0.15 }); c.ori(270, 1090, 115, { mood: 'laugh', arm: [40, 20] }); } }
  ]
};
