import { describe, expect, it } from 'vitest';
import { FAQ_DEFAULTS, faqErrors, faqItemErrors, fromQuestion, importable, productFaqs, searchFaq, storeFaqs, type FaqItem } from './faq-model';
import { reviewFixtures } from '../../../merchant/growth';

const item = (id: string, x: Partial<FaqItem> = {}): FaqItem => ({ id, on: true, q: { ar: 'متى يصل طلبي؟', en: 'When will my order arrive?' }, a: { ar: 'خلال ٣ أيام عمل', en: 'Within 3 working days' }, ...x });
describe('faq', () => {
  it('needs both languages, flags duplicates in the same place', () => {
    expect(faqItemErrors(item('FQ-1', { a: { ar: '', en: 'x' } }), [])).toEqual(['aAr']);
    const list = [item('FQ-1'), item('FQ-2', { q: { ar: 'متى يصل طلبي ؟', en: 'x' } })];
    expect(faqItemErrors(list[1], list)).toEqual(['dup']);
    expect(faqItemErrors({ ...list[1], productId: 'p1' }, list)).toEqual([]);
    expect(faqErrors({ ...FAQ_DEFAULTS, items: list })).toEqual(['items']);
  });
  it('splits store and product questions, hides switched-off ones', () => {
    const s = { items: [item('FQ-1'), item('FQ-2', { productId: 'p1' }), item('FQ-3', { on: false })] };
    expect(storeFaqs(s).map((x) => x.id)).toEqual(['FQ-1']);
    expect(productFaqs(s, 'p1').map((x) => x.id)).toEqual(['FQ-2']);
  });
  it('searches Arabic loosely (hamza and ta marbuta forms)', () => {
    const list = [item('FQ-1'), item('FQ-2', { q: { ar: 'هل يمكن الإرجاع؟', en: 'Can I return?' }, a: { ar: 'نعم خلال المدة', en: 'Yes' } })];
    expect(searchFaq(list, 'الارجاع', 'ar').map((x) => x.id)).toEqual(['FQ-2']);
    expect(searchFaq(list, 'arrive', 'en').map((x) => x.id)).toEqual(['FQ-1']);
    expect(searchFaq(list, '', 'ar')).toHaveLength(2);
  });
  it('offers answered shopper questions once, switched off until reviewed', () => {
    const rv = reviewFixtures();
    const can = importable(rv, []);
    expect(can.map((r) => r.id)).toEqual(['QA-207']);
    const f = fromQuestion(can[0], 'FQ-9');
    expect(f).toMatchObject({ productId: 'p13', on: false, from: 'QA-207', q: { ar: '', en: can[0].text } });
    expect(importable(rv, [f])).toEqual([]);
  });
});
