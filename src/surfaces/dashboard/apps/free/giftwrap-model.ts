// Gift wrap & message (free app «giftwrap»): rules only. The shopper ticks «Gift wrap it» at checkout; the fee the
// merchant sets is added to the order as a taxable service line (sku GIFT-WRAP, storefront/bridge.ts) and the message
// travels on the order's gift note, shown on the order page and printed on the packing slip.
import { total, type Order } from '../../../merchant/domain';

export interface WrapSettings {
  /** Fee in halalas, VAT included; 0 = free wrapping. */
  fee: number;
  /** Longest gift message the shopper may write. */
  maxChars: number;
  /** Short line under the option at checkout (paper, ribbon…); optional. */
  note: string;
}
export const WRAP_DEFAULTS: WrapSettings = { fee: 1500, maxChars: 150, note: '' };
export const GIFT_WRAP_SKU = 'GIFT-WRAP';
export const WRAP_MAX_FEE = 50_000;

export type WrapError = 'fee' | 'chars' | 'note';
export function wrapProblems(s: WrapSettings): WrapError[] {
  const out: WrapError[] = [];
  if (!Number.isInteger(s.fee) || s.fee < 0 || s.fee > WRAP_MAX_FEE) out.push('fee');
  if (!Number.isInteger(s.maxChars) || s.maxChars < 20 || s.maxChars > 300) out.push('chars');
  if (s.note.trim().length > 80) out.push('note');
  return out;
}

/** The fee added at checkout: the merchant's fee when the shopper chose wrapping, else nothing. */
export const wrapFee = (s: WrapSettings, chosen: boolean): number => (chosen ? s.fee : 0);

/** The message as it will be printed: trimmed, single spaces, cut at the merchant's limit. */
export const cleanMessage = (text: string, max: number): string => text.replace(/\s+/g, ' ').trim().slice(0, max);

export const isWrapLine = (it: { sku: string }) => it.sku === GIFT_WRAP_SKU;

/** Wrapped orders from the order book (cancelled ones left out): count, wrap revenue, with a message, share of gifts. */
export function wrapStats(orders: Order[]): { wrapped: number; revenue: number; withMessage: number; gifts: number; avgOrder: number | null } {
  const live = orders.filter((o) => !o.cancelled);
  const wrapped = live.filter((o) => o.items.some(isWrapLine));
  const revenue = wrapped.reduce((s, o) => s + o.items.filter(isWrapLine).reduce((a, it) => a + it.qty * it.unit, 0), 0);
  return {
    wrapped: wrapped.length, revenue,
    withMessage: wrapped.filter((o) => o.gift?.message).length,
    gifts: live.filter((o) => o.gift).length,
    avgOrder: wrapped.length ? Math.round(wrapped.reduce((s, o) => s + total(o), 0) / wrapped.length) : null,
  };
}
