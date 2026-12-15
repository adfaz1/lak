// The shades a shopper can switch between in the try-on panel, from the store's product: one per swatch value (a
// lipstick's «الدرجة», a frame's «لون الإطار»), or one per colour, or the product itself. Pure.
import { COLORS, inStock, type Product, type Variant } from '../domain';
import { resolveLook, swatchHexOf, type ProductTryOn, type ResolvedLook } from './config';
import type { L } from '../../../core/lang';

export interface ShadeChoice { id: string; variant: Variant; label: L; hex: string; look: ResolvedLook; soldOut: boolean; frameImage?: string }

const knownHex = (c: string) => COLORS[c.trim().toLowerCase()]?.hex;

export function shadesFor(p: Product, cfg: ProductTryOn): ShadeChoice[] {
  const groups = new Map<string, Variant[]>();
  const si = p.options?.findIndex((o) => o.display === 'swatch') ?? -1;
  for (const v of p.variants) {
    const key = si >= 0 && v.opts ? v.opts[si] : p.options?.length ? v.id : v.color ?? v.id;
    groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  return [...groups.entries()].map(([key, vs]) => {
    const v = vs.find((x) => x.stock > 0) ?? vs[0];
    const swatch = swatchHexOf(p, v, knownHex, v.color);
    const look = resolveLook(cfg, v.sku, swatch);
    const value = si >= 0 ? p.options![si].values.find((x) => x.v === key) : undefined;
    const label: L = value?.label ?? v.label ?? (v.color ? { ar: v.color, en: v.color } : p.name);
    return { id: v.id, variant: v, label, hex: swatch ?? look.color, look, soldOut: vs.every((x) => x.stock <= 0) || !inStock(p), ...(look.frame?.image ? { frameImage: look.frame.image } : {}) };
  });
}

/** Product-page query that preselects a variant (free options `o0…`, or colour/size). */
export function variantQuery(p: Product, v: Variant): Record<string, string | undefined> {
  if (p.options?.length && v.opts) return Object.fromEntries(p.options.map((_, i) => [`o${i}`, v.opts![i]]));
  return { color: v.color, size: p.sizes.length > 1 ? undefined : v.size };
}
