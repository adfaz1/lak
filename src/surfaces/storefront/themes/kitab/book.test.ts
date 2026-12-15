import { describe, expect, it } from 'vitest';
import { bookFacts, bookKey, byline, groupSeries, imprint, pagesText, paragraphs, spineOf, volumeOf, type Attr } from './book';

const a = (ar: string, en: string, v: string, kind = 'text'): Attr => ({ id: en || ar, label: { ar, en }, value: { ar: v, en: v }, kind });

describe('kitab book facts', () => {
  it('maps labels to keys, volume before series and translator before author', () => {
    expect(bookKey({ ar: 'المؤلف', en: '' })).toBe('author');
    expect(bookKey({ ar: '', en: 'Translated by' })).toBe('translator');
    expect(bookKey({ ar: 'رقم الجزء في السلسلة', en: '' })).toBe('volume');
    expect(bookKey({ ar: '', en: 'Series number' })).toBe('volume');
    expect(bookKey({ ar: 'السلسلة', en: 'Series' })).toBe('series');
    expect(bookKey({ ar: 'دار النشر', en: 'Publisher' })).toBe('publisher');
    expect(bookKey({ ar: 'عدد الصفحات', en: 'Pages' })).toBe('pages');
    expect(bookKey({ ar: 'ردمك', en: 'ISBN' })).toBe('isbn');
    expect(bookKey({ ar: 'الخامة', en: 'Material' })).toBeNull();
  });
  it('builds byline and imprint only from fields that exist', () => {
    const f = bookFacts([a('المؤلف', 'Author', 'نجيب محفوظ'), a('المترجم', 'Translator', 'Ali'), a('الناشر', 'Publisher', 'دار الشروق'), a('الصفحات', 'Pages', '320'), a('دليل', 'Guide pages', 'x.pdf', 'file')]);
    expect(byline(f, 'ar')).toBe('نجيب محفوظ · ترجمة Ali');
    expect(imprint(f, 'en')).toBe('دار الشروق · 320 pages');
    expect(byline({}, 'ar')).toBe('');
    expect(imprint({}, 'ar')).toBe('');
  });
  it('words page counts and leaves other text alone', () => {
    expect(pagesText({ ar: '5', en: '5' }, 'ar')).toBe('5 صفحات');
    expect(pagesText({ ar: '١٢٠', en: '' }, 'ar')).toBe('١٢٠ صفحة');
    expect(pagesText({ ar: '1', en: '1' }, 'en')).toBe('1 page');
    expect(pagesText({ ar: 'نحو 300', en: 'about 300' }, 'en')).toBe('about 300');
  });
  it('reads volume numbers in any digits', () => {
    expect(volumeOf(bookFacts([a('الجزء', 'Volume', 'الجزء ٣')]))).toBe(3);
    expect(volumeOf(bookFacts([a('', 'Vol', 'Vol. 12')]))).toBe(12);
    expect(volumeOf({})).toBeNull();
  });
  it('groups real series of two or more in volume order, the rest in the given order', () => {
    const books = [
      { id: 'x', attrs: [] },
      { id: 's2', attrs: [a('السلسلة', 'Series', 'Cities of Salt'), a('الجزء', 'Volume', '2')] },
      { id: 'solo', attrs: [a('السلسلة', 'Series', 'Alone')] },
      { id: 's1', attrs: [a('السلسلة', 'Series', 'cities of salt'), a('الجزء', 'Volume', '1')] },
      { id: 's?', attrs: [a('السلسلة', 'Series', 'Cities of Salt')] },
      { id: 'y', attrs: [] },
    ];
    const g = groupSeries(books, (b) => b.attrs);
    expect(g.map((x) => x.name?.en ?? null)).toEqual(['Cities of Salt', null]);
    expect(g[0].items.map((x) => x.item.id)).toEqual(['s1', 's2', 's?']);
    expect(g[1].items.map((x) => x.item.id)).toEqual(['x', 'solo', 'y']);
    expect(groupSeries([], () => [])).toEqual([]);
  });
  it('splits excerpts into paragraphs and keeps spines stable', () => {
    expect(paragraphs('أ\n\n ب \n')).toEqual(['أ', 'ب']);
    expect(paragraphs(undefined)).toEqual([]);
    expect(spineOf('fashion')).toEqual(spineOf('fashion'));
    expect(spineOf('x').step).toBeLessThan(4);
  });
});
