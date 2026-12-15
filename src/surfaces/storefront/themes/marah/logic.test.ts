import { describe, expect, it } from 'vitest';
import { ageGroups, ageOf, ageStart, safetyOf, toneAt, westernDigits, type Facts } from './logic';

const f = (id: string, attrs: [string, string, string][] = []): Facts => ({
  id, x: { attrs: attrs.map(([label, ar, en], i) => ({ id: `f${i}`, label: { ar: label, en: label }, value: { ar, en } })) },
});

describe('marah: age and safety from the merchant’s fields', () => {
  it('reads an age field in either language and ignores other fields', () => {
    expect(ageOf(f('a', [['Material', 'قطن', 'Cotton'], ['Age', '+3 سنوات', '3+ years']]))?.value.en).toBe('3+ years');
    expect(ageOf(f('b', [['العمر', '٦–٨ سنوات', '6–8 years']]))?.value.ar).toBe('٦–٨ سنوات');
    expect(ageOf(f('c', [['Material', 'قطن', 'Cotton']]))).toBeNull();
    expect(ageOf({ id: 'd' })).toBeNull();
    expect(ageOf(f('e', [['Age', ' ', ' ']]))).toBeNull();
  });
  it('reads a safety note only when the merchant wrote one', () => {
    expect(safetyOf(f('a', [['تحذير', 'يحتوي قطعًا صغيرة', 'Small parts']]))?.value.en).toBe('Small parts');
    expect(safetyOf(f('b', [['Age', '3+', '3+']]))).toBeNull();
  });
  it('orders ages by their first number, months before years', () => {
    expect(westernDigits('٣+')).toBe('3+');
    expect(ageStart('3+ years')).toBe(3);
    expect(ageStart('٦–٨ سنوات')).toBe(6);
    expect(ageStart('18 months')).toBe(1.5);
    expect(ageStart('للجميع')).toBe(Infinity);
  });
  it('groups products by age, youngest first, skipping products without one', () => {
    const gs = ageGroups([f('a', [['Age', '٦+', '6+']]), f('b', [['Age', '٣+', '3+']]), f('c'), f('d', [['Age', '٦+', '6+ ']]), f('e', [['Age', 'كل الأعمار', 'All ages']])]);
    expect(gs.map((g) => g.label.en)).toEqual(['3+', '6+', 'All ages']);
    expect(gs[1].ids).toEqual(['a', 'd']);
    expect(ageGroups([f('x')])).toEqual([]);
  });
  it('cycles tones', () => {
    expect([0, 1, 2, 3, 4, -1].map(toneAt)).toEqual(['sun', 'sky', 'mint', 'berry', 'sun', 'berry']);
  });
});
