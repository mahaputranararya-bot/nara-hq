// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/scene.js
// =====================================================================
//  What this file does:
//    Sets up the 3D view with Three.js (lib/three.min.js):
//      - checks that this computer can draw 3D at all (WebGL). If not,
//        the game quietly uses the Classic 2D view instead;
//      - makes the renderer (draws on the "view3d" canvas) and the scene
//        (the list of everything in the 3D world);
//      - sets up the "camera film": colours are worked out in real light
//        units and then squeezed into what a screen can show with ACES
//        filmic tone mapping (the same idea film and TV cameras use), so
//        bright ice and lights roll off softly instead of clipping to
//        flat white;
//      - simTo3d(): THE ONE PLACE where the game's metres become 3D.
//    The lights are in lighting.js, the graphics levels in quality.js.
//
//  HOW THE GAME'S 2D WORLD BECOMES 3D
//    The game logic (src/sim) lives on a flat sheet of ice, with x along
//    the rink and y across it, in metres. Three.js uses x, y, z where y
//    is UP. So:
//        game (x, y)  ->  3D (x, height, y)
//    x stays x, the game's y becomes 3D z, and 3D y is the height above
//    the ice. The camera sits on the +z side (the bottom of the 2D view),
//    so pressing W / Up (game y gets smaller) moves away from the camera:
//    "up" on the screen, just like in the 2D view.
//
//  Provides: NHL.r3d (renderer, scene, camera, ready, failReason,
//            contextMsaa), SCENE3D, simTo3d, setup3d, resize3d,
//            darkerColor
//  Needs:    THREE (lib/three.min.js), quality.js, COLORS, VIEW_W, VIEW_H
// =====================================================================

'use strict';

const SCENE3D = {
  EXPOSURE: 1.0,          // overall brightness of the "camera film" (tone mapping)
  BACKGROUND: 0x05090b,   // the darkness high up in the arena
  FOG_DENSITY: 0.0065,    // far-away things fade a little into the dark (depth)
};

// Everything about the 3D view lives here
NHL.r3d = {
  ready: false,       // true once the 3D view is set up and working
  failReason: '',     // why there is no 3D (if ready is false)
  canvas: document.getElementById('view3d'),
  renderer: null,
  scene: null,
  camera: null,
  lost: false,        // true while the laptop has dropped the 3D picture (views.js)
  contextMsaa: false, // true if the canvas itself smooths edges (chosen once, at start)
};

// Game metres (x, y) + a height in metres -> a 3D point.
// "out" is an optional THREE.Vector3 to fill in (saves making a new one
// every frame); without it a new one is made.
function simTo3d(x, y, height, out) {
  const v = out || new THREE.Vector3();
  return v.set(x, height || 0, y);
}

// Can this computer draw 3D? We test on a spare canvas first, because
// asking Three.js directly prints a red error in the console when it fails.
function canUseWebGL() {
  try {
    const test = document.createElement('canvas');
    return !!(test.getContext('webgl2') || test.getContext('webgl'));
  } catch (err) {
    return false;
  }
}

// A darker version of a colour (for helmets and shading).
// amount 0 = same colour, 1 = black.
function darkerColor(hex, amount) {
  return new THREE.Color(hex).multiplyScalar(1 - amount);
}

// Make the renderer and scene. Returns true if 3D works.
function setup3d() {
  const r3d = NHL.r3d;
  if (typeof THREE === 'undefined') {
    r3d.failReason = 'lib/three.min.js is missing';
    return false;
  }
  if (!r3d.canvas || !canUseWebGL()) {
    r3d.failReason = 'this browser or computer cannot draw 3D (no WebGL)';
    return false;
  }
  // Smooth edges: the canvas itself can do it ("multisampling", MSAA),
  // but that must be decided when the canvas is first used. LOW uses a
  // cheaper trick (FXAA, post.js) instead. If the level changes later,
  // post.js fills the gap, so every level always gets smooth edges.
  const level = startingGraphicsLevel();
  r3d.contextMsaa = CONFIG.GRAPHICS[level].msaa;
  try {
    r3d.renderer = new THREE.WebGLRenderer({
      canvas: r3d.canvas,
      antialias: r3d.contextMsaa,
      powerPreference: 'high-performance',   // laptops with two graphics chips: use the faster one
    });
  } catch (err) {
    r3d.failReason = 'the 3D renderer could not start (' + err.message + ')';
    return false;
  }
  const renderer = r3d.renderer;
  renderer.setClearColor(SCENE3D.BACKGROUND);
  renderer.outputColorSpace = THREE.SRGBColorSpace;     // correct colours on normal screens
  renderer.toneMapping = THREE.ACESFilmicToneMapping;   // filmic roll-off of bright light
  renderer.toneMappingExposure = SCENE3D.EXPOSURE;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;     // soft-edged shadows
  renderer.shadowMap.enabled = false;                   // lighting.js turns them on per level

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE3D.BACKGROUND);
  scene.fog = new THREE.FogExp2(SCENE3D.BACKGROUND, SCENE3D.FOG_DENSITY);
  r3d.scene = scene;

  // The camera. Its position is set every frame by camera.js.
  r3d.camera = new THREE.PerspectiveCamera(34, VIEW_W / VIEW_H, 0.3, 400);
  r3d.camera.layers.enable(1);   // layer 1 = things the ice reflection skips (crowd, stands)

  resize3d();
  window.addEventListener('resize', resize3d);
  onGraphicsChange(resize3d);   // each level has its own sharpness limit
  r3d.ready = true;
  return true;
}

// Match the 3D picture to the canvas's size on screen. Sharp on
// high-resolution screens, but only up to the level's limit
// (maxPixelRatio), because every extra pixel costs time.
function resize3d() {
  const r3d = NHL.r3d;
  if (!r3d.renderer) return;
  const box = r3d.canvas.getBoundingClientRect();
  // (a phone page that turned itself is measured on its side: src/phone/phone.js)
  const width = Math.max(1, Math.round(phone.turned ? box.height : box.width));
  const height = Math.max(1, Math.round(phone.turned ? box.width : box.height));
  // (a phone has very small pixels: a bit more than the level's limit, or it looks blurred)
  const sharpest = phoneOn() ? Math.max(PHONE.SHARP_3D, gfx().maxPixelRatio) : gfx().maxPixelRatio;
  // (AUTO on a slow computer may draw fewer pixels still: GFX.renderScale)
  r3d.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, sharpest) * (GFX.renderScale || 1));
  r3d.renderer.setSize(width, height, false);   // false = leave the CSS size alone (style.css)
  r3d.camera.aspect = width / height;
  r3d.camera.updateProjectionMatrix();
  if (typeof resizePost3d === 'function') resizePost3d();
}
