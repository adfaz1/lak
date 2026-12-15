// Pure helpers for «إطار» (unit-tested in optics.test.ts). They read only the merchant's own product data: the try-on
// kind, custom fields, the product name and description, and the swatch colours. Nothing here invents a measurement:
// a value shows only when the merchant wrote it somewhere.
import type { ProductCardProps, TryOnKind } from '../contract';

type Product = ProductCardProps['product'];
type Attr = NonNullable<Product['x']>['attrs'][number];
export type Lang = 'ar' | 'en';
export interface LText { ar: string; en: string }

/* ───────────── Frame type, shape, width ───────────── */

export type EyeType = 'optical' | 'sun' | 'lenses';
export const EYE_TYPES: EyeType[] = ['optical', 'sun', 'lenses'];
export const TYPE_NAMES: Record<EyeType, LText> = {
  optical: { ar: 'نظارات طبية', en: 'Optical frames' },
  sun: { ar: 'نظارات شمسية', en: 'Sunglasses' },
  lenses: { ar: 'عدسات', en: 'Lenses' },
};

export const SHAPES = ['round', 'oval', 'square', 'rectangle', 'cat-eye', 'aviator', 'browline'] as const;
export type Shape = (typeof SHAPES)[number];
export const SHAPE_NAMES: Record<Shape, LText> = {
  round: { ar: 'دائري', en: 'Round' }, oval: { ar: 'بيضاوي', en: 'Oval' }, square: { ar: 'مربع', en: 'Square' },
  rectangle: { ar: 'مستطيل', en: 'Rectangle' }, 'cat-eye': { ar: 'عين القطة', en: 'Cat-eye' }, aviator: { ar: 'طيار', en: 'Aviator' },
  browline: { ar: 'براولاين', en: 'Browline' },
};
// Words a merchant uses for each shape, in either language (cat-eye before the rest: «عين القطة» is one shape).
const SHAPE_RE: [Shape, RegExp][] = [
  ['cat-eye', /cat[\s-]?eye|عين\s*القط|عين\s*قط|كات\s*آي/i],
  ['aviator', /aviator|pilot|طيار|طيّار|أفياتور|افياتور/i],
  ['browline', /browline|clubmaster|براولاين|حاجب/i],
  ['rectangle', /rectang|مستطيل/i],
  ['square', /square|مربع|مربّع/i],
  ['oval', /oval|بيضاوي|بيضوي/i],
  ['round', /round|circle|دائري|مدور|مدوّر/i],
];
/** The first frame shape named in a text, or null. */
export function shapeIn(text: string): Shape | null {
  for (const [s, re] of SHAPE_RE) if (re.test(text)) return s;
  return null;
}

/** «١٣٨» → "138", «٥٢٫٥» → "52.5". */
export const westDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.');
const num = (s: string): number | null => {
  const m = westDigits(s).match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/** Frame width bands (total front width, mm). Shown with their numbers so the shopper sees what each band means. */
export type WidthBand = 'narrow' | 'medium' | 'wide';
export const WIDTH_BANDS: WidthBand[] = ['narrow', 'medium', 'wide'];
export const BAND_MAX = { narrow: 132, medium: 139 } as const;
export const BAND_NAMES: Record<WidthBand, LText> = { narrow: { ar: 'ضيّق', en: 'Narrow' }, medium: { ar: 'متوسط', en: 'Medium' }, wide: { ar: 'عريض', en: 'Wide' } };
export const BAND_RANGE: Record<WidthBand, LText> = {
  narrow: { ar: `حتى ${BAND_MAX.narrow} مم`, en: `up to ${BAND_MAX.narrow} mm` },
  medium: { ar: `${BAND_MAX.narrow + 1}–${BAND_MAX.medium} مم`, en: `${BAND_MAX.narrow + 1}–${BAND_MAX.medium} mm` },
  wide: { ar: `${BAND_MAX.medium + 1} مم فأكثر`, en: `${BAND_MAX.medium + 1} mm and up` },
};
export function widthBand(mm: number | null | undefined): WidthBand | null {
  if (mm == null || !Number.isFinite(mm) || mm < 90 || mm > 180) return null;
  return mm <= BAND_MAX.narrow ? 'narrow' : mm <= BAND_MAX.medium ? 'medium' : 'wide';
}

/** Facts about one eyewear product, every one from the merchant's data (null = not written anywhere). */
export interface FrameFacts {
  type: EyeType | null;
  shape: Shape | null;
  widthMm: number | null;
  lensMm: number | null;
  bridgeMm: number | null;
  templeMm: number | null;
}
const MEASURE_RE = {
  width: /frame width|total width|front width|عرض الإطار|عرض النظارة|العرض الكلي|العرض الكلّي/i,
  lens: /lens width|eye size|عرض العدسة|مقاس العدسة/i,
  bridge: /bridge|الجسر|جسر/i,
  temple: /temple|arm length|الذراع|ذراع|طول الذراع/i,
  size: /^(?:size|measurements|frame size|المقاس|القياس|المقاسات|مقاس الإطار)$/i,
  shape: /shape|شكل/i,
};
const attrText = (a: Attr) => `${a.label.ar} ${a.label.en}`;
const attrVal = (a: Attr) => (a.value.en || a.value.ar).trim();

/** The try-on kind as a type (the app's own setting wins), else the product's words: name first, then its category. */
export function eyeTypeOf(p: Pick<Product, 'name' | 'catName'>, kind: TryOnKind | null): EyeType | null {
  if (kind === 'glasses') return 'optical';
  if (kind === 'sunglasses') return 'sun';
  if (kind === 'lenses') return 'lenses';
  if (kind) return null;
  const by = (t: string): EyeType | null => /sunglass|شمسي/i.test(t) ? 'sun'
    : /contact lens|colou?r(ed)? lens|\blenses\b|عدسات|عدسة/i.test(t) ? 'lenses'
    : /glasses|eyeglass|spectacle|optical frame|eyewear|نظار|نظّار/i.test(t) ? 'optical' : null;
  return by(`${p.name.ar} ${p.name.en}`) ?? by(`${p.catName.ar} ${p.catName.en}`);
}

/**
 * Frame facts: custom fields first (labelled «عرض الإطار», "Bridge", «المقاس» = "52-18-140"…), then the product name
 * and description for the shape and the total width («بعرض 138 مم»). Lens/bridge/temple come only from fields.
 */
export function frameFacts(p: Pick<Product, 'name' | 'catName' | 'blurb' | 'x'>, kind: TryOnKind | null): FrameFacts {
  const out: FrameFacts = { type: eyeTypeOf(p, kind), shape: null, widthMm: null, lensMm: null, bridgeMm: null, templeMm: null };
  if (!out.type) return out;
  for (const a of p.x?.attrs ?? []) {
    if (a.kind === 'file') continue;
    const t = attrText(a), v = attrVal(a);
    if (!v) continue;
    if (MEASURE_RE.size.test(a.label.ar.trim()) || MEASURE_RE.size.test(a.label.en.trim())) {
      // "52-18-140", "52□18 140", "52 / 18 / 140": lens – bridge – temple, the way they're printed on a frame arm.
      const n = westDigits(v).match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      if (n.length >= 2) { out.lensMm ??= n[0]; out.bridgeMm ??= n[1]; if (n[2]) out.templeMm ??= n[2]; }
      continue;
    }
    if (MEASURE_RE.width.test(t)) out.widthMm ??= num(v);
    else if (MEASURE_RE.lens.test(t)) out.lensMm ??= num(v);
    else if (MEASURE_RE.bridge.test(t)) out.bridgeMm ??= num(v);
    else if (MEASURE_RE.temple.test(t)) out.templeMm ??= num(v);
    else if (MEASURE_RE.shape.test(t)) out.shape ??= shapeIn(`${a.value.ar} ${a.value.en}`);
  }
  if (out.type === 'lenses') return { ...out, shape: null, widthMm: null, lensMm: null, bridgeMm: null, templeMm: null };
  out.shape ??= shapeIn(`${p.name.ar} ${p.name.en}`);
  if (out.widthMm == null) {
    // «بعرض 138 مم» / "138 mm wide": a three-digit millimetre figure in a frame's plausible range.
    const m = westDigits(`${p.blurb.ar} ${p.blurb.en} ${p.name.ar} ${p.name.en}`).match(/(\d{3})\s*(?:مم|ملم|mm)/i);
    const w = m ? Number(m[1]) : null;
    if (w && w >= 100 && w <= 170) out.widthMm = w;
  }
  return out;
}

/* ───────────── Colours ───────────── */

export type ColorFamily = 'black' | 'brown' | 'gold' | 'silver' | 'clear' | 'red' | 'pink' | 'purple' | 'blue' | 'green';
export const FAMILY_NAMES: Record<ColorFamily, LText> = {
  black: { ar: 'أسود', en: 'Black' }, brown: { ar: 'بني وصدفي', en: 'Brown & tortoise' }, gold: { ar: 'ذهبي', en: 'Gold' },
  silver: { ar: 'فضي ورمادي', en: 'Silver & grey' }, clear: { ar: 'شفاف وفاتح', en: 'Clear & light' }, red: { ar: 'أحمر وعنابي', en: 'Red & burgundy' },
  pink: { ar: 'وردي', en: 'Pink' }, purple: { ar: 'بنفسجي', en: 'Purple' }, blue: { ar: 'أزرق وكحلي', en: 'Blue & navy' }, green: { ar: 'أخضر', en: 'Green' },
};
/** A colour chip for each family (drawn next to its name). */
export const FAMILY_HEX: Record<ColorFamily, string> = {
  black: '#1b1a1a', brown: '#6b4425', gold: '#b8975b', silver: '#a7abaf', clear: '#e9edf0', red: '#8e2236', pink: '#d98a98', purple: '#6a4469', blue: '#2e4f86', green: '#4f7a4e',
};
const FAMILY_ORDER: ColorFamily[] = ['black', 'brown', 'gold', 'silver', 'clear', 'blue', 'green', 'red', 'pink', 'purple'];

export function hsl(hex: string): { h: number; s: number; l: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  return { h: (h + 360) % 360, s, l };
}
/** The family a swatch colour belongs to (frame colours and lens colours alike). */
export function colorFamily(hex: string): ColorFamily | null {
  const c = hsl(hex);
  if (!c) return null;
  const { h, s, l } = c;
  if (l < 0.17) return 'black';
  if (s < 0.14 || (s < 0.22 && l > 0.55)) return l > 0.82 ? 'clear' : l < 0.3 ? 'black' : 'silver';
  if (l > 0.86) return 'clear';
  if (h >= 345 || h < 12) return l > 0.6 ? 'pink' : 'red';
  if (h < 50) return s > 0.3 && l > 0.5 ? 'gold' : 'brown';
  if (h < 68) return l > 0.45 ? 'gold' : 'brown';
  if (h < 170) return 'green';
  if (h < 262) return 'blue';
  if (h < 318) return 'purple';
  return l > 0.55 ? 'pink' : 'red';
}

export interface Swatch { key: string; name: string; hex: string; variantId?: string; soldOut: boolean }
/**
 * The product's colours: the first swatch option's values (each with the first variant that has it), else the
 * product's named colours. `known` = kit.colors(p).
 */
export function swatchesOf(p: Pick<Product, 'options' | 'variants'>, lang: Lang, known: { id: string; name: string; hex: string }[] = []): Swatch[] {
  const si = p.options?.findIndex((o) => o.display === 'swatch') ?? -1;
  if (si >= 0) {
    return p.options![si].values.filter((v) => v.hex).map((v) => {
      const vs = p.variants.filter((x) => x.opts?.[si] === v.v);
      const live = vs.find((x) => x.stock > 0) ?? vs[0];
      return { key: v.v, name: v.label?.[lang] || v.v, hex: v.hex!, variantId: live?.id, soldOut: !vs.some((x) => x.stock > 0) };
    });
  }
  return known.map((c) => {
    const vs = p.variants.filter((x) => x.color === c.id);
    return { key: c.id, name: c.name, hex: c.hex, variantId: vs.find((x) => x.stock > 0)?.id ?? vs[0]?.id, soldOut: vs.length > 0 && !vs.some((x) => x.stock > 0) };
  });
}
export const familiesOf = (sw: Swatch[]): ColorFamily[] => [...new Set(sw.map((s) => colorFamily(s.hex)).filter((f): f is ColorFamily => !!f))];

/* ───────────── The frame finder ───────────── */

export interface FinderItem<T = unknown> { p: T; facts: FrameFacts; families: ColorFamily[] }
export interface FinderSel { type?: EyeType; shape?: Shape; band?: WidthBand; color?: ColorFamily }
export type FinderKey = keyof FinderSel;
export const FINDER_KEYS: FinderKey[] = ['type', 'shape', 'band', 'color'];

const valueOf = (it: FinderItem, k: FinderKey): string[] =>
  k === 'type' ? (it.facts.type ? [it.facts.type] : [])
  : k === 'shape' ? (it.facts.shape ? [it.facts.shape] : [])
  : k === 'band' ? [widthBand(it.facts.widthMm)].filter((x): x is WidthBand => !!x)
  : it.families;

/** Items matching every chosen filter (an unset filter matches all). */
export function applyFinder<T>(items: FinderItem<T>[], sel: FinderSel, skip?: FinderKey): FinderItem<T>[] {
  return items.filter((it) => FINDER_KEYS.every((k) => k === skip || !sel[k] || valueOf(it, k).includes(sel[k]!)));
}
export interface Facet { key: FinderKey; options: { value: string; count: number }[]; /** Items the other filters leave. */ of: number }
/**
 * The choices for each filter, from the items themselves, with how many would match given the other filters
 * (so a choice never leads to an empty result unless it is the one already chosen). Order: the fixed order of each list.
 */
export function finderFacets<T>(items: FinderItem<T>[], sel: FinderSel): Facet[] {
  const order: Record<FinderKey, readonly string[]> = { type: EYE_TYPES, shape: SHAPES, band: WIDTH_BANDS, color: FAMILY_ORDER };
  return FINDER_KEYS.map((key) => {
    const pool = applyFinder(items, sel, key);
    const present = new Set(items.flatMap((it) => valueOf(it, key)));
    const options = order[key].filter((v) => present.has(v)).map((value) => ({ value, count: pool.filter((it) => valueOf(it, key).includes(value)).length }));
    return { key, options, of: pool.length };
  });
}
/** A filter is worth showing when it can narrow the items: two or more choices, one of them not matching everything. */
export const usefulFacets = (fs: Facet[]) => fs.filter((f) => f.options.length >= 2 && f.options.some((o) => o.count < f.of));

/* ───────────── Face-shape guide (the merchant's words) ───────────── */

export interface GuideRow { face: string; frames: { text: string; shape: Shape | null }[] }
/**
 * «وجه دائري: مستطيل، مربع» per line → rows. The face part is before the first colon (or dash); frames are split
 * on commas. Lines without a colon are kept as notes (returned separately).
 */
export function parseGuide(body: string | undefined): { rows: GuideRow[]; notes: string[] } {
  const rows: GuideRow[] = [], notes: string[] = [];
  for (const raw of (body ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(.{1,40}?)\s*[:：]\s*(.+)$/) ?? line.match(/^(.{1,40}?)\s+[—–-]\s+(.+)$/);
    if (!m) { notes.push(line); continue; }
    const frames = m[2].split(/[،,؛;/·]+/).map((x) => x.trim()).filter(Boolean).slice(0, 5).map((text) => ({ text, shape: shapeIn(text) }));
    if (frames.length) rows.push({ face: m[1].trim(), frames }); else notes.push(line);
  }
  return { rows: rows.slice(0, 8), notes: notes.slice(0, 3) };
}

/* ───────────── Merchant notes on the product page ───────────── */

const RX_LABEL = /prescription|\brx\b|وصفة|الوصفة|الدرجة|درجة النظر|نظر/i;
const RX_TEXT = /prescription|optician|eye[- ]care|optometrist|ophthalm|no power|plano|وصف|درجة|مختص|طبيب العيون|أخصائي|اخصائي|بصريات/i;
const GUIDE_LABEL = /face shape|شكل الوجه|دليل/i;

/** A custom field's value (text kinds only) whose label matches. */
const fieldBy = (p: Pick<Product, 'x'>, re: RegExp, lang: Lang): string | null => {
  const a = (p.x?.attrs ?? []).find((x) => x.kind !== 'file' && re.test(attrText(x)) && (x.value[lang] || x.value.ar || x.value.en).trim());
  return a ? (a.value[lang] || a.value.ar || a.value.en).trim() : null;
};
/**
 * «تحتاج وصفة؟»: the merchant's own words about prescriptions. A custom field labelled «الوصفة» / "Prescription" wins;
 * else (when `fromText`, used for lenses) the sentences of the description that talk about prescriptions or eye-care professionals. Null = say nothing.
 */
export function rxNote(p: Pick<Product, 'x' | 'blurb'>, lang: Lang, fromText = true): string | null {
  const f = fieldBy(p, RX_LABEL, lang);
  if (f || !fromText) return f;
  const text = p.blurb[lang] || p.blurb.ar || p.blurb.en;
  const hits = text.split(/(?<=[.!؟?])\s+/).map((s) => s.trim()).filter((s) => s && RX_TEXT.test(s));
  return hits.length ? hits.join(' ') : null;
}
/** The product's own face-shape guide field (per product), or null to use the store-wide text. */
export const guideField = (p: Pick<Product, 'x'>, lang: Lang) => fieldBy(p, GUIDE_LABEL, lang);

/** "Medium · 138 mm" style summary pieces for a card or the page (only what is known). */
export function factLine(f: FrameFacts, lang: Lang): string[] {
  const out: string[] = [];
  if (f.shape) out.push(SHAPE_NAMES[f.shape][lang]);
  if (f.widthMm) out.push(lang === 'ar' ? `${f.widthMm} مم` : `${f.widthMm} mm`);
  return out;
}

/** The variant picked on the product page (free option `o<i>` in the URL query, or colour), or undefined. */
export function pickedVariant(p: Pick<Product, 'options' | 'variants'>, query: URLSearchParams): string | undefined {
  if (p.options?.length) {
    const sel = p.options.map((_, i) => query.get(`o${i}`));
    const si = p.options.findIndex((o) => o.display === 'swatch');
    const full = p.variants.find((v) => v.opts && sel.every((s, i) => !s || v.opts![i] === s) && sel.some(Boolean));
    if (full && sel.every(Boolean)) return full.id;
    if (si >= 0 && sel[si]) return (p.variants.find((v) => v.opts?.[si] === sel[si] && v.stock > 0) ?? p.variants.find((v) => v.opts?.[si] === sel[si]))?.id;
    return undefined;
  }
  const c = query.get('color');
  return c ? (p.variants.find((v) => v.color === c && v.stock > 0) ?? p.variants.find((v) => v.color === c))?.id : undefined;
}

/** The compare list: toggling keeps the order picked, at most `max` frames (the oldest pick drops out). */
export function toggleIn(list: string[], id: string, max = 4): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-max);
}
/** The frame after `cur` in the list, wrapping round; the first when `cur` isn't in it. */
export const nextIn = (list: string[], cur: string | null) => (list.length ? list[(list.indexOf(cur ?? '') + 1) % list.length] : null);

/** A face shape named in the guide's words (for its little drawing), or null. */
export type Face = 'round' | 'square' | 'oval' | 'heart' | 'long';
export function faceIn(text: string): Face | null {
  if (/heart|قلب/i.test(text)) return 'heart';
  if (/long|oblong|طويل|مستطيل/i.test(text)) return 'long';
  if (/square|مربع|مربّع/i.test(text)) return 'square';
  if (/oval|بيضاوي|بيضوي/i.test(text)) return 'oval';
  if (/round|دائري|مدور|مدوّر/i.test(text)) return 'round';
  return null;
}
