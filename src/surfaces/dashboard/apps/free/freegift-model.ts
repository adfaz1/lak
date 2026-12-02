// Free gift with order (free app «freegift»): rules only. When the bag passes the merchant's amount (goods after
// discounts) or holds one of the chosen products, one piece of the gift product is added at no price. It shows as a
// 0-priced line on the order, so its stock is held like any other line when the order is paid. No stock = no gift and
// no promise: the nudge disappears too. A bag where nothing ships gets no physical gift.
import type { L, Order } from '../../../merchant/domain';
import type { Product as MProduct } from '../../../merchant/catalog';

export interface GiftSettings {
  /** The gift: a product and one of its SKUs (the product SKU when it has no options). */
  productId: string;
  sku: string;
  trigger: 'amount' | 'product';
  /** Goods value after discounts (halalas) from which the gift is added. */
  minGoods: number;
  /** Products that bring the gift when trigger = 'product'. */
  triggerIds: string[];
  /** Show «X more for a gift» in the bag and on product pages. */
  nudge: boolean;
}
export const GIFT_DEFAULTS: GiftSettings = { productId: '', sku: '', trigger: 'amount', minGoods: 30_000, triggerIds: [], nudge: true };

export type GiftError = 'gift' | 'min' | 'trigger' | 'self';
export function giftProblems(s: GiftSettings): GiftError[] {
  const out: GiftError[] = [];
  if (!s.productId || !s.sku) out.push('gift');
  if (s.trigger === 'amount' && (!Number.isInteger(s.minGoods) || s.minGoods < 100)) out.push('min');
  if (s.trigger === 'product' && !s.triggerIds.length) out.push('trigger');
  if (s.trigger === 'product' && s.productId && s.triggerIds.length === 1 && s.triggerIds[0] === s.productId) out.push('self');
  return out;
}

/** The gift's SKU choices: each option of the product, or the product itself. */
export const giftSkus = (p: Pick<MProduct, 'sku' | 'variants' | 'name'>): { sku: string; label: L }[] =>
  p.variants.length ? p.variants.map((v) => ({ sku: v.sku, label: { ar: [v.color, v.size].filter(Boolean).join(' · ') || v.sku, en: [v.color, v.size].filter(Boolean).join(' · ') || v.sku } })) : [{ sku: p.sku, label: p.name }];

export interface GiftBagLine { productId: string; sku?: string; qty: number; ships?: boolean; gift?: boolean }
export type GiftState =
  | { kind: 'earned' }
  | { kind: 'progress'; left: number }
  /** Would be earned, but no stock is free for it. */
  | { kind: 'out' }
  /** Nothing to show (empty bag, nothing ships, product trigger not in the bag). */
  | { kind: 'none' };

/**
 * Where the bag stands. `free` = sellable stock of the gift SKU; pieces of it bought in the same bag are taken first.
 */
export function giftState(lines: GiftBagLine[], goods: number, s: GiftSettings, free: number): GiftState {
  const paid = lines.filter((l) => !l.gift);
  if (!paid.length || !paid.some((l) => l.ships !== false)) return { kind: 'none' };
  const left = free - paid.filter((l) => l.sku === s.sku).reduce((a, l) => a + l.qty, 0);
  const earned = s.trigger === 'amount' ? goods >= s.minGoods : paid.some((l) => s.triggerIds.includes(l.productId));
  if (earned) return left >= 1 ? { kind: 'earned' } : { kind: 'out' };
  if (s.trigger === 'amount' && left >= 1) return { kind: 'progress', left: s.minGoods - goods };
  return { kind: 'none' };
}

/** The 0-priced line added to the bag and the order. Its id ends in «~gift» so it never merges with a bought piece. */
export function giftLine(p: Pick<MProduct, 'id' | 'name' | 'weight'>, sku: string, cat: string): { vid: string; productId: string; cat: string; qty: number; unit: number; amount: number; sku: string; weight?: number; gift: true; name: L } {
  return { vid: `${p.id}~${sku}~gift`, productId: p.id, cat, qty: 1, unit: 0, amount: 0, sku, ...(p.weight ? { weight: p.weight } : {}), gift: true, name: p.name };
}

/** How a gift line is labelled on the merchant's order (storefront/bridge.ts syncOrder). */
export const GIFT_LABEL: L = { ar: 'هدية مجانية', en: 'Free gift' };

/** Gifts really handed out: 0-priced lines of the gift SKU on paid, not cancelled orders. */
export function giftsGiven(orders: Order[], sku: string): { orders: number; pieces: number } {
  let n = 0, pieces = 0;
  for (const o of orders) {
    if (o.cancelled || (o.pay !== 'paid' && o.pay !== 'partially_refunded')) continue;
    const g = o.items.filter((i) => i.sku === sku && i.unit === 0 && i.variant?.en === GIFT_LABEL.en);
    if (g.length) { n++; pieces += g.reduce((a, i) => a + i.qty, 0); }
  }
  return { orders: n, pieces };
}
