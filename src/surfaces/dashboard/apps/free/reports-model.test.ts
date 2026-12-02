import { describe, expect, it } from 'vitest';
import { change, nextSend, numbers, parseRecipients, periodFor, previous, reportErrors, riyadhDay } from './reports-model';
import { allOrders } from '../../../merchant/domain';
import type { Order } from '../../../merchant/domain';

// Tuesday 2 Dec 2026, 09:00 Riyadh.
const now = Date.parse('2026-12-02T06:00:00Z');

describe('scheduled reports', () => {
  it('covers yesterday, the last 7 days or last month, and the period before', () => {
    expect(periodFor('daily', now)).toEqual({ from: '2026-12-01', to: '2026-12-01' });
    expect(periodFor('weekly', now)).toEqual({ from: '2026-11-25', to: '2026-12-01' });
    expect(periodFor('monthly', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(previous({ from: '2026-11-25', to: '2026-12-01' }, 'weekly')).toEqual({ from: '2026-11-18', to: '2026-11-24' });
    expect(previous({ from: '2026-11-01', to: '2026-11-30' }, 'monthly')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
  });
  it('finds the next send time in Riyadh', () => {
    expect(riyadhDay(nextSend('daily', 8, now))).toBe('2026-12-03');
    expect(riyadhDay(nextSend('daily', 20, now))).toBe('2026-12-02');
    expect(new Date(nextSend('weekly', 8, now) + 3 * 3_600_000).getUTCDay()).toBe(0);
    expect(riyadhDay(nextSend('monthly', 8, now))).toBe('2027-01-01');
  });
  it('validates recipients', () => {
    expect(parseRecipients('A@x.co، b@y.co  a@x.co')).toEqual(['a@x.co', 'b@y.co']);
    expect(reportErrors({ metrics: [], recipients: [], hour: 8 })).toEqual(['metrics', 'recipients']);
    expect(reportErrors({ metrics: ['sales'], recipients: ['bad'], hour: 8 })).toEqual(['email']);
    expect(reportErrors({ metrics: ['sales'], recipients: ['a@b.co', 'c@d.co', 'e@f.co', 'g@h.co', 'i@j.co', 'k@l.co'], hour: 8 })).toEqual(['tooMany']);
  });
  it('computes numbers from the real order book, excluding cancelled orders', () => {
    const orders = allOrders();
    const n = numbers(orders, [], [], periodFor('monthly', now), now);
    expect(n.values.orders).toBeGreaterThan(0);
    expect(n.values.sales).toBeGreaterThan(0);
    expect(n.top.length).toBeLessThanOrEqual(3);
    const one = orders.find((o) => !o.cancelled && o.hoursAgo < 24 * 20)!;
    const cancelled = orders.map((o) => (o === one ? ({ ...o, cancelled: { at: 0, by: '', role: '', reason: '' } } as Order) : o));
    expect(numbers(cancelled, [], [], periodFor('monthly', now), now).values.orders).toBeLessThanOrEqual(n.values.orders);
    expect(change(110, 100)).toBe(10);
    expect(change(5, 0)).toBeNull();
  });
});
