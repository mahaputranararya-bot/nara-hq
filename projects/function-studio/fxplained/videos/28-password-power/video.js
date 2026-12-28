/* 28 · One more letter makes a password 26× harder */
const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', fmt = (v) => Math.round(v).toLocaleString('en-US');
const cell = (c, x, y, t, w, o = {}) => { c.box(x, y, w, w * 1.15, { fill: o.fill || '#1b1d47', line: o.line || 'a', r: w * 0.18, shadow: 0 }); if (t) c.text(t, x, y + 2, { size: w * 0.72, w: 7, color: o.color || 'w', shadow: 0 }); };
const letter = (c, i, f) => AL[Math.floor(c.T * f + i * 7.3) % 26];
module.exports = {
  id: 28, family: 'exp', series: 'Curiosity', title: 'One more letter = 26 times harder to guess',
  idea: 'Every extra letter multiplies the number of passwords by 26. That is exponential growth.',
  description: 'With small letters only, a password with n letters has 26ⁿ options. At one billion guesses per second, 8 random letters last about 3 and a half minutes, 12 letters about 3 years, and 14 letters about 2,000 years.',
  tags: ['password math', 'exponential function', 'powers of 26', 'combinations', 'online safety'],
  vo: [
    'One extra letter makes your password 26 times harder to guess.',
    'One letter: 26 options. A to Z.',
    'Two letters: 26 times 26. That is 676.',
    'Three letters: [[17 thousand 576|17,576]]. Every new letter means times 26.',
    'So the rule is [[26 to the power n|26^n]]. The length sits in the exponent!',
    'Now a computer makes one billion guesses every second. 8 random letters? Gone in about 3 and a half minutes.',
    '12 letters? About 3 years. 14 letters? About [[2 thousand|2,000]] years!',
    'So a long password beats a complicated short one. Just add letters!'
  ],
  scenes: [
    { vo: [0, 0], name: 'Lock', story: 'A lock with 5 spinning letters. A sixth letter is added and the lock gets a big × 26 stamp.',
      draw(c, s) { const n = s.T < 1.0 ? 5 : 6, k = s.at(0, 1.0, 0.35, 'back', 'boom'), w = 128; c.text('+1 letter', 540, 262, { size: 124, w: 7 }); c.lock(540, 560, 400, { color: 'y' }); for (let i = 0; i < n; i++) { const x = 540 + (i - (n - 1) / 2) * 146; if (i < 5) cell(c, x, 860, letter(c, i, 14), w); else c.at(x, 860, { s: k }, () => cell(c, 0, 0, letter(c, i, 14), w, { line: 'y', color: 'y' })); } c.card('{y|× 26} harder', 540, 1110, { size: 110, w: 7, line: 'y', k: s.at(0, 1.15, 0.4, 'back'), px: 50, py: 20 }); for (let i = 0; i < 8; i++) s.sfxAt('tick', i * 0.13); } },
    { vo: [1, 3], name: 'Times 26', story: 'All 26 letters in a grid. Then a 26 × 26 grid with 676 dots. Then the grid becomes a big cube of 17,576.', tr: 'wipe',
      draw(c, s) {
        if (!s.on(2)) { const k = s.w(1, '26', 0.4, 'back', 'pop'); c.text('1 letter: {a|26}', 540, 262, { size: 116, w: 7, k: Math.max(k, 0.001) }); if (k <= 0) c.text('1 letter', 540, 262, { size: 116, w: 7 }); for (let i = 0; i < 26; i++) { const q = s.at(1, 0.1 + i * 0.04, 0.25, 'back'); if (q > 0.05) c.at(166 + (i % 6) * 150, 450 + Math.floor(i / 6) * 160, { s: q }, () => cell(c, 0, 0, AL[i], 118)); } for (let i = 0; i < 8; i++) s.sfxAt('tick', s.start(1) + 0.1 + i * 0.13); }
        else if (!s.on(3)) { const k = s.w(2, '676', 0.4, 'back', 'ding'); c.text(k > 0 ? '26 × 26 = {a|676}' : '2 letters', 540, 262, { size: 116, w: 7, k: k > 0 ? k : 1 }); const r = s.at(2, 0.1, 1.5, 'lin', 'rise') * 26; for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) { const q = s.clamp(r - j); if (q <= 0) continue; c.x.fillStyle = ['#A6E84F', '#7fd06a', '#5AD7F2', '#FFC83D'][(i + j) % 4]; c.x.globalAlpha = q; c.x.beginPath(); c.x.roundRect(150 + i * 30.2, 400 + j * 30.2, 25, 25, 6); c.x.fill(); } c.x.globalAlpha = 1; }
        else { const k = s.w(3, '17,576', 0.4, 'back', 'ding'), m = s.w(3, 'every', 0.4, 'back', 'pop'); c.text(k > 0 ? '676 × 26 = {a|17,576}' : '3 letters', 540, 262, { size: 96, w: 7, k: k > 0 ? k : 1 }); const n = Math.ceil(s.at(3, 0, 1.4, 'lin', 'rise') * 26); for (let i = 0; i < n; i++) { const d = 25 - i, x = 190 + d * 10.5, y = 470 + d * -3.4 + 90; c.x.fillStyle = i % 2 ? '#2a5a2f' : '#33703a'; c.x.strokeStyle = '#A6E84F'; c.x.lineWidth = 2.5; c.x.beginPath(); c.x.roundRect(x, y, 430, 430, 14); c.x.fill(); c.x.stroke(); if (i === n - 1) for (let a = 1; a < 26; a++) { c.x.globalAlpha = 0.35; c.x.beginPath(); c.x.moveTo(x + a * 16.5, y); c.x.lineTo(x + a * 16.5, y + 430); c.x.moveTo(x, y + a * 16.5); c.x.lineTo(x + 430, y + a * 16.5); c.x.stroke(); c.x.globalAlpha = 1; } } c.text('+1 letter = {y|× 26}', 540, 1150, { size: 100, w: 7, k: m }); }
      } },
    { vo: [4, 4], name: 'The exponent', story: 'The formula 26ⁿ. The n sits up in the exponent and glows. The curve shoots up.', tr: 'slide',
      draw(c, s) { const k = s.w(4, '26^n', 0.45, 'back', 'pop'), e = s.w(4, 'exponent', 0.45, 'back', 'ding'); c.text('options =', 300, 330, { size: 92, w: 7, k: 1 }); c.text('26^{{y|n}}', 740, 330, { size: 210, w: 7, k }); const g = c.graph({ x: 150, w: 780, xr: [0, 4.5], yr: [0, 520000], y: 480, h: 620, xt: 1, yt: 100000, fmty: (v) => v / 1000 + 'k', xl: 'n letters', yl: '' }); g.fn((x) => Math.pow(26, x), { from: 0, to: 4.04, k: s.at(4, 0.3, 1.8, 'io', 'rise'), w: 13 }); g.pt(3, 17576, { color: 'y', k: s.at(4, 1.6, 0.3), label: '17,576', lp: 'tl', ls: 52 }); g.pt(4, 456976, { color: 'y', k: s.at(4, 2.2, 0.3), label: '456,976', lp: 'l', ls: 52 }); c.text('n is the {y|exponent}', 540, 1190, { size: 76, w: 7, k: e }); } },
    { vo: [5, 6], name: 'Crack time', story: 'Three locks: 8 letters → 3.5 minutes, 12 letters → 3 years, 14 letters → 2,000 years.', tr: 'zoom',
      draw(c, s) {
        c.text('1,000,000,000 per second', 540, 262, { size: 68, w: 7, color: 'r' }); const R = [[8, '3.5 minutes', s.w(5, '8', 0.4, 'back', 'pop'), s.w(5, '3', 0.4, 'back', 'buzz'), 'r'], [12, '3 years', s.w(6, '12', 0.4, 'back', 'pop'), s.w(6, '3', 0.4, 'back', 'ding'), 'y'], [14, '2,000 years', s.w(6, '14', 0.4, 'back', 'pop'), s.w(6, '2,000', 0.4, 'back', 'win'), 'g']]; R.forEach(([n, t, a, b, q], i) => { const y = 460 + i * 270; if (a <= 0) { if (i === 0) c.glitch(540, 720, 170, { mood: 'evil' }); return; } const w = Math.min(64, 840 / n - 6); for (let j = 0; j < n; j++) cell(c, 540 + (j - (n - 1) / 2) * (w + 6), y, b > 0 ? AL[(j * 11 + n * 5) % 26] : letter(c, j + i, 20), w, { line: b > 0 ? q : 'a' }); c.text(`${n} letters: {${q}|${b > 0 ? t : '…'}}`, 540, y + 104, { size: 78, w: 7 }); }); if (s.sinceW(6, '2,000') > 0) c.confetti(s.sinceW(6, '2,000'), 60, 540, 1000);
      } },
    { vo: [7, 7], name: 'Remember this', story: 'Text: longer beats weirder. Ori hugs a lock.', draw(c, s) { c.punch(s, 7, '{a|Longer} beats\nweirder', { size: 140, y: 470, small: 'Random letters, not a real word.', sy: 790, ss: 56, mood: 'smug' }); } }
  ]
};
