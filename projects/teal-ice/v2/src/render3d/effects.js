// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/effects.js
// =====================================================================
//  What this file does:
//    The 3D EFFECTS (only for the looks, they never change the game):
//
//    1. ICE SPRAY. Where each bit of spray flies across the ice is
//       worked out by src/render2d/effects.js (in metres), so both views
//       show the same spray. In 3D each bit also flies UP in a little arc
//       and falls back, and is drawn as a soft round snow flake that gets
//       smaller with distance.
//    2. PUCK TRAIL. A hard shot leaves a short, fading streak behind the
//       puck, so you can follow it.
//    3. GOAL LAMPS. A red lamp sits on the glass behind each net. When
//       a goal is scored it spins and flashes red, and (MEDIUM/HIGH) a
//       red light washes over that end of the rink. On HIGH it glows.
//    4. CONFETTI. When the Sharks win, teal, orange and white paper
//       pieces flutter down from the roof on the result screen.
//
//  Provides: buildEffects3d, updateEffects3d, updateConfetti3d,
//            startConfetti3d, goalLamps3d
//  Needs:    THREE, NHL.r3d, effects (render2d/effects.js), GOALS, RINK,
//            RINK3D, glassHeightAt (rink.js), gfx / onGraphicsChange,
//            game, CONFIG, COLORS, clamp, NHL.events
// =====================================================================

'use strict';

const FX3D = {
  SPRAY_SIZE: 0.06,        // size of a snow flake (metres)
  SPRAY_UP: [0.5, 2.2],    // how fast bits fly up (metres/second, random in this range)
  GRAVITY: 9.8,
  TRAIL_SPEED: 24,         // the puck leaves a trail above this speed (m/s)
  TRAIL_POINTS: 18,        // how many past positions make the trail
  TRAIL_TIME: 0.22,        // seconds a trail point lasts
  LAMP_TIME: 3.2,          // seconds the goal lamp stays on
  LAMP_LIGHT: 60,          // strength of the red light (MEDIUM/HIGH)
  CONFETTI: 700,           // pieces of confetti
};

const effects3d = {
  points: null,
  positions: null,
  colors: null,            // r, g, b, alpha
  sizes: null,
  colorCache: {},
  trail: null,
  trailPoints: [],         // { x, y, age }
  lamps: [],               // { dome, light, timer }
  confetti: null,
  confettiPieces: [],
  confettiOn: false,
};

// ---------------------------------------------------------------------
//  1. SPRAY
// ---------------------------------------------------------------------
// A soft round flake (a small picture, made once)
function makeFlakeTexture() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const p = c.getContext('2d');
  const g = p.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.45, 'rgba(255, 255, 255, 0.75)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  p.fillStyle = g;
  p.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  return t;
}

// Our own small shader for the flakes: each one has its own size and
// see-through amount, gets smaller with distance, and uses the soft
// round picture. (Three.js's ready-made points can't vary the size.)
function makeSprayMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: makeFlakeTexture() },
      scale: { value: 360 },   // set from the screen height every frame
    },
    vertexShader: [
      'attribute vec4 tint;',
      'attribute float size;',
      'uniform float scale;',
      'varying vec4 vTint;',
      'void main() {',
      '  vTint = tint;',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  gl_PointSize = size * scale / -mv.z;',
      '  gl_Position = projectionMatrix * mv;',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D map;',
      'varying vec4 vTint;',
      'void main() {',
      '  vec4 t = texture2D(map, gl_PointCoord);',
      '  // ice shavings are mostly white: lighten the colour',
      '  gl_FragColor = vec4(mix(vTint.rgb, vec3(1.0), 0.55), vTint.a * t.a);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
    transparent: true,
    depthWrite: false,
  });
}

function buildSpray() {
  const max = CONFIG.MAX_PARTICLES;
  effects3d.positions = new Float32Array(max * 3);
  effects3d.colors = new Float32Array(max * 4);
  effects3d.sizes = new Float32Array(max);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(effects3d.positions, 3));
  geometry.setAttribute('tint', new THREE.BufferAttribute(effects3d.colors, 4));
  geometry.setAttribute('size', new THREE.BufferAttribute(effects3d.sizes, 1));
  geometry.setDrawRange(0, 0);
  effects3d.points = new THREE.Points(geometry, makeSprayMaterial());
  effects3d.points.frustumCulled = false;   // the flakes move around; always draw them
  effects3d.points.renderOrder = 6;
  NHL.r3d.scene.add(effects3d.points);
}

function colorOf(css) {
  if (!effects3d.colorCache[css]) effects3d.colorCache[css] = new THREE.Color(css);
  return effects3d.colorCache[css];
}

function updateSpray() {
  const list = effects.particles;
  const count = Math.min(list.length, CONFIG.MAX_PARTICLES);
  for (let i = 0; i < count; i++) {
    const p = list[i];
    // First time we see this bit: give it an upward speed (looks only)
    if (p.up === undefined) p.up = FX3D.SPRAY_UP[0] + Math.random() * (FX3D.SPRAY_UP[1] - FX3D.SPRAY_UP[0]);
    const age = p.maxLife - p.life;
    const h = Math.max(0.02, 0.04 + p.up * age - 0.5 * FX3D.GRAVITY * age * age);
    effects3d.positions[i * 3] = p.x;
    effects3d.positions[i * 3 + 1] = h;
    effects3d.positions[i * 3 + 2] = p.y;
    const c = colorOf(p.color);
    effects3d.colors[i * 4] = c.r;
    effects3d.colors[i * 4 + 1] = c.g;
    effects3d.colors[i * 4 + 2] = c.b;
    effects3d.colors[i * 4 + 3] = clamp(p.life / p.maxLife * 1.6, 0, 0.95);
    effects3d.sizes[i] = FX3D.SPRAY_SIZE * Math.min(1.2, p.size / 2.8);
  }
  const geometry = effects3d.points.geometry;
  geometry.setDrawRange(0, count);
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.tint.needsUpdate = true;
  geometry.attributes.size.needsUpdate = true;
  // flakes keep the same size on any screen height
  const r = NHL.r3d.renderer.getDrawingBufferSize(new THREE.Vector2());
  effects3d.points.material.uniforms.scale.value = r.y / (2 * Math.tan(THREE.MathUtils.degToRad(NHL.r3d.camera.fov / 2)));
}

// ---------------------------------------------------------------------
//  2. PUCK TRAIL
// ---------------------------------------------------------------------
function buildTrail() {
  const n = FX3D.TRAIL_POINTS;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
  const index = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  effects3d.trail = new THREE.Mesh(geometry, material);
  effects3d.trail.frustumCulled = false;
  effects3d.trail.renderOrder = 6;
  NHL.r3d.scene.add(effects3d.trail);
}

function updateTrail(dt) {
  const puck = game.puck;
  const pts = effects3d.trailPoints;
  for (const p of pts) p.age += dt;
  while (pts.length && pts[0].age > FX3D.TRAIL_TIME) pts.shift();
  const speed = Math.hypot(puck.vx, puck.vy);
  if (speed > FX3D.TRAIL_SPEED && !game.paused) {
    pts.push({ x: puck.x, y: puck.y, z: puck.z || 0, age: 0, power: clamp((speed - FX3D.TRAIL_SPEED) / 40, 0.25, 1) });
    if (pts.length > FX3D.TRAIL_POINTS) pts.shift();
  }
  const geometry = effects3d.trail.geometry;
  if (pts.length < 2) {
    geometry.setDrawRange(0, 0);
    return;
  }
  const pos = geometry.attributes.position;
  const col = geometry.attributes.color;
  const tint = colorOf('#bff6fb');
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[Math.min(pts.length - 1, i + 1)];
    const o = pts[Math.max(0, i - 1)];
    let dx = q.x - o.x;
    let dy = q.y - o.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const fade = 1 - p.age / FX3D.TRAIL_TIME;
    const along = i / (pts.length - 1);           // 0 = oldest, 1 = newest
    const w = 0.09 * along * p.power + 0.01;
    pos.setXYZ(i * 2, p.x - dy * w, 0.05 + (p.z || 0), p.y + dx * w);
    pos.setXYZ(i * 2 + 1, p.x + dy * w, 0.05 + (p.z || 0), p.y - dx * w);
    const k = fade * along * p.power * 0.9;
    col.setXYZ(i * 2, tint.r * k, tint.g * k, tint.b * k);
    col.setXYZ(i * 2 + 1, tint.r * k, tint.g * k, tint.b * k);
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  geometry.setDrawRange(0, (pts.length - 1) * 6);
}

// ---------------------------------------------------------------------
//  3. GOAL LAMPS
// ---------------------------------------------------------------------
function buildGoalLamps() {
  const base = new THREE.MeshStandardMaterial({ color: 0x1a1d1f, roughness: 0.5, metalness: 0.5 });
  for (const goal of GOALS) {
    const end = goal.lineX > 0 ? RINK.right : RINK.left;
    const x = end + Math.sign(goal.lineX) * (RINK3D.BOARD_THICKNESS * 0.55);
    const top = RINK3D.BOARD_HEIGHT + RINK3D.RAIL_HEIGHT + glassHeightAt(x) + 0.04;
    const group = new THREE.Group();
    group.position.set(x, top, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.42), base);
    box.position.y = 0.07;
    group.add(box);
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0x5a0d0d, emissive: 0xff1a12, emissiveIntensity: 0.05, roughness: 0.2, transparent: true, opacity: 0.92,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.y = 0.16;
    dome.scale.y = 1.4;
    group.add(dome);
    // The red light that washes over this end (kept in the scene, off, so
    // turning it on never makes the graphics card rebuild its programs)
    const light = new THREE.PointLight(0xff2010, 0, 28, 1.6);
    light.position.set(x - Math.sign(goal.lineX) * 1.5, top + 1.2, 0);
    NHL.r3d.scene.add(light);
    NHL.r3d.scene.add(group);
    effects3d.lamps.push({ goal: goal, dome: dome, light: light, timer: 0 });
  }
  applyLampLevel(gfx());
  onGraphicsChange(applyLampLevel);
}

// LOW: no red light (one less light for every surface), only the lamp itself
function applyLampLevel(level) {
  for (const lamp of effects3d.lamps) lamp.light.visible = level.shadows > 0;
}

function updateGoalLamps(dt) {
  for (const lamp of effects3d.lamps) {
    if (lamp.timer > 0) lamp.timer = Math.max(0, lamp.timer - dt);
    const on = lamp.timer > 0;
    // a spinning beacon: bright, dim, bright...
    const spin = on ? 0.55 + 0.45 * Math.sin((FX3D.LAMP_TIME - lamp.timer) * 14) : 0;
    lamp.dome.material.emissiveIntensity = on ? 3 + spin * 9 : 0.05;
    lamp.light.intensity = on ? FX3D.LAMP_LIGHT * (0.35 + spin * 0.65) : 0;
  }
}

// ---------------------------------------------------------------------
//  4. CONFETTI (result screen, Sharks win)
// ---------------------------------------------------------------------
function buildConfetti() {
  const geo = new THREE.PlaneGeometry(0.07, 0.045);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, FX3D.CONFETTI);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const colors = [COLORS.teal, COLORS.orange, '#ffffff', COLORS.teal, '#0b0f10'];
  const c = new THREE.Color();
  for (let i = 0; i < FX3D.CONFETTI; i++) {
    mesh.setColorAt(i, c.set(colors[i % colors.length]));
    effects3d.confettiPieces.push({ x: 0, y: 0, z: 0, spin: 0, rate: 0, fall: 0, sway: 0 });
  }
  NHL.r3d.scene.add(mesh);
  effects3d.confetti = mesh;
}

function startConfetti3d() {
  effects3d.confettiOn = true;
  effects3d.confetti.visible = true;
  for (const p of effects3d.confettiPieces) {
    p.x = (Math.random() - 0.5) * 40;
    p.z = (Math.random() - 0.5) * 22;
    p.y = 4 + Math.random() * 18;
    p.spin = Math.random() * 6.28;
    p.rate = 3 + Math.random() * 6;
    p.fall = 0.9 + Math.random() * 0.9;
    p.sway = Math.random() * 6.28;
  }
}

function stopConfetti3d() {
  effects3d.confettiOn = false;
  if (effects3d.confetti) effects3d.confetti.visible = false;
}

const confettiTemp = { m: null, q: null, e: null, p: null, s: null };
function updateConfetti3d(dt) {
  if (!effects3d.confettiOn) return;
  if (!confettiTemp.m) {
    confettiTemp.m = new THREE.Matrix4();
    confettiTemp.q = new THREE.Quaternion();
    confettiTemp.e = new THREE.Euler();
    confettiTemp.p = new THREE.Vector3();
    confettiTemp.s = new THREE.Vector3(1, 1, 1);
  }
  const T = confettiTemp;
  effects3d.confettiPieces.forEach(function (p, i) {
    p.y -= p.fall * dt;
    p.spin += p.rate * dt;
    p.sway += dt * 1.7;
    if (p.y < 0.03) {
      p.y = 0.03;   // lies on the ice
      p.rate = 0;
    }
    T.p.set(p.x + Math.sin(p.sway) * 0.4, p.y, p.z + Math.cos(p.sway * 0.8) * 0.3);
    T.q.setFromEuler(T.e.set(p.y > 0.03 ? p.spin : -Math.PI / 2, p.spin * 0.7, p.y > 0.03 ? p.spin * 0.4 : 0));
    T.m.compose(T.p, T.q, T.s);
    effects3d.confetti.setMatrixAt(i, T.m);
  });
  effects3d.confetti.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------------
//  BUILD + UPDATE
// ---------------------------------------------------------------------
function buildEffects3d() {
  buildSpray();
  buildTrail();
  buildGoalLamps();
  buildConfetti();
}

// Every frame (dt = real seconds since the last frame)
function updateEffects3d(dt) {
  const realDt = game.paused ? 0 : Math.min(dt || 0, 0.1);
  updateSpray();
  updateTrail(realDt);
  updateGoalLamps(realDt);
  updateConfetti3d(Math.min(dt || 0, 0.1));
}

NHL.events.on('goal', function (e) {
  // the lamp behind the net that was scored on
  const net = GOALS[e.team === 0 ? 1 : 0];
  for (const lamp of effects3d.lamps) if (lamp.goal === net) lamp.timer = FX3D.LAMP_TIME;
});
NHL.events.on('gameStart', function () {
  for (const lamp of effects3d.lamps) lamp.timer = 0;
  effects3d.trailPoints = [];
  stopConfetti3d();
});
NHL.events.on('gameEnd', function (e) {
  if (e.winner === 0 && effects3d.confetti) startConfetti3d();
});
