// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/skaterbody.js
// =====================================================================
//  What this file does:
//    Models the NEW SKATER (config.js: NEW_SKATER) out of clay (clay.js):
//      - a loose SHIRT, one piece from the hem over the shoulders to the
//        wrists, with folds and an open hem that hangs over the pants;
//      - padded PANTS, SOCKS over shin guards, SKATES (boot, tongue,
//        laces, white holder, steel blade);
//      - GLOVES with the fingers closed around the stick;
//      - a HEAD with a generic face (brows, eyes, nose, mouth, jaw, ears)
//        and a HELMET with vents, ear loops and a chin strap.
//    The faces are made up. They are never a real person.
//
//    Everything is modelled once, in the REST POSE (below), and glued into
//    ONE shape. Every point of it knows which bones it follows and how
//    much (its "weights"), so the skin bends when the bones move
//    (skaterskin.js). It is made in three sizes of net: close, mid, far.
//
//    COLOURS: the shape doesn't know any team. Every point has a "zone"
//    (shirt, pants, sock, helmet, glove, skin, hair, or its own colour)
//    and a "band" (how far along the sleeve or the sock it is); the
//    material (skaterskin.js) paints the team's colours and stripes.
//    Dark corners (armpits, under the hem) are worked out here once.
//
//  Provides: SKIN_BONE, SKIN_ZONE, skinRest, buildSkaterBody, visorShape,
//            makeRestPose
//  Needs:    THREE, MODEL (models.js), clay.js
// =====================================================================

'use strict';

// The bones, in order. (The half bones between two others keep elbows,
// knees and the waist round when they bend.)
const SKIN_BONES = ['hips', 'spine', 'torso', 'neck', 'head',
  'swingL', 'upperL', 'elbowL', 'foreL', 'handL', 'swingR', 'upperR', 'elbowR', 'foreR', 'handR',
  'hipL', 'thighL', 'kneeL', 'shinL', 'footL', 'hipR', 'thighR', 'kneeR', 'shinR', 'footR',
  'blade'];   // (the blade of the goalie's stick, goaliebody.js)
const SKIN_BONE = {};
SKIN_BONES.forEach(function (name, i) { SKIN_BONE[name] = i; });

const SKIN_ZONE = { OWN: 0, SHIRT: 1, PANTS: 2, SOCK: 3, HELMET: 4, GLOVE: 5, SKIN: 6, HAIR: 7, EYE: 8,
  PAD: 9, BLOCKER: 10, TRAPPER: 11, MASK: 12, STICK: 13 };   // (9 and up: the goalie's gear)

// The pose everything is modelled in: halfway between all the things a
// hockey player does, with arms and legs clear of each other.
const REST = {
  LEAN: 0.3, THIGH: 0.55, KNEE: 1.0, OUT: 0.14,
  UPPER_DIR: [0.25, -0.72, 0.6],     // right shoulder -> elbow (the left arm is the mirror image)
  FORE_DIR: [0.76, -0.56, 0.12],     // right elbow -> wrist
  WRIST: 0.24,                       // elbow to wrist
  GRIP: [-0.055, -0.05, 0.004],      // the wrist, seen from the middle of the fist (hand space)
};

const HEAD_AT = [0.032, 0.63, 0];   // the top of the neck, on the torso (a little lower than the old model's)

function restVec(a) { return new THREE.Vector3(a[0], a[1], a[2]); }

// A direction frame for an arm bone: y along the bone, z = the elbow's hinge
const frameTemp = { x: null, y: null, z: null, m: null };
function armFrame(dir, hinge, out) {
  if (!frameTemp.x) { frameTemp.x = new THREE.Vector3(); frameTemp.y = new THREE.Vector3(); frameTemp.z = new THREE.Vector3(); frameTemp.m = new THREE.Matrix4(); }
  const F = frameTemp;
  F.y.copy(dir).normalize();
  F.z.copy(hinge).addScaledVector(F.y, -hinge.dot(F.y)).normalize();
  F.x.crossVectors(F.y, F.z);
  return out.setFromRotationMatrix(F.m.makeBasis(F.x, F.y, F.z));
}

// Hand space: x = from the wrist side to the knuckles, y = the stick
// (toward the blade, where the thumb points), z = x cross y. side: 1 = right, -1 = left
function handFrame(shaft, fore, side, out) {
  if (!frameTemp.x) armFrame(fore, shaft, out);
  const F = frameTemp;
  F.y.copy(shaft).normalize();
  // across the stick, the way the forearm comes in (plus a little habit, so it never spins round)
  F.x.copy(fore).addScaledVector(F.y, -fore.dot(F.y));
  F.x.x += -0.05; F.x.y += -0.12; F.x.z += -side * 0.28;
  F.x.addScaledVector(F.y, -F.x.dot(F.y)).normalize();
  F.z.crossVectors(F.x, F.y);
  return out.setFromRotationMatrix(F.m.makeBasis(F.x, F.y, F.z));
}

// Where every joint is in the rest pose (in the player's own space, feet on y = 0)
let skinRest = null;
function makeRestPose() {
  if (skinRest) return skinRest;
  const M = MODEL;
  const J = { bone: {} };       // bone[name] = its matrix in the rest pose
  const put = function (name, pos, quat) {
    J.bone[name] = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1));
  };
  const none = new THREE.Quaternion();
  const drop = (M.THIGH * Math.cos(REST.THIGH) + M.SHIN * Math.cos(REST.THIGH - REST.KNEE)) * Math.cos(REST.OUT);
  J.hips = new THREE.Vector3(0, drop + M.ANKLE_Y, 0);
  put('hips', J.hips, none);
  J.waist = new THREE.Vector3(0, J.hips.y + 0.12, 0);
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -REST.LEAN));
  put('spine', J.waist, new THREE.Quaternion().slerpQuaternions(none, lean, 0.5));
  put('torso', J.waist, lean);
  const inTorso = function (x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(J.bone.torso); };
  const headTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, REST.LEAN * 0.7)).premultiply(lean);
  J.head = inTorso(HEAD_AT[0], HEAD_AT[1], HEAD_AT[2]);
  put('head', J.head, headTurn);
  put('neck', J.head, new THREE.Quaternion().slerpQuaternions(lean, headTurn, 0.5));
  for (const side of [-1, 1]) {
    const L = side < 0 ? 'L' : 'R';
    // Leg
    const hip = new THREE.Vector3(0, J.hips.y, side * M.HIP_Z);
    const qThigh = new THREE.Quaternion().setFromEuler(new THREE.Euler(side * -REST.OUT, 0, REST.THIGH));
    const qShin = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -REST.KNEE)).premultiply(qThigh);
    const qFoot = new THREE.Quaternion().setFromEuler(new THREE.Euler(side * REST.OUT, 0, REST.KNEE - REST.THIGH)).premultiply(qShin);
    const knee = new THREE.Vector3(0, -M.THIGH, 0).applyQuaternion(qThigh).add(hip);
    const ankle = new THREE.Vector3(0, -M.SHIN, 0).applyQuaternion(qShin).add(knee);
    put('hip' + L, hip, new THREE.Quaternion().slerpQuaternions(none, qThigh, 0.5));
    put('thigh' + L, hip, qThigh);
    put('knee' + L, knee, new THREE.Quaternion().slerpQuaternions(qThigh, qShin, 0.5));
    put('shin' + L, knee, qShin);
    put('foot' + L, ankle, qFoot);
    J['hip' + L] = hip; J['knee' + L] = knee; J['ankle' + L] = ankle;
    // Arm
    const shoulder = inTorso(0, M.SHOULDER_Y, side * M.SHOULDER_Z);
    const d1 = restVec(REST.UPPER_DIR).normalize(); d1.z *= side;
    const d2 = restVec(REST.FORE_DIR).normalize(); d2.z *= -side;
    const elbow = shoulder.clone().addScaledVector(d1, M.UPPER_ARM);
    const wrist = elbow.clone().addScaledVector(d2, REST.WRIST);
    const hinge = new THREE.Vector3().crossVectors(d1, d2).normalize();
    const qUpper = armFrame(d1, hinge, new THREE.Quaternion());
    const qFore = armFrame(d2, hinge, new THREE.Quaternion());
    put('swing' + L, shoulder, lean);
    put('upper' + L, shoulder, qUpper);
    put('elbow' + L, elbow, new THREE.Quaternion().slerpQuaternions(qUpper, qFore, 0.5));
    put('fore' + L, elbow, qFore);
    // The hand holds a stick that crosses the forearm at about 45 degrees
    const shaft = new THREE.Vector3(0.52, -0.84, -0.1 * side);
    const qHand = handFrame(shaft, d2, side, new THREE.Quaternion());
    const grip = wrist.clone().sub(restVec(REST.GRIP).multiply(new THREE.Vector3(1, 1, side)).applyQuaternion(qHand));
    put('hand' + L, grip, qHand);
    J['shoulder' + L] = shoulder; J['elbow' + L] = elbow; J['wrist' + L] = wrist; J['grip' + L] = grip;
    J['foreDir' + L] = d2.clone().applyQuaternion(lean.clone().invert());    // elbow -> wrist, in torso space
    J['swingDir' + L] = d1.clone().applyQuaternion(lean.clone().invert());   // shoulder -> elbow, in torso space
  }
  J.bone.blade = new THREE.Matrix4();
  skinRest = J;
  return J;
}

// ---------------------------------------------------------------------
//  Little helpers
// ---------------------------------------------------------------------
function ramp(a, b, x) {   // 0 below a, 1 above b, soft in between
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function hill(centre, width, x) {   // 1 at the centre, 0 at "width" away
  const t = Math.min(1, Math.abs(x - centre) / width);
  return (1 - t * t) * (1 - t * t);
}
function colour3(hex) { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }
function xyz(v) { return [v.x, v.y, v.z]; }

// A row of outlines up the body, made smooth. rows: [height, a, b, c, ...]
function outlineTable(rows) {
  const lo = rows[0][0];
  const hi = rows[rows.length - 1][0];
  const N = 128;
  const width = rows[0].length - 1;
  const table = new Float32Array((N + 1) * width);
  for (let n = 0; n <= N; n++) {
    const y = lo + (hi - lo) * n / N;
    let i = 0;
    while (i < rows.length - 2 && y > rows[i + 1][0]) i++;
    const p0 = rows[Math.max(0, i - 1)];
    const p1 = rows[i];
    const p2 = rows[i + 1];
    const p3 = rows[Math.min(rows.length - 1, i + 2)];
    const t = (y - p1[0]) / (p2[0] - p1[0]);
    for (let c = 1; c <= width; c++) {   // a smooth curve through the rows
      const m1 = (p2[c] - p0[c]) / Math.max(1e-6, p2[0] - p0[0]) * (p2[0] - p1[0]);
      const m2 = (p3[c] - p1[c]) / Math.max(1e-6, p3[0] - p1[0]) * (p2[0] - p1[0]);
      const t2 = t * t;
      const t3 = t2 * t;
      table[n * width + c - 1] = p1[c] * (2 * t3 - 3 * t2 + 1) + m1 * (t3 - 2 * t2 + t) + p2[c] * (3 * t2 - 2 * t3) + m2 * (t3 - t2);
    }
  }
  return { lo: lo, hi: hi, n: N, width: width, table: table };
}
function outlineAt(T, y, c) {
  const f = Math.min(T.n - 0.001, Math.max(0, (y - T.lo) / (T.hi - T.lo) * T.n));
  const i = Math.floor(f);
  const a = T.table[i * T.width + c];
  return a + (T.table[(i + 1) * T.width + c] - a) * (f - i);
}

// ---------------------------------------------------------------------
//  THE SHIRT
// ---------------------------------------------------------------------
// Height above the waist joint, half the width, front, back (metres). The
// shoulders themselves come from the sleeves and the pads under them.
const SHIRT_ROWS = [
  [-0.26, 0.25, 0.182, 0.212], [-0.17, 0.25, 0.18, 0.208], [-0.07, 0.24, 0.168, 0.186], [0.04, 0.224, 0.15, 0.158], [0.14, 0.222, 0.15, 0.15],
  [0.26, 0.236, 0.16, 0.158], [0.36, 0.24, 0.158, 0.166], [0.44, 0.226, 0.142, 0.162], [0.5, 0.208, 0.118, 0.146], [0.545, 0.168, 0.1, 0.124],
  [0.58, 0.112, 0.09, 0.098], [0.64, 0.076, 0.078, 0.076],
];
const COLLAR_Y = 0.592;
const HEM_Y = -0.205;
let shirtTable = null;

// Undo the lean: from the player's space to "standing straight" [front, height above the waist, side]
const straight = [0, 0, 0];
function straighten(x, y, z) {
  const W = skinRest.waist;
  const qx = x - W.x;
  const qy = y - W.y;
  const a = REST.LEAN * ramp(-0.12, 0.2, qy);
  const c = Math.cos(a);
  const s = Math.sin(a);
  straight[0] = qx * c - qy * s;
  straight[1] = qx * s + qy * c;
  straight[2] = z;
  return straight;
}

// The ribbed collar: a ring that dips in front
function collarRing(f, h, side, thick) {
  const r = Math.hypot(f * 1.02 - 0.012, side);
  const up = h - (0.597 - 0.026 * ramp(-0.02, 0.09, f));
  return Math.hypot((r - 0.084) * 0.9, up * 0.62) - thick;
}

// Filled in by the shirt's formula: is this spot more sleeve than body (above 0)? How deep under the cloth is it?
const shirtPart = { sleeve: 0, skin: 0 };

function hemHeight(front, side) {
  return HEM_Y - 0.012 * ramp(0.02, -0.12, front) + 0.02 * ramp(0.12, 0.23, Math.abs(side));   // longer behind, a little slit at the sides
}

// An open end (hem, pant leg, cuff): cut straight off, then hollowed out like
// a cone, so the edge is thin and clean at any size of net. up = metres above the cut
function openEnd(d, up, soft, rim) {
  if (up > 0.16) return d;
  const cut = softCut(d, -up, soft * 0.5);
  return softCut(cut, -Math.max(d + soft * (rim || 0.55) + up * 1.1, up - 0.1), soft * 0.3);
}

// What you see when you look into an open end: dark lining
function insideOut(out) { out.color = [0.16, 0.16, 0.17]; out.shine = 0; }

// folds: 0..1, how strong the folds are (0 for the coarse nets); soft = the size of the net;
// bulk: how much wider than a skater's (the goalie wears a chest protector, goaliebody.js)
function shirtClay(folds, soft, bulk) {
  const J = skinRest;
  const G = bulk || { wide: 0, front: 0, back: 0, sleeve: 0, cap: 1 };
  if (!shirtTable) shirtTable = outlineTable(SHIRT_ROWS);
  const arms = [-1, 1].map(function (side) {
    const L = side < 0 ? 'L' : 'R';
    const S = J['shoulder' + L];
    const E = J['elbow' + L];
    const W = J['wrist' + L];
    const sag = new THREE.Vector3(0, -0.014, 0);
    const fore = new THREE.Vector3().subVectors(W, E).normalize();
    const upper = new THREE.Vector3().subVectors(E, S).normalize();
    const hinge = new THREE.Vector3().crossVectors(upper, fore).normalize();
    const pad = new THREE.Vector3().crossVectors(hinge, upper).add(new THREE.Vector3().crossVectors(hinge, fore)).normalize().multiplyScalar(-1);
    return {
      side: side, S: xyz(S), E: xyz(E), W: xyz(W.clone().addScaledVector(fore, -0.05)),
      M: xyz(S.clone().lerp(E, 0.55).add(sag)), N: xyz(E.clone().lerp(W, 0.45).addScaledVector(sag, 0.8)),
      P: xyz(E.clone().addScaledVector(pad, 0.012)),   // the elbow pad, on the outside of the bend
      cap: xyz(new THREE.Vector3(0.0, 0.456, side * 0.22).applyMatrix4(J.bone.torso)),
      upper: upper, fore: fore, hinge: hinge, across1: new THREE.Vector3().crossVectors(hinge, upper), across2: new THREE.Vector3().crossVectors(hinge, fore),
      reach: MODEL.UPPER_ARM,
    };
  });
  const neckA = xyz(new THREE.Vector3(0.012, 0.55, 0).applyMatrix4(J.bone.torso));
  const neckB = xyz(new THREE.Vector3(0.05, 0.74, 0).applyMatrix4(J.bone.torso));
  return function (x, y, z) {
    const q = straighten(x, y, z);
    const f = q[0];
    const h = q[1];
    const more = bulk ? ramp(0.58, 0.4, h) : 0;
    const wide = outlineAt(shirtTable, h, 0) + G.wide * more;
    const deep = f > 0 ? outlineAt(shirtTable, h, 1) + G.front * more : outlineAt(shirtTable, h, 2) + G.back * more;
    const a = Math.abs(z) / wide;
    const b = Math.abs(f) / deep;
    const r = Math.pow(Math.pow(a, 2.35) + Math.pow(b, 2.35), 1 / 2.35);
    let d = (r - 1) * (r > 0.4 ? Math.sqrt((z * z + f * f)) / r : Math.min(wide, deep));
    if (h > 0.5) d = softCut(d, h - COLLAR_Y - f * 0.12, 0.012);
    const arm = z < 0 ? arms[0] : arms[1];
    // shoulder pads
    d = softJoin(d, clayBall(x, y, z, arm.cap[0], arm.cap[1], arm.cap[2], 0.108 * G.cap, 0.069 * G.cap, 0.112 * G.cap), 0.1);
    // the sleeve: hangs a little, thick over the elbow pad
    let s = clayLimb(x, y, z, arm.S, arm.M, 0.094 + G.sleeve, 0.082 + G.sleeve);
    s = softJoin(s, clayLimb(x, y, z, arm.M, arm.E, 0.082 + G.sleeve, 0.077 + G.sleeve), 0.03);
    s = softJoin(s, clayBall(x, y, z, arm.P[0], arm.P[1], arm.P[2], 0.081 + G.sleeve, 0.081 + G.sleeve, 0.081 + G.sleeve), 0.04);
    s = softJoin(s, clayLimb(x, y, z, arm.E, arm.N, 0.077 + G.sleeve, 0.063 + G.sleeve * 0.7), 0.03);
    s = softJoin(s, clayLimb(x, y, z, arm.N, arm.W, 0.063 + G.sleeve * 0.7, 0.036), 0.03);
    shirtPart.sleeve = d - s;
    d = softJoin(d, s, 0.1);
    shirtPart.skin = d;
    if (folds && Math.abs(d) < 0.04) d -= shirtFolds(x, y, z, f, h, arm) * folds;
    // The hem: cut off, and hollow, so the shirt hangs over the pants
    const hem = hemHeight(f, z);
    d = openEnd(d, h - hem, soft);
    // The neck hole, and the collar round it
    d = softCut(d, -clayLimb(x, y, z, neckA, neckB, 0.07, 0.078), 0.012);
    return h > 0.5 ? softJoin(d, collarRing(f, h, z, soft > 0.04 ? 0.026 : 0.0125), 0.008) : d;
  };
}

function shirtFolds(x, y, z, f, h, arm) {
  // Where on the sleeve? along = metres from the shoulder; (u, v) = around it
  const sx = x - arm.S[0];
  const sy = y - arm.S[1];
  const sz = z - arm.S[2];
  const along1 = sx * arm.upper.x + sy * arm.upper.y + sz * arm.upper.z;
  const ex = x - arm.E[0];
  const ey = y - arm.E[1];
  const ez = z - arm.E[2];
  const along2 = ex * arm.fore.x + ey * arm.fore.y + ez * arm.fore.z;
  const onFore = ex * (arm.upper.x + arm.fore.x) + ey * (arm.upper.y + arm.fore.y) + ez * (arm.upper.z + arm.fore.z) > 0;
  const along = onFore ? arm.reach + along2 : along1;
  const ac = onFore ? arm.across2 : arm.across1;
  const px = onFore ? ex : sx;
  const py = onFore ? ey : sy;
  const pz = onFore ? ez : sz;
  const u = (px * ac.x + py * ac.y + pz * ac.z) / 0.08;      // + = the inside of the elbow
  const v = (px * arm.hinge.x + py * arm.hinge.y + pz * arm.hinge.z) / 0.08;
  const onArm = ramp(0.02, 0.1, along1) * ramp(-0.03, 0.05, shirtPart.sleeve);
  let up = 0;
  if (onArm > 0) {
    // rings of cloth pushed together inside the elbow, and long slanting folds along the sleeve
    const inner = ramp(-0.6, 0.7, u);
    up += onArm * hill(arm.reach, 0.12, along) * (0.35 + 0.65 * inner) * 0.0105 * clayFolds(along * 25 + v * 0.35, u * 0.7 + 3, v * 0.6 + arm.side, true);
    up += onArm * (1 - hill(arm.reach, 0.09, along)) * ramp(0.47, 0.38, along) * 0.0085 * clayFolds(along * 10 + v * 0.9 + u * 0.5, u * 1.3 + 7, v * 1.3 - along * 5 + arm.side * 2, true);
  }
  const onBody = 1 - onArm;
  if (onBody > 0) {
    // hanging folds (skinpaint.js: the same ones are painted); front and back meet softly at the sides
    const back = ramp(0.03, -0.03, f);
    const all = (back < 1 ? shirtDrape(false, h, z, true) * (1 - back) : 0) + (back > 0 ? shirtDrape(true, h, z, true) * back : 0);
    up += onBody * ramp(-0.23, -0.12, h) * ramp(0.52, 0.42, h) * 0.0075 * all;
    // the armpit: folds that spread like a fan
    const da = Math.hypot(h - 0.33, Math.abs(z) - 0.2);
    if (da < 0.2) up += hill(0.03, 0.17, da) * 0.004 * clayFolds(Math.atan2(h - 0.33, f) * 2.4, da * 5, 4 + arm.side, true);
  }
  return up;
}

// ---------------------------------------------------------------------
//  PANTS AND SOCKS
// ---------------------------------------------------------------------
const PANTS_END = 0.355;   // the pant leg ends this far down the thigh (metres; the knee is at 0.42)
function pantsClay(folds, soft, bulk) {
  const J = skinRest;
  const fat = bulk ? bulk.pants : 0;
  const end = bulk ? bulk.pantsEnd : PANTS_END;
  const H = J.hips.y;
  const legs = [-1, 1].map(function (side) {
    const L = side < 0 ? 'L' : 'R';
    const dir = new THREE.Vector3().subVectors(J['knee' + L], J['hip' + L]).normalize();
    const front = new THREE.Vector3(1, 0, 0).addScaledVector(dir, -dir.x).normalize();
    return { H: J['hip' + L], dir: dir, front: front, a: xyz(J['hip' + L].clone().addScaledVector(dir, 0.02).add(new THREE.Vector3(0, 0, side * 0.012))), b: xyz(J['hip' + L].clone().addScaledVector(dir, 0.4).add(new THREE.Vector3(0, 0, side * 0.008))), side: side };
  });
  const leg = function (x, y, z, one) {
    // boxy padded thighs: flat in front and at the side
    const px = x - one.a[0];
    const py = y - one.a[1];
    const pz = z - one.a[2];
    const s = px * one.dir.x + py * one.dir.y + pz * one.dir.z;
    const t = Math.min(1, Math.max(0, s / 0.38));
    const u = px * one.front.x + py * one.front.y + pz * one.front.z;
    const wx = px - one.dir.x * s - one.front.x * u;
    const wy = py - one.dir.y * s - one.front.y * u;
    const wz = pz - one.dir.z * s - one.front.z * u;
    const w = Math.sqrt(wx * wx + wy * wy + wz * wz);
    const ru = 0.128 - 0.014 * t;
    const rw = 0.121 - 0.007 * t + fat;
    const over = Math.max(0, -s);
    const k = Math.pow(Math.pow(Math.abs(u) / ru, 2.6) + Math.pow(w / rw, 2.6), 1 / 2.6);
    return Math.max((k - 1) * 0.12, 0) === 0 ? (k - 1) * 0.12 + over * 0.6 : Math.sqrt(Math.pow((k - 1) * 0.12, 2) + over * over);
  };
  return function (x, y, z) {
    const one = z < 0 ? legs[0] : legs[1];
    let d = clayBall(x, y, z, -0.01, H + 0.015, 0, 0.158 + fat, 0.18, 0.198 + fat);
    d = softJoin(d, clayBall(x, y, z, -0.05, H - 0.055, one.side * 0.06, 0.112, 0.115, 0.118), 0.09);
    const other = z < 0 ? legs[1] : legs[0];
    d = softJoin(d, softJoin(leg(x, y, z, one), leg(x, y, z, other), 0.02), 0.06);
    d += 0.03 * ramp(H - 0.085, H - 0.02, y);   // slimmer where the shirt covers them
    const s = (x - one.H.x) * one.dir.x + (y - one.H.y) * one.dir.y + (z - one.H.z) * one.dir.z;
    if (folds && Math.abs(d) < 0.03) {
      const u = (x - one.H.x) * one.front.x + (y - one.H.y) * one.front.y + (z - one.H.z) * one.front.z;
      // creases where the leg bends, and the seams between the pads
      d -= folds * (hill(0.05, 0.15, s) * 0.007 * clayFolds(s * 17 + 3, u * 6, z * 9 + 2) + 0.003 * clayFolds(s * 7, u * 9 + 5, z * 11));
      d += folds * 0.0045 * (hill(0.045, 0.012, Math.abs(u)) * ramp(0.1, 0.16, s) + hill(0.2, 0.01, s) * (u > 0 ? 1 : 0));
    }
    d = openEnd(d, end - s, soft, 1.1);
    return Math.max(d, y - (H + 0.135));
  };
}

function sockClay(side, folds) {
  const J = skinRest;
  const L = side < 0 ? 'L' : 'R';
  const hip = J['hip' + L];
  const knee = J['knee' + L];
  const ankle = J['ankle' + L];
  const thigh = new THREE.Vector3().subVectors(knee, hip).normalize();
  const shin = new THREE.Vector3().subVectors(ankle, knee).normalize();
  const front = new THREE.Vector3(1, 0, 0).addScaledVector(shin, -shin.x).normalize();
  const at = function (from, dir, s, f) { return xyz(from.clone().addScaledVector(dir, s).addScaledVector(front, f)); };
  const A = at(hip, thigh, 0.2, 0);
  const K = xyz(knee);
  const pad = at(knee, shin, -0.005, 0.016);
  const s1 = at(knee, shin, 0.06, 0.012);
  const s2 = at(knee, shin, 0.33, 0.002);
  const c1 = at(knee, shin, 0.1, -0.02);
  const c2 = at(knee, shin, 0.2, -0.012);
  const e = at(knee, shin, 0.4, 0);
  return function (x, y, z) {
    let d = clayLimb(x, y, z, A, K, 0.079, 0.071);
    d = softJoin(d, clayBall(x, y, z, pad[0], pad[1], pad[2], 0.075, 0.084, 0.076), 0.03);   // the knee cup of the shin guard
    d = softJoin(d, clayLimb(x, y, z, s1, s2, 0.065, 0.05), 0.03);                             // the hard shell in front
    d = softJoin(d, clayLimb(x, y, z, c1, c2, 0.062, 0.054), 0.04);                            // the calf
    d = softJoin(d, clayLimb(x, y, z, s2, e, 0.045, 0.033), 0.03);
    if (folds && Math.abs(d) < 0.03) {
      const s = (x - knee.x) * shin.x + (y - knee.y) * shin.y + (z - knee.z) * shin.z;
      const u = (x - knee.x) * front.x + (y - knee.y) * front.y + (z - knee.z) * front.z;
      d -= folds * (hill(0.01, 0.09, s) * ramp(0.02, -0.05, u) * 0.006 * clayFolds(s * 30, u * 12, z * 14) + hill(0.35, 0.08, s) * 0.0035 * clayFolds(s * 34, u * 14, z * 16 + 3));
    }
    return d;
  };
}

// ---------------------------------------------------------------------
//  THE SKATE (foot space: the ankle is 0, x = toward the toes)
// ---------------------------------------------------------------------
function bootClay(x, y, z) {
  let d = clayLimb(x, y, z, [-0.055, -0.032, 0], [0.085, -0.046, 0], 0.041, 0.039);
  d = softJoin(d, clayLimb(x, y, z * 0.92, [0.085, -0.046, 0], [0.148, -0.05, 0], 0.039, 0.032), 0.03);
  d = softJoin(d, clayLimb(x, y, z, [-0.012, -0.02, 0], [0.026, 0.075, 0], 0.046, 0.061), 0.05);
  d = softJoin(d, clayLimb(x, y, z * 0.7, [0.06, 0.04, 0], [0.098, 0.1, 0], 0.022, 0.016), 0.025);     // tongue
  d = softJoin(d, clayLimb(x, y, z * 0.75, [-0.042, 0.05, 0], [-0.04, 0.118, 0], 0.017, 0.0135), 0.03);  // tendon guard
  d += 0.0035 * hill(0.107, 0.005, x + y * 0.3) * ramp(-0.075, -0.06, y);   // the edge of the toe cap
  return softCut(d, -0.079 - y, 0.012);
}

// Boot, laces and toe cap are all "own" colours
const BOOT_BLACK = [0.012, 0.013, 0.015];
function paintBoot(x, y, z, ny, out) {
  out.zone = SKIN_ZONE.OWN;
  out.shine = 0.45;
  let c = BOOT_BLACK;
  if (x + y * 0.3 > 0.107) { c = [0.03, 0.032, 0.036]; out.shine = 0.62; }                        // toe cap
  else if (y < -0.066) c = [0.09, 0.095, 0.1];                                                    // sole
  out.color = c;
}

// ---------------------------------------------------------------------
//  THE GLOVE (hand space, right hand: x = to the knuckles, y = along the
//  stick to the blade, z = the back of the hand). The stick is the y axis.
// ---------------------------------------------------------------------
const FINGERS = [-0.041, -0.0145, 0.012, 0.037];
function gloveClay(folds) {
  const W = REST.GRIP;
  // back of the hand, from the wrist to the knuckles
  return function (x, y, z) {
    let d = clayBall(x, y, z, -0.012, -0.012, 0.036, 0.052, 0.06, 0.025);
    d = softJoin(d, clayLimb(x, y, z, [W[0], W[1], W[2] + 0.004], [-0.015, -0.015, 0.03], 0.04, 0.034), 0.03);
    for (let i = 0; i < 4; i++) {
      const v = FINGERS[i];
      const r = i === 0 ? 0.0145 : 0.0165;
      // round the front of the stick and back under it, in three bends
      let g = clayLimb(x, y, z, [0.012, v * 0.95, 0.042], [0.041, v, 0.02], r + 0.002, r + 0.001);
      g = softJoin(g, clayLimb(x, y, z, [0.041, v, 0.02], [0.034, v, -0.022], r + 0.001, r), 0.008);
      g = softJoin(g, clayLimb(x, y, z, [0.034, v, -0.022], [-0.004, v, -0.034], r, r - 0.002), 0.008);
      d = softJoin(d, g, 0.007);
    }
    // the thumb, along the stick on the other side
    d = softJoin(d, clayLimb(x, y, z, [-0.04, -0.008, 0.006], [-0.03, 0.036, -0.014], 0.02, 0.0185), 0.02);
    d = softJoin(d, clayLimb(x, y, z, [-0.03, 0.036, -0.014], [-0.002, 0.057, -0.03], 0.0185, 0.0155), 0.01);
    // rolls of padding on the back
    if (folds && z > 0.01) d += folds * 0.0042 * (hill(-0.026, 0.006, x + y * 0.15) + hill(0.004, 0.006, x + y * 0.15)) * ramp(0.02, 0.04, z);
    return d;
  };
}
// The cuff: along the forearm (rest space), open at the back
function cuffClay(side, soft) {
  const L = side < 0 ? 'L' : 'R';
  const J = skinRest;
  const dir = new THREE.Vector3().subVectors(J['wrist' + L], J['elbow' + L]).normalize();
  const w = J['wrist' + L];
  const a = xyz(w.clone().addScaledVector(dir, 0.02));
  const b = xyz(w.clone().addScaledVector(dir, -0.085));
  return function (x, y, z) {
    const s = (x - w.x) * dir.x + (y - w.y) * dir.y + (z - w.z) * dir.z;
    let d = clayLimb(x, y, z, a, b, 0.05, 0.082);
    d += 0.004 * hill(-0.028, 0.007, s);                                  // a seam between two rolls
    return openEnd(d, s + 0.088, soft, 1.3);
  };
}

// ---------------------------------------------------------------------
//  THE HEAD (head space: 0 = the top of the neck, x = the way he looks)
// ---------------------------------------------------------------------
function headClay(x, y, z) {
  const m = Math.abs(z);
  let d = clayBall(x, y, z, -0.006, 0.142, 0, 0.097, 0.106, 0.076);                                  // skull
  d = softJoin(d, clayBall(x, y, z, 0.036, 0.076, 0, 0.058, 0.078, 0.057), 0.045);                    // face
  d = softJoin(d, clayBall(x, y, m, 0.022, 0.043, 0.04, 0.03, 0.024, 0.017), 0.03);                   // corners of the jaw
  d = softJoin(d, clayBall(x, y, z, 0.079, 0.018, 0, 0.018, 0.016, 0.024), 0.028);                    // chin
  d = softJoin(d, clayBall(x, y, m, 0.066, 0.092, 0.042, 0.02, 0.016, 0.018), 0.022);                 // cheekbones
  d = softJoin(d, clayLimb(x, y, m, [0.0895, 0.1305, 0], [0.076, 0.1325, 0.045], 0.0125, 0.01), 0.016);  // brow ridge
  d = softCut(d, -clayBall(x, y, m, 0.1045, 0.1125, 0.0315, 0.0165, 0.0135, 0.0185), 0.014);          // eye sockets
  d = softJoin(d, clayLimb(x, y, z, [0.0925, 0.121, 0], [0.1165, 0.0835, 0], 0.0072, 0.0108), 0.014);  // nose
  d = softJoin(d, clayBall(x, y, m, 0.1055, 0.0785, 0.0112, 0.0115, 0.0078, 0.0078), 0.007);          // nostrils
  d = softJoin(d, clayBall(x, y, z, 0.085, 0.05, 0, 0.017, 0.022, 0.032), 0.018);                      // around the mouth
  d = softJoin(d, clayBall(x, y, z, 0.0965, 0.0555, 0, 0.0085, 0.0052, 0.0235), 0.006);                  // upper lip
  d = softJoin(d, clayBall(x, y, z, 0.095, 0.0445, 0, 0.0085, 0.0062, 0.0205), 0.006);               // lower lip
  d = softCut(d, -clayBall(x, y, z, 0.105, 0.05, 0, 0.007, 0.0012, 0.026), 0.003);                   // the mouth, closed
  d = softJoin(d, clayBall(x, y, m, -0.004, 0.098, 0.0765, 0.02, 0.031, 0.0085), 0.012);              // ears
  return softJoin(d, clayLimb(x, y, z, [-0.045, -0.13, 0], [-0.014, 0.05, 0], 0.07, 0.0585), 0.03);   // neck
}
function paintHead(x, y, z, out) {
  const m = Math.abs(z);
  out.zone = SKIN_ZONE.SKIN;
  out.shine = 0.22;
  let c = [1, 1, 1];
  const mix = function (to, k) { c = [c[0] + (to[0] - c[0]) * k, c[1] + (to[1] - c[1]) * k, c[2] + (to[2] - c[2]) * k]; };
  mix([1.06, 0.86, 0.82], 0.5 * hill(0, 1, Math.hypot(x - 0.075, y - 0.082, m - 0.042) / 0.035));      // cheeks
  mix([1.06, 0.84, 0.8], 0.4 * hill(0, 1, Math.hypot(x - 0.122, y - 0.08, z) / 0.02));                  // the tip of the nose
  mix([0.72, 0.62, 0.6], 0.55 * hill(0, 1, Math.hypot(x - 0.092, y - 0.112, m - 0.031) / 0.024));       // around the eyes
  out.color = c;
  // The beard (some players): jaw, chin and upper lip, not the lips
  out.band = Math.min(1, ramp(0.07, 0.05, y) * ramp(0.0, 0.02, y + 0.012) * ramp(-0.01, 0.02, x) + hill(0.066, 0.008, y) * ramp(0.09, 0.1, x) * ramp(0.03, 0.02, m)) *
    (x > 0.096 && Math.abs(y - 0.05) < 0.0125 && m < 0.024 ? 0 : 1);
  // Face shapes: a wider or narrower jaw, a longer or shorter nose (in the material)
  out.faceA = z * ramp(0.1, 0.03, y) * ramp(-0.05, 0.02, y);
  out.faceB = hill(0, 1, Math.hypot((x - 0.122) / 0.03, (y - 0.086) / 0.03, z / 0.018));
}

// The edge of the helmet: over the brows, down behind the eyes, low at the back
function helmetEdge(x, z) {
  const a = Math.abs(Math.atan2(z, x));
  const front = 0.148 - 0.004 * ramp(0, 0.6, a);
  const low = 0.082 - 0.034 * ramp(1.7, 2.4, a);
  return front + (low - front) * ramp(0.86, 1.24, a);
}
// hollow: only the close net is fine enough for a real shell; the others are solid with a dark underside
function helmetClay(hollow) {
  return function (x, y, z) { return helmetShell(x, y, z, hollow); };
}
function helmetShell(x, y, z, hollow) {
  const m = Math.abs(z);
  let d = clayBall(x, y, z, -0.012, 0.142, 0, 0.134, 0.122, 0.106);
  // a harder shape: a flat, raised middle (the air holes are painted, skinpaint.js)
  d -= 0.005 * ramp(0.062, 0.03, m) * ramp(0.1, 0.22, y);
  d -= 0.005 * ramp(-0.09, -0.12, x) * hill(0.1, 0.05, y);
  if (hollow) {
    d = softCut(d, -clayBall(x, y, z, -0.012, 0.14, 0, 0.1175, 0.1065, 0.0905), 0.004);
  }
  d = softCut(d, helmetEdge(x, z) - y, 0.007);
  // the ear hole
  return softCut(d, -clayBall(x, y, m, -0.004, 0.092, 0.1, 0.024, 0.026, 0.03), 0.006);
}

// ---------------------------------------------------------------------
//  WEIGHTS: which bones a point follows
// ---------------------------------------------------------------------
const B = SKIN_BONE;
function addWeight(w, bone, k) { if (k > 0.002) w.push([bone, k]); }

let shirtWhere = null;   // the plain shirt's formula (set in bodyShirt)
function shirtWeights(x, y, z, out) {
  const J = skinRest;
  const side = z < 0 ? -1 : 1;
  const L = side < 0 ? 'L' : 'R';
  const S = J['shoulder' + L];
  const E = J['elbow' + L];
  const W = J['wrist' + L];
  const upper = [(E.x - S.x) / MODEL.UPPER_ARM, (E.y - S.y) / MODEL.UPPER_ARM, (E.z - S.z) / MODEL.UPPER_ARM];
  const fore = [(W.x - E.x) / REST.WRIST, (W.y - E.y) / REST.WRIST, (W.z - E.z) / REST.WRIST];
  const along = (x - S.x) * upper[0] + (y - S.y) * upper[1] + (z - S.z) * upper[2];
  const bend = (x - E.x) * (upper[0] + fore[0]) + (y - E.y) * (upper[1] + fore[1]) + (z - E.z) * (upper[2] + fore[2]);
  // How much it is sleeve: outside a plane through the shoulder
  const out1 = (x - S.x) * upper[0] * 0.75 + (y - S.y) * (upper[1] * 0.75 + 0.18) + (z - S.z) * (upper[2] * 0.75 + side * 0.42);
  shirtWhere(x, y, z);
  const arm = ramp(-0.055, 0.075, out1) * ramp(-0.05, 0.03, shirtPart.sleeve);
  const q = straighten(x, y, z);
  const h = q[1];
  // The body: hips -> spine -> chest -> a little neck at the collar
  const body = 1 - arm;
  if (body > 0) {
    const lift = ramp(0.0, 0.1, q[0]) * ramp(-0.08, -0.2, h) * 0.3;    // the front of the hem moves with the thighs
    const up = ramp(-0.14, 0.02, h);
    const top = ramp(-0.02, 0.2, h);
    addWeight(out, B.hips, body * (1 - up) * (1 - lift));
    addWeight(out, B['hip' + L], body * (1 - up) * lift);
    addWeight(out, B.spine, body * up * (1 - top));
    const collar = ramp(0.54, 0.66, h) * 0.4;
    addWeight(out, B.torso, body * up * top * (1 - collar));
    addWeight(out, B.neck, body * up * top * collar);
  }
  if (arm > 0) {
    const turn = ramp(0.02, 0.2, along);
    const past = ramp(-0.075, 0.075, bend);
    const mid = 4 * past * (1 - past) * 0.75;
    addWeight(out, B['swing' + L], arm * (1 - turn));
    addWeight(out, B['upper' + L], arm * turn * (1 - past) * (1 - mid));
    addWeight(out, B['elbow' + L], arm * turn * mid);
    addWeight(out, B['fore' + L], arm * turn * past * (1 - mid));
  }
}

function legWeights(x, y, z, out, side) {
  const J = skinRest;
  const L = side < 0 ? 'L' : 'R';
  const H = J['hip' + L];
  const K = J['knee' + L];
  const A = J['ankle' + L];
  const thigh = [(K.x - H.x) / MODEL.THIGH, (K.y - H.y) / MODEL.THIGH, (K.z - H.z) / MODEL.THIGH];
  const shin = [(A.x - K.x) / MODEL.SHIN, (A.y - K.y) / MODEL.SHIN, (A.z - K.z) / MODEL.SHIN];
  const s = (x - H.x) * thigh[0] + (y - H.y) * thigh[1] + (z - H.z) * thigh[2];
  const bend = (x - K.x) * (thigh[0] + shin[0]) + (y - K.y) * (thigh[1] + shin[1]) + (z - K.z) * (thigh[2] + shin[2]);
  const leg = ramp(-0.06, 0.16, s) * ramp(-0.035, 0.035, z * side);
  const mid0 = 4 * leg * (1 - leg) * 0.7;
  addWeight(out, B.hips, (1 - leg) * (1 - mid0));
  addWeight(out, B['hip' + L], mid0);
  const past = ramp(-0.07, 0.07, bend);
  const mid = 4 * past * (1 - past) * 0.75;
  addWeight(out, B['thigh' + L], leg * (1 - mid0) * (1 - past) * (1 - mid));
  addWeight(out, B['knee' + L], leg * (1 - mid0) * mid);
  addWeight(out, B['shin' + L], leg * (1 - mid0) * past * (1 - mid));
}

// ---------------------------------------------------------------------
//  GLUE IT ALL TOGETHER
// ---------------------------------------------------------------------
// The net cuts a sharp edge in little steps. Move the points next to an edge
// exactly onto it: above(x, y, z) = metres above the cut, up = the direction of "above"
function straightEdge(net, cell, above, up) {
  const p = net.points;
  for (let i = 0; i < p.length; i += 3) {
    const d = above(p[i], p[i + 1], p[i + 2]);
    if (Math.abs(d) > cell * 0.62) continue;
    for (let a = 0; a < 3; a++) p[i + a] -= up[a] * d;
  }
}

// The size of the net for each part: [close, mid, far] (metres)
const BODY_CELLS = {
  shirt: [0.0165, 0.031, 0.054], pants: [0.018, 0.034, 0.058], sock: [0.0145, 0.028, 0.048], boot: [0.0115, 0.0215, 0.038],
  glove: [0.0085, 0.017, 0.034], cuff: [0.013, 0.023, 0.044], head: [0.0072, 0.0165, 0.03], helmet: [0.0088, 0.02, 0.032],
};

// Clay in a bone's own space -> the same clay in the player's space
function bodyLocal(clay, matrix, flip) {
  const e = new THREE.Matrix4().copy(matrix).invert().elements;
  return function (x, y, z) {
    const c = e[2] * x + e[6] * y + e[10] * z + e[14];
    return clay(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], flip ? -c : c);
  };
}

// A WORK BENCH: finished parts are glued together on it into one shape.
// field = the big lumps [clay, middle height, half the height] that make dark corners.
//
// "function*" = work in small pieces: every "yield" is a good moment to stop for
// this picture and go on in the next one (growSkins3d in skaterskin.js), so the
// title screen doesn't freeze while the players are modelled.
function bodyBench(level, field, plainShirt) {
  const all = { position: [], normal: [], color: [], kit: [], rest: [], face: [], index: [], weight: [], tri: [] };
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nearest = function (lumps, x, y, z) {
    let d = 1;
    for (const f of lumps) {
      if (Math.abs(y - f[1]) > f[2] + 0.2) continue;
      const one = f[0](x, y, z);
      if (one < d) d = one;
    }
    return d;
  };
  const STEPS = level === 2 ? [0.05, 0.13] : [0.014, 0.035, 0.075, 0.15];
  const shade = function (lumps, x, y, z, nx, ny, nz) {
    let dark = 0;
    const here = Math.min(0, nearest(lumps, x, y, z));     // (in the valley of a fold: that is no dark corner yet)
    for (const s of STEPS) dark += Math.max(0, Math.min(1, (s - nearest(lumps, x + nx * s, y + ny * s, z + nz * s) + here) / s)) / STEPS.length;
    // (facing down = away from the lamps is a little darker too)
    return Math.max(0.22, 1 - dark * 0.92) * (1 - 0.1 * Math.max(0, -ny));
  };

  // Add a finished net. place: matrix to the player's space; paint(x, y, z, normal, out) in part space
  const add = function* (net, o) {
    const start = all.position.length / 3;
    const count = net.points.length / 3;
    const keep = [];
    const nm = new THREE.Matrix3().setFromMatrix4(o.place || new THREE.Matrix4());
    for (let i = 0; i < count; i++) {
      if (i % 150 === 149) yield;
      const x = net.points[i * 3];
      const y = net.points[i * 3 + 1];
      const z = net.points[i * 3 + 2];
      n.set(net.normals[i * 3], net.normals[i * 3 + 1], net.normals[i * 3 + 2]);
      const paint = { zone: o.zone || 0, band: 0, shine: o.shine || 0, color: o.color || [1, 1, 1], faceA: 0, faceB: 0, rest: null };
      if (o.paint) o.paint(x, y, z, n, paint);
      v.set(x, y, o.flip ? -z : z);
      if (o.flip) n.z = -n.z;
      if (o.place) { v.applyMatrix4(o.place); n.applyMatrix3(nm).normalize(); }
      keep.push(!(o.hide && o.hide(v.x, v.y, v.z)));
      const w = [];
      o.weights(v.x, v.y, v.z, w);
      w.sort(function (a, b) { return b[1] - a[1]; });
      const top = w.slice(0, 4);
      const sum = top.reduce(function (s, one) { return s + one[1]; }, 0) || 1;
      for (let k = 0; k < 4; k++) { all.index.push(top[k] ? top[k][0] : 0); all.weight.push(top[k] ? top[k][1] / sum : 0); }
      const s = o.light === undefined ? shade(o.field || field, v.x, v.y, v.z, n.x, n.y, n.z) : o.light;
      all.position.push(v.x, v.y, v.z);
      all.normal.push(n.x, n.y, n.z);
      all.color.push(paint.color[0] * s, paint.color[1] * s, paint.color[2] * s);
      all.kit.push(paint.zone, paint.band, paint.shine);
      all.face.push(paint.faceA, paint.faceB);
      if (paint.rest) all.rest.push(paint.rest[0], paint.rest[1], paint.rest[2]); else all.rest.push(x, y, z);
    }
    for (let t = 0; t < net.triangles.length; t += 3) {
      const a = net.triangles[t];
      const b = net.triangles[t + 1];
      const c = net.triangles[t + 2];
      if (!keep[a] && !keep[b] && !keep[c]) continue;   // nobody ever sees it (inside the helmet)
      if (o.flip) all.tri.push(start + a, start + c, start + b);
      else all.tri.push(start + a, start + b, start + c);
    }
    yield;
  };
  // Add a ready-made THREE shape (straight edges: blades, straps, eyes)
  const addShape = function (geo, matrix, o) {
    if (matrix) geo.applyMatrix4(matrix);
    const net = { points: Array.from(geo.attributes.position.array), normals: Array.from(geo.attributes.normal.array), triangles: [] };
    if (geo.index) net.triangles = Array.from(geo.index.array); else for (let i = 0; i < geo.attributes.position.count; i++) net.triangles.push(i);
    geo.dispose();
    runSteps(add(net, o));
  };
  const finish = function () {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(all.position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(all.normal, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(all.color, 3));
    geo.setAttribute('aKit', new THREE.Float32BufferAttribute(all.kit, 3));
    geo.setAttribute('aRest', new THREE.Float32BufferAttribute(all.rest, 3));
    geo.setAttribute('aFace', new THREE.Float32BufferAttribute(all.face, 2));
    geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(all.index, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(all.weight, 4));
    geo.setIndex(all.tri);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.8);
    geo.userData.shared = true;
    return geo;
  };
  return { level: level, field: field, plainShirt: plainShirt, add: add, addShape: addShape, finish: finish };
}

// ---------------------------------------------------------------------
//  THE PARTS (the goalie uses them too, a bit wider: bulk, goaliebody.js)
// ---------------------------------------------------------------------
function* bodyShirt(bench, cell, folds, bulk) {
  const J = skinRest;
  const more = bulk ? 0.05 : 0;
  const shirt = yield* sculptSteps(shirtClay(folds, cell, bulk), [-0.32 - more, J.waist.y - 0.26, -0.72 - more], [0.62 + more, J.waist.y + 0.68, 0.72 + more], cell);
  straightEdge(shirt, cell, function (x, y, z) { const q = straighten(x, y, z); return q[1] - hemHeight(q[0], z); }, [0, 1, 0]);
  yield* bench.add(shirt, {
    zone: SKIN_ZONE.SHIRT, weights: function (x, y, z, out) { shirtWhere = bench.plainShirt; shirtWeights(x, y, z, out); },
    paint: function (x, y, z, normal, out) {
      const L = z < 0 ? 'L' : 'R';
      const S = J['shoulder' + L];
      const E = J['elbow' + L];
      const W = J['wrist' + L];
      const q = straighten(x, y, z);
      // band: height above the waist on the body; 1 + metres from the shoulder on the sleeve
      const a1 = ((x - S.x) * (E.x - S.x) + (y - S.y) * (E.y - S.y) + (z - S.z) * (E.z - S.z)) / MODEL.UPPER_ARM;
      const a2 = ((x - E.x) * (W.x - E.x) + (y - E.y) * (W.y - E.y) + (z - E.z) * (W.z - E.z)) / REST.WRIST;
      const sleeve = Math.max(0, Math.min(MODEL.UPPER_ARM, a1)) + Math.max(0, a2);
      bench.plainShirt(x, y, z);
      out.band = shirtPart.sleeve > 0.02 && a1 > 0.06 ? 1 + sleeve : Math.min(0.9, q[1] - (hemHeight(q[0], z) - HEM_Y) * ramp(0.05, -0.1, q[1]));
      out.rest = [q[0], q[1], z];
      if (shirtPart.skin < -0.008 - folds * 0.012 && (q[1] < 0.05 || q[1] > 0.5)) insideOut(out);
    },
  });
}

function* bodyPants(bench, cell, folds, bulk) {
  const J = skinRest;
  yield* bench.add(yield* sculptSteps(pantsClay(folds, cell, bulk), [-0.26, J.kneeL.y - 0.12, -0.38], [0.44, J.hips.y + 0.17, 0.38], cell), {
    zone: SKIN_ZONE.PANTS, shine: 0.3, hide: function (x, y) { return y > J.hips.y + 0.02; }, weights: function (x, y, z, out) { legWeights(x, y, z, out, z < 0 ? -1 : 1); },
    paint: function (x, y, z, normal, out) {
      const H = z < 0 ? J.hipL : J.hipR;
      const K = z < 0 ? J.kneeL : J.kneeR;
      // along the thigh, in front of its middle, out to the side
      const s = ((x - H.x) * (K.x - H.x) + (y - H.y) * (K.y - H.y) + (z - H.z) * (K.z - H.z)) / MODEL.THIGH;
      const front = new THREE.Vector3(1, 0, 0).addScaledVector(new THREE.Vector3().subVectors(K, H).normalize(), -(K.x - H.x) / MODEL.THIGH).normalize();
      if (normal.x * (K.x - H.x) + normal.y * (K.y - H.y) > 0.62 * MODEL.THIGH) insideOut(out);
      out.rest = [(x - H.x) * front.x + (y - H.y) * front.y + (z - H.z) * front.z, s, (z - H.z) * (z < 0 ? -1 : 1)];
    },
  });
}

function* bodySock(bench, side, cell, folds) {
  const J = skinRest;
  const L = side < 0 ? 'L' : 'R';
  const K = J['knee' + L];
  const A = J['ankle' + L];
  const H = J['hip' + L];
  const inBoot = bodyLocal(bootClay, J.bone['foot' + L]);
  yield* bench.add(yield* sculptSteps(sockClay(side, folds), [Math.min(H.x, K.x, A.x) - 0.12, A.y - 0.06, Math.min(H.z, A.z) - 0.11], [K.x + 0.13, H.y - 0.06, Math.max(H.z, A.z) + 0.11], cell), {
    zone: SKIN_ZONE.SOCK, hide: function (x, y, z) { return y < A.y - 0.005 || (x - H.x) * (K.x - H.x) + (y - H.y) * (K.y - H.y) < 0.27 * MODEL.THIGH; }, weights: function (x, y, z, out) {
      const w = [];
      legWeights(x, y, z, w, side);
      for (const one of w) if (one[0] !== B.hips && one[0] !== B['hip' + L]) out.push(one);   // (a sock never follows the hips)
      if (!out.length) out.push([B['thigh' + L], 1]);
      const foot = ramp(A.y + 0.15, A.y + 0.03, y) * 0.85;
      for (const one of out) one[1] *= 1 - foot;
      out.push([B['foot' + L], foot]);
    },
    paint: function (x, y, z, normal, out) {
      out.band = ((x - K.x) * (A.x - K.x) + (y - K.y) * (A.y - K.y) + (z - K.z) * (A.z - K.z)) / (MODEL.SHIN * MODEL.SHIN);
      if (inBoot(x, y, z) < 0.012) out.color = [0.06, 0.06, 0.06];   // between the laces you see the dark tongue
    },
  });
}

// detail: 2 = no laces (they are too small to see far away, or under a goalie's pad)
function* bodySkate(bench, side, cell, detail) {
  const J = skinRest;
  const L = side < 0 ? 'L' : 'R';
  const A = J['ankle' + L];
  const foot = J.bone['foot' + L];
  const bootWeights = function (x, y, z, out) {   // the top of the boot leans along with the shin
    const k = 0.5 * ramp(A.y + 0.005, A.y + 0.1, y);
    out.push([B['foot' + L], 1 - k], [B['shin' + L], k]);
  };
  yield* bench.add(yield* sculptSteps(bootClay, [-0.115, -0.1, -0.07], [0.2, 0.16, 0.07], cell), {
    place: foot, weights: bootWeights, paint: function (x, y, z, normal, out) { paintBoot(x, y, z, normal.y, out); },
  });
  addSkateBlade(bench.addShape, foot, function (x, y, z, out) { out.push([B['foot' + L], 1]); }, bootWeights, detail);
}

function* bodyCuff(bench, side, cell, shine) {
  const J = skinRest;
  const L = side < 0 ? 'L' : 'R';
  const W = J['wrist' + L];
  const E = J['elbow' + L];
  yield* bench.add(yield* sculptSteps(cuffClay(side, cell), [W.x - 0.17, W.y - 0.1, W.z - 0.11], [W.x + 0.09, W.y + 0.14, W.z + 0.11], cell), {
    zone: SKIN_ZONE.GLOVE, shine: shine, weights: function (x, y, z, out) {
      const s = ((x - W.x) * (W.x - E.x) + (y - W.y) * (W.y - E.y) + (z - W.z) * (W.z - E.z)) / REST.WRIST;
      const h = 0.25 + 0.65 * ramp(-0.08, 0.015, s);
      out.push([B['hand' + L], h], [B['fore' + L], 1 - h]);
    },
  });
}

// hidden(x, y, z): true = nobody ever sees this spot of the head;
// guard: below this height the neck is covered by a black neck guard (goalies)
function* bodyHead(bench, cell, hidden, guard) {
  const J = skinRest;
  const headAt = J.bone.head;
  yield* bench.add(yield* sculptSteps(headClay, [-0.12, -0.1, -0.1], [0.15, 0.26, 0.1], cell), {
    place: headAt, hide: hidden, weights: function (x, y, z, out) {
      const h = (x - J.head.x) * headAt.elements[4] + (y - J.head.y) * headAt.elements[5];   // up the neck
      const k = ramp(-0.075, 0.03, h);
      addWeight(out, B.head, k * k);
      addWeight(out, B.neck, 2 * k * (1 - k));
      addWeight(out, B.torso, (1 - k) * (1 - k));
    },
    paint: function (x, y, z, normal, out) {
      paintHead(x, y, z, out);
      if (guard !== undefined && y < guard) { out.zone = SKIN_ZONE.OWN; out.color = [0.022, 0.023, 0.025]; out.shine = 0; }
    },
  });
}

// ---------------------------------------------------------------------
//  THE WHOLE SKATER
// ---------------------------------------------------------------------
// level: 0 = close, 1 = mid, 2 = far. Gives one BufferGeometry for every skater of every team.
function buildSkaterBody(level) { return runSteps(skaterBodySteps(level)); }
function* skaterBodySteps(level) {
  const J = makeRestPose();
  const folds = [1, 0.75, 0][level];
  const C = function (name) { return BODY_CELLS[name][level]; };
  const only = function (bone) { return function (x, y, z, out) { out.push([bone, 1]); }; };
  const headAt = J.bone.head;
  // For the dark corners: how far any spot is from the whole player
  const plainShirt = shirtClay(0, 0.012);
  const socks = [sockClay(-1, 0), sockClay(1, 0)];
  const field = [[plainShirt, J.waist.y + 0.2, 0.75], [pantsClay(0, 0.012), J.hips.y - 0.1, 0.4],
    [bodyLocal(helmetClay(true), headAt), J.head.y + 0.12, 0.35], [bodyLocal(headClay, headAt), J.head.y + 0.05, 0.35],
    [function (x, y, z) { return z < 0 ? socks[0](x, y, z) : socks[1](x, y, z); }, 0.4, 0.5]];
  const bench = bodyBench(level, field, plainShirt);

  yield* bodyShirt(bench, C('shirt'), folds);
  yield* bodyPants(bench, C('pants'), folds);
  for (const side of [-1, 1]) {
    const L = side < 0 ? 'L' : 'R';
    yield* bodySock(bench, side, C('sock'), folds);
    yield* bodySkate(bench, side, C('boot'), level);
    // --- Gloves ---
    yield* bench.add(yield* sculptSteps(gloveClay(folds), [-0.115, -0.12, -0.075], [0.085, 0.095, 0.085], C('glove')), {
      place: J.bone['hand' + L], flip: side < 0, zone: SKIN_ZONE.GLOVE, shine: 0.35, weights: only(B['hand' + L]),
      paint: function (x, y, z, normal, out) {
        // the palm and the insides of the fingers are a paler leather; folds between the fingers are dark
        if (z < 0.0 && x < 0.03 && normal.x < 0.4 && normal.z > -0.2) out.color = [0.8, 0.8, 0.8];
        let gap = 0;
        for (let i = 0; i < 3; i++) gap = Math.max(gap, hill((FINGERS[i] + FINGERS[i + 1]) / 2, 0.006, y));
        const k = 1 - 0.45 * gap * ramp(0.015, 0.03, Math.max(x, -z));
        out.color = [out.color[0] * k, out.color[1] * k, out.color[2] * k];
      },
    });
    yield* bodyCuff(bench, side, C('cuff'), 0.35);
  }
  // --- Head and helmet ---
  const hidden = bodyLocal(function (x, y, z) { return Math.max(clayBall(x, y, z, -0.012, 0.14, 0, 0.1145, 0.104, 0.0875), helmetEdge(x, z) + 0.016 - y, 0.012 - Math.abs(Math.hypot(x + 0.004, y - 0.092) - 0) + 0.03); }, headAt);
  const insideHelmet = bodyLocal(function (x, y, z) { return Math.max(clayBall(x, y, z, -0.012, 0.14, 0, 0.1205, 0.1095, 0.0935), helmetEdge(x, z) + (level === 0 ? 0.05 : 0.035) - y); }, headAt);
  yield* bodyHead(bench, C('head'), function (x, y, z) { return hidden(x, y, z) < 0; });
  addFace(bench.addShape, headAt, only(B.head), level);
  yield* bench.add(yield* sculptSteps(helmetClay(level === 0), [-0.165, 0.03, -0.13], [0.14, 0.285, 0.13], C('helmet')), {
    place: headAt, zone: SKIN_ZONE.HELMET, shine: 0.78, weights: only(B.head), hide: function (x, y, z) { return insideHelmet(x, y, z) < 0; },
    paint: function (x, y, z, normal, out) {
      // the inside is dark foam
      if (clayBall(x, y, z, -0.012, 0.14, 0, 0.1205, 0.1095, 0.0935) < 0) insideOut(out);
    },
  });
  return bench.finish();
}

// The white holder and the steel blade under the boot
function addSkateBlade(addShape, foot, weights, bootWeights, level) {
  const flat = function (points, holes, thick) {
    const s = new THREE.Shape(points.map(function (p) { return new THREE.Vector2(p[0], p[1]); }));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(function (p) { return new THREE.Vector2(p[0], p[1]); })));
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
    return g.translate(0, 0, -thick / 2);
  };
  const holder = flat([[-0.076, -0.077], [-0.096, -0.106], [-0.098, -0.114], [0.16, -0.114], [0.17, -0.102], [0.132, -0.078], [0.052, -0.076], [0.036, -0.1], [-0.012, -0.1], [-0.024, -0.076]], [], 0.02);
  addShape(holder, null, { place: foot, color: [0.82, 0.84, 0.86], shine: 0.5, weights: weights, light: 0.85 });
  const steel = flat([[-0.108, -0.113], [-0.104, -0.128], [-0.09, -0.135], [0.145, -0.135], [0.166, -0.128], [0.178, -0.11], [0.17, -0.108], [0.158, -0.113]], [], 0.005);
  addShape(steel, null, { place: foot, color: [0.24, 0.26, 0.28], shine: 1, weights: weights, light: 1 });
  if (level === 2) return;
  // laces: short white rungs up the tongue
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const lace = new THREE.CylinderGeometry(0.0026, 0.0026, 0.043 - 0.006 * t, 5, 1, true);
    lace.rotateX(Math.PI / 2 + (i % 2 ? 0.2 : -0.2));
    const y = -0.006 + 0.088 * t;
    let x = 0.16;
    while (x > 0 && bootClay(x, y, 0) > 0) x -= 0.001;    // (from the front until we touch the boot)
    addShape(lace, new THREE.Matrix4().makeTranslation(x + 0.0015, y, 0), { place: foot, color: [0.7, 0.72, 0.73], shine: 0, weights: bootWeights, light: 0.95 });
  }
}

// Eyes, the helmet's ear loops and the chin strap
// (goalie: only the eyes, he wears a mask)
function addFace(addShape, headAt, weights, level, goalie) {
  if (level === 2) return;
  const at = function (x, y, z) { return new THREE.Matrix4().makeTranslation(x, y, z); };
  const seg = level === 0 ? [20, 16] : [10, 8];
  for (const side of [-1, 1]) {
    // the eye with its lids: one smooth bump; the almond shape, iris and lashes are painted (skinpaint.js)
    const eye = new THREE.SphereGeometry(0.0152, seg[0], seg[1]);
    addShape(eye, at(0.0832, 0.1122, side * 0.0312), { place: headAt, zone: SKIN_ZONE.EYE, weights: weights, light: 0.8 });
    if (goalie) continue;
    // ear loop of the helmet, and the strap under the chin
    const loop = new THREE.CatmullRomCurve3([[0.024, 0.1, 0.1], [0.022, 0.066, 0.096], [-0.002, 0.052, 0.094], [-0.028, 0.066, 0.096], [-0.032, 0.1, 0.099]].map(function (p) { return new THREE.Vector3(p[0], p[1], p[2] * side); }));
    addShape(new THREE.TubeGeometry(loop, level === 0 ? 14 : 7, 0.0055, 5, false), null, { place: headAt, zone: SKIN_ZONE.HELMET, shine: 0.7, weights: weights, light: 0.95 });
    const strap = new THREE.CatmullRomCurve3([[0.004, 0.056, 0.094], [0.026, 0.024, 0.07], [0.05, 0.004, 0.048], [0.07, -0.003, 0.022], [0.077, -0.005, -0.003]].map(function (p) { return new THREE.Vector3(p[0], p[1], p[2] * side); }));
    addShape(new THREE.TubeGeometry(strap, level === 0 ? 12 : 6, 0.0036, 4, false), null, { place: headAt, color: [0.018, 0.019, 0.02], weights: weights, light: 1 });
  }
}

// The visor: a clear, curved shield in front of the eyes (drawn apart, because it is see-through)
let visorGeo = null;
function visorShape() {
  if (visorGeo) return visorGeo;
  const cols = 18;
  const rows = 4;
  const pos = [];
  const nor = [];
  const idx = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const a = (c / cols - 0.5) * 2.36;
    const t = r / rows;
    const low = 0.083 + 0.02 * Math.pow(Math.abs(a) / 1.18, 3);
    const y = low + (0.153 - low) * t;
    const k = 1 - 0.05 * (1 - t);
    pos.push(-0.01 + Math.cos(a) * 0.142 * k, y, Math.sin(a) * 0.111 * k);
    const n = new THREE.Vector3(Math.cos(a) / 0.142, -0.6, Math.sin(a) / 0.111).normalize();
    nor.push(n.x, n.y, n.z);
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * (cols + 1) + c;
    idx.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
  }
  visorGeo = new THREE.BufferGeometry();
  visorGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  visorGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  visorGeo.setIndex(idx);
  visorGeo.computeBoundingSphere();
  visorGeo.userData.shared = true;
  return visorGeo;
}
