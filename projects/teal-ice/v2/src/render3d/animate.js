// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/animate.js
// =====================================================================
//  What this file does:
//    Moves the arms, legs, body and stick of every 3D player model
//    (models.js) so they look alive. It only READS the game (speed,
//    facing, shot charge...) and listens to its events (shot, pass,
//    save, goal). It never changes the game.
//
//    SKATERS
//      - Skating stride: legs push out to the side and back, one after
//        the other. Faster = longer strides AND quicker strides, and a
//        deeper forward lean. Not pushing = a gliding pose (legs
//        together, knees bent).
//      - Leaning into turns, and a hockey stop: when the blades dig in
//        (skater.skid, the same number that makes the ice spray), the
//        body leans back against the slide and the knees bend deep.
//      - Shot: while charging, the stick winds up back and up (more
//        power = bigger wind-up) and the body twists; on the shot it
//        swings through the puck and follows through high.
//      - Pass: a short sweep of the stick.
//      - Carrying the puck: small side-to-side stickhandling.
//      - Goal: the scorer throws his arms and stick up; teammates raise
//        theirs too (the game logic skates them over to the scorer).
//    GOALIES
//      - Ready crouch; side-steps (shuffle) when sliding across the net.
//      - Butterfly: knees drop to the ice and the pads flare out when a
//        shot comes and on saves.
//
//    Animations use the real time between frames (dt), because they are
//    only for the looks. Paused = frozen.
//
//  Provides: ANIM (tuning), animateSkater, animateGoalie, resetAnimations
//  Needs:    THREE, MODEL (models.js), players3d (players.js), game,
//            CONFIG, clamp, lerp, NHL.events
// =====================================================================

'use strict';

const ANIM = {
  STRIDE_SHORT: 3.0,    // metres per full stride (left + right push) when skating slowly...
  STRIDE_LONG: 7.0,     // ...and at top speed (so faster = longer AND quicker strides)
  LEAN_SLOW: 0.12,      // forward lean (radians) standing still...
  LEAN_FAST: 0.55,      // ...and at top speed
  SHOT_TIME: 0.38,      // seconds for the swing through and follow-through
  PASS_TIME: 0.26,
  BUTTERFLY_TIME: 0.7,  // how long a goalie stays down after a shot or save
};

// Small helpers --------------------------------------------------------
function approach(current, target, rate, dt) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}
function smoothStep(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

function animState(shape) {
  if (!shape.userData.anim) {
    shape.userData.anim = {
      phase: 0, stride: 0, lean: 0.2, roll: 0, stop: 0, crouch: 0.4,
      swing: 0, lift: 0.1, raise: 0, twist: 0,
      shotT: -1, shotPower: 0, windAtShot: 0, passT: -1,
      butterfly: 0, butterflyT: 0, shuffle: 0, celebrate: 0,
    };
  }
  return shape.userData.anim;
}

function resetAnimations() {
  for (const shape of players3d.skaters.concat(players3d.goalies)) shape.userData.anim = null;
}

// ---------------------------------------------------------------------
//  LEGS (used by skaters and goalies)
// ---------------------------------------------------------------------
// thighAngle: forward bend of the thigh; kneeBend: how much the shin folds
// back; out: how far the leg swings out to the side. Returns how far
// below the hip joint the foot ends up (to keep the skates on the ice).
function poseLeg(leg, side, thighAngle, kneeBend, out, thighLen, shinLen) {
  leg.rotation.set(side * -out, 0, thighAngle);   // (side -1 = left: out is toward -z)
  leg.userData.knee.rotation.set(0, 0, -kneeBend);
  const drop = thighLen * Math.cos(thighAngle) + shinLen * Math.cos(thighAngle - kneeBend);
  return drop * Math.cos(out);
}

// Stretch an arm tube from a shoulder to a hand (both in the "turn" group's space)
const armTemp = { up: null, dir: null };
function stretchArm(arm, from, to) {
  if (!armTemp.up) {
    armTemp.up = new THREE.Vector3(0, 1, 0);
    armTemp.dir = new THREE.Vector3();
  }
  armTemp.dir.subVectors(to, from);
  const len = armTemp.dir.length();
  if (len < 0.001) return;
  armTemp.dir.divideScalar(len);
  arm.position.copy(from);
  arm.quaternion.setFromUnitVectors(armTemp.up, armTemp.dir);
  arm.scale.set(1, len, 1);
}

// Points on the model that the arms connect (made once)
const rigPoints = { ready: false };
function makeRigPoints() {
  const T = MODEL.STICK_PIVOT;
  const H = MODEL.STICK_HEEL;
  const b = MODEL.BOTTOM_HAND;
  rigPoints.shoulderL = new THREE.Vector3(0, MODEL.SHOULDER_Y, -MODEL.SHOULDER_Z);
  rigPoints.shoulderR = new THREE.Vector3(0, MODEL.SHOULDER_Y, MODEL.SHOULDER_Z);
  rigPoints.topHand = new THREE.Vector3(0, 0, 0);
  rigPoints.bottomHand = new THREE.Vector3((H[0] - T[0]) * b, (H[1] - T[1]) * b, (H[2] - T[2]) * b);
  rigPoints.a = new THREE.Vector3();
  rigPoints.b = new THREE.Vector3();
  rigPoints.ready = true;
}

// A point on the torso, in the "turn" group's space
function torsoPointInTurn(rig, local, out) {
  return out.copy(local).applyMatrix4(rig.torso.matrix).applyMatrix4(rig.hips.matrix);
}

// ---------------------------------------------------------------------
//  SKATERS
// ---------------------------------------------------------------------
function animateSkater(shape, s, dt) {
  const rig = shape.userData.rig;
  const A = animState(shape);
  if (!rigPoints.ready) makeRigPoints();

  const speed = Math.hypot(s.vx, s.vy);
  const k = clamp(speed / CONFIG.SKATE_MAX_SPEED, 0, 1);
  const fx = Math.cos(s.facing);
  const fy = Math.sin(s.facing);
  const side = -s.vx * fy + s.vy * fx;          // sliding sideways (+ = toward the model's right)
  const pushing = Math.hypot(s.moveX, s.moveY) > 0.1 && speed > 0.4;
  const phaseGoal = game.phase === 'goal';
  const scoringTeam = phaseGoal && s.team === game.lastGoalTeam;

  // --- Stride: how big, how fast ---
  A.stride = approach(A.stride, pushing ? clamp(0.45 + k * 0.7, 0, 1) : 0, 5, dt);
  const strideLen = lerp(ANIM.STRIDE_SHORT, ANIM.STRIDE_LONG, k);
  A.phase += (Math.max(speed, 1.2) / strideLen) * Math.PI * 2 * dt * (pushing ? 1 : 0.25);
  const pushL = Math.max(0, Math.sin(A.phase));
  const pushR = Math.max(0, -Math.sin(A.phase));

  // --- Hockey stop and turns: lean against the slide ---
  A.stop = approach(A.stop, clamp(s.skid / 1.5, 0, 1), 10, dt);
  A.roll = approach(A.roll, -clamp(side * 0.08, -0.55, 0.55) * (0.5 + A.stop), 8, dt);

  // --- Crouch and forward lean ---
  let lean = lerp(ANIM.LEAN_SLOW, ANIM.LEAN_FAST, k) * (pushing ? 1 : 0.75) + (s.charging ? 0.15 : 0);
  let crouch = lerp(0.3, 0.55, k) + A.stop * 0.35 + (s.charging ? 0.15 : 0);
  if (phaseGoal && !scoringTeam) lean += 0.25;          // heads down after a goal against
  A.lean = approach(A.lean, lean - A.stop * 0.25, 6, dt);
  A.crouch = approach(A.crouch, crouch, 6, dt);

  // --- Legs (and keep the lower skate on the ice) ---
  const amp = A.stride;
  const legPose = function (leg, sideSign, push, other) {
    const thigh = A.crouch - amp * push * 0.35 + amp * other * 0.25;
    const knee = A.crouch * 1.7 - amp * push * 0.55;
    const out = amp * push * 0.55 + 0.04 + A.stop * 0.12;
    return poseLeg(leg, sideSign, thigh, Math.max(0.05, knee), out, MODEL.THIGH, MODEL.SHIN);
  };
  const dropL = legPose(rig.legL, -1, pushL, pushR);
  const dropR = legPose(rig.legR, 1, pushR, pushL);
  rig.hips.position.y = Math.max(dropL, dropR) + MODEL.ANKLE_Y;

  // --- Celebration ---
  const celebrateTarget = !scoringTeam ? 0 : (s === game.lastScorer ? 1 : 0.55);
  A.celebrate = approach(A.celebrate, celebrateTarget, 6, dt);

  // --- Stick and twist ---
  updateStickPose(A, s, dt);
  rig.stick.rotation.order = 'YXZ';
  rig.stick.rotation.set(0, A.swing, A.lift);
  const T = MODEL.STICK_PIVOT;
  rig.stick.position.set(T[0] - A.raise * 0.15, T[1] + A.raise * 0.75, T[2] - A.raise * 0.1);

  // Body: turn (facing) + roll; torso leans and twists
  rig.turn.rotation.order = 'YXZ';
  rig.turn.rotation.x = A.roll;
  const upright = A.celebrate;
  rig.torso.rotation.set(0, A.twist + amp * 0.12 * Math.sin(A.phase), -A.lean * (1 - upright * 0.8));
  rig.head.rotation.set(0, 0, A.lean * 0.6 * (1 - upright));   // keep looking ahead
  shape.position.y = upright > 0.5 && s === game.lastScorer ? Math.abs(Math.sin(game.time * 7)) * 0.12 : 0;

  // --- Arms: from the shoulders to the hands on the stick ---
  rig.hips.updateMatrix();
  rig.torso.updateMatrix();
  rig.stick.updateMatrix();
  const shoulderL = torsoPointInTurn(rig, rigPoints.shoulderL, rigPoints.a);
  const handL = rigPoints.b.copy(rigPoints.bottomHand).applyMatrix4(rig.stick.matrix);
  stretchArm(rig.armL, shoulderL, handL);
  const shoulderR = torsoPointInTurn(rig, rigPoints.shoulderR, rigPoints.a);
  const handR = rigPoints.b.copy(rigPoints.topHand).applyMatrix4(rig.stick.matrix);
  stretchArm(rig.armR, shoulderR, handR);
}

// The stick: wind-up, shot swing, pass, stickhandling, celebration
function updateStickPose(A, s, dt) {
  let swing = 0.05 + A.stride * 0.15 * Math.sin(A.phase);   // a little sway with the stride
  let lift = 0.06;
  let twist = 0;
  let raise = 0;
  let rate = 14;
  if (game.puck && game.puck.carrier === s && !s.charging) {
    swing = 0.12 * Math.sin(game.time * 9);                // stickhandling
  }
  if (s.charging) {
    // Wind-up: back to the left side and up. More charge = bigger wind-up.
    const w = clamp(s.charge, 0, 1);
    swing = 0.3 + w * 1.7;
    lift = 0.2 + w * 1.05;
    twist = 0.15 + w * 0.45;
    rate = 10;
  }
  if (A.shotT >= 0) {
    // Swing through the puck, then follow through high on the right
    A.shotT += dt;
    const t = A.shotT / ANIM.SHOT_TIME;
    const p = A.shotPower;
    const w = A.windAtShot;
    if (t < 0.3) {
      const u = smoothStep(t / 0.3);
      swing = lerp(0.3 + w * 1.7, 0, u);
      lift = lerp(0.2 + w * 1.05, 0.04, u);
      twist = lerp(0.15 + w * 0.45, 0, u);
    } else {
      const u = smoothStep((t - 0.3) / 0.7);
      swing = lerp(0, -0.7 - p * 0.6, u);
      lift = lerp(0.04, 0.35 + p * 0.95, u);
      twist = lerp(0, -0.25 - p * 0.2, u);
    }
    rate = 60;
    if (t >= 1.25) A.shotT = -1;
  } else if (A.passT >= 0) {
    A.passT += dt;
    const u = smoothStep(A.passT / ANIM.PASS_TIME);
    swing = lerp(0.55, -0.45, u);
    lift = lerp(0.12, 0.3, u);
    twist = lerp(0.15, -0.12, u);
    rate = 60;
    if (A.passT >= ANIM.PASS_TIME * 1.4) A.passT = -1;
  }
  if (A.celebrate > 0.05) {
    // Arms up! (the stick goes up over the head)
    swing = lerp(swing, -0.4, A.celebrate);
    lift = lerp(lift, 2.4, A.celebrate);
    raise = A.celebrate;
    twist = lerp(twist, 0, A.celebrate);
    rate = 8;
  }
  A.swing = approach(A.swing, swing, rate, dt);
  A.lift = approach(A.lift, lift, rate, dt);
  A.twist = approach(A.twist, twist, rate * 0.7, dt);
  A.raise = approach(A.raise, raise, 8, dt);
}

// ---------------------------------------------------------------------
//  GOALIES
// ---------------------------------------------------------------------
function animateGoalie(shape, g, dt) {
  const rig = shape.userData.rig;
  const A = animState(shape);
  A.butterflyT = Math.max(0, A.butterflyT - dt);
  const down = A.butterflyT > 0 || (game.phase === 'goal' && game.lastGoalTeam !== g.team);
  A.butterfly = approach(A.butterfly, down ? 1 : 0, down ? 16 : 5, dt);
  const b = A.butterfly;

  // Shuffle: little side-steps while sliding across the crease
  const lateral = Math.abs(g.vy || 0);
  A.shuffle = approach(A.shuffle, clamp(lateral / 2, 0, 1), 8, dt);
  A.phase += lateral * dt * 5;
  const stepL = A.shuffle * Math.max(0, Math.sin(A.phase)) * 0.18;
  const stepR = A.shuffle * Math.max(0, -Math.sin(A.phase)) * 0.18;

  // Ready crouch -> butterfly: the knees drop to the ice in front, and the
  // pads (the shins) swing out flat to the sides, sealing the ice
  const thigh = lerp(0.55, 0.3, b);
  const knee = lerp(1.0, 0.0, b);
  const out = lerp(0.16, 0.04, b);
  const dropL = poseLeg(rig.legL, -1, thigh + stepL, knee + stepL, out, 0.34, 0.5);
  const dropR = poseLeg(rig.legR, 1, thigh + stepR, knee + stepR, out, 0.34, 0.5);
  rig.legL.userData.knee.rotation.x = b * 1.42;     // left pad out toward -z
  rig.legR.userData.knee.rotation.x = -b * 1.42;    // right pad out toward +z
  rig.hips.position.y = lerp(Math.max(dropL, dropR) + 0.1, 0.38, b);
  rig.torso.rotation.set(0, 0, -lerp(0.35, 0.15, b));
  rig.head.rotation.set(0, 0, 0.25);
  rig.stick.position.y = lerp(0.72, 0.5, b);
}

// ---------------------------------------------------------------------
//  EVENTS -> start an animation
// ---------------------------------------------------------------------
function shapeOfSkater(s) {
  const i = game.skaters.indexOf(s);
  return i >= 0 ? players3d.skaters[i] : null;
}
function shapeOfGoalie(g) {
  const i = game.goalies.indexOf(g);
  return i >= 0 ? players3d.goalies[i] : null;
}

NHL.events.on('shot', function (e) {
  const shape = shapeOfSkater(e.skater);
  if (shape) {
    const A = animState(shape);
    A.windAtShot = clamp(e.power, 0, 1);
    A.shotPower = clamp(e.power, 0, 1);
    A.shotT = 0;
    A.passT = -1;
  }
  // The goalie being shot at drops into the butterfly
  const goalieShape = shapeOfGoalie(game.goalies[1 - e.team]);
  if (goalieShape) animState(goalieShape).butterflyT = ANIM.BUTTERFLY_TIME * 0.8;
});

NHL.events.on('pass', function (e) {
  const shape = shapeOfSkater(e.from);
  if (shape) {
    const A = animState(shape);
    A.passT = 0;
    A.shotT = -1;
  }
});

NHL.events.on('save', function (e) {
  const shape = shapeOfGoalie(e.goalie);
  if (shape) animState(shape).butterflyT = ANIM.BUTTERFLY_TIME;
});

NHL.events.on('faceoff', function () {
  if (players3d.skaters.length) resetAnimations();
});
