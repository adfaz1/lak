// Import orders from CSV (`#/dashboard/orders/import`): map the file's columns, preview every row with its problems,
// then create only the orders whose rows are all valid. Rules only; unit-tested in import-model.test.ts.
// Imported orders are new open orders: stock is held like a manual order, and they are marked as imported.
import { CITIES, nextOrderRef, type Item, type L, type Order } from '../../merchant/domain';
import { act, type Actor } from '../../merchant/ops';
import type { Level } from '../../merchant/inventory';
import type { Customer, Zone } from '../../merchant/workspace';
import { matchCustomer, reserve, zoneFor } from '../../storefront/bridge';
import { shippingQuote } from '../settings/model';
import { parseCsvSafe } from '../products/model';
import { validPhone, type SkuOption } from './model';
import { intOf, moneyOf } from './edit-model';

export const IMPORT_FIELDS = ['order', 'name', 'phone', 'email', 'city', 'address', 'sku', 'qty', 'price', 'shipping', 'payment', 'note'] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
export const REQUIRED_FIELDS: ImportField[] = ['name', 'phone', 'city', 'address', 'sku', 'qty'];
export type Mapping = Partial<Record<ImportField, number>>;
export const MAX_ORDER_ROWS = 2000;

/** Header words each field is recognised by (lower-case, both languages). */
const SYNONYMS: Record<ImportField, string[]> = {
  order: ['order', 'order_no', 'order number', 'order id', 'رقم الطلب', 'الطلب', 'طلب'],
  name: ['name', 'customer', 'customer name', 'الاسم', 'العميل', 'اسم العميل'],
  phone: ['phone', 'mobile', 'tel', 'الجوال', 'الهاتف', 'رقم الجوال', 'جوال'],
  email: ['email', 'e-mail', 'البريد', 'البريد الإلكتروني'],
  city: ['city', 'المدينة', 'مدينة'],
  address: ['address', 'street', 'العنوان', 'عنوان'],
  sku: ['sku', 'product code', 'رمز المنتج', 'الرمز', 'sku code'],
  qty: ['qty', 'quantity', 'الكمية', 'كمية'],
  price: ['price', 'unit price', 'السعر', 'سعر الوحدة'],
  shipping: ['shipping', 'delivery fee', 'الشحن', 'رسوم الشحن'],
  payment: ['payment', 'paid', 'payment status', 'الدفع', 'حالة الدفع'],
  note: ['note', 'notes', 'ملاحظة', 'ملاحظات'],
};
const norm = (s: string) => s.replace(/^﻿/, '').trim().toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ');

/** First header that matches each field's words; each column is used once. */
export function guessMapping(headers: string[]): Mapping {
  const m: Mapping = {};
  const used = new Set<number>();
  for (const f of IMPORT_FIELDS) {
    const words = SYNONYMS[f].map(norm);
    const i = headers.findIndex((h, k) => !used.has(k) && words.includes(norm(h)));
    if (i >= 0) { m[f] = i; used.add(i); }
  }
  return m;
}
export const missingFields = (m: Mapping) => REQUIRED_FIELDS.filter((f) => m[f] === undefined);

export type ImportPay = 'paid' | 'cod' | 'link';
const PAY_WORDS: Record<ImportPay, string[]> = {
  paid: ['paid', 'yes', 'مدفوع', 'نعم', 'تم الدفع'],
  cod: ['cod', 'cash on delivery', 'عند الاستلام', 'الدفع عند الاستلام'],
  link: ['unpaid', 'link', 'pending', 'غير مدفوع', 'رابط', 'بانتظار الدفع'],
};
export function payOf(s: string, fallback: ImportPay): ImportPay | null {
  const t = norm(s);
  if (!t) return fallback;
  return (Object.keys(PAY_WORDS) as ImportPay[]).find((k) => PAY_WORDS[k].map(norm).includes(t)) ?? null;
}
export const cityOf = (s: string): L | undefined => {
  const t = norm(s);
  return t ? CITIES.find((c) => norm(c.en) === t || c.ar === s.trim() || norm(c.ar) === t) : undefined;
};

export type RowError = 'name' | 'phone' | 'email' | 'city' | 'address' | 'sku' | 'qty' | 'price' | 'shipping' | 'payment' | 'stock' | 'conflict' | 'zone';
export interface CheckedRow {
  line: number; key: string;
  name: string; phone: string; email: string; city?: L; cityText: string; address: string; note: string;
  sku: string; opt?: SkuOption; qty: number; unit: number; shipping: number | null; pay: ImportPay | null;
  errors: RowError[];
  /** Valid itself, but its order has another row with an error, so the whole order waits. */
  heldBack: boolean;
}
export interface ImportPreview { rows: CheckedRow[]; orders: { key: string; rows: CheckedRow[]; ok: boolean }[]; validOrders: number; validRows: number; badRows: number }

export function readFile(text: string): { headers: string[]; rows: string[][]; problem: 'empty' | 'noRows' | 'tooMany' | null } {
  const all = parseCsvSafe(text);
  const [headers = [], ...rows] = all;
  if (!headers.length) return { headers: [], rows: [], problem: 'empty' };
  if (!rows.length) return { headers, rows, problem: 'noRows' };
  if (rows.length > MAX_ORDER_ROWS) return { headers, rows, problem: 'tooMany' };
  return { headers: headers.map((h) => h.replace(/^﻿/, '').trim()), rows, problem: null };
}

/**
 * Check every row. Rows with the same order number form one order (one customer, several lines); without an order
 * column each row is its own order. Stock is counted across the file in order, so two rows cannot both take the last
 * unit. An order with any bad row is held back whole: never half an order.
 */
export function previewImport(rows: string[][], m: Mapping, options: SkuOption[], zones: Zone[], fallbackPay: ImportPay = 'paid'): ImportPreview {
  const get = (r: string[], f: ImportField) => (m[f] === undefined ? '' : (r[m[f]!] ?? '').trim());
  const left = new Map(options.map((o) => [o.sku.toUpperCase(), o.unlimited ? Number.POSITIVE_INFINITY : o.total]));
  const checked: CheckedRow[] = rows.map((r, k) => {
    const errors: RowError[] = [];
    const name = get(r, 'name'); const phone = get(r, 'phone'); const email = get(r, 'email');
    const cityText = get(r, 'city'); const address = get(r, 'address'); const skuText = get(r, 'sku');
    if (!name) errors.push('name');
    if (!validPhone(phone)) errors.push('phone');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('email');
    const city = cityOf(cityText);
    if (!city) errors.push('city');
    else if (!zoneFor(zones, city) && !get(r, 'shipping')) errors.push('zone');
    if (!address) errors.push('address');
    const opt = options.find((o) => o.sku.toUpperCase() === skuText.toUpperCase() && !o.noShip && !o.bundle);
    if (!opt) errors.push('sku');
    const q = intOf(get(r, 'qty'));
    const qty = Number.isInteger(q) && q >= 1 && q <= 999 ? q : 0;
    if (!qty) errors.push('qty');
    const priceText = get(r, 'price');
    const price = priceText ? moneyOf(priceText) : opt?.unit ?? 0;
    if (price === null) errors.push('price');
    const shipText = get(r, 'shipping');
    const shipping = shipText ? moneyOf(shipText) : null;
    if (shipText && shipping === null) errors.push('shipping');
    const pay = payOf(get(r, 'payment'), fallbackPay);
    if (!pay) errors.push('payment');
    const key = get(r, 'order') || `#line-${k + 2}`;
    return { line: k + 2, key, name, phone, email, city, cityText, address, note: get(r, 'note'), sku: opt?.sku ?? skuText, opt, qty, unit: price ?? 0, shipping, pay, errors, heldBack: false };
  });
  // One customer per order number: a row that disagrees with the first row of its order is a conflict.
  const groups = new Map<string, CheckedRow[]>();
  for (const r of checked) groups.set(r.key, [...(groups.get(r.key) ?? []), r]);
  for (const list of groups.values()) {
    const first = list[0];
    for (const r of list.slice(1)) if (r.phone.replace(/\D/g, '').slice(-9) !== first.phone.replace(/\D/g, '').slice(-9) || r.city?.en !== first.city?.en) r.errors.push('conflict');
  }
  // Stock, in file order, only for rows that are otherwise fine.
  for (const r of checked) {
    if (r.errors.length || !r.opt) continue;
    const k = r.opt.sku.toUpperCase();
    const n = left.get(k) ?? 0;
    if (r.qty > n) r.errors.push('stock'); else left.set(k, n - r.qty);
  }
  const orders = [...groups.entries()].map(([key, list]) => ({ key, rows: list, ok: list.every((r) => !r.errors.length) }));
  for (const o of orders) if (!o.ok) for (const r of o.rows) if (!r.errors.length) r.heldBack = true;
  const validRows = checked.filter((r) => !r.errors.length && !r.heldBack).length;
  return { rows: checked, orders, validOrders: orders.filter((o) => o.ok).length, validRows, badRows: checked.length - validRows };
}

/**
 * Create one order per valid group: customer matched by mobile/email (or added), stock held per line, shipping from
 * the file or the city's zone, payment as the file says (paid, cash on delivery, or a payment link = unpaid).
 * Marked `imported` with the file name; logged as «imported».
 */
export function applyOrderImport(
  p: ImportPreview, file: string, book: { orders: Order[]; levels: Level[]; customers: Customer[] }, zones: Zone[], who: Actor, now: number,
): { orders: Order[]; levels: Level[]; customers: Customer[]; created: Order[] } {
  let orders = book.orders; let levels = book.levels; let customers = book.customers;
  const created: Order[] = [];
  const today = new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);
  for (const g of p.orders.filter((x) => x.ok)) {
    const f = g.rows[0];
    const m = matchCustomer(customers, { name: f.name, phone: f.phone, email: f.email || undefined, city: f.city! }, today);
    customers = m.customers;
    let held = 0;
    const items: Item[] = g.rows.map((r) => {
      const res = reserve(levels, r.opt!.sku, r.qty);
      levels = res.levels;
      held += r.qty - res.short;
      return { name: r.opt!.name, variant: r.opt!.variant, qty: r.qty, unit: r.unit, sku: r.opt!.sku, reserved: res.picks };
    });
    const sub = items.reduce((s, it) => s + it.qty * it.unit, 0);
    const weight = g.rows.reduce((s, r) => s + r.qty * (r.opt?.weight ?? 0), 0) / 1000;
    const zone = zoneFor(zones, f.city!);
    const fee = f.shipping ?? (zone ? shippingQuote(zone, sub, weight) : 0);
    const ref = nextOrderRef(orders);
    const pay = f.pay ?? 'paid';
    let order: Order = {
      ref, customer: m.customer.name, city: f.city!, hoursAgo: 0, pay: pay === 'link' ? 'failed' : 'paid', ful: 'none', ship: 'none', fee, items,
      log: [{ when: 'now', who: 'you', kind: 'created', actor: who.name, role: who.role, at: now }],
      confirmed: true, channel: 'online', fulfilments: [], refunds: [], slips: 0, settled: false, customerId: m.customer.id, placedAt: now,
      ...(pay === 'cod' ? { payment: { method: 'cod' as const, state: 'cod_due' as const } } : {}),
      ...(pay === 'link' ? { manual: { pay: 'link' as const } } : {}),
      contact: { phone: f.phone, email: f.email || undefined },
      address: { name: f.name, line: f.address, city: f.city! },
      customerNote: f.note || undefined,
      imported: { file, key: g.key, at: now },
    };
    order = act(order, 'imported', who, now, { text: file, ref: g.key.startsWith('#line-') ? undefined : g.key });
    if (held) order = act(order, 'stockReserved', who, now, { units: held });
    orders = [order, ...orders];
    created.push(order);
  }
  return { orders, levels, customers, created };
}

export const ORDER_TEMPLATE = 'order,name,phone,city,address,sku,qty,price,shipping,payment,note\n'
  + 'A-1,سارة العتيبي,0551234567,الرياض,حي النرجس شارع 12,ABY-LIN-BLA-M,1,,,paid,\n'
  + 'A-1,سارة العتيبي,0551234567,الرياض,حي النرجس شارع 12,SHL-SLK-01,2,,,paid,\n'
  + 'A-2,Omar Alharbi,0559876543,Jeddah,Al Rawdah St 4,OUD-100,1,129,,cod,Call before delivery\n';
