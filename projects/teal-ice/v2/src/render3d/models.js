// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/models.js
// =====================================================================
//  What this file does:
//    Builds the 3D PLAYER MODELS out of simple shapes. No model files are
//    needed: everything is made by code.
//
//    Most body parts are "LATHE" shapes: a side outline (radius at each
//    height) spun around, like a vase on a potter's wheel. That gives
//    round, padded, athletic shapes instead of boxes and tubes:
//      - a JERSEY that is loose at the hem, narrow at the waist and wide
//        over the shoulder pads, with HEM STRIPES in the team colours;
//      - bulky hockey PANTS and pant legs, SOCKS over shin guards (with
//        stripes), and SKATES: boot, ankle cuff, white blade holder and
//        a steel blade;
//      - ARMS in two parts (upper arm and forearm, bent at the elbow)
//        with SLEEVE STRIPES, an elbow pad, a padded glove cuff and a
//        rounded GLOVE;
//      - a HELMET with ear pieces and a tinted visor, a STICK with a
//        taped blade.
//    The NAME + NUMBER on the back, the NUMBER on both shoulders and a
//    team CREST on the chest are painted on a small picture.
//    A GOALIE gets rounded leg pads, a chest protector, a blocker, a
//    catching glove, a mask with a cage and a goalie stick.
//
//  THE MOVING PARTS (a "rig")
//    Each model is a family tree of groups, so animate.js can bend it:
//      holder            moves on the ice (the game's x / y)
//        turn            turns to face where the player faces
//          hips          goes up and down (crouch), holds the pants
//            legL, legR  hip joints: thigh (pant leg), then a knee group
//              knee        with the shin (sock), then an ankle group
//                ankle       with the skate (kept flat on the ice)
//            torso       leans forward, twists; holds jersey, head, name
//              head
//          stick         pivots at the top hand (shots swing it)
//          upper/fore    the two parts of each arm, placed every frame
//                        from the shoulder to the hand (animate.js)
//    The model faces +x, its LEFT side is -z (see scene.js: game y = 3D z).
//
//  KEEPING IT FAST
//    - Each body part (say, the jersey with its stripes) is ONE shape:
//      small shapes are glued together ("merged") with vertex colours.
//    - Body-part shapes are made once per team and shared by its players.
//      The rig only holds empty "slots" (where each part is); players.js
//      draws every copy of the same part in ONE go ("instancing").
//    - ONE material is shared by every body part of every player.
//    - The names and numbers of ALL players are painted on ONE picture
//      (an "atlas", a grid of small cells, one per player), so all the
//      name plates are also drawn in one go.
//
//  MATERIALS
//    Each small shape has a "shine" number that the shared material
//    reads: 0 = cloth (jersey, socks: soft and matte), 0.3 = pants,
//    0.5 = plastic or leather (gloves, skate boots), 0.8 = glossy
//    helmet, 0.93 = visor, 1 = steel (skate blades, the goalie's cage).
//    Very dark colours are lifted a little (real black cloth still
//    reflects some light), so an all-black kit shows its shape.
//
//  Provides: MODEL (sizes), mergeParts, bodyMaterial, buildSkaterModel,
//            buildGoalieModel, plateMaterial, paintPlayerCell,
//            repaintPlayerCells, disposeModel, pruneModelCache, modelCache
//  Needs:    THREE, COLORS, CONFIG
// =====================================================================

'use strict';

// Sizes in metres. A real player is about 1.85 m tall on skates.
const MODEL = {
  HIP_Y: 0.96,          // hip joint height when standing up
  THIGH: 0.42,          // hip to knee
  SHIN: 0.41,           // knee to ankle
  ANKLE_Y: 0.135,       // the ankle is this high above the ice (skate boot + holder + blade)
  HIP_Z: 0.105,         // half the distance between the hip joints
  TORSO_H: 0.62,        // jersey height above the torso joint (the hem hangs lower)
  HEM: -0.17,           // the jersey's hem, below the torso joint (it covers the pants' top)
  SHOULDER_Y: 0.47,     // shoulder joints, measured from the torso joint
  SHOULDER_Z: 0.235,    // half the shoulder width (joint to joint)
  UPPER_ARM: 0.29,      // shoulder to elbow
  FOREARM: 0.31,        // elbow to the middle of the glove
  STICK_PIVOT: [0.2, 0.96, 0.2],    // the top hand on the stick (in the "turn" group)
  STICK_HEEL: [1.08, 0.05, 0.06],   // where the shaft meets the blade
  BOTTOM_HAND: 0.4,     // the lower hand sits this far down the shaft (0 = top hand, 1 = heel)
  GOALIE_HIP_Y: 0.68,   // goalies stand in a crouch
  FRONT_BACK: 0.66,     // bodies are flatter front-to-back than side-to-side
  // The name/number picture: a grid of cells, one per player
  CELL_W: 256,
  CELL_H: 128,
  ATLAS_COLS: 4,
  ATLAS_ROWS: 8,        // 32 cells: 12 players on the ice + 10 on the benches + spares
};

const modelCache = {
  material: null,       // the one shared body material (vertex colours)
  geometries: {},       // shared body-part shapes, by team + part
  plate: null,          // { material, canvas, texture } for all names and numbers
  plateGeometries: {},  // the name-plate shapes (skater, goalie)
};

// The darkest a body colour may be (linear light units). Real black
// fabric still reflects about 3-4% of the light.
const DARKEST_CLOTH = 0.028;

function bodyMaterial() {
  if (!modelCache.material) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.9 });
    // Our few lines of shader code: roughness and metal from each shape's "shine"
    material.onBeforeCompile = function (shader) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float shine;\nvarying float vShine;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vShine = shine;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vShine;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.1, smoothstep(0.0, 0.95, vShine));')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness + smoothstep(0.96, 1.0, vShine) * 0.9;');
    };
    material.customProgramCacheKey = function () { return 'player-body'; };
    modelCache.material = material;
  }
  return modelCache.material;
}

// ---------------------------------------------------------------------
//  MERGING: many small coloured shapes -> one shape
// ---------------------------------------------------------------------
// parts: [{ geo, color, pos: [x, y, z], rot: [x, y, z], scale: [x, y, z], shine }]
// Returns ONE BufferGeometry with a colour stored at every corner.
const mergeTemp = { matrix: null, quat: null, euler: null, normalMatrix: null, v: null };
function mergeParts(parts) {
  if (!mergeTemp.matrix) {
    mergeTemp.matrix = new THREE.Matrix4();
    mergeTemp.quat = new THREE.Quaternion();
    mergeTemp.euler = new THREE.Euler();
    mergeTemp.normalMatrix = new THREE.Matrix3();
    mergeTemp.v = new THREE.Vector3();
  }
  const positions = [];
  const normals = [];
  const colors = [];
  const shines = [];
  const indices = [];
  const color = new THREE.Color();
  for (const part of parts) {
    const geo = part.geo;
    const rot = part.rot || [0, 0, 0];
    const pos = part.pos || [0, 0, 0];
    const scale = part.scale || [1, 1, 1];
    mergeTemp.quat.setFromEuler(mergeTemp.euler.set(rot[0], rot[1], rot[2]));
    mergeTemp.matrix.compose(mergeTemp.v.set(pos[0], pos[1], pos[2]), mergeTemp.quat, new THREE.Vector3(scale[0], scale[1], scale[2]));
    mergeTemp.normalMatrix.getNormalMatrix(mergeTemp.matrix);
    color.set(part.color);
    // lift very dark colours a little (see "MATERIALS" above)
    color.r = Math.max(color.r, DARKEST_CLOTH);
    color.g = Math.max(color.g, DARKEST_CLOTH);
    color.b = Math.max(color.b, DARKEST_CLOTH * 1.1);
    const shine = part.shine || 0;
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const start = positions.length / 3;
    for (let i = 0; i < p.count; i++) {
      mergeTemp.v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(mergeTemp.matrix);
      positions.push(mergeTemp.v.x, mergeTemp.v.y, mergeTemp.v.z);
      mergeTemp.v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(mergeTemp.normalMatrix).normalize();
      normals.push(mergeTemp.v.x, mergeTemp.v.y, mergeTemp.v.z);
      colors.push(color.r, color.g, color.b);
      shines.push(shine);
    }
    if (geo.index) {
      for (let i = 0; i < geo.index.count; i++) indices.push(start + geo.index.getX(i));
    } else {
      for (let i = 0; i < p.count; i++) indices.push(start + i);
    }
    geo.dispose();   // the small shape was only a stencil
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.setAttribute('shine', new THREE.Float32BufferAttribute(shines, 1));
  merged.setIndex(indices);
  merged.computeBoundingSphere();
  merged.userData.shared = true;   // owned by the cache: never thrown away with a player
  return merged;
}

// A shared shape for one team: made the first time, then reused
function teamGeometry(team, part, makeParts) {
  const key = team.code + team.primary + team.secondary + team.accent + '|' + part;
  if (!modelCache.geometries[key]) modelCache.geometries[key] = mergeParts(makeParts());
  return modelCache.geometries[key];
}

// A short tube between two points (for merging), radius r
function tubePart(a, b, r, color, segments, shine) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const geo = new THREE.CylinderGeometry(r, r, len, segments || 6, 1);
  // A cylinder stands along +y; turn it to point from a to b
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  const e = new THREE.Euler().setFromQuaternion(q);
  return { geo: geo, color: color, shine: shine || 0, pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [e.x, e.y, e.z] };
}

// ---------------------------------------------------------------------
//  LATHE SHAPES: an outline spun around the up (y) axis
// ---------------------------------------------------------------------
// profile: [[y, radius], ...] from the bottom up. Returns the radius at
// height y (straight lines between the points).
function profileRadius(profile, y) {
  if (y <= profile[0][0]) return profile[0][1];
  for (let i = 1; i < profile.length; i++) {
    if (y <= profile[i][0]) {
      const a = profile[i - 1];
      const b = profile[i];
      return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]);
    }
  }
  return profile[profile.length - 1][1];
}

// One coloured BAND of a lathe shape, from height y0 to y1. Bands that
// share a profile fit together seamlessly, so stripes are just bands in
// another colour. grow = push the surface out a little (stripes sit on top).
function latheBand(profile, y0, y1, color, opts) {
  const o = opts || {};
  const points = [new THREE.Vector2(profileRadius(profile, y0) + (o.grow || 0), y0)];
  for (const p of profile) {
    if (p[0] > y0 + 1e-4 && p[0] < y1 - 1e-4) points.push(new THREE.Vector2(p[1] + (o.grow || 0), p[0]));
  }
  points.push(new THREE.Vector2(profileRadius(profile, y1) + (o.grow || 0), y1));
  if (o.closeTop) points.push(new THREE.Vector2(0.001, y1 + (o.closeTop || 0)));
  if (o.closeBottom) points.unshift(new THREE.Vector2(0.001, y0 - o.closeBottom));
  const geo = new THREE.LatheGeometry(points, o.segments || 18);
  return { geo: geo, color: color, shine: o.shine || 0, pos: o.pos, rot: o.rot, scale: o.scale };
}

// A whole lathe shape cut into coloured bands: bands = [[y0, y1, colour], ...]
function latheBands(profile, bands, opts) {
  return bands.map(function (b) { return latheBand(profile, b[0], b[1], b[2], opts); });
}

// A rounded "pill" (capsule) from a to b, squashed by scale [x, y, z] in its own space
function pill(radius, length, color, pos, rot, scale, shine) {
  return { geo: new THREE.CapsuleGeometry(radius, length, 4, 12), color: color, pos: pos, rot: rot, scale: scale, shine: shine || 0 };
}

// A SLOT: an empty place in the rig that says "draw this shape here".
// players.js draws all slots with the same shape together (instancing).
function mesh(geometry, material) {
  const slot = new THREE.Object3D();
  slot.userData.geometry = geometry;
  slot.userData.material = material || bodyMaterial();
  return slot;
}

// ---------------------------------------------------------------------
//  COLOURS
// ---------------------------------------------------------------------
const SKIN = '#d9a47e';
// Made-up players come in a few skin tones (never anyone real): picked
// from the shirt number, so a player always looks the same
const SKIN_TONES = ['#e3b08b', '#c98d65', '#9a6444'];
const HAIR_TONES = ['#4a3222', '#2a1d15', '#17120e'];
function skinToneOf(player) {
  const n = player && player.number ? player.number : 0;
  return (n * 7 + 3) % 5 < 3 ? 0 : (n % 2 === 0 ? 1 : 2);
}
// Colour a bit darker (for shading painted into the shape)
function shadeHex(hex, k) {
  return '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
}
const STICK_WOOD = '#262321';
const BLADE_TAPE = '#f2f2f2';
const SKATE_BOOT = '#17191b';
const SKATE_STEEL = '#c9d1d6';
const HOLDER = '#eef1f3';

// How bright a colour looks (0 = black, 1 = white)
function brightness(hex) {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

// The helmet, pants and gloves: the team's darker colour (like real teams)
function helmetColor(team) {
  return brightness(team.primary) < brightness(team.secondary) ? team.primary : team.secondary;
}
function pantsColor(team) {
  return helmetColor(team);
}
// The colour of the stripes: the other main colour, and a thin accent
function stripeColor(team) {
  return team.secondary;
}

// ---------------------------------------------------------------------
//  NAMES AND NUMBERS: one picture ("atlas") for all players
// ---------------------------------------------------------------------
// Each player gets one cell of CELL_W x CELL_H pixels:
//   left 3/4:           the back (name across the shoulders, big number)
//   right 1/4, top:     the team crest for the chest (a badge with the
//                       team's code; a loaded logo can replace it later)
//   right 1/4, bottom:  the shoulder number
function plateMaterial() {
  if (modelCache.plate) return modelCache.plate.material;
  const canvas = document.createElement('canvas');
  canvas.width = MODEL.CELL_W * MODEL.ATLAS_COLS;
  canvas.height = MODEL.CELL_H * MODEL.ATLAS_ROWS;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map: texture, alphaTest: 0.4, roughness: 0.75, envMapIntensity: 0.6,
    polygonOffset: true, polygonOffsetFactor: -2,   // drawn just in front of the jersey, no flicker
  });
  // Each copy (instance) reads its own cell of the picture
  material.onBeforeCompile = function (shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aCell + vMapUv * vec2(' +
        (1 / MODEL.ATLAS_COLS).toFixed(4) + ', ' + (1 / MODEL.ATLAS_ROWS).toFixed(4) + ');');
  };
  material.customProgramCacheKey = function () { return 'player-plates'; };
  material.userData.noMirror = true;
  material.userData.noShadow = true;
  modelCache.plate = { material: material, canvas: canvas, texture: texture, who: [] };   // who[i] = the player in cell i
  return material;
}

// Where cell number i starts in the picture (as 0..1 picture coordinates)
function cellOffset(i) {
  const col = i % MODEL.ATLAS_COLS;
  const row = Math.floor(i / MODEL.ATLAS_COLS);
  return [col / MODEL.ATLAS_COLS, 1 - (row + 1) / MODEL.ATLAS_ROWS];
}

// After a line change: paint only the cells with another player in them,
// and send only those to the graphics card. (Sending the whole picture
// took a moment, dozens of times per match.) At most 3 per frame: when
// everybody changes at once it is still done within a tenth of a second.
// list = [[cell, team, player], ...]. Returns true when all of them are right.
let cellPatch = null;   // a small spare canvas, one cell big
function repaintPlayerCells(list) {
  plateMaterial();
  const plate = modelCache.plate;
  const wrong = list.filter(function (c) { return plate.who[c[0]] !== cellOwner(c[1], c[2]); });
  if (!wrong.length) return true;
  const changed = wrong.slice(0, 3);
  const W = MODEL.CELL_W;
  const H = MODEL.CELL_H;
  if (!cellPatch) {
    cellPatch = document.createElement('canvas');
    cellPatch.width = W;
    cellPatch.height = H;
  }
  const c = cellPatch.getContext('2d');
  const version = plate.texture.version;
  changed.forEach(function (one, k) {
    const i = one[0];
    paintPlayerCell(i, one[1], one[2]);
    const x = (i % MODEL.ATLAS_COLS) * W;
    const y = Math.floor(i / MODEL.ATLAS_COLS) * H;
    c.clearRect(0, 0, W, H);
    c.drawImage(plate.canvas, x, y, W, H, 0, 0, W, H);
    plate.texture.version = version;                              // (not the whole picture again)
    plate.texture.generateMipmaps = k === changed.length - 1;     // (the smaller copies: once, at the end)
    // The graphics card counts rows from the bottom
    NHL.r3d.renderer.copyTextureToTexture(new THREE.Vector2(x, plate.canvas.height - y - H), { image: cellPatch }, plate.texture);
  });
  return changed.length === wrong.length;
}
function cellOwner(team, player) {
  return team.code + (player ? player.number + player.name : '');
}

// Paint one player's cell
function paintPlayerCell(i, team, player) {
  plateMaterial();
  modelCache.plate.who[i] = cellOwner(team, player);
  const W = MODEL.CELL_W;
  const H = MODEL.CELL_H;
  const p = modelCache.plate.canvas.getContext('2d');
  const x0 = (i % MODEL.ATLAS_COLS) * W;
  const y0 = Math.floor(i / MODEL.ATLAS_COLS) * H;
  p.save();
  p.translate(x0, y0);
  p.clearRect(0, 0, W, H);
  const darkJersey = brightness(team.primary) < 0.35;
  const fill = darkJersey ? '#ffffff' : team.secondary;
  const edge = team.accent.toLowerCase() === fill.toLowerCase() ? team.secondary : team.accent;
  const font = '"Arial Black", "Arial Bold", Impact, sans-serif';
  const number = player ? String(player.number) : '';
  const name = player ? player.name.toUpperCase() : '';
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.lineJoin = 'round';
  // Name, shrunk until it fits across the shoulders
  let size = 24;
  p.font = size + 'px ' + font;
  while (size > 10 && p.measureText(name).width > W * 0.7) {
    size -= 1;
    p.font = size + 'px ' + font;
  }
  p.fillStyle = fill;
  p.fillText(name, W * 0.375, 18);
  const drawNumber = function (x, y, px) {
    p.font = px + 'px ' + font;
    p.lineWidth = Math.max(3, px / 9);
    p.strokeStyle = edge;
    p.strokeText(number, x, y);
    p.fillStyle = fill;
    p.fillText(number, x, y);
  };
  drawNumber(W * 0.375, 78, 76);           // back number
  drawNumber(W * 0.875, H * 0.75 + 2, 40); // shoulder number
  // Crest: the team's logo (Custom Content, ui/logos.js) or a round
  // badge with the team's code
  const cx = W * 0.875;
  const cy = H * 0.25;
  const logo = typeof teamLogo === 'function' ? teamLogo(team.code) : null;
  if (logo) {
    drawLogoInCircle(p, logo, cx, cy, 29);
    p.restore();
    modelCache.plate.texture.needsUpdate = true;
    return;
  }
  p.beginPath();
  p.arc(cx, cy, 27, 0, Math.PI * 2);
  p.fillStyle = edge;
  p.fill();
  p.beginPath();
  p.arc(cx, cy, 23, 0, Math.PI * 2);
  p.fillStyle = team.secondary.toLowerCase() === team.primary.toLowerCase() ? '#ffffff' : team.secondary;
  p.fill();
  p.font = '17px ' + font;
  p.fillStyle = team.primary;
  p.fillText(team.code, cx, cy + 1);
  p.restore();
  modelCache.plate.texture.needsUpdate = true;
}

// A curved card that hugs a lathe surface (so names don't poke out of
// a round back). angle0/angle1 run around the body (0 = the front, +x;
// PI = the back), y0/y1 up the body. u0..u1, v0..v1: the part of the cell.
function curvedCard(profile, sx, sz, angle0, angle1, y0, y1, u0, u1, v0, v1, lift, out) {
  const cols = 6;
  const rows = 4;
  const base = out.positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const a = angle0 + (angle1 - angle0) * (c / cols);
      const y = y0 + (y1 - y0) * (r / rows);
      const rad = profileRadius(profile, y) + lift;
      const x = Math.cos(a) * rad * sx;
      const z = Math.sin(a) * rad * sz;
      out.positions.push(x, y, z);
      const n = new THREE.Vector3(Math.cos(a) / sx, 0, Math.sin(a) / sz).normalize();
      out.normals.push(n.x, n.y, n.z);
      out.uvs.push(u0 + (u1 - u0) * (c / cols), v0 + (v1 - v0) * (r / rows));
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = base + r * (cols + 1) + c;
      const j = i + cols + 1;
      out.indices.push(i, i + 1, j, i + 1, j + 1, j);   // facing outward
    }
  }
}

// A card on a squashed ball (the shoulder caps): centre, radius, the
// side it faces (+1 = right, +z; -1 = left, -z)
function shoulderCard(centre, radius, scale, side, u0, u1, v0, v1, out) {
  const cols = 4;
  const rows = 4;
  const base = out.positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      // seen from the right (+z) the picture's left is -x; from the left it is +x
      const a = (c / cols - 0.5) * 1.1 * side;
      const e = (r / rows - 0.5) * 0.95 - 0.35;
      const dx = Math.sin(a) * Math.cos(e);
      const dy = Math.sin(e);
      const dz = Math.cos(a) * Math.cos(e) * side;
      out.positions.push(centre[0] + dx * radius * scale[0], centre[1] + dy * radius * scale[1], centre[2] + dz * radius * scale[2]);
      const n = new THREE.Vector3(dx / scale[0], dy / scale[1], dz / scale[2]).normalize();
      out.normals.push(n.x, n.y, n.z);
      out.uvs.push(u0 + (u1 - u0) * (c / cols), v0 + (v1 - v0) * (r / rows));
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = base + r * (cols + 1) + c;
      const j = i + cols + 1;
      out.indices.push(i, i + 1, j, i + 1, j + 1, j);   // facing outward
    }
  }
}

// A small card on the back of the helmet (facing -x, the way the
// player's back faces) for the helmet number: in the head's own space
function helmetCard(centre, radius, scale, u0, u1, v0, v1, out) {
  const cols = 4;
  const rows = 3;
  const base = out.positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols - 0.5) * 0.9;          // left (-z) to right (+z), seen from behind
      const e = (r / rows) * 0.55 - 0.12;         // from a little under the widest part, up
      const dx = -Math.cos(a) * Math.cos(e);
      const dy = Math.sin(e);
      const dz = Math.sin(a) * Math.cos(e);
      out.positions.push(centre[0] + dx * radius * scale[0], centre[1] + dy * radius * scale[1], centre[2] + dz * radius * scale[2]);
      const n = new THREE.Vector3(dx / scale[0], dy / scale[1], dz / scale[2]).normalize();
      out.normals.push(n.x, n.y, n.z);
      out.uvs.push(u0 + (u1 - u0) * (c / cols), v0 + (v1 - v0) * (r / rows));
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = base + r * (cols + 1) + c;
      const j = i + cols + 1;
      out.indices.push(i, i + 1, j, i + 1, j + 1, j);   // facing outward (backward)
    }
  }
}

// The plate shape (back, chest crest, shoulders), shared by all skaters
// (or all goalies). Its picture coordinates cover ONE cell; each player's
// copy is moved to its own cell by the plate material.
function plateGeometry(kind) {
  if (modelCache.plateGeometries[kind]) return modelCache.plateGeometries[kind];
  const out = { positions: [], normals: [], uvs: [], indices: [] };
  if (kind === 'helmet') {
    // the shoulder-number part of the cell (u 0.75..1, bottom half) on the helmet's back
    helmetCard([-0.01, 0.115, 0], 0.128 + 0.004, [1.12, 1, 0.98], 0.75, 1, 0, 0.5, out);
    return finishPlateGeometry(kind, out);
  }
  const goalie = kind === 'goalie';
  const prof = goalie ? GOALIE_TORSO_PROFILE : TORSO_PROFILE;
  const sx = MODEL.FRONT_BACK * (goalie ? 1.05 : 1);
  // Back: name across the shoulders and the big number (u 0..0.75)
  // (the picture's left is the player's left: -z, seen from behind)
  curvedCard(prof, sx, 1, Math.PI + 0.72, Math.PI - 0.72, goalie ? 0.1 : 0.08, goalie ? 0.5 : 0.5, 0, 0.75, 0, 1, 0.008, out);
  // Chest crest (u 0.75..1, top half of the cell)
  curvedCard(prof, sx, 1, 0.42, -0.42, goalie ? 0.2 : 0.2, goalie ? 0.42 : 0.42, 0.75, 1, 0.5, 1, 0.008, out);
  if (!goalie) {
    // Shoulder numbers (u 0.75..1, bottom half)
    for (const side of [-1, 1]) {
      shoulderCard([0, SHOULDER_CAP.y, side * SHOULDER_CAP.z], SHOULDER_CAP.r + 0.006, SHOULDER_CAP.scale, side, 0.75, 1, 0, 0.5, out);
    }
  }
  return finishPlateGeometry(kind, out);
}

function finishPlateGeometry(kind, out) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(out.uvs, 2));
  geo.setIndex(out.indices);
  geo.computeBoundingSphere();
  geo.userData.shared = true;
  modelCache.plateGeometries[kind] = geo;
  return geo;
}

// A name plate slot for player cell number "cell"
function makePlate(kind, cell) {
  const slot = mesh(plateGeometry(kind), plateMaterial());
  slot.userData.cell = cellOffset(cell);
  return slot;
}

// ---------------------------------------------------------------------
//  SKATER SHAPES
// ---------------------------------------------------------------------
// The jersey's outline (height above the torso joint, radius): loose at
// the hem, narrower at the waist, wide over the shoulder pads.
// A "V": loose at the hem, in at the waist, broad over the chest and
// shoulder pads.
const TORSO_PROFILE = [
  [-0.17, 0.24], [-0.06, 0.228], [0.06, 0.218], [0.2, 0.245], [0.33, 0.283],
  [0.43, 0.305], [0.5, 0.298], [0.56, 0.248], [0.6, 0.17], [0.625, 0.1],
];
// The padded shoulder caps (on the torso; the arm has its own round top too)
const SHOULDER_CAP = { y: 0.475, z: 0.245, r: 0.122, scale: [1.08, 0.8, 0.94] };

function torsoGeometry(team) {
  return teamGeometry(team, 'torso', function () {
    const P = team.primary;
    const S = stripeColor(team);
    const A = team.accent;
    const opts = { scale: [MODEL.FRONT_BACK, 1, 1], segments: 22 };
    const parts = latheBands(TORSO_PROFILE, [
      [-0.17, -0.12, P],
      [-0.12, -0.06, S],       // hem stripes
      [-0.06, -0.045, A],
      [-0.045, -0.025, S],
      [-0.025, 0.6, P],
      [0.6, 0.625, S],         // collar
    ], opts);
    // Shoulder pads under the jersey: the broad, rounded shoulders
    for (const side of [-1, 1]) {
      parts.push({ geo: new THREE.SphereGeometry(SHOULDER_CAP.r, 16, 12), color: P, pos: [0, SHOULDER_CAP.y, side * SHOULDER_CAP.z], scale: SHOULDER_CAP.scale });
    }
    // A little lace-up "V" collar at the front (the neck is part of the head: skin tones vary)
    parts.push({ geo: new THREE.BoxGeometry(0.02, 0.07, 0.06), color: S, pos: [0.105, 0.585, 0], rot: [0, 0, -0.5] });
    return parts;
  });
}

function pantsGeometry(team) {
  return teamGeometry(team, 'pants', function () {
    const C = pantsColor(team);
    const prof = [[-0.2, 0.215], [-0.1, 0.245], [0.02, 0.25], [0.12, 0.225], [0.16, 0.2]];
    const parts = latheBands(prof, [[-0.2, 0.16, C]], { scale: [0.74, 1, 1], segments: 18, shine: 0.3 });
    // A belt line of the jersey colour peeking out at the top
    return parts;
  });
}

// Pant leg (hip to just above the knee) and the sock over the shin guard
function legGeometries(team) {
  const thigh = teamGeometry(team, 'thigh', function () {
    const C = pantsColor(team);
    const S = stripeColor(team);
    const prof = [[-0.42, 0.088], [-0.37, 0.1], [-0.33, 0.138], [-0.2, 0.148], [-0.05, 0.15], [0.05, 0.14]];
    return latheBands(prof, [
      [-0.42, -0.36, team.primary],      // the top of the sock (under the pants)
      [-0.36, -0.3, C],
      [-0.3, -0.265, S],                 // a stripe near the bottom of the pant leg
      [-0.265, 0.05, C],
    ], { segments: 16, shine: 0.3, scale: [1, 1, 0.92] });
  });
  const shin = teamGeometry(team, 'shin', function () {
    const P = team.primary;
    const S = stripeColor(team);
    const A = team.accent;
    // the knee pad of the shin guard bulges the sock a little
    const prof = [[-0.41, 0.06], [-0.36, 0.068], [-0.22, 0.08], [-0.08, 0.092], [0.0, 0.1], [0.04, 0.094]];
    return latheBands(prof, [
      [-0.41, -0.3, P],
      [-0.3, -0.26, S],        // sock stripes
      [-0.26, -0.245, A],
      [-0.245, -0.205, S],
      [-0.205, 0.04, P],
    ], { segments: 14, scale: [1.05, 1, 0.95] });
  });
  // The skate, in the ankle group (the ankle is at 0; the ice is at -ANKLE_Y)
  const skate = teamGeometry(team, 'skate', function () {
    const I = -MODEL.ANKLE_Y;
    return [
      // boot: a long rounded shape, toe in front (+x)
      pill(0.058, 0.17, SKATE_BOOT, [0.045, I + 0.075, 0], [0, 0, Math.PI / 2], [1.15, 1, 0.82], 0.55),
      // ankle cuff and tongue
      { geo: new THREE.CylinderGeometry(0.068, 0.062, 0.11, 12), color: SKATE_BOOT, pos: [-0.005, I + 0.15, 0], shine: 0.55 },
      { geo: new THREE.BoxGeometry(0.03, 0.1, 0.07), color: '#2a2d30', pos: [0.06, I + 0.16, 0], rot: [0, 0, -0.25], shine: 0.4 },
      // tendon guard at the back
      { geo: new THREE.BoxGeometry(0.03, 0.1, 0.045), color: SKATE_BOOT, pos: [-0.075, I + 0.2, 0], rot: [0, 0, 0.25], shine: 0.55 },
      // white blade holder (two posts and a bar) and the steel blade
      { geo: new THREE.BoxGeometry(0.29, 0.022, 0.028), color: HOLDER, pos: [0.045, I + 0.026, 0], shine: 0.5 },
      { geo: new THREE.CylinderGeometry(0.02, 0.028, 0.04, 8), color: HOLDER, pos: [-0.06, I + 0.045, 0], shine: 0.5 },
      { geo: new THREE.CylinderGeometry(0.02, 0.028, 0.04, 8), color: HOLDER, pos: [0.15, I + 0.045, 0], shine: 0.5 },
      { geo: new THREE.BoxGeometry(0.31, 0.016, 0.006), color: SKATE_STEEL, pos: [0.045, I + 0.008, 0], shine: 1 },
      { geo: new THREE.CylinderGeometry(0.016, 0.016, 0.006, 10), color: SKATE_STEEL, pos: [0.2, I + 0.014, 0], rot: [Math.PI / 2, 0, 0], shine: 1 },
    ];
  });
  return { thigh: thigh, shin: shin, skate: skate };
}

function makeLeg(geos, side, hipZ, thighLen, shinLen) {
  const leg = new THREE.Group();
  leg.position.set(0, 0, side * hipZ);
  leg.add(mesh(geos.thigh));
  const knee = new THREE.Group();
  knee.position.y = -thighLen;
  knee.add(mesh(geos.shin));
  leg.add(knee);
  leg.userData.knee = knee;
  if (geos.skate) {
    const ankle = new THREE.Group();
    ankle.position.y = -shinLen;
    ankle.add(mesh(geos.skate));
    knee.add(ankle);
    leg.userData.ankle = ankle;
  }
  return leg;
}

// The two arm parts. Each is built along +y from its joint (0) to the
// next joint (its length); animate.js points them from joint to joint.
function armGeometries(team) {
  const upper = teamGeometry(team, 'upperArm', function () {
    const P = team.primary;
    const L = MODEL.UPPER_ARM;
    // the jersey sleeve: baggy, wider than the arm, tapering to the elbow,
    // where the elbow pad under it makes a round bulge
    const prof = [[-0.02, 0.06], [0.01, 0.094], [0.07, 0.092], [0.17, 0.082], [0.235, 0.077], [L - 0.02, 0.086], [L + 0.02, 0.088], [L + 0.05, 0.07]];
    const parts = latheBands(prof, [[-0.02, L + 0.05, P]], { segments: 14, scale: [1, 1, 0.92] });
    // the round top of the arm (deltoid + shoulder pad), moving with the arm,
    // so the shoulder stays round when the arm goes up or forward
    parts.push({ geo: new THREE.SphereGeometry(0.1, 14, 10), color: P, pos: [0, 0.035, 0], scale: [1.05, 0.95, 1] });
    return parts;
  });
  const fore = teamGeometry(team, 'forearm', function () {
    const P = team.primary;
    const S = stripeColor(team);
    const A = team.accent;
    const G = pantsColor(team);
    const L = MODEL.FOREARM;
    // sleeve (wide at the elbow pad, narrowing to the wrist, a little flare
    // at its end), then the glove's padded cuff, flared and taller
    const prof = [[0, 0.084], [0.04, 0.08], [0.1, 0.072], [0.14, 0.066], [0.152, 0.07], [0.158, 0.064],
      [0.162, 0.074], [0.2, 0.079], [0.238, 0.08], [0.255, 0.064]];
    const parts = latheBands(prof, [
      [0, 0.025, P],
      [0.025, 0.06, S],          // sleeve stripes, near the elbow like real jerseys
      [0.06, 0.072, A],
      [0.072, 0.1, S],
      [0.1, 0.158, P],
      [0.158, 0.238, G],         // the padded glove cuff
      [0.238, 0.255, shadeHex(G, 0.8)],
    ], { segments: 14 });
    // the glove: a padded fist (back of the hand), fingers rolled under, and the thumb
    parts.push({ geo: new THREE.SphereGeometry(0.066, 12, 10), color: G, pos: [0, L - 0.005, 0], scale: [1.05, 1.2, 0.92], shine: 0.4 });
    parts.push({ geo: new THREE.CapsuleGeometry(0.032, 0.06, 3, 10), color: shadeHex(G, 0.85), pos: [0.03, L + 0.035, 0], rot: [Math.PI / 2, 0, 0], shine: 0.35 });
    parts.push({ geo: new THREE.SphereGeometry(0.03, 8, 6), color: G, pos: [0.05, L - 0.02, 0], shine: 0.4 });
    return parts;
  });
  return { upper: upper, fore: fore };
}

function makeArm(geos) {
  const upper = mesh(geos.upper);
  const fore = mesh(geos.fore);
  upper.matrixAutoUpdate = true;
  fore.matrixAutoUpdate = true;
  return { upper: upper, fore: fore };
}

// The stick, in the stick group's own space: the pivot (0, 0, 0) is the
// top hand. The blade lies exactly where the game holds the puck.
function stickGeometry(team) {
  return teamGeometry(team, 'stick', function () {
    const T = MODEL.STICK_PIVOT;
    const H = MODEL.STICK_HEEL;
    const heel = [H[0] - T[0], H[1] - T[1], H[2] - T[2]];
    const len = Math.hypot(heel[0], heel[1], heel[2]);
    const butt = [-heel[0] * 0.08 / len, -heel[1] * 0.08 / len, -heel[2] * 0.08 / len];
    const reach = CONFIG.SKATER_RADIUS + CONFIG.STICK_REACH;
    return [
      tubePart(butt, heel, 0.016, STICK_WOOD, 6, 0.6),
      // knob of tape at the top
      tubePart(butt, [butt[0] * 0.2, butt[1] * 0.2, butt[2] * 0.2], 0.019, BLADE_TAPE, 6, 0),
      // Blade: from the heel toward the left (-z), lying on the ice under the
      // puck, slightly curved (two pieces)
      { geo: new THREE.BoxGeometry(0.018, 0.07, 0.18), color: BLADE_TAPE, pos: [reach - T[0] - 0.01, 0.036 - T[1], 0.02 - T[2]] },
      { geo: new THREE.BoxGeometry(0.018, 0.066, 0.14), color: BLADE_TAPE, pos: [reach - T[0] + 0.012, 0.035 - T[1], -0.13 - T[2]], rot: [0, -0.3, 0] },
    ];
  });
}

function buildSkaterModel(team, player, cell) {
  const holder = new THREE.Group();
  const turn = new THREE.Group();
  holder.add(turn);

  // Hips (pants) with the legs
  const hips = new THREE.Group();
  hips.position.y = MODEL.HIP_Y;
  turn.add(hips);
  hips.add(mesh(pantsGeometry(team)));
  const legGeos = legGeometries(team);
  const legL = makeLeg(legGeos, -1, MODEL.HIP_Z, MODEL.THIGH, MODEL.SHIN);
  const legR = makeLeg(legGeos, 1, MODEL.HIP_Z, MODEL.THIGH, MODEL.SHIN);
  hips.add(legL);
  hips.add(legR);

  // Torso: jersey with hem stripes and shoulder pads; name + numbers
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);
  torso.add(mesh(torsoGeometry(team)));
  torso.add(makePlate('skater', cell));

  // Head: face, helmet with ear pieces and a dark visor
  const head = new THREE.Group();
  head.position.set(0.025, 0.67, 0);
  torso.add(head);
  const tone = skinToneOf(player);
  head.add(mesh(teamGeometry(team, 'head' + tone, function () {
    const helmet = helmetColor(team);
    const skin = SKIN_TONES[tone];
    return [
      // neck (in the head's own space; the head sits just above the collar)
      { geo: new THREE.CylinderGeometry(0.056, 0.066, 0.12, 12), color: shadeHex(skin, 0.82), pos: [-0.015, -0.01, 0] },
      { geo: new THREE.SphereGeometry(0.1, 14, 12), color: skin, pos: [0.025, 0.09, 0], scale: [0.98, 1.12, 0.88] },
      // short hair at the back of the head, under the helmet
      { geo: new THREE.SphereGeometry(0.104, 12, 6, -Math.PI * 0.5, Math.PI, Math.PI * 0.28, Math.PI * 0.36), color: HAIR_TONES[tone], pos: [0.025, 0.09, 0], scale: [0.98, 1.12, 0.88] },
      // a generic face: jaw and chin, nose, and the visor's shadow on the cheeks
      { geo: new THREE.SphereGeometry(0.062, 12, 8), color: shadeHex(skin, 0.93), pos: [0.062, 0.035, 0], scale: [1, 0.78, 1.25] },
      { geo: new THREE.SphereGeometry(0.02, 8, 6), color: shadeHex(skin, 0.9), pos: [0.122, 0.078, 0], scale: [1, 1.5, 0.85] },
      { geo: new THREE.CylinderGeometry(0.104, 0.104, 0.028, 16, 1, true, Math.PI * 0.2, Math.PI * 0.6), color: shadeHex(skin, 0.62), pos: [0.026, 0.082, 0], scale: [0.98, 1, 0.9] },
      { geo: new THREE.SphereGeometry(0.128, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), color: helmet, pos: [-0.01, 0.115, 0], scale: [1.12, 1, 0.98], shine: 0.82 },
      // the back of the helmet comes down lower
      { geo: new THREE.SphereGeometry(0.122, 14, 10, Math.PI * 0.55, Math.PI * 0.9, Math.PI * 0.35, Math.PI * 0.4), color: helmet, pos: [-0.012, 0.11, 0], scale: [1.12, 1, 0.98], shine: 0.82 },
      // ear pieces
      { geo: new THREE.CylinderGeometry(0.04, 0.045, 0.03, 12), color: helmet, pos: [0.0, 0.07, -0.118], rot: [Math.PI / 2, 0, 0], shine: 0.82 },
      { geo: new THREE.CylinderGeometry(0.04, 0.045, 0.03, 12), color: helmet, pos: [0.0, 0.07, 0.118], rot: [Math.PI / 2, 0, 0], shine: 0.82 },
      // the visor: a curved strip of tinted glass across the eyes
      { geo: new THREE.CylinderGeometry(0.135, 0.13, 0.07, 16, 1, true, Math.PI * 0.18, Math.PI * 0.64), color: '#1d2a33', pos: [-0.005, 0.105, 0], scale: [1.12, 1, 0.98], shine: 0.93 },
      // chin strap
      { geo: new THREE.TorusGeometry(0.085, 0.008, 4, 16, Math.PI), color: '#202325', pos: [0.03, 0.06, 0], rot: [Math.PI / 2, Math.PI / 2, 0], scale: [1, 1, 1] },
    ];
  })));

  // the number on the back of the helmet (same picture cell as the shoulders)
  head.add(makePlate('helmet', cell));

  // Stick (pivots at the top hand) and the two arms
  const stick = mesh(stickGeometry(team));
  const T = MODEL.STICK_PIVOT;
  stick.position.set(T[0], T[1], T[2]);
  turn.add(stick);
  const armGeos = armGeometries(team);
  const armL = makeArm(armGeos);
  const armR = makeArm(armGeos);
  turn.add(armL.upper, armL.fore, armR.upper, armR.fore);

  holder.userData.rig = {
    kind: 'skater', turn: turn, hips: hips, legL: legL, legR: legR, torso: torso, head: head,
    stick: stick, armL: armL, armR: armR,
  };
  holder.userData.turn = turn;
  return holder;
}

// ---------------------------------------------------------------------
//  GOALIE
// ---------------------------------------------------------------------
const GOALIE_TORSO_PROFILE = [
  [-0.1, 0.3], [0.05, 0.3], [0.25, 0.32], [0.45, 0.34], [0.55, 0.3], [0.62, 0.18], [0.65, 0.1],
];

function goalieLegGeometries(team) {
  const thigh = teamGeometry(team, 'gthigh', function () {
    return [
      pill(0.12, 0.2, pantsColor(team), [0, -0.17, 0], null, [1, 1, 1]),
      // the thigh rise of the pad
      pill(0.09, 0.18, '#f4f4f4', [0.1, -0.2, 0], null, [0.9, 1, 1.15], 0.35),
    ];
  });
  const pad = teamGeometry(team, 'gpad', function () {
    const W = '#f4f4f4';
    const P = team.primary;
    const S = stripeColor(team);
    const parts = [
      // the leg pad: a tall flat block with a crisp face toward the shooter...
      { geo: new THREE.BoxGeometry(0.1, 0.6, 0.235), color: W, pos: [0.085, -0.31, 0], shine: 0.35 },
      { geo: new THREE.BoxGeometry(0.022, 0.58, 0.215), color: '#f8f8f8', pos: [0.142, -0.315, 0], shine: 0.4 },
      // ...rolled outer edges...
      pill(0.036, 0.52, '#e9ebed', [0.115, -0.31, -0.125], null, [1, 1, 1], 0.35),
      pill(0.036, 0.52, '#e9ebed', [0.115, -0.31, 0.125], null, [1, 1, 1], 0.35),
      // ...stitched channels down the face...
      { geo: new THREE.BoxGeometry(0.006, 0.5, 0.008), color: '#cdd2d6', pos: [0.154, -0.33, -0.05] },
      { geo: new THREE.BoxGeometry(0.006, 0.5, 0.008), color: '#cdd2d6', pos: [0.154, -0.33, 0.05] },
      // ...team-colour panels...
      { geo: new THREE.BoxGeometry(0.012, 0.075, 0.2), color: P, pos: [0.156, -0.16, 0] },
      { geo: new THREE.BoxGeometry(0.012, 0.04, 0.2), color: S, pos: [0.156, -0.46, 0] },
      // ...the knee stack (three padded rolls over the knee)...
      pill(0.042, 0.15, P, [0.125, 0.035, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 0.35),
      pill(0.04, 0.14, W, [0.13, -0.025, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 0.35),
      pill(0.038, 0.14, S, [0.135, -0.08, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 0.35),
      // ...and the toe bridge over the skate
      pill(0.05, 0.16, W, [0.125, -0.625, 0], [Math.PI / 2, 0, 0], [1.1, 0.9, 1], 0.35),
      // the skate under it
      pill(0.05, 0.18, SKATE_BOOT, [0.04, -0.63, 0], [0, 0, Math.PI / 2], [1.1, 1, 0.9], 0.5),
      { geo: new THREE.BoxGeometry(0.3, 0.016, 0.006), color: SKATE_STEEL, pos: [0.04, -0.69, 0], shine: 1 },
    ];
    return parts;
  });
  return { thigh: thigh, shin: pad };
}

function buildGoalieModel(team, player, cell) {
  const holder = new THREE.Group();
  const turn = new THREE.Group();
  holder.add(turn);
  const hips = new THREE.Group();
  hips.position.y = MODEL.GOALIE_HIP_Y;
  turn.add(hips);
  hips.add(mesh(teamGeometry(team, 'gpants', function () {
    const prof = [[-0.16, 0.25], [-0.05, 0.29], [0.08, 0.29], [0.14, 0.26]];
    return latheBands(prof, [[-0.16, 0.14, pantsColor(team)]], { scale: [0.75, 1, 1], segments: 16, shine: 0.3 });
  })));
  const legGeos = goalieLegGeometries(team);
  const legL = makeLeg(legGeos, -1, 0.16, 0.34, 0.5);
  const legR = makeLeg(legGeos, 1, 0.16, 0.34, 0.5);
  hips.add(legL);
  hips.add(legR);

  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);
  torso.add(mesh(teamGeometry(team, 'gtorso', function () {
    const P = team.primary;
    const S = stripeColor(team);
    const parts = latheBands(GOALIE_TORSO_PROFILE, [
      [-0.1, 0.0, P], [0.0, 0.06, S], [0.06, 0.08, team.accent], [0.08, 0.62, P], [0.62, 0.65, S],
    ], { scale: [MODEL.FRONT_BACK * 1.05, 1, 1], segments: 20 });
    // the chest protector under the jersey: a broad, flat-fronted chest
    parts.push({ geo: new THREE.SphereGeometry(0.3, 18, 12), color: P, pos: [0.05, 0.36, 0], scale: [0.62, 0.78, 1.12] });
    // big padded shoulders (floaters) and sleeves over the arm pads, reaching
    // forward to the blocker and glove, with sleeve stripes at the elbows
    for (const side of [-1, 1]) {
      parts.push({ geo: new THREE.SphereGeometry(0.17, 14, 10), color: P, pos: [0, 0.5, side * 0.31], scale: [1.05, 0.78, 0.95] });
    }
    parts.push(tubePart([0, 0.46, 0.33], [0.3, 0.22, 0.43], 0.1, P, 12));
    parts.push(tubePart([0, 0.46, -0.33], [0.3, 0.28, -0.45], 0.1, P, 12));
    parts.push({ geo: new THREE.SphereGeometry(0.095, 12, 8), color: S, pos: [0.15, 0.34, 0.39] });
    parts.push({ geo: new THREE.SphereGeometry(0.095, 12, 8), color: S, pos: [0.15, 0.37, -0.39] });
    // Blocker (right hand, +z): a flat padded board facing the shooter,
    // with a team-colour panel, and the padded hand behind it
    parts.push({ geo: new THREE.BoxGeometry(0.05, 0.37, 0.205), color: '#f4f4f4', pos: [0.38, 0.23, 0.49], shine: 0.35 });
    parts.push(pill(0.022, 0.33, '#e6e8ea', [0.385, 0.23, 0.595], null, [1, 1, 1], 0.35));
    parts.push({ geo: new THREE.BoxGeometry(0.054, 0.11, 0.185), color: P, pos: [0.382, 0.33, 0.49] });
    parts.push({ geo: new THREE.BoxGeometry(0.054, 0.03, 0.185), color: S, pos: [0.382, 0.12, 0.49] });
    parts.push(pill(0.055, 0.1, pantsColor(team), [0.32, 0.22, 0.45], null, [1, 1, 1], 0.3));
    // Catching glove (left hand, -z): a big round trapper facing the
    // shooter: rolled rim, a pocket with a T of lacing, and a cuff
    parts.push({ geo: new THREE.CylinderGeometry(0.155, 0.15, 0.07, 18), color: '#f4f4f4', pos: [0.35, 0.31, -0.5], rot: [0, 0, Math.PI / 2], scale: [1.15, 1, 1], shine: 0.35 });
    parts.push({ geo: new THREE.TorusGeometry(0.15, 0.03, 6, 22), color: '#eceef0', pos: [0.39, 0.31, -0.5], rot: [0, Math.PI / 2, 0], scale: [1.15, 1, 1], shine: 0.35 });
    parts.push({ geo: new THREE.CylinderGeometry(0.095, 0.095, 0.02, 16), color: '#dfe3e6', pos: [0.392, 0.33, -0.5], rot: [0, 0, Math.PI / 2] });
    parts.push({ geo: new THREE.BoxGeometry(0.008, 0.15, 0.01), color: '#b9bec2', pos: [0.401, 0.35, -0.5] });
    parts.push({ geo: new THREE.BoxGeometry(0.008, 0.01, 0.11), color: '#b9bec2', pos: [0.401, 0.425, -0.5] });
    parts.push({ geo: new THREE.CylinderGeometry(0.1, 0.1, 0.1, 12), color: S, pos: [0.29, 0.3, -0.5], rot: [0, 0, Math.PI / 2] });
    return parts;
  })));
  torso.add(makePlate('goalie', cell));

  const head = new THREE.Group();
  head.position.set(0.02, 0.62, 0);
  torso.add(head);
  head.add(mesh(teamGeometry(team, 'ghead', function () {
    return [
      { geo: new THREE.SphereGeometry(0.155, 18, 14), color: '#f6f6f6', pos: [0, 0.12, 0], scale: [1.08, 1.05, 0.95], shine: 0.85 },
      { geo: new THREE.SphereGeometry(0.158, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.35), color: team.primary, pos: [0, 0.12, 0], scale: [1.08, 1.05, 0.95], shine: 0.85 },
      // the chin of the mask
      { geo: new THREE.SphereGeometry(0.09, 12, 8), color: '#f0f0f0', pos: [0.09, 0.03, 0], scale: [1, 0.8, 1.2], shine: 0.85 },
      // a stripe of the team's second colour down the middle of the mask
      { geo: new THREE.SphereGeometry(0.159, 6, 14, -0.12, 0.24, 0.1, Math.PI * 0.55), color: team.secondary, pos: [0, 0.12, 0], scale: [1.08, 1.05, 0.95], shine: 0.85 },
      // the face opening: dark (you look through the cage at the face)
      { geo: new THREE.SphereGeometry(0.1, 14, 10), color: '#121416', pos: [0.1, 0.092, 0], scale: [0.8, 0.95, 1.2] },
      // The cage: thin bars, the classic "cat-eye" style (2 across, 4 down)
      { geo: new THREE.BoxGeometry(0.01, 0.008, 0.2), color: '#a7adb2', pos: [0.185, 0.12, 0], shine: 1 },
      { geo: new THREE.BoxGeometry(0.01, 0.008, 0.17), color: '#a7adb2', pos: [0.183, 0.065, 0], shine: 1 },
      { geo: new THREE.BoxGeometry(0.008, 0.15, 0.007), color: '#a7adb2', pos: [0.186, 0.09, 0.022], shine: 1 },
      { geo: new THREE.BoxGeometry(0.008, 0.15, 0.007), color: '#a7adb2', pos: [0.186, 0.09, -0.022], shine: 1 },
      { geo: new THREE.BoxGeometry(0.008, 0.13, 0.007), color: '#a7adb2', pos: [0.176, 0.09, 0.07], shine: 1 },
      { geo: new THREE.BoxGeometry(0.008, 0.13, 0.007), color: '#a7adb2', pos: [0.176, 0.09, -0.07], shine: 1 },
    ];
  })));

  // Goalie stick: from the blocker down to a wide paddle on the ice in front of the pads
  const stick = mesh(teamGeometry(team, 'gstick', function () {
    return [
      tubePart([0, 0, 0], [0.12, -0.45, -0.2], 0.018, STICK_WOOD, 6),
      { geo: new THREE.BoxGeometry(0.04, 0.3, 0.09), color: STICK_WOOD, pos: [0.13, -0.58, -0.22], rot: [0.45, 0, 0] },
      { geo: new THREE.BoxGeometry(0.03, 0.075, 0.46), color: BLADE_TAPE, pos: [0.15, -0.7, -0.34] },
    ];
  }));
  stick.position.set(0.48, 0.72, 0.47);
  turn.add(stick);

  holder.userData.rig = { kind: 'goalie', turn: turn, hips: hips, legL: legL, legR: legR, torso: torso, head: head, stick: stick };
  holder.userData.turn = turn;
  return holder;
}

// Throw away the cached shapes of teams that are not playing now (the
// team-select preview can show many teams; this keeps the graphics
// card's memory small). They are made again if that team comes back.
function pruneModelCache(teams) {
  const keep = teams.filter(Boolean).map(function (t) { return t.code + t.primary + t.secondary + t.accent + '|'; });
  for (const key of Object.keys(modelCache.geometries)) {
    if (keep.some(function (k) { return key.indexOf(k) === 0; })) continue;
    modelCache.geometries[key].dispose();
    delete modelCache.geometries[key];
  }
}

// Nothing belongs to one player any more (names share one picture and
// shapes are shared), so there is nothing to throw away. Kept so older
// callers still work.
function disposeModel(holder) {
  return holder;
}
