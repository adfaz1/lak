import { describe, expect, it } from 'vitest';
import { GIFT_DEFAULTS, GIFT_LABEL, giftLine, giftProblems, giftState, giftsGiven } from './freegift-model';
import type { Order } from '../../../merchant/domain';

const s = { ...GIFT_DEFAULTS, productId: 'p9', sku: 'G1', minGoods: 30000 };
describe('free gift', () => {
  it('validates', () => {
    expect(giftProblems(GIFT_DEFAULTS)).toContain('gift');
    expect(giftProblems(s)).toEqual([]);
    expect(giftProblems({ ...s, minGoods: Number.NaN })).toContain('min');
    expect(giftProblems({ ...s, trigger: 'product' })).toContain('trigger');
    expect(giftProblems({ ...s, trigger: 'product', triggerIds: ['p9'] })).toContain('self');
  });
  it('earns by amount, shows progress, and never promises a gift with no stock', () => {
    const bag = [{ productId: 'p1', sku: 'A', qty: 1 }];
    expect(giftState(bag, 31000, s, 5)).toEqual({ kind: 'earned' });
    expect(giftState(bag, 20000, s, 5)).toEqual({ kind: 'progress', left: 10000 });
    expect(giftState(bag, 31000, s, 0)).toEqual({ kind: 'out' });
    expect(giftState(bag, 20000, s, 0)).toEqual({ kind: 'none' });
    // Pieces of the gift bought in the same bag use the stock first.
    expect(giftState([...bag, { productId: 'p9', sku: 'G1', qty: 2 }], 31000, s, 2)).toEqual({ kind: 'out' });
  });
  it('earns by product and skips bags where nothing ships', () => {
    const t = { ...s, trigger: 'product' as const, triggerIds: ['p1'] };
    expect(giftState([{ productId: 'p1', qty: 1 }], 0, t, 3)).toEqual({ kind: 'earned' });
    expect(giftState([{ productId: 'p2', qty: 1 }], 99999, t, 3)).toEqual({ kind: 'none' });
    expect(giftState([{ productId: 'p1', qty: 1, ships: false }], 99999, s, 3)).toEqual({ kind: 'none' });
    expect(giftState([], 99999, s, 3)).toEqual({ kind: 'none' });
  });
  it('makes a 0-priced line that never merges with a bought piece', () => {
    const l = giftLine({ id: 'p9', name: { ar: 'عينة', en: 'Sample' }, weight: 50 }, 'G1', 'gifts');
    expect(l).toMatchObject({ vid: 'p9~G1~gift', unit: 0, amount: 0, qty: 1, gift: true, sku: 'G1', weight: 50 });
  });
  it('counts gifts on paid orders only', () => {
    const o = (pay: string, unit: number, extra = {}) => ({ pay, items: [{ sku: 'G1', qty: 1, unit, variant: GIFT_LABEL }], ...extra }) as unknown as Order;
    expect(giftsGiven([o('paid', 0), o('failed', 0), o('paid', 500), o('paid', 0, { cancelled: {} })], 'G1')).toEqual({ orders: 1, pieces: 1 });
  });
});
