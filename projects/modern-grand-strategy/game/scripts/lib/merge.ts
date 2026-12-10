// Merges Natural Earth admin-1 units into game provinces.
//
// Why: some countries have hundreds of tiny admin-1 units (UK 232, Slovenia 193, Malta 68...),
// while others have few large ones. We aim for a target count per country based on its land area
// and population, and merge neighbouring units until each country is at (or under) its target.

export interface Unit {
  index: number;
  entity: string; // Natural Earth adm0_a3 (merging never crosses this)
  region: string | null; // Natural Earth "region" field (used to keep merges inside a region)
  name: string;
  areaKm2: number;
  centroid: [number, number];
  /** Population of the biggest Natural Earth populated place inside the unit (0 if none). */
  biggestCityPop: number;
}

export interface Group {
  units: number[];
  name: string;
  region: string | null;
  areaKm2: number;
  centroid: [number, number];
  biggestCityPop: number;
}

export type Adjacency = Map<number, Map<number, number>>; // unit -> (neighbour unit -> shared border km)

/** Target number of provinces for a country/territory. */
export function targetProvinceCount(areaKm2: number, populationMillions: number, k: number): number {
  const t = k * (Math.sqrt(areaKm2 / 1000) + 2 * Math.sqrt(Math.max(0, populationMillions)));
  return Math.max(1, Math.round(t));
}

function makeGroup(units: Unit[], ids: number[], region: string | null, nameOverride?: string): Group {
  let area = 0;
  let cx = 0;
  let cy = 0;
  let best = units[ids[0]];
  let bestArea = units[ids[0]];
  for (const id of ids) {
    const u = units[id];
    area += u.areaKm2;
    cx += u.centroid[0] * u.areaKm2;
    cy += u.centroid[1] * u.areaKm2;
    if (u.biggestCityPop > best.biggestCityPop) best = u;
    if (u.areaKm2 > bestArea.areaKm2) bestArea = u;
  }
  const namer = best.biggestCityPop > 0 ? best : bestArea;
  return {
    units: ids,
    name: nameOverride ?? namer.name,
    region,
    areaKm2: area,
    centroid: area > 0 ? [cx / area, cy / area] : units[ids[0]].centroid,
    biggestCityPop: best.biggestCityPop,
  };
}

/**
 * Groups the units of ONE entity into at most `target` groups.
 * Strategy:
 *  1. If the Natural Earth "region" field splits the entity into a sensible number of pieces
 *     (between 40% and 130% of the target), use the regions directly (they have good names).
 *  2. Otherwise merge greedily: repeatedly take the smallest group and join it to the neighbour it
 *     shares the most border with (relative to size), staying inside the same region when possible.
 */
export function groupEntity(
  units: Unit[],
  ids: number[],
  adjacency: Adjacency,
  target: number,
  regionRenames: Record<string, string> = {},
): Group[] {
  if (ids.length <= target) return ids.map((id) => makeGroup(units, [id], units[id].region));

  const regions = new Map<string, number[]>();
  let allHaveRegion = true;
  for (const id of ids) {
    const r = units[id].region;
    if (!r) {
      allHaveRegion = false;
      break;
    }
    if (!regions.has(r)) regions.set(r, []);
    regions.get(r)!.push(id);
  }

  let groups: Group[];
  let constrainToRegion = false;
  if (allHaveRegion && regions.size < ids.length && regions.size >= 0.4 * target) {
    groups = [...regions.entries()].map(([r, members]) =>
      makeGroup(units, members, r, regionRenames[r] ?? r),
    );
    // Regions may be split into separate pieces (e.g. islands); that's fine for a province.
    if (groups.length <= target) return groups;
  } else {
    groups = ids.map((id) => makeGroup(units, [id], units[id].region));
    constrainToRegion = allHaveRegion;
  }

  // Greedy merging.
  const unitToGroup = new Map<number, number>();
  const alive = new Set<number>();
  groups.forEach((g, gi) => {
    alive.add(gi);
    for (const u of g.units) unitToGroup.set(u, gi);
  });

  const sharedBorder = (a: number, b: number): number => {
    let s = 0;
    for (const u of groups[a].units) {
      const nb = adjacency.get(u);
      if (!nb) continue;
      for (const [v, km] of nb) if (unitToGroup.get(v) === b) s += km;
    }
    return s;
  };
  const neighbourGroups = (a: number): Set<number> => {
    const out = new Set<number>();
    for (const u of groups[a].units) {
      const nb = adjacency.get(u);
      if (!nb) continue;
      for (const v of nb.keys()) {
        const g = unitToGroup.get(v);
        if (g !== undefined && g !== a && alive.has(g)) out.add(g);
      }
    }
    return out;
  };
  const dist = (a: Group, b: Group) =>
    Math.hypot(a.centroid[0] - b.centroid[0], (a.centroid[1] - b.centroid[1]) * 1.0);

  const stuck = new Set<number>();
  while (alive.size > target) {
    // Smallest mergeable group.
    let small = -1;
    for (const gi of alive) {
      if (stuck.has(gi)) continue;
      if (small === -1 || groups[gi].areaKm2 < groups[small].areaKm2) small = gi;
    }
    if (small === -1) break;
    const g = groups[small];

    let candidates = [...neighbourGroups(small)];
    if (constrainToRegion) {
      const same = candidates.filter((c) => groups[c].region === g.region);
      if (same.length) candidates = same;
    }
    let best = -1;
    let bestScore = Infinity;
    for (const c of candidates) {
      const shared = sharedBorder(small, c);
      const score = groups[c].areaKm2 / (0.05 + shared);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best === -1) {
      // Island or exclave: join the nearest group (same region first).
      let pool = [...alive].filter((c) => c !== small);
      if (constrainToRegion) {
        const same = pool.filter((c) => groups[c].region === g.region);
        if (same.length) pool = same;
      }
      for (const c of pool) {
        const d = dist(g, groups[c]);
        if (d < bestScore) {
          bestScore = d;
          best = c;
        }
      }
    }
    if (best === -1) {
      stuck.add(small);
      continue;
    }
    const merged = makeGroup(units, [...groups[best].units, ...g.units], groups[best].region);
    if (groups[best].name === groups[best].region || regions.has(groups[best].name)) {
      // Keep region-based names when a region group absorbs something.
      merged.name = groups[best].name;
    }
    groups[best] = merged;
    for (const u of g.units) unitToGroup.set(u, best);
    alive.delete(small);
  }
  return [...alive].map((gi) => groups[gi]);
}

/**
 * Rework item 4a (design v0.3 §8.2 rule 2): merges very light provinces of one entity.
 * weight = √(area / 10,000 km²) + 2 × √(population in millions). A group lighter than `minWeight`
 * that holds no protected unit joins its lightest land neighbour (same Natural Earth region first)
 * that is not protected, as long as the result stays under `maxResult`. Islands with no land
 * neighbour stay as they are. Names: the region's name when the result is a whole region, else
 * "A–B" (heavier first); the heavier group's name when either is already a joined name or one
 * name contains the other.
 */
export function mergeLight(
  units: Unit[],
  groups: Group[],
  adjacency: Adjacency,
  unitPop: number[],
  isProtected: (unit: number) => boolean,
  minWeight = 1.2,
  maxResult = 6,
): { groups: Group[]; merges: { into: string; from: string; result: string }[] } {
  const weightOf = (g: Group) =>
    Math.sqrt(g.areaKm2 / 10000) + 2 * Math.sqrt(g.units.reduce((s, u) => s + (unitPop[u] ?? 0), 0) / 1e6);
  const alive = new Set(groups.map((_, i) => i));
  const unitToGroup = new Map<number, number>();
  groups.forEach((g, gi) => g.units.forEach((u) => unitToGroup.set(u, gi)));
  const prot = groups.map((g) => g.units.some(isProtected));
  const regionUnits = new Map<string, number>();
  for (const g of groups) for (const u of g.units) if (units[u].region) regionUnits.set(units[u].region!, (regionUnits.get(units[u].region!) ?? 0) + 1);
  const merges: { into: string; from: string; result: string }[] = [];
  const skip = new Set<number>();
  for (;;) {
    let light = -1;
    let lw = Infinity;
    for (const gi of alive) {
      if (prot[gi] || skip.has(gi)) continue;
      const w = weightOf(groups[gi]);
      if (w < minWeight && w < lw) {
        lw = w;
        light = gi;
      }
    }
    if (light < 0) break;
    const g = groups[light];
    const nbs = new Set<number>();
    for (const u of g.units)
      for (const v of adjacency.get(u)?.keys() ?? []) {
        const o = unitToGroup.get(v);
        if (o !== undefined && o !== light && alive.has(o) && !prot[o]) nbs.add(o);
      }
    let cands = [...nbs].filter((o) => weightOf(makeGroupFrom(units, [...groups[o].units, ...g.units])) <= maxResult);
    const same = cands.filter((o) => groups[o].region === g.region);
    if (same.length) cands = same;
    if (!cands.length) {
      skip.add(light);
      continue;
    }
    cands.sort((a, b) => weightOf(groups[a]) - weightOf(groups[b]));
    const other = cands[0];
    const heavy = weightOf(groups[other]) >= lw ? groups[other] : g;
    const lightG = heavy === g ? groups[other] : g;
    const merged = makeGroupFrom(units, [...groups[other].units, ...g.units]);
    merged.region = groups[other].region;
    const allRegion =
      merged.region && merged.units.every((u) => units[u].region === merged.region) && regionUnits.get(merged.region) === merged.units.length;
    const keepHeavy = heavy.name.includes('–') || lightG.name.includes('–') || heavy.name.includes(lightG.name) || lightG.name.includes(heavy.name);
    merged.name = allRegion ? merged.region! : keepHeavy ? heavy.name : `${heavy.name}–${lightG.name}`;
    merges.push({ into: groups[other].name, from: g.name, result: merged.name });
    groups[other] = merged;
    for (const u of g.units) unitToGroup.set(u, other);
    alive.delete(light);
  }
  return { groups: [...alive].map((gi) => groups[gi]), merges };
}

function makeGroupFrom(units: Unit[], ids: number[]): Group {
  return makeGroup(units, ids, units[ids[0]].region);
}
