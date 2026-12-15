// Guest wishlist (free app «wishlist»): rules only. The store already keeps a wishlist on the shopper's account; with
// the app on, a visitor who isn't signed in can save products too (kept in their browser for the session) and, when
// they sign in, that list merges into their account list. A shopper can opt in, with their consent, to one alert per
// saved product when its price drops or it comes back in stock. An alert becomes «ready to send» only from the live
// catalogue (the merchant really lowered the price or restocked); sending is simulated (logged, nothing leaves).

export interface WishSettings {
  /** Offer the «alert me» opt-in on the wishlist page. */
  alerts: boolean;
  /** Alert on a price drop of at least `minDropPct` percent. */
  price: boolean;
  /** Alert when a sold-out product is back in stock. */
  stock: boolean;
  minDropPct: number;
}
export const WISH_DEFAULTS: WishSettings = { alerts: true, price: true, stock: true, minDropPct: 5 };

export type WishError = 'pct' | 'kinds';
export function wishProblems(s: WishSettings): WishError[] {
  const out: WishError[] = [];
  if (!Number.isInteger(s.minDropPct) || s.minDropPct < 1 || s.minDropPct > 90) out.push('pct');
  if (s.alerts && !s.price && !s.stock) out.push('kinds');
  return out;
}

/** Guests use their own list only when the app is on and they aren't signed in. */
export const guestMode = (appOn: boolean, signedIn: boolean) => appOn && !signedIn;

/** Add or remove an id. */
export function toggleIn(list: string[], id: string): { list: string[]; added: boolean } {
  return list.includes(id) ? { list: list.filter((x) => x !== id), added: false } : { list: [...list, id], added: true };
}

/** The account list with the guest's saves added after it, without repeats. */
export function mergeWish(account: string[], guest: string[]): string[] {
  return [...account, ...guest.filter((id, i) => !account.includes(id) && guest.indexOf(id) === i)];
}

export type Channel = 'email' | 'sms';
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
/** An email, or a Saudi mobile (05xxxxxxxx, 5xxxxxxxx, +9665xxxxxxxx; Arabic digits accepted) as 9665xxxxxxxx. */
export function parseContact(raw: string): { channel: Channel; value: string } | null {
  const t = digits(raw).trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) return { channel: 'email', value: t.toLowerCase() };
  const n = t.replace(/[\s()-]/g, '').replace(/^\+/, '').replace(/^00/, '');
  const m = /^(?:966|0)?(5\d{8})$/.exec(n);
  return m ? { channel: 'sms', value: `966${m[1]}` } : null;
}
/** For lists the merchant sees: s***@mail.com, +9665******12. */
export function maskContact(c: { channel: Channel; value: string }): string {
  if (c.channel === 'email') { const [u, d] = c.value.split('@'); return `${u.slice(0, 1)}***@${d}`; }
  return `+${c.value.slice(0, 4)}******${c.value.slice(-2)}`;
}

export interface WishAlert {
  id: string;
  productId: string;
  channel: Channel;
  contact: string;
  /** When the shopper consented (ms). */
  consentAt: number;
  /** Lowest price and availability when they opted in: what a drop or restock is measured against. */
  basePrice: number;
  baseInStock: boolean;
  sentAt?: number;
  sentReason?: 'price' | 'stock';
  /** The product was removed from the list or the shopper unsubscribed. */
  cancelledAt?: number;
}
export interface LiveProduct { id: string; price: number; inStock: boolean }

export type AlertState =
  | { kind: 'waiting' } | { kind: 'sent' } | { kind: 'cancelled' } | { kind: 'gone' }
  | { kind: 'ready'; reason: 'price'; from: number; to: number } | { kind: 'ready'; reason: 'stock' };

/**
 * Where an alert stands against the live catalogue. A drop or restock that the merchant undid before sending makes
 * the alert wait again; a product no longer sold online is «gone».
 */
export function alertState(a: WishAlert, p: LiveProduct | undefined, s: WishSettings): AlertState {
  if (a.cancelledAt) return { kind: 'cancelled' };
  if (a.sentAt) return { kind: 'sent' };
  if (!p) return { kind: 'gone' };
  if (s.stock && !a.baseInStock && p.inStock) return { kind: 'ready', reason: 'stock' };
  if (s.price && p.inStock && p.price < a.basePrice && (a.basePrice - p.price) * 100 >= a.basePrice * s.minDropPct) return { kind: 'ready', reason: 'price', from: a.basePrice, to: p.price };
  return { kind: 'waiting' };
}

/** A new alert, unless the same contact already waits on this product. */
export function subscribe(list: WishAlert[], a: Omit<WishAlert, 'id'>, id: string): WishAlert[] {
  if (list.some((x) => x.productId === a.productId && x.contact === a.contact && !x.sentAt && !x.cancelledAt)) return list;
  return [...list, { ...a, id }];
}
/** Cancel this contact's open alerts (all products, or one). */
export function cancelAlerts(list: WishAlert[], contact: string, now: number, productId?: string): WishAlert[] {
  return list.map((x) => (x.contact === contact && !x.sentAt && !x.cancelledAt && (!productId || x.productId === productId) ? { ...x, cancelledAt: now } : x));
}
/** Mark the given ready alerts sent (simulated). */
export function markSent(list: WishAlert[], ready: { id: string; reason: 'price' | 'stock' }[], now: number): WishAlert[] {
  const by = new Map(ready.map((r) => [r.id, r.reason]));
  return list.map((x) => (by.has(x.id) && !x.sentAt && !x.cancelledAt ? { ...x, sentAt: now, sentReason: by.get(x.id) } : x));
}

export interface WishRow { productId: string; account: boolean; guest: boolean; alerts: number; total: number }
/**
 * Most-wished products from this session's real lists: the signed-in shopper's account list, the guest list, and the
 * contacts waiting on an alert (a contact also on a list isn't counted twice for the same product).
 */
export function mostWished(account: string[], guest: string[], alerts: WishAlert[]): WishRow[] {
  const ids = new Set([...account, ...guest, ...alerts.filter((a) => !a.cancelledAt).map((a) => a.productId)]);
  return [...ids].map((productId) => {
    const inAcc = account.includes(productId);
    const inGuest = guest.includes(productId);
    const open = alerts.filter((a) => a.productId === productId && !a.cancelledAt && !a.sentAt).length;
    const lists = (inAcc ? 1 : 0) + (inGuest ? 1 : 0);
    return { productId, account: inAcc, guest: inGuest, alerts: open, total: Math.max(lists, open) };
  }).sort((a, b) => b.total - a.total || b.alerts - a.alerts || a.productId.localeCompare(b.productId, 'en', { numeric: true }));
}
