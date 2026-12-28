/* 15 · Why giant ants can't exist */
/** n×n×n block of cubes; (x, y) = bottom corner, e = edge in px, shown = how many are visible */
function block(c, x, y, n, e, col, shown = 1e9) { let i = 0; for (let h = 0; h < n; h++) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { if (i++ >= shown) return; const u = (n - 1 - a), v = (n - 1 - b); c.cube(x + (v - u) * 0.866 * e, y - e - (u + v) * 0.5 * e - h * e, e, { color: col, mark: false }); } }
module.exports = {
  id: 15, family: 'cub', series: 'Curiosity', title: 'Why giant ants can’t exist',
  idea: 'Weight grows with x³, but leg strength only grows with x².',
  description: 'Make an ant 300 times bigger and its legs get 90,000 times stronger, but its body gets 27 million times heavier. The cubic function wins, and the ant falls down. This is called the square-cube law.',
  tags: ['square cube law', 'cubic function', 'x cubed vs x squared', 'giant ant', 'volume and area'],
  vo: [
    'An ant as big as you would break its own legs.',
    'Make an ant 2 times taller. It also gets 2 times wider and 2 times longer.',
    'So the body is 2 times 2 times 2: 8 times heavier.',
    'But the legs are only 2 times 2: 4 times stronger, because strength depends on how thick a leg is.',
    'Now make it 300 times bigger. Strength: [[90 thousand|90,000]] times. Weight: [[27 million|27,000,000]] times!',
    'On a graph, [[x cubed|x^3]] runs away from [[x squared|x^2]], and it never looks back.',
    'That is why big animals, like elephants, need very thick legs.',
    'Size times x means weight times [[x cubed|x^3]].'
  ],
  scenes: [
    { vo: [0, 0], name: 'Crack!', story: 'A tiny ant grows as tall as a student. Its legs shake, bend and give way.',
      draw(c, s) {
        const yb = 1160, X = c.x; X.fillStyle = '#17464a'; X.fillRect(0, yb, 1080, 760); const q = s.E.io(s.clamp(s.T / 1.3)), sag = s.E.bounce(s.clamp((s.T - 1.6) / 0.7)), sz = 130 + 640 * q, sh = s.T > 1.2 && s.T < 1.6 ? Math.sin(s.T * 90) * 8 : 0; c.person(930, yb, 480, { pose: sag > 0.3 ? 'shrug' : 'stand', mood: 'wow', color: 'y' }); c.ant(400 + sh, yb - sz * 0.32, sz, { sag }); s.sfxAt('rise', 0.05); s.sfxAt('buzz', 1.25); s.sfxAt('boom', 1.75); if (sag > 0) { c.text('CRACK!', 400, 470, { size: 170, w: 7, color: 'y', r: -0.1, ol: 12, k: s.E.back(s.clamp((s.T - 1.65) / 0.25)) }); c.ping(430, yb, s.clamp((s.T - 1.7) / 0.6), 'y', 420); } c.text('Ant × {a|300}', 540, 262, { size: 110, w: 7 });
      } },
    { vo: [1, 2], name: 'Eight cubes', story: 'One cube becomes a 2×2×2 block. The eight small cubes pop in one by one: 8 times the weight.', tr: 'wipe',
      draw(c, s) {
        c.text(s.on(2) ? 'Body: {a|2 × 2 × 2 = 8}' : 'Make it {y|2 ×} bigger', 540, 262, { size: 92, w: 7, k: s.on(2) ? s.at(2, 0, 0.4) : 1 }); block(c, 230, 850, 1, 130, 'b', 1); c.text('1', 230, 940, { size: 84, w: 7 }); c.arrow(400, 760, 500, 760, { color: 's', w: 12, k: s.w(1, '2', 0.4) }); const t0 = s.time(1, 'taller'), n = s.T < t0 ? 0 : s.on(2) ? 8 : [0, 1, 3, 5, 8][Math.min(4, 1 + Math.floor((s.T - t0) / 0.7))]; for (let i = 0; i < 4; i++) s.sfxAt('pop', t0 + i * 0.7); block(c, 760, 870, 2, 130, 'a', n);
        const L = [['taller', 'height × 2', 'taller'], ['wider', 'width × 2', 'wider'], ['longer', 'length × 2', 'longer']]; if (!s.on(2)) L.forEach(([w, t], i) => c.text(t, 190 + i * 325, 1080, { size: 54, w: 6, color: 'y', k: s.w(1, w, 0.35) })); c.card('{a|8 ×} heavier', 540, 1130, { size: 104, w: 7, line: 'a', k: s.w(2, '8', 0.45, 'back', 'ding'), px: 50 });
      } },
    { vo: [3, 3], name: 'Thick legs', story: 'A leg is cut open: the round cut has 4 small circles worth of area. Only 4 times stronger.', tr: 'slide',
      draw(c, s) {
        c.text('Legs: {o|2 × 2 = 4}', 540, 262, { size: 96, w: 7, k: s.at(3, 0, 0.4) }); const X = c.x, leg = (x, w, k) => { if (k <= 0) return; X.fillStyle = '#8a4a32'; X.beginPath(); X.moveTo(x - w / 2, 480); X.lineTo(x + w / 2, 480); X.lineTo(x + w / 2, 480 + 330 * k); X.lineTo(x - w / 2, 480 + 330 * k); X.closePath(); X.fill(); X.fillStyle = '#c67a55'; X.beginPath(); X.ellipse(x, 480, w / 2, w * 0.2, 0, 0, 7); X.fill(); X.strokeStyle = '#ffe0c8'; X.lineWidth = 5; X.stroke(); }; leg(270, 90, 1); leg(740, 180, s.at(3, 0.2, 0.5, 'out')); c.text('thickness', 270, 860, { size: 54, color: 's' }); c.text('2 × thicker', 740, 860, { size: 54, color: 's', k: s.at(3, 0.3) });
        c.text('from above:', 540, 940, { size: 46, color: 's', k: s.w(3, '4', 0.3) }); c.box(270, 1040, 66, 66, { fill: 'o', r: 8 }); [0, 1, 2, 3].forEach((i) => c.box(740 + (i % 2 ? 36 : -36), 1040 + (i > 1 ? 36 : -36), 66, 66, { fill: 'o', r: 8, k: s.w(3, '4', 0.3, 'back', 'tick', i * 0.12) })); c.text('{o|4 ×} stronger', 540, 1200, { size: 88, w: 7, k: s.w(3, 'stronger', 0.4, 'back', 'pop') });
      } },
    { vo: [4, 4], name: '300 times', story: 'Two bars: strength × 90,000 is a thin line, weight × 27,000,000 shoots out of the screen.', tr: 'zoom',
      draw(c, s) {
        c.text('Size {y|× 300}', 540, 270, { size: 128, w: 7, k: s.at(4, 0, 0.4) }); const a = s.w(4, 'strength', 0.4), b = s.w(4, 'weight', 1.0, 'in', 'rise'); c.text('strength: 300^2', 540, 430, { size: 72, w: 7, color: 'o', k: a }); c.x.fillStyle = '#FF8A4C'; if (a > 0) { c.x.fillRect(120, 490, 840 * 90 / 27000 * 1.0 + 2, 90); } c.text('× 90,000', 540, 535, { size: 84, w: 7, k: s.w(4, '90,000', 0.4, 'back', 'pop') }); c.text('weight: 300^3', 540, 740, { size: 72, w: 7, color: 'a', k: s.w(4, 'weight', 0.4) }); c.x.fillStyle = c.accent; if (b > 0) { c.x.beginPath(); c.x.roundRect(120, 800, 840 * b, 120, [0, 20, 20, 0]); c.x.fill(); } c.text('× 27,000,000', 540, 860, { size: 98, w: 7, color: 'd', shadow: 0, k: s.w(4, '27', 0.4, 'back', 'boom') });
        c.text('300 times more weight\non every bit of leg', 540, 1080, { size: 66, w: 6, color: 'y', k: s.w(4, 'times#3', 0.4) }); c.text('(bars drawn to scale)', 540, 1210, { size: 42, color: 's', k: s.w(4, '27', 0.4) });
      } },
    { vo: [5, 5], name: 'The race', story: 'The curves y = x² and y = x³. They meet at 1, then the cubic runs away.', tr: 'wipe',
      draw(c, s) { c.text('{a|x^3}  vs  {o|x^2}', 540, 262, { size: 120, w: 7 }); const g = c.graph({ x: 130, w: 830, xr: [0, 4.6], yr: [0, 70], y: 350, h: 800, xt: 1, yt: 10, xl: 'size', yl: '' }); g.fn((x) => x * x, { from: 0, to: 4.5, color: 'o', k: s.at(5, 0.2, 1.5, 'io') }); g.fn((x) => x ** 3, { from: 0, to: 4.05, k: s.at(5, 0.4, 1.7, 'io', 'rise') }); g.label('{a|weight}', 2.55, 48, { size: 62, w: 7, k: s.w(5, 'runs', 0.4) }); g.label('{o|strength}', 3.75, 7, { size: 58, w: 7, k: s.w(5, 'runs', 0.4) }); const k = s.w(5, 'never', 0.5, 'back', 'pop'); if (k > 0) { g.seg(4, 16, 4, 64, { color: 'y', w: 9, dash: [16, 12] }); g.pt(4, 64, { color: 'a', k, label: '64', lp: 'l', ls: 56 }); g.pt(4, 16, { color: 'o', k, label: '16', lp: 'l', ls: 56 }); } } },
    { vo: [6, 7], name: 'Remember this', story: 'An elephant with thick legs. Text: size × x, weight × x³.', tr: 'zoom', draw(c, s) { const f = s.on(7); if (!f) { c.text('Thick legs for a reason', 540, 280, { size: 84, w: 7 }); c.x.fillStyle = '#17464a'; c.x.fillRect(0, 1130, 1080, 790); c.elephant(470, 800, 700, { rot: Math.sin(s.T * 3) * 0.012, k: s.at(6, 0, 0.4, 'back', 'pop') }); c.ant(1010 - s.since(6) * 38, 1106, 74, { walk: true, mark: false }); } else { c.confetti(s.since(7, 0.1), 60, 540, 640); c.text('Size × {y|x}', 540, 420, { size: 150, w: 7, k: s.at(7, 0) }); c.text('Weight × {a|x^3}', 540, 610, { size: 150, w: 7, k: s.w(7, 'weight', 0.45, 'back', 'win') }); c.ori(380, 1010, 130, { mood: 'laugh', arm: [50, 50] }); c.ant(750, 1090, 190, { walk: true }); } } }
  ]
};
