// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/screens.js
// =====================================================================
//  What this file does:
//    Draws the menu screens on the canvas: title, credits, team select
//    (a scrolling grid of all the rivals) and the result screen.
//    What the keys DO on each screen is in src/ui/screens.js.
//    (Phase 6 replaces these with sharper HTML menus.)
//
//  Provides: SELECT_LAYOUT, DIFFICULTY_COLORS, MENU, drawMenuBackground,
//            drawTitleScreen, drawCreditsScreen, drawSelectScreen,
//            drawEndScreen, drawEndButton, drawSharkFin, drawStatBar,
//            TITLE_CLICKS, TITLE_CHIPS, drawKeyChips, selectView
//  Needs:    view.js, effects.js (confetti), COLORS, game, NHL.RIVALS,
//            NHL.HOME_TEAM, NHL.dataProblems, drawMuteIcon (hud.js),
//            clickArea / drawButton (ui/mouse.js), openScreen, backToTitle,
//            playChosenRival (ui/screens.js)
// =====================================================================

'use strict';

const DIFFICULTY_COLORS = { EASY: '#5fd38d', MEDIUM: COLORS.orange, HARD: '#ff5a5a' };

// MENU.over3d is true while a menu is drawn over the live 3D arena
// (render3d/menus.js): the backgrounds are then see-through dark glass.
const MENU = { over3d: false };

// Dark teal night sky fading down to the water
function drawMenuBackground() {
  if (MENU.over3d) {
    const glass = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    glass.addColorStop(0, 'rgba(2, 10, 12, 0.82)');
    glass.addColorStop(0.5, 'rgba(2, 10, 12, 0.58)');
    glass.addColorStop(1, 'rgba(2, 10, 12, 0.86)');
    ctx.fillStyle = glass;
    ctx.fillRect(VIEW_LEFT, 0, VIEW_RIGHT - VIEW_LEFT, VIEW_H);
    return;
  }
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#031012');
  sky.addColorStop(1, '#0b2b30');
  ctx.fillStyle = sky;
  ctx.fillRect(VIEW_LEFT, 0, VIEW_RIGHT - VIEW_LEFT, VIEW_H);
}


// ---------------------------------------------------------------------
//  TITLE
// ---------------------------------------------------------------------
function drawTitleScreen() {
  drawMenuBackground();
  if (phoneOn()) return;   // (the menus for fingers: src/phone/pages.js)
  drawWater(470);

  // A shark fin glides across the water, bobbing gently, and loops around
  const loop = 9;                                      // seconds to cross the screen
  const t = (game.menuTime % loop) / loop;
  const finX = -120 + t * (VIEW_W + 240);
  const finY = 470 + Math.sin(game.menuTime * 2.2) * 3;
  drawWake(finX, finY);
  drawSharkFin(finX, finY, 1);

  drawTitleLogo(175);
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(VIEW_W / 2 - 300, 248, 600, 7);
  drawText('Made exclusively for Firas 🦈', VIEW_W / 2, 310, 34, '#7fe3e8', 'center', FONT_TEXT);

  const blink = Math.floor(game.menuTime * 2) % 2 === 0;
  drawButton('play', VIEW_W / 2 - 170, 580, 340, 56, 'PLAY', TITLE_CLICKS.play, { key: 'SPACE', size: 30, on: blink });
  drawKeyChips([TITLE_CHIPS.credits, TITLE_CHIPS.logos, TITLE_CHIPS.sounds, TITLE_CHIPS.mute, TITLE_CHIPS.view], VIEW_W / 2, 662, 'center');
  drawMuteIcon();
}

// What a click does on the title screen: the same as the keys (ui/screens.js, ui/logos.js, ui/soundmenu.js)
const TITLE_CLICKS = {
  play: function () { openScreen('select'); },
  credits: function () { openScreen('credits'); },
  logos: function () { openLogoMenu(); },
  sounds: function () { openSoundMenu(); },
};
const TITLE_CHIPS = {
  credits: { id: 'credits', key: 'C', label: 'credits', click: TITLE_CLICKS.credits },
  logos: { id: 'logos', key: 'L', label: 'custom content (logos)', click: TITLE_CLICKS.logos },
  sounds: { id: 'sounds', key: 'O', label: 'sound settings', click: TITLE_CLICKS.sounds },
  mute: { id: 'mute', key: 'M', label: 'sound on/off', click: function () { NHL.events.emit('muteToggle'); } },
  view: { id: 'view', key: 'V', label: '3D / Classic 2D', click: function () { NHL.events.emit('viewToggle'); } },
  graphics: { id: 'graphics', key: 'G', label: 'graphics', click: function () { NHL.events.emit('graphicsToggle'); } },
  fps: { id: 'fps', key: 'F', label: 'FPS', click: function () { NHL.events.emit('fpsToggle'); } },
};

// A row of small "key + what it does" buttons. x = the left end, or the middle ('center')
function drawKeyChips(chips, x, y, align) {
  const gap = 8;
  ctx.font = '15px ' + FONT_TEXT;
  const widths = chips.map(function (c) { return ctx.measureText(c.key + '  ' + c.label).width + 22; });
  const total = widths.reduce(function (sum, w) { return sum + w + gap; }, -gap);
  let left = align === 'center' ? x - total / 2 : x;
  chips.forEach(function (c, i) {
    const lit = mouseIsOver(c.id);
    ctx.fillStyle = lit ? 'rgba(0, 163, 173, 0.96)' : 'rgba(12, 26, 30, 0.8)';
    roundedRectPath(left, y - 15, widths[i], 30, 4);
    ctx.fill();
    drawText(c.key, left + 11, y + 1, 15, lit ? COLORS.white : COLORS.orange, 'left', FONT_TEXT);
    drawText(c.label, left + widths[i] - 11, y + 1, 15, lit ? COLORS.white : '#9fc7cc', 'right', FONT_TEXT);
    clickArea(c.id, left, y - 15, widths[i], 30, { click: c.click });
    left += widths[i] + gap;
  });
}

// "NHL 27 — FIRAS EDITION" on one line: NHL 27 in white, the rest in
// orange, with a teal shadow. The size shrinks to fit the screen.
function drawTitleLogo(y) {
  const part1 = 'NHL 27';
  const part2 = ' — FIRAS EDITION';
  let size = 96;
  ctx.font = size + 'px ' + FONT_BIG;
  while (size > 30 && ctx.measureText(part1 + part2).width > VIEW_W - 90) {
    size -= 2;
    ctx.font = size + 'px ' + FONT_BIG;
  }
  const fullWidth = ctx.measureText(part1 + part2).width;
  const width1 = ctx.measureText(part1).width;
  const x = VIEW_W / 2 - fullWidth / 2;
  drawText(part1 + part2, x + 5, y + 6, size, COLORS.tealDark, 'left');
  drawText(part1, x, y, size, COLORS.white, 'left');
  drawText(part2, x + width1, y, size, COLORS.orange, 'left');
}

// Calm water: a teal band with a few moving wave lines
function drawWater(top) {
  const water = ctx.createLinearGradient(0, top, 0, top + 90);
  water.addColorStop(0, '#0d5a61');
  water.addColorStop(1, '#06363b');
  ctx.fillStyle = water;
  ctx.fillRect(0, top, VIEW_W, 90);
  ctx.strokeStyle = 'rgba(160, 235, 240, 0.35)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 3; row++) {
    const y = top + 18 + row * 24;
    const shift = (game.menuTime * (30 + row * 15)) % 80;
    ctx.beginPath();
    for (let x = -80 + shift; x < VIEW_W; x += 80) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 20, y - 5, x + 40, y);
    }
    ctx.stroke();
  }
}

// White foam lines trailing behind the fin
function drawWake(x, y) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const back = x - 40 - i * 28;
    ctx.beginPath();
    ctx.moveTo(x - 30, y + 2);
    ctx.quadraticCurveTo(back + 10, y + 4 + i * 2, back, y + 6 + i * 5);
    ctx.stroke();
  }
}

// An original shark fin made of two curves (not any team's logo).
// (x, y) is the middle of the fin where it meets the water.
function drawSharkFin(x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(38, 0);                          // front of the fin, at the water
  ctx.quadraticCurveTo(28, -55, -18, -86);    // curved front edge up to the tip
  ctx.quadraticCurveTo(-12, -36, -40, 0);     // hollow back edge down to the water
  ctx.closePath();
  const skin = ctx.createLinearGradient(-40, -86, 38, 0);
  skin.addColorStop(0, '#41606a');
  skin.addColorStop(1, '#1b2c31');
  ctx.fillStyle = skin;
  ctx.fill();
  // A teal highlight along the front edge
  ctx.beginPath();
  ctx.moveTo(34, -4);
  ctx.quadraticCurveTo(25, -52, -14, -80);
  ctx.strokeStyle = 'rgba(0, 200, 210, 0.7)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}


// ---------------------------------------------------------------------
//  CREDITS
// ---------------------------------------------------------------------
function drawCreditsScreen() {
  drawMenuBackground();
  if (phoneOn()) return;
  if (!MENU.over3d) {
    drawWater(520);
    drawSharkFin(VIEW_W / 2, 520 + Math.sin(game.menuTime * 2.2) * 3, 0.9);
  }
  drawText('CREDITS', VIEW_W / 2, 110, 56, COLORS.orange);
  drawText('Made by Nara for Firas', VIEW_W / 2, 230, 50, COLORS.white);
  drawText('NHL 27 — Firas Edition', VIEW_W / 2, 300, 26, '#7fe3e8', 'center', FONT_TEXT);
  drawText('Thanks for playing!', VIEW_W / 2, 345, 24, '#7fe3e8', 'center', FONT_TEXT);
  drawText('Private fan-made gift. Not affiliated with the NHL, any NHL team, or EA.',
    VIEW_W / 2, 640, 17, '#9fc7cc', 'center', FONT_TEXT);
  drawButton('back', VIEW_W / 2 - 110, 664, 220, 40, 'BACK', backToTitle, { key: 'SPACE' });
}


// ---------------------------------------------------------------------
//  TEAM SELECT: a grid of rival cards that scrolls, plus a big panel
//  with the highlighted team's colours, ratings and starting goalie.
// ---------------------------------------------------------------------
const SELECT_LAYOUT = {
  columns: 3,               // cards per row (up/down jumps this many teams)
  x: 40, y: 132,            // top-left corner of the grid
  cardW: 250, cardH: 60,
  gapX: 12, gapY: 10,
  height: 448,              // how much of the grid shows at once (the rest scrolls)
  panelX: 836, panelW: 404,
};
const selectView = {
  scroll: 0,        // how far the grid is scrolled (pixels), eased smoothly
  byHand: false,    // true: the wheel or the scrollbar decides, until an arrow key is used
  target: 0,        // where the hand wants it
};

// A card was clicked: light it up. Clicked again (it is lit up): play!
function clickTeam(i) {
  if (i === game.selectIndex) {
    playChosenRival();
    return;
  }
  game.selectIndex = i;
  selectView.byHand = true;   // the list stays where it is
  selectView.target = selectView.scroll;
  NHL.events.emit('menuMove');
}

function scrollTeams(to) {
  selectView.byHand = true;
  selectView.target = to;
}

function drawSelectScreen(dt) {
  const L = SELECT_LAYOUT;
  const rivals = NHL.RIVALS;
  drawMenuBackground();
  if (phoneOn()) return;
  drawText('CHOOSE YOUR RIVAL', VIEW_W / 2, 50, 42, COLORS.white);
  drawText(NHL.HOME_TEAM.name + '  vs  ...   (' + rivals.length + ' teams)', VIEW_W / 2, 96, 21, COLORS.teal, 'center', FONT_TEXT);

  // Scroll so the highlighted card is always in view
  const pitch = L.cardH + L.gapY;
  const rows = Math.ceil(rivals.length / L.columns);
  const row = Math.floor(game.selectIndex / L.columns);
  const maxScroll = Math.max(0, rows * pitch - L.gapY - L.height);
  let target = selectView.byHand ? selectView.target : selectView.scroll;
  if (!selectView.byHand) {
    if (row * pitch < target) target = row * pitch;
    if (row * pitch + L.cardH > target + L.height) target = row * pitch + L.cardH - L.height;
  }
  target = clamp(target, 0, maxScroll);
  selectView.target = target;
  selectView.scroll += (target - selectView.scroll) * Math.min(1, dt * 14);
  if (Math.abs(target - selectView.scroll) < 0.5) selectView.scroll = target;

  // The cards (clipped to the grid area)
  const gridW = L.columns * L.cardW + (L.columns - 1) * L.gapX;
  const wheel = function (d) { scrollTeams(clamp(selectView.target + d, 0, maxScroll)); };
  clickArea('teams', L.x - 6, L.y - 6, gridW + 30, L.height + 12, { wheel: wheel, arrow: true });
  ctx.save();
  ctx.beginPath();
  ctx.rect(L.x - 6, L.y - 6, gridW + 12, L.height + 12);
  ctx.clip();
  for (let i = 0; i < rivals.length; i++) {
    const x = L.x + (i % L.columns) * (L.cardW + L.gapX);
    const y = L.y + Math.floor(i / L.columns) * pitch - selectView.scroll;
    if (y > L.y + L.height || y + L.cardH < L.y) continue;   // scrolled out of view
    drawTeamCard(rivals[i], x, y, i === game.selectIndex, mouseIsOver('team' + i));
    clickArea('team' + i, x, y, L.cardW, L.cardH, {
      click: function () { clickTeam(i); }, wheel: wheel, clip: [L.x - 6, L.y - 6, gridW + 12, L.height + 12] });
  }
  ctx.restore();

  // Scrollbar, so you can see there are more teams below
  if (maxScroll > 0) {
    const barX = L.x + gridW + 8;
    const thumbH = L.height * L.height / (L.height + maxScroll);
    const thumbY = L.y + (L.height - thumbH) * (selectView.scroll / maxScroll);
    ctx.fillStyle = '#16292d';
    ctx.fillRect(barX, L.y, 5, L.height);
    ctx.fillStyle = mouseIsOver('teambar') ? COLORS.orange : COLORS.teal;
    ctx.fillRect(barX, thumbY, 5, thumbH);
    clickArea('teambar', barX - 6, L.y, 18, L.height, { wheel: wheel, hold: function (mx, my) {
      scrollTeams(clamp((my - L.y - thumbH / 2) / (L.height - thumbH), 0, 1) * maxScroll);
    } });
  }

  drawTeamPanel(rivals[game.selectIndex]);

  drawButton('back', L.x, 594, 130, 40, 'BACK', backToTitle, { key: 'ESC' });
  drawTextToFit('Arrow keys / WASD or the mouse to choose,  SPACE or a second click to play',
    (L.x + 130 + L.panelX) / 2, 614, 17, L.panelX - L.x - 160, COLORS.white, 'center', FONT_TEXT);
  drawButton('play', L.panelX, 594, L.panelW, 40, 'PLAY  vs  ' + rivals[game.selectIndex].code, playChosenRival, { key: 'SPACE', size: 22, on: true });
  drawText('WASD skate   |   SPACE hold, let go: shoot   |   E pass   |   Q poke / shield   |   R body check   |   SHIFT burst   |   Esc pause',
    VIEW_W / 2, 648, 17, COLORS.white, 'center', FONT_TEXT);
  drawDataStatus(692);
}

// One small card: badge in the team's colours, code, full name, difficulty
function drawTeamCard(team, x, y, selected, under) {
  const L = SELECT_LAYOUT;
  ctx.fillStyle = selected ? '#14363b' : under ? '#1b3338' : '#0e1b1e';
  ctx.fillRect(x, y, L.cardW, L.cardH);
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.strokeStyle = selected ? COLORS.orange : under ? COLORS.teal : '#2a4146';
  ctx.strokeRect(x, y, L.cardW, L.cardH);
  drawJerseyDot(x + 32, y + L.cardH / 2, team, 19);
  drawText(team.code, x + 62, y + 20, 20, COLORS.white, 'left');
  drawText(team.difficulty, x + L.cardW - 12, y + 20, 13, DIFFICULTY_COLORS[team.difficulty], 'right');
  if (selected && under) drawText('CLICK AGAIN TO PLAY', x + 62, y + 43, 13, COLORS.orange, 'left');
  else drawTextToFit(team.name, x + 62, y + 43, 15, L.cardW - 72, '#cfe9ec', 'left', FONT_TEXT);
}

// The big panel on the right for the highlighted team
function drawTeamPanel(team) {
  const L = SELECT_LAYOUT;
  const x = L.panelX;
  const y = L.y;
  const w = L.panelW;
  ctx.fillStyle = '#0e1b1e';
  ctx.fillRect(x, y, w, L.height);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2a4146';
  ctx.strokeRect(x, y, w, L.height);

  drawJerseyDot(x + 62, y + 66, team, 40);
  drawTextToFit(team.name.toUpperCase(), x + 118, y + 52, 26, w - 132, COLORS.white, 'left');
  drawText(team.code + '   ', x + 118, y + 88, 20, '#9fc7cc', 'left');
  drawText(team.difficulty, x + 180, y + 88, 20, DIFFICULTY_COLORS[team.difficulty], 'left');

  // The three team colours, as one strip (to change them: README, data/teams.js)
  [team.primary, team.secondary, team.accent].forEach(function (color, k) {
    ctx.fillStyle = color;
    ctx.fillRect(x + 22 + k * (w - 44) / 3, y + 122, (w - 44) / 3, 10);
  });
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#4a6166';
  ctx.strokeRect(x + 22, y + 122, w - 44, 10);

  // How they play (sim/styles.js): what to expect, so it gets the best spot
  const style = STYLES[team.style];
  ctx.fillStyle = '#14363b';
  ctx.fillRect(x + 22, y + 146, w - 44, 104);
  ctx.fillStyle = COLORS.orange;
  ctx.fillRect(x + 22, y + 146, 5, 104);
  drawText('HOW THEY PLAY', x + 42, y + 163, 13, '#9fc7cc', 'left', FONT_TEXT);
  drawText(style.label, x + 42, y + 186, 26, COLORS.orange, 'left');
  drawTextToFit(style.line, x + 42, y + 212, 16, w - 78, COLORS.white, 'left', FONT_TEXT);
  const habits = habitWords(team);
  if (habits) drawTextToFit('Also: ' + habits, x + 42, y + 234, 14, w - 78, '#7fe3e8', 'left', FONT_TEXT);

  // Ratings (made-up game ratings, 1 to 99)
  drawStatBar('SPEED', team.speed, x + 22, y + 280);
  drawStatBar('SHOOTING', team.shooting, x + 22, y + 314);
  drawStatBar('GOALIE', team.goalie, x + 22, y + 348);
  drawStatBar('OVERALL', team.overall, x + 22, y + 382);

  const goalie = team.lineup.goalie;
  drawTextToFit('Goalie:  #' + goalie.number + ' ' + goalie.name + '   ·   ' + team.players.length + ' players', x + 22, y + 421, 14, w - 40, '#9fc7cc', 'left', FONT_TEXT);
}

// A labelled bar for a 1-99 rating
function drawStatBar(label, value, x, y) {
  drawText(label, x, y, 14, '#9fc7cc', 'left', FONT_TEXT);
  const w = 220;
  const filled = clamp((value - 40) / (99 - 40), 0.05, 1);
  ctx.fillStyle = '#23383c';
  ctx.fillRect(x + 100, y - 7, w, 14);
  ctx.fillStyle = label === 'OVERALL' ? COLORS.orange : COLORS.teal;
  ctx.fillRect(x + 100, y - 7, w * filled, 14);
  drawText(String(value), x + 100 + w + 14, y, 16, COLORS.white, 'left');
}

// A mistake in data/teams.js or roster.js? Then one line says so. (Nothing
// to see when all is well.)
function drawDataStatus(y) {
  const problems = NHL.dataProblems || [];
  if (!problems.length) return;
  const more = problems.length > 1 ? '   (+' + (problems.length - 1) + ' more, see the README)' : '';
  drawTextToFit('Data check: ' + problems[0] + more, VIEW_W / 2, y, 14, VIEW_W - 60, COLORS.orange, 'center', FONT_TEXT);
}


// ---------------------------------------------------------------------
//  RESULT
// ---------------------------------------------------------------------
function drawEndScreen() {
  drawMenuBackground();
  if (phoneOn()) {
    drawConfetti();
    return;
  }
  let headline;
  let color;
  if (game.winner === 0) {
    headline = 'Sharks win! GG Firas 🏆';
    color = COLORS.teal;
  } else if (game.winner === 1) {
    headline = 'Rematch? Even sharks lose sometimes.';
    color = COLORS.orange;
  } else {
    headline = "It's a tie! Rematch?";
    color = COLORS.white;
  }
  drawConfetti();   // only falls if the Sharks won
  drawTextToFit(headline, VIEW_W / 2, 220, 64, VIEW_W - 100, color);
  drawFinalScore(360);
  drawEndButton();
}

// (After a short wait, so a click or key from the match doesn't skip the result)
function drawEndButton() {
  if (game.menuTime > 0.8) drawButton('title', VIEW_W / 2 - 200, 538, 400, 46, 'TITLE SCREEN', function () { openScreen('title'); }, { key: 'SPACE', size: 24 });
}

function drawFinalScore(y) {
  const home = game.teams[0];
  const away = game.teams[1];
  drawJerseyDot(VIEW_W / 2 - 340, y, home);
  drawText(home.code, VIEW_W / 2 - 220, y, 30, COLORS.white);
  drawText(game.score[0] + '  -  ' + game.score[1], VIEW_W / 2, y, 56, COLORS.white);
  drawText(away.code, VIEW_W / 2 + 220, y, 30, COLORS.white);
  drawJerseyDot(VIEW_W / 2 + 340, y, away);
  drawText(away.name, VIEW_W / 2 + 220, y + 34, 15, '#9fc7cc', 'center', FONT_TEXT);
  drawText(home.name, VIEW_W / 2 - 220, y + 34, 15, '#9fc7cc', 'center', FONT_TEXT);
  if (game.overtime) {
    drawText(game.winner === 0 ? '(won in overtime)' : '(lost in overtime)', VIEW_W / 2, y + 70, 20, '#9fc7cc', 'center', FONT_TEXT);
  }
}
