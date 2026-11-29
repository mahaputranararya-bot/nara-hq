// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/helpers.js
// =====================================================================
//  What this file does:
//    Small maths functions used everywhere, and the game's own random
//    numbers.
//
//  Two kinds of random numbers:
//    - randomBetween(): for the GAME LOGIC (AI choices, rebounds, steals).
//      It comes from NHL.rng, a "seeded" generator: start it with the
//      same seed and you get exactly the same numbers again. That makes
//      a whole match repeatable (needed for the goal replay later, and
//      for testing).
//    - effectRandom(): for LOOKS ONLY (ice spray, confetti). It uses the
//      browser's Math.random, so effects can never change the game.
//
//  Provides: clamp, lerp, distance, speedOf, wrapAngle, distanceToSegment,
//            turnToward, randomBetween, effectRandom, NHL.rng
//  Needs:    NHL (config.js)
// =====================================================================

'use strict';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function speedOf(obj) {
  return Math.hypot(obj.vx, obj.vy);
}

// Keep an angle between -PI and PI so "turn left or right?" maths works.
function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

// Shortest distance from point p to the line segment a-b.
function distanceToSegment(p, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lengthSq = abx * abx + aby * aby;
  const t = lengthSq === 0 ? 0 : clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / lengthSq, 0, 1);
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

// Turn from one angle toward another, but by at most maxStep.
function turnToward(current, target, maxStep) {
  const diff = wrapAngle(target - current);
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

// The game's seeded random number generator ("mulberry32").
// You don't need to understand the maths inside: it just scrambles a
// number very thoroughly, so the results look random.
NHL.rng = {
  state: 1,
  seed: function (n) {
    this.state = (n >>> 0) || 1;
  },
  next: function () {   // a number from 0 (included) to 1 (not included)
    this.state = (this.state + 0x6D2B79F5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },
};

// Random number between min and max, for the game logic.
function randomBetween(min, max) {
  return min + NHL.rng.next() * (max - min);
}

// Random number between min and max, for effects only.
function effectRandom(min, max) {
  return min + Math.random() * (max - min);
}
