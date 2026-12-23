// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/lighting.js
// =====================================================================
//  What this file does:
//    Lights the arena like a real NHL rink on TV.
//
//    THE LIGHT RIG
//    Real arenas hang hundreds of bright LED lamps above the ice, so the
//    light is strong, even and slightly cool (blue-white). We copy that
//    with three lights:
//      - KEY: a strong light from almost straight above (a little toward
//        the camera, so the players' fronts are lit). It casts the soft
//        shadows on MEDIUM and HIGH.
//      - SKY/BOUNCE: soft light from everywhere: cool from above and
//        bright from below, because white ice throws a lot of light back
//        up onto the players.
//      - RIM: a weaker light from the far side, which outlines the
//        players' backs and helmets.
//
//    SHADOWS THAT FOLLOW THE PLAY
//    A shadow is drawn from a picture taken from the light ("shadow
//    map"). One picture of the whole 61 m rink would be blurry, so the
//    light's picture only covers the part of the rink the TV camera sees,
//    and slides along with it. It moves in whole pixel steps so shadow
//    edges don't crawl.
//
//    REFLECTIONS (the "environment map")
//    Shiny things (helmets, the posts, the glass, the ice) need something
//    to reflect. We build a tiny pretend arena in code (a dark bowl, a
//    bright ice floor and rows of ceiling lamps), take a 360-degree
//    picture of it, and Three.js blurs it into the reflection map
//    ("PMREM"). No picture files needed.
//
//  Provides: LIGHTS3D, lights3d, buildLights3d, updateLights3d
//  Needs:    THREE, NHL.r3d, gfx / onGraphicsChange (quality.js), RINK
// =====================================================================

'use strict';

const LIGHTS3D = {
  KEY: 2.7,                  // strength of the main overhead light
  KEY_COLOR: 0xf2f6ff,       // slightly cool white, like arena LEDs
  KEY_FROM: [-3, 30, 7],     // where it shines from (metres from the spot it lights)
  SKY: 1.15,                 // the soft all-around light...
  SKY_COLOR: 0xdde8ff,       // ...from above (cool)
  BOUNCE_COLOR: 0x9fb0ba,    // ...and from below (light bounced off the ice)
  RIM: 0.8,
  RIM_FROM: [8, 16, -20],
  SHADOW_WIDTH: 50,          // metres of rink the shadow picture covers (along the rink)
  SHADOW_DEPTH: 34,          // ...and across it
  ENV_INTENSITY: 1.0,        // how strongly shiny things reflect the pretend arena
};

const lights3d = {
  key: null,
  rim: null,
  sky: null,
  envMap: null,
};

// The tiny pretend arena that shiny things reflect (see the header).
// The 360-degree picture is taken from 2 m above the ice at centre ice.
function makeArenaEnvironment(renderer) {
  const env = new THREE.Scene();
  const eye = 2;   // the picture is taken from here (metres above the ice), so shift everything down
  const mat = function (color, strength) {
    const c = new THREE.Color(color);
    if (strength) c.multiplyScalar(strength);   // above 1 = brighter than white (a lamp)
    return new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide });
  };
  // The arena bowl: a big dark room
  const room = new THREE.Mesh(new THREE.BoxGeometry(150, 50, 110), mat(0x10171b));
  room.position.y = 25 - eye;
  env.add(room);
  // Stands all around: a band a bit lighter than the dark room (people, seats)
  const standsMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x24343b), side: THREE.BackSide });
  const stands = new THREE.Mesh(new THREE.CylinderGeometry(55, 40, 18, 32, 1, true), standsMat);
  stands.scale.set(1.2, 1, 0.85);
  stands.position.y = 9 - eye;
  env.add(stands);
  // The ice floor: bright, because it is lit by all the lamps
  const ice = new THREE.Mesh(new THREE.PlaneGeometry(61, 26), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfeaf0).multiplyScalar(1.4) }));
  ice.rotation.x = -Math.PI / 2;
  ice.position.y = -eye;
  env.add(ice);
  // The white boards around the ice
  const boards = new THREE.Mesh(new THREE.BoxGeometry(62, 1.1, 27), mat(0xe8eef0, 1.1));
  boards.position.y = 0.55 - eye;
  env.add(boards);
  // Ceiling lamps: two long rows of very bright panels plus cross rows
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf4f8ff).multiplyScalar(18) });
  for (let i = -3; i <= 3; i++) {
    for (const z of [-9, 9]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.4), lamp);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(i * 9, 24 - eye, z);
      env.add(panel);
    }
  }
  for (const x of [-30, 30]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 16), lamp);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(x, 23 - eye, 0);
    env.add(panel);
  }
  // A faint teal glow from the ribbon boards around the stands
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 1, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x00a3ad).multiplyScalar(1.6), side: THREE.BackSide }));
  ribbon.scale.set(1.2, 1, 0.8);
  ribbon.position.y = 12 - eye;
  env.add(ribbon);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.02);
  pmrem.dispose();
  env.traverse(function (o) {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  return target.texture;
}

function buildLights3d() {
  const r3d = NHL.r3d;
  const scene = r3d.scene;
  const L = LIGHTS3D;

  lights3d.sky = new THREE.HemisphereLight(L.SKY_COLOR, L.BOUNCE_COLOR, L.SKY);
  scene.add(lights3d.sky);

  const key = new THREE.DirectionalLight(L.KEY_COLOR, L.KEY);
  key.position.set(L.KEY_FROM[0], L.KEY_FROM[1], L.KEY_FROM[2]);
  key.target.position.set(0, 0, 0);
  const cam = key.shadow.camera;   // the light's "picture" box
  cam.left = -L.SHADOW_WIDTH / 2;
  cam.right = L.SHADOW_WIDTH / 2;
  cam.top = L.SHADOW_DEPTH / 2;
  cam.bottom = -L.SHADOW_DEPTH / 2;
  cam.near = 5;
  cam.far = 60;
  key.shadow.bias = -0.0004;        // stops "shadow acne" (stripes on lit surfaces)
  key.shadow.normalBias = 0.025;
  scene.add(key);
  scene.add(key.target);
  lights3d.key = key;

  const rim = new THREE.DirectionalLight(0xe4ecff, L.RIM);
  rim.position.set(L.RIM_FROM[0], L.RIM_FROM[1], L.RIM_FROM[2]);
  scene.add(rim);
  lights3d.rim = rim;

  lights3d.envMap = makeArenaEnvironment(r3d.renderer);
  scene.environment = lights3d.envMap;

  applyShadowLevel(gfx());
  onGraphicsChange(applyShadowLevel);
}

// The 3D picture was lost and is back (views.js): the reflections were a
// picture made on the graphics card, so they have to be made again.
function relight3d() {
  if (!lights3d.envMap) return;
  lights3d.envMap = makeArenaEnvironment(NHL.r3d.renderer);
  NHL.r3d.scene.environment = lights3d.envMap;
  post3d.warm = '';   // (and everything has to be loaded again, post.js)
}

// Real shadows on MEDIUM and HIGH (different sharpness), blob shadows on LOW
function applyShadowLevel(level) {
  const r3d = NHL.r3d;
  const on = level.shadows > 0;
  const key = lights3d.key;
  if (on && key.shadow.mapSize.x !== level.shadows) {
    key.shadow.mapSize.set(level.shadows, level.shadows);
    if (key.shadow.map) {
      key.shadow.map.dispose();
      key.shadow.map = null;   // made again at the new size
    }
  }
  key.castShadow = on;
  if (r3d.renderer.shadowMap.enabled !== on) {
    r3d.renderer.shadowMap.enabled = on;
    // Every material must be rebuilt with (or without) shadow code
    r3d.scene.traverse(function (o) {
      if (!o.material) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) m.needsUpdate = true;
    });
  }
  if (typeof setBlobShadows3d === 'function') setBlobShadows3d(!on);
}

// Every frame: slide the shadow box along with what the camera sees.
// focusX = the game x the camera is looking at.
function updateLights3d(focusX, focusY) {
  const key = lights3d.key;
  if (!key) return;
  // Move in whole shadow-pixel steps, so shadow edges don't shimmer
  const texel = LIGHTS3D.SHADOW_WIDTH / Math.max(256, key.shadow.mapSize.x);
  const x = Math.round(focusX / texel) * texel;
  const z = Math.round((focusY || 0) * 0.3 / texel) * texel;
  key.target.position.set(x, 0, z);
  key.position.set(x + LIGHTS3D.KEY_FROM[0], LIGHTS3D.KEY_FROM[1], z + LIGHTS3D.KEY_FROM[2]);
  key.target.updateMatrixWorld();
}
