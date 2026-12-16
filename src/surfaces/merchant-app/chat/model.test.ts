import { describe, expect, it } from 'vitest';
import { caseFixtures, sla } from '../../merchant/inbox';
import { sortCases } from '../../dashboard/inbox/model';
import { bucketCases, bucketCounts, bucketOf, readBucket, replyChannel } from './model';

const now = Date.parse('2026-11-24T12:00:00+03:00');
const cases = caseFixtures(now);

describe('chat buckets', () => {
  it('maps statuses to buckets', () => {
    expect(bucketOf({ ...cases[0], status: 'new' })).toBe('reply');
    expect(bucketOf({ ...cases[0], status: 'us' })).toBe('reply');
    expect(bucketOf({ ...cases[0], status: 'customer' })).toBe('waiting');
    expect(bucketOf({ ...cases[0], status: 'carrier' })).toBe('waiting');
    expect(bucketOf({ ...cases[0], status: 'resolved' })).toBe('resolved');
    expect(readBucket('nope')).toBe('reply');
  });
  it('counts add up to all cases', () => {
    const c = bucketCounts(cases);
    expect(c.reply + c.waiting + c.resolved).toBe(cases.length);
  });
  it('orders waiting-on-us by the dashboard «due» sort, breached first', () => {
    const rows = bucketCases(cases, 'reply', now);
    const dash = sortCases(cases.filter((c) => c.status === 'new' || c.status === 'us'), 'due', now);
    expect(rows.map((c) => c.id)).toEqual(dash.map((c) => c.id));
    const left = rows.map((c) => sla(c, now).leftMs ?? Infinity);
    expect([...left].sort((a, b) => a - b)).toEqual(left);
  });
});

describe('reply channel', () => {
  it('uses the channel the customer last wrote on, else SMS; questions without order go to the product page', () => {
    const wa = cases.find((c) => c.id === 'CS-2043')!;
    expect(replyChannel(wa)).toBe('whatsapp');
    expect(replyChannel(cases.find((c) => c.id === 'CS-2048')!)).toBe('sms');
    expect(replyChannel(wa, 'email')).toBe('email');
    expect(replyChannel({ ...wa, type: 'question', orderRef: undefined }, 'email')).toBe('store');
  });
});
