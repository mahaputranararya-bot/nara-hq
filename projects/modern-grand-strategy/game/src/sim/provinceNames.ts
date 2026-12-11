// Rework item 4b: name lookups that work on the fair province set (design v0.3 §8).
// Data and code name provinces by their admin-1 unit ("West Java"). In the fair set a big unit may be cut
// into parts named "West Java (Bandung)", and a tiny one may be joined to a neighbour ("Lori–Tavush").
// A name in the data therefore stands for every province whose name is the unit itself, one of its parts,
// or a merge that includes it.

/** True when the province called `actual` stands for (all or part of) the admin-1 unit `wanted`. */
export function nameMatches(actual: string, wanted: string): boolean {
  if (actual === wanted) return true;
  if (actual.startsWith(wanted + ' (')) return true;
  return actual.includes('–') && actual.split('–').includes(wanted);
}

/** The admin-1 unit a province name comes from: "West Java (Bandung)" -> "West Java". */
export function baseName(actual: string): string {
  const k = actual.indexOf(' (');
  return k > 0 ? actual.slice(0, k) : actual;
}

/** True when `actual` stands for any of the listed unit names. */
export function nameInList(actual: string, wanted: readonly string[]): boolean {
  return wanted.some((w) => nameMatches(actual, w));
}
