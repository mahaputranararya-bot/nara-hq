// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/audio/sfx.js
// =====================================================================
//  What this file does:
//    The GAME SOUNDS (sticks, puck, boards, glass, posts, net, skates,
//    whistle, buzzer, menu blips), each one a named recipe in the sound
//    list (synth.js), and at the bottom: which event plays which sound.
//
//    The game logic never calls these. It only announces events (see
//    src/events.js), and this file listens. Two sounds follow the game
//    every frame instead (updateSfx, called from audio/crowd.js):
//      - the SKATE SCRAPE: a steady "shhhk" that gets louder and higher
//        the faster everyone skates;
//      - HOCKEY STOPS: a spray "kssshh" when a skater digs in hard.
//
//    Frequent 5v5 sounds (pass, pickup, steal, burst: 60-270 per game)
//    are short and quiet, have a minimum gap and share a per-second
//    budget (synth.js), so they never pile up.
//
//  Provides: the recipes in SOUNDS (see the names below), updateSfx
//  Needs:    synth.js (registerSound, playSound, mixTone, mixNoise,
//            mixGain, envelope, audio, soundReady), RINK, GOALS, game, clamp,
//            NHL.events
// =====================================================================

'use strict';

// ---------------------------------------------------------------------
//  STICK AND PUCK
// ---------------------------------------------------------------------
registerSound('stick_hit', {
  bus: 'sfx', label: 'Stick hits the puck (shot)', gap: 0.03, test: { power: 0.6 },
  make: function (m, t, o) {
    const p = o.power || 0.5;
    mixNoise(m, 'sfx', 'bandpass', 2600, t, 0.045, 0.35 + p * 0.4, 1.4);
    mixTone(m, 'sfx', 'triangle', 760 + p * 520, t, 0.05, 0.14 + p * 0.14);
    mixNoise(m, 'sfx', 'lowpass', 600, t, 0.07, 0.15 + p * 0.25);   // the body of the stick
  },
});
registerSound('slapshot', {
  bus: 'sfx', label: 'Slapshot crack (hard shots)', gap: 0.1,
  make: function (m, t) {
    // the stick slaps the ice first, then the crack
    mixNoise(m, 'sfx', 'lowpass', 900, t, 0.06, 0.45);
    mixNoise(m, 'sfx', 'highpass', 2200, t + 0.035, 0.09, 0.55);
    mixTone(m, 'sfx', 'sine', 220, t + 0.035, 0.12, 0.35, 70);
  },
});
registerSound('pass', {
  bus: 'sfx', label: 'Pass (soft tap)', gap: 0.08, frequent: true,
  make: function (m, t, o) {
    const s = clamp((o.speed || 30) / 40, 0.4, 1);
    mixNoise(m, 'sfx', 'bandpass', 2000, t, 0.035, 0.16 * s, 1.6);
    mixTone(m, 'sfx', 'triangle', 620, t, 0.04, 0.06 * s);
  },
});
registerSound('pickup', {
  bus: 'sfx', label: 'Puck caught on the blade', gap: 0.12, frequent: true,
  make: function (m, t) {
    // a quiet "tock" of the puck landing on the blade
    mixNoise(m, 'sfx', 'bandpass', 1300, t, 0.035, 0.14, 1.5);
    mixTone(m, 'sfx', 'triangle', 900, t, 0.03, 0.035);
  },
});
registerSound('steal', {
  bus: 'sfx', label: 'Poke check (steal)', gap: 0.15, frequent: true,
  make: function (m, t) {
    mixNoise(m, 'sfx', 'bandpass', 1800, t, 0.03, 0.14, 2);
    mixNoise(m, 'sfx', 'bandpass', 1100, t + 0.04, 0.05, 0.1, 2);   // stick on stick
  },
});
registerSound('burst', {
  bus: 'sfx', label: 'Speed burst (skates dig in)', gap: 0.18, frequent: true,
  make: function (m, t) {
    mixNoise(m, 'sfx', 'highpass', 3000, t, 0.16, 0.11, 0.7, 1600);
  },
});

// ---------------------------------------------------------------------
//  BOARDS, GLASS, POSTS, NET, GOALIE
// ---------------------------------------------------------------------
registerSound('board_thud', {
  bus: 'sfx', label: 'Puck hits the boards', gap: 0.07, test: { impact: 40 },
  make: function (m, t, o) {
    const loud = clamp((o.impact || 20) / 55, 0.12, 1);
    mixTone(m, 'sfx', 'sine', 105, t, 0.18, 0.42 * loud, 55);
    mixNoise(m, 'sfx', 'lowpass', 520, t, 0.12, 0.38 * loud);
    mixNoise(m, 'sfx', 'bandpass', 1500, t, 0.03, 0.18 * loud, 1.5);   // the hard "knock"
  },
});
registerSound('body_check', {
  bus: 'sfx', label: 'Body check (hit)', gap: 0.15, test: { power: 1 },
  make: function (m, t, o) {
    const loud = clamp(o.power || 0.6, 0.3, 1);
    // a deep body thump, pads cracking, and the boards booming behind
    mixTone(m, 'sfx', 'sine', 72, t, 0.22, 0.55 * loud, 40);
    mixNoise(m, 'sfx', 'lowpass', 380, t, 0.16, 0.5 * loud);
    mixNoise(m, 'sfx', 'bandpass', 1100, t, 0.05, 0.3 * loud, 1.2);
    mixTone(m, 'sfx', 'sine', 118, t + 0.03, 0.3, 0.25 * loud, 70);
  },
});
registerSound('glass_rattle', {
  bus: 'sfx', label: 'Puck rattles the glass', gap: 0.25, test: { impact: 45 },
  make: function (m, t, o) {
    const loud = clamp((o.impact || 30) / 50, 0.3, 1);
    // the panel shakes: noise switched on and off fast, plus a few glassy tones
    const g = mixGain(m, 0, 'sfx');
    envelope(g.gain, t, 0.004, 0.02, 0.45, 0.38 * loud);
    const shake = m.ctx.createOscillator();
    const depth = m.ctx.createGain();
    shake.frequency.value = 34;
    depth.gain.value = 0.5;
    const level = m.ctx.createGain();
    level.gain.value = 0.5;
    shake.connect(depth);
    depth.connect(level.gain);
    level.connect(g);
    const src = m.ctx.createBufferSource();
    src.buffer = m.noise;
    const band = m.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 1.2;
    src.connect(band);
    band.connect(level);
    src.start(t, Math.random());
    src.stop(t + 0.55);
    shake.start(t);
    shake.stop(t + 0.55);
    for (const f of [1870, 2930, 4100]) mixTone(m, 'sfx', 'sine', f, t, 0.3, 0.035 * loud);
    mixTone(m, 'sfx', 'sine', 90, t, 0.2, 0.3 * loud, 50);   // the boards under it
  },
});
registerSound('post_ping', {
  bus: 'sfx', label: 'Puck rings off the post ("ding!")', gap: 0.1,
  make: function (m, t) {
    // a metal tube rings at several frequencies that don't fit a scale ("inharmonic")
    const base = 1180;
    const parts = [[1, 0.22, 0.9], [2.76, 0.12, 0.6], [5.4, 0.07, 0.35], [8.93, 0.035, 0.2]];
    for (const p of parts) mixTone(m, 'sfx', 'sine', base * p[0], t, p[2], p[1]);
    mixNoise(m, 'sfx', 'highpass', 4000, t, 0.02, 0.2);   // the hit itself
  },
});
registerSound('net_swish', {
  bus: 'sfx', label: 'Puck in the net (swish)', gap: 0.3,
  make: function (m, t) {
    mixNoise(m, 'sfx', 'bandpass', 3400, t, 0.32, 0.22, 0.9, 700);
    mixNoise(m, 'sfx', 'lowpass', 300, t + 0.05, 0.15, 0.12);
  },
});
registerSound('save_pad', {
  bus: 'sfx', label: 'Puck hits the goalie\'s pads', gap: 0.08, test: { speed: 40 },
  make: function (m, t, o) {
    const loud = clamp((o.speed || 30) / 50, 0.2, 1);
    mixNoise(m, 'sfx', 'lowpass', 380, t, 0.11, 0.45 * loud);
    mixTone(m, 'sfx', 'sine', 140, t, 0.09, 0.3 * loud, 80);
  },
});
registerSound('glove_catch', {
  bus: 'sfx', label: 'Goalie covers the puck', gap: 0.2,
  make: function (m, t) {
    mixNoise(m, 'sfx', 'lowpass', 700, t, 0.07, 0.3);
    mixNoise(m, 'sfx', 'bandpass', 900, t + 0.06, 0.05, 0.12, 3);
  },
});

// ---------------------------------------------------------------------
//  SKATES
// ---------------------------------------------------------------------
registerSound('hockey_stop', {
  bus: 'sfx', label: 'Hockey stop (ice spray)', gap: 0.22, test: { power: 0.8 },
  make: function (m, t, o) {
    const p = clamp(o.power || 0.6, 0.2, 1);
    mixNoise(m, 'sfx', 'highpass', 5200, t, 0.36, 0.2 * p, 0.8, 2400);
    mixNoise(m, 'sfx', 'bandpass', 2600, t, 0.25, 0.12 * p, 1.2, 1500);
  },
});
// The skate scrape is a LOOP: it plays all match long and follows the speed
registerSound('skate_loop', {
  bus: 'sfx', label: 'Skates on ice (loop, follows speed)', loop: true, test: { level: 0.8 },
  make: function (m, t, o) {
    const src = m.ctx.createBufferSource();
    src.buffer = m.noise;
    src.loop = true;
    const band = m.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2200;
    band.Q.value = 0.8;
    const g = m.ctx.createGain();
    g.gain.value = o.level === undefined ? 0 : 0.12 * o.level;
    src.connect(band);
    band.connect(g);
    g.connect(m.sfx);
    src.start(t);
    if (o.length) src.stop(t + o.length);
    return { stop: function (at) { try { src.stop(at || 0); } catch (err) { /* done */ } }, gain: g, filter: band };
  },
});

// ---------------------------------------------------------------------
//  REFEREE, ARENA, MENUS
// ---------------------------------------------------------------------
registerSound('whistle', {
  bus: 'sfx', label: 'Referee whistle', gap: 0.3,
  make: function (m, t) {
    // a pea whistle: a high tone that flutters fast (the pea rattling)
    const g = mixGain(m, 0, 'sfx');
    envelope(g.gain, t, 0.015, 0.32, 0.1, 0.16);
    for (const f of [2950, 3010]) {
      const osc = m.ctx.createOscillator();
      const flutter = m.ctx.createOscillator();
      const amount = m.ctx.createGain();
      osc.frequency.value = f;
      flutter.frequency.value = 42;
      amount.gain.value = 160;
      flutter.connect(amount);
      amount.connect(osc.frequency);
      osc.connect(g);
      osc.start(t);
      flutter.start(t);
      osc.stop(t + 0.5);
      flutter.stop(t + 0.5);
    }
    mixNoise(m, 'sfx', 'bandpass', 3000, t, 0.4, 0.04, 2);   // breath
  },
});
registerSound('buzzer', {
  bus: 'sfx', label: 'End-of-period buzzer', gap: 1,
  make: function (m, t) {
    const lp = m.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    const g = mixGain(m, 0, 'sfx');
    lp.connect(g);
    envelope(g.gain, t, 0.03, 1.2, 0.15, 0.1);
    for (const f of [110, 165, 220.5]) {
      const osc = m.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = f;
      osc.connect(lp);
      osc.start(t);
      osc.stop(t + 1.45);
    }
  },
});
registerSound('menu_move', {
  bus: 'sfx', label: 'Menu: move', gap: 0.03,
  make: function (m, t) {
    mixTone(m, 'sfx', 'triangle', 660, t, 0.06, 0.1);
    mixTone(m, 'sfx', 'sine', 1320, t, 0.04, 0.03);
  },
});
registerSound('menu_select', {
  bus: 'sfx', label: 'Menu: choose', gap: 0.05,
  make: function (m, t) {
    mixTone(m, 'sfx', 'triangle', 784, t, 0.08, 0.11);
    mixTone(m, 'sfx', 'triangle', 1175, t + 0.07, 0.14, 0.1);
  },
});
registerSound('replay_whoosh', {
  bus: 'sfx', label: 'Replay wipe (whoosh)', gap: 0.2,
  make: function (m, t) {
    mixNoise(m, 'sfx', 'bandpass', 500, t, 0.38, 0.22, 1.2, 3800);
    mixTone(m, 'sfx', 'sine', 220, t, 0.3, 0.05, 520);
  },
});
registerSound('ui_toggle', {
  bus: 'sfx', label: 'Settings key (V, N, G, F)', gap: 0.05,
  make: function (m, t) {
    mixTone(m, 'sfx', 'sine', 990, t, 0.05, 0.06);
  },
});

// ---------------------------------------------------------------------
//  EVERY FRAME: skate scrape and hockey stops
// ---------------------------------------------------------------------
const sfxState = {
  skate: null,          // the playing skate loop
  stopCooldown: [],     // per skater: seconds until the next stop sound may play
  lastSkid: [],
};

function updateSfx(dt) {
  if (!soundReady() || game.screen !== 'play') {
    if (sfxState.skate) {
      sfxState.skate.stop();
      sfxState.skate = null;
    }
    return;
  }
  if (!sfxState.skate) sfxState.skate = playSound('skate_loop', { level: 0 });
  const t = audio.ctx.currentTime;
  // How fast everyone is skating (only during play)
  let speed = 0;
  if (!game.paused && (game.phase === 'live' || game.phase === 'goal')) {
    for (const s of game.everyone) speed += Math.hypot(s.vx, s.vy);
  }
  const level = clamp(speed / 90, 0, 1);
  if (sfxState.skate && sfxState.skate.gain) {
    sfxState.skate.gain.gain.setTargetAtTime(sfxState.skate.custom ? level : 0.13 * level, t, 0.08);
    if (sfxState.skate.filter) sfxState.skate.filter.frequency.setTargetAtTime(1500 + level * 2600, t, 0.1);
  }
  // Hockey stops: a skater's skid jumps up
  if (game.paused) return;
  game.everyone.forEach(function (s, i) {
    sfxState.stopCooldown[i] = Math.max(0, (sfxState.stopCooldown[i] || 0) - dt);
    const before = sfxState.lastSkid[i] || 0;
    sfxState.lastSkid[i] = s.skid;
    if (s.skid > 0.5 && before <= 0.5 && sfxState.stopCooldown[i] === 0) {
      sfxState.stopCooldown[i] = 0.6;
      playSound('hockey_stop', { power: clamp(s.skid / 2, 0.3, 1), x: s.x });
    }
  });
}

// ---------------------------------------------------------------------
//  WHICH EVENT PLAYS WHICH SOUND
// ---------------------------------------------------------------------
// (x = where on the ice, for left/right: see synth.js)
NHL.events.on('shot', function (e) {
  playSound('stick_hit', { power: e.power, x: e.x });
  if (e.power > 0.7) playSound('slapshot', { x: e.x });
});
NHL.events.on('pass', function (e) { playSound('pass', { speed: e.speed, x: e.from ? e.from.x : undefined }); });
NHL.events.on('pickup', function (e) { playSound('pickup', { x: e.skater ? e.skater.x : undefined }); });
NHL.events.on('steal', function (e) { playSound('steal', { x: e.stealer ? e.stealer.x : undefined }); });
NHL.events.on('burst', function (e) { playSound('burst', { x: e.skater ? e.skater.x : undefined }); });
NHL.events.on('boardHit', function (e) {
  if (e.impact < 7.8) return;   // too soft to hear
  // Behind the nets and in the corners the puck can hit the glass
  const nearEnd = Math.abs(e.x) > RINK.length / 2 - RINK.corner;
  if (nearEnd && e.impact > 24) playSound('glass_rattle', { impact: e.impact, x: e.x });
  else playSound('board_thud', { impact: e.impact, x: e.x });
});
NHL.events.on('bodyCheck', function (e) { playSound('body_check', { power: e.power, x: e.x }); });
NHL.events.on('deflection', function (e) { playSound('stick_hit', { power: 0.2, x: e.x }); });
NHL.events.on('save', function (e) {
  const x = e.goalie ? e.goalie.x : undefined;
  playSound('save_pad', { speed: e.speed, x: x });
  if (e.covered) playSound('glove_catch', { x: x }, 0.05);
});
NHL.events.on('post', function (e) {
  if (e.impact > 10.4) playSound('post_ping', { x: e.x });   // only a real hit rings
});
NHL.events.on('goal', function (e) {
  const net = GOALS[e.team === 0 ? 1 : 0];
  playSound('net_swish', { x: net.lineX });
});
NHL.events.on('puckDrop', function () { playSound('whistle'); });
NHL.events.on('whistle', function () { playSound('whistle'); });
NHL.events.on('periodEnd', function () { playSound('buzzer'); });
NHL.events.on('gameEnd', function () { playSound('buzzer'); });
NHL.events.on('menuMove', function () { playSound('menu_move'); });
NHL.events.on('menuBack', function () { playSound('menu_move'); });
NHL.events.on('menuSelect', function () { playSound('menu_select'); });
NHL.events.on('replayStart', function () { playSound('replay_whoosh'); });
NHL.events.on('replayEnd', function () { playSound('replay_whoosh'); });
for (const name of ['viewToggle', 'minimapToggle', 'graphicsToggle', 'fpsToggle']) {
  NHL.events.on(name, function () { playSound('ui_toggle'); });
}
