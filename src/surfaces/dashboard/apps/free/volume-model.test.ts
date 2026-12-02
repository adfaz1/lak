import { describe, expect, it } from 'vitest';
import { VOLUME_DEFAULTS, combine, nextTier, tierFor, tierReach, tierTable, volumeDiscount, volumeProblems } from './volume-model';
import type { Order } from '../../../merchant/domain';
import type { Product } from '../../../merchant/catalog';

describe('volume tiers', () => {
  it('validates tiers', () => {
    expect(volumeProblems(VOLUME_DEFAULTS)).toEqual([]);
    expect(volumeProblems({ ...VOLUME_DEFAULTS, tiers: [] })).toContain('tiers');
    expect(volumeProblems({ ...VOLUME_DEFAULTS, tiers: [{ qty: 1, pct: 5 }] })).toContain('qty');
    expect(volumeProblems({ ...VOLUME_DEFAULTS, tiers: [{ qty: 2, pct: 60 }] })).toContain('pct');
    expect(volumeProblems({ ...VOLUME_DEFAULTS, tiers: [{ qty: 3, pct: 10 }, { qty: 2, pct: 15 }] })).toContain('order');
    expect(volumeProblems({ ...VOLUME_DEFAULTS, tiers: [{ qty: 2, pct: 10 }, { qty: 3, pct: 10 }] })).toContain('order');
    expect(volumeProblems({ ...VOLUME_DEFAULTS, scope: 'products' })).toContain('products');
  });
  it('picks the highest tier reached', () => {
    expect(tierFor(VOLUME_DEFAULTS.tiers, 1)).toBeNull();
    expect(tierFor(VOLUME_DEFAULTS.tiers, 2)?.pct).toBe(5);
    expect(tierFor(VOLUME_DEFAULTS.tiers, 7)?.pct).toBe(10);
    expect(nextTier(VOLUME_DEFAULTS.tiers, 1)).toEqual({ more: 1, pct: 5 });
    expect(nextTier(VOLUME_DEFAULTS.tiers, 3)).toBeNull();
  });
  it('counts every option of a product together, skips gifts and products outside the scope', () => {
    const lines = [
      { productId: 'p1', qty: 1, amount: 10000 }, { productId: 'p1', qty: 2, amount: 20000 },
      { productId: 'p2', qty: 2, amount: 5000 }, { productId: 'p3', qty: 5, amount: 0, gift: true },
    ];
    expect(volumeDiscount(lines, VOLUME_DEFAULTS)).toEqual({ total: 3250, by: [{ productId: 'p1', qty: 3, pct: 10, off: 3000 }, { productId: 'p2', qty: 2, pct: 5, off: 250 }] });
    expect(volumeDiscount(lines, { ...VOLUME_DEFAULTS, scope: 'products', productIds: ['p2'] }).total).toBe(250);
  });
  it('combines with a coupon', () => {
    expect(combine(2000, 3000, 'best', 50000)).toEqual({ discount: 3000, useCoupon: false, volume: 3000 });
    expect(combine(3000, 3000, 'best', 50000)).toEqual({ discount: 3000, useCoupon: true, volume: 0 });
    expect(combine(0, 3000, 'best', 50000)).toEqual({ discount: 3000, useCoupon: true, volume: 3000 });
    expect(combine(2000, 3000, 'both', 4000)).toEqual({ discount: 4000, useCoupon: true, volume: 3000 });
  });
  it('builds the product page table', () => {
    expect(tierTable(VOLUME_DEFAULTS.tiers, 10000)).toEqual([{ qty: 1, pct: 0, unit: 10000 }, { qty: 2, pct: 5, unit: 9500 }, { qty: 3, pct: 10, unit: 9000 }]);
  });
  it('measures reach on real paid online orders', () => {
    const products = [{ id: 'p1', sku: 'A', variants: [{ sku: 'A-S' }, { sku: 'A-M' }] }] as unknown as Product[];
    const o = (items: { sku: string; qty: number }[], extra: Partial<Order> = {}) => ({ channel: 'online', pay: 'paid', items: items.map((i) => ({ ...i, unit: 100 })), ...extra }) as unknown as Order;
    const r = tierReach([o([{ sku: 'A-S', qty: 1 }, { sku: 'A-M', qty: 1 }]), o([{ sku: 'A', qty: 1 }]), o([{ sku: 'A', qty: 4 }], { channel: 'pos' }), o([{ sku: 'A', qty: 3 }], { pay: 'failed' })], products, VOLUME_DEFAULTS);
    expect(r).toEqual({ orders: 2, reached: 1, pieces: 2 });
  });
});
