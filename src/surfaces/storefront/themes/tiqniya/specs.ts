// «تقنية»: the spec sheet and the light compare, as pure functions over real product fields only (brand, custom
// fields, options, colours, sizes, weight, returns). Nothing here is invented: a row exists only when the store has
// the value.
import type { ProductCardProps } from '../contract';

export type Product = ProductCardProps['product'];
type L = { ar: string; en: string };
export interface SpecRow { id: string; label: L; value: L }

const l = (ar: string, en: string): L => ({ ar, en });
const join = (xs: L[]): L => ({ ar: xs.map((x) => x.ar).join('، '), en: xs.map((x) => x.en).join(', ') });

/** "1.25 kg" / "500 g" from grams. */
export function weightText(g: number): L {
  if (g >= 1000) { const kg = String(Math.round(g / 10) / 100); return l(`${kg} كغ`, `${kg} kg`); }
  return l(`${Math.round(g)} غ`, `${Math.round(g)} g`);
}

/**
 * The product's spec sheet: brand, the merchant's custom fields (files left out: they are links, not specs), the
 * options it comes in, weight and returns. `colors` are the colour names the kit gives (already translated pairs).
 */
export function specRows(p: Product, colors: L[] = []): SpecRow[] {
  const rows: SpecRow[] = [];
  const x = p.x;
  if (x?.brand) rows.push({ id: 'brand', label: l('العلامة التجارية', 'Brand'), value: x.brand.name });
  rows.push({ id: 'cat', label: l('الفئة', 'Category'), value: p.catName });
  for (const a of x?.attrs ?? []) if (a.kind !== 'file' && a.value.ar.trim()) rows.push({ id: `f:${a.id}`, label: a.label, value: a.value });
  for (const o of p.options ?? []) if (o.values.length) rows.push({ id: `o:${o.name.en.toLowerCase()}`, label: o.name, value: join(o.values.map((v) => v.label)) });
  if (!p.options?.length) {
    if (colors.length) rows.push({ id: 'colors', label: l('الألوان', 'Colours'), value: join(colors) });
    if (p.sizes.length) rows.push({ id: 'sizes', label: l('المقاسات', 'Sizes'), value: join(p.sizes.map((s) => l(s, s))) });
  }
  if (p.weight && p.weight > 0 && !p.digital) rows.push({ id: 'weight', label: l('الوزن', 'Weight'), value: weightText(p.weight) });
  if (p.digital) rows.push({ id: 'digital', label: l('التسليم', 'Delivery'), value: l('رقمي', 'Digital') });
  if (p.returnable === false) rows.push({ id: 'returns', label: l('الإرجاع', 'Returns'), value: l('غير قابل للإرجاع', 'Not returnable') });
  return rows;
}

/** The rows worth showing on a card: custom-field values only (the brand has its own line). */
export function cardSpecs(p: Product, n = 2): L[] {
  return (p.x?.attrs ?? []).filter((a) => a.kind !== 'file' && a.value.ar.trim() && a.value.ar.length <= 22).slice(0, n).map((a) => a.value);
}

export interface CompareLine { id: string; label: L; values: (L | null)[]; same: boolean }
/**
 * Side-by-side rows for several products: every row any of them has, in first-seen order; a missing value is null.
 * `same` is true when every product has the same value (so the view can quieten it).
 */
export function compareMatrix(sheets: SpecRow[][]): CompareLine[] {
  const order: { id: string; label: L }[] = [];
  for (const rows of sheets) for (const r of rows) if (!order.some((o) => o.id === r.id)) order.push({ id: r.id, label: r.label });
  return order.map((o) => {
    const values = sheets.map((rows) => rows.find((r) => r.id === o.id)?.value ?? null);
    const first = values[0];
    const same = sheets.length > 1 && values.every((v) => v !== null && first !== null && v.en === first.en && v.ar === first.ar);
    return { id: o.id, label: o.label, values, same };
  });
}

export const COMPARE_MAX = 4;
/** Add or remove a product from the picks; a full list stays as it is (`full` tells the caller). */
export function togglePick(ids: string[], id: string, max = COMPARE_MAX): { list: string[]; full: boolean } {
  if (ids.includes(id)) return { list: ids.filter((x) => x !== id), full: false };
  if (ids.length >= max) return { list: ids, full: true };
  return { list: [...ids, id], full: false };
}
