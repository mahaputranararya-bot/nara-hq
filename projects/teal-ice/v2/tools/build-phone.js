// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  tools/build-phone.js
// =====================================================================
//  What this file does:
//    Makes the PHONE FILE: one single web page with the whole game inside
//    (styles, Three.js, the teams, the players, every script). A phone
//    can't open a folder with files next to each other; one file it can.
//
//      node tools/build-phone.js <where to write it>
//
//    It reads index.html and puts every file that is named there in its
//    place, in the same order. So a new file only has to be added to
//    index.html. Nothing of the game itself is changed.
//
//    The finished file needs nothing else: no internet, no other files, no
//    saving (it only forgets your settings then).
//    It is not kept in the project: build it again after a change.
//    PRIVATE: it is a gift, don't put it online.
// =====================================================================

'use strict';

const fs = require('fs');
const path = require('path');

const home = path.join(__dirname, '..');
const out = process.argv[2];
if (!out) {
  console.error('Where to? For example: node tools/build-phone.js ../NHL27-Firas-phone.html');
  process.exit(1);
}

function read(name) {
  return fs.readFileSync(path.join(home, name), 'utf8');
}

// Inside a page a script ends at the first "</script", also when that is
// only a piece of text in the code. "<\/script" means the same to the
// code, and "<!--" gets the same treatment.
function safeInPage(code) {
  return code.replace(/<\/script/gi, function (m) { return '<\\/' + m.slice(2); }).replace(/<!--/g, '<\\!--');
}

let page = read('index.html');
const names = [];

page = page.replace(/<!--[\s\S]*?-->\s*/g, '');   // the notes in index.html are for people

page = page.replace(/<link rel="stylesheet" href="([^"]+)">/g, function (all, name) {
  names.push(name);
  const css = read(name);
  if (/<\/style/i.test(css) || /url\(/i.test(css) || /@import/i.test(css)) throw new Error(name + ' asks for another file');
  return '<style>\n' + css + '</style>';
});

page = page.replace(/<script src="([^"]+)"><\/script>/g, function (all, name) {
  names.push(name);
  return '<script>\n' + safeInPage(read(name)) + '\n</script>';
});

// A picture to look at while the phone builds the arena (main.js takes it away)
const loading = [
  '<div id="loading" style="position:fixed;left:0;top:0;right:0;bottom:0;z-index:20;background:#050b0c;color:#fff;',
  'display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Arial,sans-serif;text-align:center">',
  '<div style="font-size:44px;font-weight:900">NHL 27</div>',
  '<div style="font-size:19px;font-weight:900;color:#f58220;margin:4px 0 22px">FIRAS EDITION</div>',
  '<div style="font-size:16px;color:#9fe3e8">Building the arena... this takes a few seconds</div>',
  // Some apps show only a PREVIEW of a page: no scripts run there and the game never starts.
  // These words need no script: at once where scripts are off, otherwise after 12 seconds.
  '<style>@keyframes loading-help { to { opacity: 1; } } .loading-help { opacity: 0; animation: loading-help 0.4s 12s forwards; }</style>',
  '<noscript><style>.loading-help { animation-delay: 0s; }</style></noscript>',
  '<div class="loading-help" style="font-size:15px;color:#ffb066;margin:22px 24px 0;max-width:460px;line-height:1.4">',
  'Nothing happens? Then this app only shows a preview. Open the game in Safari or Chrome.</div>',
  '</div>',
].join('');
// ONE_FILE: there are no sound or logo files next to this page, so don't look for them
page = page.replace('<body>', '<body>\n' + loading + '\n<script>var NHL27_ONE_FILE = true;</script>');

if (/<script[^>]+src=/i.test(page.replace(/<script>[\s\S]*?<\/script>/g, '')) || !/id="loading"/.test(page)) {
  throw new Error('index.html looks different from what this tool knows');
}
if (names.length < 60) throw new Error('only ' + names.length + ' files found in index.html');

fs.writeFileSync(out, page);
console.log(path.resolve(out) + '\n' + names.length + ' files in one, ' + (fs.statSync(out).size / 1024 / 1024).toFixed(2) + ' MB');
