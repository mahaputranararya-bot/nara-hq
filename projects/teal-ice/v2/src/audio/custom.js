// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/audio/custom.js
// =====================================================================
//  What this file does:
//    YOUR OWN SOUNDS. Every sound in the game has a name (like
//    'goal_horn' or 'crowd_roar', see the sound settings: O on the
//    title screen). You can load a sound file (mp3, wav, ogg, m4a) for
//    any name, and it plays instead of the one made by code.
//
//    TWO WAYS
//    1. In the game: sound settings -> "Load file" next to the sound.
//       The file is kept in the browser's own storage ("IndexedDB"), so
//       it is still there next time, even after double-clicking
//       index.html again. "Remove" goes back to the made-by-code sound.
//    2. Only if the game runs from a small web server (not
//       double-clicked): put the file in assets/sounds/ named after the
//       sound, e.g. assets/sounds/goal_horn.mp3. (A double-clicked page
//       is not allowed to read files by itself, so this way is skipped
//       then, and nothing breaks.)
//
//    Only use sounds you are allowed to use (your own recordings, or
//    free ones with a licence that allows it).
//
//  Provides: customSounds, loadCustomSounds, setCustomSound,
//            removeCustomSound
//  Needs:    audio / SOUNDS (synth.js), NHL.events ('audioStart')
// =====================================================================

'use strict';

const CUSTOM_DB = { NAME: 'nhl27-firas-sounds', STORE: 'sounds', VERSION: 1 };

const customSounds = {
  files: {},      // name -> original file name (to show in the settings)
  ready: false,   // the saved sounds have been loaded
  note: '',       // the last message for the settings screen
};

// Open the browser's storage. Calls done(db) or done(null) if it can't.
function openSoundStore(done) {
  try {
    if (!window.indexedDB) return done(null);
    const req = window.indexedDB.open(CUSTOM_DB.NAME, CUSTOM_DB.VERSION);
    req.onupgradeneeded = function () {
      req.result.createObjectStore(CUSTOM_DB.STORE, { keyPath: 'name' });
    };
    req.onsuccess = function () { done(req.result); };
    req.onerror = function () { done(null); };
  } catch (err) {
    done(null);
  }
}

// Turn file bytes into a playable sound. Calls done(buffer) or done(null).
function decodeSound(bytes, done) {
  try {
    // decodeAudioData "uses up" the bytes, so give it a copy
    const copy = bytes.slice(0);
    const p = audio.ctx.decodeAudioData(copy, function (buf) { done(buf); }, function () { done(null); });
    if (p && p.catch) p.catch(function () { /* handled by the error callback */ });
  } catch (err) {
    done(null);
  }
}

// When the sound system starts: load the saved sounds, then (web server only) assets/sounds/
function loadCustomSounds() {
  openSoundStore(function (db) {
    if (!db) return loadAssetSounds();
    try {
      const req = db.transaction(CUSTOM_DB.STORE, 'readonly').objectStore(CUSTOM_DB.STORE).getAll();
      req.onsuccess = function () {
        const rows = req.result || [];
        let left = rows.length;
        if (!left) return loadAssetSounds();
        for (const row of rows) {
          decodeSound(row.bytes, function (buf) {
            if (buf && SOUNDS[row.name]) {
              audio.custom[row.name] = buf;
              customSounds.files[row.name] = row.fileName;
            }
            left -= 1;
            if (left === 0) loadAssetSounds();
          });
        }
      };
      req.onerror = function () { loadAssetSounds(); };
    } catch (err) {
      loadAssetSounds();
    }
  });
}

// assets/sounds/<name>.mp3 (or .ogg / .wav): ONLY when served by a web server
function loadAssetSounds() {
  customSounds.ready = true;
  if (window.NHL27_ONE_FILE) return;   // (the phone file: tools/build-phone.js)
  if (!/^https?:$/.test(window.location.protocol) || !window.fetch) return;
  for (const name of Object.keys(SOUNDS)) {
    if (audio.custom[name]) continue;   // a file loaded in the game wins
    tryAssetSound(name, ['mp3', 'ogg', 'wav']);
  }
}

function tryAssetSound(name, types) {
  if (!types.length) return;
  const file = 'assets/sounds/' + name + '.' + types[0];
  window.fetch(file).then(function (res) {
    if (!res.ok) throw new Error('missing');
    return res.arrayBuffer();
  }).then(function (bytes) {
    decodeSound(bytes, function (buf) {
      if (buf) {
        audio.custom[name] = buf;
        customSounds.files[name] = file;
      }
    });
  }).catch(function () {
    tryAssetSound(name, types.slice(1));
  });
}

// Load a file the player picked for a sound name. done(ok, message)
function setCustomSound(name, file, done) {
  if (!audio.ctx || !SOUNDS[name]) return done(false, touchWords('Press any key first (sound is still off)'));
  const reader = new FileReader();
  reader.onload = function () {
    const bytes = reader.result;
    decodeSound(bytes, function (buf) {
      if (!buf) return done(false, 'Could not read "' + file.name + '" as a sound');
      audio.custom[name] = buf;
      customSounds.files[name] = file.name;
      openSoundStore(function (db) {
        if (!db) return done(true, 'Loaded (but this browser can\'t keep it for next time)');
        try {
          const tx = db.transaction(CUSTOM_DB.STORE, 'readwrite');
          tx.objectStore(CUSTOM_DB.STORE).put({ name: name, fileName: file.name, bytes: bytes });
          tx.oncomplete = function () { done(true, 'Loaded and saved: ' + file.name); };
          tx.onerror = function () { done(true, 'Loaded (could not save it for next time)'); };
        } catch (err) {
          done(true, 'Loaded (could not save it for next time)');
        }
      });
    });
  };
  reader.onerror = function () { done(false, 'Could not open the file'); };
  reader.readAsArrayBuffer(file);
}

// Go back to the made-by-code sound
function removeCustomSound(name, done) {
  delete audio.custom[name];
  delete customSounds.files[name];
  openSoundStore(function (db) {
    if (!db) return done && done();
    try {
      const tx = db.transaction(CUSTOM_DB.STORE, 'readwrite');
      tx.objectStore(CUSTOM_DB.STORE).delete(name);
      tx.oncomplete = function () { if (done) done(); };
      tx.onerror = function () { if (done) done(); };
    } catch (err) {
      if (done) done();
    }
  });
}

NHL.events.on('audioStart', loadCustomSounds);
