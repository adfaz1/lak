// Free product options (wave 1, Zid audit catalog #19/#20/#39): up to 3 options per product with any name
// (الوزن، الحجم، الطحن، الخامة…) and a display type (text buttons, colour swatch, image). Variants are every
// combination of the option values.
//
// Compatibility contract: a colour × size product keeps exactly the shape it always had (`colors`, `sizes`,
// `variants[].color/size`, the same SKUs) and has no `options` field, so stock levels, orders (`p1~ABY-LIN-BLA-S`),
// exports and every older screen keep working untouched. Colour and size are simply two "axis" options here.
// A product with any other option stores `options` and `variants[].opts`; its variants still carry `color`
// (the colour value, if it has a colour axis) and `size` (the other values joined), so any screen that only knows
// colour/size still shows a sensible label. Pure functions only.
import type { L } from './domain';
import { colorText, normaliseDigits, variantSku, type Product, type Variant } from './catalog';

export type OptionDisplay = 'text' | 'swatch' | 'image';
export interface OptionValue {
  /** The value as the merchant typed it (usually Arabic). Unique within its option, ignoring case. */
  v: string;
  /** English label for the English store; absent = `v`. */
  en?: string;
  /** Swatch colour `#rrggbb` (display `swatch`). */
  hex?: string;
  /** Media id of the product image shown for this value (display `image`). */
  media?: string;
}
export interface ProductOption {
  id: string;
  name: L;
  display: OptionDisplay;
  values: OptionValue[];
  /** The two original axes. Their values live in `product.colors` / `product.sizes` (single source); `values` carries only metadata. */
  axis?: 'color' | 'size';
}

export const MAX_OPTIONS = 3;
export const MAX_VALUES = 20;
/** Variants a product may have. Above this the editor refuses the value and says why (a page of 100 rows is already long). */
export const MAX_VARIANTS = 100;

const norm = (s: string) => s.trim().toLowerCase();
export const sameValue = (a: string, b: string) => norm(a) === norm(b);

export const AXIS_NAME: Record<'color' | 'size', L> = { color: { ar: 'اللون', en: 'Colour' }, size: { ar: 'المقاس', en: 'Size' } };
export function axisOption(axis: 'color' | 'size', values: string[] = [], meta?: ProductOption): ProductOption {
  return {
    id: meta?.id ?? axis, name: meta?.name ?? AXIS_NAME[axis], display: meta?.display ?? (axis === 'color' ? 'swatch' : 'text'), axis,
    values: syncValues(meta?.values ?? [], values),
  };
}
/** Axis values come from the product's colour/size list; metadata (hex, image, English) is kept by value. */
function syncValues(meta: OptionValue[], list: string[]): OptionValue[] {
  return list.map((v) => ({ ...(meta.find((m) => sameValue(m.v, v)) ?? {}), v }));
}

type HasOptions = Pick<Product, 'colors' | 'sizes'> & { options?: ProductOption[] };
/** The product's options in order. Without stored options: colour then size (only the ones with values). */
export function optionsOf(p: HasOptions): ProductOption[] {
  const stored = p.options ?? [];
  if (!stored.length) {
    const out: ProductOption[] = [];
    if (p.colors.length) out.push(axisOption('color', p.colors));
    if (p.sizes.length) out.push(axisOption('size', p.sizes));
    return out;
  }
  return stored.map((o) => (o.axis ? axisOption(o.axis, o.axis === 'color' ? p.colors : p.sizes, o) : { ...o, values: o.values.map((x) => ({ ...x })) }));
}
/** Only colour/size axes: the product keeps the original shape when saved. */
export const axisOnly = (options: ProductOption[]) => options.every((o) => !!o.axis);
/** Axis-only options with the default names and displays and no extra metadata need not be stored at all. */
export function isDefaultOptions(options: ProductOption[]): boolean {
  return options.every((o, i) => {
    if (!o.axis) return false;
    const d = AXIS_NAME[o.axis];
    const order = o.axis === 'color' ? i === 0 : i === (options[0]?.axis === 'color' ? 1 : 0);
    return order && o.id === o.axis && o.name.ar === d.ar && o.name.en === d.en && o.display === (o.axis === 'color' ? 'swatch' : 'text')
      && o.values.every((x) => !x.en && !x.hex && !x.media);
  });
}

/** A variant's value per option, in option order ('' for an option it has no value for). */
export function valuesOf(options: ProductOption[], v: Pick<Variant, 'color' | 'size' | 'opts'>): string[] {
  if (v.opts && v.opts.length === options.length) return [...v.opts];
  return options.map((o, i) => (o.axis === 'color' ? v.color : o.axis === 'size' ? v.size : v.opts?.[i] ?? ''));
}
/** The colour/size a variant carries for older readers: colour = the colour axis; size = the size axis, or the other values joined. */
export function legacyFields(options: ProductOption[], vals: string[]): { color: string; size: string } {
  const ci = options.findIndex((o) => o.axis === 'color');
  const si = options.findIndex((o) => o.axis === 'size');
  const color = ci >= 0 ? vals[ci] ?? '' : '';
  if (axisOnly(options)) return { color, size: si >= 0 ? vals[si] ?? '' : '' };
  return { color, size: vals.filter((x, i) => i !== ci && x).join(' / ') };
}

export function valueText(o: ProductOption | undefined, val: string, lang: 'ar' | 'en'): string {
  if (!val) return '';
  const meta = o?.values.find((m) => sameValue(m.v, val));
  if (lang === 'en') return meta?.en?.trim() || val;
  return o?.axis === 'color' ? colorText(val, 'ar') : val;
}
/** "أسود / M", "500غ / ناعم" in both languages. Same text as variantText() for colour × size. */
export function comboName(options: ProductOption[], vals: string[]): L {
  const one = (lang: 'ar' | 'en') => vals.map((x, i) => valueText(options[i], x, lang)).filter(Boolean).join(' / ');
  return { ar: one('ar'), en: one('en') };
}
/** A variant's display name, aware of free options. */
export const variantName = (p: HasOptions, v: Pick<Variant, 'color' | 'size' | 'opts'>): L => { const o = optionsOf(p); return comboName(o, valuesOf(o, v)); };

/** Number of combinations the options make (options without values do not count). */
export function comboCount(options: ProductOption[]): number {
  const used = options.filter((o) => o.values.length);
  return used.length ? used.reduce((n, o) => n * o.values.length, 1) : 0;
}
/** Every combination in option/value order; an option without values contributes ''. */
export function combos(options: ProductOption[]): string[][] {
  if (!comboCount(options)) return [];
  let out: string[][] = [[]];
  for (const o of options) {
    const vals = o.values.length ? o.values.map((x) => x.v.trim()) : [''];
    out = out.flatMap((pre) => vals.map((x) => [...pre, x]));
  }
  return out;
}
/**
 * The key a combination is matched on (lower case). Axis-only products use `colour|size`, the key the variant matrix,
 * removed combinations and older session drafts already use.
 */
export function comboKeyOf(options: ProductOption[], vals: string[]): string {
  if (axisOnly(options)) { const f = legacyFields(options, vals); return `${norm(f.color)}|${norm(f.size)}`; }
  return vals.map(norm).join('|');
}

const TRANSLIT: Record<string, string> = {
  'ا': 'A', 'أ': 'A', 'إ': 'I', 'آ': 'A', 'ب': 'B', 'ت': 'T', 'ث': 'TH', 'ج': 'J', 'ح': 'H', 'خ': 'KH', 'د': 'D', 'ذ': 'TH', 'ر': 'R', 'ز': 'Z',
  'س': 'S', 'ش': 'SH', 'ص': 'S', 'ض': 'D', 'ط': 'T', 'ظ': 'Z', 'ع': 'A', 'غ': 'G', 'ف': 'F', 'ق': 'Q', 'ك': 'K', 'ل': 'L', 'م': 'M', 'ن': 'N',
  'ه': 'H', 'ة': 'H', 'و': 'W', 'ي': 'Y', 'ى': 'A', 'ئ': 'Y', 'ؤ': 'W',
};
/** A short Latin SKU part for any value: Latin letters and digits as they are, Arabic transliterated ("1كغ" → "1KG", "ناعم" → "NAA"). */
export function skuPart(s: string): string {
  const latin = normaliseDigits(s).split('').map((ch) => TRANSLIT[ch] ?? ch).join('').toUpperCase().replace(/[^A-Z0-9]+/g, '');
  return latin.slice(0, 3) || 'X';
}
/** SKU for a new combination: colour × size keeps the original rule (variantSku); free options join one part per value. */
export function optionSku(base: string, options: ProductOption[], vals: string[]): string {
  if (axisOnly(options)) { const f = legacyFields(options, vals); return variantSku(base, f.color, f.size); }
  const parts = vals.map((x, i) => (x ? skuPart(options[i]?.values.find((m) => sameValue(m.v, x))?.en || x) : '')).filter(Boolean);
  return [base, ...parts].join('-').slice(0, 32);
}
/** Make a SKU unique against `taken` (upper case) by a numeric suffix. */
export function uniqueSku(sku: string, taken: Set<string>): string {
  let s = sku, i = 2;
  while (taken.has(s.toUpperCase())) s = `${sku.slice(0, 29)}-${i++}`;
  return s;
}

/* ---------- Validation of the options themselves ---------- */

export type OptionError = 'name' | 'nameTaken' | 'values' | 'valueRepeated' | 'hex' | 'tooMany';
export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
/** Keys: `opt.<i>.name`, `opt.<i>.values`, `opt.<i>.hex.<j>`, `opts` (too many variants). */
export function validateOptions(options: ProductOption[]): Record<string, OptionError> {
  const e: Record<string, OptionError> = {};
  const names = new Set<string>();
  options.forEach((o, i) => {
    const n = norm(o.name.ar || o.name.en);
    if (!n) e[`opt.${i}.name`] = 'name';
    else if (names.has(n)) e[`opt.${i}.name`] = 'nameTaken';
    names.add(n);
    if (!o.values.length) e[`opt.${i}.values`] = 'values';
    const seen = new Set<string>();
    for (const x of o.values) { if (seen.has(norm(x.v))) e[`opt.${i}.values`] = 'valueRepeated'; seen.add(norm(x.v)); }
    if (o.display === 'swatch' && !o.axis) o.values.forEach((x, j) => { if (!x.hex || !HEX_RE.test(x.hex)) e[`opt.${i}.hex.${j}`] = 'hex'; });
  });
  if (options.length > MAX_OPTIONS || comboCount(options) > MAX_VARIANTS) e.opts = 'tooMany';
  return e;
}

/* ---------- Per-variant money, weight and margin ---------- */

/** What a variant really sells and costs at: its own value, else the product's. */
export function effective(p: Pick<Product, 'compareAt' | 'cost' | 'weight' | 'barcode'>, v: Variant) {
  return {
    price: v.price, compareAt: v.compareAt !== undefined ? v.compareAt : p.compareAt, cost: v.cost !== undefined ? v.cost : p.cost,
    weight: v.weight !== undefined ? v.weight : p.weight, barcode: v.barcode ?? '',
  };
}

/* ---------- Older editors (colour/size only) ---------- */

/** True when the product has an option other than colour/size. Editors that only know colour/size must not edit it. */
export const hasFreeOptions = (p: Pick<Product, 'options'>) => (p.options ?? []).some((o) => !o.axis);

const EXTRA_KEYS = ['compareAt', 'cost', 'weight', 'barcode'] as const;
/**
 * A save from an editor that only knows colour/size (merchant/product-editor, v2) must not drop what the new editor
 * stored: option metadata (names, displays, hex, images), per-variant compare-at/cost/weight/barcode and, for a
 * free-option product, the options and each variant's values. Variants are matched by SKU; a variant the older
 * editor typed a value for keeps the typed value.
 */
export function keepRichFields(saved: Product, prev: Product | undefined): Product {
  if (!prev) return saved;
  const old = new Map(prev.variants.map((v) => [v.sku, v]));
  const variants = saved.variants.map((v) => {
    const o = old.get(v.sku);
    if (!o) return v;
    const x: Variant = { ...v };
    for (const k of EXTRA_KEYS) if (o[k] !== undefined && x[k] === undefined) (x as unknown as Record<string, unknown>)[k] = o[k];
    if (o.opts && !x.opts) x.opts = [...o.opts];
    return x;
  });
  const out: Product = { ...saved, variants };
  const stored = prev.options ?? [];
  if (!stored.length) return out;
  if (hasFreeOptions(prev)) { out.options = stored.map((o) => ({ ...o, values: o.values.map((x) => ({ ...x })) })); return out; }
  // Axis-only metadata: keep it for the axes that still have values, add a plain axis the older editor introduced.
  const opts = stored.filter((o) => (o.axis === 'color' ? saved.colors : saved.sizes).length);
  if (saved.colors.length && !opts.some((o) => o.axis === 'color')) opts.unshift(axisOption('color'));
  if (saved.sizes.length && !opts.some((o) => o.axis === 'size')) opts.push(axisOption('size'));
  if (opts.length && !isDefaultOptions(optionsOf({ ...saved, options: opts }))) out.options = opts;
  return out;
}

/* ---------- Smart templates per product kind ---------- */

export interface OptionTemplate { id: string; name: L; options: ProductOption[] }
const val = (v: string, en: string, extra: Partial<OptionValue> = {}): OptionValue => ({ v, en, ...extra });
export const TEMPLATES: Record<'food' | 'perfume' | 'clothing' | 'coffee', OptionTemplate> = {
  food: { id: 'food', name: { ar: 'أغذية: الوزن', en: 'Food: weight' }, options: [{ id: 'weight', name: { ar: 'الوزن', en: 'Weight' }, display: 'text', values: [val('500غ', '500 g'), val('1كغ', '1 kg')] }] },
  coffee: { id: 'coffee', name: { ar: 'قهوة: الوزن × الطحن', en: 'Coffee: weight × grind' }, options: [
    { id: 'weight', name: { ar: 'الوزن', en: 'Weight' }, display: 'text', values: [val('250غ', '250 g'), val('500غ', '500 g')] },
    { id: 'grind', name: { ar: 'الطحن', en: 'Grind' }, display: 'text', values: [val('ناعم', 'Fine'), val('خشن', 'Coarse')] },
  ] },
  perfume: { id: 'perfume', name: { ar: 'عطور: الحجم', en: 'Perfume: volume' }, options: [{ id: 'volume', name: { ar: 'الحجم', en: 'Volume' }, display: 'text', values: [val('50 مل', '50 ml'), val('100 مل', '100 ml')] }] },
  clothing: { id: 'clothing', name: { ar: 'ملابس: اللون × المقاس', en: 'Clothing: colour × size' }, options: [axisOption('color'), axisOption('size')] },
};
/** The template that fits a product's type and category best (food → weight, fragrance → volume, fashion → colour × size). */
export function suggestTemplate(type: Product['type'], categoryEn: string): OptionTemplate | null {
  const c = categoryEn.trim().toLowerCase();
  if (/coffee|قهوة/.test(c)) return TEMPLATES.coffee;
  if (type === 'food' || c === 'food') return TEMPLATES.food;
  if (c === 'fragrance' || c === 'perfume') return TEMPLATES.perfume;
  if (c === 'fashion' || c === 'clothing') return TEMPLATES.clothing;
  return null;
}

/* ---------- Options library (reusable option sets) ---------- */

export interface OptionSet { id: string; name: L; display: OptionDisplay; values: OptionValue[]; version: number }
export function optionSetFixtures(): OptionSet[] {
  return [
    { id: 'os-weight', name: { ar: 'الوزن', en: 'Weight' }, display: 'text', values: [val('250غ', '250 g'), val('500غ', '500 g'), val('1كغ', '1 kg')], version: 1 },
    { id: 'os-grind', name: { ar: 'الطحن', en: 'Grind' }, display: 'text', values: [val('ناعم', 'Fine'), val('وسط', 'Medium'), val('خشن', 'Coarse')], version: 1 },
    { id: 'os-volume', name: { ar: 'الحجم', en: 'Volume' }, display: 'text', values: [val('30 مل', '30 ml'), val('50 مل', '50 ml'), val('100 مل', '100 ml')], version: 1 },
    { id: 'os-material', name: { ar: 'الخامة', en: 'Material' }, display: 'text', values: [val('قطن', 'Cotton'), val('كتان', 'Linen'), val('حرير', 'Silk')], version: 1 },
    { id: 'os-tone', name: { ar: 'لون الغطاء', en: 'Cap colour' }, display: 'swatch', values: [val('ذهبي', 'Gold', { hex: '#c9a227' }), val('فضي', 'Silver', { hex: '#b8bcc2' }), val('أسود', 'Black', { hex: '#1f1f1f' })], version: 1 },
  ];
}
export type SetError = 'name' | 'nameTaken' | 'values' | 'valueRepeated' | 'hex' | 'tooManyValues';
export function validateOptionSet(s: Pick<OptionSet, 'id' | 'name' | 'display' | 'values'>, all: OptionSet[]): Record<string, SetError> {
  const e: Record<string, SetError> = {};
  if (!s.name.ar.trim() || !s.name.en.trim()) e.name = 'name';
  else if (all.some((x) => x.id !== s.id && (norm(x.name.ar) === norm(s.name.ar) || norm(x.name.en) === norm(s.name.en)))) e.name = 'nameTaken';
  if (!s.values.length) e.values = 'values';
  else if (s.values.length > MAX_VALUES) e.values = 'tooManyValues';
  const seen = new Set<string>();
  s.values.forEach((x, j) => {
    if (!x.v.trim() || seen.has(norm(x.v))) e.values = e.values ?? 'valueRepeated';
    seen.add(norm(x.v));
    if (s.display === 'swatch' && (!x.hex || !HEX_RE.test(x.hex))) e[`hex.${j}`] = 'hex';
  });
  return e;
}
/** A product option made from a library set (a copy: later edits to the set do not change products). */
export function optionFromSet(s: OptionSet, taken: string[]): ProductOption {
  let id = s.id.replace(/^os-/, ''), i = 2;
  while (taken.includes(id)) id = `${s.id.replace(/^os-/, '')}-${i++}`;
  return { id, name: { ...s.name }, display: s.display, values: s.values.map((x) => ({ ...x })) };
}
/** How many products use an option with this set's name (either language), for the library list. */
export const setUsage = (s: OptionSet, products: Product[]) =>
  products.filter((p) => optionsOf(p).some((o) => norm(o.name.ar) === norm(s.name.ar) || norm(o.name.en) === norm(s.name.en))).length;
