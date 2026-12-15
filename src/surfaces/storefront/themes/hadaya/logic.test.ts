import { describe, expect, it } from 'vitest';
import { bandOf, bandSummary, facetValues, facetsOf, findGifts, isGiftCard, roundMoney, type GiftFacts } from './logic';

type P = GiftFacts & { price: number; out?: boolean };
const p = (id: string, price: number, extra: Partial<P> = {}, attrs: [string, string, string][] = []): P => ({
  id, cat: 'toys', name: { ar: id, en: id }, price, ...extra,
  x: { type: extra.x?.type ?? 'physical', attrs: attrs.map(([label, ar, en], i) => ({ id: `f${i}`, label: { ar: label, en: label }, value: { ar, en } })) },
});
const price = (x: P) => x.price;

describe('hadaya: price bands', () => {
  it('splits at 100 and 300 riyals (halalas), 100 and 300 inclusive in the middle band', () => {
    expect([0, 9_999, 10_000, 30_000, 30_001].map(bandOf)).toEqual(['u100', 'u100', '100-300', '100-300', 'o300']);
  });
  it('summarises only non-empty bands with their real low and high prices', () => {
    const s = bandSummary([p('a', 5_000), p('b', 25_000), p('c', 12_000)], price);
    expect(s.map((b) => b.id)).toEqual(['u100', '100-300']);
    expect(s[1]).toMatchObject({ ids: ['b', 'c'], low: 12_000, high: 25_000 });
    expect(bandSummary([], price)).toEqual([]);
  });
});

describe('hadaya: finder facets from the merchant’s fields', () => {
  const eid = p('a', 5_000, {}, [['المناسبة', 'عيد، تخرج', 'Eid, Graduation'], ['لمن', 'لها', 'For her']]);
  const grad = p('b', 20_000, { cat: 'books' }, [['Occasion', 'تخرج', 'Graduation']]);
  const plain = p('c', 40_000);
  it('reads multi-value fields in both languages', () => {
    expect(facetValues(eid, 'occasion')).toEqual([{ ar: 'عيد', en: 'Eid' }, { ar: 'تخرج', en: 'Graduation' }]);
    expect(facetValues(plain, 'occasion')).toEqual([]);
  });
  it('lists facet values by use, and nothing when no product has the field', () => {
    expect(facetsOf([eid, grad, plain], 'occasion').map((f) => [f.label.en, f.ids])).toEqual([['Graduation', ['a', 'b']], ['Eid', ['a']]]);
    expect(facetsOf([plain], 'recipient')).toEqual([]);
    // «المناسبة» (occasion) must not be read as «مناسب لـ» (suitable for).
    expect(facetsOf([eid], 'recipient').map((f) => f.label.en)).toEqual(['For her']);
    expect(facetValues(p('d', 1, {}, [['مناسب لـ', 'للأطفال', 'Kids']]), 'recipient')).toEqual([{ ar: 'للأطفال', en: 'Kids' }]);
  });
  it('filters by every chosen facet, keeping sold-out items last', () => {
    const all = [plain, grad, eid];
    expect(findGifts(all, { occasion: 'graduation' }, price).map((x) => x.id)).toEqual(['b', 'a']);
    expect(findGifts(all, { occasion: 'graduation', band: 'u100' }, price).map((x) => x.id)).toEqual(['a']);
    expect(findGifts(all, { cat: 'books' }, price).map((x) => x.id)).toEqual(['b']);
    expect(findGifts(all, { recipient: 'for her', cat: 'books' }, price)).toEqual([]);
    expect(findGifts(all, {}, price, (x) => x.id === 'c').map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('hadaya: gift cards and labels', () => {
  it('detects digital or code products named as gift cards only', () => {
    expect(isGiftCard(p('g', 10_000, { name: { ar: 'بطاقة هدية إلكترونية 100', en: 'E-gift card 100' }, x: { type: 'digital', attrs: [] } }))).toBe(true);
    expect(isGiftCard(p('g', 10_000, { name: { ar: 'بطاقة هدية', en: 'Gift card' }, x: { type: 'physical', attrs: [] } }))).toBe(false);
    expect(isGiftCard(p('g', 10_000, { name: { ar: 'عضوية', en: 'Membership' }, x: { type: 'code', attrs: [] } }))).toBe(false);
  });
  it('drops .00 from round amounts only', () => {
    expect(roundMoney('100.00 ر.س')).toBe('100 ر.س');
    expect(roundMoney('SAR 300.00')).toBe('SAR 300');
    expect(roundMoney('99.50 ر.س')).toBe('99.50 ر.س');
    expect(roundMoney('١٠٠٫٠٠ ر.س')).toBe('١٠٠ ر.س');
  });
});
