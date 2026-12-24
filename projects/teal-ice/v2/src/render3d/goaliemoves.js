// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/goaliemoves.js
// =====================================================================
//  What this file does:
//    All the moves of the NEW GOALIE (goaliebody.js). It only READS the
//    game (sim/goalies.js) and draws what is happening there:
//      - ready stance, square to the puck, little steps across the crease;
//      - the BUTTERFLY: knees on the ice, pads flat to both sides, the pad
//        on the puck's side stretched out as far as the game says (g.limb);
//        he gets up one leg after the other;
//      - GLOVE and BLOCKER SAVES: the hand goes to where the puck will
//        arrive, but never farther than he really reaches (goalieReachAt +
//        g.limb). So a puck that beats him is seen going past his hand;
//      - a caught puck stays in the glove, a smothered one lies under it;
//      - off balance after a rebound, the poke, the pass, a goal for and
//        against, and his eyes always follow the puck.
//
//    HOW: every frame poseGoalie works out where hips, feet, hands and stick
//    should be; the knees and elbows follow from that ("two-bone IK").
//    At the end the whole man is moved up or down so that the lowest corner
//    of his pads and skates exactly touches the ice, never through it.
//
//  Provides: GOALIE_MOVES, buildNewGoalie, poseGoalie, writeGoalieBones,
//            goalieSaved, gloveHoldsPuck
//  Needs:    THREE, goaliebody.js, skaterskin.js, animate.js, game, CONFIG,
//            goalieReachAt (sim/goalies.js)
// =====================================================================

'use strict';

const GOALIE_MOVES = {
  // x = in front of his middle, y = above the ice, z = to his right (metres)
  HIPS: [-0.15, 0.665],        // the ready stance
  FEET: [-0.015, 0.28],        // ankles: in front, to the side
  LEAN: 0.64,
  DOWN_HIPS: [-0.07, 0.49],    // the butterfly
  DOWN_KNEE: [0.2, 0.15],      // the knees on the ice
  DOWN_LEAN: 0.42,
  FLARE: 0.58,                 // the toes lie this much behind the knees (radians)...
  FLARE_STRETCH: 0.02,         // ...and with the pad stretched out all the way
  SQUARE: 0.6,                 // how far he turns toward a puck that comes from the side (radians)
  GLOVE: [0.37, 0.69, -0.42],   // the hands when he is ready
  BLOCKER: [0.345, 0.655, 0.41],
  GLOVE_DOWN: [0.36, 0.5, -0.45],
  BLOCKER_DOWN: [0.4, 0.475, 0.47],
  POKE_TIME: 0.45,
  PASS_TIME: 0.42,
  WOBBLE_TIME: 0.75,
};

// The rig: only what the rest of the game asks for (the bones are worked out below)
function buildNewGoalie(team, player, cell) {
  const holder = new THREE.Group();
  const turn = new THREE.Group();
  holder.add(turn);
  const head = new THREE.Group();
  turn.add(head);
  holder.userData.rig = { kind: 'goalie', turn: turn, head: head };
  holder.userData.turn = turn;
  holder.userData.skinRow = cell;
  holder.userData.newGoalie = true;
  paintSkinRow(cell, team, player);
  return holder;
}

const goalieTemp = { ready: false };
function makeGoalieTemp() {
  const T = goalieTemp;
  for (const n of ['a', 'b', 'c', 'y', 'x', 'hip', 'pole', 'dir', 'glove', 'gloveN', 'gloveU', 'block', 'free', 'corner']) T[n] = new THREE.Vector3();
  for (const n of ['q', 'q2', 'stand', 'fall']) T[n] = new THREE.Quaternion();
  T.m = new THREE.Matrix4();
  T.z = new THREE.Vector3();
  T.e = new THREE.Euler();
  T.ready = true;
}

// Everything about the pose of one goalie that is smoothed from frame to frame
function goalieState(shape) {
  const A = animState(shape);
  if (!A.gk) {
    const M = GOALIE_MOVES;
    const leg = function () { return { thigh: new THREE.Quaternion(), shin: new THREE.Quaternion(), foot: new THREE.Quaternion(), hip: new THREE.Vector3(), knee: new THREE.Vector3(), ankle: new THREE.Vector3(), down: 0, stretch: 0 }; };
    A.gk = {
      first: true, square: 0, hipX: M.HIPS[0], hipY: M.HIPS[1], lean: M.LEAN, roll: 0, twist: 0, headYaw: 0, headPitch: -0.2, step: 0, steps: 0, low: 0,
      legs: [leg(), leg()],
      glove: restVec(M.GLOVE), gloveN: new THREE.Vector3(1, 0, 0), gloveU: new THREE.Vector3(0, 1, 0), gloveQ: new THREE.Quaternion(),
      block: restVec(M.BLOCKER), heelTurn: -1.15, free: 0, freeDir: new THREE.Vector3(0, 1, 0), blockQ: new THREE.Quaternion(), blade: new THREE.Vector3(), bladeQ: new THREE.Quaternion(), bladeTurn: 0,
      hips: new THREE.Vector3(), hipsQ: new THREE.Quaternion(), torsoQ: new THREE.Quaternion(), headQ: new THREE.Quaternion(),
      save: null, caught: false, wobble: 0, wobbleSide: 1, poke: null, pass: null, sad: 0,
    };
  }
  return A.gk;
}

// A turn made of "this way is up the bone" and "this way is its front"
function frameOf(up, front, out) {
  const T = goalieTemp;
  T.y.copy(up).normalize();
  T.x.copy(front).addScaledVector(T.y, -front.dot(T.y)).normalize();
  T.z.crossVectors(T.x, T.y);
  return out.setFromRotationMatrix(T.m.makeBasis(T.x, T.y, T.z));
}

// Where is the puck, seen from him? ahead, right (metres), and how fast it goes that way
function puckFrom(g, turn) {
  const p = game.puck;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const dx = p.x - g.x;
  const dy = p.y - g.y;
  return { ahead: dx * c + dy * s, right: -dx * s + dy * c, z: p.z || 0, vAhead: p.vx * c + p.vy * s, vRight: -p.vx * s + p.vy * c, vz: p.vz || 0 };
}

// He made a save (animate.js, also in replays): remember where, so his hand stays there for a moment
function goalieSaved(shape, e) {
  if (!shape.userData.newGoalie) return;
  const g = e.goalie;
  const G = goalieState(shape);
  const P = puckFrom(g, g.facing + G.square);
  const height = e.height === undefined ? P.z : e.height;
  G.save = { t: 0, right: clamp(P.right, -0.75, 0.75), height: height };
  G.caught = !!(e.covered && height > 0.5);
  if (!e.covered) { G.wobble = 1; G.wobbleSide = P.right < 0 ? -1 : 1; }
}
NHL.events.on('goaliePoke', function (e) {
  const shape = shapeOfGoalie(e.goalie);
  if (!shape || !shape.userData.newGoalie) return;
  const G = goalieState(shape);
  const P = puckFrom(e.goalie, e.goalie.facing + G.square);
  G.poke = { t: 0, ahead: clamp(P.ahead, 0.7, 1.5), right: clamp(P.right, -0.9, 0.9) };
});
NHL.events.on('pass', function (e) {
  if (!e.byGoalie) return;
  const shape = shapeOfGoalie(e.from);
  if (!shape || !shape.userData.newGoalie) return;
  const G = goalieState(shape);
  const P = puckFrom(e.from, e.from.facing + G.square);
  G.pass = { t: 0, turn: clamp(Math.atan2(P.vRight, P.vAhead), -1.2, 1.2) };
  G.caught = false;
});

// ---------------------------------------------------------------------
//  EVERY FRAME
// ---------------------------------------------------------------------
function poseGoalie(shape, g, dt) {
  if (!goalieTemp.ready) makeGoalieTemp();
  const T = goalieTemp;
  const M = GOALIE_MOVES;
  const A = animState(shape);
  const G = goalieState(shape);
  const puck = game.puck;
  const d = G.first ? 10 : dt;         // (the first picture: straight into the pose)
  G.first = false;
  A.butterflyT = Math.max(0, A.butterflyT - dt);

  // --- What is going on? ---
  const over = game.phase === 'goal';
  const against = over && game.lastGoalTeam !== g.team;
  const cheering = over && !against;
  const covering = puck.heldBy === g;
  if (!covering) G.caught = false;
  const inGlove = covering && G.caught;
  const setting = inGlove && g.holdTimer < 0.42;                    // (he kneels to put a caught puck down)
  const down = A.butterflyT > 0 || g.down > 0.5 || against || (covering && !inGlove) || setting;
  // Square to the puck: he turns toward it (not while a shot is on its way, and not after a goal)
  const straight = puckFrom(g, g.facing);
  if (!g.shotComing && !covering && !over) {
    const to = straight.ahead > -0.2 ? Math.atan2(straight.right, Math.max(0.6, straight.ahead)) * 0.75 : Math.sign(straight.right) * 0.8;
    G.square = approach(G.square, clamp(to, -M.SQUARE, M.SQUARE), 5, d);
  } else if (over) G.square = approach(G.square, 0, 2, d);
  shape.userData.turn.rotation.y = -(g.facing + G.square);
  const P = puckFrom(g, g.facing + G.square);
  const speed = -(g.vx || 0) * Math.sin(g.facing + G.square) + (g.vy || 0) * Math.cos(g.facing + G.square);   // to his right

  // --- Where will the shot arrive? (only once he has seen it) ---
  let hit = null;
  let much = 1;                                  // how far he throws himself at it
  if (G.save) {
    G.save.t += dt;
    if (G.save.t > 0.38 && !inGlove) G.save = null;
    else if (G.save.t <= 0.38) hit = { right: G.save.right, height: G.save.height };
  }
  if (!hit && g.shotComing && !covering && P.vAhead < -4 && P.ahead > 0.2 && (g.limb > 0.02 || g.down > 0.5 || g.readHeight > 0)) {
    const t = Math.max(0, P.ahead - 0.42) / -P.vAhead;
    if (t < 1.3) {
      const z = P.z > 0 || P.vz > 0 ? Math.max(0, P.z + P.vz * t - 0.5 * CONFIG.GRAVITY * t * t) : 0;
      const most = goalieReachAt(g, z) + (g.limb || 0) - 0.04;      // not farther than he really reaches
      hit = { right: clamp(P.right + P.vRight * t, -most, most), height: Math.min(z, 1.3) };
      much = ramp(0.55, 0.12, t);
    }
  }
  const high = hit && hit.height > 0.42;

  // --- Legs: down in the butterfly, or up on his skates ---
  const first = (hit ? hit.right : P.right) < 0 ? 0 : 1;           // the leg on the puck's side gets up first
  for (let k = 0; k < 2; k++) G.legs[k].down = approach(G.legs[k].down, down ? 1 : 0, down ? 17 : (k === first ? 7.5 : 4), d);
  const b = smoothStep((G.legs[0].down + G.legs[1].down) / 2);
  G.low = approach(G.low, g.low || 0, 8, d);
  G.steps = approach(G.steps, clamp((Math.abs(speed) - 0.15) / 1.2, 0, 1), 10, d);
  G.step += Math.abs(speed) * dt * 6;
  G.wobble = Math.max(0, G.wobble - dt / M.WOBBLE_TIME);
  const w = G.wobble * Math.sin(Math.min(1, (1 - G.wobble) * 4) * Math.PI / 2);     // comes quickly, goes slowly
  G.sad = approach(G.sad, against ? 1 : 0, against ? 1.6 : 6, d);
  G.stuck = approach(G.stuck || 0, g.stuck > 0 ? 1 : 0, 10, d);
  const cover = (covering && !inGlove) || setting ? 1 : 0;
  const poke = G.poke ? Math.sin(Math.min(1, G.poke.t / M.POKE_TIME) * Math.PI) : 0;
  const push = clamp(speed / 3.5, -1, 1);

  G.hipX = approach(G.hipX, lerp(M.HIPS[0], M.DOWN_HIPS[0], b) - 0.05 * G.sad + 0.2 * poke + (cover ? 0.04 : 0), 14, d);
  const hipY = lerp(M.HIPS[1] - 0.05 * G.low + (cheering ? 0.1 : 0) - 0.05 * poke, M.DOWN_HIPS[1] - 0.05 * G.sad - 0.03 * cover, b);
  G.hipY = approach(G.hipY, hipY, 18, d);
  G.hips.set(G.hipX, G.hipY, 0);
  let lowest = 9;
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? -1 : 1;
    const leg = G.legs[k];
    T.hip.set(G.hipX, G.hipY, side * MODEL.HIP_Z);
    // Standing: the skates on the ice, wide apart; the knees bent over them
    const swing = G.step + (k === 0 ? 0 : Math.PI);
    const trail = Math.max(0, -side * push);                 // the leg he pushes off with
    T.a.set(M.FEET[0] - 0.04 * trail, MODEL.ANKLE_Y, side * (M.FEET[1] + 0.05 * G.low + 0.11 * trail + 0.03 * Math.max(0, w) + (cheering ? -0.05 : 0)) + G.steps * 0.05 * Math.sin(swing));
    T.a.y += G.steps * 0.045 * Math.max(0, Math.cos(swing)) * (1 - trail) + (side !== G.wobbleSide ? 0.1 * w : 0);
    T.pole.set(1, 0.1, side * 0.16);
    bendJoint(T.hip, T.a, MODEL.THIGH, MODEL.SHIN, T.pole, T.b);     // -> the knee
    T.dir.subVectors(T.hip, T.b);
    frameOf(T.dir, T.c.set(1, 0, side * 0.1), T.stand);
    T.dir.subVectors(T.b, T.a);
    frameOf(T.dir, T.c.set(1, 0, side * 0.12), T.q);
    // Down: the knee on the ice, the pad flat, its face to the shooter
    const mine = hit && !high && hit.right * side > 0 ? clamp((g.limb || 0) / CONFIG.GOALIE_LIMB + (G.save ? Math.max(0, Math.abs(hit.right) - 0.45) / 0.25 : 0), 0, 1) : 0;
    leg.stretch = approach(leg.stretch, Math.max(mine, G.stuck * 0.4), 16, d);
    const flare = lerp(M.FLARE, M.FLARE_STRETCH, leg.stretch) + 0.12 * G.sad;
    T.b.set(M.DOWN_KNEE[0] + (G.hipX - M.DOWN_HIPS[0]) * 0.5, GEAR.PAD_HALF, side * (M.DOWN_KNEE[1] + 0.12 * leg.stretch));
    T.dir.subVectors(T.hip, T.b);
    frameOf(T.dir, T.c.set(1, 0, side * 0.1), T.fall);
    T.a.set(Math.sin(flare), 0, -side * Math.cos(flare));
    frameOf(T.a, T.c.set(Math.cos(flare), 0, side * Math.sin(flare)), T.q2);
    const e = smoothStep(leg.down);
    leg.thigh.slerpQuaternions(T.stand, T.fall, e);
    leg.shin.slerpQuaternions(T.q, T.q2, e);
    // The skate: flat on the ice, toes a little out; in the butterfly it points along the pad
    T.stand.setFromEuler(T.e.set(0, -side * 0.22, 0));
    T.fall.setFromEuler(T.e.set(0, 0, -0.75)).premultiply(leg.shin);
    leg.foot.slerpQuaternions(T.stand, T.fall, smoothStep(e * 1.4));
    // Where did everything end up?
    leg.hip.copy(T.hip);
    leg.knee.set(0, -MODEL.THIGH, 0).applyQuaternion(leg.thigh).add(T.hip);
    leg.ankle.set(0, -MODEL.SHIN, 0).applyQuaternion(leg.shin).add(leg.knee);
    lowest = Math.min(lowest, lowestCorner(leg));
  }
  // Exactly on the ice
  G.hips.y -= lowest;
  for (const leg of G.legs) { leg.hip.y -= lowest; leg.knee.y -= lowest; leg.ankle.y -= lowest; }

  // --- Body ---
  const reach = high ? hit.right * much : 0;
  let lean = lerp(M.LEAN + 0.06 * G.low, M.DOWN_LEAN, b);
  if (cover) lean = 1.3;                                             // right down over the puck
  if (cheering) lean = 0.02;
  if (high) lean -= 0.12 * much;
  G.lean = approach(G.lean, lean + 0.32 * G.sad + 0.36 * poke, 11, d);
  const trying = hit && !high ? clamp(hit.right, -0.6, 0.6) * 0.22 : 0;    // over the stretched pad
  G.roll = approach(G.roll, clamp(reach, -0.6, 0.6) * 0.3 + trying + push * 0.13 + G.wobbleSide * -0.2 * w + Math.sign(P.right) * 0.1 * G.stuck - 0.3 * cover, 14, d);
  G.twist = approach(G.twist, -clamp(reach, -0.6, 0.6) * 0.3 + G.wobbleSide * 0.12 * w - 0.35 * cover, 14, d);
  G.hipsQ.setFromEuler(T.e.set(G.roll * 0.3, 0, -G.lean * 0.3));
  G.torsoQ.setFromEuler(T.e.set(G.roll, G.twist, -G.lean, 'YXZ'));
  T.e.order = 'XYZ';

  // --- Eyes on the puck ---
  const lookAt = against ? 0 : Math.atan2(P.right, Math.max(P.ahead, straight.ahead < 0 ? -9 : 0.15));
  const lookDown = -Math.atan2(1.3 - (inGlove ? 0.9 : P.z), Math.max(0.5, Math.hypot(P.ahead, P.right)));
  G.headYaw = approach(G.headYaw, clamp(lookAt, -1.2, 1.2) * (cheering ? 0.3 : 1), 9, d);
  G.headPitch = approach(G.headPitch, cheering ? 0.12 : lerp(clamp(lookDown * 0.85, cover ? -1 : -0.75, 0.3), -0.95, G.sad), 9, d);
  G.headQ.setFromEuler(T.e.set(G.roll * 0.4, -G.headYaw, G.headPitch, 'YZX'));
  T.e.order = 'XYZ';

  // --- Hands ---
  poseGoalieHands(G, g, P, { b: b, hit: hit, high: high, much: much, w: w, cover: cover, inGlove: inGlove, cheering: cheering, poke: poke, dt: dt, d: d });
  // (the head group: for the photo studio and whoever wants to look at him)
  T.a.set(0, 0.12, 0).applyQuaternion(G.hipsQ).add(G.hips);
  shape.userData.rig.head.position.set(HEAD_AT[0], HEAD_AT[1], HEAD_AT[2]).applyQuaternion(G.torsoQ).add(T.a);
  shape.userData.rig.head.quaternion.copy(G.headQ);
}

// The middle joint (knee, elbow) between two ends; pole = the way it points
function bendJoint(from, to, a, b, pole, out) {
  const T = goalieTemp;
  T.dir.subVectors(to, from);
  const far = Math.max(1e-4, T.dir.length());
  T.dir.divideScalar(far);
  const reach = Math.min(a + b - 0.002, Math.max(Math.abs(a - b) + 0.02, far));
  const along = (a * a + reach * reach - b * b) / (2 * reach);
  T.c.copy(pole).addScaledVector(T.dir, -pole.dot(T.dir)).normalize();
  return out.copy(from).addScaledVector(T.dir, along).addScaledVector(T.c, Math.sqrt(Math.max(0, a * a - along * along)));
}

// How high above the ice is the lowest corner of this pad and skate?
const PAD_CORNERS = [];
for (const y of [GEAR.PAD_TOP - 0.01, 0, -0.34, GEAR.PAD_LOW + 0.02]) for (const z of [-1, 1]) for (const x of [0.035, GEAR.PAD_FRONT]) {
  if (y < -0.4 && x > 0.1) continue;          // (that corner is cut off)
  PAD_CORNERS.push([x, y, z * (GEAR.PAD_HALF + 0.006 - (y > 0.1 ? 0.024 : y < -0.4 ? 0.014 : 0))]);
}
const SKATE_CORNERS = [[-0.09, -0.135, 0], [0.15, -0.135, 0], [0.17, -0.08, 0.03], [0.17, -0.08, -0.03], [-0.09, -0.06, 0.03], [-0.09, -0.06, -0.03]];
function lowestCorner(leg) {
  const v = goalieTemp.corner;
  let low = 9;
  for (const c of PAD_CORNERS) low = Math.min(low, v.set(c[0], c[1], c[2]).applyQuaternion(leg.shin).y + leg.knee.y);
  for (const c of SKATE_CORNERS) low = Math.min(low, v.set(c[0], c[1], c[2]).applyQuaternion(leg.foot).y + leg.ankle.y);
  return low;
}

// Where do the glove, the blocker and the stick go?
function poseGoalieHands(G, g, P, o) {
  const T = goalieTemp;
  const M = GOALIE_MOVES;
  const mixed = function (a, b, out) { return out.set(lerp(a[0], b[0], o.b), lerp(a[1], b[1], o.b), lerp(a[2], b[2], o.b)); };
  mixed(M.GLOVE, M.GLOVE_DOWN, T.glove);
  mixed(M.BLOCKER, M.BLOCKER_DOWN, T.block);
  T.gloveN.set(0.97, 0.06, -0.16);              // the way the pocket faces
  T.gloveU.set(-0.12, 0.93, -0.36);             // the way the fingers point
  let rate = 9;
  let heelTurn = -1.15;                         // the paddle runs this way from the fist (radians; 0 = ahead, minus = to his left)
  let bladeTurn = 0;
  let free = 0;                                 // 1 = the stick is off the ice, pointing along T.free (its knob end)
  T.free.set(-0.1, 0.94, 0.33);
  const w = o.w;
  T.glove.x += 0.02 * G.low; T.glove.y -= 0.07 * G.low;
  T.block.y -= 0.03 * G.low;
  if (o.hit) {
    const at = o.hit.right;
    const h = o.hit.height;
    rate = 26;
    if (o.high) {
      // up high, or at his body: the hand on that side goes to the puck
      const chest = ramp(0.2, 0.06, Math.abs(at)) * ramp(1.05, 0.9, h);
      const useGlove = at < 0 || G.caught;
      if (useGlove || chest > 0) {
        T.a.set(0.42, Math.max(0.3, h - GEAR.POCKET[1]), Math.min(at, 0.3));
        T.glove.lerp(T.a, o.much);
        T.gloveN.set(1, 0.05, 0);
        T.gloveU.set(-0.05, 1, at < -0.3 ? -0.5 : -0.15);
      } else T.glove.y += 0.1 * o.much;
      if (!useGlove || chest > 0) {
        T.a.set(0.36, Math.max(0.32, h - 0.03 - 0.1 * chest), Math.max(at - 0.01, 0.12));
        T.block.lerp(T.a, o.much);
        free = 0.8 * o.much * (1 - chest) * ramp(0.62, 0.8, T.block.y);
        T.free.set(-0.16, 0.9, 0.45);
      } else T.block.y += 0.05 * o.much;
    } else {
      // low: the pads do the work; the hands stay close above them
      T.glove.y -= 0.09 * o.much; T.glove.x += 0.03;
      if (at < 0) T.glove.z = lerp(T.glove.z, Math.min(-0.36, at), 0.6 * o.much);
      if (Math.abs(at) < 0.2) { T.block.z -= 0.05 * o.much; T.block.x += 0.05; }
    }
  } else if (g.readHeight > 0.7 && g.shotComing) {
    T.glove.y += 0.14; T.block.y += 0.1; rate = 14;      // a high one is coming: hands up
  }
  if (o.cover && !o.inGlove) {
    // the glove on the puck, the blocker beside it
    const p = P.ahead > 0.2 ? P : { ahead: 0.48, right: 0 };
    T.glove.set(clamp(p.ahead, 0.4, 0.7) - 0.105, 0.075, clamp(p.right, -0.3, 0.3));
    T.gloveN.set(0.1, -1, 0);
    T.gloveU.set(1, 0.05, 0);
    T.block.set(0.46, 0.24, 0.42);
    heelTurn = -0.55;
    rate = 15;
  }
  if (o.inGlove) {
    // caught: hold it, show it, pull it in, and put it down for the pass
    const t = CONFIG.GOALIE_HOLD_TIME - g.holdTimer;
    if (t > 0.3) {
      const down = ramp(0.4, 0.12, g.holdTimer);
      T.glove.set(lerp(0.42, 0.375, down), lerp(0.72, 0.075, down), lerp(-0.2, 0, down));
      T.block.z += 0.06 * down;
      T.gloveN.set(lerp(0.55, 0.1, down), lerp(0.55, -1, down), lerp(0.5, 0, down));
      T.gloveU.set(lerp(0.2, 1, down), lerp(0.8, 0.05, down), -0.3 * (1 - down));
      rate = 12;
    }
  }
  if (G.poke) {
    G.poke.t += o.dt;
    T.a.set(0.6, 0.36, 0.3);
    T.block.lerp(T.a, o.poke);
    heelTurn = lerp(heelTurn, Math.atan2(G.poke.right - T.a.z, G.poke.ahead - T.a.x), o.poke);
    T.glove.y += 0.1 * o.poke; T.glove.z -= 0.08 * o.poke;
    rate = 24;
    if (G.poke.t > M.POKE_TIME) G.poke = null;
  }
  if (G.pass) {
    G.pass.t += o.dt;
    const u = smoothStep(G.pass.t / M.PASS_TIME * 1.6);
    heelTurn = lerp(-1.7, G.pass.turn * 0.4 - 0.35, u);
    bladeTurn = lerp(0.3, G.pass.turn, u);
    T.block.x += 0.1 * u; T.block.y -= 0.08; T.block.z += 0.04;
    rate = 18;
    if (G.pass.t > M.PASS_TIME) G.pass = null;
  }
  if (w > 0) {
    // off balance: the arms fly out
    const side = G.wobbleSide;
    T.glove.z -= (side < 0 ? 0.03 : 0.14) * w; T.glove.y += (side < 0 ? 0 : 0.16) * w;
    T.block.z += (side > 0 ? 0.03 : 0.12) * w; T.block.y += (side > 0 ? 0 : 0.12) * w;
  }
  if (G.sad > 0.01) {
    T.a.set(0.33, 0.37, -0.33); T.glove.lerp(T.a, G.sad); T.gloveN.lerp(T.a.set(0.2, -1, 0), G.sad * 0.8); T.gloveU.lerp(T.a.set(1, 0.2, 0), G.sad * 0.8);
    T.a.set(0.36, 0.4, 0.42); T.block.lerp(T.a, G.sad);
  }
  if (o.cheering) {
    const bob = 0.05 * Math.sin(game.time * 9);
    T.glove.set(0.14, 1.5 + bob, -0.47); T.gloveN.set(0.9, 0.1, 0.2); T.gloveU.set(0, 1, -0.25);
    T.block.set(0.16, 1.44 - bob, 0.45);
    T.free.set(-0.25, -0.85, 0.42); free = 1; rate = 7;
  }
  // Go there (quickly for a save, calmly otherwise)
  const k = 1 - Math.exp(-rate * o.d);
  G.glove.lerp(T.glove, k);
  G.gloveN.lerp(T.gloveN.normalize(), k);
  G.gloveU.lerp(T.gloveU.normalize(), k);
  G.block.lerp(T.block, k);
  G.free += (free - G.free) * k;
  G.freeDir.lerp(T.free.normalize(), k);
  G.heelTurn += (heelTurn - G.heelTurn) * k;
  G.bladeTurn += (bladeTurn - G.bladeTurn) * k;
  frameOf(G.gloveU, G.gloveN, G.gloveQ);

  // An arm is only so long: what is out of reach is pulled in
  T.b.set(0, 0.12, 0).applyQuaternion(G.hipsQ).add(G.hips);           // the waist
  T.hip.set(0, MODEL.SHOULDER_Y, -MODEL.SHOULDER_Z).applyQuaternion(G.torsoQ).add(T.b);
  pullIn(G.glove, G.gloveQ, GEAR.WRIST_L, T.hip);

  // The stick: its heel on the ice, as far from the fist as the paddle is long
  const L = GEAR.PADDLE;
  const y = Math.min(L - 0.03, G.block.y - 0.004);
  const flat = Math.sqrt(L * L - y * y);
  T.a.set(Math.cos(G.heelTurn) * flat, -y, Math.sin(G.heelTurn) * flat).multiplyScalar(-1 / L);   // from the heel up to the fist
  T.a.lerp(G.freeDir, G.free).normalize();
  frameOf(T.a, T.c.set(1, 0, 0.06), G.blockQ);
  T.hip.set(0, MODEL.SHOULDER_Y, MODEL.SHOULDER_Z).applyQuaternion(G.torsoQ).add(T.b);
  pullIn(G.block, G.blockQ, GEAR.WRIST_R, T.hip);
  G.blade.set(0, -L, 0).applyQuaternion(G.blockQ).add(G.block);
  if (G.blade.y < 0.003) { G.block.y += 0.003 - G.blade.y; G.blade.y = 0.003; }
  // The blade lies flat on the ice; in the air it follows the stick
  T.q.setFromEuler(T.e.set(0, -G.bladeTurn, 0));
  T.q2.setFromEuler(T.e.set(-0.36, 0, 0)).premultiply(G.blockQ);
  G.bladeQ.slerpQuaternions(T.q, T.q2, Math.max(G.free, ramp(0.01, 0.09, G.blade.y)));
}
function pullIn(hand, q, wristAt, shoulder) {
  const v = goalieTemp.corner.set(wristAt[0], wristAt[1], wristAt[2]).applyQuaternion(q).add(hand).sub(shoulder);
  const most = MODEL.UPPER_ARM + REST.WRIST + 0.015;
  const far = v.length();
  if (far > most) hand.addScaledVector(v, (most - far) / far);
}

// A caught puck is drawn in the glove, not on the ice (players.js).
// Returns true and fills "out" with where it is in the arena.
function gloveHoldsPuck(out) {
  const g = game.puck && game.puck.heldBy;
  if (!g) return false;
  const shape = shapeOfGoalie(g);
  const G = shape && shape.userData.newGoalie && shape.userData.anim && shape.userData.anim.gk;
  if (!G || !G.caught) return false;
  out.set(GEAR.POCKET[0] + 0.012, GEAR.POCKET[1], GEAR.POCKET[2]).applyQuaternion(G.gloveQ).add(G.glove);
  shape.updateMatrixWorld(true);
  out.applyMatrix4(shape.userData.turn.matrixWorld);
  return true;
}

// ---------------------------------------------------------------------
//  THE BONES (skaterskin.js: putBone, putArm)
// ---------------------------------------------------------------------
function writeGoalieBones(shape, row) {
  if (!skinTemp.ready) makeSkinTemp();
  if (!goalieTemp.ready) makeGoalieTemp();
  const T = skinTemp;
  const B = SKIN_BONE;
  const G = goalieState(shape);
  startBones(shape, row);
  putBone(B.hips, G.hips, G.hipsQ);
  T.waist.set(0, 0.12, 0).applyQuaternion(G.hipsQ).add(G.hips);
  T.torso.copy(G.torsoQ);
  putBone(B.spine, T.waist, T.half.slerpQuaternions(G.hipsQ, T.torso, 0.5));
  putBone(B.torso, T.waist, T.torso);
  T.headP.set(HEAD_AT[0], HEAD_AT[1], HEAD_AT[2]).applyQuaternion(T.torso).add(T.waist);
  putBone(B.neck, T.headP, T.half.slerpQuaternions(T.torso, G.headQ, 0.5));
  putBone(B.head, T.headP, G.headQ);
  for (let k = 0; k < 2; k++) {
    const leg = G.legs[k];
    const at = k === 0 ? B.hipL : B.hipR;
    putBone(at, leg.hip, T.half.slerpQuaternions(G.hipsQ, leg.thigh, 0.5));
    putBone(at + 1, leg.hip, leg.thigh);
    putBone(at + 2, leg.knee, T.half.slerpQuaternions(leg.thigh, leg.shin, 0.5));
    putBone(at + 3, leg.knee, leg.shin);
    putBone(at + 4, leg.ankle, leg.foot);
    // Arms: elbows out and a little down
    const side = k === 0 ? -1 : 1;
    const hand = k === 0 ? G.glove : G.block;
    const q = k === 0 ? G.gloveQ : G.blockQ;
    const W = k === 0 ? GEAR.WRIST_L : GEAR.WRIST_R;
    T.shoulder.set(0, MODEL.SHOULDER_Y, side * MODEL.SHOULDER_Z).applyQuaternion(T.torso).add(T.waist);
    T.wrist.set(W[0], W[1], W[2]).applyQuaternion(q).add(hand);
    T.elbow.set(-0.55, -0.5, side * 0.75).add(T.shoulder);
    putArm(k, 1);
    putBone((k === 0 ? B.swingL : B.swingR) + 4, hand, q);
  }
  putBone(B.blade, G.blade, G.bladeQ);
}
