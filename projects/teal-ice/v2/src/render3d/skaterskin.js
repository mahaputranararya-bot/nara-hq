// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/skaterskin.js
// =====================================================================
//  What this file does:
//    Brings the NEW SKATER (skaterbody.js) to life. Off unless
//    CONFIG.NEW_SKATER says so; the old model (models.js) stays.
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
//  Provides: SKIN3D, skins3d, wantsNewSkater, buildNewSkater, buildSkins3d,
//            updateSkins3d, paintSkinRow, clearSkins3d
//  Needs:    THREE, skaterbody.js, models.js, players.js, mirror.js
// =====================================================================

'use strict';

const SKIN3D = {
  ROWS: 32,             // as many players as the name atlas has cells
  // From how many pixels tall is a player drawn with the finer net?
  // [close, mid]; smaller than "mid" = the far net. (LOW never uses the close one.)
  // Only the ONE nearest player gets the close net: five of them made a close-up 18% slower.
  TALL: { low: [99999, 210], medium: [420, 190], high: [300, 85] },
  VISOR: 0.2,           // how much of the visor you see (0..1)
  LAYER: 4,             // only the camera of HIGH's real reflection sees this layer
  NOBODY: [31],         // a row that no player uses: all its bones are zero, so nothing is seen
};

const skins3d = {
  list: [],             // [{ shape, row }] every new skater, the ones on the ice first
  onIce: 0,
  nets: {},             // the drawings { mesh, who }, by name, made when first needed (see drawSkins)
  visor: null,
  bones: null,          // the bone picture { data, texture }
  kit: null,            // the kit picture { data, texture }
  material: null,
  depth: null,
  body: [],             // the three shapes, kept for the whole session
  fresh: 0,             // > 0: load every drawing on the graphics card now, not in the middle of the play
};

// CONFIG.NEW_SKATER: 'off' (the finished old game), 'one' (only the
// first player of your team), 'all' (every skater; goalies stay old)
function wantsNewSkater(index) {
  const want = CONFIG.NEW_SKATER;
  return want === 'all' || (want === 'one' && index === 0);
}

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
    // the blade: rows of points from the heel to the toe
    const N = 14;
    const pos = [];
    const idx = [];
    const tape = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const z = 0.085 - 0.3 * t;
      const x = reach - 0.016 + 0.05 * t * t;                       // the curve
      const top = 0.068 + 0.012 * Math.sin(t * Math.PI) - 0.03 * Math.pow(Math.max(0, t - 0.78) / 0.22, 2);
      const low = 0.003 + 0.014 * Math.pow(Math.max(0, t - 0.7) / 0.3, 2) + 0.006 * Math.pow(Math.max(0, 0.12 - t) / 0.12, 2);
      const thick = 0.0085 - 0.003 * t;
      const slope = 0.012;                                          // the blade leans back a little
      for (const p of [[-thick, low], [thick, low], [thick - slope, top], [-thick - slope, top]]) pos.push(x + p[0] - T[0], p[1] - T[1], z - T[2]);
      tape.push(t);
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) {
      const a = i * 4 + k;
      const b = i * 4 + (k + 1) % 4;
      idx.push(a, b, a + 4, b, b + 4, a + 4);
    }
    idx.push(0, 2, 1, 0, 3, 2, N * 4, N * 4 + 1, N * 4 + 2, N * 4, N * 4 + 2, N * 4 + 3);
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    blade.setIndex(idx);
    const flat = blade.toNonIndexed();
    flat.computeVertexNormals();
    parts.push({ geo: flat, color: '#e9ebea' });
    // turns of tape: thin edges across the blade
    for (let i = 1; i < 11; i++) {
      const t = i / 11.5;
      const h = 0.062 + 0.012 * Math.sin(t * Math.PI) - 0.03 * Math.pow(Math.max(0, t - 0.78) / 0.22, 2) - 0.014 * Math.pow(Math.max(0, t - 0.7) / 0.3, 2);
      parts.push({ geo: new THREE.BoxGeometry(0.0195 - 0.006 * t, h, 0.0028), color: '#aeb4b6', pos: [reach - 0.022 + 0.05 * t * t - T[0], 0.006 + h / 2 + 0.014 * Math.pow(Math.max(0, t - 0.7) / 0.3, 2) - T[1], 0.085 - 0.3 * t - T[2]], rot: [0.16, 0, 0.17] });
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
}

// ---------------------------------------------------------------------
//  THE SHADER: bones, team colours, stripes, names, cloth
// ---------------------------------------------------------------------
const SKIN_VERTEX = [
  'attribute float aWho;',
  'attribute vec2 aFace;',
  'uniform sampler2D uKit;',
].join('\n');

// The library's own bone code reads four whole tables per point. Ours reads
// three rows per bone, only for bones that pull on this point: much lighter.
function skinBones(vertexShader) {
  return vertexShader
    .replace('#include <common>', '#include <common>\n' + SKIN_VERTEX)
    .replace('#include <skinning_pars_vertex>', [
      'uniform highp sampler2D boneTexture;',
      'vec4 boneRow0, boneRow1, boneRow2;',
      'void pullBone(float bone, float weight) {',
      '  if (weight <= 0.0) return;',
      '  ivec2 at = ivec2(int(bone) * 3, int(aWho + 0.5));',
      '  boneRow0 += weight * texelFetch(boneTexture, at, 0);',
      '  boneRow1 += weight * texelFetch(boneTexture, at + ivec2(1, 0), 0);',
      '  boneRow2 += weight * texelFetch(boneTexture, at + ivec2(2, 0), 0);',
      '}',
    ].join('\n'))
    .replace('#include <skinbase_vertex>', [
      'boneRow0 = vec4(0.0); boneRow1 = vec4(0.0); boneRow2 = vec4(0.0);',
      'pullBone(skinIndex.x, skinWeight.x);',
      'pullBone(skinIndex.y, skinWeight.y);',
      'pullBone(skinIndex.z, skinWeight.z);',
      'pullBone(skinIndex.w, skinWeight.w);',
    ].join('\n'))
    .replace('#include <skinnormal_vertex>', 'objectNormal = vec3(dot(boneRow0.xyz, objectNormal), dot(boneRow1.xyz, objectNormal), dot(boneRow2.xyz, objectNormal));')
    .replace('#include <skinning_vertex>', 'vec4 restSpot = vec4(transformed, 1.0);\n  transformed = vec3(dot(boneRow0, restSpot), dot(boneRow1, restSpot), dot(boneRow2, restSpot));')
    .replace('#include <begin_vertex>', [
      '#include <begin_vertex>',
      '  // his own face: jaw and nose',
      '  vec2 faceShape = texelFetch(uKit, ivec2(8, int(aWho + 0.5)), 0).zw;',
      '  transformed.z += aFace.x * 0.13 * faceShape.x;',
      '  transformed.xy += vec2(0.996, -0.09) * aFace.y * 0.0042 * faceShape.y;',
    ].join('\n'));
}

function skinColours(shader, uniforms, detail) {
  const f = function (x) { return x.toFixed(4); };
  makeRestPose();
  const D = skinRest.swingDirR;                                  // the upper arm, seen from the torso
  const O = new THREE.Vector3(0, 0.42, 1).addScaledVector(D, -(0.42 * D.y + D.z)).normalize();   // straight out of the sleeve
  const X = new THREE.Vector3().crossVectors(O, D).normalize();   // across the sleeve
  if (X.x < 0) X.multiplyScalar(-1);
  const E = new THREE.Vector3(0, MODEL.SHOULDER_Y, MODEL.SHOULDER_Z).addScaledVector(D, MODEL.UPPER_ARM);   // the elbow
  const v3 = function (v) { return 'vec3(' + f(v.x) + ', ' + f(v.y) + ', ' + f(v.z) + ')'; };
  shader.uniforms.uKit = uniforms.uKit;
  shader.uniforms.uPrint = uniforms.uPrint;
  shader.vertexShader = skinBones(shader.vertexShader)
    .replace('#include <common>', '#include <common>\nattribute vec3 aKit;\nattribute vec3 aRest;\nflat varying float vWho;\nflat varying float vZone;\nvarying vec2 vKit;\nvarying vec3 vRest;')
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vWho = aWho; vZone = aKit.x; vKit = aKit.yz; vRest = aRest;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', [
      '#include <common>',
      'uniform sampler2D uKit;',
      'uniform sampler2D uPrint;',
      'flat varying float vWho;',
      'flat varying float vZone;',
      'varying vec2 vKit;',
      'varying vec3 vRest;',
      'vec4 kitCell(int i) { return texelFetch(uKit, ivec2(i, int(vWho + 0.5)), 0); }',
      'float kitBand(float a, float b, float x, float w) { return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }',
      'float holeAt(vec3 p, vec3 a, vec3 b) { vec3 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }',
      '// a piece of the name and number picture at (u, v), in this player\'s cell',
      'vec4 kitPrint(vec2 cell, vec2 p, vec4 box, vec2 dx, vec2 dy) {',
      '  if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0) return vec4(0.0);',
      '  vec2 size = vec2(' + f(1 / MODEL.ATLAS_COLS) + ', ' + f(1 / MODEL.ATLAS_ROWS) + ') * box.zw;',
      '  vec4 c = textureGrad(uPrint, cell + vec2(' + f(1 / MODEL.ATLAS_COLS) + ', ' + f(1 / MODEL.ATLAS_ROWS) + ') * box.xy + p * size, dx * size, dy * size);',
      '  return vec4(c.rgb / max(c.a, 0.05), smoothstep(0.3, 0.7, c.a));',
      '}',
    ].join('\n'))
    .replace('#include <color_fragment>', [
      '  float shine = vKit.y;',
      '  vec3 cloth = vec3(1.0);',
      '  float wide = max(fwidth(vKit.x), 0.0006);',
      '  vec3 rdx = dFdx(vRest);',
      '  vec3 rdy = dFdy(vRest);',
      '  if (vZone > 0.5) {',
      '    vec2 cell = kitCell(8).xy;',
      '    if (vZone < 1.5) {',
      '      // THE SHIRT: hem stripes, sleeve stripes, collar, prints',
      '      float b = vKit.x;',
      '      vec3 S = kitCell(1).rgb;',
      '      vec3 A = kitCell(2).rgb;',
      '      cloth = kitCell(0).rgb;',
      '      cloth = mix(cloth, S, kitBand(-0.150, -0.055, b, wide));',
      '      cloth = mix(cloth, A, kitBand(-0.095, -0.078, b, wide));',
      '      if (vRest.y > 0.5) cloth = mix(cloth, S, 1.0 - smoothstep(0.0985, 0.1, length(vec2(vRest.x * 1.02 - 0.012, vRest.z))));',
      '      if (b > 1.18) {',
      '        float down = dot(vec3(vRest.xy, abs(vRest.z)) - ' + v3(E) + ', ' + v3(skinRest.foreDirR) + ');   // metres from the elbow',
      '        float up1 = dot(vec3(vRest.xy, abs(vRest.z)) - ' + v3(E) + ', ' + v3(D) + ');',
      '        down = mix(up1, down, smoothstep(-0.075, 0.075, up1 + down));   // (the same bend as the cloth itself)',
      '        float w2 = max(fwidth(down), 0.0006);',
      '        cloth = mix(cloth, S, kitBand(0.066, 0.138, down, w2));',
      '        cloth = mix(cloth, A, kitBand(0.095, 0.109, down, w2));',
      '      }',
      '      vec4 ink = vec4(0.0);',
      '      float side = vRest.z < 0.0 ? -1.0 : 1.0;',
      '      vec3 arm = vec3(vRest.x, vRest.y - ' + f(MODEL.SHOULDER_Y) + ', abs(vRest.z) - ' + f(MODEL.SHOULDER_Z) + ');',
      '      float outward = dot(arm, ' + v3(O) + ');',
      '      if (outward > 0.045 && abs(vRest.z) > 0.2) {',
      '        vec2 k = vec2(side / 0.115, -1.0 / 0.115);',
      '        vec2 p = vec2(dot(arm, ' + v3(X) + '), dot(arm, ' + v3(D) + ') - 0.075) * k + 0.5;',
      '        ink = kitPrint(cell, p, vec4(0.75, 0.0, 0.25, 0.5), vec2(dot(rdx, ' + v3(X) + '), dot(rdx, ' + v3(D) + ')) * k, vec2(dot(rdy, ' + v3(X) + '), dot(rdy, ' + v3(D) + ')) * k);',
      '      } else if (vRest.x < 0.0) {',
      '        vec2 k = vec2(1.0 / 0.385, 1.0 / 0.42);',
      '        ink = kitPrint(cell, vec2(vRest.z * k.x + 0.5, (vRest.y - 0.085) * k.y), vec4(0.0, 0.0, 0.75, 1.0), rdx.zy * k, rdy.zy * k);',
      '      } else {',
      '        vec2 k = vec2(-1.0 / 0.215, 1.0 / 0.215);',
      '        ink = kitPrint(cell, vec2(vRest.z * k.x + 0.5, (vRest.y - 0.2) * k.y), vec4(0.75, 0.5, 0.25, 0.5), rdx.zy * k, rdy.zy * k);',
      '      }',
      '      cloth = mix(cloth, ink.rgb, ink.a);',
      '    } else if (vZone < 2.5) {',
      '      // PANTS: a stripe down the outside',
      '      cloth = kitCell(3).rgb;',
      '      float w = max(fwidth(vRest.x), 0.0006);',
      '      cloth = mix(cloth, kitCell(1).rgb, kitBand(-0.026, 0.026, vRest.x, w) * step(0.075, vRest.z) * step(0.06, vRest.y));',
      '    } else if (vZone < 3.5) {',
      '      // SOCKS',
      '      cloth = kitCell(0).rgb;',
      '      cloth = mix(cloth, kitCell(1).rgb, kitBand(0.46, 0.72, vKit.x, wide));',
      '      cloth = mix(cloth, kitCell(2).rgb, kitBand(0.572, 0.612, vKit.x, wide));',
      '    } else if (vZone < 4.5) {',
      '      cloth = kitCell(4).rgb;',
      '      // the air holes',
      '      vec3 h = vec3(vRest.xy, abs(vRest.z));',
      '      float hole = min(min(holeAt(h, ' + v3(new THREE.Vector3(0.075, 0.228, 0.053)) + ', ' + v3(new THREE.Vector3(0.028, 0.253, 0.055)) + '), holeAt(h, ' + v3(new THREE.Vector3(-0.002, 0.261, 0.055)) + ', ' + v3(new THREE.Vector3(-0.055, 0.253, 0.053)) + ')),',
      '        min(holeAt(h, ' + v3(new THREE.Vector3(0.062, 0.196, 0.089)) + ', ' + v3(new THREE.Vector3(0.014, 0.21, 0.096)) + '), holeAt(h, ' + v3(new THREE.Vector3(-0.018, 0.212, 0.097)) + ', ' + v3(new THREE.Vector3(-0.068, 0.203, 0.088)) + ')));',
      '      float dark = 1.0 - smoothstep(0.0065, 0.0095, hole);',
      '      cloth *= 1.0 - 0.8 * dark;',
      '      shine *= 1.0 - dark;',
      '      if (vRest.x < 0.0) {',
      '        vec2 k = vec2(1.0 / 0.085, 1.0 / 0.075);',
      '        vec4 ink = kitPrint(cell, vec2(vRest.z * k.x + 0.5, (vRest.y - 0.095) * k.y), vec4(0.75, 0.0, 0.25, 0.5), rdx.zy * k, rdy.zy * k);',
      '        cloth = mix(cloth, ink.rgb, ink.a);',
      '      }',
      '    } else if (vZone < 5.5) {',
      '      cloth = kitCell(5).rgb;',
      '    } else if (vZone < 6.5) {',
      '      vec4 s = kitCell(6);',
      '      cloth = s.rgb;',
      '      float m = abs(vRest.z);',
      '      if (vRest.x > 0.085 && m < 0.03) {',
      '        // the lips, and the line between them',
      '        float lip = 0.0066 * (1.0 - m * m * 1700.0) - abs(vRest.y - 0.0497);',
      '        cloth *= mix(vec3(1.0), vec3(0.95, 0.73, 0.71), smoothstep(-0.0012, 0.0014, lip));',
      '        cloth *= 1.0 - 0.6 * smoothstep(0.0013, 0.0003, abs(vRest.y - 0.0504 + m * m * 3.0)) * smoothstep(0.025, 0.019, m);',
      '      }',
      '      cloth = mix(cloth, kitCell(7).rgb * 0.9 + s.rgb * 0.12, vKit.x * s.a);',
      '    } else if (vZone < 7.5) {',
      '      cloth = kitCell(7).rgb;',
      '    } else {',
      '      // the eye: white, iris, pupil',
      '      float r = length(vec2(vRest.y - 0.1121, abs(vRest.z) - 0.0312));',
      '      vec3 iris = mix(vec3(0.05, 0.03, 0.018), vec3(0.09, 0.13, 0.15), step(0.045, kitCell(7).r)) * (0.75 + 90.0 * r);',
      '      cloth = mix(iris, vec3(0.27, 0.255, 0.25), smoothstep(0.0054, 0.0062, r));',
      '      cloth *= smoothstep(0.0021, 0.0027, r);',
      '    }',
      detail ? [
        '    // the knitted cloth of the shirt and socks, only when you are close enough to see it',
        '    if (vZone < 3.5 && (vZone < 1.5 || vZone > 2.5)) {',
        '      float size = max(length(rdx), length(rdy));',
        '      float seen = 1.0 - smoothstep(0.0006, 0.0015, size);',
        '      if (seen > 0.0) {',
        '        vec2 knit = vec2((vRest.x + vRest.z) * 1250.0, vRest.y * 1250.0);',
        '        cloth *= 1.0 - 0.2 * seen * smoothstep(0.15, 0.75, sin(knit.x) * sin(knit.y));',
        '      }',
        '    }',
      ].join('\n') : '',
      '  }',
      '  diffuseColor.rgb = cloth * vColor;',
    ].join('\n'));
}

function skinUniforms() {
  plateMaterial();   // (makes the name picture if there is none yet)
  return { uKit: { value: skins3d.kit.texture }, uPrint: { value: modelCache.plate.texture } };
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
    shader.vertexShader = skinBones(shader.vertexShader);
  };
  d.customProgramCacheKey = function () { return 'new-skater-shadow'; };
  skins3d.depth = d;
  return m;
}

// ---------------------------------------------------------------------
//  PUTTING THEM ON THE ICE
// ---------------------------------------------------------------------
// One drawing of many players: which = the net (0 close, 1 mid, 2 far)
function skinDrawing(which, material) {
  if (!skins3d.body[which]) skins3d.body[which] = buildSkaterBody(which);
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
  for (const shape of players3d.skaters.concat(players3d.bench)) {
    if (shape.userData.skinRow !== undefined) S.list.push({ shape: shape, row: shape.userData.skinRow, net: 2 });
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
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1216, transparent: true, opacity: SKIN3D.VISOR, roughness: 0.06, metalness: 0, envMapIntensity: 3, side: THREE.DoubleSide, depthWrite: false });
  S.visor = new THREE.InstancedMesh(visorShape(), glass, S.list.length);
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
  if (S.visor) { S.visor.material.dispose(); S.visor.dispose(); }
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

// Every frame, after posing: the bones of every new skater
function updateSkins3d() {
  const S = skins3d;
  if (!S.list.length) return;
  const camera = NHL.r3d.camera;
  const eye = camera.position;
  const pixels = 1.9 * NHL.r3d.renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  const lists = [[], [], []];
  // How tall is everybody on the screen, and who is the nearest?
  if (!skinTemp.ready) makeSkinTemp();
  const ahead = camera.getWorldDirection(skinTemp.ahead);
  let nearest = null;
  let most = 0;
  S.list.forEach(function (one) {
    const p = one.shape.position;
    const behind = (p.x - eye.x) * ahead.x + (p.y - eye.y) * ahead.y + (p.z - eye.z) * ahead.z < -1.5;   // behind the camera
    one.tall = behind ? 0 : pixels / Math.max(0.5, eye.distanceTo(p));
    const counts = one.tall * (one.net === 0 ? 1.15 : 1);   // (two men side by side: no jumping to and fro)
    if (counts > most) { most = counts; nearest = one; }
  });
  S.list.forEach(function (one, i) {
    writeBones(one.shape, one.row);
    one.net = skinNetFor(one, one.tall, one === nearest);
    lists[one.net].push(one.row);
    S.visor.setMatrixAt(i, skinTemp.headWorld);
  });
  S.visor.instanceMatrix.needsUpdate = true;
  S.bones.texture.needsUpdate = true;
  // The players themselves, each with the net that fits his size on the screen
  const level = gfx();
  lists.forEach(function (rows, which) {
    drawSkins('body' + which, which, rows, which > 0 || SKIN3D.TALL[GFX.level][0] < 9999, skinMaterial, function (one) {
      one.receiveShadow = true;
      one.layers.set(1);   // (layer 1: not in the real reflection, it has its own copy below)
    });
  });
  // Their other pictures don't need the fine net. Shadows (MEDIUM and HIGH):
  const near = S.list.slice(0, S.onIce);   // (the benches lie in the shadow of the boards)
  drawSkins('shadow1', 1, near.filter(function (one) { return one.net === 0; }).map(rowOf), level.shadows > 0 && SKIN3D.TALL[GFX.level][0] < 9999, skinMaterial, onlyShadow);
  drawSkins('shadow2', 2, near.filter(function (one) { return one.net > 0; }).map(rowOf), level.shadows > 0, skinMaterial, onlyShadow);
  // The faint upside-down image in the ice (mirror.js):
  const onIce = near.map(rowOf);
  drawSkins('mirror', 2, onIce, mirror3d.on, skinMirrorMaterial, function (one) {
    one.matrix.makeScale(1, -1, 1);
    one.renderOrder = -1;
    one.layers.set(MIRROR3D.LAYER);
  });
  // The blurred real reflection (HIGH, ice.js):
  if (ice3d.reflector) ice3d.reflector.camera.layers.enable(SKIN3D.LAYER);
  drawSkins('reflection', 2, onIce, !!ice3d.reflector, skinMaterial, function (one) { one.layers.set(SKIN3D.LAYER); });
  if (S.fresh > 0) S.fresh -= 1;
}

function rowOf(one) { return one.row; }

// Draw these players (rows) with this net, if this graphics level wants it.
// The drawing is made and loaded in the first picture of a match (S.fresh),
// also when nobody needs it yet.
function drawSkins(name, which, rows, wanted, material, setUp) {
  let net = skins3d.nets[name];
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
  for (const n of ['hipsP', 'waist', 'headP', 'hip', 'knee', 'ankle', 'shoulder', 'elbow', 'hand', 'wrist', 'dir', 'dir2', 'hinge', 'shaft', 'free', 'pole', 'grip', 'v', 'ahead']) T[n] = new THREE.Vector3();
  for (const n of ['none', 'torso', 'head', 'q', 'q2', 'q3', 'half']) T[n] = new THREE.Quaternion();
  T.m = new THREE.Matrix4();
  T.one = new THREE.Vector3(1, 1, 1);
  T.scale = new THREE.Vector3();
  T.headWorld = new THREE.Matrix4();
  T.ready = true;
}

let boneRow = 0;
let boneWorld = null;
// One bone: where it is now (in the "turn" group), written as "from the rest pose to now, in the arena"
function putBone(index, position, quaternion, stretch) {
  const T = skinTemp;
  T.m.compose(position, quaternion, stretch ? T.scale.set(1, stretch, 1) : T.one).premultiply(boneWorld);
  if (index === SKIN_BONE.head) T.headWorld.copy(T.m);
  T.m.multiply(T.rest[index]);
  const e = T.m.elements;
  const out = skins3d.bones.data;
  let at = (boneRow * SKIN_BONES.length + index) * 12;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[at++] = e[c * 4 + r];
}

function writeBones(shape, row) {
  if (!skinTemp.ready) makeSkinTemp();
  const T = skinTemp;
  const B = SKIN_BONE;
  const M = MODEL;
  const rig = shape.userData.rig;
  boneRow = row;
  boneWorld = rig.turn.matrixWorld;
  // Hips, waist, chest, neck, head
  T.hipsP.copy(rig.hips.position);
  putBone(B.hips, T.hipsP, T.none);
  T.waist.copy(T.hipsP).add(rig.torso.position);
  T.torso.copy(rig.torso.quaternion);
  putBone(B.spine, T.waist, T.half.slerpQuaternions(T.none, T.torso, 0.5));
  putBone(B.torso, T.waist, T.torso);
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
    putBone(at, T.hip, T.half.slerpQuaternions(T.none, T.q, 0.5));
    putBone(at + 1, T.hip, T.q);
    putBone(at + 2, T.knee, T.half.slerpQuaternions(T.q, T.q2, 0.5));
    putBone(at + 3, T.knee, T.q2);
    putBone(at + 4, T.ankle, T.q3);
  }
  // Arms: animate.js has put the shoulder, the elbow and the hand
  const A = shape.userData.anim;
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? -1 : 1;
    const arm = k === 0 ? rig.armL : rig.armR;
    const at = k === 0 ? B.swingL : B.swingR;   // swing, upper, elbow, fore, hand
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
    // Two-bone IK again, now to the wrist, with the elbow on the same side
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
    putBone(at, T.shoulder, T.q);
    armFrame(T.dir, T.hinge, T.q);
    putBone(at + 1, T.shoulder, T.q);
    armFrame(T.dir2, T.hinge, T.q2);
    putBone(at + 2, T.elbow, T.half.slerpQuaternions(T.q, T.q2, 0.5));
    putBone(at + 3, T.elbow, T.q2, longer);
    putBone(at + 4, T.hand, T.q3);
  }
}

// Another graphics level needs other drawings: load them at once
onGraphicsChange(function () { skins3d.fresh = 2; });
