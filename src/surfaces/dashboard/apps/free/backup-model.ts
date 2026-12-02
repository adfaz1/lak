// Store backup free app: pure rules. Products (one row per SKU), customers and orders (one row per line) as CSV files
// with a UTF-8 BOM so Excel reads Arabic, or everything in one JSON file. Money is written in riyals with two decimals.
import type { Order } from '../../../merchant/domain';
import { total } from '../../../merchant/domain';
import type { Product } from '../../../merchant/catalog';
import type { Customer } from '../../../merchant/workspace';
import { placedAt } from '../../../merchant/ops';

export type Dataset = 'products' | 'customers' | 'orders';
export const DATASETS: Dataset[] = ['products', 'customers', 'orders'];
export type Format = 'csv' | 'json';

const riyals = (h: number) => (h / 100).toFixed(2);
/** Quote a CSV cell when it holds a comma, quote or line break; neutralise spreadsheet formulas. */
export function cell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCsv = (rows: unknown[][]) => `﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

export function productRows(ps: Product[]): unknown[][] {
  const head = ['product_id', 'name_ar', 'name_en', 'status', 'type', 'sku', 'variant', 'price_sar', 'compare_at_sar', 'cost_sar', 'barcode', 'weight_g', 'category_ar', 'category_en', 'seo_title', 'seo_description', 'slug', 'description_ar', 'description_en'];
  const rows = ps.flatMap((p) => {
    const base = (sku: string, variant: string, price: number) => [p.id, p.name.ar, p.name.en, p.status, p.type, sku, variant, riyals(price), p.compareAt === null ? '' : riyals(p.compareAt), p.cost === null ? '' : riyals(p.cost), p.barcode, p.weight ?? '', p.category.ar, p.category.en, p.seo.title, p.seo.desc, p.seo.slug, p.desc.ar, p.desc.en];
    return p.variants.length ? p.variants.map((v) => base(v.sku, [v.color, v.size].filter(Boolean).join(' / '), v.price)) : [base(p.sku, '', p.price)];
  });
  return [head, ...rows];
}
export function customerRows(cs: Customer[]): unknown[][] {
  return [['customer_id', 'name_ar', 'name_en', 'city_ar', 'city_en', 'email', 'phone', 'email_consent', 'sms_consent', 'since', 'blocked'],
    ...cs.map((c) => [c.id, c.name.ar, c.name.en, c.city.ar, c.city.en, c.email, c.phone, c.consent.email ? 'yes' : 'no', c.consent.sms ? 'yes' : 'no', c.since, c.blocked ? 'yes' : 'no'])];
}
export function orderRows(os: Order[], now: number): unknown[][] {
  return [['order_ref', 'placed_at', 'customer', 'customer_id', 'city', 'channel', 'payment', 'fulfilment', 'shipping', 'cancelled', 'order_total_sar', 'shipping_fee_sar', 'discount_sar', 'coupon', 'line_sku', 'line_name', 'line_qty', 'line_unit_sar'],
    ...os.flatMap((o) => o.items.map((i) => [o.ref, new Date(placedAt(o, now)).toISOString(), o.customer.ar || o.customer.en, o.customerId ?? '', o.city.ar, o.channel, o.pay, o.ful, o.ship, o.cancelled ? 'yes' : 'no', riyals(total(o)), riyals(o.fee), riyals(o.discount ?? 0), o.coupon ?? '', i.sku, i.name.ar || i.name.en, i.qty, riyals(i.unit)]))];
}

export interface BackupData { products: Product[]; customers: Customer[]; orders: Order[] }
export interface BackupFile { name: string; type: string; text: string }
/** Files for the chosen datasets: one CSV each, or one JSON with everything chosen. */
export function buildFiles(data: BackupData, sets: Dataset[], format: Format, slug: string, now: number): BackupFile[] {
  const stamp = new Date(now + 3 * 3_600_000).toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1-$2');
  const order = DATASETS.filter((d) => sets.includes(d));
  if (format === 'json') {
    const body: Record<string, unknown> = { store: slug, exportedAt: new Date(now).toISOString(), format: 'lak-backup', version: 1, money: 'halalas' };
    order.forEach((d) => { body[d] = data[d]; });
    return [{ name: `${slug}-backup-${stamp}.json`, type: 'application/json', text: JSON.stringify(body, null, 2) }];
  }
  return order.map((d) => ({ name: `${slug}-${d}-${stamp}.csv`, type: 'text/csv;charset=utf-8', text: toCsv(d === 'products' ? productRows(data.products) : d === 'customers' ? customerRows(data.customers) : orderRows(data.orders, now)) }));
}
export const bytes = (files: BackupFile[]) => files.reduce((s, f) => s + new TextEncoder().encode(f.text).length, 0);
export const sizeLabel = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);

export interface BackupRecord { id: string; at: string; by: string; sets: Dataset[]; format: Format; files: string[]; counts: Partial<Record<Dataset, number>>; bytes: number }
export interface BackupSettings extends Record<string, unknown> { sets: Dataset[]; format: Format; remind: 'off' | 'weekly' | 'monthly'; log: BackupRecord[] }
export const BACKUP_DEFAULTS: BackupSettings = { sets: ['products', 'customers', 'orders'], format: 'csv', remind: 'off', log: [] };
export const nextBackupId = (log: BackupRecord[]) => `BK-${String(log.length + 1).padStart(3, '0')}`;
/** A reminder is due when the last backup is older than the chosen interval (or there is none). */
export function reminderDue(remind: BackupSettings['remind'], log: BackupRecord[], now: number): boolean {
  if (remind === 'off') return false;
  if (!log.length) return true;
  const days = remind === 'weekly' ? 7 : 30;
  return now - Date.parse(log[0].at) > days * 86_400_000;
}
