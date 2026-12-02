import { describe, expect, it } from 'vitest';
import { BADGE_DEFAULTS, badgeFor, badgeProblems, bestSellers, stampNew, unitsSold } from './badges-model';
import type { Order } from '../../../merchant/domain';

const today = '2026-12-02';
const now = Date.parse('2026-12-02T09:00:00Z');
describe('badges', () => {
  it('validates', () => {
    expect(badgeProblems(BADGE_DEFAULTS, today)).toEqual([]);
    expect(badgeProblems({ ...BADGE_DEFAULTS, on: { low: false, best: false, new: false, sale: false } }, today)).toContain('nothing');
    expect(badgeProblems({ ...BADGE_DEFAULTS, added: { p1: '2027-01-01' } }, today)).toContain('date');
    expect(badgeProblems({ ...BADGE_DEFAULTS, lowAt: 0 }, today)).toContain('lowAt');
  });
  it('never calls products that existed at install new; dates products seen later', () => {
    const first = stampNew(BADGE_DEFAULTS, ['p1', 'p2'], today)!;
    expect(first).toEqual({ added: {}, known: ['p1', 'p2'] });
    expect(stampNew(first, ['p1', 'p2'], today)).toBeNull();
    expect(stampNew(first, ['p1', 'p2', 'p3'], today)).toEqual({ known: ['p1', 'p2'], added: { p3: today } });
  });
  it('ranks best sellers by real paid units in the window', () => {
    const o = (sku: string, qty: number, hoursAgo: number, extra: Partial<Order> = {}) => ({ pay: 'paid', hoursAgo, items: [{ sku, qty, unit: 100 }], ...extra }) as unknown as Order;
    const map = new Map([['A', 'p1'], ['B', 'p2'], ['C', 'p3']]);
    const units = unitsSold([o('A', 3, 2), o('B', 5, 2, { pay: 'failed' }), o('B', 2, 24), o('C', 9, 24 * 40), o('C', 1, 1)], map, 30, now);
    expect([...units]).toEqual([['p1', 3], ['p2', 2], ['p3', 1]]);
    expect(bestSellers(units, 3, 2)).toEqual(['p1', 'p2']);
    expect(bestSellers(units, 1, 1)).toEqual(['p1']);
  });
  it('gives one honest badge in a fixed order', () => {
    const s = { ...BADGE_DEFAULTS, added: { p2: '2026-11-25', p3: '2026-10-01' } };
    const p = (id: string, stock: number, compareAt?: number) => ({ id, compareAt, variants: [{ price: 100, stock }] });
    expect(badgeFor(p('p1', 2), s, [], today)).toBe('low');
    expect(badgeFor(p('p1', 0), s, [], today)).toBeNull();
    expect(badgeFor(p('p1', Number.POSITIVE_INFINITY), s, [], today)).toBeNull();
    expect(badgeFor(p('p1', 10), s, ['p1'], today)).toBe('best');
    expect(badgeFor(p('p2', 10), s, [], today)).toBe('new');
    expect(badgeFor(p('p3', 10), s, [], today)).toBeNull();
    expect(badgeFor(p('p3', 10, 150), s, [], today)).toBe('sale');
    expect(badgeFor(p('p3', 10, 150), { ...s, on: { ...s.on, sale: false } }, [], today)).toBeNull();
  });
});
