// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/nets.js
// =====================================================================
//  What this file does:
//    Builds the two 3D goals, shaped like real NHL nets:
//      - red POSTS and CROSSBAR (glossy painted steel);
//      - a short red "top shelf" frame going back from the crossbar;
//      - a white BASE FRAME on the ice, rounded at the back like a
//        letter D, with a white fabric "skirt" along the bottom;
//      - the NETTING: a fine diamond mesh, see-through, from the top
//        shelf down to the base frame, plus the roof.
//    The goals stand exactly where the game logic's goals are (GOALS in
//    sim/rink.js), so the puck bounces off what you see. A real NHL
//    goal is 1.83 m wide and 1.22 m high.
//
//    When a goal goes in, the netting BULGES out where the puck hits
//    and wobbles back (updateNets3d; done by the graphics card).
//
//    Both nets together cost only 2 draw calls: all the tubes are
//    glued into one shape (coloured per part, using the players' shared
//    material from models.js) and all the netting into another.
//
//  Provides: NET3D, nets3d, tubeBetween, buildNets3d, updateNets3d
//  Needs:    THREE, NHL.r3d, simTo3d (scene.js), GOALS, RINK (sim/rink.js),
//            mergeParts / bodyMaterial (models.js), COLORS
// =====================================================================

'use strict';

const NET3D = {
  HEIGHT: 1.22,        // crossbar height (4 feet)
  SHELF: 0.45,         // how far the top shelf frame goes back from the crossbar
  ROUND: 0.35,         // how round the back is (smaller = rounder... 1 = a plain box)
  MESH_SQUARE: 0.07,   // size of one diamond of the netting (metres)
  SKIRT: 0.13,         // height of the white skirt at the bottom
  STEPS: 18,           // points along the rounded frame
  ROWS: 4,             // the netting is cut into this many rows up the side (so it can bulge)
  BULGE: 0.2,          // how far (metres) the netting bulges out when a goal hits it
  BULGE_SIZE: 0.35,    // how wide the bulge is (metres)
  BULGE_TIME: 1.6,     // seconds until it hangs still again
};

// The bulge of each net when a goal goes in (see updateNets3d)
const nets3d = {
  material: null,
  bulges: [],          // per goal: { t, armed, centre (THREE.Vector3) }
};

// A round bar (cylinder) from point a to point b (THREE.Vector3s).
// (Kept for other files; the nets themselves use merged tubes.)
function tubeBetween(a, b, radius, material) {
  const length = a.distanceTo(b);
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 10);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
}

// The netting picture: thin white diamond lines with small knots, see-through
function makeNetTexture() {
  const size = 64;
  const picture = document.createElement('canvas');
  picture.width = size;
  picture.height = size;
  const p = picture.getContext('2d');
  p.strokeStyle = 'rgba(250, 250, 250, 0.95)';
  p.lineWidth = 2.2;
  p.beginPath();
  // two diagonal lines make a diamond pattern that repeats
  p.moveTo(0, 0); p.lineTo(size, size);
  p.moveTo(size, 0); p.lineTo(0, size);
  p.stroke();
  p.fillStyle = 'rgba(255, 255, 255, 1)';
  for (const [x, y] of [[0, 0], [size, 0], [0, size], [size, size], [size / 2, size / 2]]) {
    p.beginPath();
    p.arc(x, y, 2.6, 0, Math.PI * 2);
    p.fill();
  }
  const texture = new THREE.CanvasTexture(picture);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// The rounded "D" outline of a net, from one post round the back to the
// other: a list of { y (across), d (metres back from the goal line) }.
function netCurve(goal, depth) {
  const pts = [];
  const cy = (goal.top + goal.bottom) / 2;
  const half = (goal.bottom - goal.top) / 2;
  for (let i = 0; i <= NET3D.STEPS; i++) {
    const a = -Math.PI / 2 + (i / NET3D.STEPS) * Math.PI;   // -90 .. +90 degrees
    const c = Math.cos(a);
    pts.push({ y: cy + Math.sin(a) * half, d: depth * Math.pow(Math.max(0, c), NET3D.ROUND) });
  }
  return pts;
}

// One goal's tubes (as parts for mergeParts) and netting (positions + uvs)
function buildOneNet(goal, parts, net) {
  const H = NET3D.HEIGHT;
  const back = -goal.opens;   // which way is "into the net" along x
  const P = function (y, d, h) { return new THREE.Vector3(goal.lineX + back * d, h, y); };
  const red = COLORS.hockeyRed;
  const white = '#f3f5f6';
  const tube = function (points, radius, color, shine) {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    parts.push({ geo: new THREE.TubeGeometry(curve, Math.max(2, points.length * 2), radius, 8, false), color: color, shine: shine });
  };
  const r = RINK.postRadius * 0.7;
  // Posts and crossbar
  tube([P(goal.top, 0, 0), P(goal.top, 0, H)], r, red, 0.75);
  tube([P(goal.bottom, 0, 0), P(goal.bottom, 0, H)], r, red, 0.75);
  tube([P(goal.top, 0, H), P(goal.bottom, 0, H)], r, red, 0.75);
  // Top shelf and base frame
  const shelf = netCurve(goal, NET3D.SHELF).map(function (c) { return P(c.y, c.d, H); });
  const base = netCurve(goal, RINK.goalDepth - 0.03).map(function (c) { return P(c.y, c.d, 0.035); });
  tube(shelf, 0.018, red, 0.75);
  tube(base, 0.035, white, 0.35);
  // Two thin supports from the shelf down to the back of the base
  tube([shelf[3], base[3]], 0.012, red, 0.75);
  tube([shelf[NET3D.STEPS - 3], base[NET3D.STEPS - 3]], 0.012, red, 0.75);
  // The white skirt inside, along the bottom of the netting
  const skirtPos = [];
  for (let i = 0; i < NET3D.STEPS; i++) {
    const a0 = base[i];
    const a1 = base[i + 1];
    const b0 = a0.clone().lerp(shelf[i], NET3D.SKIRT / H);
    const b1 = a1.clone().lerp(shelf[i + 1], NET3D.SKIRT / H);
    for (const v of [a0, a1, b1, a0, b1, b0]) skirtPos.push(v.x, v.y, v.z);
  }
  const skirt = new THREE.BufferGeometry();
  skirt.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirt.computeVertexNormals();
  // both sides of the skirt: add a reversed copy
  const flipped = skirt.clone();
  const fp = flipped.attributes.position;
  for (let i = 0; i < fp.count; i += 3) {
    const x = fp.getX(i + 1), y = fp.getY(i + 1), z = fp.getZ(i + 1);
    fp.setXYZ(i + 1, fp.getX(i + 2), fp.getY(i + 2), fp.getZ(i + 2));
    fp.setXYZ(i + 2, x, y, z);
  }
  flipped.computeVertexNormals();
  parts.push({ geo: skirt, color: white });
  parts.push({ geo: flipped, color: white });

  // Netting: the band from the base frame up to the shelf (sides + back),
  // in a few rows so the middle can bulge out (the frame edges stay put)...
  const mouth = new THREE.Vector3(goal.lineX, 0, (goal.top + goal.bottom) / 2);
  const out = function (v) {   // which way is "out of the net" here (flat)
    const dx = v.x - mouth.x;
    const dz = v.z - mouth.z;
    const len = Math.hypot(dx, dz) || 1;
    return [dx / len, dz / len];
  };
  let along = 0;
  const N = NET3D.ROWS;
  for (let i = 0; i < NET3D.STEPS; i++) {
    const a0 = base[i];
    const a1 = base[i + 1];
    const b0 = shelf[i];
    const b1 = shelf[i + 1];
    const step = a0.distanceTo(a1) / NET3D.MESH_SQUARE;
    const u0 = along;
    const u1 = along + step;
    along = u1;
    const h0 = a0.distanceTo(b0) / NET3D.MESH_SQUARE;
    const h1 = a1.distanceTo(b1) / NET3D.MESH_SQUARE;
    for (let k = 0; k < N; k++) {
      const f0 = k / N;
      const f1 = (k + 1) / N;
      const p00 = a0.clone().lerp(b0, f0);
      const p10 = a1.clone().lerp(b1, f0);
      const p11 = a1.clone().lerp(b1, f1);
      const p01 = a0.clone().lerp(b0, f1);
      const free0 = Math.sin(Math.PI * f0);
      const free1 = Math.sin(Math.PI * f1);
      net.quad(p00, p10, p11, p01, [u0, h0 * f0], [u1, h1 * f0], [u1, h1 * f1], [u0, h0 * f1],
        [free0, free0, free1, free1], [out(a0), out(a1), out(a1), out(a0)]);
    }
  }
  // ...and the roof, from the crossbar back to the shelf
  for (let i = 0; i < NET3D.STEPS; i++) {
    const s0 = shelf[i];
    const s1 = shelf[i + 1];
    const c0 = P(base[i].z, 0, H);   // straight forward to the crossbar line
    const c1 = P(base[i + 1].z, 0, H);
    const w = s0.distanceTo(s1) / NET3D.MESH_SQUARE;
    net.quad(c0, c1, s1, s0, [i * w, 0], [(i + 1) * w, 0], [(i + 1) * w, s1.distanceTo(c1) / NET3D.MESH_SQUARE], [i * w, s0.distanceTo(c0) / NET3D.MESH_SQUARE]);
  }
}

function buildNets3d() {
  const parts = [];
  const positions = [];
  const uvs = [];
  const frees = [];    // 0 = tied to the frame, 1 = free to bulge
  const outs = [];     // the flat direction "out of the net"
  const net = {
    quad: function (a, b, c, d, ua, ub, uc, ud, free, dirs) {
      free = free || [0, 0, 0, 0];
      dirs = dirs || [[0, 0], [0, 0], [0, 0], [0, 0]];
      const corners = [[a, ua, 0], [b, ub, 1], [c, uc, 2], [a, ua, 0], [c, uc, 2], [d, ud, 3]];
      for (const k of corners) {
        positions.push(k[0].x, k[0].y, k[0].z);
        uvs.push(k[1][0], k[1][1]);
        frees.push(free[k[2]]);
        outs.push(dirs[k[2]][0], dirs[k[2]][1]);
      }
    },
  };
  for (const goal of GOALS) buildOneNet(goal, parts, net);

  const nets = new THREE.Group();
  nets.name = 'nets';
  const frame = new THREE.Mesh(mergeParts(parts), bodyMaterial());
  frame.castShadow = true;
  frame.receiveShadow = true;
  frame.userData.mirror = true;   // shows in the ice's mirror image (mirror.js)
  nets.add(frame);

  const netGeo = new THREE.BufferGeometry();
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  netGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  netGeo.setAttribute('aFree', new THREE.Float32BufferAttribute(frees, 1));
  netGeo.setAttribute('aOut', new THREE.Float32BufferAttribute(outs, 2));
  netGeo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    map: makeNetTexture(),
    transparent: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,   // see-through things shouldn't hide what's behind them
  });
  // The bulge: the graphics card pushes the free part of the netting out
  // around where the puck hit (two bulges: one per net)
  material.userData.uniforms = {
    uBulgeA: { value: new THREE.Vector4(0, 0, 0, 0) },   // x, y, z of the hit; w = how far out
    uBulgeB: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  material.onBeforeCompile = function (shader) {
    Object.assign(shader.uniforms, material.userData.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFree;\nattribute vec2 aOut;\nuniform vec4 uBulgeA;\nuniform vec4 uBulgeB;')
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'vec3 hitA = position - uBulgeA.xyz;',
        'vec3 hitB = position - uBulgeB.xyz;',
        'float size2 = ' + (NET3D.BULGE_SIZE * NET3D.BULGE_SIZE).toFixed(4) + ';',
        'float push = uBulgeA.w * exp(-dot(hitA, hitA) / size2) + uBulgeB.w * exp(-dot(hitB, hitB) / size2);',
        'transformed += vec3(aOut.x, 0.0, aOut.y) * push * aFree;',
      ].join('\n'));
  };
  material.customProgramCacheKey = function () { return 'net-bulge'; };
  nets3d.material = material;
  nets3d.bulges = GOALS.map(function () { return { t: -1, armed: true, centre: new THREE.Vector3() }; });
  const netting = new THREE.Mesh(netGeo, material);
  netting.renderOrder = 4;
  nets.add(netting);

  nets.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
  nets.updateMatrixWorld(true);
  NHL.r3d.scene.add(nets);
  return nets;
}

// Every frame (frame.js), after the puck is placed: when the puck gets
// deep into a net (a goal, live or in the replay), the netting bulges out
// there, then wobbles and hangs still again. Drawing only: the game's
// puck is never touched.
function updateNets3d(dt) {
  if (!nets3d.material || !players3d.puck) return;
  const p = players3d.puck.position;
  const u = nets3d.material.userData.uniforms;
  GOALS.forEach(function (goal, i) {
    const b = nets3d.bulges[i];
    const back = -goal.opens;
    const inside = (p.x - goal.lineX) * back;            // metres behind the goal line
    const across = Math.abs(p.z - (goal.top + goal.bottom) / 2);
    const disc = players3d.puck.userData.disc;
    const h = disc ? disc.position.y : 0;                  // puck height (a top-shelf goal bulges high)
    const deep = inside > RINK.goalDepth * 0.55 && across < (goal.bottom - goal.top) / 2 + 0.1 && h < 1.2;
    if (deep && b.armed) {
      b.armed = false;
      b.t = 0;
      b.centre.set(p.x + back * 0.25, clamp(h, 0.3, 1.0), p.z);
    }
    if (inside < 0) b.armed = true;   // out of the net again: ready for the next one
    let amount = 0;
    if (b.t >= 0) {
      b.t += Math.max(0, dt || 0);
      const t = b.t;
      amount = NET3D.BULGE * Math.sin(Math.min(1, t / 0.09) * Math.PI / 2) * Math.exp(-2.8 * t) * (0.75 + 0.25 * Math.cos(t * 16));
      if (t > NET3D.BULGE_TIME) b.t = -1;
    }
    const target = i === 0 ? u.uBulgeA.value : u.uBulgeB.value;
    target.set(b.centre.x, b.centre.y, b.centre.z, amount);
  });
}
