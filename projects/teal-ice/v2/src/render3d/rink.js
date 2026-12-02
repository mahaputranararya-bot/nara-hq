// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/rink.js
// =====================================================================
//  What this file does:
//    Builds the rink's walls: the BOARDS (white, with made-up sponsor
//    ads, a yellow kick plate at the bottom and a teal rail on top) and
//    the see-through GLASS above them, with thin metal stanchions
//    between the panels. (The ice itself is in ice.js.)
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
//            makeRibbon, buildRink3d, seededRandom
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
};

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

  // The teal rail on top: inside face, top, outside face
  const R = RINK3D.RAIL_HEIGHT;
  const railMat = new THREE.MeshStandardMaterial({ color: COLORS.teal, roughness: 0.28, metalness: 0.05 });
  const railGeos = [
    makeRibbon(ring3d(-0.03, H), ring3d(-0.03, H + R), 'in'),
    makeRibbon(ring3d(-0.03, H + R), ring3d(T + 0.04, H + R), 'up'),
    makeRibbon(ring3d(T + 0.04, H), ring3d(T + 0.04, H + R), 'out'),
  ];
  for (const geo of railGeos) {
    const rail = new THREE.Mesh(geo, railMat);
    rail.castShadow = true;
    group.add(rail);
  }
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
  const isFar = function (i) { return !isNear(i); };
  // Glass: almost clear, very smooth, so it mostly shows reflections of the lights
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd6eef2, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0,
    envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false,
  });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9d3d8, roughness: 0.3, metalness: 0.6 });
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
    const edgeB = top.map(function (p) { return { x: p.x, y: p.y + 0.035, z: p.z }; });
    parts.push(makeRibbon(top, edgeB, 'in', null, keep));
    parts.push(makeRibbon(top, edgeB, 'out', null, keep));
    const frame = new THREE.Mesh(mergeSimple(parts), metal);
    if (near) {
      glass.layers.set(2);
      frame.layers.set(2);
    }
    group.add(glass);
    group.add(frame);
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
