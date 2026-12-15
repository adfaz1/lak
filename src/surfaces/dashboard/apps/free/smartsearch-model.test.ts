import { describe, expect, it } from 'vitest';
import {
  SMARTSEARCH_DEFAULTS, addSynonym, allowance, buildDoc, canon, didYouMean, editDistance, expand, matchKind, normalizeAr,
  pinFor, pinProblems, report, search, stem, suggestCategories, synonymMap, synonymProblems, vocabulary, words, type DocInput, type SmartSearchSettings,
} from './smartsearch-model';

const l = (ar: string, en: string) => ({ ar, en });
const P: DocInput[] = [
  { id: 'p1', name: l('عباية سوداء مطرّزة', 'Embroidered black abaya'), cat: l('أزياء', 'Fashion'), skus: ['ABY-LIN-BLA-M'], values: ['أسود', 'Black', 'M'], blurb: l('عباية كتان خفيفة', 'Light linen abaya'), inStock: true, rank: 1 },
  { id: 'p3', name: l('زجاجة عطر كوبالت', 'Cobalt perfume bottle'), cat: l('عطور', 'Fragrance'), skus: ['OUD-100'], inStock: true, rank: 3 },
  { id: 'p4', name: l('حقيبة جلد بنية', 'Tan leather handbag'), cat: l('حقائب', 'Bags'), skus: ['BAG-LTH-01'], inStock: true, rank: 4 },
  { id: 'p13', name: l('عطر عود ملكي 50 مل', 'Royal oud perfume 50 ml'), cat: l('عطور', 'Fragrance'), skus: ['OUD-ROY-50'], tags: ['هدايا رمضان'], inStock: false, rank: 13 },
  { id: 'p14', name: l('بخور معمول فاخر', 'Premium mamoul bakhoor'), cat: l('عطور', 'Fragrance'), skus: ['BKH-MAM-01'], inStock: true, rank: 14 },
  { id: 'p17', name: l('حقيبة ظهر جلدية', 'Leather backpack'), cat: l('حقائب', 'Bags'), skus: ['BAG-BPK'], inStock: true, rank: 17 },
];
const docs = P.map(buildDoc);
const S: SmartSearchSettings = { ...SMARTSEARCH_DEFAULTS, pins: [] };
const ids = (q: string, s = S) => search(docs, q, s).hits.map((h) => h.id);

describe('normalizeAr', () => {
  it('folds alef, ya, ta marbuta and hamza forms', () => {
    expect(normalizeAr('أإآٱ')).toBe('اااا');
    expect(normalizeAr('مستشفى')).toBe('مستشفي');
    expect(normalizeAr('عباءة')).toBe('عباه');
    expect(normalizeAr('مؤسسة')).toBe('موسسه');
    expect(normalizeAr('هيئة')).toBe('هييه');
    expect(normalizeAr('عبائة')).toBe(normalizeAr('عبايه'));
  });
  it('drops diacritics and tatweel', () => {
    expect(normalizeAr('مُطَرَّزَة')).toBe('مطرزه');
    expect(normalizeAr('عـــباية')).toBe('عبايه');
  });
  it('turns Arabic and Persian digits into 0-9, Persian letters into Arabic', () => {
    expect(normalizeAr('٥٠ مل')).toBe('50 مل');
    expect(normalizeAr('۱۲۳')).toBe('123');
    expect(normalizeAr('کیف')).toBe('كيف');
  });
  it('lower-cases, strips Latin accents and punctuation', () => {
    expect(normalizeAr('Café-Noir!!')).toBe('cafe noir');
    expect(normalizeAr('  ')).toBe('');
  });
  it('removes the article in words()', () => {
    expect(stem('العطر')).toBe('عطر');
    expect(stem('والعود')).toBe('عود');
    expect(stem('الم')).toBe('الم');
    expect(words('العباية السوداء')).toEqual(['عبايه', 'سوداء'.replace('ء', '')]);
  });
});

describe('typo tolerance', () => {
  it('measures edits with swaps', () => {
    expect(editDistance('عباية', 'عباية')).toBe(0);
    expect(editDistance('abaya', 'abyaa')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('abc', 'xyzxyz', 1)).toBe(2);
  });
  it('scales the allowance with length', () => {
    expect([2, 3, 4, 6, 7, 12].map(allowance)).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('classifies a match exact > start > inside > typo', () => {
    expect(matchKind('عطر', 'عطر', true)).toBe(4);
    expect(matchKind('عبا', 'عبايه', true)).toBe(3);
    expect(matchKind('backp', 'backpack', true)).toBe(3);
    expect(matchKind('pack', 'backpack', true)).toBe(2);
    expect(matchKind('عبايت', 'عبايه', true)).toBe(1);
    expect(matchKind('عبايت', 'عبايه', false)).toBe(0);
    expect(matchKind('ود', 'عود', true)).toBe(0);
  });
});

describe('search', () => {
  it('finds a misspelt Arabic word', () => {
    expect(ids('عبايت')).toEqual(['p1']);
    expect(ids('عباءه')).toEqual(['p1']);
    expect(ids('شنطه جلد')).toEqual(['p4', 'p17']);
  });
  it('does not guess on short words', () => {
    expect(ids('عطب')).toEqual([]);
  });
  it('searches category, SKU, tags and option values', () => {
    expect(ids('حقائب')).toEqual(['p4', 'p17']);
    expect(ids('OUD-ROY-50')).toEqual(['p13']);
    expect(ids('oudroy50')).toEqual(['p13']);
    expect(ids('رمضان')).toEqual(['p13']);
    expect(ids('black')).toEqual(['p1']);
  });
  it('uses synonyms both ways, English and Arabic', () => {
    expect(ids('perfume')).toEqual(expect.arrayContaining(['p3', 'p13']));
    expect(ids('شنطة')).toEqual(['p4', 'p17']);
    expect(ids('bag')).toEqual(['p4', 'p17']);
    expect(ids('bakhor')).toEqual(['p14']);
  });
  it('ranks exact before start before typo, and in stock first when chosen', () => {
    // p3 and p13 have «عطر» in the name (p13 sold out); p14 only via its category «Fragrance» (a synonym).
    expect(ids('عطر')).toEqual(['p3', 'p14', 'p13']);
    expect(ids('عطر', { ...S, inStockFirst: false })).toEqual(['p13', 'p3', 'p14']); // p13's name starts with the term
    const r = search(docs, 'عطر', { ...S, inStockFirst: false });
    expect(r.hits.every((h) => h.score > 0)).toBe(true);
    const exact = search(docs, 'حقيبة', S).hits[0].score;
    const prefix = search(docs, 'حقيب', S).hits[0].score;
    const typo = search(docs, 'حقيبت', S).hits[0].score;
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(typo);
  });
  it('puts sold-out products last only when the option is on', () => {
    const local = [buildDoc({ ...P[3], rank: 1 }), buildDoc({ ...P[1], rank: 2 })];
    expect(search(local, 'عطر', S).hits.map((h) => h.id)).toEqual(['p3', 'p13']);
    expect(search(local, 'عطر', { ...S, inStockFirst: false }).hits.map((h) => h.id)).toEqual(['p13', 'p3']);
  });
  it('falls back to the closest products when not every word is found', () => {
    const r = search(docs, 'عطر للرجال', S);
    expect(r.partial).toBe(true);
    expect(r.hits.map((h) => h.id)).toEqual(['p3', 'p14', 'p13']);
  });
  it('handles empty and very long queries', () => {
    expect(search(docs, '   ', S).hits).toEqual([]);
    const long = 'عباية '.repeat(400);
    expect(ids(long)).toEqual(['p1']);
  });
  it('puts pinned products first for the term and its synonyms', () => {
    const s = { ...S, pins: [{ id: 'x', term: 'حقيبة', ids: ['p17', 'p3'] }] };
    expect(ids('حقيبة', s)).toEqual(['p17', 'p3', 'p4']);
    expect(ids('شنطة', s)).toEqual(['p17', 'p3', 'p4']);
    expect(ids('حقيبة جلد', s)).toEqual(['p4', 'p17']);
  });
  it('ignores pinned ids that no longer exist', () => {
    const s = { ...S, pins: [{ id: 'x', term: 'عطر', ids: ['gone', 'p13'] }] };
    expect(ids('عطر', s)).toEqual(['p13', 'p3', 'p14']);
  });
});

describe('synonyms', () => {
  it('maps every word of a group to the group', () => {
    const m = synonymMap([{ id: 'a', words: ['جوال', 'موبايل', 'Mobile'] }]);
    expect([...m.get('mobile')!]).toEqual(['جوال', 'موبايل', 'mobile']);
    expect(expand('جوال', m, true)).toContain('موبايل');
    expect(expand('موبيل', m, true)).toContain('جوال');
    expect(expand('موبيل', m, false)).toEqual(['موبيل']);
  });
  it('reports groups with one word, phrases, repeats and words in two groups', () => {
    expect(synonymProblems([{ id: 'a', words: ['عباية', 'عبايه'] }]).map((p) => p.code)).toEqual(['few', 'dupe']);
    expect(synonymProblems([{ id: 'a', words: ['بطاقة هدية', 'gift'] }]).map((p) => p.code)).toEqual(['phrase']);
    expect(synonymProblems([{ id: 'a', words: ['عطر', 'perfume'] }, { id: 'b', words: ['perfume', 'scent'] }]).map((p) => p.code)).toEqual(['clash']);
    expect(synonymProblems(SMARTSEARCH_DEFAULTS.synonyms)).toEqual([]);
  });
  it('adds a word to a group or starts a new one', () => {
    const g = [{ id: 'a', words: ['عطر', 'perfume'] }];
    expect(addSynonym(g, 'scent', { gid: 'a' })[0].words).toEqual(['عطر', 'perfume', 'scent']);
    expect(addSynonym(g, 'Perfume', { gid: 'a' })).toEqual(g);
    expect(addSynonym(g, 'شماغ', { with: 'غترة', id: 'b' })[1]).toEqual({ id: 'b', words: ['غترة', 'شماغ'] });
  });
});

describe('pins', () => {
  it('validates term, products and repeats', () => {
    expect(pinProblems([{ id: '1', term: '', ids: [] }]).map((p) => p.code)).toEqual(['term', 'none']);
    expect(pinProblems([{ id: '1', term: 'عطر', ids: ['p3'] }, { id: '2', term: 'العطر', ids: ['p3'] }]).map((p) => p.code)).toEqual(['dupe']);
  });
  it('matches a pin by canonical term', () => {
    const syn = synonymMap([]);
    expect(pinFor('العطر', [{ id: '1', term: 'عطر', ids: ['p3'] }], syn)?.id).toBe('1');
    expect(canon('  العطــر ')).toBe('عطر');
  });
});

describe('suggestions and did you mean', () => {
  const cats = [{ id: 'bags', name: l('حقائب', 'Bags') }, { id: 'fragrance', name: l('عطور', 'Fragrance') }];
  it('suggests categories by start, synonym and typo', () => {
    expect(suggestCategories(cats, 'حقا', S)).toEqual(['bags']);
    expect(suggestCategories(cats, 'fragr', S)).toEqual(['fragrance']);
    expect(suggestCategories(cats, 'xyz', S)).toEqual([]);
  });
  it('offers the nearest store word that finds something', () => {
    const v = vocabulary(P, S.synonyms);
    const finds = (t: string) => search(docs, t, S).hits.length > 0;
    expect(didYouMean('حقيبا', v, finds)).toBe('حقيبة');
    expect(didYouMean('عبيه', v, finds)).toBe('عباية');
    expect(didYouMean('كوبلت', v, finds)).toBe('كوبالت');
    expect(didYouMean('zzzzzz', v, finds)).toBe(undefined);
  });
});

describe('report', () => {
  it('counts only this session, groups terms, finds zero-result terms and click-through', () => {
    const ev = [
      { id: 'SR-1', term: 'عبايه', raw: 'عباية', results: 3, seed: true },
      { id: 'SR-2', term: 'عبايه', raw: 'عباية', results: 1 },
      { id: 'SR-3', term: 'شماغ', raw: 'شماغ', results: 0 },
      { id: 'SR-4', term: 'عبايه', raw: 'عبايه', results: 1 },
      { id: 'SR-5', term: 'عطر', raw: 'عطر', results: 2 },
    ];
    const clicks = [{ id: 'c1', searchId: 'SR-2', term: 'عبايه', productId: 'p1', via: 'results' as const, at: 1 }];
    const r = report(ev, clicks);
    expect(r.searches).toBe(4);
    expect(r.zero).toBe(1);
    expect(r.top.map((x) => [x.term, x.n, x.clicks])).toEqual([['عبايه', 2, 1], ['عطر', 1, 0]]);
    expect(r.zeroTerms.map((x) => x.raw)).toEqual(['شماغ']);
    expect(r.ctr).toBeCloseTo(1 / 3);
    expect(report([], []).ctr).toBe(null);
  });
});
