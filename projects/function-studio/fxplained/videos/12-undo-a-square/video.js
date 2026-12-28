/* 12 · Why x² can't be undone */
const sq = (x) => x * x;
function suspect(c, x, y, label, col, k, talk) { if (k <= 0) return; c.at(x, y, { s: k }, () => { c.box(0, 0, 290, 330, { fill: col, r: 60 }); c.circle(-55, -60, 34, { fill: '#fff' }); c.circle(55, -60, 34, { fill: '#fff' }); const l = Math.sin(c.T * 3) * 9; c.circle(-55 + l, -56, 15, { fill: '#0d0f26' }); c.circle(55 + l, -56, 15, { fill: '#0d0f26' }); c.x.strokeStyle = '#0d0f26'; c.x.lineWidth = 9; c.x.lineCap = 'round'; c.x.beginPath(); c.x.arc(0, -10, 24, talk ? 0 : 0.3, talk ? Math.PI : Math.PI - 0.3); talk ? (c.x.closePath(), c.x.fillStyle = '#0d0f26', c.x.fill()) : c.x.stroke(); c.box(0, 100, 230, 110, { fill: '#fff', r: 18, shadow: 0 }); c.text(label, 0, 100, { size: 92, w: 7, color: 'd', shadow: 0 }); }); }
module.exports = {
  id: 12, family: 'base', series: 'Break the Model', title: 'Why x² has no undo button',
  idea: 'If two inputs give the same output, you cannot go back.',
  description: 'Someone squares a number and gets 9. Was it 3 or −3? You cannot know, so y = x² has no inverse, unless you cut its domain in half. That is why √9 is 3 and not −3.',
  tags: ['inverse function', 'horizontal line test', 'square root', 'restrict the domain', 'why is the square root positive'],
  vo: [
    'I squared a number and got 9. You can never be sure what my number was.',
    'Was it 3? [[3 squared|3^2]] is 9.',
    'Or was it [[minus 3|−3]]? [[minus 3 squared|(−3)^2]] is also 9!',
    'Two inputs, same output. So there is no way back.',
    'On the graph, slide a flat line up. It hits the curve twice, so there is no undo button.',
    'The fix? Cut the graph in half. Keep only x from 0 and up.',
    'Now every output has one input. The undo button works, and we call it the square root.',
    'That is why the square root of 9 is 3, and not [[minus 3|−3]].'
  ],
  scenes: [
    { vo: [0, 0], name: 'Guess it', story: 'A machine labelled x² spits out a 9. The input card flips through numbers but stays a question mark. Ori winks.',
      draw(c, s) {
        c.text('What was my number?', 540, 262, { size: 92, w: 7 }); c.machine(540, 610, 470, { label: 'x^2', on: s.T < 1.4 ? 1 : 0, ls: 34 }); const f = Math.floor(s.T * 9) % 6, spin = s.T < 2.2; c.card(spin ? ['4', '−3', '7', '3', '−9', '0'][f] : '?', 150, 600, { size: 110, w: 7, line: 'y', width: 170, height: 180, color: 'y' });
        c.card('9', 930, 600, { size: 120, w: 7, line: 'g', color: 'g', width: 170, height: 180, k: s.at(0, -0.05, 0.3) }); c.text('?', 540, 900, { size: 0.1, k: 0 }); c.ori(540, 1040, 145, { mood: 'smug', arm: [55, 20], look: [0, -0.5] }); for (let i = 0; i < 10; i++) s.sfxAt('tick', 0.1 + i * 0.2, 0.7); s.sfxAt('ding', 0.15);
      } },
    { vo: [1, 2], name: 'Two suspects', story: 'A police line-up with two suspects: 3 and −3. Both step forward and say “I made the 9!”', tr: 'wipe',
      draw(c, s) {
        c.text('Who made the {g|9}?', 540, 262, { size: 104, w: 7 }); for (let i = 0; i < 5; i++) { c.line(60, 420 + i * 110, 1020, 420 + i * 110, { w: 4, color: 'rgba(200,210,255,0.22)' }); } const a = s.at(1, 0, 0.45, 'back', 'pop'), b = s.at(2, 0, 0.45, 'back', 'pop'); suspect(c, 290, 650, '3', '#6FB7FF', a, s.on(1, 1) && Math.floor(s.T * 7) % 2); suspect(c, 790, 650, '−3', '#FF8A4C', b, s.on(2, 2) && Math.floor(s.T * 7) % 2);
        c.card('3 × 3 = {g|9}', 290, 950, { size: 70, w: 7, line: 'b', k: s.w(1, '3^2', 0.4, 'back', 'ding'), px: 30 }); c.card('(−3) × (−3) = {g|9}', 760, 950, { size: 56, w: 7, line: 'o', k: s.w(2, '(−3)', 0.4, 'back', 'ding'), px: 24, py: 36 }); c.text('It was both of them!', 540, 1140, { size: 80, w: 7, color: 'y', k: s.w(2, 'also', 0.4, 'back', 'buzz') });
      } },
    { vo: [3, 4], name: 'Hit twice', story: 'The parabola y = x². A flat scanner line rises and hits the curve at −3 and 3. Arrows from 9 point to both inputs.', tr: 'zoom',
      draw(c, s) {
        c.text(s.on(4) ? 'Horizontal line test' : '{r|No} way back', 540, 262, { size: 88, w: 7, k: s.on(4) ? s.at(4, 0, 0.35) : 1 }); const g = c.graph({ xr: [-4.6, 4.6], yr: [-1, 12], y: 350, h: 760, yt: 1, ytl: 3, k: s.at(3, -0.1, 0.4, 'lin') }); g.fn(sq, { k: s.at(3, 0, 0.8, 'io') }); const q = s.w(4, 'slide', 1.2, 'io'), y = s.on(4) ? s.lerp(0.6, 9, q) : 9, r = Math.sqrt(y);
        if (!s.on(4)) { const k = s.w(3, 'same', 0.6, 'out', 'pop'); [-1, 1].forEach((d) => { g.pt(d * 3, 9, { k, color: 'y' }); g.seg(d * 3, 9, d * 3, 0, { color: 'y', dash: [14, 12], w: 6, k }); }); g.label('{y|3?}', 3, 0.9, { dx: 58, size: 62, w: 7, k }); g.label('{y|−3?}', -3, 0.9, { dx: -66, size: 62, w: 7, k }); } else { g.seg(-4.6, y, 4.6, y, { color: 'r', w: 10 }); [-1, 1].forEach((d) => g.pt(d * r, y, { color: 'r', r: 21 })); c.text('{r|2 hits} = no undo', 540, 1200, { size: 80, w: 7, k: s.w(4, 'twice', 0.4, 'back', 'buzz') }); }
      } },
    { vo: [5, 6], name: 'Cut it in half', story: 'The left half of the parabola breaks off and falls. The right half is mirrored over the line y = x and becomes √x.', tr: 'wipe',
      draw(c, s) {
        const cut = s.w(5, 'cut', 1.1, 'in', 'whoosh'), m = s.w(6, 'undo', 1.0, 'io', 'rise'); c.text(m > 0 ? 'Undo = {g|√x}' : 'Keep only {a|x ≥ 0}', 540, 262, { size: 92, w: 7 }); const g = c.graph({ xr: [-4, 10], yr: [-4, 10], y: 350, h: 800, w: 800, xt: 1, xtl: 3, yt: 1, ytl: 3 }); if (cut < 1) c.at(g.X(0), g.Y(0), { r: -cut * 0.9, a: 1 - cut * 0.9 }, () => c.at(-g.X(0) - cut * 120, -g.Y(0) + cut * 500, () => g.fn(sq, { to: 0, color: 'r' }))); g.fn(sq, { from: 0 });
        if (s.on(5) && cut <= 0) c.line(g.X(0), g.Y(-4), g.X(0), g.Y(10), { color: 'y', dash: [18, 14], w: 7 }); g.fn((x) => x, { from: -4, color: 's', dash: [16, 14], w: 5, a: s.clamp(m * 3), glow: false }); if (m > 0) g.par((t) => s.lerp(t, t * t, m), (t) => s.lerp(t * t, t, m), 0, 3.3, { color: 'g', w: 12 });
        g.pt(3, 9, { color: 'a', k: s.w(6, 'one', 0.4), label: '(3, 9)', lp: 'l' }); g.pt(9, 3, { color: 'g', k: s.w(6, 'square', 0.4, 'back', 'ding'), label: '(9, 3)', lp: 'b' }); c.text('x^2 ⇄ √x', 540, 1215, { size: 84, w: 7, k: s.w(6, 'square', 0.4) });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big: √9 = 3. The −3 is crossed out. Ori cheers.', draw(c, s) { c.punch(s, 7, '@r{9} = {g|3}', { size: 220, y: 480, small: 'One output. That is the deal.', sy: 800, ss: 60 }); c.at(540, 690, { s: 1.15 }, () => { c.text('−3', 0, 0, { size: 90, w: 7, color: '#8b90c4', k: s.w(7, 'not', 0.4) }); c.line(-60, 40, 60, -40, { color: 'r', w: 14, k: s.w(7, 'not', 0.4, 'out', 'buzz', 0.3) }); }); } }
  ]
};
