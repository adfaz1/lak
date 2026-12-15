import { describe, expect, it } from 'vitest';
import { GAP, WM_DEFAULTS, WM_GRID, fitWithin, hasTransparency, markAspect, markBox, markParts, markRects, placeMark, runSummary, thumbSize, tileMarks, wmProblems, wmSignature } from './watermark-model';

describe('settings', () => {
  it('needs the text or the logo it uses, and numbers in range', () => {
    expect(wmProblems({ ...WM_DEFAULTS, text: 'دار نوى' })).toEqual([]);
    expect(wmProblems(WM_DEFAULTS)).toEqual(['text']);
    expect(wmProblems({ ...WM_DEFAULTS, kind: 'logo' })).toEqual(['logo']);
    expect(wmProblems({ ...WM_DEFAULTS, kind: 'both', text: 'x' })).toEqual(['logo']);
    expect(wmProblems({ ...WM_DEFAULTS, kind: 'logo', logo: 'data:image/png;base64,xx' })).toEqual([]);
    expect(wmProblems({ ...WM_DEFAULTS, text: 'x'.repeat(41) })).toEqual(['textLong']);
    expect(wmProblems({ ...WM_DEFAULTS, text: 'x', opacity: 2, size: 90, margin: Number.NaN })).toEqual(['opacity', 'size', 'margin']);
  });
  it('signature changes only with what changes the pixels', () => {
    const a = { ...WM_DEFAULTS, text: 'Dar' };
    expect(wmSignature(a)).toBe(wmSignature({ ...a, logoName: 'x.png' }));
    expect(wmSignature(a)).toBe(wmSignature({ ...a, logo: 'data:zzz' })); // text-only mark ignores the logo
    expect(wmSignature(a)).not.toBe(wmSignature({ ...a, opacity: 60 }));
    expect(wmSignature(a)).not.toBe(wmSignature({ ...a, pos: 'tile' }));
  });
});

describe('size', () => {
  it('is a share of the image width', () => {
    expect(markBox(800, 800, 0.25, 25)).toEqual({ w: 200, h: 50 });
    expect(markBox(160, 160, 0.25, 25)).toEqual({ w: 40, h: 10 });
  });
  it('shrinks to fit 90% of the height for a tall mark', () => {
    expect(markBox(800, 200, 1, 50)).toEqual({ w: 180, h: 180 });
  });
  it('composite mark: logo above text with a gap', () => {
    expect(markAspect('logo', 0.5, 0.2)).toBe(0.5);
    expect(markAspect('text', 0.5, 0.2)).toBe(0.2);
    expect(markAspect('both', 0.5, 0.2)).toBeCloseTo(0.5 + GAP + 0.2);
    expect(markParts('both', 0.5, 0.2)).toEqual({ logo: { y: 0, h: 0.5 }, text: { y: 0.5 + GAP, h: 0.2 } });
  });
});

describe('position (9-grid)', () => {
  const W = 800, H = 600, w = 200, h = 50, m = 4; // margin 4% of 800 = 32
  const exp: Record<string, [number, number]> = {
    tl: [32, 32], tc: [300, 32], tr: [568, 32],
    ml: [32, 275], mc: [300, 275], mr: [568, 275],
    bl: [32, 518], bc: [300, 518], br: [568, 518],
  };
  for (const p of WM_GRID) it(p, () => expect(placeMark(W, H, w, h, p as never, m)).toEqual({ x: exp[p][0], y: exp[p][1] }));
  it('a huge margin never pushes the mark off the image', () => {
    const r = placeMark(100, 100, 90, 20, 'br', 20);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + 90).toBeLessThanOrEqual(100);
  });
  it('the same settings land in the same relative place on the thumbnail', () => {
    const big = markRects(800, 800, 0.25, { pos: 'br', size: 25, margin: 4 })[0];
    const small = markRects(160, 160, 0.25, { pos: 'br', size: 25, margin: 4 })[0];
    expect(small.x / 160).toBeCloseTo(big.x / 800, 1);
    expect(small.w / 160).toBeCloseTo(big.w / 800, 2);
  });
});

describe('tiling', () => {
  it('covers the image with staggered rows, every tile touching it', () => {
    const t = tileMarks(800, 800, 160, 40, 10); // gap = max(80, 80) = 80
    expect(t.length).toBeGreaterThan(10);
    for (const r of t) { expect(r.x + 160).toBeGreaterThan(0); expect(r.x).toBeLessThan(800); expect(r.y).toBeLessThan(800); }
    const rows = [...new Set(t.map((r) => r.y))];
    expect(rows.length).toBeGreaterThanOrEqual(6);
    const first = t.filter((r) => r.y === rows[0]).map((r) => r.x)[0];
    const second = t.filter((r) => r.y === rows[1]).map((r) => r.x)[0];
    expect(first).not.toBe(second); // shifted by half a step
    // Something is drawn near every corner.
    expect(t.some((r) => r.x <= 40 && r.y <= 60)).toBe(true);
    expect(t.some((r) => r.x + 160 >= 760 && r.y + 40 >= 700)).toBe(true);
  });
  it('the gap is at least half a mark so tiles never overlap', () => {
    const t = tileMarks(400, 400, 100, 30, 0);
    const row = t.filter((r) => r.y === t[0].y).map((r) => r.x).sort((a, b) => a - b);
    for (let i = 1; i < row.length; i++) expect(row[i] - row[i - 1]).toBeGreaterThanOrEqual(150);
    expect(markRects(400, 400, 0.3, { pos: 'tile', size: 25, margin: 0 }).length).toBeGreaterThan(4);
  });
});

describe('helpers', () => {
  it('thumbnails keep the ratio', () => {
    expect(thumbSize(800, 800)).toEqual({ w: 160, h: 160 });
    expect(thumbSize(800, 400)).toEqual({ w: 160, h: 80 });
    expect(thumbSize(100, 50)).toEqual({ w: 100, h: 50 });
    expect(fitWithin(2000, 1000, 600)).toEqual({ w: 600, h: 300 });
  });
  it('detects a logo with a transparent background', () => {
    expect(hasTransparency([0, 0, 0, 255, 1, 1, 1, 255])).toBe(false);
    expect(hasTransparency([0, 0, 0, 255, 1, 1, 1, 0])).toBe(true);
  });
  it('summarises a run honestly', () => {
    expect(runSummary({ done: ['p1', 'p2'], failed: [{ id: 'p3', reason: 'load' }], small: [], cancelled: true, total: 5 })).toEqual({ done: 2, failed: 1, skipped: 2, small: 0 });
  });
});
