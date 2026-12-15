// Pure helpers for «نشاط» (unit-tested in logic.test.ts). Real store data only.
import type { ProductCardProps, SectionProps } from '../contract';

type Product = ProductCardProps['product'];
type Category = SectionProps['categories'][number];
type Chart = NonNullable<NonNullable<Product['x']>['chart']>;

/** A merchant link that points straight at a video file (https only), or null. The hero plays it; never invented. */
export function videoSrc(link: string | undefined | null): string | null {
  const s = link?.trim();
  if (!s || !/^https:\/\//i.test(s)) return null;
  const path = s.split(/[?#]/)[0];
  return /\.(mp4|webm|m4v|mov)$/i.test(path) ? s : null;
}

/** Each size of a product, with whether any variant in that size is in stock (cards show sold-out sizes struck). */
export function sizeStrip(p: Pick<Product, 'sizes' | 'variants' | 'options' | 'x'>): { size: string; inStock: boolean }[] {
  // Bookings keep dates in `sizes`, and free options are combinations: neither reads as a size row on a card.
  if (p.x?.type === 'booking' || p.options?.length || p.sizes.length < 2 || p.sizes.some((s) => s.length > 6)) return [];
  return p.sizes.map((size) => ({ size, inStock: p.variants.some((v) => v.size === size && v.stock > 0) }));
}

/** The merchant's size charts grouped by activity (category): one entry per chart, with the categories that use it. */
export function chartsByActivity(products: Pick<Product, 'cat' | 'x'>[], categories: Category[]): { chart: Chart; cats: Category[] }[] {
  const out: { chart: Chart; cats: Category[] }[] = [];
  for (const c of categories) {
    const chart = products.find((p) => p.cat === c.id && p.x?.chart)?.x?.chart;
    if (!chart) continue;
    const hit = out.find((e) => e.chart.id === chart.id);
    if (hit) hit.cats.push(c); else out.push({ chart, cats: [c] });
  }
  return out;
}

/** Two-digit tile number ("01"), so the activity grid reads like a line-up. */
export const ordinal = (i: number) => String(i + 1).padStart(2, '0');
