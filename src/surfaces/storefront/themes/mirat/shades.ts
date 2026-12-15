// Pure helpers for «مرآة»: every shade a store really sells (swatch options with their hex, or product colours),
// grouped into colour families computed from the hex, the shade picked on a product page, and the products of a
// «complete look» (lips + eyes + cheeks) with its real total. Nothing here invents a colour, a name or a price.
type Lang = 'ar' | 'en';
interface L { ar: string; en: string }

export interface ShadeVariant { id: string; color?: string; price: number; stock: number; opts?: string[] }
export interface ShadeProduct {
  id: string; name: L; catName: L; rank: number;
  colors: string[];
  variants: ShadeVariant[];
  options?: { display: string; values: { v: string; label: L; hex?: string }[] }[];
}
export type ColorsOf<T = ShadeProduct> = (p: T) => { id: string; name: string; hex: string }[];

/* ───────────── Colour maths ───────────── */

const HEX = /^#?([0-9a-f]{6})$/i;
export function hsl(hex: string): { h: number; s: number; l: number } | null {
  const m = HEX.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

export const FAMILIES = ['red', 'pink', 'nude', 'coral', 'berry', 'brown', 'plum', 'gold', 'blue', 'green', 'neutral'] as const;
export type Family = (typeof FAMILIES)[number];
export const FAMILY_NAMES: Record<Family, L> = {
  red: { ar: 'أحمر', en: 'Reds' }, pink: { ar: 'وردي', en: 'Pinks' }, nude: { ar: 'نود', en: 'Nudes' },
  coral: { ar: 'مرجاني وخوخي', en: 'Corals & peaches' }, berry: { ar: 'توتي وعنابي', en: 'Berries & wines' },
  brown: { ar: 'بني', en: 'Browns' }, plum: { ar: 'بنفسجي', en: 'Plums & purples' }, gold: { ar: 'ذهبي وعسلي', en: 'Golds & honey' },
  blue: { ar: 'أزرق', en: 'Blues' }, green: { ar: 'أخضر', en: 'Greens' }, neutral: { ar: 'أسود ورمادي', en: 'Blacks & greys' },
};

/** The colour family of a hex, from its hue, saturation and lightness. null when it is not a colour. */
export function familyOf(hex: string): Family | null {
  const c = hsl(hex);
  if (!c) return null;
  const { h, s, l } = c;
  if (s < 0.14 || l < 0.1 || l > 0.94) return 'neutral';
  if (h >= 180 && h < 260) return 'blue';
  if (h >= 70 && h < 180) return 'green';
  if (h >= 260 && h < 325) return 'plum';
  // Warm side: hue as -35…70 around red.
  const hh = h >= 325 ? h - 360 : h;
  if (hh >= 30) return l < 0.3 ? 'brown' : 'gold';
  if (hh >= 8) {
    if (l < 0.45 && s < 0.6) return 'brown';
    return s < 0.45 ? 'nude' : 'coral';
  }
  if (hh >= 3 && s >= 0.45 && l >= 0.45) return 'coral';
  if (l < 0.42) return hh < -12 || s < 0.6 ? 'berry' : 'red';
  if (s >= 0.6 && l < 0.55 && hh >= -8) return 'red';
  if (s < 0.45 && l < 0.55 && hh <= -10) return 'berry';
  if (s < 0.25 && l >= 0.5) return 'nude';
  return 'pink';
}

/** Readable text colour on a swatch. */
export const inkOn = (hex: string) => ((hsl(hex)?.l ?? 1) > 0.6 ? '#1b1517' : '#ffffff');

/* ───────────── A product's shades ───────────── */

export interface Shade {
  /** Option value or colour id. */
  key: string;
  name: string;
  hex: string;
  /** The variant to start on (in stock first). */
  variantId: string;
  price: number;
  soldOut: boolean;
  /** Product-page query that picks this shade. */
  query: Record<string, string>;
}

const swatchIndex = (p: ShadeProduct) => p.options?.findIndex((o) => o.display === 'swatch' && o.values.some((v) => !!v.hex && HEX.test(v.hex))) ?? -1;

/** Every shade of a product: its swatch option's values with a hex, else its colours (two or more). */
export function shadesOf<T extends ShadeProduct>(p: T, lang: Lang, colorsOf: ColorsOf<T>): Shade[] {
  const si = swatchIndex(p);
  if (si >= 0) {
    return p.options![si].values.flatMap((x) => {
      if (!x.hex || !HEX.test(x.hex)) return [];
      const vs = p.variants.filter((v) => v.opts?.[si] === x.v);
      if (!vs.length) return [];
      const v = vs.find((y) => y.stock > 0) ?? vs[0];
      return [{ key: x.v, name: x.label[lang] || x.label.ar || x.v, hex: x.hex.toLowerCase(), variantId: v.id, price: v.price, soldOut: vs.every((y) => y.stock <= 0), query: { [`o${si}`]: x.v } }];
    });
  }
  if (p.options?.length) return [];
  const cs = colorsOf(p);
  if (cs.length < 2) return [];
  return cs.flatMap((c) => {
    const vs = p.variants.filter((v) => v.color === c.id);
    if (!vs.length || !HEX.test(c.hex)) return [];
    const v = vs.find((y) => y.stock > 0) ?? vs[0];
    return [{ key: c.id, name: c.name, hex: c.hex.toLowerCase(), variantId: v.id, price: v.price, soldOut: vs.every((y) => y.stock <= 0), query: { color: c.id } }];
  });
}

/** The shade picked in a product-page address (`?o0=…` or `?color=…`), if any. */
export function pickedShade(shades: Shade[], query: URLSearchParams): Shade | undefined {
  return shades.find((s) => Object.entries(s.query).every(([k, v]) => query.get(k) === v));
}
/** The query string of a hash route ("#/store/p/p24?o0=x" → params). */
export const hashQuery = (hash: string) => new URLSearchParams(hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '');

/* ───────────── «اختاري درجتك»: shades of the whole store by family ───────────── */

export interface StoreShade extends Shade { productId: string; productName: string; family: Family }
export interface FamilyGroup { family: Family; shades: StoreShade[] }

/** Real shades across products, grouped by family (families in a fixed order, in-stock shades first). */
export function shadeFamilies<T extends ShadeProduct>(products: T[], lang: Lang, colorsOf: ColorsOf<T>, perFamily = 12): FamilyGroup[] {
  const by = new Map<Family, StoreShade[]>();
  for (const p of [...products].sort((a, b) => a.rank - b.rank)) {
    for (const s of shadesOf(p, lang, colorsOf)) {
      const f = familyOf(s.hex);
      if (!f) continue;
      by.set(f, [...(by.get(f) ?? []), { ...s, productId: p.id, productName: p.name[lang] || p.name.ar, family: f }]);
    }
  }
  return FAMILIES.filter((f) => by.has(f)).map((f) => {
    const list = by.get(f)!;
    return { family: f, shades: [...list.filter((s) => !s.soldOut), ...list.filter((s) => s.soldOut)].slice(0, perFamily) };
  });
}

/* ───────────── «إطلالة كاملة»: lips + eyes + cheeks ───────────── */

export const ZONES = ['lips', 'eyes', 'cheeks', 'face'] as const;
export type Zone = (typeof ZONES)[number];
export const ZONE_NAMES: Record<Zone, L> = {
  lips: { ar: 'الشفاه', en: 'Lips' }, eyes: { ar: 'العيون', en: 'Eyes' }, cheeks: { ar: 'الخدود', en: 'Cheeks' }, face: { ar: 'البشرة', en: 'Face' },
};
const KIND_ZONE: Record<string, Zone> = { lips: 'lips', eyeshadow: 'eyes', eyeliner: 'eyes', brows: 'eyes', lenses: 'eyes', blush: 'cheeks', foundation: 'face' };
const WORDS: [Zone, RegExp][] = [
  ['lips', /شفاه|شفايف|روج|\blip/i],
  ['cheeks', /بلشر|خدود|blush|cheek|bronzer|برونزر/i],
  ['eyes', /عيون|ظلال|كحل|ماسكارا|آيلاينر|ايلاينر|حواجب|\beye|mascara|liner|\bbrow/i],
  ['face', /أساس|كونسيلر|فاونديشن|بودرة|foundation|concealer|powder/i],
];
/** Where a product goes on the face: its try-on kind, else words in its name or category. Eyewear has no zone. */
export function zoneOf(p: Pick<ShadeProduct, 'name' | 'catName'>, kind?: string | null): Zone | null {
  if (kind) return KIND_ZONE[kind] ?? null;
  const text = `${p.name.ar} ${p.name.en}`;
  for (const [z, re] of WORDS) if (re.test(text)) return z;
  return null;
}

/**
 * The products of a look. With a merchant source (`picked`), its first in-stock products in order (up to 4).
 * Without one: one in-stock product each for lips, eyes and cheeks (best ranked). Fewer than two = no look.
 */
export function lookProducts<T extends ShadeProduct>(pool: T[], kindOf: (p: T) => string | null, soldOut: (p: T) => boolean, picked = false): T[] {
  const live = pool.filter((p) => !soldOut(p));
  if (picked) { const out = live.slice(0, 4); return out.length >= 2 ? out : []; }
  const ranked = [...live].sort((a, b) => a.rank - b.rank);
  const out: T[] = [];
  for (const z of ['lips', 'eyes', 'cheeks'] as const) {
    const p = ranked.find((x) => !out.includes(x) && zoneOf(x, kindOf(x)) === z);
    if (p) out.push(p);
  }
  return out.length >= 2 ? out : [];
}

/** The total of the chosen variants (halalas), counting only the ones that can be bought. */
export function lookTotal(items: { price: number; stock: number }[]): number {
  return items.reduce((t, v) => t + (v.stock > 0 ? v.price : 0), 0);
}

/** A shade names one exact variant (no other option or size left to pick), so it can go in the bag as is. */
export const exactShades = (p: Pick<ShadeProduct, 'options'> & { sizes: string[] }) => (p.options ? p.options.length === 1 : p.sizes.length <= 1);
/** The product narrowed to one variant: what `kit.addToBag` adds as is once the shopper chose the shade. */
export const onlyVariant = <T extends ShadeProduct>(p: T, variantId: string): T => ({ ...p, variants: p.variants.filter((v) => v.id === variantId) });
