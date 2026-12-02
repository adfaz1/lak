// Scheduled reports free app: pure rules. Which numbers, how often, to whom; the period each report covers (Riyadh
// calendar days) and the numbers themselves, computed from the real order book, carts and stock, with the change
// against the period before. Sending is simulated: a run is recorded with the numbers it would carry.
import type { L, Order } from '../../../merchant/domain';
import { total } from '../../../merchant/domain';
import { collected, placedAt } from '../../../merchant/ops';
import type { Cart } from '../../../merchant/growth';
import { lowStock, type Level } from '../../../merchant/inventory';

export type MetricId = 'sales' | 'orders' | 'aov' | 'refunds' | 'newCustomers' | 'carts' | 'lowStock' | 'top';
export const METRICS: MetricId[] = ['sales', 'orders', 'aov', 'refunds', 'newCustomers', 'carts', 'lowStock', 'top'];
export const METRIC_LABEL: Record<MetricId, L> = {
  sales: { ar: 'المبيعات المحصّلة', en: 'Sales collected' },
  orders: { ar: 'الطلبات', en: 'Orders' },
  aov: { ar: 'متوسط قيمة الطلب', en: 'Average order value' },
  refunds: { ar: 'المبالغ المستردة', en: 'Refunds' },
  newCustomers: { ar: 'عملاء جدد', en: 'New customers' },
  carts: { ar: 'سلات متروكة', en: 'Abandoned carts' },
  lowStock: { ar: 'أصناف منخفضة المخزون', en: 'Low-stock SKUs' },
  top: { ar: 'الأكثر مبيعًا', en: 'Best sellers' },
};
/** Money metrics are halalas. */
export const MONEY: MetricId[] = ['sales', 'aov', 'refunds'];

export type Freq = 'daily' | 'weekly' | 'monthly';
export interface ReportRun { id: string; at: string; by: string; period: { from: string; to: string }; to: string[]; kind: 'test' | 'scheduled'; values: Partial<Record<MetricId, number>> }
export interface ReportSettings extends Record<string, unknown> {
  metrics: MetricId[];
  freq: Freq;
  /** Hour of day (Riyadh) the email goes out. */
  hour: number;
  recipients: string[];
  lang: 'ar' | 'en';
  runs: ReportRun[];
}
export const REPORT_DEFAULTS: ReportSettings = { metrics: ['sales', 'orders', 'aov', 'top', 'lowStock'], freq: 'weekly', hour: 8, recipients: [], lang: 'ar', runs: [] };

export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
/** Comma, Arabic comma, space or newline separated addresses, lower-cased and de-duplicated. */
export const parseRecipients = (s: string) => [...new Set(s.split(/[\s,،;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];
export type ReportError = 'metrics' | 'recipients' | 'email' | 'tooMany' | 'hour';
export const MAX_RECIPIENTS = 5;
export function reportErrors(s: Pick<ReportSettings, 'metrics' | 'recipients' | 'hour'>): ReportError[] {
  const e: ReportError[] = [];
  if (!s.metrics.length) e.push('metrics');
  if (!s.recipients.length) e.push('recipients');
  else if (s.recipients.some((r) => !validEmail(r))) e.push('email');
  if (s.recipients.length > MAX_RECIPIENTS) e.push('tooMany');
  if (!Number.isInteger(s.hour) || s.hour < 0 || s.hour > 23) e.push('hour');
  return e;
}

const DAY = 86_400_000;
const RIYADH = 3 * 3_600_000;
export const riyadhDay = (ms: number) => new Date(ms + RIYADH).toISOString().slice(0, 10);
const dayStart = (day: string) => Date.parse(`${day}T00:00:00Z`) - RIYADH;
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export interface Period { from: string; to: string }
/** The period a report sent at `now` covers: yesterday, the 7 days ending yesterday, or last calendar month. */
export function periodFor(freq: Freq, now: number): Period {
  const today = riyadhDay(now);
  const y = addDays(today, -1);
  if (freq === 'daily') return { from: y, to: y };
  if (freq === 'weekly') return { from: addDays(today, -7), to: y };
  const first = `${today.slice(0, 8)}01`;
  const last = addDays(first, -1);
  return { from: `${last.slice(0, 8)}01`, to: last };
}
/** The same-length period just before. */
export function previous(p: Period, freq: Freq): Period {
  if (freq === 'monthly') { const last = addDays(p.from, -1); return { from: `${last.slice(0, 8)}01`, to: last }; }
  const len = Math.round((Date.parse(p.to) - Date.parse(p.from)) / DAY) + 1;
  return { from: addDays(p.from, -len), to: addDays(p.from, -1) };
}

/** Next send time (epoch ms) after `now`: daily at `hour`, weekly on Sunday, monthly on the 1st. */
export function nextSend(freq: Freq, hour: number, now: number): number {
  let day = riyadhDay(now);
  for (let i = 0; i < 40; i++) {
    const at = dayStart(day) + hour * 3_600_000;
    const d = new Date(Date.parse(`${day}T00:00:00Z`));
    const ok = freq === 'daily' || (freq === 'weekly' && d.getUTCDay() === 0) || (freq === 'monthly' && d.getUTCDate() === 1);
    if (ok && at > now) return at;
    day = addDays(day, 1);
  }
  return now;
}

export interface Numbers { values: Record<Exclude<MetricId, 'top'>, number>; top: { name: L; units: number }[] }
export function numbers(orders: Order[], carts: Cart[], levels: Level[], p: Period, now: number): Numbers {
  const from = dayStart(p.from), to = dayStart(p.to) + DAY;
  const inP = (t: number) => t >= from && t < to;
  const live = orders.filter((o) => !o.cancelled);
  const mine = live.filter((o) => inP(placedAt(o, now)));
  const sales = mine.reduce((s, o) => s + collected(o), 0);
  const paid = mine.filter((o) => collected(o) > 0);
  const refunds = mine.reduce((s, o) => s + o.refunds.filter((r) => r.status === 'confirmed').reduce((a, r) => a + r.amount, 0), 0);
  // New customer = their first ever order falls in the period.
  const first = new Map<string, number>();
  for (const o of live) { const k = o.customerId ?? o.customer.en; const t = placedAt(o, now); if (!first.has(k) || t < first.get(k)!) first.set(k, t); }
  const newCustomers = [...first.values()].filter(inP).length;
  const cartsN = carts.filter((c) => !c.purchased && inP(now - c.hoursAgo * 3_600_000)).length;
  const units = new Map<string, { name: L; units: number }>();
  for (const o of mine) for (const i of o.items) { const u = units.get(i.sku) ?? { name: i.name, units: 0 }; u.units += i.qty; units.set(i.sku, u); }
  return {
    values: { sales, orders: mine.length, aov: paid.length ? Math.round(paid.reduce((s, o) => s + total(o), 0) / paid.length) : 0, refunds, newCustomers, carts: cartsN, lowStock: lowStock(levels).length },
    top: [...units.values()].sort((a, b) => b.units - a.units).slice(0, 3),
  };
}
/** Percentage change, null when there is nothing to compare with. */
export const change = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);
export const nextRunId = (runs: ReportRun[]) => `RPT-${String(runs.length + 1).padStart(3, '0')}`;
