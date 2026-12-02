// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/models.js
// =====================================================================
//  What this file does:
//    Builds the 3D PLAYER MODELS out of simple shapes (boxes, tubes,
//    balls). No model files are needed: everything is made by code.
//
//    A SKATER has: skates, socks, pants, a jersey in the team colours
//    with a stripe in the second colour, shoulders, arms with gloves, a
//    helmet with a visor, a stick, and the player's NAME + NUMBER on the
//    back (plus the number on the chest), from roster.js.
//    A GOALIE has: big white leg pads, a chest protector, a blocker, a
//    catching glove, a white mask with a cage, a goalie stick, and the
//    name + number on the back.
//
//  THE MOVING PARTS (a "rig")
//    Each model is a family tree of groups, so animate.js can bend it:
//      holder            moves on the ice (the game's x / y)
//        turn            turns to face where the player faces
//          hips          goes up and down (crouch), holds the pants
//            legL, legR  hip joints: thigh, then a knee group with the
//              knee        shin + skate (or the goalie's pad)
//            torso       leans forward, twists; holds jersey, head, name
//              head
//          stick         pivots at the top hand (shots swing it)
//          armL, armR    tubes stretched every frame from the shoulder
//                        to the hand on the stick (animate.js)
//    The model faces +x, its LEFT side is -z (see scene.js: game y = 3D z).
//
//  KEEPING IT FAST
//    - Each body part (say, the jersey with its stripe and shoulders) is
//      ONE shape: the small shapes are glued together ("merged") and
//      coloured with vertex colours.
//    - Body-part shapes are made once per team and shared by its players.
//      The rig only holds empty "slots" (where each part is); players.js
//      then draws every copy of the same part in ONE go ("instancing"),
//      so 12 players cost about 20 draw calls instead of 140.
//    - ONE material is shared by every body part of every player.
//    - Each player has exactly ONE small picture (texture) for the name
//      and number.
//
//  MATERIALS
//    Each small shape has a "shine" number that the shared material
//    reads: 0 = cloth (the jersey, socks, pants: soft and matte),
//    0.5 = plastic or leather (gloves, skate boots), 0.8 = glossy
//    helmet, 0.93 = visor, 1 = steel (skate blades, the goalie's cage).
//    Very dark colours are lifted a little (real black cloth still
//    reflects some light), so an all-black kit shows its shape.
//
//  Provides: MODEL (sizes), mergeParts, buildSkaterModel,
//            buildGoalieModel, makeNameTexture, disposeModel,
//            modelCache
//  Needs:    THREE, COLORS, CONFIG
// =====================================================================

'use strict';

// Sizes in metres. A real player is about 1.85 m tall on skates.
const MODEL = {
  HIP_Y: 0.92,          // hip joint height when standing up
  THIGH: 0.40,          // hip to knee
  SHIN: 0.40,           // knee to ankle
  ANKLE_Y: 0.12,        // the ankle is this high above the ice (skate boot + blade)
  TORSO_H: 0.56,        // jersey height
  SHOULDER_Y: 0.50,     // shoulders, measured from the bottom of the torso
  SHOULDER_Z: 0.24,     // half the shoulder width
  STICK_PIVOT: [0.18, 0.95, 0.2],   // the top hand on the stick (in the "turn" group)
  STICK_HEEL: [1.08, 0.05, 0.06],   // where the shaft meets the blade
  BOTTOM_HAND: 0.38,    // the lower hand sits this far down the shaft (0 = top hand, 1 = heel)
  GOALIE_HIP_Y: 0.68,   // goalies stand in a crouch
  NAME_TEXTURE_W: 256,  // name/number picture size (pixels)
  NAME_TEXTURE_H: 128,
};

const modelCache = {
  material: null,       // the one shared body material (vertex colours)
  geometries: {},       // shared body-part shapes, by team + part
  armGeometry: null,    // a unit tube, stretched for every arm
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
// parts: [{ geo, color, pos: [x, y, z], rot: [x, y, z], scale: [x, y, z] }]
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
const STICK_WOOD = '#2b2622';
const BLADE_TAPE = '#f2f2f2';
const SKATE_BOOT = '#151515';
const SKATE_STEEL = '#c9d1d6';

// How bright a colour looks (0 = black, 1 = white)
function brightness(hex) {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

// The helmet and pants colour: the team's darker colour (like real teams)
function helmetColor(team) {
  return brightness(team.primary) < brightness(team.secondary) ? team.primary : team.secondary;
}
function pantsColor(team) {
  return helmetColor(team);
}

// ---------------------------------------------------------------------
//  THE NAME + NUMBER PICTURE (one per player)
// ---------------------------------------------------------------------
// Left 3/4 of the picture: the back (name across the shoulders, big
// number). Right 1/4: the small chest number.
function makeNameTexture(team, player) {
  const W = MODEL.NAME_TEXTURE_W;
  const H = MODEL.NAME_TEXTURE_H;
  const picture = document.createElement('canvas');
  picture.width = W;
  picture.height = H;
  const p = picture.getContext('2d');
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
  let size = 26;
  p.font = size + 'px ' + font;
  while (size > 10 && p.measureText(name).width > W * 0.72) {
    size -= 1;
    p.font = size + 'px ' + font;
  }
  p.fillStyle = fill;
  p.fillText(name, W * 0.375, 20);
  // Big back number with an outline
  const drawNumber = function (x, y, px) {
    p.font = px + 'px ' + font;
    p.lineWidth = Math.max(3, px / 9);
    p.strokeStyle = edge;
    p.strokeText(number, x, y);
    p.fillStyle = fill;
    p.fillText(number, x, y);
  };
  drawNumber(W * 0.375, 80, 74);
  drawNumber(W * 0.875, 64, 44);   // chest number
  const texture = new THREE.CanvasTexture(picture);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Two flat cards (back and chest) that show the name picture.
// back: { x, y, w, h } on the back of the torso; chest the same at the front.
function makeNamePlate(team, player, back, chest) {
  const positions = [];
  const uvs = [];
  const normals = [];
  const card = function (x, yMid, zMid, w, h, facing, u0, u1) {
    // A rectangle standing upright, facing along -x (back) or +x (chest)
    const z0 = zMid - w / 2;
    const z1 = zMid + w / 2;
    const y0 = yMid - h / 2;
    const y1 = yMid + h / 2;
    // Seen from behind (looking along +x), +z is on the viewer's RIGHT;
    // seen from the front (looking along -x), +z is on the viewer's LEFT.
    const left = facing < 0 ? z0 : z1;
    const right = facing < 0 ? z1 : z0;
    const corners = [[x, y0, left, u0, 0], [x, y0, right, u1, 0], [x, y1, right, u1, 1], [x, y1, left, u0, 1]];
    for (const tri of [[0, 1, 2], [0, 2, 3]]) {
      for (const k of tri) {
        const c = corners[k];
        positions.push(c[0], c[1], c[2]);
        uvs.push(c[3], c[4]);
        normals.push(facing, 0, 0);
      }
    }
  };
  card(back.x, back.y, 0, back.w, back.h, -1, 0, 0.75);
  card(chest.x, chest.y, chest.z, chest.w, chest.h, 1, 0.75, 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const material = new THREE.MeshStandardMaterial({
    map: makeNameTexture(team, player), transparent: true, alphaTest: 0.35, roughness: 0.7,
    polygonOffset: true, polygonOffsetFactor: -2,   // drawn just in front of the jersey, no flicker
  });
  const plate = new THREE.Mesh(geo, material);
  plate.userData.ownMaterial = true;   // this player's own: thrown away with the player
  return plate;
}

// ---------------------------------------------------------------------
//  SKATER
// ---------------------------------------------------------------------
function legGeometries(team) {
  const thigh = teamGeometry(team, 'thigh', function () {
    return [
      { geo: new THREE.CylinderGeometry(0.105, 0.085, MODEL.THIGH, 12), color: pantsColor(team), pos: [0, -MODEL.THIGH / 2, 0], shine: 0.25 },
    ];
  });
  const shin = teamGeometry(team, 'shin', function () {
    const sock = new THREE.CylinderGeometry(0.08, 0.066, MODEL.SHIN, 12);
    return [
      { geo: sock, color: team.primary, pos: [0, -MODEL.SHIN / 2, 0] },
      { geo: new THREE.CylinderGeometry(0.083, 0.08, 0.07, 12), color: team.secondary, pos: [0, -MODEL.SHIN * 0.35, 0] },
      { geo: new THREE.CylinderGeometry(0.084, 0.081, 0.03, 12), color: team.accent, pos: [0, -MODEL.SHIN * 0.35 - 0.05, 0] },
      // Skate: boot (rounded toe), tongue, and the steel blade on its holder
      { geo: new THREE.BoxGeometry(0.24, 0.12, 0.1), color: SKATE_BOOT, pos: [0.03, -MODEL.SHIN - 0.02, 0], shine: 0.55 },
      { geo: new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), color: SKATE_BOOT, pos: [0.15, -MODEL.SHIN - 0.03, 0], rot: [Math.PI / 2, 0, 0], shine: 0.55 },
      { geo: new THREE.BoxGeometry(0.05, 0.12, 0.07), color: '#e9edf0', pos: [0.1, -MODEL.SHIN + 0.06, 0], shine: 0.4 },
      { geo: new THREE.BoxGeometry(0.3, 0.035, 0.03), color: '#f2f2f2', pos: [0.06, -MODEL.SHIN - 0.095, 0], shine: 0.5 },
      { geo: new THREE.BoxGeometry(0.33, 0.03, 0.012), color: SKATE_STEEL, pos: [0.06, -MODEL.SHIN - 0.125, 0], shine: 1 },
    ];
  });
  return { thigh: thigh, shin: shin };
}

function makeLeg(geos, side) {
  const leg = new THREE.Group();
  leg.position.set(0, 0, side * 0.11);
  leg.add(mesh(geos.thigh));
  const knee = new THREE.Group();
  knee.position.y = -MODEL.THIGH;
  knee.add(mesh(geos.shin));
  leg.add(knee);
  leg.userData.knee = knee;
  return leg;
}

// A unit tube (1 m long along +y, starting at 0) that animate.js stretches
// from a shoulder to a hand. Shared by all arms; coloured by vertex colours
// per team (sleeve), with the glove drawn by the stick.
function armGeometry(team) {
  return teamGeometry(team, 'arm', function () {
    return [
      { geo: new THREE.CylinderGeometry(0.066, 0.056, 1, 10, 1), color: team.primary, pos: [0, 0.5, 0] },
      { geo: new THREE.CylinderGeometry(0.068, 0.068, 0.08, 10, 1), color: team.secondary, pos: [0, 0.55, 0] },
    ];
  });
}

function makeArm(team) {
  const arm = mesh(armGeometry(team));
  arm.matrixAutoUpdate = true;
  return arm;
}

// The stick, in the stick group's own space: the pivot (0, 0, 0) is the
// top hand. The blade lies exactly where the game holds the puck.
function stickGeometry(team) {
  return teamGeometry(team, 'stick', function () {
    const T = MODEL.STICK_PIVOT;
    const H = MODEL.STICK_HEEL;
    const heel = [H[0] - T[0], H[1] - T[1], H[2] - T[2]];
    const len = Math.hypot(heel[0], heel[1], heel[2]);
    const butt = [-heel[0] * 0.1 / len, -heel[1] * 0.1 / len, -heel[2] * 0.1 / len];
    const reach = CONFIG.SKATER_RADIUS + CONFIG.STICK_REACH;
    const b = MODEL.BOTTOM_HAND;
    return [
      tubePart(butt, heel, 0.017, STICK_WOOD, 6, 0.55),
      // Blade: from the heel toward the left (-z), lying on the ice under the puck
      { geo: new THREE.BoxGeometry(0.05, 0.065, 0.3), color: BLADE_TAPE, pos: [reach - T[0], 0.035 - T[1], -0.06 - T[2]] },
      // Gloves (team's second colour, with a cuff in the main colour)
      { geo: new THREE.BoxGeometry(0.13, 0.11, 0.11), color: team.secondary, pos: [0, 0, 0], shine: 0.35 },
      { geo: new THREE.BoxGeometry(0.13, 0.11, 0.11), color: team.secondary, pos: [heel[0] * b, heel[1] * b, heel[2] * b], shine: 0.35 },
      { geo: new THREE.CylinderGeometry(0.07, 0.07, 0.07, 10), color: team.primary, pos: [-0.04, 0.05, 0.03] },
    ];
  });
}

function buildSkaterModel(team, player) {
  const holder = new THREE.Group();
  const turn = new THREE.Group();
  holder.add(turn);

  // Hips (pants) with the legs
  const hips = new THREE.Group();
  hips.position.y = MODEL.HIP_Y;
  turn.add(hips);
  hips.add(mesh(teamGeometry(team, 'pants', function () {
    return [
      { geo: new THREE.CylinderGeometry(0.22, 0.2, 0.26, 12), color: pantsColor(team), pos: [0, -0.02, 0], scale: [0.7, 1, 1], shine: 0.3 },
      { geo: new THREE.CylinderGeometry(0.205, 0.205, 0.04, 12), color: team.primary, pos: [0, -0.1, 0], scale: [0.72, 1, 1], shine: 0.3 },
    ];
  })));
  const legGeos = legGeometries(team);
  const legL = makeLeg(legGeos, -1);
  const legR = makeLeg(legGeos, 1);
  hips.add(legL);
  hips.add(legR);

  // Torso: jersey, stripe near the bottom, shoulder pads, a short neck
  const torso = new THREE.Group();
  torso.position.y = 0.1;
  hips.add(torso);
  const TH = MODEL.TORSO_H;
  torso.add(mesh(teamGeometry(team, 'torso', function () {
    return [
      { geo: new THREE.CylinderGeometry(0.28, 0.23, TH, 16), color: team.primary, pos: [0, TH / 2, 0], scale: [0.72, 1, 1] },
      { geo: new THREE.CylinderGeometry(0.236, 0.236, 0.07, 16), color: team.secondary, pos: [0, 0.1, 0], scale: [0.74, 1, 1] },
      { geo: new THREE.CylinderGeometry(0.24, 0.24, 0.025, 16), color: team.accent, pos: [0, 0.155, 0], scale: [0.74, 1, 1] },
      { geo: new THREE.SphereGeometry(0.15, 12, 8), color: team.primary, pos: [0, MODEL.SHOULDER_Y, -MODEL.SHOULDER_Z], scale: [1, 0.7, 1] },
      { geo: new THREE.SphereGeometry(0.15, 12, 8), color: team.primary, pos: [0, MODEL.SHOULDER_Y, MODEL.SHOULDER_Z], scale: [1, 0.7, 1] },
      // collar in the second colour
      { geo: new THREE.CylinderGeometry(0.085, 0.1, 0.05, 12), color: team.secondary, pos: [0.01, TH - 0.005, 0] },
      { geo: new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), color: SKIN, pos: [0.01, TH + 0.03, 0] },
    ];
  })));
  // Name + number: on the back, and the number on the chest
  torso.add(makeNamePlate(team, player,
    { x: -0.205, y: 0.36, w: 0.42, h: 0.3 },
    { x: 0.205, y: 0.33, z: -0.1, w: 0.12, h: 0.13 }));

  // Head: face, helmet with a dark visor
  const head = new THREE.Group();
  head.position.set(0.02, TH + 0.07, 0);
  torso.add(head);
  head.add(mesh(teamGeometry(team, 'head', function () {
    const helmet = helmetColor(team);
    return [
      { geo: new THREE.SphereGeometry(0.105, 14, 10), color: SKIN, pos: [0.02, 0.1, 0] },
      { geo: new THREE.SphereGeometry(0.135, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), color: helmet, pos: [-0.01, 0.12, 0], scale: [1.08, 1, 1], shine: 0.82 },
      // the visor: a curved strip of tinted glass across the eyes
      { geo: new THREE.CylinderGeometry(0.142, 0.142, 0.065, 14, 1, true, Math.PI * 0.2, Math.PI * 0.6), color: '#1d2a33', pos: [-0.01, 0.125, 0], scale: [1.08, 1, 1], shine: 0.93 },
      { geo: new THREE.BoxGeometry(0.05, 0.03, 0.24), color: helmet, pos: [0.0, 0.065, 0], shine: 0.82 },
    ];
  })));

  // Stick (pivots at the top hand) and the two arms
  const stick = mesh(stickGeometry(team));
  const T = MODEL.STICK_PIVOT;
  stick.position.set(T[0], T[1], T[2]);
  turn.add(stick);
  const armL = makeArm(team);
  const armR = makeArm(team);
  turn.add(armL);
  turn.add(armR);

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
function goalieLegGeometries(team) {
  const thigh = teamGeometry(team, 'gthigh', function () {
    return [
      { geo: new THREE.CylinderGeometry(0.12, 0.11, 0.36, 8), color: pantsColor(team), pos: [0, -0.18, 0] },
      { geo: new THREE.BoxGeometry(0.16, 0.3, 0.2), color: '#f4f4f4', pos: [0.1, -0.2, 0] },   // thigh rise of the pad
    ];
  });
  const pad = teamGeometry(team, 'gpad', function () {
    return [
      { geo: new THREE.BoxGeometry(0.2, 0.62, 0.28), color: '#f4f4f4', pos: [0.08, -0.31, 0], shine: 0.35 },
      { geo: new THREE.BoxGeometry(0.205, 0.07, 0.285), color: team.primary, pos: [0.08, -0.18, 0] },
      { geo: new THREE.BoxGeometry(0.205, 0.04, 0.285), color: team.secondary, pos: [0.08, -0.44, 0] },
      { geo: new THREE.BoxGeometry(0.3, 0.11, 0.11), color: SKATE_BOOT, pos: [0.04, -0.62, 0] },
    ];
  });
  return { thigh: thigh, shin: pad };
}

function buildGoalieModel(team, player) {
  const holder = new THREE.Group();
  const turn = new THREE.Group();
  holder.add(turn);
  const hips = new THREE.Group();
  hips.position.y = MODEL.GOALIE_HIP_Y;
  turn.add(hips);
  hips.add(mesh(teamGeometry(team, 'gpants', function () {
    return [{ geo: new THREE.BoxGeometry(0.34, 0.26, 0.52), color: pantsColor(team), pos: [0, 0, 0] }];
  })));
  const legGeos = goalieLegGeometries(team);
  const legL = makeLeg(legGeos, -1);
  const legR = makeLeg(legGeos, 1);
  legL.position.z = -0.16;
  legR.position.z = 0.16;
  legL.userData.knee.position.y = -0.34;
  legR.userData.knee.position.y = -0.34;
  hips.add(legL);
  hips.add(legR);

  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);
  torso.add(mesh(teamGeometry(team, 'gtorso', function () {
    return [
      // Big chest protector with a stripe, and arms reaching forward to the blocker and glove
      { geo: new THREE.BoxGeometry(0.42, 0.56, 0.66), color: team.primary, pos: [0, 0.3, 0] },
      { geo: new THREE.BoxGeometry(0.425, 0.07, 0.665), color: team.secondary, pos: [0, 0.12, 0] },
      { geo: new THREE.SphereGeometry(0.18, 8, 6), color: team.primary, pos: [0, 0.52, -0.3], scale: [1, 0.75, 1] },
      { geo: new THREE.SphereGeometry(0.18, 8, 6), color: team.primary, pos: [0, 0.52, 0.3], scale: [1, 0.75, 1] },
      tubePart([0, 0.48, 0.33], [0.3, 0.2, 0.42], 0.08, team.primary, 7),
      tubePart([0, 0.48, -0.33], [0.3, 0.26, -0.45], 0.08, team.primary, 7),
      // Blocker (right hand, +z) and catching glove (left hand, -z)
      { geo: new THREE.BoxGeometry(0.08, 0.34, 0.22), color: '#f4f4f4', pos: [0.36, 0.2, 0.47] },
      { geo: new THREE.BoxGeometry(0.085, 0.1, 0.225), color: team.primary, pos: [0.36, 0.3, 0.47] },
      { geo: new THREE.CylinderGeometry(0.17, 0.17, 0.1, 12), color: '#f4f4f4', pos: [0.34, 0.3, -0.5], rot: [0, 0, Math.PI / 2] },
      { geo: new THREE.CylinderGeometry(0.1, 0.1, 0.11, 10), color: team.secondary, pos: [0.34, 0.3, -0.5], rot: [0, 0, Math.PI / 2] },
    ];
  })));
  torso.add(makeNamePlate(team, player,
    { x: -0.215, y: 0.33, w: 0.46, h: 0.32 },
    { x: 0.215, y: 0.36, z: -0.14, w: 0.13, h: 0.14 }));

  const head = new THREE.Group();
  head.position.set(0.02, 0.6, 0);
  torso.add(head);
  head.add(mesh(teamGeometry(team, 'ghead', function () {
    return [
      { geo: new THREE.SphereGeometry(0.16, 16, 12), color: '#f6f6f6', pos: [0, 0.12, 0], shine: 0.85 },
      { geo: new THREE.SphereGeometry(0.162, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.35), color: team.primary, pos: [0, 0.12, 0], shine: 0.85 },
      // The cage: a few dark bars across the face
      { geo: new THREE.BoxGeometry(0.03, 0.16, 0.02), color: '#2a2a2a', pos: [0.15, 0.09, 0.05], shine: 1 },
      { geo: new THREE.BoxGeometry(0.03, 0.16, 0.02), color: '#2a2a2a', pos: [0.15, 0.09, -0.05], shine: 1 },
      { geo: new THREE.BoxGeometry(0.03, 0.02, 0.16), color: '#2a2a2a', pos: [0.155, 0.12, 0], shine: 1 },
      { geo: new THREE.BoxGeometry(0.03, 0.02, 0.14), color: '#2a2a2a', pos: [0.155, 0.06, 0], shine: 1 },
    ];
  })));

  // Goalie stick: from the blocker down to a wide paddle on the ice in front of the pads
  const stick = mesh(teamGeometry(team, 'gstick', function () {
    return [
      tubePart([0, 0, 0], [0.12, -0.45, -0.2], 0.018, STICK_WOOD, 6),
      { geo: new THREE.BoxGeometry(0.05, 0.3, 0.1), color: STICK_WOOD, pos: [0.13, -0.58, -0.22], rot: [0.45, 0, 0] },
      { geo: new THREE.BoxGeometry(0.06, 0.07, 0.46), color: BLADE_TAPE, pos: [0.15, -0.7, -0.34] },
    ];
  }));
  stick.position.set(0.48, 0.72, 0.47);
  turn.add(stick);

  holder.userData.rig = { kind: 'goalie', turn: turn, hips: hips, legL: legL, legR: legR, torso: torso, head: head, stick: stick };
  holder.userData.turn = turn;
  return holder;
}

// Throw away what belongs to ONE player (the name texture and its material).
// The shared shapes and the shared material stay in the cache.
function disposeModel(holder) {
  holder.traverse(function (o) {
    if (o.userData.ownMaterial && o.material) {
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
      o.geometry.dispose();
    }
  });
}
