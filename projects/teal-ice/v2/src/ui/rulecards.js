// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/ui/rulecards.js
// =====================================================================
//  What this file does:
//    The referee's WORDS (sim/rules.js is the referee):
//      - the message when he stops play: what happened, and what to do next
//        time. The first time ever it is a bigger card with a small drawing;
//        after that one line. SPACE, ENTER or a click goes on at once.
//      - the RULES page (Esc -> SETTINGS -> RULES): a switch for each rule
//        with its explanation, by keys and mouse.
//    Drawn on the top canvas, the same in 3D and in Classic 2D.
//
//  Provides: RULE_WORDS, RULE_CARD, drawRuleCard, drawRulePicture, setRule
//  Needs:    game, RULE_NAMES / ruleOn (sim/rules.js), the drawing helpers
//            (render2d/view.js), drawButton / clickArea (ui/mouse.js),
//            PAUSE_PAGES, addSettingsItem, drawPauseList, drawWrapped,
//            writeSetting (ui/pausemenu.js), replayActive (replay.js)
// =====================================================================

'use strict';

const TOLD_SAVE_KEY = 'nhl27-firas-rules-told';   // the messages this browser has shown before

const RULE_CARD = {
  SLIDE: 0.18,                             // seconds to slide in
  SHORT: { x: 260, y: 540, w: 760, h: 106 },
  LONG: { x: 190, y: 424, w: 900, h: 222 },
  PIC: { w: 250, h: 150 },
};

// ---------------------------------------------------------------------
//  The words
// ---------------------------------------------------------------------
// w = game.whistle. title: what; line: the short version; what + next: the
// first time, in full. ours: good or bad for you (the colour).
const RULE_WORDS = {
  goalie: function (w) {
    return w.team === 1 ? {
      title: 'THEIR GOALIE HOLDS THE PUCK', ours: true,
      line: 'A Shark was close, so play stops. Faceoff next to his net: your chance!',
      what: 'He has the puck and a Shark is close to him: the referee stops play. The faceoff is next to his net, a good chance for you.',
      next: 'Get to a rebound before he falls on it. A loose puck is always yours to shoot.',
    } : {
      title: 'YOUR GOALIE HOLDS THE PUCK', ours: true,
      line: 'A rival was close, so play stops. Faceoff next to your net: be ready.',
      what: 'He has the puck and a rival is close to him, so he keeps it and the referee stops play. The faceoff is next to your net.',
      next: 'Win the puck, then skate or pass it out of your end.',
    };
  },
};

// The rules on the RULES page: name (sim/rules.js), label, words, drawing
const RULE_LIST = [
  { name: 'goalie', label: 'GOALIE WHISTLE', picture: 'goalie',
    help: 'A goalie holds the puck and a rival is close to him: play stops, with a faceoff next to his net. When nobody is close he passes it on. A loose puck is never whistled.' },
];

// ---------------------------------------------------------------------
//  Small drawings: a piece of the rink from above
// ---------------------------------------------------------------------
const PIC = { ice: '#eef7fa', us: '#00a3ad', them: '#39464c', mark: '#f58220' };

function picMan(x, y, color, look) {
  ctx.strokeStyle = '#5a4630';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(look + 0.35) * 20, y + Math.sin(look + 0.35) * 20);
  ctx.stroke();
  fillCircle(x, y, 10, '#0b0f10');
  fillCircle(x, y, 8.5, color);
}
function picArrow(x0, y0, x1, y1, color) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - Math.cos(a) * 8, y1 - Math.sin(a) * 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - Math.cos(a - 0.45) * 15, y1 - Math.sin(a - 0.45) * 15);
  ctx.lineTo(x1 - Math.cos(a + 0.45) * 15, y1 - Math.sin(a + 0.45) * 15);
  ctx.closePath();
  ctx.fill();
}
function picNet(x, y) {
  ctx.fillStyle = 'rgba(210, 38, 47, 0.12)';
  ctx.fillRect(x, y - 19, 18, 38);
  ctx.strokeStyle = COLORS.hockeyRed;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y - 19, 18, 38);
  ctx.fillStyle = COLORS.hockeyRed;
  ctx.fillRect(x - 1, y - 70, 2, 140);
}
function picPuck(x, y) {
  fillCircle(x, y, 5, '#111111');
  strokeCircle(x, y, 5, '#ffffff', 1);
}
function picDot(x, y) {   // the faceoff dot, with a ring around it
  strokeCircle(x, y, 26, 'rgba(210, 38, 47, 0.45)', 2);
  fillCircle(x, y, 5, COLORS.hockeyRed);
  strokeCircle(x, y, 12, PIC.mark, 3);
}

const RULE_PICTURES = {
  goalie: function () {
    picNet(208, 75);
    ctx.fillStyle = COLORS.crease;
    ctx.beginPath();
    ctx.arc(208, 75, 32, Math.PI / 2, Math.PI * 1.5);
    ctx.fill();
    picDot(128, 122);
    picMan(192, 75, PIC.them, Math.PI);
    ctx.fillStyle = '#e8eef0';
    ctx.fillRect(180, 60, 5, 30);   // his pads
    picPuck(177, 75);
    picMan(140, 62, PIC.us, 0.1);
    drawText('STOP', 60, 42, 26, PIC.mark);
  },
};

// Draws the picture of a rule in the box x, y (250 x 150)
function drawRulePicture(name, x, y) {
  const P = RULE_CARD.PIC;
  ctx.save();
  ctx.translate(x, y);
  roundedRectPath(0, 0, P.w, P.h, 8);
  ctx.fillStyle = PIC.ice;
  ctx.fill();
  ctx.save();
  ctx.clip();
  RULE_PICTURES[name]();
  ctx.restore();
  roundedRectPath(0, 0, P.w, P.h, 8);
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.teal;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------
//  The message
// ---------------------------------------------------------------------
// Called by both views every frame of a match
function drawRuleCard() {
  const w = game.whistle;
  if (game.phase !== 'whistle' || !w || !RULE_WORDS[w.kind] || replayActive()) return;
  const words = RULE_WORDS[w.kind](w);
  const c = w.first ? RULE_CARD.LONG : RULE_CARD.SHORT;
  const ease = 1 - Math.pow(1 - Math.min(1, w.age / RULE_CARD.SLIDE), 3);
  const color = words.ours ? COLORS.teal : COLORS.orange;
  // A click anywhere goes on (the pause button is drawn later, so it stays on top)
  if (!game.paused) clickArea('playon', 0, 0, VIEW_W, VIEW_H, { arrow: true, click: function () { mouse.next = true; } });
  ctx.save();
  ctx.globalAlpha = ease;
  ctx.translate(0, (1 - ease) * 40);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(c.x + 4, c.y + 5, c.w, c.h);
  ctx.fillStyle = 'rgba(8, 14, 16, 0.95)';
  ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.fillStyle = color;
  ctx.fillRect(c.x, c.y, 10, c.h);
  // How long it stays: a line that gets shorter
  ctx.fillRect(c.x + 10, c.y + c.h - 4, (c.w - 10) * clamp(game.phaseTimer / w.wait, 0, 1), 4);
  const button = function (x, y) {
    if (!game.paused) drawButton('playonbutton', x, y, 158, 34, 'PLAY ON', function () { mouse.next = true; }, { key: 'SPACE', size: 17 });
  };
  if (w.first) {
    drawRulePicture(words.picture || w.kind, c.x + 30, c.y + 34);
    const x = c.x + 306;
    drawTextToFit(words.title, x, c.y + 38, 27, c.w - 330, COLORS.white, 'left');
    const y = drawWrapped(words.what, x, c.y + 72, c.w - 330, 17, '#dff4f6');
    drawText('NEXT TIME', x, y + 6, 15, color, 'left');
    drawWrapped(words.next, x + 104, y + 6, c.w - 330 - 104, 17, '#dff4f6');
    button(c.x + c.w - 178, c.y + c.h - 48);
  } else {
    drawTextToFit(words.title, c.x + 30, c.y + 32, 27, c.w - 230, COLORS.white, 'left');
    drawWrapped(words.line, c.x + 30, c.y + 63, c.w - 230, 17, '#dff4f6');
    button(c.x + c.w - 178, c.y + 34);
  }
  ctx.restore();
}

// Remember which messages were shown: the first time only happens once
try {
  for (const kind of (window.localStorage.getItem(TOLD_SAVE_KEY) || '').split(' ')) if (RULE_WORDS[kind]) NHL.rulesTold[kind] = true;
} catch (err) { /* saving is blocked: every message starts long again */ }
NHL.events.on('whistle', function (w) {
  if (w.first) writeSetting(TOLD_SAVE_KEY, Object.keys(NHL.rulesTold).join(' '));
});

// ---------------------------------------------------------------------
//  The RULES page
// ---------------------------------------------------------------------
function setRule(name, on) {
  NHL.gameSettings.rules[name] = on;
  writeSetting(RULE_SAVE_KEY + name, on ? 'on' : 'off');
}

const RULE_ITEMS = RULE_LIST.map(function (rule) {
  return {
    id: 'rule-' + rule.name,
    label: rule.label,
    value: function () { return ruleOn(rule.name) ? 'ON' : 'OFF'; },
    change: function () { setRule(rule.name, !ruleOn(rule.name)); },
  };
});

PAUSE_PAGES.rules = {
  title: 'RULES',
  parent: 'settings',
  items: function () { return RULE_ITEMS; },
  footer: 'W/S or ↑↓  choose     A/D or ←→  on or off     ESC  back          mouse: click a line',
  draw: function () {
    drawPauseList(RULE_ITEMS, true);
    const rule = RULE_LIST[clamp(pauseMenu.index, 0, RULE_LIST.length - 1)];
    drawRulePicture(rule.picture, 600, 210);
    drawWrapped(rule.help, 600, 396, 580, 20, '#dff4f6');
    drawWrapped('Real NHL rules, the same for both teams. You can switch them at any time, also in the middle of a match.',
      PAUSE_LOOK.panelX, PAUSE_LOOK.top + RULE_ITEMS.length * (PAUSE_LOOK.itemH + PAUSE_LOOK.itemGap) + 20, PAUSE_LOOK.panelW, 17, '#9fc7cc');
  },
};

addSettingsItem({ id: 'rules', label: 'RULES...',
  value: function () {
    const on = RULE_NAMES.filter(function (n) { return n in NHL.gameSettings.rules && ruleOn(n); }).length;
    return on === RULE_LIST.length ? 'ALL ON' : on === 0 ? 'ALL OFF' : on + ' OF ' + RULE_LIST.length + ' ON';
  },
  run: function () { openPausePage('rules'); },
  help: function () { return 'ENTER: the referee. Every real rule has its own switch and an explanation.'; } }, 'view');
