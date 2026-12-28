/* 03 · I can find your number in 10 questions */
const SECRET = 637, steps = []; { let lo = 1, hi = 1000; while (lo < hi) { const m = Math.floor((lo + hi) / 2), yes = SECRET > m; if (yes) lo = m + 1; else hi = m; steps.push({ m, yes, lo, hi }); } }
function dots(c, lo, hi, k, reveal) { // 1,000 dots, 40 in a row; dots outside lo…hi go dark
  const X = c.x, x0 = 540 - 39 * 11.5, y0 = 560; for (let n = 1; n <= 1000; n++) { const x = x0 + ((n - 1) % 40) * 23, y = y0 + Math.floor((n - 1) / 40) * 23, on = n >= lo && n <= hi; X.fillStyle = on ? (hi - lo < 40 ? '#FFD24A' : '#5FE3A1') : 'rgba(120,130,200,0.16)'; X.beginPath(); X.arc(x, y, on ? (hi - lo < 40 ? 10 : 8.2) : 6, 0, 7); X.fill(); if (n === SECRET && reveal) { X.strokeStyle = '#fff'; X.lineWidth = 5; X.beginPath(); X.arc(x, y, 20 + 5 * Math.sin(c.T * 8), 0, 7); X.stroke(); } }
}
module.exports = {
  id: 3, family: 'log', series: 'Curiosity', title: 'I can find your number in 10 questions',
  idea: 'A logarithm counts how many times you can cut something in half.',
  description: 'Think of a number from 1 to 1,000. Ten yes-or-no questions always find it, because every question cuts the list in half. That count has a name: a logarithm.',
  tags: ['logarithm', 'binary search', 'log base 2', 'math trick', 'powers of 2'],
  vo: [
    'Pick any number from 1 to [[one thousand|1,000]]. I need only 10 questions to find it.',
    'The trick? Every question cuts the list in half.',
    'Bigger than 500? Yes. Now only 500 are left.',
    'Bigger than 750? No. 250 left. Then 125, 63, 32, 16, 8, 4, 2, and 1.',
    'That took 10 cuts, because [[2 to the power 10|2^{10}]] is [[one thousand twenty four|1,024]].',
    'A logarithm asks that question: 2 to which power gives [[one thousand twenty four|1,024]]? The answer is 10.',
    { v: 'One million numbers? Just 20 questions.', pad: 1.3 },
    'So a logarithm counts how many times you can cut in half.'
  ],
  scenes: [
    { vo: [0, 0], name: 'Pick a number', story: 'Ori holds a mystery card. Numbers fly around it. Text: 1 to 1,000, and only 10 questions.',
      draw(c, s) {
        c.text('Pick a number\n{a|1 to 1,000}', 540, 330, { size: 112, w: 7, lh: 1.05 });
        for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + s.T * 0.7, n = [7, 42, 512, 99, 1000, 256, 730, 13, 365, 88, 604, 21, 450, 917][i], rx = 400, ry = 250; c.at(540 + Math.cos(a) * rx, 800 + Math.sin(a) * ry * 0.75, { a: 0.35 + 0.3 * Math.sin(a), s: 0.8 + 0.25 * Math.sin(a) }, () => { const lg = c.log; c.log = null; c.text(String(n), 0, 0, { size: 54, w: 6, color: 'a' }); c.log = lg; }); }
        c.ori(540, 800, 135, { mood: 'smug', look: [0, -0.3], arm: [40, 40] });
        const k = s.w(0, 'only', 0.45, 'back', 'pop'); c.card('only {y|10} questions', 540, 1150, { size: 82, w: 7, line: 'y', k });
      } },
    { vo: [1, 3], name: 'Cut in half', story: '1,000 dots on screen. Each yes-or-no question switches off half of them until one glowing dot is left: 637.', tr: 'wipe',
      draw(c, s) {
        const T = s.T, ans = [s.time(2, 'yes'), s.time(3, 'no') ], fast0 = s.time(3, '125'), ts = steps.map((q, i) => i < 2 ? ans[i] : [s.time(3, '125'), s.time(3, '63'), s.time(3, '32'), s.time(3, '16'), s.time(3, '8'), s.time(3, '4'), s.time(3, '2#2'), s.time(3, '1#2')][i - 2]); void fast0;
        let n = 0; while (n < steps.length && T >= ts[n] + 0.1) n++; const lo = n ? steps[n - 1].lo : 1, hi = n ? steps[n - 1].hi : 1000, left = [1000, 500, 250, 125, 63, 32, 16, 8, 4, 2, 1][n]; ts.forEach((t, i) => s.sfxAt(i === 9 ? 'win' : 'pop', t + 0.1));
        const demo = s.on(1, 1) && !s.on(2); if (demo) c.text('Every question cuts\nthe list {a|in half}', 540, 330, { size: 84, w: 7, k: s.at(1, 0) });
        else { const i = T < s.start(3) - 0.05 ? 0 : T < ts[2] - 0.35 ? 1 : Math.min(9, T >= ts[Math.min(9, n)] - 0.3 ? n : n - 1), q = steps[i], shown = T >= ts[i]; c.text(`Bigger than {y|${q.m}}?`, 540, 285, { size: 92, w: 7 }); if (shown) c.card(q.yes ? 'YES' : 'NO', 540, 425, { size: 72, w: 7, fill: q.yes ? '#1f6b43' : '#7a2238', line: q.yes ? 'g' : 'r', k: s.E.back(s.clamp((T - ts[i]) / 0.25)), px: 46, py: 12 }); }
        dots(c, lo, hi, 1, n === 10);
        if (demo) { const k = s.w(1, 'half', 0.5, 'out'); if (k > 0) { const y = 560 + 12.5 * 23 - 12; c.line(540 - 480 * k, y, 540 + 480 * k, y, { color: 'y', w: 8, dash: [24, 18] }); } }
        const pop = n ? Math.max(0, 1 - (T - ts[n - 1] - 0.1) * 4) : 0; if (n < 10) c.at(540, 1210, { s: 1 + pop * 0.15 }, () => c.text(`${n ? 'at most ' : ''}{a|${left.toLocaleString('en-US')}} left`, 0, 0, { size: 84, w: 7 })); else c.at(540, 1210, { s: 1 + pop * 0.2 }, () => c.text('Your number: {y|637}', 0, 0, { size: 90, w: 7 }));
      } },
    { vo: [4, 4], name: 'Ten cuts', story: 'Ten blocks shrink by half each time, numbered 1 to 10. Then: 2 to the power 10 = 1,024, just above 1,000.', tr: 'zoom',
      draw(c, s) {
        c.head('How many cuts?', 1); [1000, 500, 250, 125, 63, 32, 16, 8, 4, 2, 1].forEach((v, i) => { const k = s.at(4, -0.1 + i * 0.11, 0.3, 'back', i ? 'tick' : null), h = Math.max(7, 470 * Math.pow(0.5, i)), x = 132 + i * 81.6; if (k <= 0) return; c.x.fillStyle = i ? c.accent : '#6FB7FF'; c.x.beginPath(); c.x.roundRect(x - 30, 880 - h * k, 60, h * k, 12); c.x.fill(); c.text(String(v), x, 924, { size: v === 1000 ? 32 : 34, w: 6, color: 's', k }); if (i) c.text(String(i), x, 840 - h - 4, { size: 44, w: 7, color: 'y', k }); });
        c.text('2^{10} = 1,024', 540, 1090, { size: 130, w: 7, k: s.w(4, '2', 0.5, 'back', 'ding') }); c.text('just enough for 1,000 numbers', 540, 1215, { size: 50, color: 's', k: s.w(4, '1,024', 0.4) });
      } },
    { vo: [5, 5], name: 'What a log asks', story: 'The formula log₂ 1,024 = 10. The same numbers fly from the power 2¹⁰ = 1,024 below it, in matching colours.',
      draw(c, s) {
        c.text('A logarithm asks:', 540, 262, { size: 78, w: 7 }); c.card('{y|2} to which power\ngives {g|1,024}?', 540, 480, { size: 84, w: 7, line: 'a', k: s.w(5, 'asks', 0.45), px: 50, py: 34 });
        const k = s.w(5, 'power', 0.5, 'back', 'pop'); c.text(`log_{{y|2}} {g|1,024} = {k|${s.sinceW(5, 'answer') > 0 ? '10' : '?'}}`, 540, 790, { size: 124, w: 7, k });
        const k2 = s.w(5, 'answer', 0.5, 'back', 'ding'); c.text('because', 540, 940, { size: 52, color: 's', k: k2 }); c.text('{y|2}^{{k|10}} = {g|1,024}', 540, 1090, { size: 138, w: 7, k: k2 });
      } },
    { vo: [6, 6], name: 'Slow growth', story: 'A curve that rises very slowly: 1,000 numbers need 10 questions, 1 million need 20.', tr: 'zoom',
      draw(c, s) {
        c.text('A million numbers?', 540, 262, { size: 84, w: 7 }); const rows = [['1,000', '10', 0], ['1,000,000', '20', 1], ['1,000,000,000', '30', 2]], ks = [s.at(6, 0, 0.4), s.w(6, '20', 0.4, 'back', 'pop'), s.w(6, 'questions', 0.4, 'back', 'pop', 0.35)];
        c.text('numbers', 330, 400, { size: 50, color: 's' }); c.text('questions', 800, 400, { size: 50, color: 's' });
        rows.forEach((r, i) => { const y = 540 + i * 190, k = ks[i]; c.card(r[0], 330, y, { size: 70, w: 7, k, width: 510, height: 140, line: 's' }); c.arrow(605, y, 688, y, { color: 'a', k }); c.card(r[1], 800, y, { size: 90, w: 7, k, width: 190, height: 140, line: 'y', color: 'y' }); });
        c.text('× 1,000 numbers  =  only 10 more', 540, 1130, { size: 56, w: 6, color: 'a', k: s.w(6, 'questions', 0.4, 'back', null, 0.8) });
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Big text: a log counts the halvings. Ori cheers.', draw(c, s) { c.punch(s, 7, 'A log counts\n{a|the halvings}', { size: 126, y: 480, small: 'log_2 of 1,024 is 10', ss: 72, sy: 760 }); } }
  ]
};
