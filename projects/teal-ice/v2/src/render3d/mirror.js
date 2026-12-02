// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/mirror.js
// =====================================================================
//  What this file does:
//    A CHEAP MIRROR IMAGE in the ice (MEDIUM and HIGH): the players, the
//    boards with their ads and the red goal frames show faintly upside
//    down in the ice, so it looks wet and polished like TV ice.
//
//    THE TRICK (no second camera needed)
//    A real mirror image is the same thing flipped upside down under the
//    ice. So we simply draw the players, boards and nets a second time,
//    flipped (height -> minus height), with a faint, flat material:
//      1. the ice is drawn first;
//      2. then the flipped copies, but ONLY where they are "behind" the
//         ice (the graphics card's depth test is turned around), so they
//         only show up through the ice and never on top of the boards or
//         the crowd. They fade out the deeper they are under the ice;
//      3. then everything else is drawn normally on top.
//    The flipped players reuse the players' own batches (instancing), so
//    the whole mirror costs about 20 extra draw calls and no extra
//    pictures. HIGH also keeps its blurred "real" reflection (ice.js).
//
//    It only draws; it never changes the game.
//
//  Provides: MIRROR3D, mirror3d, buildMirror3d, buildPlayerMirrors3d,
//            clearPlayerMirrors3d
//  Needs:    THREE, NHL.r3d, gfx / onGraphicsChange (quality.js),
//            players3d (players.js), ice3d (ice.js)
// =====================================================================

'use strict';

const MIRROR3D = {
  STRENGTH: 0.22,       // how visible the mirror image is right at the ice (0..1)
  FADE: 1.3,            // metres under the ice where it has faded away (feet show most, heads least)
  CONTACT: 0.7,         // extra strength right at the ice (skate blades, the puck, the bottom of the boards)
  TINT: 0xaec4d2,       // the ice colours the image a little blue-grey
  LAYER: 3,             // a layer the mirror camera of HIGH's real reflection doesn't see
};

const mirror3d = {
  group: null,          // the flipped boards and nets (built once)
  players: [],          // flipped copies of the players' batches
  materials: {},        // 'colors' (vertex colours) and 'map' (a picture)
  on: false,
};

// The flat, faint material of the mirror image
function mirrorMaterial(kind, map) {
  const key = kind + (map ? map.uuid : '');
  if (mirror3d.materials[key]) return mirror3d.materials[key];
  const material = new THREE.MeshBasicMaterial({
    color: MIRROR3D.TINT,
    vertexColors: kind === 'colors',
    map: map || null,
    depthWrite: false,
    depthFunc: THREE.GreaterDepth,          // only where the ice is in front (see THE TRICK)
    blending: THREE.CustomBlending,         // normal see-through mixing, but kept in the "solid" group
    blendSrc: THREE.SrcAlphaFactor,         // so it is drawn right after the ice
    blendDst: THREE.OneMinusSrcAlphaFactor,
    fog: true,
  });
  material.onBeforeCompile = function (shader) {
    shader.uniforms.uStrength = { value: MIRROR3D.STRENGTH };
    shader.uniforms.uFade = { value: MIRROR3D.FADE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vDepth;\nvarying vec2 vSpot;')
      .replace('#include <project_vertex>', [
        '#include <project_vertex>',
        '  vec4 mirrorWorld = vec4(transformed, 1.0);',
        '  #ifdef USE_INSTANCING',
        '    mirrorWorld = instanceMatrix * mirrorWorld;',
        '  #endif',
        '  mirrorWorld = modelMatrix * mirrorWorld;',
        '  vDepth = -mirrorWorld.y;   // how far under the ice',
        '  vSpot = mirrorWorld.xz;',
      ].join('\n'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vDepth;\nvarying vec2 vSpot;\nuniform float uStrength;\nuniform float uFade;')
      .replace('#include <dithering_fragment>', [
        '#include <dithering_fragment>',
        '  // things outside the boards (players on the bench) are hidden by the boards',
        '  if (abs(vSpot.x) > ' + (RINK.length / 2 + 0.05).toFixed(2) + ' || abs(vSpot.y) > ' + (RINK.width / 2 + 0.05).toFixed(2) + ') discard;',
        '  // fades with depth, plus a crisper, stronger image right at the ice (skates and blades)',
        '  gl_FragColor.a = uStrength * (1.0 - smoothstep(0.0, uFade, vDepth)) + uStrength * ' + MIRROR3D.CONTACT.toFixed(2) + ' * exp(-vDepth * 12.0);',
      ].join('\n'));
  };
  material.customProgramCacheKey = function () { return 'ice-mirror-' + kind; };
  mirror3d.materials[key] = material;
  return material;
}

// A flipped copy of a mesh (same shape, flipped upside down at the ice)
function flippedCopy(mesh, material) {
  const copy = new THREE.Mesh(mesh.geometry, material);
  copy.matrixAutoUpdate = false;
  copy.matrix.copy(mesh.matrixWorld).premultiply(new THREE.Matrix4().makeScale(1, -1, 1));
  copy.renderOrder = -1;
  copy.layers.set(MIRROR3D.LAYER);
  return copy;
}

// The boards (with ads and the kick plate) and the goal frames: built once.
// Meshes marked with userData.mirror (rink.js, nets.js) are copied.
function buildMirror3d() {
  const scene = NHL.r3d.scene;
  const group = new THREE.Group();
  group.name = 'mirror';
  scene.updateMatrixWorld(true);
  scene.traverse(function (o) {
    if (!o.isMesh || !o.userData.mirror) return;
    const m = o.material.map ? mirrorMaterial('map', o.material.map) : mirrorMaterial('colors');
    group.add(flippedCopy(o, m));
  });
  scene.add(group);
  mirror3d.group = group;
  // The ice is drawn before the mirror image (see THE TRICK)
  if (ice3d.mesh) ice3d.mesh.renderOrder = -2;
  NHL.r3d.camera.layers.enable(MIRROR3D.LAYER);
  applyMirrorLevel(gfx());
  onGraphicsChange(applyMirrorLevel);
}

// Flipped copies of the players' batches (called by players.js after
// every rebuild). They SHARE the batches' positions, so moving the
// players moves their mirror images for free.
function buildPlayerMirrors3d(batches, group) {
  clearPlayerMirrors3d();
  for (const b of batches) {
    if (b.mesh.material.userData.isBlob || b.mesh.material.userData.noMirror) continue;
    // only the players on the ice (the bench is behind the boards: no mirror image)
    const count = b.onIce === undefined ? b.slots.length : b.onIce;
    if (!count) continue;
    const copy = new THREE.InstancedMesh(b.mesh.geometry, mirrorMaterial('colors'), b.slots.length);
    copy.count = count;
    copy.instanceMatrix = b.mesh.instanceMatrix;     // the same positions as the real players
    copy.matrixAutoUpdate = false;
    copy.matrix.makeScale(1, -1, 1);
    copy.frustumCulled = false;
    copy.renderOrder = -1;
    copy.layers.set(MIRROR3D.LAYER);
    copy.visible = mirror3d.on;
    group.add(copy);
    mirror3d.players.push(copy);
  }
}

function clearPlayerMirrors3d() {
  for (const m of mirror3d.players) if (m.parent) m.parent.remove(m);
  mirror3d.players = [];
}

function applyMirrorLevel(level) {
  mirror3d.on = !!level.mirror;
  if (mirror3d.group) mirror3d.group.visible = mirror3d.on;
  for (const m of mirror3d.players) m.visible = mirror3d.on;
}
