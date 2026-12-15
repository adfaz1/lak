// «مائدة»: pure helpers (no React). Menu groups by category, the quantity a row may add, and which products an
// occasion-boxes section shows. Unit-tested in menu.test.ts.
import type { ProductCardProps, ThemeMeta } from '../contract';

type Product = ProductCardProps['product'];
type L = ThemeMeta['name'];

export interface MenuGroup { cat: string; name: L; products: Product[] }
/** Products grouped by category in order of first appearance; the order inside each group is kept. */
export function menuGroups(products: Product[]): MenuGroup[] {
  const out: MenuGroup[] = [];
  const at = new Map<string, MenuGroup>();
  for (const p of products) {
    let g = at.get(p.cat);
    if (!g) { g = { cat: p.cat, name: p.catName, products: [] }; at.set(p.cat, g); out.push(g); }
    g.products.push(p);
  }
  return out;
}
/** Group headings only help when there are at least two categories and enough products to scan. */
export const shouldGroup = (groups: MenuGroup[], total: number) => groups.length > 1 && total >= 6;

/** Most a row may add at once: the one variant's stock and the product's purchase limit, at most 10. */
export function maxQty(p: Product): number {
  const v = p.variants.length === 1 ? p.variants[0] : undefined;
  const stock = v ? Math.max(0, v.stock) : 0;
  return Math.max(0, Math.min(10, stock, p.x?.limits?.max ?? 10));
}
/** Least a row adds: the product's minimum purchase (1 by default). */
export const minQty = (p: Product) => Math.max(1, p.x?.limits?.min ?? 1);
/** Keep a typed/clicked quantity inside [min, max]. */
export const clampQty = (n: number, min: number, max: number) => (max < min ? min : Math.min(max, Math.max(min, Math.round(n) || min)));

/** Products of an occasion-boxes section: its source when set and non-empty, else the featured fallback; at most `n`. */
export function boxProducts(fromSource: Product[], fallback: Product[], n = 4): Product[] {
  return (fromSource.length ? fromSource : fallback).slice(0, n);
}
