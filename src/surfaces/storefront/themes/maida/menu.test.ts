import { describe, expect, it } from 'vitest';
import { boxProducts, clampQty, maxQty, menuGroups, minQty, shouldGroup } from './menu';
import type { ProductCardProps } from '../contract';

type P = ProductCardProps['product'];
const L = (ar: string) => ({ ar, en: ar });
const mk = (id: string, cat: string, stock = 5, x?: P['x']): P => ({ id, cat, catName: L(cat), kind: cat, name: L(id), blurb: L(''), details: [], rank: 1, added: 0, colors: [], sizes: [], variants: [{ id: `${id}~1`, price: 100, stock }], x }) as P;

describe('maida menu', () => {
  it('groups by category in order of first appearance and keeps the order inside', () => {
    const g = menuGroups([mk('a', 'dates'), mk('b', 'sweets'), mk('c', 'dates')]);
    expect(g.map((x) => [x.cat, x.products.map((p) => p.id)])).toEqual([['dates', ['a', 'c']], ['sweets', ['b']]]);
    expect(shouldGroup(g, 3)).toBe(false);
    expect(shouldGroup(g, 6)).toBe(true);
    expect(shouldGroup(menuGroups([mk('a', 'x')]), 9)).toBe(false);
  });
  it('limits the row quantity by stock, purchase limits and 10', () => {
    expect(maxQty(mk('a', 'x', 3))).toBe(3);
    expect(maxQty(mk('a', 'x', 50))).toBe(10);
    expect(maxQty(mk('a', 'x', 50, { limits: { max: 4 } } as P['x']))).toBe(4);
    expect(maxQty(mk('a', 'x', 0))).toBe(0);
    expect(minQty(mk('a', 'x', 5, { limits: { min: 2 } } as P['x']))).toBe(2);
    expect([clampQty(0, 1, 5), clampQty(9, 1, 5), clampQty(3, 1, 5), clampQty(3, 2, 1)]).toEqual([1, 5, 3, 2]);
  });
  it('occasion boxes use the source, else the fallback, capped', () => {
    const a = [mk('a', 'x'), mk('b', 'x')], f = [mk('f1', 'y'), mk('f2', 'y'), mk('f3', 'y')];
    expect(boxProducts(a, f).map((p) => p.id)).toEqual(['a', 'b']);
    expect(boxProducts([], f, 2).map((p) => p.id)).toEqual(['f1', 'f2']);
  });
});
