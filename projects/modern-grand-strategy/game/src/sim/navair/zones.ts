// Sea zones (Stage 6, est.): a hand-made list of named seas with a centre point. Every sea link of the war
// map and every coastal province joins the nearest zone centre (great-circle distance). Zones that end up with
// no coast are dropped. Rough on purpose: a "zone" is where fleets fight, blockade and cover landings.
import type { MilitaryMapInput } from '../military/types';
import type { SeaZone } from './types';

export const ZONE_LIST: { id: string; name: string; lon: number; lat: number; closed?: boolean }[] = [
  { id: 'n_atlantic', name: 'North Atlantic', lon: -30, lat: 52 },
  { id: 'w_atlantic', name: 'Western Atlantic', lon: -70, lat: 37 },
  { id: 'gulf_mexico', name: 'Gulf of Mexico', lon: -89, lat: 25 },
  { id: 'caribbean', name: 'Caribbean Sea', lon: -73, lat: 15 },
  { id: 'brazil', name: 'Brazilian Atlantic', lon: -38, lat: -12 },
  { id: 'argentine', name: 'Argentine Sea', lon: -58, lat: -42 },
  { id: 'se_pacific', name: 'South-east Pacific', lon: -80, lat: -22 },
  { id: 'c_america_pac', name: 'Central American Pacific', lon: -92, lat: 10 },
  { id: 'ne_pacific', name: 'North-east Pacific', lon: -127, lat: 38 },
  { id: 'gulf_alaska', name: 'Gulf of Alaska', lon: -145, lat: 56 },
  { id: 'bering', name: 'Bering Sea', lon: -178, lat: 60 },
  { id: 'arctic_canada', name: 'Canadian Arctic', lon: -88, lat: 66 },
  { id: 'labrador', name: 'Labrador Sea', lon: -52, lat: 60 },
  { id: 'norwegian', name: 'Norwegian Sea', lon: 8, lat: 67 },
  { id: 'barents', name: 'Barents Sea', lon: 42, lat: 71 },
  { id: 'arctic_siberia', name: 'Siberian Arctic', lon: 110, lat: 75 },
  { id: 'north_sea', name: 'North Sea', lon: 3, lat: 56 },
  { id: 'baltic', name: 'Baltic Sea', lon: 20, lat: 58 },
  { id: 'biscay', name: 'Bay of Biscay', lon: -9, lat: 45 },
  { id: 'w_med', name: 'Western Mediterranean', lon: 4, lat: 39 },
  { id: 'c_med', name: 'Central Mediterranean', lon: 17, lat: 36 },
  { id: 'e_med', name: 'Eastern Mediterranean', lon: 29, lat: 34.5 },
  { id: 'black_sea', name: 'Black Sea', lon: 34, lat: 43.5 },
  { id: 'caspian', name: 'Caspian Sea', lon: 51, lat: 41, closed: true },
  { id: 'red_sea', name: 'Red Sea', lon: 38, lat: 20 },
  { id: 'gulf_aden', name: 'Gulf of Aden', lon: 48, lat: 12 },
  { id: 'persian_gulf', name: 'Persian Gulf', lon: 52, lat: 26.5 },
  { id: 'arabian', name: 'Arabian Sea', lon: 64, lat: 17 },
  { id: 'w_africa', name: 'West African Atlantic', lon: -19, lat: 14 },
  { id: 'gulf_guinea', name: 'Gulf of Guinea', lon: 3, lat: 1 },
  { id: 'se_atlantic', name: 'South-east Atlantic', lon: 10, lat: -22 },
  { id: 'cape', name: 'Cape waters', lon: 27, lat: -37 },
  { id: 'mozambique', name: 'Mozambique Channel', lon: 42, lat: -16 },
  { id: 'w_indian', name: 'Western Indian Ocean', lon: 56, lat: -8 },
  { id: 'c_indian', name: 'Central Indian Ocean', lon: 76, lat: 4 },
  { id: 'bengal', name: 'Bay of Bengal', lon: 88, lat: 15 },
  { id: 'malacca', name: 'Strait of Malacca', lon: 99, lat: 4 },
  { id: 'java_sea', name: 'Java Sea', lon: 110, lat: -5 },
  { id: 's_china_sea', name: 'South China Sea', lon: 114, lat: 13 },
  { id: 'celebes', name: 'Celebes and Banda Seas', lon: 125, lat: -2 },
  { id: 'philippine', name: 'Philippine Sea', lon: 131, lat: 18 },
  { id: 'e_china_sea', name: 'East China Sea', lon: 125, lat: 31 },
  { id: 'japan_sea', name: 'Sea of Japan', lon: 135, lat: 40 },
  { id: 'okhotsk', name: 'Sea of Okhotsk', lon: 150, lat: 52 },
  { id: 'arafura', name: 'Timor and Arafura Seas', lon: 130, lat: -11 },
  { id: 'coral', name: 'Coral Sea', lon: 153, lat: -15 },
  { id: 'tasman', name: 'Tasman Sea', lon: 162, lat: -38 },
  { id: 'bight', name: 'Great Australian Bight', lon: 130, lat: -37 },
  { id: 'e_indian', name: 'Eastern Indian Ocean', lon: 108, lat: -26 },
  { id: 's_pacific', name: 'South Pacific', lon: 178, lat: -15 },
  { id: 'c_pacific', name: 'Central Pacific', lon: -160, lat: 15 },
];

/** The war map stores label points as (longitude, Miller y); this turns the y back into a latitude. */
export function millerToLat(y: number): number {
  const RAD = Math.PI / 180;
  return (2.5 * Math.atan(Math.exp((y * RAD) / 1.25)) - 0.625 * Math.PI) / RAD;
}

export function kmBetween(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function nearest(lon: number, lat: number): number {
  let best = 0;
  let bd = Infinity;
  ZONE_LIST.forEach((z, i) => {
    const d = kmBetween(lon, lat, z.lon, z.lat);
    if (d < bd) ((bd = d), (best = i));
  });
  return best;
}

/** Builds the zones from the war map: sea links by their midpoint, coastal provinces by their label point. */
export function buildZones(m: MilitaryMapInput, coastal: boolean[]): { zones: SeaZone[]; linkZone: Record<string, number>; provZone: Record<string, number> } {
  const n = coastal.length;
  const raw = new Map<number, Set<number>>();
  const linkRaw: [string, number][] = [];
  const provRaw = new Map<number, number>();
  const add = (z: number, p: number) => (raw.get(z) ?? raw.set(z, new Set()).get(z)!).add(p);
  for (let p = 0; p < n; p++) {
    if (!coastal[p] || m.lon[p] === undefined) continue;
    const z = nearest(m.lon[p], m.lat[p]);
    provRaw.set(p, z);
    add(z, p);
  }
  for (const [a, b] of m.sea) {
    if (a >= n || b >= n) continue;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (kmBetween(m.lon[a], m.lat[a], m.lon[b], m.lat[b]) > 1500) {
      // A far-away label point (e.g. US Minor Outlying Islands: Navassa near Jamaica, label in the Pacific):
      // use the end whose label point is nearest a zone centre.
      const za = nearest(m.lon[a], m.lat[a]);
      const zb = nearest(m.lon[b], m.lat[b]);
      const da = kmBetween(m.lon[a], m.lat[a], ZONE_LIST[za].lon, ZONE_LIST[za].lat);
      const db = kmBetween(m.lon[b], m.lat[b], ZONE_LIST[zb].lon, ZONE_LIST[zb].lat);
      const [z, p] = da <= db ? [za, a] : [zb, b];
      linkRaw.push([key, z]);
      add(z, p);
      if (!provRaw.has(p)) provRaw.set(p, z);
      continue;
    }
    // Midpoint (longitudes across the date line wrap).
    let lb = m.lon[b];
    if (Math.abs(lb - m.lon[a]) > 180) lb += lb < m.lon[a] ? 360 : -360;
    let lon = (m.lon[a] + lb) / 2;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    const z = nearest(lon, (m.lat[a] + m.lat[b]) / 2);
    linkRaw.push([key, z]);
    // Both ends are on the coast of that zone (even when the province's label point is nearer another zone).
    add(z, a);
    add(z, b);
    if (!provRaw.has(a)) provRaw.set(a, z);
    if (!provRaw.has(b)) provRaw.set(b, z);
  }
  const keep = ZONE_LIST.map((_, i) => i).filter((i) => (raw.get(i)?.size ?? 0) > 0);
  const index = new Map(keep.map((z, k) => [z, k]));
  const zones: SeaZone[] = keep.map((i) => ({ ...ZONE_LIST[i], coast: [...raw.get(i)!].sort((a, b) => a - b) }));
  const linkZone: Record<string, number> = {};
  for (const [k, z] of linkRaw) linkZone[k] = index.get(z)!;
  const provZone: Record<string, number> = {};
  for (const [p, z] of [...provRaw.entries()].sort((a, b) => a[0] - b[0])) provZone[p] = index.get(z)!;
  return { zones, linkZone, provZone };
}
