// Rework 4b: tests name provinces by admin-1 unit ("West Java"); in the fair set big units are cut into
// parts ("West Java (Bandung)"). These helpers find the unit itself or, when it was cut, its most
// populous part.
import { nameMatches } from '../../src/sim/provinceNames';

interface ProvLike {
  owner: string;
  econ?: { name: string; pop0: number } | null;
}

/** Index of the province `name` of `owner` (exact name first, else its most populous part); -1 if none. */
export function findProv(s: { provinces: ProvLike[] }, owner: string, name: string): number {
  const exact = s.provinces.findIndex((p) => p.owner === owner && p.econ?.name === name);
  if (exact >= 0) return exact;
  let best = -1;
  s.provinces.forEach((p, i) => {
    if (p.owner === owner && p.econ && nameMatches(p.econ.name, name) && (best < 0 || p.econ.pop0 > s.provinces[best].econ!.pop0)) best = i;
  });
  return best;
}

/** Same for raw province properties (data files). */
export function findProps<T extends { owner: string; name: string; population?: number }>(ps: T[], owner: string, name: string): T | undefined {
  const exact = ps.find((p) => p.owner === owner && p.name === name);
  if (exact) return exact;
  return ps.filter((p) => p.owner === owner && nameMatches(p.name, name)).sort((a, b) => (b.population ?? 0) - (a.population ?? 0))[0];
}
