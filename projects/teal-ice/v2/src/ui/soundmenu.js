// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/ui/soundmenu.js
// =====================================================================
//  What this file does:
//    The SOUND SETTINGS screen. Press O on the title screen, or while
//    the game is paused. It is a normal web-page panel (HTML) on top of
//    the game, because it needs sliders and a "choose a file" button.
//
//    - Four volume sliders: Master, Music, SFX (game sounds), Crowd.
//      The browser remembers them (synth.js).
//    - The SOUND CHECK list: every sound in the game with its name,
//      a "Play" button to hear it, "Load file" to use your own sound
//      file for it (custom.js), and "Remove" to go back to the sound
//      made by code.
//    Esc, O or the Close button closes it. While it is open, the game
//    ignores the keyboard (so typing doesn't move your skater).
//
//  Provides: soundMenu, openSoundMenu, closeSoundMenu
//  Needs:    audio / SOUNDS / setVolume / playSound / unlockAudio
//            (synth.js), customSounds / setCustomSound /
//            removeCustomSound (custom.js), game, releaseAllKeys (input.js)
// =====================================================================

'use strict';

const soundMenu = {
  open: false,
  panel: null,   // the HTML panel (made the first time it opens)
  list: null,
  note: null,
};

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function buildSoundMenu() {
  const panel = makeEl('div', 'sound-menu');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Sound settings');
  panel.tabIndex = -1;
  const box = makeEl('div', 'sound-box');
  panel.appendChild(box);
  box.appendChild(makeEl('h2', '', 'SOUND SETTINGS'));

  // Volume sliders
  const sliders = makeEl('div', 'sound-sliders');
  [['master', 'Master'], ['music', 'Music'], ['sfx', 'Game sounds (SFX)'], ['crowd', 'Crowd']].forEach(function (s) {
    const row = makeEl('label', 'sound-slider');
    row.appendChild(makeEl('span', '', s[1]));
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.value = String(Math.round(audio.volumes[s[0]] * 100));
    const value = makeEl('b', '', input.value);
    input.addEventListener('input', function () {
      value.textContent = input.value;
      setVolume(s[0], Number(input.value) / 100);
    });
    row.appendChild(input);
    row.appendChild(value);
    sliders.appendChild(row);
  });
  box.appendChild(sliders);

  box.appendChild(makeEl('h3', '', 'SOUND CHECK'));
  box.appendChild(makeEl('p', 'sound-help',
    'Play any sound. "Load file" uses your own sound file (mp3, wav, ogg) instead of the one made by code; the browser keeps it for next time. Only use sounds you are allowed to use.'));
  soundMenu.note = makeEl('p', 'sound-note', '');
  box.appendChild(soundMenu.note);
  soundMenu.list = makeEl('div', 'sound-list');
  box.appendChild(soundMenu.list);

  const close = makeEl('button', 'sound-close', 'Close (Esc)');
  soundMenu.close = close;
  close.addEventListener('click', closeSoundMenu);
  box.appendChild(close);
  document.getElementById('stage').appendChild(panel);
  soundMenu.panel = panel;
}

// One row per sound
function fillSoundList() {
  const list = soundMenu.list;
  list.textContent = '';
  for (const name of Object.keys(SOUNDS)) {
    const info = SOUNDS[name];
    const row = makeEl('div', 'sound-row');
    const text = makeEl('div', 'sound-name');
    text.appendChild(makeEl('span', '', touchWords(info.label || name)));
    const custom = customSounds.files[name];
    text.appendChild(makeEl('small', '', name + '  ·  ' + info.bus.toUpperCase() + '  ·  ' + (custom ? 'YOUR FILE: ' + custom : 'made by code')));
    row.appendChild(text);

    const play = makeEl('button', '', 'Play');
    play.addEventListener('click', function () {
      unlockAudio();
      const opts = Object.assign({}, info.test || {});
      if (info.loop) opts.length = opts.length || 3;
      const h = playSound(name, opts);
      // loops play for 3 seconds in the sound check
      if (h && h.stop && info.loop) setTimeout(function () { h.stop(); }, 3000);
      if (!h) soundMenu.note.textContent = audio.muted ? touchWords('Sound is off (press M in the game to turn it on).') : 'Wait a moment and try again.';
    });
    row.appendChild(play);

    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'audio/*';
    file.style.display = 'none';
    file.addEventListener('change', function () {
      if (!file.files || !file.files[0]) return;
      soundMenu.note.textContent = 'Loading ' + file.files[0].name + '...';
      setCustomSound(name, file.files[0], function (ok, message) {
        soundMenu.note.textContent = message;
        fillSoundList();
      });
    });
    const load = makeEl('button', '', 'Load file');
    load.addEventListener('click', function () { unlockAudio(); file.click(); });
    row.appendChild(load);
    row.appendChild(file);

    if (custom) {
      const remove = makeEl('button', 'sound-remove', 'Remove');
      remove.addEventListener('click', function () {
        removeCustomSound(name, function () {
          soundMenu.note.textContent = 'Back to the sound made by code: ' + (info.label || name);
          fillSoundList();
        });
      });
      row.appendChild(remove);
    }
    list.appendChild(row);
  }
}

function openSoundMenu() {
  unlockAudio();
  if (!soundMenu.panel) buildSoundMenu();
  // sliders may have changed since last time
  const inputs = soundMenu.panel.querySelectorAll('.sound-slider input');
  ['master', 'music', 'sfx', 'crowd'].forEach(function (k, i) {
    inputs[i].value = String(Math.round(audio.volumes[k] * 100));
    inputs[i].nextSibling.textContent = inputs[i].value;
  });
  soundMenu.note.textContent = '';
  soundMenu.close.textContent = touchWords('Close (Esc)');   // (no key names on a phone)
  fillSoundList();
  soundMenu.panel.style.display = 'flex';
  soundMenu.open = true;
  releaseAllKeys();
  soundMenu.panel.focus();
}

function closeSoundMenu() {
  if (!soundMenu.panel) return;
  soundMenu.panel.style.display = 'none';
  soundMenu.open = false;
  releaseAllKeys();
}

// O opens it (title screen, or a paused match). While it is open, keys
// are stopped here, before the game's own keyboard code sees them.
window.addEventListener('keydown', function (e) {
  if (soundMenu.open) {
    if ((e.code === 'Escape' || e.code === 'KeyO') && !e.repeat) closeSoundMenu();
    const typing = e.target && e.target.tagName === 'INPUT';
    if (!typing || e.code === 'Escape') e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (e.code === 'KeyO' && !e.repeat && (game.screen === 'title' || (game.screen === 'play' && game.paused))) {
    e.stopImmediatePropagation();
    openSoundMenu();
  }
}, true);   // "true" = this runs first, before the game's keyboard code
