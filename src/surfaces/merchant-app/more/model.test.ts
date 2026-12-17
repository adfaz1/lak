import { describe, expect, it } from 'vitest';
import { allOrders, total, type Order } from '../../merchant/domain';
import { history, figuresFor } from '../../dashboard/analytics/model';
import { compareRange, presetRange } from '../../dashboard/analytics/range';
import { appReport, methodBreakdown, readAppPeriod } from './model';

describe('collections by payment method', () => {
  const orders = allOrders();
  const o = (ref: string, payment?: Order['payment'], extra: Partial<Order> = {}): Order => ({ ...orders.find((x) => x.ref === ref)!, payment, ...extra });
  it('counts only recorded methods; the rest is «unknown», never guessed', () => {
    const list = [o('10482', { method: 'card', state: 'paid' }), o('10481', { method: 'applepay', state: 'paid' }), o('10480'), o('10476', { method: 'cod', state: 'cod_due', }, { pay: 'paid' }), o('10478', { method: 'cod', state: 'cod_collected' }), o('10477', { method: 'card', state: 'declined' })];
    const m = methodBreakdown(list);
    expect(m.rows.find((r) => r.method === 'card')).toEqual({ method: 'card', orders: 1, amount: total(list[0]) });
    expect(m.rows.find((r) => r.method === 'applepay')!.amount).toBe(total(list[1]));
    expect(m.unknown).toEqual({ orders: 1, amount: total(list[2]) });
    expect(m.cod).toEqual({ collected: total(list[4]), collectedOrders: 1, due: total(list[3]), dueOrders: 1 });
    expect(m.counted).toBe(4);
  });
  it('leaves out cancelled orders', () => {
    const m = methodBreakdown([o('10482', { method: 'card', state: 'paid' }, { cancelled: { at: 1, by: 'x', role: 'owner', reason: 'r' } })]);
    expect(m.counted).toBe(0);
  });
});

describe('reports match the dashboard analytics figures', () => {
  const h = history();
  const orders = allOrders();
  it.each(['7', '30'] as const)('%s days = figuresFor(range, previous period)', (p) => {
    const r = appReport(h, orders, p);
    const range = presetRange(p);
    const f = figuresFor(h, range, compareRange(range, 'prev'));
    expect(r.net).toEqual(f.list.find((x) => x.id === 'net'));
    expect(r.orders).toEqual(f.list.find((x) => x.id === 'orders'));
    expect(r.days).toHaveLength(Number(p));
    expect(r.compare).not.toBeNull();
  });
  it('today has no comparison', () => {
    const r = appReport(h, orders, 'today');
    expect(r.live).toBe(true);
    expect(r.compare).toBeNull();
    expect(r.net.delta).toBeNull();
  });
  it('channel split states its coverage against the headline order count', () => {
    const r = appReport(h, orders, '30');
    expect(r.statOrders).toBe(Math.max(r.bookOrders, Math.round(r.orders.value ?? 0)));
    expect(r.channels.reduce((n, c) => n + c.orders, 0)).toBe(r.bookOrders);
  });
  it('web QA 17 Dec: the headline order count and the channel split read the same order book', () => {
    for (const p of ['7', '30'] as const) {
      const r = appReport(h, orders, p);
      expect(r.orders.value, p).toBe(r.bookOrders);
      expect(r.statOrders, p).toBe(r.bookOrders);
    }
  });
  it('defaults to 30 days', () => { expect(readAppPeriod(null)).toBe('30'); expect(readAppPeriod('7')).toBe('7'); });
});
