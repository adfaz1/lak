// «المخزون: القيمة والدوران» (Zid audit ops #2): stock value at cost, turnover, days of cover and dead stock, with an
// action per row: «أعد الطلب» (supplier purchase orders app) when stock runs short, «اعمل عرضًا» (a prefilled
// automatic offer) for dead stock. Data only: levels from inventory, costs from products, sales from the order book.
import type { L } from '../../merchant/domain';
import { skusOf, type Product } from '../../merchant/catalog';
import { available, type Level } from '../../merchant/inventory';
import { couponQuery } from '../../merchant/prefill';
import { link } from '../../../core/router';
import { productIdForSku } from '../model/media';
import { TODAY, addDays, covered, diffDays, orderDay, ordersIn, pct, type Range } from './range';
import type { Cell, Inputs, Metric, Report, Unit } from './reports';

const l = (ar: string, en: string): L => ({ ar, en });
const metric = (id: string, label: L, hint: L, unit: Unit, value: number | null, prev: number | null, invert = false): Metric =>
  ({ id, label, hint, unit, value, prev, delta: pct(value, prev), invert });

export const DEAD_DAYS = [30, 60, 90] as const;
export type DeadDays = (typeof DEAD_DAYS)[number];
export const parseDead = (v: string | null): DeadDays => (v === '60' ? 60 : v === '90' ? 90 : 30);
/** Below this many days of cover a product is «runs out soon». */
export const LOW_COVER_DAYS = 14;

export type StockStatus = 'out' | 'low' | 'dead' | 'ok' | 'new';
export interface StockRow {
  productId: string; name: L; onHand: number; avail: number; cost: number | null; value: number | null;
  sold: number; perDay: number; cover: number | null; lastSale: string | null; status: StockStatus;
}

/**
 * One row per stocked product (physical or food, not archived). value = units on hand × unit cost (null without a
 * cost). sold = units in paid orders of the period; cover = available ÷ (sold ÷ days). Dead = stock on hand and no
 * sale in the last `dead` days up to the period's end; when the order book is shorter than that, a product with no
 * sale is «new / not enough history», never called dead.
 */
export function stockRows(x: Pick<Inputs, 'orders' | 'products' | 'levels'>, r: Range, dead: DeadDays): StockRow[] {
  const levels: Level[] = x.levels ?? [];
  const os = ordersIn(x.orders, r);
  const paid = x.orders.filter((o) => o.pay !== 'failed');
  const start = paid.reduce((m, o) => (orderDay(o) < m ? orderDay(o) : m), TODAY);
  const deadFrom = addDays(r.to, -(dead - 1));
  const enough = deadFrom >= start;
  return x.products.filter((p: Product) => p.status !== 'archived' && (p.type === 'physical' || p.type === 'food')).map((p) => {
    const skus = skusOf(p);
    const mine = levels.filter((v) => skus.includes(v.sku));
    const onHand = mine.reduce((s, v) => s + v.onHand, 0);
    const avail = mine.reduce((s, v) => s + Math.max(0, available(v)), 0);
    const isMine = (sku: string) => productIdForSku(sku) === p.id || skus.includes(sku);
    const sold = os.reduce((s, o) => s + o.items.filter((i) => isMine(i.sku)).reduce((n, i) => n + i.qty, 0), 0);
    const lastSale = paid.filter((o) => orderDay(o) <= r.to && o.items.some((i) => isMine(i.sku))).reduce<string | null>((m, o) => (!m || orderDay(o) > m ? orderDay(o) : m), null);
    const perDay = sold / r.days;
    const cost = p.cost ?? null;
    const cover = perDay > 0 ? Math.floor(avail / perDay) : null;
    const soldRecently = !!lastSale && lastSale >= deadFrom;
    const status: StockStatus = avail <= 0 && onHand <= 0 ? 'out'
      : onHand > 0 && !soldRecently ? (enough ? 'dead' : 'new')
        : cover !== null && cover <= LOW_COVER_DAYS ? 'low' : avail <= 0 ? 'out' : 'ok';
    return { productId: p.id, name: p.name, onHand, avail, cost, value: cost === null ? null : onHand * cost, sold, perDay, cover, lastSale, status };
  });
}

const STATUS_LABEL: Record<StockStatus, L> = {
  out: l('نفد', 'Sold out'), low: l('ينفد قريبًا', 'Runs out soon'), dead: l('راكد', 'Dead stock'), ok: l('سليم', 'Healthy'), new: l('سجل قصير', 'Short history'),
};
const ORDER: Record<StockStatus, number> = { out: 0, low: 1, dead: 2, new: 3, ok: 4 };

/** Link for «اعمل عرضًا»: a new automatic offer, 20% on this product, prefilled (the merchant still reviews and saves). */
export const offerHref = (productId: string) => link('/dashboard/marketing/coupons/new', { auto: '1', ...couponQuery({ type: 'percent', value: '20', scope: 'product', ids: [productId] }) });
/** Link for «أعد الطلب»: the supplier purchase orders app, reorder suggestions. */
export const reorderHref = () => link('/dashboard/apps/free/purchase');

export function inventoryReport(x: Inputs, r: Range, c: Range | null, q: Record<string, string | undefined> = {}): Report {
  const dead = parseDead(q.dead ?? null);
  const hasLevels = !!x.levels?.length;
  const rows = hasLevels ? stockRows(x, r, dead) : [];
  const valued = rows.filter((z) => z.value !== null);
  const value = hasLevels ? valued.reduce((s, z) => s + (z.value ?? 0), 0) : null;
  const units = hasLevels ? rows.reduce((s, z) => s + z.onHand, 0) : null;
  const cogsOf = (rr: Range) => stockRows(x, rr, dead).reduce((s, z) => s + (z.cost === null ? 0 : z.sold * z.cost), 0);
  const cogs = hasLevels ? cogsOf(r) : null;
  const cOk = !!c && covered(c, x.orders.reduce((m, o) => (orderDay(o) < m ? orderDay(o) : m), TODAY));
  const cogsPrev = hasLevels && c && cOk ? cogsOf(c) : null;
  const turnover = value && cogs !== null ? Math.round((cogs * 100) / value) / 100 : null;
  const yearly = turnover === null ? null : Math.round(((turnover * 365) / r.days) * 10) / 10;
  const totalAvail = rows.reduce((s, z) => s + z.avail, 0), totalPerDay = rows.reduce((s, z) => s + z.perDay, 0);
  const cover = hasLevels && totalPerDay > 0 ? Math.floor(totalAvail / totalPerDay) : null;
  const deadRows = rows.filter((z) => z.status === 'dead');
  const deadValue = hasLevels ? deadRows.reduce((s, z) => s + (z.value ?? 0), 0) : null;
  const noCost = rows.filter((z) => z.cost === null && z.onHand > 0).length;
  const sorted = [...rows].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (b.value ?? -1) - (a.value ?? -1));
  const ago = (d: string | null) => (d ? diffDays(d, r.to) : null);
  return {
    id: 'inventory',
    metrics: [
      metric('value', l('قيمة المخزون بالتكلفة', 'Stock value at cost'), l('الكمية في المستودعات × تكلفة الوحدة المسجلة في المنتج، الآن. منتج بلا تكلفة لا يُحسب.', 'Units on hand in every location × the unit cost recorded on the product, now. Products without a cost are left out.'), 'money', value, null),
      metric('units', l('القطع في المستودعات', 'Units on hand'), l('كل القطع الموجودة فعليًا، شاملة المحجوزة لطلبات لم تُشحن.', 'Every unit physically held, including units reserved for unshipped orders.'), 'count', units, null),
      metric('turnover', l('دوران المخزون', 'Stock turnover'), l(`تكلفة المباع في الفترة ÷ قيمة المخزون الحالية. ${yearly === null ? '' : `بالسنة ≈ ${yearly} مرة.`} لا نملك لقطات مخزون سابقة، فالمقام هو المخزون الحالي.`, `Cost of units sold in the period ÷ current stock value. ${yearly === null ? '' : `≈ ${yearly}× a year.`} There are no past stock snapshots, so the base is today’s stock.`), 'count', turnover, null),
      metric('cover', l('أيام التغطية', 'Days of cover'), l('المتاح للبيع ÷ متوسط البيع اليومي في الفترة: كم يومًا يكفي المخزون بالمعدل الحالي.', 'Available to sell ÷ average daily sales in the period: how many days stock lasts at the current pace.'), 'count', cover, null),
      metric('dead', l(`راكد (بلا بيع ${dead} يومًا)`, `Dead stock (no sale in ${dead} days)`), l('قيمة المنتجات التي في مستودعك ولم تُبع منها قطعة خلال المدة حتى نهاية الفترة، بالتكلفة.', 'Value at cost of products you hold that sold nothing in that many days up to the period’s end.'), 'money', deadValue, null, true),
      metric('cogs', l('تكلفة المباع', 'Cost of units sold'), l('القطع المباعة في الفترة × تكلفتها. للمنتجات التي لها تكلفة فقط.', 'Units sold in the period × their cost. Products with a cost only.'), 'money', cogs, cogsPrev),
    ],
    tables: [{
      id: 'inventory', title: l('لكل منتج', 'Per product'),
      hint: l(`مرتبة: النافد ثم ما ينفد خلال ${LOW_COVER_DAYS} يومًا ثم الراكد. «سجل قصير»: لا مبيعات لكن دفتر الطلبات أقصر من المدة، فلا نحكم بالركود.`, `Sorted: sold out, then running out within ${LOW_COVER_DAYS} days, then dead stock. “Short history”: no sales, but the order book is shorter than the window, so we don’t call it dead.`),
      cols: [
        { key: 'product', label: l('المنتج', 'Product'), unit: 'product' },
        { key: 'status', label: l('الحالة', 'Status'), unit: 'text' },
        { key: 'onHand', label: l('في المستودع', 'On hand'), unit: 'count', end: true, hideOnPhone: true },
        { key: 'value', label: l('القيمة بالتكلفة', 'Value at cost'), unit: 'money', end: true, hideOnPhone: true },
        { key: 'sold', label: l('مباع في الفترة', 'Sold in period'), unit: 'count', end: true, hideOnPhone: true },
        { key: 'cover', label: l('أيام التغطية', 'Days of cover'), hint: l('«—» = لا مبيعات في الفترة.', '“—” = no sales in the period.'), unit: 'count', end: true, hideOnPhone: true },
        { key: 'lastSale', label: l('آخر بيع قبل (يوم)', 'Last sale (days ago)'), unit: 'count', end: true, hideOnPhone: true },
        { key: 'action', label: l('الإجراء', 'Action'), unit: 'action' },
      ],
      rows: sorted.map((z) => {
        const act: L | null = z.status === 'out' || z.status === 'low' ? l('أعد الطلب', 'Reorder') : z.status === 'dead' ? l('اعمل عرضًا', 'Make an offer') : null;
        const row: Record<string, Cell> = { _pid: z.productId, product: z.name, status: STATUS_LABEL[z.status], onHand: z.onHand, value: z.value, sold: z.sold, cover: z.cover, lastSale: ago(z.lastSale), action: act };
        if (act) row['_href:action'] = z.status === 'dead' ? offerHref(z.productId) : reorderHref();
        return row;
      }),
      empty: l('لا مخزون مسجل للمنتجات', 'No stock recorded for products'),
    }],
    notes: [
      ...(hasLevels ? [] : [l('لا بيانات مخزون: افتح المخزون أولًا.', 'No stock data: open Inventory first.')]),
      ...(noCost ? [l(`${noCost} منتج في المستودع بلا تكلفة مسجلة، فلا يدخل في القيمة والدوران. أضف التكلفة في المنتج.`, `${noCost} product(s) in stock have no recorded cost, so they are left out of value and turnover. Add the cost on the product.`)] : []),
      l('القيمة والدوران والتغطية للمخزون الآن؛ المقارنة متاحة لتكلفة المباع فقط لأن المخزون لا يُحفظ يوميًا.', 'Value, turnover and cover use stock as it is now; only cost of units sold has a comparison because stock is not kept day by day.'),
    ],
    source: l('المخزون والمنتجات ودفتر الطلبات', 'Inventory, products and order book'),
  };
}
