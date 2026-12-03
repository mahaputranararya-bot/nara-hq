// The game's map projection: Miller cylindrical. Shared by the data pipeline and the game.
// Output units are "degree-like": x = longitude, y grows downwards (screen convention).

const RAD = Math.PI / 180;

/** Latitudes south of this are not drawn (Antarctica is not part of the game). */
export const MIN_LAT = -60;
export const MAX_LAT = 84;

export function projectX(lon: number): number {
  return lon;
}

export function projectY(lat: number): number {
  const clamped = Math.max(-85, Math.min(85, lat));
  return -(1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * clamped * RAD))) / RAD;
}

export function project(lon: number, lat: number): [number, number] {
  return [projectX(lon), projectY(lat)];
}

export function unproject(x: number, y: number): [number, number] {
  const lat = (2.5 * Math.atan(Math.exp((-y * RAD) / 1.25)) - 0.625 * Math.PI) / RAD;
  return [x, lat];
}

/** World bounds in projected units. */
export const WORLD_BOUNDS = {
  minX: -180,
  maxX: 180,
  minY: projectY(MAX_LAT),
  maxY: projectY(MIN_LAT),
};
