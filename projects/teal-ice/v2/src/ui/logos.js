// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/ui/logos.js
// =====================================================================
//  What this file does:
//    TEAM LOGOS and the CUSTOM CONTENT screen (press L on the title
//    screen).
//
//    The game never draws official logos itself. Instead you can load a
//    picture (PNG, JPG, WEBP, SVG) for any team, and it shows up:
//      - on the scoreboard (the TV scorebug), the team-select cards and
//        the result screen,
//      - on the front of that team's jerseys (the chest crest),
//      - at centre ice (the home team, the Sharks).
//    Without a logo, a round badge in the team's colours with its short
//    code (SJS, LAK...) is shown instead.
//
//    TWO WAYS (like your own sounds, src/audio/custom.js)
//    1. In the game: L on the title screen -> "Load logo" next to the
//       team. The picture is kept in the browser's own storage
//       ("IndexedDB"), so it is still there next time, even after
//       double-clicking index.html again. "Remove" goes back to the badge.
//    2. Only if the game runs from a small web server (not
//       double-clicked): put the picture in assets/logos/ named after the
//       team's code, e.g. assets/logos/SJS.png.
//
//    Logos are only for this private gift: only use pictures you are
//    allowed to use, and don't post the game online.
//
//  Provides: logos, teamLogo, drawLogoInCircle, loadLogos, setLogo,
//            removeLogo, logoMenu, openLogoMenu, closeLogoMenu
//  Needs:    NHL.TEAMS, NHL.events ('logoChange'), game, releaseAllKeys,
//            makeEl (ui/soundmenu.js), openSoundMenu (ui/soundmenu.js)
// =====================================================================

'use strict';

const LOGO_DB = { NAME: 'nhl27-firas-logos', STORE: 'logos', VERSION: 1 };
const LOGO_MAX = 512;   // logos are shrunk to at most this many pixels (fast and small)

const logos = {
  images: {},     // team code -> a ready <canvas> with the logo
  files: {},      // team code -> the original file name
  ready: false,
};

function openLogoStore(done) {
  try {
    if (!window.indexedDB) return done(null);
    const req = window.indexedDB.open(LOGO_DB.NAME, LOGO_DB.VERSION);
    req.onupgradeneeded = function () {
      req.result.createObjectStore(LOGO_DB.STORE, { keyPath: 'code' });
    };
    req.onsuccess = function () { done(req.result); };
    req.onerror = function () { done(null); };
  } catch (err) {
    done(null);
  }
}

// The logo of a team (a canvas), or null
function teamLogo(code) {
  return logos.images[code] || null;
}

// Draw a logo picture fitted inside a circle of radius r (keeps its shape)
function drawLogoInCircle(c, img, x, y, r) {
  const k = Math.min((r * 2) / img.width, (r * 2) / img.height);
  const w = img.width * k;
  const h = img.height * k;
  c.drawImage(img, x - w / 2, y - h / 2, w, h);
}

// A picture (from a data URL) -> a small canvas, then done(canvas or null)
function pictureFromDataUrl(url, done) {
  const img = new Image();
  img.onload = function () {
    try {
      const k = Math.min(1, LOGO_MAX / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.width || LOGO_MAX) * k));
      canvas.height = Math.max(1, Math.round((img.height || LOGO_MAX) * k));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      done(canvas);
    } catch (err) {
      done(null);
    }
  };
  img.onerror = function () { done(null); };
  img.src = url;
}

function logosChanged(code) {
  NHL.events.emit('logoChange', { code: code });
}

// At start: the saved logos, then (web server only) assets/logos/
function loadLogos() {
  openLogoStore(function (db) {
    if (!db) return loadAssetLogos();
    try {
      const req = db.transaction(LOGO_DB.STORE, 'readonly').objectStore(LOGO_DB.STORE).getAll();
      req.onsuccess = function () {
        const rows = req.result || [];
        let left = rows.length;
        if (!left) return loadAssetLogos();
        for (const row of rows) {
          pictureFromDataUrl(row.url, function (canvas) {
            if (canvas) {
              logos.images[row.code] = canvas;
              logos.files[row.code] = row.fileName;
            }
            left -= 1;
            if (left === 0) {
              logosChanged('*');
              loadAssetLogos();
            }
          });
        }
      };
      req.onerror = function () { loadAssetLogos(); };
    } catch (err) {
      loadAssetLogos();
    }
  });
}

// assets/logos/<CODE>.png: ONLY when served by a web server (a double-
// clicked page may not read its own files into the 3D view)
function loadAssetLogos() {
  logos.ready = true;
  if (window.NHL27_ONE_FILE) return;   // (the phone file: tools/build-phone.js)
  if (!/^https?:$/.test(window.location.protocol) || !window.fetch) return;
  for (const team of NHL.TEAMS) {
    if (logos.images[team.code]) continue;
    const file = 'assets/logos/' + team.code + '.png';
    window.fetch(file).then(function (res) {
      if (!res.ok) throw new Error('missing');
      return res.blob();
    }).then(function (blob) {
      const reader = new FileReader();
      reader.onload = function () {
        pictureFromDataUrl(reader.result, function (canvas) {
          if (!canvas || logos.images[team.code]) return;
          logos.images[team.code] = canvas;
          logos.files[team.code] = file;
          logosChanged(team.code);
        });
      };
      reader.readAsDataURL(blob);
    }).catch(function () { /* no logo for this team: the badge is used */ });
  }
}

// The player picked a picture for a team. done(ok, message)
function setLogo(code, file, done) {
  const reader = new FileReader();
  reader.onload = function () {
    const url = reader.result;
    pictureFromDataUrl(url, function (canvas) {
      if (!canvas) return done(false, 'Could not read "' + file.name + '" as a picture');
      logos.images[code] = canvas;
      logos.files[code] = file.name;
      logosChanged(code);
      openLogoStore(function (db) {
        if (!db) return done(true, 'Loaded (but this browser can\'t keep it for next time)');
        try {
          const tx = db.transaction(LOGO_DB.STORE, 'readwrite');
          tx.objectStore(LOGO_DB.STORE).put({ code: code, fileName: file.name, url: url });
          tx.oncomplete = function () { done(true, 'Loaded and saved: ' + file.name + ' for ' + code); };
          tx.onerror = function () { done(true, 'Loaded (could not save it for next time)'); };
        } catch (err) {
          done(true, 'Loaded (could not save it for next time)');
        }
      });
    });
  };
  reader.onerror = function () { done(false, 'Could not open the file'); };
  reader.readAsDataURL(file);
}

function removeLogo(code, done) {
  delete logos.images[code];
  delete logos.files[code];
  logosChanged(code);
  openLogoStore(function (db) {
    if (!db) return done && done();
    try {
      const tx = db.transaction(LOGO_DB.STORE, 'readwrite');
      tx.objectStore(LOGO_DB.STORE).delete(code);
      tx.oncomplete = function () { if (done) done(); };
      tx.onerror = function () { if (done) done(); };
    } catch (err) {
      if (done) done();
    }
  });
}

// ---------------------------------------------------------------------
//  THE CUSTOM CONTENT SCREEN (L on the title screen)
// ---------------------------------------------------------------------
const logoMenu = { open: false, panel: null, list: null, note: null };

function buildLogoMenu() {
  const panel = makeEl('div', 'sound-menu');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Custom content');
  panel.tabIndex = -1;
  const box = makeEl('div', 'sound-box');
  panel.appendChild(box);
  box.appendChild(makeEl('h2', '', 'CUSTOM CONTENT'));
  box.appendChild(makeEl('p', 'sound-help',
    'Load a logo picture (PNG, JPG, WEBP or SVG) for any team. It shows on the scoreboard, the team cards, the front of the jerseys and (Sharks) at centre ice. The browser keeps it for next time. Without a logo, a badge with the team\'s code is used. Only use pictures you are allowed to use, and keep this game private.'));
  const sounds = logoMenu.sounds = makeEl('button', '', 'Your own sounds (O)');
  sounds.addEventListener('click', function () { closeLogoMenu(); openSoundMenu(); });
  box.appendChild(sounds);
  logoMenu.note = makeEl('p', 'sound-note', '');
  box.appendChild(logoMenu.note);
  logoMenu.list = makeEl('div', 'logo-grid');
  box.appendChild(logoMenu.list);
  const close = logoMenu.close = makeEl('button', 'sound-close', 'Close (Esc)');
  close.addEventListener('click', closeLogoMenu);
  box.appendChild(close);
  document.getElementById('stage').appendChild(panel);
  logoMenu.panel = panel;
}

// A small preview of a team's badge or logo
function badgePreview(team) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  canvas.className = 'logo-preview';
  const c = canvas.getContext('2d');
  const img = teamLogo(team.code);
  if (img) {
    drawLogoInCircle(c, img, 24, 24, 22);
  } else {
    c.fillStyle = team.secondary;
    c.beginPath(); c.arc(24, 24, 22, 0, Math.PI * 2); c.fill();
    c.fillStyle = team.primary;
    c.beginPath(); c.arc(24, 24, 18, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.font = 'bold 13px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(team.code, 24, 25);
  }
  return canvas;
}

function fillLogoList() {
  const list = logoMenu.list;
  list.textContent = '';
  const teams = [NHL.HOME_TEAM].concat(NHL.RIVALS);
  for (const team of teams) {
    const row = makeEl('div', 'logo-row');
    row.appendChild(badgePreview(team));
    const text = makeEl('div', 'sound-name');
    text.appendChild(makeEl('span', '', team.name));
    text.appendChild(makeEl('small', '', team.code + '  ·  ' + (logos.files[team.code] ? 'LOGO: ' + logos.files[team.code] : 'badge (no logo)')));
    row.appendChild(text);
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.style.display = 'none';
    file.addEventListener('change', function () {
      if (!file.files || !file.files[0]) return;
      logoMenu.note.textContent = 'Loading ' + file.files[0].name + '...';
      setLogo(team.code, file.files[0], function (ok, message) {
        logoMenu.note.textContent = message;
        fillLogoList();
      });
    });
    const load = makeEl('button', '', 'Load logo');
    load.addEventListener('click', function () { file.click(); });
    row.appendChild(load);
    row.appendChild(file);
    if (logos.files[team.code]) {
      const remove = makeEl('button', 'sound-remove', 'Remove');
      remove.addEventListener('click', function () {
        removeLogo(team.code, function () {
          logoMenu.note.textContent = 'Back to the badge for ' + team.name;
          fillLogoList();
        });
      });
      row.appendChild(remove);
    }
    list.appendChild(row);
  }
}

function openLogoMenu() {
  if (!logoMenu.panel) buildLogoMenu();
  logoMenu.note.textContent = '';
  logoMenu.close.textContent = touchWords('Close (Esc)');   // (no key names on a phone)
  logoMenu.sounds.textContent = touchWords('Your own sounds (O)');
  fillLogoList();
  logoMenu.panel.style.display = 'flex';
  logoMenu.open = true;
  releaseAllKeys();
  logoMenu.panel.focus();
  NHL.events.emit('menuSelect');
}

function closeLogoMenu() {
  if (!logoMenu.panel) return;
  logoMenu.panel.style.display = 'none';
  logoMenu.open = false;
  releaseAllKeys();
}

// L opens it on the title screen. While it is open, keys stop here.
window.addEventListener('keydown', function (e) {
  if (logoMenu.open) {
    if ((e.code === 'Escape' || e.code === 'KeyL') && !e.repeat) closeLogoMenu();
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (e.code === 'KeyL' && !e.repeat && game.screen === 'title' && !(typeof soundMenu !== 'undefined' && soundMenu.open)) {
    e.stopImmediatePropagation();
    openLogoMenu();
  }
}, true);

loadLogos();
