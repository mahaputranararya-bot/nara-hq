/* Voice timing: turns the voiceover lines into word times, scene times and caption chunks.
 * A line is plain text. Use [[spoken words|what the caption shows]] for math and numbers.
 * Until a real voice is recorded, times are estimated from syllables (about 165 words a minute). */
'use strict';
const SPEED = 5.0;
const ones = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), tens = '. . twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function words(n) { n = Math.floor(n); if (n < 20) return ones[n]; if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : ''); if (n < 1000) return ones[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + words(n % 100) : ''); for (const [v, s] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1000, 'thousand']]) if (n >= v) return words(n / v) + ' ' + s + (n % v ? ' ' + words(n % v) : ''); return ''; }
function syl(w) {
  const q = w.replace(/,/g, ''); if (/\d/.test(q)) { const m = q.match(/\d+(\.\d+)?/g) || []; return m.reduce((s, v) => { const [a, b] = v.split('.'); return s + words(+a).split(' ').reduce((t, x) => t + syl(x), 0) + (b ? 1 + b.length * 1.2 : 0); }, 0) + (/%/.test(q) ? 2 : 0); }
  const s = w.toLowerCase().replace(/[^a-z]/g, ''); if (!s) return 0; if (s.length <= 3) return 1; const m = s.replace(/(?:[^laeiouy]es|[^aeiouytd]ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g); return Math.max(1, m ? m.length : 1);
}
function tokens(line) {
  const out = []; const re = /\[\[(.*?)\|(.*?)\]\](\S*)|(\S+)/g; let m;
  while ((m = re.exec(line))) out.push(m[4] ? { say: m[4], show: m[4] } : { say: m[1] + (m[3] || ''), show: m[2] + (m[3] || '') });
  return out;
}
const pause = (w) => (/[.?!]$/.test(w) ? 0.3 : /[,:;—…]$/.test(w) ? 0.16 : 0);
function build(vo, voDur) {
  let t = 0.12; const lines = vo.map((raw, i) => {
    const o = typeof raw === 'string' ? { v: raw } : raw, tk = tokens(o.v); let q = 0;
    tk.forEach((k) => { const ws = k.say.split(/\s+/); k.a = q; ws.forEach((w) => { q += syl(w) / (o.speed || SPEED) + 0.045; if (w !== ws[ws.length - 1]) q += pause(w); }); k.b = q; q += pause(k.say); });
    const natural = q, real = voDur && voDur[i] ? voDur[i] : natural, f = real / natural; tk.forEach((k) => { k.a = t + k.a * f; k.b = t + k.b * f; });
    const L = { i, tk, start: t, end: t + real, hold: o.pad || 0, say: tk.map((k) => k.say).join(' '), show: tk.map((k) => k.show).join(' ') }; t += real + 0.14 + (o.pad || 0); return L;
  });
  const caps = [];
  lines.forEach((L) => {
    const cl = (k) => k.show.replace(/[{}^@]|\w\|/g, '').length + 1, G = [[]]; let n = 0;
    L.tk.forEach((k, i) => { const g = G[G.length - 1], left = L.tk.slice(i).reduce((s, q) => s + cl(q), 0); if (g.length && (n + cl(k) > (/[.?!,:]$/.test(k.say) ? 43 : 33) || (n > 11 && /[.?!,:]$/.test(g[g.length - 1].say) && left > 5))) { G.push([k]); n = cl(k); } else { g.push(k); n += cl(k); } });
    G.forEach((g, i) => { if (i && g.length === 1 && cl(g[0]) < 7 && G[i - 1].length > 2) g.unshift(G[i - 1].pop()); });
    G.filter((g) => g.length).forEach((g, i, A) => caps.push({ a: g[0].a - 0.04, b: i < A.length - 1 ? A[i + 1][0].a - 0.04 : L.end + 0.1 + Math.min(L.hold, 0.6), tk: g, line: L.i }));
  });
  for (let i = 0; i < caps.length - 1; i++) if (caps[i + 1].a - caps[i].b < 0.5) caps[i].b = caps[i + 1].a;
  caps[0].a = -1; return { lines, caps, end: t };
}
module.exports = { build, words, syl };
