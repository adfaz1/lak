// Image watermark (free app «watermark»): rules only. The merchant's text (store name) and/or logo is drawn on product
// photos in the browser (canvas). Sizes are a share of the image width so the same settings look the same on every
// photo; positions are physical (top-left … bottom-right) or a tiled pattern. Originals are never changed: the app
// keeps processed copies beside them, so removing the mark shows the original file again. Geometry only here.

export type WmPos = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br' | 'tile';
export const WM_GRID: WmPos[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];
export type WmKind = 'text' | 'logo' | 'both';

export interface WmSettings {
  kind: WmKind;
  text: string;
  /** Logo as a PNG data URL (downscaled on upload), '' = none. */
  logo: string;
  logoName: string;
  pos: WmPos;
  /** 5–100 %. */
  opacity: number;
  /** Mark width as % of the image width, 5–80. */
  size: number;
  /** Distance from the edges as % of the image width, 0–20. */
  margin: number;
  /** Text colour: light (white with a soft shadow) or dark. */
  tone: 'light' | 'dark';
}
export const WM_DEFAULTS: WmSettings = { kind: 'text', text: '', logo: '', logoName: '', pos: 'br', opacity: 45, size: 28, margin: 4, tone: 'light' };
export const WM_TEXT_MAX = 40;
/** Source photos narrower than this get a warning: the mark covers more detail and fine text blurs. */
export const SMALL_IMAGE = 500;

export type WmError = 'text' | 'textLong' | 'logo' | 'opacity' | 'size' | 'margin';
const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
export const usesText = (k: WmKind) => k !== 'logo';
export const usesLogo = (k: WmKind) => k !== 'text';
export function wmProblems(s: WmSettings): WmError[] {
  const out: WmError[] = [];
  if (usesText(s.kind) && !s.text.trim()) out.push('text');
  if (usesText(s.kind) && s.text.trim().length > WM_TEXT_MAX) out.push('textLong');
  if (usesLogo(s.kind) && !s.logo) out.push('logo');
  if (!int(s.opacity, 5, 100)) out.push('opacity');
  if (!int(s.size, 5, 80)) out.push('size');
  if (!int(s.margin, 0, 20)) out.push('margin');
  return out;
}

/** Height ÷ width of the whole mark: logo, text, or logo above text with a small gap (each part spans the width). */
export const GAP = 0.08;
export function markAspect(kind: WmKind, logoAspect: number, textAspect: number): number {
  if (kind === 'logo') return logoAspect;
  if (kind === 'text') return textAspect;
  return logoAspect + GAP + textAspect;
}
/** Where each part sits inside the mark box, as fractions of the box width (y and h from the top). */
export function markParts(kind: WmKind, logoAspect: number, textAspect: number): { logo?: { y: number; h: number }; text?: { y: number; h: number } } {
  if (kind === 'logo') return { logo: { y: 0, h: logoAspect } };
  if (kind === 'text') return { text: { y: 0, h: textAspect } };
  return { logo: { y: 0, h: logoAspect }, text: { y: logoAspect + GAP, h: textAspect } };
}

/** The mark's size in pixels: `size`% of the image width, shrunk to fit 90% of the height when it would overflow. */
export function markBox(imgW: number, imgH: number, aspect: number, sizePct: number): { w: number; h: number } {
  let w = (imgW * sizePct) / 100;
  let h = w * aspect;
  const maxH = imgH * 0.9;
  if (h > maxH) { w = (w * maxH) / h; h = maxH; }
  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
}

/** Top-left corner of the mark for a 9-grid position; `margin`% of the image width from the edges it touches. */
export function placeMark(imgW: number, imgH: number, w: number, h: number, pos: Exclude<WmPos, 'tile'>, marginPct: number): { x: number; y: number } {
  const m = Math.round((imgW * marginPct) / 100);
  const col = pos[1] as 'l' | 'c' | 'r';
  const row = pos[0] as 't' | 'm' | 'b';
  const x = col === 'l' ? m : col === 'r' ? imgW - w - m : Math.round((imgW - w) / 2);
  const y = row === 't' ? m : row === 'b' ? imgH - h - m : Math.round((imgH - h) / 2);
  // Never pushed off the image by a large margin.
  return { x: Math.max(0, Math.min(x, imgW - w)), y: Math.max(0, Math.min(y, imgH - h)) };
}

/**
 * Tiled pattern: rows of marks with a gap of `gapPct`% of the image width (at least half a mark), every other row
 * shifted by half a step, covering the whole image. Only tiles that touch the image are returned.
 */
export function tileMarks(imgW: number, imgH: number, w: number, h: number, gapPct: number): { x: number; y: number }[] {
  const gap = Math.max((imgW * gapPct) / 100, w / 2);
  const sx = w + gap;
  const sy = h + gap;
  const out: { x: number; y: number }[] = [];
  for (let r = 0, y = gap / 2; y < imgH; r++, y += sy) {
    const shift = r % 2 ? sx / 2 : 0;
    for (let x = -sx + shift + gap / 2; x < imgW; x += sx) if (x + w > 0) out.push({ x: Math.round(x), y: Math.round(y) });
  }
  return out;
}

/** Every rectangle the mark is drawn in, for a given image. */
export function markRects(imgW: number, imgH: number, aspect: number, s: Pick<WmSettings, 'pos' | 'size' | 'margin'>): { x: number; y: number; w: number; h: number }[] {
  const { w, h } = markBox(imgW, imgH, aspect, s.size);
  if (s.pos === 'tile') return tileMarks(imgW, imgH, w, h, Math.max(s.margin, 4)).map((p) => ({ ...p, w, h }));
  return [{ ...placeMark(imgW, imgH, w, h, s.pos, s.margin), w, h }];
}

/** Settings that change the pixels; a processed photo made with another signature is out of date. */
export const wmSignature = (s: WmSettings) => JSON.stringify([s.kind, usesText(s.kind) ? s.text.trim() : '', usesLogo(s.kind) ? s.logo.length + ':' + s.logo.slice(-32) : '', s.pos, s.opacity, s.size, s.margin, usesText(s.kind) ? s.tone : '']);

/** Size of the thumbnail made from a processed photo (keeps the aspect ratio). */
export function thumbSize(w: number, h: number, max = 160): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export type WmFail = 'load' | 'tainted' | 'storage' | 'nophoto';
export interface WmRunResult { done: string[]; failed: { id: string; reason: WmFail }[]; small: string[]; cancelled: boolean; total: number }
/** Summary counts of a bulk run. */
export function runSummary(r: WmRunResult): { done: number; failed: number; skipped: number; small: number } {
  return { done: r.done.length, failed: r.failed.length, skipped: Math.max(0, r.total - r.done.length - r.failed.length), small: r.small.length };
}

/** Does a logo have see-through pixels? (alpha channel of RGBA data). Without any, it prints as a solid box. */
export function hasTransparency(rgba: ArrayLike<number>): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 250) return true;
  return false;
}

/** Shrink a logo to at most `max` px on its long side (keeps the ratio). */
export const fitWithin = (w: number, h: number, max: number) => thumbSize(w, h, max);
