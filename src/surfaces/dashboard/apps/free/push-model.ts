// Browser notifications (free app «push»): rules only. When the store's soft prompt may ask (after real engagement,
// never on the first second), who a campaign reaches (all subscribers / those who viewed a product / those who left
// items in the bag), the per-subscriber daily cap, content limits, and the automatic back-in-stock and price-drop
// alerts for subscribers who viewed the product. Delivery: the browser this session runs in gets a real
// `Notification`; any other subscriber record is delivered as «محاكاة» (no push server in this preview).
import type { L } from '../../../merchant/domain';

export interface PushSettings {
  /** Ask after this many pages in the visit… */
  promptPages: number;
  /** …or after this many seconds on the site, whichever comes first. */
  promptSec: number;
  /** After «Later», wait this many days before asking again. */
  laterDays: number;
  promptText: L;
  /** Most notifications one subscriber receives per day (campaigns and alerts together). */
  dailyCap: number;
  autoBackInStock: boolean;
  autoPriceDrop: boolean;
  /** A price drop alert needs at least this % off the price the subscriber saw. */
  minDropPct: number;
}
export const PUSH_DEFAULTS: PushSettings = {
  promptPages: 2, promptSec: 20, laterDays: 7, dailyCap: 2, autoBackInStock: true, autoPriceDrop: true, minDropPct: 10,
  promptText: { ar: 'تبي نخبرك بالعروض وعودة المنتجات للمخزون؟', en: 'Want a heads-up on offers and restocks?' },
};

export type PushSettingsError = 'pages' | 'sec' | 'later' | 'text' | 'cap' | 'drop';
const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
export function pushProblems(s: PushSettings): PushSettingsError[] {
  const out: PushSettingsError[] = [];
  if (!int(s.promptPages, 1, 20)) out.push('pages');
  if (!int(s.promptSec, 5, 600)) out.push('sec');
  if (!int(s.laterDays, 1, 90)) out.push('later');
  if (!s.promptText.ar.trim() || !s.promptText.en.trim() || s.promptText.ar.length > 90 || s.promptText.en.length > 90) out.push('text');
  if (!int(s.dailyCap, 1, 10)) out.push('cap');
  if (!int(s.minDropPct, 1, 90)) out.push('drop');
  return out;
}

export type Permission = 'granted' | 'denied' | 'default' | 'unsupported';
/** The soft prompt asks only after engagement, never in a browser that blocks or lacks notifications, and not again soon after «Later». */
export function mayPrompt(s: Pick<PushSettings, 'promptPages' | 'promptSec' | 'laterDays'>, v: { permission: Permission; subscribed: boolean; pages: number; seconds: number; laterAt?: number; now: number }): boolean {
  // A browser that already allows the site (granted earlier) is still asked: subscribing needs the visitor's own yes.
  if (v.permission === 'denied' || v.permission === 'unsupported' || v.subscribed) return false;
  if (v.laterAt !== undefined && v.now - v.laterAt < s.laterDays * 86_400_000) return false;
  return v.pages >= s.promptPages || v.seconds >= s.promptSec;
}

export interface Viewed { pid: string; at: number; price: number; inStock: boolean }
export interface PushSubscriber {
  id: string;
  at: number;
  permission: Permission;
  /** Store pages this browser opened since subscribing. */
  pages: number;
  viewed: Viewed[];
  /** Items in the bag now and when it last changed (0 lines = empty). */
  bag: { lines: number; value: number; changedAt: number };
  lastOrderAt?: number;
  lang: 'ar' | 'en';
  /** The visitor ticked consent in the prompt and the browser granted permission. */
  consent: true;
  removed?: boolean;
}

export type Audience = { kind: 'all' } | { kind: 'viewed'; pid: string } | { kind: 'cart'; idleMin: number };
export interface Delivery { sub: string; real: boolean; status: 'shown' | 'simulated' | 'failed'; note?: string }
export interface PushSend {
  id: string;
  at: number;
  kind: 'campaign' | 'backInStock' | 'priceDrop' | 'test';
  title: string;
  body: string;
  link: string;
  image?: string;
  audience: Audience;
  pid?: string;
  /** Price announced by a price-drop alert, halalas. */
  price?: number;
  deliveries: Delivery[];
  skippedCap: number;
  clicks: number;
  by: string;
}

/** Content limits as browsers show them without cutting: title ≤ 50, body ≤ 120, a store link, optional https image. */
export type ComposeError = 'title' | 'body' | 'link' | 'image' | 'idle';
export function composeProblems(c: { title: string; body: string; link: string; image: string; audience: Audience }): ComposeError[] {
  const out: ComposeError[] = [];
  if (!c.title.trim() || c.title.length > 50) out.push('title');
  if (!c.body.trim() || c.body.length > 120) out.push('body');
  if (!/^\/[\w\-/?=&.%]*$/.test(c.link)) out.push('link');
  if (c.image && !/^https:\/\/[^\s]+$/.test(c.image)) out.push('image');
  if (c.audience.kind === 'cart' && !int(c.audience.idleMin, 0, 10_080)) out.push('idle');
  return out;
}

const dayOf = (ms: number) => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 10);
/** Notifications already delivered to a subscriber today (Riyadh day). */
export function sentToday(log: PushSend[], sub: string, now: number): number {
  const d = dayOf(now);
  return log.filter((x) => dayOf(x.at) === d && x.kind !== 'test' && x.deliveries.some((y) => y.sub === sub && y.status !== 'failed')).length;
}

/** Who matches the audience among active subscribers (permission granted, not removed). */
export function matchAudience(subs: PushSubscriber[], a: Audience, now: number): PushSubscriber[] {
  const live = subs.filter((s) => !s.removed && s.permission === 'granted');
  if (a.kind === 'all') return live;
  if (a.kind === 'viewed') return live.filter((s) => s.viewed.some((v) => v.pid === a.pid));
  // Left items in the bag: still there, untouched for idleMin minutes, and no order placed since.
  return live.filter((s) => s.bag.lines > 0 && now - s.bag.changedAt >= a.idleMin * 60_000 && !(s.lastOrderAt !== undefined && s.lastOrderAt >= s.bag.changedAt));
}

/** Recipients after the daily cap: who gets it and how many were held back. */
export function selectAudience(subs: PushSubscriber[], a: Audience, log: PushSend[], cap: number, now: number): { to: PushSubscriber[]; skippedCap: number } {
  const m = matchAudience(subs, a, now);
  const to = m.filter((s) => sentToday(log, s.id, now) < cap);
  return { to, skippedCap: m.length - to.length };
}

/** A product as the alerts see it now. */
export interface ProductNow { pid: string; name: L; price: number; inStock: boolean }
export interface Alert { kind: 'backInStock' | 'priceDrop'; pid: string; subs: string[]; price: number; was?: number }

/**
 * Automatic alerts due now. Back in stock: a subscriber saw the product out of stock and it is in stock again.
 * Price drop: the price is at least `minDropPct` below what the subscriber saw (and lower than any drop already sent).
 * Each subscriber is alerted once per product and kind for each view.
 */
export function dueAlerts(subs: PushSubscriber[], products: ProductNow[], log: PushSend[], s: Pick<PushSettings, 'autoBackInStock' | 'autoPriceDrop' | 'minDropPct'>): Alert[] {
  const out: Alert[] = [];
  const live = subs.filter((x) => !x.removed && x.permission === 'granted');
  const lastView = (sub: PushSubscriber, pid: string) => [...sub.viewed].reverse().find((v) => v.pid === pid);
  const sentAfter = (sub: string, pid: string, kind: Alert['kind'], since: number) => log.filter((x) => x.kind === kind && x.pid === pid && x.at >= since && x.deliveries.some((d) => d.sub === sub));
  for (const p of products) {
    if (s.autoBackInStock && p.inStock) {
      const subsIn = live.filter((sub) => { const v = lastView(sub, p.pid); return v && !v.inStock && !sentAfter(sub.id, p.pid, 'backInStock', v.at).length; }).map((x) => x.id);
      if (subsIn.length) out.push({ kind: 'backInStock', pid: p.pid, subs: subsIn, price: p.price });
    }
    if (s.autoPriceDrop) {
      let was = 0;
      const subsDrop = live.filter((sub) => {
        const v = lastView(sub, p.pid);
        if (!v || !p.inStock || p.price > v.price * (1 - s.minDropPct / 100)) return false;
        const prior = sentAfter(sub.id, p.pid, 'priceDrop', v.at);
        if (prior.some((x) => (x.deliveries.length && priceOf(x) <= p.price))) return false;
        was = Math.max(was, v.price);
        return true;
      }).map((x) => x.id);
      if (subsDrop.length) out.push({ kind: 'priceDrop', pid: p.pid, subs: subsDrop, price: p.price, was });
    }
  }
  return out;
}
const priceOf = (x: PushSend) => x.price ?? Infinity;

/** Text of an automatic alert in the subscriber's language. */
export function alertText(a: Alert, name: L, lang: 'ar' | 'en', money: (v: number) => string): { title: string; body: string; link: string } {
  const n = name[lang];
  if (a.kind === 'backInStock') return { title: lang === 'ar' ? 'رجع للمخزون' : 'Back in stock', body: lang === 'ar' ? `«${n}» متوفر الآن.` : `“${n}” is available again.`, link: `/p/${a.pid}` };
  return { title: lang === 'ar' ? 'نزل السعر' : 'Price drop', body: lang === 'ar' ? `«${n}» صار بـ ${money(a.price)} بدل ${money(a.was ?? a.price)}.` : `“${n}” is now ${money(a.price)} (was ${money(a.was ?? a.price)}).`, link: `/p/${a.pid}` };
}
