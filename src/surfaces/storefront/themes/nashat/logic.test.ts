import { describe, expect, it } from 'vitest';
import { chartsByActivity, ordinal, sizeStrip, videoSrc } from './logic';

describe('nashat logic', () => {
  it('plays only https links to a video file', () => {
    expect(videoSrc('https://cdn.example/run.mp4')).toBe('https://cdn.example/run.mp4');
    expect(videoSrc(' https://cdn.example/clip.WEBM?v=2 ')).toBe('https://cdn.example/clip.WEBM?v=2');
    expect(videoSrc('http://cdn.example/run.mp4')).toBeNull();
    expect(videoSrc('/c/running')).toBeNull();
    expect(videoSrc('https://youtube.com/watch?v=x')).toBeNull();
    expect(videoSrc(undefined)).toBeNull();
  });
  it('marks sizes with no stock in any variant', () => {
    const p = { sizes: ['S', 'M'], variants: [{ size: 'S', stock: 0 }, { size: 'S', stock: 2 }, { size: 'M', stock: 0 }] } as never;
    expect(sizeStrip(p)).toEqual([{ size: 'S', inStock: true }, { size: 'M', inStock: false }]);
  });
  it('shows no size row for bookings, free options, one size or long labels', () => {
    const v = [{ size: 'a', stock: 1 }];
    expect(sizeStrip({ sizes: ['2026-12-17 17:00', 'x'], variants: v, x: { type: 'booking' } } as never)).toEqual([]);
    expect(sizeStrip({ sizes: ['S', 'M'], variants: v, options: [{}] } as never)).toEqual([]);
    expect(sizeStrip({ sizes: ['S'], variants: v } as never)).toEqual([]);
    expect(sizeStrip({ sizes: ['S', 'Extra large'], variants: v } as never)).toEqual([]);
  });
  it('groups size charts by the categories that use them', () => {
    const a = { id: 'a' }, b = { id: 'b' };
    const cats = [{ id: 'run', name: { ar: 'جري', en: 'Run' }, count: 2 }, { id: 'gym', name: { ar: 'نادي', en: 'Gym' }, count: 1 }, { id: 'bags', name: { ar: 'حقائب', en: 'Bags' }, count: 1 }, { id: 'swim', name: { ar: 'سباحة', en: 'Swim' }, count: 1 }];
    const ps = [{ cat: 'run', x: { chart: a } }, { cat: 'gym', x: { chart: a } }, { cat: 'bags' }, { cat: 'swim', x: { chart: b } }] as never;
    const g = chartsByActivity(ps, cats);
    expect(g.map((x) => [x.chart.id, x.cats.map((c) => c.id)])).toEqual([['a', ['run', 'gym']], ['b', ['swim']]]);
    expect(chartsByActivity([], cats)).toEqual([]);
  });
  it('numbers tiles with two digits', () => expect([ordinal(0), ordinal(11)]).toEqual(['01', '12']));
});
