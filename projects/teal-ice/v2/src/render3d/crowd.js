// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/crowd.js
// =====================================================================
//  What this file does:
//    Fills the seats (arena.js) with thousands of simple PEOPLE who
//    react to the game.
//
//    WHAT A PERSON IS
//    A tiny shape: a shirt (a box), a head, two arms and a lap: 28
//    triangles (only the sides you can see are made). Most people wear Sharks teal; some black, white or
//    orange; a few wear the rival team's colours (they sit together).
//
//    HOW THOUSANDS CAN BE CHEAP
//    Every person uses the SAME shape. The graphics card draws it many
//    times in one go ("instancing"), each copy with its own place, shirt
//    colour, skin colour and a few random numbers. The stands are cut
//    into sectors, so the sectors the camera can't see are skipped.
//
//    HOW THEY MOVE (also on the graphics card)
//    A small piece of shader code moves each person's corners every
//    frame, from just a few numbers we send: the time and how excited
//    the home fans and the away fans are ("hype", 0..1):
//      - calm: a little bob, each person at their own pace;
//      - excited: they STAND UP; the keenest throw their ARMS UP and
//        JUMP (Sharks goal!);
//      - the other team's fans do the same when THEIR team scores.
//    So moving 10,000 people costs the computer almost nothing.
//    On LOW the crowd is smaller and doesn't move.
//
//    WHAT EXCITES THEM (events from the game)
//      goal (Sharks) -> home hype 1    goal (rival) -> away hype 1
//      shot on the rival net -> a bit  breakaway -> a bit more
//      save / post -> a little         period end, game end -> applause
//    Hype then slowly calms down. The crowd never changes the game.
//
//  Provides: CROWD3D, crowd3d, buildCrowd3d, updateCrowd3d, crowdCheer
//  Needs:    THREE, NHL.r3d, rowGrow, rowHeight, isAisle, ARENA3D
//            (arena.js), rinkOutline, outlineNormal, seededRandom
//            (rink.js), gfx / onGraphicsChange (quality.js), game,
//            COLORS, NHL.events, breakawayAmount (camera.js)
// =====================================================================

'use strict';

const CROWD3D = {
  SEAT_WIDTH: 0.56,      // metres between people in a row
  SECTORS: 14,           // the stands are cut into this many slices (for skipping unseen ones)
  CALM: 0.12,            // hype when nothing happens
  CALM_DOWN: 0.35,       // how fast hype fades (per second)
  AWAY_FANS: 0.12,       // share of seats with rival fans (they sit in one block)
};

const crowd3d = {
  meshes: [],
  material: null,
  homeHype: CROWD3D.CALM,
  awayHype: 0,
  time: 0,
  builtDensity: -1,
};

// The person shape. Colour channels say which part is which:
//   red = shirt, green = skin, blue = hair, black = trousers.
// The "aPart" numbers say x = arm (can be raised), y = lap (stays seated).
function makePersonGeometry() {
  const positions = [];
  const colors = [];
  const parts = [];
  const add = function (verts, color, part) {
    for (const v of verts) {
      positions.push(v[0], v[1], v[2]);
      colors.push(color[0], color[1], color[2]);
      parts.push(part[0], part[1]);
    }
  };
  // A box from (x0,y0,z0) to (x1,y1,z1). Only the faces someone can see
  // are made: people always face the ice and the camera is never behind
  // them, so backs and bottoms are left out (fewer triangles).
  // faces: '+x' front, '-z' / '+z' sides, 'top'. topColor: optional colour of the top.
  const box = function (x0, y0, z0, x1, y1, z1, color, part, faces, topColor) {
    const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    // corners listed counter-clockwise as seen from outside (so the face is drawn)
    const all = { '+x': [1, 2, 6, 5], 'top': [3, 7, 6, 2], '-z': [0, 3, 2, 1], '+z': [5, 6, 7, 4] };
    for (const name of faces) {
      const f = all[name];
      add([p[f[0]], p[f[1]], p[f[2]], p[f[0]], p[f[2]], p[f[3]]], name === 'top' && topColor ? topColor : color, part);
    }
  };
  const SHIRT = [1, 0, 0];
  const SKIN = [0, 1, 0];
  const HAIR = [0, 0, 1];
  const PANTS = [0, 0, 0];
  const ALL = ['+x', 'top', '-z', '+z'];
  // The person faces +x (toward the ice). Seated: hips at 0.45 m.
  box(-0.12, 0.42, -0.19, 0.12, 0.92, 0.19, SHIRT, [0, 0], ALL);          // body
  box(-0.09, 0.94, -0.09, 0.09, 1.15, 0.09, SKIN, [0, 0], ALL, HAIR);     // head, hair on top
  box(-0.05, 0.6, -0.27, 0.05, 0.9, -0.19, SHIRT, [1, 0], ['+x', '-z']);  // left arm
  box(-0.05, 0.6, 0.19, 0.05, 0.9, 0.27, SHIRT, [1, 0], ['+x', '+z']);    // right arm
  box(0.0, 0.38, -0.17, 0.4, 0.5, 0.17, PANTS, [0, 1], ['+x', 'top']);    // lap
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 2));
  geo.computeVertexNormals();
  return geo;
}

// The shared material: a cheap matte ("Lambert") one, plus our shader code
function makeCrowdMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.userData.uniforms = {
    uTime: { value: 0 },
    uHomeHype: { value: CROWD3D.CALM },
    uAwayHype: { value: 0 },
    uMoves: { value: 1 },
  };
  material.onBeforeCompile = function (shader) {
    Object.assign(shader.uniforms, material.userData.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', [
        '#include <common>',
        'attribute vec2 aPart;      // x: arm, y: lap',
        'attribute vec3 aSkin;      // skin colour',
        'attribute vec4 aCrowd;     // x: own timing, y: own speed, z: 1 = home fan, w: how keen (0..1)',
        'uniform float uTime;',
        'uniform float uHomeHype;',
        'uniform float uAwayHype;',
        'uniform float uMoves;',
      ].join('\n'))
      .replace('#include <color_vertex>', [
        '  // shirt, skin, hair and trousers colours',
        '  vec3 hair = mix(vec3(0.04, 0.03, 0.025), vec3(0.32, 0.22, 0.12), fract(aCrowd.w * 7.3));',
        '  float rest = clamp(1.0 - color.r - color.g - color.b, 0.0, 1.0);',
        '  vColor = instanceColor * color.r + aSkin * color.g + hair * color.b + vec3(0.06, 0.07, 0.09) * rest;',
        '  // the stands are lit less than the ice, darker higher up (arena.js: standsLight)',
        '  float seatHeight = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;',
        '  // soft shading on each person: darker low down, lighter shoulders and head',
        '  vColor *= 0.62 + 0.5 * clamp((position.y - 0.38) / 0.8, 0.0, 1.0);',
        '  vColor *= mix(' + ARENA3D.STANDS_LIGHT_LOW.toFixed(3) + ', ' + ARENA3D.STANDS_LIGHT_HIGH.toFixed(3) + ', clamp(seatHeight / ' + ARENA3D.STANDS_LIGHT_TOP.toFixed(1) + ', 0.0, 1.0));',
      ].join('\n'))
      .replace('#include <begin_vertex>', [
        '  vec3 transformed = vec3(position);',
        '  float hype = mix(uAwayHype, uHomeHype, aCrowd.z);',
        '  float keen = aCrowd.w;',
        '  float standUp = smoothstep(0.3, 0.7, hype * (0.55 + 0.6 * keen)) * uMoves;',
        '  float armsUp = standUp * step(0.35, keen) * smoothstep(0.6, 0.85, hype);',
        '  float t = uTime;',
        '  float bob = (sin(t * aCrowd.y + aCrowd.x) * 0.5 + 0.5) * 0.03 * uMoves;',
        '  float jump = max(0.0, sin(t * 8.0 + aCrowd.x * 3.0)) * 0.2 * armsUp;',
        '  // arms: flip around the shoulder so the hands go above the head',
        '  if (aPart.x > 0.5) transformed.y = mix(transformed.y, 1.95 - transformed.y, armsUp);',
        '  // standing: everything but the lap goes up',
        '  transformed.y += (1.0 - aPart.y) * standUp * 0.4 + bob + jump;',
      ].join('\n'));
  };
  material.customProgramCacheKey = function () { return 'crowd'; };
  return material;
}

// Find every seat with a person in it, sorted into sectors
function placePeople(density) {
  const rand = seededRandom(1234);
  const sectors = [];
  for (let s = 0; s < CROWD3D.SECTORS; s++) sectors.push([]);
  const home = [COLORS.teal, COLORS.teal, COLORS.teal, COLORS.teal, COLORS.tealDark, '#0b0f10', '#0b0f10', '#ffffff', COLORS.orange, '#3c4a50'];
  const rival = game.teams[1] ? [game.teams[1].primary, game.teams[1].primary, game.teams[1].secondary] : ['#888888'];
  const skins = ['#f1c9a5', '#e0ac85', '#c68863', '#a26a48', '#7a4e33', '#5b3a26', '#ffdcc2'];
  const awayStart = 0.58;   // the rival fans' block: a slice of one end
  for (const bowl of [0, 1]) {
    const rows = bowl === 0 ? ARENA3D.LOWER_ROWS : ARENA3D.UPPER_ROWS;
    for (let i = 0; i < rows; i++) {
      const g = (rowGrow(bowl, i) + rowGrow(bowl, i + 1)) / 2 - 0.08;
      const h = rowHeight(bowl, i);
      const outline = rinkOutline(g, 24);
      outline.push(outline[0]);
      let total = 0;
      for (let k = 1; k < outline.length; k++) total += Math.hypot(outline[k].x - outline[k - 1].x, outline[k].y - outline[k - 1].y);
      // walk around the row, one seat at a time
      let k = 1;
      let along = 0;
      let segStart = 0;
      for (let d = CROWD3D.SEAT_WIDTH / 2; d < total; d += CROWD3D.SEAT_WIDTH) {
        while (k < outline.length - 1 && segStart + Math.hypot(outline[k].x - outline[k - 1].x, outline[k].y - outline[k - 1].y) < d) {
          segStart += Math.hypot(outline[k].x - outline[k - 1].x, outline[k].y - outline[k - 1].y);
          k += 1;
        }
        const a = outline[k - 1];
        const b = outline[k];
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const t = (d - segStart) / len;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        along = d / total;
        if (isAisle(x, y)) continue;
        if (rand() > density) continue;
        const n = outlineNormal({ x: x, y: y });
        const fan = along > awayStart && along < awayStart + CROWD3D.AWAY_FANS ? 0 : 1;
        const shirt = fan ? home[Math.floor(rand() * home.length)] : rival[Math.floor(rand() * rival.length)];
        const angle = Math.atan2(n.y, n.x);
        const sector = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * CROWD3D.SECTORS) % CROWD3D.SECTORS;
        sectors[sector].push({
          x: x, y: y, h: h, facing: angle + Math.PI,   // face the ice
          shirt: shirt, skin: skins[Math.floor(rand() * skins.length)],
          crowd: [rand() * 6.28, 1.2 + rand() * 1.6, fan, rand()],
          size: 0.92 + rand() * 0.16,
        });
      }
    }
  }
  return sectors;
}

function clearCrowd() {
  for (const m of crowd3d.meshes) {
    NHL.r3d.scene.remove(m);
    m.dispose();
  }
  crowd3d.meshes = [];
}

function buildCrowdMeshes() {
  clearCrowd();
  const level = gfx();
  if (!crowd3d.material) crowd3d.material = makeCrowdMaterial();
  const person = makePersonGeometry();
  const sectors = placePeople(level.crowd);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  for (const people of sectors) {
    if (!people.length) continue;
    // Each sector gets its own copy of the shape (with its own per-person numbers)
    const geo = person.clone();
    const skin = new Float32Array(people.length * 3);
    const crowd = new Float32Array(people.length * 4);
    const mesh = new THREE.InstancedMesh(geo, crowd3d.material, people.length);
    people.forEach(function (p, i) {
      // Model faces +x; turn it to face the ice (game y is 3D z: angle sign flips)
      q.setFromAxisAngle(up, -p.facing);
      pos.set(p.x, p.h, p.y);
      scale.set(p.size, p.size, p.size);
      m.compose(pos, q, scale);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.set(p.shirt));
      color.set(p.skin);
      skin[i * 3] = color.r;
      skin[i * 3 + 1] = color.g;
      skin[i * 3 + 2] = color.b;
      crowd[i * 4] = p.crowd[0];
      crowd[i * 4 + 1] = p.crowd[1];
      crowd[i * 4 + 2] = p.crowd[2];
      crowd[i * 4 + 3] = p.crowd[3];
    });
    geo.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skin, 3));
    geo.setAttribute('aCrowd', new THREE.InstancedBufferAttribute(crowd, 4));
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 1;   // room for standing and jumping
    mesh.layers.set(1);                // the ice reflection skips the crowd
    mesh.matrixAutoUpdate = false;
    NHL.r3d.scene.add(mesh);
    crowd3d.meshes.push(mesh);
  }
  person.dispose();
  crowd3d.builtDensity = level.crowd;
  crowd3d.material.userData.uniforms.uMoves.value = level.crowdMoves ? 1 : 0;
}

function buildCrowd3d() {
  buildCrowdMeshes();
  onGraphicsChange(function (level) {
    if (level.crowd !== crowd3d.builtDensity) buildCrowdMeshes();
    crowd3d.material.userData.uniforms.uMoves.value = level.crowdMoves ? 1 : 0;
  });
}

// Make the crowd cheer. side: 0 = home (Sharks) fans, 1 = away fans.
function crowdCheer(side, amount) {
  if (side === 0) crowd3d.homeHype = Math.max(crowd3d.homeHype, amount);
  else crowd3d.awayHype = Math.max(crowd3d.awayHype, amount);
}

// Every frame
function updateCrowd3d(dt) {
  if (!crowd3d.material) return;
  crowd3d.time += dt;
  // A breakaway or odd-man rush lifts the fans of the attacking team
  const carrier = game.puck && game.puck.carrier;
  const rush = typeof breakawayAmount === 'function' ? breakawayAmount() : 0;
  if (carrier && rush > 0) crowdCheer(carrier.team, 0.35 + rush * 0.2);
  // Calm down slowly
  const fade = CROWD3D.CALM_DOWN * dt;
  crowd3d.homeHype = Math.max(CROWD3D.CALM, crowd3d.homeHype - fade);
  crowd3d.awayHype = Math.max(CROWD3D.CALM * 0.5, crowd3d.awayHype - fade);
  const u = crowd3d.material.userData.uniforms;
  u.uTime.value = crowd3d.time;
  u.uHomeHype.value = crowd3d.homeHype;
  u.uAwayHype.value = crowd3d.awayHype;
}

// ---------------------------------------------------------------------
//  WHICH EVENT EXCITES WHOM
// ---------------------------------------------------------------------
NHL.events.on('goal', function (e) {
  if (e.team === 0) {
    crowdCheer(0, 1.6);   // above 1 = they stay up a little longer
    crowd3d.awayHype = 0;
  } else {
    crowdCheer(1, 1.6);
    crowd3d.homeHype = CROWD3D.CALM * 0.5;
  }
});
NHL.events.on('shot', function (e) {
  if (e.skater) crowdCheer(e.skater.team, 0.3 + (e.power || 0) * 0.15);
});
NHL.events.on('post', function () { crowdCheer(0, 0.5); crowdCheer(1, 0.5); });
NHL.events.on('save', function (e) { crowdCheer(e.team, 0.45); });
NHL.events.on('periodEnd', function () { crowdCheer(0, 0.55); });
NHL.events.on('gameEnd', function (e) { crowdCheer(e.winner === 1 ? 1 : 0, 1.6); });
// A new match: new rival colours in the away block
NHL.events.on('gameStart', function () {
  crowd3d.homeHype = CROWD3D.CALM;
  crowd3d.awayHype = 0;
  if (NHL.r3d.ready && crowd3d.material) buildCrowdMeshes();
});
