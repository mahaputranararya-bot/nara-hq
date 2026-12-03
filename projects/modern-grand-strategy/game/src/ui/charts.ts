// Small SVG line charts for the economy panel (no chart library).

import { escapeHtml } from './format';

export interface Series {
  name: string;
  colour: string;
  values: number[];
}

export interface ChartOptions {
  width?: number;
  height?: number;
  /** Month index of each point (0 = January 2025). */
  t: number[];
  /** Formats an axis value; `digits` = decimals that make the labels differ (use decimalsFor() after scaling). */
  fmt: (v: number, digits: number, step: number) => string;
  /** Draw a dashed line at this value (e.g. 0 for growth). */
  zero?: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthLabel(mi: number): string {
  return `${MONTHS[((mi % 12) + 12) % 12]} ${2025 + Math.floor(mi / 12)}`;
}

/** Decimals needed so axis labels `step` apart look different. */
export function decimalsFor(step: number): number {
  return step > 0 ? Math.max(0, Math.min(3, Math.ceil(-Math.log10(step)) + 1)) : 1;
}

export function lineChartSvg(series: Series[], o: ChartOptions): string {
  const W = o.width ?? 380;
  const H = o.height ?? 120;
  const padL = 44;
  const padR = 8;
  const padT = 8;
  const padB = 18;
  const n = o.t.length;
  const all = series.flatMap((s) => s.values).filter(Number.isFinite);
  if (n === 0 || all.length === 0) return `<div class="chart-empty">The chart fills in as months pass.</div>`;
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (o.zero) {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  if (hi - lo < 1e-9) {
    const pad = Math.abs(hi) * 0.05 || 1;
    lo -= pad;
    hi += pad;
  } else {
    const pad = (hi - lo) * 0.08;
    lo -= pad;
    hi += pad;
  }
  const step = (hi - lo) / 2;
  const digits = decimalsFor(step);
  const x = (i: number) => padL + (n === 1 ? (W - padL - padR) / 2 : (i / (n - 1)) * (W - padL - padR));
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const grid = [hi, (hi + lo) / 2, lo]
    .map(
      (v) =>
        `<line x1="${padL}" x2="${W - padR}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="ch-grid"/>` +
        `<text x="${padL - 5}" y="${(y(v) + 3.5).toFixed(1)}" class="ch-axis" text-anchor="end">${escapeHtml(o.fmt(v, digits, step))}</text>`,
    )
    .join('');
  const zero = o.zero && lo < 0 && hi > 0 ? `<line x1="${padL}" x2="${W - padR}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" class="ch-zero"/>` : '';
  const lines = series
    .map((s) => {
      if (n === 1) return `<circle cx="${x(0)}" cy="${y(s.values[0]).toFixed(1)}" r="3" fill="${s.colour}"/>`;
      const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
      return `<path d="${d}" fill="none" stroke="${s.colour}" stroke-width="${series.length > 1 ? 1.6 : 2}" stroke-linejoin="round"/>`;
    })
    .join('');
  const xl = `<text x="${padL}" y="${H - 4}" class="ch-axis">${monthLabel(o.t[0])}</text>` + (n > 1 ? `<text x="${W - padR}" y="${H - 4}" class="ch-axis" text-anchor="end">${monthLabel(o.t[n - 1])}</text>` : '');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img">${grid}${zero}${lines}${xl}</svg>`;
}
