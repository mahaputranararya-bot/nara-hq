// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/post.js
// =====================================================================
//  What this file does:
//    "Post-processing": finishing touches on the whole picture after the
//    3D scene is drawn, like a TV broadcast truck does to a camera feed.
//
//      - GLOW ("bloom", HIGH only): very bright things (the ceiling lamps,
//        the red goal lamp, the jumbotron) get a soft glow around them.
//      - SMOOTH EDGES: thin things like sticks and lines look jagged
//        ("stair steps") without help. MEDIUM and HIGH use
//        multisampling (MSAA: each pixel is checked 4 times). LOW uses
//        FXAA, a cheap filter that finds jagged edges and softens them.
//      - FINAL COLOURS: the "camera film" (tone mapping) and the screen's
//        colour space (sRGB) are applied at the very end (OutputPass).
//
//    When nothing extra is needed (MEDIUM on a computer whose canvas
//    already smooths edges), the scene is drawn straight to the screen,
//    which is the fastest way.
//
//    The tools (EffectComposer, RenderPass, UnrealBloomPass, OutputPass,
//    ShaderPass + FXAAShader) come from Three.js's examples, converted to
//    a plain script in lib/three-examples.js (MIT licence).
//
//  Provides: POST3D, buildPost3d, renderPost3d, resizePost3d
//  Needs:    THREE (+ lib/three-examples.js), NHL.r3d, gfx /
//            onGraphicsChange (quality.js)
// =====================================================================

'use strict';

const POST3D = {
  BLOOM_STRENGTH: 0.32,   // how strong the glow is
  BLOOM_RADIUS: 0.25,     // how far it spreads
  BLOOM_THRESHOLD: 1.9,   // only things brighter than this glow (the ice is about 1)
};

const post3d = {
  composer: null,   // null = draw straight to the screen
  fxaa: null,       // the FXAA pass (needs to know the picture size)
  warm: '',         // the graphics level for which everything has been loaded once
};

function hasPostTools() {
  return !!(THREE.EffectComposer && THREE.RenderPass && THREE.OutputPass);
}

// (Re)build the chain of passes for the current graphics level
function buildPost3d() {
  const r3d = NHL.r3d;
  const level = gfx();
  if (post3d.composer) {
    post3d.composer.renderTarget1.dispose();
    post3d.composer.renderTarget2.dispose();
    for (const pass of post3d.composer.passes) if (pass.dispose) pass.dispose();
    post3d.composer = null;
    post3d.fxaa = null;
  }
  // Do we need any finishing passes at all?
  const needFxaa = !r3d.contextMsaa && !level.msaa;    // LOW (canvas without MSAA)
  const needMsaa = !r3d.contextMsaa && level.msaa;     // MEDIUM/HIGH after starting on LOW
  if (!hasPostTools() || !(level.bloom || needFxaa || needMsaa)) return;

  const renderer = r3d.renderer;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  // The picture the scene is drawn into: "half float" keeps lights brighter
  // than white (for the glow); 4 samples = smooth edges
  const target = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: level.msaa ? 4 : 0,
  });
  const composer = new THREE.EffectComposer(renderer, target);
  composer.addPass(new THREE.RenderPass(r3d.scene, r3d.camera));
  if (level.bloom) {
    // The glow is worked out at half size: it is blurry anyway, and 4x cheaper
    composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2),
      POST3D.BLOOM_STRENGTH, POST3D.BLOOM_RADIUS, POST3D.BLOOM_THRESHOLD));
  }
  composer.addPass(new THREE.OutputPass());
  if (needFxaa) {
    post3d.fxaa = new THREE.ShaderPass(THREE.FXAAShader);
    composer.addPass(post3d.fxaa);
  }
  post3d.composer = composer;
  resizePost3d();
}

function resizePost3d() {
  const composer = post3d.composer;
  if (!composer) return;
  const renderer = NHL.r3d.renderer;
  const css = renderer.getSize(new THREE.Vector2());
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(css.x, css.y);
  if (post3d.fxaa) {
    const px = renderer.getDrawingBufferSize(new THREE.Vector2());
    post3d.fxaa.material.uniforms.resolution.value.set(1 / px.x, 1 / px.y);
  }
}

// Draw the 3D picture (with or without the finishing passes)
function renderPost3d(dt) {
  const r3d = NHL.r3d;
  const unseen = post3d.warm !== gfx() ? drawEverythingOnce() : [];
  if (post3d.composer) post3d.composer.render(dt);
  else r3d.renderer.render(r3d.scene, r3d.camera);
  for (const o of unseen) o.frustumCulled = true;
}

// Three.js skips things outside the picture, and loads what they need on
// the graphics card the first time they come into view. For the banners
// and the big scoreboard that was the start of the first replay: a hiccup.
// So the very first picture (on the title screen) draws everything,
// also what you can't see yet.
function drawEverythingOnce() {
  const list = [];
  NHL.r3d.scene.traverse(function (o) {
    if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; list.push(o); }
  });
  post3d.warm = gfx();
  return list;
}

onGraphicsChange(function () {
  if (NHL.r3d.ready) buildPost3d();
});
