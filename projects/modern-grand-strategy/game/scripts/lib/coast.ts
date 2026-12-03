// Coastal test for admin-1 units (data pipeline only).
//
// A unit is coastal when part of its outer border (an arc no other unit shares) lies on the
// Natural Earth 1:10m coastline. Lake shores are not coastline in Natural Earth (so the Great
// Lakes or Lake Victoria do not count); the Caspian Sea is, so Caspian provinces count as coastal.

import { haversineKm } from './geo';

const BIN = 0.05; // degrees
/** Max distance (km) between a border point and the coastline for the border to count as coast. */
const MAX_KM = 4;

export class CoastIndex {
  private bins = new Map<string, number[]>(); // flat [x, y, x, y, …]
  constructor(lines: number[][][]) {
    for (const line of lines)
      for (const [x, y] of line) {
        const k = `${Math.floor(x / BIN)},${Math.floor(y / BIN)}`;
        let b = this.bins.get(k);
        if (!b) this.bins.set(k, (b = []));
        b.push(x, y);
      }
  }

  /** Is (x, y) within MAX_KM of a coastline vertex? */
  near(x: number, y: number): boolean {
    const bx = Math.floor(x / BIN);
    const by = Math.floor(y / BIN);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const b = this.bins.get(`${bx + i},${by + j}`);
        if (!b) continue;
        for (let k = 0; k < b.length; k += 2) if (haversineKm([x, y], [b[k], b[k + 1]]) <= MAX_KM) return true;
      }
    return false;
  }
}

/** Coastline lines from a Natural Earth coastline GeoJSON. */
export function coastLines(geojson: any): number[][][] {
  const out: number[][][] = [];
  for (const f of geojson.features) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === 'LineString') out.push(g.coordinates);
    else if (g.type === 'MultiLineString') out.push(...g.coordinates);
  }
  return out;
}

/**
 * Length (km) of each unit's outer border that runs along the coast. `exteriorArcs[u]` lists the
 * arcs used only by unit u; `arcs` are the topology's arc coordinates (lon/lat, not quantized).
 */
export function coastKmPerUnit(exteriorArcs: number[][], arcs: number[][][], index: CoastIndex): number[] {
  return exteriorArcs.map((list) => {
    let km = 0;
    for (const a of list) {
      const line = arcs[a];
      let prevNear = line.length > 0 && index.near(line[0][0], line[0][1]);
      for (let i = 1; i < line.length; i++) {
        const near = index.near(line[i][0], line[i][1]);
        if (near && prevNear) km += haversineKm(line[i - 1], line[i]);
        else if (near || prevNear) km += haversineKm(line[i - 1], line[i]) / 2;
        prevNear = near;
      }
    }
    return km;
  });
}
