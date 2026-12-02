import { describe, expect, it } from 'vitest';
import { heldWork, holdOf, type OrderAppRec } from './checkout-apps';
import type { Order } from '../../../merchant/domain';

const on = { fraud: { on: true, installedAt: '', settings: {} }, codconfirm: { on: true, installedAt: '', settings: {} } };
const o = (ref: string, p: Partial<Order> = {}) => ({ ref, customer: { ar: ref, en: ref }, fee: 0, items: [{ name: { ar: 'x', en: 'x' }, qty: 1, unit: 10000, sku: 'A' }], ...p }) as unknown as Order;
const now = 1_800_000_000_000;
const recs: Record<string, OrderAppRec> = {
  A: { ref: 'A', at: now, fraud: { reasons: ['cod'], state: 'held', at: now - 5 * 3_600_000 } },
  B: { ref: 'B', at: now, cod: { state: 'pending', sentAt: now - 2 * 3_600_000, deadline: now - 1, autoCancel: true, token: 't' } },
  C: { ref: 'C', at: now, fraud: { reasons: ['phone'], state: 'released', at: now } },
};

describe('holds from checkout apps', () => {
  it('hold only while the app is on; fraud before COD', () => {
    expect(holdOf(recs.A, on)).toBe('fraud');
    expect(holdOf(recs.A, { ...on, fraud: { ...on.fraud, on: false } })).toBeNull();
    expect(holdOf(recs.B, on)).toBe('cod');
    expect(holdOf(recs.C, on)).toBeNull();
  });
  it('offers one work-centre item per hold kind', () => {
    const w = heldWork([o('A'), o('B'), o('C'), o('D', { cancelled: { at: 0, by: '', role: '', reason: '' } })], recs, on, now);
    expect(w.map((x) => [x.hold, x.orders, x.money, x.oldestHours])).toEqual([['fraud', 1, 10000, 5], ['cod', 1, 10000, 2]]);
    expect(w[1].facts.overdue).toBe(1);
    expect(heldWork([o('A')], recs, {}, now)).toEqual([]);
  });
});
