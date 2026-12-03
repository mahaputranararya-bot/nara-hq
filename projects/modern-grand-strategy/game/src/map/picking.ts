// Finds which province is under a point (mouse hover/click). A coarse grid narrows the search to a
// few candidate provinces, then an exact point-in-polygon test decides.

import type { ProvinceShape } from './geometry';

export class ProvincePicker {
  private readonly cell: number;
  private readonly minX: number;
  private readonly minY: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly grid: number[][];

  constructor(
    private readonly shapes: ProvinceShape[],
    cellSize = 2,
  ) {
    this.cell = cellSize;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity; // prettier-ignore
    for (const s of shapes) {
      minX = Math.min(minX, s.bbox[0]);
      minY = Math.min(minY, s.bbox[1]);
      maxX = Math.max(maxX, s.bbox[2]);
      maxY = Math.max(maxY, s.bbox[3]);
    }
    this.minX = minX;
    this.minY = minY;
    this.cols = Math.max(1, Math.ceil((maxX - minX) / cellSize) + 1);
    this.rows = Math.max(1, Math.ceil((maxY - minY) / cellSize) + 1);
    this.grid = Array.from({ length: this.cols * this.rows }, () => []);
    shapes.forEach((s, i) => {
      for (const rings of s.polygons) {
        const outer = rings[0];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; // prettier-ignore
        for (let k = 0; k < outer.length; k += 2) {
          x0 = Math.min(x0, outer[k]);
          x1 = Math.max(x1, outer[k]);
          y0 = Math.min(y0, outer[k + 1]);
          y1 = Math.max(y1, outer[k + 1]);
        }
        const c0 = this.col(x0), c1 = this.col(x1), r0 = this.row(y0), r1 = this.row(y1); // prettier-ignore
        for (let r = r0; r <= r1; r++)
          for (let c = c0; c <= c1; c++) {
            const list = this.grid[r * this.cols + c];
            if (list[list.length - 1] !== i) list.push(i);
          }
      }
    });
  }

  private col(x: number) {
    return Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.minX) / this.cell)));
  }
  private row(y: number) {
    return Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.minY) / this.cell)));
  }

  /** Returns the province index at map point (x, y), or -1 for sea. */
  pick(x: number, y: number): number {
    if (x < this.minX || y < this.minY) return -1;
    const c = Math.floor((x - this.minX) / this.cell);
    const r = Math.floor((y - this.minY) / this.cell);
    if (c >= this.cols || r >= this.rows) return -1;
    for (const i of this.grid[r * this.cols + c]) {
      const s = this.shapes[i];
      if (x < s.bbox[0] || x > s.bbox[2] || y < s.bbox[1] || y > s.bbox[3]) continue;
      for (const rings of s.polygons) if (pointInPolygon(x, y, rings)) return i;
    }
    return -1;
  }
}

/** Even-odd rule over all rings (holes included). */
export function pointInPolygon(x: number, y: number, rings: Float32Array[]): boolean {
  let inside = false;
  for (const ring of rings) {
    const n = ring.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = ring[i * 2], yi = ring[i * 2 + 1], xj = ring[j * 2], yj = ring[j * 2 + 1]; // prettier-ignore
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
