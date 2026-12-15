import { describe, expect, it } from 'vitest';
import { RESET, ZOOM_DEFAULTS, clampView, doubleTapScale, fitRect, keyView, lensView, photoQuality, pinchScale, sideView, zoomAt, zoomProblems } from './zoom-model';

describe('settings', () => {
  it('accepts 2–4× and a lens of 120–260px', () => {
    expect(zoomProblems(ZOOM_DEFAULTS)).toEqual([]);
    expect(zoomProblems({ ...ZOOM_DEFAULTS, level: 1.5 })).toEqual(['level']);
    expect(zoomProblems({ ...ZOOM_DEFAULTS, level: 4.5 })).toEqual(['level']);
    expect(zoomProblems({ ...ZOOM_DEFAULTS, lens: 50 })).toEqual(['lens']);
    expect(zoomProblems({ ...ZOOM_DEFAULTS, mode: 'side', lens: 50 })).toEqual([]);
  });
});

describe('lens geometry', () => {
  it('draws a square image cropped to fill a 4:5 box', () => {
    expect(fitRect({ w: 400, h: 500 }, { w: 800, h: 800 })).toEqual({ x: -50, y: 0, w: 500, h: 500 });
    expect(fitRect({ w: 400, h: 500 }, { w: 800, h: 800 }, 'contain')).toEqual({ x: 0, y: 50, w: 400, h: 400 });
  });
  it('centres the point under the pointer in the lens', () => {
    // Box 400×500, image 800×800 drawn 500×500 from x=-50. Pointer at the centre.
    const v = lensView({ w: 400, h: 500 }, { w: 800, h: 800 }, { x: 200, y: 250 }, 2, 100);
    expect(v.left).toBe(150); expect(v.top).toBe(200);
    expect(v.bgW).toBe(1000); expect(v.bgH).toBe(1000);
    // Image point under the pointer = (250, 250) drawn → ×2 = (500, 500) must sit at the lens centre (50, 50).
    expect(v.bgX).toBe(50 - 500); expect(v.bgY).toBe(50 - 500);
  });
  it('keeps the lens inside the photo at the edges and still tracks the pointer', () => {
    const v = lensView({ w: 400, h: 500 }, { w: 800, h: 800 }, { x: 5, y: 495 }, 3, 120);
    expect(v.left).toBe(0); expect(v.top).toBe(380);
    // Lens-relative pointer (5, 115); image point drawn (55, 495) ×3.
    expect(v.bgX).toBe(5 - 55 * 3); expect(v.bgY).toBe(115 - 495 * 3);
  });
  it('side zoom frames 1/zoom of the photo and fills the panel with it', () => {
    const v = sideView({ w: 400, h: 500 }, { w: 800, h: 800 }, { x: 200, y: 250 }, 2, { w: 400, h: 500 });
    expect(v.frame).toEqual({ x: 100, y: 125, w: 200, h: 250 });
    expect(v.bgW).toBe(1000); expect(v.bgH).toBe(1000);
    expect(v.bgX).toBe(-(100 + 50) * 2); expect(v.bgY).toBe(-125 * 2);
    const edge = sideView({ w: 400, h: 500 }, { w: 800, h: 800 }, { x: 399, y: 0 }, 4, { w: 400, h: 500 });
    expect(edge.frame.x).toBe(300); expect(edge.frame.y).toBe(0);
  });
});

describe('full-screen viewer', () => {
  const vp = { w: 390, h: 700 }, img = { w: 390, h: 390 };
  it('never zooms below fit or past the maximum and never opens a gap', () => {
    expect(clampView({ scale: 0.5, x: 30, y: 30 }, vp, img, 3)).toEqual({ scale: 1, x: 0, y: 0 });
    const c = clampView({ scale: 5, x: 9999, y: 9999 }, vp, img, 3);
    expect(c.scale).toBe(3);
    expect(c.x).toBe((390 * 3 - 390) / 2);
    expect(c.y).toBe((390 * 3 - 700) / 2);
  });
  it('keeps the pinched point under the fingers', () => {
    const at = { x: 100, y: 50 };
    const full = { w: 390, h: 700 };
    const v = zoomAt(RESET, 2, at, vp, full, 4);
    // Screen = pan + imagePoint × scale; the image point under the fingers (100, 50) stays at (100, 50).
    expect(v.x + at.x * 2).toBe(at.x); expect(v.y + at.y * 2).toBe(at.y);
    // Near an edge the pan is clamped so no gap opens (390×390 image: only 40px of vertical slack at 2×).
    expect(zoomAt(RESET, 2, at, vp, img, 4).y).toBe(-40);
  });
  it('scales a pinch by finger distance, within bounds', () => {
    expect(pinchScale(1, 100, 200, 4)).toBe(2);
    expect(pinchScale(2, 100, 400, 4)).toBe(4);
    expect(pinchScale(1, 100, 50, 4)).toBe(1);
    expect(pinchScale(1.5, 0, 50, 4)).toBe(1.5);
  });
  it('double-tap toggles between fit and the level', () => {
    expect(doubleTapScale(1, 3)).toBe(3);
    expect(doubleTapScale(2.4, 3)).toBe(1);
  });
  it('works by keyboard', () => {
    expect(keyView('+', RESET, vp, img, 4)?.scale).toBe(1.5);
    expect(keyView('-', { scale: 1.5, x: 0, y: 0 }, vp, img, 4)?.scale).toBe(1);
    expect(keyView('0', { scale: 3, x: 10, y: 10 }, vp, img, 4)).toEqual(RESET);
    const z = { scale: 3, x: 0, y: 0 };
    expect(keyView('ArrowLeft', z, vp, img, 4)?.x).toBeCloseTo(39);
    expect(keyView('ArrowRight', z, vp, img, 4)?.x).toBeCloseTo(-39);
    expect(keyView('q', z, vp, img, 4)).toBeNull();
  });
});

describe('photo quality', () => {
  it('needs twice the shown size to be sharp', () => {
    expect(photoQuality({ w: 1280, h: 1600 })).toEqual({ quality: 'sharp', sharpZoom: 2 });
    expect(photoQuality({ w: 800, h: 800 })).toEqual({ quality: 'soft', sharpZoom: 1 });
    expect(photoQuality({ w: 400, h: 500 }).quality).toBe('low');
    expect(photoQuality({ w: 2560, h: 3200 }).sharpZoom).toBe(4);
    expect(photoQuality({ w: 0, h: 0 })).toEqual({ quality: 'low', sharpZoom: 0 });
  });
});
