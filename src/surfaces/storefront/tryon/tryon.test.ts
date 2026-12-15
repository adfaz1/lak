import { describe, expect, it } from 'vitest';
import {
  EYE, FACE_EDGE, IRIS_A, IRIS_B, LIPS_INNER, LIPS_OUTER, area, faceIssues, glassesPose, inside, iris, largestFace, lipRings, mouthOpen, type Pt,
} from './geometry';
import { blendColor, blendPixel, blendSoftLight, hexToRgb, layersFor, luminance, meanLuma, rgbToHex, type RGB } from './color';
import { LandmarkSmoother, OneEuro } from './smooth';
import {
  DEFAULT_LOOK, TRYON_DEFAULTS, changeKind, frameImageProblems, newProductTryOn, normHex, opaqueBox, productProblems, resolveLook, swatchHexOf, tryOnProblems,
} from './config';
import { bounds, frameGeometry, lensOutline } from './frames';
import { DEMO_TRYON, TRYON_APP_DEFAULTS, suggestKind } from '../../dashboard/apps/free/tryon-model';
import { beautyFixtures } from '../../merchant/catalog';

/* A synthetic front-facing face in pixels: eyes 63px apart (so 1px = 1mm), face edges 140px apart. */
function face(opts: { cx?: number; cy?: number; scale?: number; roll?: number; yawZ?: number } = {}): Pt[] {
  const { cx = 500, cy = 400, scale = 1, roll = 0, yawZ = 0 } = opts;
  const lm: Pt[] = Array.from({ length: 478 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (i: number, x: number, y: number, z = 0) => { lm[i] = { x, y, z }; };
  const eye = (s: 'right' | 'left', ex: number) => {
    const e = EYE[s];
    set(e.inner, ex + (s === 'right' ? 14 : -14), 0); set(e.outer, ex + (s === 'right' ? -14 : 14), 0);
    e.upper.forEach((i, k) => { const t = k / (e.upper.length - 1); set(i, ex + (s === 'right' ? 14 - 28 * t : -14 + 28 * t), -6 * Math.sin(Math.PI * t)); });
    e.lower.forEach((i, k) => { const t = k / (e.lower.length - 1); set(i, ex + (s === 'right' ? 14 - 28 * t : -14 + 28 * t), 5 * Math.sin(Math.PI * t)); });
  };
  eye('right', -31.5); eye('left', 31.5);
  const irisAt = (ids: number[], ex: number) => { set(ids[0], ex, 0); [[5, 0], [0, -5], [-5, 0], [0, 5]].forEach(([dx, dy], k) => set(ids[k + 1], ex + dx, dy)); };
  irisAt(IRIS_A, -31.5); irisAt(IRIS_B, 31.5);
  set(FACE_EDGE.right, -70, 10, -yawZ); set(FACE_EDGE.left, 70, 10, yawZ);
  LIPS_OUTER.forEach((i, k) => { const a = (k / LIPS_OUTER.length) * Math.PI * 2; set(i, -25 * Math.cos(a), 70 + 9 * Math.sin(a)); });
  LIPS_INNER.forEach((i, k) => { const a = (k / LIPS_INNER.length) * Math.PI * 2; set(i, -18 * Math.cos(a), 70 + 1 * Math.sin(a)); });
  const c = Math.cos(roll), s = Math.sin(roll);
  return lm.map((p) => ({ x: cx + scale * (p.x * c - p.y * s), y: cy + scale * (p.x * s + p.y * c), z: (p.z ?? 0) * scale }));
}

describe('glasses placement', () => {
  it('centres between the pupils with 1 px/mm on the reference face', () => {
    const g = glassesPose(face());
    expect(g.cx).toBeCloseTo(500, 5); expect(g.cy).toBeCloseTo(400, 5);
    expect(g.roll).toBeCloseTo(0, 6); expect(g.yaw).toBeCloseTo(0, 6);
    expect(g.pxPerMm).toBeGreaterThan(0.9); expect(g.pxPerMm).toBeLessThan(1.1);
  });
  it('scales with the face and follows head tilt', () => {
    const a = glassesPose(face()), b = glassesPose(face({ scale: 2, roll: 0.3 }));
    expect(b.pxPerMm / a.pxPerMm).toBeCloseTo(2, 5);
    expect(b.roll).toBeCloseTo(0.3, 5);
    expect(b.ipd).toBeCloseTo(2 * 63, 5);
  });
  it('reads yaw from depth, clamped', () => {
    expect(glassesPose(face({ yawZ: 20 })).yaw).toBeGreaterThan(0.1);
    expect(glassesPose(face({ yawZ: -20 })).yaw).toBeLessThan(-0.1);
    expect(glassesPose(face({ yawZ: 1000 })).yaw).toBe(0.6);
  });
  it('assigns each iris to its own eye', () => {
    const lm = face();
    expect(iris(lm, 'right')!.x).toBeCloseTo(500 - 31.5, 5);
    expect(iris(lm, 'left')!.r).toBeCloseTo(5, 5);
    expect(iris(lm.slice(0, 468), 'left')).toBeNull();
  });
  it('flags a far face and picks the largest of several', () => {
    expect(faceIssues(face({ scale: 0.5 }), 1280, 720)).toContain('far');
    expect(faceIssues(face({ scale: 3 }), 1280, 720)).not.toContain('far');
    expect(largestFace([face({ scale: 1 }), face({ scale: 2 })])).toBe(1);
  });
});

describe('lip polygon', () => {
  it('has an outer ring around the inner one', () => {
    const r = lipRings(face());
    expect(r.outer).toHaveLength(LIPS_OUTER.length); expect(r.inner).toHaveLength(LIPS_INNER.length);
    expect(area(r.outer)).toBeGreaterThan(area(r.inner));
    expect(r.inner.every((p) => inside(p, r.outer))).toBe(true);
    expect(mouthOpen(face())).toBe(false);
  });
});

describe('colour blending', () => {
  it('round-trips hex', () => {
    expect(rgbToHex(hexToRgb('#a3324b'))).toBe('#a3324b');
    expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
    expect(luminance('#000000')).toBe(0); expect(luminance('#ffffff')).toBeCloseTo(1, 5);
  });
  it('blends like the W3C modes', () => {
    const base: RGB = [200, 150, 120];
    expect(blendPixel(base, [255, 255, 255], 'multiply', 1)).toEqual(base);
    expect(blendPixel(base, [0, 0, 0], 'screen', 1)).toEqual(base);
    expect(blendPixel(base, [10, 20, 30], 'multiply', 0)).toEqual(base);
    expect(blendSoftLight(0.5, 0.5)).toBeCloseTo(0.5, 6);
    const red = blendColor([128, 128, 128], [200, 30, 40], 1);
    expect(red[0]).toBeGreaterThan(red[1]); // hue of the source, lightness of the base
  });
  it('gives each kind layers whose strength follows opacity', () => {
    const lo = layersFor('lips', '#a3324b', 'matte', 30), hi = layersFor('lips', '#a3324b', 'matte', 90);
    expect(hi.reduce((s, l) => s + l.alpha, 0)).toBeGreaterThan(lo.reduce((s, l) => s + l.alpha, 0));
    expect(layersFor('lips', '#a3324b', 'gloss', 60).find((l) => l.mode === 'soft-light')!.alpha).toBeLessThan(layersFor('lips', '#a3324b', 'matte', 60).find((l) => l.mode === 'soft-light')!.alpha);
    expect(layersFor('lips', '#a3324b', 'matte', 0).every((l) => l.alpha === 0)).toBe(true);
    for (const l of layersFor('eyeshadow', '#6a4469', 'satin', 100)) expect(l.alpha).toBeLessThanOrEqual(1);
  });
  it('measures light', () => {
    expect(meanLuma(new Uint8ClampedArray([10, 10, 10, 255, 30, 30, 30, 255]), 1)).toBeCloseTo(20, 5);
  });
});

describe('smoothing', () => {
  it('passes a still value through and damps jitter', () => {
    const f = new OneEuro();
    expect(f.filter(1, 0)).toBe(1);
    let out = 0; for (let i = 1; i <= 30; i++) out = f.filter(1 + (i % 2 ? 0.01 : -0.01), i / 30);
    expect(Math.abs(out - 1)).toBeLessThan(0.006);
  });
  it('keeps up with fast movement', () => {
    const f = new OneEuro(); f.filter(0, 0);
    let v = 0; for (let i = 1; i <= 10; i++) v = f.filter(i * 0.05, i / 30);
    expect(v).toBeGreaterThan(0.4);
  });
  it('resets on a jump (a new face)', () => {
    const s = new LandmarkSmoother();
    const a = [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }];
    s.apply(a, 0); s.apply(a, 33);
    const b = [{ x: 0.8, y: 0.8 }, { x: 0.9, y: 0.9 }];
    expect(s.apply(b, 66)[1].x).toBeCloseTo(0.9, 6);
  });
});

describe('config', () => {
  it('resolves a shade: override, else swatch, else base; clamps opacity', () => {
    const c = { ...newProductTryOn('lips'), shades: { 'L-1': { color: '#112233' }, 'L-2': { opacity: 999 } } };
    expect(resolveLook(c, 'L-1', '#aa0000').color).toBe('#112233');
    expect(resolveLook(c, 'L-3', '#aa0000')).toMatchObject({ color: '#aa0000', fromSwatch: true });
    expect(resolveLook(c, 'L-3').color).toBe(DEFAULT_LOOK.lips.color);
    expect(resolveLook(c, 'L-2').opacity).toBeLessThanOrEqual(100);
  });
  it('gives eyewear a frame and keeps per-SKU frame overrides', () => {
    const l = resolveLook(DEMO_TRYON.p32, 'SUN-AVI-SLV');
    expect(l.frame).toMatchObject({ shape: 'aviator', lensTint: '#34373b', lensOpacity: 80 });
    expect(resolveLook(newProductTryOn('lips')).frame).toBeUndefined();
    expect(changeKind(newProductTryOn('lips'), 'glasses').frame).toBeDefined();
  });
  it('validates settings', () => {
    expect(tryOnProblems(TRYON_DEFAULTS)).toEqual([]);
    expect(tryOnProblems(TRYON_APP_DEFAULTS)).toEqual([]);
    const bad = { ...newProductTryOn('glasses'), base: { color: 'red', finish: 'matte' as const, opacity: 50 } };
    expect(productProblems('x', bad).map((p) => p.problem)).toContain('color');
    const wide = changeKind(newProductTryOn('glasses'), 'glasses'); wide.frame = { ...wide.frame!, widthMm: 300, image: 'gone' };
    expect(productProblems('x', wide, () => false).map((p) => p.problem)).toEqual(expect.arrayContaining(['width', 'image']));
    expect(productProblems('x', { ...newProductTryOn('lips'), kind: 'hat' as never }).map((p) => p.problem)).toEqual(['kind']);
    expect(tryOnProblems({ ...TRYON_DEFAULTS, idleMinutes: 0 }).map((p) => p.problem)).toEqual(['idle']);
  });
  it('normalises hex and reads swatch colours', () => {
    expect(normHex('A3324B')).toBe('#a3324b'); expect(normHex('nope')).toBeNull();
    const p = { options: [{ display: 'swatch', values: [{ v: 'روز', hex: '#c06070' }] }] };
    expect(swatchHexOf(p, { opts: ['روز'] })).toBe('#c06070');
    expect(swatchHexOf({}, undefined, () => '#000000', 'black')).toBe('#000000');
  });
  it('checks frame uploads', () => {
    const ok = { type: 'image/png', size: 200_000, w: 1000, h: 380, clear: 0.6, cornersClear: true };
    expect(frameImageProblems(ok)).toEqual([]);
    expect(frameImageProblems({ ...ok, type: 'image/jpeg' })).toEqual(expect.arrayContaining(['type']));
    expect(frameImageProblems({ ...ok, w: 300, h: 300 })).toEqual(expect.arrayContaining(['small', 'shape']));
    expect(frameImageProblems({ ...ok, cornersClear: false })).toContain('opaque');
    const data = new Uint8ClampedArray(4 * 4 * 4); data[(1 * 4 + 2) * 4 + 3] = 255; data[(2 * 4 + 1) * 4 + 3] = 255;
    expect(opaqueBox(data, 4, 4)).toEqual({ x: 1, y: 1, w: 2, h: 2 });
    expect(opaqueBox(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });
});

describe('procedural frames', () => {
  it('fits the stated width and is mirror-symmetric', () => {
    for (const shape of ['round', 'square', 'rectangle', 'cat-eye', 'aviator', 'oval', 'browline'] as const) {
      const g = frameGeometry(shape, 140);
      const r = bounds(g.outline.right), l = bounds(g.outline.left);
      expect(l.x1 - r.x0).toBeLessThanOrEqual(140 + 1e-6);
      expect(l.x1).toBeCloseTo(-r.x0, 6); expect(l.y0).toBeCloseTo(r.y0, 6);
      expect(r.x1).toBeLessThan(0); expect(l.x0).toBeGreaterThan(0); // a bridge between the lenses
    }
  });
  it('sweeps cat-eye corners up toward the temple', () => {
    const pts = lensOutline('cat-eye', 50, 34, 1);
    const top = pts.reduce((b, p) => (p.y < b.y ? p : b));
    expect(top.x).toBeGreaterThan(0);
  });
});

describe('demo store and suggestions', () => {
  it('sets up only demo products that exist, with matching SKUs', () => {
    const ps = beautyFixtures();
    for (const [pid, c] of Object.entries(DEMO_TRYON)) {
      const p = ps.find((x) => x.id === pid)!;
      expect(p, pid).toBeDefined();
      for (const sku of Object.keys(c.shades)) expect(p.variants.some((v) => v.sku === sku), sku).toBe(true);
    }
    const lips = ps.filter((p) => DEMO_TRYON[p.id]?.kind === 'lips');
    expect(lips).toHaveLength(2);
    for (const p of lips) expect(p.variants.length).toBeGreaterThanOrEqual(4);
  });
  it('suggests a kind from the name before the category', () => {
    const cat = { ar: 'نظارات وعدسات', en: 'Eyewear & lenses' };
    expect(suggestKind({ name: { ar: 'نظارة شمسية', en: 'Aviator sunglasses' }, category: cat })).toBe('sunglasses');
    expect(suggestKind({ name: { ar: 'عدسات ملونة', en: 'Colour lenses' }, category: cat })).toBe('lenses');
    expect(suggestKind({ name: { ar: 'أحمر شفاه', en: 'Lipstick' }, category: { ar: 'تجميل', en: 'Beauty' } })).toBe('lips');
    expect(suggestKind({ name: { ar: 'قميص', en: 'Shirt' }, category: { ar: 'ملابس', en: 'Clothes' } })).toBeNull();
  });
});
