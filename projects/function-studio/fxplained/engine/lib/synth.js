/* f(x)plained sound effects — made from sine waves and noise in code, so nothing is copied. */
'use strict';
const SR = 44100, TAU = Math.PI * 2;
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
const tone = (f, t, d) => Math.sin(TAU * f * t) * Math.min(1, t * 25) * Math.min(1, (d - t) * 6); // a pure note, exactly the sine wave on the graph
const S = {
  pop: { d: 0.16, f: (t) => Math.sin(TAU * (420 * t + 900 * t * t * 3)) * env(t, 0.004, 0.035) * 0.55 },
  tick: { d: 0.07, f: (t) => Math.sin(TAU * 1500 * t) * env(t, 0.001, 0.012) * 0.35 },
  ding: { d: 1.1, f: (t) => (Math.sin(TAU * 1046.5 * t) + 0.5 * Math.sin(TAU * 2093 * t) + 0.25 * Math.sin(TAU * 3140 * t)) * env(t, 0.003, 0.26) * 0.28 },
  win: { d: 1.4, f: (t) => [[523.25, 0], [659.25, 0.09], [783.99, 0.18], [1046.5, 0.27]].reduce((s, [f, o]) => s + (t > o ? Math.sin(TAU * f * (t - o)) * env(t - o, 0.005, 0.28) : 0), 0) * 0.24 },
  whoosh: { d: 0.42, n: 1, f: (t, n) => n * Math.sin(Math.PI * Math.min(1, t / 0.42)) ** 2 * 0.3 },
  buzz: { d: 0.4, f: (t) => Math.sign(Math.sin(TAU * 118 * t)) * env(t, 0.005, 0.18) * 0.16 + Math.sin(TAU * 90 * t) * env(t, 0.005, 0.2) * 0.2 },
  boom: { d: 0.8, f: (t) => Math.sin(TAU * (95 * t - 40 * t * t)) * env(t, 0.004, 0.2) * 0.8 },
  rise: { d: 0.9, f: (t) => Math.sin(TAU * (220 * t + 330 * t * t)) * Math.min(1, t * 6) * Math.max(0, 1 - t / 0.9) * 0.22 },
  a440: { d: 1.5, f: (t) => tone(440, t, 1.5) * 0.3 }, a880: { d: 1.5, f: (t) => tone(880, t, 1.5) * 0.24 }, a440soft: { d: 1.2, f: (t) => tone(440, t, 1.2) * 0.1 }, a440loud: { d: 1.4, f: (t) => tone(440, t, 1.4) * 0.42 },
  glitch: { d: 0.45, n: 1, f: (t, n) => (Math.floor(t * 22) % 2 ? Math.sign(Math.sin(TAU * (180 + 400 * ((Math.floor(t * 22) * 7) % 5)) * t)) * 0.12 : n * 0.16) * (1 - t / 0.45) }
};
/** events: [{ t, name, v }] → 16-bit mono WAV buffer of the given length. */
function wav(events, dur) {
  const N = Math.ceil(dur * SR), out = new Float32Array(N);
  events.forEach((e, ei) => { const s = S[e.name]; if (!s) return; let lp = 0, seed = 1 + ei * 7919; const n0 = Math.floor(e.t * SR), n = Math.floor(s.d * SR); for (let i = 0; i < n && n0 + i < N; i++) { if (n0 + i < 0) continue; const t = i / SR; let nz = 0; if (s.n) { seed = (seed * 16807) % 2147483647; const r = seed / 1073741823.5 - 1; const c = e.name === 'whoosh' ? 0.05 + 0.25 * Math.sin(Math.PI * t / s.d) : 0.6; lp += (r - lp) * c; nz = lp * (e.name === 'whoosh' ? 1.8 : 1); } out[n0 + i] += s.f(t, nz) * (e.v === undefined ? 1 : e.v) * Math.min(1, (n - i) / 400); } });
  const b = Buffer.alloc(44 + N * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + N * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 2, 40);
  for (let i = 0; i < N; i++) b.writeInt16LE(Math.round(Math.tanh(out[i] * 0.75) * 32000), 44 + i * 2); return b;
}
module.exports = { wav, names: Object.keys(S) };
