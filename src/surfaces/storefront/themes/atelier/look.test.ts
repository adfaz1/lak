import { describe, expect, it } from 'vitest';
import { dots, lookPieces, sameSize, sizeFromHash } from './look';

const P = (id: string, cat: string, out = false, photo = true) => ({ id, cat, out, photo });
const opts = { hasPhoto: (id: string) => id !== 'nophoto', soldOut: (p: { out: boolean }) => p.out };

describe('atelier look', () => {
  it('prefers other categories, one each, skipping the anchor and sold-out pieces', () => {
    const pool = [P('a', 'abaya'), P('b', 'abaya'), P('c', 'bags'), P('d', 'bags'), P('e', 'scent', true), P('f', 'shawl')];
    expect(lookPieces(pool[0], pool, 3, opts).map((p) => p.id)).toEqual(['c', 'f', 'b']);
  });
  it('fills from the same category when nothing else exists and never exceeds n', () => {
    const pool = [P('a', 'x'), P('b', 'x'), P('c', 'x')];
    expect(lookPieces(pool[0], pool, 5, opts).map((p) => p.id)).toEqual(['b', 'c']);
    expect(lookPieces(undefined, pool, 0, opts)).toEqual([]);
  });
  it('puts photographed pieces first', () => {
    const pool = [P('nophoto', 'y'), P('z', 'y')];
    expect(lookPieces(undefined, pool, 1, opts).map((p) => p.id)).toEqual(['z']);
  });
  it('a store with one product has nothing to complete it', () => {
    const pool = [P('a', 'x')];
    expect(lookPieces(pool[0], pool, 4, opts)).toEqual([]);
  });
  it('reads the chosen size from the hash', () => {
    expect(sizeFromHash('#/store/p/p1?color=black&size=M')).toBe('M');
    expect(sizeFromHash('#/store/p/p1?size=%20')).toBeUndefined();
    expect(sizeFromHash('#/store/p/p1')).toBeUndefined();
    expect(sameSize(' xl', 'XL')).toBe(true);
    expect(sameSize(undefined, 'XL')).toBe(false);
  });
  it('caps colour dots', () => {
    expect(dots([1, 2, 3, 4, 5, 6], 4)).toEqual({ shown: [1, 2, 3, 4], more: 2 });
    expect(dots([1], 4)).toEqual({ shown: [1], more: 0 });
  });
});
