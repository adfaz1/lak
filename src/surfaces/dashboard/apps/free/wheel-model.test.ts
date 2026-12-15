import { describe, expect, it } from 'vitest';
import { WHEEL_DEFAULTS, contactKey, landingAngle, odds, pickSlice, prizeLeft, seeded, sliceAt, sliceLabel, spin, spinProblems, wheelProblems, wheelStats, wonCounts, type Slice, type Spin, type WheelSettings } from './wheel-model';
import type { Customer } from '../../../merchant/workspace';
import type { Coupon } from '../../../merchant/growth';
import type { Order } from '../../../merchant/domain';

const sl = (id: string, kind: Slice['kind'], value: number, weight: number, cap: number | null = null): Slice => ({ id, kind, value, weight, cap });
const four = [sl('a', 'percent', 10, 50), sl('b', 'none', 0, 30), sl('c', 'freeShip', 0, 15), sl('d', 'fixed', 2000, 5, 2)];
const S: WheelSettings = { ...WHEEL_DEFAULTS, slices: four, minSpend: 10000 };
const cust = (id: string, email: string, phone: string): Customer => ({ id, name: { ar: id, en: id }, city: { ar: '', en: '' }, email, phone, consent: { email: false, sms: false }, since: '2025-01-01' });

describe('wheel validation', () => {
  it('accepts the defaults', () => expect(wheelProblems(WHEEL_DEFAULTS)).toEqual([]));
  it('needs 4–12 slices, positive weights, at least one prize, percent ≤ 90', () => {
    expect(wheelProblems({ ...S, slices: four.slice(0, 3) })).toContain('count');
    expect(wheelProblems({ ...S, slices: [...four.slice(0, 3), sl('x', 'none', 0, 0)] })).toContain('weight');
    expect(wheelProblems({ ...S, slices: four.map((x) => ({ ...x, kind: 'none' as const })) })).toContain('prize');
    expect(wheelProblems({ ...S, slices: [sl('p', 'percent', 91, 1), ...four.slice(1)] })).toContain('percent');
    expect(wheelProblems({ ...S, slices: [...four.slice(0, 3), sl('d', 'fixed', 2000, 5, 0)] })).toContain('cap');
  });
  it('a fixed prize must be under the minimum order', () => {
    expect(wheelProblems({ ...S, minSpend: 2000 })).toContain('fixedOverMin');
    expect(wheelProblems({ ...S, minSpend: 0 })).toContain('fixedOverMin');
    expect(wheelProblems({ ...S, minSpend: 2100 })).not.toContain('fixedOverMin');
  });
});

describe('odds and weighted pick', () => {
  it('states the real odds from the weights', () => {
    expect(odds(four, {}).map((o) => o.pct)).toEqual([50, 30, 15, 5]);
  });
  it('an exhausted prize drops out and the rest are re-weighted', () => {
    const o = odds(four, { d: 2 });
    expect(o.find((x) => x.id === 'd')).toMatchObject({ pct: 0, out: true, left: 0 });
    expect(o.map((x) => x.pct)).toEqual([52.6, 31.6, 15.8, 0]);
    expect(pickSlice(four, { d: 2 }, 0.999999)).not.toBe(3);
  });
  it('maps [0,1) onto the weights', () => {
    expect(pickSlice(four, {}, 0)).toBe(0);
    expect(pickSlice(four, {}, 0.4999)).toBe(0);
    expect(pickSlice(four, {}, 0.5)).toBe(1);
    expect(pickSlice(four, {}, 0.96)).toBe(3);
  });
  it('the distribution follows the weights (seeded, 40k picks)', () => {
    const r = seeded(42);
    const n = 40_000;
    const hits = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) hits[pickSlice(four, {}, r())]++;
    [0.5, 0.3, 0.15, 0.05].forEach((p, i) => expect(Math.abs(hits[i] / n - p)).toBeLessThan(0.01));
  });
  it('no wheel when only «better luck» is left', () => {
    const caps = [sl('a', 'percent', 10, 1, 1), sl('b', 'none', 0, 1), sl('c', 'none', 0, 1), sl('d', 'none', 0, 1)];
    expect(prizeLeft(caps, {})).toBe(true);
    expect(prizeLeft(caps, { a: 1 })).toBe(false);
  });
  it('the animation lands on the picked slice', () => {
    for (const n of [4, 7, 12]) for (let i = 0; i < n; i++) for (const j of [0, 0.5, 0.99]) expect(sliceAt(landingAngle(i, n, 6, j), n)).toBe(i);
  });
});

describe('spins', () => {
  const base = { customers: [cust('C-1001', 'a@x.sa', '+966 55 123 4567')], coupons: [] as Coupon[], spins: [] as Spin[] };
  it('needs a valid contact and consent', () => {
    expect(spinProblems('email', 'x', false)).toEqual(['contact', 'consent']);
    expect(spinProblems('mobile', '٠٥٥١٢٣٤٥٦٧', true)).toEqual([]);
  });
  it('a win is a unique single-use coupon with expiry and minimum', () => {
    const r = spin(base, S, 'New@X.sa', 1, '2026-12-15', 0.1);
    if (!r.ok || r.repeat) throw new Error('expected a fresh spin');
    expect(r.spin).toMatchObject({ slice: 'a', kind: 'percent', created: true });
    expect(r.coupons[0]).toMatchObject({ code: r.spin.code, type: 'percent', value: 10, minSpend: 10000, limitTotal: 1, limitPerCustomer: 1, ends: '2026-12-22', origin: 'wheel', status: 'active' });
    expect(r.spin.code).toMatch(/^WIN[A-HJ-NP-Z2-9]{6}$/);
    expect(r.customers.at(-1)).toMatchObject({ email: 'new@x.sa', consent: { email: true, sms: false } });
  });
  it('free shipping and «better luck»', () => {
    const fs = spin(base, S, 'f@x.sa', 1, '2026-12-15', 0.9);
    if (!fs.ok || fs.repeat) throw new Error();
    expect(fs.coupons[0]).toMatchObject({ type: 'freeShip', value: 0 });
    const no = spin(base, S, 'n@x.sa', 1, '2026-12-15', 0.6);
    if (!no.ok || no.repeat) throw new Error();
    expect(no.spin.code).toBeUndefined();
    expect(no.coupons).toHaveLength(0);
  });
  it('one spin per normalised email or mobile', () => {
    const r = spin(base, { ...S, channel: 'mobile' }, '0551234567', 1, '2026-12-15', 0.1);
    if (!r.ok || r.repeat) throw new Error();
    expect(r.spin.customerId).toBe('C-1001');
    const st = { customers: r.customers, coupons: r.coupons, spins: [r.spin] };
    for (const typed of ['+966 55 123 4567', '٠٥٥١٢٣٤٥٦٧', '966551234567']) {
      const again = spin(st, { ...S, channel: 'mobile' }, typed, 2, '2026-12-15', 0.9);
      expect(again).toMatchObject({ ok: true, repeat: true });
    }
    const e1 = spin(base, S, 'Me@X.sa', 1, '2026-12-15', 0.1);
    if (!e1.ok || e1.repeat) throw new Error();
    expect(spin({ ...base, spins: [e1.spin] }, S, ' me@x.SA ', 2, '2026-12-15', 0.1)).toMatchObject({ repeat: true });
    expect(contactKey('email', ' A@B.sa')).toBe('e:a@b.sa');
  });
  it('respects quantity caps across spins and codes stay unique', () => {
    let st = { ...base };
    const capped = { ...S, slices: [sl('a', 'fixed', 2000, 1000, 2), sl('b', 'none', 0, 1), sl('c', 'none', 0, 1), sl('d', 'percent', 5, 1)], minSpend: 5000 };
    for (let i = 0; i < 6; i++) {
      const r = spin(st, capped, `u${i}@x.sa`, i, '2026-12-15', 0.0001);
      if (!r.ok || r.repeat) throw new Error();
      st = { customers: r.customers, coupons: r.coupons, spins: [...st.spins, r.spin] };
    }
    expect(wonCounts(st.spins).a).toBe(2);
    expect(new Set(st.coupons.map((c) => c.code)).size).toBe(st.coupons.length);
  });
  it('counts wins per prize and codes used on paid orders', () => {
    const r = spin(base, S, 'n@x.sa', 1, '2026-12-15', 0.1);
    if (!r.ok || r.repeat) throw new Error();
    const order = { ref: '1', coupon: r.spin.code, pay: 'paid', items: [{ qty: 1, unit: 20000 }], fee: 0, discount: 2000 } as unknown as Order;
    const st = wheelStats([r.spin], r.coupons.map((c) => ({ ...c, used: 1 })), [order, { ...order, ref: '2', pay: 'failed' } as Order]);
    expect(st).toMatchObject({ spins: 1, wins: 1, used: 1, orders: 1, revenue: 18000, perSlice: { a: 1 } });
  });
  it('labels', () => {
    expect(sliceLabel({ kind: 'fixed', value: 2500 }, 'en')).toBe('SAR 25 off');
    expect(sliceLabel({ kind: 'none', value: 0 }, 'ar')).toBe('حظ أوفر');
  });
});
