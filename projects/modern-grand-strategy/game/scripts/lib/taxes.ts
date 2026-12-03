// Headline tax rates (data pipeline only).
//
// Sources, in order of preference:
//   1. OECD Corporate Tax Statistics (combined statutory corporate rate) and OECD Tax Database
//      (top statutory personal income tax rate), via the OECD SDMX API. CC BY 4.0.
//   2. Wikipedia (CC BY-SA 4.0): "Value-added tax" (standard VAT rates) and "List of countries by
//      tax rates", revisions from the game's start date. Used for VAT/sales tax everywhere and to
//      fill gaps in the other two.
// The first percentage in each Wikipedia cell is used, except that a rate marked "standard rate"
// wins. Hand checks live in data/tax-overrides.json.

/** Minimal CSV parser (quotes, commas, newlines inside quotes). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const header = rows.shift() ?? [];
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

export interface RatePoint {
  rate: number;
  year: number;
}

/** OECD SDMX CSV -> ISO3 -> latest value up to `maxYear` for rows matching `filter`. */
export function oecdRates(csv: string, filter: (r: Record<string, string>) => boolean, maxYear: number): Map<string, RatePoint> {
  const out = new Map<string, RatePoint>();
  for (const r of parseCsv(csv)) {
    if (!filter(r)) continue;
    const year = Number(r.TIME_PERIOD);
    const v = Number(r.OBS_VALUE);
    if (!Number.isFinite(v) || r.OBS_VALUE === '' || year > maxYear) continue;
    const prev = out.get(r.REF_AREA);
    if (!prev || year > prev.year) out.set(r.REF_AREA, { rate: v, year });
  }
  return out;
}

export interface WikiTaxRow {
  name: string;
  corporate: number | null;
  incomeLow: number | null;
  incomeTop: number | null;
  vat: number | null;
  raw: { corporate: string; incomeTop: string; vat: string };
}

/** Removes refs, comments and simple templates from a wikitext cell. */
function cleanCell(s: string): string {
  return s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/\{\{\s*nts\s*\|\s*([\d.]+)\s*\}\}/gi, '$1')
    .replace(/\{\{\s*(small|nowrap)\s*\|/gi, '{{')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ; ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** First percentage in a cell; a value followed by "standard" wins. */
export function firstRate(cell: string): number | null {
  const c = cell.replace(/(\d),(\d)/g, '$1.$2');
  const std = /(\d+(?:\.\d+)?)\s*%\s*\{?\{?\s*\(?\s*standard/i.exec(c);
  if (std) return Number(std[1]);
  const m = /(\d+(?:\.\d+)?)\s*%/.exec(c);
  return m ? Number(m[1]) : null;
}

/** Splits a wikitable into rows of [name from a flag template, ...cleaned cells]. */
function flagRows(table: string): { name: string; cells: string[] }[] {
  const out: { name: string; cells: string[] }[] = [];
  for (const block of table.split(/\n\|-[^\n]*/)) {
    const nameM = /\{\{\s*flag(?:country|icon|u)?\s*\|\s*([^}|]+)/i.exec(block);
    if (!nameM) continue;
    // Cells start after the flag template closes (it may carry extra parameters such as name=).
    const tplEnd = block.indexOf('}}', block.indexOf(nameM[0]));
    const body = block.slice(tplEnd >= 0 ? tplEnd + 2 : block.indexOf(nameM[0]) + nameM[0].length);
    const cells: string[] = [];
    let cur: string | null = null;
    for (const line of body.split('\n')) {
      if (/^\s*\|(?!\})/.test(line) && !/^\s*\|-/.test(line)) {
        if (cur !== null) cells.push(cur);
        const parts = line.replace(/^\s*\|/, '').split('||');
        for (let i = 0; i < parts.length - 1; i++) cells.push(parts[i]);
        cur = parts[parts.length - 1];
      } else if (cur !== null) cur += '\n' + line;
    }
    if (cur !== null) cells.push(cur);
    const expanded: string[] = [];
    for (const c of cells) {
      const span = /^\s*colspan\s*=\s*"?(\d)"?\s*\|(.*)$/s.exec(c);
      if (span) for (let i = 0; i < Number(span[1]); i++) expanded.push(span[2]);
      else expanded.push(c.replace(/^\s*(style|align)\s*=\s*"[^"]*"\s*\|/, ''));
    }
    out.push({ name: nameM[1].trim(), cells: expanded.map(cleanCell) });
  }
  return out;
}

/**
 * Standard VAT rates from the "Value-added tax" article (tables under "Examples by continent").
 * Countries in its "VAT-free" table get rate 0 with vatFree = true.
 */
export function parseWikiVatTables(wikitext: string): Map<string, { rate: number | null; vatFree: boolean; raw: string }> {
  const out = new Map<string, { rate: number | null; vatFree: boolean; raw: string }>();
  const start = wikitext.indexOf('==Examples by continent==');
  const end = wikitext.indexOf('==See also==', start);
  const section = wikitext.slice(start, end > 0 ? end : undefined);
  const freeAt = section.indexOf('===VAT-free');
  const tables = [...section.matchAll(/\{\|[\s\S]*?\n\|\}/g)];
  for (const t of tables) {
    const isFree = freeAt >= 0 && (t.index ?? 0) > freeAt;
    for (const { name, cells } of flagRows(t[0])) {
      if (isFree) {
        if (!out.has(name)) out.set(name, { rate: 0, vatFree: true, raw: cells[0] ?? '' });
      } else out.set(name, { rate: firstRate(cells[0] ?? ''), vatFree: false, raw: (cells[0] ?? '').slice(0, 120) });
    }
  }
  return out;
}

/** Parses the main table of "List of countries by tax rates". */
export function parseWikiTaxTable(wikitext: string): WikiTaxRow[] {
  const start = wikitext.indexOf('{| class="wikitable sortable"');
  if (start < 0) throw new Error('tax table not found');
  const end = wikitext.indexOf('\n|}', start);
  return flagRows(wikitext.slice(start, end)).map(({ name, cells }) => {
    const [corp = '', low = '', top = '', vat = ''] = cells;
    return {
      name,
      corporate: firstRate(corp),
      incomeLow: firstRate(low),
      incomeTop: firstRate(top),
      vat: firstRate(vat),
      raw: { corporate: corp.slice(0, 160), incomeTop: top.slice(0, 160), vat: vat.slice(0, 160) },
    };
  });
}
