import { describe, expect, it } from 'vitest';
import { FRAUD_DEFAULTS, fraudProblems, fraudStats, mobileKey, parseBlocked, screen } from './fraud-model';
import type { Order } from '../../../merchant/domain';
import type { Customer } from '../../../merchant/workspace';

const now = 1_800_000_000_000;
const o = (ref: string, p: Partial<Order> = {}) => ({ ref, customer: { ar: 'x', en: 'x' }, city: { ar: 'الرياض', en: 'Riyadh' }, hoursAgo: 0, placedAt: now, fee: 0, items: [{ name: { ar: 'x', en: 'x' }, qty: 1, unit: 10000, sku: 'A' }], contact: { phone: '+966 50 123 4567' }, ...p }) as unknown as Order;
const cust = [{ id: 'C-1', city: { ar: 'جدة', en: 'Jeddah' } }, { id: 'C-2', city: { ar: '', en: '' } }] as Customer[];

describe('suspicious order filter', () => {
  it('reads Saudi mobiles in common forms', () => {
    expect(mobileKey('0501234567')).toBe('501234567');
    expect(mobileKey('+966 50 123 4567')).toBe('501234567');
    expect(mobileKey('٠٥٠١٢٣٤٥٦٧')).toBe('501234567');
    expect(mobileKey('0101234567')).toBeNull();
    expect(mobileKey('12345')).toBeNull();
  });
  it('validates lists and rules', () => {
    expect(fraudProblems(FRAUD_DEFAULTS)).toEqual([]);
    expect(fraudProblems({ ...FRAUD_DEFAULTS, blockedPhones: '0501234567\nabc', blockedEmails: 'a@b.co\nnope' })).toEqual(['phones', 'emails']);
    expect(fraudProblems({ ...FRAUD_DEFAULTS, repeat: false, codOver: false, city: false })).toEqual(['nothing']);
    expect(fraudProblems({ ...FRAUD_DEFAULTS, repeatN: 1 })).toEqual(['repeatN']);
    expect(parseBlocked({ blockedPhones: '0501234567, 0559999999', blockedEmails: 'A@B.co' })).toMatchObject({ phones: ['501234567', '559999999'], emails: ['a@b.co'] });
  });
  it('flags repeat orders from one mobile within the window', () => {
    const book = [o('1', { placedAt: now - 2 * 3_600_000 }), o('2', { placedAt: now - 30 * 3_600_000 }), o('3', { placedAt: now - 3_600_000, contact: { phone: '0559999999' } })];
    expect(screen(o('9'), { ...FRAUD_DEFAULTS, repeatN: 2 }, { orders: book, customers: [], now })).toEqual(['repeat']);
    expect(screen(o('9'), { ...FRAUD_DEFAULTS, repeatN: 3 }, { orders: book, customers: [], now })).toEqual([]);
  });
  it('flags COD above the amount, blocked contacts and a different city', () => {
    const cod = o('9', { payment: { method: 'cod', state: 'cod_due' }, items: [{ name: { ar: 'x', en: 'x' }, qty: 1, unit: 200000, sku: 'A' }] });
    expect(screen(cod, FRAUD_DEFAULTS, { orders: [], customers: [], now })).toEqual(['cod']);
    const s = { ...FRAUD_DEFAULTS, blockedPhones: '0501234567', blockedEmails: 'bad@x.co' };
    expect(screen(o('9', { contact: { phone: '+966 50 123 4567', email: 'BAD@x.co' } }), s, { orders: [], customers: [], now })).toEqual(['phone', 'email']);
    expect(screen(o('9', { customerId: 'C-1', address: { line: '', city: { ar: 'الرياض، حي الملقا', en: 'Riyadh, Al Malqa' } } }), FRAUD_DEFAULTS, { orders: [], customers: cust, now })).toEqual(['city']);
    expect(screen(o('9', { customerId: 'C-1', address: { line: '', city: { ar: 'جدة، الروضة', en: 'Jeddah, Al Rawdah' } } }), FRAUD_DEFAULTS, { orders: [], customers: cust, now })).toEqual([]);
    expect(screen(o('9', { customerId: 'C-2' }), FRAUD_DEFAULTS, { orders: [], customers: cust, now })).toEqual([]);
  });
  it('summarises outcomes', () => {
    const s = fraudStats([{ reasons: ['cod', 'city'], state: 'held', at: 1 }, { reasons: ['cod'], state: 'released', at: 1 }]);
    expect(s).toMatchObject({ flagged: 2, held: 1, released: 1, cancelled: 0 });
    expect(s.byReason.cod).toBe(2);
  });
});
