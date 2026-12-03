// Loads the processed data files and links them together.

import type { Topology, GeometryCollection } from 'topojson-specification';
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
  return linkWorld(topology, countries, meta);
}
