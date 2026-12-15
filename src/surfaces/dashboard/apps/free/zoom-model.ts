// Product image zoom (free app «zoom»): rules only. On a computer, hovering the main product photo shows either a
// round lens or a zoomed panel beside the photo; on a phone (or by click / keyboard anywhere) the photo opens full
// screen where the shopper pinches, double-taps, drags or uses keys. All the geometry is here so it can be tested:
// the photo is drawn `object-cover` (cropped to fill its box), so positions are mapped through the drawn rectangle.

export type ZoomMode = 'lens' | 'side';
export interface ZoomSettings {
  mode: ZoomMode;
  /** Magnification on hover and the full-screen maximum: 2–4. */
  level: number;
  /** Lens diameter in CSS pixels. */
  lens: number;
  /** Open the full-screen viewer on tap (phones) and click (computers). */
  viewer: boolean;
  /** A small «hover to zoom» / «tap to zoom» hint on the photo. */
  hint: boolean;
}
export const ZOOM_DEFAULTS: ZoomSettings = { mode: 'lens', level: 2.5, lens: 180, viewer: true, hint: true };
export const LEVEL_MIN = 2;
export const LEVEL_MAX = 4;
export const LENS_MIN = 120;
export const LENS_MAX = 260;

export type ZoomError = 'level' | 'lens';
export function zoomProblems(s: ZoomSettings): ZoomError[] {
  const out: ZoomError[] = [];
  if (!(s.level >= LEVEL_MIN && s.level <= LEVEL_MAX)) out.push('level');
  if (s.mode === 'lens' && !(s.lens >= LENS_MIN && s.lens <= LENS_MAX)) out.push('lens');
  return out;
}

export interface Size { w: number; h: number }
export interface Rect { x: number; y: number; w: number; h: number }
const clamp = (v: number, lo: number, hi: number) => (hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

/** Where an image of natural size `nat` is drawn inside `box` with object-fit cover or contain. */
export function fitRect(box: Size, nat: Size, fit: 'cover' | 'contain' = 'cover'): Rect {
  if (!nat.w || !nat.h || !box.w || !box.h) return { x: 0, y: 0, w: box.w, h: box.h };
  const k = fit === 'cover' ? Math.max(box.w / nat.w, box.h / nat.h) : Math.min(box.w / nat.w, box.h / nat.h);
  const w = nat.w * k, h = nat.h * k;
  return { x: (box.w - w) / 2, y: (box.h - h) / 2, w, h };
}

/**
 * The round lens under the pointer (`p` relative to the box). The lens stays inside the box; its background is the
 * drawn image scaled by `zoom`, positioned so the point under the pointer sits in the lens's centre.
 */
export function lensView(box: Size, nat: Size, p: { x: number; y: number }, zoom: number, lens: number) {
  const r = fitRect(box, nat);
  const half = lens / 2;
  const cx = clamp(p.x, 0, box.w), cy = clamp(p.y, 0, box.h);
  const left = clamp(cx - half, 0, box.w - lens), top = clamp(cy - half, 0, box.h - lens);
  // Point of the drawn image under the pointer, in drawn pixels.
  const ix = cx - r.x, iy = cy - r.y;
  const bgW = r.w * zoom, bgH = r.h * zoom;
  // Centre of the lens (relative to its own top-left) shows image point (ix, iy) * zoom.
  const lx = cx - left, ly = cy - top;
  return { left, top, size: lens, bgW, bgH, bgX: lx - ix * zoom, bgY: ly - iy * zoom };
}

/**
 * Side zoom: a frame over the photo (box / zoom in size, inside the box) and what a panel of size `panel` shows: the
 * framed part of the drawn image filling the panel.
 */
export function sideView(box: Size, nat: Size, p: { x: number; y: number }, zoom: number, panel: Size) {
  const r = fitRect(box, nat);
  const fw = box.w / zoom, fh = box.h / zoom;
  const left = clamp(p.x - fw / 2, 0, box.w - fw), top = clamp(p.y - fh / 2, 0, box.h - fh);
  const kx = panel.w / fw, ky = panel.h / fh;
  return { frame: { x: left, y: top, w: fw, h: fh }, bgW: r.w * kx, bgH: r.h * ky, bgX: -(left - r.x) * kx, bgY: -(top - r.y) * ky };
}

/* ───────────── Full-screen viewer (pinch, double-tap, pan, keys) ───────────── */

export interface View { scale: number; x: number; y: number }
export const RESET: View = { scale: 1, x: 0, y: 0 };

/**
 * Keep the zoomed image covering the viewport where it can: the image (size `img` at scale 1, centred) may not be
 * dragged so far that a gap opens on a side; when it is smaller than the viewport on an axis it stays centred.
 */
export function clampView(v: View, vp: Size, img: Size, max: number): View {
  const scale = clamp(v.scale, 1, max);
  const mx = Math.max(0, (img.w * scale - vp.w) / 2), my = Math.max(0, (img.h * scale - vp.h) / 2);
  return { scale, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) };
}

/** Zoom to `scale` keeping the screen point `at` (relative to the viewport centre) fixed under the finger/pointer. */
export function zoomAt(v: View, scale: number, at: { x: number; y: number }, vp: Size, img: Size, max: number): View {
  const s = clamp(scale, 1, max);
  const k = s / v.scale;
  return clampView({ scale: s, x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k }, vp, img, max);
}

/** Pinch: the scale grows with the distance between the two fingers relative to where the pinch started. */
export const pinchScale = (startScale: number, startDist: number, dist: number, max: number) => clamp(startDist > 0 ? startScale * (dist / startDist) : startScale, 1, max);

/** Double-tap / double-click: zoomed out → zoom to the level at that point; zoomed in → back to fit. */
export const doubleTapScale = (cur: number, level: number) => (cur > 1.05 ? 1 : level);

/** Keys in the viewer: + / − zoom by half a step, 0 resets, arrows pan by 10% of the viewport. */
export function keyView(key: string, v: View, vp: Size, img: Size, max: number): View | null {
  const c = { x: 0, y: 0 };
  if (key === '+' || key === '=') return zoomAt(v, v.scale + 0.5, c, vp, img, max);
  if (key === '-' || key === '_') return zoomAt(v, v.scale - 0.5, c, vp, img, max);
  if (key === '0') return RESET;
  const dx = vp.w * 0.1, dy = vp.h * 0.1;
  if (key === 'ArrowLeft') return clampView({ ...v, x: v.x + dx }, vp, img, max);
  if (key === 'ArrowRight') return clampView({ ...v, x: v.x - dx }, vp, img, max);
  if (key === 'ArrowUp') return clampView({ ...v, y: v.y + dy }, vp, img, max);
  if (key === 'ArrowDown') return clampView({ ...v, y: v.y - dy }, vp, img, max);
  return null;
}

/* ───────────── Photo quality ───────────── */

/** The main product photo is shown at most about this size on a computer (CSS pixels). */
export const DISPLAY: Size = { w: 640, h: 800 };
export type Quality = 'sharp' | 'soft' | 'low';
/**
 * How sharp a zoom will look: the image needs at least 2× the displayed size (in the drawn, cropped area) to zoom
 * cleanly; between 1× and 2× it is soft; below 1× it is already blurry unzoomed. `sharpZoom` is the most it can be
 * magnified before pixels stretch.
 */
export function photoQuality(nat: Size, display: Size = DISPLAY): { quality: Quality; sharpZoom: number } {
  if (!nat.w || !nat.h) return { quality: 'low', sharpZoom: 0 };
  const r = fitRect(display, nat);
  const k = Math.min(nat.w / r.w, nat.h / r.h);
  const sharpZoom = Math.round(k * 10) / 10;
  return { quality: k >= 2 ? 'sharp' : k >= 1 ? 'soft' : 'low', sharpZoom };
}
