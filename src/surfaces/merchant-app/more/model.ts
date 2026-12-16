// «المزيد» in the merchant app: pure helpers for money and reports. Figures come from the dashboard's own models
// (dashboard/finance/model.ts, dashboard/analytics/model.ts + range.ts); this file only picks and groups them for a
// phone. Nothing here invents a number: a breakdown the data does not carry is reported as missing, never guessed.
import { total, type Order } from '../../merchant/domain';
import type { DayStat } from '../../merchant/growth';
import { byChannel, figuresFor, todaySoFar } from '../../dashboard/analytics/model';
import { compareRange, includesToday, ordersIn, presetRange, type Range } from '../../dashboard/analytics/range';
import { topProducts } from '../../dashboard/model/home';

/* ---------- Collections by payment method ---------- */

/** Methods an order can record (merchant/domain.ts `Order.payment.method`). Mada is not told apart from card in the data. */
export type PayMethod = 'card' | 'applepay' | 'bnpl' | 'cod' | 'bank';
export const PAY_METHODS: PayMethod[] = ['card', 'applepay', 'bnpl', 'cod', 'bank'];
export interface MethodRow { method: PayMethod; orders: number; amount: number }
export interface MethodBreakdown {
  rows: MethodRow[];
  /** Paid orders whose payment method is not on record (orders from before method tracking, or created by hand). */
  unknown: { orders: number; amount: number };
  /** Cash on delivery: collected by the courier vs still due on delivery. */
  cod: { collected: number; collectedOrders: number; due: number; dueOrders: number };
  /** All paid (or COD-collected) orders counted above. */
  counted: number;
}

/**
 * Money collected per payment method, from the orders that record how they were paid (`payment.method` with a paid or
 * COD-collected state). Orders without a method go to «unknown» rather than to a guessed method. Cancelled and failed
 * orders are left out. Amounts are order totals (halalas), before fees and refunds.
 */
export function methodBreakdown(orders: Order[]): MethodBreakdown {
  const rows: Record<PayMethod, MethodRow> = Object.fromEntries(PAY_METHODS.map((m) => [m, { method: m, orders: 0, amount: 0 }])) as Record<PayMethod, MethodRow>;
  const unknown = { orders: 0, amount: 0 };
  const cod = { collected: 0, collectedOrders: 0, due: 0, dueOrders: 0 };
  let counted = 0;
  for (const o of orders) {
    if (o.cancelled || o.pay === 'failed') continue;
    const p = o.payment;
    if (p?.method === 'cod') {
      if (p.state === 'cod_collected') { cod.collected += total(o); cod.collectedOrders++; rows.cod.orders++; rows.cod.amount += total(o); counted++; }
      else if (p.state === 'cod_due') { cod.due += total(o); cod.dueOrders++; }
      continue;
    }
    if (p) {
      if (p.state !== 'paid') continue;
      rows[p.method].orders++; rows[p.method].amount += total(o); counted++;
      continue;
    }
    unknown.orders++; unknown.amount += total(o); counted++;
  }
  return { rows: PAY_METHODS.map((m) => rows[m]), unknown, cod, counted };
}

/* ---------- Reports: today / 7 / 30 days, as the dashboard computes them ---------- */

export type AppPeriod = 'today' | '7' | '30';
export const APP_PERIODS: AppPeriod[] = ['today', '7', '30'];
export const readAppPeriod = (v: string | null): AppPeriod => (v === 'today' || v === '7' ? v : '30');

/**
 * The same figures `#/dashboard/analytics?period=<p>` shows: complete days for 7/30 compared with the equal period
 * right before; «today» is today so far with no comparison (an incomplete day is never compared with a whole one).
 */
export function appReport(history: DayStat[], orders: Order[], p: AppPeriod) {
  const range: Range = presetRange(p);
  const live = includesToday(range);
  const series = live ? [...history, todaySoFar(orders)] : history;
  const cmp = live ? null : compareRange(range, 'prev');
  const f = figuresFor(series, range, cmp);
  const po = ordersIn(orders, range);
  const pick = (id: string) => f.list.find((x) => x.id === id)!;
  const days = (series.filter((d) => d.date >= range.from && d.date <= range.to));
  return {
    range, compare: cmp, live,
    net: pick('net'), orders: pick('orders'), aov: pick('aov'),
    comparable: f.comparable,
    days: days.map((d) => ({ date: d.date, net: d.net, orders: d.orders })),
    top: topProducts(po, 5),
    channels: byChannel(po),
    /** Orders in the order book for the range (the breakdowns' base; may differ from the daily statistics' count). */
    bookOrders: po.length,
    /** Orders counted by the daily statistics for the same range (the headline figure). */
    statOrders: Math.max(po.length, Math.round(pick('orders').value ?? 0)),
  };
}
