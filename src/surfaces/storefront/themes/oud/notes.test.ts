import { describe, expect, it } from 'vitest';
import { concentration, giftRank, isGiftSet, labelledLines, scentNotes, setSaving, splitList, tierOf, volumes } from './notes';

const L = (ar: string, en = ar) => ({ ar, en });
const attr = (label: [string, string], value: [string, string]) => ({ label: L(...label), value: L(...value) });

describe('oud: scent notes', () => {
  it('names tiers in both languages and ignores prose', () => {
    expect(tierOf('Top notes')).toBe('top');
    expect(tierOf('المقدمة')).toBe('top');
    expect(tierOf('Heart')).toBe('heart');
    expect(tierOf('قلب العطر')).toBe('heart');
    expect(tierOf('قاعدة العطر')).toBe('base');
    expect(tierOf('Base notes')).toBe('base');
    expect(tierOf('Made in')).toBeNull();
    expect(tierOf('A long sentence about the heart of our Riyadh workshop')).toBeNull();
  });
  it('splits lists on Arabic and Latin separators', () => {
    expect(splitList('برغموت، فلفل وردي، ورد طائفي.')).toEqual(['برغموت', 'فلفل وردي', 'ورد طائفي']);
    expect(splitList('oud, musk and amber / oud')).toEqual(['oud', 'musk', 'amber']);
    expect(splitList('')).toEqual([]);
  });
  it('reads labelled lines', () => {
    expect(labelledLines('Top notes: bergamot. Heart: rose\nplain text')).toEqual([{ label: 'Top notes', value: 'bergamot' }, { label: 'Heart', value: 'rose' }]);
  });
  it('prefers custom fields, then description lines, in top → heart → base order', () => {
    const p = {
      blurb: L('عطر شرقي.\nالقاعدة: عود، مسك\nالمقدمة: زعفران', 'An oriental scent.\nBase: oud, musk\nTop: saffron'),
      x: { attrs: [attr(['قلب العطر', 'Heart notes'], ['ورد طائفي', 'Taif rose']), attr(['بلد الصنع', 'Made in'], ['السعودية', 'Saudi Arabia'])] },
    };
    expect(scentNotes(p, 'ar')).toEqual([{ tier: 'top', notes: ['زعفران'] }, { tier: 'heart', notes: ['ورد طائفي'] }, { tier: 'base', notes: ['عود', 'مسك'] }]);
    expect(scentNotes(p, 'en').map((t) => t.notes[0])).toEqual(['saffron', 'Taif rose', 'oud']);
  });
  it('never invents notes', () => {
    expect(scentNotes({ blurb: L('عطر بخلاصة دهن العود الكمبودي مع لمسة ورد طائفي، يدوم طويلًا.') }, 'ar')).toEqual([]);
  });
});

describe('oud: product facts', () => {
  it('reads the concentration field', () => {
    expect(concentration({ blurb: L(''), x: { attrs: [attr(['التركيز', 'Concentration'], ['ماء عطر', 'Eau de parfum'])] } }, 'en')).toBe('Eau de parfum');
    expect(concentration({ blurb: L('') }, 'ar')).toBeNull();
  });
  it('lists volumes from a volume option or volume-like sizes only', () => {
    expect(volumes({ sizes: [], options: [{ name: L('الحجم', 'Volume'), values: [{ label: L('50 مل', '50 ml') }, { label: L('100 مل', '100 ml') }] }] }, 'en')).toEqual(['50 ml', '100 ml']);
    expect(volumes({ sizes: ['50 ml', '100 ml'] }, 'ar')).toEqual(['50 ml', '100 ml']);
    expect(volumes({ sizes: ['S', 'M'] }, 'ar')).toEqual([]);
  });
});

describe('oud: gift sets', () => {
  const p = (cat: string, name: string, x?: { type?: string; bundle?: unknown[] }) => ({ catName: L(cat), name: L(name), x });
  it('finds bundles, gift categories and named sets', () => {
    expect(isGiftSet(p('Home', 'Hospitality set', { type: 'bundle' }))).toBe(true);
    expect(isGiftSet(p('Gifts', 'Gift card'))).toBe(true);
    expect(isGiftSet(p('عطور', 'طقم عطور صغير'))).toBe(true);
    expect(isGiftSet(p('Fragrance', 'Royal oud perfume'))).toBe(false);
  });
  it('ranks bundles before gifts before named sets', () => {
    expect([p('x', 'Mini set'), p('Gifts', 'Card'), p('x', 'y', { type: 'bundle' })].map(giftRank)).toEqual([2, 1, 0]);
  });
  it('shows a saving only when the pieces cost more', () => {
    expect(setSaving(40000, 34000)).toBe(6000);
    expect(setSaving(30000, 34000)).toBeNull();
    expect(setSaving(undefined, 34000)).toBeNull();
  });
});
