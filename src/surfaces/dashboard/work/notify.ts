// Notification centre behind the bell. Pure rules (no React).
// It is not a second inbox: every notification is an item of the work queue (the same data as «يحتاجك الآن» and the
// work centre) plus reviews waiting for moderation. «تم» and «أجّل» write the same queue state, so the bell, the home
// and the work centre always agree. «Unread» means the viewer has not opened the bell since the situation last changed.
import type { Review } from '../../merchant/growth';
import { statusOf, type QueueState, type WorkItem } from './model';

export type NotifyTab = 'orders' | 'payments' | 'stock' | 'reviews' | 'messages' | 'system';
export const NOTIFY_TABS: NotifyTab[] = ['orders', 'payments', 'stock', 'reviews', 'messages', 'system'];

/** Which tab an item belongs to, from its source. Unknown sources fall under «system» rather than disappearing. */
export function tabOf(x: WorkItem): NotifyTab {
  const id = x.id;
  if (id === 'orders-late' || id === 'orders-fulfil' || id.startsWith('held-')) return 'orders';
  if (id === 'orders-payfail' || id === 'orders-refunds' || id.startsWith('payout-') || id.startsWith('lak-credit')) return 'payments';
  if (id.startsWith('int-') && x.facts.what === 'provider') return 'payments';
  if (id.startsWith('stock-')) return 'stock';
  if (id.startsWith('reviews-')) return 'reviews';
  if (id.startsWith('auto-') || id.startsWith('reminder-') || id.startsWith('inbox-')) return 'messages';
  return 'system';
}

/**
 * Reviews and questions waiting for the merchant to publish or hide them. One item for all of them, which comes back
 * as «unread» when a new one arrives. Null when none are pending.
 */
export function reviewItem(reviews: Review[]): WorkItem | null {
  const pending = reviews.filter((r) => r.status === 'pending');
  if (!pending.length) return null;
  const questions = pending.filter((r) => r.kind !== 'review').length;
  const low = pending.filter((r) => r.kind === 'review' && (r.rating ?? 5) <= 2).length;
  const ids = pending.map((r) => r.id);
  return {
    id: 'reviews-pending', kind: 'settlement', severity: low ? 2 : 1, money: 0, moneyKind: 'none', orders: 0, customers: new Set(pending.map((r) => r.customerId ?? r.author.en)).size,
    skus: [], oldestHours: null,
    subject: { ar: 'تقييمات بانتظار المراجعة', en: 'Reviews awaiting moderation' },
    facts: {
      problem: 'external',
      titleAr: `${pending.length} ${pending.length === 1 ? 'تقييم أو سؤال' : 'تقييمات وأسئلة'} بانتظار المراجعة`,
      titleEn: `${pending.length} ${pending.length === 1 ? 'review or question' : 'reviews and questions'} awaiting moderation`,
      whyAr: ['لا تظهر في المتجر حتى تنشرها', questions ? `${questions} سؤال` : '', low ? `${low} بتقييم نجمتين أو أقل` : ''].filter(Boolean).join(' · '),
      whyEn: ['Not shown in the store until you publish', questions ? `${questions} question(s)` : '', low ? `${low} rated two stars or less` : ''].filter(Boolean).join(' · '),
      ctaAr: 'راجع التقييمات', ctaEn: 'Review them', moneyAr: null, moneyEn: null,
    },
    action: { section: 'marketing', path: 'reviews', query: { view: 'pending' } },
    page: 'marketing', need: ['marketing.manage'],
    fingerprint: ids.join(','),
  };
}

/** Fingerprints the viewer has seen in the bell, by item id. */
export type Seen = Record<string, string>;
export const isUnread = (seen: Seen, x: WorkItem) => seen[x.id] !== x.fingerprint;

export interface Feed {
  /** Open items (not done, not snoozed), in queue order. */
  open: WorkItem[];
  snoozed: WorkItem[];
  unread: number;
  count: Record<NotifyTab | 'all', number>;
}

export function feed(items: WorkItem[], st: QueueState, seen: Seen, now: number): Feed {
  const open = items.filter((x) => statusOf(st, x, now) === 'open');
  const snoozed = items.filter((x) => statusOf(st, x, now) === 'snoozed');
  const count = { all: open.length, orders: 0, payments: 0, stock: 0, reviews: 0, messages: 0, system: 0 } as Feed['count'];
  for (const x of open) count[tabOf(x)] += 1;
  return { open, snoozed, unread: open.filter((x) => isUnread(seen, x)).length, count };
}

/**
 * Opening the bell marks what it shows as seen. Everything else is forgotten, so an item that comes back (its snooze
 * ended, or it was done and its situation changed) counts as unread again.
 */
export function markSeen(open: WorkItem[]): Seen {
  return Object.fromEntries(open.map((x) => [x.id, x.fingerprint]));
}

export const parseTab = (v: string | null): NotifyTab | 'all' => (v && (NOTIFY_TABS as string[]).includes(v) ? (v as NotifyTab) : 'all');
