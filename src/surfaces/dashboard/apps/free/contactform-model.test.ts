import { describe, expect, it } from 'vitest';
import {
  CF_DEFAULTS, MAX_FILE, cfProblems, cfStats, contactCase, isContact, isRequired, matchOrder, messageText, moveItem, orderNo, spamCheck, validateMessage,
  type CfSettings,
} from './contactform-model';
import { allOrders } from '../../../merchant/domain';
import { customerFixtures } from '../../../merchant/workspace';
import { caseFixtures } from '../../../merchant/inbox';

const s = CF_DEFAULTS;
const ok = { name: 'سارة', mobile: '0500001001', message: 'أين وصل طلبي؟', order: '#10482' };

describe('contact form: the merchant’s form', () => {
  it('default form is valid; empty labels, short lists, duplicates and limits are caught', () => {
    expect(cfProblems(s)).toEqual([]);
    const bad: CfSettings = {
      ...s, minSeconds: 99, maxPerHour: 0, success: { ar: '', en: '' }, topics: [],
      fields: [...s.fields, { id: 'f9', kind: 'select', label: { ar: '', en: '' }, required: false, options: [{ ar: 'واحد', en: '' }] }, { id: 'f10', kind: 'order', label: { ar: 'طلب', en: '' }, required: false, options: [] }],
    };
    expect(cfProblems(bad).map((x) => x.code)).toEqual(['label', 'options', 'twoOrders', 'noTopic', 'success', 'minSeconds', 'maxPerHour']);
  });
  it('reorders fields within bounds', () => {
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});

describe('contact form: the shopper’s message', () => {
  it('required fields, formats, Arabic digits, and the order number becomes required for order topics', () => {
    expect(validateMessage(s, { topicId: 'order', values: ok, file: null, consented: true })).toEqual({});
    expect(validateMessage(s, { topicId: '', values: {}, file: null, consented: false })).toEqual({ topic: 'topic', name: 'required', mobile: 'required', message: 'required', consent: 'consent' });
    expect(validateMessage(s, { topicId: 'order', values: { ...ok, order: '' }, file: null, consented: true })).toEqual({ order: 'required' });
    expect(validateMessage(s, { topicId: 'product', values: { ...ok, order: '' }, file: null, consented: true })).toEqual({});
    expect(validateMessage(s, { topicId: 'product', values: { ...ok, mobile: '٠٥٥١٢٣٤٥٦٧', email: 'a@b', order: 'abc' }, file: null, consented: true })).toEqual({ email: 'email', order: 'order' });
    expect(validateMessage(s, { topicId: 'product', values: { ...ok, mobile: '0123' }, file: null, consented: true })).toEqual({ mobile: 'mobile' });
    expect(validateMessage(s, { topicId: 'product', values: { ...ok, message: 'x'.repeat(1001) }, file: null, consented: true })).toEqual({ message: 'long' });
    expect(isRequired(s.fields[3], s.topics[0])).toBe(true);
    expect(isRequired(s.fields[3], s.topics[2])).toBe(false);
    expect(orderNo('#١٠٤٨٢')).toBe('10482');
  });
  it('attachment: 5 MB at most, images and PDF only (type and extension)', () => {
    const v = (file: { name: string; size: number; type: string }) => validateMessage(s, { topicId: 'product', values: ok, file, consented: true });
    expect(v({ name: 'a.pdf', size: MAX_FILE, type: 'application/pdf' })).toEqual({});
    expect(v({ name: 'a.jpg', size: MAX_FILE + 1, type: 'image/jpeg' })).toEqual({ file: 'fileSize' });
    expect(v({ name: 'a.exe', size: 10, type: 'application/x-msdownload' })).toEqual({ file: 'fileType' });
    expect(v({ name: 'a.exe', size: 10, type: 'image/png' })).toEqual({ file: 'fileType' });
  });
  it('a list field accepts only its options', () => {
    const sel: CfSettings = { ...s, fields: [...s.fields, { id: 'f7', kind: 'select', label: { ar: 'المقاس', en: 'Size' }, required: true, options: [{ ar: 'صغير', en: 'Small' }, { ar: 'كبير', en: 'Large' }] }] };
    expect(validateMessage(sel, { topicId: 'product', values: { ...ok, f7: 'وسط' }, file: null, consented: true })).toEqual({ f7: 'option' });
    expect(validateMessage(sel, { topicId: 'product', values: { ...ok, f7: 'Large' }, file: null, consented: true })).toEqual({});
  });
});

describe('contact form: spam guard', () => {
  const t0 = 1_000_000;
  it('honeypot, too fast, and the hourly limit per session', () => {
    expect(spamCheck(s, { honeypot: '', startedAt: t0, now: t0 + 5000, sent: [] })).toBeNull();
    expect(spamCheck(s, { honeypot: 'http://spam', startedAt: t0, now: t0 + 5000, sent: [] })).toBe('honeypot');
    expect(spamCheck(s, { honeypot: '', startedAt: t0, now: t0 + 1500, sent: [] })).toBe('tooFast');
    expect(spamCheck(s, { honeypot: '', startedAt: t0, now: t0 + 5000, sent: [t0, t0 + 1, t0 + 2] })).toBe('rate');
    expect(spamCheck(s, { honeypot: '', startedAt: t0, now: t0 + 3_700_000, sent: [t0, t0 + 1, t0 + 2] })).toBeNull();
  });
});

describe('contact form: order matching and the inbox case', () => {
  const orders = allOrders();
  const customers = customerFixtures();
  it('links the order only when the mobile matches the order’s customer', () => {
    expect(matchOrder(orders, customers, '#10482', '+966 50 000 1001')?.ref).toBe('10482');
    expect(matchOrder(orders, customers, '١٠٤٨٢', '٠٥٠٠٠٠١٠٠١')?.ref).toBe('10482');
    expect(matchOrder(orders, customers, '10482', '0559999999')).toBeNull();
    expect(matchOrder(orders, customers, '99999', '0500001001')).toBeNull();
    expect(matchOrder(orders.map((o) => (o.ref === '10481' ? { ...o, contact: { phone: '+966 55 123 4567' } } : o)), customers, '10481', '0551234567')?.ref).toBe('10481');
  });
  it('opens a case of the topic’s type, linked, assigned, with the fields as text; a mismatch is noted, not linked', () => {
    const list = caseFixtures(0);
    const topic = { ...s.topics[0], assignee: 'سارة' };
    const o = matchOrder(orders, customers, '10482', '0500001001');
    const c = contactCase(list, { s, topic, values: { ...ok, email: 'sara@example.test' }, file: { name: 'photo.jpg', size: 20480, type: 'image/jpeg' }, order: o, lang: 'ar' }, 5);
    expect(c.id).not.toBe(list[0].id);
    expect([c.type, c.orderRef, c.assignee, c.status, c.source, isContact(c)]).toEqual(['question', '10482', 'سارة', 'new', 'store', true]);
    expect(c.messages[0].text).toBe('الاسم: سارة\nرقم الجوال: +966500001001\nالبريد الإلكتروني: sara@example.test\nرقم الطلب: #10482\nمرفق (صورة أو PDF): photo.jpg (20 KB)\n\nأين وصل طلبي؟');
    expect(c.notes).toEqual([]);
    const miss = contactCase(list, { s, topic, values: { ...ok, mobile: '0559999999' }, file: null, order: null, lang: 'ar' }, 5);
    expect(miss.orderRef).toBeUndefined();
    expect(miss.notes[0].text).toContain('#10482');
    expect(messageText(s, { name: 'A', mobile: '0551234567', message: 'hello there' }, null, 'en')).toBe('Name: A\nMobile number: +966551234567\n\nhello there');
  });
  it('results count real contact cases only', () => {
    const base = caseFixtures(0);
    const a = contactCase(base, { s, topic: s.topics[0], values: ok, file: null, order: null, lang: 'ar' }, 1000);
    const b = { ...contactCase([a, ...base], { s, topic: s.topics[2], values: ok, file: null, order: matchOrder(orders, customers, '10482', '0500001001'), lang: 'ar' }, 1000), status: 'resolved' as const };
    expect(cfStats([b, a, ...base], 2000)).toEqual({ total: 2, week: 2, open: 1, linked: 1, byTopic: { order: 1, product: 1 } });
  });
});
