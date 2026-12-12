// Rework 5c: resource site icons (design v0.3 §3.1). One glyph per resource on a coloured disc: an oil drop,
// a gas flame, a coal lump, a pick (iron), a crystal (minerals) and a grain sheaf (farmland).
// The same shapes are drawn on the map (PixiJS Graphics) and in the legend and panels (SVG), on a 24 × 24 grid.

import { Graphics } from 'pixi.js';

/** Glyph outlines on a 24 × 24 grid (SVG path syntax, only M/L/C/Z so both renderers agree). */
export const SITE_GLYPHS: Record<string, string[]> = {
  oil: ['M12 3.5 C12 3.5 6 10.5 6 14.6 C6 18 8.7 20.6 12 20.6 C15.3 20.6 18 18 18 14.6 C18 10.5 12 3.5 12 3.5 Z'],
  gas: ['M12.6 3 C13.4 7.4 18 9.6 18 14.6 C18 18.2 15.3 20.8 12 20.8 C8.7 20.8 6 18.2 6 14.8 C6 11.8 7.8 10 9.4 8.4 C9.6 10.6 10.6 12 12 12.4 C12.9 9.4 12.9 6.4 12.6 3 Z'],
  coal: ['M5 15.5 L7.6 8.4 L13.6 5.6 L19 9.6 L18.4 16.8 L11.2 19.6 Z'],
  iron: ['M3.8 10.2 C8 4.6 16 4.6 20.2 10.2 L19.2 11.2 C15.6 7.8 8.4 7.8 4.8 11.2 Z', 'M10.8 7.4 L13.2 7.4 L13.2 20.4 L10.8 20.4 Z'],
  minerals: ['M8 4.6 L16 4.6 L19.6 9.6 L12 20.4 L4.4 9.6 Z'],
  food: [
    'M11.2 9.5 L12.8 9.5 L12.8 21 L11.2 21 Z',
    'M12 2.6 L14 5.8 L12 9 L10 5.8 Z',
    'M7.4 6 L9.8 8.4 L9.2 12.2 L6.8 9.8 Z',
    'M16.6 6 L17.2 9.8 L14.8 12.2 L14.2 8.4 Z',
    'M7.2 12.4 L10.6 13.4 L11 16 L7.8 15 Z',
    'M16.8 12.4 L16.2 15 L13 16 L13.4 13.4 Z',
  ],
  chips: ['M7 7 L17 7 L17 17 L7 17 Z'],
};

/** Glyph colour on each disc: dark on light discs, white otherwise. */
export function glyphColour(res: string): number {
  return res === 'food' || res === 'oil' || res === 'minerals' ? 0x14202c : 0xffffff;
}

/** Draws one SVG path (M/L/C/Z) into a Graphics, scaled and offset. */
function drawPath(g: Graphics, d: string, s: number, ox: number, oy: number) {
  const t = d.match(/[MLCZ]|-?\d*\.?\d+/g) ?? [];
  let k = 0;
  const n = () => Number(t[k++]);
  while (k < t.length) {
    const c = t[k++];
    if (c === 'M') g.moveTo(ox + n() * s, oy + n() * s);
    else if (c === 'L') g.lineTo(ox + n() * s, oy + n() * s);
    else if (c === 'C') {
      const a = [n(), n(), n(), n(), n(), n()];
      g.bezierCurveTo(ox + a[0] * s, oy + a[1] * s, ox + a[2] * s, oy + a[3] * s, ox + a[4] * s, oy + a[5] * s);
    } else if (c === 'Z') g.closePath();
  }
}

/**
 * Builds the icon (disc + glyph) in a Graphics of size `px` × `px`. `own` adds a gold ring (the player's sites).
 * The disc fills the middle; the ring sits at the edge.
 */
export function siteIconGraphics(res: string, colour: number, own: boolean, px: number): Graphics {
  const g = new Graphics();
  const c = px / 2;
  const R = px / 2 - (own ? 3 : 1.5);
  if (own) g.circle(c, c, px / 2 - 0.8).fill({ color: 0xffe08a });
  g.circle(c, c, R).fill({ color: colour }).stroke({ width: Math.max(1, px / 22), color: 0x0b1622 });
  const s = (R * 1.5) / 24;
  const o = c - 12 * s;
  for (const d of SITE_GLYPHS[res] ?? []) {
    drawPath(g, d, s, o, o);
    g.fill({ color: glyphColour(res) });
  }
  return g;
}

/** A plain ring (selected site). */
export function siteRingGraphics(px: number): Graphics {
  return new Graphics().circle(px / 2, px / 2, px / 2 - 2).stroke({ width: 3, color: 0xffffff });
}

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** Same icon as inline SVG (legend, panels). */
export function siteIconSvg(res: string, colour: number, size = 16, own = false): string {
  const glyph = (SITE_GLYPHS[res] ?? []).map((d) => `<path d="${d}" transform="translate(3.6 3.6) scale(0.7)" fill="${hex(glyphColour(res))}"/>`).join('');
  return `<svg class="site-ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${own ? '<circle cx="12" cy="12" r="11.6" fill="#ffe08a"/>' : ''}<circle cx="12" cy="12" r="${own ? 9.6 : 11}" fill="${hex(colour)}" stroke="#0b1622" stroke-width="1.2"/>${glyph}</svg>`;
}
