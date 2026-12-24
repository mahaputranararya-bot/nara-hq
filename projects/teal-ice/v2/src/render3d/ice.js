// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/ice.js
// =====================================================================
//  What this file does:
//    Makes the ICE look like real NHL ice on TV:
//
//    1. THE ICE PICTURE. Real rink lines are painted on the concrete and
//       then covered with ice, so they look a little soft and pale. We
//       paint the 2D view's own lines (drawRinkLines) on a big picture,
//       slightly blurred, then lay a thin white "haze" over them. The ice
//       colour is a cool blue-white with faint cloudy patches.
//
//    2. SHINE. Freshly flooded ice is glossy in the middle and more matte
//       near the boards (snow builds up there). A small "roughness map"
//       says how glossy each spot is. Glossy spots reflect the arena's
//       lamps (the environment map from lighting.js).
//
//    3. SKATE MARKS THAT BUILD UP. Every frame, each skater's blades draw
//       thin lines onto a "scratch" picture (two blades, swaying a little
//       with the stride). Hockey stops dig in: wide, strong marks. The
//       marks make the ice rougher and whiter there, so after a period the
//       ice looks used, like the real thing. A new game starts on fresh
//       ice. Only the changed part of the picture is sent to the
//       graphics card, a few times per second (cheap).
//
//    4. REFLECTION (HIGH only). A mirror camera under the ice draws the
//       players and boards upside down at half size (Three.js's
//       "Reflector", from lib/three-examples.js). It is blended over the
//       ice very faintly and a little blurred, stronger when you look
//       across the ice at a low angle (like real ice: the "Fresnel" effect).
//
//    The ice only READS the game (positions, skids). It never changes it.
//
//  Provides: ICE3D, ice3d, buildIce3d, updateIce3d, clearIceMarks
//  Needs:    THREE (+ lib/three-examples.js for the Reflector), NHL.r3d,
//            gfx / onGraphicsChange (quality.js), rinkOutline,
//            shapeFromPoints, seededRandom (rink.js), paintOnOtherCanvas,
//            rinkPath, drawRinkLines, worldToScreen (render2d), RINK,
//            game, COLORS, NHL.events
// =====================================================================

'use strict';

const ICE3D = {
  COLOR: '#cddbe6',            // the ice in the middle: cool blue-white (not pure white: TV ice is a touch grey-blue)
  FALLOFF: '#c8d4e0',          // light falloff: the ice (and its lines) is multiplied by this at the
                               // boards and ends, so it is darker and bluer there (lights aim at the middle)
  LINE_RED: '#c0121f',         // the painted lines: deep, rich colours like on a TV broadcast...
  LINE_BLUE: '#0d3ca6',        // ...(the 2D view keeps its own lighter colours)
  CREASE: 'rgba(40, 140, 225, 0.62)',
  LINE_BLUR: 0.7,              // how soft the painted lines are (pixels on a 2048 picture)
  HAZE: 0.05,                  // how much ice sits over the lines (0 = none, 1 = lines vanish)
  GLOSS_CENTRE: 0.12,          // roughness in the middle (0 = mirror, 1 = matte)
  GLOSS_EDGE: 0.34,            // roughness near the boards
  MARK_ROUGH: 4,               // how much rougher each blade pass makes the ice (0..255 steps)
  MARK_WHITE: 5,               // ...and how much whiter
  STOP_ROUGH: 22,              // a hockey stop's mark (much stronger)
  STOP_WHITE: 34,
  UPLOAD_EVERY: 0.25,          // seconds between sending new marks to the graphics card
  REFLECTION: 1.7,             // how strong the mirror image is (HIGH)
  CENTRE_LOGO: 2.3,            // radius (metres) of the home logo / badge at centre ice
};

const ice3d = {
  mesh: null,
  material: null,
  texture: null,
  textureSize: 0,
  // skate marks
  marks: null,                 // canvas: green = roughness, blue = extra whiteness
  marksCtx: null,
  marksTexture: null,
  scale: 1,                    // canvas pixels per metre
  dirty: null,                 // { x0, y0, x1, y1 } changed area since the last upload
  uploadTimer: 0,
  readyForPatches: false,      // true once the full picture is on the graphics card
  fullPending: false,          // the whole picture was just marked for sending
  lastPos: [],                 // last drawn blade positions per skater
  stride: [],                  // stride sway phase per skater
  // reflection
  reflector: null,
};

// UV coordinates: where on the pictures each point of the ice is.
// The pictures are twice as wide as tall and cover the rink's full
// length; the rink's width uses the top 85% of the height.
function iceUv(x, y) {
  const u = (x - RINK.left) / RINK.length;
  const v = 1 - ((y - RINK.top) / RINK.length) * 2;
  return [u, v];
}

// ---------------------------------------------------------------------
//  1. THE ICE PICTURE
// ---------------------------------------------------------------------
function makeIceTexture(width) {
  const height = width / 2;
  const picture = document.createElement('canvas');
  picture.width = width;
  picture.height = height;
  const pctx = picture.getContext('2d');
  pctx.fillStyle = ICE3D.COLOR;
  pctx.fillRect(0, 0, width, height);
  const k = width / 2048;   // sizes below are for a 2048-pixel picture

  paintOnOtherCanvas(pctx, width, function () {
    const centre = worldToScreen(RINK.cx, RINK.cy);
    const half = (worldToScreen(RINK.right, RINK.cy).x - worldToScreen(RINK.left, RINK.cy).x) / 2;
    // The lines: deep TV colours, only slightly soft (paint under clear ice)
    const saved = { red: COLORS.hockeyRed, blue: COLORS.hockeyBlue, crease: COLORS.crease };
    COLORS.hockeyRed = ICE3D.LINE_RED;
    COLORS.hockeyBlue = ICE3D.LINE_BLUE;
    COLORS.crease = ICE3D.CREASE;
    ctx.save();
    rinkPath();
    ctx.clip();
    if ('filter' in ctx) ctx.filter = 'blur(' + (ICE3D.LINE_BLUR * 0.5) + 'px)';
    try {
      drawRinkLines();
      drawFaceoffLs();
    } finally {
      COLORS.hockeyRed = saved.red;
      COLORS.hockeyBlue = saved.blue;
      COLORS.crease = saved.crease;
    }
    ctx.restore();
    drawCentreIceLogo();
    // Arena light falloff: the lamps aim at the middle, so the ice (lines
    // too) is brightest at centre ice and darker and bluer toward the
    // boards and the ends: an oval, the shape of the rink.
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.translate(centre.x, centre.y);
    ctx.scale(1, RINK.width / RINK.length * 1.15);
    const shade = ctx.createRadialGradient(0, 0, half * 0.05, 0, 0, half * 1.05);
    shade.addColorStop(0, '#ffffff');
    shade.addColorStop(0.45, '#fbfcfd');
    shade.addColorStop(1, ICE3D.FALLOFF);
    ctx.fillStyle = shade;
    ctx.fillRect(-half * 2, -half * 2, half * 4, half * 4);
    ctx.restore();
    // Contact shade where the ice meets the boards (a soft dark seam, a
    // little wider and fainter further out): free, it is in the picture
    ctx.save();
    rinkPath();
    ctx.clip();
    for (const seam of [[1.1, 0.07, 0.3], [0.3, 0.2, 0.08]]) {
      if ('filter' in ctx) ctx.filter = 'blur(' + Math.max(1, toPixels(seam[2])).toFixed(1) + 'px)';
      rinkPath();
      ctx.lineWidth = toPixels(seam[0]);
      ctx.strokeStyle = 'rgba(46, 62, 78, ' + seam[1] + ')';
      ctx.stroke();
    }
    ctx.restore();
  });
  if ('filter' in pctx) pctx.filter = 'none';

  // Cloudy patches in the ice (always the same pattern)
  const rand = seededRandom(27);
  for (let i = 0; i < 90; i++) {
    const x = rand() * width;
    const y = rand() * height * 0.86;
    const r = (40 + rand() * 160) * k;
    const g = pctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rand() < 0.6;
    g.addColorStop(0, light ? 'rgba(255, 255, 255, 0.06)' : 'rgba(150, 190, 212, 0.07)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    pctx.fillStyle = g;
    pctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // The thin layer of ice over the lines
  pctx.fillStyle = 'rgba(240, 248, 252, ' + ICE3D.HAZE + ')';
  pctx.fillRect(0, 0, width, height);

  const texture = new THREE.CanvasTexture(picture);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Keeps lines sharp when the ice is seen at a low angle
  texture.anisotropy = NHL.r3d.renderer.capabilities.getMaxAnisotropy();
  return texture;
}

// The L-shaped marks around each end-zone faceoff dot (where the two
// players put their skates): one leg along the rink, one across, with
// the corner near the dot. Only on the 3D ice (the 2D view stays simple).
function drawFaceoffLs() {
  const along = 0.61;    // corner: 2 ft from the dot along the rink...
  const across = 0.23;   // ...and 9 in to the side
  ctx.strokeStyle = COLORS.hockeyRed;
  ctx.lineWidth = Math.max(1.5, toPixels(0.05));
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (const goal of GOALS) {
    const x = goal.lineX + goal.opens * RINK.endDotFromGoalLine;
    for (const side of [-1, 1]) {
      const y = RINK.cy + side * RINK.dotSideOffset;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const a = worldToScreen(x + sx * (along + 1.22), y + sy * across);
          const corner = worldToScreen(x + sx * along, y + sy * across);
          const b = worldToScreen(x + sx * along, y + sy * (across + 0.91));
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(corner.x, corner.y);
          ctx.lineTo(b.x, b.y);
        }
      }
    }
  }
  ctx.stroke();
}

// The home team's logo at centre ice (Custom Content, ui/logos.js), or a
// big badge with its code: painted on the ice picture, under the haze.
function drawCentreIceLogo() {
  const team = NHL.HOME_TEAM;
  if (!team) return;
  const c = worldToScreen(RINK.cx, RINK.cy);
  const r = toPixels(ICE3D.CENTRE_LOGO);
  ctx.save();
  ctx.globalAlpha = 0.78;
  const logo = typeof teamLogo === 'function' ? teamLogo(team.code) : null;
  if (logo) {
    drawLogoInCircle(ctx, logo, c.x, c.y, r);
  } else {
    ctx.fillStyle = team.secondary;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.primary;
    ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.86, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.accent;
    ctx.fillRect(c.x - r * 0.86, c.y + r * 0.42, r * 1.72, r * 0.08);
    ctx.fillStyle = '#ffffff';
    ctx.font = Math.round(r * 0.62) + 'px "Arial Black", "Arial Bold", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.code, c.x, c.y + r * 0.02);
  }
  ctx.restore();
  // the centre faceoff dot stays visible on top
  drawIceDot(RINK.cx, RINK.cy, RINK.centreDotRadius * 2, ICE3D.LINE_BLUE);
}

// A logo changed: paint the ice picture again (keeps the skate marks)
NHL.events.on('logoChange', function (e) {
  if (!ice3d.material || !NHL.HOME_TEAM) return;
  if (e.code !== '*' && e.code !== NHL.HOME_TEAM.code) return;
  ice3d.material.map.dispose();
  ice3d.material.map = makeIceTexture(ice3d.textureSize);
  ice3d.material.needsUpdate = true;
});

// ---------------------------------------------------------------------
//  2 + 3. SHINE AND SKATE MARKS (one picture)
// ---------------------------------------------------------------------
// Green channel = roughness (how matte), blue = extra whiteness from marks.
function makeMarksPicture(width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = width / 2;
  ice3d.marks = canvas;
  ice3d.marksCtx = canvas.getContext('2d');
  ice3d.scale = width / RINK.length;
  paintFreshIce();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;   // numbers, not colours
  ice3d.marksTexture = texture;
  sendWholeMarks();
  return texture;
}

// Fresh, flooded ice: glossy in the middle, more matte near the boards
function paintFreshIce() {
  const c = ice3d.marksCtx;
  const W = ice3d.marks.width;
  const H = ice3d.marks.height;
  const s = ice3d.scale;
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = 'rgb(0, ' + Math.round(ICE3D.GLOSS_EDGE * 255) + ', 0)';
  c.fillRect(0, 0, W, H);
  // A soft glossy oval in the middle
  const cx = (RINK.cx - RINK.left) * s;
  const cy = (RINK.cy - RINK.top) * s;
  c.save();
  c.translate(cx, cy);
  c.scale(1, RINK.width / RINK.length);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, RINK.length * 0.5 * s);
  g.addColorStop(0, 'rgb(0, ' + Math.round(ICE3D.GLOSS_CENTRE * 255) + ', 0)');
  g.addColorStop(0.75, 'rgb(0, ' + Math.round((ICE3D.GLOSS_CENTRE + ICE3D.GLOSS_EDGE) * 0.5 * 255) + ', 0)');
  g.addColorStop(1, 'rgb(0, ' + Math.round(ICE3D.GLOSS_EDGE * 255) + ', 0)');
  c.fillStyle = g;
  c.fillRect(-RINK.length * s, -RINK.length * s, RINK.length * 2 * s, RINK.length * 2 * s);
  c.restore();
  ice3d.dirty = null;
  ice3d.lastPos = [];
  sendWholeMarks();
}

// Send the whole marks picture (the next frame takes it to the graphics card)
function sendWholeMarks() {
  ice3d.readyForPatches = false;
  if (!ice3d.marksTexture) return;
  ice3d.marksTexture.needsUpdate = true;
  ice3d.fullPending = true;
}

// Remember which part of the picture changed
function markDirty(x0, y0, x1, y1) {
  const d = ice3d.dirty;
  if (!d) ice3d.dirty = { x0: x0, y0: y0, x1: x1, y1: y1 };
  else {
    d.x0 = Math.min(d.x0, x0);
    d.y0 = Math.min(d.y0, y0);
    d.x1 = Math.max(d.x1, x1);
    d.y1 = Math.max(d.y1, y1);
  }
}

// One blade line from a to b (game metres). rough/white = 0..255 steps added.
function scratchLine(ax, ay, bx, by, widthMetres, rough, white) {
  const s = ice3d.scale;
  const c = ice3d.marksCtx;
  const x0 = (ax - RINK.left) * s;
  const y0 = (ay - RINK.top) * s;
  const x1 = (bx - RINK.left) * s;
  const y1 = (by - RINK.top) * s;
  const w = Math.max(1, widthMetres * s);
  c.strokeStyle = 'rgb(0, ' + rough + ', ' + white + ')';
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  markDirty(Math.min(x0, x1) - w - 1, Math.min(y0, y1) - w - 1, Math.max(x0, x1) + w + 1, Math.max(y0, y1) + w + 1);
}

// Every frame: draw the blades' new marks
function drawSkateMarks(dt) {
  if (!ice3d.marksCtx || game.paused || game.phase === 'faceoff' || (NHL.replay && NHL.replay.active)) {
    ice3d.lastPos = [];
    return;
  }
  const c = ice3d.marksCtx;
  c.globalCompositeOperation = 'lighter';   // marks add up
  c.lineCap = 'round';
  const bodies = game.everyone.concat(game.goalies);
  bodies.forEach(function (s, i) {
    const speed = Math.hypot(s.vx || 0, s.vy || 0);
    const last = ice3d.lastPos[i];
    if (!last || Math.hypot(s.x - last.x, s.y - last.y) > 3) {
      ice3d.lastPos[i] = { x: s.x, y: s.y };
      return;
    }
    const moved = Math.hypot(s.x - last.x, s.y - last.y);
    if (moved < 0.12) return;   // wait until the skater has moved a bit
    if (speed < 0.6 && !(s.skid > 0)) {
      ice3d.lastPos[i] = { x: s.x, y: s.y };
      return;
    }
    // Two blades, side by side, swaying with the stride
    ice3d.stride[i] = (ice3d.stride[i] || 0) + moved * 1.3;
    const sway = Math.sin(ice3d.stride[i]) * 0.14;
    const dirX = (s.x - last.x) / moved;
    const dirY = (s.y - last.y) / moved;
    const sideX = -dirY;
    const sideY = dirX;
    const isGoalie = i >= game.everyone.length;
    const stopping = s.skid > 0.15;
    for (const side of [-1, 1]) {
      const off = side * (isGoalie ? 0.2 : 0.12) + sway;
      const prevOff = side * (isGoalie ? 0.2 : 0.12) + (last.sway || 0);
      if (stopping) {
        scratchLine(last.x + sideX * prevOff, last.y + sideY * prevOff, s.x + sideX * off, s.y + sideY * off,
          0.12 + Math.min(0.15, s.skid * 0.08), ICE3D.STOP_ROUGH, ICE3D.STOP_WHITE);
      } else {
        scratchLine(last.x + sideX * prevOff, last.y + sideY * prevOff, s.x + sideX * off, s.y + sideY * off,
          isGoalie ? 0.09 : 0.03, ICE3D.MARK_ROUGH, ICE3D.MARK_WHITE);
      }
    }
    ice3d.lastPos[i] = { x: s.x, y: s.y, sway: sway };
  });

  // Send the changed part to the graphics card a few times per second
  ice3d.uploadTimer -= dt;
  if (ice3d.uploadTimer > 0 || !ice3d.dirty) return;
  ice3d.uploadTimer = ICE3D.UPLOAD_EVERY;
  uploadMarks();
}

// A small spare canvas for sending just the changed rectangle
let marksPatch = null;
function uploadMarks() {
  const tex = ice3d.marksTexture;
  const d = ice3d.dirty;
  ice3d.dirty = null;
  const W = ice3d.marks.width;
  const H = ice3d.marks.height;
  // Small pictures (LOW/MEDIUM): just send the whole thing
  if (!ice3d.readyForPatches || W <= 1024) {
    sendWholeMarks();
    return;
  }
  const x0 = Math.max(0, Math.floor(d.x0));
  const y0 = Math.max(0, Math.floor(d.y0));
  const x1 = Math.min(W, Math.ceil(d.x1));
  const y1 = Math.min(H, Math.ceil(d.y1));
  if (x1 <= x0 || y1 <= y0) return;
  if (!marksPatch) marksPatch = document.createElement('canvas');
  marksPatch.width = x1 - x0;
  marksPatch.height = y1 - y0;
  marksPatch.getContext('2d').drawImage(ice3d.marks, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
  // The graphics card counts rows from the bottom (the picture is flipped)
  NHL.r3d.renderer.copyTextureToTexture(new THREE.Vector2(x0, H - y1), { image: marksPatch }, tex);
}

// A new game: fresh ice
function clearIceMarks() {
  if (ice3d.marksCtx) paintFreshIce();
}

// ---------------------------------------------------------------------
//  THE ICE MATERIAL
// ---------------------------------------------------------------------
// A normal shiny ("standard") material, plus 3 lines of our own shader
// code: the blue channel of the marks picture makes the ice whiter.
function makeIceMaterial(level) {
  const material = new THREE.MeshStandardMaterial({
    map: makeIceTexture(level.iceSize),
    roughness: 1,                    // the real roughness comes from the marks picture...
    roughnessMap: makeMarksPicture(level.scratchSize),   // ...green channel
    metalness: 0,
    envMapIntensity: 1.0,
  });
  material.onBeforeCompile = function (shader) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n' +
      '  // skate marks: whiter, snowy ice\n' +
      '  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.975, 0.985), clamp(texelRoughness.b * 1.4, 0.0, 0.85));'
    );
  };
  material.customProgramCacheKey = function () { return 'ice-marks'; };
  return material;
}

function makeIceGeometry() {
  const geometry = new THREE.ShapeGeometry(shapeFromPoints(rinkOutline(0)), 1);
  geometry.rotateX(-Math.PI / 2);   // lay it flat on the ice (3D y = up)
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const t = iceUv(pos.getX(i), pos.getZ(i));
    uv.setXY(i, t[0], t[1]);
  }
  return geometry;
}

// ---------------------------------------------------------------------
//  4. THE REFLECTION (HIGH)
// ---------------------------------------------------------------------
// The Reflector draws the mirror image into a picture; this small shader
// lays it over the ice: blurred a little, faint, stronger at low angles.
const ICE_REFLECTION_SHADER = {
  name: 'IceReflection',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    strength: { value: ICE3D.REFLECTION },
    texel: { value: new THREE.Vector2(1 / 512, 1 / 256) },
  },
  vertexShader: [
    'uniform mat4 textureMatrix;',
    'varying vec4 vUv;',
    'varying vec3 vWorld;',
    '#include <common>',
    '#include <logdepthbuf_pars_vertex>',
    'void main() {',
    '  vUv = textureMatrix * vec4(position, 1.0);',
    '  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '  #include <logdepthbuf_vertex>',
    '}',
  ].join('\n'),
  fragmentShader: [
    'uniform vec3 color;',
    'uniform sampler2D tDiffuse;',
    'uniform float strength;',
    'uniform vec2 texel;',
    'varying vec4 vUv;',
    'varying vec3 vWorld;',
    '#include <logdepthbuf_pars_fragment>',
    'void main() {',
    '  #include <logdepthbuf_fragment>',
    '  vec2 uv = vUv.xy / vUv.w;',
    '  // a small blur: ice is not a perfect mirror',
    '  vec3 c = texture2D(tDiffuse, uv).rgb * 0.36;',
    '  c += texture2D(tDiffuse, uv + vec2(texel.x * 1.5, 0.0)).rgb * 0.16;',
    '  c += texture2D(tDiffuse, uv - vec2(texel.x * 1.5, 0.0)).rgb * 0.16;',
    '  c += texture2D(tDiffuse, uv + vec2(0.0, texel.y * 2.5)).rgb * 0.16;',
    '  c += texture2D(tDiffuse, uv - vec2(0.0, texel.y * 2.5)).rgb * 0.16;',
    '  // Fresnel: water and ice reflect more when seen at a low angle',
    '  vec3 view = normalize(cameraPosition - vWorld);',
    '  float f = 0.03 + 0.97 * pow(1.0 - clamp(view.y, 0.0, 1.0), 3.0);',
    '  float brightness = max(max(c.r, c.g), c.b);',
    '  gl_FragColor = vec4(c * color, clamp(strength * f * (0.5 + brightness), 0.0, 0.5));',
    '  #include <tonemapping_fragment>',
    '  #include <colorspace_fragment>',
    '}',
  ].join('\n'),
};

function setReflection(on) {
  const r3d = NHL.r3d;
  if (on && !ice3d.reflector && THREE.Reflector) {
    const size = r3d.renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(256, Math.round(size.x / 2));
    const h = Math.max(128, Math.round(size.y / 2));
    const geometry = new THREE.ShapeGeometry(shapeFromPoints(rinkOutline(0)), 1);
    const reflector = new THREE.Reflector(geometry, {
      textureWidth: w, textureHeight: h, color: 0xc8dce6, clipBias: 0.003,
      shader: ICE_REFLECTION_SHADER, multisample: 0,
    });
    reflector.material.uniforms.texel.value.set(1 / w, 1 / h);
    reflector.material.transparent = true;
    reflector.material.depthWrite = false;
    reflector.rotation.x = -Math.PI / 2;   // the Reflector faces +z; turn it to face up
    reflector.position.y = 0.002;
    reflector.renderOrder = 1;
    // The mirror camera only sees layer 0: the crowd and stands (layer 1)
    // are skipped, which keeps HIGH fast. Shadows aren't redrawn for it.
    r3d.scene.add(reflector);
    ice3d.reflector = reflector;
  } else if (!on && ice3d.reflector) {
    r3d.scene.remove(ice3d.reflector);
    ice3d.reflector.dispose();
    ice3d.reflector.geometry.dispose();
    ice3d.reflector = null;
  }
}

// ---------------------------------------------------------------------
//  BUILD + UPDATE
// ---------------------------------------------------------------------
function buildIce3d() {
  const level = gfx();
  ice3d.material = makeIceMaterial(level);
  ice3d.textureSize = level.iceSize;
  ice3d.mesh = new THREE.Mesh(makeIceGeometry(), ice3d.material);
  ice3d.mesh.receiveShadow = true;
  ice3d.mesh.name = 'ice';
  ice3d.mesh.matrixAutoUpdate = false;
  NHL.r3d.scene.add(ice3d.mesh);
  setReflection(level.reflection);
  onGraphicsChange(applyIceLevel);
}

// A new graphics level: new picture sizes and reflection on/off
function applyIceLevel(level) {
  const m = ice3d.material;
  if (ice3d.textureSize !== level.iceSize) {
    m.map.dispose();
    m.map = makeIceTexture(level.iceSize);
    ice3d.textureSize = level.iceSize;
  }
  if (ice3d.marks.width !== level.scratchSize) {
    // Keep the marks made so far: copy them onto the new size
    const old = ice3d.marks;
    m.roughnessMap.dispose();
    m.roughnessMap = makeMarksPicture(level.scratchSize);
    ice3d.marksCtx.drawImage(old, 0, 0, ice3d.marks.width, ice3d.marks.height);
  }
  m.needsUpdate = true;
  setReflection(level.reflection);
}

// Every frame (dt = real seconds since the last frame)
function updateIce3d(dt) {
  drawSkateMarks(dt);
}

// Called after each frame is drawn: from now on the full marks picture
// is on the graphics card, so small changed pieces can be sent instead.
function afterRenderIce3d() {
  if (ice3d.fullPending) {
    ice3d.fullPending = false;
    ice3d.readyForPatches = true;
  }
}

NHL.events.on('gameStart', clearIceMarks);
