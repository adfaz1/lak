// Product subscriptions runtime (free app «subscribe»): the shopper's choice per product, the subscribe discount in
// the bag (storefront/state.ts bagDeals → withSubscribe), the subscription records made when an order is placed
// (state.ts payEvent → recordSubscriptions), the shopper's and merchant's actions, renewal orders in the merchant's
// order book and reminders. No React, and nothing from storefront/state.ts (it imports this file).
// Session data. Payment collection and reminder messages are simulated (no card is charged, nothing is sent).
import { createStore } from '../../../../core/store';
import { levelsStore, logAction, ordersStore, productsStore } from '../../../merchant/stores';
import { nextOrderRef, type L } from '../../../merchant/domain';
import { riyadhToday, traits } from '../../../merchant/catalog-extras';
import { isSettled, type Order as StoreOrder } from '../../../storefront/domain';
import { sellable } from '../../../storefront/bridge';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import {
  SUBSCRIBE_DEFAULTS, cancel, changeInterval, newSubscriptions, pause, planRenewals, reminded, remindersDue, renewBlocked, renewalOrder, renewed, resume,
  skipNext, subscribedLines, type BagLine, type Choices, type IntervalId, type SubscribeSettings, type Subscription,
} from './subscribe-model';

/** All subscriptions (the merchant's records). */
export const subsStore = createStore.key('dashboard.freeApps.subscriptions')<Subscription[]>(() => []);
/** The shopper's period per product, chosen on the product page (absent = buy once). */
export const subChoiceStore = createStore.key('storefront.freeApps.subscribe')<Choices>(() => ({}));
/** Reminders «sent» (simulated): to whom, for which renewal date. */
export interface ReminderRec { at: number; subId: string; customer: L; phone?: string; date: string }
export const subRemindersStore = createStore.key('dashboard.freeApps.subReminders')<ReminderRec[]>(() => []);

export const subSettings = (apps = freeAppsStore.get()): SubscribeSettings | null => (isOn(apps, 'subscribe') ? settingsOf(apps, 'subscribe', SUBSCRIBE_DEFAULTS) : null);

/** A product can be subscribed to when it is chosen by the merchant and ships from a warehouse. */
export function offered(s: SubscribeSettings | null, productId: string): boolean {
  if (!s || !s.productIds.includes(productId) || !s.intervals.length) return false;
  const p = productsStore.get().find((x) => x.id === productId);
  return !!p && p.status === 'active' && traits(p.type).warehouse;
}

export const setChoice = (productId: string, iv: IntervalId | null) => subChoiceStore.set((c) => { const n = { ...c }; if (iv) n[productId] = iv; else delete n[productId]; return n; });

/** The bag's deals plus the subscribe discount on subscribed lines (never beyond the goods value). */
export function withSubscribe<D extends { discount: number }>(d: D, lines: (BagLine & { amount: number })[]): D & { subscribe: number } {
  const s = subSettings();
  if (!s) return { ...d, subscribe: 0 };
  const off = subscribedLines(lines.filter((l) => offered(s, l.productId)), subChoiceStore.get(), s).off;
  const goods = lines.reduce((a, l) => a + l.amount, 0);
  const discount = Math.min(goods, d.discount + off);
  return { ...d, discount, subscribe: discount - d.discount };
}

const lastNo = (list: Subscription[]) => list.reduce((m, s) => Math.max(m, Number(s.id.replace(/\D/g, '')) || 0), 1000);

/** Called on every payment event of a store order: once the order is placed (paid or cash on delivery), its subscribed lines become subscriptions. Idempotent per order. */
export function recordSubscriptions(o: StoreOrder): void {
  const s = subSettings();
  if (!s || !isSettled(o.pay.state)) return;
  if (subsStore.get().some((x) => x.firstRef === o.ref)) return;
  const m = ordersStore.get().find((x) => x.ref === o.ref);
  if (!m) return;
  const choices = subChoiceStore.get();
  const sub = subscribedLines(o.lines.filter((l) => offered(s, l.productId)), choices, s).lines;
  if (!sub.length) return;
  const products = productsStore.get();
  const today = riyadhToday();
  const lines = sub.map((l) => {
    const p = products.find((x) => x.id === l.productId)!;
    const sku = l.sku ?? p.sku;
    const v = p.variants.find((x) => x.sku === sku);
    const variant = v ? [v.color, v.size].filter(Boolean).join(' · ') : '';
    return { productId: l.productId, sku, name: p.name, ...(variant ? { variant: { ar: variant, en: variant } } : {}), qty: l.qty, unit: l.unit, interval: l.interval };
  });
  const made = newSubscriptions({
    ref: o.ref, at: Date.now(), today, customerId: m.customerId, customer: m.customer, phone: m.contact?.phone, city: m.city, address: m.address, ship: m.fee, lines,
  }, s, (i) => `SUB-${lastNo(subsStore.get()) + 1 + i}`);
  subsStore.set((list) => [...made, ...list]);
  // The choice was used: the next time the shopper adds the product it starts as «buy once» again.
  subChoiceStore.set((c) => { const n = { ...c }; sub.forEach((l) => delete n[l.productId]); return n; });
}

/* ───────────── Actions ───────────── */

type Who = 'customer' | 'merchant';
const update = (id: string, fn: (s: Subscription) => Subscription) => subsStore.set((list) => list.map((s) => (s.id === id ? fn(s) : s)));
const find = (id: string) => subsStore.get().find((s) => s.id === id);
const mlog = (who: Who, ar: string, en: string, id: string) => { if (who === 'merchant') logAction('orders', { ar, en }, { target: id }); };

export function subSkip(id: string, who: Who) { update(id, (s) => skipNext(s, who, Date.now())); mlog(who, `تخطّي التوصيلة القادمة في ${id}`, `Skipped the next delivery of ${id}`, id); }
export function subInterval(id: string, iv: IntervalId, who: Who) { update(id, (s) => changeInterval(s, iv, riyadhToday(), who, Date.now())); mlog(who, `غيّر مدة ${id}`, `Changed the period of ${id}`, id); }
export function subPause(id: string, who: Who) { update(id, (s) => pause(s, who, Date.now())); mlog(who, `أوقف ${id} مؤقتًا`, `Paused ${id}`, id); }
export function subResume(id: string, who: Who) { update(id, (s) => resume(s, riyadhToday(), who, Date.now())); mlog(who, `استأنف ${id}`, `Resumed ${id}`, id); }
/** The shopper is refused while deliveries are still owed; the merchant can always cancel. */
export function subCancel(id: string, who: Who): { ok: boolean; left: number } {
  const s = find(id);
  if (!s) return { ok: false, left: 0 };
  const r = cancel(s, who, Date.now(), who === 'merchant');
  if (r.ok) { update(id, () => r.sub); mlog(who, `ألغى الاشتراك ${id}`, `Cancelled subscription ${id}`, id); }
  return { ok: r.ok, left: r.left };
}

/** What creating the due renewals would do now (preview). */
export function renewalPreview(today = riyadhToday()) {
  const products = productsStore.get();
  const levels = levelsStore.get();
  return planRenewals(subsStore.get(), today, {
    active: (id) => { const p = products.find((x) => x.id === id); return !!p && p.status === 'active'; },
    sellable: (sku) => sellable(levels, sku),
  });
}

/** Create the due renewal orders: unpaid, waiting for a payment link (simulated collection). Skipped ones keep their reason. */
export function createDueRenewals(): { created: string[]; skipped: { id: string; reason: 'stock' | 'inactive' }[] } {
  const now = Date.now();
  const today = riyadhToday(now);
  const plan = renewalPreview(today);
  const created: string[] = [];
  const skipped: { id: string; reason: 'stock' | 'inactive' }[] = [];
  for (const r of plan) {
    if (!r.ok) { skipped.push({ id: r.sub.id, reason: r.reason! }); update(r.sub.id, (s) => renewBlocked(s, r.reason!, now)); continue; }
    const ref = nextOrderRef(ordersStore.get());
    ordersStore.set((list) => [renewalOrder(r.sub, ref, now), ...list]);
    update(r.sub.id, (s) => renewed(s, ref, now, today));
    created.push(ref);
  }
  if (plan.length) logAction('orders', { ar: `أنشأ ${created.length} طلب تجديد اشتراك${skipped.length ? ` وتخطّى ${skipped.length}` : ''}`, en: `Created ${created.length} subscription renewal orders${skipped.length ? `, skipped ${skipped.length}` : ''}` }, { target: 'subscribe', after: created.join(', ') });
  return { created, skipped };
}

/** «Send» the reminders that are due (simulated: recorded, nothing leaves LAK). */
export function sendDueReminders(days: number): number {
  const now = Date.now();
  const due = remindersDue(subsStore.get(), riyadhToday(now), days);
  if (!due.length) return 0;
  subRemindersStore.set((l) => [...due.map((s) => ({ at: now, subId: s.id, customer: s.customer, phone: s.phone, date: s.next })), ...l].slice(0, 200));
  subsStore.set((list) => list.map((s) => (due.some((d) => d.id === s.id) ? reminded(s, now) : s)));
  logAction('apps', { ar: `سجّل ${due.length} تذكير تجديد (محاكاة)`, en: `Logged ${due.length} renewal reminders (simulated)` }, { target: 'subscribe' });
  return due.length;
}
