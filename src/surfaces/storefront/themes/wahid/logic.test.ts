import { describe, expect, it } from 'vitest';
import { firstColor, lines, parseFaq, pickVariant, sizesFor } from './logic';

describe('wahid parseFaq', () => {
  it('pairs a question line with the lines under it, blocks split by a blank line', () => {
    expect(parseFaq('كيف أتابع؟\nمن صفحة التتبع.\n\nسؤال؟\nسطر 1\nسطر 2')).toEqual([
      { q: 'كيف أتابع؟', a: 'من صفحة التتبع.' }, { q: 'سؤال؟', a: 'سطر 1 سطر 2' },
    ]);
  });
  it('drops questions without answers, strips Q:/A: prefixes, handles CRLF and empty text', () => {
    expect(parseFaq('Q: Why?\r\nA: Because.\r\n\r\nLonely?')).toEqual([{ q: 'Why?', a: 'Because.' }]);
    expect(parseFaq('')).toEqual([]);
    expect(parseFaq(undefined)).toEqual([]);
  });
});

describe('wahid lines', () => {
  it('one item per line without list markers', () => {
    expect(lines('- one\n\n• two\n3. three\n١) أربعة\n  ')).toEqual(['one', 'two', 'three', 'أربعة']);
    expect(lines(undefined)).toEqual([]);
  });
});

describe('wahid buy bar variant', () => {
  const p = {
    colors: ['black', 'sand'], sizes: ['S', 'M'],
    variants: [
      { color: 'black', size: 'S', price: 100, stock: 0 }, { color: 'black', size: 'M', price: 110, stock: 2 },
      { color: 'sand', size: 'S', price: 100, stock: 1 }, { color: 'sand', size: 'M', price: 100, stock: 0 },
    ],
  };
  it('resolves only when every choice is made', () => {
    expect(pickVariant(p, 'black')).toBeUndefined();
    expect(pickVariant(p, undefined, 'M')).toBeUndefined();
    expect(pickVariant(p, 'black', 'M')?.price).toBe(110);
  });
  it('free-option products resolve only with one variant', () => {
    expect(pickVariant({ ...p, options: [{}] }, 'black', 'M')).toBeUndefined();
    expect(pickVariant({ colors: [], sizes: [], options: [{}], variants: [{ price: 5, stock: 1 }] })?.price).toBe(5);
  });
  it('marks sizes sold out for the chosen colour and opens on an in-stock colour', () => {
    expect(sizesFor(p, 'black')).toEqual([{ size: 'S', out: true }, { size: 'M', out: false }]);
    expect(sizesFor(p, 'sand')).toEqual([{ size: 'S', out: false }, { size: 'M', out: true }]);
    expect(firstColor({ ...p, variants: p.variants.map((v) => (v.color === 'black' ? { ...v, stock: 0 } : v)) })).toBe('sand');
    expect(firstColor({ colors: [], sizes: [], variants: [] })).toBeUndefined();
  });
});

import { fitColumns as fit, shopperFacts } from './logic';
describe('wahid shopper facts and columns', () => {
  it('drops product codes, keeps weight and custom fields, skips files', () => {
    expect(shopperFacts(['الوزن: 0.65 كجم', 'رمز المنتج: ABY-LIN', 'Product code: X1'], [{ label: 'الخامة', value: 'كريب' }, { label: 'Manual', value: 'a.pdf', kind: 'file' }]))
      .toEqual(['الوزن: 0.65 كجم', 'الخامة: كريب']);
  });
  it('never leaves one tile alone', () => {
    expect(fit(6, 5, 3)).toBe(3);
    expect(fit(6, 6, 3)).toBe(6);
    expect(fit(7, 6, 3)).toBe(4);
    expect(fit(4, 6, 3)).toBe(4);
    for (let n = 2; n <= 40; n++) { const c = fit(n, 6, 2); expect(n % c === 1 && c > 1).toBe(false); }
  });
});
