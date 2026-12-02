// Buy more, save more (free app «volume»): rules only. Quantity tiers per product (every option of the same product
// counts together): from N pieces, P% off those pieces. The discount is applied to the bag and checkout totals through
// storefront/bridge.ts (`appDeals`), so the order records the price the shopper really paid. With a coupon, the
// merchant chooses: the shopper gets the larger of the two, or both.
import type { Order } from '../../../merchant/domain';
import type { Product as MProduct } from '../../../merchant/catalog';

export interface VolumeTier { qty: number; pct: number }
export interface VolumeSettings {
  /** Ascending by quantity; each tier gives a larger percentage than the one before. */
  tiers: VolumeTier[];
  scope: 'all' | 'products';
  /** Product ids when scope = 'products'. */
  productIds: string[];
  /** With a coupon: 'best' = the larger discount only, 'both' = both add up. */
  combine: 'best' | 'both';
  /** Show the «more for less» table on product pages. */
  table: boolean;
}
export const VOLUME_DEFAULTS: VolumeSettings = { tiers: [{ qty: 2, pct: 5 }, { qty: 3, pct: 10 }], scope: 'all', productIds: [], combine: 'best', table: true };
export const MAX_TIERS = 4;
export const MAX_PCT = 50;

export type VolumeError = 'tiers' | 'qty' | 'pct' | 'order' | 'products';
export function volumeProblems(s: VolumeSettings): VolumeError[] {
  const out: VolumeError[] = [];
  if (!s.tiers.length || s.tiers.length > MAX_TIERS) out.push('tiers');
  if (s.tiers.some((t) => !Number.isInteger(t.qty) || t.qty < 2 || t.qty > 10)) out.push('qty');
  if (s.tiers.some((t) => !Number.isInteger(t.pct) || t.pct < 1 || t.pct > MAX_PCT)) out.push('pct');
  if (s.tiers.some((t, i) => i > 0 && (t.qty <= s.tiers[i - 1].qty || t.pct <= s.tiers[i - 1].pct))) out.push('order');
  if (s.scope === 'products' && !s.productIds.length) out.push('products');
  return out;
}

export const appliesTo = (s: Pick<VolumeSettings, 'scope' | 'productIds'>, productId: string) => s.scope === 'all' || s.productIds.includes(productId);

/** The tier reached by a quantity (the highest one at or below it), or null. */
export function tierFor(tiers: VolumeTier[], qty: number): VolumeTier | null {
  let hit: VolumeTier | null = null;
  for (const t of tiers) if (qty >= t.qty && (!hit || t.qty > hit.qty)) hit = t;
  return hit;
}

export interface VolumeLine { productId: string; qty: number; amount: number; gift?: boolean }
export interface VolumeApplied { productId: string; qty: number; pct: number; off: number }
/** Discount per product in the bag (gift lines and products outside the scope are left out), in halalas. */
export function volumeDiscount(lines: VolumeLine[], s: VolumeSettings): { total: number; by: VolumeApplied[] } {
  const groups = new Map<string, { qty: number; amount: number }>();
  for (const l of lines) {
    if (l.gift || l.amount <= 0 || !appliesTo(s, l.productId)) continue;
    const g = groups.get(l.productId) ?? { qty: 0, amount: 0 };
    groups.set(l.productId, { qty: g.qty + l.qty, amount: g.amount + l.amount });
  }
  const by: VolumeApplied[] = [];
  for (const [productId, g] of groups) {
    const t = tierFor(s.tiers, g.qty);
    if (t) by.push({ productId, qty: g.qty, pct: t.pct, off: Math.round((g.amount * t.pct) / 100) });
  }
  return { total: by.reduce((a, b) => a + b.off, 0), by };
}

/** The next tier after a quantity: how many more pieces for which percentage (product page nudge). */
export function nextTier(tiers: VolumeTier[], qty: number): { more: number; pct: number } | null {
  const t = tiers.find((x) => x.qty > qty);
  return t ? { more: t.qty - qty, pct: t.pct } : null;
}

/**
 * Coupon and volume discount together. A coupon that only gives free delivery (no amount) always stays. Otherwise
 * 'best' keeps the larger amount (the coupon wins a tie) and 'both' adds them up to the goods value.
 */
export function combine(coupon: number, volume: number, mode: VolumeSettings['combine'], subtotal: number): { discount: number; useCoupon: boolean; volume: number } {
  if (mode === 'both' || coupon === 0) return { discount: Math.min(subtotal, coupon + volume), useCoupon: true, volume: Math.min(volume, subtotal) };
  return volume > coupon ? { discount: Math.min(subtotal, volume), useCoupon: false, volume: Math.min(volume, subtotal) } : { discount: coupon, useCoupon: true, volume: 0 };
}

/** Per-piece price at each tier for a product page table: [qty, pct, unit after discount]. */
export const tierTable = (tiers: VolumeTier[], unit: number) => [{ qty: 1, pct: 0, unit }, ...tiers.map((t) => ({ qty: t.qty, pct: t.pct, unit: Math.round(unit * (100 - t.pct) / 100) }))];

/**
 * Real paid online orders that reached a tier for some product, and the pieces sold in those groups. Measured from
 * the order book with today's tiers (an order placed before the app gave no discount, so this is reach, not cost).
 */
export function tierReach(orders: Order[], products: MProduct[], s: VolumeSettings): { orders: number; reached: number; pieces: number } {
  const bySku = new Map<string, string>();
  for (const p of products) { bySku.set(p.sku, p.id); for (const v of p.variants) bySku.set(v.sku, p.id); }
  let all = 0, reached = 0, pieces = 0;
  for (const o of orders) {
    if (o.channel !== 'online' || o.cancelled || (o.pay !== 'paid' && o.pay !== 'partially_refunded')) continue;
    all++;
    const qty = new Map<string, number>();
    for (const i of o.items) { const id = bySku.get(i.sku); if (id && i.unit > 0 && appliesTo(s, id)) qty.set(id, (qty.get(id) ?? 0) + i.qty); }
    const hit = [...qty.values()].filter((q) => tierFor(s.tiers, q));
    if (hit.length) { reached++; pieces += hit.reduce((a, b) => a + b, 0); }
  }
  return { orders: all, reached, pieces };
}
