// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/jumbotron.js
// =====================================================================
//  What this file does:
//    The JUMBOTRON: the big four-sided video screen that hangs above
//    centre ice. It shows:
//      - normally: both teams, the score, the period and the clock;
//      - at a faceoff: "FACEOFF";
//      - after a Sharks goal: a flashing "GOAL!" and
//        "FIRAS WOULD BE PROUD!";
//      - after a rival goal: the rival's goal, smaller and calmer;
//      - between periods: "END OF PERIOD".
//
//    The screen picture is drawn on a normal 2D canvas a few times per
//    second (not every frame: that would be wasted work), then shown on
//    all four screens. The screens glow a little (they are brighter
//    than white, so HIGH graphics adds a soft glow).
//
//  Provides: JUMBO3D, jumbo3d, buildJumbotron3d, updateJumbotron3d
//  Needs:    THREE, NHL.r3d, game, clockText / periodLabel (hud.js),
//            gfx (quality.js), COLORS, NHL.events
// =====================================================================

'use strict';

const JUMBO3D = {
  HEIGHT: 18.5,          // middle of the screens, metres above the ice
  WIDTH: 7.6,            // the long screens (facing the sides of the rink)
  END_WIDTH: 5.4,        // the short screens (facing the ends)
  SCREEN_H: 4.2,
  GLOW: 1.7,             // brightness (above 1 = glows on HIGH)
  REDRAW: 0.25,          // seconds between redraws (LOW: twice as long)
  GOAL_SHOW: 6,          // seconds the GOAL screen stays up
};

const jumbo3d = {
  group: null,
  canvas: null,
  texture: null,
  timer: 0,
  goalTimer: 0,          // > 0 while showing a goal
  goalTeam: 0,
  flash: 0,              // counts up for the flashing GOAL!
};

function buildJumbotron3d() {
  const J = JUMBO3D;
  const group = new THREE.Group();
  group.name = 'jumbotron';
  group.position.y = J.HEIGHT;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 560;
  jumbo3d.canvas = canvas;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  jumbo3d.texture = texture;

  // The dark box around the screens, with thin teal LED rings top and bottom
  const halfW = J.WIDTH / 2 + 0.15;
  const halfD = J.END_WIDTH / 2 + 0.15;
  const body = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 - 0.1, J.SCREEN_H + 1.0, halfD * 2 - 0.1),
    new THREE.MeshStandardMaterial({ color: 0x14191c, roughness: 0.6, metalness: 0.4 }));
  group.add(body);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS.teal).multiplyScalar(2) });
  for (const y of [J.SCREEN_H / 2 + 0.3, -J.SCREEN_H / 2 - 0.3]) {
    const ring = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.1, 0.25, halfD * 2 + 0.1), ringMat);
    ring.position.y = y;
    group.add(ring);
  }
  // A cable up to the roof
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7, 6), new THREE.MeshBasicMaterial({ color: 0x0a0d0f }));
  cable.position.y = J.SCREEN_H / 2 + 3.5;
  group.add(cable);

  // The four screens: one shape with the same picture on each side
  const positions = [];
  const uvs = [];
  const sides = [
    { n: [0, 0, 1], w: J.WIDTH, d: halfD, u: [0, 1] },
    { n: [0, 0, -1], w: J.WIDTH, d: halfD, u: [0, 1] },
    { n: [1, 0, 0], w: J.END_WIDTH, d: halfW, u: [0.12, 0.88] },
    { n: [-1, 0, 0], w: J.END_WIDTH, d: halfW, u: [0.12, 0.88] },
  ];
  const h = J.SCREEN_H / 2;
  for (const s of sides) {
    // right = the screen's right as seen by someone standing in front of it
    const right = [s.n[2], 0, -s.n[0]];
    const c = [s.n[0] * (s.d + 0.01), 0, s.n[2] * (s.d + 0.01)];
    const corner = function (a, b) {
      return [c[0] + right[0] * a * s.w / 2, b * h, c[2] + right[2] * a * s.w / 2];
    };
    const quad = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    const quv = [[s.u[0], 0], [s.u[1], 0], [s.u[1], 1], [s.u[0], 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      positions.push(quad[k][0], quad[k][1], quad[k][2]);
      uvs.push(quv[k][0], quv[k][1]);
    }
  }
  const screenGeo = new THREE.BufferGeometry();
  screenGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  screenGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const screens = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({
    map: texture, color: new THREE.Color(1, 1, 1).multiplyScalar(J.GLOW),
  }));
  group.add(screens);

  NHL.r3d.scene.add(group);
  jumbo3d.group = group;
  paintJumbotron();
}

// Draw the screen picture
function paintJumbotron() {
  const c = jumbo3d.canvas;
  const p = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const big = '"Arial Black", "Arial Bold", Impact, sans-serif';
  const home = game.teams[0];
  const away = game.teams[1];
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.fillStyle = '#05090b';
  p.fillRect(0, 0, W, H);

  if (jumbo3d.goalTimer > 0 && home && away) {
    const sharks = jumbo3d.goalTeam === 0;
    const flashOn = Math.floor(jumbo3d.flash * 4) % 2 === 0;
    const bg = sharks ? (flashOn ? COLORS.teal : '#0b0f10') : away.primary;
    p.fillStyle = bg;
    p.fillRect(0, 0, W, H);
    // diagonal stripes
    p.fillStyle = 'rgba(255, 255, 255, 0.06)';
    for (let x = -H; x < W; x += 60) {
      p.beginPath();
      p.moveTo(x, H);
      p.lineTo(x + 30, H);
      p.lineTo(x + 30 + H, 0);
      p.lineTo(x + H, 0);
      p.fill();
    }
    p.font = '200px ' + big;
    p.lineWidth = 14;
    p.strokeStyle = '#0b0f10';
    p.strokeText('GOAL!', W / 2, H * 0.36);
    p.fillStyle = sharks ? (flashOn ? COLORS.orange : '#ffffff') : '#ffffff';
    p.fillText('GOAL!', W / 2, H * 0.36);
    p.font = (sharks ? 62 : 48) + 'px ' + big;
    p.fillStyle = '#ffffff';
    const line = sharks ? 'FIRAS WOULD BE PROUD!' : away.name.toUpperCase();
    p.fillText(line, W / 2, H * 0.72, W - 60);
    p.font = '40px ' + big;
    p.fillStyle = sharks ? '#0b0f10' : '#ffffff';
    p.fillText(home.code + '  ' + game.score[0] + ' - ' + game.score[1] + '  ' + away.code, W / 2, H * 0.89);
  } else if (home && away) {
    // The score screen
    const g = p.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0d1f24');
    g.addColorStop(1, '#05090b');
    p.fillStyle = g;
    p.fillRect(0, 0, W, H);
    // Team panels
    const panel = function (team, x, score) {
      p.fillStyle = team.primary;
      p.fillRect(x, 60, 400, 290);
      p.fillStyle = team.secondary;
      p.fillRect(x, 330, 400, 20);
      p.fillStyle = '#ffffff';
      p.font = '96px ' + big;
      p.lineWidth = 8;
      p.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      p.strokeText(team.code, x + 200, 135);
      p.fillText(team.code, x + 200, 135);
      p.font = '140px ' + big;
      p.strokeText(String(score), x + 200, 260);
      p.fillText(String(score), x + 200, 260);
    };
    panel(home, 60, game.score[0]);
    panel(away, W - 460, game.score[1]);
    p.fillStyle = COLORS.orange;
    p.font = '44px ' + big;
    p.fillText(game.overtime ? 'OT' : periodLabel(), W / 2, 130);
    p.fillStyle = '#ffffff';
    p.font = '64px ' + big;
    p.fillText(clockText(), W / 2, 220);
    // Bottom line: what's happening
    let msg = 'GO SHARKS GO!';
    if (game.phase === 'faceoff') msg = 'FACEOFF';
    else if (game.phase === 'whistle') msg = 'WHISTLE';
    else if (game.phase === 'break') msg = 'END OF PERIOD ' + game.period;
    else if (game.phase === 'over') msg = game.winner === 0 ? 'SHARKS WIN!  GG FIRAS' : 'FINAL';
    p.fillStyle = COLORS.teal;
    p.fillRect(0, 400, W, H - 400);
    p.fillStyle = COLORS.orange;
    p.fillRect(0, 400, W, 8);
    p.fillStyle = '#0b0f10';
    p.font = '72px ' + big;
    p.fillText(msg, W / 2, 484, W - 60);
  }
  // A thin bright frame
  p.strokeStyle = COLORS.teal;
  p.lineWidth = 10;
  p.strokeRect(5, 5, W - 10, H - 10);
  if (jumbo3d.texture) jumbo3d.texture.needsUpdate = true;
}

// Every frame: count down, redraw a few times per second
function updateJumbotron3d(dt) {
  if (!jumbo3d.group) return;
  jumbo3d.flash += dt;
  if (jumbo3d.goalTimer > 0) jumbo3d.goalTimer -= dt;
  jumbo3d.timer -= dt;
  if (jumbo3d.timer > 0) return;
  jumbo3d.timer = JUMBO3D.REDRAW * (gfx().crowdMoves ? 1 : 2);
  paintJumbotron();
}

NHL.events.on('goal', function (e) {
  jumbo3d.goalTimer = JUMBO3D.GOAL_SHOW;
  jumbo3d.goalTeam = e.team;
  jumbo3d.flash = 0;
  jumbo3d.timer = 0;
});
NHL.events.on('gameStart', function () {
  jumbo3d.goalTimer = 0;
  jumbo3d.timer = 0;
});
