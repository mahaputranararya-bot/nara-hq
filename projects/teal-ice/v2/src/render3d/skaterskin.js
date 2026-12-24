// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/skaterskin.js
// =====================================================================
//  What this file does:
//    Brings the NEW PLAYERS to life: skaters (skaterbody.js) and goalies
//    (goaliebody.js, goaliemoves.js). CONFIG.NEW_SKATER switches them on
//    and off; the old model (models.js) stays.
//
//    BONES
//      The new skater has the same rig as the old one (hips, legs, torso,
//      head, stick, arms), so animate.js moves him without knowing he is
//      new. This file reads where the rig's joints ended up, works out 25
//      BONES from them, and the graphics card bends the one-piece body
//      along those bones ("skinning").
//      Only the arms get a second look: the hands take the direction of
//      the stick, and the elbow is placed again so the wrist fits.
//
//    ONE PICTURE FOR ALL BONES
//      The bones of all players go into one small picture (a "bone
//      texture"), one row per player. That way ALL new skaters are drawn
//      in one go for each size of net (close, mid, far away).
//
//    COLOURS
//      A second small picture (the "kit" picture) has one row per player:
//      shirt, stripes, pants, helmet, gloves, skin, hair, face. The name
//      and numbers come from the same atlas as before (models.js) and are
//      printed right into the cloth, so they fold with it.
//
//  Provides: SKIN3D, skins3d, wantsNewSkater, wantsNewGoalie, buildNewSkater,
//            buildSkins3d, updateSkins3d, growSkins3d, paintSkinRow, clearSkins3d,
//            putBone, putArm, startBones
//  Needs:    THREE, skaterbody.js, goaliebody.js, goaliemoves.js, skinpaint.js,
//            models.js, players.js, mirror.js
// =====================================================================

'use strict';

const SKIN3D = {
  ROWS: 32,             // as many players as the name atlas has cells
  // From how many pixels tall is a player drawn with the finer net?
  // [close, mid]; smaller than "mid" = the far net. (LOW never uses the close one.)
  // Only the ONE nearest player gets the close net: five of them made a close-up 18% slower.
  TALL: { low: [99999, 210], medium: [420, 190], high: [300, 85] },
  SLIM: 0.016,          // the shape that throws the shadows is this much slimmer (metres)
  TALLER: 0.035,        // players are up to this much taller or shorter (0.035 = 3.5%, about 6 cm)...
  WIDER: 0.05,          // ...and this much broader or slimmer. Only the picture, never the game
  // At most this many players get the "mid" net, the nearest ones (MEDIUM: a crowd in front of the camera must not get slow)
  MID_MOST: { low: 4, medium: 4, high: 12 },
  // A CROWD: this many players at least that tall (1 = the whole picture's height). Then nobody gets the close net and
  // only the nearest few the mid one: a crowd in front of the net was 18% slower than with the old models
  CROWD: { MANY: 5, TALL: 0.4, MID_MOST: { low: 2, medium: 2, high: 4 } },
  GROW: { CALM: 7, PLAY: 3 },   // so many thousandths of a second per picture for making the shapes: in the menus, and in the play
  VISOR: 0.2,           // how much of the visor you see (0..1)
  LAYER: 4,             // only the camera of HIGH's real reflection sees this layer
  NOBODY: [31],         // a row that no player uses: all its bones are zero, so nothing is seen
};

const skins3d = {
  list: [],             // [{ shape, row }] every new skater, the ones on the ice first
  onIce: 0,
  nets: {},             // the drawings { mesh, who }, by name, made when first needed (see drawSkins)
  visor: null,
  crowd: false,         // are many players very near the camera?
  glass: null,          // the visors' material
  bones: null,          // the bone picture { data, texture }
  kit: null,            // the kit picture { data, texture }
  build: [],            // [{ tall, wide }] by row: how big this player is drawn (1 = average)
  material: null,
  depth: null,
  body: [],             // the shapes, kept for the whole session: 0-2 the skater (close, mid, far), 3-5 the goalie
  growing: null,        // the shape that is being made right now, a small piece per picture
  fresh: 0,             // > 0: load every drawing on the graphics card now, not in the middle of the play
};

// CONFIG.NEW_SKATER: 'off' (the finished old game), 'one' (only the
// first player of your team), 'all' (everybody: skaters, benches and goalies)
function wantsNewSkater(index) {
  const want = CONFIG.NEW_SKATER;
  return want === 'all' || (want === 'one' && index === 0);
}
function wantsNewGoalie() { return CONFIG.NEW_SKATER === 'all'; }

// ---------------------------------------------------------------------
//  THE RIG: the same groups as the old model, without the old shapes
// ---------------------------------------------------------------------
function buildNewSkater(team, player, cell) {
  const holder = new THREE.Group();
  const turn = new THREE.Group();
  holder.add(turn);
  const hips = new THREE.Group();
  hips.position.y = MODEL.HIP_Y;
  turn.add(hips);
  const leg = function (side) {
    const one = new THREE.Group();
    one.position.set(0, 0, side * MODEL.HIP_Z);
    one.userData.knee = new THREE.Group();
    one.userData.ankle = new THREE.Group();
    hips.add(one);
    return one;
  };
  const legL = leg(-1);
  const legR = leg(1);
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);
  const head = new THREE.Group();
  head.position.set(HEAD_AT[0], HEAD_AT[1], HEAD_AT[2]);
  torso.add(head);
  const stick = mesh(newStickGeometry(team));
  stick.position.set(MODEL.STICK_PIVOT[0], MODEL.STICK_PIVOT[1], MODEL.STICK_PIVOT[2]);
  turn.add(stick);
  const arm = function () { return { upper: new THREE.Object3D(), fore: new THREE.Object3D() }; };
  holder.userData.rig = {
    kind: 'skater', turn: turn, hips: hips, legL: legL, legR: legR, torso: torso, head: head,
    stick: stick, armL: arm(), armR: arm(),
  };
  holder.userData.turn = turn;
  holder.userData.skinRow = cell;
  paintSkinRow(cell, team, player);
  return holder;
}

// The stick: a flat shaft with rounded corners, a taped grip, and a
// curved, taped blade exactly where the game holds the puck
function newStickGeometry(team) {
  return teamGeometry(team, 'stick2', function () {
    const T = MODEL.STICK_PIVOT;
    const H = MODEL.STICK_HEEL;
    const heel = new THREE.Vector3(H[0] - T[0], H[1] - T[1], H[2] - T[2]);
    const dir = heel.clone().normalize();
    const reach = CONFIG.SKATER_RADIUS + CONFIG.STICK_REACH;
    const parts = [];
    // the shaft: a rounded flat bar from a to b
    const bar = function (a, b, wide, thick, color, shine) {
      const from = dir.clone().multiplyScalar(a);
      const len = b - a;
      const s = new THREE.Shape();
      const w = wide / 2;
      const t = thick / 2;
      const c = Math.min(w, t) * 0.55;
      s.moveTo(-w + c, -t); s.lineTo(w - c, -t); s.lineTo(w, -t + c); s.lineTo(w, t - c); s.lineTo(w - c, t); s.lineTo(-w + c, t); s.lineTo(-w, t - c); s.lineTo(-w, -t + c);
      const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      const e = new THREE.Euler().setFromQuaternion(q);
      parts.push({ geo: geo, color: color, shine: shine, pos: [from.x, from.y, from.z], rot: [e.x, e.y, e.z] });
    };
    const len = heel.length();
    bar(-0.1, len, 0.034, 0.026, STICK_WOOD, 0.62);
    bar(-0.105, -0.072, 0.043, 0.037, BLADE_TAPE, 0);             // the knob
    bar(-0.075, 0.13, 0.0365, 0.0285, '#d9dcdc', 0);              // the taped grip
    for (let i = 0; i < 6; i++) bar(-0.06 + i * 0.03, -0.055 + i * 0.03, 0.0385, 0.0305, BLADE_TAPE, 0);
    // the neck of the blade: from the end of the shaft into the heel
    const foot = new THREE.Vector3(reach - 0.024 - T[0], 0.036 - T[1], 0.066 - T[2]);
    parts.push(tubePart([heel.x - dir.x * 0.06, heel.y - dir.y * 0.06, heel.z - dir.z * 0.06], [foot.x, foot.y, foot.z], 0.0115, STICK_WOOD, 8, 0.5));
    // a coloured band near the blade (never a pale one: white against the ice looks like a broken stick)
    const band = [team.accent, team.secondary, team.primary].find((c) => brightness(c) < 0.6) || STICK_WOOD;
    bar(len * 0.6, len * 0.6 + 0.16, 0.0346, 0.0266, band, 0.5);
    bar(len * 0.6 + 0.17, len * 0.6 + 0.19, 0.0346, 0.0266, band, 0.5);
    // The blade: black underneath, with turns of white tape round it. Each turn lies a
    // little over the one before (thicker at one edge) and is wound at a slant.
    const spot = function (t, up, side, fat) {      // t: 0 = heel, 1 = toe; up: 0 = the ice, 1 = the top edge
      const x = reach - 0.016 + 0.05 * t * t;       // the curve
      const top = 0.068 + 0.012 * Math.sin(t * Math.PI) - 0.03 * Math.pow(Math.max(0, t - 0.78) / 0.22, 2);
      const low = 0.003 + 0.014 * Math.pow(Math.max(0, t - 0.7) / 0.3, 2) + 0.006 * Math.pow(Math.max(0, 0.12 - t) / 0.12, 2);
      return [x + side * ((0.0085 - 0.003 * t) + fat) - 0.012 * up - T[0], low - fat * 0.5 + (top - low + fat) * up - T[1], 0.085 - 0.3 * t - T[2]];
    };
    const piece = function (t0, t1, slant, fat0, fat1, color) {
      const pos = [];
      const idx = [];
      [[t0, fat0], [t1, fat1]].forEach(function (one) {
        for (const p of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) pos.push.apply(pos, spot(Math.max(0, Math.min(1, one[0] + slant * p[1])), p[1], p[0], one[1]));
      });
      for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; idx.push(k, k + 4, n, n, k + 4, n + 4); }
      idx.push(0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const flat = geo.toNonIndexed();
      flat.computeVertexNormals();
      parts.push({ geo: flat, color: color, shine: color === STICK_WOOD ? 0.5 : 0 });
    };
    for (let i = 0; i < 7; i++) piece(i / 7, (i + 1) / 7, 0, 0, 0, STICK_WOOD);
    const TURNS = 11;
    for (let i = 0; i < TURNS; i++) {
      const t = 0.09 + 0.8 * i / TURNS;
      const worn = Math.max(0, 1 - Math.abs(t - 0.45) / 0.3);        // a bit grey where the puck always hits
      piece(t, t + 0.8 / TURNS + 0.006, 0.035, 0.0007, 0.0021, shadeHex(i % 2 ? '#eceeed' : '#e5e7e7', 1 - 0.07 * worn));
    }
    return parts;
  });
}

// ---------------------------------------------------------------------
//  THE KIT PICTURE: one row of colours per player
// ---------------------------------------------------------------------
// Made-up faces: a skin tone, hair, beard and shape, picked from the
// shirt number so a player always looks the same. Never a real person.
const FACE_LOOKS = {
  skin: ['#e8b999', '#dda582', '#cf9570', '#b87e58', '#94613f', '#6e452c'],
  hair: ['#6b4a2c', '#3a271a', '#8a6a42', '#1c1512', '#120e0c', '#0f0c0b'],
  tone: [[0, 1, 2], [3], [4, 5]],      // which of these for each of the old model's three tones
  beard: [0, 0.55, 0.9, 0, 0.35, 0.85, 0, 0.5, 0],
};
function paintSkinRow(row, team, player) {
  if (!skins3d.kit) {
    const data = new Float32Array(SKIN3D.ROWS * 12 * 4);
    const texture = new THREE.DataTexture(data, 12, SKIN3D.ROWS, THREE.RGBAFormat, THREE.FloatType);
    skins3d.kit = { data: data, texture: texture, who: [] };
  }
  const K = skins3d.kit;
  const who = cellOwner(team, player) + team.primary + team.secondary + team.accent;
  if (K.who[row] === who) return;
  K.who[row] = who;
  const n = player ? Number(player.number) || 0 : 0;
  const tones = FACE_LOOKS.tone[skinToneOf(player)];   // (he stays the same man as in the old model)
  const tone = tones[(n * 5 + 1) % tones.length];
  const color = new THREE.Color();
  const put = function (i, hex, extra, raw) {
    color.set(hex);
    const least = raw ? 0 : DARKEST_CLOTH;   // (real black cloth is never quite black)
    K.data.set([Math.max(color.r, least), Math.max(color.g, least), Math.max(color.b, least * 1.1), extra || 0], (row * 12 + i) * 4);
  };
  put(0, team.primary);
  put(1, stripeColor(team));
  put(2, team.accent);
  put(3, pantsColor(team));
  put(4, helmetColor(team));
  put(5, pantsColor(team));
  put(6, FACE_LOOKS.skin[tone], FACE_LOOKS.beard[n % FACE_LOOKS.beard.length], true);
  put(7, FACE_LOOKS.hair[(tone + (n % 4 === 0 ? 1 : 0)) % FACE_LOOKS.hair.length], 0, true);
  const cell = cellOffset(row);
  K.data.set([cell[0], cell[1], ((n * 7) % 5) / 2 - 1, ((n * 3) % 4) / 1.5 - 1], (row * 12 + 8) * 4);   // jaw and nose: -1..1
  K.texture.needsUpdate = true;
  skins3d.build[row] = bodyBuild(player);
}

// Every player his own size, from his shirt number and position: always the
// same for the same player. Defencemen are a little taller and broader.
function bodyBuild(player) {
  const n = player ? Number(player.number) || 0 : 0;
  if (player && player.position === 'G') return { tall: 1, wide: 1 };   // (he must look exactly as wide as he is in the game)
  const back = player && player.position === 'D' ? 0.35 : 0;
  const pick = function (k) { return (n * k + 3) % 11 / 5 - 1; };   // -1..1
  return {
    tall: 1 + SKIN3D.TALLER * Math.min(1, pick(7) * 0.8 + back),
    wide: 1 + SKIN3D.WIDER * Math.min(1, pick(4) * 0.8 + back),
  };
}

// ---------------------------------------------------------------------
//  THE MATERIALS (the painting itself is in skinpaint.js)
// ---------------------------------------------------------------------
function skinUniforms() {
  plateMaterial();   // (makes the name picture if there is none yet)
  return { uKit: { value: skins3d.kit.texture }, uPrint: { value: modelCache.plate.texture }, uFold: { value: foldPicture() } };
}

function skinMaterial() {
  if (skins3d.material) return skins3d.material;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0, envMapIntensity: 0.9 });
  m.onBeforeCompile = function (shader) {
    skinColours(shader, skinUniforms(), true);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.1, smoothstep(0.0, 0.95, shine));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness + smoothstep(0.96, 1.0, shine) * 0.9;');
  };
  m.customProgramCacheKey = function () { return 'new-skater'; };
  skins3d.material = m;
  // Their shadows bend with the bones too
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = function (shader) {
    shader.uniforms.uKit = skinUniforms().uKit;
    // (the shape that throws the shadow is a little slimmer, so the folds don't shade themselves)
    shader.vertexShader = skinBones(shader.vertexShader).replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed -= normal * ' + SKIN3D.SLIM.toFixed(4) + ';');
  };
  d.customProgramCacheKey = function () { return 'new-skater-shadow'; };
  skins3d.depth = d;
  return m;
}

// ---------------------------------------------------------------------
//  PUTTING THEM ON THE ICE
// ---------------------------------------------------------------------
// MAKING THE SHAPES takes about two seconds of work. The two lightest
// ones, the "far" skater and the "far" goalie, are made at once in the very first
// picture (while the page is still loading), so nobody is ever missing. The rest is cut into small pieces: a few thousandths of a second in every
// picture, from the title screen on. Until a finer net is ready the players are
// drawn with the best one there is. Returns true when all is done.
function growSkins3d(most) {
  const S = skins3d;
  const list = CONFIG.NEW_SKATER === 'all' ? [2, 5, 1, 4] : [2, 1];
  if (SKIN3D.TALL[GFX.level][0] < 9999) list.push(0);
  if (SKIN3D.TALL[GFX.level][0] < 9999 && CONFIG.NEW_SKATER === 'all') list.push(3);
  const until = performance.now() + most;
  do {
    if (!S.growing) {
      const next = list.find(function (which) { return !S.body[which]; });
      if (next === undefined) return true;
      S.growing = { which: next, steps: next < 3 ? skaterBodySteps(next) : goalieBodySteps(next - 3) };
    }
    const one = S.growing.steps.next();
    if (one.done) {
      S.body[S.growing.which] = one.value;
      S.growing = null;
      S.fresh = 2;        // (load it on the graphics card now)
    }
  } while (performance.now() < until || !S.body[2] || (!S.body[5] && list.indexOf(5) >= 0));
  return false;
}
// The best net there is right now for someone who should have this one (-1: none yet)
function bestNet(which, goalie) {
  const first = goalie ? 3 : 0;
  for (const net of [which, which + 1, which + 2, which - 1, which - 2]) if (net >= 0 && net <= 2 && skins3d.body[first + net]) return net;
  return -1;
}

// One drawing of many players: which = the shape (see skins3d.body)
function skinDrawing(which, material) {
  const body = skins3d.body[which];
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(body.index);
  for (const name of Object.keys(body.attributes)) geo.setAttribute(name, body.attributes[name]);
  geo.boundingSphere = body.boundingSphere;
  const who = new THREE.InstancedBufferAttribute(new Float32Array(SKIN3D.ROWS), 1);
  who.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aWho', who);
  geo.instanceCount = 0;
  geo.userData.shared = true;   // (the body is kept for the next match)
  const one = new THREE.SkinnedMesh(geo, material);
  one.bindMode = 'detached';   // the bones are already where they are in the arena
  one.skeleton = { bones: [], boneTexture: skins3d.bones.texture, update: function () {}, dispose: function () {} };
  one.frustumCulled = false;
  one.boundingSphere = body.boundingSphere;   // (the library asks for it when it sorts)
  one.matrixAutoUpdate = false;
  return { mesh: one, who: who };
}

// After the models are made (players.js): the drawings of all new skaters
function buildSkins3d(group) {
  const S = skins3d;
  S.list = [];
  for (const shape of players3d.skaters.concat(players3d.goalies, players3d.bench)) {
    if (shape.userData.skinRow !== undefined) S.list.push({ shape: shape, row: shape.userData.skinRow, net: 2, goalie: !!shape.userData.newGoalie });
  }
  if (!S.list.length) return;
  S.onIce = S.list.filter(function (one) { return !one.shape.userData.bench; }).length;
  if (!S.bones) {
    const wide = SKIN_BONES.length * 3;   // (three rows of numbers per bone)
    const data = new Float32Array(wide * SKIN3D.ROWS * 4);
    const texture = new THREE.DataTexture(data, wide, SKIN3D.ROWS, THREE.RGBAFormat, THREE.FloatType);
    S.bones = { data: data, texture: texture };
  }
  S.group = group;     // (drawSkins puts the drawings in it)
  S.fresh = 2;
  // The clear visors, all in one go
  // (one glass for all matches: a new one would have to be compiled again at every start)
  if (!S.glass) S.glass = new THREE.MeshStandardMaterial({ color: 0x0c1216, transparent: true, opacity: SKIN3D.VISOR, roughness: 0.06, metalness: 0, envMapIntensity: 3, side: THREE.DoubleSide, depthWrite: false });
  S.visor = new THREE.InstancedMesh(visorShape(), S.glass, S.list.length);
  S.visor.frustumCulled = false;
  S.visor.renderOrder = 1;
  S.visor.castShadow = false;
  group.add(S.visor);
}

function skinMirrorMaterial() {
  const m = mirrorMaterial('skins');
  if (!m.userData.skins) {
    m.userData.skins = true;
    m.vertexColors = true;
    const first = m.onBeforeCompile;
    m.onBeforeCompile = function (shader) {
      first(shader);
      skinColours(shader, skinUniforms(), false);
    };
  }
  return m;
}

function clearSkins3d() {
  const S = skins3d;
  if (S.visor) S.visor.dispose();
  S.visor = null;
  // The drawings themselves are kept for the next match
  for (const name of Object.keys(S.nets)) if (S.nets[name].mesh.parent) S.nets[name].mesh.parent.remove(S.nets[name].mesh);
  S.list = [];
}

// Which net for a player this many pixels tall on the screen?
function skinNetFor(one, tall, nearest) {
  const T = SKIN3D.TALL[GFX.level] || SKIN3D.TALL.high;
  const easy = 0.88;   // (once he has the finer net he keeps it a little longer: no flicker)
  if (nearest && tall > T[0] * (one.net === 0 ? easy : 1)) return 0;
  if (tall > T[1] * (one.net <= 1 ? easy : 1)) return 1;
  return 2;
}

// Everyone his own height: the whole player, from the ice up (stick too, so his hands stay on it)
function sizeSkins3d() {
  for (const one of skins3d.list) one.shape.userData.turn.scale.setScalar(skins3d.build[one.row].tall);
}

// Every frame, after posing and after the camera has moved (frame.js): the
// bones of every new player, and who is drawn with which net
function updateSkins3d() {
  const S = skins3d;
  if (!S.list.length) return;
  const camera = NHL.r3d.camera;
  const eye = camera.position;
  const pixels = 1.9 * NHL.r3d.renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  growSkins3d(game.screen === 'play' && !game.paused ? SKIN3D.GROW.PLAY : SKIN3D.GROW.CALM);
  const lists = [[], [], [], [], [], []];     // who is drawn with which shape
  // How tall is everybody on the screen, and who is the nearest?
  if (!skinTemp.ready) makeSkinTemp();
  // (what does the camera see? Whoever is outside the picture is not drawn, only his shadow and mirror image)
  camera.updateMatrixWorld();
  skinTemp.view.setFromProjectionMatrix(skinTemp.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let nearest = null;
  let most = 0;
  S.list.forEach(function (one) {
    const p = one.shape.position;
    skinTemp.ball.center.set(p.x, p.y + 1, p.z);
    one.seen = skinTemp.view.intersectsSphere(skinTemp.ball);
    one.tall = one.seen ? pixels / Math.max(0.5, eye.distanceTo(p)) : 0;
    const counts = one.tall * (one.net === 0 ? 1.15 : 1);   // (two men side by side: no jumping to and fro)
    if (counts > most) { most = counts; nearest = one; }
  });
  // (the nearest first: what is hidden behind them needs no painting)
  const order = S.list.slice().sort(function (a, b) { return b.tall - a.tall; });
  const big = SKIN3D.CROWD.TALL * NHL.r3d.renderer.domElement.height;
  S.crowd = S.list.filter(function (one) { return one.tall > big; }).length >= SKIN3D.CROWD.MANY - (S.crowd ? 1 : 0);   // (no jumping to and fro)
  const midMost = (S.crowd ? SKIN3D.CROWD.MID_MOST : SKIN3D.MID_MOST)[GFX.level];
  let visors = 0;
  order.forEach(function (one, i) {
    if (one.goalie) writeGoalieBones(one.shape, one.row); else writeBones(one.shape, one.row);
    one.net = skinNetFor(one, one.tall, one === nearest);
    if (one.net === 0 && S.crowd) one.net = 1;
    if (one.net === 1 && i >= midMost) one.net = 2;
    if (!one.seen) return;
    const net = bestNet(one.net, one.goalie);
    if (net < 0) return;                       // (his shape is not ready yet: the first pictures of the title)
    lists[net + (one.goalie ? 3 : 0)].push(one.row);
    if (!one.goalie) S.visor.setMatrixAt(visors++, skinTemp.headWorld);
  });
  S.visor.count = visors;
  S.visor.instanceMatrix.needsUpdate = true;
  S.bones.texture.needsUpdate = true;
  // The players themselves, each with the net that fits his size on the screen
  const level = gfx();
  const close = SKIN3D.TALL[GFX.level][0] < 9999;
  lists.forEach(function (rows, which) {
    drawSkins('body' + which, which, rows, which % 3 > 0 || close, skinMaterial, function (one) {
      one.receiveShadow = true;
      one.layers.set(1);   // (layer 1: not in the real reflection, it has its own copy below)
    });
    // Players are drawn before the stands and the boards: what they cover needs no painting then.
    // With a mirror image (mirror.js) the ice and the image must come first; on LOW even the ice can wait.
    const net = S.nets['body' + which];
    if (net) net.mesh.renderOrder = mirror3d.on ? -0.5 : -3;
  });
  // Their other pictures don't need the fine net. Shadows (MEDIUM and HIGH):
  const near = S.list.slice(0, S.onIce);   // (the benches lie in the shadow of the boards)
  if (ice3d.reflector) ice3d.reflector.camera.layers.enable(SKIN3D.LAYER);
  for (const goalie of [false, true]) {
    const first = goalie ? 3 : 0;
    const them = near.filter(function (one) { return one.goalie === goalie; });
    const fine = function (one) { return one.net === 0 && !!S.body[first + 1]; };   // (not made yet? Then the light shape throws his shadow)
    drawSkins('shadow' + (first + 1), first + 1, them.filter(fine).map(rowOf), level.shadows > 0 && close, skinMaterial, onlyShadow);
    drawSkins('shadow' + (first + 2), first + 2, them.filter(function (one) { return !fine(one); }).map(rowOf), level.shadows > 0, skinMaterial, onlyShadow);
    // The faint upside-down image in the ice (mirror.js):
    const rows = them.map(rowOf);
    drawSkins('mirror' + first, first + 2, rows, mirror3d.on, skinMirrorMaterial, function (one) {
      one.matrix.makeScale(1, -1, 1);
      one.renderOrder = -1;
      one.layers.set(MIRROR3D.LAYER);
    });
    // The blurred real reflection (HIGH, ice.js):
    drawSkins('reflection' + first, first + 2, rows, !!ice3d.reflector, skinMaterial, function (one) { one.layers.set(SKIN3D.LAYER); });
  }
  if (S.fresh > 0) S.fresh -= 1;
}

function rowOf(one) { return one.row; }

// Draw these players (rows) with this net, if this graphics level wants it.
// The drawing is made and loaded as soon as its shape is ready, and in the first
// picture of a match (S.fresh), also when nobody needs it yet.
function drawSkins(name, which, rows, wanted, material, setUp) {
  let net = skins3d.nets[name];
  if (!skins3d.body[which]) wanted = false;      // (not made yet)
  if (!wanted) rows = [];
  else if (!rows.length && skins3d.fresh > 0) rows = SKIN3D.NOBODY;
  if (!net) {
    if (!rows.length) return;
    net = skins3d.nets[name] = skinDrawing(which, material());
    setUp(net.mesh);
  }
  if (net.mesh.parent !== skins3d.group) skins3d.group.add(net.mesh);
  let changed = net.count !== rows.length;
  for (let i = 0; i < rows.length; i++) if (net.who.array[i] !== rows[i]) { net.who.array[i] = rows[i]; changed = true; }
  if (changed) net.who.needsUpdate = true;
  net.count = rows.length;
  net.mesh.visible = rows.length > 0;
  if (!net.mesh.userData.onlyShadow) net.mesh.geometry.instanceCount = rows.length;
  else net.mesh.userData.count = rows.length;
}

// A drawing that is only there while the shadow picture is made
function onlyShadow(one) {
  one.castShadow = true;
  one.customDepthMaterial = skins3d.depth;
  one.userData.onlyShadow = true;
  one.onBeforeShadow = function () { one.geometry.instanceCount = one.userData.count; };
  one.onAfterShadow = function () { one.geometry.instanceCount = 0; };
}

// ---------------------------------------------------------------------
//  FROM THE RIG TO THE BONES
// ---------------------------------------------------------------------
const skinTemp = { ready: false };
function makeSkinTemp() {
  const T = skinTemp;
  makeRestPose();
  T.rest = SKIN_BONES.map(function (name) { return skinRest.bone[name].clone().invert(); });
  for (const n of ['hipsP', 'waist', 'headP', 'hip', 'knee', 'ankle', 'shoulder', 'elbow', 'hand', 'wrist', 'dir', 'dir2', 'hinge', 'shaft', 'free', 'pole', 'grip', 'v']) T[n] = new THREE.Vector3();
  for (const n of ['none', 'torso', 'head', 'q', 'q2', 'q3', 'half']) T[n] = new THREE.Quaternion();
  T.m = new THREE.Matrix4();
  T.scale = new THREE.Vector3();
  T.headWorld = new THREE.Matrix4();
  T.view = new THREE.Frustum();
  T.ball = new THREE.Sphere(new THREE.Vector3(), 1.5);      // (a player with his stick fits in it)
  T.ready = true;
}

let boneRow = 0;
let boneWorld = null;
// One bone: where it is now (in the "turn" group), written as "from the rest pose to now, in the arena"
// wide: this player's own width (body, arms and legs; not the head and the hands)
function putBone(index, position, quaternion, stretch, wide) {
  const T = skinTemp;
  T.m.compose(position, quaternion, T.scale.set(wide || 1, stretch || 1, wide || 1)).premultiply(boneWorld);
  if (index === SKIN_BONE.head) T.headWorld.copy(T.m);
  T.m.multiply(T.rest[index]);
  const e = T.m.elements;
  const out = skins3d.bones.data;
  let at = (boneRow * SKIN_BONES.length + index) * 12;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[at++] = e[c * 4 + r];
}

// The next bones are for this player
function startBones(shape, row) {
  boneRow = row;
  boneWorld = shape.userData.turn.matrixWorld;
}

function writeBones(shape, row) {
  if (!skinTemp.ready) makeSkinTemp();
  const T = skinTemp;
  const B = SKIN_BONE;
  const M = MODEL;
  const rig = shape.userData.rig;
  startBones(shape, row);
  const w = skins3d.build[row].wide;
  // Hips, waist, chest, neck, head
  T.hipsP.copy(rig.hips.position);
  putBone(B.hips, T.hipsP, T.none, 1, w);
  T.waist.copy(T.hipsP).add(rig.torso.position);
  T.torso.copy(rig.torso.quaternion);
  putBone(B.spine, T.waist, T.half.slerpQuaternions(T.none, T.torso, 0.5), 1, w);
  putBone(B.torso, T.waist, T.torso, 1, w);
  T.headP.copy(rig.head.position).applyQuaternion(T.torso).add(T.waist);
  T.head.copy(T.torso).multiply(rig.head.quaternion);
  putBone(B.neck, T.headP, T.half.slerpQuaternions(T.torso, T.head, 0.5));
  putBone(B.head, T.headP, T.head);
  // Legs
  for (let k = 0; k < 2; k++) {
    const leg = k === 0 ? rig.legL : rig.legR;
    const at = k === 0 ? B.hipL : B.hipR;     // hip, thigh, knee, shin, foot follow each other in the list
    T.hip.copy(T.hipsP).add(leg.position);
    T.q.copy(leg.quaternion);
    T.q2.copy(T.q).multiply(leg.userData.knee.quaternion);
    T.q3.copy(T.q2).multiply(leg.userData.ankle.quaternion);
    T.knee.set(0, -M.THIGH, 0).applyQuaternion(T.q).add(T.hip);
    T.ankle.set(0, -M.SHIN, 0).applyQuaternion(T.q2).add(T.knee);
    putBone(at, T.hip, T.half.slerpQuaternions(T.none, T.q, 0.5), 1, w);
    putBone(at + 1, T.hip, T.q, 1, w);
    putBone(at + 2, T.knee, T.half.slerpQuaternions(T.q, T.q2, 0.5), 1, w);
    putBone(at + 3, T.knee, T.q2, 1, w);
    putBone(at + 4, T.ankle, T.q3);
  }
  // Arms: animate.js has put the shoulder, the elbow and the hand
  const A = shape.userData.anim;
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? -1 : 1;
    const arm = k === 0 ? rig.armL : rig.armR;
    T.shoulder.copy(arm.upper.position);
    T.elbow.copy(arm.fore.position);
    T.dir2.set(0, 1, 0).applyQuaternion(arm.fore.quaternion);
    T.hand.copy(T.elbow).addScaledVector(T.dir2, M.FOREARM * arm.fore.scale.y);
    // The way the stick goes through the fist (toward the blade)
    T.shaft.set(M.STICK_HEEL[0] - M.STICK_PIVOT[0], M.STICK_HEEL[1] - M.STICK_PIVOT[1], M.STICK_HEEL[2] - M.STICK_PIVOT[2]).normalize().applyQuaternion(rig.stick.quaternion);
    if (side < 0) {
      // a hand that is not on the stick: a loose fist, thumb forward and up
      T.v.set(M.STICK_HEEL[0] - M.STICK_PIVOT[0], M.STICK_HEEL[1] - M.STICK_PIVOT[1], M.STICK_HEEL[2] - M.STICK_PIVOT[2]).multiplyScalar(M.BOTTOM_HAND).applyQuaternion(rig.stick.quaternion).add(rig.stick.position);
      const off = ramp(0.03, 0.2, T.v.distanceTo(T.hand));
      if (off > 0 && A) {
        T.free.set(0.62, 0.7, 0.2).addScaledVector(T.dir2, -(0.62 * T.dir2.x + 0.7 * T.dir2.y + 0.2 * T.dir2.z)).normalize();
        T.shaft.lerp(T.free, off);
        if (T.shaft.lengthSq() < 0.01) T.shaft.copy(T.free);
        T.shaft.normalize();
      }
    }
    // The hand goes round the stick; the wrist is a little behind it
    handFrame(T.shaft, T.dir2, side, T.q3);
    T.wrist.set(REST.GRIP[0], REST.GRIP[1], REST.GRIP[2] * side).applyQuaternion(T.q3).add(T.hand);
    putArm(k, w);
    putBone((k === 0 ? B.swingL : B.swingR) + 4, T.hand, T.q3);
  }
}

// One arm (k: 0 left, 1 right) from skinTemp.shoulder to skinTemp.wrist, the elbow on
// the side where skinTemp.elbow is now, the chest turned like skinTemp.torso
function putArm(k, w) {
  const T = skinTemp;
  const M = MODEL;
  const side = k === 0 ? -1 : 1;
  const at = k === 0 ? SKIN_BONE.swingL : SKIN_BONE.swingR;   // swing, upper, elbow, fore, hand
  T.pole.copy(T.elbow).sub(T.shoulder);
  T.dir.copy(T.wrist).sub(T.shoulder);
  const far = T.dir.length();
  T.dir.divideScalar(far);
  const a = M.UPPER_ARM;
  const b = REST.WRIST;
  const reach = Math.min(a + b - 0.002, Math.max(Math.abs(a - b) + 0.02, far));
  const along = (a * a + reach * reach - b * b) / (2 * reach);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  T.pole.addScaledVector(T.dir, -T.pole.dot(T.dir));
  if (T.pole.lengthSq() < 1e-6) T.pole.set(-0.2, -1, 0.3 * side).addScaledVector(T.dir, -(-0.2 * T.dir.x - T.dir.y + 0.3 * side * T.dir.z));
  T.pole.normalize();
  T.elbow.copy(T.shoulder).addScaledVector(T.dir, along).addScaledVector(T.pole, out);
  T.dir.copy(T.elbow).sub(T.shoulder).normalize();
  T.dir2.copy(T.wrist).sub(T.elbow);
  const longer = T.dir2.length() / b;    // (a hand just out of reach: the sleeve gives a little)
  T.dir2.normalize();
  T.hinge.crossVectors(T.dir, T.dir2);
  if (T.hinge.lengthSq() < 1e-4) T.hinge.crossVectors(T.pole, T.dir).negate();
  T.hinge.normalize();
  // the shoulder of the shirt swings with the arm, but does not twist
  T.v.copy(T.dir).applyQuaternion(T.half.copy(T.torso).invert());
  T.q.setFromUnitVectors(k === 0 ? skinRest.swingDirL : skinRest.swingDirR, T.v).premultiply(T.torso);
  putBone(at, T.shoulder, T.q, 1, w);
  armFrame(T.dir, T.hinge, T.q);
  putBone(at + 1, T.shoulder, T.q, 1, w);
  armFrame(T.dir2, T.hinge, T.q2);
  putBone(at + 2, T.elbow, T.half.slerpQuaternions(T.q, T.q2, 0.5), 1, w);
  putBone(at + 3, T.elbow, T.q2, longer, w);
}

// Another graphics level needs other drawings: load them at once
onGraphicsChange(function () { skins3d.fresh = 2; });
