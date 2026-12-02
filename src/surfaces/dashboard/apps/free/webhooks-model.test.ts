import { describe, expect, it } from 'vitest';
import { customerEvents, hmacHex, nextRetry, orderEvents, productEvents, sampleEvent, sign, urlError, withAttempt, type Delivery } from './webhooks-model';
import { allOrders, type Order } from '../../../merchant/domain';
import { productFixtures } from '../../../merchant/catalog';
import { customerFixtures } from '../../../merchant/workspace';

describe('webhooks', () => {
  it('accepts only public https endpoints', () => {
    expect(urlError('https://api.example.com/hooks', [])).toBeNull();
    expect(urlError('http://api.example.com', [])).toBe('https');
    expect(urlError('https://localhost:3000/x', [])).toBe('private');
    expect(urlError('https://192.168.1.4/x', [])).toBe('private');
    expect(urlError('https://10.0.0.1/x', [])).toBe('private');
    expect(urlError('https://intranet/x', [])).toBe('private');
    expect(urlError('https://user:pw@example.com', [])).toBe('format');
    expect(urlError('not a url', [])).toBe('format');
    expect(urlError(' ', [])).toBe('empty');
    expect(urlError('https://a.com/x', [{ id: 'WH-1', url: 'https://a.com/x', events: [], secret: '', active: true, createdAt: '', by: '', note: '' }])).toBe('taken');
  });
  it('turns order-book changes into events', () => {
    const before = allOrders().slice(0, 3);
    const created = { ...before[0], ref: 'NEW-1' } as Order;
    const cancelled = { ...before[1], cancelled: { at: 1, by: 'x', role: 'owner', reason: 'r' } } as Order;
    const types = orderEvents(before, [before[0], cancelled, before[2], created]).map((e) => e.type);
    expect(types).toContain('order.created');
    expect(types).toContain('order.cancelled');
    expect(orderEvents(before, before)).toEqual([]);
    const refunded = { ...before[2], refunds: [...before[2].refunds, { id: 'RF-9', amount: 500, qty: [], shipping: 0, restock: [], loc: 'ryd', reason: 'x', status: 'pending' as const }] };
    expect(orderEvents(before, [before[0], before[1], refunded]).map((e) => e.type)).toEqual(['refund.created']);
  });
  it('turns product edits and new customers into events', () => {
    const ps = productFixtures();
    expect(productEvents(ps, ps.map((p, i) => (i === 0 ? { ...p, version: p.version + 1 } : p))).map((e) => e.key)).toEqual(['p1']);
    const cs = customerFixtures();
    expect(customerEvents(cs, [...cs, { ...cs[0], id: 'C-9999' }]).map((e) => e.key)).toEqual(['C-9999']);
  });
  it('builds samples from real records', () => {
    const e = sampleEvent('order.created', allOrders(), productFixtures(), customerFixtures(), 0)!;
    expect((e.data as { ref: string }).ref).toBeTruthy();
    expect(sampleEvent('order.cancelled', [], [], [], 0)).toBeNull();
  });
  it('signs timestamp.body with HMAC-SHA256', async () => {
    // RFC 4231 test case 2
    expect(await hmacHex('Jefe', 'what do ya want for nothing?')).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
    expect(await sign('k', 17, 'b')).toBe(await hmacHex('k', '17.b'));
  });
  it('tracks attempts and backs off up to three automatic retries', () => {
    let d: Delivery = { id: 'd', endpoint: 'WH-1', eventId: 'e', type: 'order.created', at: '', body: '', status: 'failed', attempts: [] };
    d = withAttempt(d, { at: '2026-12-02T00:00:00.000Z', code: 500, ms: 1, by: 'auto' });
    expect(nextRetry(d)).toBe(Date.parse('2026-12-02T00:01:00.000Z'));
    d = withAttempt(withAttempt(withAttempt(d, { at: '2026-12-02T00:01:00.000Z', code: 500, ms: 1, by: 'auto' }), { at: '2026-12-02T00:06:00.000Z', code: 503, ms: 1, by: 'auto' }), { at: '2026-12-02T00:36:00.000Z', code: 500, ms: 1, by: 'auto' });
    expect(nextRetry(d)).toBeNull();
    expect(withAttempt(d, { at: '', code: 200, ms: 1, by: 'me' }).status).toBe('delivered');
  });
});
