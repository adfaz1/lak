import { describe, expect, it } from 'vitest';
import { ASK_DEFAULTS, answerErrors, askErrors, askResults, fillAsk, reviewable, reviewsFrom, rewardCoupon, type ReviewAsk } from './reviewask-model';
import { afterBlock, afterPlan, afterToken } from './after-delivery';
import { allOrders } from '../../../merchant/domain';
import { customerFixtures } from '../../../merchant/workspace';
import { addDays } from '../../../merchant/wallet';

const TODAY = '2026-11-24';
const orders = allOrders();
const cs = customerFixtures();
const ask: ReviewAsk = { token: 'RE10477ABCD', orderRef: '10477', customerId: 'C-1001', channel: 'email', at: 0, status: 'sent' };

describe('review requests', () => {
  it('validates the message and reward (wallet needs the wallet on)', () => {
    expect(askErrors(ASK_DEFAULTS, true)).toEqual([]);
    expect(askErrors({ ...ASK_DEFAULTS, text: { ar: 'بدون رابط', en: 'Hi {name} {link}' } }, true)).toEqual(['link', 'vars']);
    expect(askErrors({ ...ASK_DEFAULTS, reward: { ...ASK_DEFAULTS.reward, kind: 'wallet', amount: 50 } }, false)).toEqual(['amount', 'walletOff']);
    expect(askErrors({ ...ASK_DEFAULTS, reward: { ...ASK_DEFAULTS.reward, kind: 'coupon', pct: 80 } }, true)).toEqual(['pct']);
    expect(fillAsk(ASK_DEFAULTS.text.en, { customer: 'Sara', store: 'S', order: '#1', link: 'L' })).toContain('Hi Sara');
  });
  it('asks delivered orders only after the delay, once, and not cancelled ones', () => {
    const delivered = orders.filter((o) => o.ship === 'delivered' && !o.cancelled && o.pay !== 'failed');
    expect(delivered.length).toBeGreaterThan(0);
    const o = delivered[0];
    const plan = afterPlan(orders, cs, new Set(), 0, TODAY);
    expect(plan.due.every((x) => x.ship === 'delivered')).toBe(true);
    expect(afterBlock(o, cs, new Set([o.ref]), 0, TODAY)).toBe('done');
    expect(afterBlock(o, cs, new Set(), 400, TODAY)).toBe('early');
    expect(afterBlock({ ...o, cancelled: { at: 0, by: 'x', role: 'x', reason: 'x' } }, cs, new Set(), 0, TODAY)).toBe('cancelled');
    expect(afterBlock({ ...o, ship: 'transit' }, cs, new Set(), 0, TODAY)).toBe('notDelivered');
    expect(afterBlock({ ...o, hoursAgo: 24 * 90 }, cs, new Set(), 0, TODAY)).toBe('tooOld');
    expect(afterToken('reviewask', '10477', 1)).toBe(afterToken('reviewask', '10477', 1));
  });
  it('turns an answer into verified pending reviews, one per product', () => {
    expect(answerErrors({ ratings: {}, text: '' }, ask)).toEqual(['rating']);
    expect(answerErrors({ ratings: { p1: 4 }, text: 'ok' }, ask)).toEqual(['text']);
    expect(answerErrors({ ratings: { p1: 4 }, text: '' }, { ...ask, answeredAt: 1 })).toEqual(['done']);
    const rv = reviewsFrom(ask, { ratings: { p1: 5, p2: 2 }, text: 'جميل' }, { ar: 'سارة', en: 'Sara' }, [{ id: 'RV-118', kind: 'review' } as never, { id: 'QA-300', kind: 'question' } as never], TODAY);
    expect(rv.map((r) => [r.id, r.productId, r.rating, r.status, r.verified])).toEqual([['RV-119', 'p1', 5, 'pending', true], ['RV-120', 'p2', 2, 'pending', true]]);
  });
  it('lists each product once and makes a single-use reward coupon', () => {
    const o = { ...orders[0], items: [{ name: { ar: 'أ', en: 'A' }, qty: 1, unit: 100, sku: 'X-1' }, { name: { ar: 'أ', en: 'A' }, qty: 1, unit: 100, sku: 'X-2' }, { name: { ar: 'ب', en: 'B' }, qty: 1, unit: 0, sku: 'Y' }] };
    expect(reviewable(o, (s) => (s.startsWith('X') ? 'p1' : 'p2'))).toEqual([{ productId: 'p1', name: { ar: 'أ', en: 'A' } }]);
    const c = rewardCoupon(ask, { ...ASK_DEFAULTS, reward: { kind: 'coupon', amount: 0, pct: 15, validDays: 30 } }, [], TODAY);
    expect(c).toMatchObject({ type: 'percent', value: 15, limitTotal: 1, limitPerCustomer: 1, origin: 'review', ends: addDays(TODAY, 30) });
    expect(rewardCoupon(ask, ASK_DEFAULTS, [c.code], TODAY).code).not.toBe(c.code);
  });
  it('reports answer rate, average rating and rewards', () => {
    const r = askResults([{ ...ask, answeredAt: 1, rating: 4, reward: { kind: 'wallet', ref: 'x', amount: 1000 } }, { ...ask, token: 'b' }, { ...ask, token: 'c', status: 'failed' }]);
    expect(r).toMatchObject({ sent: 2, failed: 1, answered: 1, rate: 50, avg: 4, rewards: 1000 });
  });
});

describe('after-delivery sending', () => {
  it('records one message per due order, skipped without an address', async () => {
    const { afterSend } = await import('./after-delivery');
    const due = afterPlan(orders, cs, new Set(), 0, TODAY).due.slice(0, 3);
    const recs = afterSend('reviewask', due, cs, 'email', 5);
    expect(recs.map((r) => r.orderRef)).toEqual(due.map((o) => o.ref));
    expect(recs.every((r) => r.status === 'sent' || r.status === 'failed')).toBe(true);
    const noMail = cs.map((c) => ({ ...c, email: '' }));
    const r2 = afterSend('nps', due.map((o) => ({ ...o, contact: undefined })), noMail, 'email', 5);
    expect(r2.every((r) => r.status === 'skipped' && r.reason === 'noContact')).toBe(true);
  });
});
