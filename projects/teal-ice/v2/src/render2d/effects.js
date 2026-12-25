// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render2d/effects.js
// =====================================================================
//  What this file does:
//    The 2D effects: ice spray, goal bursts, win-screen confetti and the
//    screen shake. They are only for the looks: they listen to the
//    game's events (burst, shot, goal) and read how hard each skater's
//    blades dig in (skater.skid), but they never change the game.
//    They also use their own random numbers (effectRandom), so the
//    game plays exactly the same with or without them.
//
//    A particle is a tiny dot that flies, slows down and fades away.
//    Lots of them together look like ice spray or confetti.
//    Ice spray and goal bursts live on the ice (metres); the win-screen
//    confetti lives on the screen (pixels).
//
//  Provides: effects, spawnSpray, celebrate, updateEffects,
//            updateConfetti, drawParticles, drawConfetti, applyScreenShake
//  Needs:    view.js, CONFIG, COLORS, GOALS, RINK, game, helpers, NHL.events
// =====================================================================

'use strict';

const effects = {
  particles: [],   // on the ice (positions in metres)
  confetti: [],    // on the win screen (positions in pixels)
  shakeTimer: 0,   // > 0 while the screen shakes
};

function addParticle(list, x, y, vx, vy, life, size, color, drag) {
  if (list.length >= CONFIG.MAX_PARTICLES) return;
  list.push({ x: x, y: y, vx: vx, vy: vy, life: life, maxLife: life, size: size, color: color, drag: drag });
}

// Ice-blue snow colours: a bit darker than the ice so the spray shows up
const SPRAY_COLORS = ['#ffffff', '#a8d4e2', '#8cc2d4'];

// A puff of ice shavings, fanned out around an angle (speed in m/s)
function spawnSpray(x, y, angle, count, speed, spread) {
  for (let i = 0; i < count; i++) {
    const a = angle + effectRandom(-spread, spread);
    const v = speed * effectRandom(0.4, 1.1);
    const color = SPRAY_COLORS[Math.floor(Math.random() * SPRAY_COLORS.length)];
    addParticle(effects.particles, x, y, Math.cos(a) * v, Math.sin(a) * v,
      effectRandom(0.3, 0.55), effectRandom(2, 3.5), color, 5);
  }
}

// Digging the blades in: ice shavings fly off in the direction the
// skater is sliding. skater.skid says how hard (bigger = more spray).
function skidSpray(s, dt) {
  if (s.skid <= 0 || Math.random() > s.skid * dt * 30) return;
  const angle = Math.atan2(s.vy, s.vx);                  // the way we're sliding
  const edgeX = s.x + Math.cos(angle) * s.radius * 0.8;   // start at the edge of the skates
  const edgeY = s.y + Math.sin(angle) * s.radius * 0.8;
  spawnSpray(edgeX, edgeY, angle, 3, speedOf(s) * 1.4 + 3.1, 0.8);   // faster than the skater, so it flies out ahead
}

// Goal! A burst of team-coloured confetti from the net, and a screen shake
function celebrate(goal, colors) {
  effects.shakeTimer = CONFIG.SHAKE_TIME;
  const x = goal.lineX + goal.opens * 0.52;
  for (let i = 0; i < 70; i++) {
    const a = effectRandom(0, Math.PI * 2);
    const v = effectRandom(4.1, 21.8);
    addParticle(effects.particles, x, RINK.cy, Math.cos(a) * v, Math.sin(a) * v,
      effectRandom(0.7, 1.4), effectRandom(3, 5.5), colors[i % colors.length], 2.2);
  }
}

// Win screen: teal, orange and white confetti drifting down (about 30 per second)
function dropConfetti(dt) {
  if (Math.random() < 30 * dt) {
    const colors = [COLORS.teal, COLORS.orange, COLORS.white];
    const color = colors[Math.floor(Math.random() * colors.length)];
    addParticle(effects.confetti, effectRandom(VIEW_LEFT, VIEW_RIGHT), -10, effectRandom(-30, 30), effectRandom(60, 140),
      6, effectRandom(3, 6), color, 0);
  }
}

function moveParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    p.vx *= Math.max(0, 1 - p.drag * dt);
    p.vy *= Math.max(0, 1 - p.drag * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

// Called every frame during a match (not while paused). dt = real seconds.
function updateEffects(dt) {
  effects.shakeTimer = Math.max(0, effects.shakeTimer - dt);
  for (const s of game.skaters) skidSpray(s, dt);
  moveParticles(effects.particles, dt);
}

// Called every frame on the result screen.
function updateConfetti(dt) {
  if (game.winner === 0) dropConfetti(dt);
  moveParticles(effects.confetti, dt);
}

function drawParticles() {
  for (const p of effects.particles) {
    const s = worldToScreen(p.x, p.y);
    ctx.globalAlpha = clamp(p.life / p.maxLife * 1.5, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(s.x - p.size / 2, s.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawConfetti() {
  for (const p of effects.confetti) {
    ctx.globalAlpha = clamp(p.life / p.maxLife * 1.5, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// Shake: a small random jump each frame that dies down
function applyScreenShake() {
  if (effects.shakeTimer <= 0) return;
  const strength = CONFIG.SHAKE_STRENGTH * (effects.shakeTimer / CONFIG.SHAKE_TIME);
  ctx.translate(effectRandom(-strength, strength), effectRandom(-strength, strength));
}

function clearEffects() {
  effects.particles = [];
  effects.confetti = [];
  effects.shakeTimer = 0;
}


// ---------------------------------------------------------------------
//  WHICH EVENT MAKES WHICH EFFECT
// ---------------------------------------------------------------------
NHL.events.on('burst', function (e) {
  // Ice kicked up behind the skates
  spawnSpray(e.skater.x, e.skater.y, e.skater.facing + Math.PI, 12, 8.3, 0.8);
});
NHL.events.on('shot', function (e) {
  spawnSpray(e.x, e.y, e.angle, 4 + Math.round(e.power * 8), 6.2 + e.power * 6.2, 0.7);
});
NHL.events.on('goal', function (e) {
  if (e.team === 0) celebrate(GOALS[1], [COLORS.teal, COLORS.orange, COLORS.white]);
  else celebrate(GOALS[0], [game.teams[1].primary, game.teams[1].accent]);
});
// A body check: a small shake (much smaller than a goal's), 2D and 3D
NHL.events.on('bodyCheck', function (e) {
  effects.shakeTimer = Math.max(effects.shakeTimer, CONFIG.SHAKE_TIME * lerp(0.15, 0.32, e.power || 0.5));
});
NHL.events.on('gameStart', clearEffects);
NHL.events.on('gameEnd', clearEffects);
