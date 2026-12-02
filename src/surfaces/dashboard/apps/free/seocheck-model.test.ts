import { describe, expect, it } from 'vitest';
import { applyToProducts, applyToSeoL, cutAt, proposalError, scan, score, titleFrom, type SeoInput } from './seocheck-model';
import { productFixtures } from '../../../merchant/catalog';

const L = (ar: string, en = ar) => ({ ar, en });
const base = (): SeoInput => ({
  products: [
    { id: 'a', name: L('عباية', 'Abaya'), desc: L('عباية سوداء بتطريز يدوي.'), status: 'active', channels: { online: true, market: true, app: true }, seo: { title: '', desc: '', slug: 'abaya' }, media: [{ id: 'm1', label: L('أمام', 'Front'), alt: '' }] },
    { id: 'b', name: L('شال', 'Shawl'), desc: L(''), status: 'active', channels: { online: true, market: true, app: true }, seo: { title: 'Gift', desc: 'x'.repeat(200), slug: 'shawl' }, media: [] },
    { id: 'c', name: L('هدية', 'Gift'), desc: L(''), status: 'active', channels: { online: true, market: true, app: true }, seo: { title: 'gift ', desc: 'ok', slug: 'gift' }, media: [] },
    { id: 'z', name: L('مؤرشف', 'Archived'), desc: L(''), status: 'archived', channels: { online: true, market: true, app: true }, seo: { title: '', desc: '', slug: 'z' }, media: [] },
  ],
  pages: [{ id: 'p1', slug: 'about', served: true, title: L('من نحن', 'About'), seo: { title: L('من نحن | متجر', 'About | Store'), desc: L('', '') }, body: L('قصتنا منذ ٢٠١٠.', 'Our story since 2010.') }],
  posts: [{ id: 'x', slug: 'x', served: false, title: L('مسودة'), seo: { title: L(''), desc: L('') }, excerpt: L(''), body: L('') }],
  redirects: [{ id: 'r1', from: '/old', health: 'broken' }, { id: 'r2', from: '/ok', health: 'ok' }],
  storeName: 'متجر',
  langs: { ar: true, en: true },
});

describe('SEO checker', () => {
  it('finds each problem on live items only, highest impact first', () => {
    const i = scan(base());
    const kinds = i.map((x) => `${x.item}:${x.id}:${x.kind}`);
    expect(kinds).toContain('product:a:noTitle');
    expect(kinds).toContain('product:a:noDesc');
    expect(kinds).toContain('product:a:noAlt');
    expect(kinds).toContain('product:b:longDesc');
    expect(kinds).toContain('page:p1:noDesc');
    expect(kinds).toContain('page:r1:redirect');
    expect(kinds.some((k) => k.includes(':z:') || k.includes('post:x'))).toBe(false);
    // "Gift" and "gift " are the same title.
    expect(i.filter((x) => x.kind === 'dupTitle').map((x) => x.id).sort()).toEqual(['b', 'c']);
    expect(i[0].kind).toBe('noTitle');
    expect(i.at(-1)!.kind).toBe('longDesc');
  });
  it('proposes only from the item’s own text and within limits', () => {
    const i = scan(base());
    expect(i.find((x) => x.id === 'a' && x.kind === 'noTitle')!.proposal).toBe('عباية | متجر');
    expect(i.find((x) => x.id === 'a' && x.kind === 'noDesc')!.proposal).toBe('عباية سوداء بتطريز يدوي.');
    const long = i.find((x) => x.id === 'b' && x.kind === 'longDesc')!;
    expect(long.proposal!.length).toBeLessThanOrEqual(160);
    expect(proposalError(long, long.proposal!)).toBeNull();
    expect(proposalError(long, ' ')).toBe('empty');
    expect(titleFrom('', 'x')).toBe('');
    expect(cutAt('one two three four', 9)).toBe('one two');
  });
  it('skips a switched-off store language', () => {
    const i = scan({ ...base(), langs: { ar: true, en: false } });
    expect(i.some((x) => x.field && 'lang' in x.field && x.field.lang === 'en')).toBe(false);
  });
  it('scores the share of clean items', () => {
    const inp = base();
    expect(score(inp, scan(inp))).toBe(0);
    expect(score({ ...inp, products: [], pages: [], posts: [] }, [])).toBe(100);
  });
  it('writes accepted fixes and bumps product versions', () => {
    const inp = base();
    const i = scan(inp);
    const pick = (id: string, k: string) => i.find((x) => x.id === id && x.kind === k)!;
    const ps = productFixtures().slice(0, 1).map((p) => ({ ...p, id: 'a', seo: { ...p.seo, title: '' }, media: [{ ...p.media[0], id: 'm1', alt: '' }] }));
    const out = applyToProducts(ps, [{ issue: pick('a', 'noTitle'), value: ' New ' }, { issue: pick('a', 'noAlt'), value: 'Front of abaya' }]);
    expect(out[0].seo.title).toBe('New');
    expect(out[0].media[0].alt).toBe('Front of abaya');
    expect(out[0].version).toBe(ps[0].version + 1);
    const pages = applyToSeoL([{ id: 'p1', seo: inp.pages[0].seo }], 'page', [{ issue: i.find((x) => x.id === 'p1' && x.kind === 'noDesc' && x.field && 'lang' in x.field && x.field.lang === 'en')!, value: 'Our story' }]);
    expect(pages[0].seo.desc).toEqual({ ar: '', en: 'Our story' });
  });
});
