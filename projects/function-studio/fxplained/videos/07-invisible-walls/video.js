/* 07 · The graph with invisible walls */
const f = (x) => 1 / x;
function wall(c, g, vert, k, t) { const X = c.x; if (k <= 0) return; g.clip(() => { const a = 0.55 + 0.25 * Math.sin(t * 5); if (vert) { const q = g.X(0), h = g.h * k; const G = X.createLinearGradient(q - 60, 0, q + 60, 0); G.addColorStop(0, 'rgba(255,125,178,0)'); G.addColorStop(0.5, `rgba(255,125,178,${a})`); G.addColorStop(1, 'rgba(255,125,178,0)'); X.fillStyle = G; X.fillRect(q - 60, g.y + g.h - h, 120, h); c.line(q, g.y + g.h, q, g.y + g.h - h, { color: 'k', w: 10, dash: [26, 18], off: t * 30 }); } else { const q = g.Y(0), w = g.w * k; const G = X.createLinearGradient(0, q - 60, 0, q + 60); G.addColorStop(0, 'rgba(90,215,242,0)'); G.addColorStop(0.5, `rgba(90,215,242,${a})`); G.addColorStop(1, 'rgba(90,215,242,0)'); X.fillStyle = G; X.fillRect(g.x, q - 60, w, 120); c.line(g.x, q, g.x + w, q, { color: '#5AD7F2', w: 10, dash: [26, 18], off: t * 30 }); } }); }
module.exports = {
  id: 7, family: 'rat', series: 'Curriculum', title: 'The graph with 2 invisible walls',
  idea: 'Asymptotes are lines that y = 1/x gets close to forever but never touches.',
  description: 'y = 1/x can never reach x = 0, because you cannot divide by zero, and it can never reach y = 0. Those two invisible walls are called asymptotes.',
  tags: ['asymptote', 'rational function', 'y = 1/x', 'divide by zero', 'hyperbola'],
  vo: [
    'This graph has two invisible walls.',
    'Meet [[y equals 1 over x|y = 1/x]]. Put in 2, get [[one half|0.5]]. Put in 10, get [[0.1|0.1]].',
    'Bigger x, smaller answer. The curve gets closer to zero, but it never touches zero.',
    'Now go the other way. [[x equals 0.5|x = 0.5]] gives 2. [[x equals 0.1|x = 0.1]] gives 10. [[x equals 0.01|x = 0.01]] gives 100!',
    'And [[x equals 0|x = 0]]? You cannot divide by zero. That is a wall.',
    'These walls are called asymptotes. One stands at [[x equals 0|x = 0]], and one lies at [[y equals 0|y = 0]].',
    'The curve runs next to them forever, but it never crosses.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Bonk', story: 'Ori rides the curve at full speed and hits a glowing wall at x = 0. Bonk!',
      draw(c, s) {
        const g = c.graph({ x: 90, y: 330, w: 900, h: 860, xr: [-4, 4], yr: [-4, 4], labels: false, xl: '', yl: '', k: 1 }); const T = s.T, q = (T % 1.35) / 1.35, n = Math.floor(T / 1.35), vert = n % 2 === 0, hit = q > 0.5, r = hit ? Math.sin((q - 0.5) * Math.PI) * 0.16 : 0;
        g.fn(f, { from: 0.02, a: 0.5 }); g.fn(f, { to: -0.02, a: 0.5 }); wall(c, g, true, 1, T); wall(c, g, false, 1, T); const x = vert ? 3 * (1 - s.E.in(s.clamp(q * 2))) + 0.27 + r : 0.27 + 3.3 * s.E.in(s.clamp(q * 2)) - r, y = f(x); const ox = vert ? g.X(x) + 64 : g.X(x), oy = vert ? g.Y(s.clamp(y, 0, 3.4)) : g.Y(y) - 66;
        c.ori(ox, oy, 66, { mood: hit ? 'dizzy' : 'happy', bob: 0, tilt: hit ? Math.sin(T * 40) * 0.1 : 0 }); for (let i = 0; i < 4; i++) s.sfxAt('boom', 0.68 + i * 1.35, 0.8); if (hit) { c.ping(vert ? g.X(0) : ox, vert ? oy : g.Y(0), s.clamp((q - 0.5) * 3), vert ? 'k' : '#5AD7F2', 200); c.text('BONK!', vert ? 330 : 700, vert ? 560 : 860, { size: 100, w: 7, color: 'y', r: -0.12, k: s.E.back(s.clamp((q - 0.5) * 8)), ol: 8 }); }
        c.text('2 {k|invisible} walls', 540, 250, { size: 96, w: 7 });
      } },
    { vo: [1, 2], name: 'Big x', story: 'The curve y = 1/x. A point slides right: x = 2 gives 0.5, x = 10 gives 0.1. The curve hugs the floor but stays above it.', tr: 'zoom',
      draw(c, s) {
        c.text('y = @f{1}{x}', 540, 290, { size: 110, w: 7 }); const far = s.w(2, 'closer', 1.6, 'io'), xm = 12 + 88 * far, g = c.graph({ xr: [-0.9 - 5 * far, xm], yr: [-0.12, 1.25], y: 400, h: 640, xt: far > 0.3 ? 20 : 2, yt: 0.5, k: s.at(1, -0.1, 0.4, 'lin') }); g.fn(f, { from: 0.4, k: s.at(1, 0.5, 1, 'io') });
        const P = [[s.time(1, '2'), 1], [s.time(1, 'get'), 2], [s.time(1, 'put#2') + 0.2, 2], [s.time(1, 'get#2') + 0.2, 10], [s.time(2, 'closer'), 10], [s.time(2, 'closer') + 1.6, 90]]; let x = 1; for (let i = 0; i < P.length - 1; i++) if (s.T >= P[i][0]) x = s.lerp(P[i][1], P[i + 1][1], s.E.io(s.clamp((s.T - P[i][0]) / (P[i + 1][0] - P[i][0]))));
        if (s.T > s.time(1, '2') - 0.2) { g.seg(x, 0, x, f(x), { color: 'y', w: 6, dash: [12, 10] }); g.pt(x, f(x), { color: 'y' }); } c.card(`x = {y|${x < 10.05 ? +x.toFixed(x % 1 < 0.05 || x % 1 > 0.95 ? 0 : 1) : Math.round(x)}}`, 320, 1130, { size: 72, w: 7, line: 's', k: s.w(1, '2', 0.3), width: 330 }); c.card(`y = {a|${x > 11 ? f(x).toFixed(3) : +f(x).toFixed(2)}}`, 755, 1130, { size: 72, w: 7, line: 'a', k: s.w(1, 'get', 0.3, 'back', 'pop'), width: 360 }); c.arrow(500, 1130, 562, 1130, { color: 's', k: s.w(1, 'get', 0.3) });
        c.text('small, but never 0', 540, 1240, { size: 56, color: 's', k: s.w(2, 'never', 0.4, 'back', 'pop') });
      } },
    { vo: [3, 4], name: 'Small x', story: 'The camera zooms out upward as x shrinks: 0.5, 0.1, 0.01. The answer explodes: 2, 10, 100. At x = 0 a wall lights up.', tr: 'wipe',
      draw(c, s) {
        const V = [[0.5, 2, s.time(3, 'x = 0.5')], [0.1, 10, s.time(3, 'x = 0.1')], [0.01, 100, s.time(3, 'x = 0.01')]]; let z = 0; V.forEach((v, i) => { if (i) z += s.E.io(s.clamp((s.T - v[2]) / 0.8)); }); const top = z < 1 ? s.lerp(3, 13, z) : s.lerp(13, 125, z - 1), dead = s.on(4);
        c.text(dead ? '1 ÷ 0 = {r|not allowed}' : 'Smaller x, {a|huge} y', 540, 270, { size: 88, w: 7, k: dead ? s.at(4, 0.4, 0.4, 'back', 'buzz') : 1 });
        const g = c.graph({ xr: [-0.35, 1.15], yr: [-top * 0.07, top], x: 100, y: 380, w: 470, h: 850, xt: 0.5, yt: top > 40 ? 25 : top > 8 ? 5 : 1, k: 1 }); if (dead) wall(c, g, true, s.at(4, 0.2, 0.6, 'out'), s.T); g.fn(f, { from: 0.008 }); V.forEach((v, i) => g.pt(v[0], v[1], { k: s.E.back(s.clamp((s.T - v[2] - 0.6) / 0.35)), color: 'y' }));
        V.forEach((v, i) => { const y = 500 + i * 190, k = s.E.back(s.clamp((s.T - v[2]) / 0.35)); s.sfxAt('pop', v[2]); c.card(`x = ${v[0]}`, 780, y - 38, { size: 54, w: 6, k, line: 's', width: 330, py: 12 }); c.text(`y = {a|${v[1]}}`, 780, y + 56, { size: 78, w: 7, k: s.E.back(s.clamp((s.T - v[2] - 0.6) / 0.35)) }); });
        c.card('x = 0  →  {r|wall}', 780, 1090, { size: 56, w: 7, k: s.w(4, 'wall', 0.4, 'back', 'boom'), line: 'k', px: 26, py: 22 });
      } },
    { vo: [5, 5], name: 'Asymptotes', story: 'The whole graph with both branches. The two walls light up: x = 0 in pink, y = 0 in blue.', tr: 'zoom',
      draw(c, s) {
        c.head('Asymptotes', s.w(5, 'asymptotes', 0.45, 'back', 'pop'), { size: 110, color: 'a' }); const g = c.graph({ xr: [-5, 5], yr: [-5, 5], y: 380, h: 780, k: 1 }); const a = s.w(5, 'x', 0.6, 'out', 'ding'), b = s.w(5, 'y', 0.6, 'out', 'ding'); wall(c, g, true, a, s.T); wall(c, g, false, b, s.T); g.fn(f, { from: 0.02 }); g.fn(f, { to: -0.02 });
        g.label('{k|x = 0}', 0, -3.7, { size: 64, dx: 120, k: a, w: 7 }); g.label('{#5AD7F2|y = 0}', -3.4, 0, { size: 64, dy: -62, k: b, w: 7 });
      } },
    { vo: [6, 6], name: 'Remember this', story: 'Two big lines of text with Ori sliding next to a glowing wall, always a little gap away.', draw(c, s) {
        c.text('Closer forever', 540, 330, { size: 112, w: 7, k: s.at(6, 0) }); c.text('{a|Never crosses}', 540, 470, { size: 118, w: 7, k: s.w(6, 'never', 0.5, 'back', 'win') }); const g = c.graph({ x: 110, y: 580, w: 860, h: 640, xr: [-0.6, 6], yr: [-0.5, 4.4], labels: false, xl: '', yl: '', grid: false, panel: false, k: 0 }); wall(c, g, true, 1, s.T); wall(c, g, false, 1, s.T); g.fn(f, { from: 0.1, w: 14 }); const x = 0.4 * Math.pow(11, s.clamp(s.since(6) / 3.2)); c.ori(g.X(x) + 44, g.Y(f(x)) - 64, 72, { mood: 'laugh', bob: 0, arm: [40, 40] }); if (s.sinceW(6, 'never') > 0) c.confetti(s.sinceW(6, 'never'), 60, 540, 560);
      } }
  ]
};
