// Small maths helpers shared by the Stage 2 systems.

/** One labelled part of a computed number. The parts of a breakdown add up to the number (design §3.4.5). */
export interface Term {
  key: string;
  label: string;
  value: number;
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/** Annual growth rate in % -> factor for one month: (1 + g/100)^(1/12). */
export function monthlyFactor(annualPct: number): number {
  return Math.pow(1 + annualPct / 100, 1 / 12);
}

/** Diminishing-returns log used by indicators: ln((x + 0.05 x0) / (1.05 x0)). 0 when x = x0, finite when x = 0. */
export function smoothLn(x: number, x0: number): number {
  return Math.log((x + 0.05 * x0) / (1.05 * x0));
}

export function sumTerms(terms: Term[]): number {
  let s = 0;
  for (const t of terms) s += t.value;
  return s;
}

/** Adds a term only when it is not (almost) zero, so breakdowns stay short. */
export function pushTerm(terms: Term[], key: string, label: string, value: number): void {
  if (Math.abs(value) > 1e-12) terms.push({ key, label, value });
}

/** Mixes several 32-bit numbers into one seed (for per-month / per-country random streams). */
export function hashSeeds(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) {
    h = Math.imul(h ^ (p >>> 0), 0x01000193) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d) >>> 0;
    h ^= h >>> 12;
  }
  return h >>> 0;
}

/** Stable 32-bit hash of a string (country ids, tags). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h >>> 0;
}
