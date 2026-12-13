// Loads the real processed data (public/data) for engine tests, without the browser.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CountriesFile, ProvinceProps } from '../../src/data/types';
import { buildScenario, type MilitaryMapInput, type ScenarioInput } from '../../src/sim';

const dir = fileURLToPath(new URL('../../public/data/', import.meta.url));

let cached: ScenarioInput | null = null;

export function realScenario(): ScenarioInput {
  if (cached) return cached;
  const countries = JSON.parse(readFileSync(dir + 'countries.json', 'utf8')) as CountriesFile;
  const topo = JSON.parse(readFileSync(dir + 'provinces.topo.json', 'utf8')) as {
    objects: { provinces: { geometries: { properties: ProvinceProps }[] } };
  };
  const provinces = topo.objects.provinces.geometries.map((g) => g.properties);
  cached = buildScenario({ countries: countries.countries, provinces, wars: countries.wars, world: countries.world });
  return cached;
}

let cachedWar: ScenarioInput | null = null;

/** The real world with the Stage 4 war map and alliances (land war on). */
export function realWarScenario(): ScenarioInput {
  if (cachedWar) return cachedWar;
  const base = realScenario();
  const countries = JSON.parse(readFileSync(dir + 'countries.json', 'utf8')) as CountriesFile;
  const military = JSON.parse(readFileSync(dir + 'military-map.json', 'utf8')) as MilitaryMapInput;
  // Rework 7a: real sea areas (shapes are for the map only).
  const { shapes: _shapes, ...seaAreas } = JSON.parse(readFileSync(dir + 'sea-areas.json', 'utf8')) as NonNullable<MilitaryMapInput['seaAreas']>;
  military.seaAreas = seaAreas;
  // Rework 7c: air regions.
  military.airRegions = JSON.parse(readFileSync(dir + 'air-regions.json', 'utf8')) as NonNullable<MilitaryMapInput['airRegions']>;
  cachedWar = { ...base, military, blocs: countries.blocs.map((b) => ({ id: b.id, type: b.type, members: b.members })) };
  return cachedWar;
}
