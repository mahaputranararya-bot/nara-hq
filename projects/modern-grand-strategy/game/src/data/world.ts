// Loads the processed data files and links them together.

import type { Topology, GeometryCollection } from 'topojson-specification';
import type { MilitaryMapInput } from '../sim/military/types';
import type { Bloc, CountriesFile, CountryData, MetaFile, ProvinceProps, War, WorldStart } from './types';

export interface WorldData {
  topology: Topology;
  provinces: ProvinceProps[];
  countries: CountryData[];
  countryById: Map<string, CountryData>;
  blocs: Bloc[];
  blocById: Map<string, Bloc>;
  meta: MetaFile;
  /** Wars going on at the start (Stage 2). */
  wars: War[];
  /** World figures at the start (oil price). */
  start?: WorldStart;
  /** Stage 4 war map (adjacency, terrain, capitals); missing if the file could not be loaded. */
  military?: MilitaryMapInput;
}

export function linkWorld(topology: Topology, countriesFile: CountriesFile, meta: MetaFile): WorldData {
  const coll = topology.objects.provinces as GeometryCollection<ProvinceProps>;
  const provinces = coll.geometries.map((g) => g.properties as ProvinceProps);
  const countries = countriesFile.countries;
  return {
    topology,
    provinces,
    countries,
    countryById: new Map(countries.map((c) => [c.id, c])),
    blocs: countriesFile.blocs,
    blocById: new Map(countriesFile.blocs.map((b) => [b.id, b])),
    meta,
    wars: countriesFile.wars ?? [],
    start: countriesFile.world,
  };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status})`);
  return (await res.json()) as T;
}

/** Fetches the data files from public/data (works from any base path, e.g. GitHub Pages). */
export async function loadWorld(base = import.meta.env.BASE_URL): Promise<WorldData> {
  const dir = `${base.replace(/\/$/, '')}/data`;
  const [topology, countries, meta] = await Promise.all([
    getJson<Topology>(`${dir}/provinces.topo.json`),
    getJson<CountriesFile>(`${dir}/countries.json`),
    getJson<MetaFile>(`${dir}/meta.json`),
  ]);
  const world = linkWorld(topology, countries, meta);
  try {
    world.military = await getJson<MilitaryMapInput>(`${dir}/military-map.json`);
  } catch {
    world.military = undefined; // the game runs without the land war
  }
  // Rework 7a: real sea areas (without them the navy falls back to the old circle zones).
  if (world.military) {
    try {
      world.military.seaAreas = await getJson<NonNullable<MilitaryMapInput['seaAreas']>>(`${dir}/sea-areas.json`);
    } catch {
      world.military.seaAreas = undefined;
    }
    // Rework 7c: air regions (without them each country is one air region).
    try {
      world.military.airRegions = await getJson<NonNullable<MilitaryMapInput['airRegions']>>(`${dir}/air-regions.json`);
    } catch {
      world.military.airRegions = undefined;
    }
  }
  return world;
}
