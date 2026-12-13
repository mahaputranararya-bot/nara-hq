// Turns province shapes into GPU-ready triangle buffers. No Pixi here, so it can be unit tested.

import earcut from 'earcut';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import { project, WORLD_BOUNDS } from './projection';
import type { ProvinceProps } from '../data/types';

/** One province polygon in projected map units: rings[0] is the outline, the rest are holes. */
export type ProjectedPolygon = Float32Array[];

export interface ProvinceShape {
  id: number;
  polygons: ProjectedPolygon[];
  bbox: [number, number, number, number];
}

export interface FillBuffers {
  positions: Float32Array; // x, y per vertex
  provinceIds: Float32Array; // province index per vertex
  indices: Uint32Array;
}

export interface LineBuffers {
  positions: Float32Array; // centre point (x, y), two vertices per input point
  normals: Float32Array; // offset direction * miter length, two vertices per input point
  indices: Uint32Array;
}

function projectRing(ring: number[][]): Float32Array {
  const out = new Float32Array(ring.length * 2);
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = project(ring[i][0], ring[i][1]);
    out[i * 2] = x;
    out[i * 2 + 1] = y;
  }
  return out;
}

/** Decodes the province TopoJSON into projected polygons (one entry per province, in id order). */
export function buildProvinceShapes(topology: Topology): ProvinceShape[] {
  const coll = topology.objects.provinces as GeometryCollection<ProvinceProps>;
  return coll.geometries.map((g, i) => {
    const f = feature(topology, g) as unknown as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity; // prettier-ignore
    const polygons = polys.map((poly) => {
      const rings = poly.map(projectRing);
      const outer = rings[0];
      for (let k = 0; k < outer.length; k += 2) {
        if (outer[k] < minX) minX = outer[k];
        if (outer[k] > maxX) maxX = outer[k];
        if (outer[k + 1] < minY) minY = outer[k + 1];
        if (outer[k + 1] > maxY) maxY = outer[k + 1];
      }
      return rings;
    });
    return { id: (g.properties as ProvinceProps | undefined)?.id ?? i, polygons, bbox: [minX, minY, maxX, maxY] };
  });
}

/** Triangulates every province (earcut) into one big buffer set. */
export function buildFillBuffers(shapes: ProvinceShape[]): FillBuffers {
  const pos: number[] = [];
  const ids: number[] = [];
  const idx: number[] = [];
  for (const s of shapes) {
    for (const rings of s.polygons) {
      const flat: number[] = [];
      const holes: number[] = [];
      rings.forEach((ring, r) => {
        if (r > 0) holes.push(flat.length / 2);
        // Skip the closing point (same as the first) that GeoJSON rings carry.
        const n = ring.length / 2 - 1;
        for (let k = 0; k < n; k++) flat.push(ring[k * 2], ring[k * 2 + 1]);
      });
      if (flat.length < 6) continue;
      const tris = earcut(flat, holes.length ? holes : undefined, 2);
      const base = pos.length / 2;
      for (let k = 0; k < flat.length; k += 2) {
        pos.push(flat[k], flat[k + 1]);
        ids.push(s.id);
      }
      for (const t of tris) idx.push(base + t);
    }
  }
  return { positions: new Float32Array(pos), provinceIds: new Float32Array(ids), indices: new Uint32Array(idx) };
}

/**
 * Builds a thick-line mesh from polylines. Each point becomes two vertices pushed apart along the
 * (mitered) normal; the vertex shader scales the push so lines keep the same width on screen at
 * every zoom level.
 */
export function buildLineBuffers(lines: number[][][], miterLimit = 2.5): LineBuffers {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (const raw of lines) {
    // Remove repeated points (zero-length segments break the normals).
    const pts: number[][] = [];
    for (const p of raw) {
      const last = pts[pts.length - 1];
      if (!last || Math.abs(last[0] - p[0]) > 1e-9 || Math.abs(last[1] - p[1]) > 1e-9) pts.push(p);
    }
    if (pts.length < 2) continue;
    const closed = pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
    const n = pts.length;
    const base = pos.length / 2;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      let prev = i > 0 ? pts[i - 1] : closed ? pts[n - 2] : null;
      let next = i < n - 1 ? pts[i + 1] : closed ? pts[1] : null;
      let nx: number;
      let ny: number;
      const segNormal = (a: number[], b: number[]): [number, number] => {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        return [-dy / len, dx / len];
      };
      if (prev && next) {
        const n1 = segNormal(prev, p);
        const n2 = segNormal(p, next);
        let mx = n1[0] + n2[0];
        let my = n1[1] + n2[1];
        const ml = Math.hypot(mx, my);
        if (ml < 1e-6) {
          // 180° turn: fall back to the first segment's normal.
          mx = n1[0];
          my = n1[1];
        } else {
          mx /= ml;
          my /= ml;
        }
        const dot = mx * n1[0] + my * n1[1];
        const scale = Math.min(miterLimit, 1 / Math.max(dot, 1e-3));
        nx = mx * scale;
        ny = my * scale;
      } else {
        const [a, b] = prev ? [prev, p] : [p, next!];
        [nx, ny] = segNormal(a, b);
      }
      pos.push(p[0], p[1], p[0], p[1]);
      nor.push(nx, ny, -nx, -ny);
      if (i > 0) {
        const a = base + (i - 1) * 2;
        const b = base + i * 2;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nor), indices: new Uint32Array(idx) };
}

function projectLines(multi: GeoJSON.MultiLineString): number[][][] {
  return multi.coordinates.map((line) => line.map(([lon, lat]) => project(lon, lat)));
}

export interface BorderLines {
  country: number[][][];
  province: number[][][];
  coast: number[][][];
}

/** Extracts the three kinds of border lines, each shared border drawn once. */
export function buildBorderLines(topology: Topology, ownerOf: (provinceId: number) => string): BorderLines {
  const obj = topology.objects.provinces as GeometryCollection<ProvinceProps>;
  const id = (g: any) => g.properties.id as number;
  return {
    country: projectLines(mesh(topology, obj, (a, b) => a !== b && ownerOf(id(a)) !== ownerOf(id(b)))),
    province: projectLines(mesh(topology, obj, (a, b) => a !== b && ownerOf(id(a)) === ownerOf(id(b)))),
    coast: projectLines(mesh(topology, obj, (a, b) => a === b)),
  };
}

/** Rework 7c: borders between air regions inside a country (country borders are drawn apart). */
export function buildRegionLines(topology: Topology, regionOf: (provinceId: number) => number, ownerOf: (provinceId: number) => string): number[][][] {
  const obj = topology.objects.provinces as GeometryCollection<ProvinceProps>;
  const id = (g: any) => g.properties.id as number;
  return projectLines(mesh(topology, obj, (a, b) => a !== b && regionOf(id(a)) !== regionOf(id(b)) && ownerOf(id(a)) === ownerOf(id(b))));
}

/** Rework 7c: the outline of one air region (its outer edges and coast). */
export function regionOutlineLines(topology: Topology, inRegion: (provinceId: number) => boolean): number[][][] {
  const obj = topology.objects.provinces as GeometryCollection<ProvinceProps>;
  const id = (g: any) => g.properties.id as number;
  return projectLines(mesh(topology, obj, (a, b) => (a === b ? inRegion(id(a)) : inRegion(id(a)) !== inRegion(id(b)))));
}

/** Rework 8: the front line, the shared borders of province pairs held by enemies (keys "a|b", a < b). */
export function frontLineLines(topology: Topology, pairs: Set<string>): number[][][] {
  const obj = topology.objects.provinces as GeometryCollection<ProvinceProps>;
  const id = (g: any) => g.properties.id as number;
  return projectLines(mesh(topology, obj, (a, b) => {
    if (a === b) return false;
    const x = id(a);
    const y = id(b);
    return pairs.has(x < y ? `${x}|${y}` : `${y}|${x}`);
  }));
}

/** Latitude/longitude grid lines for the ocean. */
export function buildGraticule(stepLon = 30, stepLat = 20): number[][][] {
  const lines: number[][][] = [];
  for (let lon = -180; lon <= 180; lon += stepLon) {
    lines.push([project(lon, -60), project(lon, 84)]);
  }
  for (let lat = -60; lat <= 80; lat += stepLat) {
    lines.push([project(-180, lat), project(180, lat)]);
  }
  return lines;
}

export { WORLD_BOUNDS };
