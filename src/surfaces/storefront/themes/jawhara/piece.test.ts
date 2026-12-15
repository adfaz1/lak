import { describe, expect, it } from 'vitest';
import { factPhrase, guideSteps, keyOf, pieceFacts, pieceLine, type Attr } from './piece';

const a = (id: string, ar: string, en: string, v: string, kind = 'text'): Attr => ({ id, label: { ar, en }, value: { ar: v, en: v }, kind });

describe('jawhara piece facts', () => {
  it('reads facts by label in either language', () => {
    expect(keyOf({ ar: 'العيار', en: '' })).toBe('karat');
    expect(keyOf({ ar: '', en: 'Weight (g)' })).toBe('weight');
    expect(keyOf({ ar: 'المعدن', en: 'Metal' })).toBe('metal');
    expect(keyOf({ ar: 'الحجر', en: 'Stone' })).toBe('stone');
    expect(keyOf({ ar: 'مقاومة الماء', en: 'Water resistance' })).toBe('water');
    expect(keyOf({ ar: 'بلد الصنع', en: 'Made in' })).toBeNull();
  });
  it('keeps one fact per key in reading order and skips files and empty values', () => {
    const f = pieceFacts([a('w', 'الوزن', 'Weight', '4.2'), a('k', 'العيار', 'Karat', '21'), a('k2', 'النقاوة', 'Purity', '18'), a('m', 'المعدن', 'Metal', ''), a('c', 'شهادة', 'Certificate stone', 'x.pdf', 'file')]);
    expect(f.map((x) => x.key)).toEqual(['karat', 'weight']);
    expect(f[0].value.en).toBe('21');
    expect(pieceFacts(undefined)).toEqual([]);
  });
  it('adds units to bare numbers only', () => {
    const [k, w] = pieceFacts([a('k', 'العيار', 'Karat', '21'), a('w', 'الوزن', 'Weight', '٤٫٢')]);
    expect(factPhrase(k, 'ar')).toBe('عيار 21');
    expect(factPhrase(k, 'en')).toBe('21k');
    expect(factPhrase(w, 'ar')).toBe('٤٫٢ غ');
    expect(factPhrase(pieceFacts([a('k', 'العيار', 'Karat', '18 قيراط')])[0], 'ar')).toBe('18 قيراط');
  });
  it('builds a short card line, karat then metal, or nothing', () => {
    expect(pieceLine([a('m', 'المعدن', 'Metal', 'ذهب أبيض'), a('w', 'الوزن', 'Weight', '3'), a('k', 'العيار', 'Karat', '18')], 'en')).toBe('18k · ذهب أبيض');
    expect(pieceLine([], 'ar')).toBe('');
  });
  it('splits the guide into steps without typed bullets or numbers', () => {
    expect(guideSteps('1. لف خيطًا\n\n- علّم النقطة\n٣) قِس بالمسطرة\n  ')).toEqual(['لف خيطًا', 'علّم النقطة', 'قِس بالمسطرة']);
    expect(guideSteps(undefined)).toEqual([]);
  });
});
