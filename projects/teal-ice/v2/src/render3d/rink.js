// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/rink.js
// =====================================================================
//  What this file does:
//    Builds the 3D rink: the ice with all its lines, the boards around
//    it and the dark arena floor outside. It is built once; nothing here
//    moves during a match.
//
//    THE ICE PICTURE ("texture")
//    We don't draw the lines again for 3D. We take a big empty picture
//    (a canvas 2048 pixels wide) and let the Classic 2D view's own
//    drawRinkLines() paint on it (see paintOnOtherCanvas in
//    render2d/view.js). Then that picture is laid on the 3D ice like a
//    sticker. So if a line moves in the 2D view, it moves in 3D too.
//
//    THE SHAPE
//    rinkOutline() walks around the rink's rounded rectangle and returns
//    the points, in game metres. The ice, the boards and the board rail
//    are all made from it, so they match the walls the puck bounces off
//    (sim/rink.js) exactly.
//
//  Provides: RINK3D (sizes), rinkOutline, buildRink3d
//  Needs:    THREE, NHL.r3d, simTo3d (scene.js), RINK (sim/rink.js),
//            paintOnOtherCanvas, rinkPath, drawRinkLines, worldToScreen
//            (render2d), COLORS
// =====================================================================

'use strict';

const RINK3D = {
  BOARD_HEIGHT: 1.07,     // real NHL boards are 42 inches (1.07 m) high
  BOARD_THICKNESS: 0.2,
  KICK_HEIGHT: 0.22,      // the yellow strip at the bottom of the boards
  RAIL_HEIGHT: 0.09,      // the teal rail on top of the boards
  TEXTURE_WIDTH: 2048,    // pixels across the ice picture (sharper = more memory)
  TEXTURE_HEIGHT: 1024,
  CORNER_STEPS: 24,       // how many straight pieces make each rounded corner
};

// The points around the rink's edge (game metres), going around once.
// grow = metres to push the outline outward (negative = inward).
function rinkOutline(grow) {
  const r = RINK.corner + grow;
  const points = [];
  // The four corner circles' centres, in order around the rink, and the
  // angle each corner's arc starts at.
  const corners = [
    { x: RINK.right - RINK.corner, y: RINK.bottom - RINK.corner, start: 0 },
    { x: RINK.left + RINK.corner, y: RINK.bottom - RINK.corner, start: Math.PI / 2 },
    { x: RINK.left + RINK.corner, y: RINK.top + RINK.corner, start: Math.PI },
    { x: RINK.right - RINK.corner, y: RINK.top + RINK.corner, start: Math.PI * 1.5 },
  ];
  for (const c of corners) {
    for (let i = 0; i <= RINK3D.CORNER_STEPS; i++) {
      const a = c.start + (i / RINK3D.CORNER_STEPS) * (Math.PI / 2);
      points.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
    }
  }
  return points;
}

// A Three.js "Shape" (a flat outline) from rink points.
// Shapes are flat in x/y; we lay them down on the ice later by turning
// them. Turning flips the sign of y, so we flip it here first.
function shapeFromPoints(points) {
  return new THREE.Shape(points.map(function (p) { return new THREE.Vector2(p.x, -p.y); }));
}

// A flat ring around the rink (between two outlines) raised to a wall
// "height" metres tall, standing on the ice at "bottom" metres.
function makeRinkWall(innerGrow, outerGrow, bottom, height, material) {
  const shape = shapeFromPoints(rinkOutline(outerGrow));
  shape.holes.push(new THREE.Path(rinkOutline(innerGrow).map(function (p) {
    return new THREE.Vector2(p.x, -p.y);
  })));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 });
  geometry.rotateX(-Math.PI / 2);   // stand it up: the shape lies on the ice, the depth goes up
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = bottom;
  return mesh;
}

// Paint the ice picture: ice colour, then every line from the 2D view.
function makeIceTexture() {
  const picture = document.createElement('canvas');
  picture.width = RINK3D.TEXTURE_WIDTH;
  picture.height = RINK3D.TEXTURE_HEIGHT;
  const pctx = picture.getContext('2d');
  pctx.fillStyle = COLORS.ice;
  pctx.fillRect(0, 0, picture.width, picture.height);

  paintOnOtherCanvas(pctx, RINK3D.TEXTURE_WIDTH, function () {
    // Ice slightly darker toward the boards (same as the 2D view)
    const centre = worldToScreen(RINK.cx, RINK.cy);
    const shade = ctx.createRadialGradient(centre.x, centre.y, 100, centre.x, centre.y, 700);
    shade.addColorStop(0, COLORS.ice);
    shade.addColorStop(1, COLORS.iceShade);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, VIEW_W * 2, VIEW_H * 2);
    // The lines, kept inside the rounded corners
    ctx.save();
    rinkPath();
    ctx.clip();
    drawRinkLines();
    ctx.restore();
  });

  const texture = new THREE.CanvasTexture(picture);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Keeps lines sharp when the ice is seen at a low angle
  texture.anisotropy = NHL.r3d.renderer.capabilities.getMaxAnisotropy();
  return texture;
}

// The ice: a flat rounded rectangle with the picture on it.
function makeIce() {
  const geometry = new THREE.ShapeGeometry(shapeFromPoints(rinkOutline(0)), 1);
  geometry.rotateX(-Math.PI / 2);   // lay it flat on the ice (3D y = up)

  // Tell each corner of the ice which spot of the picture it shows
  // ("UV" coordinates: 0..1 across the picture, 1 = the picture's top row).
  const pixelsPerMetre = RINK3D.TEXTURE_WIDTH / RINK.length;
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);        // game x
    const y = pos.getZ(i);        // game y (3D z)
    const u = (x - RINK.left) / RINK.length;
    const v = 1 - ((y - RINK.top) * pixelsPerMetre) / RINK3D.TEXTURE_HEIGHT;
    uv.setXY(i, u, v);
  }

  const material = new THREE.MeshStandardMaterial({
    map: makeIceTexture(),
    roughness: 0.45,     // a little shine from the roof light
    metalness: 0,
  });
  return new THREE.Mesh(geometry, material);
}

// Build the whole rink and add it to the scene.
function buildRink3d() {
  const scene = NHL.r3d.scene;
  const group = new THREE.Group();
  group.name = 'rink';

  group.add(makeIce());

  // The boards: white, a yellow kick strip at the bottom, a teal rail on top.
  // (The kick strip sticks out 1 cm on the ice side and stops 2 cm short of
  // the outside, so its faces never sit exactly on the white ones: two faces
  // in the same place flicker.)
  const T = RINK3D.BOARD_THICKNESS;
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f6f7, roughness: 0.55 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.6 });
  const teal = new THREE.MeshStandardMaterial({ color: COLORS.teal, roughness: 0.5 });
  group.add(makeRinkWall(0, T, 0, RINK3D.BOARD_HEIGHT, white));
  group.add(makeRinkWall(-0.01, T - 0.02, 0, RINK3D.KICK_HEIGHT, yellow));
  group.add(makeRinkWall(-0.03, T + 0.06, RINK3D.BOARD_HEIGHT, RINK3D.RAIL_HEIGHT, teal));

  // The arena floor outside the rink: dark, a little below the ice
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 200),
    new THREE.MeshStandardMaterial({ color: 0x0d1c20, roughness: 0.9 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  group.add(floor);

  // Nothing in the rink moves, so Three.js doesn't need to re-check it every frame
  group.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
  group.updateMatrixWorld(true);
  scene.add(group);
  return group;
}
