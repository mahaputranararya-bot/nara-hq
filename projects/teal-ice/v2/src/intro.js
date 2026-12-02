// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/intro.js
// =====================================================================
//  What this file does:
//    The TV INTRO before the opening faceoff (3D view only): for a few
//    seconds the camera starts low beside the players lined up at centre
//    ice, then cranes up and back to the TV camera while the matchup card
//    (broadcast.js) slides in and the fans cheer. SPACE, Enter or Esc
//    skips it.
//
//    While the intro runs the match WAITS, exactly like a pause (no game
//    steps at all), so the game plays out the same with or without it.
//    The Classic 2D view has no intro.
//
//  Provides: INTRO, NHL.intro, introActive, updateIntroKeys, endIntro
//  Needs:    NHL.events, NHL.views, game, confirmPressed / wasPressed /
//            releaseAllKeys (input.js), crowdCheer (render3d/crowd.js,
//            if loaded)
// =====================================================================

'use strict';

const INTRO = {
  TIME: 5.2,      // seconds (then the faceoff)
  ON: true,       // false = no intro
};

NHL.intro = {
  active: false,
  t: 0,           // seconds since the intro started
};

function introActive() {
  return NHL.intro.active;
}

function endIntro() {
  if (!NHL.intro.active) return;
  NHL.intro.active = false;
  if (typeof resetCamera3d === 'function' && NHL.r3d && NHL.r3d.ready) resetCamera3d();
  releaseAllKeys();   // the SPACE that skipped must not start a shot
}

// Called by ui/screens.js instead of the match step while the intro runs.
// dt = the fixed game step (seconds)
function updateIntroKeys(dt) {
  const intro = NHL.intro;
  intro.t += dt;
  if (typeof crowdCheer === 'function') crowdCheer(0, 0.55);   // the home fans welcome the teams
  if (NHL.views.mode !== '3d' || intro.t >= INTRO.TIME || confirmPressed() || wasPressed('Escape')) endIntro();
}

// If the match runs anyway (tests that step the game directly), the
// intro is over
NHL.events.on('puckDrop', endIntro);

// A new game in the 3D view: start the intro
NHL.events.on('gameStart', function () {
  NHL.intro.active = INTRO.ON && NHL.views.mode === '3d';
  NHL.intro.t = 0;
});
