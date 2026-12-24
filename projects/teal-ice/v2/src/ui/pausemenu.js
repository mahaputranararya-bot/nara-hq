// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/ui/pausemenu.js
// =====================================================================
//  What this file does:
//    The TV-style PAUSE MENU (Esc or P during a match), and the game
//    SETTINGS inside it.
//
//      RESUME             back to the game (Esc or P also resume)
//      SETTINGS           game speed, difficulty, camera, view, graphics,
//                         sound, minimap, FPS counter
//      LINES & STRATEGY   who is on the ice, energy bars, auto line changes
//                         on/off, change now, strategy (sim/lines.js)
//      INSTANT REPLAY     (added by the free-camera replay step)
//      CONTROLS           every key in the game
//      RESTART            a new match against the same rival (asks first)
//      QUIT TO MENU       back to the title screen (asks first; Q too)
//
//    Keys: W/S or the arrows move, ENTER or SPACE choose, A/D or the
//    arrows change a setting, Esc goes back. The mouse does the same:
//    every line and button is a clickable area (ui/mouse.js).
//
//    The RULES page inside SETTINGS is in ui/rulecards.js.
//    Settings work right away. GAME SPEED and DIFFICULTY are remembered
//    by the browser here; the others (view, graphics, sound, minimap,
//    FPS) are remembered by their own files, like before.
//
//    It is drawn on the top (2D) canvas, so it looks the same in the 3D
//    view and in Classic 2D, over the frozen match.
//
//  Provides: pauseMenu, PAUSE_ITEMS, SETTINGS_ITEMS, updatePauseMenu,
//            drawPauseMenu, setGameSpeed, setDifficulty,
//            loadGameSettings, setCameraMode, cycleCameraMode
//  Needs:    game, NHL.gameSettings / PACES / applyPace (config.js),
//            applyMatchDifficulty (sim/teams.js), input.js, screens.js
//            (setPaused, goToScreen, startGame), the 2D drawing helpers
//            (render2d/view.js), CONTROLS_LIST (render2d/hud.js), and
//            (if there) GFX / cycleGraphics (render3d/quality.js),
//            toggleView (views.js), openSoundMenu (soundmenu.js),
//            clickArea, clearClickAreas, drawButton (ui/mouse.js)
// =====================================================================

'use strict';

const PACE_SAVE_KEY = 'nhl27-firas-pace';              // 'broadcast' or 'arcade'
const DIFFICULTY_SAVE_KEY = 'nhl27-firas-difficulty';  // 'team', 'easy', 'medium' or 'hard'
const DIFFICULTY_ORDER = ['team', 'easy', 'medium', 'hard'];
const DIFFICULTY_NAMES = { team: 'BY TEAM', easy: 'EASY', medium: 'MEDIUM', hard: 'HARD' };
const AUTOLINES_SAVE_KEY = 'nhl27-firas-autolines';    // 'on' or 'off'
const STRATEGY_SAVE_KEY = 'nhl27-firas-strategy';      // 'balanced', 'attack' or 'defend'
const STRATEGY_ORDER = ['balanced', 'attack', 'defend'];
const CAMERA_SAVE_KEY = 'nhl27-firas-camera';          // 'tv', 'behind' or 'overhead'
const HINTS_SAVE_KEY = 'nhl27-firas-keyhints';         // 'on' or 'off'
const RULE_SAVE_KEY = 'nhl27-firas-rule-';             // + the rule's name: 'on' or 'off' (ui/rulecards.js)
const STRATEGY_HELP = {
  balanced: 'BALANCED: one player chases the puck, the defence hold the blue line when you attack.',
  attack: 'ATTACK: two hunt the puck, two at the net. Pass to them! More goals for both teams, and tired legs. Best when behind late.',
  defend: 'DEFEND: one chases, the rest fall back in two lines. Fewer chances for them, and fewer for you.',
};

const pauseMenu = {
  page: 'main',     // 'main', 'settings', 'controls' (later steps add more pages)
  index: 0,         // highlighted line on the current page
  confirm: null,    // 'restart' or 'quit' while asking "are you sure?"
  t: 0,             // seconds since the menu opened (for the slide-in)
};

// ---------------------------------------------------------------------
//  Remembered game settings
// ---------------------------------------------------------------------
function readSetting(key) {
  try { return window.localStorage.getItem(key); } catch (err) { return null; }
}
function writeSetting(key, value) {
  try { window.localStorage.setItem(key, value); } catch (err) { /* not allowed: just not remembered */ }
}

// Called once when the page opens (below)
function loadGameSettings() {
  const pace = readSetting(PACE_SAVE_KEY);
  if (PACES[pace]) NHL.gameSettings.pace = pace;
  const difficulty = readSetting(DIFFICULTY_SAVE_KEY);
  if (DIFFICULTY_ORDER.indexOf(difficulty) >= 0) NHL.gameSettings.difficulty = difficulty;
  const autoLines = readSetting(AUTOLINES_SAVE_KEY);
  if (autoLines === 'on' || autoLines === 'off') NHL.gameSettings.autoLines = autoLines === 'on';
  const strategy = readSetting(STRATEGY_SAVE_KEY);
  if (STRATEGY_ORDER.indexOf(strategy) >= 0) NHL.gameSettings.strategy = strategy;
  const camera = readSetting(CAMERA_SAVE_KEY);
  if (camera === 'tv' || camera === 'behind' || camera === 'overhead') NHL.gameSettings.camera = camera;
  if (readSetting(HINTS_SAVE_KEY) === 'off') NHL.gameSettings.keyHints = false;
  for (const name in NHL.gameSettings.rules) if (readSetting(RULE_SAVE_KEY + name) === 'off') NHL.gameSettings.rules[name] = false;
  applyPace(NHL.gameSettings.pace);
}

// Change GAME SPEED now (and for the next matches)
function setGameSpeed(name) {
  if (!PACES[name]) return;
  applyPace(name);
  applyMatchDifficulty();   // the speed ratings differ a little per pace
  writeSetting(PACE_SAVE_KEY, name);
}

// Change DIFFICULTY now (and for the next matches)
function setDifficulty(name) {
  if (DIFFICULTY_ORDER.indexOf(name) < 0) return;
  NHL.gameSettings.difficulty = name;
  writeSetting(DIFFICULTY_SAVE_KEY, name);
  applyMatchDifficulty();
}

function stepIn(list, value, dir) {
  const i = list.indexOf(value);
  return list[(Math.max(0, i) + dir + list.length) % list.length];
}

// ---------------------------------------------------------------------
//  The pages
// ---------------------------------------------------------------------
// The main list. Later steps push more items in (with "before" = the id
// they go in front of). "show" can hide an item for now.
const PAUSE_ITEMS = [
  { id: 'resume', label: 'RESUME', help: 'Back to the game (Esc or P).', run: function () { setPaused(false); } },
  { id: 'settings', label: 'SETTINGS', help: 'Game speed, difficulty, camera, graphics, sound, minimap.',
    run: function () { openPausePage('settings'); } },
  { id: 'controls', label: 'CONTROLS', help: 'Every key in the game.', run: function () { openPausePage('controls'); } },
  { id: 'restart', label: 'RESTART', help: 'A new match against the same team.', run: function () { pauseMenu.confirm = 'restart'; } },
  { id: 'quit', label: 'QUIT TO MENU', help: 'Back to the title screen (Q).', run: function () { pauseMenu.confirm = 'quit'; } },
];

function addPauseItem(item, beforeId) {
  const i = PAUSE_ITEMS.findIndex(function (it) { return it.id === beforeId; });
  if (i < 0) PAUSE_ITEMS.push(item);
  else PAUSE_ITEMS.splice(i, 0, item);
}

// The settings: each has a value to show and change(dir) for left/right.
const SETTINGS_ITEMS = [
  { id: 'pace', label: 'GAME SPEED',
    value: function () { return PACES[NHL.gameSettings.pace].label; },
    change: function (dir) { setGameSpeed(stepIn(PACE_ORDER, NHL.gameSettings.pace, dir)); },
    help: function () {
      return NHL.gameSettings.pace === 'broadcast'
        ? 'BROADCAST: close to a real NHL game on TV (top speed about 40 km/h, slapshots up to about 170 km/h).'
        : 'ARCADE: the fast original feel (quicker skating, bigger bursts, rocket shots).';
    } },
  { id: 'difficulty', label: 'DIFFICULTY',
    value: function () { return DIFFICULTY_NAMES[NHL.gameSettings.difficulty]; },
    change: function (dir) { setDifficulty(stepIn(DIFFICULTY_ORDER, NHL.gameSettings.difficulty, dir)); },
    help: function () {
      return NHL.gameSettings.difficulty === 'team'
        ? 'BY TEAM: the rival plays with its own ratings (the EASY / MEDIUM / HARD on the team cards).'
        : 'Every rival is as strong as a ' + DIFFICULTY_NAMES[NHL.gameSettings.difficulty] + ' team, but keeps its own style.';
    } },
  { id: 'view', label: 'VIEW',
    value: function () { return NHL.views.mode === '3d' ? '3D' : 'CLASSIC 2D'; },
    change: function () { NHL.events.emit('viewToggle'); },
    help: function () { return 'The 3D TV view or the top-down Classic 2D view (V). The game is the same in both.'; } },
  { id: 'graphics', label: '3D GRAPHICS',
    value: function () {
      if (typeof GFX === 'undefined') return '-';
      return GFX.choice === 'auto' ? 'AUTO (' + CONFIG.GRAPHICS[GFX.level].label + ')' : CONFIG.GRAPHICS[GFX.level].label;
    },
    change: function (dir) {
      if (typeof GFX === 'undefined') return;
      // cycleGraphics() always goes one forward; to go back, start two back
      if (dir < 0) GFX.choice = stepIn(GRAPHICS_ORDER, GFX.choice, -2);
      cycleGraphics();
    },
    help: function () { return 'AUTO, LOW, MEDIUM or HIGH (G). LOW is fastest on old laptops.'; } },
  { id: 'sound', label: 'SOUND',
    value: function () { return audio.muted ? 'OFF' : 'ON'; },
    change: function () { NHL.events.emit('muteToggle'); },
    help: function () { return 'Sound on or off (M).'; } },
  { id: 'soundmenu', label: 'SOUND SETTINGS...',
    value: function () { return ''; },
    enter: function () { openSoundMenu(); },
    help: function () { return 'ENTER: volumes, the sound check and your own sound files (O).'; } },
  { id: 'minimap', label: 'MINIMAP',
    value: function () { return minimap.on ? 'ON' : 'OFF'; },
    change: function () { NHL.events.emit('minimapToggle'); },
    help: function () { return 'The small top-down rink in the corner of the 3D view (N).'; } },
  { id: 'fps', label: 'FPS COUNTER',
    value: function () { return typeof GFX !== 'undefined' && GFX.showFps ? 'ON' : 'OFF'; },
    change: function () { NHL.events.emit('fpsToggle'); },
    help: function () { return 'Shows how many pictures per second your laptop draws (F).'; } },
];

function addSettingsItem(item, beforeId) {
  const i = SETTINGS_ITEMS.findIndex(function (it) { return it.id === beforeId; });
  if (i < 0) SETTINGS_ITEMS.push(item);
  else SETTINGS_ITEMS.splice(i, 0, item);
}

// Extra pages added by later steps: name -> { title, items, draw, update }
const PAUSE_PAGES = {};

function visibleItems(list) {
  return list.filter(function (it) { return !it.show || it.show(); });
}

function pageItems() {
  if (pauseMenu.page === 'main') return visibleItems(PAUSE_ITEMS);
  if (pauseMenu.page === 'settings') return visibleItems(SETTINGS_ITEMS);
  const extra = PAUSE_PAGES[pauseMenu.page];
  return extra && extra.items ? visibleItems(extra.items()) : [];
}

function openPausePage(name) {
  pauseMenu.page = name;
  pauseMenu.index = 0;
  NHL.events.emit('menuSelect');
}

function backToMain() {
  const from = pauseMenu.page;
  // (a page inside another page goes back to that one: RULES -> SETTINGS)
  pauseMenu.page = PAUSE_PAGES[from] && PAUSE_PAGES[from].parent ? PAUSE_PAGES[from].parent : 'main';
  pauseMenu.index = Math.max(0, pageItems().findIndex(function (it) { return it.id === from; }));
  NHL.events.emit('menuBack');
}

// The menu opens fresh every time the match pauses
NHL.events.on('pause', function () {
  pauseMenu.page = 'main';
  pauseMenu.index = 0;
  pauseMenu.confirm = null;
  pauseMenu.t = 0;
});

// The answers to "are you sure?" (keys and buttons)
function confirmYes() {
  const what = pauseMenu.confirm;
  if (!what) return;
  pauseMenu.confirm = null;
  NHL.events.emit('menuSelect');
  if (what === 'quit') goToScreen('title');
  else startGame(game.teams[1].code);
}
function confirmNo() {
  pauseMenu.confirm = null;
  NHL.events.emit('menuBack');
}

// ENTER on a line of a list (a click does the same)
function chooseItem(item) {
  if (item.run) item.run();
  else if (item.enter) { item.enter(); NHL.events.emit('menuSelect'); }
  else if (item.change) changeItem(item, 1);
}
function changeItem(item, dir) {
  item.change(dir);
  NHL.events.emit('menuMove');
}

// ---------------------------------------------------------------------
//  Keys (one game step; called by updatePlay in screens.js while paused)
// ---------------------------------------------------------------------
function updatePauseMenu(dt) {
  pauseMenu.t += dt;
  // "Are you sure?"
  if (pauseMenu.confirm) {
    if (confirmPressed() || wasPressed('KeyY')) confirmYes();
    else if (wasPressed('Escape') || wasPressed('Backspace')) confirmNo();
    return;
  }
  if (wasPressed('KeyQ')) {   // the shortcut to quit. It asks first: Q is also the poke key
    pauseMenu.confirm = 'quit';
    return;
  }
  if (wasPressed('KeyP')) {
    setPaused(false);
    return;
  }
  const extra = PAUSE_PAGES[pauseMenu.page];
  if (extra && extra.update && extra.update(dt) === true) return;   // the page used the keys itself
  if (wasPressed('Escape') || wasPressed('Backspace')) {
    if (pauseMenu.page === 'main') setPaused(false);
    else backToMain();
    return;
  }
  const items = pageItems();
  if (pauseMenu.page === 'controls') {
    if (confirmPressed()) backToMain();
    return;
  }
  if (items.length === 0) return;
  let i = clamp(pauseMenu.index, 0, items.length - 1);
  if (menuPressed('ArrowDown') || menuPressed('KeyS')) i = (i + 1) % items.length;
  if (menuPressed('ArrowUp') || menuPressed('KeyW')) i = (i + items.length - 1) % items.length;
  if (i !== pauseMenu.index) NHL.events.emit('menuMove');
  pauseMenu.index = i;
  const item = items[i];
  const left = menuPressed('ArrowLeft') || menuPressed('KeyA');
  const right = menuPressed('ArrowRight') || menuPressed('KeyD');
  if (item.change && (left || right)) changeItem(item, left ? -1 : 1);
  else if (confirmPressed()) chooseItem(item);
}

// ---------------------------------------------------------------------
//  Drawing (on the top 2D canvas, over the frozen match)
// ---------------------------------------------------------------------
const PAUSE_LOOK = {
  panelX: 70, panelW: 470,
  itemH: 46, itemGap: 8,
  top: 210,
};

function drawPauseMenu() {
  const L = PAUSE_LOOK;
  const slide = Math.min(1, pauseMenu.t / 0.18);
  const ease = 1 - Math.pow(1 - slide, 3);
  // Dim the frozen game, darker on the left behind the menu
  const grad = ctx.createLinearGradient(0, 0, VIEW_W, 0);
  grad.addColorStop(0, 'rgba(3, 8, 10, 0.94)');
  grad.addColorStop(0.5, 'rgba(3, 8, 10, 0.72)');
  grad.addColorStop(1, 'rgba(3, 8, 10, 0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  clearClickAreas();   // the mouse (ui/mouse.js): only this menu can be clicked now

  ctx.save();
  ctx.translate((ease - 1) * 120, 0);
  ctx.globalAlpha = ease;
  drawPauseHeader();
  const titles = { main: 'PAUSED', settings: 'SETTINGS', controls: 'CONTROLS' };
  const extra = PAUSE_PAGES[pauseMenu.page];
  const title = extra ? extra.title : titles[pauseMenu.page];
  drawText(title, L.panelX, L.top - 42, 40, COLORS.white, 'left');
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(L.panelX, L.top - 16, 64, 4);
  if (pauseMenu.page !== 'main') drawButton('back', 584, L.top - 62, 130, 36, 'BACK', backToMain, { key: 'ESC', size: 17 });

  if (pauseMenu.page === 'controls') drawControlsPage();
  else if (extra && extra.draw) extra.draw();
  else drawPauseList(pageItems());
  ctx.restore();

  if (pauseMenu.confirm) drawConfirmBox();
  drawPauseFooter();
}

// Score, period and clock at the top, like the TV graphics during a break
function drawPauseHeader() {
  const L = PAUSE_LOOK;
  const home = game.teams[0];
  const away = game.teams[1];
  const y = 70;
  ctx.fillStyle = 'rgba(8, 14, 16, 0.92)';
  roundedRectPath(L.panelX, y - 26, 470, 52, 6);
  ctx.fill();
  ctx.fillStyle = home.primary;
  ctx.fillRect(L.panelX, y - 26, 8, 52);
  ctx.fillStyle = away.primary;
  ctx.fillRect(L.panelX + 462, y - 26, 8, 52);
  drawText(home.code, L.panelX + 26, y, 26, COLORS.white, 'left');
  drawText(String(game.score[0]), L.panelX + 140, y, 30, COLORS.orange, 'center');
  drawText(String(game.score[1]), L.panelX + 200, y, 30, COLORS.white, 'center');
  drawText(away.code, L.panelX + 230, y, 26, COLORS.white, 'left');
  drawText(periodLabel() + '  ' + clockText(), L.panelX + 448, y, 20, '#9fc7cc', 'right');
  drawText('GAME SPEED: ' + PACES[NHL.gameSettings.pace].label + '   ·   ' + (game.difficultyLabel || away.difficulty),
    L.panelX + 4, y + 44, 14, '#9fc7cc', 'left', FONT_TEXT);
}

function drawPauseList(items, noHelp) {
  const L = PAUSE_LOOK;
  const hasValues = items.some(function (it) { return it.value; });
  // Long lists get a little tighter so they stay above the footer
  const tight = items.length > 8;
  const itemH = items.length > 10 ? 37 : tight ? 40 : L.itemH;
  const gap = items.length > 10 ? 5 : tight ? 6 : L.itemGap;
  items.forEach(function (item, i) {
    const y = L.top + i * (itemH + gap);
    const on = i === pauseMenu.index;
    ctx.fillStyle = on ? 'rgba(0, 163, 173, 0.95)' : 'rgba(12, 22, 25, 0.88)';
    roundedRectPath(L.panelX, y, L.panelW, itemH, 5);
    ctx.fill();
    if (on) {
      ctx.fillStyle = COLORS.orange;
      ctx.fillRect(L.panelX, y, 8, itemH);
    }
    const disabled = item.enabled && !item.enabled();
    const color = disabled ? '#5d7478' : COLORS.white;
    // The mouse: moving over a line lights it up, a click is ENTER. A setting
    // has two halves: left = the value before, right = the next one.
    clickArea('item' + i, L.panelX, y, L.panelW, itemH, {
      hover: function () {
        if (pauseMenu.index === i) return;
        pauseMenu.index = i;
        NHL.events.emit('menuMove');
      },
      click: function (mx) {
        if (item.change) changeItem(item, mx < L.panelX + L.panelW / 2 ? -1 : 1);
        else chooseItem(item);
      },
    });
    drawText(item.label, L.panelX + 24, y + itemH / 2 + 1, 21, color, 'left');
    if (hasValues && item.value) {
      const value = item.value();
      if (value) {
        drawText(value, L.panelX + L.panelW - 40, y + itemH / 2 + 1, 19, on ? COLORS.white : COLORS.orange, 'right');
        if (on && item.change) {
          drawText('◀', L.panelX + L.panelW - 50 - ctx.measureText(value).width - 4, y + itemH / 2 + 1, 14, COLORS.white, 'right', FONT_TEXT);
          drawText('▶', L.panelX + L.panelW - 24, y + itemH / 2 + 1, 14, COLORS.white, 'center', FONT_TEXT);
        }
      }
    }
  });
  // What the highlighted line does
  const item = items[clamp(pauseMenu.index, 0, items.length - 1)];
  if (item && !noHelp) {
    const help = typeof item.help === 'function' ? item.help() : item.help;
    if (help) drawWrapped(help, 600, 240, 560, 22, '#dff4f6');
  }
}

// Simple word wrap for the help text on the right. Returns the y of the next line.
function drawWrapped(text, x, y, maxWidth, size, color) {
  ctx.font = size + 'px ' + FONT_TEXT;
  const words = String(text).split(' ');
  let line = '';
  let row = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      drawText(line, x, y + row * (size + 8), size, color, 'left', FONT_TEXT);
      line = word;
      row += 1;
    } else {
      line = test;
    }
  }
  if (line) drawText(line, x, y + row * (size + 8), size, color, 'left', FONT_TEXT);
  return y + (row + 1) * (size + 8);
}

function drawControlsPage() {
  const L = PAUSE_LOOK;
  const list = CONTROLS_LIST;
  const half = Math.ceil(list.length / 2);
  list.forEach(function (row, i) {
    const col = i < half ? 0 : 1;
    const r = col === 0 ? i : i - half;
    const x = L.panelX + col * 580;
    const y = L.top + 22 + r * 34;
    ctx.fillStyle = 'rgba(12, 22, 25, 0.85)';
    roundedRectPath(x, y - 14, 160, 28, 4);
    ctx.fill();
    drawTextToFit(row[0], x + 80, y + 1, 16, 150, COLORS.orange, 'center');
    drawTextToFit(row[1], x + 172, y + 1, 17, 395, '#dff4f6', 'left', FONT_TEXT);
  });
}

function drawConfirmBox() {
  clearClickAreas();   // only YES and NO can be clicked now
  const w = 560;
  const h = 190;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(10, 18, 20, 0.97)';
  roundedRectPath(x, y, w, h, 8);
  ctx.fill();
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(x, y, w, 6);
  const quit = pauseMenu.confirm === 'quit';
  const what = quit ? 'QUIT TO THE MENU?' : 'RESTART THE MATCH?';
  drawText(what, VIEW_W / 2, y + 56, 32, COLORS.white);
  drawText('This match will be lost.', VIEW_W / 2, y + 92, 18, '#9fc7cc', 'center', FONT_TEXT);
  drawButton('yes', x + 30, y + 122, 240, 44, quit ? 'YES, QUIT' : 'YES, RESTART', confirmYes, { key: 'ENTER', size: 19 });
  drawButton('no', x + w - 270, y + 122, 240, 44, 'NO, GO BACK', confirmNo, { key: 'ESC', size: 19 });
}

function drawPauseFooter() {
  let text;
  if (pauseMenu.confirm) return;
  if (pauseMenu.page === 'main') text = 'W/S or ↑↓  choose     ENTER  select     ESC  resume          or use the mouse';
  else if (pauseMenu.page === 'settings') text = 'W/S or ↑↓  choose     A/D or ←→  change     ESC  back          mouse: click the left or the right half of a line';
  else if (PAUSE_PAGES[pauseMenu.page] && PAUSE_PAGES[pauseMenu.page].footer) text = PAUSE_PAGES[pauseMenu.page].footer;
  else text = 'ESC  back';
  ctx.fillStyle = 'rgba(8, 14, 16, 0.9)';
  ctx.fillRect(0, VIEW_H - 40, VIEW_W, 40);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(0, VIEW_H - 40, VIEW_W, 3);
  drawText(text, VIEW_W / 2, VIEW_H - 19, 16, '#cfe9ec', 'center', FONT_TEXT);
}

// ---------------------------------------------------------------------
//  LINES & STRATEGY page (stamina and line changes: sim/lines.js)
// ---------------------------------------------------------------------
const LINES_ITEMS = [
  { id: 'autolines', label: 'AUTO LINE CHANGES',
    value: function () { return NHL.gameSettings.autoLines ? 'ON' : 'OFF'; },
    change: function () {
      NHL.gameSettings.autoLines = !NHL.gameSettings.autoLines;
      writeSetting(AUTOLINES_SAVE_KEY, NHL.gameSettings.autoLines ? 'on' : 'off');
      if (game.lines) game.lines[0].auto = NHL.gameSettings.autoLines;
    } },
  { id: 'changenow', label: 'CHANGE LINES NOW (X)',
    value: function () { return game.lines && (game.lines[0].wantF || game.lines[0].wantD) ? 'CALLED' : ''; },
    enter: function () { requestLineChange(0, 'both', true); } },
  { id: 'strategy', label: 'STRATEGY',
    value: function () { return NHL.gameSettings.strategy.toUpperCase(); },
    change: function (dir) {
      NHL.gameSettings.strategy = stepIn(STRATEGY_ORDER, NHL.gameSettings.strategy, dir);
      writeSetting(STRATEGY_SAVE_KEY, NHL.gameSettings.strategy);
    } },
];

PAUSE_PAGES.lines = {
  title: 'LINES & STRATEGY',
  items: function () { return LINES_ITEMS; },
  footer: 'W/S choose     A/D change     ENTER select     ESC back          mouse: click the left or the right half of a line',
  draw: function () {
    drawPauseList(LINES_ITEMS, true);
    const item = LINES_ITEMS[clamp(pauseMenu.index, 0, LINES_ITEMS.length - 1)];
    let help = '';
    if (item.id === 'autolines') help = 'ON: your tired players go to the bench by themselves (when the puck is out of your zone, or at a faceoff). X always changes now.';
    else if (item.id === 'changenow') help = 'ENTER: the line and the pair on the ice skate to the bench and the others jump on.';
    else help = STRATEGY_HELP[NHL.gameSettings.strategy];
    drawWrapped(help, PAUSE_LOOK.panelX, PAUSE_LOOK.top + 3 * (PAUSE_LOOK.itemH + PAUSE_LOOK.itemGap) + 18, PAUSE_LOOK.panelW, 17, '#dff4f6');
    drawLinesTable(600, 206);
  },
};
addPauseItem({ id: 'lines', label: 'LINES & STRATEGY', help: 'Who is on the ice, everyone\'s energy, line changes, strategy.',
  run: function () { openPausePage('lines'); } }, 'controls');

// The Sharks' lines with every player's energy
function drawLinesTable(x, y) {
  if (!game.lines) return;
  const lines = game.lines[0];
  const onIce = game.skaters.filter(function (s) { return s.team === 0; }).map(function (s) { return s.entry; });
  const groups = [
    ['FORWARDS', lines.forwards, 'LINE', lines.fOn],
    ['DEFENCE', lines.defence, 'PAIR', lines.dOn],
  ];
  let row = y;
  ctx.fillStyle = 'rgba(8, 14, 16, 0.85)';
  roundedRectPath(x - 16, y - 18, 600, 336, 8);
  ctx.fill();
  for (const g of groups) {
    drawText(g[0], x, row, 18, COLORS.teal, 'left');
    row += 28;
    g[1].forEach(function (unit, k) {
      const on = unit.some(function (e) { return onIce.indexOf(e) >= 0; });
      drawText(g[2] + ' ' + (k + 1), x, row + 2, 15, on ? COLORS.white : '#7d9497', 'left');
      if (on) {
        ctx.fillStyle = COLORS.orange;
        roundedRectPath(x + 66, row - 8, 62, 18, 4);
        ctx.fill();
        drawText('ON ICE', x + 97, row + 1, 11, COLORS.black, 'center');
      }
      unit.forEach(function (e, j) {
        const yy = row + j * 22;
        const boxed = game.penalties.find(function (p) { return p.skater.entry === e; });
        drawTextToFit('#' + e.player.number + '  ' + e.player.name + (boxed ? '  PENALTY BOX ' + Math.ceil(boxed.left) + ' s' : ''), x + 145, yy + 1, 15, 230, on ? '#dff4f6' : '#9fb3b6', 'left', FONT_TEXT);
        drawEnergyBar(x + 390, yy - 4, 150, 9, e.energy);
      });
      row += unit.length * 22 + 10;
    });
    row += 8;
  }
}

// "LINE CHANGE" note when the Sharks change
NHL.events.on('lineChangeCall', function (e) {
  if (e.team === 0 && game.screen === 'play' && typeof showNote === 'function') {
    showNote(e.manual ? 'LINE CHANGE!' : 'LINE CHANGE: tired legs off, fresh legs on');
  }
});

// ---------------------------------------------------------------------
//  CAMERA (render3d/playcams.js) and INSTANT REPLAY (replaycam.js)
// ---------------------------------------------------------------------
const CAMERA_LIST = ['tv', 'behind', 'overhead'];
const CAMERA_LABELS = { tv: 'TV', behind: 'BEHIND PLAYER', overhead: 'OVERHEAD' };
const CAMERA_HELP = {
  tv: 'TV: the broadcast camera up in the stands (C changes the camera during play).',
  behind: 'BEHIND PLAYER: low behind you, looking at the net you attack. W skates toward that net. In your end it rises behind your own net (C changes).',
  overhead: 'OVERHEAD: high above the ice, the whole width of the rink in view (C changes).',
};

function setCameraMode(name) {
  if (CAMERA_LIST.indexOf(name) < 0) return;
  NHL.gameSettings.camera = name;
  writeSetting(CAMERA_SAVE_KEY, name);
}

// C during play: the next camera (3D only)
function cycleCameraMode() {
  if (NHL.views.mode !== '3d' || !NHL.views.has3d) {
    if (typeof showNote === 'function') showNote('CAMERAS: 3D VIEW ONLY (V)');
    return;
  }
  setCameraMode(stepIn(CAMERA_LIST, NHL.gameSettings.camera, 1));
  if (typeof showNote === 'function') showNote('CAMERA: ' + CAMERA_LABELS[NHL.gameSettings.camera]);
  NHL.events.emit('menuMove');
}

addSettingsItem({ id: 'camera', label: 'CAMERA',
  value: function () { return CAMERA_LABELS[NHL.gameSettings.camera] || 'TV'; },
  change: function (dir) { setCameraMode(stepIn(CAMERA_LIST, NHL.gameSettings.camera, dir)); },
  help: function () { return CAMERA_HELP[NHL.gameSettings.camera] + ' 3D view only.'; } }, 'graphics');

// KEY HINTS: the small strip with what the keys do right now (render2d/aim.js)
addSettingsItem({ id: 'keyhints', label: 'KEY HINTS',
  value: function () { return NHL.gameSettings.keyHints ? 'ON' : 'OFF'; },
  change: function () {
    NHL.gameSettings.keyHints = !NHL.gameSettings.keyHints;
    writeSetting(HINTS_SAVE_KEY, NHL.gameSettings.keyHints ? 'on' : 'off');
  },
  help: function () { return 'The small strip at the bottom that shows what SPACE, E, Q and R do right now.'; } });

addPauseItem({ id: 'instantreplay', label: 'INSTANT REPLAY',
  help: 'Watch the last 7 seconds again with a camera you move: orbit, zoom, slow motion, pause, step and rewind.',
  show: function () { return typeof replay !== 'undefined' && !replay.active; },
  run: function () {
    if (startFreeReplay()) NHL.events.emit('menuSelect');
    else if (typeof showNote === 'function') showNote('NOTHING TO REPLAY YET');
  } }, 'controls');

loadGameSettings();
