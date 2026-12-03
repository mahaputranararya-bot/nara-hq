// Daulat brand: the game's name, version text, tagline and the logo files in public/brand/.

export const GAME_NAME = 'Daulat';
export const GAME_VERSION = 'Stage 1 · v0.1';
export const TAGLINE_LEAD = 'Lead any nation.';
export const TAGLINE_DATE = '1 January 2025.';

export type BrandFile = 'logo.svg' | 'emblem.svg' | 'wordmark.svg' | 'favicon.svg';

/** URL of a logo file that works in dev and in the built game (any base path, e.g. GitHub Pages). */
export function brandUrl(file: BrandFile): string {
  return `${import.meta.env.BASE_URL}brand/${file}`;
}
