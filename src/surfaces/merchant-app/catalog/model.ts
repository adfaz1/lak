// Catalog section of the merchant app: pure rules only (no React). Everything that changes data reuses the same
// functions as the dashboard (merchant/catalog.ts, merchant/inventory.ts, dashboard/products/model.ts,
// dashboard/inventory/model.ts); this file only shapes them for the phone screens.
import type { L, LocId, Order } from '../../merchant/domain';
import { normaliseDigits, skusOf, type Product, type ProductStatus, type Variant } from '../../merchant/catalog';
import { adjust, available, levelOf, lowStock, type AdjReason, type Level, type StockLog } from '../../merchant/inventory';
import { traits } from '../../merchant/catalog-extras';
import { variantName } from '../../merchant/variant-options';
import { nextAdjId } from '../../dashboard/inventory/model';
import { isLow, stockOf } from '../../dashboard/products/model';

/* ---------- Resolving a scanned code ---------- */

export type Resolved =
  | { kind: 'product'; product: Product; sku: string | null; variant: Variant | null; via: 'barcode' | 'sku' }
  | { kind: 'order'; ref: string; via: 'ref' | 'link' | 'shipment' }
  | { kind: 'unknown'; code: string };

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
/** Digits typed in Arabic-Indic are read as Western digits; spaces inside a numeric code are dropped. */
export function normaliseCode(raw: string): string {
  const s = clean(raw);
  const digits = normaliseDigits(s);
  return /^\d+$/.test(digits) ? digits : s;
}

/** The order reference inside an order QR or link, if the text is one (not yet checked against the orders). */
export function orderRefIn(text: string): { ref: string; via: 'link' | 'shipment' | 'ref' } | null {
  const s = clean(text);
  // A link to the order in the app or the dashboard (what a printed QR may carry).
  const link = s.match(/#\/(?:m|dashboard|merchant)\/orders\/([A-Za-z0-9-]+)/);
  if (link) return { ref: decodeURIComponent(link[1]), via: 'link' };
  // Prefixed payloads: "LAK-ORDER:10482", "lak:order:10482", "ORDER:10482", "order 10482", "#10482".
  const pref = s.match(/^(?:lak[-:\s]?)?order[:#\s-]*([A-Za-z0-9-]+)$/i) ?? s.match(/^#(\d{3,})$/);
  if (pref) return { ref: pref[1], via: 'ref' };
  // JSON payloads {"ref":"10482"} / {"order":"10482"}.
  if (s.startsWith('{')) {
    try { const j = JSON.parse(s) as Record<string, unknown>; const r = j.ref ?? j.order ?? j.orderRef; if (typeof r === 'string' || typeof r === 'number') return { ref: String(r), via: 'ref' }; } catch { /* not JSON */ }
  }
  // Shipment label reference printed on parcels: SIM-<ref>-<n>.
  const ship = s.match(/^SIM-([A-Za-z0-9]+)-\d+$/i);
  if (ship) return { ref: ship[1], via: 'shipment' };
  return null;
}

/**
 * What a scanned or typed code points at, against the real data: a product (by barcode, product SKU or a variant's SKU
 * or barcode), an order (its reference, a link or QR payload with the reference, or a shipment label/tracking number),
 * or nothing known.
 */
export function resolveCode(raw: string, products: Product[], orders: Pick<Order, 'ref' | 'fulfilments'>[]): Resolved {
  const code = normaliseCode(raw);
  if (!code) return { kind: 'unknown', code: '' };
  const up = code.toUpperCase();
  for (const p of products) {
    if (p.barcode && normaliseCode(p.barcode).toUpperCase() === up) return { kind: 'product', product: p, sku: p.variants.length ? null : p.sku, variant: null, via: 'barcode' };
    const v = p.variants.find((x) => x.barcode && normaliseCode(x.barcode).toUpperCase() === up);
    if (v) return { kind: 'product', product: p, sku: v.sku, variant: v, via: 'barcode' };
  }
  for (const p of products) {
    const v = p.variants.find((x) => x.sku.toUpperCase() === up);
    if (v) return { kind: 'product', product: p, sku: v.sku, variant: v, via: 'sku' };
    if (p.sku.toUpperCase() === up) return { kind: 'product', product: p, sku: p.variants.length ? null : p.sku, variant: null, via: 'sku' };
  }
  const byRef = new Map(orders.map((o) => [o.ref.toUpperCase(), o.ref]));
  if (byRef.has(up)) return { kind: 'order', ref: byRef.get(up)!, via: 'ref' };
  const inner = orderRefIn(code);
  if (inner && byRef.has(inner.ref.toUpperCase())) return { kind: 'order', ref: byRef.get(inner.ref.toUpperCase())!, via: inner.via };
  for (const o of orders) if (o.fulfilments.some((f) => f.ref.toUpperCase() === up || (f.tracking ?? '').toUpperCase() === up)) return { kind: 'order', ref: o.ref, via: 'shipment' };
  // A well-formed order link to an order we don't hold still opens the order screen, which says it isn't found.
  if (inner && inner.via === 'link') return { kind: 'order', ref: inner.ref, via: 'link' };
  return { kind: 'unknown', code };
}

/* ---------- Product list ---------- */

export type ProductFilter = 'all' | 'active' | 'draft' | 'out' | 'low';
export const PRODUCT_FILTERS: ProductFilter[] = ['all', 'active', 'draft', 'out', 'low'];
export const readFilter = (v: string | null): ProductFilter => (PRODUCT_FILTERS as string[]).includes(v ?? '') ? (v as ProductFilter) : 'all';

/** Kept in warehouses (physical goods and food): the only products with per-location stock. */
export const keepsStock = (p: Pick<Product, 'type'>) => traits(p.type).warehouse;
/** Out of stock: a stocked product with nothing left to sell (same stock figure as the dashboard list). */
export const isOut = (p: Product, levels: Level[]) => { const s = stockOf(p, levels); return s !== null && s <= 0; };

export function matchesQuery(p: Product, q: string): boolean {
  const raw = q.trim();
  if (!raw) return true;
  const n = normaliseCode(raw).toLowerCase();
  const name = raw.toLowerCase();
  return p.name.ar.includes(raw) || p.name.en.toLowerCase().includes(name)
    || skusOf(p).some((s) => s.toLowerCase().includes(n)) || p.sku.toLowerCase().includes(n)
    || (!!p.barcode && normaliseCode(p.barcode).toLowerCase().includes(n))
    || p.variants.some((v) => !!v.barcode && normaliseCode(v.barcode).toLowerCase().includes(n));
}

export function filterList(products: Product[], levels: Level[], q: string, f: ProductFilter): Product[] {
  return products.filter((p) => matchesQuery(p, q) && (
    f === 'all' ? p.status !== 'archived'
      : f === 'active' ? p.status === 'active'
        : f === 'draft' ? p.status === 'draft'
          : f === 'out' ? p.status !== 'archived' && isOut(p, levels)
            : p.status !== 'archived' && !isOut(p, levels) && isLow(p, levels)));
}

export function filterCounts(products: Product[], levels: Level[], q: string): Record<ProductFilter, number> {
  return Object.fromEntries(PRODUCT_FILTERS.map((f) => [f, filterList(products, levels, q, f).length])) as Record<ProductFilter, number>;
}

/* ---------- Low and out-of-stock rows (the dashboard's alert rule: available ≤ threshold) ---------- */

export interface LowRow { sku: string; loc: LocId; available: number; threshold: number; onHand: number; product: Product | undefined; variant: L }
export function lowRows(levels: Level[], products: Product[]): LowRow[] {
  const bySku = new Map<string, { p: Product; v?: Variant }>();
  for (const p of products) for (const s of skusOf(p)) bySku.set(s, { p, v: p.variants.find((x) => x.sku === s) });
  return lowStock(levels)
    .map((l) => { const hit = bySku.get(l.sku); return { sku: l.sku, loc: l.loc, available: available(l), threshold: l.threshold, onHand: l.onHand, product: hit?.p, variant: hit?.v && hit.p ? variantName(hit.p, hit.v) : { ar: '', en: '' } }; })
    // Products that keep no warehouse stock (download, code…) are not listed, like the dashboard.
    .filter((r) => !r.product || keepsStock(r.product))
    .sort((a, b) => a.available - b.available || a.sku.localeCompare(b.sku));
}

/* ---------- Stock adjustments (the dashboard's AdjustModal rule) ---------- */

/** A level for this SKU/location, created at version 0 when the SKU isn't stocked there yet (same as the dashboard). */
export function withLevel(levels: Level[], sku: string, loc: LocId): Level[] {
  return levelOf(levels, sku, loc) ? levels : [...levels, { sku, loc, onHand: 0, reserved: 0, incoming: 0, version: 0, threshold: 3 }];
}

export type QuickResult = { levels: Level[]; log: StockLog; oversold: boolean } | { error: 'zero' | 'belowZero' | 'conflict' | 'reason' | 'notFound'; current?: Level };
/** One adjustment exactly as the dashboard records it: a reason, a version check, and one stock-log line. */
export function quickAdjust(levels: Level[], log: StockLog[], sku: string, loc: LocId, delta: number, reason: AdjReason | '', seenVersion: number, who: string, note = ''): QuickResult {
  const base = withLevel(levels, sku, loc);
  const r = adjust(base, sku, loc, delta, reason, seenVersion, who, nextAdjId(log), note);
  if (r.error) return { error: r.error, current: r.current };
  return { levels: r.levels, log: r.log!, oversold: !!r.oversold };
}

/* ---------- Count by scanning ---------- */

/** Counted units per SKU, in the order first scanned. */
export interface CountSession { loc: LocId | ''; counts: { sku: string; n: number }[]; startedAt: number | null }
export const emptyCount = (): CountSession => ({ loc: '', counts: [], startedAt: null });

export function bumpCount(s: CountSession, sku: string, by: number): CountSession {
  const i = s.counts.findIndex((c) => c.sku === sku);
  if (i < 0) return by > 0 ? { ...s, startedAt: s.startedAt ?? Date.now(), counts: [...s.counts, { sku, n: by }] } : s;
  return { ...s, counts: s.counts.map((c, j) => (j === i ? { ...c, n: Math.max(0, c.n + by) } : c)) };
}
export function setCount(s: CountSession, sku: string, n: number): CountSession {
  if (!Number.isInteger(n) || n < 0) return s;
  const i = s.counts.findIndex((c) => c.sku === sku);
  if (i < 0) return { ...s, startedAt: s.startedAt ?? Date.now(), counts: [...s.counts, { sku, n }] };
  return { ...s, counts: s.counts.map((c, j) => (j === i ? { ...c, n } : c)) };
}
export const removeCount = (s: CountSession, sku: string): CountSession => ({ ...s, counts: s.counts.filter((c) => c.sku !== sku) });

export interface CountDiff { sku: string; counted: number; before: number; delta: number; version: number }
/** Counted vs on hand in the system at the chosen location, for the SKUs counted (others are not touched). */
export function countDiffs(s: CountSession, levels: Level[]): CountDiff[] {
  if (!s.loc) return [];
  return s.counts.map((c) => {
    const l = levelOf(levels, c.sku, s.loc as LocId);
    const before = l?.onHand ?? 0;
    return { sku: c.sku, counted: c.n, before, delta: c.n - before, version: l?.version ?? 0 };
  });
}

/**
 * Lines whose system quantity changed after the review screen opened (a sale, a transfer, another device): the
 * difference the merchant looked at is no longer the one that would be written, so they must look again.
 */
export function driftSince(seen: CountDiff[], now: CountDiff[]): { sku: string; was: number; now: number }[] {
  const at = new Map(seen.map((d) => [d.sku, d.before]));
  return now.filter((d) => at.has(d.sku) && at.get(d.sku) !== d.before).map((d) => ({ sku: d.sku, was: at.get(d.sku)!, now: d.before }));
}

/**
 * Write the differences: one adjustment per changed line with the chosen reason, re-checked against the level as it is
 * now (a sale since the review is not overwritten blindly), exactly like the dashboard's count import.
 */
export function applyCount(levels: Level[], log: StockLog[], loc: LocId, diffs: CountDiff[], reason: AdjReason, who: string, note: string): { levels: Level[]; log: StockLog[]; lines: number; units: number; conflicts: string[] } {
  let ls = levels;
  const out = [...log];
  let lines = 0, units = 0;
  const conflicts: string[] = [];
  for (const d of diffs) {
    if (d.delta === 0) continue;
    const base = withLevel(ls, d.sku, loc);
    const now = levelOf(base, d.sku, loc)!;
    if (now.onHand !== d.before) { conflicts.push(d.sku); continue; }
    const r = adjust(base, d.sku, loc, d.delta, reason, now.version, who, nextAdjId(out), note);
    if (r.error) { conflicts.push(d.sku); continue; }
    ls = r.levels;
    out.unshift(r.log!);
    lines++; units += Math.abs(d.delta);
  }
  return { levels: ls, log: out, lines, units, conflicts };
}

/* ---------- New product from the camera ---------- */

/** A SKU proposal: from the barcode's last digits or the English name, never one already taken. */
export function suggestSku(barcode: string, nameEn: string, taken: Set<string>): string {
  const bc = normaliseCode(barcode).replace(/[^A-Za-z0-9]/g, '');
  const word = nameEn.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').filter(Boolean).slice(0, 2).map((w) => w.slice(0, 4)).join('-');
  const base = (bc ? `P-${bc.slice(-8).toUpperCase()}` : word ? `NEW-${word}` : 'NEW-ITEM').slice(0, 28);
  let s = base, i = 2;
  while (taken.has(s.toUpperCase())) s = `${base}-${i++}`;
  return s;
}

/** Fields the description helper reads. Only what the merchant typed is used: nothing is invented. */
export interface DescFields { nameAr: string; categoryAr: string; weightG: number | null; price: number | null; notes: string }
/**
 * A starting Arabic description built from the merchant's own fields (a template, not generated writing). It is a draft
 * for them to edit; empty fields are left out rather than filled with claims.
 */
export function describeAr(f: DescFields): string {
  const name = f.nameAr.trim();
  if (!name) return '';
  const parts: string[] = [`${name}${f.categoryAr.trim() ? ` من قسم ${f.categoryAr.trim()}` : ''}.`];
  if (f.notes.trim()) parts.push(f.notes.trim().replace(/[.。]?$/, '.'));
  if (f.weightG && f.weightG > 0) parts.push(f.weightG >= 1000 ? `الوزن ${+(f.weightG / 1000).toFixed(2)} كغ تقريبًا.` : `الوزن ${f.weightG} غرامًا تقريبًا.`);
  return parts.join(' ');
}

/** Session scan history (newest first, capped). */
export interface ScanEntry { code: string; at: number; kind: Resolved['kind']; label: L; href: string }
export const pushScan = (list: ScanEntry[], e: ScanEntry, max = 12): ScanEntry[] => [e, ...list.filter((x) => x.code !== e.code)].slice(0, max);

export const STATUS_ORDER: ProductStatus[] = ['active', 'draft', 'archived'];

/** Arabic count phrase: 1 → one, 2 → dual, 3–10 → plural, 11+ → singular accusative (e.g. «3 تعديلات»، «12 تعديلًا»). */
export function arCount(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  return r >= 3 && r <= 10 ? `${n} ${few}` : `${n} ${many}`;
}
export const arAdjustments = (n: number) => arCount(n, 'تعديل واحد', 'تعديلان', 'تعديلات', 'تعديلًا');
export const arItems = (n: number) => arCount(n, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا');
export const arUnits = (n: number) => arCount(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة');
