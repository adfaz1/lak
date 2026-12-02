// Supplier purchase orders free app: pure rules. Sales rate per SKU from the order book, reorder suggestions from that
// rate, the stock available and what is already on order, and a purchase order's life: draft → sent (simulated
// message to the supplier) → partly or fully received into a chosen location, written to stock with a stock-log line.
import type { L, LocId, Order } from '../../../merchant/domain';
import type { Product } from '../../../merchant/catalog';
import { adjust, available, type Level, type StockLog } from '../../../merchant/inventory';
import { placedAt } from '../../../merchant/ops';

export interface Supplier { id: string; name: string; contact: string; email: string; phone: string; leadDays: number }
export type PoStatus = 'draft' | 'sent' | 'partial' | 'received' | 'cancelled';
export interface PoLine { sku: string; name: L; variant: string; qty: number; received: number; cost: number }
export interface PoEvent { at: string; by: string; what: L }
export interface PurchaseOrder { id: string; supplier: string; loc: LocId; status: PoStatus; lines: PoLine[]; createdAt: string; by: string; sentAt?: string; note: string; log: PoEvent[] }
export interface PurchaseSettings extends Record<string, unknown> {
  suppliers: Supplier[];
  /** Supplier per product id (all its variants). */
  assign: Record<string, string>;
  pos: PurchaseOrder[];
  /** Days of sales a reorder should cover after it arrives. */
  coverDays: number;
  /** Days of sales history the rate is measured over. */
  windowDays: number;
}
export const PURCHASE_DEFAULTS: PurchaseSettings = { suppliers: [], assign: {}, pos: [], coverDays: 30, windowDays: 30 };

const l = (ar: string, en: string): L => ({ ar, en });
export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

export type SupplierError = 'name' | 'email' | 'phone' | 'lead' | 'taken';
export function supplierErrors(s: Supplier, all: Supplier[]): SupplierError[] {
  const e: SupplierError[] = [];
  if (!s.name.trim()) e.push('name');
  else if (all.some((x) => x.id !== s.id && x.name.trim().toLowerCase() === s.name.trim().toLowerCase())) e.push('taken');
  if (s.email.trim() && !validEmail(s.email)) e.push('email');
  if (!s.email.trim() && !s.phone.trim()) e.push('email');
  if (s.phone.trim() && !/^\+?[\d\s-]{7,16}$/.test(s.phone.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)))) e.push('phone');
  if (!Number.isInteger(s.leadDays) || s.leadDays < 1 || s.leadDays > 120) e.push('lead');
  return e;
}
export const nextSupplierId = (all: Supplier[]) => `SUP-${Math.max(0, ...all.map((s) => Number(s.id.slice(4)) || 0)) + 1}`;
export const nextPoId = (all: PurchaseOrder[]) => `PO-${Math.max(1000, ...all.map((p) => Number(p.id.slice(3)) || 0)) + 1}`;

/** Units sold per day per SKU over the last `days` days (cancelled orders excluded). */
export function salesRate(orders: Order[], now: number, days: number): Record<string, number> {
  const from = now - days * 86_400_000;
  const sold: Record<string, number> = {};
  for (const o of orders) {
    if (o.cancelled) continue;
    const t = placedAt(o, now);
    if (t < from || t > now) continue;
    for (const i of o.items) sold[i.sku] = (sold[i.sku] ?? 0) + i.qty;
  }
  return Object.fromEntries(Object.entries(sold).map(([k, v]) => [k, v / days]));
}

/** Units still expected on sent or partly received orders, per SKU. */
export function onOrder(pos: PurchaseOrder[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of pos) if (p.status === 'sent' || p.status === 'partial') for (const x of p.lines) out[x.sku] = (out[x.sku] ?? 0) + Math.max(0, x.qty - x.received);
  return out;
}

export interface SkuRow { sku: string; productId: string; name: L; variant: string; cost: number }
export function skuRows(products: Pick<Product, 'id' | 'name' | 'status' | 'type' | 'sku' | 'variants' | 'cost' | 'price'>[]): SkuRow[] {
  return products.filter((p) => p.status !== 'archived' && (p.type === 'physical' || p.type === 'food')).flatMap((p) => {
    const cost = p.cost ?? 0;
    return p.variants.length ? p.variants.map((v) => ({ sku: v.sku, productId: p.id, name: p.name, variant: [v.color, v.size].filter(Boolean).join(' / '), cost })) : [{ sku: p.sku, productId: p.id, name: p.name, variant: '', cost }];
  });
}

export interface Suggestion extends SkuRow { perDay: number; avail: number; incoming: number; daysLeft: number | null; lead: number; need: number; suggest: number; supplier: string | null }
/**
 * Reorder when the stock available everywhere plus what is on order won't last the supplier's lead time plus the
 * cover period at the current sales rate. Suggested quantity tops it up to that. SKUs with no sales are not suggested.
 */
export function suggestions(rows: SkuRow[], levels: Level[], rate: Record<string, number>, pos: PurchaseOrder[], s: Pick<PurchaseSettings, 'suppliers' | 'assign' | 'coverDays'>): Suggestion[] {
  const inc = onOrder(pos);
  return rows.map((r) => {
    const avail = levels.filter((x) => x.sku === r.sku).reduce((n, x) => n + Math.max(0, available(x)), 0);
    const perDay = rate[r.sku] ?? 0;
    const supplier = s.assign[r.productId] && s.suppliers.some((x) => x.id === s.assign[r.productId]) ? s.assign[r.productId] : null;
    const lead = s.suppliers.find((x) => x.id === supplier)?.leadDays ?? 7;
    const need = Math.ceil(perDay * (lead + s.coverDays));
    const incoming = inc[r.sku] ?? 0;
    return { ...r, perDay, avail, incoming, daysLeft: perDay > 0 ? Math.floor(avail / perDay) : null, lead, need, suggest: perDay > 0 ? Math.max(0, need - avail - incoming) : 0, supplier };
  }).filter((x) => x.suggest > 0).sort((a, b) => (a.daysLeft ?? 9e9) - (b.daysLeft ?? 9e9) || b.suggest - a.suggest);
}

export const poTotal = (p: Pick<PurchaseOrder, 'lines'>) => p.lines.reduce((s, x) => s + x.qty * x.cost, 0);
export const poUnits = (p: Pick<PurchaseOrder, 'lines'>) => p.lines.reduce((s, x) => s + x.qty, 0);

export type PoError = 'supplier' | 'loc' | 'empty' | 'qty' | 'state';
export function poErrors(p: PurchaseOrder, suppliers: Supplier[], locs: LocId[]): PoError[] {
  const e: PoError[] = [];
  if (!suppliers.some((s) => s.id === p.supplier)) e.push('supplier');
  if (!locs.includes(p.loc)) e.push('loc');
  if (!p.lines.length) e.push('empty');
  if (p.lines.some((x) => !Number.isInteger(x.qty) || x.qty < 1 || x.qty > 99999 || !Number.isInteger(x.cost) || x.cost < 0)) e.push('qty');
  return e;
}

/** A draft from suggestions for one supplier. */
export function draftFrom(id: string, supplier: string, loc: LocId, sugg: Suggestion[], at: string, by: string): PurchaseOrder {
  return { id, supplier, loc, status: 'draft', createdAt: at, by, note: '', lines: sugg.map((x) => ({ sku: x.sku, name: x.name, variant: x.variant, qty: x.suggest, received: 0, cost: x.cost })), log: [{ at, by, what: l('أنشأ المسودة', 'Created the draft') }] };
}

export function send(p: PurchaseOrder, at: string, by: string, channel: 'email' | 'whatsapp'): PurchaseOrder | null {
  if (p.status !== 'draft') return null;
  return { ...p, status: 'sent', sentAt: at, log: [...p.log, { at, by, what: channel === 'email' ? l('أرسل الطلب للمورد بالبريد (محاكاة)', 'Sent to the supplier by email (simulated)') : l('أرسل الطلب للمورد بواتساب (محاكاة)', 'Sent to the supplier on WhatsApp (simulated)') }] };
}
export function cancel(p: PurchaseOrder, at: string, by: string, reason: string): PurchaseOrder | null {
  if (p.status !== 'draft' && p.status !== 'sent') return null;
  return { ...p, status: 'cancelled', log: [...p.log, { at, by, what: l(`ألغى الطلب: ${reason}`, `Cancelled: ${reason}`) }] };
}
/** Expected arrival day (YYYY-MM-DD) from when it was sent and the supplier's lead time. */
export const expectedOn = (p: PurchaseOrder, lead: number) => (p.sentAt ? new Date(Date.parse(p.sentAt) + lead * 86_400_000).toISOString().slice(0, 10) : null);

export type ReceiveError = 'state' | 'qty' | 'none' | 'notFound';
/**
 * Receive `qty[i]` units of each line into the order's location: each unit is added to on hand through the stock
 * adjustment rule (reason «received», ref = PO id) and logged. Over-receiving a line is refused.
 */
export function receive(p: PurchaseOrder, qty: number[], levels: Level[], at: string, by: string, firstLogNum: number): { po: PurchaseOrder; levels: Level[]; logs: StockLog[]; error?: ReceiveError } {
  if (p.status !== 'sent' && p.status !== 'partial') return { po: p, levels, logs: [], error: 'state' };
  if (qty.length !== p.lines.length || qty.some((q, i) => !Number.isInteger(q) || q < 0 || q > p.lines[i].qty - p.lines[i].received)) return { po: p, levels, logs: [], error: 'qty' };
  if (!qty.some((q) => q > 0)) return { po: p, levels, logs: [], error: 'none' };
  let ls = levels;
  const logs: StockLog[] = [];
  let n = firstLogNum;
  for (let i = 0; i < qty.length; i++) {
    if (!qty[i]) continue;
    const line = p.lines[i];
    const cur = ls.find((x) => x.sku === line.sku && x.loc === p.loc);
    if (!cur) return { po: p, levels, logs: [], error: 'notFound' };
    const r = adjust(ls, line.sku, p.loc, qty[i], 'received', cur.version, by, `ADJ-${n++}`, p.id);
    if (r.error || !r.log) return { po: p, levels, logs: [], error: 'notFound' };
    ls = r.levels;
    logs.push({ ...r.log, ref: p.id });
  }
  const lines = p.lines.map((x, i) => ({ ...x, received: x.received + qty[i] }));
  const done = lines.every((x) => x.received >= x.qty);
  const units = qty.reduce((a, b) => a + b, 0);
  return {
    po: { ...p, lines, status: done ? 'received' : 'partial', log: [...p.log, { at, by, what: done ? l(`استلم ${units} قطعة واكتمل الطلب`, `Received ${units} units; order complete`) : l(`استلم ${units} قطعة (استلام جزئي)`, `Received ${units} units (partial)`) }] },
    levels: ls, logs,
  };
}
