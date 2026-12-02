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
//      - asks animate.js to pose the arms, legs and stick.
//    It only reads the game, never changes it.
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
  PUCK_RADIUS: 0.12,    // drawn a bit bigger than the real 3.8 cm so it is easy to follow
  PUCK_HEIGHT: 0.06,
  RING_RADIUS: 0.8,     // the control ring under your skater
};

const players3d = {
  group: null,          // holds everything in this file
  skaters: [],          // one 3D shape per game skater (same order as game.skaters)
  goalies: [],
  puck: null,
  ring: null,           // the control ring
  burstArc: null,       // the teal part of the ring that shows the burst recharging
  burstShown: -1,       // how full the arc is right now (so we only rebuild it when it changes)
  builtFor: '',         // which teams the shapes were built for (rebuilt when this changes)
  cache: {},            // shared shapes and materials
};

// Where to draw an object now (game metres), blended between its last
// two steps. A big jump (a faceoff line-up) is not blended.
function blendedSim(o, alpha) {
  if (o.px === undefined || Math.hypot(o.x - o.px, o.y - o.py) > 2) return { x: o.x, y: o.y };
  return { x: lerp(o.px, o.x, alpha), y: lerp(o.py, o.y, alpha) };
}

function blendedFacing3d(s, alpha) {
  if (s.pfacing === undefined) return s.facing;
  return s.pfacing + wrapAngle(s.facing - s.pfacing) * alpha;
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
  if (m) m.opacity = onlyShadow ? 1 : 0.55;
  if (!players3d.group) return;
  players3d.group.traverse(function (o) {
    if (o.userData.blob) o.scale.setScalar(onlyShadow ? 1 : 0.62);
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
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), players3d.cache.shadowMaterial);
  shadow.userData.blob = true;
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;   // just above the ice, so it doesn't flicker
  shadow.renderOrder = 1;
  return shadow;
}

// A skater model (models.js) with a soft shadow under it
function makeSkater3d(team, player) {
  const holder = buildSkaterModel(team, player);
  holder.add(makeBlobShadow(0.55));
  return holder;
}

function makeGoalie3d(team, player) {
  const holder = buildGoalieModel(team, player);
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
  players3d.group.traverse(function (o) {
    if (o.geometry && !o.geometry.userData.shared && !o.userData.ownMaterial) o.geometry.dispose();
  });
  players3d.ring.traverse(function (o) {
    if (o.material) o.material.dispose();
  });
  NHL.r3d.scene.remove(players3d.group);
  players3d.group = null;
}

// Make a 3D shape for every skater and goalie of the current match.
function buildPlayers3d() {
  clearPlayers3d();
  const group = new THREE.Group();
  group.name = 'players';
  players3d.skaters = game.skaters.map(function (s) {
    const shape = makeSkater3d(teamOf(s), s.player);
    group.add(shape);
    return shape;
  });
  players3d.goalies = game.goalies.map(function (g) {
    const shape = makeGoalie3d(game.teams[g.team], g.player);
    group.add(shape);
    return shape;
  });
  players3d.puck = makePuck3d();
  group.add(players3d.puck);
  players3d.ring = makeControlRing();
  players3d.burstShown = -1;
  group.add(players3d.ring);
  // Bodies, sticks and the puck cast real shadows (MEDIUM/HIGH)
  group.traverse(function (o) {
    if (o.isMesh && !o.userData.blob && !o.userData.ownMaterial && !o.material.transparent) o.castShadow = true;
  });
  NHL.r3d.scene.add(group);
  players3d.group = group;
  players3d.builtFor = buildKey();
  setBlobShadows3d(!(gfx().shadows > 0));
}

// Which teams, players and how many: when this changes, rebuild
function buildKey() {
  const names = game.skaters.concat(game.goalies).map(function (p) {
    return p.player ? p.player.number + p.player.name : '-';
  }).join(',');
  return game.teams.map(function (t) { return t ? t.code + t.primary + t.secondary + t.accent : '-'; }).join('|') +
    '|' + game.skaters.length + '|' + game.goalies.length + '|' + names;
}

// Copy positions from the game to the 3D models and pose them.
// alpha = how far we are between the last two game steps (0..1)
// dt    = real seconds since the last frame (for the animations)
function updatePlayers3d(alpha, dt) {
  if (!players3d.group || players3d.builtFor !== buildKey()) buildPlayers3d();
  const animDt = game.paused ? 0 : Math.min(dt || 0, 0.1);

  game.skaters.forEach(function (s, i) {
    const shape = players3d.skaters[i];
    const p = blendedSim(s, alpha);
    simTo3d(p.x, p.y, 0, shape.position);
    shape.userData.turn.rotation.y = -blendedFacing3d(s, alpha);
    animateSkater(shape, s, animDt);
  });
  game.goalies.forEach(function (g, i) {
    const shape = players3d.goalies[i];
    const p = blendedSim(g, alpha);
    simTo3d(p.x, p.y, 0, shape.position);
    shape.userData.turn.rotation.y = -g.facing;
    animateGoalie(shape, g, animDt);
  });

  const puck = game.puck;
  const pp = blendedSim(puck, alpha);
  simTo3d(pp.x, pp.y, 0, players3d.puck.position);

  // The control ring follows your skater (hidden when nobody is controlled)
  const me = game.controlled;
  players3d.ring.visible = !!me;
  if (me) {
    const p = blendedSim(me, alpha);
    simTo3d(p.x, p.y, 0, players3d.ring.position);
    setBurstArc(1 - me.burstCooldown / CONFIG.BURST_COOLDOWN);
  }
}

// A new match may have new teams: rebuild then
NHL.events.on('gameStart', function () {
  if (NHL.r3d.ready) buildPlayers3d();
});
