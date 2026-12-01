// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/scene.js
// =====================================================================
//  What this file does:
//    Sets up the 3D view with Three.js (lib/three.min.js):
//      - checks that this computer can draw 3D at all (WebGL). If not,
//        the game quietly uses the Classic 2D view instead;
//      - makes the renderer (draws on the "view3d" canvas), the scene
//        (the list of everything in the 3D world) and the lights;
//      - simTo3d(): THE ONE PLACE where the game's metres become 3D.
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
//  Provides: NHL.r3d (renderer, scene, camera, ready, failReason),
//            simTo3d, setup3d, resize3d, darkerColor
//  Needs:    THREE (lib/three.min.js), COLORS, VIEW_W, VIEW_H
// =====================================================================

'use strict';

// Everything about the 3D view lives here
NHL.r3d = {
  ready: false,       // true once the 3D view is set up and working
  failReason: '',     // why there is no 3D (if ready is false)
  canvas: document.getElementById('view3d'),
  renderer: null,
  scene: null,
  camera: null,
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

// Make the renderer, scene and lights. Returns true if 3D works.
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
  try {
    r3d.renderer = new THREE.WebGLRenderer({ canvas: r3d.canvas, antialias: true });
  } catch (err) {
    r3d.failReason = 'the 3D renderer could not start (' + err.message + ')';
    return false;
  }
  const renderer = r3d.renderer;
  renderer.setClearColor(0x071214);                 // the dark arena behind the rink
  renderer.outputColorSpace = THREE.SRGBColorSpace; // colours look like the 2D view

  const scene = new THREE.Scene();
  r3d.scene = scene;

  // Lights: a soft light from everywhere (sky above, darker below) plus
  // one strong "arena roof" light from high above, a bit to the camera's
  // side, which gives the ice its shine. Together they light the flat ice
  // at about 100%, so the ice and line colours look like the 2D view.
  // (Three.js divides by pi inside, which is why the numbers look odd.)
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 1.9);
  scene.add(hemi);
  const roof = new THREE.DirectionalLight(0xffffff, 1.5);
  roof.position.set(-8, 30, 18);
  scene.add(roof);

  // The camera. Its position is set every frame by camera.js.
  r3d.camera = new THREE.PerspectiveCamera(36, VIEW_W / VIEW_H, 0.5, 400);

  resize3d();
  window.addEventListener('resize', resize3d);
  r3d.ready = true;
  return true;
}

// Match the 3D picture to the canvas's size on screen. Sharp on
// high-resolution screens, but at most 2x (more would be slow).
function resize3d() {
  const r3d = NHL.r3d;
  if (!r3d.renderer) return;
  const box = r3d.canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(box.width));
  const height = Math.max(1, Math.round(box.height));
  r3d.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r3d.renderer.setSize(width, height, false);   // false = leave the CSS size alone (style.css)
  r3d.camera.aspect = width / height;
  r3d.camera.updateProjectionMatrix();
}
