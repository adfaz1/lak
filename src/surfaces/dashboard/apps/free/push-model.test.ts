import { describe, expect, it } from 'vitest';
import { PUSH_DEFAULTS, alertText, composeProblems, dueAlerts, matchAudience, mayPrompt, pushProblems, selectAudience, sentToday, type PushSend, type PushSubscriber } from './push-model';

const M = 60_000, D = 86_400_000;
const NOW = Date.parse('2026-12-15T12:00:00Z');
const sub = (id: string, p: Partial<PushSubscriber> = {}): PushSubscriber => ({ id, at: 0, permission: 'granted', pages: 1, viewed: [], bag: { lines: 0, value: 0, changedAt: 0 }, lang: 'ar', consent: true, ...p });
const send = (p: Partial<PushSend>): PushSend => ({ id: 'x', at: NOW, kind: 'campaign', title: 't', body: 'b', link: '/', audience: { kind: 'all' }, deliveries: [], skippedCap: 0, clicks: 0, by: 'me', ...p });

describe('push settings and prompt', () => {
  it('validates', () => {
    expect(pushProblems(PUSH_DEFAULTS)).toEqual([]);
    expect(pushProblems({ ...PUSH_DEFAULTS, promptPages: 0, promptSec: 2, dailyCap: 11, minDropPct: 0 })).toEqual(['pages', 'sec', 'cap', 'drop']);
  });
  it('asks only after engagement, never after an answer, not soon after «Later»', () => {
    const v = { permission: 'default' as const, subscribed: false, pages: 1, seconds: 3, now: NOW };
    expect(mayPrompt(PUSH_DEFAULTS, v)).toBe(false);
    expect(mayPrompt(PUSH_DEFAULTS, { ...v, pages: 2 })).toBe(true);
    expect(mayPrompt(PUSH_DEFAULTS, { ...v, seconds: 20 })).toBe(true);
    expect(mayPrompt(PUSH_DEFAULTS, { ...v, pages: 5, permission: 'denied' })).toBe(false);
    expect(mayPrompt(PUSH_DEFAULTS, { ...v, pages: 5, permission: 'unsupported' })).toBe(false);
    expect(mayPrompt(PUSH_DEFAULTS, { ...v, pages: 5, permission: 'granted' })).toBe(true);
    expect(mayPrompt(PUSH_DEFAULTS, { ...v, pages: 5, permission: 'granted', subscribed: true })).toBe(false);
    expect(mayPrompt(PUSH_DEFAULTS, { ...v, pages: 5, laterAt: NOW - 2 * D })).toBe(false);
    expect(mayPrompt(PUSH_DEFAULTS, { ...v, pages: 5, laterAt: NOW - 8 * D })).toBe(true);
  });
});

describe('compose limits', () => {
  const ok = { title: 'عرض', body: 'خصم اليوم', link: '/p/p1', image: '', audience: { kind: 'all' as const } };
  it('accepts a normal campaign', () => expect(composeProblems(ok)).toEqual([]));
  it('title ≤ 50, body ≤ 120, store link, https image', () => {
    expect(composeProblems({ ...ok, title: 'x'.repeat(51), body: '', link: 'https://x.com', image: 'http://a/b.png' })).toEqual(['title', 'body', 'link', 'image']);
    expect(composeProblems({ ...ok, audience: { kind: 'cart', idleMin: -1 } })).toEqual(['idle']);
  });
});

describe('audience', () => {
  const subs = [
    sub('a', { viewed: [{ pid: 'p1', at: 0, price: 100, inStock: true }] }),
    sub('b', { bag: { lines: 2, value: 5000, changedAt: NOW - 90 * M } }),
    sub('c', { bag: { lines: 1, value: 900, changedAt: NOW - 5 * M } }),
    sub('d', { bag: { lines: 1, value: 900, changedAt: NOW - 90 * M }, lastOrderAt: NOW - 10 * M }),
    sub('e', { permission: 'denied', viewed: [{ pid: 'p1', at: 0, price: 100, inStock: true }] }),
    sub('f', { removed: true }),
  ];
  it('all = granted and not removed', () => expect(matchAudience(subs, { kind: 'all' }, NOW).map((s) => s.id)).toEqual(['a', 'b', 'c', 'd']));
  it('viewed product X', () => expect(matchAudience(subs, { kind: 'viewed', pid: 'p1' }, NOW).map((s) => s.id)).toEqual(['a']));
  it('bag left for N minutes with no order since', () => {
    expect(matchAudience(subs, { kind: 'cart', idleMin: 60 }, NOW).map((s) => s.id)).toEqual(['b']);
    expect(matchAudience(subs, { kind: 'cart', idleMin: 0 }, NOW).map((s) => s.id)).toEqual(['b', 'c']);
  });
  it('the daily cap holds back subscribers already notified today', () => {
    const log = [send({ at: NOW - 60 * M, deliveries: [{ sub: 'a', real: true, status: 'shown' }] }), send({ at: NOW - 30 * M, deliveries: [{ sub: 'a', real: true, status: 'shown' }] }), send({ at: NOW - 2 * D, deliveries: [{ sub: 'b', real: false, status: 'simulated' }] })];
    expect(sentToday(log, 'a', NOW)).toBe(2);
    expect(sentToday(log, 'b', NOW)).toBe(0);
    const r = selectAudience(subs, { kind: 'all' }, log, 2, NOW);
    expect(r.to.map((s) => s.id)).toEqual(['b', 'c', 'd']);
    expect(r.skippedCap).toBe(1);
  });
  it('test sends and failed deliveries do not count against the cap', () => {
    const log = [send({ kind: 'test', deliveries: [{ sub: 'a', real: true, status: 'shown' }] }), send({ deliveries: [{ sub: 'a', real: true, status: 'failed' }] })];
    expect(sentToday(log, 'a', NOW)).toBe(0);
  });
});

describe('automatic alerts', () => {
  const name = { ar: 'شال', en: 'Stole' };
  it('back in stock for those who saw it out of stock, once per view', () => {
    const subs = [sub('a', { viewed: [{ pid: 'p1', at: 10, price: 9800, inStock: false }] }), sub('b', { viewed: [{ pid: 'p1', at: 10, price: 9800, inStock: true }] })];
    const due = dueAlerts(subs, [{ pid: 'p1', name, price: 9800, inStock: true }], [], PUSH_DEFAULTS);
    expect(due).toEqual([{ kind: 'backInStock', pid: 'p1', subs: ['a'], price: 9800 }]);
    const sent = send({ kind: 'backInStock', pid: 'p1', at: 20, deliveries: [{ sub: 'a', real: true, status: 'shown' }] });
    expect(dueAlerts(subs, [{ pid: 'p1', name, price: 9800, inStock: true }], [sent], PUSH_DEFAULTS)).toEqual([]);
    expect(dueAlerts(subs, [{ pid: 'p1', name, price: 9800, inStock: false }], [], PUSH_DEFAULTS)).toEqual([]);
  });
  it('price drop needs the minimum % and is not repeated for the same or a higher price', () => {
    const subs = [sub('a', { viewed: [{ pid: 'p1', at: 10, price: 10000, inStock: true }] })];
    const p = (price: number) => [{ pid: 'p1', name, price, inStock: true }];
    expect(dueAlerts(subs, p(9500), [], PUSH_DEFAULTS)).toEqual([]);
    expect(dueAlerts(subs, p(9000), [], PUSH_DEFAULTS)).toEqual([{ kind: 'priceDrop', pid: 'p1', subs: ['a'], price: 9000, was: 10000 }]);
    const sent = send({ kind: 'priceDrop', pid: 'p1', price: 9000, at: 20, deliveries: [{ sub: 'a', real: true, status: 'shown' }] });
    expect(dueAlerts(subs, p(9000), [sent], PUSH_DEFAULTS)).toEqual([]);
    expect(dueAlerts(subs, p(8000), [sent], PUSH_DEFAULTS)).toHaveLength(1);
    expect(dueAlerts(subs, p(8000), [], { ...PUSH_DEFAULTS, autoPriceDrop: false })).toEqual([]);
  });
  it('alert text', () => {
    const t = alertText({ kind: 'priceDrop', pid: 'p1', subs: [], price: 9000, was: 10000 }, name, 'en', (v) => `SAR ${v / 100}`);
    expect(t).toEqual({ title: 'Price drop', body: '“Stole” is now SAR 90 (was SAR 100).', link: '/p/p1' });
  });
});
