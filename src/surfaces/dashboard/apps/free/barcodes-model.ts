// Barcode & price labels free app: pure rules. A Code-128 encoder (set B for text, set C for even-length digit
// strings), the label sizes, and the label list built from products, variants and chosen quantities.
import type { L } from '../../../merchant/domain';
import type { Product } from '../../../merchant/catalog';
import { variantName } from '../../../merchant/variant-options';

/** Code-128 symbol widths (bar, space, bar, space, bar, space), values 0–105, then Stop (106, 7 elements). */
export const C128: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
const START_B = 104, START_C = 105, STOP = 106;

/** Characters Code-128 set B can carry: printable ASCII 32–126. */
export const encodable = (s: string) => s.length > 0 && s.length <= 40 && /^[\x20-\x7e]+$/.test(s);

/** Symbol values for `text` including start and checksum (no stop). Digits-only, even length ≥ 4 use set C. */
export function c128Values(text: string): number[] {
  if (!encodable(text)) throw new Error('not encodable');
  const useC = /^\d+$/.test(text) && text.length >= 4 && text.length % 2 === 0;
  const data = useC ? Array.from({ length: text.length / 2 }, (_, i) => Number(text.slice(i * 2, i * 2 + 2))) : [...text].map((c) => c.charCodeAt(0) - 32);
  const start = useC ? START_C : START_B;
  const sum = data.reduce((s, v, i) => s + v * (i + 1), start);
  return [start, ...data, sum % 103];
}

/** Module widths of the full symbol: start, data, checksum, stop. Alternates bar/space starting with a bar. */
export function c128Widths(text: string): number[] {
  return [...c128Values(text), STOP].flatMap((v) => [...C128[v]].map(Number));
}
/** Bars as [x, width] in modules, with `quiet` modules of margin on each side; total width in modules. */
export function c128Bars(text: string, quiet = 10): { bars: [number, number][]; width: number } {
  const w = c128Widths(text);
  const bars: [number, number][] = [];
  let x = quiet;
  w.forEach((m, i) => { if (i % 2 === 0) bars.push([x, m]); x += m; });
  return { bars, width: x + quiet };
}

export type LabelSize = '38x25' | '50x25' | '60x40' | '100x50';
export const LABEL_SIZES: { id: LabelSize; w: number; h: number; label: L }[] = [
  { id: '38x25', w: 38, h: 25, label: { ar: 'صغير ٣٨×٢٥ مم', en: 'Small 38×25 mm' } },
  { id: '50x25', w: 50, h: 25, label: { ar: 'قياسي ٥٠×٢٥ مم', en: 'Standard 50×25 mm' } },
  { id: '60x40', w: 60, h: 40, label: { ar: 'متوسط ٦٠×٤٠ مم', en: 'Medium 60×40 mm' } },
  { id: '100x50', w: 100, h: 50, label: { ar: 'كبير ١٠٠×٥٠ مم', en: 'Large 100×50 mm' } },
];
export const sizeOf = (id: LabelSize) => LABEL_SIZES.find((s) => s.id === id) ?? LABEL_SIZES[1];

export interface LabelRow { key: string; productId: string; name: L; variant: string; sku: string; code: string; codeFrom: 'barcode' | 'sku'; price: number; compareAt: number | null }
/** One row per sellable SKU of active physical/food products: variants when the product has them. */
export function labelRows(products: (Pick<Product, 'id' | 'name' | 'status' | 'type' | 'sku' | 'barcode' | 'price' | 'compareAt' | 'variants'> & Partial<Pick<Product, 'colors' | 'sizes' | 'options'>>)[]): LabelRow[] {
  return products.filter((p) => p.status !== 'archived' && (p.type === 'physical' || p.type === 'food')).flatMap((p) => {
    const one = (sku: string, variant: string, price: number, barcode: string, compareAt: number | null): LabelRow => {
      const own = barcode.trim();
      return { key: sku, productId: p.id, name: p.name, variant, sku, code: own || sku, codeFrom: own ? 'barcode' : 'sku', price, compareAt };
    };
    // Each variant prints its own barcode (wave 1: barcode per variant), else its SKU.
    return p.variants.length ? p.variants.map((v) => one(v.sku, variantName({ colors: p.colors ?? [], sizes: p.sizes ?? [], options: p.options }, v).ar, v.price, v.barcode ?? '', v.compareAt !== undefined ? v.compareAt : p.compareAt)) : [one(p.sku, '', p.price, p.barcode, p.compareAt)];
  });
}

export const MAX_PER_ROW = 500;
export const MAX_LABELS = 2000;
/** Quantities typed for each SKU (Arabic digits accepted); errors per key. */
export function qtyErrors(qty: Record<string, number>): Record<string, 'qty'> {
  const e: Record<string, 'qty'> = {};
  for (const [k, n] of Object.entries(qty)) if (!Number.isInteger(n) || n < 1 || n > MAX_PER_ROW) e[k] = 'qty';
  return e;
}
/** Labels to print, in list order, each repeated by its quantity. */
export function expand(rows: LabelRow[], qty: Record<string, number>): LabelRow[] {
  return rows.flatMap((r) => (qty[r.key] && Number.isInteger(qty[r.key]) && qty[r.key] > 0 ? Array.from({ length: Math.min(qty[r.key], MAX_PER_ROW) }, () => r) : []));
}

export interface PrintJob { at: string; by: string; labels: number; skus: number; size: LabelSize }
export interface BarcodeSettings extends Record<string, unknown> { size: LabelSize; showName: boolean; showPrice: boolean; showSku: boolean; showCompare: boolean; jobs: PrintJob[] }
export const BARCODE_DEFAULTS: BarcodeSettings = { size: '50x25', showName: true, showPrice: true, showSku: true, showCompare: false, jobs: [] };
