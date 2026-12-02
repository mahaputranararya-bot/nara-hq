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
//    Both nets together cost only 2 draw calls: all the tubes are
//    glued into one shape (coloured per part, using the players' shared
//    material from models.js) and all the netting into another.
//
//  Provides: NET3D, tubeBetween, buildNets3d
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

  // Netting: the band from the base frame up to the shelf (sides + back)...
  let along = 0;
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
    net.quad(a0, a1, b1, b0, [u0, 0], [u1, 0], [u1, h1], [u0, h0]);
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
  const net = {
    quad: function (a, b, c, d, ua, ub, uc, ud) {
      const corners = [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]];
      for (const k of corners) {
        positions.push(k[0].x, k[0].y, k[0].z);
        uvs.push(k[1][0], k[1][1]);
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
  netGeo.computeVertexNormals();
  const netting = new THREE.Mesh(netGeo, new THREE.MeshStandardMaterial({
    map: makeNetTexture(),
    transparent: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,   // see-through things shouldn't hide what's behind them
  }));
  netting.renderOrder = 4;
  nets.add(netting);

  nets.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
  nets.updateMatrixWorld(true);
  NHL.r3d.scene.add(nets);
  return nets;
}
