import { describe, expect, it } from 'vitest';
import { MIN_DEFAULTS, belowShare, minCheck, minProblems } from './minorder-model';
import type { Order } from '../../../merchant/domain';

describe('minimum order', () => {
  it('validates settings', () => {
    expect(minProblems(MIN_DEFAULTS)).toEqual([]);
    expect(minProblems({ amount: 0, qty: 0 })).toEqual(['nothing']);
    expect(minProblems({ amount: -5, qty: 0 })).toEqual(['amount']);
    expect(minProblems({ amount: 0, qty: 1.5 })).toEqual(['qty']);
  });
  it('says what is left by amount and by items', () => {
    expect(minCheck({ amount: 10000, qty: 0 }, 6000, 1)).toEqual({ ok: false, amountLeft: 4000, qtyLeft: 0 });
    expect(minCheck({ amount: 10000, qty: 3 }, 12000, 2)).toEqual({ ok: false, amountLeft: 0, qtyLeft: 1 });
    expect(minCheck({ amount: 10000, qty: 3 }, 10000, 3).ok).toBe(true);
  });
  it('counts past online orders below the minimum (gift wrap and cancelled left out)', () => {
    const o = (unit: number, extra: Partial<Order> = {}) => ({ channel: 'online', items: [{ qty: 1, unit, sku: 'A' }, { qty: 1, unit: 5000, sku: 'GIFT-WRAP' }], ...extra }) as unknown as Order;
    const r = belowShare({ amount: 10000, qty: 0 }, [o(6000), o(12000), o(1000, { cancelled: { at: 0, by: '', role: '', reason: '' } }), o(1000, { channel: 'pos' })]);
    expect(r).toEqual({ orders: 2, below: 1, share: 0.5 });
  });
});
