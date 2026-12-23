// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/arena.js
// =====================================================================
//  What this file does:
//    Builds the ARENA around the rink, so the rink no longer floats in
//    an empty dark space:
//      - the LOWER BOWL: rows of seats rising from the glass, with
//        lighter stair aisles and a railing in front;
//      - a "FASCIA" between the two bowls: a glowing LED ribbon board
//        that runs all the way around (made-up messages), with the
//        lit windows of the suites above it;
//      - the UPPER BOWL, steeper, and a dark back wall;
//      - the ROOF in darkness, with rows of bright lamps over the ice
//        and hanging banners (all made up);
//    The people in the seats are in crowd.js; the jumbotron in
//    jumbotron.js.
//
//    All the stands are glued into a few big shapes ("merged"), so the
//    whole arena costs only a handful of draw calls. The stands and the
//    roof are on "layer 1", which the ice reflection skips (speed).
//
//    The seating rows follow the rink's rounded rectangle, pushed
//    outward (rinkOutline(grow) in rink.js), like a real arena bowl.
//
//  Provides: ARENA3D, arena3d, rowGrow, rowHeight, isAisle,
//            buildArena3d, updateArena3d, showRoof3d
//  Needs:    THREE, NHL.r3d, makeRibbon, rinkOutline, outlineNormal,
//            seededRandom, RINK3D (rink.js), RINK, COLORS
// =====================================================================

'use strict';

const ARENA3D = {
  LOWER_START: 1.1,       // metres behind the boards where the first row starts
  LOWER_ROWS: 18,
  LOWER_DEPTH: 0.85,      // depth of one row
  LOWER_RISE: 0.42,       // how much higher each row is
  LOWER_BASE: 0.45,       // height of the first row above the ice
  FASCIA_TOP: 11.0,       // top of the LED ribbon + suites wall
  UPPER_GAP: 1.4,         // walkway between the fascia and the upper bowl
  UPPER_ROWS: 16,
  UPPER_DEPTH: 0.8,
  UPPER_RISE: 0.56,
  ROOF: 28,               // roof height
  AISLE_EVERY: 12,        // metres between stair aisles along the sides
  AISLE_HALF: 0.55,       // half the width of an aisle
  SEAT_COLOR: 0x1c2a30,   // seats (dark teal-grey)
  RISER_COLOR: 0x111a1e,  // the step fronts (darker: gives the rows their stripes)
  AISLE_COLOR: 0x343e43,  // the stair aisles (dark stripes between the fans)
  LED_GLOW: 1.35,         // brightness of the LED ribbon (above 1 = glows on HIGH)
  // Real arenas light the ice brightly and the seats less, darker the
  // higher up you go. This gives the picture depth.
  STANDS_LIGHT_LOW: 0.85, // brightness of the stands near the ice (1 = as lit as the ice)
  STANDS_LIGHT_HIGH: 0.17, // ...and at the top of the upper bowl (dim, near the dark roof)
  STANDS_LIGHT_TOP: 22,   // height (metres) where it reaches STANDS_LIGHT_HIGH
};

// How brightly the stands are lit at a height (see STANDS_LIGHT_...)
function standsLight(height) {
  const A = ARENA3D;
  const t = clamp(height / A.STANDS_LIGHT_TOP, 0, 1);
  return lerp(A.STANDS_LIGHT_LOW, A.STANDS_LIGHT_HIGH, t);
}

const arena3d = {
  group: null,
  ledTexture: null,
  ledCanvas: null,
  ledTimer: 0,
  ledOffset: 0,
  roof: [],        // the roof, its beams, lamps and banners (hidden by the OVERHEAD camera)
};

// Where row i starts (metres behind the boards) and how high it is.
// bowl = 0 (lower) or 1 (upper)
function rowGrow(bowl, i) {
  const A = ARENA3D;
  if (bowl === 0) return A.LOWER_START + i * A.LOWER_DEPTH;
  return lowerBowlEnd() + A.UPPER_GAP + i * A.UPPER_DEPTH;
}
function rowHeight(bowl, i) {
  const A = ARENA3D;
  if (bowl === 0) return A.LOWER_BASE + i * A.LOWER_RISE;
  return A.FASCIA_TOP + 0.6 + i * A.UPPER_RISE;
}
function lowerBowlEnd() {
  return ARENA3D.LOWER_START + ARENA3D.LOWER_ROWS * ARENA3D.LOWER_DEPTH;
}

// Is this spot (game metres, near the stands) on a stair aisle?
function isAisle(x, y) {
  const A = ARENA3D;
  const n = outlineNormal({ x: x, y: y });
  const corner = Math.abs(n.x) > 0.08 && Math.abs(n.y) > 0.08;
  if (corner) {
    // One aisle in the middle of each rounded corner (at 45 degrees)
    const a = Math.atan2(Math.abs(n.y), Math.abs(n.x));
    const r = Math.hypot(x - clamp(x, RINK.left + RINK.corner, RINK.right - RINK.corner),
      y - clamp(y, RINK.top + RINK.corner, RINK.bottom - RINK.corner));
    return Math.abs(a - Math.PI / 4) * r < A.AISLE_HALF;
  }
  if (Math.abs(n.y) > 0.5) {
    // Long sides: an aisle every AISLE_EVERY metres
    const k = Math.round(x / A.AISLE_EVERY);
    return Math.abs(x - k * A.AISLE_EVERY) < A.AISLE_HALF;
  }
  return Math.abs(y) < A.AISLE_HALF;   // ends: one aisle in the middle
}

// A 3D ring at "grow" metres behind the boards and a height
function arenaRing(grow, height) {
  const pts = rinkOutline(grow, 16).map(function (p) { return { x: p.x, y: height, z: p.y }; });
  pts.push(pts[0]);
  return pts;
}

// Paint each piece of a ribbon: aisle pieces get the stair colour
function colourRibbon(geometry, color, aisleColor) {
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(color);
  const a = new THREE.Color(aisleColor);
  for (let i = 0; i < pos.count; i += 6) {
    // the middle of this piece (2 triangles = 6 corners)
    let mx = 0;
    let mz = 0;
    for (let k = 0; k < 6; k++) {
      mx += pos.getX(i + k) / 6;
      mz += pos.getZ(i + k) / 6;
    }
    const use = aisleColor !== undefined && isAisle(mx, mz) ? a : c;
    for (let k = 0; k < 6; k++) {
      const light = standsLight(pos.getY(i + k));   // darker higher up
      colors[(i + k) * 3] = use.r * light;
      colors[(i + k) * 3 + 1] = use.g * light;
      colors[(i + k) * 3 + 2] = use.b * light;
    }
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// Glue several shapes (position, normal, color, optional uv) into one
function mergeArena(geos) {
  const out = { position: [], normal: [], color: [], uv: [] };
  let withUv = true;
  for (const g of geos) if (!g.attributes.uv) withUv = false;
  for (const g of geos) {
    for (const name of ['position', 'normal', 'color']) {
      const arr = g.attributes[name].array;
      for (let i = 0; i < arr.length; i++) out[name].push(arr[i]);
    }
    if (withUv) {
      const arr = g.attributes.uv.array;
      for (let i = 0; i < arr.length; i++) out.uv.push(arr[i]);
    }
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(out.color, 3));
  if (withUv) merged.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  return merged;
}

// ---------------------------------------------------------------------
//  THE SEATING BOWLS
// ---------------------------------------------------------------------
function buildBowl(bowl, rows, geos) {
  const A = ARENA3D;
  for (let i = 0; i < rows; i++) {
    const g0 = rowGrow(bowl, i);
    const g1 = rowGrow(bowl, i + 1);
    const h = rowHeight(bowl, i);
    const below = i === 0 ? (bowl === 0 ? 0 : A.FASCIA_TOP) : rowHeight(bowl, i - 1);
    // the step's front (riser), facing the ice
    geos.push(colourRibbon(makeRibbon(arenaRing(g0, below), arenaRing(g0, h), 'in'), A.RISER_COLOR, A.AISLE_COLOR));
    // the step's top (where the seats are)
    geos.push(colourRibbon(makeRibbon(arenaRing(g0, h), arenaRing(g1, h), 'up'),
      i % 2 ? A.SEAT_COLOR : new THREE.Color(A.SEAT_COLOR).multiplyScalar(1.12).getHex(), A.AISLE_COLOR));
  }
}

// A low wall right behind the glass, and the floor between it and the boards
function buildFrontWall(geos) {
  const A = ARENA3D;
  const base = RINK3D.BOARD_THICKNESS;
  geos.push(colourRibbon(makeRibbon(arenaRing(base, 0), arenaRing(A.LOWER_START, 0), 'up'), 0x161d21));
  geos.push(colourRibbon(makeRibbon(arenaRing(base, -0.3), arenaRing(base, 0), 'out'), 0x161d21));
}

// ---------------------------------------------------------------------
//  THE LED RIBBON BOARD + SUITES (one picture, repeated around)
// ---------------------------------------------------------------------
const RIBBON_MESSAGES = ['GO SHARKS GO', 'TEAL ICE ARENA', 'NHL 27 · FIRAS EDITION', 'MAKE SOME NOISE!',
  'TEAL WAVE SPORTS DRINK', 'ORCA BANK', 'PACIFIC PIZZA', 'GLACIER WATER'];

function makeLedTexture() {
  const W = 2048;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  arena3d.ledCanvas = c;
  paintLedBoard(0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  arena3d.ledTexture = t;
  return t;
}

// The picture: bottom part = LED ribbon, top part = suite windows.
// "message" picks which messages show (it changes every few seconds).
function paintLedBoard(message) {
  const c = arena3d.ledCanvas;
  const p = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  // Suites: dark glass with warm lights and people-ish shapes
  p.fillStyle = '#0a0f12';
  p.fillRect(0, 0, W, H);
  const rand = seededRandom(5);
  const suiteW = 128;
  for (let x = 0; x < W; x += suiteW) {
    const warm = 0.55 + rand() * 0.45;
    const g = p.createLinearGradient(0, 8, 0, 120);
    g.addColorStop(0, 'rgba(255, 214, 160, ' + (0.45 * warm) + ')');
    g.addColorStop(1, 'rgba(120, 90, 60, ' + (0.3 * warm) + ')');
    p.fillStyle = g;
    p.fillRect(x + 6, 10, suiteW - 12, 108);
    p.fillStyle = 'rgba(10, 12, 14, 0.85)';
    for (let k = 0; k < 4; k++) {
      if (rand() < 0.6) p.fillRect(x + 14 + k * 28 + rand() * 6, 60 + rand() * 18, 14, 60);
    }
    p.fillStyle = '#05080a';
    p.fillRect(x, 0, 6, 128);
  }
  // The LED ribbon: black with teal edges and bright text
  const top = 132;
  p.fillStyle = '#020405';
  p.fillRect(0, top, W, H - top);
  p.fillStyle = COLORS.teal;
  p.fillRect(0, top + 4, W, 6);
  p.fillRect(0, H - 10, W, 6);
  p.font = '64px "Arial Black", "Arial Bold", Impact, sans-serif';
  p.textBaseline = 'middle';
  p.textAlign = 'left';
  let x = 30;
  let k = message;
  while (x < W) {
    const text = RIBBON_MESSAGES[k % RIBBON_MESSAGES.length];
    p.fillStyle = k % 2 ? COLORS.orange : '#ffffff';
    p.fillText(text, x, top + (H - top) / 2 + 2);
    x += p.measureText(text).width + 50;
    p.fillStyle = COLORS.teal;
    p.fillRect(x - 34, top + (H - top) / 2 - 8, 16, 16);
    k += 1;
  }
  // LED dot pattern
  p.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (let y = top + 12; y < H - 12; y += 4) p.fillRect(0, y, W, 1);
  if (arena3d.ledTexture) arena3d.ledTexture.needsUpdate = true;
}

function buildFascia(group) {
  const A = ARENA3D;
  const g = lowerBowlEnd();
  const bottom = rowHeight(0, A.LOWER_ROWS - 1);
  const ringA = arenaRing(g, bottom);
  const ringB = arenaRing(g, A.FASCIA_TOP);
  // distance around, for the picture
  const dist = [0];
  for (let i = 1; i < ringA.length; i++) dist.push(dist[i - 1] + Math.hypot(ringA[i].x - ringA[i - 1].x, ringA[i].z - ringA[i - 1].z));
  const repeat = 52;   // metres per picture
  const geo = makeRibbon(ringA, ringB, 'in', function (i, side) { return [dist[i] / repeat, side]; });
  const mat = new THREE.MeshBasicMaterial({ map: makeLedTexture(), color: new THREE.Color(1, 1, 1).multiplyScalar(A.LED_GLOW) });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.layers.set(1);
  group.add(mesh);
}

// ---------------------------------------------------------------------
//  ROOF: darkness, lamps, banners
// ---------------------------------------------------------------------
function buildRoof(group) {
  const A = ARENA3D;
  const topRow = rowHeight(1, A.UPPER_ROWS - 1);
  const back = rowGrow(1, A.UPPER_ROWS);
  const geos = [];
  // Back wall above the upper bowl, and the roof
  geos.push(colourRibbon(makeRibbon(arenaRing(back, topRow), arenaRing(back, A.ROOF), 'in'), 0x0b1215));
  const roofShape = new THREE.Shape(rinkOutline(back + 1, 16).map(function (p) { return new THREE.Vector2(p.x, -p.y); }));
  const roof = new THREE.ShapeGeometry(roofShape, 1);
  roof.rotateX(Math.PI / 2);   // facing down
  roof.translate(0, A.ROOF, 0);
  const roofNon = roof.toNonIndexed();
  roof.dispose();
  roofNon.deleteAttribute('uv');
  const rc = new Float32Array(roofNon.attributes.position.count * 3).fill(0.025);
  roofNon.setAttribute('color', new THREE.BufferAttribute(rc, 3));
  geos.push(roofNon);
  // Catwalk trusses (dark beams) over the ice
  for (const z of [-10, -3.5, 3.5, 10]) {
    const beam = new THREE.BoxGeometry(70, 0.5, 0.6).toNonIndexed();
    beam.translate(0, 23.5, z);
    const bc = new Float32Array(beam.attributes.position.count * 3).fill(0.06);
    beam.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    beam.deleteAttribute('uv');
    geos.push(beam);
  }
  const mesh = new THREE.Mesh(mergeArena(geos), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.layers.set(1);
  group.add(mesh);
  arena3d.roof.push(mesh);

  // The lamps: small very bright boxes hanging from the trusses (one draw call)
  const lampGeo = new THREE.BoxGeometry(1.1, 0.35, 0.7);
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf4f8ff).multiplyScalar(4) });
  const spots = [];
  for (const z of [-10, -3.5, 3.5, 10]) {
    for (let x = -30; x <= 30; x += 3.75) spots.push([x, 23.1, z]);
  }
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(function (s, i) {
    m.makeTranslation(s[0], s[1], s[2]);
    lamps.setMatrixAt(i, m);
  });
  lamps.layers.set(1);
  group.add(lamps);
  arena3d.roof.push(lamps);

  // Hanging banners at one end (made up)
  const banners = makeBanners();
  group.add(banners);
  arena3d.roof.push(banners);
}

// Everything that hangs over the ice: the roof with its beams and lamps,
// the banners and the jumbotron. The OVERHEAD camera sits above them, so
// it hides them (playcams.js); every other camera shows them again.
function showRoof3d(visible) {
  for (const part of arena3d.roof) part.visible = visible;
  if (typeof jumbo3d !== 'undefined' && jumbo3d.group) jumbo3d.group.visible = visible;
}

const BANNERS = [
  ['FIRAS', '27', 'TEAL ICE LEGEND'],
  ['TEAL ICE', '2026', 'WEST DIVISION'],
  ['NHL 27', '', 'FIRAS EDITION'],
  ['GO', '', 'SHARKS'],
  ['NARA', '10', 'MADE THIS GAME'],
];

function makeBanners() {
  const W = 256;
  const H = 384;
  const c = document.createElement('canvas');
  c.width = W * BANNERS.length;
  c.height = H;
  const p = c.getContext('2d');
  const font = '"Arial Black", "Arial Bold", Impact, sans-serif';
  BANNERS.forEach(function (b, i) {
    const x = i * W;
    p.fillStyle = i % 2 ? '#0b0f10' : COLORS.tealDark;
    p.fillRect(x, 0, W, H);
    p.fillStyle = i % 2 ? COLORS.teal : '#ffffff';
    p.fillRect(x, H - 40, W, 14);
    p.fillStyle = COLORS.orange;
    p.fillRect(x, H - 22, W, 8);
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.fillStyle = '#ffffff';
    p.font = '44px ' + font;
    p.fillText(b[0], x + W / 2, 70);
    if (b[1]) {
      p.font = '120px ' + font;
      p.fillStyle = i % 2 ? COLORS.orange : '#ffffff';
      p.fillText(b[1], x + W / 2, 190);
    }
    p.font = '22px ' + font;
    p.fillStyle = '#cfe9ec';
    p.fillText(b[2], x + W / 2, b[1] ? 290 : 190);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const positions = [];
  const uvs = [];
  const normals = [];
  const bw = 3.2;
  const bh = 4.8;
  BANNERS.forEach(function (b, i) {
    const x = -34;                                  // above the left end stands
    const z = (i - (BANNERS.length - 1) / 2) * 4.2;
    const y = 18;
    const u0 = i / BANNERS.length;
    const u1 = (i + 1) / BANNERS.length;
    // A card facing +x (toward the ice), corners: bottom-left, bottom-right, top-right, top-left
    const corners = [[x, y, z + bw / 2, u0, 0], [x, y, z - bw / 2, u1, 0], [x, y + bh, z - bw / 2, u1, 1], [x, y + bh, z + bw / 2, u0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      positions.push(corners[k][0], corners[k][1], corners[k][2]);
      uvs.push(corners[k][3], corners[k][4]);
      normals.push(1, 0, 0);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0x111111 }));
  mesh.layers.set(1);
  return mesh;
}

// ---------------------------------------------------------------------
//  BUILD + UPDATE
// ---------------------------------------------------------------------
function buildArena3d() {
  const group = new THREE.Group();
  group.name = 'arena';
  const geos = [];
  buildFrontWall(geos);
  buildBowl(0, ARENA3D.LOWER_ROWS, geos);
  buildBowl(1, ARENA3D.UPPER_ROWS, geos);
  // Railing glass in front of the upper bowl's first row (a thin bright line)
  const ug = rowGrow(1, 0) - 0.2;
  const uh = rowHeight(1, 0);
  geos.push(colourRibbon(makeRibbon(arenaRing(ug, uh), arenaRing(ug, uh + 0.08), 'in'), 0x8fa3ab));
  // Walkway floor between the fascia and the upper bowl
  geos.push(colourRibbon(makeRibbon(arenaRing(lowerBowlEnd(), ARENA3D.FASCIA_TOP), arenaRing(rowGrow(1, 0), ARENA3D.FASCIA_TOP), 'up'), 0x141c20));
  const stands = new THREE.Mesh(mergeArena(geos), new THREE.MeshLambertMaterial({ vertexColors: true }));
  stands.layers.set(1);
  group.add(stands);
  buildFascia(group);
  buildRoof(group);
  group.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
  group.updateMatrixWorld(true);
  NHL.r3d.scene.add(group);
  arena3d.group = group;
}

// Every frame: the LED ribbon changes its messages every 6 seconds
function updateArena3d(dt) {
  arena3d.ledTimer += dt;
  if (arena3d.ledTimer > 6) {
    arena3d.ledTimer = 0;
    arena3d.ledOffset += 1;
    paintLedBoard(arena3d.ledOffset);
  }
  if (typeof updateCrowd3d === 'function') updateCrowd3d(dt);
  if (typeof updateJumbotron3d === 'function') updateJumbotron3d(dt);
}
