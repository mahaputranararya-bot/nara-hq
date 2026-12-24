// =====================================================================
//  NHL 27 — FIRAS EDITION  ·  src/render3d/clay.js
// =====================================================================
//  What this file does:
//    A small box of tools to model soft things in code, like with CLAY.
//    skaterbody.js uses it for the new hockey player.
//
//    HOW IT WORKS
//      A lump of clay is a formula: clay(x, y, z) = how far this spot is
//      from the surface (below 0 = inside). Two lumps can be pressed
//      together with a soft seam (softJoin), and a lump can be cut
//      (softCut). That is why a sleeve can grow out of a shoulder without
//      a gap or a ball. sculpt() then covers the clay with a net of
//      little triangles; a smaller "cell" = a finer net.
//
//  Provides: softJoin, softCut, clayBall, clayLimb, clayNoise, clayFolds,
//            sculpt, sculptSteps, runSteps, claySlope
//  Needs:    nothing
// =====================================================================

'use strict';

// Press two lumps together. k = how wide the soft seam is (metres)
function softJoin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
// Keep only what is inside both (to cut something off: softCut(lump, -knife, k))
function softCut(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

// An egg: centre c, half sizes r (close enough to the real distance)
function clayBall(x, y, z, cx, cy, cz, rx, ry, rz) {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  const dz = (z - cz) / rz;
  const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const k1 = Math.sqrt(dx * dx / (rx * rx) + dy * dy / (ry * ry) + dz * dz / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}

// A round limb from a to b (points [x, y, z]) that gets thicker or thinner: ra -> rb
function clayLimb(x, y, z, a, b, ra, rb) {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - bx * t;
  const dy = py - by * t;
  const dz = pz - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
}

// ---------------------------------------------------------------------
//  Cloth folds: smooth noise (always the same, no dice)
// ---------------------------------------------------------------------
function clayHash(i, j, k) {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
// Soft random hills, 0..1
function clayNoise(x, y, z) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  let u = x - i;
  let v = y - j;
  let w = z - k;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const a = clayHash(i, j, k) * (1 - u) + clayHash(i + 1, j, k) * u;
  const b = clayHash(i, j + 1, k) * (1 - u) + clayHash(i + 1, j + 1, k) * u;
  const c = clayHash(i, j, k + 1) * (1 - u) + clayHash(i + 1, j, k + 1) * u;
  const d = clayHash(i, j + 1, k + 1) * (1 - u) + clayHash(i + 1, j + 1, k + 1) * u;
  return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w;
}
// Cloth: round hills with narrower valleys between them, -1..1 (about 0 on average).
// round: true = softer valleys, for the real shape (a net can't show a sharp one)
function clayFolds(x, y, z, round) {
  const n = clayNoise(x, y, z) * 2 - 1;
  if (round) return Math.sqrt(n * n + 0.09) * 2.6 - 1.35;
  const hills = Math.sqrt(n * n + 0.012) * 2.1;
  return 1 - 2 * Math.exp(-hills * 1.35) - 0.12;
}

// ---------------------------------------------------------------------
//  From clay to triangles ("surface nets")
// ---------------------------------------------------------------------
// The direction straight out of the surface at (x, y, z), written into out[at..]
function claySlope(clay, x, y, z, h, out, at) {
  const dx = clay(x + h, y, z) - clay(x - h, y, z);
  const dy = clay(x, y + h, z) - clay(x, y - h, z);
  const dz = clay(x, y, z + h) - clay(x, y, z - h);
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  out[at] = dx / len;
  out[at + 1] = dy / len;
  out[at + 2] = dz / len;
}

// clay: the formula; from, to: the box it is in; cell: the size of the net
// Returns { points: [x, y, z, ...], normals: [...], triangles: [...] }
// sculptSteps does it in small pieces of work ("yield" = a good moment to stop
// and go on later); sculpt does it all at once.
function runSteps(steps) {
  let one = steps.next();
  while (!one.done) one = steps.next();
  return one.value;
}
function sculpt(clay, from, to, cell) { return runSteps(sculptSteps(clay, from, to, cell)); }
function* sculptSteps(clay, from, to, cell) {
  const lo = from.map(function (v) { return v - cell * 2; });   // (a little room around it)
  const hi = to.map(function (v) { return v + cell * 2; });
  // (the net sits in the middle of the box: left and right of a face or a helmet get the same net)
  for (let a = 0; a < 3; a++) lo[a] -= (Math.ceil((hi[a] - lo[a]) / cell) * cell - (hi[a] - lo[a])) / 2;
  const nx = Math.ceil((hi[0] - lo[0]) / cell - 1e-6) + 1;
  const ny = Math.ceil((hi[1] - lo[1]) / cell - 1e-6) + 1;
  const nz = Math.ceil((hi[2] - lo[2]) / cell - 1e-6) + 1;
  const sx = nx;
  const sy = nx * ny;
  const value = new Float32Array(nx * ny * nz);
  // 1. The formula at every knot of a 3D grid, but only near the surface:
  //    blocks of 4 x 4 x 4 knots that are far away are skipped
  const B = 4;
  const far = cell * B * 1.25 + 0.03;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    if (i === 0 && j % (B * 3) === 0) yield;
    const mid = (B - 1) / 2;
    const d = clay(lo[0] + (i + mid) * cell, lo[1] + (j + mid) * cell, lo[2] + (k + mid) * cell);
    const skip = Math.abs(d) > far;
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) {
      value[a + b * sx + c * sy] = skip ? d : clay(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
    }
  }
  // 2. One point in every little cube that the surface passes through
  const pointAt = new Int32Array(nx * ny * nz).fill(-1);
  const points = [];
  const corner = [0, 1, sx, sx + 1, sy, sy + 1, sy + sx, sy + sx + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (i === 0 && j === 0 && k % 4 === 0) yield;
    const at = i + j * sx + k * sy;
    let inside = 0;
    for (let c = 0; c < 8; c++) if (value[at + corner[c]] < 0) inside++;
    if (inside === 0 || inside === 8) continue;
    let x = 0;
    let y = 0;
    let z = 0;
    let n = 0;
    for (const e of edges) {
      const a = value[at + corner[e[0]]];
      const b = value[at + corner[e[1]]];
      if ((a < 0) === (b < 0)) continue;
      const t = a / (a - b);
      x += (e[0] & 1) + ((e[1] & 1) - (e[0] & 1)) * t;
      y += (e[0] >> 1 & 1) + ((e[1] >> 1 & 1) - (e[0] >> 1 & 1)) * t;
      z += (e[0] >> 2) + ((e[1] >> 2) - (e[0] >> 2)) * t;
      n++;
    }
    pointAt[at] = points.length / 3;
    points.push(lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (k + z / n) * cell);
  }
  // 3. Push every point exactly onto the surface, and find which way is
  //    out. On a sharp edge that would make a saw: those points stay put.
  const normals = new Array(points.length);
  const h = cell * 0.45;
  const n2 = [0, 0, 0];
  for (let p = 0; p < points.length; p += 3) {
    if (p % 450 === 0) yield;
    let x = points[p];
    let y = points[p + 1];
    let z = points[p + 2];
    claySlope(clay, x, y, z, h, normals, p);
    for (let again = 0; again < 2; again++) {
      const d = Math.max(-cell * 0.6, Math.min(cell * 0.6, clay(x, y, z))) * 0.9;
      const at = again ? n2 : normals;
      const i = again ? 0 : p;
      x -= at[i] * d;
      y -= at[i + 1] * d;
      z -= at[i + 2] * d;
      claySlope(clay, x, y, z, h, n2, 0);
    }
    if (n2[0] * normals[p] + n2[1] * normals[p + 1] + n2[2] * normals[p + 2] < 0.8) continue;
    points[p] = x;
    points[p + 1] = y;
    points[p + 2] = z;
    normals[p] = n2[0];
    normals[p + 1] = n2[1];
    normals[p + 2] = n2[2];
  }
  // 4. Two triangles for every grid line that goes through the surface
  const triangles = [];
  const quad = function (a, b, c, d, flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const far2 = function (p, q) {
      return Math.pow(points[p * 3] - points[q * 3], 2) + Math.pow(points[p * 3 + 1] - points[q * 3 + 1], 2) + Math.pow(points[p * 3 + 2] - points[q * 3 + 2], 2);
    };
    const list = far2(a, c) < far2(b, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
    if (flip) list.reverse();
    for (const v of list) triangles.push(v);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    if (i === 1 && j === 1 && k % 6 === 0) yield;
    const at = i + j * sx + k * sy;
    const v = value[at] < 0;
    if (v !== (value[at + 1] < 0)) quad(pointAt[at - sx - sy], pointAt[at - sy], pointAt[at], pointAt[at - sx], !v);
    if (v !== (value[at + sx] < 0)) quad(pointAt[at - 1 - sy], pointAt[at - 1], pointAt[at], pointAt[at - sy], !v);
    if (v !== (value[at + sy] < 0)) quad(pointAt[at - 1 - sx], pointAt[at - sx], pointAt[at], pointAt[at - 1], !v);
  }
  return { points: points, normals: normals, triangles: triangles };
}
