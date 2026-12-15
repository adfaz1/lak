import { describe, expect, it } from 'vitest';
import { allOrders } from '../../merchant/domain';
import { historyFixtures, initialLevels } from '../../merchant/inventory';
import { productFixtures, skusOf } from '../../merchant/catalog';
import { financeFixtures } from '../../merchant/finance';
import { appFixtures, domainFixture, providerFixtures } from '../../merchant/workspace';
import { automationFixtures, reviewFixtures, runFixtures } from '../../merchant/growth';
import { canWork, emptyQueueState, markDone, snooze, workQueue } from './model';
import { feed, isUnread, markSeen, parseTab, reviewItem, tabOf } from './notify';

const orders = allOrders();
const levels = initialLevels(productFixtures().filter((p) => p.type !== 'digital').flatMap(skusOf));
const fin = financeFixtures(orders);
const q = workQueue({ orders, levels, history: historyFixtures(), payouts: fin.payouts, txs: fin.txs, apps: appFixtures(), providers: providerFixtures(), domain: domainFixture(), runs: runFixtures(), automations: automationFixtures() });
const reviews = reviewFixtures();
const rv = reviewItem(reviews)!;
const items = [...q, rv];
const NOW = Date.UTC(2026, 11, 15, 9);

describe('notification tabs', () => {
  it('puts each queue source in the tab a merchant expects', () => {
    const tab = (id: string) => tabOf(items.find((x) => x.id === id)!);
    expect(tab('orders-late')).toBe('orders');
    expect(tab('orders-fulfil')).toBe('orders');
    expect(tab('orders-payfail')).toBe('payments');
    expect(tab('reviews-pending')).toBe('reviews');
    expect(tabOf(items.find((x) => x.kind === 'stock')!)).toBe('stock');
    expect(tabOf(items.find((x) => x.kind === 'automation')!)).toBe('messages');
    expect(tabOf(items.find((x) => x.kind === 'integration' && x.facts.what === 'app')!)).toBe('system');
  });
  it('never drops an unknown source', () => {
    expect(tabOf({ ...rv, id: 'something-new' })).toBe('system');
    expect(parseTab('stock')).toBe('stock');
    expect(parseTab('bogus')).toBe('all');
  });
});

describe('pending reviews', () => {
  it('counts only pending reviews and questions, from the reviews store', () => {
    const pending = reviews.filter((r) => r.status === 'pending');
    expect(rv.facts.titleEn).toContain(String(pending.length));
    expect(rv.action).toEqual({ section: 'marketing', path: 'reviews', query: { view: 'pending' } });
    expect(rv.fingerprint).toBe(pending.map((r) => r.id).join(','));
  });
  it('is absent when nothing waits, and follows the marketing permission', () => {
    expect(reviewItem(reviews.map((r) => ({ ...r, status: 'published' as const })))).toBeNull();
    expect(canWork('owner', rv)).toBe(true);
    expect(canWork('marketing', rv)).toBe(true);
    expect(canWork('fulfilment', rv)).toBe(false);
  });
  it('flags low ratings as more urgent', () => {
    const one = reviews.filter((r) => r.status === 'pending' && (r.rating ?? 5) > 2);
    expect(reviewItem(one)!.severity).toBe(1);
    expect(rv.severity).toBe(2);
  });
});

describe('feed, unread and actions', () => {
  it('counts every open item as unread until the bell is opened', () => {
    const f = feed(items, emptyQueueState(), {}, NOW);
    expect(f.open.length).toBe(items.length);
    expect(f.unread).toBe(items.length);
    expect(f.count.all).toBe(Object.entries(f.count).filter(([k]) => k !== 'all').reduce((s, [, v]) => s + v, 0));
    const seen = markSeen(f.open);
    expect(feed(items, emptyQueueState(), seen, NOW).unread).toBe(0);
  });
  it('a changed situation is unread again', () => {
    const seen = markSeen(items);
    const changed = items.map((x) => (x.id === 'reviews-pending' ? { ...x, fingerprint: `${x.fingerprint},RV-200` } : x));
    expect(feed(changed, emptyQueueState(), seen, NOW).unread).toBe(1);
    expect(isUnread(seen, changed.find((x) => x.id === 'reviews-pending')!)).toBe(true);
  });
  it('«تم» and «أجّل» share the work-centre state and leave the feed', () => {
    let st = markDone(emptyQueueState(), rv, 'نورة', NOW);
    st = snooze(st, items[0], NOW + 3600000, 'نورة', NOW);
    const f = feed(items, st, {}, NOW);
    expect(f.open.find((x) => x.id === rv.id)).toBeUndefined();
    expect(f.snoozed.map((x) => x.id)).toEqual([items[0].id]);
    expect(st.log.map((r) => r.act)).toEqual(['snooze', 'done']);
    // The snooze ends: the item is back and unread.
    const later = feed(items, st, markSeen(f.open), NOW + 3600001);
    expect(later.open.find((x) => x.id === items[0].id)).toBeDefined();
    expect(later.unread).toBe(1);
  });
  it('an empty store has an empty feed', () => {
    const f = feed([], emptyQueueState(), {}, NOW);
    expect(f).toMatchObject({ unread: 0, open: [], count: { all: 0 } });
  });
});
