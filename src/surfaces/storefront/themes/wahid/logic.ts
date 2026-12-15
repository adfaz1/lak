// «واحد» pure helpers: the merchant's own text turned into FAQ pairs and step lists, and the variant the buy bar
// points at. No invented content: everything comes from what the merchant typed or from the product's data.

export interface QA { q: string; a: string }

/**
 * FAQ pairs from the merchant's text: blocks separated by a blank line; the first line of a block is the question,
 * the rest is the answer. A block with no answer is dropped (a question alone helps nobody).
 */
export function parseFaq(body: string | undefined): QA[] {
  if (!body?.trim()) return [];
  return body.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n').map((x) => x.trim()).filter(Boolean);
    const q = (lines[0] ?? '').replace(/^(?:س|q)\s*[:：.-]\s*/i, '');
    const a = lines.slice(1).join(' ').replace(/^(?:ج|a)\s*[:：.-]\s*/i, '');
    return { q, a };
  }).filter((x) => x.q && x.a);
}

/** One item per non-empty line, list markers ("-", "•", "1.", "١)") removed. */
export function lines(body: string | undefined): string[] {
  if (!body?.trim()) return [];
  return body.replace(/\r\n?/g, '\n').split('\n').map((x) => x.trim().replace(/^(?:[-•*–]|[0-9٠-٩]+[.)-])\s*/, '').trim()).filter(Boolean);
}

export interface VariantLike { color?: string; size?: string; price: number; stock: number; compareAt?: number }
export interface ProductLike { colors: string[]; sizes: string[]; variants: VariantLike[]; options?: unknown[]; compareAt?: number }

/**
 * The variant matching the buy bar's choice, or undefined while a choice is missing. Products with free options are
 * never resolved here (the product page owns those pickers).
 */
export function pickVariant(p: ProductLike, color?: string, size?: string): VariantLike | undefined {
  if (p.options?.length) return p.variants.length === 1 ? p.variants[0] : undefined;
  if (p.colors.length && !color) return undefined;
  if (p.sizes.length && !size) return undefined;
  return p.variants.find((v) => (p.colors.length ? v.color === color : true) && (p.sizes.length ? v.size === size : true));
}

/** Sizes still in stock for a colour (all sizes when the product has no colours). */
export function sizesFor(p: ProductLike, color?: string): { size: string; out: boolean }[] {
  return p.sizes.map((size) => ({
    size,
    out: !p.variants.some((v) => v.size === size && (!p.colors.length || !color || v.color === color) && v.stock > 0),
  }));
}

/** The first in-stock colour, so the bar opens on something the shopper can buy. */
export function firstColor(p: ProductLike): string | undefined {
  return p.colors.find((c) => p.variants.some((v) => v.color === c && v.stock > 0)) ?? p.colors[0];
}

/** Detail lines a shopper cares about: product codes (SKU, barcode) are for the shop, never a benefit. */
const CODE = /(رمز المنتج|رقم المنتج|الباركود|باركود|\bsku\b|product code|barcode|\bean\b|\bgtin\b)/i;
export function shopperFacts(details: string[], attrs: { label: string; value: string; kind?: string }[] = []): string[] {
  const out = details.map((x) => x.trim()).filter((x) => x && !CODE.test(x.split(/[:：]/)[0] ?? ''));
  for (const a of attrs) if (a.kind !== 'file' && a.label.trim() && a.value.trim() && !CODE.test(a.label)) out.push(`${a.label.trim()}: ${a.value.trim()}`);
  return [...new Set(out)];
}

/**
 * Columns for a row of `n` tiles (at most `max`) that never leave one tile alone on the last row: a column count
 * that divides n when there is one (largest first), else the one that fills the last row best.
 */
export function fitColumns(n: number, max: number, min = 2): number {
  if (n <= max) return Math.max(1, n);
  const opts = Array.from({ length: max - min + 1 }, (_, i) => max - i);
  const score = (c: number) => (n % c === 1 ? -1 : (n % c) / c);
  return opts.find((c) => n % c === 0) ?? opts.reduce((a, c) => (score(c) > score(a) ? c : a));
}
