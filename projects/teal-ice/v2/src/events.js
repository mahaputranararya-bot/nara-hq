// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/events.js
// =====================================================================
//  What this file does:
//    A tiny "announce / listen" system.
//
//    The game logic never plays sounds or draws effects itself. When
//    something happens (a goal, a shot, a post...) it ANNOUNCES it:
//        NHL.events.emit('goal', { team: 0, ... });
//    Any other part of the game can LISTEN for it:
//        NHL.events.on('goal', function (data) { playGoalHorn(); });
//
//    Right now the sounds (src/audio), the effects (ice spray, screen
//    shake) and the 3D view (src/render3d) listen. Later phases will add the crowd, the camera,
//    the jumbotron and the goal replay, all listening to the same events,
//    without touching the game logic again.
//
//  Rules for listeners:
//    - Only READ the data. Never change the game from a listener.
//    - A listener that crashes is reported in the console, and the game
//      keeps going (a broken sound must never stop a match).
//
//  Provides: NHL.events (on, off, emit, counts, LIST)
//  Needs:    NHL (config.js)
// =====================================================================

'use strict';

// ---------------------------------------------------------------------
//  THE FULL LIST OF EVENTS
// ---------------------------------------------------------------------
//  "team" is always 0 = Sharks (home, you) or 1 = the rival.
//  Speeds are in metres per second. Skater/goalie objects are the real
//  ones from NHL.game: read them, don't change them.
//
//  MATCH FLOW
//    gameStart    a new match begins          { home, away }  (team objects)
//    faceoff      players line up at centre   { period, overtime }
//    puckDrop     the referee drops the puck  { period, overtime }   -> whistle sound
//    periodEnd    the clock hits 0:00         { period, overtime, score }  -> buzzer
//    periodStart  the next period (or OT)     { period, overtime }
//    goal         the puck crossed the line   { team, scorer (skater or null), score, overtime }
//                                              -> goal horn (Sharks) / sad notes (rival)
//    whistle      the referee stopped play    game.whistle: { kind, team, spot, first... } (sim/rules.js)  -> whistle sound
//    foul         the referee saw a foul (his arm goes up)  { foul ('tripping', 'interference' or 'boarding'), team, skater, victim }
//    penalty      a skater goes into the penalty box        { foul, team, skater, victim }  (sim/penalties.js)
//    penaltyEnd   a penalty is over                         { foul, team, skater, why ('time' or 'goal') }
//    outOfBox     he is back on the ice                     { team, skater }
//    gameEnd      the match is over           { winner (0, 1 or -1 = tie), score, overtime }
//    pause        the match was paused        { auto }  (auto = window lost focus)
//    resume       the match continues         {}
//
//  PUCK AND PLAYERS
//    puckHit      a stick hits the puck (shot, pass or poke)  { by, power (0..1) }  -> click
//                 Always fired together with 'shot', 'pass' or 'steal'.
//    shot         a skater shoots             { skater, team, power (0..1), speed, x, y, angle,
//                                              lift (upward speed), height (aimed height at the net), oneTimer }
//    pass         a pass                      { from, to, team, speed, byGoalie, saucer (lifted over a stick), open (nobody in the lane) }
//    checkStart   a skater lunges into a body check (R)  { skater, target (or null) }
//    bodyCheck    a check knocked someone down  { hitter, target, power (0..1), hadPuck, x, y }
//                                              -> hit sound, crowd "ooh", small camera shake
//    checkMiss    a check missed (or bounced off)  { skater, bounced }
//    lineChangeCall  a line change was called (tired, or X)  { team, unit ('F', 'D' or 'both'), manual }
//    lineChange   one player went off and a fresh one came on  { team, skater, unit, on (player), off (player) }
//    deflection   a stick tipped a shot       { skater, team, teammate (true = tipped toward the net), x, y, z }
//    steal        the puck is knocked loose  { stealer, from, poke (a poke check, Q), charging (he was winding up) }
//    pokeMiss     a poke check missed        { skater, why ('reach', 'early', 'seen', 'shield' or 'stick') }
//    fakeShot     a shot was faked           { skater, team, goalieBit, defender (who fell for it, or null) }
//    shotBlock    a body stopped a shot      { skater, team, shooter, kneeling }
//    manualSwitch you switched skater with E { skater }
//    pickup       a skater gets a loose puck  { skater, team }
//    burst        a skater uses a speed burst { skater }
//    boardHit     the puck hits the boards    { impact (speed into the boards), x, y }  -> thud
//    post         the puck hits a goal post   { impact, goalTeam (whose goal), x, y, crossbar }  -> "ding!"
//                 crossbar = true when it rang off the crossbar
//    save         a shot hits a goalie        { goalie, team (goalie's team), speed, covered, glove, height,
//                                              limb (a stretched pad or glove), screens (players in his view) }
//                 glove = caught a high shot in the glove
//                 covered = true when the goalie smothers it (holds it)       -> thud
//    goalieCover  a goalie falls on a loose puck in his crease  { goalie, team }
//    goaliePoke   a goalie pokes the puck off a skater who skated in  { goalie }
//
//  MENUS AND SETTINGS
//    screenChange the screen changed          { from, to }  ('title', 'credits', 'select', 'play', 'end')
//    menuMove     a different menu item was highlighted  {}   -> blip
//    menuSelect   a menu choice was made      {}            -> higher blip
//    menuBack     back to the previous menu   {}            -> blip
//    muteToggle   M was pressed               {}            (the sound system mutes/unmutes)
//    viewToggle   V was pressed               {}            (switch 3D view <-> Classic 2D view, views.js)
//    minimapToggle N was pressed              {}            (show/hide the minimap, render2d/minimap.js)
//    graphicsToggle G was pressed             {}            (next 3D graphics level, render3d/quality.js)
//    fpsToggle    F was pressed               {}            (show/hide the frames-per-second counter)
//    audioStart   the sound system just started (first key press)  {}  (custom.js loads your sounds)
//    keysReleased every key was let go of at once {}           (a phone's buttons let go too)
//    phoneChange  the phone version switched on or off { on }  (src/phone/phone.js)
//    focusLost    the window lost focus or the tab was hidden  {}  (the match auto-pauses)
//    replayStart  the goal replay begins (the match waits)  {}  (replay.js) -> whoosh
//    replayEnd    the goal replay ended or was skipped     {}  (replay.js) -> whoosh
//    logoChange   a team logo was loaded or removed  { code }  (ui/logos.js: jerseys, centre ice redraw)
//
//  Things the game does NOT announce (read them from NHL.game instead,
//  because they change every step): positions, speeds, the clock, and
//  how hard each skater's blades dig in (skater.skid, used for ice spray).
// ---------------------------------------------------------------------

NHL.events = {
  // Every name above. Emitting a name that isn't here prints a warning,
  // so a typo like 'gaol' can't go unnoticed.
  LIST: [
    'gameStart', 'faceoff', 'puckDrop', 'periodEnd', 'periodStart', 'goal', 'whistle', 'foul', 'penalty', 'penaltyEnd', 'outOfBox', 'gameEnd',
    'pause', 'resume',
    'puckHit', 'shot', 'pass', 'steal', 'pickup', 'burst', 'boardHit', 'post', 'save', 'goaliePoke',
    'goalieCover', 'pokeMiss', 'fakeShot', 'shotBlock', 'manualSwitch', 'deflection', 'checkStart', 'bodyCheck', 'checkMiss', 'lineChangeCall', 'lineChange',
    'screenChange', 'menuMove', 'menuSelect', 'menuBack', 'muteToggle', 'viewToggle', 'minimapToggle',
    'graphicsToggle', 'fpsToggle', 'audioStart',
    'keysReleased', 'phoneChange',
    'focusLost', 'replayStart', 'replayEnd', 'logoChange',
  ],

  listeners: {},  // name -> list of functions
  counts: {},     // name -> how many times it was announced (handy for testing)

  // Listen: call fn(data) every time "name" is announced.
  on: function (name, fn) {
    if (this.LIST.indexOf(name) < 0) console.warn('NHL.events.on: unknown event "' + name + '"');
    if (!this.listeners[name]) this.listeners[name] = [];
    this.listeners[name].push(fn);
  },

  // Stop listening.
  off: function (name, fn) {
    const list = this.listeners[name];
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  },

  // Announce: tell every listener that "name" just happened.
  emit: function (name, data) {
    if (this.LIST.indexOf(name) < 0) console.warn('NHL.events.emit: unknown event "' + name + '"');
    this.counts[name] = (this.counts[name] || 0) + 1;
    const list = this.listeners[name];
    if (!list) return;
    const payload = data || {};
    for (const fn of list.slice()) {
      try {
        fn(payload);
      } catch (err) {
        console.error('A listener for the "' + name + '" event crashed:', err);
      }
    }
  },
};
