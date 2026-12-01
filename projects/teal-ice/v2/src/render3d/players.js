// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/players.js
// =====================================================================
//  What this file does:
//    The things that move in 3D: skaters, goalies and the puck, plus the
//    ring under the skater you control.
//    (Phase 3 replaces these simple shapes with real player models.)
//
//    A SKATER is a "capsule" (a tube with round ends) in the team's main
//    colour, with a stripe, a darker helmet with a visor that shows
//    which way they face, a stick, and a soft shadow on the ice.
//    A GOALIE is wider and lower, with white leg pads and a white mask.
//
//    Every frame, updatePlayers3d() copies each player's position and
//    facing from the game (NHL.game) to its 3D shape. Like the 2D view,
//    it blends between the last two game steps (alpha) so motion stays
//    smooth on any screen. It only reads the game, never changes it.
//
//    Turning: in the game, facing = 0 means "toward +x" and angles turn
//    toward +y. A 3D shape is built facing +x, and turning it by
//    -facing around the up axis points it the same way on the ice.
//
//  Provides: PLAYER3D, blendedSim, buildPlayers3d, updatePlayers3d
//  Needs:    THREE, NHL.r3d, simTo3d / darkerColor (scene.js), game,
//            CONFIG, COLORS, stickPoint / teamOf (sim/skaters.js),
//            lerp / wrapAngle (helpers.js), NHL.events
// =====================================================================

'use strict';

const PLAYER3D = {
  BODY_RADIUS: 0.3,     // the capsule is thinner than the game's 0.6 m bump circle
  BODY_LENGTH: 0.78,    // the straight middle part (total height = this + 2 x radius)
  SKATE_HEIGHT: 0.08,   // the body floats this high (the skates)
  HELMET_RADIUS: 0.17,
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
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;   // just above the ice, so it doesn't flicker
  shadow.renderOrder = 1;
  return shadow;
}

// A skater facing +x. team = a team object from data/teams.js.
function makeSkater3d(team) {
  const P = PLAYER3D;
  const skater = new THREE.Group();
  const bodyHeight = P.BODY_LENGTH + P.BODY_RADIUS * 2;

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(P.BODY_RADIUS, P.BODY_LENGTH, 4, 14), material(team.primary));
  body.position.y = P.SKATE_HEIGHT + bodyHeight / 2;
  skater.add(body);

  // A stripe around the middle in the team's second colour
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(P.BODY_RADIUS + 0.008, P.BODY_RADIUS + 0.008, 0.1, 16, 1, true),
    material(team.secondary)
  );
  stripe.position.y = P.SKATE_HEIGHT + bodyHeight * 0.42;
  skater.add(stripe);

  // Helmet: a darker sphere on top, with a dark visor on the front
  const helmetY = P.SKATE_HEIGHT + bodyHeight + P.HELMET_RADIUS * 0.55;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(P.HELMET_RADIUS, 14, 10), material(darkerColor(team.primary, 0.45)));
  helmet.position.y = helmetY;
  skater.add(helmet);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.22), material(0x1a1a1a, { roughness: 0.2 }));
  visor.position.set(P.HELMET_RADIUS * 0.85, helmetY - 0.02, 0);
  skater.add(visor);

  // Stick: from the hands down to the blade, which lies exactly where the
  // game holds the puck (stickPoint: radius + STICK_REACH in front).
  const reach = CONFIG.SKATER_RADIUS + CONFIG.STICK_REACH;
  const hand = new THREE.Vector3(0.18, P.SKATE_HEIGHT + bodyHeight * 0.55, 0.3);
  const heel = new THREE.Vector3(reach - 0.06, 0.04, 0.12);
  skater.add(tubeBetween(hand, heel, 0.022, material(0x3a2a1a)));
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.3), material(0x111111));
  blade.position.set(reach, 0.035, 0);
  skater.add(blade);
  // Gloves on the stick
  const glove = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), material(team.secondary));
  glove.position.copy(hand);
  skater.add(glove);

  const holder = new THREE.Group();   // moves on the ice; the skater inside turns
  holder.add(makeBlobShadow(0.55));
  holder.add(skater);
  holder.userData.turn = skater;
  return holder;
}

// A goalie facing +x: wide body, white pads in front, white mask.
function makeGoalie3d(team) {
  const goalie = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.42, 4, 14), material(team.primary));
  body.position.y = 0.72;
  body.scale.set(0.8, 1, 1.15);   // wider sideways
  goalie.add(body);
  for (const side of [-1, 1]) {
    // Leg pads
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.26), material(0xf4f4f4));
    pad.position.set(0.24, 0.31, side * 0.2);
    goalie.add(pad);
    const padStripe = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.08, 0.265), material(team.primary));
    padStripe.position.set(0.24, 0.42, side * 0.2);
    goalie.add(padStripe);
  }
  // Blocker and catching glove
  const blocker = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.2), material(team.secondary));
  blocker.position.set(0.25, 0.85, 0.45);
  goalie.add(blocker);
  const glove = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), material(team.secondary));
  glove.position.set(0.25, 0.9, -0.45);
  goalie.add(glove);
  // Mask
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), material(0xffffff, { roughness: 0.3 }));
  mask.position.set(0.04, 1.32, 0);
  goalie.add(mask);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.18), material(0x333333));
  cage.position.set(0.18, 1.29, 0);
  goalie.add(cage);
  // Stick blade lying on the ice in front of the pads
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.55), material(0x3a2a1a));
  blade.position.set(0.42, 0.03, 0.12);
  goalie.add(blade);

  const holder = new THREE.Group();
  holder.add(makeBlobShadow(0.7));
  holder.add(goalie);
  holder.userData.turn = goalie;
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

// Throw away the old player shapes (their geometry; materials are shared,
// except the control ring's, which is made new every time)
function clearPlayers3d() {
  if (!players3d.group) return;
  players3d.group.traverse(function (o) {
    if (o.geometry) o.geometry.dispose();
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
    const shape = makeSkater3d(teamOf(s));
    group.add(shape);
    return shape;
  });
  players3d.goalies = game.goalies.map(function (g) {
    const shape = makeGoalie3d(game.teams[g.team]);
    group.add(shape);
    return shape;
  });
  players3d.puck = makePuck3d();
  group.add(players3d.puck);
  players3d.ring = makeControlRing();
  players3d.burstShown = -1;
  group.add(players3d.ring);
  NHL.r3d.scene.add(group);
  players3d.group = group;
  players3d.builtFor = buildKey();
}

// Which teams and how many players: when this changes, rebuild
function buildKey() {
  return game.teams.map(function (t) { return t ? t.code + t.primary + t.secondary : '-'; }).join('|') +
    '|' + game.skaters.length + '|' + game.goalies.length;
}

// Copy positions from the game to the 3D shapes. alpha = how far we are
// between the last two game steps (0..1).
function updatePlayers3d(alpha) {
  if (!players3d.group || players3d.builtFor !== buildKey()) buildPlayers3d();

  game.skaters.forEach(function (s, i) {
    const shape = players3d.skaters[i];
    const p = blendedSim(s, alpha);
    simTo3d(p.x, p.y, 0, shape.position);
    shape.userData.turn.rotation.y = -blendedFacing3d(s, alpha);
  });
  game.goalies.forEach(function (g, i) {
    const shape = players3d.goalies[i];
    const p = blendedSim(g, alpha);
    simTo3d(p.x, p.y, 0, shape.position);
    shape.userData.turn.rotation.y = -g.facing;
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
