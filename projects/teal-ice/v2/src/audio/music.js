// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/audio/music.js
// =====================================================================
//  What this file does:
//    The MUSIC of the arena. All tunes are ORIGINAL (written for this
//    game) and played by instruments made from maths:
//
//    - THE ARENA ORGAN. A real "tonewheel" organ mixes a note with its
//      overtones (2x, 3x, 4x, 6x, 8x the pitch: the "drawbars") and
//      plays through a spinning speaker that makes it wobble. organNote()
//      does the same with sine waves and a wobble ("tremolo").
//      Short organ JINGLES play during stoppages (some faceoffs, the end
//      of a period).
//    - THE GOAL HORN: a huge, buzzy ship-horn chord, about 3 seconds.
//    - THE SHARKS GOAL SONG: after the horn, a short, bouncy tune with
//      drums, bass and a lead melody. It fades out when the puck drops.
//    - The rival's goal: two sad organ notes.
//    - MENU MUSIC: a relaxed loop on the title and team-select screens.
//
//    Notes are written as MIDI numbers (60 = middle C, 61 = C#, ...,
//    72 = the C one octave up), lengths in beats.
//
//  Provides: MUSIC, midiToHz, organNote, playJingle, updateMusic
//  Needs:    synth.js, game, NHL.events
// =====================================================================

'use strict';

const MUSIC = {
  ORGAN_VOLUME: 0.16,
  JINGLE_CHANCE: 0.55,    // chance of a jingle at a faceoff
  GOAL_SONG_DELAY: 1.6,   // seconds after the horn starts
  MENU_TEMPO: 100,        // beats per minute
};

function midiToHz(n) {
  return 440 * Math.pow(2, (n - 69) / 12);
}

// One organ note. drawbars = how loud each overtone is.
function organNote(m, to, t, midi, dur, vol) {
  const f = midiToHz(midi);
  const out = m.ctx.createGain();
  envelope(out.gain, t, 0.012, Math.max(0, dur - 0.06), 0.06, vol);
  // the spinning speaker: a wobble in volume (about 6 times a second)
  const wob = m.ctx.createGain();
  wob.gain.value = 0.85;
  const lfo = m.ctx.createOscillator();
  lfo.frequency.value = 6.2;
  const depth = m.ctx.createGain();
  depth.gain.value = 0.15;
  lfo.connect(depth);
  depth.connect(wob.gain);
  wob.connect(out);
  out.connect(typeof to === 'string' ? m[to] : to);
  const drawbars = [[0.5, 0.35], [1, 1], [2, 0.75], [3, 0.45], [4, 0.35], [6, 0.18], [8, 0.12]];
  for (const d of drawbars) {
    const osc = m.ctx.createOscillator();
    osc.frequency.value = f * d[0];
    const g = m.ctx.createGain();
    g.gain.value = d[1] * 0.22;
    osc.connect(g);
    g.connect(wob);
    osc.start(t);
    osc.stop(t + dur + 0.1);
  }
  lfo.start(t);
  lfo.stop(t + dur + 0.1);
  // the organ's little "key click"
  mixNoise(m, out, 'bandpass', 2500, t, 0.012, 0.3, 2);
}

// A tune: notes = [[midi or [chord], beats], ...]; 0 = a rest
function playTune(m, to, t, notes, tempo, vol) {
  const beat = 60 / tempo;
  let at = t;
  for (const n of notes) {
    const dur = n[1] * beat;
    const keys = Array.isArray(n[0]) ? n[0] : [n[0]];
    for (const k of keys) if (k) organNote(m, to, at, k, dur * 0.92, vol / Math.sqrt(keys.length));
    at += dur;
  }
  return at - t;
}

// ---------------------------------------------------------------------
//  ORIGINAL ORGAN JINGLES
// ---------------------------------------------------------------------
const JINGLES = [
  // "Climb": up and up, then a sting
  { tempo: 150, notes: [[60, 0.5], [64, 0.5], [67, 0.5], [72, 1], [71, 0.5], [[72, 76, 79], 1.5]] },
  // "Clap-along": leaves gaps for the crowd to clap
  { tempo: 132, notes: [[67, 0.5], [67, 0.5], [70, 1], [0, 1], [67, 0.5], [67, 0.5], [[65, 70], 1]] },
  // "Sneaky": creeping up a chromatic line
  { tempo: 140, notes: [[62, 0.5], [63, 0.5], [64, 0.5], [67, 0.5], [66, 0.5], [67, 0.5], [[62, 67, 71], 1.5]] },
  // "Stomp": low and heavy
  { tempo: 120, notes: [[[48, 55], 0.75], [[48, 55], 0.75], [[51, 58], 0.5], [[53, 60], 1.5]] },
];
JINGLES.forEach(function (j, i) {
  registerSound('organ_' + (i + 1), {
    bus: 'music', label: 'Organ jingle ' + (i + 1), gap: 3,
    make: function (m, t) { return playTune(m, 'music', t, j.notes, j.tempo, MUSIC.ORGAN_VOLUME); },
  });
});
registerSound('organ_period', {
  bus: 'music', label: 'Organ: end of period', gap: 3,
  make: function (m, t) {
    return playTune(m, 'music', t, [[[60, 64, 67], 1], [[62, 65, 69], 1], [[64, 67, 72], 1], [[65, 69, 74], 0.5], [[67, 71, 76], 2]], 112, MUSIC.ORGAN_VOLUME);
  },
});

// ---------------------------------------------------------------------
//  GOAL HORN, GOAL SONG, RIVAL GOAL
// ---------------------------------------------------------------------
registerSound('goal_horn', {
  bus: 'music', label: 'Goal horn (Sharks goal)', gap: 2,
  make: function (m, t) {
    // a deep E-flat chord of buzzy waves, slightly out of tune with each other
    const lp = m.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.exponentialRampToValueAtTime(1300, t + 0.25);   // the horn "opens up"
    const g = mixGain(m, 0, 'music');
    lp.connect(g);
    envelope(g.gain, t, 0.09, 2.7, 0.4, 0.5);
    for (const f of [77.8, 155.6, 196.0, 233.1, 311.1]) {
      for (const detune of [-9, 0, 8]) {
        const osc = m.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        osc.detune.value = detune;
        const v = m.ctx.createGain();
        v.gain.value = f < 100 ? 0.16 : 0.09;
        osc.connect(v);
        v.connect(lp);
        osc.start(t);
        osc.stop(t + 3.3);
      }
    }
  },
});

// Drums for the goal song (made from maths too)
function kick(m, to, t, vol) {
  mixTone(m, to, 'sine', 140, t, 0.22, vol, 45);
}
function snare(m, to, t, vol) {
  mixNoise(m, to, 'highpass', 1800, t, 0.14, vol * 0.7);
  mixTone(m, to, 'triangle', 220, t, 0.08, vol * 0.4, 160);
}
function hat(m, to, t, vol) {
  mixNoise(m, to, 'highpass', 7000, t, 0.03, vol * 0.4);
}

// The Sharks goal song: an original, bouncy 8-bar tune at 150 beats per minute
const GOAL_SONG = {
  tempo: 150,
  // lead melody: [midi, beats]
  lead: [[76, 1], [79, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [74, 1],
    [76, 1], [79, 0.5], [76, 0.5], [81, 0.5], [79, 0.5], [76, 1],
    [72, 0.5], [74, 0.5], [76, 0.5], [79, 0.5], [81, 1], [79, 1],
    [76, 0.5], [74, 0.5], [72, 0.5], [74, 0.5], [72, 2]],
  // chords, one per bar (4 beats): C, G, Am, F, C, G, F-G, C
  bass: [48, 43, 45, 41, 48, 43, 41, 48],
};
registerSound('goal_song', {
  bus: 'music', label: 'Sharks goal song (original)', gap: 3,
  make: function (m, t) {
    const S = GOAL_SONG;
    const beat = 60 / S.tempo;
    const out = mixGain(m, 0.72, 'music');
    // drums: kick on 1 and 3, snare on 2 and 4, hi-hat on every half beat
    for (let b = 0; b < 32; b++) {
      const at = t + b * beat;
      if (b % 2 === 0) kick(m, out, at, 0.42);
      else snare(m, out, at, 0.32);
      hat(m, out, at, 0.18);
      hat(m, out, at + beat / 2, 0.12);
      if (b % 4 === 3) { crowdClaps(m, out, at, 0, 0.8, true); }   // the crowd claps along
    }
    // bass: a bouncing root note, an octave jump in the middle of each beat
    S.bass.forEach(function (root, bar) {
      for (let b = 0; b < 4; b++) {
        const at = t + (bar * 4 + b) * beat;
        mixTone(m, out, 'sawtooth', midiToHz(root), at, beat * 0.45, 0.13);
        mixTone(m, out, 'sawtooth', midiToHz(root + 12), at + beat / 2, beat * 0.4, 0.09);
      }
    });
    // lead: a bright square-wave synth, doubled by the organ
    let at = t;
    for (const n of S.lead) {
      const dur = n[1] * beat;
      mixTone(m, out, 'square', midiToHz(n[0]), at, dur * 0.85, 0.07);
      organNote(m, out, at, n[0] - 12, dur * 0.85, 0.06);
      at += dur;
    }
    return { gain: out, stop: function (when) { out.gain.setTargetAtTime(0, when || m.ctx.currentTime, 0.4); } };
  },
});
registerSound('rival_goal', {
  bus: 'music', label: 'Rival goal (sad organ)', gap: 2,
  make: function (m, t) {
    organNote(m, 'music', t, 67, 0.32, 0.13);
    organNote(m, 'music', t + 0.34, 62, 0.7, 0.13);
  },
});

// ---------------------------------------------------------------------
//  MENU MUSIC (an original, relaxed loop: 8 bars at 100 beats per minute)
// ---------------------------------------------------------------------
const MENU_SONG = {
  chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]],   // Am F C G Am F Dm E
  melody: [[76, 1.5], [74, 0.5], [72, 2], [0, 2], [72, 1], [74, 1], [76, 1], [79, 1], [74, 3], [0, 1],
    [76, 1.5], [74, 0.5], [72, 2], [0, 1], [69, 1], [72, 1], [71, 1], [69, 1], [68, 4]],
};
const MENU_LOOP_BEATS = 32;
registerSound('menu_music', {
  bus: 'music', label: 'Menu music (loop, original)', loop: true, gap: 5,
  make: function (m, t) {
    const beat = 60 / MUSIC.MENU_TEMPO;
    const out = mixGain(m, 0.6, 'music');
    MENU_SONG.chords.forEach(function (chord, bar) {
      const at = t + bar * 4 * beat;
      // soft pad: two detuned triangle waves per note, slow swell
      for (const k of chord) {
        for (const d of [-5, 5]) {
          const osc = m.ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = midiToHz(k);
          osc.detune.value = d;
          const g = m.ctx.createGain();
          envelope(g.gain, at, 0.6, 4 * beat - 1.0, 0.4, 0.035);
          osc.connect(g);
          g.connect(out);
          osc.start(at);
          osc.stop(at + 4 * beat + 0.1);
        }
      }
      // bass on beats 1 and 3, a soft kick and a shaker
      for (let b = 0; b < 4; b++) {
        const bt = at + b * beat;
        if (b % 2 === 0) {
          mixTone(m, out, 'sine', midiToHz(chord[0] - 12), bt, beat * 1.6, 0.16);
          kick(m, out, bt, 0.22);
        }
        hat(m, out, bt + beat / 2, 0.1);
      }
    });
    let at = t;
    for (const n of MENU_SONG.melody) {
      const dur = n[1] * beat;
      if (n[0]) mixTone(m, out, 'triangle', midiToHz(n[0]), at, dur * 0.9, 0.07);
      at += dur;
    }
    return { gain: out, length: MENU_LOOP_BEATS * beat, stop: function (when) { out.gain.setTargetAtTime(0, when || m.ctx.currentTime, 0.3); } };
  },
});

// ---------------------------------------------------------------------
//  EVERY FRAME: menu music on menus, off in the game
// ---------------------------------------------------------------------
const musicState = {
  menuParts: [],       // the menu loop rounds that are playing or about to play
  menuNextAt: 0,       // when the next round must start (seconds, audio clock)
  menuCustom: null,    // your own menu music file (it loops by itself)
  goalSong: null,
};

function updateMusic() {
  if (!soundReady()) return;
  const now = audio.ctx.currentTime;
  const onMenu = game.screen === 'title' || game.screen === 'select' || game.screen === 'credits';
  if (onMenu) {
    if (musicState.menuCustom) return;
    // Start the loop, or schedule the next round half a second before this one ends
    if (musicState.menuParts.length === 0 || now > musicState.menuNextAt - 0.5) {
      const startAt = musicState.menuParts.length ? musicState.menuNextAt : now + 0.1;
      const round = playSound('menu_music', null, Math.max(0, startAt - now));
      if (!round) return;   // not allowed right now: try again next frame
      if (round.custom) {
        musicState.menuCustom = round;
        return;
      }
      musicState.menuParts.push(round);
      musicState.menuNextAt = startAt + round.length;
      if (musicState.menuParts.length > 2) musicState.menuParts.shift();   // finished long ago
    }
  } else if (musicState.menuParts.length || musicState.menuCustom) {
    for (const round of musicState.menuParts) round.stop(now);
    if (musicState.menuCustom) musicState.menuCustom.stop(now + 0.3);
    musicState.menuParts = [];
    musicState.menuCustom = null;
  }
}

// ---------------------------------------------------------------------
//  WHICH EVENT PLAYS WHICH MUSIC
// ---------------------------------------------------------------------
NHL.events.on('goal', function (e) {
  if (e.team === 0) {
    playSound('goal_horn');
    musicState.goalSong = playSound('goal_song', null, MUSIC.GOAL_SONG_DELAY);
  } else {
    playSound('rival_goal', null, 0.2);
  }
});
// The puck drops: the goal song fades out (like a real arena DJ)
NHL.events.on('puckDrop', function () {
  if (musicState.goalSong && musicState.goalSong.stop) {
    try { musicState.goalSong.stop(audio.ctx.currentTime + 0.1); } catch (err) { /* ignore */ }
  }
  musicState.goalSong = null;
});
// Organ during stoppages: some faceoffs (not right after a goal: the song is on)
NHL.events.on('faceoff', function () {
  if (musicState.goalSong) return;
  if (Math.random() > MUSIC.JINGLE_CHANCE) return;
  playSound('organ_' + (1 + Math.floor(Math.random() * JINGLES.length)), null, 0.15);
});
NHL.events.on('periodEnd', function () { playSound('organ_period', null, 1.4); });
