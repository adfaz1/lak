import { describe, expect, it } from 'vitest';
import { WRAP_DEFAULTS, cleanMessage, wrapFee, wrapProblems, wrapStats } from './giftwrap-model';
import { applyAddOns, computeTotals, vatIn } from '../../../storefront/domain';
import type { Order } from '../../../merchant/domain';

describe('gift wrap rules', () => {
  it('validates fee, message length and note', () => {
    expect(wrapProblems(WRAP_DEFAULTS)).toEqual([]);
    expect(wrapProblems({ ...WRAP_DEFAULTS, fee: 0 })).toEqual([]);
    expect(wrapProblems({ ...WRAP_DEFAULTS, fee: -1 })).toEqual(['fee']);
    expect(wrapProblems({ ...WRAP_DEFAULTS, fee: Number.NaN })).toEqual(['fee']);
    expect(wrapProblems({ ...WRAP_DEFAULTS, maxChars: 10 })).toEqual(['chars']);
    expect(wrapProblems({ ...WRAP_DEFAULTS, note: 'x'.repeat(81) })).toEqual(['note']);
  });
  it('adds the fee only when chosen, and the fee is taxable', () => {
    expect(wrapFee(WRAP_DEFAULTS, false)).toBe(0);
    expect(wrapFee(WRAP_DEFAULTS, true)).toBe(1500);
    const t = computeTotals([{ amount: 10000 }], { addOns: { wrap: 1500 } });
    expect(t.total).toBe(11500);
    expect(t.vat).toBe(vatIn(11500));
    expect(applyAddOns(t, {})).toEqual(computeTotals([{ amount: 10000 }]));
  });
  it('cleans the message to the limit', () => {
    expect(cleanMessage('  كل   عام\nوأنت بخير ', 8)).toBe('كل عام و');
  });
  it('counts wrapped orders, revenue and messages; cancelled left out', () => {
    const o = (ref: string, wrap: boolean, extra: Partial<Order> = {}) => ({ ref, fee: 0, items: [{ name: { ar: 'x', en: 'x' }, qty: 1, unit: 10000, sku: 'A' }, ...(wrap ? [{ name: { ar: 'تغليف', en: 'Wrap' }, qty: 1, unit: 1500, sku: 'GIFT-WRAP', noShip: 'service' }] : [])], ...extra }) as unknown as Order;
    const r = wrapStats([o('1', true, { gift: { message: 'hi' } }), o('2', true), o('3', false, { gift: {} }), o('4', true, { cancelled: { at: 0, by: '', role: '', reason: '' } })]);
    expect(r).toEqual({ wrapped: 2, revenue: 3000, withMessage: 1, gifts: 2, avgOrder: 11500 });
  });
});
