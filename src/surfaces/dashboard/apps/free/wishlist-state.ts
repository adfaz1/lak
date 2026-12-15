// Session state of the guest wishlist (free app «wishlist»): the visitor's own list while not signed in, their alert
// opt-in, every alert shoppers asked for, and the log of alerts the merchant «sent» (simulated: nothing leaves the
// preview). The signed-in list stays the store's account wishlist (storefront/state.ts); this file never copies it.
// Imported by storefront/state.ts, so it imports nothing from there.
import { createStore } from '../../../../core/store';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { WISH_DEFAULTS, cancelAlerts, guestMode, mergeWish, subscribe, toggleIn, type Channel, type WishAlert, type WishSettings } from './wishlist-model';

/** The visitor's saves while not signed in (this browser, this session). */
export const guestWishStore = createStore.key('storefront.guestWishlist')<string[]>(() => []);
/** The shopper's consent to alerts in this browser: contact and when they agreed. */
export interface WishSub { channel: Channel; contact: string; consentAt: number }
export const wishSubStore = createStore.key('storefront.wishAlertsOptIn')<WishSub | null>(() => null);
/** Every alert shoppers asked for (the merchant's list). */
export const wishAlertsStore = createStore.key('dashboard.freeApps.wishAlerts')<WishAlert[]>(() => []);
export interface WishSendLog { id: string; at: number; alertId: string; productId: string; channel: Channel; contact: string; reason: 'price' | 'stock'; text: string }
export const wishSendLog = createStore.key('dashboard.freeApps.wishSendLog')<WishSendLog[]>(() => []);

export const wishOn = () => isOn(freeAppsStore.get(), 'wishlist');
export const wishSettings = (): WishSettings => settingsOf(freeAppsStore.get(), 'wishlist', WISH_DEFAULTS);
/** Saves go to the guest list now (app on and nobody signed in). */
export const guestNow = (signedIn: boolean) => guestMode(wishOn(), signedIn);

export interface Live { price: number; inStock: boolean }
const aid = () => `wa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Toggle in the guest list. Returns whether it was added. */
export function toggleGuest(id: string): boolean {
  const r = toggleIn(guestWishStore.get(), id);
  guestWishStore.set(r.list);
  return r.added;
}

/** On sign-in: the guest's saves join the account list (account first, no repeats) and the guest list empties. */
export function mergeGuestInto(account: string[]): string[] {
  const guest = guestWishStore.get();
  if (!guest.length) return account;
  guestWishStore.set([]);
  return mergeWish(account, guest);
}

/** After a save or unsave while the shopper has opted in: open or cancel that product's alert. */
export function afterWishToggle(id: string, added: boolean, liveOf: () => Live | undefined): void {
  const sub = wishSubStore.get();
  if (!sub || !wishOn() || !wishSettings().alerts) return;
  const live = added ? liveOf() : undefined;
  if (added && live) wishAlertsStore.set((l) => subscribe(l, { productId: id, channel: sub.channel, contact: sub.contact, consentAt: sub.consentAt, basePrice: live.price, baseInStock: live.inStock }, aid()));
  if (!added) wishAlertsStore.set((l) => cancelAlerts(l, sub.contact, Date.now(), id));
}

/** The shopper agrees to alerts for every product on their list. */
export function optIn(channel: Channel, contact: string, ids: string[], live: (id: string) => Live | undefined): number {
  const now = Date.now();
  wishSubStore.set({ channel, contact, consentAt: now });
  let n = 0;
  wishAlertsStore.set((l) => ids.reduce((acc, id) => {
    const p = live(id);
    if (!p) return acc;
    const next = subscribe(acc, { productId: id, channel, contact, consentAt: now, basePrice: p.price, baseInStock: p.inStock }, aid());
    if (next !== acc) n++;
    return next;
  }, l));
  return n;
}
/** The shopper withdraws consent: their open alerts are cancelled. */
export function optOut(): void {
  const sub = wishSubStore.get();
  if (sub) wishAlertsStore.set((l) => cancelAlerts(l, sub.contact, Date.now()));
  wishSubStore.set(null);
}
