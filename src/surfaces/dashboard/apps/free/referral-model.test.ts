import { describe, expect, it } from 'vitest';
import { REF_DEFAULTS, codeFor, friendCoupon, isSelf, refErrors, refResults, referralRows, syncReferrals } from './referral-model';
import { allOrders, type Order } from '../../../merchant/domain';
import { customerFixtures } from '../../../merchant/workspace';
import { addDays, walletBalance } from '../../../merchant/wallet';

const TODAY = '2026-11-24';
const cs = customerFixtures();
const base = allOrders().find((o) => o.ship === 'delivered' && !o.cancelled && o.pay !== 'failed')!;
const refr = { customerId: 'C-1001', code: 'FABCDE', at: TODAY };
const order = (ref: string, x: Partial<Order>): Order => ({ ...base, ref, coupon: 'FABCDE', customerId: 'C-1002', customer: cs[1].name, refunds: [], hoursAgo: 24 * 30, ...x });

describe('refer a friend', () => {
  it('validates the offer and needs the wallet on', () => {
    expect(refErrors(REF_DEFAULTS, true)).toEqual([]);
    expect(refErrors({ ...REF_DEFAULTS, friendPct: 0, reward: 10 }, false)).toEqual(['pct', 'reward', 'walletOff']);
  });
  it('gives each customer a unique code and the friend a once-per-customer coupon', () => {
    const a = codeFor('C-1001', []);
    expect(a).toMatch(/^F[0-9A-Z]{5}$/);
    expect(codeFor('C-1001', [a])).not.toBe(a);
    expect(friendCoupon(a, REF_DEFAULTS, TODAY)).toMatchObject({ code: a, value: 10, limitPerCustomer: 1, origin: 'referral', minSpend: 10_000 });
  });
  it('blocks self-referral by record, mobile or email', () => {
    expect(isSelf(cs[0], { customerId: 'C-1001' })).toBe(true);
    expect(isSelf(cs[0], { phone: '٠٥٠٠٠٠١٠٠١' })).toBe(true);
    expect(isSelf(cs[0], { email: 'CUSTOMER1001@example.test ' })).toBe(true);
    expect(isSelf(cs[0], { customerId: 'C-1002', phone: '0500001002' })).toBe(false);
  });
  it('credits the referrer once, only after delivery and the return window', () => {
    const orders = [
      order('90001', {}),
      order('90002', { ship: 'transit' }),
      order('90003', { hoursAgo: 24 * 3 }),
      order('90004', { customerId: 'C-1001', customer: cs[0].name }),
      order('90005', { cancelled: { at: 0, by: 'x', role: 'x', reason: 'x' } }),
    ];
    const rows = referralRows([refr], orders, cs, [], REF_DEFAULTS, 14, TODAY);
    expect(Object.fromEntries(rows.map((r) => [r.orderRef, r.state]))).toEqual({ 90001: 'due', 90002: 'waiting', 90003: 'window', 90004: 'self', 90005: 'void' });
    expect(rows.find((r) => r.orderRef === '90003')!.dueOn).toBe(addDays(addDays(TODAY, -3), 14));
    const s = syncReferrals([], rows, REF_DEFAULTS, TODAY, 'Referral');
    expect(s.credited.map((r) => r.orderRef)).toEqual(['90001']);
    expect(walletBalance(s.ledger, 'C-1001')).toBe(2_000);
    expect(s.ledger[0]).toMatchObject({ id: 'WF-90001', kind: 'credit', expires: addDays(TODAY, 90) });
    const again = referralRows([refr], orders, cs, s.ledger, REF_DEFAULTS, 14, TODAY);
    expect(syncReferrals(s.ledger, again, REF_DEFAULTS, TODAY, 'Referral').ledger).toBe(s.ledger);
    expect(refResults(again, s.ledger)).toMatchObject({ orders: 3, rewards: 2_000, blocked: 1, pending: 2 });
  });
  it('stops at the most rewards per referrer', () => {
    const orders = [order('90011', {}), order('90012', {})];
    const s = syncReferrals([], referralRows([refr], orders, cs, [], { ...REF_DEFAULTS, maxRewards: 1 }, 14, TODAY), { ...REF_DEFAULTS, maxRewards: 1 }, TODAY, 'R');
    expect(s.credited).toHaveLength(1);
    expect(referralRows([refr], orders, cs, s.ledger, { ...REF_DEFAULTS, maxRewards: 1 }, 14, TODAY).map((r) => r.state).sort()).toEqual(['capped', 'credited']);
  });
});
