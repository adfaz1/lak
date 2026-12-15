// Virtual try-on (free app «tryon»): what a merchant sets per product, and the rules. Pure data and functions only, so
// the dashboard, the storefront button and the engine share one source of truth and none of them pulls the face
// tracker (that loads only when a shopper opens the try-on panel).
//
// A product has one try-on kind. Each of its variants (shades / frame colours) gets a look: a colour, a finish and an
// opacity. The colour defaults to the variant's swatch colour (the «الدرجة» option's hex), so a merchant who already
// set swatch colours only has to pick the kind. Glasses add a frame: the merchant's own front-view PNG, or a frame
// drawn from a few measurements (shape, width in mm, lens tint), labelled «تقريب للشكل» because it is not the real
// frame.
import type { L } from '../../../core/lang';

export const TRYON_KINDS = ['lips', 'eyeshadow', 'eyeliner', 'blush', 'brows', 'foundation', 'lenses', 'glasses', 'sunglasses'] as const;
export type TryOnKind = (typeof TRYON_KINDS)[number];
export const MAKEUP_KINDS: readonly TryOnKind[] = ['lips', 'eyeshadow', 'eyeliner', 'blush', 'brows', 'foundation'];
export const EYEWEAR_KINDS: readonly TryOnKind[] = ['glasses', 'sunglasses'];
export const isEyewear = (k: TryOnKind) => k === 'glasses' || k === 'sunglasses';
export const isTryOnKind = (k: unknown): k is TryOnKind => typeof k === 'string' && (TRYON_KINDS as readonly string[]).includes(k);

const l = (ar: string, en: string): L => ({ ar, en });
export const KIND_NAMES: Record<TryOnKind, L> = {
  lips: l('أحمر شفاه', 'Lipstick'), eyeshadow: l('ظل عيون', 'Eyeshadow'), eyeliner: l('كحل / آيلاينر', 'Eyeliner'), blush: l('بلشر', 'Blush'),
  brows: l('حواجب', 'Brows'), foundation: l('كريم أساس / تلوين البشرة', 'Foundation / skin tint'), lenses: l('عدسات ملونة', 'Coloured lenses'),
  glasses: l('نظارة طبية', 'Glasses'), sunglasses: l('نظارة شمسية', 'Sunglasses'),
};
/** The shopper-facing call to action. Make-up addresses the shopper in the feminine (Saudi beauty-store usage). */
export const KIND_CTA: Record<TryOnKind, L> = {
  lips: l('جرّبيه على وجهك', 'Try it on'), eyeshadow: l('جرّبيه على وجهك', 'Try it on'), eyeliner: l('جرّبيه على وجهك', 'Try it on'),
  blush: l('جرّبيه على وجهك', 'Try it on'), brows: l('جرّبيه على وجهك', 'Try it on'), foundation: l('جرّبيه على وجهك', 'Try it on'),
  lenses: l('جرّبيها على عيونك', 'Try them on'), glasses: l('جرّبها على وجهك', 'Try them on'), sunglasses: l('جرّبها على وجهك', 'Try them on'),
};

export const FINISHES = ['matte', 'satin', 'gloss'] as const;
export type Finish = (typeof FINISHES)[number];
export const FINISH_NAMES: Record<Finish, L> = { matte: l('مطفي', 'Matte'), satin: l('ساتان', 'Satin'), gloss: l('لامع', 'Gloss') };

export const FRAME_SHAPES = ['round', 'square', 'rectangle', 'cat-eye', 'aviator', 'oval', 'browline'] as const;
export type FrameShape = (typeof FRAME_SHAPES)[number];
export const SHAPE_NAMES: Record<FrameShape, L> = {
  round: l('دائري', 'Round'), square: l('مربع', 'Square'), rectangle: l('مستطيل', 'Rectangle'), 'cat-eye': l('عين القطة', 'Cat-eye'),
  aviator: l('طيار', 'Aviator'), oval: l('بيضاوي', 'Oval'), browline: l('حاجب (براولاين)', 'Browline'),
};

/** A look: what one shade puts on the face. Opacity is a whole percent. */
export interface Look { color: string; finish: Finish; opacity: number }
/** A frame for glasses. `image` is the id of the merchant's PNG (front view, transparent background). */
export interface FrameSpec {
  image?: string;
  shape: FrameShape;
  /** Total front width in millimetres (temple hinge to temple hinge), printed on most frames' arm as the first number × 2 + bridge. */
  widthMm: number;
  lensTint: string;
  /** Lens tint strength, whole percent: clear glasses a few percent, sunglasses most of it. */
  lensOpacity: number;
  /** For an uploaded frame: how far down the image the pupils sit (whole percent of its height). */
  eyeLine: number;
}
export interface ShadeOverride { color?: string; finish?: Finish; opacity?: number; frame?: Partial<FrameSpec> }
export interface ProductTryOn {
  kind: TryOnKind;
  base: Look;
  /** Glasses and sunglasses only. */
  frame?: FrameSpec;
  /** By merchant variant SKU. Anything not set falls back to the variant's swatch colour, then `base`. */
  shades: Record<string, ShadeOverride>;
}
export interface TryOnSettings {
  /** By merchant product id. */
  products: Record<string, ProductTryOn>;
  /** Show the try-on button on product cards too (it always shows on the product page). */
  onCards: boolean;
  /** Minutes without a touch before the camera turns itself off. */
  idleMinutes: number;
}

/** What a merchant may pick per kind, and where a new look starts. */
export const OPACITY_RANGE: Record<TryOnKind, [number, number]> = {
  lips: [20, 100], eyeshadow: [15, 90], eyeliner: [30, 100], blush: [10, 70], brows: [15, 80], foundation: [5, 45],
  lenses: [20, 90], glasses: [10, 100], sunglasses: [10, 100],
};
export const LENS_OPACITY_RANGE: Record<'glasses' | 'sunglasses', [number, number]> = { glasses: [0, 30], sunglasses: [30, 95] };
export const WIDTH_MM_RANGE: [number, number] = [110, 160];
export const EYE_LINE_RANGE: [number, number] = [25, 75];
export const IDLE_RANGE: [number, number] = [1, 10];

export const DEFAULT_LOOK: Record<TryOnKind, Look> = {
  lips: { color: '#a8324a', finish: 'satin', opacity: 70 },
  eyeshadow: { color: '#8a5a44', finish: 'satin', opacity: 55 },
  eyeliner: { color: '#1b1716', finish: 'matte', opacity: 85 },
  blush: { color: '#d4686f', finish: 'matte', opacity: 35 },
  brows: { color: '#4a3426', finish: 'matte', opacity: 45 },
  foundation: { color: '#c99a78', finish: 'matte', opacity: 20 },
  lenses: { color: '#4f7fa8', finish: 'satin', opacity: 60 },
  glasses: { color: '#1f1c1a', finish: 'gloss', opacity: 100 },
  sunglasses: { color: '#26211d', finish: 'gloss', opacity: 100 },
};
export const defaultFrame = (kind: 'glasses' | 'sunglasses'): FrameSpec => kind === 'sunglasses'
  ? { shape: 'aviator', widthMm: 140, lensTint: '#2f3a33', lensOpacity: 75, eyeLine: 50 }
  : { shape: 'rectangle', widthMm: 138, lensTint: '#dfe8ee', lensOpacity: 6, eyeLine: 50 };

export const TRYON_DEFAULTS: TryOnSettings = { products: {}, onCards: true, idleMinutes: 2 };

/** A fresh setup for a product of this kind. */
export function newProductTryOn(kind: TryOnKind): ProductTryOn {
  return { kind, base: { ...DEFAULT_LOOK[kind] }, ...(isEyewear(kind) ? { frame: defaultFrame(kind as 'glasses' | 'sunglasses') } : {}), shades: {} };
}
/** Change a product's kind, keeping the shade colours the merchant typed (finish/opacity reset to the new kind's). */
export function changeKind(c: ProductTryOn, kind: TryOnKind): ProductTryOn {
  if (c.kind === kind) return c;
  const n = newProductTryOn(kind);
  const shades = Object.fromEntries(Object.entries(c.shades).flatMap(([k, s]) => (s.color ? [[k, { color: s.color }]] : [])));
  const frame = isEyewear(kind) && c.frame ? { ...c.frame, ...(n.frame ? { lensTint: n.frame.lensTint, lensOpacity: n.frame.lensOpacity } : {}) } : n.frame;
  return { ...n, ...(frame ? { frame } : {}), shades };
}

/* ───────────── Colours ───────────── */

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (s: unknown): s is string => typeof s === 'string' && HEX.test(s);
/** "#ABC", "abc123", " #a1b2c3 " → "#a1b2c3"; null when it isn't a colour. */
export function normHex(s: string): string | null {
  let t = s.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(t)) t = t.split('').map((c) => c + c).join('');
  return /^[0-9a-f]{6}$/.test(t) ? `#${t}` : null;
}

/* ───────────── Resolving a shade ───────────── */

export interface ResolvedLook extends Look { frame?: FrameSpec; kind: TryOnKind; /** The colour came from the variant's swatch, not set by hand. */ fromSwatch: boolean }
/**
 * The look for one variant: the merchant's override for its SKU, else the variant's swatch colour, else the product's
 * base. Opacity is clamped to the kind's range, so a stored value from an older version can't paint a solid mask.
 */
export function resolveLook(c: ProductTryOn, sku?: string, swatchHex?: string): ResolvedLook {
  const o = (sku && c.shades[sku]) || {};
  const swatch = swatchHex && isHex(swatchHex) ? swatchHex : undefined;
  const color = isHex(o.color) ? o.color : swatch ?? c.base.color;
  const [lo, hi] = OPACITY_RANGE[c.kind];
  const opacity = clamp(Math.round(o.opacity ?? c.base.opacity), lo, hi);
  const finish = (FINISHES as readonly string[]).includes(o.finish ?? '') ? o.finish! : c.base.finish;
  const frame = isEyewear(c.kind) ? { ...(c.frame ?? defaultFrame(c.kind as 'glasses' | 'sunglasses')), ...(o.frame ?? {}) } : undefined;
  return { kind: c.kind, color, finish, opacity, fromSwatch: !isHex(o.color) && !!swatch, ...(frame ? { frame } : {}) };
}
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A variant's swatch colour from the storefront product (free option shown as swatches, or a known colour). */
export function swatchHexOf(
  p: { options?: { display: string; values: { v: string; hex?: string }[] }[] },
  v: { opts?: string[] } | undefined,
  colorHex?: (c: string) => string | undefined,
  color?: string,
): string | undefined {
  if (p.options?.length && v?.opts) {
    for (const [i, o] of p.options.entries()) {
      if (o.display !== 'swatch') continue;
      const hex = o.values.find((x) => x.v === v.opts![i])?.hex;
      if (isHex(hex)) return hex;
    }
  }
  if (color && colorHex) { const h = colorHex(color); if (isHex(h)) return h; }
  return undefined;
}

/* ───────────── Validation (blocks the save) ───────────── */

export type Problem = 'idle' | 'kind' | 'color' | 'finish' | 'opacity' | 'frame' | 'width' | 'lens' | 'eyeLine' | 'image';
export interface ProductProblem { productId: string; sku?: string; problem: Problem }

/** Everything wrong with one product's setup. `imageExists` says whether an uploaded frame is still in this session. */
export function productProblems(pid: string, c: ProductTryOn, imageExists: (id: string) => boolean = () => true): ProductProblem[] {
  const out: ProductProblem[] = [];
  const add = (problem: Problem, sku?: string) => out.push({ productId: pid, problem, ...(sku ? { sku } : {}) });
  if (!isTryOnKind(c.kind)) { add('kind'); return out; }
  const [lo, hi] = OPACITY_RANGE[c.kind];
  const look = (x: Partial<Look>, sku?: string) => {
    if (x.color !== undefined && !isHex(x.color)) add('color', sku);
    if (x.finish !== undefined && !(FINISHES as readonly string[]).includes(x.finish)) add('finish', sku);
    if (x.opacity !== undefined && (!Number.isFinite(x.opacity) || x.opacity < lo || x.opacity > hi)) add('opacity', sku);
  };
  look(c.base);
  const frame = (f: Partial<FrameSpec>, sku?: string) => {
    if (f.shape !== undefined && !(FRAME_SHAPES as readonly string[]).includes(f.shape)) add('frame', sku);
    if (f.widthMm !== undefined && (!Number.isFinite(f.widthMm) || f.widthMm < WIDTH_MM_RANGE[0] || f.widthMm > WIDTH_MM_RANGE[1])) add('width', sku);
    if (f.lensTint !== undefined && !isHex(f.lensTint)) add('lens', sku);
    if (f.lensOpacity !== undefined && isEyewear(c.kind)) {
      const [a, b] = LENS_OPACITY_RANGE[c.kind as 'glasses' | 'sunglasses'];
      if (!Number.isFinite(f.lensOpacity) || f.lensOpacity < a || f.lensOpacity > b) add('lens', sku);
    }
    if (f.eyeLine !== undefined && (!Number.isFinite(f.eyeLine) || f.eyeLine < EYE_LINE_RANGE[0] || f.eyeLine > EYE_LINE_RANGE[1])) add('eyeLine', sku);
    if (f.image && !imageExists(f.image)) add('image', sku);
  };
  if (isEyewear(c.kind)) { if (!c.frame) add('frame'); else frame(c.frame); }
  for (const [sku, s] of Object.entries(c.shades)) { look(s, sku); if (s.frame && isEyewear(c.kind)) frame(s.frame, sku); }
  return out;
}
/** Every problem in the settings (empty = can save). */
export function tryOnProblems(s: TryOnSettings, imageExists?: (id: string) => boolean): ProductProblem[] {
  const out = Object.entries(s.products).flatMap(([pid, c]) => productProblems(pid, c, imageExists));
  if (!Number.isFinite(s.idleMinutes) || s.idleMinutes < IDLE_RANGE[0] || s.idleMinutes > IDLE_RANGE[1]) out.push({ productId: '', problem: 'idle' });
  return out;
}

/* ───────────── Frame images (merchant upload) ───────────── */

export const FRAME_MAX_BYTES = 4 * 1024 * 1024;
export const FRAME_MIN_WIDTH = 400;
export type FrameImageProblem = 'type' | 'size' | 'empty' | 'small' | 'shape' | 'opaque';
/** Facts read from a picked file before it is accepted. */
export interface FrameImageFacts { type: string; size: number; w: number; h: number; /** Share (0–1) of fully transparent pixels. */ clear: number; /** The four corners are transparent. */ cornersClear: boolean }
/** Why an image can't be a frame: a front view, transparent PNG, wider than tall, at least 400px wide. */
export function frameImageProblems(f: FrameImageFacts): FrameImageProblem[] {
  const out: FrameImageProblem[] = [];
  if (f.type !== 'image/png') out.push('type');
  if (f.size <= 0) out.push('empty');
  if (f.size > FRAME_MAX_BYTES) out.push('size');
  if (f.w && f.w < FRAME_MIN_WIDTH) out.push('small');
  if (f.w && f.h && (f.w / f.h < 1.6 || f.w / f.h > 5)) out.push('shape');
  if (f.type === 'image/png' && (!f.cornersClear || f.clear < 0.2)) out.push('opaque');
  return out;
}
/** The tight box around the visible (non-transparent) pixels of an RGBA buffer, or null when all are transparent. */
export function opaqueBox(data: ArrayLike<number>, w: number, h: number, alphaMin = 8): { x: number; y: number; w: number; h: number } | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] >= alphaMin) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
