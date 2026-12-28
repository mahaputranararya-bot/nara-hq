/* Marks one video as finished — only if everything passed.
 * node finish.js <video folder> hook clarity visuals "what I looked at and fixed"
 * node finish.js --queue   (just rewrites QUEUE.md)      node finish.js --verify   (prints the proof list) */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), VD = path.join(ROOT, 'videos'), Q = require('./queue.json'), { FAM } = require('./lib/base'), pad = (n) => String(n).padStart(2, '0'), rd = (f) => { try { return JSON.parse(fs.readFileSync(f)); } catch (e) { return null; } };
const folder = (i) => `${pad(i + 1)}-${Q[i][0]}`;
function probe(mp4) { const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate:format=duration,size', '-of', 'json', mp4])); const v = j.streams.find((s) => s.codec_type === 'video'); return { w: v.width, h: v.height, codec: v.codec_name, d: +j.format.duration, mb: +j.format.size / 1e6 }; }
function status(i) {
  const d = path.join(VD, folder(i)), mp4 = path.join(d, folder(i) + '.mp4'), bad = []; if (!fs.existsSync(mp4)) return { ok: false, bad: ['no MP4'] };
  const p = probe(mp4), m = rd(path.join(d, 'math_check.json')), l = rd(path.join(d, 'layout_check.json')), r = rd(path.join(d, 'review.json'));
  if (p.w !== 1080 || p.h !== 1920) bad.push(`size ${p.w}x${p.h}`); if (p.d < 30 || p.d > 60.05) bad.push(`length ${p.d}`);
  if (!m || !m.total || m.passed !== m.total) bad.push('math check'); if (!l || l.problems.length) bad.push('layout check'); if (!r || Math.min(r.hook, r.clarity, r.visuals) < 8) bad.push('score');
  ['script.md', 'voiceover.txt', 'captions.srt', 'storyboard.md', 'storyboard.jpg', 'youtube.md', 'video.js', 'math_check.py', 'math_check.md'].forEach((f) => { if (!fs.existsSync(path.join(d, f))) bad.push('missing ' + f); });
  return { ok: !bad.length, bad, p, m, r };
}
function writeQueue() {
  const S = Q.map((q, i) => status(i)), done = S.filter((s) => s.ok).length;
  fs.writeFileSync(path.join(ROOT, 'QUEUE.md'), `# f(x)plained queue: ${done}/60 finished\n\nBest topics first. ✅ = the MP4 is rendered and passed the math check, the layout check, the look-at-the-frames check, and scored 8 or more for hook, clarity and visuals.\nIDs like C01 or B04 are the topics our group already planned in the Content Tracker.\n\n| # | Done | Topic | Family | Series | 2-second hook | Length | Hook / Clarity / Visuals |\n|---|---|---|---|---|---|---|---|\n` +
    Q.map((q, i) => `| ${pad(i + 1)} | ${S[i].ok ? '✅' : '⬜'} | ${S[i].p ? `[${q[1]}](videos/${folder(i)}/)` : q[1]}${q[5] ? ` (${q[5]})` : ''} | ${FAM[q[2]].name} | ${q[3]} | ${q[4]} | ${S[i].p ? S[i].p.d.toFixed(0) + ' s' : ''} | ${S[i].r ? `${S[i].r.hook} / ${S[i].r.clarity} / ${S[i].r.visuals}` : ''} |`).join('\n') +
    `\n\n## Coverage\n\n| Family | Videos |\n|---|---|\n${Object.keys(FAM).map((f) => `| ${FAM[f].name} | ${Q.filter((q) => q[2] === f).length} |`).join('\n')}\n| **Total** | **${Q.length}** |\n`);
  return { S, done };
}
const now = () => new Date().toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB (Asia/Jakarta)';
const a = process.argv.slice(2);
if (a[0] === '--queue') console.log(writeQueue().done + '/60');
else if (a[0] === '--verify') {
  const { S, done } = writeQueue(); S.forEach((s, i) => console.log(`${s.ok ? 'PASS' : 'FAIL'}  videos/${folder(i)}/${folder(i)}.mp4  ${s.p ? `${s.p.w}x${s.p.h} ${s.p.codec} ${s.p.d.toFixed(1)}s ${s.p.mb.toFixed(1)}MB  math ${s.m ? s.m.passed + '/' + s.m.total : '-'}  layout ${s.bad.includes('layout check') ? 'x' : 'ok'}  score ${s.r ? [s.r.hook, s.r.clarity, s.r.visuals].join('/') : '-'}` : ''}${s.ok ? '' : '  ← ' + s.bad.join(', ')}`)); console.log(`\n${done}/60 finished and passed · ${now()}`);
} else {
  const d = path.resolve(a[0]), n = path.basename(d), i = Q.findIndex((q, j) => folder(j) === n); if (i < 0) throw new Error('not in the queue: ' + n);
  for (let j = 0; j < i; j++) if (!status(j).ok && !fs.existsSync(path.join(VD, folder(j), 'SKIPPED.md'))) throw new Error('finish this one first: ' + folder(j));
  const r = { hook: +a[1], clarity: +a[2], visuals: +a[3], notes: a[4] || '' }; fs.writeFileSync(path.join(d, 'review.json'), JSON.stringify(r, null, 1) + '\n');
  fs.writeFileSync(path.join(d, 'review.md'), `# Review: ${Q[i][1]}\n\n| Hook | Clarity | Visuals |\n|---|---|---|\n| ${r.hook}/10 | ${r.clarity}/10 | ${r.visuals}/10 |\n\n**Checked on real frames from the MP4** (see storyboard.jpg):\n\n${r.notes}\n`);
  const s = status(i); if (!s.ok) { console.log('NOT FINISHED:', s.bad.join(', ')); process.exit(1); } const { done } = writeQueue();
  const g = (...x) => execFileSync('git', x, { cwd: ROOT, stdio: 'pipe' }).toString(); g('add', '-A', ROOT); g('commit', '-q', '-m', `f(x)plained ${pad(i + 1)}/60: ${Q[i][1]}\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01MahxB4tKxUANF1Q9rK5fP1`);
  let ok = false; for (let t = 0; t < 4 && !ok; t++) { try { g('push', '-u', 'origin', 'claude/serene-mayer-arms8h'); ok = true; } catch (e) { console.log('push failed, trying again:', String(e.stderr || e).slice(0, 200)); execFileSync('sleep', [String(3 * 2 ** t)]); } }
  console.log(`${ok ? 'committed and pushed' : 'COMMITTED, NOT PUSHED'} · ${n} (${s.p.d.toFixed(1)} s, ${s.p.mb.toFixed(1)} MB)\n>>> ${now()} — ${done}/60 finished`);
}
