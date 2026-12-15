// Virtual try-on (free app «tryon»): the app's settings over the shared rules in storefront/tryon/config.ts, the
// demo store's ready setup, and a kind suggestion for products not set up yet. Pure.
import { newProductTryOn, TRYON_DEFAULTS, type ProductTryOn, type TryOnKind, type TryOnSettings } from '../../../storefront/tryon/config';

const look = (kind: TryOnKind, patch: Partial<ProductTryOn['base']> = {}, rest: Partial<ProductTryOn> = {}): ProductTryOn => {
  const n = newProductTryOn(kind);
  return { ...n, base: { ...n.base, ...patch }, ...rest };
};

/**
 * The demo store's try-on products (merchant/catalog.ts → beautyFixtures). Colours come from each shade's swatch;
 * glasses are drawn from their measurements (no frame pictures in the demo).
 */
export const DEMO_TRYON: Record<string, ProductTryOn> = {
  p24: look('lips', { finish: 'matte', opacity: 78 }),
  p25: look('lips', { finish: 'gloss', opacity: 58 }),
  p26: look('eyeshadow', { finish: 'satin', opacity: 60 }),
  p27: look('blush', { finish: 'matte', opacity: 40 }),
  p28: look('lenses', { opacity: 62 }),
  p29: look('glasses', {}, { frame: { shape: 'rectangle', widthMm: 138, lensTint: '#dfe8ee', lensOpacity: 6, eyeLine: 50 } }),
  p30: look('glasses', {}, { frame: { shape: 'round', widthMm: 132, lensTint: '#e6ecef', lensOpacity: 5, eyeLine: 50 } }),
  p31: look('glasses', {}, { frame: { shape: 'cat-eye', widthMm: 136, lensTint: '#e9e4ea', lensOpacity: 6, eyeLine: 50 } }),
  p32: look('sunglasses', {}, {
    frame: { shape: 'aviator', widthMm: 140, lensTint: '#33413a', lensOpacity: 78, eyeLine: 50 },
    shades: { 'SUN-AVI-GLD': { frame: { lensTint: '#3b4d3c' } }, 'SUN-AVI-SLV': { frame: { lensTint: '#34373b', lensOpacity: 80 } } },
  }),
};
export const TRYON_APP_DEFAULTS: TryOnSettings = { ...TRYON_DEFAULTS, products: DEMO_TRYON };

/** A likely kind from the product's name or category (the merchant confirms it). */
export function suggestKind(p: { name: { ar: string; en: string }; category: { ar: string; en: string } }): TryOnKind | null {
  return kindIn(`${p.name.ar} ${p.name.en}`) ?? kindIn(`${p.category.ar} ${p.category.en}`);
}
function kindIn(text: string): TryOnKind | null {
  const t = text.toLowerCase();
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  if (has('شمسية', 'sunglass')) return 'sunglasses';
  if (has('نظار', 'glasses', 'frame', 'eyewear')) return 'glasses';
  if (has('عدس', 'lens')) return 'lenses';
  if (has('شفاه', 'روج', 'lip')) return 'lips';
  if (has('ظل عيون', 'ظلال', 'eyeshadow')) return 'eyeshadow';
  if (has('كحل', 'آيلاينر', 'ايلاينر', 'liner')) return 'eyeliner';
  if (has('بلشر', 'أحمر خدود', 'blush')) return 'blush';
  if (has('حواجب', 'حاجب', 'brow')) return 'brows';
  if (has('كريم أساس', 'فاونديشن', 'foundation', 'skin tint')) return 'foundation';
  return null;
}
