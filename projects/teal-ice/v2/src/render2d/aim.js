// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/aim.js
// =====================================================================
//  What this file does:
//    Shows what your next key press will do, and tells you WHY something
//    went wrong. Drawn over both views (3D and Classic 2D).
//
//    - SHOT TARGET: while you charge, a circle in the net at the spot you
//      are aiming at. Its size = how far this shot can miss. Teal = a
//      calm shot; orange = something makes it hard, with the reason
//      ("PRESSURED", "ON THE MOVE", "TIRED"...).
//    - PASS TARGET: while you have the puck, a mark at the feet of the
//      team-mate who gets the pass if you press E now. Teal = the lane is
//      open; orange and broken = an opponent is in the lane.
//    - WHY messages: one short line when you lose the puck, a pass is
//      cut off, a poke misses, a shot goes wide or is blocked, or your
//      legs are tired. The first times it adds a tip with the key. It
//      sits on the bottom row beside the key hints, where the cameras
//      never put the puck or your skater, and it goes away as soon as it
//      is no longer true ("TOO FAR FOR A POKE" when you have the puck).
//
//    - KEY HINTS: a small strip at the bottom with what the keys do right
//      now (Q, E and SPACE do something else with and without the puck).
//      Esc -> Settings -> KEY HINTS turns it off.
//
//    It only reads the game and listens to its events (NHL.events). It
//    never changes a match.
//
//  Provides: AIM, drawAimAids, drawKeyHints, drawWhy, updateWhy, sayWhy,
//            whyBox, why
//  Needs:    ctx / drawText (view.js), game, NHL.events, wantsOneTimer (sim/moves.js), aimPreview
//            / canAimAtNet (sim/shooting.js), passChoiceFor (sim/skaters.js),
//            energyOf (sim/lines.js)
// =====================================================================

'use strict';

const AIM = {
  CALM: '#19c8d2',
  RISK: '#ff9a3c',
  GOOD: '#5fe08a',
  BAD: '#ff9a3c',
  ONE_TIMER_HINT: 13, // the team-mate with the ring this close to their net (metres): the one-timer hint...
  HINT_STAYS: 0.7,    // ...and it stays this long, so the strip doesn't flicker (seconds)
  REBOUND_HINT: 9,    // a loose puck this close to their net (metres): the rebound hint
  REBOUND_TIME: 2.5,  // a shot this soon after a save (and no pass in between) is a rebound
  SHOW: 1.7,          // seconds a WHY message stays
  TIPS: 3,            // the tip under a message is shown this many times, then only the message
  TAP: 0.12,          // a shot with less power than this was only a tap on SPACE
  TIRED: 0.3,         // below this energy: "TIRED LEGS"
  ROW_Y: 703,         // the bottom row: key hints on the left, the WHY message right of them
  ROW_LEFT: 430,      // the message starts here at the earliest (the key hints end before it)...
  ROW_RIGHT: 1130,    // ...and ends here at the latest ("SOUND OFF" is on the right)
  FADE: 0.18,         // seconds to fade out
};

// The marks. project(x, y, height) gives screen coordinates:
// projectToScreen in 3D, worldToScreen in 2D.
function drawAimAids(project) {
  const me = game.controlled;
  if (!me || game.autoPlay || game.phase !== 'live' || game.puck.carrier !== me) return;
  const shot = aimPreview(me);
  if (shot) {
    drawShotTarget(shot, project);
    return;
  }
  if (me.charging) return;
  const choice = passChoiceFor(me, me.moveX, me.moveY);
  if (!choice.target) return;
  drawPassTarget(choice, project);
  if (choice.open && wantsOneTimer(choice.target) && distToNet(choice.target) < AIM.ONE_TIMER_HINT) chanceAt = game.time;
}
let chanceAt = -9;   // when the last chance for a one-timer was seen
function distToNet(s) {
  return distance(s, { x: attackGoalOf(s).lineX, y: RINK.cy });
}

function drawShotTarget(shot, project) {
  const at = project(shot.x, shot.y, shot.height);
  if (at.behind) return;
  const x = at.x;
  const y = at.y;
  const edge = project(shot.x, shot.y + shot.miss, shot.height);
  const r = clamp(Math.hypot(edge.x - x, edge.y - y), 6, 60);
  const color = shot.miss > 0.62 || shot.reason ? AIM.RISK : AIM.CALM;
  ctx.save();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(6, 12, 14, 0.65)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  if (shot.reason) drawTag(shot.reason, x, y - r - (phoneOn() ? 20 : 13), color);
}

function drawPassTarget(choice, project) {
  const s = choice.target;
  const a = project(s.x - 0.75, s.y, 0);
  const ax = a.x;
  const b = project(s.x + 0.75, s.y, 0);
  const rx = Math.max(12, Math.abs(b.x - ax) / 2);
  const at = project(s.x, s.y, 0);
  if (at.behind) return;
  const c = project(s.x, s.y + 0.75, 0);
  const cy = c.y;
  const mid = project(s.x, s.y, 0);
  const ry = clamp(Math.abs(cy - mid.y), 5, 60);
  const color = choice.open ? AIM.CALM : AIM.RISK;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(mid.x, mid.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(6, 12, 14, 0.45)';
  ctx.stroke();
  if (!choice.open) ctx.setLineDash([7, 6]);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
  if (phoneOn()) drawTag('PASS', clamp(mid.x + rx + 34, VIEW_LEFT + 50, VIEW_RIGHT - 50), mid.y, color);
  else drawTag('E', mid.x + rx + 11, mid.y, color);
}

// A tiny label with a dark background
function drawTag(text, x, y, color) {
  phoneBigger(1.7, x, y, function () { drawTagAt(text, x, y, color); });
}
function drawTagAt(text, x, y, color) {
  ctx.font = 'bold 13px ' + FONT_TEXT;
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(6, 12, 14, 0.8)';
  roundedRectPath(x - w / 2, y - 10, w, 20, 5);
  ctx.fill();
  drawText(text, x, y + 1, 13, color, 'center', FONT_TEXT);
}

// ---------------------------------------------------------------------
//  KEY HINTS
// ---------------------------------------------------------------------
const HINTS = {
  faceoff: [['WASD', 'skate'], ['SPACE', 'hold, let go: shoot'], ['E', 'pass'], ['SHIFT', 'burst']],
  charging: [['UP / DOWN', 'corner'], ['LET GO', 'shoot'], ['Q', 'fake']],
  puck: [['SPACE', 'shoot'], ['E', 'pass'], ['Q', 'shield'], ['SHIFT', 'burst']],
  chance: [['SPACE', 'shoot'], ['E, SPACE', 'quickly: one-timer'], ['Q', 'shield']],
  passComing: [['SPACE', 'hold: one-timer'], ['UP / DOWN', 'corner']],
  defend: [['Q', 'poke'], ['R', 'check'], ['SPACE', 'hold: block'], ['E', 'switch']],
  rebound: [['SPACE', 'hold: bang it in'], ['UP / DOWN', 'corner']],
  loose: [['SHIFT', 'burst'], ['E', 'switch']],
};

// A key you have never pressed in a match is lit up in orange, until you
// try it once. The browser remembers which ones you know.
const HINT_KEYS = {
  WASD: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
  SPACE: ['Space'], E: ['KeyE'], Q: ['KeyQ'], R: ['KeyR'], SHIFT: ['ShiftLeft', 'ShiftRight'],
};
const KNOWN_SAVE_KEY = 'nhl27-firas-known-keys';
const knownKeys = {};
try {
  for (const k of (window.localStorage.getItem(KNOWN_SAVE_KEY) || '').split(' ')) if (HINT_KEYS[k]) knownKeys[k] = true;
} catch (err) { /* saving is blocked: every key just starts lit up again */ }

function learnKeys() {
  if (game.phase !== 'live') return;
  for (const k in HINT_KEYS) {
    if (knownKeys[k] || !HINT_KEYS[k].some(isDown)) continue;
    knownKeys[k] = true;
    try { window.localStorage.setItem(KNOWN_SAVE_KEY, Object.keys(knownKeys).join(' ')); } catch (err) { /* fine */ }
  }
}

function hintsNow() {
  if (game.phase === 'faceoff') return 'faceoff';
  const me = game.controlled;
  const puck = game.puck;
  if (puck.carrier === me) {
    const chance = Math.abs(game.time - chanceAt) < AIM.HINT_STAYS;   // (abs: a new match starts at 0 again)
    return me.charging ? 'charging' : chance ? 'chance' : 'puck';
  }
  if (!puck.carrier && game.passTarget === me && game.time < game.passLockUntil) return 'passComing';
  if (puck.carrier ? puck.carrier.team === 1 : puck.lastTeam === 1) return 'defend';
  // Our shot is on its way or came back off the goalie: be ready for the rebound
  if (!puck.carrier && !puck.heldBy && puck.lastTeam === 0 && distance(puck, { x: GOALS[1].lineX, y: RINK.cy }) < AIM.REBOUND_HINT) return 'rebound';
  return 'loose';
}

function drawKeyHints() {
  if (game.autoPlay || !game.controlled || (game.phase !== 'live' && game.phase !== 'faceoff')) return;
  learnKeys();
  if (phoneOn()) return;   // the buttons themselves say it (src/phone/pad.js)
  if (!NHL.gameSettings.keyHints || introActive()) return;
  const y = AIM.ROW_Y;
  const turned = typeof cameraTurnsKeys === 'function' && cameraTurnsKeys();
  let x = 16;
  ctx.save();
  for (const h of HINTS[hintsNow()]) {
    const key = turned && h[0] === 'UP / DOWN' ? 'LEFT / RIGHT' : h[0];
    ctx.font = 'bold 13px ' + FONT_TEXT;
    const kw = ctx.measureText(key).width + 12;
    ctx.font = '14px ' + FONT_TEXT;
    const tw = ctx.measureText(h[1]).width;
    const isNew = !!HINT_KEYS[h[0]] && !knownKeys[h[0]];
    ctx.fillStyle = 'rgba(6, 12, 14, 0.72)';
    roundedRectPath(x, y - 11, kw + tw + 20, 22, 5);
    ctx.fill();
    if (isNew) {
      ctx.fillStyle = AIM.RISK;
      roundedRectPath(x, y - 11, kw, 22, 5);
      ctx.fill();
    }
    drawText(key, x + 6 + (kw - 12) / 2, y + 1, 13, isNew ? '#10181a' : AIM.RISK, 'center', FONT_TEXT);
    drawText(h[1], x + kw + 6, y + 1, 14, '#e8f4f5', 'left', FONT_TEXT);
    x += kw + tw + 28;
  }
  ctx.restore();
}

// ---------------------------------------------------------------------
//  WHY messages
// ---------------------------------------------------------------------
const why = { id: '', text: '', tip: '', good: false, timer: 0, age: 0, still: null, told: {}, pass: null, shot: null, savedAt: -9 };

// Is the thing the message is about still going on? One of these goes
// with every message; when it says no, the message fades out at once.
const STILL = {
  theyHaveIt: function () { return !!game.puck.carrier && game.puck.carrier.team === 1; },
  weLostIt: function () { return !game.puck.carrier || game.puck.carrier.team === 1; },
  notMine: function () { return game.puck.carrier !== game.controlled; },
  iHaveIt: function () { return game.puck.carrier === game.controlled; },
  sameLegs: function () { return !!game.controlled && game.controlled.entry === why.tiredFor && energyOf(game.controlled) < AIM.TIRED + 0.05; },
};

function sayWhy(id, text, tip, good, still) {
  if (game.autoPlay || game.screen !== 'play') return;
  // Something bad a moment ago is not replaced by small talk
  if (why.timer > AIM.SHOW - 0.35 && !why.good && id === 'tired') return;
  why.told[id] = (why.told[id] || 0) + 1;
  why.text = text;
  why.tip = tip && why.told[id] <= AIM.TIPS ? tip : '';
  why.id = id;
  why.good = !!good;
  why.still = still || null;
  why.age = 0;
  why.timer = AIM.SHOW + (why.tip ? 0.9 : 0);
}

function updateWhy(dt) {
  why.timer = Math.max(0, why.timer - dt);
  why.age += dt;
  if (game.phase !== 'live' || game.autoPlay) return;
  // Over? Away with it. And while you wind up a shot you look at the net,
  // so nothing old stays up then either.
  const old = (why.still && !why.still()) || (game.controlled && game.controlled.charging && why.age > 0.1);
  if (old && why.timer > AIM.FADE) why.timer = AIM.FADE;
  // A shot of yours that nobody stopped or touched: it went wide
  if (why.shot && game.time - why.shot.at > 0.9) {
    const reason = why.shot.reason;
    why.shot = null;
    sayWhy('wide', 'WIDE' + (reason ? ': ' + reason : ''), reason ? 'The circle in the net shows how sure your shot is' : '', false, STILL.notMine);
  }
  const me = game.controlled;
  if (me && energyOf(me) < AIM.TIRED) {
    if (why.tiredFor !== me.entry) {
      why.tiredFor = me.entry;
      sayWhy('tired', 'TIRED LEGS', 'Slower, weaker, less accurate. X changes the lines', false, STILL.sameLegs);
    }
  }
}

// Where the message goes: one line on the bottom row. Returns
// { x, y, w, h, textW } (y = the middle of the line).
function whyBox() {
  ctx.font = 'bold 18px ' + FONT_TEXT;
  const textW = ctx.measureText(why.text).width;
  ctx.font = '15px ' + FONT_TEXT;
  const tipW = why.tip ? ctx.measureText(why.tip).width + 16 : 0;
  const w = Math.min(textW + tipW + 30, AIM.ROW_RIGHT - AIM.ROW_LEFT);
  return { x: clamp(VIEW_W / 2 - w / 2, AIM.ROW_LEFT, AIM.ROW_RIGHT - w), y: AIM.ROW_Y, w: w, h: 26, textW: textW };
}

function drawWhy() {
  if (phoneOn()) {
    drawPhoneWhy();   // (src/phone/hud.js)
    return;
  }
  if (why.timer <= 0 || game.phase !== 'live' || !why.text) return;
  const b = whyBox();
  const color = why.good ? AIM.GOOD : AIM.BAD;
  ctx.globalAlpha = Math.min(1, why.timer / AIM.FADE);
  ctx.fillStyle = 'rgba(6, 12, 14, 0.86)';
  roundedRectPath(b.x, b.y - b.h / 2, b.w, b.h, 6);
  ctx.fill();
  // It lights up for a moment when it is new: you notice it from the corner of your eye
  if (why.age < 0.4) {
    ctx.save();
    ctx.globalAlpha *= 0.55 * (1 - why.age / 0.4);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = color;
  ctx.fillRect(b.x, b.y - b.h / 2 + 4, 4, b.h - 8);
  ctx.font = 'bold 18px ' + FONT_TEXT;
  ctx.fillStyle = why.good ? AIM.GOOD : '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(why.text, b.x + 14, b.y + 1);
  if (why.tip) drawTextToFit(why.tip, b.x + 14 + b.textW + 16, b.y + 1, 15, b.w - b.textW - 42, '#cfe9ec', 'left', FONT_TEXT);
  ctx.globalAlpha = 1;
}

// What happened to YOU? (Only the skater you control, only during play.)
function isYou(s) {
  return !!s && s === game.controlled && !game.autoPlay;
}
NHL.events.on('gameStart', function () {
  why.timer = 0; why.text = ''; why.told = {}; why.pass = null; why.shot = null; why.tiredFor = null; why.savedAt = -9;
});
NHL.events.on('faceoff', function () { why.timer = 0; why.pass = null; why.shot = null; why.savedAt = -9; });
NHL.events.on('save', function () { why.savedAt = game.time; });
NHL.events.on('steal', function (e) {
  why.pass = null;
  if (isYou(e.from)) {
    if (e.charging) sayWhy('pokeCharge', 'POKED WHILE WINDING UP', 'Shoot earlier, or press Q to fake', false, STILL.weLostIt);
    else if (e.poke) sayWhy('poked', 'POKED OFF THE PUCK', 'Hold Q to shield it with your body', false, STILL.weLostIt);
    else sayWhy('contact', 'LOST IT IN THE CONTACT', 'Hold Q to shield it, or pass (E) sooner', false, STILL.weLostIt);
  } else if (isYou(e.stealer) && e.poke) sayWhy('goodPoke', 'GOOD POKE!', '', true, function () { return !STILL.theyHaveIt(); });
});
NHL.events.on('bodyCheck', function (e) {
  if (isYou(e.target)) sayWhy('checked', e.hadPuck ? 'CHECKED OFF THE PUCK' : 'KNOCKED DOWN', e.hadPuck ? 'Pass or turn away before he gets to you' : '', false, STILL.weLostIt);
});
NHL.events.on('goaliePoke', function (e) {
  if (e.goalie.team === 1 && !game.autoPlay) sayWhy('gpoke', 'THE GOALIE POKED IT AWAY', 'Too close: shoot or pass before the crease', false, STILL.weLostIt);
});
NHL.events.on('pokeMiss', function (e) {
  if (!isYou(e.skater)) return;
  if (e.why === 'shield') sayWhy('shielded', 'HE IS SHIELDING IT', 'A body check (R) beats a shield', false, STILL.theyHaveIt);
  else if (e.why === 'reach') sayWhy('reach', 'TOO FAR FOR A POKE', 'Wait until he is a stick length away', false, STILL.theyHaveIt);
  else if (e.why === 'seen') sayWhy('seen', 'POKED TOO EARLY: HE SAW IT', 'Press Q when he is a stick length away', false, STILL.theyHaveIt);
});
NHL.events.on('fakeShot', function (e) {
  if (!isYou(e.skater)) return;
  if (e.goalieBit) sayWhy('fakeG', 'THE GOALIE BIT!', 'Quick, a short SPACE: it goes over him', true, STILL.iHaveIt);
  else if (e.defender) sayWhy('fakeD', 'HE FELL FOR IT!', '', true, STILL.iHaveIt);
});
NHL.events.on('shotBlock', function (e) {
  if (isYou(e.skater)) sayWhy('block', 'BLOCKED!', '', true, function () { return !STILL.theyHaveIt(); });
  else if (why.shot) sayWhy('blocked', 'SHOT BLOCKED', 'Move him first: skate across, pass, or fake (Q)', false, STILL.notMine);
  why.shot = null;
});
NHL.events.on('shot', function (e) {
  why.pass = null;
  // (a puck you just shoot away, out of your own end, can't go "wide")
  why.shot = isYou(e.skater) && (e.oneTimer || canAimAtNet(e.skater)) ? { at: game.time, reason: shotWhy.reason } : null;
  if (e.oneTimer && isYou(e.skater)) {
    if (game.time - why.savedAt < AIM.REBOUND_TIME) sayWhy('rebound', 'ON THE REBOUND!', '', true);
    else sayWhy('one', 'ONE-TIMER!', '', true);
  }
  // Just tapped the key? Say twice a match that holding it makes the shot hard
  else if (isYou(e.skater) && e.power < AIM.TAP && (why.told.tap || 0) < 2) sayWhy('tap', 'SOFT SHOT', 'Hold SPACE longer, then let go', false, STILL.notMine);
});
for (const name of ['save', 'goal', 'post', 'deflection', 'pickup']) {
  NHL.events.on(name, function () { why.shot = null; });
}
// Your passes: remember whether the lane was open when you passed
NHL.events.on('pass', function (e) {
  why.savedAt = -9;
  why.pass = e.team === 0 && !e.byGoalie && !game.autoPlay ? { to: e.to, open: e.open, room: nearestOpponentDistance(e.to) } : null;
});
NHL.events.on('pickup', function (e) {
  const p = why.pass;
  why.pass = null;
  if (!p || e.team === 0) return;
  if (!p.open) sayWhy('cut', 'PASS CUT OFF: A STICK IN THE LANE', 'An orange broken ring means: risky pass', false, STILL.theyHaveIt);
  else if (p.room < 2) sayWhy('covered', 'PASS CUT OFF: HE WAS COVERED', '', false, STILL.theyHaveIt);
  else sayWhy('missed', 'THEY GOT TO THE PASS FIRST', 'Skate to meet the pass', false, STILL.theyHaveIt);
});
