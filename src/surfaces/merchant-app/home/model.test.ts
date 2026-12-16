import { describe, expect, it } from 'vitest';
import { allOrders, isToday, total, type Order } from '../../merchant/domain';
import { historyFixtures, initialLevels } from '../../merchant/inventory';
import { productFixtures, skusOf } from '../../merchant/catalog';
import { financeFixtures } from '../../merchant/finance';
import { appFixtures, domainFixture, providerFixtures } from '../../merchant/workspace';
import { automationFixtures, runFixtures } from '../../merchant/growth';
import { salesToday } from '../../dashboard/model/home';
import { collected } from '../../merchant/ops';
import { workQueue, type WorkItem } from '../../dashboard/work/model';
import type { MNotice } from '../pwa';
import {
  appTarget, byUrgency, canSeeMoney, change, filterNotices, freshNotice, installMode, liveFigures, markAllRead, markRead,
  newestFirst, noticeVisible, parseKind, sortNotices, todayCard, topToday,
} from './model';

const orders = allOrders();
const levels = initialLevels(productFixtures().filter((p) => p.type !== 'digital').flatMap(skusOf));
const fin = financeFixtures(orders);
const q = workQueue({ orders, levels, history: historyFixtures(), payouts: fin.payouts, txs: fin.txs, apps: appFixtures(), providers: providerFixtures(), domain: domainFixture(), runs: runFixtures(), automations: automationFixtures() });

describe('today card', () => {
  it('paid sales are money actually taken; cash on delivery not collected stays apart', () => {
    const c = todayCard(orders);
    const t = orders.filter(isToday);
    expect(c.today.sales).toBe(t.reduce((s, o) => s + collected(o), 0));
    expect(c.today.sales).toBeLessThanOrEqual(salesToday(orders));
    expect(c.today.orders).toBe(t.length);
    // QA H19: a new COD order of 184 raised paid sales before collection.
    const cod: Order = { ...orders[0], ref: '90010', hoursAgo: 0, pay: 'paid', cancelled: undefined, refunds: [], payment: { method: 'cod', state: 'cod_due' }, ship: 'none' };
    const after = todayCard([cod, ...orders]).today;
    expect(after.sales).toBe(c.today.sales);
    expect(after.aov).toBe(c.today.aov);
    expect(after.codDue).toBe(c.today.codDue + total(cod));
    const got = todayCard([{ ...cod, payment: { method: 'cod', state: 'cod_collected' } }, ...orders]).today;
    expect(got.sales).toBe(c.today.sales + total(cod));
  });
  it('yesterday is the 24 hours before today, measured the same way', () => {
    const c = todayCard(orders);
    const y = orders.filter((o) => o.hoursAgo >= 12 && o.hoursAgo < 36);
    expect(c.yesterday.orders).toBe(y.length);
    expect(c.yesterday.sales).toBe(y.reduce((s, o) => s + collected(o), 0));
  });
  it('a new order raises today’s figures at once', () => {
    const base = orders[0];
    const fresh: Order = { ...base, ref: '99999', hoursAgo: 0, pay: 'paid', placedAt: Date.now(), cancelled: undefined };
    const before = todayCard(orders).today; const after = todayCard([fresh, ...orders]).today;
    expect(after.orders).toBe(before.orders + 1);
    expect(after.sales).toBe(before.sales + total(fresh));
  });
  it('change: percentage, or null without a base', () => {
    expect(change(150, 100)).toBe(50);
    expect(change(50, 100)).toBe(-50);
    expect(change(10, 0)).toBeNull();
    expect(change(null, 5)).toBeNull();
  });
});

describe('money visibility', () => {
  it('fulfilment sees no money; owner, finance and marketing do', () => {
    expect(canSeeMoney('fulfilment')).toBe(false);
    expect(canSeeMoney('owner')).toBe(true);
    expect(canSeeMoney('finance')).toBe(true);
    expect(canSeeMoney('marketing')).toBe(true);
  });
  it('money notices are hidden from fulfilment', () => {
    const n = { kind: 'money' } as MNotice;
    expect(noticeVisible('fulfilment', n)).toBe(false);
    expect(noticeVisible('owner', n)).toBe(true);
    expect(noticeVisible('fulfilment', { kind: 'order' } as MNotice)).toBe(true);
  });
});

describe('live view', () => {
  it('newest first: session orders by time, then fixtures by age', () => {
    const a = { ...orders[0], ref: '90001', placedAt: 1000, hoursAgo: 0 };
    const b = { ...orders[0], ref: '90002', placedAt: 2000, hoursAgo: 0 };
    const list = newestFirst([...orders.slice(1, 4), a, b]);
    expect(list[0].ref).toBe('90002');
    expect(list[1].ref).toBe('90001');
  });
  it('top sellers skip zero-priced parts and failed or cancelled orders', () => {
    const o: Order = { ...orders[0], ref: '90003', hoursAgo: 0, pay: 'paid', cancelled: undefined, items: [{ name: { ar: 'س', en: 'X' }, qty: 5, unit: 1000, sku: 'ZZ-1' }, { name: { ar: 'جزء', en: 'Part' }, qty: 9, unit: 0, sku: 'ZZ-2' }] };
    const failed: Order = { ...o, ref: '90004', pay: 'failed' };
    const top = topToday([o, failed]);
    expect(top).toEqual([{ sku: 'ZZ-1', name: { ar: 'س', en: 'X' }, qty: 5, revenue: 5000 }]);
  });
  it('counts COD and unconfirmed orders of today', () => {
    const o: Order = { ...orders[0], ref: '90005', hoursAgo: 0, pay: 'paid', confirmed: false, cancelled: undefined, payment: { method: 'cod', state: 'cod_due' } };
    const before = liveFigures(orders); const after = liveFigures([o, ...orders]);
    expect(after.cod).toBe(before.cod + 1);
    expect(after.toConfirm).toBe(before.toConfirm + 1);
    expect(after.recent[0].ref).toBe('90005');
  });
});

describe('work items in the app', () => {
  it('groups by severity', () => {
    const g = byUrgency(q);
    expect(g.now.every((x) => x.severity === 3)).toBe(true);
    expect(g.today.every((x) => x.severity === 2)).toBe(true);
    expect(g.now.length + g.today.length + g.later.length).toBe(q.length);
  });
  it('orders open the app’s orders list with the same view', () => {
    const late = q.find((x) => x.kind === 'late')!;
    expect(appTarget(late)).toEqual({ href: '#/m/orders?view=late&sort=old', inApp: true });
  });
  it('stock opens the app’s stock screen for the SKU', () => {
    const s = q.find((x) => x.kind === 'stock')!;
    const t = appTarget(s);
    expect(t.inApp).toBe(true);
    expect(t.href).toBe(`#/m/stock?q=${encodeURIComponent(s.skus[0])}`);
  });
  it('payouts open money; customer cases open chat (one case → that chat)', () => {
    const p = { action: { section: 'finance', path: 'payouts/PO-1' }, skus: [], facts: {}, kind: 'settlement' } as unknown as WorkItem;
    expect(appTarget(p)).toEqual({ href: '#/m/money?payout=PO-1', inApp: true });
    const one = { action: { section: 'inbox', query: { view: 'breach' } }, skus: [], facts: { ids: 'CS-7' }, kind: 'settlement' } as unknown as WorkItem;
    expect(appTarget(one).href).toBe('#/m/chat/CS-7');
    const many = { ...one, facts: { ids: 'CS-7, CS-8' } } as unknown as WorkItem;
    expect(appTarget(many).href).toBe('#/m/chat?view=breach');
  });
  it('anything else opens the dashboard and says so', () => {
    const i = q.find((x) => x.kind === 'integration')!;
    const t = appTarget(i);
    expect(t.inApp).toBe(false);
    expect(t.href.startsWith('#/dashboard/')).toBe(true);
  });
});

const N = (id: string, at: number, read: boolean, kind: MNotice['kind'] = 'order'): MNotice => ({ id, at, read, kind, title: { ar: id, en: id }, body: { ar: '', en: '' }, href: '#/m' });
describe('notices', () => {
  const list = [N('a', 1, true), N('b', 2, false, 'cod'), N('c', 3, true, 'cod'), N('d', 4, false)];
  it('unread first, then newest', () => expect(sortNotices(list).map((n) => n.id)).toEqual(['d', 'b', 'c', 'a']));
  it('filters by kind and unread', () => {
    expect(filterNotices(list, 'cod').map((n) => n.id)).toEqual(['b', 'c']);
    expect(filterNotices(list, 'all', true).map((n) => n.id)).toEqual(['d', 'b']);
  });
  it('mark one / all (per kind) read', () => {
    expect(markRead(list, 'b').find((n) => n.id === 'b')!.read).toBe(true);
    expect(markAllRead(list, 'cod').filter((n) => !n.read).map((n) => n.id)).toEqual(['d']);
    expect(markAllRead(list).every((n) => n.read)).toBe(true);
  });
  it('parses the kind filter safely', () => {
    expect(parseKind('cod')).toBe('cod');
    expect(parseKind('nope')).toBe('all');
    expect(parseKind(null)).toBe('all');
  });
  it('banner: newest unread since the screen opened, not dismissed', () => {
    expect(freshNotice(list, 2, new Set())!.id).toBe('d');
    expect(freshNotice(list, 2, new Set(['d']))!.id).toBe('b');
    expect(freshNotice(list, 5, new Set())).toBeNull();
  });
});

describe('install card', () => {
  it('hidden when installed or dismissed; iPhone steps; prompt when offered', () => {
    expect(installMode({ standalone: true, ios: false, prompt: true, dismissed: false })).toBe('hidden');
    expect(installMode({ standalone: false, ios: false, prompt: true, dismissed: true })).toBe('hidden');
    expect(installMode({ standalone: false, ios: true, prompt: false, dismissed: false })).toBe('ios');
    expect(installMode({ standalone: false, ios: false, prompt: true, dismissed: false })).toBe('prompt');
    expect(installMode({ standalone: false, ios: false, prompt: false, dismissed: false })).toBe('manual');
  });
});
