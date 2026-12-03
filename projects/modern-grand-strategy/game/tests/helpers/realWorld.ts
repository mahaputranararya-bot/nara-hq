// Loads the real processed data (public/data) for engine tests, without the browser.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CountriesFile, ProvinceProps } from '../../src/data/types';
import { buildScenario, type ScenarioInput } from '../../src/sim';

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
