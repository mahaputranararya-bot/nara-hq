// Number/text formatting for the UI.

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** 283487931 -> "283.5 million" */
export function formatPopulation(n: number | null): string {
  if (n === null || n === undefined) return 'No data';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} million`;
  if (n >= 1e3) return `${Math.round(n / 1e3).toLocaleString('en-US')} thousand`;
  return Math.round(n).toLocaleString('en-US');
}

/** US dollars: 1.396e12 -> "$1.40 trillion" */
export function formatUsd(n: number | null): string {
  if (n === null || n === undefined) return 'No data';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)} trillion`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(n >= 1e11 ? 0 : 1)} billion`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)} million`;
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/** Short money for lists: "$1.4T", "$801B", "$12.0B" */
export function formatUsdShort(n: number | null): string {
  if (n === null || n === undefined) return '—';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e11) return `$${Math.round(n / 1e9)}B`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  return `$${Math.round(n / 1e6)}M`;
}

export function formatPct(n: number | null, digits = 1): string {
  if (n === null || n === undefined) return 'No data';
  return `${n.toFixed(digits)}%`;
}

export function formatArea(km2: number): string {
  return `${Math.round(km2).toLocaleString('en-US')} km²`;
}

export function formatInt(n: number | null): string {
  if (n === null || n === undefined) return 'No data';
  return Math.round(n).toLocaleString('en-US');
}
