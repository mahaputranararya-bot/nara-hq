/* 05 · The ball that goes underground */
const h = (t) => -5 * t * t + 20 * t;
function earth(c, g, W) { // brown ground below y = 0 on the graph
  const X = c.x, y0 = g.Y(0); g.clip(() => { const q = X.createLinearGradient(0, y0, 0, g.y + g.h); q.addColorStop(0, 'rgba(150,96,52,0.5)'); q.addColorStop(1, 'rgba(90,50,34,0.6)'); X.fillStyle = q; X.fillRect(g.x, y0, g.w, g.h); X.fillStyle = '#6BE38A'; X.fillRect(g.x, y0 - 7, g.w, 14); }); void W;
}
module.exports = {
  id: 5, family: 'par', series: 'Break the Model', title: 'The ball that goes 25 metres underground',
  idea: 'A function needs a domain: the inputs that make sense.',
  description: 'The equation h = −5t² + 20t describes a ball in the air perfectly, until the ball lands. After that it says the ball is underground! The fix is called the domain. (We use g ≈ 10 m/s² to keep the numbers simple.)',
  tags: ['domain of a function', 'quadratic function', 'projectile motion', 'parabola', 'math modelling'],
  vo: [
    'This equation says the ball ends up [[25 metres|25 m]] underground.',
    'We kick a ball straight up. Its height is [[h equals minus 5 t squared plus 20 t|h = −5t^2 + 20t]].',
    'After 2 seconds it is 20 metres high. After 4 seconds, it lands.',
    'But ask the equation about 5 seconds, and it says [[minus 25|−25]] metres!',
    'The ball did not dig a hole. The equation just does not know where the ground is.',
    'So we must tell it: time only goes from 0 to 4.',
    'That is called the domain: the inputs that make sense.',
    'The equation follows its rule forever. You decide where it stops.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Underground', story: 'A cut through the ground. The ball falls past the grass, deeper and deeper, to −25 m. The Glitch laughs.',
      draw(c, s) {
        const X = c.x, y0 = 560, q = s.E.in(s.clamp((s.T % 2.6) / 1.5)), y = 380 + (1130 - 380) * q; X.fillStyle = '#2a62b8'; X.fillRect(0, 0, 1080, y0); const g = X.createLinearGradient(0, y0, 0, 1500); g.addColorStop(0, '#8a5a34'); g.addColorStop(1, '#3a2018'); X.fillStyle = g; X.fillRect(0, y0, 1080, 1920 - y0); X.fillStyle = '#6BE38A'; X.fillRect(0, y0 - 14, 1080, 28);
        for (let i = 0; i < 26; i++) c.circle(s.hash(i, 1) * 1080, y0 + 60 + s.hash(i, 2) * 1240, 8 + s.hash(i, 3) * 18, { fill: 'rgba(255,220,180,0.14)' }); [[0, '0 m'], [10, '−10 m'], [20, '−20 m'], [25, '−25 m']].forEach(([d, t]) => { const yy = y0 + d * 22.8; c.line(60, yy, 130, yy, { w: 6 }); if (d) c.text(t, 150, yy, { size: 56, w: 7, align: 'left', color: d === 25 ? 'y' : 'w' }); });
        for (let i = 1; i < 7; i++) if (q > i * 0.04) c.at(600, y - i * 40, { a: 0.3 - i * 0.04 }, () => c.ball(0, 0, 130, { mark: false })); c.ball(600, y, 150, { rot: s.T * 5, mark: false }); s.sfxAt('rise', 0.05); s.sfxAt('boom', 1.5); s.sfxAt('rise', 2.6);
        c.glitch(880, 800, 105, {}); c.text('{y|h(5) = −25}', 330, 300, { size: 88, w: 7, ol: 8, k: s.at(0, -0.4, 0.3) }); if (q > 0.98) c.ping(600, y, s.clamp(((s.T % 2.6) - 1.5) / 0.5), 'y', 170);
      } },
    { vo: [1, 3], name: 'The flight', story: 'A graph of height against time with real ground drawn in. The ball rides the curve: up to 20 m, lands at 4 s, then sinks to −25 m while the screen glitches.', tr: 'wipe',
      draw(c, s) {
        c.text('h = −5t^2 + 20t', 540, 262, { size: 92, w: 7, k: s.w(1, 'h', 0.45, 'back', 'pop') || (s.on(2) ? 1 : 0) });
        const g = c.graph({ xr: [-0.4, 5.8], yr: [-30, 25], y: 350, h: 800, xt: 1, yt: 10, xl: 'time (s)', yl: 'height (m)', k: s.at(1, -0.1, 0.4, 'lin') }); earth(c, g);
        const P = [[s.start(1) + 0.9, 0], [s.end(1), 0.9], [s.time(2, '2') + 0.25, 2], [s.time(2, 'after#2'), 2.4], [s.time(2, 'lands') + 0.15, 4], [s.time(3, '5'), 4], [s.time(3, 'minus') + 0.2, 5]]; let t = 0; for (let i = 0; i < P.length - 1; i++) if (s.T >= P[i][0]) t = s.lerp(P[i][1], P[i + 1][1], s.clamp((s.T - P[i][0]) / (P[i + 1][0] - P[i][0])));
        const sh = s.sinceW(3, '−25'), jit = sh > 0 && sh < 0.6 ? Math.sin(s.T * 90) * 12 : 0; c.at(jit, 0, () => {
          if (t > 0) g.fn(h, { from: 0, to: t, color: 'a' }); g.pt(2, 20, { k: s.w(2, '20', 0.4, 'back', 'ding'), color: 'y', label: '20 m', lp: 'tr' }); g.pt(4, 0, { k: s.w(2, 'lands', 0.4, 'back', 'boom', 0.15), color: 'g', label: 'lands', lp: 'bl' }); g.pt(5, -25, { k: s.w(3, '−25', 0.4, 'back', 'glitch', 0.15), color: 'r', label: '−25 m', lp: 'l', ls: 62 });
          if (s.T > s.start(1) + 0.5 && t < 4.98) c.ball(g.X(t), g.Y(h(t)) - 26, 74, { rot: t * 3, mark: false });
        }); if (sh > 0) c.glitch(300, 960, 82, { k: s.clamp(sh * 4) }); c.text('Broken?', 540, 1218, { size: 74, w: 7, color: 'r', k: s.w(3, 'metres', 0.4) });
      } },
    { vo: [4, 4], name: 'It cannot see', story: 'Ori points at the lonely equation: it has no picture of the ground.', tr: 'zoom',
      draw(c, s) {
        c.card('h = −5t^2 + 20t', 540, 420, { size: 92, w: 7, line: 'a', k: 1, px: 60, py: 44 }); [-1, 1].forEach((q) => { const y = 566; c.line(540 + q * 60, 508, 540 + q * 60, y + 30, { w: 10, color: '#8a93d8' }); c.line(540 + q * 60, y + 30, 540 + q * 84, y + 30, { w: 10, color: '#8a93d8' }); }); c.circle(480, 330, 0, {});
        c.text('{r|?}', 880, 268, { size: 130, w: 7, k: s.w(4, 'know', 0.4, 'back', 'pop') }); c.text('?', 200, 278, { size: 100, w: 7, color: 'y', k: s.w(4, 'where', 0.4) });
        c.text('I see numbers.\nI don’t see {r|ground}.', 540, 750, { size: 88, w: 7, k: s.w(4, 'equation', 0.45) }); c.ori(540, 1070, 125, { mood: 'think', arm: [10, 60], k: s.at(4, 0) });
      } },
    { vo: [5, 6], name: 'The domain', story: 'The graph again. Only the part from 0 to 4 stays bright; everything else is locked away. Label: domain 0 ≤ t ≤ 4.', tr: 'wipe',
      draw(c, s) {
        c.text(s.on(6) ? 'The {a|domain}' : 'Tell it where to stop', 540, 262, { size: 88, w: 7, k: s.on(6) ? s.w(6, 'domain', 0.4, 'back', 'ding') : 1 });
        const g = c.graph({ xr: [-0.6, 5.8], yr: [-30, 25], y: 350, h: 690, xt: 1, yt: 10, xl: 't', yl: 'h' }), k = s.w(5, '0', 1.0, 'io', 'pop'), X = c.x; g.fn(h, { from: -0.6, to: 5.8, color: '#6a4a6a', glow: false, dash: [18, 16], w: 7, a: 1 - 0.4 * k });
        g.clip(() => { X.fillStyle = 'rgba(107,227,138,0.16)'; X.fillRect(g.X(0), g.y, (g.X(4) - g.X(0)) * k, g.h); if (k > 0.95) { X.fillStyle = 'rgba(255,92,114,0.14)'; X.fillRect(g.X(4), g.y, 900, g.h); X.fillRect(g.x, g.y, g.X(0) - g.x, g.h); } }); if (k > 0) { g.fn(h, { from: 0, to: 4 * k, color: 'g', w: 13 }); g.seg(0, 0, 4 * k, 0, { color: 'g', w: 14 }); g.pt(0, 0, { color: 'g' }); g.pt(4, 0, { color: 'g', k: s.clamp(k * 4 - 3) }); }
        g.label('{r|locked}', 4.95, 12, { size: 50, k: s.w(5, '4', 0.4, 'back', 'pop') }); c.lock(g.X(4.95), g.Y(-14), 96, { k: s.w(5, '4', 0.4), mark: false });
        c.card('{g|0 ≤ t ≤ 4}', 540, 1160, { size: 96, w: 7, line: 'g', k: s.w(5, '4', 0.45), px: 50, py: 20 });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big text: you decide where it stops. Ori holds a stop sign.', draw(c, s) { c.punch(s, 7, 'You decide\nwhere it {a|stops}', { size: 130, y: 500, small: 'Domain: the inputs\nthat make sense', ss: 54, sy: 790 }); } }
  ]
};
