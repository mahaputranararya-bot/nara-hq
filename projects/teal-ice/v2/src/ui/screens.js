// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/ui/screens.js
// =====================================================================
//  What this file does:
//    What the keys do on each screen, and how you move between them
//    (the mouse does the same: the clickable places are made while the
//    screens are drawn, see ui/mouse.js):
//      title  --SPACE-->  select  --SPACE/Enter-->  play  -->  end  --SPACE-->  title
//      title  --C-->  credits  --SPACE or C-->  title
//      play:  Esc or P opens the pause menu (ui/pausemenu.js)
//    (The screens are drawn by src/render2d/screens.js. Phase 6 turns
//    them into HTML menus.)
//
//  Provides: updateScreens, goToScreen, startGame, setPaused
//            openScreen, backToTitle, playChosenRival
//  Needs:    game, input.js, sim/match.js, SELECT_LAYOUT (render2d/screens.js),
//            NHL.RIVALS, NHL.events
// =====================================================================

'use strict';

// One step of the menus (or of the match, during play). Called by
// main.js 60 times per second.
function updateScreens(dt) {
  game.menuTime += dt;
  if (updateMouse()) return;   // a click (ui/mouse.js) did something: the keys wait one step
  if (game.screen === 'title') updateTitle();
  else if (game.screen === 'credits') updateCredits();
  else if (game.screen === 'select') updateSelect();
  else if (game.screen === 'play') updatePlay(dt);
  else if (game.screen === 'end') updateEnd();
}

function goToScreen(name) {
  const from = game.screen;
  game.screen = name;
  game.menuTime = 0;
  game.paused = false;
  NHL.events.emit('screenChange', { from: from, to: name });
}

// Go on to a screen / back to one, with its sound (keys and clicks both use these)
function openScreen(name) {
  NHL.events.emit('menuSelect');
  goToScreen(name);
}
function backToTitle() {
  NHL.events.emit('menuBack');
  goToScreen('title');
}

function updateTitle() {
  if (confirmPressed()) openScreen('select');
  else if (wasPressed('KeyC')) openScreen('credits');
}

function updateCredits() {
  if (confirmPressed() || wasPressed('KeyC') || wasPressed('Escape')) backToTitle();
}

// Start against the rival that is lit up on the team screen
function playChosenRival() {
  NHL.events.emit('menuSelect');
  startGame(NHL.RIVALS[game.selectIndex].code);
}

const SELECT_KEYS = ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'ArrowDown', 'KeyS', 'ArrowUp', 'KeyW'];

// The team grid: left/right move one team, up/down move one row.
function updateSelect() {
  const count = NHL.RIVALS.length;
  const cols = SELECT_LAYOUT.columns;
  const lastRow = Math.floor((count - 1) / cols);
  let i = clamp(game.selectIndex, 0, count - 1);
  // The keys always bring the list back to the card that is lit up
  if (SELECT_KEYS.some(menuPressed)) selectView.byHand = false;
  if (menuPressed('ArrowLeft') || menuPressed('KeyA')) i = (i + count - 1) % count;
  if (menuPressed('ArrowRight') || menuPressed('KeyD')) i = (i + 1) % count;
  if (menuPressed('ArrowDown') || menuPressed('KeyS')) {
    if (i + cols < count) i += cols;                                 // the card below
    else if (Math.floor(i / cols) < lastRow) i = count - 1;          // short last row: its last card
    else i = i % cols;                                               // from the bottom, back to the top
  }
  if (menuPressed('ArrowUp') || menuPressed('KeyW')) {
    if (i - cols >= 0) i -= cols;                                    // the card above
    else {                                                           // from the top, to the bottom
      i = i + lastRow * cols;
      if (i >= count) i -= cols;
    }
  }
  if (i !== game.selectIndex) {
    game.selectIndex = i;
    NHL.events.emit('menuMove');
  }
  if (wasPressed('Escape')) backToTitle();
  else if (confirmPressed()) playChosenRival();
}

// Start a whole new game against the chosen rival (a team code like 'LAK')
function startGame(rivalCode, seed) {
  startMatch(rivalCode, seed);
  goToScreen('play');
  releaseAllKeys();   // the SPACE/Enter that picked the team must not fire a shot
  NHL.events.emit('gameStart', { home: game.teams[0], away: game.teams[1] });
  startFaceoff();
}

function setPaused(paused, auto) {
  if (game.paused === paused) return;
  game.paused = paused;
  if (paused) NHL.events.emit('pause', { auto: !!auto });
  else NHL.events.emit('resume');
}

function updatePlay(dt) {
  // The free-camera instant replay from the pause menu (replaycam.js)
  if (replay.free) {
    updateFreeReplay();
    return;
  }
  // Paused: the pause menu has the keys (ui/pausemenu.js)
  if (game.paused) {
    updatePauseMenu(dt);
    return;
  }
  // Esc or P pauses (also during the TV intro and the goal replay)
  if (wasPressed('Escape') || wasPressed('KeyP')) {
    setPaused(true, false);
    return;
  }
  // C: the next 3D camera (TV, BEHIND PLAYER, OVERHEAD; ui/pausemenu.js)
  if (wasPressed('KeyC')) cycleCameraMode();
  // The TV intro before the opening faceoff (intro.js): the match waits
  if (introActive()) {
    updateIntroKeys(dt);
    return;
  }
  // The goal replay (replay.js): the match waits, like a pause
  if (replayActive()) {
    updateReplayKeys();
    return;
  }
  updateMatch(dt, readCommand());
  recordReplayStep();
}

function updateEnd() {
  // A short wait so a SPACE held from the game doesn't skip this screen
  if (game.menuTime > 0.8 && confirmPressed()) openScreen('title');
}

// The window lost focus or the tab was hidden: pause the match
NHL.events.on('focusLost', function () {
  if (game.screen === 'play') setPaused(true, true);
});

// The match ended: show the result screen
NHL.events.on('gameEnd', function () {
  goToScreen('end');
});
