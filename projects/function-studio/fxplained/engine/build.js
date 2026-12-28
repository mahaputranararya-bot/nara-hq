/* f(x)plained builder.  node build.js <video folder> [--frame 3.2] [--lint]
 * Renders the MP4 (captions + sound effects, no voice), checks the layout of every scene, and writes
 * script.md, voiceover.txt, captions.srt, storyboard.md, storyboard.jpg, youtube.md and layout_check.json. */
'use strict';
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');
const B = require('./lib/base'), { W, H, FPS, FAM, C, clamp, lerp, E, hash, rgba, mix, layout, createCanvas } = B;
const { Pen } = require('./lib/draw'); require('./lib/cast'); require('./lib/icons'); require('./lib/kit'); const synth = require('./lib/synth'), TL = require('./lib/timeline');

const dir = path.resolve(process.argv[2]), args = process.argv.slice(3), vfile = path.join(dir, 'video.js'), name = path.basename(dir);
const V = require(vfile), fam = FAM[V.family], tl = TL.build(V.vo, V.voDur), DUR = +(tl.end + (V.tail === undefined ? 0.9 : V.tail)).toFixed(3), N = Math.round(DUR * FPS);
const scenes = V.scenes.map((s, i) => ({ ...s, i, a: i ? tl.lines[s.vo[0]].start - 0.1 : 0 })); scenes.forEach((s, i) => { s.b = i < scenes.length - 1 ? scenes[i + 1].a : DUR; });
const cues = new Map(); const cue = (key, t, nm, v) => { if (nm && !cues.has(key) && t >= -0.05) cues.set(key, { t: Math.max(0, t), name: nm, v }); };

// ---------------------------------------------------------------- background (one per family, same recipe)
const bg = createCanvas(W, H); (() => {
  const x = bg.getContext('2d'), g = x.createLinearGradient(0, 0, W * 0.3, H); g.addColorStop(0, mix(fam.d, '#1a1c48', 0.45)); g.addColorStop(0.45, mix(fam.d, '#0f1130', 0.72)); g.addColorStop(1, '#0a0b20'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r = x.createRadialGradient(W * 0.75, 260, 0, W * 0.75, 260, 900); r.addColorStop(0, rgba(fam.c, 0.2)); r.addColorStop(1, rgba(fam.c, 0)); x.fillStyle = r; x.fillRect(0, 0, W, H);
})();
const CURVE = { base: (u) => Math.sin(u * 3) * 0.5, lin: (u) => u * 0.6, par: (u) => u * u - 0.6, cub: (u) => u * u * u * 1.2 - u * 0.7, exp: (u) => Math.pow(3, u) * 0.45 - 0.7, log: (u) => Math.log(u + 1.12) * 0.8, rat: (u) => 0.16 / (u + 1.25) - 0.3, trig: (u) => Math.sin(u * 6) * 0.35, root: (u) => Math.sqrt(u + 1) * 0.9 - 0.8, piece: (u) => Math.abs(u) - 0.5 }[V.family];
function background(p, t) {
  const x = p.x; x.globalAlpha = 1; x.drawImage(bg, 0, 0); x.strokeStyle = 'rgba(160,170,255,0.055)'; x.lineWidth = 2; x.beginPath(); const o = 0; for (let q = -90 + o; q < W + 90; q += 90) { x.moveTo(q, 0); x.lineTo(q, H); } for (let q = -90 + o; q < H + 90; q += 90) { x.moveTo(0, q); x.lineTo(W, q); } x.stroke();
  for (let i = 0; i < 3; i++) { x.strokeStyle = rgba(fam.c, 0.1 - i * 0.025); x.lineWidth = 16 - i * 3; x.beginPath(); for (let k = 0; k <= 60; k++) { const u = k / 30 - 1; x.lineTo(W / 2 + u * W * 0.62, H * (0.5 + 0.16 * i) - CURVE(u + Math.sin(t * 0.18 + i) * 0.06) * 640); } x.stroke(); }
  for (let i = 0; i < 16; i++) { const px = hash(i, 1) * W, py = ((hash(i, 2) * H - t * (12 + 20 * hash(i, 3))) % H + H) % H; x.fillStyle = rgba(i % 3 ? '#ffffff' : fam.c, 0.1 + 0.1 * hash(i, 4)); x.beginPath(); x.arc(px, py, 3 + hash(i, 5) * 6, 0, 7); x.fill(); }
}
function brand(p) { const o = { size: 42, w: 7, shadow: 0, align: 'left' }, log = p.log; p.log = null; p.text('f(x){a|plained}', 72, 118, o); p.text(V.series, 1008, 118, { size: 32, w: 5, align: 'right', color: '#aeb3e6', shadow: 0 }); p.log = log; }

// ---------------------------------------------------------------- captions
const CAP = { y: 1408, size: 64, max: 850 };
function captions(p, t) {
  const c = tl.caps.find((q) => t >= q.a && t < q.b); if (!c) return; const x = p.x, s = CAP.size;
  if (!c.L) { const sp = s * 0.27, it = c.tk.map((k) => { const L = layout(k.show, s, 7); return { k, L, w: L.w }; }), wd = (r) => r.reduce((q, z) => q + z.w, 0) + sp * (r.length - 1); let rows = [it];
    if (wd(it) > CAP.max) { let best = null; for (let i = 1; i < it.length; i++) { const m = Math.max(wd(it.slice(0, i)), wd(it.slice(i))); if (!best || m < best.m) best = { m, i }; } rows = best && best.m <= CAP.max + 40 ? [it.slice(0, best.i), it.slice(best.i)] : it.reduce((R, z) => { const r = R[R.length - 1]; if (r.length && wd([...r, z]) > CAP.max) R.push([z]); else r.push(z); return R; }, [[]]); } // two lines of about the same length
    c.L = rows.map((r) => ({ r, w: wd(r) })); c.w = Math.max(...c.L.map((r) => r.w)); c.h = c.L.length * s * 1.24; }
  const k = clamp((t - c.a) / 0.12), sc = lerp(0.94, 1, E.out(k));
  p.at(W / 2, CAP.y, { s: sc, a: lerp(0.4, 1, k) }, () => {
    x.fillStyle = 'rgba(7,8,28,0.72)'; x.beginPath(); x.roundRect(-c.w / 2 - 36, -c.h / 2 - 18, c.w + 72, c.h + 36, 30); x.fill();
    c.L.forEach((r, ri) => { let q = -r.w / 2; const yy = -c.h / 2 + s * 1.24 * (ri + 0.5); r.r.forEach((z) => { const on = t >= z.k.a - 0.03 && t < z.k.b + 0.06, lg = p.log; p.log = null; p.text(on ? '{a|' + z.k.show.replace(/\{\w\|/g, '{') + '}' : z.k.show, q + z.w / 2, yy, { size: s, w: 7, ol: 5, shadow: 0 }); p.log = lg; q += z.w + s * 0.27; }); });
    p.mark('caption', -c.w / 2 - 36, -c.h / 2 - 18, c.w + 72, c.h + 36, { str: 'caption' });
  });
}

// ---------------------------------------------------------------- scenes
function api(s, t) { // everything a scene can ask about time
  const S = { t: t - s.a, T: t, d: s.b - s.a, p: clamp((t - s.a) / (s.b - s.a)), H, W, E, C, clamp, lerp, hash, mix, rgba, fam, first: s.i === 0 };
  /** progress 0…1 that starts `off` s after voice line i starts and lasts `dur` s. fx = a sound name. */
  S.at = (i, off = 0, dur = 0.45, ease = 'back', fx) => { const a = tl.lines[i].start + off; if (fx) cue(s.i + '@' + i + '+' + off + fx, a, fx); return (E[ease] || E.back)(clamp((t - a) / dur)); };
  /** progress that starts when a word is spoken in line i ('word' or 'word#2' for its 2nd use) */
  S.w = (i, w, dur = 0.45, ease = 'back', fx, off = 0) => { const a = S.time(i, w) + off; if (fx) cue(s.i + '@' + i + w + fx + off, a, fx); return (E[ease] || E.back)(clamp((t - a) / dur)); };
  S.time = (i, w) => { const [q, n] = String(w).split('#'), nz = (z) => z.toLowerCase().replace(/[−-]/g, 'minus').replace(/[^a-z0-9.=+ ]/g, ''), m = tl.lines[i].tk.filter((k) => nz(k.show).startsWith(nz(q)) || (k.say + ' ' + k.show).split(' ').some((z) => nz(z).startsWith(nz(q)))); const k = m[(+n || 1) - 1]; if (!k) throw new Error(`${name}: no word "${w}" in line ${i}: ${tl.lines[i].say}`); return k.a - 0.06; };
  S.since = (i, off = 0) => t - tl.lines[i].start - off; S.sinceW = (i, w) => t - S.time(i, w); S.end = (i) => tl.lines[i].end; S.start = (i) => tl.lines[i].start;
  S.sfx = (nm, i, off = 0, v) => cue(s.i + 'x' + nm + i + '+' + off, tl.lines[i].start + off, nm, v); S.sfxAt = (nm, T0, v) => cue(s.i + 'T' + nm + T0.toFixed(2), T0, nm, v);
  S.on = (i, j) => t >= tl.lines[i].start - 0.08 && t < (j === undefined ? 1e9 : tl.lines[j].end + 0.1);
  return S;
}
function drawScene(p, s, t) { s.draw(p, api(s, t)); }
const TR = 0.32, kinds = ['zoom', 'wipe', 'slide', 'wipe'];
function frame(ctx, t, log) {
  const p = new Pen(ctx, fam.c); p.T = t; p.log = log || null; background(p, t);
  let i = scenes.findIndex((s) => t < s.b); if (i < 0) i = scenes.length - 1; const s = scenes[i];
  const b0 = i > 0 && t - s.a < TR / 2, b1 = i < scenes.length - 1 && s.b - t < TR / 2, x = p.x;
  if (b0 || b1) {
    const A = b0 ? scenes[i - 1] : s, Z = b0 ? s : scenes[i + 1], q = clamp((t - Z.a + TR / 2) / TR), kind = Z.tr || kinds[Z.i % 4]; p.log = null; if (kind !== 'cut') cue('tr' + Z.i, Z.a - TR / 2, 'whoosh', 0.55);
    if (kind === 'slide') { const e = E.io(q); p.at(-W * e, 0, () => drawScene(p, A, t)); p.at(W * (1 - e), 0, () => drawScene(p, Z, t)); }
    else if (kind === 'wipe') { drawScene(p, q < 0.5 ? A : Z, t); const cs = [mix(fam.c, '#0d0f26', 0.45), fam.c, '#ffffff']; for (let j = 0; j < 3; j++) { const e = E.io(clamp(q * 1.25 - j * 0.09)); x.fillStyle = cs[j]; const u = lerp(-W * 1.5, W * 1.5, e), wd = j === 2 ? 70 : W * 1.25; x.save(); x.transform(1, 0, -0.25, 1, 0, 0); x.fillRect(u + 240, -20, wd, H + 40); x.restore(); } }
    else if (kind === 'zoom') { if (q < 0.5) p.at(W / 2, 900, { s: 1 + q * 0.7, a: 1 - q * 2 }, () => p.at(-W / 2, -900, () => drawScene(p, A, t))); else p.at(W / 2, 900, { s: 0.65 + q * 0.35, a: q * 2 - 1 }, () => p.at(-W / 2, -900, () => drawScene(p, Z, t))); }
    else drawScene(p, q < 0.5 ? A : Z, t);
  } else drawScene(p, s, t);
  brand(p); captions(p, t); return { scene: s, tr: b0 || b1 };
}

// ---------------------------------------------------------------- layout check
function lint(ctx) {
  const seen = new Map(), add = (m, t) => { const q = seen.get(m) || { n: 0, a: t, b: t }; q.n++; q.b = t; seen.set(m, q); };
  for (let t = 0.1; t < DUR; t += 0.2) {
    const log = [], r = frame(ctx, t, log); if (r.tr) continue; const sc = r.scene.name, tx = log.filter((q) => q.kind === 'text'), ca = log.find((q) => q.kind === 'caption'), nm = (q) => `“${q.str.slice(0, 34)}”`;
    tx.forEach((q) => {
      if (q.x < 44 || q.x2 > W - 44) add(`${sc}: ${nm(q)} runs off the side (${Math.round(q.x)}–${Math.round(q.x2)})`, t);
      if (q.y < 165) add(`${sc}: ${nm(q)} is too high (under the top bar)`, t);
      if (q.y2 > 1300) add(`${sc}: ${nm(q)} sits in the caption area (${Math.round(q.y2)})`, t);
      if (q.y2 > 920 && q.x2 > 990) add(`${sc}: ${nm(q)} is under the Shorts buttons (right edge ${Math.round(q.x2)})`, t);
      if (q.size * q.scale < 31) add(`${sc}: ${nm(q)} is too small (${Math.round(q.size * q.scale)} px)`, t);
    });
    log.filter((q) => q.kind === 'cast' || q.kind === 'prop').forEach((q) => { if (ca && q.y2 > ca.y + 14 && q.y < ca.y2 && q.x2 > ca.x && q.x < ca.x2) add(`${sc}: ${q.str} is behind the caption`, t); });
    const ov = (a, b) => { const w = Math.min(a.x2, b.x2) - Math.max(a.x, b.x), h = Math.min(a.y2, b.y2) - Math.max(a.y, b.y); return w > 0 && h > 0 ? w * h / Math.min((a.x2 - a.x) * (a.y2 - a.y), (b.x2 - b.x) * (b.y2 - b.y)) : 0; };
    for (let i = 0; i < tx.length; i++) for (let j = i + 1; j < tx.length; j++) if (!(tx[i].grp && tx[i].grp === tx[j].grp) && tx[i].grp !== 'over' && tx[j].grp !== 'over' && ov(tx[i], tx[j]) > 0.05) add(`${sc}: ${nm(tx[i])} overlaps ${nm(tx[j])}`, t);
    tx.forEach((q) => log.filter((z) => z.kind === 'cast').forEach((z) => { if (q.grp !== 'over' && ov(q, z) > 0.12) add(`${sc}: ${nm(q)} overlaps ${z.str}`, t); }));
    if (ca && (ca.y2 > 1535 || ca.y < 1262)) add(`caption is 3 lines or more at ${t.toFixed(1)} s`, t);
  }
  return [...seen].filter(([, q]) => q.n >= 2).map(([m, q]) => `${m}  [${q.a.toFixed(1)}–${q.b.toFixed(1)} s]`);
}

// ---------------------------------------------------------------- output files
const ts = (t, srt) => { const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t % 60), ms = Math.round((t % 1) * 1000); return srt ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(Math.min(999, ms)).padStart(3, '0')}` : `${m}:${(t % 60).toFixed(1).padStart(4, '0')}`; };
const plain = (s) => { let q = s, p; do { p = q; q = q.replace(/@f\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/@r\{([^{}]*)\}/g, '√($1)').replace(/\{\w\|([^{}]*)\}/g, '$1').replace(/_\{([^{}]*)\}/g, '$1'); } while (q !== p); return q.replace(/\^\{([^{}]*)\}/g, (_, e) => (e.length > 1 && !/^−?\d+$/.test(e) ? `^(${e})` : '^' + e)).replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³'); };
function docs(cards) {
  const wc = tl.lines.reduce((s, l) => s + l.say.split(/\s+/).length, 0);
  fs.writeFileSync(path.join(dir, 'script.md'), `# ${String(V.id).padStart(2, '0')} · ${V.title}\n\n**Series:** ${V.series} · **Family:** ${fam.name} · **Length:** ${DUR.toFixed(1)} s · **Words:** ${wc}\n\n**2-second hook:** ${plain(tl.lines[0].show)}\n\n**One idea to remember:** ${V.idea}\n\n## Voiceover\n\n| Time | Say this | On screen (caption) |\n|---|---|---|\n${tl.lines.map((l) => `| ${ts(l.start)}–${ts(l.end)} | ${l.say} | ${plain(l.show)} |`).join('\n')}\n\n_Times are estimates for a clear, lively voice (about 165 words a minute). To match a real recording, put the length of each line in \`voDur\` in \`video.js\` and render again._\n`);
  fs.writeFileSync(path.join(dir, 'voiceover.txt'), `${V.title}\nTotal ${DUR.toFixed(1)} s\n\n` + tl.lines.map((l) => `[${ts(l.start)} - ${ts(l.end)}]\n${l.say}\n`).join('\n'));
  fs.writeFileSync(path.join(dir, 'captions.srt'), tl.caps.map((c, i) => `${i + 1}\n${ts(c.a < 0 ? 0 : c.a, 1)} --> ${ts(c.b, 1)}\n${plain(c.tk.map((k) => k.show).join(' '))}\n`).join('\n'));
  fs.writeFileSync(path.join(dir, 'storyboard.md'), `# Storyboard · ${V.title}\n\n![Frames from the finished video](storyboard.jpg)\n\n| # | Time | Scene | What we see | Voice |\n|---|---|---|---|---|\n${scenes.map((s, i) => `| ${i + 1} | ${ts(s.a)}–${ts(s.b)} | ${s.name} | ${s.story} | ${tl.lines.slice(s.vo[0], (s.vo[1] === undefined ? s.vo[0] : s.vo[1]) + 1).map((l) => plain(l.show)).join(' ')} |`).join('\n')}\n`);
  const tags = [...new Set(['math', 'functions', 'grade 10 math', 'math shorts', 'fxplained', ...V.tags])];
  fs.writeFileSync(path.join(dir, 'youtube.md'), `# YouTube details\n\n**Title**\n\n${V.title}\n\n**Description**\n\n${V.description}\n\nf(x)plained: functions in under a minute, made by Grade 10 students.\n#shorts #math ${fam.tag}\n\n**Tags**\n\n${tags.join(', ')}\n`);
  if (V.title.length > 90) console.log('! title is long:', V.title.length);
}
function sheet(times, src, out) { // frames taken from the finished MP4
  const cols = 5, tw = 320, th = 569, rows = Math.ceil(times.length / cols), tmp = fs.mkdtempSync('/tmp/fx-'), x0 = createCanvas(cols * tw + (cols + 1) * 10, rows * (th + 36) + 10), x = x0.getContext('2d'); x.fillStyle = '#05061a'; x.fillRect(0, 0, x0.width, x0.height);
  const { loadImage } = require('@napi-rs/canvas');
  return times.reduce((q, t, i) => q.then(async () => { const f = path.join(tmp, i + '.png'); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', t.toFixed(3), '-i', src, '-frames:v', '1', '-vf', `scale=${tw}:-1`, f]); const im = await loadImage(f), X = 10 + (i % cols) * (tw + 10), Y = 34 + Math.floor(i / cols) * (th + 36); x.drawImage(im, X, Y, tw, th); x.fillStyle = '#fff'; x.font = '20px F6'; x.fillText(`${t.toFixed(1)} s · ${(scenes.find((s) => t < s.b) || scenes[scenes.length - 1]).name}`, X + 2, Y - 8); }), Promise.resolve()).then(() => { fs.writeFileSync(out, x0.toBuffer('image/jpeg', 78)); fs.rmSync(tmp, { recursive: true }); });
}

(async () => {
  const cv = createCanvas(W, H), ctx = cv.getContext('2d');
  const fi = args.indexOf('--frame'); if (fi >= 0) { frame(ctx, +args[fi + 1]); fs.writeFileSync(args[fi + 2] || '/tmp/frame.png', cv.toBuffer('image/png')); return; }
  const pk = args.indexOf('--peek'); if (pk >= 0) { const T = args[pk + 1].split(',').map(Number), n = T.length, tw = 400, th = 711, m = createCanvas(n * (tw + 8), th), mx = m.getContext('2d'); T.forEach((t, i) => { frame(ctx, t); mx.drawImage(cv, i * (tw + 8), 0, tw, th); }); fs.writeFileSync('/tmp/peek.jpg', m.toBuffer('image/jpeg', 82)); return; }
  const problems = lint(ctx); console.log(`${name}: ${DUR.toFixed(1)} s, ${scenes.length} scenes, ${tl.lines.length} lines`); if (DUR < 30 || DUR > 60) problems.push(`length ${DUR.toFixed(1)} s is outside 30–60 s`);
  console.log(problems.length ? 'LAYOUT PROBLEMS:\n  ' + problems.join('\n  ') : 'layout check: clean'); if (args.includes('--lint')) return;
  cues.clear(); const mp4 = path.join(dir, name + '.mp4'), tmpv = mp4 + '.tmp.mp4', t0 = Date.now();
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-vf', 'scale=out_color_matrix=bt709', tmpv], { stdio: ['pipe', 'inherit', 'inherit'] }); const closed = new Promise((r) => ff.on('close', r));
  for (let i = 0; i < N; i++) { frame(ctx, i / FPS); if (!ff.stdin.write(Buffer.from(cv.data()))) await new Promise((r) => ff.stdin.once('drain', r)); }
  ff.stdin.end(); if (await closed) throw new Error('ffmpeg failed');
  const wv = mp4 + '.wav'; fs.writeFileSync(wv, synth.wav([...cues.values()], DUR)); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmpv, '-i', wv, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', mp4]); fs.rmSync(tmpv); fs.rmSync(wv);
  const times = [0.05, 0.8]; tl.lines.forEach((l) => { const n = l.end - l.start + l.hold > 4 ? 2 : 1; for (let j = 0; j < n; j++) times.push(Math.min(DUR - 0.4, lerp(l.start, l.end + l.hold, n === 1 ? 0.82 : j ? 0.93 : 0.45))); }); times.push(DUR - 0.4); let T = [...new Set(times.map((q) => +q.toFixed(2)))].sort((a, b) => a - b); while (T.length > 15) { let m = 1; for (let i = 2; i < T.length - 1; i++) if (T[i + 1] - T[i - 1] < T[m + 1] - T[m - 1]) m = i; T.splice(m, 1); }
  docs(); await sheet(T, mp4, path.join(dir, 'storyboard.jpg'));
  fs.writeFileSync(path.join(dir, 'layout_check.json'), JSON.stringify({ duration: +DUR.toFixed(2), frames: N, checked_every_s: 0.2, problems }, null, 1) + '\n');
  console.log(`rendered ${path.basename(mp4)} ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s, ${cues.size} sounds`);
})().catch((e) => { console.error(e); process.exit(1); });
