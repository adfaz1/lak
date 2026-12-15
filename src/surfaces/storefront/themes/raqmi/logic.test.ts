import { describe, expect, it } from 'vitest';
import type { ProductCardProps } from '../contract';
import { chipsOf, codesLeft, deliveryOf, denomsOf, isInstant, siblingValues, stemOf } from './logic';

type P = ProductCardProps['product'];
const l = (ar: string, en = ar) => ({ ar, en });
const prod = (id: string, over: Partial<P> = {}): P => ({
  id, cat: 'gifts', kind: 'gifts', catName: l('هدايا', 'Gifts'), name: l(`منتج ${id}`, `Product ${id}`), blurb: l(''), details: [],
  rank: 1, added: 1, colors: [], sizes: [], variants: [{ id: `${id}~A`, price: 1000, stock: 5 }], ...over,
} as P);
const x = (type: string, extra: object = {}) => ({ type, ships: false, attrs: [], attrValues: {}, ...extra }) as unknown as P['x'];

describe('raqmi delivery', () => {
  it('only codes and downloads are instant', () => {
    expect(deliveryOf(prod('a', { x: x('code') }))).toBe('code');
    expect(deliveryOf(prod('a', { x: x('digital') }))).toBe('file');
    expect(deliveryOf(prod('a', { digital: true }))).toBe('file');
    expect(deliveryOf(prod('a', { x: x('booking') }))).toBe('appointment');
    expect(deliveryOf(prod('a', { x: x('physical') }))).toBe('ship');
    expect(isInstant(prod('a'))).toBe(false);
    expect(isInstant(prod('a', { x: x('code') }))).toBe(true);
  });
  it('counts unsold codes only for code pools', () => {
    expect(codesLeft(prod('a', { x: x('code'), variants: [{ id: 'v', price: 1, stock: 3 }] }))).toBe(3);
    expect(codesLeft(prod('a', { x: x('code'), variants: [{ id: 'v', price: 1, stock: 0 }] }))).toBe(0);
    expect(codesLeft(prod('a', { x: x('digital'), variants: [{ id: 'v', price: 1, stock: Infinity }] }))).toBeNull();
  });
});

describe('raqmi denominations', () => {
  it('lists real variants cheapest first, marks sold-out ones', () => {
    const p = prod('a', { variants: [
      { id: 'v2', price: 20000, stock: 0, size: '200', label: l('200 ر.س', 'SAR 200') },
      { id: 'v1', price: 10000, stock: 2, size: '100' },
    ] });
    expect(denomsOf(p, 'en')).toEqual([{ id: 'v1', label: '100', price: 10000, out: false }, { id: 'v2', label: 'SAR 200', price: 20000, out: true }]);
    expect(denomsOf(prod('b'), 'en')).toEqual([]);
    expect(denomsOf({ ...p, x: x('booking') }, 'en')).toEqual([]);
  });
  it('finds sibling values by name stem, in number order', () => {
    expect(stemOf('بطاقة هدية ٢٥٠')).toEqual({ stem: 'بطاقة هدية #', n: 250 });
    const a = prod('a', { name: l('بطاقة 100', 'Card 100'), x: x('digital') });
    const b = prod('b', { name: l('بطاقة 50', 'Card 50'), x: x('digital') });
    const c = prod('c', { name: l('بطاقة 100', 'Card 100'), cat: 'other', x: x('digital') });
    const d = prod('d', { name: l('شيء آخر 10', 'Other 10'), x: x('digital') });
    expect(siblingValues(a, [a, b, c, d], 'en').map((p) => p.id)).toEqual(['b', 'a']);
    expect(siblingValues(d, [a, b, c, d], 'en')).toEqual([]);
    expect(siblingValues(prod('e', { name: l('بلا رقم', 'No number') }), [a], 'en')).toEqual([]);
  });
  it('chips come from brand and text/choice fields only', () => {
    const p = prod('a', { x: x('code', {
      brand: { id: 'b', name: l('بلايستيشن', 'PlayStation'), logo: '', tone: '' },
      attrs: [
        { id: 'r', label: l('المنطقة', 'Region'), value: l('السعودية', 'Saudi'), kind: 'choice' },
        { id: 'f', label: l('ملف', 'File'), value: l('a.pdf'), kind: 'file' },
        { id: 'n', label: l('رقم', 'Num'), value: l('5'), kind: 'number' },
      ],
    }) });
    expect(chipsOf(p, 'en').map((c) => c.value)).toEqual(['PlayStation', 'Saudi']);
    expect(chipsOf(prod('b'), 'ar')).toEqual([]);
  });
});
