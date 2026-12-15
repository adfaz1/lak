import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levelsStore, ordersStore, productsStore } from '../../../merchant/stores';
import type { Order as StoreOrder } from '../../../storefront/domain';
import { freeAppsStore } from './registry';
import { createDueRenewals, recordSubscriptions, renewalPreview, setChoice, subCancel, subChoiceStore, subsStore, withSubscribe } from './subscribe-run';

const p = () => productsStore.get().find((x) => x.id === 'p8')!; // prayer mat, physical
const storeOrder = (ref: string, state: StoreOrder['pay']['state'] = 'paid'): StoreOrder => ({
  ref, key: `s|${ref}`, at: Date.now(), customerId: 'c-test', contact: { phone: '500000000' },
  lines: [{ vid: `p8~${p().sku}`, productId: 'p8', qty: 2, unit: p().price, amount: p().price * 2, sku: p().sku }],
  totals: { subtotal: 0, discount: 0, shipping: 0, codFee: 0, total: 0, vat: 0 } as StoreOrder['totals'], ship: 'standard' as StoreOrder['ship'],
  pay: { method: 'card', state, attempts: [] }, ful: 'unfulfilled', shipment: 'none', returns: [],
});

describe('subscribe runtime', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse('2026-01-31T09:00:00Z') });
    [freeAppsStore, subsStore, subChoiceStore, ordersStore, levelsStore, productsStore].forEach((s) => s.reset());
    freeAppsStore.set({ subscribe: { on: true, installedAt: '', settings: { productIds: ['p8'], intervals: ['m1'], pct: 10, minCycles: 2, remindDays: 3 } } });
    const first = ordersStore.get()[0];
    ordersStore.set((l) => [{ ...first, ref: '20001', customerId: 'c-test', fee: 2500, cancelled: undefined }, ...l]);
  });
  afterEach(() => vi.useRealTimers());

  it('adds the subscribe discount to the bag only when the shopper chose it and the app is on', () => {
    const line = { productId: 'p8', vid: 'p8~X', qty: 2, unit: 8900, amount: 17800 };
    expect(withSubscribe({ discount: 0 }, [line]).discount).toBe(0);
    setChoice('p8', 'm1');
    expect(withSubscribe({ discount: 500 }, [line])).toEqual({ discount: 500 + 1780, subscribe: 1780 });
    freeAppsStore.set((s) => ({ ...s, subscribe: { ...s.subscribe!, on: false } }));
    expect(withSubscribe({ discount: 0 }, [line]).subscribe).toBe(0);
  });

  it('records a subscription once the order is placed, once only, and clears the choice', () => {
    setChoice('p8', 'm1');
    recordSubscriptions(storeOrder('20001', 'challenge'));
    expect(subsStore.get()).toHaveLength(0);
    recordSubscriptions(storeOrder('20001'));
    recordSubscriptions(storeOrder('20001'));
    const [s] = subsStore.get();
    expect(subsStore.get()).toHaveLength(1);
    expect(s).toMatchObject({ customerId: 'c-test', interval: 'm1', next: '2026-02-28', cycles: 1, ship: 2500, minCycles: 2 });
    expect(s.items[0]).toMatchObject({ qty: 2, base: p().price, unit: p().price - Math.round(p().price / 10) });
    expect(subChoiceStore.get()).toEqual({});
  });

  it('creates a real renewal order when due, skips with a reason when stock is short', () => {
    setChoice('p8', 'm1');
    recordSubscriptions(storeOrder('20001'));
    expect(renewalPreview()).toEqual([]);
    vi.setSystemTime(Date.parse('2026-02-28T09:00:00Z'));
    levelsStore.set((l) => l.map((x) => (x.sku === p().sku ? { ...x, onHand: 0, reserved: 0 } : x)));
    expect(createDueRenewals()).toEqual({ created: [], skipped: [{ id: subsStore.get()[0].id, reason: 'stock' }] });
    levelsStore.reset();
    const before = ordersStore.get().length;
    const r = createDueRenewals();
    expect(r.created).toHaveLength(1);
    expect(ordersStore.get()).toHaveLength(before + 1);
    const o = ordersStore.get().find((x) => x.ref === r.created[0])!;
    expect(o).toMatchObject({ pay: 'failed', manual: { pay: 'link' }, fee: 2500, customerId: 'c-test' });
    expect(o.items[0]).toMatchObject({ qty: 2, unit: subsStore.get()[0].items[0].unit });
    expect(subsStore.get()[0]).toMatchObject({ cycles: 2, next: '2026-03-31' });
    expect(createDueRenewals().created).toHaveLength(0);
  });

  it('refuses the shopper’s cancel before the minimum, allows it after', () => {
    setChoice('p8', 'm1');
    recordSubscriptions(storeOrder('20001'));
    const id = subsStore.get()[0].id;
    expect(subCancel(id, 'customer')).toEqual({ ok: false, left: 1 });
    vi.setSystemTime(Date.parse('2026-02-28T09:00:00Z'));
    createDueRenewals();
    expect(subCancel(id, 'customer')).toEqual({ ok: true, left: 0 });
    expect(subsStore.get()[0].status).toBe('cancelled');
  });
});
