// Pick list (`#/dashboard/orders/pick?refs=…`): what to take from the shelves for the selected orders, one row per
// product/variant and warehouse, with which orders need it. Rules only; unit-tested in pick-model.test.ts.
import { remainingQty, type L, type LocId, type Order } from '../../merchant/domain';
import { payView } from '../../merchant/ops';
import type { Level } from '../../merchant/inventory';

export type PickSkip = 'cancelled' | 'unpaid' | 'nothing';
export interface PickRow {
  sku: string; name: L; variant?: L; loc: LocId | null;
  /** `held`: the order holds these units at this location; `suggested`: no hold recorded, the location with the most on hand. */
  source: 'held' | 'suggested' | 'none';
  qty: number;
  orders: { ref: string; qty: number }[];
}
export interface PickList {
  rows: PickRow[]; orders: string[]; units: number;
  skipped: { ref: string; why: PickSkip }[];
}

/** Why an order is not picked: cancelled, payment not taken (cash on delivery counts as ready), or nothing left to pick. */
export function pickSkip(o: Order): PickSkip | null {
  if (o.cancelled) return 'cancelled';
  const pv = payView(o);
  if (pv !== 'paid' && pv !== 'cod_due' && pv !== 'partially_refunded') return 'unpaid';
  return null;
}

/**
 * Group the units still to pick (ordered − already fulfilled; downloads, services and gift wrap are never picked) by
 * SKU and location. Units the order holds are picked where they are held; the rest is suggested at the location with
 * the most on hand. Sorted by location, then product name, so one walk through each warehouse covers the list.
 */
export function pickList(orders: Order[], levels: Level[], lang: 'ar' | 'en' = 'ar'): PickList {
  const map = new Map<string, PickRow>();
  const skipped: PickList['skipped'] = [];
  const picked: string[] = [];
  const add = (o: Order, it: Order['items'][number], loc: LocId | null, source: PickRow['source'], n: number) => {
    if (n <= 0) return;
    const key = `${it.sku}@${loc ?? '-'}@${source === 'held' ? 'h' : 's'}`;
    const row = map.get(key) ?? { sku: it.sku, name: it.name, variant: it.variant, loc, source, qty: 0, orders: [] };
    row.qty += n;
    const ex = row.orders.find((x) => x.ref === o.ref);
    if (ex) ex.qty += n; else row.orders.push({ ref: o.ref, qty: n });
    map.set(key, row);
  };
  for (const o of orders) {
    const why = pickSkip(o);
    if (why) { skipped.push({ ref: o.ref, why }); continue; }
    let any = false;
    o.items.forEach((it, i) => {
      if (it.noShip || it.sku === 'GIFT-WRAP') return;
      let left = remainingQty(o, i);
      if (left <= 0) return;
      any = true;
      for (const [loc, h] of Object.entries(it.reserved ?? {})) {
        const n = Math.min(left, h ?? 0);
        add(o, it, loc, 'held', n);
        left -= n;
      }
      if (left > 0) {
        const best = levels.filter((l) => l.sku === it.sku && l.onHand > 0).sort((a, b) => b.onHand - a.onHand)[0];
        add(o, it, best?.loc ?? null, best ? 'suggested' : 'none', left);
      }
    });
    if (any) picked.push(o.ref); else skipped.push({ ref: o.ref, why: 'nothing' });
  }
  const rows = [...map.values()].sort((a, b) => (a.loc ?? '~').localeCompare(b.loc ?? '~') || a.name[lang].localeCompare(b.name[lang], lang) || a.sku.localeCompare(b.sku));
  return { rows, orders: picked, units: rows.reduce((s, r) => s + r.qty, 0), skipped };
}

/** Pick list as CSV (UTF-8 with BOM so Excel shows Arabic). */
export function pickCsv(p: PickList, locName: (l: LocId) => string, lang: 'ar' | 'en'): string {
  const cell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['location', 'sku', 'product', 'variant', 'qty', 'orders'];
  const rows = p.rows.map((r) => [r.loc ? locName(r.loc) : '', r.sku, r.name[lang], r.variant?.[lang] ?? '', r.qty, r.orders.map((o) => `#${o.ref}×${o.qty}`).join(' ')]);
  return '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\n');
}
