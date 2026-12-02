// Minimum order (free app «minorder»): rules only. A minimum amount (goods after discount, before delivery) and/or a
// minimum number of items. Below it the bag explains what is left and checkout is blocked with a clear message.
import type { Order } from '../../../merchant/domain';

export interface MinSettings {
  /** Halalas of goods after discount; 0 = no amount minimum. */
  amount: number;
  /** Items in the bag; 0 = no item minimum. */
  qty: number;
}
export const MIN_DEFAULTS: MinSettings = { amount: 10_000, qty: 0 };

export type MinError = 'nothing' | 'amount' | 'qty';
export function minProblems(s: MinSettings): MinError[] {
  const out: MinError[] = [];
  if (!Number.isInteger(s.amount) || s.amount < 0 || s.amount > 1_000_000) out.push('amount');
  if (!Number.isInteger(s.qty) || s.qty < 0 || s.qty > 100) out.push('qty');
  if (!out.length && s.amount === 0 && s.qty === 0) out.push('nothing');
  return out;
}

export interface MinCheck { ok: boolean; amountLeft: number; qtyLeft: number }
/** What the bag still needs. An empty bag is not judged here (the bag page already says it is empty). */
export function minCheck(s: MinSettings, goods: number, qty: number): MinCheck {
  const amountLeft = s.amount > 0 ? Math.max(0, s.amount - goods) : 0;
  const qtyLeft = s.qty > 0 ? Math.max(0, s.qty - qty) : 0;
  return { ok: amountLeft === 0 && qtyLeft === 0, amountLeft, qtyLeft };
}

/**
 * Online orders in the book that would have been below this minimum (cancelled orders left out): what the rule would
 * have turned away, so the merchant sees the cost before saving.
 */
export function belowShare(s: MinSettings, orders: Order[]): { orders: number; below: number; share: number | null } {
  const list = orders.filter((o) => o.channel === 'online' && !o.cancelled && !o.manual);
  const below = list.filter((o) => {
    const items = o.items.filter((i) => i.sku !== 'GIFT-WRAP' && !(i.unit === 0 && i.variant));
    const goods = items.reduce((a, i) => a + i.qty * i.unit, 0) - (o.discount ?? 0);
    const qty = items.reduce((a, i) => a + i.qty, 0);
    return !minCheck(s, goods, qty).ok;
  }).length;
  return { orders: list.length, below, share: list.length ? below / list.length : null };
}
