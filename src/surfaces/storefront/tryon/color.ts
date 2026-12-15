// Colour maths for the try-on: parsing, the W3C blend formulas the canvas uses (so the tests can check what the
// renderer asks for), and the layer recipe per kind and finish. Pure functions only.
import type { Finish, TryOnKind } from './config';

export type RGB = [number, number, number];
export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
export const rgba = (hex: string, a: number) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${Math.round(Math.min(1, Math.max(0, a)) * 1000) / 1000})`; };

/** Relative luminance (sRGB, 0–1). */
export function luminance(hex: string): number {
  const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
/** Perceived brightness 0–255 of an RGB pixel (Rec. 601 luma, cheap: used on camera frames). */
export const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
export const mix = (a: string, b: string, t: number) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB); };
export const lighten = (hex: string, t: number) => mix(hex, '#ffffff', t);
export const darken = (hex: string, t: number) => mix(hex, '#000000', t);

/* W3C compositing blend functions on 0–1 channels (the same ones `globalCompositeOperation` applies). */
export const blendMultiply = (b: number, s: number) => b * s;
export const blendScreen = (b: number, s: number) => b + s - b * s;
export function blendSoftLight(b: number, s: number): number {
  if (s <= 0.5) return b - (1 - 2 * s) * b * (1 - b);
  const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
  return b + (2 * s - 1) * (d - b);
}
export type BlendMode = 'multiply' | 'screen' | 'soft-light' | 'overlay' | 'color' | 'source-over';
/** One pixel: `base` under `src` at `alpha` with a separable blend mode (non-separable `color` is approximated in tests). */
export function blendPixel(base: RGB, src: RGB, mode: Exclude<BlendMode, 'color'>, alpha: number): RGB {
  const f = (b: number, s: number) => {
    switch (mode) {
      case 'multiply': return blendMultiply(b, s);
      case 'screen': return blendScreen(b, s);
      case 'soft-light': return blendSoftLight(b, s);
      case 'overlay': return b <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
      default: return s;
    }
  };
  return base.map((bv, i) => { const b = bv / 255, s = src[i] / 255; return Math.round((b + (f(b, s) - b) * alpha) * 255); }) as RGB;
}
/** `color` blend (hue and saturation of the source, luminosity of the base), W3C non-separable formula. */
export function blendColor(base: RGB, src: RGB, alpha: number): RGB {
  const lum = (c: number[]) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  const clip = (c: number[]) => {
    const L = lum(c), n = Math.min(...c), x = Math.max(...c);
    let o = c;
    if (n < 0) o = o.map((v) => L + ((v - L) * L) / (L - n));
    if (x > 1) o = o.map((v) => L + ((v - L) * (1 - L)) / (x - L));
    return o;
  };
  const b = base.map((v) => v / 255), s = src.map((v) => v / 255);
  const d = lum(b) - lum(s);
  const res = clip(s.map((v) => v + d));
  return b.map((bv, i) => Math.round((bv + (res[i] - bv) * alpha) * 255)) as RGB;
}

/* ───────────── Layer recipes ───────────── */

export interface Layer { mode: BlendMode; color: string; alpha: number; /** Extra feather, as a share of the region's size. */ soften?: number }
/**
 * How a shade is laid on skin. `color` keeps the skin's light and texture and takes the product's hue; `multiply`
 * deepens dark shades; `soft-light` lifts or lowers the skin toward a light or dark shade without flattening it. A
 * finish only changes the shine (`gloss` adds a highlight pass in the renderer, `matte` mutes the skin's own shine).
 */
export function layersFor(kind: TryOnKind, color: string, finish: Finish, opacity: number): Layer[] {
  const a = Math.min(1, Math.max(0, opacity / 100));
  const L = luminance(color);
  const dark = L < 0.08;
  switch (kind) {
    case 'lips': return [
      { mode: 'color', color, alpha: a * 0.92 },
      { mode: 'soft-light', color, alpha: a * (finish === 'matte' ? 0.75 : 0.55) },
      ...(dark || L < 0.2 ? [{ mode: 'multiply' as const, color, alpha: a * (dark ? 0.55 : 0.3) }] : []),
      ...(finish === 'matte' ? [{ mode: 'source-over' as const, color: lighten(color, 0.05), alpha: a * 0.16 }] : []),
    ];
    case 'eyeshadow': return [
      { mode: 'multiply', color, alpha: Math.min(1, a * 0.95) },
      { mode: 'color', color, alpha: a * 0.6 },
      ...(finish !== 'matte' ? [{ mode: 'soft-light' as const, color: lighten(color, 0.35), alpha: a * 0.35 }] : []),
    ];
    case 'eyeliner': return [{ mode: 'source-over', color, alpha: a * 0.9 }, { mode: 'multiply', color, alpha: a * 0.4 }];
    case 'blush': return [{ mode: 'soft-light', color, alpha: a * 0.9 }, { mode: 'color', color, alpha: a * 0.35 }, { mode: 'multiply', color: lighten(color, 0.4), alpha: a * 0.25 }];
    case 'brows': return [{ mode: 'multiply', color, alpha: a * 0.8 }, { mode: 'color', color, alpha: a * 0.3 }];
    case 'foundation': return [{ mode: 'soft-light', color, alpha: a * 0.9 }, { mode: 'color', color, alpha: a * 0.4 }];
    case 'lenses': return [
      { mode: 'color', color, alpha: a },
      { mode: L > 0.12 ? 'screen' : 'multiply', color: L > 0.12 ? darken(color, 0.25) : color, alpha: a * (L > 0.12 ? 0.42 : 0.3) },
    ];
    default: return [];
  }
}

/** Average brightness (0–255) of an RGBA buffer, sampling every `step`-th pixel. */
export function meanLuma(data: ArrayLike<number>, step = 4): number {
  let sum = 0, n = 0;
  for (let i = 0; i < data.length; i += 4 * step) { sum += luma(data[i], data[i + 1], data[i + 2]); n++; }
  return n ? sum / n : 0;
}
export const LOW_LIGHT = 55;
