// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/phone/pages.js
// =====================================================================
//  What this file does:
//    Everything you can TAP on a phone outside the match itself: the title,
//    the team choice, the pause menu with all its pages, the referee's
//    card, the replays, the breaks and the result. They are normal web-page
//    buttons (big enough for a thumb), made from the SAME lists as the
//    laptop's menus (PAUSE_ITEMS, SETTINGS_ITEMS, NHL.RIVALS...), so
//    something new in those lists shows up here by itself.
//
//    HOW IT WORKS: once per picture updatePhone() looks which page belongs
//    on the screen, and what is on it ("key"). Only when that changes the
//    page is built again. A tap counts once, on what you see: just after a
//    page changed, taps are ignored for a moment, so a quick double tap
//    can't press something on the next page.
//
//    Also here: the "turn your phone" picture, the loading picture, sound
//    that starts with a tap, and what happens when you go to another app.
//
//  Provides: pages, updatePhone, phoneRests, phoneCover, startPhoneGame
//  Needs:    phone.js, pad.js, and the menus it shows (ui/pausemenu.js,
//            ui/rulecards.js, ui/screens.js, ui/soundmenu.js, ui/logos.js,
//            replaycam.js, intro.js, render2d/screens.js, stats.js)
// =====================================================================

'use strict';

const PAGES = {
  DEAF: 0.25,            // seconds a new page doesn't listen yet (a double tap)
  CARD_DEAF: 0.65,       // the referee's card comes up while your thumbs are busy (RULES.MESSAGE_MIN)
  AWAKE: 24,             // pictures drawn after a tap before a still page rests (saves the battery)
  SMOOTH_FPS: 57,        // AUTO: the title runs this smoothly...
  SMOOTH_TIME: 3,        // ...for this long (seconds): then a match starts on MEDIUM
};
const HOWTO_SAVE_KEY = 'nhl27-firas-thumbs-told';   // "what your thumbs do" was shown before

const pages = {
  root: null, box: null, note: null, cover: null, upright: null,
  name: '', key: '',     // what is on the screen now
  newAt: 0,              // when the page came (milliseconds)
  busy: 0,               // fingers on a page now: it is not built again under your finger
  busyUntil: 0,
  howto: false,          // the "what your thumbs do" page is up (before the first match)
  told: false,
  awake: PAGES.AWAKE,
  smooth: 0, triedUp: false,
  bar: null, barText: null,   // the timeline of the instant replay
  drag: null,
  seen: {},
  whistle: null, cards: 0,    // the referee's message on the card, and how many there were
};

// ---------------------------------------------------------------------
//  Small helpers
// ---------------------------------------------------------------------
function addEl(parent, tag, className, text) {
  const e = makeEl(tag, className, text === undefined ? undefined : touchWords(text));
  parent.appendChild(e);
  return e;
}

// Something you can tap
function onTap(e, action) {
  e.addEventListener('click', function (event) {
    event.stopPropagation();
    if (performance.now() - pages.newAt < (pages.name === 'card' ? PAGES.CARD_DEAF : PAGES.DEAF) * 1000) return;
    pages.awake = PAGES.AWAKE;
    action();
  });
}
function addButton(parent, className, label, action, under) {
  const b = addEl(parent, 'button', 'ph-button ' + (className || ''));
  b.type = 'button';
  addEl(b, 'b', '', label);
  if (under) addEl(b, 'small', '', under);
  onTap(b, action);
  return b;
}

// Use the game's own drawing functions on a small picture inside a page
function addPicture(parent, w, h, draw) {
  const c = document.createElement('canvas');
  c.className = 'ph-picture';
  const sharp = Math.min(PHONE.SHARP_2D, window.devicePixelRatio || 1) * Math.max(0.8, phone.unit);
  c.width = Math.round(w * sharp);
  c.height = Math.round(h * sharp);
  c.style.width = 'calc(var(--u) * ' + w + ')';
  c.style.height = 'calc(var(--u) * ' + h + ')';
  const saved = ctx;
  const other = c.getContext('2d');
  if (other) {
    ctx = other;
    try {
      ctx.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
      draw();
    } finally {
      ctx = saved;
    }
  }
  parent.appendChild(c);
  return c;
}
function addBadge(parent, team, size) {
  return addPicture(parent, size, size, function () { drawJerseyDot(size / 2, size / 2, team, size / 2 / 1.12); });
}

// ---------------------------------------------------------------------
//  Which page?
// ---------------------------------------------------------------------
function pageNow() {
  if (soundMenu.open || logoMenu.open) return 'panel';
  if (pages.howto) return 'howto';
  if (game.screen !== 'play') return game.screen;   // title, credits, select, end
  if (replay.free) return 'replay';
  if (game.paused) return pauseMenu.confirm ? 'confirm' : 'pause-' + pauseMenu.page;
  if (introActive()) return 'intro';
  if (replayActive()) return 'goalreplay';
  if (game.phase === 'whistle' && game.whistle && RULE_WORDS[game.whistle.kind]) return 'card';
  if (game.phase === 'break') return 'break';
  if (game.phase === 'goal' || game.phase === 'over') return 'goal';   // (the banner: no buttons over it)
  return 'match';
}

function valuesOf(items) {
  return items.map(function (it) { return it.id + '=' + (it.value ? it.value() : ''); }).join(',');
}

// What is on the page: when this text changes, it is built again
function pageKey(name) {
  switch (name) {
    case 'title': return [audio.muted, NHL.views.mode, GFX.choice, GFX.level, GFX.showFps].join();
    case 'select': return String(game.selectIndex);
    case 'end': return game.menuTime > 0.8 ? 'ready' : 'wait';
    case 'pause-main': case 'pause-lines': case 'pause-settings': case 'pause-rules': return valuesOf(pageItems());
    case 'confirm': return pauseMenu.confirm;
    case 'replay': return [replay.playing, replay.backwards, replay.speedIndex, NHL.views.mode].join();
    case 'goalreplay': return String(replay.angle);
    case 'card':
      if (pages.whistle !== game.whistle) {
        pages.whistle = game.whistle;
        pages.cards += 1;
      }
      return String(pages.cards);
    default: return '';
  }
}

const PAGE_BUILDERS = {
  title: buildTitlePage, credits: buildCreditsPage, select: buildSelectPage, end: buildEndPage, howto: buildHowtoPage,
  'pause-main': buildPausePage, 'pause-settings': buildSettingsPage, 'pause-rules': buildSettingsPage, 'pause-lines': buildLinesPage,
  'pause-controls': buildControlsPage, confirm: buildConfirmPage,
  intro: buildIntroPage, goalreplay: buildGoalReplayPage, replay: buildReplayPage, card: buildCardPage, break: buildBreakPage, goal: addPause,
};
// Pages that cover the ice: nothing moves behind them, so the 3D picture can rest
const STILL_PAGES = ['credits', 'select', 'howto', 'confirm', 'pause-main', 'pause-settings', 'pause-rules', 'pause-lines', 'pause-controls'];

// ---------------------------------------------------------------------
//  Every picture (called at the end of drawFrame, views.js)
// ---------------------------------------------------------------------
function updatePhone(dt) {
  if (!phone.on) {
    if (pages.root) pages.root.style.display = 'none';
    return;
  }
  if (!pages.root) buildPhone();
  pages.root.style.display = 'block';
  if (phone.seen !== window.innerWidth + 'x' + window.innerHeight) refitPhone();
  if (pages.awake > 0) pages.awake -= 1;

  // Upright: the match waits until you turn the phone
  if (phone.upright && game.screen === 'play' && !game.paused) setPaused(true, true);
  if (pages.upright.classList.contains('shown') !== phone.upright) pages.upright.classList.toggle('shown', phone.upright);

  const name = pageNow();
  const key = name + '|' + pageKey(name);
  const waiting = pages.busy > 0 || performance.now() < pages.busyUntil;
  if (key !== pages.key && !(waiting && name === pages.name)) showPage(name, key);
  updatePad(name === 'match' && !phone.upright && !pages.cover.classList.contains('shown') && !!game.controlled && !game.autoPlay);
  if (name === 'replay') moveTimeline();
  showPhoneNote();

  // AUTO graphics: does the title run smoothly?
  if (name === 'title' && NHL.views.mode === '3d') pages.smooth = GFX.fps >= PAGES.SMOOTH_FPS ? pages.smooth + dt : 0;
}

// May the drawing rest? (A still page: the last picture stays up)
function phoneRests() {
  return phone.on && !!pages.root && pages.awake <= 0 && (phone.upright || STILL_PAGES.indexOf(pageNow()) >= 0) &&
    pages.name === pageNow() && phone.seen === window.innerWidth + 'x' + window.innerHeight;
}

function buildPhone() {
  const root = makeEl('div', '');
  root.id = 'phone';
  buildPad(root);
  pages.box = addEl(root, 'div', 'ph-pages');
  pages.note = addEl(root, 'div', 'ph-note');
  const up = pages.upright = addEl(root, 'div', 'ph-upright');
  addEl(up, 'div', 'ph-turning');
  addEl(up, 'h1', '', 'TURN YOUR PHONE');
  addEl(up, 'p', '', 'This game is played with the phone on its side.');
  const b = addEl(up, 'button', 'ph-button', '');
  b.type = 'button';
  addEl(b, 'b', '', 'MY PHONE DOESN\'T TURN');
  addEl(b, 'small', '', 'Then the game turns itself: hold the phone on its side');
  b.addEventListener('click', turnThePage);
  pages.cover = addEl(root, 'div', 'ph-cover');
  addEl(pages.cover, 'h1', '', 'NHL 27');
  addEl(pages.cover, 'p', '', '');
  addEl(pages.cover, 'div', 'ph-loading');
  document.body.appendChild(root);
  pages.root = root;
  pages.box.addEventListener('touchstart', function (e) { pages.busy = e.touches.length; pages.awake = PAGES.AWAKE; }, { passive: true });
  const lifted = function (e) {
    pages.busy = e.touches.length;
    pages.busyUntil = performance.now() + 90;   // the click comes a moment after the finger
    pages.awake = PAGES.AWAKE;
  };
  pages.box.addEventListener('touchend', lifted, { passive: true });
  pages.box.addEventListener('touchcancel', lifted, { passive: true });
  pages.told = readSetting(HOWTO_SAVE_KEY) === 'yes';
}

function showPage(name, key) {
  const box = pages.box;
  const same = name === pages.name;
  const scrolled = same ? [].map.call(box.querySelectorAll('.scrolls'), function (e) { return e.scrollTop; }) : [];
  box.textContent = '';
  box.className = 'ph-pages page-' + name;
  pages.bar = pages.barText = null;
  if (PAGE_BUILDERS[name]) PAGE_BUILDERS[name](box);
  [].forEach.call(box.querySelectorAll('.scrolls'), function (e, i) { if (scrolled[i]) e.scrollTop = scrolled[i]; });
  if (!same) {
    pages.newAt = performance.now();
    pages.busy = 0;
  }
  pages.name = name;
  pages.key = key;
  pages.awake = PAGES.AWAKE;
}

// The short notes ("CAMERA: OVERHEAD"), the same as on the laptop. Not where
// other words are in the middle of the screen (a "LINE CHANGE!" from the last
// second of a match would cover the final score), and in the pause pages in
// the empty strip at the top (LINES: in the free corner at the bottom).
const NO_NOTE_PAGES = ['end', 'card', 'break', 'goal', 'goalreplay', 'confirm', 'howto', 'panel'];
function showPhoneNote() {
  const views = NHL.views;
  const on = views.noteTimer > 0 && !!views.noteText && NO_NOTE_PAGES.indexOf(pages.name) < 0;
  pages.note.classList.toggle('middle', pages.name === 'pause-main');
  pages.note.classList.toggle('right', ['pause-settings', 'pause-rules', 'pause-controls'].indexOf(pages.name) >= 0);
  pages.note.classList.toggle('low', pages.name === 'pause-lines');
  if (on) {
    const text = touchWords(views.noteText);
    if (pages.note.textContent !== text) pages.note.textContent = text;
  }
  if (pages.note.classList.contains('shown') !== on) pages.note.classList.toggle('shown', on);
}

// ---------------------------------------------------------------------
//  The loading picture
// ---------------------------------------------------------------------
// Show it, let the phone draw it, and only then do the heavy work
function phoneCover(text, work) {
  if (!pages.root) {
    work();
    return;
  }
  pages.cover.children[1].textContent = text;
  pages.cover.classList.add('shown');
  setTimeout(function () {
    try {
      work();
    } finally {
      // (two pictures later everything is on the graphics card)
      let left = 3;
      const wait = function () {
        left -= 1;
        if (left > 0) requestAnimationFrame(wait);
        else pages.cover.classList.remove('shown');
      };
      requestAnimationFrame(wait);
      pages.awake = PAGES.AWAKE;
    }
  }, 60);
}

// Start the match against the chosen rival (the first time: what do my thumbs do?)
function startPhoneGame() {
  if (!pages.told && !pages.howto) {
    NHL.events.emit('menuSelect');
    pages.howto = true;
    return;
  }
  pages.told = true;
  writeSetting(HOWTO_SAVE_KEY, 'yes');
  phoneCover('Getting the ice ready...', function () {
    pages.howto = false;
    stepUpGraphics();
    playChosenRival();
  });
}

// AUTO on a phone starts on LOW. Did the title run smoothly? Then this
// phone can do more. (Too much after all? AUTO goes back by itself.)
function stepUpGraphics() {
  if (pages.triedUp || GFX.choice !== 'auto' || GFX.level !== 'low' || GFX.renderScale !== 1 || !NHL.r3d.ready) return;
  if (pages.smooth < PAGES.SMOOTH_TIME || (navigator.deviceMemory || 8) < 4) return;
  pages.triedUp = true;
  applyGraphics('medium');
}

// ---------------------------------------------------------------------
//  Title, credits, team choice, thumbs
// ---------------------------------------------------------------------
function buildTitlePage(box) {
  const left = addEl(box, 'div', 'ph-title-left');
  addEl(left, 'h1', '', 'NHL 27');
  addEl(left, 'h2', '', 'FIRAS EDITION');
  addEl(left, 'p', '', 'Made exclusively for Firas 🦈');
  const right = addEl(box, 'div', 'ph-title-right');
  addButton(right, 'main', 'PLAY', TITLE_CLICKS.play, 'Sharks vs any of ' + NHL.RIVALS.length + ' rivals');
  addButton(right, '', 'SOUND SETTINGS', TITLE_CLICKS.sounds);
  addButton(right, '', 'CUSTOM CONTENT', TITLE_CLICKS.logos, 'Your team logos');
  addButton(right, '', 'CREDITS', TITLE_CLICKS.credits);
  const row = addEl(right, 'div', 'ph-row');
  addButton(row, 'small', 'SOUND ' + (audio.muted ? 'OFF' : 'ON'), TITLE_CHIPS.mute.click);
  addButton(row, 'small', NHL.views.mode === '3d' ? '3D' : 'CLASSIC 2D', TITLE_CHIPS.view.click);
  addButton(row, 'small', graphicsWord(), function () { phoneCover('One moment...', cycleGraphics); });
  addButton(row, 'small', 'FPS ' + (GFX.showFps ? 'ON' : 'OFF'), TITLE_CHIPS.fps.click);
}
function graphicsWord() {
  return (GFX.choice === 'auto' ? 'AUTO: ' : '') + CONFIG.GRAPHICS[GFX.level].label;
}

function buildCreditsPage(box) {
  const c = addEl(box, 'div', 'ph-middle');
  addEl(c, 'h2', '', 'CREDITS');
  addEl(c, 'h1', '', 'Made by Nara for Firas');
  addEl(c, 'p', 'ph-teal', 'NHL 27 — Firas Edition');
  addEl(c, 'p', 'ph-teal', 'Thanks for playing!');
  addEl(c, 'p', '', 'Private fan-made gift. Not affiliated with the NHL, any NHL team, or EA.');
  addButton(c, '', 'BACK', backToTitle);
}

function pageHead(box, title, back) {
  const head = addEl(box, 'div', 'ph-head');
  addButton(head, 'back', 'BACK', back);
  addEl(head, 'h2', '', title);
  return head;
}

function buildSelectPage(box) {
  const rivals = NHL.RIVALS;
  pageHead(box, 'CHOOSE YOUR RIVAL', backToTitle);
  const list = addEl(box, 'div', 'ph-teams scrolls');
  rivals.forEach(function (team, i) {
    const card = addEl(list, 'button', 'ph-team' + (i === game.selectIndex ? ' on' : ''));
    card.type = 'button';
    addBadge(card, team, 30);
    const words = addEl(card, 'span', '');
    addEl(words, 'b', '', team.code);
    addEl(words, 'small', '', team.name);
    addEl(card, 'i', '', team.difficulty).style.color = DIFFICULTY_COLORS[team.difficulty];
    onTap(card, function () {
      if (game.selectIndex === i) return;
      game.selectIndex = i;
      NHL.events.emit('menuMove');
    });
  });
  const team = rivals[game.selectIndex];
  const p = addEl(box, 'div', 'ph-rival');
  const top = addEl(p, 'div', 'ph-row');
  addBadge(top, team, 44);
  const words = addEl(top, 'span', '');
  addEl(words, 'h3', '', team.name.toUpperCase());
  addEl(words, 'b', '', team.difficulty).style.color = DIFFICULTY_COLORS[team.difficulty];
  const style = STYLES[team.style];
  const how = addEl(p, 'div', 'ph-how');
  addEl(how, 'b', '', style.label);
  addEl(how, 'p', '', style.line);
  for (const s of [['SPEED', team.speed], ['SHOOTING', team.shooting], ['GOALIE', team.goalie], ['OVERALL', team.overall]]) {
    const row = addEl(p, 'div', 'ph-stat');
    addEl(row, 'small', '', s[0]);
    const bar = addEl(row, 'i', '');
    addEl(bar, 'u', s[0] === 'OVERALL' ? 'orange' : '').style.width = Math.round(clamp((s[1] - 40) / 59, 0.05, 1) * 100) + '%';
    addEl(row, 'b', '', String(s[1]));
  }
  addButton(p, 'main', 'PLAY  vs  ' + team.code, startPhoneGame);
  const lit = list.children[game.selectIndex];
  if (lit && !pages.seen.select) lit.scrollIntoView({ block: 'nearest' });
  pages.seen.select = true;
}

// What the thumbs do: before the first match, and as CONTROLS in the pause menu
const THUMB_LIST = [
  ['LEFT THUMB', 'Touch anywhere on the left side and push: he skates that way.', 'stick'],
  ['SHOOT', 'Hold to wind up, let go to shoot. Stick up or down picks the corner.', 'shoot'],
  ['PASS', 'To the team-mate with the ring, the way you push. SWITCH: another skater.'],
  ['BURST', 'A short sprint.'],
  ['POKE', 'Knock the puck off his stick. With the puck it is SHIELD: hold it.'],
  ['CHECK', 'A body check. Only the man with the puck!'],
  ['FAKE', 'While you hold SHOOT: slide your thumb up to FAKE.'],
  ['BLOCK', 'SHOOT without the puck: hold to block a shot, or to shoot a pass at once.'],
  ['LINES', 'Tired legs off, fresh legs on (this also happens by itself).'],
  ['CAM', 'Another camera. Next to it: pause.'],
];
function addThumbList(box) {
  const list = addEl(box, 'div', 'ph-thumbs scrolls');
  for (const t of THUMB_LIST) {
    const row = addEl(list, 'div', 'ph-thumb');
    addEl(row, 'b', t[2] || '', t[0]);
    addEl(row, 'span', '', t[1]);
  }
}
function buildHowtoPage(box) {
  const head = addEl(box, 'div', 'ph-head');
  addEl(head, 'h2', '', 'WHAT YOUR THUMBS DO');
  addThumbList(box);
  addButton(head, 'main', 'LET\'S PLAY', startPhoneGame);
}
function buildControlsPage(box) {
  pageHead(box, 'CONTROLS', backToMain);
  addThumbList(box);
}

// ---------------------------------------------------------------------
//  Pause
// ---------------------------------------------------------------------
function scoreLine() {
  return game.teams[0].code + '  ' + game.score[0] + ' - ' + game.score[1] + '  ' + game.teams[1].code + '   ·   ' + (game.overtime ? 'OVERTIME' : periodLabel() + '  ' + clockText());
}

function buildPausePage(box) {
  const head = addEl(box, 'div', 'ph-head');
  addEl(head, 'h2', '', 'PAUSED');
  addEl(head, 'p', 'ph-score', scoreLine());
  const grid = addEl(box, 'div', 'ph-grid');
  for (const item of pageItems()) {
    addButton(grid, item.id === 'resume' ? 'main' : '', item.label, function () { chooseItem(item); });
  }
}

// SETTINGS and RULES: one line per setting, with its explanation under it
function buildSettingsPage(box) {
  const rules = pauseMenu.page === 'rules';
  pageHead(box, rules ? 'RULES' : 'SETTINGS', backToMain);
  const list = addEl(box, 'div', 'ph-list scrolls');
  pageItems().forEach(function (item, i) {
    if (item.id === 'keyhints') return;   // (the words are on the buttons here)
    const row = addEl(list, 'div', 'ph-line');
    if (rules) addPicture(row, 125, 75, function () { ctx.scale(0.5, 0.5); drawRulePicture(RULE_LIST[i].picture, 0, 0); });
    const words = addEl(row, 'div', 'ph-words');
    addEl(words, 'b', '', item.label);
    const help = rules ? RULE_LIST[i].help : typeof item.help === 'function' ? item.help() : item.help;
    if (help) addEl(words, 'small', '', help);
    addValue(row, item);
  });
  if (rules) addEl(list, 'p', 'ph-teal', 'Real NHL rules, the same for both teams. You can switch them at any time, also in the middle of a match.');
}

// The right side of a line: a switch, a value with arrows, or "open"
function addValue(row, item) {
  const value = item.value ? item.value() : '';
  const change = function (dir) {
    return function () {
      const work = function () { changeItem(item, dir); };
      if (item.id === 'graphics' || item.id === 'view') phoneCover('One moment...', work);   // (these take a moment)
      else work();
    };
  };
  const side = addEl(row, 'div', 'ph-value');
  if (!item.change) addButton(side, 'open', value || 'OPEN', function () { chooseItem(item); });
  else if (value === 'ON' || value === 'OFF') addButton(side, 'switch ' + value.toLowerCase(), value, change(1));
  else {
    addButton(side, 'arrow', '◀', change(-1));
    addEl(side, 'b', '', value);
    addButton(side, 'arrow', '▶', change(1));
  }
}

function buildLinesPage(box) {
  pageHead(box, 'LINES & STRATEGY', backToMain);
  const left = addEl(box, 'div', 'ph-list ph-half scrolls');
  for (const item of pageItems()) {
    const row = addEl(left, 'div', 'ph-line');
    const words = addEl(row, 'div', 'ph-words');
    addEl(words, 'b', '', item.id === 'changenow' ? 'CHANGE LINES NOW' : item.label);
    const help = item.id === 'autolines' ? 'Tired players go to the bench by themselves.'
      : item.id === 'changenow' ? 'Fresh legs jump on. During play: the LINES button.' : STRATEGY_HELP[NHL.gameSettings.strategy];
    addEl(words, 'small', '', help);
    if (item.id === 'changenow') {
      const side = addEl(row, 'div', 'ph-value');
      addButton(side, 'open', item.value() || 'CHANGE', function () { chooseItem(item); });
    } else addValue(row, item);
  }
  const right = addEl(box, 'div', 'ph-lines ph-half scrolls');
  if (!game.lines) return;
  const lines = game.lines[0];
  const onIce = game.skaters.filter(function (s) { return s.team === 0; }).map(function (s) { return s.entry; });
  for (const g of [['LINE', lines.forwards], ['PAIR', lines.defence]]) {
    g[1].forEach(function (unit, k) {
      const on = unit.some(function (e) { return onIce.indexOf(e) >= 0; });
      addEl(right, 'h4', on ? 'on' : '', g[0] + ' ' + (k + 1) + (on ? '  ·  ON THE ICE' : ''));
      for (const e of unit) {
        const boxed = game.penalties.find(function (p) { return p.skater.entry === e; });
        const row = addEl(right, 'div', 'ph-man');
        addEl(row, 'span', '', '#' + e.player.number + '  ' + e.player.name + (boxed ? '  ·  PENALTY BOX ' + Math.ceil(boxed.left) + ' s' : ''));
        const bar = addEl(addEl(row, 'i', ''), 'u', e.energy > 0.5 ? 'green' : e.energy > 0.25 ? 'orange' : 'red');
        bar.style.width = Math.round(clamp(e.energy, 0, 1) * 100) + '%';
      }
    });
  }
}

function buildConfirmPage(box) {
  const quit = pauseMenu.confirm === 'quit';
  const c = addEl(box, 'div', 'ph-middle');
  addEl(c, 'h1', '', quit ? 'QUIT TO THE MENU?' : 'RESTART THE MATCH?');
  addEl(c, 'p', '', 'This match will be lost.');
  const row = addEl(c, 'div', 'ph-row');
  addButton(row, '', 'NO, GO BACK', confirmNo);
  addButton(row, 'main', quit ? 'YES, QUIT' : 'YES, RESTART', function () {
    if (quit) confirmYes();
    else phoneCover('Getting the ice ready...', confirmYes);
  });
}

// ---------------------------------------------------------------------
//  During the match: skip, the referee, the break, the result
// ---------------------------------------------------------------------
// The small pause button for pages without the thumb controls
function addPause(box) {
  const b = addButton(box, 'ph-pause', '', function () { setPaused(true, false); });
  b.setAttribute('aria-label', 'Pause');
}

function buildIntroPage(box) {
  addPause(box);
  addButton(box, 'ph-skip main', 'SKIP', endIntro);
}

function buildGoalReplayPage(box) {
  const angle = REPLAY_ANGLES[replay.angle];
  const bug = addEl(box, 'div', 'ph-bug');
  addEl(bug, 'b', '', 'REPLAY');
  if (angle) addEl(bug, 'small', '', angle.label);
  addPause(box);
  addButton(box, 'ph-skip main', 'SKIP', endReplay);
}

function buildBreakPage(box) {
  addPause(box);
  addButton(box, 'ph-next main', game.period >= CONFIG.NUM_PERIODS ? 'ON TO OVERTIME' : 'NEXT PERIOD', function () { mouse.next = true; });
}

function buildCardPage(box) {
  const w = game.whistle;
  const words = RULE_WORDS[w.kind](w);
  addPause(box);
  const card = addEl(box, 'div', 'ph-card' + (words.ours ? '' : ' bad') + (w.first ? ' long' : ''));
  if (w.first) addPicture(card, 170, 102, function () { ctx.scale(0.68, 0.68); drawRulePicture(words.picture || w.kind, 0, 0); });
  const t = addEl(card, 'div', 'ph-words');
  addEl(t, 'h3', '', words.title);
  if (w.first) {
    addEl(t, 'p', '', words.what);
    const next = addEl(t, 'p', '');
    addEl(next, 'b', '', 'NEXT TIME  ');
    next.appendChild(document.createTextNode(touchWords(words.next)));
  } else addEl(t, 'p', '', words.line);
  addButton(card, 'main', 'PLAY ON', function () { mouse.next = true; });
  // How long it stays: a line that gets shorter
  const line = addEl(card, 'div', 'ph-time');
  line.style.animationDuration = Math.max(0.1, game.phaseTimer) + 's';
}

function buildEndPage(box) {
  const c = addEl(box, 'div', 'ph-result');
  const won = game.winner === 0;
  addEl(c, 'h1', won ? 'ph-teal' : 'ph-orange', won ? 'Sharks win! GG Firas 🏆' : game.winner === 1 ? 'Rematch? Even sharks lose sometimes.' : "It's a tie! Rematch?");
  const score = addEl(c, 'div', 'ph-final');
  addBadge(score, game.teams[0], 40);
  addEl(score, 'b', '', game.teams[0].code + '  ' + game.score[0]);
  addEl(score, 'b', '', '-');
  addEl(score, 'b', '', game.score[1] + '  ' + game.teams[1].code);
  addBadge(score, game.teams[1], 40);
  addEl(c, 'p', '', (game.overtime ? 'OVERTIME   ·   ' : '') + 'SHOTS ON GOAL   ' + matchStats.shots[0] + ' - ' + matchStats.shots[1]);
  const row = addEl(c, 'div', 'ph-stars');
  threeStars().forEach(function (p, i) {
    const s = addEl(row, 'div', 'ph-star');
    s.style.borderLeftColor = game.teams[p.team].primary;
    addEl(s, 'small', 'star' + i, ['1ST STAR', '2ND STAR', '3RD STAR'][i]);
    addEl(s, 'b', '', playerLabel(p.who.player).toUpperCase());
    addEl(s, 'small', '', game.teams[p.team].code + '  ·  ' + starLine(p));
  });
  if (game.menuTime > 0.8) addButton(c, 'main', 'TITLE SCREEN', function () { openScreen('title'); });
}

// ---------------------------------------------------------------------
//  The instant replay: drag to look, two fingers to zoom
// ---------------------------------------------------------------------
function buildReplayPage(box) {
  const has3d = NHL.views.mode === '3d' && NHL.views.has3d;
  const glass = addEl(box, 'div', 'ph-glass');
  glass.addEventListener('touchstart', lookStart, { passive: false });
  glass.addEventListener('touchmove', lookMove, { passive: false });
  glass.addEventListener('touchend', lookStart, { passive: false });
  const bug = addEl(box, 'div', 'ph-bug');
  addEl(bug, 'b', '', 'INSTANT REPLAY');
  addEl(bug, 'small', '', has3d ? 'Drag to look around, two fingers to zoom' : 'Look around: 3D view only');
  addButton(box, 'ph-exit', 'BACK', endFreeReplay);
  const bar = addEl(box, 'div', 'ph-controls');
  const time = addEl(bar, 'div', 'ph-timeline');
  pages.bar = addEl(addEl(time, 'i', ''), 'u', '');
  pages.barText = addEl(bar, 'small', 'ph-clock', '');
  const jump = function (e) {
    if (e.cancelable) e.preventDefault();
    const line = time.firstChild.getBoundingClientRect();
    const t = e.touches[0];
    if (!t) return;
    // (turned: the line runs down the glass)
    jumpInReplay(phone.turned ? (t.clientY - line.top) / line.height : (t.clientX - line.left) / line.width);
  };
  time.addEventListener('touchstart', jump, { passive: false });
  time.addEventListener('touchmove', jump, { passive: false });
  const row = addEl(bar, 'div', 'ph-row');
  addButton(row, '', replay.backwards ? 'FORWARDS' : 'REWIND', turnAround);
  addButton(row, '', 'I◀', function () { stepFreeReplay(-1); });
  addButton(row, 'main', replay.playing ? 'PAUSE' : 'PLAY', playOrPause);
  addButton(row, '', '▶I', function () { stepFreeReplay(1); });
  addButton(row, '', 'SPEED ' + FREE_REPLAY.SPEED_NAMES[replay.speedIndex], function () {
    replay.speedIndex = (replay.speedIndex + 1) % FREE_REPLAY.SPEEDS.length;
  });
  if (has3d) addButton(row, '', 'RESET CAMERA', resetFreeCam);
}

function moveTimeline() {
  if (!pages.bar) return;
  const len = freeReplayLength();
  pages.bar.style.width = (len > 0 ? replay.t / len * 100 : 0).toFixed(1) + '%';
  const ago = len - replay.t;
  const text = ago < 0.05 ? 'NOW' : '-' + ago.toFixed(1) + ' s';
  if (pages.barText.textContent !== text) pages.barText.textContent = text;
}

// One finger turns the camera, two zoom
function fingersNow(e) {
  const list = [].map.call(e.targetTouches, phonePoint);
  const a = list[0];
  const b = list[1];
  if (!a) return null;
  return b ? { n: 2, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, wide: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) } : { n: 1, x: a.x, y: a.y, wide: 0 };
}
function lookStart(e) {
  if (e.cancelable) e.preventDefault();
  pages.drag = fingersNow(e);
}
function lookMove(e) {
  if (e.cancelable) e.preventDefault();
  const now = fingersNow(e);
  const from = pages.drag;
  pages.drag = now;
  if (!from || !now || from.n !== now.n || !replay.free) return;
  freeCam.yaw -= (now.x - from.x) * 0.008 / phone.unit;
  freeCam.pitch = clamp(freeCam.pitch + (now.y - from.y) * 0.007 / phone.unit, FREE_REPLAY.MIN_PITCH, FREE_REPLAY.MAX_PITCH);
  if (now.n === 2) zoomFreeCam(from.wide / now.wide);
}

// ---------------------------------------------------------------------
//  Sound, other apps
// ---------------------------------------------------------------------
// A phone only lets sound start when a finger is LIFTED (or a click). After
// a call or a locked screen it sleeps again, so every tap wakes it.
function wakeSound() {
  if (!phone.on) return;
  unlockAudio();
  const a = audio.ctx;
  if (!a || a.state === 'running' || a.state === 'closed') return;
  try {
    const p = a.resume();
    if (p && p.catch) p.catch(function () { /* the next tap tries again */ });
  } catch (err) { /* the same */ }
}
document.addEventListener('touchend', wakeSound, { capture: true, passive: true });
document.addEventListener('click', function (e) {
  wakeSound();
  if (phone.on && e.isTrusted) phoneFullScreen();
}, true);

function sleepSound() {
  if (!phone.on || !audio.ctx || audio.ctx.state !== 'running') return;
  try {
    const p = audio.ctx.suspend();
    if (p && p.catch) p.catch(function () { /* fine */ });
  } catch (err) { /* fine */ }
}
// Another app, a call, a locked screen: silence (the match pauses already, input.js)
document.addEventListener('visibilitychange', function () {
  pages.awake = PAGES.AWAKE;
  if (document.hidden) sleepSound();
});
window.addEventListener('pagehide', function () {
  if (!phone.on) return;
  NHL.events.emit('focusLost');
  sleepSound();
});
window.addEventListener('pageshow', function () { pages.awake = PAGES.AWAKE; });
window.addEventListener('resize', function () {
  pages.awake = PAGES.AWAKE;
  pages.key = '';   // pictures inside a page fit the new size
});

NHL.pages = pages;
