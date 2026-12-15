// «حملة» pure helpers: deals ranked by their real discount, discount bands, savings, and the campaign's phase from the
// dates the merchant set (Riyadh days, inclusive). No date = no countdown; nothing here invents urgency.

export interface DealLike { id: string; compareAt?: number; rank?: number; variants: { price: number; stock: number }[] }

export const fromPriceOf = (p: DealLike) => Math.min(...p.variants.map((v) => v.price));
export const inStockOf = (p: DealLike) => p.variants.some((v) => v.stock > 0);

/** Whole percent off the compare-at price (the same rule as the store kit), or null. */
export function pctOff(p: DealLike): number | null {
  const from = fromPriceOf(p);
  return p.compareAt && p.compareAt > from ? Math.round((1 - from / p.compareAt) * 100) : null;
}

/** Discounted products, biggest real discount first; in stock before sold out; then the merchant's rank. */
export function rankDeals<T extends DealLike>(products: T[]): T[] {
  return products.filter((p) => pctOff(p) !== null)
    .map((p, i) => ({ p, i, pct: pctOff(p) ?? 0, out: !inStockOf(p) }))
    .sort((a, b) => Number(a.out) - Number(b.out) || b.pct - a.pct || (a.p.rank ?? a.i) - (b.p.rank ?? b.i) || a.i - b.i)
    .map((x) => x.p);
}

/** The biggest real discount among in-stock products, or null. */
export function topDiscount(products: DealLike[]): number | null {
  const all = products.filter(inStockOf).map(pctOff).filter((x): x is number => x !== null);
  return all.length ? Math.max(...all) : null;
}

/** Discount bands that actually change the list (each one strictly smaller than the band before it, never empty). */
export function bands(products: DealLike[], steps = [50, 30, 20, 10]): { min: number; count: number }[] {
  const pcts = products.map(pctOff).filter((x): x is number => x !== null);
  const out: { min: number; count: number }[] = [];
  let last = 0;
  for (const min of [...steps].sort((a, b) => b - a)) {
    const count = pcts.filter((x) => x >= min).length;
    if (count > last && count < pcts.length) { out.push({ min, count }); last = count; }
  }
  return out;
}

/** Halalas saved on the cheapest option ("up to" when the price ranges), or null. */
export function savings(p: DealLike): { amount: number; upTo: boolean } | null {
  const from = fromPriceOf(p);
  if (!p.compareAt || p.compareAt <= from) return null;
  return { amount: p.compareAt - from, upTo: new Set(p.variants.map((v) => v.price)).size > 1 };
}

/* ───────────── Campaign dates ───────────── */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Start of a Riyadh day (UTC+3, no daylight saving), or null when the text is not yyyy-mm-dd. */
export const startOfDay = (d?: string): number | null => (d && DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00+03:00`)) ? Date.parse(`${d}T00:00:00+03:00`) : null);
/** The last millisecond of a Riyadh day (the end date is inclusive). */
export const endOfDay = (d?: string): number | null => { const s = startOfDay(d); return s === null ? null : s + 86_400_000 - 1; };

export type Phase = 'none' | 'upcoming' | 'live' | 'soon' | 'ended';
export const SOON_MS = 48 * 3_600_000;

/**
 * Where the campaign stands. `none`: no valid end date, so no countdown at all. `soon`: the real end is within 48
 * hours. `upcoming`: the start date is still ahead. `ended`: the end has passed.
 */
export function phaseOf(sec: { start?: string; end?: string }, now: number): { phase: Phase; target: number | null } {
  const end = endOfDay(sec.end);
  if (end === null) return { phase: 'none', target: null };
  const start = startOfDay(sec.start);
  if (now > end) return { phase: 'ended', target: end };
  if (start !== null && start <= end && now < start) return { phase: 'upcoming', target: start };
  return { phase: end - now <= SOON_MS ? 'soon' : 'live', target: end };
}

/** Days, hours, minutes and seconds left (never negative). */
export function split(ms: number): { d: number; h: number; m: number; s: number } {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}

/** Columns for `n` tiles (at most `max`) that never strand one tile on the last row (divisor first, else fullest last row). */
export function fitColumns(n: number, max: number, min = 2): number {
  if (n <= max) return Math.max(1, n);
  const opts = Array.from({ length: max - min + 1 }, (_, i) => max - i);
  const score = (c: number) => (n % c === 1 ? -1 : (n % c) / c);
  return opts.find((c) => n % c === 0) ?? opts.reduce((a, c) => (score(c) > score(a) ? c : a));
}
