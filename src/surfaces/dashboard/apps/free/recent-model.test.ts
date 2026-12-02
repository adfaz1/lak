import { describe, expect, it } from 'vitest';
import { KEEP, RECENT_DEFAULTS, RECENT_KEY, parseSeen, pushSeen, readSeen, recentProblems, recentRow, writeSeen } from './recent-model';

describe('recently viewed', () => {
  it('validates', () => {
    expect(recentProblems(RECENT_DEFAULTS)).toEqual([]);
    expect(recentProblems({ ...RECENT_DEFAULTS, max: 2 })).toContain('max');
    expect(recentProblems({ ...RECENT_DEFAULTS, home: false, product: false })).toContain('where');
  });
  it('keeps the newest view first, once per product, within limits', () => {
    let l = pushSeen([], 'a', 1000);
    l = pushSeen(l, 'b', 2000);
    l = pushSeen(l, 'a', 3000);
    expect(l.map((x) => x.id)).toEqual(['a', 'b']);
    for (let i = 0; i < 30; i++) l = pushSeen(l, `p${i}`, 4000 + i);
    expect(l).toHaveLength(KEEP);
    expect(pushSeen([{ id: 'old', at: 0 }], 'n', 31 * 86_400_000).map((x) => x.id)).toEqual(['n']);
  });
  it('reads malformed storage as empty and survives blocked storage', () => {
    expect(parseSeen('not json')).toEqual([]);
    expect(parseSeen('[{"id":1}]')).toEqual([]);
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
    expect(readSeen(throwing)).toEqual([]);
    expect(writeSeen([{ id: 'a', at: 1 }], throwing)).toBe(false);
    const mem: Record<string, string> = {};
    const ok = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
    expect(writeSeen([{ id: 'a', at: 1 }], ok)).toBe(true);
    expect(readSeen(ok)).toEqual([{ id: 'a', at: 1 }]);
    expect(Object.keys(mem)).toEqual([RECENT_KEY]);
  });
  it('builds the row from products still in the store', () => {
    const ps = [{ id: 'a', s: 1 }, { id: 'b', s: 0 }, { id: 'c', s: 2 }];
    const seen = [{ id: 'b', at: 3 }, { id: 'gone', at: 2 }, { id: 'a', at: 1 }, { id: 'c', at: 0 }];
    expect(recentRow(seen, ps, RECENT_DEFAULTS, { exclude: 'c' }).map((p) => p.id)).toEqual(['b', 'a']);
    expect(recentRow(seen, ps, { ...RECENT_DEFAULTS, hideOut: true }, { inStock: (p) => p.s > 0 }).map((p) => p.id)).toEqual(['a', 'c']);
  });
});
