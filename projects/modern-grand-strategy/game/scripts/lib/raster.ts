// Province statistics from global grids (used by the data pipeline only).
//
// One pass over the GHSL population grid (30 arc-seconds, ~1 km) adds up, for every Natural Earth
// admin-1 unit (the pieces that make up game provinces):
//   - population (GHSL GHS-POP, epoch 2025)
//   - population x GDP per person (Kummu et al. admin-2 GDP per capita, PPP), for GDP shares
//   - population living in "urban clusters" (Degree of Urbanisation style: contiguous cells with
//     at least 300 people per km2 that together hold at least 5,000 people)
//
// Grid cells are assigned to the unit whose polygon contains the cell centre (scanline fill of
// the same simplified shapes the game draws). Populated cells just outside every polygon (coasts
// moved by simplification) go to the nearest unit within NEAREST_RADIUS cells.

import { fromFile } from 'geotiff';
import type { Polygon } from './geo';

/** Search radius (in grid cells, ~0.9 km each) for populated cells outside every polygon. */
const NEAREST_RADIUS = 12;
/** Urban cluster rules (Degree of Urbanisation, stage 1, simplified to this grid). */
const URBAN_DENSITY_PER_KM2 = 300;
const URBAN_CLUSTER_MIN_POP = 5000;
const EARTH_RADIUS_KM = 6371.0088;

export interface GridInfo {
  x0: number; // longitude of the left edge of column 0
  y0: number; // latitude of the top edge of row 0
  dx: number;
  dy: number;
  width: number;
  height: number;
}

export interface UnitRasterStats {
  /** GHSL population per unit (cells inside + nearby coastal cells). */
  pop: number[];
  /** Part of `pop` that came from cells outside the polygon (nearest-unit rule). */
  popNearest: number[];
  /** Population in cells that have a GDP-per-person value. */
  popWithGdp: number[];
  /** Sum of population x GDP per person (PPP, 2021 international dollars). */
  gdpPpp: number[];
  /** Population living in urban clusters. */
  urbanPop: number[];
  /** Grid totals (for the data notes). */
  totals: { gridPop: number; assignedPop: number; nearestPop: number; unassignedPop: number; urbanClusters: number };
}

// ---------------------------------------------------------------------------------------------
// Scanline polygon fill

interface EdgeTable {
  rowStart: Int32Array;
  rowEnd: Int32Array;
  x1: Float64Array;
  y1: Float64Array;
  x2: Float64Array;
  y2: Float64Array;
  unit: Int32Array;
  order: Int32Array; // edges sorted by rowStart
}

function buildEdges(unitPolys: Polygon[][], g: GridInfo): EdgeTable {
  let n = 0;
  for (const polys of unitPolys) for (const poly of polys) for (const ring of poly) n += ring.length;
  const rowStart = new Int32Array(n);
  const rowEnd = new Int32Array(n);
  const x1 = new Float64Array(n);
  const y1 = new Float64Array(n);
  const x2 = new Float64Array(n);
  const y2 = new Float64Array(n);
  const unit = new Int32Array(n);
  let k = 0;
  unitPolys.forEach((polys, u) => {
    for (const poly of polys)
      for (const ring of poly)
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % ring.length];
          if (a[1] === b[1]) continue;
          const ymin = Math.min(a[1], b[1]);
          const ymax = Math.max(a[1], b[1]);
          // Row r has centre latitude y0 - (r + 0.5) * dy; an edge counts when ymin <= lat < ymax.
          const r0 = Math.floor((g.y0 - ymax) / g.dy - 0.5) + 1;
          const r1 = Math.floor((g.y0 - ymin) / g.dy - 0.5);
          if (r1 < r0 || r1 < 0 || r0 >= g.height) continue;
          rowStart[k] = Math.max(0, r0);
          rowEnd[k] = Math.min(g.height - 1, r1);
          x1[k] = a[0];
          y1[k] = a[1];
          x2[k] = b[0];
          y2[k] = b[1];
          unit[k] = u;
          k++;
        }
  });
  const order = Int32Array.from({ length: k }, (_, i) => i).sort((a, b) => rowStart[a] - rowStart[b]);
  return { rowStart, rowEnd, x1, y1, x2, y2, unit, order };
}

/** Produces unit labels (unit index + 1, 0 = none) for each grid row, in order. */
class ScanlineLabeler {
  private next = 0; // position in edges.order
  private active: number[] = [];
  private row = 0;
  constructor(
    private readonly e: EdgeTable,
    private readonly g: GridInfo,
  ) {}

  /** Fills `out` with labels for the next row. Rows must be requested in order 0, 1, 2… */
  nextRow(out: Int32Array): number {
    const r = this.row++;
    const { e, g } = this;
    out.fill(0);
    while (this.next < e.order.length && e.rowStart[e.order[this.next]] <= r) this.active.push(e.order[this.next++]);
    if (this.active.length === 0) return r;
    this.active = this.active.filter((i) => e.rowEnd[i] >= r);
    const lat = g.y0 - (r + 0.5) * g.dy;
    const m = this.active.length;
    const xs = new Float64Array(m);
    const us = new Int32Array(m);
    for (let j = 0; j < m; j++) {
      const i = this.active[j];
      const t = (lat - e.y1[i]) / (e.y2[i] - e.y1[i]);
      xs[j] = e.x1[i] + t * (e.x2[i] - e.x1[i]);
      us[j] = e.unit[i];
    }
    const idx = Int32Array.from({ length: m }, (_, j) => j).sort((a, b) => us[a] - us[b] || xs[a] - xs[b]);
    for (let j = 0; j + 1 < m; ) {
      const u = us[idx[j]];
      let end = j;
      while (end < m && us[idx[end]] === u) end++;
      for (let p = j; p + 1 < end; p += 2) {
        const xa = xs[idx[p]];
        const xb = xs[idx[p + 1]];
        const c0 = Math.max(0, Math.ceil((xa - g.x0) / g.dx - 0.5));
        const c1 = Math.min(g.width - 1, Math.ceil((xb - g.x0) / g.dx - 0.5) - 1);
        for (let c = c0; c <= c1; c++) out[c] = u + 1;
      }
      j = end;
    }
    return r;
  }
}

// ---------------------------------------------------------------------------------------------
// Growable typed arrays for the urban-cluster union-find

class GrowF64 {
  a = new Float64Array(1 << 16);
  n = 0;
  push(v: number): number {
    if (this.n === this.a.length) {
      const b = new Float64Array(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    this.a[this.n] = v;
    return this.n++;
  }
}
class GrowI32 {
  a = new Int32Array(1 << 16);
  n = 0;
  push(v: number): number {
    if (this.n === this.a.length) {
      const b = new Int32Array(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    this.a[this.n] = v;
    return this.n++;
  }
}

// ---------------------------------------------------------------------------------------------

/** Reads one band of a (small) GeoTIFF fully, with its grid info. NaN/nodata stay NaN. */
export async function readBand(file: string, sample: number): Promise<{ data: Float32Array | Float64Array; grid: GridInfo }> {
  const tiff = await fromFile(file);
  const img = await tiff.getImage();
  const [x0, y0] = img.getOrigin();
  const [dx, dyNeg] = img.getResolution();
  const ras = (await img.readRasters({ samples: [sample], interleave: true })) as unknown as Float32Array | Float64Array;
  return { data: ras, grid: { x0, y0, dx, dy: -dyNeg, width: img.getWidth(), height: img.getHeight() } };
}

/**
 * The main pass. `unitPolys` are the admin-1 unit shapes (lon/lat), `gdppc` an optional GDP per
 * person grid (one band, NaN = no data).
 */
export async function unitStatsFromGrids(
  popFile: string,
  unitPolys: Polygon[][],
  gdppc: { data: Float32Array | Float64Array; grid: GridInfo } | null,
  log: (s: string) => void = () => {},
): Promise<UnitRasterStats> {
  const tiff = await fromFile(popFile);
  const img = await tiff.getImage();
  const [ox, oy] = img.getOrigin();
  const [rx, ryNeg] = img.getResolution();
  const g: GridInfo = { x0: ox, y0: oy, dx: rx, dy: -ryNeg, width: img.getWidth(), height: img.getHeight() };
  const W = g.width;
  const nUnits = unitPolys.length;
  const edges = buildEdges(unitPolys, g);
  const labeler = new ScanlineLabeler(edges, g);

  const pop = new Float64Array(nUnits);
  const popNearest = new Float64Array(nUnits);
  const popWithGdp = new Float64Array(nUnits);
  const gdpPpp = new Float64Array(nUnits);
  let gridPop = 0;
  let unassignedPop = 0;
  let nearestPop = 0;

  // Label rows r-R … r+R in a ring buffer.
  const R = NEAREST_RADIUS;
  const ring: Int32Array[] = Array.from({ length: 2 * R + 1 }, () => new Int32Array(W));
  const ringRow = new Int32Array(2 * R + 1).fill(-1);
  let labelledUpTo = -1;
  const ensureLabels = (upTo: number) => {
    while (labelledUpTo < Math.min(upTo, g.height - 1)) {
      const r = labelledUpTo + 1;
      const slot = r % ring.length;
      labeler.nextRow(ring[slot]);
      ringRow[slot] = r;
      labelledUpTo = r;
    }
  };
  const labelAt = (r: number, c: number): number => {
    if (r < 0 || r >= g.height || c < 0 || c >= W) return 0;
    const slot = r % ring.length;
    return ringRow[slot] === r ? ring[slot][c] : 0;
  };
  /** Nearest labelled cell within R (distance scaled by cos(lat) in x). */
  const nearest = (r: number, c: number, cosLat: number): number => {
    let best = 0;
    let bestD = Infinity;
    for (let d = 1; d <= R; d++) {
      if (d * Math.min(1, cosLat) > Math.sqrt(bestD)) break;
      for (let dr = -d; dr <= d; dr++)
        for (let dc = -d; dc <= d; dc++) {
          if (Math.abs(dr) !== d && Math.abs(dc) !== d) continue;
          const l = labelAt(r + dr, c + dc);
          if (!l) continue;
          const dd = dr * dr + dc * dc * cosLat * cosLat;
          if (dd < bestD) {
            bestD = dd;
            best = l;
          }
        }
    }
    return best;
  };

  // GDP lookup: GHSL cell centre -> GDP grid index.
  const gCol = new Int32Array(W);
  if (gdppc) for (let c = 0; c < W; c++) gCol[c] = Math.floor((g.x0 + (c + 0.5) * g.dx - gdppc.grid.x0) / gdppc.grid.dx);

  // Urban clusters: streaming union-find over dense cells (8-connectivity).
  const parent = new GrowI32();
  const clusterPop = new GrowF64();
  parent.push(0); // id 0 = none
  clusterPop.push(0);
  const find = (x: number): number => {
    const p = parent.a;
    while (p[x] !== x) {
      p[x] = p[p[x]];
      x = p[x];
    }
    return x;
  };
  const union = (a: number, b: number): number => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return ra;
    const [lo, hi] = ra < rb ? [ra, rb] : [rb, ra];
    parent.a[hi] = lo;
    return lo;
  };
  let prevIds = new Int32Array(W);
  let curIds = new Int32Array(W);
  // Dense runs: (unit, cluster id, population) for the final urban sum.
  const runUnit = new GrowI32();
  const runId = new GrowI32();
  const runPop = new GrowF64();

  const STRIP = img.getTileHeight() || 256;
  const t0 = Date.now();
  for (let r0 = 0; r0 < g.height; r0 += STRIP) {
    const r1 = Math.min(g.height, r0 + STRIP);
    const data = (await img.readRasters({ window: [0, r0, W, r1], interleave: true })) as unknown as Float64Array;
    for (let r = r0; r < r1; r++) {
      ensureLabels(r + R);
      const lat = g.y0 - (r + 0.5) * g.dy;
      const cosLat = Math.cos((lat * Math.PI) / 180);
      const cellKm2 = ((g.dx * Math.PI) / 180) * EARTH_RADIUS_KM * (((g.dy * Math.PI) / 180) * EARTH_RADIUS_KM) * cosLat;
      const denseMin = URBAN_DENSITY_PER_KM2 * cellKm2;
      const gRow = gdppc ? Math.floor((gdppc.grid.y0 - lat) / gdppc.grid.dy) : -1;
      const gOk = gdppc !== null && gRow >= 0 && gRow < gdppc.grid.height;
      const base = (r - r0) * W;
      const labels = ring[r % ring.length];
      curIds.fill(0);
      let runU = -2;
      let runI = 0;
      let runP = 0;
      for (let c = 0; c < W; c++) {
        const v = data[base + c];
        if (!(v > 0)) {
          if (runU !== -2) {
            runUnit.push(runU);
            runId.push(runI);
            runPop.push(runP);
            runU = -2;
          }
          continue;
        }
        gridPop += v;
        let u = labels[c] - 1;
        if (u < 0) {
          u = nearest(r, c, cosLat) - 1;
          if (u >= 0) {
            popNearest[u] += v;
            nearestPop += v;
          } else unassignedPop += v;
        }
        if (u >= 0) {
          pop[u] += v;
          if (gOk) {
            const gc = gCol[c];
            if (gc >= 0 && gc < gdppc!.grid.width) {
              const gv = gdppc!.data[gRow * gdppc!.grid.width + gc];
              if (gv > 0) {
                popWithGdp[u] += v;
                gdpPpp[u] += v * gv;
              }
            }
          }
        }
        // Urban clusters.
        if (v >= denseMin) {
          let id = 0;
          const cands = [c > 0 ? curIds[c - 1] : 0, c > 0 ? prevIds[c - 1] : 0, prevIds[c], c + 1 < W ? prevIds[c + 1] : 0];
          for (const k of cands) if (k) id = id ? union(id, k) : find(k);
          if (!id) {
            id = parent.push(parent.n);
            clusterPop.push(0);
          }
          curIds[c] = id;
          clusterPop.a[id] += v;
          if (runU !== -2 && (runU !== u || runI !== id)) {
            runUnit.push(runU);
            runId.push(runI);
            runPop.push(runP);
            runU = -2;
          }
          if (runU === -2) {
            runU = u;
            runI = id;
            runP = 0;
          }
          runP += v;
        } else if (runU !== -2) {
          runUnit.push(runU);
          runId.push(runI);
          runPop.push(runP);
          runU = -2;
        }
      }
      if (runU !== -2) {
        runUnit.push(runU);
        runId.push(runI);
        runPop.push(runP);
      }
      [prevIds, curIds] = [curIds, prevIds];
    }
    if ((r0 / STRIP) % 8 === 0) log(`  grid rows ${r1}/${g.height} (${Math.round((Date.now() - t0) / 1000)} s)`);
  }

  // Resolve clusters and add urban population per unit.
  const rootPop = new Float64Array(parent.n);
  for (let i = 1; i < parent.n; i++) rootPop[find(i)] += clusterPop.a[i];
  let urbanClusters = 0;
  for (let i = 1; i < parent.n; i++) if (find(i) === i && rootPop[i] >= URBAN_CLUSTER_MIN_POP) urbanClusters++;
  const urbanPop = new Float64Array(nUnits);
  for (let i = 0; i < runUnit.n; i++) {
    const u = runUnit.a[i];
    if (u < 0) continue;
    if (rootPop[find(runId.a[i])] >= URBAN_CLUSTER_MIN_POP) urbanPop[u] += runPop.a[i];
  }

  return {
    pop: [...pop],
    popNearest: [...popNearest],
    popWithGdp: [...popWithGdp],
    gdpPpp: [...gdpPpp],
    urbanPop: [...urbanPop],
    totals: { gridPop, assignedPop: gridPop - unassignedPop, nearestPop, unassignedPop, urbanClusters },
  };
}

// ---------------------------------------------------------------------------------------------
// Coarse population/area bins per unit (rework item 4a: where to cut very large provinces)

export interface UnitBins {
  /** Longitude of the left edge and latitude of the top edge of bin (0, 0). */
  x0: number;
  y0: number;
  bin: number; // bin size in degrees
  nx: number;
  ny: number;
  /** GHSL population per bin (cells whose centre lies inside the unit). Row-major, row 0 = north. */
  pop: Float64Array;
  /** Land area per bin in km² (cells whose centre lies inside the unit). */
  area: Float64Array;
}

/**
 * One pass over the GHSL grid that adds up population and area for each unit in coarse bins of
 * `binDeg` degrees over the unit's bounding box. Only rows that touch a unit are read.
 */
export async function unitBinsFromGrid(
  popFile: string,
  unitPolys: Polygon[][],
  binDeg: number,
  log: (s: string) => void = () => {},
): Promise<UnitBins[]> {
  const tiff = await fromFile(popFile);
  const img = await tiff.getImage();
  const [ox, oy] = img.getOrigin();
  const [rx, ryNeg] = img.getResolution();
  const g: GridInfo = { x0: ox, y0: oy, dx: rx, dy: -ryNeg, width: img.getWidth(), height: img.getHeight() };
  const W = g.width;
  const labeler = new ScanlineLabeler(buildEdges(unitPolys, g), g);
  const bins: UnitBins[] = unitPolys.map((polys) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity; // prettier-ignore
    for (const poly of polys)
      for (const [x, y] of poly[0]) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    const x0 = Math.floor(minX / binDeg) * binDeg;
    const y0 = Math.ceil(maxY / binDeg) * binDeg;
    const nx = Math.max(1, Math.ceil((maxX - x0) / binDeg));
    const ny = Math.max(1, Math.ceil((y0 - minY) / binDeg));
    return { x0, y0, bin: binDeg, nx, ny, pop: new Float64Array(nx * ny), area: new Float64Array(nx * ny) };
  });
  let rowMin = g.height;
  let rowMax = -1;
  for (const b of bins) {
    rowMin = Math.min(rowMin, Math.max(0, Math.floor((g.y0 - b.y0) / g.dy)));
    rowMax = Math.max(rowMax, Math.min(g.height - 1, Math.ceil((g.y0 - (b.y0 - b.ny * b.bin)) / g.dy)));
  }
  const labels = new Int32Array(W);
  const STRIP = img.getTileHeight() || 256;
  const t0 = Date.now();
  for (let r0 = 0; r0 < g.height; r0 += STRIP) {
    const r1 = Math.min(g.height, r0 + STRIP);
    const needed = r1 > rowMin && r0 <= rowMax;
    const data = needed ? ((await img.readRasters({ window: [0, r0, W, r1], interleave: true })) as unknown as Float64Array) : null;
    for (let r = r0; r < r1; r++) {
      labeler.nextRow(labels);
      if (!data) continue;
      const lat = g.y0 - (r + 0.5) * g.dy;
      const cellKm2 = ((g.dx * Math.PI) / 180) * EARTH_RADIUS_KM * (((g.dy * Math.PI) / 180) * EARTH_RADIUS_KM) * Math.cos((lat * Math.PI) / 180);
      const base = (r - r0) * W;
      for (let c = 0; c < W; c++) {
        const l = labels[c];
        if (!l) continue;
        const b = bins[l - 1];
        const lon = g.x0 + (c + 0.5) * g.dx;
        const bx = Math.min(b.nx - 1, Math.max(0, Math.floor((lon - b.x0) / b.bin)));
        const by = Math.min(b.ny - 1, Math.max(0, Math.floor((b.y0 - lat) / b.bin)));
        const k = by * b.nx + bx;
        b.area[k] += cellKm2;
        const v = data[base + c];
        if (v > 0) b.pop[k] += v;
      }
    }
    if ((r0 / STRIP) % 16 === 0) log(`  grid rows ${r1}/${g.height} (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  return bins;
}
