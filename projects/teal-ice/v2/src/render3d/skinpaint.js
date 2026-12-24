// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/skinpaint.js
// =====================================================================
//  What this file does:
//    PAINTS the new players (skaterskin.js). The body itself has no
//    picture on it; these lines of shader code work out the colour of
//    every spot while it is drawn, from where on the body it is:
//      - which bones pull on it (skinBones);
//      - team colours, hem and sleeve stripes, name, numbers, crest;
//      - brows, lips, eyes; the air holes of the helmet;
//      - FOLDS IN THE CLOTH: one small picture (foldPicture) with light
//        and dark folds for the shirt, the sleeves and the pants. It costs
//        almost nothing, so players far away and on LOW have folds too.
//    Names and numbers that would be too small to read fade away instead
//    of turning into crumbs.
//
//  Provides: skinBones, skinColours, foldPicture, shirtDrape, sleeveDrape,
//            pantsDrape
//  Needs:    THREE, clay.js, skaterbody.js, models.js
// =====================================================================

'use strict';

// ---------------------------------------------------------------------
//  FOLDS: how the cloth hangs (about -1..1: above 0 = a hill, below = a valley)
// ---------------------------------------------------------------------
// The same formulas bend the real shape (skaterbody.js, the two finer nets)
// and paint the fold picture, so shape and paint always agree.

// The shirt's body. back: true = behind; h = metres above the waist; z = metres to his right
function shirtDrape(back, h, z, round) {
  const side = z < 0 ? -1 : 1;
  // long folds from the armpit across to the other hip, spread like a fan
  const dx = 0.235 - Math.abs(z);
  const dy = 0.38 - h;
  const r = Math.hypot(dx, dy);
  const a = Math.atan2(dy, dx);
  let up = hill(0.17, 0.2, r) * clayFolds(a * 3.4 + side * 7.3 + (back ? 21 : 0), r * 2.2, 3.5, round) * 0.9;
  // below the chest the cloth hangs: long upright folds that lean out a little
  up += ramp(0.22, -0.02, h) * clayFolds(z * (14 - h * 9) + 4.2, h * 1.5 + 9, back ? 5.5 : 1.5, round) * 0.8;
  // and it sags in one or two wide bows just above the stripes
  up += hill(0.03, 0.16, h) * clayFolds(z * 2.4 + 3, h * 8 + Math.cos(z * 9) * 0.9, back ? 8.5 : 2.5, round) * 0.4;
  return up;
}
// The sleeve. along = metres from the shoulder; across = metres over the sleeve; side: -1 left, 1 right
function sleeveDrape(along, across, side) {
  // rings pushed together at the elbow, long slanting folds above and below it
  return hill(0.29, 0.13, along) * clayFolds(along * 25 + across * 4, across * 7 + 3, side + 1.5) +
    (1 - hill(0.29, 0.1, along)) * ramp(0.02, 0.1, along) * clayFolds(along * 10 + across * 11, across * 13 - along * 4 + 7, side * 2 + 3.5) * 0.8;
}
// The pants. along = metres down the thigh; front = metres to the front of its middle
function pantsDrape(along, front) {
  return hill(0.05, 0.14, along) * clayFolds(along * 17 + 3, front * 7, 2.5) + clayFolds(along * 5, front * 14 + 5, 1.5) * 0.45;
}

// The fold picture: four strips side by side: shirt front, shirt back, sleeve, pants.
// Light from above (and a little from one side): the upper side of a fold is
// lighter, the lower side darker, the valley dark.
const FOLDS = { W: 256, H: 128, AMOUNT: 1.15 };
let foldTexture = null;
function foldPicture() {
  if (foldTexture) return foldTexture;
  const data = new Uint8Array(FOLDS.W * FOLDS.H * 4);
  const strip = FOLDS.W / 4;
  const at = [
    function (u, v) { return shirtDrape(false, v * 0.9 - 0.25, (u - 0.5) * 0.62) * 0.009; },
    function (u, v) { return shirtDrape(true, v * 0.9 - 0.25, (u - 0.5) * 0.62) * 0.009; },
    function (u, v) { return sleeveDrape(v * 0.56, (u - 0.5) * 0.24, 1) * -0.009; },   // (v runs DOWN the arm)
    function (u, v) { return pantsDrape(v * 0.55 - 0.15, (u - 0.5) * 0.34) * -0.006; },
  ];
  const tall = [0.9, 0.9, 0.56, 0.55];
  for (let y = 0; y < FOLDS.H; y++) for (let x = 0; x < FOLDS.W; x++) {
    const k = Math.floor(x / strip);
    const u = (x - k * strip + 0.5) / strip;
    const v = (y + 0.5) / FOLDS.H;
    const e = 0.008;
    const here = at[k](u, v);
    const slope = (at[k](u, v + e) - at[k](u, v - e)) / (2 * e * tall[k]);
    const lean = (at[k](u + e, v) - at[k](u - e, v)) / (2 * e * 0.5);
    const light = Math.max(-0.4, Math.min(0.28, -slope * 0.6 - lean * 0.5 + Math.min(0, here * (k > 1 ? -1 : 1)) * 9));
    const i = (y * FOLDS.W + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = Math.round((0.5 + light * 0.5) * 255);
    data[i + 3] = 255;
  }
  foldTexture = new THREE.DataTexture(data, FOLDS.W, FOLDS.H, THREE.RGBAFormat);
  foldTexture.magFilter = THREE.LinearFilter;
  foldTexture.minFilter = THREE.LinearMipmapLinearFilter;
  foldTexture.generateMipmaps = true;
  foldTexture.needsUpdate = true;
  return foldTexture;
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
  shader.uniforms.uFold = uniforms.uFold;
  shader.vertexShader = skinBones(shader.vertexShader)
    .replace('#include <common>', '#include <common>\nattribute vec3 aKit;\nattribute vec3 aRest;\nflat varying float vWho;\nflat varying float vZone;\nvarying vec2 vKit;\nvarying vec3 vRest;')
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vWho = aWho; vZone = aKit.x; vKit = aKit.yz; vRest = aRest;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', [
      '#include <common>',
      'uniform sampler2D uKit;',
      'uniform sampler2D uPrint;',
      'uniform sampler2D uFold;',
      'flat varying float vWho;',
      'flat varying float vZone;',
      'varying vec2 vKit;',
      'varying vec3 vRest;',
      'vec4 kitCell(int i) { return texelFetch(uKit, ivec2(i, int(vWho + 0.5)), 0); }',
      'float kitBand(float a, float b, float x, float w) { return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }',
      'float holeAt(vec3 p, vec3 a, vec3 b) { vec3 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }',
      '// a piece of the name and number picture at p, in this player\'s cell. small = from how many',
      '// dots of the picture per dot of the screen it is too small to read (then it is not there at all)',
      'vec4 kitPrint(vec2 cell, vec2 p, vec4 box, vec2 dx, vec2 dy, float small) {',
      '  if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0) return vec4(0.0);',
      '  float seen = 1.0 - smoothstep(small * 0.75, small, length(vec2(dx.y, dy.y)) * box.w * ' + f(MODEL.CELL_H) + ');',
      '  if (seen <= 0.0) return vec4(0.0);',
      '  vec2 size = vec2(' + f(1 / MODEL.ATLAS_COLS) + ', ' + f(1 / MODEL.ATLAS_ROWS) + ') * box.zw;',
      '  vec4 c = textureGrad(uPrint, cell + vec2(' + f(1 / MODEL.ATLAS_COLS) + ', ' + f(1 / MODEL.ATLAS_ROWS) + ') * box.xy + p * size, dx * size, dy * size);',
      '  return vec4(c.rgb / max(c.a, 0.05), smoothstep(0.3, 0.7, c.a) * seen);',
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
      '      if (vRest.x > 0.03) cloth = mix(cloth, S, smoothstep(0.0, 0.004, vRest.y - 0.508 - abs(vRest.z) * 1.05));   // (a V in front)',
      '      if (b > 1.18) {',
      '        float down = dot(vec3(vRest.xy, abs(vRest.z)) - ' + v3(E) + ', ' + v3(skinRest.foreDirR) + ');   // metres from the elbow',
      '        float up1 = dot(vec3(vRest.xy, abs(vRest.z)) - ' + v3(E) + ', ' + v3(D) + ');',
      '        down = mix(up1, down, smoothstep(-0.075, 0.075, up1 + down));   // (the same bend as the cloth itself)',
      '        float w2 = max(fwidth(down), 0.0006);',
      '        cloth = mix(cloth, S, kitBand(0.078, 0.146, down, w2));',
      '        cloth = mix(cloth, A, kitBand(0.105, 0.119, down, w2));',
      '      }',
      '      vec4 ink = vec4(0.0);',
      '      float side = vRest.z < 0.0 ? -1.0 : 1.0;',
      '      vec3 arm = vec3(vRest.x, vRest.y - ' + f(MODEL.SHOULDER_Y) + ', abs(vRest.z) - ' + f(MODEL.SHOULDER_Z) + ');',
      '      float outward = dot(arm, ' + v3(O) + ');',
      '      if (outward > 0.045 && abs(vRest.z) > 0.2) {',
      '        vec2 k = vec2(side / 0.17, -1.0 / 0.17);',
      '        vec2 p = vec2(dot(arm, ' + v3(X) + '), dot(arm, ' + v3(D) + ') - 0.095) * k + 0.5;',
      '        ink = kitPrint(cell, p, vec4(0.75, 0.0, 0.25, 0.5), vec2(dot(rdx, ' + v3(X) + '), dot(rdx, ' + v3(D) + ')) * k, vec2(dot(rdy, ' + v3(X) + '), dot(rdy, ' + v3(D) + ')) * k, 4.2);',
      '      } else if (vRest.x < 0.0 && vRest.y > 0.437) {   // the name, across the shoulders',
      '        vec2 k = vec2(1.0 / 0.4, 1.0 / 0.122);',
      '        ink = kitPrint(cell, vec2(vRest.z * k.x + 0.5, (vRest.y - 0.417) * k.y), vec4(0.0, 0.71875, 0.75, 0.28125), rdx.zy * k, rdy.zy * k, 2.9);',
      '      } else if (vRest.x < 0.0) {   // the big number: a third of the back',
      '        vec2 k = vec2(1.0 / 0.595, 1.0 / 0.35);',
      '        ink = kitPrint(cell, vec2(vRest.z * k.x + 0.5, (vRest.y - 0.108) * k.y), vec4(0.0, 0.09375, 0.75, 0.59375), rdx.zy * k, rdy.zy * k, 10.0);',
      '      } else {',
      '        vec2 k = vec2(-1.0 / 0.215, 1.0 / 0.215);',
      '        ink = kitPrint(cell, vec2(vRest.z * k.x + 0.5, (vRest.y - 0.2) * k.y), vec4(0.75, 0.5, 0.25, 0.5), rdx.zy * k, rdy.zy * k, 9.0);',
      '      }',
      '      cloth = mix(cloth, ink.rgb, ink.a);',
      '      // the folds, painted (foldPicture)',
      '      vec2 fold = b > 1.0 ? vec2(0.625 + clamp(dot(arm, ' + v3(X) + ') / 0.96, -0.115, 0.115), (b - 1.0) / 0.56)',
      '        : vec2((vRest.x < 0.0 ? 0.375 : 0.125) + clamp(vRest.z / 2.48, -0.115, 0.115), (vRest.y + 0.25) / 0.9);',
      '      float much = b > 1.0 ? smoothstep(1.05, 1.14, b) : 1.0 - smoothstep(0.17, 0.235, abs(vRest.z)) * smoothstep(0.18, 0.3, vRest.y);   // (body and sleeve meet softly)',
      '      cloth *= 1.0 + (texture2D(uFold, fold).r * 2.0 - 1.0) * much * ' + f(FOLDS.AMOUNT) + ';',
      '    } else if (vZone < 2.5) {',
      '      // PANTS: a stripe down the outside',
      '      cloth = kitCell(3).rgb;',
      '      float w = max(fwidth(vRest.x), 0.0006);',
      '      cloth = mix(cloth, kitCell(1).rgb, kitBand(-0.026, 0.026, vRest.x, w) * step(0.075, vRest.z) * step(0.06, vRest.y));',
      '      cloth *= 1.0 + (texture2D(uFold, vec2(0.875 + clamp(vRest.x / 1.36, -0.115, 0.115), (vRest.y + 0.15) / 0.55)).r * 2.0 - 1.0) * 0.9;',
      '    } else if (vZone < 3.5) {',
      '      // SOCKS',
      '      cloth = kitCell(0).rgb;',
      '      cloth = mix(cloth, kitCell(1).rgb, kitBand(0.46, 0.72, vKit.x, wide));',
      '      cloth = mix(cloth, kitCell(2).rgb, kitBand(0.572, 0.612, vKit.x, wide));',
      '      cloth = mix(cloth, vec3(0.03), smoothstep(0.735, 0.745, vKit.x));   // (inside the boot: dark)',
      '    } else if (vZone < 4.5) {',
      '      cloth = kitCell(4).rgb;',
      '      // the air holes: clean slots, the same left and right',
      '      vec3 h = vec3(vRest.xy, abs(vRest.z));',
      '      float hole = min(min(holeAt(h, vec3(0.088, 0.22, 0.034), vec3(0.046, 0.251, 0.036)), holeAt(h, vec3(0.008, 0.264, 0.036), vec3(-0.044, 0.262, 0.035))),',
      '        min(holeAt(h, vec3(0.071, 0.198, 0.074), vec3(0.03, 0.222, 0.078)), holeAt(h, vec3(-0.012, 0.229, 0.079), vec3(-0.062, 0.222, 0.076))));',
      '      float edge = max(fwidth(hole), 0.0004);',
      '      float dark = smoothstep(0.0068 + edge, 0.0068 - edge, hole);',
      '      cloth *= 1.0 - 0.9 * dark;',
      '      cloth += 0.05 * smoothstep(0.0068, 0.0076, hole) * smoothstep(0.0092 + edge, 0.0084, hole);   // (the rim catches the light)',
      '      shine *= 1.0 - dark;',
      '      if (vRest.x < 0.0) {',
      '        vec2 k = vec2(1.0 / 0.085, 1.0 / 0.075);',
      '        vec4 ink = kitPrint(cell, vec2(vRest.z * k.x + 0.5, (vRest.y - 0.095) * k.y), vec4(0.75, 0.0, 0.25, 0.5), rdx.zy * k, rdy.zy * k, 4.2);',
      '        cloth = mix(cloth, ink.rgb, ink.a);',
      '      }',
      '    } else if (vZone < 5.5) {',
      '      cloth = kitCell(5).rgb;',
      '    } else if (vZone < 6.5) {',
      '      vec4 s = kitCell(6);',
      '      cloth = s.rgb;',
      '      float m = abs(vRest.z);',
      '      // simple eyes, for the light body (the finer ones have real eyes in front of these)',
      '      if (vRest.x > 0.05) cloth *= mix(vec3(1.0), vec3(0.10, 0.085, 0.08), smoothstep(1.25, 0.55, length(vec2((m - 0.0315) / 0.0145, (vRest.y - 0.112) / 0.0068))));',
      '      if (vRest.x > 0.05 && vRest.y > 0.122) {',
      '        // the brows: soft, thin, a little lighter than the hair, and level (nobody is angry)',
      '        float arch = 0.1355 + 0.0042 * sin(clamp((m - 0.012) / 0.042, 0.0, 1.0) * 2.7) - 0.004 * smoothstep(0.034, 0.053, m);',
      '        float thick = mix(0.0034, 0.0014, smoothstep(0.014, 0.05, m));',
      '        float brow = smoothstep(thick + 0.0018, thick - 0.0016, abs(vRest.y - arch)) * smoothstep(0.009, 0.017, m) * smoothstep(0.054, 0.045, m);',
      '        cloth = mix(cloth, kitCell(7).rgb * 0.8 + s.rgb * 0.2, brow * 0.72);',
      '      }',
      '      if (vRest.x > 0.085 && m < 0.03) {',
      '        // the lips, and the line between them',
      '        float lip = 0.0066 * (1.0 - m * m * 1700.0) - abs(vRest.y - 0.0497);',
      '        cloth *= mix(vec3(1.0), vec3(0.95, 0.73, 0.71), smoothstep(-0.0012, 0.0014, lip));',
      '        cloth *= 1.0 - 0.6 * smoothstep(0.0013, 0.0003, abs(vRest.y - 0.0504 + m * m * 3.0)) * smoothstep(0.025, 0.019, m);',
      '      }',
      '      cloth = mix(cloth, kitCell(7).rgb * 0.9 + s.rgb * 0.12, vKit.x * s.a);',
      '    } else if (vZone < 7.5) {',
      '      cloth = kitCell(7).rgb;',
      '    } else if (vZone < 8.5) {',
      '      // the eye: an almond shape in a skin-coloured lid; white, iris, pupil, lashes',
      '      vec4 s = kitCell(6);',
      '      float eu = (abs(vRest.z) - 0.0318) / 0.0145;',
      '      float ev = (vRest.y - 0.1120) / 0.0145;',
      '      float open = 1.0 - eu * eu * 1.25;',
      '      float top = 0.36 * open + 0.05 * eu;',
      '      float bottom = -0.31 * open + 0.03 * eu;',
      '      float soft = fwidth(ev) + 0.02;',
      '      float inside = smoothstep(-soft, soft, min(top - ev, ev - bottom));',
      '      float r = length(vec2(vRest.y - 0.1124, abs(vRest.z) - 0.0314));',
      '      float blue = step(0.045, kitCell(7).r);',
      '      vec3 iris = mix(vec3(0.075, 0.04, 0.02), vec3(0.10, 0.16, 0.19), blue) * (0.7 + 110.0 * r);',
      '      vec3 ball = mix(iris, vec3(0.40, 0.375, 0.365), smoothstep(0.0055, 0.0063, r)) * smoothstep(0.0020, 0.0026, r);',
      '      ball *= 1.0 - 0.45 * smoothstep(top - 0.30, top, ev);                      // (the shadow of the lid)',
      '      vec3 lid = s.rgb * mix(vec3(0.93, 0.86, 0.84), vec3(0.65, 0.57, 0.54), smoothstep(-0.1, 0.45, ev));   // (dark above, like the skin in the hollow around it)',
      '      lid *= 1.0 - 0.30 * smoothstep(0.10, 0.0, abs(ev - top - 0.32 * max(open, 0.0) - 0.06)) * step(0.0, open);',
      '      lid = mix(lid, s.rgb * 0.16, 0.85 * smoothstep(0.13 + soft, 0.03, abs(ev - top - 0.02)) * step(eu * eu, 0.86));',
      '      lid = mix(lid, s.rgb * 0.45, 0.4 * smoothstep(0.10 + soft, 0.0, abs(ev - bottom + 0.02)) * step(eu * eu, 0.8));',
      '      cloth = mix(lid, ball, inside);',
      '      shine = mix(0.2, 0.85, inside);',
      '    } else {',
      '      // THE GOALIE\'S GEAR (goaliebody.js): white leather with our own design in the team\'s colours',
      '      vec3 P = kitCell(0).rgb;',
      '      vec3 S = kitCell(1).rgb;',
      '      vec3 A = kitCell(2).rgb;',
      '      vec3 dark = vec3(0.035);',
      '      vec3 white = vec3(0.70, 0.71, 0.72);',
      '      float x = vRest.x;',
      '      float y = vRest.y;',
      '      float z = vRest.z;',
      '      float wy = max(length(vec2(rdx.y, rdy.y)), 0.0006);',
      '      float wz = max(length(vec2(rdx.z, rdy.z)), 0.0006);',
      '      if (vZone < 9.5) {',
      '        // LEG PAD: y = up from the knee, z = outside',
      '        cloth = white;',
      '        float slant = y - z * 0.45;',
      '        cloth = mix(cloth, P, 1.0 - smoothstep(-0.215, -0.215 + wy, slant));',
      '        cloth = mix(cloth, A, kitBand(-0.222, -0.198, slant, wy));',
      '        cloth = mix(cloth, S, kitBand(-0.345, -0.300, slant, wy));',
      '        float rise = y + z * 0.3;',
      '        cloth = mix(cloth, P, smoothstep(0.128, 0.128 + wy, rise));',
      '        cloth = mix(cloth, A, kitBand(0.110, 0.130, rise, wy));',
      '        // seams: between the knee rolls, down the face, along the outer roll',
      '        float seam = max(max(kitBand(-0.0026, 0.0026, abs(y - 0.025) - 0.028, wy), kitBand(-0.0026, 0.0026, abs(y - 0.025) - 0.086, wy)),',
      '          max(kitBand(0.044, 0.049, abs(z + 0.012), wz) * step(y, -0.062), kitBand(0.083, 0.088, z, wz)));',
      '        cloth *= 1.0 - 0.42 * seam * step(0.08, x);',
      '        float back = 1.0 - smoothstep(0.062, 0.066, x);',
      '        cloth = mix(cloth, mix(P, S, step(0.5, step(abs(y + 0.17), 0.03))) * 0.8, back * step(0.088, abs(z)));',
      '        cloth = mix(cloth, dark, back * step(abs(z), 0.088));',
      '        cloth = mix(cloth, dark * 1.6, 1.0 - smoothstep(-0.425, -0.42, y - 0.3 * (x - 0.07)));   // the rubber edge at the skate',
      '      } else if (vZone < 10.5) {',
      '        // BLOCKER: u = up the board, v = across it (the board is turned a little on the stick)',
      '        float u = y * 0.966 - z * 0.259;',
      '        float v = y * 0.259 + z * 0.966 - 0.012;',
      '        cloth = white;',
      '        cloth = mix(cloth, P, kitBand(-0.128, 0.146, u, wy) * kitBand(-0.066, 0.066, v, wz));',
      '        cloth = mix(cloth, A, kitBand(-0.030, -0.006, u - v * 0.7, wy) * kitBand(-0.066, 0.066, v, wz));',
      '        cloth = mix(cloth, S, kitBand(-0.075, -0.030, u - v * 0.7, wy) * kitBand(-0.066, 0.066, v, wz));',
      '        cloth *= 1.0 - 0.4 * max(kitBand(-0.0022, 0.0022, abs(v) - 0.068, wz) * step(abs(u - 0.009), 0.137), kitBand(-0.0022, 0.0022, abs(u - 0.009) - 0.137, wy) * step(abs(v), 0.068));',
      '        cloth = mix(cloth, kitCell(5).rgb, 1.0 - smoothstep(0.034, 0.037, x));',
      '      } else if (vZone < 11.5) {',
      '        // CATCHING GLOVE: white leather, a team-coloured thumb and cuff, a web of laces between thumb and fingers',
      '        vec2 q = vec2(z - 0.012, y - 0.105);',
      '        float r = length(q);',
      '        float a = atan(q.y, q.x);',
      '        float wr = max(length(vec2(length(rdx), length(rdy))), 0.0006);',
      '        cloth = white;',
      '        // thumb side and little-finger side in team colour, with an accent line',
      '        float thumb = q.x * 0.55 - q.y * 0.84 - 0.034;',
      '        cloth = mix(cloth, P, smoothstep(0.0, wr, thumb) * step(-0.09, q.y) * step(0.0, q.x));',
      '        cloth = mix(cloth, A, kitBand(-0.007, 0.0, thumb, wr) * step(0.0, q.x) * step(-0.09, q.y));',
      '        cloth = mix(cloth, P, smoothstep(0.118, 0.118 + wr, -q.x - 0.28 * q.y + 0.03));',
      '        // seams between the fingers',
      '        float fingers = step(0.075, r) * step(1.5, a) * step(a, 2.9);',
      '        cloth *= 1.0 - 0.4 * fingers * smoothstep(0.0024 + wr, 0.0024, abs(fract((a - 1.5) / 0.35 + 0.5) - 0.5) * 0.35 * r);',
      '        // the web: two straps up, four across, dark behind them',
      '        vec2 k = vec2(q.x * 0.814 - q.y * 0.581, q.x * 0.581 + q.y * 0.814);   // (k.y runs from the pocket out to the rim)',
      '        float web = step(abs(k.x), 0.036) * kitBand(0.052, 0.146, k.y, wr) * step(-0.03, x);',
      '        float strap = max(kitBand(-0.0045, 0.0045, abs(k.x) - 0.0165, wr), kitBand(-0.0042, 0.0042, abs(fract((k.y - 0.052) / 0.0235) - 0.5) * 0.0235 - 0.0005, wr));',
      '        strap = max(strap, kitBand(0.031, 0.05, abs(k.x), wr));',
      '        cloth = mix(cloth, mix(dark, white * 0.82, strap), web);',
      '        cloth *= 1.0 - 0.3 * smoothstep(0.075, 0.0, length(q - vec2(0.022, 0.026)));      // (the pocket is worn and dark)',
      '        cloth = mix(cloth, S, kitBand(-0.099, -0.060, y, wy));',
      '        cloth = mix(cloth, A, kitBand(-0.065, -0.056, y, wy));',
      '        cloth = mix(cloth, P * 0.9, (1.0 - smoothstep(-0.034, -0.030, x)) * step(-0.05, y));',
      '      } else if (vZone < 12.5) {',
      '        // MASK: a sweeping band from the chin over the temples, a stripe over the top',
      '        float m = abs(z);',
      '        cloth = P;',
      '        float sweep = y - 0.062 - 0.95 * (0.13 - x) * 0.62;',
      '        float ws = max(fwidth(sweep), 0.0006);',
      '        cloth = mix(cloth, white, 1.0 - smoothstep(-0.004, -0.004 + ws, sweep));',
      '        cloth = mix(cloth, A, kitBand(-0.014, 0.004, sweep, ws));',
      '        cloth = mix(cloth, S, kitBand(-0.046, -0.022, sweep, ws));',
      '        float topBand = step(0.165, y + 0.4 * (0.02 - min(x, 0.02)));',
      '        cloth = mix(cloth, white, topBand * (1.0 - smoothstep(0.034, 0.034 + wz, m)));',
      '        cloth = mix(cloth, S, topBand * (1.0 - smoothstep(0.024, 0.024 + wz, m)));',
      '        cloth = mix(cloth, A, topBand * (1.0 - smoothstep(0.007, 0.007 + wz, m)));',
      '        // the back plate, with a dark gap and straps',
      '        float gap = kitBand(-0.079, -0.066, x + 0.1 * (y - 0.14), max(length(vec2(rdx.x, rdy.x)), 0.0006));',
      '        cloth = mix(cloth, mix(vec3(0.02), white * 0.7, step(abs(abs(y - 0.13) - 0.036), 0.009)), gap * step(y, 0.225));',
      '        if (vKit.x > 0.5 && x > 0.04) {',
      '          // (far away there is no real opening: paint the face behind the cage)',
      '          float hole = max(abs(z) / 0.08, abs(y - 0.098) / 0.056);',
      '          float in1 = 1.0 - smoothstep(0.92, 1.05, hole);',
      '          vec3 deep = mix(vec3(0.02), kitCell(6).rgb * 0.4, 0.7);',
      '          deep = mix(deep, vec3(0.45), 0.5 * max(kitBand(-0.004, 0.004, abs(z) - 0.022, wz), kitBand(-0.004, 0.004, abs(y - 0.098) - 0.018, wy)));',
      '          cloth = mix(cloth, deep, in1);',
      '          shine *= 1.0 - 0.7 * in1;',
      '        }',
      '      } else {',
      '        // THE STICK: 0 = shaft, 1 = paddle, 2 = blade, 3 = knob',
      '        if (vKit.x < 0.5) { cloth = mix(vec3(0.62), vec3(0.02), step(y, 0.13)); cloth = mix(cloth, white * 0.9, step(0.52, y)); }',
      '        else if (vKit.x < 1.5) {',
      '          cloth = white;',
      '          cloth = mix(cloth, P, kitBand(-0.50, -0.20, y, wy));',
      '          cloth = mix(cloth, A, kitBand(-0.52, -0.495, y, wy) + kitBand(-0.205, -0.18, y, wy));',
      '        } else if (vKit.x < 2.5) {',
      '          float turn = -z + 0.35 * y;',
      '          cloth = mix(vec3(0.022), vec3(0.055), step(0.5, fract(turn * 30.0)));   // black tape',
      '          cloth = mix(cloth, white, 1.0 - smoothstep(0.02, 0.021, turn));',
      '        } else cloth = white * 0.9;',
      '      }',
      '    }',
      detail ? [
        '    // the knitted cloth of the shirt and socks, only when you are close enough to see it',
        '    if (vZone < 3.5 && (vZone < 1.5 || vZone > 2.5)) {',
        '      float size = max(length(rdx), length(rdy));',
        '      float seen = 1.0 - smoothstep(0.00022, 0.0005, size);',
        '      if (seen > 0.0) {',
        '        vec2 knit = vec2((vRest.x + vRest.z) * 1250.0, vRest.y * 1250.0);',
        '        cloth *= 1.0 - 0.1 * seen * smoothstep(0.0, 0.8, sin(knit.x) * sin(knit.y));',
        '      }',
        '    }',
      ].join('\n') : '',
      '  }',
      '  diffuseColor.rgb = cloth * vColor;',
    ].join('\n'));
}
