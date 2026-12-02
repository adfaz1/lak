import { describe, expect, it } from 'vitest';
import { C128, c128Bars, c128Values, c128Widths, encodable, expand, labelRows, qtyErrors } from './barcodes-model';
import { productFixtures } from '../../../merchant/catalog';

describe('Code 128', () => {
  it('has 107 distinct symbols of 11 modules (stop has 13)', () => {
    expect(C128).toHaveLength(107);
    expect(new Set(C128).size).toBe(107);
    C128.slice(0, 106).forEach((p) => expect([...p].reduce((s, c) => s + Number(c), 0)).toBe(11));
    expect([...C128[106]].reduce((s, c) => s + Number(c), 0)).toBe(13);
  });
  it('encodes text in set B with the mod-103 checksum', () => {
    // Start B 104; P=48 J=42 J=42 1=17 2=18 3=19 C=35 → (104 + 48 + 84 + 126 + 68 + 90 + 114 + 245) mod 103 = 55
    expect(c128Values('PJJ123C')).toEqual([104, 48, 42, 42, 17, 18, 19, 35, 55]);
  });
  it('packs even digit strings in set C', () => {
    expect(c128Values('12345678')).toEqual([105, 12, 34, 56, 78, 47]);
    expect(c128Values('123')[0]).toBe(104);
  });
  it('produces alternating bars with quiet zones', () => {
    const w = c128Widths('AB');
    expect(w.length).toBe(4 * 6 + 7);
    const { bars, width } = c128Bars('AB', 10);
    expect(bars[0][0]).toBe(10);
    expect(width).toBe(w.reduce((a, b) => a + b, 0) + 20);
  });
  it('rejects what it cannot carry', () => {
    expect(encodable('عباية')).toBe(false);
    expect(encodable('')).toBe(false);
    expect(() => c128Values('ع')).toThrow();
  });
});

describe('labels', () => {
  it('lists variants, skips digital and archived, and falls back to the SKU', () => {
    const rows = labelRows(productFixtures());
    expect(rows.filter((r) => r.productId === 'p1')).toHaveLength(6);
    expect(rows.some((r) => r.productId === 'p10' || r.productId === 'p12')).toBe(false);
    const own = labelRows([{ ...productFixtures()[1], barcode: '6281000000017' }])[0];
    expect(own.code).toBe('6281000000017');
    expect(own.codeFrom).toBe('barcode');
    expect(rows[0].codeFrom).toBe('sku');
  });
  it('repeats each label by its quantity and validates it', () => {
    const rows = labelRows(productFixtures()).slice(0, 2);
    expect(expand(rows, { [rows[0].key]: 3, [rows[1].key]: 1 })).toHaveLength(4);
    expect(qtyErrors({ a: 0, b: 501, c: Number.NaN, d: 5 })).toEqual({ a: 'qty', b: 'qty', c: 'qty' });
  });
});
