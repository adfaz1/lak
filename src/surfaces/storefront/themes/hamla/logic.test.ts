import { describe, expect, it } from 'vitest';
import { bands, endOfDay, pctOff, phaseOf, rankDeals, savings, split, startOfDay, topDiscount } from './logic';

const p = (id: string, price: number, compareAt?: number, stock = 1, rank?: number) => ({ id, compareAt, rank, variants: [{ price, stock }] });

describe('hamla deals', () => {
  it('ranks by real discount, sold out last, then rank; drops full-price products', () => {
    const list = [p('a', 90, 100), p('b', 50, 100), p('c', 100), p('d', 40, 100, 0), p('e', 70, 100, 1, 2), p('f', 70, 100, 1, 1)];
    expect(rankDeals(list).map((x) => x.id)).toEqual(['b', 'f', 'e', 'a', 'd']);
  });
  it('percent matches the kit rule and ignores a compare-at below the price', () => {
    expect(pctOff(p('a', 67, 100))).toBe(33);
    expect(pctOff(p('a', 120, 100))).toBeNull();
  });
  it('top discount counts in-stock products only', () => {
    expect(topDiscount([p('a', 50, 100, 0), p('b', 80, 100)])).toBe(20);
    expect(topDiscount([p('a', 100)])).toBeNull();
  });
  it('bands are non-empty and each narrows the list', () => {
    expect(bands([p('a', 40, 100), p('b', 75, 100), p('c', 85, 100)])).toEqual([{ min: 50, count: 1 }, { min: 20, count: 2 }]);
    expect(bands([p('a', 50, 100), p('b', 50, 100)])).toEqual([]);
  });
  it('savings say "up to" when the price ranges', () => {
    expect(savings(p('a', 80, 100))).toEqual({ amount: 20, upTo: false });
    expect(savings({ id: 'r', compareAt: 100, variants: [{ price: 80, stock: 1 }, { price: 90, stock: 1 }] })).toEqual({ amount: 20, upTo: true });
    expect(savings(p('a', 100))).toBeNull();
  });
});

describe('hamla campaign dates', () => {
  const at = (iso: string) => Date.parse(iso);
  it('reads Riyadh days and rejects anything else', () => {
    expect(startOfDay('2026-11-27')).toBe(at('2026-11-26T21:00:00Z'));
    expect(endOfDay('2026-11-27')).toBe(at('2026-11-27T20:59:59.999Z'));
    expect(startOfDay('27/11/2026')).toBeNull();
    expect(endOfDay(undefined)).toBeNull();
  });
  it('no end date = no countdown', () => {
    expect(phaseOf({}, at('2026-11-20T00:00:00Z'))).toEqual({ phase: 'none', target: null });
    expect(phaseOf({ start: '2026-11-20' }, at('2026-11-20T00:00:00Z')).phase).toBe('none');
  });
  it('upcoming, live, soon only within 48 h, ended', () => {
    const sec = { start: '2026-11-25', end: '2026-11-30' };
    expect(phaseOf(sec, at('2026-11-24T12:00:00Z'))).toEqual({ phase: 'upcoming', target: startOfDay('2026-11-25') });
    expect(phaseOf(sec, at('2026-11-26T12:00:00Z')).phase).toBe('live');
    expect(phaseOf(sec, at('2026-11-28T21:00:00Z')).phase).toBe('soon');
    expect(phaseOf(sec, at('2026-11-28T20:00:00Z')).phase).toBe('live');
    expect(phaseOf(sec, at('2026-11-30T21:00:00Z')).phase).toBe('ended');
  });
  it('splits time left and never goes negative', () => {
    expect(split(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000)).toEqual({ d: 2, h: 3, m: 4, s: 5 });
    expect(split(-5)).toEqual({ d: 0, h: 0, m: 0, s: 0 });
  });
});

import { fitColumns } from './logic';
describe('hamla columns', () => {
  it('fits the real count without a lone last tile', () => {
    expect(fitColumns(6, 6, 3)).toBe(6);
    expect(fitColumns(5, 4, 2)).toBe(3);
    expect(fitColumns(9, 4, 2)).toBe(3);
  });
});
