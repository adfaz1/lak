// Size advisor (free app «fitfinder»): rules only. It reads the merchant's own size chart for the product's category
// (Products → Options → Size charts, catalog-extras) and the shopper's measurements for the rows the merchant chose
// (e.g. chest). For each measurement it finds the chart size that covers it; the suggestion is the largest of those
// (a garment must fit every measurement). Between two sizes the merchant decides: larger (default) or smaller.
// It is always presented as an estimate; outside the chart it says so instead of guessing.
import type { SizeChart } from '../../../merchant/catalog-extras';

export interface FitSettings {
  /** Chart rows (English label, lower case) the advisor asks for; [] = the first row of each chart. */
  rows: string[];
  between: 'larger' | 'smaller';
  /** Also show the full chart under the result. */
  showChart: boolean;
}
export const FIT_DEFAULTS: FitSettings = { rows: [], between: 'larger', showChart: true };

export function fitProblems(_s: FitSettings): never[] { return []; }

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[٫,]/g, '.').trim();
/** A chart cell as a range: "88-92" → [88, 92], "138" → [138, 138]; null when empty or unreadable. */
export function rangeOf(v: string): [number, number] | null {
  const m = digits(v).replace('–', '-').match(/^(\d{1,3}(?:\.\d)?)\s*(?:-\s*(\d{1,3}(?:\.\d)?))?$/);
  if (!m) return null;
  const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
  return a <= b ? [a, b] : [b, a];
}
/** A typed measurement (Arabic digits accepted), or NaN. */
export const measure = (s: string) => { const t = digits(s); return /^\d{1,3}(\.\d+)?$/.test(t) ? Number(t) : Number.NaN; };

/** The rows the advisor asks for in this chart. */
export function askedRows(chart: Pick<SizeChart, 'rows'>, s: Pick<FitSettings, 'rows'>): number[] {
  const want = chart.rows.map((r, i) => ({ i, k: r.label.en.trim().toLowerCase() })).filter((r) => s.rows.includes(r.k)).map((r) => r.i);
  return want.length ? want : chart.rows.length ? [0] : [];
}

export type RowFit = { size: number; between?: [number, number] } | 'below' | 'above' | 'nodata';
/** Which size index fits one measurement in one chart row. */
export function fitRow(values: string[], x: number, between: FitSettings['between']): RowFit {
  const rs = values.map(rangeOf);
  const known = rs.map((r, i) => (r ? { i, r } : null)).filter(Boolean) as { i: number; r: [number, number] }[];
  if (!known.length) return 'nodata';
  const hit = known.find((k) => x >= k.r[0] && x <= k.r[1]);
  if (hit) return { size: hit.i };
  if (x < known[0].r[0]) return 'below';
  if (x > known[known.length - 1].r[1]) return 'above';
  // Between two sizes (e.g. 94 between 88-92 and 96-100, or 140 between 138 and 142).
  const lo = [...known].reverse().find((k) => k.r[1] < x)!;
  const hi = known.find((k) => k.r[0] > x)!;
  return { size: between === 'larger' ? hi.i : lo.i, between: [lo.i, hi.i] };
}

export type FitResult =
  | { kind: 'size'; size: string; between: boolean }
  | { kind: 'outside'; side: 'below' | 'above' }
  | { kind: 'incomplete' };
/** Suggest a size from the shopper's measurements (by row index). Missing or invalid input = incomplete. */
export function suggest(chart: Pick<SizeChart, 'rows' | 'sizes'>, input: Record<number, number>, s: Pick<FitSettings, 'rows' | 'between'>): FitResult {
  const rows = askedRows(chart, s);
  if (!rows.length || rows.some((i) => !Number.isFinite(input[i]) || input[i] <= 0)) return { kind: 'incomplete' };
  let best = -1, between = false;
  for (const i of rows) {
    const f = fitRow(chart.rows[i].values, input[i], s.between);
    if (f === 'nodata') continue;
    if (f === 'below' || f === 'above') return { kind: 'outside', side: f };
    if (f.size > best) { best = f.size; between = !!f.between; } else if (f.size === best && f.between) between = true;
  }
  return best < 0 ? { kind: 'incomplete' } : { kind: 'size', size: chart.sizes[best], between };
}

/** Distinct row labels across the merchant's active charts (for the settings screen). */
export function chartRowKeys(charts: Pick<SizeChart, 'rows' | 'active'>[]): { key: string; label: { ar: string; en: string } }[] {
  const seen = new Map<string, { ar: string; en: string }>();
  for (const c of charts) if (c.active) for (const r of c.rows) { const k = r.label.en.trim().toLowerCase(); if (k && !seen.has(k)) seen.set(k, r.label); }
  return [...seen].map(([key, label]) => ({ key, label }));
}
