// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/rink.js
// =====================================================================
//  What this file does:
//    Builds the rink's walls: the BOARDS (white, with made-up sponsor
//    ads, a yellow kick plate that sticks out a little at the bottom and
//    a rounded teal rail on top) and the see-through GLASS above them,
//    with thin metal stanchions between the panels and a bright glass
//    edge on top that catches the light. There is no glass in front of
//    the team benches (benches.js). (The ice itself is in ice.js.)
//    Everything here is built once; nothing moves during a match.
//
//    THE SHAPE
//    rinkOutline() walks around the rink's rounded rectangle and returns
//    the points, in game metres. The ice, boards, rail, glass and even
//    the stands (arena.js) are all made from it, so they match the walls
//    the puck bounces off (sim/rink.js) exactly.
//
//    THE ADS
//    All sponsors are MADE UP (no real brands). They are painted once on
//    one long picture, which repeats around the rink.
//
//  Provides: RINK3D (sizes), rinkOutline, outlineNormal, shapeFromPoints,
//            makeRibbon, sweepProfile, buildRink3d, seededRandom, benchAt
//  Needs:    THREE, NHL.r3d, RINK (sim/rink.js), COLORS
// =====================================================================

'use strict';

const RINK3D = {
  BOARD_HEIGHT: 1.07,     // real NHL boards are 42 inches (1.07 m) high
  BOARD_THICKNESS: 0.2,
  KICK_HEIGHT: 0.22,      // the yellow kick plate at the bottom of the boards
  RAIL_HEIGHT: 0.08,      // the teal rail on top of the boards
  GLASS_SIDE: 1.55,       // glass height along the sides (metres above the boards)
  GLASS_END: 2.45,        // glass height behind the nets (taller, it stops pucks)
  GLASS_PANEL: 2.4,       // width of one glass panel (a stanchion between panels)
  CORNER_STEPS: 24,       // how many straight pieces make each rounded corner
  AD_REPEAT: 36,          // metres of ads before the picture repeats
  KICK_OUT: 0.014,        // the kick plate sticks out this far from the boards
  // The team BENCHES (far side, where the TV camera looks) and the PENALTY
  // BOXES (near side), as game x ranges. No glass in front of a bench: the
  // players hop over the boards (benches.js builds them).
  BENCHES: [{ x0: -12.6, x1: -3.4, team: 0 }, { x0: 3.4, x1: 12.6, team: 1 }],
  PENALTY: [{ x0: -6.6, x1: -2.1 }, { x0: 2.1, x1: 6.6 }],
};

// Is this spot (game metres, near the boards) in front of a team bench?
// side: -1 = far side (benches), +1 = near side (penalty boxes)
function benchAt(x, y, side) {
  if (Math.abs(y) < RINK.width / 2 - 0.5) return null;
  const list = (side || -1) < 0 ? RINK3D.BENCHES : RINK3D.PENALTY;
  if (Math.sign(y) !== (side || -1)) return null;
  for (const b of list) if (x >= b.x0 && x <= b.x1) return b;
  return null;
}

// A tiny random-number maker with a fixed start, so the made-up details
// (ice clouds, crowd colours...) look the same every time the game opens.
// It is ONLY for looks, never for the game.
function seededRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// The points around the rink's edge (game metres), going around once.
// grow = metres to push the outline outward (negative = inward).
// steps = points per rounded corner (more = smoother).
function rinkOutline(grow, steps) {
  const n = steps || RINK3D.CORNER_STEPS;
  const r = RINK.corner + grow;
  const points = [];
  // The four corner circles' centres, in order around the rink, and the
  // angle each corner's arc starts at.
  const corners = [
    { x: RINK.right - RINK.corner, y: RINK.bottom - RINK.corner, start: 0 },
    { x: RINK.left + RINK.corner, y: RINK.bottom - RINK.corner, start: Math.PI / 2 },
    { x: RINK.left + RINK.corner, y: RINK.top + RINK.corner, start: Math.PI },
    { x: RINK.right - RINK.corner, y: RINK.top + RINK.corner, start: Math.PI * 1.5 },
  ];
  for (const c of corners) {
    for (let i = 0; i <= n; i++) {
      const a = c.start + (i / n) * (Math.PI / 2);
      points.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
    }
  }
  return points;
}

// Which way is "outward" (away from the ice) at a point near the rink's
// edge: from the nearest point of the rink's inner rectangle (the part
// without corners) toward the point. Returns { x, y } of length 1.
function outlineNormal(p) {
  const cx = clamp(p.x, RINK.left + RINK.corner, RINK.right - RINK.corner);
  const cy = clamp(p.y, RINK.top + RINK.corner, RINK.bottom - RINK.corner);
  const dx = p.x - cx;
  const dy = p.y - cy;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

// A Three.js "Shape" (a flat outline) from rink points.
// Shapes are flat in x/y; we lay them down on the ice later by turning
// them. Turning flips the sign of y, so we flip it here first.
function shapeFromPoints(points) {
  return new THREE.Shape(points.map(function (p) { return new THREE.Vector2(p.x, -p.y); }));
}

// A RIBBON: a band that runs all the way around the rink, between two
// rings of 3D points. Used for every face of the boards, rail and glass.
//   ringA, ringB: lists of { x, y, z } (3D metres), same length, closed loop
//   facing: which way the band should face: 'in' (toward the ice),
//           'out' (away from it) or 'up'
//   uv(i, side): optional, the picture coordinates for point i
//           (side 0 = ringA, 1 = ringB)
//   keep(i): optional, return false to leave out the piece from point i to i+1
// Each triangle is checked and flipped if needed so it faces the right
// way (a face seen from behind is skipped by the graphics card: that was
// the "black band" bug in the old boards).
function makeRibbon(ringA, ringB, facing, uv, keep) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const n = ringA.length;
  const want = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();
  const pushVertex = function (p, nx, ny, nz, i, side) {
    positions.push(p.x, p.y, p.z);
    normals.push(nx, ny, nz);
    if (uv) {
      const t = uv(i, side);
      uvs.push(t[0], t[1]);
    }
  };
  for (let i = 0; i < n - 1; i++) {
    if (keep && !keep(i)) continue;
    const a0 = ringA[i];
    const a1 = ringA[i + 1];
    const b0 = ringB[i];
    const b1 = ringB[i + 1];
    // The direction this piece should face
    const mid = { x: (a0.x + a1.x) / 2, y: (a0.z + a1.z) / 2 };
    const out = outlineNormal(mid);
    if (facing === 'up') want.set(0, 1, 0);
    else if (facing === 'in') want.set(-out.x, 0, -out.y);
    else want.set(out.x, 0, out.y);
    const tris = [[a0, a1, b1, i, i + 1, i + 1, 0, 0, 1], [a0, b1, b0, i, i + 1, i, 0, 1, 1]];
    for (const t of tris) {
      e1.set(t[1].x - t[0].x, t[1].y - t[0].y, t[1].z - t[0].z);
      e2.set(t[2].x - t[0].x, t[2].y - t[0].y, t[2].z - t[0].z);
      cross.crossVectors(e1, e2);
      const order = cross.dot(want) >= 0 ? [0, 1, 2] : [0, 2, 1];
      for (const k of order) pushVertex(t[k], want.x, want.y, want.z, t[3 + k], t[6 + k]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

// A ring of 3D points at a height, "grow" metres outside the rink edge.
// The first point is repeated at the end to close the loop.
function ring3d(grow, height) {
  const pts = rinkOutline(grow).map(function (p) { return { x: p.x, y: height, z: p.y }; });
  pts.push(pts[0]);
  return pts;
}

// Distance travelled along a ring at each point (for the ad picture)
function ringDistances(ring) {
  const d = [0];
  for (let i = 1; i < ring.length; i++) {
    d.push(d[i - 1] + Math.hypot(ring[i].x - ring[i - 1].x, ring[i].z - ring[i - 1].z));
  }
  return d;
}

// ---------------------------------------------------------------------
//  THE BOARD PICTURE: white boards, ads, yellow kick plate
// ---------------------------------------------------------------------
// Made-up sponsors only (no real brands). [name, small line, background, text colour]
const BOARD_ADS = [
  ['TEAL WAVE', 'SPORTS DRINK', '#00a3ad', '#ffffff'],
  ['ORCA BANK', 'BANK ON THE DEEP', '#0b0f10', '#f58220'],
  ['FINS & FRIES', '', '#ffffff', '#d2262f'],
  ['SKATE-O-MATIC', 'BLADES THAT BITE', '#f58220', '#0b0f10'],
  ['KTB ROBOTICS', '', '#ffffff', '#1f56b5'],
  ['PACIFIC PIZZA', 'HOT SLICE · FAST ICE', '#d2262f', '#ffffff'],
  ['ZAMBONI-ISH', 'ICE SERVICES', '#ffffff', '#006d75'],
  ['NARA MOTORS', 'DRIVE SMART', '#0b0f10', '#ffffff'],
  ['GLACIER WATER', '', '#e6f6fb', '#0e5d8a'],
  ['SHARK BITE', 'SNACKS', '#00a3ad', '#0b0f10'],
];

function makeBoardTexture() {
  const W = 4096;             // pixels for RINK3D.AD_REPEAT metres of boards
  const H = 128;              // pixels for the board height
  const picture = document.createElement('canvas');
  picture.width = W;
  picture.height = H;
  const p = picture.getContext('2d');
  const toY = function (metres) { return H - (metres / RINK3D.BOARD_HEIGHT) * H; };
  // White boards, very slightly darker toward the bottom (puck marks)
  const g = p.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f4f7f8');
  g.addColorStop(1, '#dfe5e8');
  p.fillStyle = g;
  p.fillRect(0, 0, W, H);
  // Ads: a row of panels in the middle band of the boards
  const adTop = toY(0.95);
  const adBottom = toY(0.32);
  const adH = adBottom - adTop;
  const panelW = W / BOARD_ADS.length;
  const font = '"Arial Black", "Arial Bold", Impact, sans-serif';
  BOARD_ADS.forEach(function (ad, i) {
    const x = i * panelW + 18;
    const w = panelW - 36;
    p.fillStyle = ad[2];
    p.fillRect(x, adTop, w, adH);
    p.fillStyle = ad[3];
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    let size = ad[1] ? 40 : 52;
    p.font = size + 'px ' + font;
    while (p.measureText(ad[0]).width > w - 30 && size > 16) {
      size -= 2;
      p.font = size + 'px ' + font;
    }
    p.fillText(ad[0], x + w / 2, adTop + adH * (ad[1] ? 0.4 : 0.52));
    if (ad[1]) {
      p.font = 'bold 15px Arial, sans-serif';
      p.fillText(ad[1], x + w / 2, adTop + adH * 0.82);
    }
  });
  // Puck scuffs: faint grey marks low on the boards (made-up but always the same)
  const rand = seededRandom(7);
  p.fillStyle = 'rgba(40, 50, 55, 0.12)';
  for (let i = 0; i < 260; i++) {
    const x = rand() * W;
    const y = toY(0.22 + rand() * 0.35);
    p.fillRect(x, y, 2 + rand() * 10, 1 + rand() * 2);
  }
  // Yellow kick plate with a darker scuffed edge
  p.fillStyle = '#f2c230';
  p.fillRect(0, toY(RINK3D.KICK_HEIGHT), W, H);
  p.fillStyle = 'rgba(120, 90, 10, 0.35)';
  p.fillRect(0, toY(RINK3D.KICK_HEIGHT), W, 2);
  p.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let i = 0; i < 400; i++) p.fillRect(rand() * W, toY(0.02 + rand() * 0.18), 1 + rand() * 6, 1);

  const texture = new THREE.CanvasTexture(picture);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(8, NHL.r3d.renderer.capabilities.getMaxAnisotropy());
  return texture;
}

// ---------------------------------------------------------------------
//  BUILDING IT
// ---------------------------------------------------------------------
function buildBoards(group) {
  const H = RINK3D.BOARD_HEIGHT;
  const T = RINK3D.BOARD_THICKNESS;
  // Inside face (what the players see): the board picture, repeating
  const inBottom = ring3d(0, 0);
  const inTop = ring3d(0, H);
  const dist = ringDistances(inBottom);
  const inside = makeRibbon(inBottom, inTop, 'in', function (i, side) {
    return [dist[i] / RINK3D.AD_REPEAT, side];
  });
  const boardMat = new THREE.MeshStandardMaterial({
    map: makeBoardTexture(), roughness: 0.38, metalness: 0, envMapIntensity: 0.7,
  });
  const boards = new THREE.Mesh(inside, boardMat);
  boards.receiveShadow = true;
  boards.userData.mirror = true;   // shows in the ice's mirror image (mirror.js)
  group.add(boards);

  // Top of the boards and the outside (plain white / dark)
  const plain = new THREE.MeshStandardMaterial({ color: 0xe9eef0, roughness: 0.5 });
  group.add(new THREE.Mesh(makeRibbon(ring3d(0, H), ring3d(T, H), 'up'), plain));
  const outside = new THREE.MeshStandardMaterial({ color: 0x1b2328, roughness: 0.7 });
  group.add(new THREE.Mesh(makeRibbon(ring3d(T, 0), ring3d(T, H), 'out'), outside));

  // The teal rail on top: a rounded cap (like a real "dasher" cap rail),
  // so the light rolls over it and makes a bright line along the top
  const R = RINK3D.RAIL_HEIGHT;
  const railMat = new THREE.MeshStandardMaterial({ color: COLORS.teal, roughness: 0.22, metalness: 0.05, envMapIntensity: 1.2 });
  const railProfile = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * Math.PI;   // from the ice side, over the top, to the outside
    railProfile.push([0.1 + Math.cos(a) * 0.135, H + Math.sin(a) * R * 1.15]);
  }
  railProfile.unshift([-0.035, H - 0.01]);
  railProfile.push([0.235, H - 0.01]);
  const rail = new THREE.Mesh(sweepProfile(railProfile), railMat);
  rail.castShadow = true;
  group.add(rail);

  // The yellow kick plate: a strip that sticks out a little at the bottom
  // of the boards (with a small top lip), scuffed by skates and pucks
  const K = RINK3D.KICK_HEIGHT;
  const o = -RINK3D.KICK_OUT;
  const kick = new THREE.Mesh(sweepProfile([[0, 0], [o, 0.004], [o, K - 0.01], [o * 0.4, K], [0, K]]),
    new THREE.MeshStandardMaterial({ color: 0xf0bf2c, roughness: 0.45, envMapIntensity: 0.7 }));
  kick.receiveShadow = true;
  group.add(kick);
}

// SWEEP: run a cross-section (profile) all the way around the rink.
// profile: [[grow, height], ...] where grow = metres outside the rink edge
// (negative = over the ice). Normals come from the profile's shape, so a
// round profile looks round. Returns one shape.
function sweepProfile(profile) {
  const rings = profile.map(function (p) { return ring3d(p[0], p[1]); });
  const n = rings[0].length;
  const m = profile.length;
  // 2D normal of the profile at each point (pointing away from the boards' inside)
  const norms = profile.map(function (p, j) {
    const a = profile[Math.max(0, j - 1)];
    const b = profile[Math.min(m - 1, j + 1)];
    const dg = b[0] - a[0];
    const dh = b[1] - a[1];
    const len = Math.hypot(dg, dh) || 1;
    return [-dh / len, dg / len];   // turned 90 degrees: (grow, height)
  });
  const positions = [];
  const normals = [];
  const index = [];
  for (let i = 0; i < n; i++) {
    const out = outlineNormal({ x: rings[0][i].x, y: rings[0][i].z });
    for (let j = 0; j < m; j++) {
      const p = rings[j][i];
      positions.push(p.x, p.y, p.z);
      // the profile's normal in (grow, height) -> 3D (grow is along "out")
      const ng = norms[j][0];
      const nh = norms[j][1];
      normals.push(out.x * ng, nh, out.y * ng);
    }
  }
  const v = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const pos = function (k) { return new THREE.Vector3(positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2]); };
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j;
      const b = (i + 1) * m + j;
      const c = (i + 1) * m + j + 1;
      const d = i * m + j + 1;
      // face the same way as the normals (checked once per quad)
      const pa = pos(a);
      e1.subVectors(pos(b), pa);
      e2.subVectors(pos(c), pa);
      v.crossVectors(e1, e2);
      const want = new THREE.Vector3(normals[a * 3], normals[a * 3 + 1], normals[a * 3 + 2]);
      if (v.dot(want) >= 0) index.push(a, b, c, a, c, d);
      else index.push(a, c, b, a, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

// How tall the glass is at a point: tall behind the nets, lower on the sides
function glassHeightAt(x) {
  const fromEnd = Math.abs(x) - (RINK.length / 2 - RINK.corner - 4);
  const t = clamp(fromEnd / 4, 0, 1);
  return lerp(RINK3D.GLASS_SIDE, RINK3D.GLASS_END, t * t * (3 - 2 * t));
}

// The glass on the NEAR side (closest to the TV camera) is put on its own
// "layer 2", which the TV camera skips: like a real broadcast camera
// that shoots over it, so its top edge never cuts across the picture.
// Close-up and replay cameras still see it.
const NEAR_GLASS_Z = RINK.bottom - RINK.corner;   // game y beyond this = near side

function buildGlass(group) {
  const base = RINK3D.BOARD_HEIGHT + RINK3D.RAIL_HEIGHT;
  const grow = RINK3D.BOARD_THICKNESS * 0.55;
  const bottom = ring3d(grow, base);
  const top = bottom.map(function (p) { return { x: p.x, y: base + glassHeightAt(p.x), z: p.z }; });
  const isNear = function (i) { return (bottom[i].z + bottom[i + 1].z) / 2 > NEAR_GLASS_Z; };
  // No glass in front of the team benches (the players hop over the boards)
  const atBench = function (i) {
    return !!benchAt((bottom[i].x + bottom[i + 1].x) / 2, (bottom[i].z + bottom[i + 1].z) / 2, -1);
  };
  const isFar = function (i) { return !isNear(i) && !atBench(i); };
  // Glass: almost clear, very smooth, so it mostly shows reflections of the lights
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd6eef2, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0,
    envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false,
  });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9d3d8, roughness: 0.3, metalness: 0.6 });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xd8f2ea, emissive: 0x3a5550, roughness: 0.05, metalness: 0, envMapIntensity: 3,
    transparent: true, opacity: 0.75, depthWrite: false,
  });
  for (const near of [false, true]) {
    const keep = near ? isNear : isFar;
    const glass = new THREE.Mesh(makeRibbon(bottom, top, 'in', null, keep), glassMat);
    glass.renderOrder = 5;   // drawn after the solid things behind it
    // Stanchions (thin metal posts between panels) and the bright top edge,
    // all glued into ONE shape so they cost a single draw call
    const parts = [];
    const dist = ringDistances(bottom);
    let next = 0;
    for (let i = 0; i < bottom.length - 1; i++) {
      if (dist[i] < next) continue;
      next = dist[i] + RINK3D.GLASS_PANEL;
      if (keep(i) === false) continue;
      const p = bottom[i];
      const h = top[i].y - base;
      const post = new THREE.BoxGeometry(0.035, h, 0.05);
      const out = outlineNormal({ x: p.x, y: p.z });
      post.rotateY(-Math.atan2(out.y, out.x));
      post.translate(p.x, base + h / 2, p.z);
      parts.push(post);
    }
    const frame = new THREE.Mesh(mergeSimple(parts), metal);
    // The glass's own top EDGE: 12 mm thick, polished, it catches the
    // arena lights as a bright line (like on TV)
    const edgeTop = top.map(function (p) { return { x: p.x, y: p.y + 0.03, z: p.z }; });
    const outerTop = ring3d(grow + 0.014, 0).map(function (p, i) { return { x: p.x, y: edgeTop[i].y, z: p.z }; });
    const edge = new THREE.Mesh(mergeSimple([
      makeRibbon(top, edgeTop, 'in', null, keep),
      makeRibbon(edgeTop, outerTop, 'up', null, keep),
    ]), edgeMat);
    edge.renderOrder = 6;
    if (near) {
      glass.layers.set(2);
      frame.layers.set(2);
      edge.layers.set(2);
    }
    group.add(glass);
    group.add(frame);
    group.add(edge);
  }
}

// Glue plain shapes (position + normal only) into one
function mergeSimple(geos) {
  const positions = [];
  const normals = [];
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    positions.push.apply(positions, g.attributes.position.array);
    normals.push.apply(normals, g.attributes.normal.array);
    g0.dispose();
    if (g !== g0) g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return merged;
}

// Build the boards and glass and add them to the scene.
function buildRink3d() {
  const scene = NHL.r3d.scene;
  const group = new THREE.Group();
  group.name = 'rink';
  buildBoards(group);
  buildGlass(group);
  // Nothing in the rink moves, so Three.js doesn't need to re-check it every frame
  group.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
  group.updateMatrixWorld(true);
  scene.add(group);
  return group;
}
