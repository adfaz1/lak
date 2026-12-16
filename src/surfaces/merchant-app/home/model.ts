// Pure rules for the app's home («يحتاجك الآن»), notification centre and campaign live view. No React, no stores.
// "Today" is the dashboard's rule (merchant/domain isToday: younger than 12 hours on the fixture clock, and
// paid sales = money actually taken, see dayFigures). Yesterday is the 24 hours
// before that window, so both days are measured the same way.
import { isToday, total, type L, type Order } from '../../merchant/domain';
import { canSee, type Role } from '../../merchant/perms';
import { collected, payView } from '../../merchant/ops';
import { sectionHref } from '../../dashboard/pages';
import type { WorkItem } from '../../dashboard/work/model';
import type { MNotice } from '../pwa';
import { mhref } from '../nav';

/* ───────────── Money visibility ───────────── */

/** Sales figures need the finance or analytics page (fulfilment sees counts only). */
export const canSeeMoney = (role: Role) => canSee(role, 'finance') || canSee(role, 'analytics');

/* ───────────── Today vs yesterday ───────────── */

export const isYesterday = (o: Order) => o.hoursAgo >= 12 && o.hoursAgo < 36;
const paid = (os: Order[]) => os.filter((o) => o.pay !== 'failed');
/**
 * «Paid sales» = money actually taken (merchant/ops collected): card/transfer payments and cash already collected.
 * Cash on delivery not collected yet is shown apart (`codDue`), never inside paid sales or the average.
 */
export interface DayFigures { sales: number; orders: number; aov: number | null; codDue: number }
export function dayFigures(os: Order[]): DayFigures {
  const taken = os.filter((o) => collected(o) > 0);
  const sales = taken.reduce((s, o) => s + collected(o), 0);
  const codDue = os.filter((o) => !o.cancelled && payView(o) === 'cod_due').reduce((s, o) => s + total(o), 0);
  return { sales, orders: os.length, aov: taken.length ? Math.round(sales / taken.length) : null, codDue };
}
export interface TodayCard { today: DayFigures; yesterday: DayFigures }
export function todayCard(orders: Order[]): TodayCard {
  return { today: dayFigures(orders.filter(isToday)), yesterday: dayFigures(orders.filter(isYesterday)) };
}
/** Percentage change, rounded; null when there is nothing to compare with. */
export function change(now: number | null, before: number | null): number | null {
  if (now === null || before === null || before === 0) return null;
  return Math.round(((now - before) * 100) / before);
}

/* ───────────── Live view (campaign day) ───────────── */

/** Newest first: orders placed in this session by time, then fixture orders by age. */
export function newestFirst(os: Order[]): Order[] {
  return [...os].sort((a, b) => (b.placedAt ?? 0) - (a.placedAt ?? 0) || a.hoursAgo - b.hoursAgo || Number(b.ref) - Number(a.ref));
}
export interface TopLine { sku: string; name: L; qty: number; revenue: number }
/** Today's best sellers by units (bundle parts and free gifts at no price are left out), then by revenue. */
export function topToday(orders: Order[], limit = 5): TopLine[] {
  const m = new Map<string, TopLine>();
  for (const o of orders.filter(isToday)) {
    if (o.pay === 'failed' || o.cancelled) continue;
    for (const i of o.items) {
      if (i.unit <= 0 || !i.sku) continue;
      const x = m.get(i.sku) ?? { sku: i.sku, name: i.name, qty: 0, revenue: 0 };
      x.qty += i.qty; x.revenue += i.qty * i.unit;
      m.set(i.sku, x);
    }
  }
  return [...m.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue || a.sku.localeCompare(b.sku)).slice(0, limit);
}
export interface Live { sales: number; codDue: number; orders: number; paidOrders: number; aov: number | null; cod: number; toConfirm: number; recent: Order[]; top: TopLine[] }
export function liveFigures(orders: Order[]): Live {
  const t = orders.filter(isToday);
  const d = dayFigures(t);
  return {
    sales: d.sales, codDue: d.codDue, orders: d.orders, paidOrders: paid(t).length, aov: d.aov,
    cod: t.filter((o) => o.payment?.method === 'cod' && !o.cancelled).length,
    toConfirm: t.filter((o) => !o.confirmed && !o.cancelled && o.pay !== 'failed').length,
    recent: newestFirst(t).slice(0, 8), top: topToday(orders),
  };
}

/* ───────────── Work items → app screens ───────────── */

export type Urgency = 'now' | 'today' | 'later';
export const URGENCIES: Urgency[] = ['now', 'today', 'later'];
export const urgencyOf = (x: WorkItem): Urgency => (x.severity === 3 ? 'now' : x.severity === 2 ? 'today' : 'later');
export function byUrgency(items: WorkItem[]): Record<Urgency, WorkItem[]> {
  const out: Record<Urgency, WorkItem[]> = { now: [], today: [], later: [] };
  for (const x of items) out[urgencyOf(x)].push(x);
  return out;
}

/** Where an item's action opens: an app screen when the app has one, else the dashboard page (said so in the UI). */
export function appTarget(x: WorkItem): { href: string; inApp: boolean } {
  const a = x.action;
  const kind = x.kind as string;
  // «Ready to fulfil» counts paid orders still inside the 24-hour window (late ones are their own card): open that set.
  if (a.section === 'orders' && !a.path) return { href: mhref('orders', x.id === 'orders-fulfil' ? { ...a.query, view: 'ontime' } : a.query), inApp: true };
  if (a.section === 'orders' && a.path) return { href: mhref(`orders/${a.path}`, a.query), inApp: true };
  if (kind === 'stock' || (a.section === 'inventory' && !a.path)) {
    const sku = x.skus[0];
    return { href: mhref('stock', sku ? { q: sku } : undefined), inApp: true };
  }
  if (a.section === 'inbox') {
    const ids = String(x.facts?.ids ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const view = a.query?.view;
    return { href: ids.length === 1 ? mhref(`chat/${ids[0]}`) : mhref('chat', view ? { view } : undefined), inApp: true };
  }
  if (a.section === 'finance' && a.path?.startsWith('payouts/')) return { href: mhref('money', { payout: a.path.slice(8) }), inApp: true };
  return { href: sectionHref(a.section, a.path ?? '', a.query), inApp: false };
}

/* ───────────── Notices ───────────── */

export type NoticeKind = MNotice['kind'];
export const NOTICE_KINDS: NoticeKind[] = ['order', 'cod', 'chat', 'stock', 'money', 'shipping', 'system'];
/** Unread first, then newest. */
export function sortNotices(list: MNotice[]): MNotice[] {
  return [...list].sort((a, b) => Number(a.read) - Number(b.read) || b.at - a.at);
}
export function filterNotices(list: MNotice[], kind: NoticeKind | 'all', unreadOnly = false): MNotice[] {
  return sortNotices(list.filter((n) => (kind === 'all' || n.kind === kind) && (!unreadOnly || !n.read)));
}
export const parseKind = (v: string | null): NoticeKind | 'all' => (v && (NOTICE_KINDS as string[]).includes(v) ? (v as NoticeKind) : 'all');
export const markRead = (list: MNotice[], id: string): MNotice[] => list.map((n) => (n.id === id && !n.read ? { ...n, read: true } : n));
export const markAllRead = (list: MNotice[], kind: NoticeKind | 'all' = 'all'): MNotice[] => list.map((n) => (!n.read && (kind === 'all' || n.kind === kind) ? { ...n, read: true } : n));
/** Money kinds are not shown to a role that may not see money. */
export const noticeVisible = (role: Role, n: MNotice) => n.kind !== 'money' || canSeeMoney(role);

/** The newest unread notice that arrived after `since` (the banner shows it once). */
export function freshNotice(list: MNotice[], since: number, dismissed: ReadonlySet<string>): MNotice | null {
  return list.filter((n) => !n.read && n.at >= since && !dismissed.has(n.id)).sort((a, b) => b.at - a.at)[0] ?? null;
}

/* ───────────── Install card ───────────── */

export type InstallMode = 'hidden' | 'prompt' | 'ios' | 'manual';
/** Installed: nothing to show. iPhone: Share → Add to Home Screen. A browser that offers its prompt: one button. */
export function installMode(p: { standalone: boolean; ios: boolean; prompt: boolean; dismissed: boolean }): InstallMode {
  if (p.standalone || p.dismissed) return 'hidden';
  if (p.ios) return 'ios';
  return p.prompt ? 'prompt' : 'manual';
}
