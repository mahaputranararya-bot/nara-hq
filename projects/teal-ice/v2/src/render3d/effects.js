// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/effects.js
// =====================================================================
//  What this file does:
//    Shows the ice spray and the goal bursts in 3D.
//
//    The effects themselves (where each tiny particle flies, how it
//    fades) are worked out by src/render2d/effects.js, in metres on the
//    ice. Both views just draw that same list: the 2D view as little
//    squares, the 3D view as little glowing dots ("points") floating
//    just above the ice. So the two views always show the same spray.
//    (Phase 5 makes these proper 3D effects.)
//
//  Provides: buildEffects3d, updateEffects3d
//  Needs:    THREE, NHL.r3d, effects (render2d/effects.js), CONFIG, clamp
// =====================================================================

'use strict';

const effects3d = {
  points: null,      // one Three.js object that draws every particle
  positions: null,   // x, y, z for each particle
  colors: null,      // red, green, blue, see-through for each particle
  colorCache: {},    // '#ffffff' -> THREE.Color, so we don't re-read colours every frame
};

function buildEffects3d() {
  const max = CONFIG.MAX_PARTICLES;
  effects3d.positions = new Float32Array(max * 3);
  effects3d.colors = new Float32Array(max * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(effects3d.positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(effects3d.colors, 4));   // 4 = with see-through
  geometry.setDrawRange(0, 0);
  const pointMaterial = new THREE.PointsMaterial({
    size: 0.22,               // metres (dots further away look smaller)
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  effects3d.points = new THREE.Points(geometry, pointMaterial);
  effects3d.points.frustumCulled = false;   // the dots move around; always draw them
  effects3d.points.renderOrder = 3;
  NHL.r3d.scene.add(effects3d.points);
}

function colorOf(css) {
  if (!effects3d.colorCache[css]) effects3d.colorCache[css] = new THREE.Color(css);
  return effects3d.colorCache[css];
}

// Copy the particle list into the 3D dots (every frame)
function updateEffects3d() {
  const list = effects.particles;
  const count = Math.min(list.length, CONFIG.MAX_PARTICLES);
  for (let i = 0; i < count; i++) {
    const p = list[i];
    effects3d.positions[i * 3] = p.x;
    effects3d.positions[i * 3 + 1] = 0.1 + p.size * 0.03;   // bigger bits fly a little higher
    effects3d.positions[i * 3 + 2] = p.y;
    const c = colorOf(p.color);
    effects3d.colors[i * 4] = c.r;
    effects3d.colors[i * 4 + 1] = c.g;
    effects3d.colors[i * 4 + 2] = c.b;
    effects3d.colors[i * 4 + 3] = clamp(p.life / p.maxLife * 1.5, 0, 1);
  }
  const geometry = effects3d.points.geometry;
  geometry.setDrawRange(0, count);
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.color.needsUpdate = true;
}
