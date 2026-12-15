import { describe, expect, it } from 'vitest';
import { choiceCount, leafletOf, needIcon } from './logic';

const L = (ar: string, en: string) => ({ ar, en });
const attr = (label: [string, string], value: string, kind = 'text') => ({ id: label[1], label: L(...label), value: L(value, value), kind }) as never;

describe('afia logic', () => {
  it('finds usage, warnings and storage fields by their label in either language', () => {
    const r = leafletOf([
      attr(['طريقة الاستخدام', 'How to use'], 'Twice a day'),
      attr(['تحذيرات', 'Warnings'], 'Keep away from children'),
      attr(['طريقة الحفظ', 'Storage'], 'Cool, dry place'),
      attr(['الخامة', 'Material'], 'Cotton'),
    ]);
    expect(Object.keys(r).sort()).toEqual(['storage', 'usage', 'warnings']);
    expect(r.usage?.value.en).toBe('Twice a day');
  });
  it('skips empty values, file fields, unrelated labels and repeats', () => {
    expect(leafletOf([attr(['تحذيرات', 'Warnings'], '  ')])).toEqual({});
    expect(leafletOf([attr(['الاستخدام', 'Usage'], 'guide.pdf', 'file')])).toEqual({});
    expect(leafletOf([attr(['بلد الصنع', 'Made in'], 'KSA')])).toEqual({});
    expect(leafletOf(undefined)).toEqual({});
    const r = leafletOf([attr(['الجرعة', 'Dosage'], 'one'), attr(['طريقة الاستخدام', 'Directions'], 'two')]);
    expect(r.usage?.value.en).toBe('one');
  });
  it('picks a neutral icon from the category name, a plus otherwise', () => {
    expect(needIcon(L('فيتامينات ومكملات', 'Vitamins & supplements'))).toBe('pill');
    expect(needIcon(L('العناية بالبشرة', 'Skin care'))).toBe('skin');
    expect(needIcon(L('الأم والطفل', 'Mother & baby'))).toBe('baby');
    expect(needIcon(L('حقائب', 'Bags'))).toBe('bag');
    expect(needIcon(L('أزياء', 'Fashion'))).toBe('plus');
  });
  it('counts real choices, never for bookings or single variants', () => {
    expect(choiceCount({ variants: [{}, {}, {}] } as never)).toBe(3);
    expect(choiceCount({ variants: [{}] } as never)).toBeNull();
    expect(choiceCount({ variants: [{}, {}], x: { type: 'booking' } } as never)).toBeNull();
  });
});
