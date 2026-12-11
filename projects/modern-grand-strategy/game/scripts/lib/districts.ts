// Rework item 4c: natural cut lines for split provinces.
//
// A split part is no longer a rectangle. Instead, the unit is cut along "districts":
//  - real admin-2 borders from geoBoundaries (gbOpen, simplified) for countries whose licence lets
//    us reuse the shapes with attribution (public domain, CC BY 3.0/4.0, CC BY IGO, OGL Canada,
//    DL-DE-BY); see ADM2_LICENCE_OK.
//  - otherwise (ODbL / share-alike licences, or no admin-2 data): a fine Voronoi mosaic of the
//    unit (about 300 cells, seeded deterministically), grouped with a smooth wobble so the cut
//    lines meander like real borders. These are not real borders; data-notes §10 says so.
// Each district goes to the k-d rectangle (from build-fair-split.ts) that holds its centre, so the
// parts stay close to the old ones (same names, ids, roughly the same people and GDP).

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Polygon, Ring } from './geo';

/** Licences (as written by the geoBoundaries API) that allow reuse with attribution, no share-alike. */
export function adm2LicenceOk(licence: string): boolean {
  const l = licence.toLowerCase();
  if (l.includes('share') || l.includes('odbl') || l.includes('open database license')) return false;
  return (
    l.includes('public domain') ||
    l.includes('creative commons attribution 4.0') ||
    l.includes('creative commons attribution 3.0') ||
    l.includes('open government') ||
    l.includes('data license germany')
  );
}

export interface Adm2Source {
  iso: string;
  ok: boolean;
  licence: string;
  source: string;
  year: string;
  features: any[];
}

/** geoBoundaries gbOpen ADM2 (simplified) for one country, cached in `cacheDir/gb/`. */
export async function loadAdm2(iso: string, cacheDir: string, log: (s: string) => void = () => {}): Promise<Adm2Source> {
  const dir = path.join(cacheDir, 'gb');
  await mkdir(dir, { recursive: true });
  const metaFile = path.join(dir, `${iso}_ADM2_meta.json`);
  let meta: any = null;
  if (existsSync(metaFile)) meta = JSON.parse(await readFile(metaFile, 'utf8'));
  else {
    try {
      const res = await fetch(`https://www.geoboundaries.org/api/current/gbOpen/${iso}/ADM2/`);
      meta = res.ok ? await res.json() : { none: true };
    } catch {
      meta = null; // network trouble: do not cache, fall back this run
    }
    if (meta) await writeFile(metaFile, JSON.stringify(meta));
  }
  if (!meta || meta.none || !meta.simplifiedGeometryGeoJSON) return { iso, ok: false, licence: 'none', source: '', year: '', features: [] };
  const licence = String(meta.boundaryLicense ?? '');
  const base = { iso, licence, source: String(meta.boundarySource ?? ''), year: String(meta.boundaryYearRepresented ?? '') };
  if (!adm2LicenceOk(licence)) return { ...base, ok: false, features: [] };
  const geoFile = path.join(dir, `${iso}_ADM2_simplified.geojson`);
  if (!existsSync(geoFile)) {
    log(`  downloading geoBoundaries ADM2 ${iso}`);
    const res = await fetch(meta.simplifiedGeometryGeoJSON);
    if (!res.ok) return { ...base, ok: false, features: [] };
    await writeFile(geoFile, Buffer.from(await res.arrayBuffer()));
  }
  const fc = JSON.parse(await readFile(geoFile, 'utf8'));
  return { ...base, ok: true, features: fc.features.filter((f: any) => f.geometry) };
}

export function polysOf(geom: any): Polygon[] {
  if (!geom) return [];
  return geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
}

export function bboxOf(polys: Polygon[]): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity; // prettier-ignore
  for (const p of polys)
    for (const [x, y] of p[0]) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  return [minX, minY, maxX, maxY];
}

/** Area-weighted centre of the biggest outer ring (planar, good enough to pick a group). */
export function centreOf(polys: Polygon[]): [number, number] {
  let best: Ring | null = null;
  let bestA = -1;
  for (const p of polys) {
    const r = p[0];
    let a = 0;
    for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
    if (Math.abs(a) > bestA) {
      bestA = Math.abs(a);
      best = r;
    }
  }
  if (!best) return [0, 0];
  let a = 0, cx = 0, cy = 0; // prettier-ignore
  for (let i = 0; i < best.length - 1; i++) {
    const [x1, y1] = best[i];
    const [x2, y2] = best[i + 1];
    const f = x1 * y2 - x2 * y1;
    a += f;
    cx += (x1 + x2) * f;
    cy += (y1 + y2) * f;
  }
  if (Math.abs(a) < 1e-12) return [best[0][0], best[0][1]];
  return [cx / (3 * a), cy / (3 * a)];
}

function bboxesOverlap(a: number[], b: number[]): boolean {
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

/** ADM2 features that touch a bounding box. */
export function adm2In(src: Adm2Source, box: number[]): Polygon[][] {
  const out: Polygon[][] = [];
  for (const f of src.features) {
    const polys = polysOf(f.geometry);
    if (polys.length && bboxesOverlap(bboxOf(polys), box)) out.push(polys);
  }
  return out;
}

/** Small seeded random generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Clip a convex polygon (open ring) by the half-plane a·x + b·y <= c. */
function clipHalf(poly: number[][], a: number, b: number, c: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i];
    const Q = poly[(i + 1) % poly.length];
    const fp = a * P[0] + b * P[1] - c;
    const fq = a * Q[0] + b * Q[1] - c;
    if (fp <= 0) out.push(P);
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) {
      const t = fp / (fp - fq);
      out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
    }
  }
  return out;
}

/**
 * A Voronoi mosaic of a box: about `cells` cells from a jittered grid (seeded by `seed`), computed
 * in a local metric (x scaled by cos(latitude)). Returns one polygon per cell (lon/lat).
 */
export function voronoiMosaic(box: number[], cells: number, seed: number): Polygon[][] {
  const [minX, minY, maxX, maxY] = box;
  const k = Math.cos((((minY + maxY) / 2) * Math.PI) / 180) || 1;
  const W = (maxX - minX) * k;
  const H = maxY - minY;
  const s = Math.sqrt((W * H) / cells);
  const nx = Math.max(2, Math.round(W / s));
  const ny = Math.max(2, Math.round(H / s));
  const sx = W / nx;
  const sy = H / ny;
  const r = rng(seed);
  const pts: number[][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) pts.push([(i + 0.15 + 0.7 * r()) * sx, (j + 0.15 + 0.7 * r()) * sy]);
  const out: Polygon[][] = [];
  const seeds: number[][] = [];
  for (let n = 0; n < pts.length; n++) {
    const p = pts[n];
    let cell: number[][] = [
      [0, 0],
      [W, 0],
      [W, H],
      [0, H],
    ];
    const ci = n % nx;
    const cj = Math.floor(n / nx);
    for (let dj = -3; dj <= 3; dj++)
      for (let di = -3; di <= 3; di++) {
        const i = ci + di;
        const j = cj + dj;
        if ((di === 0 && dj === 0) || i < 0 || j < 0 || i >= nx || j >= ny) continue;
        const q = pts[j * nx + i];
        // points closer to p than to q: 2(q-p)·x <= |q|² - |p|²
        cell = clipHalf(cell, 2 * (q[0] - p[0]), 2 * (q[1] - p[1]), q[0] ** 2 + q[1] ** 2 - p[0] ** 2 - p[1] ** 2);
        if (cell.length < 3) break;
      }
    if (cell.length < 3) continue;
    const ring = cell.map(([x, y]) => [minX + x / k, minY + y]);
    // GeoJSON outer rings run counter-clockwise; ours do (y up), close the ring.
    ring.push(ring[0]);
    out.push([[ring]]);
    seeds.push([minX + p[0] / k, minY + p[1]]);
  }
  mosaicSeeds.set(out, seeds);
  return out;
}

/** Seed (lon/lat) of every cell of a mosaic made by voronoiMosaic. */
export const mosaicSeeds = new WeakMap<Polygon[][], number[][]>();

/** Smooth wobble (sum of a few seeded waves), used to bend the group lines of the Voronoi mosaic. */
export function wobble(seed: number, scale: number): (x: number, y: number) => [number, number] {
  const r = rng(seed ^ 0x9e3779b9);
  const waves = Array.from({ length: 6 }, (_, i) => {
    const ang = r() * Math.PI * 2;
    const len = scale * (0.35 + 0.65 * r()) * (i < 3 ? 1 : 0.5);
    return { kx: Math.cos(ang) / len, ky: Math.sin(ang) / len, ph: r() * Math.PI * 2, ax: r() - 0.5, ay: r() - 0.5, amp: i < 3 ? 1 : 0.45 };
  });
  return (x, y) => {
    let dx = 0;
    let dy = 0;
    for (const w of waves) {
      const v = Math.sin(2 * Math.PI * (w.kx * x + w.ky * y) + w.ph) * w.amp;
      dx += v * w.ax;
      dy += v * w.ay;
    }
    return [dx * scale * 0.35, dy * scale * 0.35];
  };
}
