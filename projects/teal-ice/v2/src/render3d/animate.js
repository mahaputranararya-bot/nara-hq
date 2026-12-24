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
//      - Hockey stance: knees bent, body leaning forward, deeper and
//        lower the faster you go.
//      - Skating stride: each leg pushes out to the side and back, then
//        comes back under the body. Faster = longer AND quicker strides.
//        The skates stay flat on the ice (the ankles bend).
//      - Arm swing: at speed without the puck, the bottom hand lets go
//        of the stick and swings with the stride, like real players.
//      - Turning: the body leans into the turn and the outside leg
//        CROSSES OVER the inside one (crossovers). Not pushing = a glide.
//      - Hockey stop: the body leans back against the slide, knees deep.
//      - The STICK FOLLOWS THE PUCK: when carrying it, the blade stays on
//        the puck and stickhandles it side to side (players.js moves the
//        drawn puck with it); a loose puck nearby, the stick reaches.
//      - Shot: wind-up (more charge = bigger, the body coils and the
//        weight goes to the back leg), then a swing through the puck and
//        a follow-through that goes higher with more power.
//      - Pass: a short sweep. Goal: three different celebrations for the
//        scorer (arms up and jump, fist pump, one-knee slide); teammates
//        raise their sticks; the other team's heads drop.
//    GOALIES
//      - Ready crouch; side-steps (shuffle) when sliding across the net.
//      - Butterfly: knees drop to the ice and the pads flare out when a
//        shot comes and on saves.
//
//    ARMS are two parts (upper arm, forearm). Each frame the hand's spot
//    is decided (on the stick, or swinging free) and the elbow is placed
//    so both parts keep their length ("two-bone IK"), elbows pointing
//    out and down.
//
//    Animations use the real time between frames (dt), because they are
//    only for the looks. Paused = frozen.
//
//  Provides: ANIM (tuning), animateSkater, animateGoalie, poseBenchPlayer,
//            resetAnimations, animShot, animPass, animSave
//  Needs:    THREE, MODEL (models.js), players3d (players.js), game,
//            CONFIG, clamp, lerp, wrapAngle, NHL.events
// =====================================================================

'use strict';

const ANIM = {
  STRIDE_SHORT: 3.0,    // metres per full stride (left + right push) when skating slowly...
  STRIDE_LONG: 7.5,     // ...and at top speed (so faster = longer AND quicker strides)
  LEAN_SLOW: 0.25,      // forward lean of the upper body (radians) standing still...
  LEAN_FAST: 0.62,      // ...and at top speed
  KNEE_SLOW: 0.45,      // how far the thighs come forward (radians), slow...
  KNEE_FAST: 0.72,      // ...and at top speed (a deep hockey stance)
  FREE_ARM_SPEED: 0.55, // share of top speed where the bottom hand leaves the stick (no puck)
  CROSSOVER_TURN: 1.4,  // turning faster than this (radians per second) = crossovers
  SHOT_TIME: 0.4,       // seconds for the swing through and follow-through
  PASS_TIME: 0.26,
  BUTTERFLY_TIME: 0.7,  // how long a goalie stays down after a shot or save
  HANDLE: 0.16,         // how far the puck moves side to side when stickhandling (metres)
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
      phase: 0, stride: 0, lean: 0.3, roll: 0, stop: 0, crouch: 0.45,
      swing: 0, lift: 0.1, raise: 0, twist: 0, pump: 0,
      shotT: -1, shotPower: 0, windAtShot: 0, passT: -1,
      butterfly: 0, butterflyT: 0, shuffle: 0, celebrate: 0,
      lastFacing: null, turnRate: 0, cross: 0, freeArm: 0, handle: 0, coil: 0, kneel: 0,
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
// back; out: how far the leg swings out to the side (negative = crossing
// under the body). Returns how far below the hip joint the foot ends up
// (to keep the skates on the ice). The ankle keeps the skate flat.
function poseLeg(leg, side, thighAngle, kneeBend, out, thighLen, shinLen, edge) {
  leg.rotation.set(side * -out, 0, thighAngle);   // (side -1 = left: out is toward -z)
  leg.userData.knee.rotation.set(0, 0, -kneeBend);
  if (leg.userData.ankle) {
    // flat on the ice: undo the thigh + shin angles (and most of the side swing,
    // leaving a little edge: blades dig in on their inside edge when pushing)
    leg.userData.ankle.rotation.set(side * out * (1 - (edge || 0)), 0, kneeBend - thighAngle);
  }
  const drop = thighLen * Math.cos(thighAngle) + shinLen * Math.cos(thighAngle - kneeBend);
  return drop * Math.cos(out);
}

// Point an arm part (built along +y) from one joint to the next
const armTemp = { up: null, dir: null };
function aimPart(part, from, to, length) {
  if (!armTemp.up) {
    armTemp.up = new THREE.Vector3(0, 1, 0);
    armTemp.dir = new THREE.Vector3();
  }
  armTemp.dir.subVectors(to, from);
  const len = armTemp.dir.length();
  if (len < 0.001) return;
  armTemp.dir.divideScalar(len);
  part.position.copy(from);
  part.quaternion.setFromUnitVectors(armTemp.up, armTemp.dir);
  part.scale.set(1, Math.max(1, len / length), 1);   // only stretches if the hand is out of reach
}

// TWO-BONE IK: put the elbow so the upper arm and forearm keep their
// lengths and the hand reaches its spot. pole = which way the elbow points.
const ikTemp = { d: null, p: null, e: null };
function solveArm(arm, shoulder, hand, pole) {
  if (!ikTemp.d) {
    ikTemp.d = new THREE.Vector3();
    ikTemp.p = new THREE.Vector3();
    ikTemp.e = new THREE.Vector3();
  }
  const a = MODEL.UPPER_ARM;
  const b = MODEL.FOREARM;
  ikTemp.d.subVectors(hand, shoulder);
  let dist = ikTemp.d.length();
  if (dist < 0.001) return;
  ikTemp.d.divideScalar(dist);
  const reach = clamp(dist, Math.abs(a - b) + 0.02, a + b - 0.001);
  // How far along shoulder->hand the elbow sits, and how far out
  const along = (a * a + reach * reach - b * b) / (2 * reach);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  // The elbow's direction: the pole, minus its part along the arm line
  ikTemp.p.copy(pole).addScaledVector(ikTemp.d, -pole.dot(ikTemp.d));
  if (ikTemp.p.lengthSq() < 1e-6) ikTemp.p.set(0, -1, 0);
  ikTemp.p.normalize();
  ikTemp.e.copy(shoulder).addScaledVector(ikTemp.d, along).addScaledVector(ikTemp.p, out);
  aimPart(arm.upper, shoulder, ikTemp.e, a);
  aimPart(arm.fore, ikTemp.e, hand, b);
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
  rigPoints.restBlade = Math.atan2(-((-0.06) - T[2]), (CONFIG.SKATER_RADIUS + CONFIG.STICK_REACH) - T[0]);
  rigPoints.sL = new THREE.Vector3();
  rigPoints.sR = new THREE.Vector3();
  rigPoints.hL = new THREE.Vector3();
  rigPoints.hR = new THREE.Vector3();
  rigPoints.poleL = new THREE.Vector3(-0.35, -0.75, -0.8);
  rigPoints.poleR = new THREE.Vector3(-0.35, -0.75, 0.8);
  rigPoints.ready = true;
}

// A point on the torso, in the "turn" group's space
function torsoPointInTurn(rig, local, out) {
  return out.copy(local).applyMatrix4(rig.torso.matrix).applyMatrix4(rig.hips.matrix);
}

// The kind of celebration a scorer does (from his number: always the same for him)
function celebrationKind(s) {
  const n = s && s.player ? Number(s.player.number) || 0 : 0;
  return n % 3;   // 0 = arms up + jump, 1 = fist pump, 2 = one-knee slide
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
  const isScorer = scoringTeam && s === game.lastScorer;
  const carrying = game.puck && game.puck.carrier === s;

  // --- How fast is he turning? (radians per second, + = to his right) ---
  if (A.lastFacing === null || dt <= 0) A.lastFacing = s.facing;
  const turn = dt > 0 ? wrapAngle(s.facing - A.lastFacing) / dt : 0;
  A.lastFacing = s.facing;
  A.turnRate = approach(A.turnRate, clamp(turn, -6, 6), 10, dt);

  // --- Stride: how big, how fast ---
  A.stride = approach(A.stride, pushing ? clamp(0.5 + k * 0.6, 0, 1) : 0, 5, dt);
  const strideLen = lerp(ANIM.STRIDE_SHORT, ANIM.STRIDE_LONG, k);
  A.phase += (Math.max(speed, 1.2) / strideLen) * Math.PI * 2 * dt * (pushing ? 1 : 0.2);
  const sinP = Math.sin(A.phase);
  const pushL = Math.max(0, sinP);
  const pushR = Math.max(0, -sinP);

  // --- Crossovers when turning hard at speed ---
  const crossWanted = pushing && k > 0.25 && Math.abs(A.turnRate) > ANIM.CROSSOVER_TURN ? 1 : 0;
  A.cross = approach(A.cross, crossWanted, 6, dt);
  const outsideLeg = A.turnRate > 0 ? -1 : 1;   // turning right: the left leg crosses over

  // --- Hockey stop, and leaning into turns ---
  A.stop = approach(A.stop, clamp(s.skid / 1.5, 0, 1), 10, dt);
  const bank = clamp(speed * A.turnRate / 9.8, -0.5, 0.5) * 0.75;   // lean into the turn (+ = to the right)
  const stopLean = -clamp(side * 0.08, -0.55, 0.55) * (0.4 + A.stop);
  A.roll = approach(A.roll, bank * (1 - A.stop) + stopLean, 7, dt);

  // --- Stance: thighs forward, upper body leaning, deeper with speed ---
  let lean = lerp(ANIM.LEAN_SLOW, ANIM.LEAN_FAST, k) * (pushing ? 1 : 0.8) + (s.charging ? 0.12 : 0);
  let crouch = lerp(ANIM.KNEE_SLOW, ANIM.KNEE_FAST, k) * (pushing ? 1 : 0.92) + A.stop * 0.3 + (s.charging ? 0.12 : 0);
  if (phaseGoal && !scoringTeam) lean += 0.25;          // heads down after a goal against
  if (game.phase === 'faceoff') {
    // Ready for the puck drop: centres crouch low over their sticks, the others get set
    const centre = s.role === 'C';
    lean = Math.max(lean, centre ? 0.62 : 0.42);
    crouch = Math.max(crouch, centre ? 0.78 : 0.6);
  }

  // The new skater (skaterskin.js) sits lower in his knees: a real hockey stance
  if (shape.userData.skinRow !== undefined) {
    lean += 0.1;
    crouch += 0.12;
  }

  // SPACE held without the puck: low and ready in the shooting lane
  if (s.guard && !s.blocking) crouch = Math.max(crouch, 0.8);

  // --- Celebration ---
  const kind = celebrationKind(game.lastScorer);
  const celebrateTarget = !scoringTeam ? 0 : (isScorer ? 1 : 0.55);
  A.celebrate = approach(A.celebrate, celebrateTarget, 6, dt);
  const upright = A.celebrate;
  const kneelWanted = (isScorer && kind === 2) || (s.blocking && !phaseGoal) ? 1 : 0;   // (or blocking a shot)
  A.kneel = approach(A.kneel, kneelWanted, s.blocking ? 14 : 5, dt);
  // Poke check: he leans in and stretches the stick out with one hand
  const poke = (s.pokeTimer || 0) > 0 ? 1 : 0;
  A.poke = approach(A.poke || 0, poke, poke ? 22 : 7, dt);
  lean += A.poke * 0.45;
  A.lean = approach(A.lean, (lean - A.stop * 0.3) * (1 - upright * 0.75) - (isScorer && kind === 1 ? 0.2 * upright : 0), 6, dt);
  A.crouch = approach(A.crouch, crouch * (1 - upright * 0.5), 6, dt);

  // --- Legs (and keep the lower skate on the ice) ---
  const amp = A.stride;
  const legPose = function (leg, sideSign, push, other) {
    // push: the leg drives out to the side and back, straightening;
    // other > 0: the leg is recovering, coming back under the body
    let thigh = A.crouch - amp * push * 0.5 + amp * other * 0.22;
    let knee = A.crouch * 1.75 - amp * push * 0.75 + amp * other * 0.25;
    let out = amp * push * 0.5 + 0.05 + A.stop * 0.16;
    if (A.cross > 0.01 && sideSign === outsideLeg) {
      // crossover: during its recovery the outside leg swings across in front
      out -= A.cross * other * 0.42;
      thigh += A.cross * other * 0.15;
    }
    if (A.cross > 0.01 && sideSign !== outsideLeg) {
      // the inside leg pushes UNDER the body toward the outside
      out -= A.cross * push * 0.6;
    }
    if (!pushing && speed > 2) {
      // glide: one skate a little ahead of the other
      thigh += sideSign * 0.06;
    }
    // one-knee celebration slide: the left knee goes down to the ice
    if (A.kneel > 0.01) {
      if (sideSign < 0) {
        thigh = lerp(thigh, -0.15, A.kneel);
        knee = lerp(knee, 1.45, A.kneel);
      } else {
        thigh = lerp(thigh, 1.45, A.kneel);
        knee = lerp(knee, 1.55, A.kneel);
      }
      out = lerp(out, 0.08, A.kneel);
    }
    return poseLeg(leg, sideSign, thigh, Math.max(0.05, knee), out, MODEL.THIGH, MODEL.SHIN, push * 0.35);
  };
  const dropL = legPose(rig.legL, -1, pushL, pushR);
  const dropR = legPose(rig.legR, 1, pushR, pushL);
  // Kneeling: the hips sit on the kneeling leg's knee (lower than the foot)
  const kneelDrop = A.kneel > 0.01 ? lerp(Math.max(dropL, dropR), MODEL.THIGH * 0.95, A.kneel) : Math.max(dropL, dropR);
  rig.hips.position.y = kneelDrop + MODEL.ANKLE_Y * (1 - A.kneel * 0.8);
  // The hips sway a little over the pushing leg
  rig.hips.position.z = amp * 0.05 * sinP * -1;

  // --- Stick and twist ---
  updateStickPose(A, s, dt, carrying, k, pushing, kind, isScorer);
  rig.stick.rotation.order = 'YXZ';
  rig.stick.rotation.set(0, A.swing, A.lift);
  const T = MODEL.STICK_PIVOT;
  const pump = A.pump;
  rig.stick.position.set(T[0] - A.raise * 0.15 + pump * 0.05 + (A.poke || 0) * 0.5, T[1] + A.raise * 0.75 + pump * 0.25, T[2] - A.raise * 0.1);

  if (shape.userData.skinRow !== undefined) {
    // The new skater: on one knee the hands come down with him (the stick lies
    // flatter), and with the arms up the hands clear his face
    const low = A.kneel * (1 - upright) * 0.36;
    rig.stick.position.y += A.raise * 0.04 - low;
    rig.stick.position.x += A.raise * 0.12 + low * 0.3;
    rig.stick.position.z += A.raise * 0.22;
    rig.stick.rotation.z += low;
  }

  // Body: turn (facing) + roll; torso leans and twists against the stride
  rig.turn.rotation.order = 'YXZ';
  rig.turn.rotation.x = A.roll;
  rig.torso.rotation.set(0, A.twist + A.coil + amp * 0.14 * sinP, -A.lean);
  rig.head.rotation.set(0, -A.twist * 0.5, A.lean * 0.7 * (1 - upright * 0.6) - upright * 0.15);   // keep looking ahead
  shape.position.y = upright > 0.5 && isScorer && kind === 0 ? Math.abs(Math.sin(game.time * 7)) * 0.12 : 0;

  // --- Arms: from the shoulders to the hands ---
  rig.hips.updateMatrix();
  rig.torso.updateMatrix();
  rig.stick.updateMatrix();
  const shoulderL = torsoPointInTurn(rig, rigPoints.shoulderL, rigPoints.sL);
  const shoulderR = torsoPointInTurn(rig, rigPoints.shoulderR, rigPoints.sR);
  // Top hand (right) always holds the stick
  const handR = rigPoints.hR.copy(rigPoints.topHand).applyMatrix4(rig.stick.matrix);
  // Bottom hand (left): on the stick, or swinging free with the stride
  const handL = rigPoints.hL.copy(rigPoints.bottomHand).applyMatrix4(rig.stick.matrix);
  if (A.freeArm > 0.01) {
    const swingFwd = -sinP * 0.3 * amp;   // opposite to the left leg
    const fx0 = shoulderL.x + 0.1 + swingFwd;
    const fy0 = shoulderL.y - 0.48 + Math.abs(swingFwd) * 0.35;
    const fz0 = shoulderL.z - 0.12;
    handL.set(lerp(handL.x, fx0, A.freeArm), lerp(handL.y, fy0, A.freeArm), lerp(handL.z, fz0, A.freeArm));
  }
  if (isScorer && kind === 1 && upright > 0.1) {
    // fist pump with the free (left) hand
    const up = 0.5 + 0.5 * Math.sin(game.time * 11);
    handL.set(lerp(handL.x, shoulderL.x + 0.15, upright), lerp(handL.y, shoulderL.y + 0.15 + up * 0.3, upright), lerp(handL.z, shoulderL.z - 0.15, upright));
  }
  if (!isScorer && scoringTeam && upright > 0.1) {
    // a team-mate's free arm: raised high (reads clearly from any camera)
    const k2 = Math.min(1, upright * 1.6);
    handL.set(lerp(handL.x, shoulderL.x + 0.12, k2), lerp(handL.y, shoulderL.y + 0.5, k2), lerp(handL.z, shoulderL.z - 0.1, k2));
  }
  solveArm(rig.armL, shoulderL, handL, rigPoints.poleL);
  solveArm(rig.armR, shoulderR, handR, rigPoints.poleR);
}

// The stick: follows the puck, wind-up, shot swing, pass, celebration
function updateStickPose(A, s, dt, carrying, k, pushing, kind, isScorer) {
  let swing = 0.05 + A.stride * 0.12 * Math.sin(A.phase);   // a little sway with the stride
  let lift = 0.06;
  let twist = 0;
  let raise = 0;
  let coil = 0;
  let pump = 0;
  let rate = 14;
  let free = !carrying && !s.charging && pushing && k > ANIM.FREE_ARM_SPEED ? 1 : 0;
  let handle = 0;
  const puck = game.puck;
  if (carrying && !s.charging) {
    // Stickhandling: the puck goes side to side; the blade stays on it
    const own = s.player ? (Number(s.player.number) || 0) * 0.7 : 0;   // everyone at his own rhythm
    handle = ANIM.HANDLE * Math.sin(game.time * 8.5 + own);
    // Shielding (s.shield, moves.js): around the side of the body, held still
    const shield = s.shield || 0;
    handle *= 1 - Math.abs(shield) * 0.8;
    const reach = CONFIG.SKATER_RADIUS + CONFIG.STICK_REACH * (1 - 0.35 * Math.abs(shield));
    const around = shield * MOVES.SHIELD_TURN;
    const T = MODEL.STICK_PIVOT;
    const toPuck = Math.atan2(-(reach * Math.sin(around) + handle - T[2]), reach * Math.cos(around) - T[0]);
    swing = clamp(toPuck - rigPoints.restBlade, -1.7, 1.7);
    twist = -shield * 0.25;
    lift = 0.04;
  } else if (puck && !puck.carrier && !s.charging && game.phase === 'live') {
    // A loose puck close in front: reach for it with the stick
    const dx = puck.x - s.x;
    const dy = puck.y - s.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2.6) {
      const ahead = dx * Math.cos(s.facing) + dy * Math.sin(s.facing);
      const right = -dx * Math.sin(s.facing) + dy * Math.cos(s.facing);
      if (ahead > 0.3) {
        const T = MODEL.STICK_PIVOT;
        const want = clamp(Math.atan2(-(right - T[2]), ahead - T[0]) - rigPoints.restBlade, -0.9, 0.9);
        const w = smoothStep((2.6 - dist) / 1.4);
        swing = lerp(swing, want, w);
        lift = lerp(lift, 0.02, w);
        free = 0;
      }
    }
  }
  A.handle = approach(A.handle, handle, 20, dt);
  if ((A.poke || 0) > 0.05 && puck) {
    // Reach for the puck, blade flat on the ice
    const right = -(puck.x - s.x) * Math.sin(s.facing) + (puck.y - s.y) * Math.cos(s.facing);
    const ahead = (puck.x - s.x) * Math.cos(s.facing) + (puck.y - s.y) * Math.sin(s.facing);
    swing = lerp(swing, clamp(Math.atan2(-right, Math.max(0.5, ahead)) - rigPoints.restBlade, -1, 1), A.poke);
    lift = 0;
    free = 1;
    rate = 24;
  }
  if (s.blocking && !carrying) {
    swing = 0.95;   // the stick lies flat across the lane
    lift = 0;
    free = 0;
  }
  // Winding up: a shot, or a ONE-TIMER while the pass is on its way (s.windup)
  const windup = s.charging ? s.charge : (s.windup || 0) > 0.05 && !carrying ? clamp(s.windup * 1.2, 0.1, 0.8) : -1;
  if (windup >= 0) {
    // Wind-up: back to the left side and up. More charge = bigger wind-up;
    // the upper body coils and the weight goes onto the back leg.
    const w = clamp(windup, 0, 1);
    swing = 0.35 + w * 1.75;
    lift = 0.2 + w * 1.1;
    twist = 0.2 + w * 0.5;
    coil = 0.15 * w;
    rate = 10;
    free = 0;
  }
  if (A.shotT >= 0) {
    // Swing through the puck, then follow through high on the right
    A.shotT += dt;
    const t = A.shotT / ANIM.SHOT_TIME;
    const p = A.shotPower;
    const w = A.windAtShot;
    if (t < 0.3) {
      const u = smoothStep(t / 0.3);
      swing = lerp(0.35 + w * 1.75, 0, u);
      lift = lerp(0.2 + w * 1.1, 0.03, u);
      twist = lerp(0.2 + w * 0.5, 0, u);
      coil = lerp(0.15 * w, 0, u);
    } else {
      const u = smoothStep((t - 0.3) / 0.7);
      swing = lerp(0, -0.8 - p * 0.6, u);
      lift = lerp(0.03, 0.4 + p * 1.0, u);
      twist = lerp(0, -0.35 - p * 0.25, u);
      coil = lerp(0, -0.12 - p * 0.1, u);
    }
    rate = 60;
    free = 0;
    if (t >= 1.25) A.shotT = -1;
  } else if (A.passT >= 0) {
    A.passT += dt;
    const u = smoothStep(A.passT / ANIM.PASS_TIME);
    swing = lerp(0.55, -0.45, u);
    lift = lerp(0.12, 0.3, u);
    twist = lerp(0.15, -0.15, u);
    rate = 60;
    free = 0;
    if (A.passT >= ANIM.PASS_TIME * 1.4) A.passT = -1;
  }
  if (A.celebrate > 0.05) {
    if (isScorer && kind === 1) {
      // Fist pump: stick held up high in the right hand, left fist pumping
      swing = lerp(swing, -0.2, A.celebrate);
      lift = lerp(lift, 2.0, A.celebrate);
      raise = A.celebrate * 0.6;
      pump = A.celebrate * (0.5 + 0.5 * Math.sin(game.time * 11)) * 0.4;
      free = 1;
    } else if (isScorer && kind === 2) {
      // One-knee slide: stick pointed to the sky
      swing = lerp(swing, -0.6, A.celebrate);
      lift = lerp(lift, 2.5, A.celebrate);
      raise = A.celebrate * 0.8;
      free = 1;
    } else if (isScorer) {
      // Arms up! (the stick goes up over the head)
      swing = lerp(swing, -0.4, A.celebrate);
      lift = lerp(lift, 2.4, A.celebrate);
      raise = A.celebrate;
      free = 0;
    } else {
      // Team-mates: stick up in the right hand, the left arm raised high,
      // so both arms read clearly
      swing = lerp(swing, -0.4, A.celebrate);
      lift = lerp(lift, 2.4, A.celebrate);
      raise = A.celebrate * 0.9;
      free = 1;
    }
    twist = lerp(twist, 0, A.celebrate);
    coil = 0;
    rate = 8;
  }
  A.swing = approach(A.swing, swing, rate, dt);
  A.lift = approach(A.lift, lift, rate, dt);
  A.twist = approach(A.twist, twist, rate * 0.7, dt);
  A.coil = approach(A.coil, coil, rate * 0.7, dt);
  A.raise = approach(A.raise, raise, 8, dt);
  A.pump = approach(A.pump, pump, 20, dt);
  A.freeArm = approach(A.freeArm, free, free ? 4 : 12, dt);
}

// ---------------------------------------------------------------------
//  PLAYERS ON THE BENCH (benches.js / players.js)
// ---------------------------------------------------------------------
// Sitting with the stick upright, watching the puck. When their team
// scores they jump up and raise their sticks; when the other team scores
// their heads drop.
// (s = a skater in the penalty box, on the near side of the rink)
function poseBenchPlayer(shape, dt, s) {
  const rig = shape.userData.rig;
  const seat = s ? { team: s.team, i: 0 } : shape.userData.bench;
  const A = animState(shape);
  if (!rigPoints.ready) makeRigPoints();
  const goal = game.phase === 'goal';
  const cheer = goal && game.lastGoalTeam === seat.team ? 1 : 0;
  const sad = goal && game.lastGoalTeam !== seat.team ? 1 : 0;
  // each player reacts a moment after the one before
  A.celebrate = approach(A.celebrate, cheer, 3 + seat.i * 0.6, dt);
  A.lean = approach(A.lean, 0.16 + sad * 0.35, 3, dt);
  const up = A.celebrate;
  const thigh = lerp(1.38, 0.12, up);
  const knee = lerp(1.38, 0.2, up);
  const dropL = poseLeg(rig.legL, -1, thigh, knee, 0.12, MODEL.THIGH, MODEL.SHIN, 0.3);
  const dropR = poseLeg(rig.legR, 1, thigh - 0.05 * (1 - up), knee - 0.05 * (1 - up), 0.1, MODEL.THIGH, MODEL.SHIN, 0.3);
  const jump = up > 0.6 ? Math.max(0, Math.sin(game.time * 8 + seat.i)) * 0.08 : 0;
  rig.hips.position.y = lerp(0.62, Math.max(dropL, dropR) + MODEL.ANKLE_Y, up) + jump;
  rig.hips.position.z = 0;
  // Look at the puck (the head turns, the body a little)
  const puck = game.puck;
  let yaw = 0;
  const side = s ? -1 : 1;
  if (puck) yaw = clamp(Math.atan2(side * (puck.x - shape.position.x), side * (puck.y - shape.position.z)), -1.2, 1.2);
  A.twist = approach(A.twist, yaw, 4, dt);
  rig.turn.rotation.x = 0;
  rig.torso.rotation.set(0, A.twist * 0.25, -A.lean * (1 - up * 0.7));
  rig.head.rotation.set(0, A.twist * 0.6, A.lean * 0.4 - up * 0.2);
  // The stick: upright between the knees, or raised over the head
  A.lift = approach(A.lift, lerp(-0.62, 2.3, up), 6, dt);
  rig.stick.rotation.order = 'YXZ';
  rig.stick.rotation.set(0, lerp(0.1, -0.3, up), A.lift);
  rig.stick.position.set(0.3 - up * 0.15, rig.hips.position.y + 0.5 + up * 0.75, 0.06);
  rig.hips.updateMatrix();
  rig.torso.updateMatrix();
  rig.stick.updateMatrix();
  const shoulderL = torsoPointInTurn(rig, rigPoints.shoulderL, rigPoints.sL);
  const shoulderR = torsoPointInTurn(rig, rigPoints.shoulderR, rigPoints.sR);
  const handR = rigPoints.hR.copy(rigPoints.topHand).applyMatrix4(rig.stick.matrix);
  const handL = rigPoints.hL.copy(rigPoints.bottomHand).applyMatrix4(rig.stick.matrix);
  if (up < 0.5) {
    // sitting: both hands near the top of the stick
    const k = 1 - up * 2;
    handL.set(lerp(handL.x, handR.x, k), lerp(handL.y, handR.y - 0.1, k), lerp(handL.z, handR.z - 0.13, k));
  }
  solveArm(rig.armL, shoulderL, handL, rigPoints.poleL);
  solveArm(rig.armR, shoulderR, handR, rigPoints.poleR);
}

// ---------------------------------------------------------------------
//  GOALIES
// ---------------------------------------------------------------------
function animateGoalie(shape, g, dt) {
  const rig = shape.userData.rig;
  const A = animState(shape);
  A.butterflyT = Math.max(0, A.butterflyT - dt);
  // Down in the butterfly: the game logic dropped him for a low shot
  // (g.down, goalies.js), a low save, or a goal against
  const down = A.butterflyT > 0 || g.down > 0.5 || (game.phase === 'goal' && game.lastGoalTeam !== g.team);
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
  const i = game.everyone.indexOf(s);
  return i >= 0 ? players3d.skaters[i] : null;
}
function shapeOfGoalie(g) {
  const i = game.goalies.indexOf(g);
  return i >= 0 ? players3d.goalies[i] : null;
}

// (These are also called by the goal replay, replay.js)
function animShot(e) {
  const shape = shapeOfSkater(e.skater);
  if (shape) {
    const A = animState(shape);
    A.windAtShot = clamp(e.power, 0, 1);
    A.shotPower = clamp(e.power, 0, 1);
    A.shotT = 0;
    A.passT = -1;
  }
  // (The goalie being shot at drops into the butterfly by himself for a
  // low shot, and stays up for a high one: g.down in sim/goalies.js)
}

function animPass(e) {
  const shape = shapeOfSkater(e.from);
  if (shape) {
    const A = animState(shape);
    A.passT = 0;
    A.shotT = -1;
  }
}

function animSave(e) {
  const shape = shapeOfGoalie(e.goalie);
  if (shape) goalieSaved(shape, e);     // (the new goalie, goaliemoves.js)
  // A low save ends in the butterfly; a high one (glove, blocker, shoulder) standing up
  if (shape && !(e.height > 0.6)) animState(shape).butterflyT = ANIM.BUTTERFLY_TIME;
}

NHL.events.on('shot', animShot);
NHL.events.on('pass', animPass);
NHL.events.on('save', animSave);

NHL.events.on('faceoff', function () {
  if (players3d.skaters.length) resetAnimations();
});
