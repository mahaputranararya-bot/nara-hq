// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/goaliebody.js
// =====================================================================
//  What this file does:
//    Models the NEW GOALIE out of clay (clay.js), the same way as the new
//    skater (skaterbody.js). He has the same bones and the same rest pose,
//    so he borrows the skater's shirt, pants, socks, skates and head, but
//    wider (the chest protector sits under the shirt), and gets his own gear:
//      - big LEG PADS, one stiff piece on each shin, from the skate to
//        above the knee, with knee rolls, an outer roll and straps;
//      - a BLOCKER (right hand) with the wide GOALIE STICK through it;
//      - a CATCHING GLOVE (left hand) with a pocket and laces;
//      - a MASK with a real opening and a steel cage in front of the face
//        (far away the cage is painted). The design is our own, in the
//        team's colours: no real mask, no logo.
//    The colours are painted in skinpaint.js (the "gear" zones).
//
//  GEAR SPACE (everything in the hands): 0 = the middle of the fist,
//    x = toward the shooter, y = up, z = to his right.
//    Right hand: y = along the stick, up to its knob.
//
//  Provides: GEAR, GOALIE_CELLS, goalieBodySteps
//  Needs:    THREE, clay.js, skaterbody.js, models.js
// =====================================================================

'use strict';

// Sizes the pictures and the moves (goaliemoves.js) must agree on (metres)
const GEAR = {
  PAD_HALF: 0.138,                // half the width of a leg pad
  PAD_TOP: 0.205,                 // the pad goes this far above the knee...
  PAD_LOW: -0.45,                 // ...and this far below it
  PAD_FRONT: 0.158,               // its face is this far in front of the shin bone
  PADDLE: 0.7,                    // from the fist to the heel of the blade
  SHAFT: 0.6,                     // the stick above the fist
  BLADE: 0.37,                    // the length of the blade
  WRIST_R: [-0.062, 0.015, 0.012],   // where the wrist is, in gear space
  WRIST_L: [-0.048, -0.055, 0],
  POCKET: [0.03, 0.105, 0.012],      // the middle of the catching glove
};

// The size of the net for each part: [close, mid, far] (metres)
const GOALIE_CELLS = {
  shirt: [0.018, 0.032, 0.056], pants: [0.02, 0.036, 0.06], sock: [0.0175, 0.03, 0.05], boot: [0.0125, 0.0225, 0.04],
  cuff: [0.014, 0.025, 0.046], head: [0.0078, 0.017, 0.032], pad: [0.0115, 0.0215, 0.042], blocker: [0.0105, 0.019, 0.036],
  glove: [0.01, 0.0185, 0.036], mask: [0.0085, 0.0165, 0.03],
};

// How much wider the goalie's shirt and pants are than a skater's
const GOALIE_BULK = { wide: 0.03, front: 0.052, back: 0.018, sleeve: 0.02, cap: 1.22, pants: 0.012, pantsEnd: 0.3 };

// A box with round edges: centre c, half sizes h, r = how round
function clayBox(x, y, z, cx, cy, cz, hx, hy, hz, r) {
  const a = Math.abs(x - cx) - hx + r;
  const b = Math.abs(y - cy) - hy + r;
  const c = Math.abs(z - cz) - hz + r;
  const px = a > 0 ? a : 0;
  const py = b > 0 ? b : 0;
  const pz = c > 0 ? c : 0;
  return Math.sqrt(px * px + py * py + pz * pz) + Math.min(0, Math.max(a, b, c)) - r;
}

// ---------------------------------------------------------------------
//  THE LEG PAD (shin space: 0 = the knee, x = in front, y = up the shin, z = outside)
// ---------------------------------------------------------------------
function padClay(x, y, z) {
  const G = GEAR;
  const top = ramp(0.02, G.PAD_TOP, y);
  const foot = ramp(-0.27, G.PAD_LOW, y);
  const mid = (G.PAD_TOP + G.PAD_LOW) / 2;
  // the slab: it leans back over the thigh, and swings out over the skate
  const cx = 0.112 - 0.036 * top + 0.034 * foot;
  const half = G.PAD_HALF - 0.026 * ramp(0.11, G.PAD_TOP, y) - 0.016 * ramp(-0.34, G.PAD_LOW, y);
  let d = clayBox(x, y, z, cx, mid, 0, 0.044 - 0.008 * top, (G.PAD_TOP - G.PAD_LOW) / 2, half, 0.026);
  // three rolls over the knee, and seams between them
  if (y > -0.09 && y < 0.14 && x > 0.1) d -= 0.0095 * Math.abs(Math.cos((y - 0.025) / 0.057 * Math.PI / 2)) * ramp(-0.09, -0.06, y) * ramp(0.14, 0.11, y) - 0.003;
  // the tall roll down the outside edge
  d = softJoin(d, clayLimb(x, y, z, [0.142, -0.075, G.PAD_HALF - 0.026], [0.156, -0.36, G.PAD_HALF - 0.034], 0.027, 0.024), 0.012);
  // the wings that wrap round the calf
  d = softJoin(d, clayBox(x, y, Math.abs(z), 0.035, -0.17, 0.112, 0.058, 0.16, 0.016, 0.015), 0.02);
  // the bottom: cut slanting, so the skate can turn under it
  return softCut(d, G.PAD_LOW + 0.6 * (x - 0.07) - y, 0.02);
}

// ---------------------------------------------------------------------
//  THE BLOCKER (gear space, right hand; the stick runs along y)
// ---------------------------------------------------------------------
function blockerClay(x, y, z) {
  // turned a little on the stick, so the board stands nearly upright
  const c = 0.966;
  const s = 0.259;
  const u = y * c - z * s;          // up the board
  const w = y * s + z * c;          // across it
  const bend = 1.5 * Math.pow(Math.max(0, u - 0.07), 2) + 0.7 * Math.pow(Math.max(0, -0.05 - u), 2);
  let d = clayBox(x + bend, u, w, 0.066, 0.012, 0.012, 0.021, 0.19, 0.104, 0.017);
  d = softJoin(d, clayBox(x + bend, u, w, 0.03, 0.03, -0.083, 0.045, 0.1, 0.014, 0.012), 0.012);   // the side that guards the thumb
  // the hand behind it: a padded fist round the stick
  let h = clayBall(x, y, z, -0.006, 0.004, 0.006, 0.05, 0.062, 0.05);
  for (let i = 0; i < 3; i++) h = softJoin(h, clayLimb(x, y, z, [0.02, -0.036 + i * 0.034, 0.045], [-0.02, -0.036 + i * 0.034, -0.045], 0.0175, 0.0165), 0.006);
  h = softJoin(h, clayBall(x, y, z, GEAR.WRIST_R[0], GEAR.WRIST_R[1], GEAR.WRIST_R[2], 0.048, 0.044, 0.044), 0.03);
  return softJoin(d, h, 0.015);
}

// ---------------------------------------------------------------------
//  THE CATCHING GLOVE (gear space, left hand: fingers up, the thumb toward the body)
// ---------------------------------------------------------------------
// How far out is the rim in this direction? a = 0: the thumb side, 1.57 = up, 3.14 = the little finger
function trapperRim(a) {
  return 0.136 + 0.03 * hill(1.85, 1.0, a) + 0.012 * hill(0.25, 0.6, a) - 0.018 * Math.max(hill(-1.57, 0.9, a), 0);
}
// thick: half the thickness of the leather (a coarse net needs it thicker)
function trapperClay(thick) { return function (x, y, z) { return trapperLump(x, y, z, thick); }; }
function trapperLump(x, y, z, thick) {
  const P = GEAR.POCKET;
  const v = y - P[1];
  const w = z - P[2];
  const a = Math.atan2(v, w);
  const r = Math.sqrt(v * v + w * w);
  const rim = trapperRim(a);
  // a deep bowl: the rim curls toward the shooter, the deepest spot lies toward the web
  const deep = Math.hypot(v - 0.026, w - 0.022) / 0.15;
  const bowl = 0.082 * Math.pow(Math.min(1.2, deep), 1.9) - 0.018;
  let d = softCut((Math.abs(x - bowl) - thick) * 0.8, (r - rim) * 0.95, 0.02);
  // thumb and fingers are thick padded lobes; between them only the thin web
  d -= 0.012 * ramp(0.05, 0.1, r) * (1 - hill(0.95, 0.42, a)) * ramp(-1.3, -0.8, a > 2.6 ? a - 6.28 + 5.4 : a);
  // the round binding along the rim
  const edge = 0.082 * Math.pow(Math.min(1.2, Math.hypot(Math.sin(a) * rim - 0.026, Math.cos(a) * rim - 0.022) / 0.15), 1.9) - 0.018;
  d = softJoin(d, Math.hypot(x - edge, (r - rim) * 0.95) - 0.0135, 0.008);
  // the crease in the palm, where it closes
  d += 0.008 * hill(0, 0.012, w * 0.86 + v * 0.5 + 0.012) * ramp(0.03, -0.01, v) * ramp(0.12, 0.09, r);
  // the back of the hand
  d = softJoin(d, clayBall(x, y, z, -0.04, 0.05, -0.012, 0.04, 0.085, 0.07), 0.03);
  // the wide cuff under the palm
  d = softJoin(d, clayBox(x, y, z, 0.004, -0.068, 0.004, 0.027, 0.05, 0.096, 0.02), 0.014);
  return softJoin(d, clayBall(x, y, z, GEAR.WRIST_L[0], GEAR.WRIST_L[1], 0, 0.045, 0.045, 0.048), 0.03);
}

// ---------------------------------------------------------------------
//  THE MASK (head space, like the helmet)
// ---------------------------------------------------------------------
function maskShell(x, y, z) {
  const m = Math.abs(z);
  let d = clayBall(x, y, z, -0.006, 0.142, 0, 0.146, 0.132, 0.119);
  d = softJoin(d, clayBall(x, y, z, 0.052, 0.045, 0, 0.098, 0.078, 0.084), 0.07);            // the long chin
  d = softJoin(d, clayLimb(x, y, m, [0.1, 0.176, 0], [0.066, 0.172, 0.075], 0.036, 0.032), 0.04);   // the brow over the opening
  d -= 0.004 * ramp(0.03, 0.012, m) * ramp(0.16, 0.24, y);                                   // a ridge over the top
  return softCut(d, maskEdge(x) - y, 0.008);                                                 // cut off above the shoulders
}
function maskEdge(x) { return 0.052 * ramp(0.03, -0.09, x) - 0.03 + 0.02 * ramp(0.05, 0.0, x); }
// How far a spot is outside the opening for the face (below 0 = in the opening)
function maskOpening(y, z) {
  const v = (y - 0.098) / 0.0585;
  const u = z / (0.083 - 0.02 * ramp(0.09, 0.04, y));
  return (Math.pow(Math.pow(Math.abs(u), 2.8) + Math.pow(Math.abs(v), 2.8), 1 / 2.8) - 1) * 0.062;
}
// thick: how thick the shell is; 0 = solid behind the face (a coarse net can't show a thin wall)
function maskClay(open, thick) {
  return function (x, y, z) {
    let d = maskShell(x, y, z);
    if (!open) return d;
    if (x > 0.02) {
      const hole = Math.min(-maskOpening(y, z), x - 0.05);
      d -= 0.006 * hill(0, 0.02, maskOpening(y, z) - 0.006) * ramp(0.05, 0.08, x);           // a thick edge round the opening
      d = softCut(d, hole, 0.006);
    }
    return thick ? softCut(d, -(maskShell(x, y, z) + thick), 0.003) : d;      // hollow: room for the face
  };
}
// Where the front of the mask is at this height and side (the cage follows it)
function maskFront(y, z) {
  let x = 0.2;
  while (x > 0 && maskShell(x, y, z) > 0) x -= 0.002;
  return x;
}

// The cage: steel wire over the opening
function addCage(addShape, headAt, weights, level) {
  const wire = function (points, r) {
    const curve = new THREE.CatmullRomCurve3(points.map(function (p) { return new THREE.Vector3(maskFront(p[0], p[1]) + p[2], p[0], p[1]); }));
    addShape(new THREE.TubeGeometry(curve, level === 0 ? 14 : 7, r, level === 0 ? 6 : 4, false), null, { place: headAt, color: [0.55, 0.57, 0.59], shine: 0.97, weights: weights, light: 1 });
  };
  const out = 0.009;    // so far in front of the shell
  // across: two long bars; the upper one leaves room for the eyes (the "cat eye" look)
  const row = function (y, half, bow, lift) {
    const p = [];
    for (let i = -4; i <= 4; i++) { const t = i / 4; p.push([y + bow * (1 - t * t), t * half, (lift || out) * (1 - 0.7 * Math.pow(Math.abs(t), 6))]); }
    wire(p, 0.0034);
  };
  row(0.13, 0.079, 0.012);
  row(0.094, 0.082, -0.003);
  row(0.064, 0.07, -0.006);
  // down: from the brow to the chin
  for (const z of [-0.056, -0.02, 0.02, 0.056]) {
    const p = [];
    const lo = 0.043 + Math.abs(z) * 0.14;
    for (let i = 0; i <= 5; i++) { const t = i / 5; p.push([lo + (0.155 - lo) * t, z * (0.86 + 0.24 * Math.sin(t * Math.PI)), out * (1 - 0.6 * Math.pow(Math.abs(2 * t - 1), 6)) + 0.002]); }
    wire(p, 0.0032);
  }
}

// ---------------------------------------------------------------------
//  THE GOALIE STICK
// ---------------------------------------------------------------------
// A flat bar with cut corners along y, from y0 to y1; wide = in z, thick = in x
function flatBar(y0, y1, wide, thick, shift) {
  const w = wide / 2;
  const t = thick / 2;
  const c = t * 0.6;
  const s = new THREE.Shape();
  s.moveTo(-t, -w + c); s.lineTo(-t + c, -w); s.lineTo(t - c, -w); s.lineTo(t, -w + c); s.lineTo(t, w - c); s.lineTo(t - c, w); s.lineTo(-t + c, w); s.lineTo(-t, w - c);
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
  // (x, y) of the outline -> (x, z); the depth -> y
  g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, y0, 0, 1, 0, shift || 0, 0, 0, 0, 1));
  const idx = [];
  for (let i = 0; i < g.attributes.position.count; i += 3) idx.push(i, i + 2, i + 1);   // (that turned it inside out: turn it back)
  g.setIndex(idx);
  return g;
}
function addGoalieStick(addShape, hand, blade, handOnly, bladeOnly) {
  const G = GEAR;
  const Z = SKIN_ZONE.STICK;
  const part = function (kind, shine) { return function (x, y, z, n, out) { out.zone = Z; out.band = kind; out.shine = shine; }; };
  addShape(flatBar(-0.02, G.SHAFT, 0.032, 0.026), null, { place: hand, paint: part(0, 0.5), weights: handOnly, light: 1 });
  addShape(flatBar(G.SHAFT - 0.02, G.SHAFT + 0.018, 0.042, 0.036), null, { place: hand, paint: part(3, 0), weights: handOnly, light: 1 });
  addShape(flatBar(-G.PADDLE, -0.035, 0.088, 0.024, -0.014), null, { place: hand, paint: part(1, 0.35), weights: handOnly, light: 1 });
  // the blade: 0 = its heel, on the ice; it lies toward his left, and curves a little
  const s = new THREE.Shape();
  s.moveTo(-0.062, 0.0); s.lineTo(0.3, 0.0); s.quadraticCurveTo(G.BLADE, 0.004, G.BLADE - 0.006, 0.045); s.quadraticCurveTo(G.BLADE - 0.012, 0.086, G.BLADE - 0.06, 0.086);
  s.lineTo(0.05, 0.088); s.lineTo(0.032, 0.115); s.lineTo(-0.062, 0.115);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false, curveSegments: 5 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const along = p.getX(i);
    const x = 0.011 - p.getZ(i) + 0.16 * Math.pow(Math.max(0, along - 0.08), 2);
    p.setXYZ(i, x, p.getY(i), -along);
  }
  const idx = [];
  for (let i = 0; i < p.count; i += 3) idx.push(i, i + 1, i + 2);
  g.setIndex(idx);
  g.computeVertexNormals();
  addShape(g, null, { place: blade, paint: part(2, 0), weights: bladeOnly, light: 1 });
}

// ---------------------------------------------------------------------
//  GLUE IT ALL TOGETHER (in small pieces of work, see skaterbody.js)
// ---------------------------------------------------------------------
function* goalieBodySteps(level) {
  const J = makeRestPose();
  const C = function (name) { return GOALIE_CELLS[name][level]; };
  const folds = [1, 0.75, 0][level];
  const headAt = J.bone.head;
  const field = [];
  const plainShirt = shirtClay(0, 0.012, GOALIE_BULK);
  const plainPants = pantsClay(0, 0.012, GOALIE_BULK);
  const maskIn = bodyLocal(maskShell, headAt);
  field.push([plainShirt, J.waist.y + 0.2, 0.75], [plainPants, J.hips.y - 0.1, 0.4], [maskIn, J.head.y + 0.1, 0.35]);
  const pads = [bodyLocal(padClay, J.bone.shinL, true), bodyLocal(padClay, J.bone.shinR)];
  field.push([function (x, y, z) { return z < 0 ? pads[0](x, y, z) : pads[1](x, y, z); }, 0.42, 0.6]);
  const bench = bodyBench(level, field, plainShirt);
  const only = function (bone) { return function (x, y, z, out) { out.push([bone, 1]); }; };

  yield* bodyShirt(bench, C('shirt'), folds, GOALIE_BULK);
  yield* bodyPants(bench, C('pants'), folds, GOALIE_BULK);
  for (const side of [-1, 1]) {
    const L = side < 0 ? 'L' : 'R';
    yield* bodySock(bench, side, C('sock'), 0);
    yield* bodySkate(bench, side, C('boot'), level === 0 ? 1 : 2);
    // --- Leg pad ---
    const shin = J.bone['shin' + L];
    const shinOnly = only(SKIN_BONE['shin' + L]);
    yield* bench.add(yield* sculptSteps(padClay, [-0.04, GEAR.PAD_LOW - 0.02, -0.17], [0.2, GEAR.PAD_TOP + 0.02, 0.17], C('pad')), {
      place: shin, flip: side < 0, zone: SKIN_ZONE.PAD, shine: 0.42, weights: shinOnly,
    });
    if (level < 2) for (const y of [-0.06, -0.17, -0.285]) {   // the straps round the calf
      const strap = new THREE.TorusGeometry(0.108, 0.009, 4, 14, Math.PI);
      strap.applyMatrix4(new THREE.Matrix4().set(0, -0.92, 0, 0.028, 0, 0, 2.2, y, 1, 0, 0, 0, 0, 0, 0, 1));
      bench.addShape(strap, null, { place: shin, color: [0.03, 0.031, 0.033], shine: 0.2, weights: shinOnly, light: 0.9 });
    }
    // --- Cuffs: from the sleeve into the glove ---
    const W = J['wrist' + L];
    yield* bodyCuff(bench, side, C('cuff'), 0.2);
  }
  // --- Hands ---
  const handL = J.bone.handL;
  const handR = J.bone.handR;
  yield* bench.add(yield* sculptSteps(blockerClay, [-0.13, -0.24, -0.17], [0.11, 0.24, 0.19], C('blocker')), {
    place: handR, zone: SKIN_ZONE.BLOCKER, shine: 0.42, weights: only(SKIN_BONE.handR), field: [[bodyLocal(blockerClay, handR), 1, 5]],
  });
  const glove = trapperClay([0.016, 0.021, 0.03][level]);
  yield* bench.add(yield* sculptSteps(glove, [-0.1, -0.14, -0.17], [0.09, 0.28, 0.2], C('glove')), {
    place: handL, zone: SKIN_ZONE.TRAPPER, shine: 0.36, weights: only(SKIN_BONE.handL), field: [[bodyLocal(glove, handL), 1, 5]],
  });
  addGoalieStick(bench.addShape, handR, J.bone.blade, only(SKIN_BONE.handR), only(SKIN_BONE.blade));
  // --- Head and mask ---
  const open = level < 2;
  const headOnly = only(SKIN_BONE.head);
  const inside = bodyLocal(function (x, y, z) { return y > 0.165 || x < -0.005 ? maskShell(x, y, z) + 0.012 : 1; }, headAt);
  yield* bodyHead(bench, C('head'), function (x, y, z) { return inside(x, y, z) < 0; }, 0.004);
  if (open) addFace(bench.addShape, headAt, headOnly, level, true);
  const mask = yield* sculptSteps(maskClay(open, level === 0 ? 0.015 : 0), [-0.17, -0.06, -0.14], [0.2, 0.3, 0.14], C('mask'));
  straightEdge(mask, C('mask'), function (x, y) { return y - maskEdge(x); }, [0, 1, 0]);
  yield* bench.add(mask, {
    place: headAt, shine: 0.8, weights: headOnly,
    paint: function (x, y, z, normal, out) {
      out.zone = SKIN_ZONE.MASK;
      out.band = open ? 0 : 1;                       // (1 = no opening: paint the cage)
      if (open && maskShell(x, y, z) < -0.008) { insideOut(out); out.zone = SKIN_ZONE.OWN; }
    },
  });
  if (open) addCage(bench.addShape, headAt, headOnly, level);
  return bench.finish();
}
