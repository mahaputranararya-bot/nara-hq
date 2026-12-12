// Map modes: colour every province by a number from the simulation (design: Stage 2 map modes).
// The colours go to MapView.setProvinceColours(); 'political' means the normal owner colours.

import { BUILDING_RULES, INFRA_KINDS, type GameState, type InfraKind } from '../sim';

export type MapMode = 'political' | 'gdp' | 'density' | 'infra' | 'projects' | 'military' | 'diplomacy' | 'naval' | 'resources';

export const MAP_MODES: { id: MapMode; name: string; short: string }[] = [
  { id: 'political', name: 'Political', short: 'Political' },
  { id: 'gdp', name: 'GDP per person (US$)', short: 'GDP / person' },
  { id: 'density', name: 'Population density (people per km²)', short: 'Density' },
  { id: 'infra', name: 'Infrastructure: average or one kind (0–10, estimated), or the worst condition', short: 'Infrastructure' },
  { id: 'projects', name: 'Your buildings: under construction and open', short: 'Buildings' },
  { id: 'military', name: 'Military: who holds what, fronts and battles', short: 'Military' },
  { id: 'diplomacy', name: 'Diplomacy: relations with you, allies, sanctions and trade deals', short: 'Diplomacy' },
  { id: 'naval', name: 'Sea & air: naval supremacy in each sea zone (coasts) and your air share over countries at war', short: 'Sea & air' },
  { id: 'resources', name: 'Resources: oil and gas fields, mines and farm belts as icons (click one for details), and your biggest trade routes', short: 'Resources' },
];

/** Navy -> teal -> green -> gold ramp (fits the game's navy and gold look). */
const RAMP = [0x1d2b4f, 0x24577a, 0x2f8a8a, 0x6fb27a, 0xc9c46a, 0xf2d27c];

function lerp(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
  return (r << 16) | (g << 8) | bl;
}

export function rampColour(t: number): number {
  const x = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  return lerp(RAMP[i], RAMP[i + 1], x - i);
}

export const RAMP_CSS = `linear-gradient(90deg, ${RAMP.map((c) => '#' + c.toString(16).padStart(6, '0')).join(', ')})`;

interface Scale {
  min: number;
  max: number;
  log: boolean;
  fmt: (v: number) => string;
}

const SCALES: Record<Exclude<MapMode, 'political' | 'projects' | 'military' | 'diplomacy' | 'naval' | 'resources'>, Scale> = {
  gdp: { min: 500, max: 80000, log: true, fmt: (v) => (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${Math.round(v)}`) },
  density: { min: 2, max: 2000, log: true, fmt: (v) => `${Math.round(v).toLocaleString('en-US')}` },
  infra: { min: 1, max: 10, log: false, fmt: (v) => v.toFixed(0) },
};

/** Rework 3b: what the Infrastructure map mode shows (average, one of the five kinds, or the worst condition). */
export type InfraView = 'all' | InfraKind | 'cond';
export const INFRA_VIEWS: { id: InfraView; name: string; short: string }[] = [
  { id: 'all', name: 'Average of the five kinds (with condition)', short: 'Average' },
  ...INFRA_KINDS.map((k) => ({ id: k as InfraView, name: `${BUILDING_RULES.kindNames[k]}: level × condition`, short: BUILDING_RULES.kindNames[k] })),
  { id: 'cond', name: 'Condition: the worst of the five kinds (orange below 60%)', short: 'Condition' },
];
let infraView: InfraView = 'all';
export function getInfraView(): InfraView {
  return infraView;
}
export function setInfraView(v: InfraView): void {
  infraView = v;
}
/** Below 60% condition a province shows orange (design v0.3 §2.4). */
export const COND_ORANGE = 0.6;
export const COND_COLOUR = 0xe0873a;
const COND_SCALE: Scale = { min: 0.2, max: 1, log: false, fmt: (v) => `${Math.round(v * 100)}%` };
const KIND_SCALE: Scale = { min: 0, max: 10, log: false, fmt: (v) => v.toFixed(0) };
function scaleFor(mode: keyof typeof SCALES): Scale {
  if (mode !== 'infra' || infraView === 'all') return SCALES[mode];
  return infraView === 'cond' ? COND_SCALE : KIND_SCALE;
}

export function provinceValue(state: GameState, mode: MapMode, i: number): number | null {
  const pe = state.provinces[i]?.econ;
  if (!pe) return null;
  if (mode === 'gdp') return pe.pop > 0 ? pe.gdp / pe.pop : null;
  if (mode === 'density') return pe.areaKm2 > 0 ? pe.pop / pe.areaKm2 : null;
  if (mode === 'infra') {
    if (infraView === 'all') return pe.infra;
    if (infraView === 'cond') return Math.min(...INFRA_KINDS.map((k) => pe.cond[k]));
    return pe.kinds[infraView] * pe.cond[infraView];
  }
  return null;
}

export function formatModeValue(mode: MapMode, v: number): string {
  if (mode === 'gdp') return `$${Math.round(v).toLocaleString('en-US')} per person`;
  if (mode === 'density') return `${v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US')} people per km²`;
  if (mode === 'infra') {
    if (infraView === 'all') return `Infrastructure ${v.toFixed(1)} / 10 (estimated)`;
    if (infraView === 'cond') return `Worst condition ${Math.round(v * 100)}%${v < 0.6 ? ' (needs maintenance money)' : ''}`;
    return `${BUILDING_RULES.kindNames[infraView]} ${v.toFixed(1)} / 10 (level × condition)`;
  }
  return '';
}

/** Legend for the mode: gradient end labels, or the categories for the projects mode. */
export function legendFor(mode: MapMode): { lo: string; hi: string } | null {
  if (mode === 'political' || mode === 'projects' || mode === 'military' || mode === 'diplomacy' || mode === 'naval' || mode === 'resources') return null;
  const s = scaleFor(mode);
  return { lo: s.fmt(s.min), hi: s.fmt(s.max) + (mode === 'infra' ? '' : '+') };
}

export const PROJECT_COLOURS = { building: 0xe7c26d, open: 0x5fbf8a, own: 0x3b5570, other: 0x2a323c };

/** Colours for every province (null = no data, neutral grey). Null overall = political map. */
export function modeColours(state: GameState, mode: MapMode, player: string): (number | null)[] | null {
  if (mode === 'political' || mode === 'military' || mode === 'diplomacy' || mode === 'naval' || mode === 'resources') return null; // see ui/military.ts, ui/diplomacy.ts, ui/trade.ts
  const n = state.provinces.length;
  const out: (number | null)[] = new Array(n).fill(null);
  if (mode === 'projects') {
    for (let i = 0; i < n; i++) out[i] = state.provinces[i].owner === player ? PROJECT_COLOURS.own : PROJECT_COLOURS.other;
    for (const p of state.projects) {
      if (p.country !== player || p.status === 'cancelled') continue;
      if (p.status === 'building') out[p.province] = PROJECT_COLOURS.building;
      else if (out[p.province] !== PROJECT_COLOURS.building) out[p.province] = PROJECT_COLOURS.open;
    }
    return out;
  }
  const s = scaleFor(mode);
  const lo = s.log ? Math.log(s.min) : s.min;
  const hi = s.log ? Math.log(s.max) : s.max;
  for (let i = 0; i < n; i++) {
    const v = provinceValue(state, mode, i);
    if (v === null || !Number.isFinite(v)) continue;
    const x = s.log ? Math.log(Math.max(v, 1e-6)) : v;
    out[i] = mode === 'infra' && infraView === 'cond' && v < COND_ORANGE ? COND_COLOUR : rampColour((x - lo) / (hi - lo));
  }
  return out;
}
