// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/nets.js
// =====================================================================
//  What this file does:
//    Builds the two 3D goals: red posts and crossbar, the red frame
//    that runs back along the ice, and see-through white mesh.
//    The goals stand exactly where the game logic's goals are
//    (GOALS in sim/rink.js), so the puck bounces off what you see.
//
//    A real NHL goal is 1.83 m wide and 1.22 m high. The back of the
//    net is lower than the front (NET3D.BACK_HEIGHT), like a real one.
//
//  Provides: NET3D, tubeBetween, buildNets3d
//  Needs:    THREE, NHL.r3d, simTo3d (scene.js), GOALS, RINK (sim/rink.js),
//            COLORS
// =====================================================================

'use strict';

const NET3D = {
  HEIGHT: 1.22,        // crossbar height (4 feet)
  BACK_HEIGHT: 0.75,   // the top of the net's back
  MESH_SQUARE: 0.09,   // size of one hole in the mesh (metres)
};

// A round bar (cylinder) from point a to point b (THREE.Vector3s).
function tubeBetween(a, b, radius, material) {
  const length = a.distanceTo(b);
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 10);
  const mesh = new THREE.Mesh(geometry, material);
  // A cylinder stands along y; turn it to point from a to b, and put it halfway
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
}

// The mesh picture: white lines on see-through, repeated over the net.
function makeMeshTexture() {
  const size = 32;
  const picture = document.createElement('canvas');
  picture.width = size;
  picture.height = size;
  const pctx = picture.getContext('2d');
  pctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  pctx.lineWidth = 3;
  pctx.strokeRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(picture);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// A flat four-cornered piece of mesh. Corners in order around the edge.
// The picture repeats every NET3D.MESH_SQUARE metres.
function meshPanel(c0, c1, c2, c3, material) {
  const geometry = new THREE.BufferGeometry();
  const corners = [c0, c1, c2, c3];
  const positions = [];
  for (const c of corners) positions.push(c.x, c.y, c.z);
  // How many mesh squares fit along each side
  const across = c0.distanceTo(c1) / NET3D.MESH_SQUARE;
  const up = c0.distanceTo(c3) / NET3D.MESH_SQUARE;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, across, 0, across, up, 0, up], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function buildOneNet(goal, materials) {
  const group = new THREE.Group();
  const H = NET3D.HEIGHT;
  const B = NET3D.BACK_HEIGHT;
  const front = goal.lineX;
  const back = goal.backX;
  const top = goal.top;        // the two sides of the goal (game y)
  const bottom = goal.bottom;
  const P = function (x, y, h) { return simTo3d(x, y, h); };
  const postR = RINK.postRadius;

  // Posts and crossbar (red)
  group.add(tubeBetween(P(front, top, 0), P(front, top, H), postR, materials.red));
  group.add(tubeBetween(P(front, bottom, 0), P(front, bottom, H), postR, materials.red));
  group.add(tubeBetween(P(front, top, H), P(front, bottom, H), postR, materials.red));
  // Frame: from the top of each post back and down, across the back, and along the ice
  group.add(tubeBetween(P(front, top, H), P(back, top, B), 0.025, materials.red));
  group.add(tubeBetween(P(front, bottom, H), P(back, bottom, B), 0.025, materials.red));
  group.add(tubeBetween(P(back, top, B), P(back, bottom, B), 0.025, materials.red));
  group.add(tubeBetween(P(back, top, B), P(back, top, 0), 0.025, materials.red));
  group.add(tubeBetween(P(back, bottom, B), P(back, bottom, 0), 0.025, materials.red));
  group.add(tubeBetween(P(front, top, 0.02), P(back, top, 0.02), 0.025, materials.white));
  group.add(tubeBetween(P(front, bottom, 0.02), P(back, bottom, 0.02), 0.025, materials.white));
  group.add(tubeBetween(P(back, top, 0.02), P(back, bottom, 0.02), 0.025, materials.white));

  // Mesh: two sides, the back and the roof
  group.add(meshPanel(P(front, top, 0), P(back, top, 0), P(back, top, B), P(front, top, H), materials.mesh));
  group.add(meshPanel(P(front, bottom, 0), P(back, bottom, 0), P(back, bottom, B), P(front, bottom, H), materials.mesh));
  group.add(meshPanel(P(back, top, 0), P(back, bottom, 0), P(back, bottom, B), P(back, top, B), materials.mesh));
  group.add(meshPanel(P(front, top, H), P(front, bottom, H), P(back, bottom, B), P(back, top, B), materials.mesh));
  return group;
}

function buildNets3d() {
  const materials = {
    red: new THREE.MeshStandardMaterial({ color: COLORS.hockeyRed, roughness: 0.35, metalness: 0.3 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.6 }),
    mesh: new THREE.MeshBasicMaterial({
      map: makeMeshTexture(),
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,   // see-through things shouldn't hide what's behind them
    }),
  };
  const nets = new THREE.Group();
  nets.name = 'nets';
  for (const goal of GOALS) nets.add(buildOneNet(goal, materials));
  nets.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
  nets.updateMatrixWorld(true);
  NHL.r3d.scene.add(nets);
  return nets;
}
