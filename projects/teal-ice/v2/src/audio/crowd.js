// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/audio/crowd.js
// =====================================================================
//  What this file does:
//    The CROWD you hear (the crowd you see is in render3d/crowd.js).
//
//    HOW A CROWD IS MADE FROM MATHS
//    One person shouting "aah" is a buzzy sound (the voice) shaped by
//    the mouth into a vowel. The mouth works like two filters that let
//    certain pitches through ("formants": for "aah" about 750 and 1200
//    Hz, for "ooh" about 350 and 800). A crowd is many voices at slightly
//    different pitches, plus breath noise. So crowdVoice() mixes a few
//    detuned buzzy waves and noise, and sends them through the two vowel
//    filters. Good, but it's maths: you can load real recordings instead
//    (sound settings, O on the title screen).
//
//    WHAT YOU HEAR
//      - an always-on MURMUR that gets louder when the game gets
//        exciting (shots, breakaways) and calms down again;
//      - a big ROAR when the Sharks score; quieter BOOS when the rival
//        scores; an "OHHH" groan when the rival goalie saves a Sharks
//        shot; a gasp when the puck rings off a post;
//      - now and then the "LET'S GO SHARKS!" chant with claps;
//      - applause at the end of a period, and a long roar when the
//        Sharks win.
//
//  Provides: CROWD_SOUND, crowdSound, crowdVoice, crowdClaps,
//            updateCrowdSound, updateAudio
//  Needs:    synth.js, sfx.js (updateSfx), game, clamp, NHL.events,
//            breakawayAmount (render3d/camera.js, if loaded)
// =====================================================================

'use strict';

const CROWD_SOUND = {
  MURMUR: 0.1,           // murmur volume when calm...
  MURMUR_EXCITED: 0.34,  // ...and when excited
  CALM_DOWN: 0.25,       // how fast excitement fades (per second)
  CHANT_EVERY: [28, 50], // seconds between chants (random in this range)
};

// The vowels a crowd shouts: [first filter Hz, second filter Hz]
const VOWELS = {
  ah: [760, 1220],
  oh: [480, 860],
  ooh: [340, 760],
  eh: [560, 1750],
  ee: [320, 2300],
};

const crowdSound = {
  murmur: null,          // the playing murmur loop
  excitement: 0,         // 0 = calm, 1 = very excited
  chantTimer: 35,
  lastGoalSong: -99,
};

// Many voices shouting one vowel.
//   to: bus name or node, t: start, dur: length, vowel: 'ah'..., loud: 0..1,
//   pitch: middle voice pitch (Hz), glide: vowel filter multiplier at the end (1 = none)
function crowdVoice(m, to, t, dur, vowel, loud, pitch, glide) {
  const f = VOWELS[vowel] || VOWELS.ah;
  const out = m.ctx.createGain();
  out.gain.value = 1;
  out.connect(typeof to === 'string' ? m[to] : to);
  const env = m.ctx.createGain();
  const attack = Math.min(0.25, dur * 0.3);
  envelope(env.gain, t, attack, Math.max(0, dur - attack - dur * 0.35), dur * 0.35, loud);
  env.connect(out);
  // the two vowel filters
  const formants = [];
  for (let k = 0; k < 2; k++) {
    const band = m.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(f[k], t);
    if (glide && glide !== 1) band.frequency.exponentialRampToValueAtTime(f[k] * glide, t + dur);
    band.Q.value = k === 0 ? 4 : 6;
    const g = m.ctx.createGain();
    g.gain.value = k === 0 ? 1 : 0.55;
    band.connect(g);
    g.connect(env);
    formants.push(band);
  }
  // the voices: detuned buzzy waves...
  const voices = 6;
  for (let i = 0; i < voices; i++) {
    const osc = m.ctx.createOscillator();
    osc.type = 'sawtooth';
    const p = pitch * (0.8 + Math.random() * 0.45);
    osc.frequency.setValueAtTime(p, t);
    osc.frequency.linearRampToValueAtTime(p * (glide && glide < 1 ? 0.85 : 1.03), t + dur);
    const g = m.ctx.createGain();
    g.gain.value = 0.05;
    osc.connect(g);
    for (const band of formants) g.connect(band);
    osc.start(t + Math.random() * 0.06);
    osc.stop(t + dur + 0.1);
  }
  // ...and breath noise
  const src = m.ctx.createBufferSource();
  src.buffer = m.noise;
  src.loop = true;
  const ng = m.ctx.createGain();
  ng.gain.value = 0.6;
  src.connect(ng);
  for (const band of formants) ng.connect(band);
  src.start(t, Math.random());
  src.stop(t + dur + 0.1);
  return out;
}

// Lots of hands clapping. together = true: everyone on the same beat
// (a short clap with a little spread); false: applause (random claps).
function crowdClaps(m, to, t, dur, loud, together) {
  const count = together ? 7 : Math.floor(dur * 45);
  for (let i = 0; i < count; i++) {
    const at = together ? t + (Math.random() - 0.5) * 0.03 : t + Math.random() * dur;
    const fade = together ? 1 : 1 - (at - t) / dur * 0.6;
    mixNoise(m, to, 'bandpass', 1200 + Math.random() * 1400, at, 0.035 + Math.random() * 0.03,
      loud * fade * (together ? 0.22 : 0.09), 1.1);
  }
}

// ---------------------------------------------------------------------
//  THE CROWD SOUNDS (in the sound list, so you can replace them)
// ---------------------------------------------------------------------
registerSound('crowd_murmur', {
  bus: 'crowd', label: 'Crowd murmur (loop)', loop: true, test: { level: 1, length: 3 },
  make: function (m, t, o) {
    // three bands of breathy noise, each swelling slowly at its own pace (people talking)
    const out = m.ctx.createGain();
    out.gain.value = o.level === undefined ? CROWD_SOUND.MURMUR : CROWD_SOUND.MURMUR * o.level * 2;
    out.connect(m.crowd);
    const stops = [];
    [[320, 1.4, 0.13], [720, 1.6, 0.37], [1500, 1.2, 0.23]].forEach(function (b) {
      const src = m.ctx.createBufferSource();
      src.buffer = m.noise;
      src.loop = true;
      const band = m.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = b[0];
      band.Q.value = b[1];
      const g = m.ctx.createGain();
      g.gain.value = 0.7;
      const lfo = m.ctx.createOscillator();
      lfo.frequency.value = b[2];
      const depth = m.ctx.createGain();
      depth.gain.value = 0.3;
      lfo.connect(depth);
      depth.connect(g.gain);
      src.connect(band);
      band.connect(g);
      g.connect(out);
      src.start(t, Math.random());
      lfo.start(t);
      if (o.length) {
        src.stop(t + o.length);
        lfo.stop(t + o.length);
      }
      stops.push(src, lfo);
    });
    return { gain: out, stop: function (at) { for (const s of stops) { try { s.stop(at || 0); } catch (err) { /* done */ } } } };
  },
});
registerSound('crowd_roar', {
  bus: 'crowd', label: 'Crowd roar (Sharks goal)', gap: 1,
  make: function (m, t) {
    crowdVoice(m, 'crowd', t, 4.2, 'ah', 0.85, 230, 1.08);
    crowdVoice(m, 'crowd', t + 0.15, 3.6, 'eh', 0.5, 280, 1.05);
    crowdVoice(m, 'crowd', t + 0.3, 3.4, 'ee', 0.25, 330);
    mixNoise(m, 'crowd', 'bandpass', 1000, t, 4.2, 0.32, 0.5);   // the wall of noise
    crowdClaps(m, 'crowd', t + 0.4, 3.5, 0.9, false);
    // a few people whistling "whoo!"
    for (let i = 0; i < 4; i++) {
      const at = t + 0.3 + Math.random() * 2;
      mixTone(m, 'crowd', 'sine', 900 + Math.random() * 400, at, 0.5, 0.03, 1500 + Math.random() * 500);
    }
  },
});
registerSound('crowd_boo', {
  bus: 'crowd', label: 'Crowd boos (rival goal)', gap: 1,
  make: function (m, t) {
    crowdVoice(m, 'crowd', t, 2.2, 'ooh', 0.22, 130, 0.93);
    crowdVoice(m, 'crowd', t + 0.2, 1.8, 'oh', 0.14, 150, 0.9);
  },
});
registerSound('crowd_groan', {
  bus: 'crowd', label: 'Crowd groan (big save)', gap: 1,
  make: function (m, t) {
    crowdVoice(m, 'crowd', t, 1.3, 'oh', 0.3, 200, 0.8);
  },
});
registerSound('crowd_gasp', {
  bus: 'crowd', label: 'Crowd gasp (post!)', gap: 1,
  make: function (m, t) {
    crowdVoice(m, 'crowd', t, 1.1, 'ooh', 0.32, 260, 0.82);
  },
});
registerSound('crowd_ooh', {
  bus: 'crowd', label: 'Crowd "ooh" (big hit)', gap: 1.2,
  make: function (m, t) {
    crowdVoice(m, 'crowd', t, 0.9, 'oh', 0.3, 200, 0.75);
  },
});
registerSound('crowd_chant', {
  bus: 'crowd', label: 'Chant: "Let\'s go Sharks!" + claps', gap: 6,
  make: function (m, t) {
    // LET'S (eh) - GO (oh) - SHARKS (ah) ... clap clap, twice
    for (let r = 0; r < 2; r++) {
      const s = t + r * 1.9;
      crowdVoice(m, 'crowd', s, 0.22, 'eh', 0.26, 200);
      crowdVoice(m, 'crowd', s + 0.32, 0.26, 'oh', 0.28, 190);
      crowdVoice(m, 'crowd', s + 0.66, 0.42, 'ah', 0.32, 210);
      crowdClaps(m, 'crowd', s + 1.22, 0, 1, true);
      crowdClaps(m, 'crowd', s + 1.5, 0, 1, true);
    }
  },
});
registerSound('crowd_applause', {
  bus: 'crowd', label: 'Applause (end of period)', gap: 2,
  make: function (m, t) {
    crowdClaps(m, 'crowd', t, 3, 1, false);
    crowdVoice(m, 'crowd', t, 2.5, 'ah', 0.12, 220);
  },
});

// ---------------------------------------------------------------------
//  EVERY FRAME
// ---------------------------------------------------------------------
function excite(amount) {
  crowdSound.excitement = Math.min(1.2, Math.max(crowdSound.excitement, 0) + amount);
}

function updateCrowdSound(dt) {
  const inGame = game.screen === 'play' || game.screen === 'end';
  if (!soundReady() || !inGame) {
    if (crowdSound.murmur) {
      crowdSound.murmur.stop();
      crowdSound.murmur = null;
    }
    return;
  }
  if (!crowdSound.murmur) crowdSound.murmur = playSound('crowd_murmur', {});
  // A breakaway lifts the crowd (the Sharks' more than the rival's)
  const carrier = game.puck && game.puck.carrier;
  if (carrier && typeof breakawayAmount === 'function' && !game.paused) {
    const rush = breakawayAmount();
    if (rush > 0) excite((carrier.team === 0 ? 0.6 : 0.25) * rush * dt * 2);
  }
  if (!game.paused) crowdSound.excitement = Math.max(0, crowdSound.excitement - CROWD_SOUND.CALM_DOWN * dt);
  const level = clamp(crowdSound.excitement, 0, 1);
  const m = crowdSound.murmur;
  if (m && m.gain) {
    const target = m.custom ? 0.5 + level * 0.5 : lerp(CROWD_SOUND.MURMUR, CROWD_SOUND.MURMUR_EXCITED, level);
    m.gain.gain.setTargetAtTime(game.paused ? target * 0.5 : target, audio.ctx.currentTime, 0.25);
  }
  // Now and then: the chant
  if (game.screen === 'play' && game.phase === 'live' && !game.paused) {
    crowdSound.chantTimer -= dt;
    if (crowdSound.chantTimer <= 0 && crowdSound.excitement < 0.6) {
      const r = CROWD_SOUND.CHANT_EVERY;
      crowdSound.chantTimer = r[0] + Math.random() * (r[1] - r[0]);
      playSound('crowd_chant');
    }
  }
}

// Called every frame by main.js: everything in the sound system that follows the game
function updateAudio(dt) {
  try {
    updateSfx(dt);
    updateCrowdSound(dt);
    if (typeof updateMusic === 'function') updateMusic(dt);
  } catch (err) { /* never stop the game for a sound */ }
}

// ---------------------------------------------------------------------
//  WHICH EVENT EXCITES THE CROWD
// ---------------------------------------------------------------------
NHL.events.on('shot', function (e) {
  if (e.team === 0) excite(0.18 + e.power * 0.15);
  else excite(0.06);
});
NHL.events.on('save', function (e) {
  // the rival's goalie (team 1) stopped a Sharks shot: "ohhh"
  if (e.team === 1 && e.speed > 20) playSound('crowd_groan', null, 0.1);
});
NHL.events.on('bodyCheck', function (e) {
  // A big hit: "OOOH!" (louder cheering when a Shark makes it)
  if (e.power > 0.35) playSound('crowd_ooh', null, 0.08);
  excite(e.hitter && e.hitter.team === 0 ? 0.25 : 0.1);
});
NHL.events.on('post', function (e) {
  if (e.impact > 10.4) playSound('crowd_gasp', null, 0.12);
});
NHL.events.on('goal', function (e) {
  if (e.team === 0) {
    crowdSound.excitement = 1.2;
    playSound('crowd_roar', null, 0.08);
  } else {
    crowdSound.excitement = 0;
    playSound('crowd_boo', null, 0.4);
  }
});
NHL.events.on('periodEnd', function () { playSound('crowd_applause', null, 0.3); });
NHL.events.on('gameEnd', function (e) {
  if (e.winner === 0) {
    crowdSound.excitement = 1.2;
    playSound('crowd_roar', null, 0.3);
  }
});
NHL.events.on('gameStart', function () {
  crowdSound.excitement = 0.3;
  crowdSound.chantTimer = 20 + Math.random() * 15;
});
