// «استيراد المنتجات من الموردين» (dropship): pure rules. Reading a supplier's sheet (CSV file or cells pasted from a
// spreadsheet), mapping its columns, a pricing rule (multiplier or fixed markup, VAT, rounding, minimum margin), row
// checks, the import plan (new drafts grouped into variants, and a cost/stock diff for products already linked), and
// purchase orders for paid orders that contain supplier items. Purchase orders reuse the «purchase» app's model.
// Money is integer halalas. Supplier costs keep up to 4 decimals in the supplier's currency; the merchant sets the rate.
import type { Order } from '../../../merchant/domain';
import type { Product } from '../../../merchant/catalog';
import { variantSku } from '../../../merchant/catalog';
import { send, supplierErrors, type PurchaseOrder, type Supplier, type SupplierError } from './purchase-model';

export const CURRENCIES = ['SAR', 'USD', 'CNY', 'EUR', 'TRY', 'AED', 'GBP'] as const;
export type Currency = (typeof CURRENCIES)[number];
export interface DropSupplier extends Supplier {
  currency: Currency;
  /** Riyals per one unit of the supplier's currency, as the merchant sets it (1 for SAR). */
  rate: number;
}
export type RoundTo = 'none' | '00' | '95' | '99';
export interface PricingRule { mode: 'multiplier' | 'markup'; multiplier: number; /** halalas */ markup: number; addVat: boolean; rounding: RoundTo; minMarginPct: number }
export interface Link {
  /** Store SKU (product or variant). */
  sku: string;
  productId: string;
  supplier: string;
  supplierSku: string;
  /** Cost in the supplier's currency (decimal) and in halalas at import time. */
  cost: number;
  currency: Currency;
  costSar: number;
  stock: number | null;
  image: string;
  at: string;
}
export type DropPo = PurchaseOrder & { orderRef: string; auto: boolean };
export interface DropSettings extends Record<string, unknown> {
  suppliers: DropSupplier[];
  links: Record<string, Link>;
  pos: DropPo[];
  rule: PricingRule;
  /** Forward paid orders to the supplier as soon as they are paid (otherwise the merchant presses «أرسل للمورد»). */
  autoForward: boolean;
}
export const RULE_DEFAULTS: PricingRule = { mode: 'multiplier', multiplier: 2, markup: 2000, addVat: true, rounding: '00', minMarginPct: 20 };
export const DROP_DEFAULTS: DropSettings = { suppliers: [], links: {}, pos: [], rule: RULE_DEFAULTS, autoForward: false };

const VAT = 15;
const DIGITS = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/٫/g, '.');

/* ---------- Reading the sheet ---------- */

/** Rows of cells. Tab-separated when pasted from a spreadsheet, else `;` or `,` (whichever the header uses more). Quotes respected. */
export function parseTable(text: string): string[][] {
  const t = text.replace(/^﻿/, '');
  const first = t.split(/\r?\n/, 1)[0] ?? '';
  const delim = first.includes('\t') ? '\t' : (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
}

export type Col = 'name' | 'sku' | 'cost' | 'currency' | 'stock' | 'image' | 'weight' | 'color' | 'size' | 'ignore';
export const COLS: Col[] = ['name', 'sku', 'cost', 'currency', 'stock', 'image', 'weight', 'color', 'size', 'ignore'];
const SYN: Record<Exclude<Col, 'ignore'>, RegExp> = {
  name: /^(name|title|product( ?name)?|item( ?name)?|الاسم|اسم المنتج|المنتج)$/i,
  sku: /^(sku|supplier ?sku|item ?(code|no)|code|ref(erence)?|رمز|الرمز|رمز المنتج|كود)$/i,
  cost: /^(cost|price|unit ?(price|cost)|wholesale|التكلفة|السعر|سعر الجملة|سعر التكلفة)$/i,
  currency: /^(currency|cur|العملة)$/i,
  stock: /^(stock|qty|quantity|inventory|available|المخزون|الكمية)$/i,
  image: /^(image|image ?url|photo|picture|img|الصورة|رابط الصورة)$/i,
  weight: /^(weight|weight ?\(?g\)?|grams|الوزن|الوزن \(جم\))$/i,
  color: /^(colou?r|اللون)$/i,
  size: /^(size|المقاس|المقاس\/الحجم)$/i,
};
/** Best guess per column from its header; each field at most once, the rest ignored. */
export function guessMapping(headers: string[]): Col[] {
  const used = new Set<Col>();
  return headers.map((h) => {
    const k = (Object.keys(SYN) as Exclude<Col, 'ignore'>[]).find((c) => !used.has(c) && SYN[c].test(h.trim()));
    if (!k) return 'ignore';
    used.add(k);
    return k;
  });
}
export function mappingProblems(m: Col[]): { missing: Col[]; repeated: Col[] } {
  const missing = (['name', 'sku', 'cost'] as Col[]).filter((c) => !m.includes(c));
  const repeated = COLS.filter((c) => c !== 'ignore' && m.filter((x) => x === c).length > 1);
  return { missing, repeated };
}

/** A supplier decimal (up to 4 places), Arabic digits accepted; null when invalid. */
export function parseDecimal(s: string): number | null {
  const t = DIGITS(s).replace(/[\s,،]/g, '').replace(/^(SAR|USD|CNY|EUR|TRY|AED|GBP|\$|¥|€|£|₺)/i, '');
  return /^\d+(\.\d{1,4})?$/.test(t) ? Number(t) : null;
}
const parseWhole = (s: string) => { const t = DIGITS(s).replace(/[\s,،]/g, ''); return /^\d+$/.test(t) ? Number(t) : null; };
export const normSku = (s: string) => s.trim().toUpperCase().replace(/\s+/g, '-');

/* ---------- Pricing ---------- */

/** Round a VAT-inclusive price up to the chosen ending. */
export function roundPrice(h: number, r: RoundTo): number {
  if (r === 'none') return h;
  if (r === '00') return Math.ceil(h / 100) * 100;
  const end = r === '95' ? 95 : 99;
  const x = Math.floor(h / 100) * 100 + end;
  return x >= h ? x : x + 100;
}
/** Store prices are shown VAT-inclusive; this is what the store keeps of one. */
export const netOfVat = (price: number) => Math.round((price * 100) / (100 + VAT));
export interface Priced { price: number; net: number; margin: number; marginPct: number }
/**
 * Price from cost (halalas): multiplier or fixed markup on cost gives the price before VAT; with «add VAT» 15% is added
 * on top (off = the result already includes VAT); then rounded up. Margin = price without VAT − cost.
 */
export function priceFor(costSar: number, r: PricingRule): Priced {
  const base = r.mode === 'multiplier' ? Math.round(costSar * r.multiplier) : costSar + r.markup;
  const price = roundPrice(r.addVat ? Math.round((base * (100 + VAT)) / 100) : base, r.rounding);
  return marginAt(price, costSar);
}
export function marginAt(price: number, costSar: number): Priced {
  const net = netOfVat(price);
  const margin = net - costSar;
  return { price, net, margin, marginPct: net > 0 ? Math.round((margin / net) * 1000) / 10 : 0 };
}
export type RuleError = 'multiplier' | 'markup' | 'min';
export function ruleErrors(r: PricingRule): RuleError[] {
  const e: RuleError[] = [];
  if (r.mode === 'multiplier' && (!Number.isFinite(r.multiplier) || r.multiplier < 1 || r.multiplier > 20)) e.push('multiplier');
  if (r.mode === 'markup' && (!Number.isInteger(r.markup) || r.markup < 0 || r.markup > 10_000_00)) e.push('markup');
  if (!Number.isFinite(r.minMarginPct) || r.minMarginPct < 0 || r.minMarginPct > 90) e.push('min');
  return e;
}

/* ---------- Suppliers ---------- */

export type DropSupplierError = SupplierError | 'rate';
export function dropSupplierErrors(s: DropSupplier, all: DropSupplier[]): DropSupplierError[] {
  const e: DropSupplierError[] = supplierErrors(s, all);
  if (s.currency !== 'SAR' && (!Number.isFinite(s.rate) || s.rate <= 0 || s.rate > 1000)) e.push('rate');
  return e;
}
export const rateOf = (s: Pick<DropSupplier, 'currency' | 'rate'>) => (s.currency === 'SAR' ? 1 : s.rate);

/* ---------- Checking rows ---------- */

export type RowError = 'name' | 'sku' | 'cost' | 'dupSku' | 'currency' | 'stock' | 'weight' | 'image' | 'margin' | 'skuTaken';
export interface Row {
  line: number;
  name: string; sku: string; supplierSku: string;
  cost: number | null; currency: Currency; costSar: number | null;
  stock: number | null; image: string; weight: number | null; color: string; size: string;
  priced: Priced | null;
  /** Linked already (to this supplier): the import updates it. */
  linked: boolean;
  errors: RowError[];
}
/**
 * Check every data row against the mapping, the supplier (currency and rate), the rule, SKUs already in the store
 * (a store SKU that isn't linked to this supplier is refused, never overwritten) and SKUs repeated in the file.
 */
export function checkRows(rows: string[][], map: Col[], sup: DropSupplier, rule: PricingRule, storeSkus: Set<string>, links: Record<string, Link>): Row[] {
  const at = (r: string[], c: Col) => { const i = map.indexOf(c); return i >= 0 ? (r[i] ?? '').trim() : ''; };
  const seen = new Map<string, number>();
  for (const r of rows) { const k = normSku(at(r, 'sku')); if (k) seen.set(k, (seen.get(k) ?? 0) + 1); }
  return rows.map((r, i) => {
    const errors: RowError[] = [];
    const name = at(r, 'name');
    const supplierSku = at(r, 'sku');
    const sku = normSku(supplierSku);
    if (!name) errors.push('name');
    if (!sku) errors.push('sku');
    else if ((seen.get(sku) ?? 0) > 1) errors.push('dupSku');
    const link = sku ? links[sku] : undefined;
    const linked = !!link && link.supplier === sup.id;
    if (sku && !linked && (storeSkus.has(sku) || (link && link.supplier !== sup.id))) errors.push('skuTaken');
    const cost = parseDecimal(at(r, 'cost'));
    if (cost === null || cost <= 0) errors.push('cost');
    const curRaw = at(r, 'currency').toUpperCase();
    const currency = (curRaw || sup.currency) as Currency;
    let rate: number | null = null;
    if (currency === sup.currency) rate = rateOf(sup);
    else if (currency === 'SAR') rate = 1;
    else errors.push('currency');
    const costSar = cost !== null && cost > 0 && rate !== null ? Math.round(cost * 100 * rate) : null;
    const stockRaw = at(r, 'stock');
    const stock = stockRaw ? parseWhole(stockRaw) : null;
    if (stockRaw && stock === null) errors.push('stock');
    const wRaw = at(r, 'weight');
    const weight = wRaw ? parseWhole(wRaw) : null;
    if (wRaw && (weight === null || weight <= 0 || weight > 100_000)) errors.push('weight');
    const image = at(r, 'image');
    if (image && !/^https?:\/\/\S+$/i.test(image)) errors.push('image');
    const priced = costSar !== null ? priceFor(costSar, rule) : null;
    if (priced && priced.marginPct < rule.minMarginPct) errors.push('margin');
    return { line: i + 2, name, sku, supplierSku, cost, currency, costSar, stock, image, weight, color: at(r, 'color'), size: at(r, 'size'), priced, linked, errors };
  });
}

/* ---------- Import plan ---------- */

export interface NewGroup { name: string; sku: string; rows: Row[] }
export interface Change { sku: string; name: string; productId: string; costBefore: number; costAfter: number; stockBefore: number | null; stockAfter: number | null; price: number; newPrice: number | null; marginAfter: Priced }
export interface Plan { create: NewGroup[]; update: Change[]; same: number; skipped: Row[]; missing: Link[] }

const commonPrefix = (list: string[]) => {
  if (!list.length) return '';
  let p = list[0];
  for (const s of list) while (!s.startsWith(p)) p = p.slice(0, -1);
  return p.replace(/[-_ ]+$/, '');
};

/**
 * New rows become draft products: rows sharing a name and carrying a colour or size are one product with variants.
 * Linked rows become changes (cost, stock, and price when `reprice`), listed only when something differs.
 * Linked products of this supplier absent from the file are reported, not touched.
 */
export function planImport(rows: Row[], sup: DropSupplier, links: Record<string, Link>, products: Pick<Product, 'id' | 'price' | 'variants' | 'sku'>[], stockOf: (sku: string) => number | null, rule: PricingRule, reprice: boolean): Plan {
  const ok = rows.filter((r) => !r.errors.length || (r.linked && r.errors.every((e) => e === 'margin')));
  const skipped = rows.filter((r) => !ok.includes(r));
  const groups = new Map<string, NewGroup>();
  for (const r of ok.filter((x) => !x.linked)) {
    const key = r.color || r.size ? `v:${r.name.trim().toLowerCase()}` : `s:${r.sku}`;
    const g = groups.get(key) ?? { name: r.name, sku: r.sku, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  const create = [...groups.values()].map((g) => (g.rows.length > 1 || g.rows[0].color || g.rows[0].size ? { ...g, sku: commonPrefix(g.rows.map((r) => r.sku)) || `${g.rows[0].sku}-G` } : g));
  const update: Change[] = [];
  let same = 0;
  for (const r of ok.filter((x) => x.linked)) {
    const l = links[r.sku];
    const p = products.find((x) => x.id === l.productId);
    if (!p) continue;
    const price = p.variants.find((v) => v.sku === r.sku)?.price ?? p.price;
    const newPrice = reprice ? priceFor(r.costSar!, rule).price : null;
    const stockBefore = stockOf(r.sku);
    const c: Change = { sku: r.sku, name: r.name, productId: p.id, costBefore: l.costSar, costAfter: r.costSar!, stockBefore, stockAfter: r.stock, price, newPrice: newPrice !== null && newPrice !== price ? newPrice : null, marginAfter: marginAt(newPrice ?? price, r.costSar!) };
    if (c.costBefore !== c.costAfter || (c.stockAfter !== null && c.stockAfter !== c.stockBefore) || c.newPrice !== null) update.push(c);
    else same++;
  }
  const inFile = new Set(rows.map((r) => r.sku));
  const missing = Object.values(links).filter((l) => l.supplier === sup.id && !inFile.has(l.sku));
  return { create, update, same, skipped, missing };
}

/**
 * A draft product for a new group (single product or variants), built from the supplier file alone. Nothing is
 * borrowed from another product (web QA 17 Dec): a weight the supplier did not give stays empty, and the product
 * editor asks for it before the draft can be saved.
 */
export function draftProduct(g: NewGroup, id: string): Product {
  const first = g.rows[0];
  const isVar = g.rows.length > 1 || !!first.color || !!first.size;
  const prices = g.rows.map((r) => r.priced!.price);
  const colors = [...new Set(g.rows.map((r) => r.color).filter(Boolean))];
  const sizes = [...new Set(g.rows.map((r) => r.size).filter(Boolean))];
  const images = [...new Set(g.rows.map((r) => r.image).filter(Boolean))];
  return {
    id, status: 'draft', type: 'physical', name: { ar: g.name, en: g.name }, desc: { ar: '', en: '' },
    sku: g.sku, barcode: '', price: Math.min(...prices), compareAt: null, cost: Math.max(...g.rows.map((r) => r.costSar!)),
    weight: g.rows.find((r) => r.weight != null)?.weight ?? null, colors, sizes,
    variants: isVar ? g.rows.map((r) => ({ color: r.color, size: r.size, sku: r.sku || variantSku(g.sku, r.color, r.size), price: r.priced!.price })) : [],
    media: images.map((src, i) => ({ id: `${id}-m${i + 1}`, label: { ar: `صورة المورد ${i + 1}`, en: `Supplier photo ${i + 1}` }, alt: g.name, src })),
    seo: { title: g.name, desc: '', slug: g.sku.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') },
    channels: { online: true, market: false, app: false }, category: { ar: 'من الموردين', en: 'From suppliers' }, tags: ['dropship'], version: 1,
  };
}

/* ---------- Forwarding paid orders ---------- */

/** Paid and not cancelled; a bank transfer still being verified or a declined payment waits. Cash on delivery counts (the merchant ships it). */
export const forwardable = (o: Order) => o.pay === 'paid' && !o.cancelled && o.payment?.state !== 'verifying' && o.payment?.state !== 'declined';
/** Suppliers in an order (supplier id → its lines), from the order's lines that are linked. */
export function supplierLines(o: Order, links: Record<string, Link>): Map<string, { item: Order['items'][number]; link: Link }[]> {
  const out = new Map<string, { item: Order['items'][number]; link: Link }[]>();
  for (const item of o.items) {
    const l = links[normSku(item.sku)];
    if (!l) continue;
    out.set(l.supplier, [...(out.get(l.supplier) ?? []), { item, link: l }]);
  }
  return out;
}
/** Suppliers of this order that have no live (non-cancelled) purchase order yet. */
export function pendingSuppliers(o: Order, links: Record<string, Link>, pos: DropPo[]): string[] {
  return [...supplierLines(o, links).keys()].filter((sup) => !pos.some((p) => p.orderRef === o.ref && p.supplier === sup && p.status !== 'cancelled'));
}
const nextId = (pos: DropPo[]) => `DS-${Math.max(1000, ...pos.map((p) => Number(p.id.slice(3)) || 0)) + 1}`;

/**
 * Purchase orders for a paid order: one per supplier not yet covered, lines carry the SUPPLIER's SKU and the cost in
 * riyals, the note carries the customer's delivery details. `sendNow` sends them at once (simulated message).
 */
export function forwardOrder(o: Order, s: Pick<DropSettings, 'links' | 'pos' | 'suppliers'>, loc: string, at: string, by: string, sendNow: boolean, auto: boolean): DropPo[] {
  if (!forwardable(o)) return [];
  const lines = supplierLines(o, s.links);
  const made: DropPo[] = [];
  for (const sup of pendingSuppliers(o, s.links, s.pos)) {
    if (!s.suppliers.some((x) => x.id === sup)) continue;
    const ship = [o.address?.name ?? o.customer.ar, o.address?.line, o.address?.city.ar ?? o.city.ar, o.contact?.phone].filter(Boolean).join(' · ');
    let po: DropPo = {
      id: nextId([...s.pos, ...made]), supplier: sup, loc, status: 'draft', createdAt: at, by, orderRef: o.ref, auto,
      note: ship, lines: lines.get(sup)!.map(({ item, link }) => ({ sku: link.supplierSku, name: item.name, variant: item.variant?.ar ?? '', qty: item.qty, received: 0, cost: link.costSar })),
      log: [{ at, by, what: auto ? { ar: `أُنشئ تلقائيًا عند دفع الطلب #${o.ref}`, en: `Created automatically when order #${o.ref} was paid` } : { ar: `أُنشئ من الطلب #${o.ref}`, en: `Created from order #${o.ref}` } }],
    };
    if (sendNow) po = { ...po, ...send(po, at, by, 'email')! };
    made.push(po);
  }
  return made;
}

/* ---------- Results ---------- */

/** Linked products' average margin at their current prices (net of VAT), from real catalogue prices and link costs. */
export function linkedMargin(links: Record<string, Link>, products: Pick<Product, 'id' | 'price' | 'variants'>[]): { count: number; products: number; avgPct: number | null; below: number } {
  const list = Object.values(links);
  const pcts: number[] = [];
  for (const l of list) {
    const p = products.find((x) => x.id === l.productId);
    if (!p) continue;
    const price = p.variants.find((v) => v.sku === l.sku)?.price ?? p.price;
    pcts.push(marginAt(price, l.costSar).marginPct);
  }
  return { count: list.length, products: new Set(list.map((l) => l.productId)).size, avgPct: pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : null, below: pcts.filter((x) => x < 0).length };
}
