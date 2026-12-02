import { describe, expect, it } from 'vitest';
import { BIO_DEFAULTS, bioErrors, bioHref, bioIdOf, bioStats, linkErrors, validUrl, type BioLink } from './linkbio-model';

const ok = { category: (id: string) => id === 'abayas', product: (id: string) => id === 'p1', page: (id: string) => id === 'about' };
const l = (id: string, x: Partial<BioLink> = {}): BioLink => ({ id, label: { ar: 'العبايات', en: 'Abayas' }, kind: 'category', target: 'abayas', on: true, ...x });
describe('link in bio', () => {
  it('validates labels, targets and https-only outside links', () => {
    expect(linkErrors(l('L1'), ok)).toEqual([]);
    expect(linkErrors(l('L1', { target: 'nope' }), ok)).toEqual(['target']);
    expect(linkErrors(l('L1', { kind: 'url', target: 'http://x.com' }), ok)).toEqual(['url']);
    expect(validUrl('https://instagram.com/darnuwa')).toBe(true);
    expect(validUrl('javascript:alert(1)')).toBe(false);
    expect(linkErrors(l('L1', { label: { ar: '', en: '' } }), ok)).toEqual(['labelAr', 'labelEn']);
    expect(bioErrors({ ...BIO_DEFAULTS, links: [] }, ok)).toEqual(['none']);
  });
  it('store links carry the link id; outside links open as typed', () => {
    expect(bioHref(l('L2'))).toBe('#/store/c/abayas?lb=L2');
    expect(bioHref(l('L3', { kind: 'home', target: '' }))).toBe('#/store?lb=L3');
    expect(bioHref(l('L4', { kind: 'url', target: ' https://x.com/a ' }))).toBe('https://x.com/a');
    expect(bioIdOf(new URLSearchParams('lb=L2'))).toBe('L2');
    expect(bioIdOf(new URLSearchParams('lb=<x>'))).toBeUndefined();
  });
  it('counts clicks and credited orders per link', () => {
    expect(bioStats([l('L1'), l('L2')], { L1: 3 }, { A: { src: 'lb', id: 'L1' }, B: { src: 'nl', id: 'L1' } }, [{ ref: 'A', total: 700 }, { ref: 'B', total: 100 }]))
      .toEqual([{ id: 'L1', clicks: 3, orders: 1, revenue: 700 }, { id: 'L2', clicks: 0, orders: 0, revenue: 0 }]);
  });
});
