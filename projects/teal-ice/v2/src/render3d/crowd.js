// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/crowd.js
// =====================================================================
//  What this file does:
//    Fills the seats (arena.js) with thousands of simple PEOPLE who
//    react to the game.
//
//    WHAT A PERSON IS
//    A small rounded shape: a body (wider at the shoulders), a round
//    head with hair or a cap, two arms and a lap: about 50 triangles
//    (only the sides you can see are made). People differ: slim or
//    broad, tall or small (some kids), some wear caps, some look a little
//    to the side, and empty seats come in small clusters. Most wear
//    Sharks teal; some black, white, grey or orange; a block of rival
//    fans wear their team's colours.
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
//      - calm: a little bob, each person at their own pace; in the
//        lower bowl some fans wave an arm and a few stand;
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
  SEAT_WIDTH: 0.5,       // metres between people in a row
  SECTORS: 10,           // the stands are cut into this many slices (unseen ones are skipped): at most 10 draw calls
  LOWER_SECTORS: 6,      // ... of which this many for the lower bowl, the rest for the upper bowl
  CALM: 0.12,            // hype when nothing happens
  CALM_DOWN: 0.35,       // how fast hype fades (per second)
  AWAY_FANS: 0.12,       // share of seats with rival fans (they sit in one block)
  LOWER_BOWL_TOP: 9,     // people below this height (metres) are in the lower bowl: they wave and half-stand
  WAVERS: 0.13,          // share of lower-bowl fans waving at any moment
  STANDERS: 0.03,        // share of lower-bowl fans who are always standing
  CAPS: 0.22,            // share of fans wearing a cap
  KIDS: 0.08,            // share of smaller people
};

const crowd3d = {
  meshes: [],
  material: null,
  homeHype: CROWD3D.CALM,
  awayHype: 0,
  time: 0,
  builtDensity: -1,
};

// The person shape: a rounded body (a six-sided tube, wider at the
// shoulders), a round head with hair on top, two arms that can be raised
// and a lap. Only the sides someone can see are made: people face the
// ice and the camera is never behind them (fewer triangles: about 50).
// Corners are shared, so the shading is smooth (round), not blocky.
// Colour channels say which part is which:
//   red = shirt, green = skin, blue = hair (or cap), black = trousers.
// "aPart": x = arm (-1 left, +1 right, 0 none), y = lap (stays seated).
// simple = true (LOW graphics, and the far upper bowl on MEDIUM): one band for the body and the head and
// arms without elbows: about half the triangles (the LOW crowd sits still).
function makePersonGeometry(simple) {
  const positions = [];
  const colors = [];
  const parts = [];
  const index = [];
  const SHIRT = [1, 0, 0];
  const SKIN = [0, 1, 0];
  const HAIR = [0, 0, 1];
  const PANTS = [0, 0, 0];
  const vertex = function (x, y, z, color, part) {
    positions.push(x, y, z);
    colors.push(color[0], color[1], color[2]);
    parts.push(part[0], part[1]);
    return positions.length / 3 - 1;
  };
  // A ring of 6 corners at height y (x radius rx toward the ice, z radius rz
  // sideways), centred at (cx, cz). Corner 0 points at the ice (+x).
  const ring = function (cx, cz, y, rx, rz, color, part) {
    const ids = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ids.push(vertex(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz, color, part));
    }
    return ids;
  };
  // Join two rings with the faces that look toward the ice and the sides
  // (faces 0-1, 1-2 on one side, 4-5, 5-0 on the other; the back is left out)
  const band = function (lower, upper) {
    for (const k of [5, 0, 1, 4]) {
      const k2 = (k + 1) % 6;
      index.push(lower[k], upper[k2], lower[k2], lower[k], upper[k], upper[k2]);
    }
  };
  const cap = function (top, tipY, cx, cz, color, part) {
    const tip = vertex(cx, tipY, cz, color, part);
    for (let k = 0; k < 6; k++) index.push(top[k], tip, top[(k + 1) % 6]);
  };
  // Body: hips -> chest -> shoulders, sloping in at the top
  const b0 = ring(0, 0, 0.42, 0.11, 0.16, SHIRT, [0, 0]);
  const b1 = ring(0, 0, 0.78, 0.125, 0.205, SHIRT, [0, 0]);
  const b2 = ring(0, 0, 0.9, 0.1, 0.15, SHIRT, [0, 0]);
  if (simple) {
    band(b0, b1);
    cap(b1, 0.93, 0, 0, SHIRT, [0, 0]);
  } else {
    band(b0, b1);
    band(b1, b2);
    cap(b2, 0.93, 0, 0, SHIRT, [0, 0]);
  }
  // Head: chin -> cheeks -> hairline (skin), then the hair (or cap) on top
  const h0 = ring(0.01, 0, 0.93, 0.065, 0.06, SKIN, [0, 0]);
  const h1 = ring(0.015, 0, 1.03, 0.092, 0.085, SKIN, [0, 0]);
  const h2 = ring(0.01, 0, 1.12, 0.088, 0.083, SKIN, [0, 0]);
  const h2hair = ring(0.005, 0, 1.12, 0.09, 0.085, HAIR, [0, 0]);
  if (simple) {
    band(h0, h1);
    const h1hair = ring(0.012, 0, 1.03, 0.094, 0.087, HAIR, [0, 0]);
    cap(h1hair, 1.19, -0.01, 0, HAIR, [0, 0]);
  } else {
    band(h0, h1);
    band(h1, h2);
    cap(h2hair, 1.2, -0.01, 0, HAIR, [0, 0]);
  }
  // Arms: from the shoulder down to the hand resting near the lap
  for (const side of [-1, 1]) {
    const z = side * 0.2;
    const top = [vertex(0.04, 0.88, z - side * 0.04, SHIRT, [side, 0]), vertex(0.04, 0.88, z + side * 0.05, SHIRT, [side, 0]), vertex(-0.05, 0.88, z + side * 0.02, SHIRT, [side, 0])];
    const elbow = [vertex(0.07, 0.62, z - side * 0.035, SHIRT, [side, 0]), vertex(0.07, 0.62, z + side * 0.045, SHIRT, [side, 0]), vertex(-0.02, 0.62, z + side * 0.02, SHIRT, [side, 0])];
    const wrist = [vertex(0.11, 0.53, z - side * 0.03, SKIN, [side, 0]), vertex(0.11, 0.53, z + side * 0.04, SKIN, [side, 0]), vertex(0.03, 0.53, z + side * 0.015, SKIN, [side, 0])];
    const elbowSkin = [vertex(0.07, 0.6, z - side * 0.035, SKIN, [side, 0]), vertex(0.07, 0.6, z + side * 0.045, SKIN, [side, 0]), vertex(-0.02, 0.6, z + side * 0.02, SKIN, [side, 0])];
    const tri = function (lo, hi) {
      // front face (0-1) and outer face (1-2)
      for (const k of [0, 1]) {
        const a = lo[k];
        const b = lo[k + 1];
        const c = hi[k + 1];
        const d = hi[k];
        if (side > 0) index.push(a, c, b, a, d, c);
        else index.push(a, b, c, a, c, d);
      }
    };
    if (simple) {
      tri(wrist, top);
    } else {
      tri(elbow, top);
      tri(wrist, elbowSkin);
    }
  }
  // Lap: the thighs, sticking out toward the ice (top and front)
  const l = [vertex(0.0, 0.5, -0.16, PANTS, [0, 1]), vertex(0.0, 0.5, 0.16, PANTS, [0, 1]), vertex(0.4, 0.48, 0.15, PANTS, [0, 1]), vertex(0.4, 0.48, -0.15, PANTS, [0, 1]),
    vertex(0.42, 0.36, 0.15, PANTS, [0, 1]), vertex(0.42, 0.36, -0.15, PANTS, [0, 1])];
  index.push(l[0], l[1], l[2], l[0], l[2], l[3], l[3], l[2], l[4], l[3], l[4], l[5]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 2));
  geo.setIndex(index);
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
        'attribute vec2 aPart;      // x: arm (-1 left, +1 right), y: lap',
        'attribute vec3 aSkin;      // skin colour',
        'attribute vec4 aCrowd;     // x: own timing, y: own speed, z: 1 = home fan, w: how keen (0..1)',
        'attribute vec4 aLook;      // x: 1 = cap, y: 1 = lower bowl, z: always standing, w: own random',
        'uniform float uTime;',
        'uniform float uHomeHype;',
        'uniform float uAwayHype;',
        'uniform float uMoves;',
        'float crowdHash(float n) { return fract(sin(n) * 43758.5453); }',
      ].join('\n'))
      .replace('#include <beginnormal_vertex>', [
        '#include <beginnormal_vertex>',
        '  // --- how this person moves right now ---',
        '  float hype = mix(uAwayHype, uHomeHype, aCrowd.z);',
        '  float keen = aCrowd.w;',
        '  float low = aLook.y;',
        '  float t = uTime;',
        '  float standUp = smoothstep(0.3, 0.7, hype * (0.55 + 0.6 * keen));',
        '  // lower-bowl fans half-stand when something is happening; a few are always up',
        '  standUp = max(standUp, low * smoothstep(0.18, 0.45, hype) * 0.5 * step(0.4, keen));',
        '  standUp = max(standUp, aLook.z);',
        '  standUp *= uMoves;',
        '  float armsUp = standUp * step(0.35, keen) * smoothstep(0.6, 0.85, hype);',
        '  // waving: in each 4-second window some lower-bowl fans wave one arm',
        '  float window = floor(t * 0.25 + aLook.w * 7.0);',
        '  float waving = low * step(1.0 - ' + CROWD3D.WAVERS.toFixed(2) + ', crowdHash(window * 1.7 + aLook.w * 91.0)) * uMoves;',
        '  // how far each arm is raised (0 = down, 1 = straight up), and a wave back and forth',
        '  float raiseR = max(armsUp, waving * (0.78 + 0.12 * sin(t * 9.0 + aCrowd.x * 4.0)));',
        '  float raiseL = armsUp;',
        '  float raise = aPart.x > 0.5 ? raiseR : (aPart.x < -0.5 ? raiseL : 0.0);',
        '  float armAngle = -aPart.x * raise * 2.75;   // turn the arm up around the shoulder (sideways)',
        '  float ca = cos(armAngle);',
        '  float sa = sin(armAngle);',
        '  objectNormal.yz = vec2(objectNormal.y * ca - objectNormal.z * sa, objectNormal.y * sa + objectNormal.z * ca);',
      ].join('\n'))
      .replace('#include <color_vertex>', [
        '  // shirt, skin, hair (or a cap in the shirt colour) and trousers colours',
        '  vec3 hair = mix(vec3(0.035, 0.028, 0.022), vec3(0.3, 0.2, 0.11), fract(aCrowd.w * 7.3));',
        '  hair = mix(hair, instanceColor * 0.8, aLook.x);',
        '  float rest = clamp(1.0 - color.r - color.g - color.b, 0.0, 1.0);',
        '  vColor = instanceColor * color.r + aSkin * color.g + hair * color.b + vec3(0.06, 0.07, 0.09) * rest;',
        '  // the stands are lit less than the ice, darker higher up (arena.js: standsLight)',
        '  float seatHeight = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;',
        '  // soft shading on each person: darker low down, lighter shoulders and head',
        '  vColor *= 0.65 + 0.45 * clamp((position.y - 0.38) / 0.8, 0.0, 1.0);',
        '  vColor *= mix(' + ARENA3D.STANDS_LIGHT_LOW.toFixed(3) + ', ' + ARENA3D.STANDS_LIGHT_HIGH.toFixed(3) + ', clamp(seatHeight / ' + ARENA3D.STANDS_LIGHT_TOP.toFixed(1) + ', 0.0, 1.0));',
      ].join('\n'))
      .replace('#include <begin_vertex>', [
        '  vec3 transformed = vec3(position);',
        '  float bob = (sin(t * aCrowd.y + aCrowd.x) * 0.5 + 0.5) * 0.03 * uMoves;',
        '  float jump = max(0.0, sin(t * 8.0 + aCrowd.x * 3.0)) * 0.2 * armsUp;',
        '  // arms: turn around the shoulder joint',
        '  if (abs(aPart.x) > 0.5) {',
        '    vec2 shoulder = vec2(0.88, aPart.x * 0.2);',
        '    vec2 p = transformed.yz - shoulder;',
        '    transformed.yz = shoulder + vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);',
        '  }',
        '  // standing: everything but the lap goes up',
        '  transformed.y += (1.0 - aPart.y) * standUp * 0.4 + bob + jump;',
      ].join('\n'));
  };
  material.customProgramCacheKey = function () { return 'crowd2'; };
  return material;
}

// Find every seat with a person in it, sorted into sectors
function placePeople(density) {
  const rand = seededRandom(1234);
  const sectors = [];
  for (let s = 0; s < CROWD3D.SECTORS; s++) sectors.push([]);
  const home = [COLORS.teal, COLORS.teal, COLORS.teal, COLORS.teal, COLORS.tealDark, '#0b0f10', '#0b0f10', '#ffffff', COLORS.orange,
    '#3c4a50', '#5a6b73', '#1d3c44', '#8a9aa0', '#2b2f33'];
  const rival = game.teams[1] ? [game.teams[1].primary, game.teams[1].primary, game.teams[1].secondary, '#3c4a50'] : ['#888888'];
  const skins = ['#f1c9a5', '#e0ac85', '#c68863', '#a26a48', '#7a4e33', '#5b3a26', '#ffdcc2', '#d39b74'];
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
        let x = a.x + (b.x - a.x) * t;
        let y = a.y + (b.y - a.y) * t;
        along = d / total;
        if (isAisle(x, y)) continue;
        // the first two steps behind the benches and penalty boxes are the
        // bench seats (benches.js): nobody from the crowd sits there
        if (bowl === 0 && i < 2 && (benchAt(x, Math.sign(y) * (RINK.width / 2), -1) || benchAt(x, Math.sign(y) * (RINK.width / 2), 1))) continue;
        // Empty seats come in little clusters (not evenly spread), so it looks real
        const gap = Math.sin(d * 0.37 + i * 2.1 + bowl * 5) * Math.sin(d * 0.11 - i * 0.7) * 0.08;
        if (rand() > density + gap) continue;
        const n = outlineNormal({ x: x, y: y });
        // Not everyone sits exactly in the middle of the seat
        const slide = (rand() - 0.5) * 0.1;
        const back = (rand() - 0.5) * 0.1;
        x += -n.y * slide + n.x * back;
        y += n.x * slide + n.y * back;
        const fan = along > awayStart && along < awayStart + CROWD3D.AWAY_FANS ? 0 : 1;
        const shirt = fan ? home[Math.floor(rand() * home.length)] : rival[Math.floor(rand() * rival.length)];
        const angle = Math.atan2(n.y, n.x) + (rand() - 0.5) * 0.45;   // some look a little left or right
        // the lower bowl and the upper bowl have their own sectors, so the
        // far upper bowl can use the simpler person shape (crowdDetail)
        const slices = bowl === 0 ? CROWD3D.LOWER_SECTORS : CROWD3D.SECTORS - CROWD3D.LOWER_SECTORS;
        const turn = (Math.atan2(n.y, n.x) + Math.PI) / (Math.PI * 2);
        const sector = (bowl === 0 ? 0 : CROWD3D.LOWER_SECTORS) + Math.floor(turn * slices) % slices;
        const kid = rand() < CROWD3D.KIDS;
        const lower = h < CROWD3D.LOWER_BOWL_TOP ? 1 : 0;
        sectors[sector].push({
          x: x, y: y, h: h, facing: angle + Math.PI,   // face the ice
          shirt: shirt, skin: skins[Math.floor(rand() * skins.length)],
          crowd: [rand() * 6.28, 1.2 + rand() * 1.6, fan, rand()],
          look: [rand() < CROWD3D.CAPS ? 1 : 0, lower, lower && rand() < CROWD3D.STANDERS ? 1 : 0, rand()],
          size: kid ? 0.74 + rand() * 0.08 : 0.92 + rand() * 0.16,
          width: 0.86 + rand() * 0.34,   // slim to broad
        });
      }
    }
  }
  return sectors;
}

function clearCrowd() {
  for (const m of crowd3d.meshes) {
    NHL.r3d.scene.remove(m);
    m.geometry.dispose();
    m.dispose();
  }
  crowd3d.meshes = [];
}

function buildCrowdMeshes() {
  clearCrowd();
  const level = gfx();
  if (!crowd3d.material) crowd3d.material = makeCrowdMaterial();
  const detail = level.crowdDetail || 0;
  const rounder = makePersonGeometry(false);
  const simpler = makePersonGeometry(true);
  const sectors = placePeople(level.crowd);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  sectors.forEach(function (people, s) {
    if (!people.length) return;
    // Each sector gets its own copy of the shape (with its own per-person numbers).
    // The rounder shape for the lower bowl (detail 1) or everyone (detail 2).
    const lowerBowl = s < CROWD3D.LOWER_SECTORS;
    const geo = (detail === 2 || (detail === 1 && lowerBowl) ? rounder : simpler).clone();
    const skin = new Float32Array(people.length * 3);
    const crowd = new Float32Array(people.length * 4);
    const look = new Float32Array(people.length * 4);
    const mesh = new THREE.InstancedMesh(geo, crowd3d.material, people.length);
    people.forEach(function (p, i) {
      // Model faces +x; turn it to face the ice (game y is 3D z: angle sign flips)
      q.setFromAxisAngle(up, -p.facing);
      pos.set(p.x, p.h, p.y);
      scale.set(p.size, p.size, p.size * p.width);
      m.compose(pos, q, scale);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.set(p.shirt));
      color.set(p.skin);
      skin[i * 3] = color.r;
      skin[i * 3 + 1] = color.g;
      skin[i * 3 + 2] = color.b;
      for (let k = 0; k < 4; k++) {
        crowd[i * 4 + k] = p.crowd[k];
        look[i * 4 + k] = p.look[k];
      }
    });
    geo.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skin, 3));
    geo.setAttribute('aCrowd', new THREE.InstancedBufferAttribute(crowd, 4));
    geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4));
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 1;   // room for standing and jumping
    mesh.layers.set(1);                // the ice reflection skips the crowd
    mesh.matrixAutoUpdate = false;
    NHL.r3d.scene.add(mesh);
    crowd3d.meshes.push(mesh);
  });
  rounder.dispose();
  simpler.dispose();
  crowd3d.builtDensity = level.crowd;
  crowd3d.builtMoves = level.crowdMoves;
  crowd3d.builtDetail = detail;
  crowd3d.material.userData.uniforms.uMoves.value = level.crowdMoves ? 1 : 0;
}

function buildCrowd3d() {
  buildCrowdMeshes();
  onGraphicsChange(function (level) {
    if (level.crowd !== crowd3d.builtDensity || level.crowdMoves !== crowd3d.builtMoves || (level.crowdDetail || 0) !== crowd3d.builtDetail) buildCrowdMeshes();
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
