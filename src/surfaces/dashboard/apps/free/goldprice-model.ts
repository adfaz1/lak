// Daily gold pricing (free app «goldprice»): pure rules. The merchant types today's gram price (24k, or each karat);
// other karats follow purity (k/24). Each piece's price = (metal + making + stones/extras) × (1 + margin) + VAT when
// the product is taxable, then rounded by the merchant's rule. A guard asks for confirmation when the price moved
// more than the merchant's limit since the last applied one, and a price older than N hours is flagged stale.
// Money is integer halalas; weights are integer milligrams (typed as grams with decimals).
import type { L } from '../../../merchant/domain';

export type Karat = 24 | 22 | 21 | 18;
export const KARATS: Karat[] = [24, 22, 21, 18];
export type Metal = 'gold' | 'silver';
export type SilverPurity = 999 | 925;
export const VAT = 15;

/** A gram price of a lower karat from the 24k price, by purity (k/24). */
export const derive = (k24: number, k: Karat) => Math.round((k24 * k) / 24);
export const deriveSilver = (pure: number, purity: SilverPurity) => (purity === 999 ? pure : Math.round((pure * purity) / 999));

export interface PriceEntry {
  at: number;
  by: string;
  /** 24k gram price, halalas. */
  k24: number;
  /** Karats typed by hand instead of derived. */
  own?: Partial<Record<Karat, number>>;
  /** Fine silver (999) gram price, halalas; absent = no silver price today. */
  silver?: number;
}
export const gramPrice = (e: PriceEntry, k: Karat) => e.own?.[k] ?? derive(e.k24, k);

export interface Piece {
  productId: string;
  metal: Metal;
  /** Milligrams. */
  mg: number;
  karat: Karat;
  purity: SilverPurity;
  makingKind: 'gram' | 'fixed';
  /** Halalas per gram, or for the piece. */
  making: number;
  /** Stones and other fixed extras for the piece, halalas. */
  extra: number;
  /** Margin %, on metal + making + extras. */
  margin: number;
}
export const newPiece = (productId: string): Piece => ({ productId, metal: 'gold', mg: 0, karat: 21, purity: 925, makingKind: 'gram', making: 0, extra: 0, margin: 0 });

export interface Rounding { step: 0 | 100 | 500 | 1000; mode: 'up' | 'nearest' }
export function roundPrice(v: number, r: Rounding): number {
  if (!r.step) return v;
  return (r.mode === 'up' ? Math.ceil(v / r.step) : Math.round(v / r.step)) * r.step;
}

export interface GoldSettings {
  pieces: Piece[];
  rounding: Rounding;
  /** Warn when today's price is older than this many hours. */
  staleHours: number;
  /** Ask for confirmation when the 24k price moved more than this % since the last applied price. */
  guardPct: number;
  /** Show weight, karat and making on the product page. */
  facts: boolean;
}
export const GOLD_DEFAULTS: GoldSettings = { pieces: [], rounding: { step: 100, mode: 'up' }, staleHours: 12, guardPct: 5, facts: true };

export type GoldError = 'pieces' | 'weight' | 'margin' | 'stale' | 'guard';
export function goldProblems(s: GoldSettings): GoldError[] {
  const e: GoldError[] = [];
  if (s.pieces.some((p) => !Number.isInteger(p.mg) || p.mg <= 0 || p.mg > 10_000_000)) e.push('weight');
  if (s.pieces.some((p) => !Number.isFinite(p.margin) || p.margin < 0 || p.margin > 300 || !Number.isInteger(p.making) || p.making < 0 || !Number.isInteger(p.extra) || p.extra < 0)) e.push('margin');
  if (!Number.isInteger(s.staleHours) || s.staleHours < 1 || s.staleHours > 72) e.push('stale');
  if (!Number.isInteger(s.guardPct) || s.guardPct < 1 || s.guardPct > 50) e.push('guard');
  return e;
}

/* ───────────── Parsing what the merchant types ───────────── */

const ascii = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[٫,]/g, '.').replace(/\s/g, '');
/** A decimal number (Arabic digits and the Arabic decimal mark accepted); NaN when not a plain non-negative number. */
export function parseDec(s: string): number {
  const t = ascii(s);
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
}
/** Riyals typed (up to 2 decimals) → halalas. */
export function toHalalas(s: string): number {
  const t = ascii(s);
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : Number.NaN;
}
/** Grams typed (up to 3 decimals) → milligrams. */
export function toMg(s: string): number {
  const t = ascii(s);
  return /^\d+(\.\d{1,3})?$/.test(t) ? Math.round(Number(t) * 1000) : Number.NaN;
}

/* ───────────── Piece price ───────────── */

export interface PieceQuote { gram: number; metal: number; making: number; extra: number; margin: number; beforeVat: number; vat: number; total: number; price: number }
/** The piece's price today, or null when the metal has no price (silver not entered). */
export function quote(p: Piece, e: PriceEntry, taxable: boolean, r: Rounding): PieceQuote | null {
  const gram = p.metal === 'gold' ? gramPrice(e, p.karat) : e.silver ? deriveSilver(e.silver, p.purity) : null;
  if (gram === null) return null;
  const metal = Math.round((p.mg * gram) / 1000);
  const making = p.makingKind === 'gram' ? Math.round((p.mg * p.making) / 1000) : p.making;
  const base = metal + making + p.extra;
  const margin = Math.round((base * p.margin) / 100);
  const beforeVat = base + margin;
  const vat = taxable ? Math.round((beforeVat * VAT) / 100) : 0;
  const total = beforeVat + vat;
  return { gram, metal, making, extra: p.extra, margin, beforeVat, vat, total, price: roundPrice(total, r) };
}

/* ───────────── Freshness and the guard ───────────── */

export const ageHours = (e: Pick<PriceEntry, 'at'>, now: number) => (now - e.at) / 3_600_000;
export const isStale = (e: Pick<PriceEntry, 'at'> | undefined, now: number, hours: number) => !e || ageHours(e, now) > hours;
/** % change of the 24k price from `from` to `to` (absolute). */
export const movePct = (from: number, to: number) => (from > 0 ? (Math.abs(to - from) / from) * 100 : 0);
/** Whether applying needs an explicit confirmation: the price moved beyond the limit since the last applied price. */
export function guard(lastApplied: number | undefined, now: number, limit: number): { confirm: boolean; pct: number } {
  if (!lastApplied) return { confirm: false, pct: 0 };
  const pct = movePct(lastApplied, now);
  return { confirm: pct > limit, pct: Math.round(pct * 10) / 10 };
}

/* ───────────── Applying to the catalogue ───────────── */

export interface CatalogueProduct { id: string; name: L; status: string; price: number; compareAt: number | null; taxable?: boolean; variants: { price: number }[]; version: number }
export interface ApplyRow { productId: string; name: L; before: number; after: number; skip?: 'missing' | 'archived' | 'noSilver' }
/** Before/after for every configured piece. Archived or deleted products and silver without a price are skipped. */
export function planApply(pieces: Piece[], products: CatalogueProduct[], e: PriceEntry, r: Rounding): ApplyRow[] {
  return pieces.map((pc) => {
    const p = products.find((x) => x.id === pc.productId);
    if (!p) return { productId: pc.productId, name: { ar: pc.productId, en: pc.productId }, before: 0, after: 0, skip: 'missing' as const };
    if (p.status === 'archived') return { productId: p.id, name: p.name, before: p.price, after: p.price, skip: 'archived' as const };
    const q = quote(pc, e, p.taxable !== false, r);
    if (!q) return { productId: p.id, name: p.name, before: p.price, after: p.price, skip: 'noSilver' as const };
    return { productId: p.id, name: p.name, before: p.price, after: q.price };
  });
}

/** The catalogue with the new prices: every option gets the piece price, the old “was” price is removed. */
export function applyPrices<T extends CatalogueProduct>(products: T[], rows: ApplyRow[]): { products: T[]; changed: number } {
  let changed = 0;
  const next = products.map((p) => {
    const r = rows.find((x) => x.productId === p.id && !x.skip);
    if (!r || (r.after === p.price && p.variants.every((v) => v.price === r.after) && p.compareAt === null)) return p;
    changed++;
    return { ...p, price: r.after, compareAt: null, variants: p.variants.map((v) => ({ ...v, price: r.after })), version: p.version + 1 };
  });
  return { products: next, changed };
}

export interface ApplyLog { at: number; by: string; k24: number; pieces: number; skipped: number; /** The price the pieces were priced at. */ entry: PriceEntry }
