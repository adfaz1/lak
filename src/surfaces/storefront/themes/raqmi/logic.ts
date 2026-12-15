// «رقمي» pure rules: what a product really delivers, its denominations and code stock, from store data only.
import type { ProductCardProps } from '../contract';

type P = ProductCardProps['product'];
type Lang = 'ar' | 'en';

/** How the product reaches the shopper, by its real type. Only codes and downloads are emailed at once. */
export type Delivery = 'code' | 'file' | 'appointment' | 'ship';
export function deliveryOf(p: P): Delivery {
  const t = p.x?.type;
  if (t === 'code') return 'code';
  if (t === 'digital' || (!p.x && p.digital)) return 'file';
  if (t === 'service' || t === 'booking') return 'appointment';
  return 'ship';
}
export const isInstant = (p: P) => { const d = deliveryOf(p); return d === 'code' || d === 'file'; };

/** Codes left in a code pool (the variant stock is the count of unsold codes); null for other types. */
export function codesLeft(p: P): number | null {
  if (p.x?.type !== 'code') return null;
  const n = p.variants.reduce((s, v) => s + (Number.isFinite(v.stock) ? Math.max(0, v.stock) : 0), 0);
  return n;
}
/** The pool is low enough to say the real number (never a made-up one). */
export const LOW_CODES = 10;

export interface Denom { id: string; label: string; price: number; out: boolean }
/** The product's own choices (variants) as denominations, cheapest first; empty for a single variant or a booking. */
export function denomsOf(p: P, lang: Lang): Denom[] {
  if (p.variants.length < 2 || p.x?.type === 'booking') return [];
  return p.variants
    .map((v) => ({ id: v.id, label: v.label?.[lang] || [v.size, v.color].filter(Boolean).join(' / ') || v.id, price: v.price, out: v.stock <= 0 }))
    .sort((a, b) => a.price - b.price);
}

const DIGITS = /[0-9٠-٩]+(?:[.,][0-9٠-٩]+)?/g;
const toLatin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
/** A name without its numbers ("E-gift card 100" → "e-gift card #"), and the first number in it. */
export function stemOf(name: string): { stem: string; n: number | null } {
  const m = name.match(DIGITS);
  const n = m ? Number(toLatin(m[0]).replace(',', '.')) : null;
  return { stem: name.replace(DIGITS, '#').replace(/\s+/g, ' ').trim().toLowerCase(), n: Number.isFinite(n) ? n : null };
}
/**
 * Sibling products that are the same card in other values (same category, same name apart from the number):
 * "E-gift card 100", "E-gift card 250". Sorted by that number; empty unless there are at least two.
 */
export function siblingValues(p: P, all: P[], lang: Lang): P[] {
  const me = stemOf(p.name[lang]);
  if (me.n === null) return [];
  const same = all.filter((q) => q.cat === p.cat && q.x?.type === p.x?.type && (() => { const s = stemOf(q.name[lang]); return s.n !== null && s.stem === me.stem; })());
  if (same.length < 2) return [];
  return same.sort((a, b) => (stemOf(a.name[lang]).n ?? 0) - (stemOf(b.name[lang]).n ?? 0));
}

export interface Chip { key: string; label: string; value: string }
/** Region / platform / brand chips from the merchant's real data: brand and text or choice custom fields. */
export function chipsOf(p: P, lang: Lang, max = 4): Chip[] {
  const out: Chip[] = [];
  if (p.x?.brand) out.push({ key: 'brand', label: lang === 'ar' ? 'العلامة' : 'Brand', value: p.x.brand.name[lang] });
  for (const a of p.x?.attrs ?? []) {
    if (a.kind !== 'text' && a.kind !== 'choice') continue;
    const value = a.value[lang]?.trim();
    if (value && value.length <= 32 && !out.some((c) => c.value === value)) out.push({ key: a.id, label: a.label[lang], value });
  }
  return out.slice(0, max);
}
