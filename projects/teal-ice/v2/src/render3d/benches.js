// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/benches.js
// =====================================================================
//  What this file does:
//    Builds the TEAM BENCHES on the far side (the side the TV camera
//    looks at) and the PENALTY BOXES on the near side:
//      - a bench: a padded seat, a back wall in the team's colour with
//        the team's name, a rubber floor, glass behind it and at its
//        ends, and door frames in the boards. There is no glass in front
//        of a bench (rink.js leaves a gap): the players hop over;
//      - the penalty boxes: a seat, glass all around, and the timekeeper's
//        box between them.
//    The PLAYERS sitting on the benches are made in players.js (they are
//    real player models, drawn in the same batches) and posed in
//    animate.js (they watch the puck, and stand up and cheer when their
//    team scores).
//
//    The benches use the stairs of the lower bowl (arena.js): the first
//    step is the bench seat and the second is the backrest, so nothing
//    pokes through. crowd.js leaves those seats empty.
//
//    Everything is built once (the team names again when the teams
//    change). It never changes the game.
//
//  Provides: BENCH3D, benches3d, buildBenches3d, benchSeats
//  Needs:    THREE, NHL.r3d, RINK3D / benchAt / rinkOutline (rink.js),
//            ARENA3D / rowGrow / rowHeight (arena.js), RINK, game, COLORS
// =====================================================================

'use strict';

const BENCH3D = {
  SEAT_GROW: 1.45,      // metres behind the boards' ice face: where the bench players sit
  FLOOR: 0.18,          // the bench floor is raised, so the players' shoulders show over the boards
  SEAT_TOP: 0.63,       // height of the seat cushion
  PLAYERS: 5,           // players sitting on each bench
  BACK_TOP: 1.2,        // top of the bench back wall
  GLASS_TOP: 2.7,       // top of the glass behind the bench
};

const benches3d = {
  group: null,
  panels: [],           // the two team-name back walls (textures redrawn for new teams)
  builtFor: '',
};

// The z (3D) of a spot "grow" metres behind the boards on one side (-1 far, +1 near)
function sideZ(side, grow) {
  return side * (RINK.width / 2 + grow);
}

// Where the bench players sit: [{ x, z, team }]
function benchSeats() {
  const seats = [];
  for (const b of RINK3D.BENCHES) {
    const n = BENCH3D.PLAYERS;
    for (let i = 0; i < n; i++) {
      const x = b.x0 + 1.1 + (i + 0.5) * (b.x1 - b.x0 - 2.2) / n;
      seats.push({ x: x, y: BENCH3D.FLOOR, z: sideZ(-1, BENCH3D.SEAT_GROW), team: b.team, i: i });
    }
  }
  return seats;
}

// A box from (x0, y0, z0) to (x1, y1, z1) with one colour (for merging)
function benchBox(x0, y0, z0, x1, y1, z1, color, shine) {
  const geo = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  return { geo: geo, color: color, shine: shine || 0, pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] };
}

// The team-name panel on the back wall of a bench
function makeBenchPanel(team, width) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 64;
  const p = canvas.getContext('2d');
  p.fillStyle = team.primary;
  p.fillRect(0, 0, 1024, 64);
  p.fillStyle = team.secondary;
  p.fillRect(0, 52, 1024, 6);
  p.fillStyle = team.accent;
  p.fillRect(0, 58, 1024, 3);
  const name = team.name.split(' ').pop().toUpperCase();
  p.font = '34px "Arial Black", "Arial Bold", Impact, sans-serif';
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.fillStyle = brightness(team.primary) < 0.4 ? '#ffffff' : '#0b0f10';
  const repeats = Math.max(1, Math.round(width / 3.2));
  for (let i = 0; i < repeats; i++) p.fillText(name, (i + 0.5) * 1024 / repeats, 27);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function buildBenches3d() {
  if (benches3d.group) {
    NHL.r3d.scene.remove(benches3d.group);
    benches3d.group.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
  const group = new THREE.Group();
  group.name = 'benches';
  const parts = [];
  const glass = [];
  const boardFace = RINK.width / 2;
  const T = RINK3D.BOARD_THICKNESS;
  const seatG0 = rowGrow(0, 0);          // the first step of the stands
  const backG = rowGrow(0, 1) - 0.03;    // just in front of the second step
  const dark = '#1a2024';
  const frame = '#9aa6ab';

  // --- Team benches (far side) ---
  benches3d.panels = [];
  for (const b of RINK3D.BENCHES) {
    const team = game.teams[b.team] || { name: 'Home', primary: '#1b2328', secondary: '#ffffff', accent: COLORS.teal };
    const zBoard = -(boardFace + T);
    // rubber floor
    parts.push(benchBox(b.x0, 0.0, zBoard, b.x1, BENCH3D.FLOOR, sideZ(-1, seatG0), '#202528'));
    // padded seat on the first step
    parts.push(benchBox(b.x0 + 0.3, rowHeight(0, 0), sideZ(-1, seatG0 + 0.05), b.x1 - 0.3, BENCH3D.SEAT_TOP, sideZ(-1, backG - 0.2), '#2a3136', 0.3));
    // the back wall: team-name panel
    const w = b.x1 - b.x0;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, BENCH3D.BACK_TOP - BENCH3D.SEAT_TOP),
      new THREE.MeshStandardMaterial({ map: makeBenchPanel(team, w), roughness: 0.6 }));
    panel.position.set((b.x0 + b.x1) / 2, (BENCH3D.BACK_TOP + BENCH3D.SEAT_TOP) / 2, sideZ(-1, backG));
    group.add(panel);
    benches3d.panels.push(panel);
    // a cap on top of the back wall
    parts.push(benchBox(b.x0, BENCH3D.BACK_TOP, sideZ(-1, backG + 0.12), b.x1, BENCH3D.BACK_TOP + 0.05, sideZ(-1, backG - 0.02), dark));
    // door frames in the boards at both ends of the bench, and end walls
    for (const x of [b.x0 + 0.08, b.x1 - 0.08, (b.x0 + b.x1) / 2]) {
      parts.push(benchBox(x - 0.012, 0.0, -boardFace + 0.004, x + 0.012, RINK3D.BOARD_HEIGHT, -boardFace - 0.004, '#30383c', 0.4));
    }
    for (const x of [b.x0, b.x1]) {
      parts.push(benchBox(x - 0.03, 0, zBoard, x + 0.03, RINK3D.BOARD_HEIGHT + 0.05, sideZ(-1, backG), '#e8edef', 0.3));
      // glass at the bench's ends (between the benches and the fans)
      glass.push([x, RINK3D.BOARD_HEIGHT + 0.05, -boardFace - 0.1, x, 2.4, sideZ(-1, backG), 'end']);
    }
    // glass behind the bench (the fans sit behind it)
    glass.push([b.x0, BENCH3D.BACK_TOP + 0.05, sideZ(-1, backG + 0.06), b.x1, BENCH3D.GLASS_TOP, sideZ(-1, backG + 0.06), 'back']);
  }

  // --- Penalty boxes and the timekeeper's box (near side) ---
  const pens = RINK3D.PENALTY;
  const x0 = pens[0].x0;
  const x1 = pens[pens.length - 1].x1;
  parts.push(benchBox(x0, 0.0, boardFace + T, x1, 0.012, sideZ(1, seatG0), '#202528'));
  for (const b of pens) {
    parts.push(benchBox(b.x0 + 0.2, rowHeight(0, 0), sideZ(1, seatG0 + 0.05), b.x1 - 0.2, BENCH3D.SEAT_TOP, sideZ(1, backG - 0.2), '#2a3136', 0.3));
    for (const x of [b.x0 + 0.08, b.x1 - 0.08]) {
      parts.push(benchBox(x - 0.012, 0.0, boardFace - 0.004, x + 0.012, RINK3D.BOARD_HEIGHT, boardFace + 0.004, '#30383c', 0.4));
    }
  }
  // the timekeeper's desk between the boxes
  parts.push(benchBox(pens[0].x1 + 0.1, 0, sideZ(1, 0.6), pens[1].x0 - 0.1, 0.95, sideZ(1, 1.2), '#11181b'));
  parts.push(benchBox(pens[0].x1 + 0.1, 0.95, sideZ(1, 0.6), pens[1].x0 - 0.1, 0.99, sideZ(1, 1.3), frame, 0.5));
  for (const x of [x0, pens[0].x1, pens[1].x0, x1]) {
    glass.push([x, RINK3D.BOARD_HEIGHT + 0.05, boardFace + 0.1, x, 2.5, sideZ(1, backG), 'end']);
  }
  glass.push([x0, 1.0, sideZ(1, backG + 0.06), x1, 2.5, sideZ(1, backG + 0.06), 'back']);

  // Solid parts: one shape (the players' shared material, models.js)
  const solid = new THREE.Mesh(mergeParts(parts), bodyMaterial());
  solid.receiveShadow = true;
  group.add(solid);

  // Glass panes: one see-through shape, with a bright top edge
  const gp = [];
  const edges = [];
  for (const g of glass) {
    const [ax, ay, az, bx, by, bz] = g;
    if (g[6] === 'back') {
      gp.push([ax, ay, az], [bx, ay, az], [bx, by, az], [ax, ay, az], [bx, by, az], [ax, by, az]);
      edges.push(benchBox(ax, by, az - 0.008, bx, by + 0.025, az + 0.008, '#d8f2ea', 0.9));
    } else {
      gp.push([ax, ay, az], [ax, ay, bz], [ax, by, bz], [ax, ay, az], [ax, by, bz], [ax, by, az]);
      edges.push(benchBox(ax - 0.008, by, Math.min(az, bz), ax + 0.008, by + 0.025, Math.max(az, bz), '#d8f2ea', 0.9));
    }
  }
  const glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(gp.flat(), 3));
  glassGeo.computeVertexNormals();
  const glassMesh = new THREE.Mesh(glassGeo, new THREE.MeshStandardMaterial({
    color: 0xd6eef2, transparent: true, opacity: 0.12, roughness: 0.04, envMapIntensity: 2.4,
    side: THREE.DoubleSide, depthWrite: false,
  }));
  glassMesh.renderOrder = 5;
  group.add(glassMesh);
  group.add(new THREE.Mesh(mergeParts(edges), bodyMaterial()));

  group.traverse(function (o) { o.updateMatrix(); o.matrixAutoUpdate = false; });
  group.updateMatrixWorld(true);
  NHL.r3d.scene.add(group);
  benches3d.group = group;
  benches3d.builtFor = game.teams.map(function (t) { return t ? t.code : '-'; }).join('|');
}

// New teams: new names on the bench walls
NHL.events.on('gameStart', function () {
  const key = game.teams.map(function (t) { return t ? t.code : '-'; }).join('|');
  if (NHL.r3d.ready && benches3d.group && key !== benches3d.builtFor) buildBenches3d();
});
