// Frames drawn from measurements, for glasses with no uploaded picture. Everything is in millimetres around the point
// between the pupils (x to the person's left, as seen in an unmirrored image; y down). The shapes are approximations
// of common frame families, and the store says so («تقريب للشكل»).
import type { FrameShape } from './config';
import type { Pt, Side } from './geometry';

export interface FrameGeometry {
  shape: FrameShape;
  widthMm: number;
  lensW: number; lensH: number;
  bridge: number;
  /** Rim thickness (mm); browline frames have a heavier top bar. */
  rim: number; topRim: number;
  /** Metal frames (aviator, browline bottom) get a thin, lighter line. */
  metal: boolean;
  centers: Record<Side, Pt>;
  /** Lens outlines in frame millimetres, already placed at their centres. */
  outline: Record<Side, Pt[]>;
}

/** Proportions per shape: lens height as a share of its width, superellipse exponent, rim. */
const SHAPE: Record<FrameShape, { h: number; n: number; rim: number; top?: number; metal?: boolean; drop: number; bridge: number }> = {
  round: { h: 0.94, n: 2, rim: 2.2, drop: 0.05, bridge: 18 },
  oval: { h: 0.7, n: 2, rim: 2.4, drop: 0.06, bridge: 18 },
  square: { h: 0.86, n: 4.6, rim: 2.8, drop: 0.06, bridge: 18 },
  rectangle: { h: 0.62, n: 4.6, rim: 2.6, drop: 0.08, bridge: 18 },
  'cat-eye': { h: 0.66, n: 2.8, rim: 3, drop: 0.08, bridge: 17 },
  aviator: { h: 0.9, n: 2.4, rim: 1.2, metal: true, drop: 0.14, bridge: 16 },
  browline: { h: 0.68, n: 3.6, rim: 1, top: 4.2, drop: 0.08, bridge: 18 },
};
const ENDPIECE = 5;
const STEPS = 64;

const sgn = (v: number) => (v < 0 ? -1 : 1);
/** One lens outline centred at 0,0. `outward` is +1 when the temple is toward +x. */
export function lensOutline(shape: FrameShape, w: number, h: number, outward: 1 | -1): Pt[] {
  const sp = SHAPE[shape];
  const a = w / 2, b = h / 2, e = 2 / sp.n;
  const pts: Pt[] = [];
  for (let i = 0; i < STEPS; i++) {
    const t = (i / STEPS) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    let x = a * sgn(c) * Math.abs(c) ** e;
    let y = b * sgn(s) * Math.abs(s) ** e;
    const out = (x * outward) / a; // -1 at the nose, +1 at the temple
    if (shape === 'cat-eye' && y < 0) {
      // The top edge rises smoothly toward the temple and the outer corner reaches out: the upswept "wing".
      const u = (out + 1) / 2;
      y -= b * 0.55 * u ** 2.4 * Math.abs(s) ** 0.6; x += outward * a * 0.1 * u ** 3;
    }
    if (shape === 'cat-eye' && y > 0) y *= 1 - 0.22 * Math.max(0, out) ** 1.5;
    if (shape === 'aviator') {
      if (y < 0) y *= 0.72; // a flatter top
      else { y *= 1 + 0.3 * Math.max(0, -out) - 0.18 * Math.max(0, out); x *= 1 - 0.1 * (y / b) * Math.max(0, out); } // deepest toward the nose
    }
    pts.push({ x, y });
  }
  return pts;
}

/** The whole front: lens size from the total width, bridge and end pieces; lenses sit a little below the pupils. */
export function frameGeometry(shape: FrameShape, widthMm: number): FrameGeometry {
  const sp = SHAPE[shape];
  const lensW = Math.max(30, (widthMm - 2 * ENDPIECE - sp.bridge) / 2);
  const lensH = lensW * sp.h;
  const cx = sp.bridge / 2 + lensW / 2;
  const cy = lensH * sp.drop;
  const place = (pts: Pt[], dx: number): Pt[] => pts.map((p) => ({ x: p.x + dx, y: p.y + cy }));
  return {
    shape, widthMm, lensW, lensH, bridge: sp.bridge, rim: sp.rim, topRim: sp.top ?? sp.rim, metal: !!sp.metal,
    centers: { right: { x: -cx, y: cy }, left: { x: cx, y: cy } },
    outline: { right: place(lensOutline(shape, lensW, lensH, -1), -cx), left: place(lensOutline(shape, lensW, lensH, 1), cx) },
  };
}

/** Bounding box of points. */
export function bounds(ps: Pt[]): { x0: number; y0: number; x1: number; y1: number } {
  return { x0: Math.min(...ps.map((p) => p.x)), y0: Math.min(...ps.map((p) => p.y)), x1: Math.max(...ps.map((p) => p.x)), y1: Math.max(...ps.map((p) => p.y)) };
}
