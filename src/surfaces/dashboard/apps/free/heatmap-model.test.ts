import { describe, expect, it } from 'vitest';
import {
  EMPTY_HM, MAX_CLICKS, addClick, addView, cleanLabel, clickGrid, isExcluded, isRage, merge, pageKey, pageKind, pages, problems,
  sampled, scrollReach, share, topElements, totals, touchView, trails, viewsOf, type HmClick, type HmData, type HmView,
} from './heatmap-model';

const v = (p: Partial<HmView>): HmView => ({ id: 'v1', sid: 's1', page: '/', device: 'desktop', at: 1000, last: 1000, depth: 0, ...p });
const c = (p: Partial<HmClick>): HmClick => ({ id: Math.random().toString(36), sid: 's1', view: 'v1', page: '/', x: 0.5, y: 0.5, device: 'desktop', label: 'X', at: 1000, ...p });

describe('heatmap: pages and privacy', () => {
  it('classifies store paths', () => {
    expect(pageKind('/')).toBe('home');
    expect(pageKind('')).toBe('home');
    expect(pageKind('/c/all')).toBe('listing');
    expect(pageKind('/search')).toBe('listing');
    expect(pageKind('/p/oud-1')).toBe('product');
    expect(pageKind('/checkout')).toBe('checkout');
    expect(pageKind('/track/LK-1')).toBe('order');
    expect(pageKind('/page/about')).toBe('content');
    expect(pageKind('/weird')).toBe('other');
  });
  it('page keys drop queries (no search terms or codes) and trailing slashes', () => {
    expect(pageKey('/search?q=oud')).toBe('/search');
    expect(pageKey('/P/Oud-1/')).toBe('/p/oud-1');
    expect(pageKey('/')).toBe('/');
    expect(pageKey('/confirm/LK-1?k=secret')).toBe('/confirm/lk-1');
  });
  it('excludes chosen page kinds', () => {
    expect(isExcluded('/checkout', { exclude: ['checkout'] })).toBe(true);
    expect(isExcluded('/cart', { exclude: ['checkout'] })).toBe(false);
  });
  it('masks long digit runs in labels and trims them', () => {
    expect(cleanLabel('اتصل 0551234567')).toBe('اتصل ••••');
    expect(cleanLabel('رقم ٠٥٥١٢٣٤٥٦٧')).toBe('رقم ••••');
    expect(cleanLabel('  Add   to bag  ')).toBe('Add to bag');
    expect(cleanLabel('Size 100')).toBe('Size 100');
    expect(cleanLabel('a'.repeat(80)).length).toBe(60);
  });
  it('samples a session consistently', () => {
    expect(sampled('abc', 100)).toBe(true);
    expect(sampled('abc', 0)).toBe(false);
    const ids = Array.from({ length: 2000 }, (_, i) => `s${i}`);
    const n = ids.filter((id) => sampled(id, 25)).length;
    expect(n).toBeGreaterThan(400); expect(n).toBeLessThan(600);
    expect(ids.map((id) => sampled(id, 50))).toEqual(ids.map((id) => sampled(id, 50)));
  });
});

describe('heatmap: rage clicks', () => {
  it('needs 3 clicks within 700 ms and 30 px', () => {
    expect(isRage([{ t: 0, x: 10, y: 10 }, { t: 200, x: 12, y: 11 }], { t: 400, x: 11, y: 12 })).toBe(true);
    expect(isRage([{ t: 200, x: 12, y: 11 }], { t: 400, x: 11, y: 12 })).toBe(false);
    expect(isRage([{ t: 0, x: 10, y: 10 }, { t: 200, x: 12, y: 11 }], { t: 900, x: 11, y: 12 })).toBe(false);
    expect(isRage([{ t: 0, x: 10, y: 10 }, { t: 200, x: 90, y: 11 }], { t: 400, x: 11, y: 12 })).toBe(false);
  });
});

describe('heatmap: recording', () => {
  it('clamps positions and caps clicks', () => {
    let d: HmData = EMPTY_HM;
    d = addClick(d, c({ x: 1.4, y: -1 }));
    expect(d.clicks[0]).toMatchObject({ x: 1, y: 0 });
    for (let i = 0; i < MAX_CLICKS + 5; i++) d = addClick(d, c({ id: `c${i}` }));
    expect(d.clicks.length).toBe(MAX_CLICKS);
    expect(d.clicks[d.clicks.length - 1].id).toBe(`c${MAX_CLICKS + 4}`);
  });
  it('keeps the deepest scroll of a view and ignores duplicates', () => {
    let d = addView(EMPTY_HM, v({}));
    d = addView(d, v({ depth: 0.9 }));
    expect(d.views.length).toBe(1);
    d = touchView(d, 'v1', 0.6, 2000);
    d = touchView(d, 'v1', 0.3, 3000);
    expect(d.views[0].depth).toBe(0.6);
    expect(d.views[0].last).toBe(3000);
  });
  it('merges another tab’s records without doubles', () => {
    const a = addClick(addView(EMPTY_HM, v({ depth: 0.2 })), c({ id: 'x' }));
    const b = addClick(addView(EMPTY_HM, v({ depth: 0.8, last: 5000 })), c({ id: 'x' }));
    const m = merge(a, b);
    expect(m.clicks.length).toBe(1);
    expect(m.views[0]).toMatchObject({ depth: 0.8, last: 5000 });
  });
  it('share of a size', () => { expect(share(50, 200)).toBe(0.25); expect(share(10, 0)).toBe(0); });
});

describe('heatmap: aggregation', () => {
  const d: HmData = {
    views: [
      v({ id: 'v1', sid: 's1', page: '/', at: 1000, last: 4000, depth: 1 }),
      v({ id: 'v2', sid: 's1', page: '/p/a', at: 5000, last: 65000, depth: 0.55 }),
      v({ id: 'v3', sid: 's2', page: '/', at: 9000, last: 9500, depth: 0.3, device: 'phone' }),
      v({ id: 'v4', sid: 's2', page: '/', at: 10000, last: 12000, depth: 0.76, device: 'phone' }),
    ],
    clicks: [
      c({ sid: 's1', page: '/', x: 0.05, y: 0.01, label: 'Logo', at: 2000 }),
      c({ sid: 's1', page: '/', x: 0.5, y: 0.5, label: 'Shop now', at: 3000 }),
      c({ sid: 's2', page: '/', x: 0.52, y: 0.51, label: 'Shop now', device: 'phone', at: 9200 }),
      c({ sid: 's1', page: '/p/a', label: 'Photo', dead: true, at: 6000 }),
      c({ sid: 's1', page: '/p/a', label: 'Photo', dead: true, rage: true, at: 6300 }),
      c({ sid: 's2', page: '/p/a', label: 'Photo', dead: true, at: 6400 }),
    ],
  };
  it('lists pages by views', () => {
    expect(pages(d).map((p) => [p.page, p.views, p.clicks, p.rage, p.dead])).toEqual([['/', 3, 3, 0, 0], ['/p/a', 1, 3, 1, 3]]);
  });
  it('grids clicks by device', () => {
    const all = clickGrid(d, '/', undefined, 10, 10);
    expect(all.n).toBe(3);
    expect(all.cells[5 * 10 + 5]).toBe(2);
    expect(all.max).toBe(2);
    expect(clickGrid(d, '/', 'phone', 10, 10).n).toBe(1);
    expect(clickGrid(d, '/', 'desktop', 10, 10).cells[0]).toBe(1);
  });
  it('scroll reach per depth', () => {
    expect(scrollReach(d, '/').map((r) => r.n)).toEqual([3, 2, 2, 1]);
    expect(scrollReach(d, '/')[1].share).toBeCloseTo(2 / 3);
    expect(scrollReach(d, '/', 'phone').map((r) => r.n)).toEqual([2, 1, 1, 0]);
    expect(scrollReach(d, '/none').every((r) => r.share === 0)).toBe(true);
    expect(viewsOf(d, '/', 'phone')).toBe(2);
  });
  it('top elements', () => {
    expect(topElements(d, '/')).toEqual([{ label: 'Shop now', clicks: 2, share: 2 / 3 }, { label: 'Logo', clicks: 1, share: 1 / 3 }]);
  });
  it('groups rage before dead, with sessions', () => {
    const p = problems(d);
    expect(p.map((x) => [x.kind, x.label, x.count, x.sessions])).toEqual([['rage', 'Photo', 1, 1], ['dead', 'Photo', 2, 2]]);
    expect(problems(d, '/')).toEqual([]);
  });
  it('session trails, newest first', () => {
    const t = trails(d);
    expect(t.map((x) => [x.sid, x.steps])).toEqual([['s2', ['/', '/']], ['s1', ['/', '/p/a']]]);
    expect(t[1].ms).toBe(64000);
    expect(t[1].problems).toBe(2);
    expect(t[0].device).toBe('phone');
  });
  it('totals', () => {
    expect(totals(d)).toEqual({ views: 4, clicks: 6, rage: 1, dead: 2, sessions: 2 });
  });
});
