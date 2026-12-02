// Session records of the marketing & messages free apps (SMS, newsletter, FAQ, review requests, referrals, link-in-bio,
// satisfaction survey) that are not settings: texts and campaigns sent (simulated), review and survey links with their
// answers, referral codes, link clicks, and the store visit each order is credited to. Settings live in
// `freeAppsStore`; reviews, coupons, wallet lines and inbox cases go to their own merchant stores. "Reset data" clears it.
import { createStore } from '../../../../core/store';
import type { Broadcast } from './sms-model';
import type { Campaign } from './newsletter-model';
import type { ReviewAsk } from './reviewask-model';
import type { Referrer } from './referral-model';
import type { NpsSurvey } from './nps-model';
import { NL_TOUCH_DAYS } from './newsletter-model';
import { BIO_TOUCH_DAYS } from './linkbio-model';

export const smsBroadcastsStore = createStore.key('dashboard.freeApps.smsBroadcasts')<Broadcast[]>(() => []);
export const campaignsStore = createStore.key('dashboard.freeApps.newsletters')<Campaign[]>(() => []);
export const reviewAsksStore = createStore.key('dashboard.freeApps.reviewAsks')<ReviewAsk[]>(() => []);
export const referrersStore = createStore.key('dashboard.freeApps.referrers')<Referrer[]>(() => []);
export const npsStore = createStore.key('dashboard.freeApps.nps')<NpsSurvey[]>(() => []);

/** Store-side counts this session: page views per app page, link-in-bio clicks, FAQ searches that found nothing. */
export interface MkLog { views: Record<string, number>; bioClicks: Record<string, number>; faqMisses: string[] }
export const mkLogStore = createStore.key('dashboard.freeApps.mkLog')<MkLog>(() => ({ views: {}, bioClicks: {}, faqMisses: [] }));
const seen = new Set<string>();
/** Count one view of a store page (de-duplicated per page view key). */
export function countView(page: string, key: string): void {
  if (seen.has(key)) return;
  seen.add(key);
  mkLogStore.set((l) => ({ ...l, views: { ...l.views, [page]: (l.views[page] ?? 0) + 1 } }));
}
export const countBioClick = (id: string) => mkLogStore.set((l) => ({ ...l, bioClicks: { ...l.bioClicks, [id]: (l.bioClicks[id] ?? 0) + 1 } }));
export const recordFaqMiss = (q: string) => mkLogStore.set((l) => (l.faqMisses.includes(q) ? l : { ...l, faqMisses: [q, ...l.faqMisses].slice(0, 30) }));

/* ---------- Attribution: newsletter (`?nl=`) and link-in-bio (`?lb=`) visits → orders ---------- */

export type MkSrc = 'nl' | 'lb';
/** The shopper's last visit through a newsletter or link-in-bio link (the storefront's "cookie"). */
export const mkTouchStore = createStore.key('storefront.mkTouch')<{ src: MkSrc; id: string; at: number } | null>(() => null);
/** Order reference → the newsletter or link it is credited to (once per order). */
export const mkOrdersStore = createStore.key('dashboard.freeApps.mkOrders')<Record<string, { src: MkSrc; id: string }>>(() => ({}));

export const recordTouch = (src: MkSrc, id: string, now = Date.now()) => mkTouchStore.set({ src, id, at: now });
/** Storefront: an order was placed; credit it to the newsletter or link visited within its touch window. */
export function attributeMarketingOrder(ref: string, now = Date.now()): void {
  const t = mkTouchStore.get();
  if (!t) return;
  const days = t.src === 'nl' ? NL_TOUCH_DAYS : BIO_TOUCH_DAYS;
  if (now - t.at > days * 86_400_000) return;
  mkOrdersStore.set((m) => (m[ref] ? m : { ...m, [ref]: { src: t.src, id: t.id } }));
}
