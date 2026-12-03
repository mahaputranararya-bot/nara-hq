// Title screen background: faint gold "routes" between capitals and softly pulsing capital dots,
// drawn over the world map. Kept cheap for school laptops:
// - the routes are drawn once (a short draw-in at the start), then they are a still picture;
// - the only endless animations are CSS transform/opacity ones (the slow drift, shared with the
//   map canvas, and the pulses), which the browser runs on the GPU without redrawing the map.

import type { WorldData } from '../data/world';
import { project } from '../map/projection';

/** Anything that turns map units into screen pixels (the MapView does). */
export interface MapProjector {
  toScreen(x: number, y: number): [number, number];
}

/** Capital-to-capital routes (country ids). Purely decorative. */
const ROUTES: [string, string][] = [
  ['GBR', 'USA'],
  ['USA', 'BRA'],
  ['BRA', 'NGA'],
  ['FRA', 'NGA'],
  ['DEU', 'RUS'],
  ['RUS', 'CHN'],
  ['CHN', 'JPN'],
  ['TUR', 'IND'],
  ['KEN', 'IND'],
  ['IND', 'IDN'],
  ['IDN', 'AUS'],
  ['IDN', 'JPN'],
];

const r1 = (n: number) => Math.round(n * 10) / 10;

function capitalPoint(world: WorldData, map: MapProjector, id: string): [number, number] | null {
  const cap = world.countryById.get(id)?.capital;
  if (!cap) return null;
  const [x, y] = project(cap.lon, cap.lat);
  return map.toScreen(x, y);
}

/** A gentle arc from a to b that bows "upwards" (or east for north-south routes). */
function arcPath(a: [number, number], b: [number, number]): string {
  const [ax, ay] = a;
  const [bx, by] = b;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  let nx = dy / len;
  let ny = -dx / len;
  if (ny > 0 || (Math.abs(ny) < 0.2 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const lift = len * 0.22;
  const cx = (ax + bx) / 2 + nx * lift;
  const cy = (ay + by) / 2 + ny * lift;
  return `M${r1(ax)} ${r1(ay)}Q${r1(cx)} ${r1(cy)} ${r1(bx)} ${r1(by)}`;
}

function render(host: HTMLElement, world: WorldData, map: MapProjector) {
  const w = host.clientWidth || window.innerWidth;
  const h = host.clientHeight || window.innerHeight;
  const paths: string[] = [];
  const dots = new Map<string, { x: number; y: number; order: number }>();
  ROUTES.forEach(([from, to], i) => {
    const a = capitalPoint(world, map, from);
    const b = capitalPoint(world, map, to);
    if (!a || !b) return;
    paths.push(`<path class="route" pathLength="1" style="--i:${i}" d="${arcPath(a, b)}"/>`);
    for (const [id, p] of [
      [from, a],
      [to, b],
    ] as const) {
      if (!dots.has(id)) dots.set(id, { x: p[0], y: p[1], order: dots.size });
    }
  });
  const dotHtml = [...dots.values()]
    .map(
      (d) =>
        `<span class="cap" style="left:${r1(d.x)}px;top:${r1(d.y)}px;--d:${((d.order * 0.73) % 3.6).toFixed(2)}s"></span>`,
    )
    .join('');
  host.innerHTML = `<svg class="routes" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${paths.join('')}</svg>${dotHtml}`;
}

/**
 * Fills `host` (a full-screen layer with the `menu-drift` class) with the routes and dots.
 * Redraws after a window resize, without replaying the draw-in.
 */
export function mountMenuFx(host: HTMLElement, world: WorldData, map: MapProjector) {
  render(host, world, map);
  let raf = 0;
  const onResize = () => {
    cancelAnimationFrame(raf);
    // The map re-fits its camera on the next frame after a resize, so wait two frames.
    raf = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!host.isConnected) {
          window.removeEventListener('resize', onResize);
          return;
        }
        host.classList.add('no-intro');
        render(host, world, map);
      }),
    );
  };
  window.addEventListener('resize', onResize);
}
