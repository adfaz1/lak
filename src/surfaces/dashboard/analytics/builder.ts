// Report builder («خصّص التقرير», Zid audit ops #1): pick metrics from the existing reports, group them by time or
// by a dimension, filter, choose a chart and compare. Every metric is computed with the same definition as the report
// it comes from, so the builder's total for a period equals that report's number (builder.test.ts proves it).
// Pure: no React. The specification lives in the URL so a saved view or a shared link reopens the same report.
import { CARRIERS, total, type CarrierId, type L, type Order } from '../../merchant/domain';
import type { DayStat } from '../../merchant/growth';
import { productIdForSku } from '../model/media';
import { TODAY, addDays, covered, daysOf, inRange, orderDay, range, type Range } from './range';
import { CHANNEL_LABEL, LEDGER_START, funnelDay, type Inputs, type ReportId, type Table, type Unit, type Cell } from './reports';

const l = (ar: string, en: string): L => ({ ar, en });
const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
const ratio = (a: number, b: number) => (b ? Math.round((a * 1000) / b) / 10 : null);
const pct = (cur: number | null, prev: number | null) => (cur === null || prev === null || prev === 0 ? null : Math.round(((cur - prev) * 1000) / prev) / 10);

/* ---------- Catalogue: metrics taken from the existing reports ---------- */

export type BMetric = 'gross' | 'discounts' | 'refunds' | 'net' | 'shipping' | 'orders' | 'aov' | 'units' | 'revenue' | 'customers' | 'new' | 'visits' | 'conversion';
type Kind = 'item' | 'order' | 'ledger' | 'series' | 'distinct';
export interface BMetricDef { id: BMetric; report: ReportId; label: L; hint: L; unit: Unit; kind: Kind; additive: boolean }
export const B_METRICS: BMetricDef[] = [
  { id: 'gross', report: 'sales', label: l('إجمالي المبيعات', 'Gross sales'), hint: l('سعر المنتجات × الكمية في الطلبات المدفوعة، قبل الخصومات. بلا الشحن.', 'Price × quantity in paid orders, before discounts. Shipping excluded.'), unit: 'money', kind: 'item', additive: true },
  { id: 'discounts', report: 'sales', label: l('الخصومات', 'Discounts'), hint: l('خصومات الكوبونات والعروض على الطلبات.', 'Coupon and offer discounts on orders.'), unit: 'money', kind: 'order', additive: true },
  { id: 'refunds', report: 'sales', label: l('الاستردادات', 'Refunds'), hint: l('من السجل المالي بتاريخ البيع؛ يبدأ 1 نوفمبر.', 'From the ledger by sale date; starts 1 Nov.'), unit: 'money', kind: 'ledger', additive: true },
  { id: 'net', report: 'sales', label: l('صافي المبيعات', 'Net sales'), hint: l('الإجمالي − الخصومات − الاستردادات. ليس ربحًا.', 'Gross − discounts − refunds. Not profit.'), unit: 'money', kind: 'ledger', additive: true },
  { id: 'shipping', report: 'sales', label: l('الشحن المحصّل', 'Shipping charged'), hint: l('رسوم الشحن التي دفعها العملاء.', 'Shipping fees customers paid.'), unit: 'money', kind: 'order', additive: true },
  { id: 'orders', report: 'sales', label: l('الطلبات', 'Orders'), hint: l('الطلبات المدفوعة؛ الدفع الفاشل لا يُحسب.', 'Paid orders; failed payments excluded.'), unit: 'count', kind: 'order', additive: true },
  { id: 'aov', report: 'sales', label: l('متوسط الطلب', 'Average order'), hint: l('(الإجمالي − الخصومات) ÷ الطلبات.', '(Gross − discounts) ÷ orders.'), unit: 'money', kind: 'order', additive: false },
  { id: 'units', report: 'products', label: l('القطع المباعة', 'Units sold'), hint: l('مجموع الكميات في الطلبات المدفوعة.', 'Total quantity in paid orders.'), unit: 'count', kind: 'item', additive: true },
  { id: 'revenue', report: 'channels', label: l('قيمة الطلبات', 'Order value'), hint: l('قيمة الطلبات المدفوعة بعد الخصم وشامل الشحن.', 'Paid order value after discounts, shipping included.'), unit: 'money', kind: 'order', additive: true },
  { id: 'customers', report: 'customers', label: l('عملاء اشتروا', 'Buying customers'), hint: l('عملاء لهم طلب مدفوع واحد على الأقل. لا يُجمعون عبر الصفوف.', 'Customers with at least one paid order. Not added up across rows.'), unit: 'count', kind: 'distinct', additive: false },
  { id: 'new', report: 'customers', label: l('عملاء جدد', 'New customers'), hint: l('أول طلب مدفوع لهم كان في الفترة.', 'Their first paid order was in the period.'), unit: 'count', kind: 'distinct', additive: false },
  { id: 'visits', report: 'funnel', label: l('الزيارات', 'Visits'), hint: l('جلسات المتجر في الأيام التي فيها بيانات زيارات.', 'Store sessions on days with visit data.'), unit: 'count', kind: 'series', additive: true },
  { id: 'conversion', report: 'funnel', label: l('معدل التحويل', 'Conversion rate'), hint: l('الطلبات ÷ الزيارات، على الأيام التي فيها بيانات زيارات.', 'Orders ÷ visits, on days with visit data.'), unit: 'percent', kind: 'series', additive: false },
];
const DEF = Object.fromEntries(B_METRICS.map((m) => [m.id, m])) as Record<BMetric, BMetricDef>;
export const isBMetric = (v: string): v is BMetric => v in DEF;
export const metricDef = (id: BMetric) => DEF[id];
export const MAX_METRICS = 6;

export type GroupBy = 'day' | 'week' | 'month' | 'channel' | 'city' | 'carrier' | 'product' | 'category';
export const GROUPS: GroupBy[] = ['day', 'week', 'month', 'channel', 'city', 'carrier', 'product', 'category'];
export const GROUP_LABEL: Record<GroupBy, L> = {
  day: l('اليوم', 'Day'), week: l('الأسبوع', 'Week'), month: l('الشهر', 'Month'), channel: l('القناة', 'Channel'), city: l('المدينة', 'City'),
  carrier: l('الناقل', 'Carrier'), product: l('المنتج', 'Product'), category: l('التصنيف', 'Category'),
};
export const isTime = (g: GroupBy) => g === 'day' || g === 'week' || g === 'month';
export type ChartType = 'line' | 'bar' | 'table';
export type FilterKey = 'channel' | 'city' | 'carrier' | 'category';
export const FILTER_KEYS: FilterKey[] = ['channel', 'city', 'carrier', 'category'];
const FQ: Record<FilterKey, string> = { channel: 'fch', city: 'fcity', carrier: 'fcar', category: 'fcat' };

export interface BuilderSpec { metrics: BMetric[]; groupBy: GroupBy; filters: Record<FilterKey, string[]>; chart: ChartType; chartMetric: BMetric }
export const BUILDER_KEYS = ['m', 'g', 'chart', 'cm', ...Object.values(FQ)];

/** The builder's settings from the URL. Unknown values are dropped; at least one metric is always chosen. */
export function readSpec(q: URLSearchParams): BuilderSpec {
  const ms = [...new Set((q.get('m') ?? '').split(',').filter(isBMetric))].slice(0, MAX_METRICS);
  const metrics: BMetric[] = ms.length ? ms : ['gross', 'orders'];
  const g = q.get('g') as GroupBy | null;
  const groupBy: GroupBy = g && GROUPS.includes(g) ? g : 'day';
  const c = q.get('chart');
  const chart: ChartType = c === 'bar' || c === 'table' ? c : 'line';
  const cm = q.get('cm');
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, (q.get(FQ[k]) ?? '').split(',').map((v) => v.trim()).filter(Boolean)])) as Record<FilterKey, string[]>;
  return { metrics, groupBy, filters, chart, chartMetric: cm && metrics.includes(cm as BMetric) ? (cm as BMetric) : metrics[0] };
}
/** URL keys for a spec (defaults left out so links stay short). */
export function specQuery(s: BuilderSpec): Record<string, string | undefined> {
  const def = s.metrics.join(',') === 'gross,orders';
  return {
    report: 'custom', m: def ? undefined : s.metrics.join(','), g: s.groupBy === 'day' ? undefined : s.groupBy, chart: s.chart === 'line' ? undefined : s.chart,
    cm: s.chartMetric === s.metrics[0] ? undefined : s.chartMetric,
    ...Object.fromEntries(FILTER_KEYS.map((k) => [FQ[k], s.filters[k].length ? s.filters[k].join(',') : undefined])),
  };
}
/** The chart actually drawn: a line needs a time axis; categories are drawn as bars. */
export const chartFor = (s: BuilderSpec): ChartType => (s.chart === 'line' && !isTime(s.groupBy) ? 'bar' : s.chart);
export const hasFilters = (s: BuilderSpec) => FILTER_KEYS.some((k) => s.filters[k].length > 0);

/** «Customise this report»: a starting spec close to the report the merchant is reading. */
export function specFromReport(id: ReportId | 'overview'): Partial<BuilderSpec> {
  switch (id) {
    case 'sales': return { metrics: ['gross', 'discounts', 'net', 'orders'], groupBy: 'day' };
    case 'products': return { metrics: ['units', 'gross'], groupBy: 'product', chart: 'bar' };
    case 'channels': return { metrics: ['revenue', 'orders'], groupBy: 'channel', chart: 'bar' };
    case 'customers': return { metrics: ['customers', 'new'], groupBy: 'week', chart: 'bar' };
    case 'funnel': return { metrics: ['visits', 'conversion'], groupBy: 'day' };
    default: return { metrics: ['gross', 'orders'], groupBy: 'day' };
  }
}

/* ---------- Dimensions ---------- */

const base = (s: string, sep: string) => s.split(sep)[0].trim();
const custKey = (o: Order) => o.customerId ?? o.customer.en;
export const carrierOf = (o: Order): CarrierId | 'none' => o.fulfilments.find((f) => f.carrier && !f.voided)?.carrier ?? 'none';
const cityKey = (o: Order) => base(o.city.en, ',');
type Products = Inputs['products'];
const productOf = (sku: string) => productIdForSku(sku) ?? sku;
const categoryOf = (products: Products, sku: string) => products.find((p) => p.id === productIdForSku(sku))?.category?.en ?? 'none';

/** Values a filter can take in the order book, with their names (for the filter chips). */
export function filterOptions(x: Pick<Inputs, 'orders' | 'products'>): Record<FilterKey, { key: string; label: L }[]> {
  const paid = x.orders.filter((o) => o.pay !== 'failed');
  const uniq = (xs: { key: string; label: L }[]) => [...new Map(xs.map((v) => [v.key, v])).values()];
  return {
    channel: uniq(paid.map((o) => ({ key: o.channel, label: CHANNEL_LABEL[o.channel] }))),
    city: uniq(paid.map((o) => ({ key: cityKey(o), label: { ar: base(o.city.ar, '،'), en: cityKey(o) } }))).sort((a, b) => a.key.localeCompare(b.key)),
    carrier: uniq(paid.map((o) => { const c = carrierOf(o); return { key: c, label: c === 'none' ? l('لم يُشحن بعد', 'Not shipped yet') : CARRIERS[c].name }; })),
    category: uniq(x.products.filter((p) => p.category).map((p) => ({ key: p.category.en, label: p.category }))),
  };
}

/* ---------- Computation ---------- */

export type Values = Record<BMetric, number | null>;
export interface Bucket { key: string; label: L | null; from?: string; to?: string; values: Values }
export interface BuilderResult { rows: Bucket[]; prev: Bucket[] | null; total: Values; prevTotal: Values | null; notes: L[]; itemLevel: boolean }

function aggregate(x: Inputs, os: Order[], itemOk: (sku: string) => boolean, itemLevel: boolean, days: Range | null, ledger: boolean, series: boolean, first: Map<string, string>, period: Range): Values {
  const items = os.flatMap((o) => o.items.filter((i) => itemOk(i.sku)).map((i) => ({ o, i })));
  const withItems = itemLevel ? [...new Set(items.map((z) => z.o))] : os;
  const gross = sum(items, (z) => z.i.qty * z.i.unit);
  const discounts = itemLevel ? null : sum(os, (o) => o.discount ?? 0);
  const ledgerOk = ledger && !!days && days.from >= LEDGER_START;
  const refunds = ledgerOk ? sum(x.txs.filter((t) => t.type === 'refund' && inRange(t.saleDay, days)), (t) => t.amount) : null;
  const custs = new Set(withItems.map(custKey));
  let visits: number | null = null, conversion: number | null = null;
  if (series && days) {
    const ds = x.series.filter((d: DayStat) => inRange(d.date, days));
    if (ds.length >= days.days) {
      const known = ds.map(funnelDay).filter((k): k is NonNullable<typeof k> => !!k);
      if (known.length) { visits = sum(known, (k) => k.visits); conversion = ratio(sum(known, (k) => k.orders), visits); }
    }
  }
  return {
    gross, discounts, refunds,
    net: ledger && discounts !== null ? gross - discounts - (refunds ?? 0) : null,
    shipping: itemLevel ? null : sum(os, (o) => o.fee),
    orders: withItems.length,
    aov: itemLevel ? null : os.length ? Math.round((gross - (discounts ?? 0)) / os.length) : null,
    units: sum(items, (z) => z.i.qty),
    revenue: itemLevel ? null : sum(os, total),
    customers: custs.size,
    new: [...custs].filter((k) => inRange(first.get(k) ?? '', period)).length,
    visits, conversion,
  };
}

/** Time buckets of a range: days, 7-day weeks from its first day, or calendar months clipped to it. */
export function timeBuckets(r: Range, g: 'day' | 'week' | 'month'): { key: string; from: string; to: string }[] {
  if (g === 'day') return daysOf(r).map((d) => ({ key: d, from: d, to: d }));
  const out: { key: string; from: string; to: string }[] = [];
  let from = r.from;
  while (from <= r.to) {
    let to = g === 'week' ? addDays(from, 6) : addDays(`${addDays(`${from.slice(0, 8)}28`, 4).slice(0, 8)}01`, -1);
    if (to > r.to) to = r.to;
    out.push({ key: g === 'week' ? from : from.slice(0, 7), from, to });
    from = addDays(to, 1);
  }
  return out;
}

function runOne(x: Inputs, s: BuilderSpec, r: Range, first: Map<string, string>): { rows: Bucket[]; total: Values } {
  const f = s.filters;
  const itemLevel = s.groupBy === 'product' || s.groupBy === 'category' || f.category.length > 0;
  const pure = !hasFilters(s);
  const timeG = isTime(s.groupBy);
  const catOk = (sku: string) => !f.category.length || f.category.includes(categoryOf(x.products, sku));
  const os = x.orders.filter((o) => o.pay !== 'failed' && inRange(orderDay(o), r)
    && (!f.channel.length || f.channel.includes(o.channel)) && (!f.city.length || f.city.includes(cityKey(o)))
    && (!f.carrier.length || f.carrier.includes(carrierOf(o))) && (!f.category.length || o.items.some((i) => catOk(i.sku))));
  const ledger = timeG && pure, series = timeG && pure;
  const total = aggregate(x, os, catOk, itemLevel, r, ledger, series, first, r);
  let rows: Bucket[];
  if (timeG) {
    rows = timeBuckets(r, s.groupBy as 'day' | 'week' | 'month').map((b) => {
      const br = range(b.from, b.to);
      return { key: b.key, label: null, from: b.from, to: b.to, values: aggregate(x, os.filter((o) => inRange(orderDay(o), br)), catOk, itemLevel, br, ledger, series, first, r) };
    });
  } else {
    const m = new Map<string, { label: L; os: Order[]; sku?: (sku: string) => boolean }>();
    const put = (key: string, label: L, o: Order) => { const cur = m.get(key) ?? { label, os: [] }; if (!cur.os.includes(o)) cur.os.push(o); m.set(key, cur); };
    for (const o of os) {
      if (s.groupBy === 'channel') put(o.channel, CHANNEL_LABEL[o.channel], o);
      else if (s.groupBy === 'city') put(cityKey(o), { ar: base(o.city.ar, '،'), en: cityKey(o) }, o);
      else if (s.groupBy === 'carrier') { const c = carrierOf(o); put(c, c === 'none' ? l('لم يُشحن بعد', 'Not shipped yet') : CARRIERS[c].name, o); }
      else for (const i of o.items) {
        if (!catOk(i.sku)) continue;
        if (s.groupBy === 'product') { const pid = productOf(i.sku); put(pid, x.products.find((p) => p.id === pid)?.name ?? i.name, o); }
        else { const p = x.products.find((pp) => pp.id === productIdForSku(i.sku)); put(p?.category?.en ?? 'none', p?.category ?? l('بلا تصنيف', 'No category'), o); }
      }
    }
    rows = [...m.entries()].map(([key, v]) => {
      const own = (sku: string) => catOk(sku) && (s.groupBy === 'product' ? productOf(sku) === key : s.groupBy === 'category' ? categoryOf(x.products, sku) === key : true);
      return { key, label: v.label, values: aggregate(x, v.os, own, itemLevel, null, false, false, first, r) };
    });
  }
  return { rows, total };
}

/**
 * Run a spec on a period and its comparison. The comparison is withheld (null) when the order book does not cover it,
 * exactly like the reports. Time buckets of the comparison are aligned by position; categories by key.
 */
export function runBuilder(x: Inputs, s: BuilderSpec, r: Range, c: Range | null): BuilderResult {
  const first = new Map<string, string>();
  for (const o of x.orders) if (o.pay !== 'failed') { const k = custKey(o), d = orderDay(o); if (!first.has(k) || d < first.get(k)!) first.set(k, d); }
  const start = x.orders.reduce((m, o) => (orderDay(o) < m ? orderDay(o) : m), TODAY);
  const a = runOne(x, s, r, first);
  const seriesOnly = s.metrics.every((m) => DEF[m].kind === 'series');
  const b = c && (covered(c, start) || seriesOnly) ? runOne(x, s, c, first) : null;
  const sortBy = s.metrics[0];
  if (!isTime(s.groupBy)) a.rows.sort((p, q) => (q.values[sortBy] ?? -1) - (p.values[sortBy] ?? -1));
  const itemLevel = s.groupBy === 'product' || s.groupBy === 'category' || s.filters.category.length > 0;
  const notes: L[] = [];
  const has = (k: Kind) => s.metrics.some((m) => DEF[m].kind === k);
  if (itemLevel && s.metrics.some((m) => ['discounts', 'shipping', 'revenue', 'aov', 'net'].includes(m))) notes.push(l('الخصومات والشحن وقيمة الطلب تخص الطلب كله ولا تُقسَّم على المنتجات أو التصنيفات: تظهر «—».', 'Discounts, shipping and order value belong to the whole order and are not split by product or category: shown as “—”.'));
  if ((has('ledger') || has('series')) && (!isTime(s.groupBy) || hasFilters(s))) notes.push(l('الاستردادات والصافي والزيارات والتحويل متاحة بالتجميع الزمني وبلا فلاتر فقط: السجل المالي والزيارات غير مصنفة بالقناة أو المدينة.', 'Refunds, net, visits and conversion are available by time and without filters only: the ledger and visits are not tagged by channel or city.'));
  if (has('ledger') && isTime(s.groupBy) && !hasFilters(s) && r.from < LEDGER_START) notes.push(l('السجل المالي يبدأ 1 نوفمبر؛ قبله الاستردادات «لا بيانات» والصافي قبل الاستردادات.', 'The ledger starts 1 Nov; before that refunds show no data and net is before refunds.'));
  if (c && !b) notes.push(l('لا مقارنة: دفتر الطلبات لا يغطي فترة المقارنة كاملة.', 'No comparison: the order book does not cover the whole comparison period.'));
  return { rows: a.rows, prev: b?.rows ?? null, total: a.total, prevTotal: b?.total ?? null, notes, itemLevel };
}

/** The comparison bucket for a row: same position for time, same key for categories. */
export function prevOf(res: BuilderResult, s: BuilderSpec, i: number): Bucket | null {
  if (!res.prev) return null;
  return isTime(s.groupBy) ? res.prev[i] ?? null : res.prev.find((p) => p.key === res.rows[i].key) ?? null;
}

/** The result as a report table (total row first), so it renders and exports as CSV like every other report. */
export function builderTable(res: BuilderResult, s: BuilderSpec, labelOf: (b: Bucket) => L): Table {
  const compare = !!res.prev;
  const cols: Table['cols'] = [{ key: 'group', label: GROUP_LABEL[s.groupBy], unit: 'text' }];
  s.metrics.forEach((m, i) => {
    const d = DEF[m];
    cols.push({ key: m, label: d.label, hint: d.hint, unit: d.unit, end: true, hideOnPhone: i >= 2 });
    if (compare) {
      cols.push({ key: `${m}:prev`, label: l(`${d.label.ar} (المقارنة)`, `${d.label.en} (comparison)`), unit: d.unit, end: true, hideOnPhone: true });
      cols.push({ key: `${m}:delta`, label: l('التغير', 'Change'), unit: 'delta', end: true, hideOnPhone: i >= 1 });
    }
  });
  const row = (label: L, v: Values, p: Values | null, strong = false) => {
    const out: Record<string, Cell> = { group: label, ...(strong ? { _strong: 1 } : {}) };
    for (const m of s.metrics) {
      out[m] = v[m];
      if (compare) { out[`${m}:prev`] = p ? p[m] : null; out[`${m}:delta`] = p ? pct(v[m], p[m]) : null; }
    }
    return out;
  };
  return {
    id: 'custom', title: l('النتائج', 'Results'),
    hint: l('السطر الأول مجموع الفترة ويساوي رقم التقرير الأصلي للإعدادات نفسها.', 'The first line is the period total; it equals the original report’s number for the same settings.'),
    cols,
    rows: [row(l('مجموع الفترة', 'Period total'), res.total, res.prevTotal, true), ...res.rows.map((b, i) => row(labelOf(b), b.values, prevOf(res, s, i)?.values ?? null))],
    empty: l('لا طلبات تطابق الإعدادات', 'No orders match these settings'),
  };
}
