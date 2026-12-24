// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/players.js
// =====================================================================
//  What this file does:
//    The things that move in 3D: skaters, goalies and the puck, plus the
//    ring under the skater you control.
//
//    The player MODELS are built in models.js (jersey, name and number,
//    helmet, stick, goalie pads...) and brought to life in animate.js
//    (skating stride, shots, saves, celebrations). This file puts one
//    model on the ice for every player in the match, and every frame:
//      - copies each player's position and facing from the game
//        (NHL.game), blended between the last two game steps (alpha) so
//        motion stays smooth on any screen;
//      - asks animate.js to pose the arms, legs and stick;
//      - copies where every body part ended up into the "batches".
//    It only reads the game, never changes it.
//
//    BATCHES (instancing)
//    A model's rig only holds empty SLOTS ("draw the Sharks' thigh
//    here"). All slots that use the same shape are drawn together in
//    one go by a THREE.InstancedMesh: e.g. all 10 Sharks thighs = one
//    draw call. The soft blob shadows are batched the same way.
//
//    Turning: in the game, facing = 0 means "toward +x" and angles turn
//    toward +y. A model is built facing +x, and turning it by -facing
//    around the up axis points it the same way on the ice.
//
//  Provides: PLAYER3D, blendedSim, buildPlayers3d, updatePlayers3d
//  Needs:    THREE, NHL.r3d, simTo3d (scene.js), models.js, animate.js,
//            game, CONFIG, COLORS, teamOf (sim/skaters.js),
//            lerp / wrapAngle (helpers.js), NHL.events
// =====================================================================

'use strict';

const PLAYER3D = {
  HEAD_TOP: 1.95,       // top of a skater's helmet (metres): the shot power bar floats above it
  PUCK_RADIUS: 0.12,    // drawn a bit bigger than the real 3.8 cm so it is easy to follow...
  PUCK_FAR: 1.6,        // ...and this much wider still when the camera is high above the ice (OVERHEAD)...
  PUCK_FAR_FROM: 25,    // ...at least this many metres up
  PUCK_HEIGHT: 0.06,
  RING_RADIUS: 0.8,     // the control ring under your skater
};

const players3d = {
  group: null,          // holds everything in this file
  skaters: [],          // one 3D shape per game skater (same order as game.everyone)
  goalies: [],
  bench: [],            // the players sitting on the team benches (benches.js)
  puck: null,
  ring: null,           // the control ring
  burstArc: null,       // the teal part of the ring that shows the burst recharging
  burstShown: -1,       // how full the arc is right now (so we only rebuild it when it changes)
  builtFor: '',         // which teams the shapes were built for (rebuilt when this changes)
  batches: [],          // { mesh: InstancedMesh, slots: [Object3D...] }
  blobOnly: false,      // LOW graphics: the blob is the only shadow
  cache: {},            // shared shapes and materials
};

// Where to draw an object now (game metres), blended between its last
// two steps. A big jump (a faceoff line-up) is not blended.
function blendedSim(o, alpha) {
  if (o.px === undefined || Math.hypot(o.x - o.px, o.y - o.py) > 2) return { x: o.x, y: o.y };
  return { x: lerp(o.px, o.x, alpha), y: lerp(o.py, o.y, alpha) };
}

function blendedFacing3d(s, alpha) {
  return smoothFacing(s);   // (smooth.js)
}

// Materials are made once per colour and shared
function material(color, options) {
  const name = color && color.isColor ? '#' + color.getHexString() : String(color);
  const key = name + JSON.stringify(options || {});
  if (!players3d.cache[key]) {
    players3d.cache[key] = new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.6 }, options || {}));
  }
  return players3d.cache[key];
}

// LOW graphics: a soft round "blob" shadow is the only shadow, so it is
// bigger and darker. MEDIUM/HIGH have real shadows from the lights
// (lighting.js); the blob stays as a small, faint "contact shadow" right
// under the skates, where real ice is darkest.
function setBlobShadows3d(onlyShadow) {
  players3d.blobOnly = onlyShadow;
  const m = players3d.cache.shadowMaterial;
  if (m) m.opacity = onlyShadow ? 1 : 0.85;
  if (!players3d.group) return;
  players3d.group.traverse(function (o) {
    if (o.userData.blob) o.scale.setScalar(o.userData.blob * (onlyShadow ? 2 : 1.1));
  });
}

// The soft round shadow under every player and the puck
function makeBlobShadow(radius) {
  if (!players3d.cache.shadowTexture) {
    const size = 64;
    const picture = document.createElement('canvas');
    picture.width = size;
    picture.height = size;
    const pctx = picture.getContext('2d');
    const g = pctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pctx.fillStyle = g;
    pctx.fillRect(0, 0, size, size);
    players3d.cache.shadowTexture = new THREE.CanvasTexture(picture);
    players3d.cache.shadowMaterial = new THREE.MeshBasicMaterial({
      map: players3d.cache.shadowTexture, transparent: true, depthWrite: false,
    });
    players3d.cache.shadowMaterial.userData.isBlob = true;
  }
  if (!players3d.cache.shadowGeometry) {
    // a flat 1 x 1 square lying on the ice, just above it (so it doesn't flicker)
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.004, 0);
    g.userData.shared = true;
    players3d.cache.shadowGeometry = g;
  }
  // A slot (see BATCHES above), scaled to the shadow's size
  const shadow = new THREE.Object3D();
  shadow.userData.geometry = players3d.cache.shadowGeometry;
  shadow.userData.material = players3d.cache.shadowMaterial;
  shadow.userData.blob = radius;
  shadow.scale.setScalar(radius * 2);
  return shadow;
}

// A skater model (models.js) with a soft shadow under it
function makeSkater3d(team, player, cell) {
  paintPlayerCell(cell, team, player);
  const holder = wantsNewSkater(cell) ? buildNewSkater(team, player, cell) : buildSkaterModel(team, player, cell);
  holder.add(makeBlobShadow(0.55));
  return holder;
}

function makeGoalie3d(team, player, cell) {
  paintPlayerCell(cell, team, player);
  const holder = wantsNewGoalie() ? buildNewGoalie(team, player, cell) : buildGoalieModel(team, player, cell);
  holder.add(makeBlobShadow(0.7));
  return holder;
}

function makePuck3d() {
  const P = PLAYER3D;
  const puck = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(P.PUCK_RADIUS, P.PUCK_RADIUS, P.PUCK_HEIGHT, 20),
    material(0x0a0a0a, { roughness: 0.4 })
  );
  disc.position.y = P.PUCK_HEIGHT / 2;
  puck.add(disc);
  puck.userData.disc = disc;   // lifted to the puck's height (the shadow stays on the ice)
  puck.add(makeBlobShadow(0.2));
  return puck;
}

// The orange ring under the skater you control, plus the teal burst arc
function makeControlRing() {
  const R = PLAYER3D.RING_RADIUS;
  const flat = function (geometry, color, opacity) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: color, transparent: true, opacity: opacity, depthWrite: false,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    return mesh;
  };
  const ring = new THREE.Group();
  const fill = flat(new THREE.CircleGeometry(R, 40), COLORS.orange, 0.18);
  fill.position.y = 0.006;
  ring.add(fill);
  const edge = flat(new THREE.RingGeometry(R - 0.09, R, 48), COLORS.orange, 0.95);
  edge.position.y = 0.007;
  ring.add(edge);
  const arc = flat(new THREE.RingGeometry(R + 0.06, R + 0.15, 48), COLORS.tealDark, 0.9);
  arc.position.y = 0.007;
  ring.add(arc);
  players3d.burstArc = arc;
  return ring;
}

// Show how far the burst has recharged (0..1) as part of a circle.
// The arc is only rebuilt when it changes by a visible amount.
function setBurstArc(ready) {
  const shown = Math.round(ready * 40) / 40;
  if (shown === players3d.burstShown) return;
  players3d.burstShown = shown;
  const R = PLAYER3D.RING_RADIUS;
  const arc = players3d.burstArc;
  arc.geometry.dispose();
  // Starts at the top of the screen (away from the camera) and grows
  arc.geometry = new THREE.RingGeometry(R + 0.06, R + 0.15, 48, 1, Math.PI / 2, Math.max(0.001, Math.PI * 2 * shown));
  arc.material.color.set(shown >= 1 ? COLORS.tealDark : COLORS.teal);
  arc.material.opacity = shown >= 1 ? 0.95 : 0.5;
}

// Throw away the old player shapes. Shared body shapes (models.js) are
// kept for next time; each player's own name picture and the control
// ring's materials are thrown away.
function clearPlayers3d() {
  if (!players3d.group) return;
  for (const shape of players3d.skaters.concat(players3d.goalies)) disposeModel(shape);
  for (const b of players3d.batches) b.mesh.dispose();   // the batch only; the shapes are shared
  players3d.batches = [];
  clearSkins3d();
  players3d.group.traverse(function (o) {
    if (o.geometry && !o.geometry.userData.shared && !o.userData.ownMaterial) o.geometry.dispose();
  });
  players3d.ring.traverse(function (o) {
    if (o.material) o.material.dispose();
  });
  NHL.r3d.scene.remove(players3d.group);
  players3d.group = null;
}

// The player this skater started the match with (line 1 / pair 1)
function startingPlayerOf(s) {
  const L = game.teams[s.team].lineup;
  const k = LINEUP_ROLES.findIndex(function (r) { return r.role === s.role; });
  return L.skaters[k] ? L.skaters[k].player : s.player;
}

// After line changes: new names and numbers for the players on the ice and
// on the benches (one shared picture, see repaintPlayerCells in models.js)
function repaintLineCells() {
  const cells = game.everyone.map(function (s, i) { return [i, teamOf(s), s.player]; });
  players3d.bench.forEach(function (shape, k) {
    const seat = shape.userData.bench;
    const team = game.teams[seat.team];
    if (team) cells.push([game.everyone.length + game.goalies.length + k, team, benchPlayer(team, seat.i)]);
  });
  players3d.cellsDirty = !repaintPlayerCells(cells);   // (not all done? go on in the next frame)
  if (skins3d.list.length) for (const c of cells) paintSkinRow(c[0], c[1], c[2]);   // (new skaters: also another face)
}
NHL.events.on('lineChange', function () { players3d.cellsDirty = true; });

// Who sits on the bench: the players of the other line and pair (lines.js);
// before a match, the team's skaters who are not in the line-up (roster.js
// order), or a numbered placeholder if there are not enough.
function benchPlayer(team, i) {
  const index = game.teams.indexOf(team);
  if (game.lines && index >= 0 && typeof offIcePlayers === 'function') {
    const off = offIcePlayers(index);
    if (off[i]) return off[i].player;
  }
  const playing = {};
  if (team.lineup) {
    for (const s of team.lineup.skaters) if (s.player) playing[s.player.number] = true;
  }
  const spare = (team.players || []).filter(function (p) { return p.position !== 'G' && !playing[p.number]; });
  return spare[i] || { name: '', number: 20 + i * 3, position: 'F' };
}

// Make a 3D shape for every skater and goalie of the current match.
function buildPlayers3d() {
  clearPlayers3d();
  const group = new THREE.Group();
  group.name = 'players';
  // Each player gets one cell of the shared name/number picture (models.js)
  players3d.skaters = game.everyone.map(function (s, i) {
    const shape = makeSkater3d(teamOf(s), s.player, i);
    group.add(shape);
    return shape;
  });
  players3d.goalies = game.goalies.map(function (g, i) {
    const shape = makeGoalie3d(game.teams[g.team], g.player, game.everyone.length + i);
    group.add(shape);
    return shape;
  });
  // The players sitting on the team benches (benches.js): real models in
  // the same batches, so they cost no extra draw calls
  players3d.bench = [];
  if (typeof benchSeats === 'function') {
    benchSeats().forEach(function (seat, k) {
      const team = game.teams[seat.team];
      if (!team) return;
      const cell = game.everyone.length + game.goalies.length + k;
      const player = benchPlayer(team, seat.i);
      paintPlayerCell(cell, team, player);
      const shape = CONFIG.NEW_SKATER === 'all' ? buildNewSkater(team, player, cell) : buildSkaterModel(team, player, cell);
      shape.position.set(seat.x, seat.y, seat.z);
      shape.userData.turn.rotation.y = -Math.PI / 2;   // facing the ice
      shape.userData.bench = seat;
      shape.traverse(function (o) { o.userData.onBench = true; });
      group.add(shape);
      players3d.bench.push(shape);
    });
  }
  players3d.puck = makePuck3d();
  group.add(players3d.puck);
  players3d.ring = makeControlRing();
  players3d.burstShown = -1;
  group.add(players3d.ring);
  buildBatches(group);
  // Their upside-down copies in the ice (mirror.js, MEDIUM/HIGH)
  if (typeof buildPlayerMirrors3d === 'function') buildPlayerMirrors3d(players3d.batches, group);
  buildSkins3d(group);   // the new skaters (skaterskin.js), if there are any
  // The puck casts a real shadow too (MEDIUM/HIGH)
  players3d.puck.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
  NHL.r3d.scene.add(group);
  players3d.group = group;
  players3d.builtFor = buildKey();
  pruneModelCache(game.teams);   // forget the shapes of teams not playing now
  setBlobShadows3d(!(gfx().shadows > 0));
}

// Collect every slot and make one InstancedMesh per shape (see BATCHES)
function buildBatches(group) {
  const bySame = new Map();
  group.traverse(function (o) {
    const geo = o.userData.geometry;
    if (!geo || o.isMesh) return;
    const key = geo.uuid + '/' + o.userData.material.uuid;
    if (!bySame.has(key)) bySame.set(key, []);
    bySame.get(key).push(o);
  });
  players3d.batches = [];
  bySame.forEach(function (slots) {
    const geo = slots[0].userData.geometry;
    const mat = slots[0].userData.material;
    const batch = new THREE.InstancedMesh(geo, mat, slots.length);
    batch.frustumCulled = false;   // the copies are all over the rink
    const blob = !!mat.userData.isBlob;
    batch.castShadow = !blob && !mat.userData.noShadow;
    batch.receiveShadow = !blob;
    // Name plates: each copy reads its own player's cell of the picture
    if (slots[0].userData.cell) {
      const cells = new Float32Array(slots.length * 2);
      slots.forEach(function (slot, i) {
        cells[i * 2] = slot.userData.cell[0];
        cells[i * 2 + 1] = slot.userData.cell[1];
      });
      geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
    }
    batch.renderOrder = blob ? 1 : 0;
    group.add(batch);
    // The bench players' slots come last (they are added last): the ice
    // mirror only needs the copies before them (onIce)
    let onIce = 0;
    while (onIce < slots.length && !slots[onIce].userData.onBench) onIce += 1;
    players3d.batches.push({ mesh: batch, slots: slots, onIce: onIce });
  });
}

// Every frame, after posing: copy where each slot is into its batch
function updateBatches() {
  sizeSkins3d();   // (new players: everyone his own height, skaterskin.js)
  players3d.group.updateMatrixWorld(true);
  for (const b of players3d.batches) {
    for (let i = 0; i < b.slots.length; i++) b.mesh.setMatrixAt(i, b.slots[i].matrixWorld);
    b.mesh.instanceMatrix.needsUpdate = true;
  }
}

// Which teams, players and how many: when this changes, rebuild
function buildKey() {
  // (Skaters by their STARTING player: a line change only repaints the
  // names and numbers, see repaintLineCells, instead of rebuilding all)
  const names = game.everyone.map(function (s) {
    const p = s.entry && game.lines ? startingPlayerOf(s) : s.player;
    return p ? p.number + p.name : '-';
  }).concat(game.goalies.map(function (g) {
    return g.player ? g.player.number + g.player.name : '-';
  })).join(',');
  return game.teams.map(function (t) { return t ? t.code + t.primary + t.secondary + t.accent : '-'; }).join('|') +
    '|' + game.everyone.length + '|' + game.goalies.length + '|' + names + '|' + CONFIG.NEW_SKATER;
}

const puckInGlove = new THREE.Vector3();
// Copy positions from the game to the 3D models and pose them.
// alpha = how far we are between the last two game steps (0..1)
// dt    = real seconds since the last frame (for the animations)
function updatePlayers3d(alpha, dt) {
  if (!players3d.group || players3d.builtFor !== buildKey()) buildPlayers3d();
  if (players3d.cellsDirty) repaintLineCells();
  const animDt = game.paused ? 0 : Math.min(dt || 0, 0.1);

  game.everyone.forEach(function (s, i) {
    const shape = players3d.skaters[i];
    const p = blendedSim(s, alpha);
    // In the penalty box (benches.js): on the seat behind the boards
    const inBox = clamp((p.y - RINK.bottom) / PENALTY.BOX_OUT, 0, 1);
    simTo3d(p.x, p.y + inBox * (BENCH3D.SEAT_GROW - PENALTY.BOX_OUT), inBox * BENCH3D.FLOOR, shape.position);
    shape.userData.turn.rotation.y = -blendedFacing3d(s, alpha);
    if (inBox > 0.95) {
      poseBenchPlayer(shape, animDt, s);
      return;
    }
    animateSkater(shape, s, animDt);
    poseKnockedDown(shape, s, animDt);
  });
  for (const shape of players3d.bench) poseBenchPlayer(shape, animDt);
  game.goalies.forEach(function (g, i) {
    const shape = players3d.goalies[i];
    const p = blendedSim(g, alpha);
    simTo3d(p.x, p.y, 0, shape.position);
    shape.userData.turn.rotation.y = -g.facing;
    if (shape.userData.newGoalie) poseGoalie(shape, g, animDt); else animateGoalie(shape, g, animDt);
  });

  const puck = game.puck;
  const pp = smoothPuck(alpha);   // (smooth.js: it slides onto a blade instead of jumping)
  simTo3d(pp.x, pp.y, 0, players3d.puck.position);
  // A flying puck (lifted shot, saucer pass): raise the disc, keep its shadow on the ice
  const pz = puck.pz === undefined || Math.abs((puck.z || 0) - puck.pz) > 1 ? (puck.z || 0) : lerp(puck.pz, puck.z || 0, alpha);
  const disc = players3d.puck.userData.disc;
  if (disc) {
    disc.position.y = PLAYER3D.PUCK_HEIGHT / 2 + pz;
    const wide = NHL.r3d.camera.position.y > PLAYER3D.PUCK_FAR_FROM ? PLAYER3D.PUCK_FAR : 1;
    disc.scale.set(wide, 1, wide);
  }
  // Caught by the goalie: it is DRAWN in his glove (goaliemoves.js)
  if (puck.heldBy && gloveHoldsPuck(puckInGlove)) {
    players3d.puck.position.set(puckInGlove.x, 0, puckInGlove.z);
    if (disc) disc.position.y = Math.max(PLAYER3D.PUCK_HEIGHT / 2, puckInGlove.y);
  }
  // Stickhandling: a carried puck is DRAWN moving side to side with the
  // blade (animate.js decides how far). Only the picture moves, not the game.
  if (puck.carrier) {
    const shape = players3d.skaters[game.everyone.indexOf(puck.carrier)];
    const A = shape && shape.userData.anim;
    if (A && A.handle) {
      const f = blendedFacing3d(puck.carrier, alpha);
      players3d.puck.position.x += -Math.sin(f) * A.handle;
      players3d.puck.position.z += Math.cos(f) * A.handle;
    }
  }

  // The control ring follows your skater (hidden when nobody is controlled)
  const me = game.controlled;
  players3d.ring.visible = !!me && game.screen === 'play';
  if (me) {
    const p = blendedSim(me, alpha);
    simTo3d(p.x, p.y, 0, players3d.ring.position);
    setBurstArc(1 - me.burstCooldown / CONFIG.BURST_COOLDOWN);
  }
  updateBatches();
}

// A body check knocked him down: tip the whole player over toward where
// he was hit (pivoting at the skates), then he gets back up
const fallAxis = new THREE.Vector3();
function poseKnockedDown(shape, s, dt) {
  const A = animState(shape);
  const down = (s.downTimer || 0) > 0;
  A.fall = approach(A.fall || 0, down ? 1 : 0, down ? 10 : 4, dt > 0 ? dt : (down ? 1 : 0));
  if (A.fall < 0.002) {
    if (!shape.quaternion.equals(IDENTITY_QUAT)) shape.quaternion.identity();
    return;
  }
  if (down) { A.fallX = s.downX || 1; A.fallY = s.downY || 0; }
  const len = Math.hypot(A.fallX || 1, A.fallY || 0) || 1;
  // Rotating the "up" direction toward (fallX, fallY) on the ice: axis = up x fall
  fallAxis.set((A.fallY || 0) / len, 0, -(A.fallX || 1) / len);
  shape.quaternion.setFromAxisAngle(fallAxis, A.fall * 1.3);
}
const IDENTITY_QUAT = new THREE.Quaternion();

// A logo was loaded or removed: repaint the jerseys (rebuild next frame)
NHL.events.on('logoChange', function () {
  players3d.builtFor = '';
});

// A new match may have new teams: rebuild then
NHL.events.on('gameStart', function () {
  if (NHL.r3d.ready) buildPlayers3d();
});
