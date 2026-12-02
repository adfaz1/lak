// Product badges (free app «badges»): rules only, every badge from real data.
//   new         = added to the store within the last N days. Products carry no creation date in the catalogue, so the
//                 app records the day it first saw each product after install; products that existed at install are
//                 never «new» unless the merchant enters their real launch date.
//   best seller = among the top K products by paid units in the last D days (online and in-store orders; cancelled and
//                 fully refunded orders do not count), with at least `bestMin` units.
//   almost gone = sellable stock across options is 1…threshold (unlimited stock never).
//   sale        = a compare-at price above the price.
// One badge per product, in a fixed order: almost gone, best seller, new, sale.
import type { Order } from '../../../merchant/domain';

export type BadgeKind = 'low' | 'best' | 'new' | 'sale';
export const BADGE_ORDER: BadgeKind[] = ['low', 'best', 'new', 'sale'];
export interface BadgeSettings {
  on: Record<BadgeKind, boolean>;
  newDays: number;
  bestTop: number;
  bestDays: number;
  bestMin: number;
  lowAt: number;
  /** Product id → YYYY-MM-DD it was added (seen after install, or entered by the merchant). */
  added: Record<string, string>;
  /** Product ids that already existed when the app was installed (no known date). */
  known: string[];
}
export const BADGE_DEFAULTS: BadgeSettings = { on: { low: true, best: true, new: true, sale: true }, newDays: 30, bestTop: 3, bestDays: 30, bestMin: 2, lowAt: 3, added: {}, known: [] };

export type BadgeError = 'nothing' | 'newDays' | 'bestTop' | 'bestDays' | 'bestMin' | 'lowAt' | 'date';
const between = (n: number, a: number, b: number) => Number.isInteger(n) && n >= a && n <= b;
export function badgeProblems(s: BadgeSettings, today: string): BadgeError[] {
  const out: BadgeError[] = [];
  if (!BADGE_ORDER.some((k) => s.on[k])) out.push('nothing');
  if (!between(s.newDays, 1, 90)) out.push('newDays');
  if (!between(s.bestTop, 1, 20)) out.push('bestTop');
  if (!between(s.bestDays, 7, 365)) out.push('bestDays');
  if (!between(s.bestMin, 1, 1000)) out.push('bestMin');
  if (!between(s.lowAt, 1, 20)) out.push('lowAt');
  if (Object.values(s.added).some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today)) out.push('date');
  return out;
}

const DAY = 86_400_000;
const H = 3_600_000;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/**
 * Products seen for the first time: on the first run (empty `known`) every current product is recorded as known,
 * without a date; later, an id neither known nor dated gets today's date. Returns null when nothing changes.
 */
export function stampNew(s: Pick<BadgeSettings, 'added' | 'known'>, ids: string[], today: string): Pick<BadgeSettings, 'added' | 'known'> | null {
  if (!s.known.length && !Object.keys(s.added).length) return ids.length ? { added: {}, known: [...ids] } : null;
  const fresh = ids.filter((id) => !s.known.includes(id) && !s.added[id]);
  return fresh.length ? { known: s.known, added: { ...s.added, ...Object.fromEntries(fresh.map((id) => [id, today])) } } : null;
}

/** Paid units per product id over the window, from merchant orders (SKUs mapped to products). */
export function unitsSold(orders: Order[], skuToProduct: Map<string, string>, days: number, now: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const o of orders) {
    if (o.cancelled || (o.pay !== 'paid' && o.pay !== 'partially_refunded')) continue;
    const at = o.placedAt ?? now - o.hoursAgo * H;
    if (at > now || now - at > days * DAY) continue;
    for (const i of o.items) {
      const id = skuToProduct.get(i.sku);
      if (id && i.unit > 0) out.set(id, (out.get(id) ?? 0) + i.qty);
    }
  }
  return out;
}
/** The best sellers: top K by units with at least `min` units (ties broken by product id for a stable list). */
export function bestSellers(units: Map<string, number>, top: number, min: number): string[] {
  return [...units].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top).map(([id]) => id);
}

export interface BadgeProduct { id: string; compareAt?: number; variants: { price: number; stock: number }[] }
/** The badge a product shows, or null. `best` = ids of the current best sellers. */
export function badgeFor(p: BadgeProduct, s: BadgeSettings, best: string[], today: string): BadgeKind | null {
  const stock = p.variants.reduce((a, v) => a + Math.max(0, v.stock), 0);
  const low = Number.isFinite(stock) && stock > 0 && stock <= s.lowAt;
  const added = s.added[p.id];
  const fresh = !!added && added <= today && daysBetween(added, today) < s.newDays;
  const sale = !!p.compareAt && p.compareAt > Math.min(...p.variants.map((v) => v.price));
  const has: Record<BadgeKind, boolean> = { low, best: best.includes(p.id), new: fresh, sale };
  return BADGE_ORDER.find((k) => s.on[k] && has[k]) ?? null;
}
