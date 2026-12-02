// The bag apps through storefront/bridge.ts: quantity discount and free gift as the order applies them.
import { describe, expect, it } from 'vitest';
import { appDeals } from '../../../storefront/bridge';
import { submitOrder, type CouponResult, type PricedLine } from '../../../storefront/domain';
import { VOLUME_DEFAULTS } from './volume-model';
import { GIFT_DEFAULTS } from './freegift-model';
import type { Product } from '../../../merchant/catalog';
import type { Level } from '../../../merchant/inventory';

const line = (productId: string, qty: number, unit: number): PricedLine => ({ vid: `${productId}~${productId}-S`, productId, cat: 'x', qty, unit, amount: qty * unit, sku: `${productId}-S` });
const gift = { id: 'g1', name: { ar: 'عينة', en: 'Sample' }, status: 'active', type: 'physical', sku: 'G1', variants: [], category: { ar: 'هدايا', en: 'Gifts' }, weight: 40 } as unknown as Product;
const lv = (onHand: number) => [{ sku: 'G1', loc: 'ryd', onHand, reserved: 0, version: 1 }] as unknown as Level[];
const coupon = (discount: number): CouponResult => ({ status: 'valid', code: 'C10', discount, coupon: {} as never, freeShip: false });

describe('bag apps (bridge appDeals)', () => {
  it('applies the quantity discount, and the larger of coupon and volume', () => {
    const lines = [line('p1', 3, 10000)];
    expect(appDeals(lines, undefined, { volume: VOLUME_DEFAULTS, gift: null }, [], [])).toMatchObject({ discount: 3000, volume: 3000, couponCode: undefined });
    expect(appDeals(lines, coupon(2000), { volume: VOLUME_DEFAULTS, gift: null }, [], [])).toMatchObject({ discount: 3000, volume: 3000, couponCode: undefined });
    expect(appDeals(lines, coupon(4000), { volume: VOLUME_DEFAULTS, gift: null }, [], [])).toMatchObject({ discount: 4000, volume: 0, couponCode: 'C10' });
    expect(appDeals(lines, coupon(2000), { volume: { ...VOLUME_DEFAULTS, combine: 'both' }, gift: null }, [], [])).toMatchObject({ discount: 5000, volume: 3000, couponCode: 'C10' });
    expect(appDeals(lines, coupon(2000), { volume: null, gift: null }, [], [])).toMatchObject({ discount: 2000, volume: 0, couponCode: 'C10' });
  });
  it('adds a 0-priced gift line only when earned and in stock, and the order keeps it', () => {
    const g = { ...GIFT_DEFAULTS, productId: 'g1', sku: 'G1', minGoods: 25000 };
    const lines = [line('p1', 3, 10000)];
    const d = appDeals(lines, undefined, { volume: VOLUME_DEFAULTS, gift: g }, [gift], lv(5));
    expect(d.giftState).toEqual({ kind: 'earned' });
    expect(d.gift).toMatchObject({ vid: 'g1~G1~gift', unit: 0, amount: 0, gift: true, sku: 'G1' });
    // Goods after the 10% discount are 27,000: below a 28,000 threshold.
    expect(appDeals(lines, undefined, { volume: VOLUME_DEFAULTS, gift: { ...g, minGoods: 28000 } }, [gift], lv(5)).giftState).toEqual({ kind: 'progress', left: 1000 });
    expect(appDeals(lines, undefined, { volume: null, gift: g }, [gift], lv(0)).gift).toBeUndefined();
    const { order } = submitOrder([], { sessionId: 's', lines: [...lines, d.gift!], discount: d.discount, ship: 'standard', method: 'card', contact: { phone: '500000000' } }, 0);
    expect(order.lines[1]).toMatchObject({ unit: 0, amount: 0, gift: true, name: { en: 'Sample' } });
    expect(order.totals).toMatchObject({ subtotal: 30000, discount: 3000 });
  });
});
