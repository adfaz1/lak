import { describe, expect, it } from 'vitest';
import {
  SUBSCRIBE_DEFAULTS, addDays, addInterval, addMonths, cancel, canCancel, changeInterval, cyclePrice, cyclesLeft, isDue, lineOff, newSubscriptions,
  pause, planRenewals, remindersDue, reminded, renewalOrder, renewBlocked, renewed, resume, skipNext, subMetrics, subUnit, subscribeProblems, subscribedLines,
  type Subscription,
} from './subscribe-model';

const S = { ...SUBSCRIBE_DEFAULTS, productIds: ['p1', 'p2'], pct: 10, minCycles: 3, remindDays: 3 };
const name = { ar: 'قهوة', en: 'Coffee' };
const make = (over: Partial<Parameters<typeof newSubscriptions>[0]> = {}) => newSubscriptions({
  ref: '10001', at: 1, today: '2026-01-31', customerId: 'c1', customer: { ar: 'سارة', en: 'Sara' }, phone: '+966 500000000', city: { ar: 'الرياض', en: 'Riyadh' }, ship: 2500,
  lines: [{ productId: 'p1', sku: 'A', name, qty: 2, unit: 5000, interval: 'm1' }], ...over,
}, S, (i) => `SUB-${i + 1}`);

describe('dates', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addInterval('2026-02-20', 'w2')).toBe('2026-03-06');
  });
  it('keeps month ends honest and returns to the anchor day', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-02-28', 1, 31)).toBe('2026-03-31');
    expect(addMonths('2026-11-30', 3, 30)).toBe('2027-02-28');
    expect(addInterval('2026-12-15', 'm2')).toBe('2027-02-15');
  });
});

describe('settings and discount', () => {
  it('validates the settings', () => {
    expect(subscribeProblems(SUBSCRIBE_DEFAULTS)).toEqual(['products']);
    expect(subscribeProblems({ ...S, intervals: [], pct: 51, minCycles: -1, remindDays: 15 })).toEqual(['intervals', 'pct', 'min', 'remind']);
    expect(subscribeProblems({ ...S, pct: 0 })).toEqual([]);
  });
  it('rounds the discounted unit once and applies it per unit', () => {
    expect(subUnit(29000, 10)).toBe(26100);
    expect(subUnit(999, 15)).toBe(849); // 149.85 → 150 off
    expect(lineOff(999, 3, 15)).toBe(450);
  });
  it('discounts only offered products at an offered period, never a gift', () => {
    const r = subscribedLines([
      { productId: 'p1', vid: 'p1~A', qty: 2, unit: 5000 },
      { productId: 'p2', vid: 'p2~B', qty: 1, unit: 3000 },
      { productId: 'p3', vid: 'p3~C', qty: 1, unit: 3000 },
      { productId: 'p2', vid: 'p2~G', qty: 1, unit: 0, gift: true },
    ], { p1: 'm1', p2: 'm3', p3: 'm1' }, S);
    expect(r.lines.map((l) => l.vid)).toEqual(['p1~A']);
    expect(r.off).toBe(1000);
  });
});

describe('subscription record', () => {
  it('starts with the first order counted and the next date one period on', () => {
    const [s] = make();
    expect(s).toMatchObject({ id: 'SUB-1', cycles: 1, orders: ['10001'], next: '2026-02-28', anchor: 31, minCycles: 3, status: 'active', ship: 2500 });
    expect(s.items[0]).toMatchObject({ base: 5000, unit: 4500, qty: 2 });
    expect(cyclePrice(s)).toBe(9000);
  });
  it('groups lines by period, delivery fee once', () => {
    const subs = make({ lines: [{ productId: 'p1', sku: 'A', name, qty: 1, unit: 5000, interval: 'm1' }, { productId: 'p2', sku: 'B', name, qty: 1, unit: 3000, interval: 'w2' }] });
    expect(subs.map((s) => [s.interval, s.ship])).toEqual([['m1', 2500], ['w2', 0]]);
  });
  it('skip moves the date without counting a delivery', () => {
    const s = skipNext(make()[0], 'customer', 2);
    expect([s.next, s.cycles]).toEqual(['2026-03-31', 1]);
  });
  it('changing the period counts from the last delivery, never before tomorrow', () => {
    const s = make()[0];
    expect(changeInterval(s, 'w1', '2026-02-01', 'customer', 3).next).toBe('2026-02-07');
    expect(changeInterval(s, 'w1', '2026-02-10', 'customer', 3).next).toBe('2026-02-11');
  });
  it('pause stops renewals; resume never leaves a past date', () => {
    const p = pause(make()[0], 'customer', 2);
    expect(isDue(p, '2026-03-01')).toBe(false);
    expect(resume(p, '2026-03-05', 'customer', 3)).toMatchObject({ status: 'active', next: '2026-03-06' });
    expect(resume(p, '2026-02-01', 'customer', 3).next).toBe('2026-02-28');
  });
  it('respects the minimum number of deliveries; the merchant can override', () => {
    const s = make()[0];
    expect(cyclesLeft(s)).toBe(2);
    expect(canCancel(s)).toBe(false);
    expect(cancel(s, 'customer', 5)).toMatchObject({ ok: false, left: 2 });
    expect(cancel(s, 'merchant', 5, true).sub.status).toBe('cancelled');
    const done = renewed(renewed(s, '10002', 6, '2026-02-28'), '10003', 7, '2026-03-31');
    expect(canCancel(done)).toBe(true);
    expect(cancel(done, 'customer', 8).sub).toMatchObject({ status: 'cancelled', cancelledAt: 8 });
  });
});

describe('renewals', () => {
  const s = make()[0];
  it('plans only due active subscriptions and re-checks stock and sale status', () => {
    const subs: Subscription[] = [s, { ...s, id: 'SUB-2', next: '2026-03-10' }, { ...pause(s, 'customer', 1), id: 'SUB-3' }];
    const ok = planRenewals(subs, '2026-02-28', { active: () => true, sellable: () => 5 });
    expect(ok.map((r) => [r.sub.id, r.ok, r.amount])).toEqual([['SUB-1', true, 11500]]);
    expect(planRenewals(subs, '2026-02-28', { active: () => true, sellable: () => 1 })[0]).toMatchObject({ ok: false, reason: 'stock' });
    expect(planRenewals(subs, '2026-02-28', { active: () => false, sellable: () => 9 })[0]).toMatchObject({ ok: false, reason: 'inactive' });
  });
  it('creates an unpaid renewal order at the stored price, waiting for a payment link', () => {
    const o = renewalOrder(s, '10050', 1000);
    expect(o).toMatchObject({ ref: '10050', pay: 'failed', manual: { pay: 'link' }, fee: 2500, customerId: 'c1', tags: ['تجديد اشتراك'] });
    expect(o.items).toEqual([{ name, qty: 2, unit: 4500, sku: 'A' }]);
    expect(o.payDue).toBe(1000 + 3 * 86_400_000);
    const r = renewed(s, '10050', 1000, '2026-02-28');
    expect([r.cycles, r.next, r.last, r.orders]).toEqual([2, '2026-03-31', '2026-02-28', ['10001', '10050']]);
  });
  it('logs a blocked renewal once per date', () => {
    const b = renewBlocked(s, 'stock', 1);
    expect(renewBlocked(b, 'stock', 2).log.length).toBe(b.log.length);
    expect(b.blocked).toEqual({ date: '2026-02-28', reason: 'stock' });
  });
  it('reminds once per renewal date within the window', () => {
    expect(remindersDue([s], '2026-02-24', 3)).toEqual([]);
    expect(remindersDue([s], '2026-02-25', 3).length).toBe(1);
    expect(remindersDue([reminded(s, 1)], '2026-02-26', 3)).toEqual([]);
    expect(remindersDue([s], '2026-02-25', 0)).toEqual([]);
  });
});

describe('results', () => {
  it('counts subscribers, monthly value and cancellations from the records', () => {
    const [a] = make();
    const b = { ...a, id: 'SUB-2', customerId: 'c2', interval: 'w2' as const };
    const c = { ...cancel(a, 'merchant', 1, true).sub, id: 'SUB-3' };
    const m = subMetrics([a, b, c]);
    expect(m).toMatchObject({ subscribers: 2, active: 2, cancelled: 1, total: 3, churn: 33 });
    expect(m.monthly).toBe(Math.round(9000 + (9000 * 26) / 12));
  });
});
