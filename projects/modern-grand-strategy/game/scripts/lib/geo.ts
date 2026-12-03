// Small geometry helpers used by the data pipeline (lon/lat in degrees).

export type Ring = number[][]; // [[lon, lat], ...]
export type Polygon = Ring[]; // outer ring + holes

const R = 6371.0088; // mean Earth radius, km
const RAD = Math.PI / 180;

/** Area of a ring on the sphere in km² (always positive). Same formula as geojson-area / turf. */
export function ringAreaKm2(ring: Ring): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    a += (x2 - x1) * RAD * (2 + Math.sin(y1 * RAD) + Math.sin(y2 * RAD));
  }
  return Math.abs((a * R * R) / 2);
}

export function polygonAreaKm2(poly: Polygon): number {
  let s = ringAreaKm2(poly[0]);
  for (let i = 1; i < poly.length; i++) s -= ringAreaKm2(poly[i]);
  return Math.max(0, s);
}

export function multiPolygonAreaKm2(polys: Polygon[]): number {
  return polys.reduce((s, p) => s + polygonAreaKm2(p), 0);
}

/** Great-circle distance between two lon/lat points, km. */
export function haversineKm(a: number[], b: number[]): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLon = (b[0] - a[0]) * RAD;
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function lineLengthKm(line: number[][]): number {
  let s = 0;
  for (let i = 1; i < line.length; i++) s += haversineKm(line[i - 1], line[i]);
  return s;
}

/** Even-odd point-in-polygon test for a set of rings. */
export function pointInRings(x: number, y: number, rings: Ring[]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0];
      const yi = ring[i][1];
      const xj = ring[j][0];
      const yj = ring[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
