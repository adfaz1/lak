// Marketing home: pure rules for the season header, the prefilled season plan (coupon + bundle + reminder, all drafts),
// the four groups that replace the eleven tabs, and the goal numbers read from real data. No React, no stores.
import type { L } from '../../merchant/domain';
import type { Order } from '../../merchant/domain';
import type { Product } from '../../merchant/catalog';
import type { Coupon } from '../../merchant/growth';
import { OCCASIONS, addDays, codeFor, daysBetween, type Occasion } from '../calendar/model';

/* ---------- Season ---------- */

/** The next occasion that has not ended (by start date), with days left and the day preparation should start. */
export function nextSeason(today: string, list: Occasion[] = OCCASIONS) {
  const o = list.filter((x) => x.end >= today).sort((a, b) => (a.start < b.start ? -1 : 1))[0];
  if (!o) return null;
  const prepFrom = addDays(o.start, -o.prepDays);
  return { o, inDays: Math.max(0, daysBetween(today, o.start)), prepFrom, running: o.start <= today, prepNow: prepFrom <= today };
}

/* ---------- Season plan: coupon + bundle + reminder ---------- */

export interface SeasonPlan {
  coupon: { code: string; pct: number; starts: string; ends: string };
  bundle: { code: string; category: string; categoryName: L; qty: number; price: number; usual: number } | null;
  reminder: { day: string; text: L };
}

const freeCode = (code: string, taken: string[]) => {
  if (!taken.includes(code)) return code;
  for (const s of 'BCDEFGH') if (!taken.includes(`${code.slice(0, 15)}${s}`)) return `${code.slice(0, 15)}${s}`;
  return `${code.slice(0, 12)}${Date.now().toString(36).slice(-4).toUpperCase()}`;
};
/** Round halalas to the nearest 5 riyals, never below 5 riyals. */
const round5 = (h: number) => Math.max(500, Math.round(h / 500) * 500);

/**
 * A prefilled plan for an occasion. The coupon runs through the occasion (10% off, once per customer). The bundle
 * takes the category with the most active products (at least 3): any 3 of them for about 85% of the three cheapest,
 * so every set of 3 saves at least 15%. The reminder is on the day preparation starts (today if that day passed).
 */
export function seasonPlan(o: Occasion, today: string, products: Product[], coupons: Coupon[]): SeasonPlan {
  const taken = coupons.map((c) => c.code);
  const code = freeCode(codeFor(o.name.en, o.start), taken);
  const live = products.filter((p) => p.status === 'active' && p.price > 0);
  const cats = new Map<string, Product[]>();
  for (const p of live) cats.set(p.category.en, [...(cats.get(p.category.en) ?? []), p]);
  const best = [...cats.entries()].filter(([, ps]) => ps.length >= 3).sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))[0];
  let bundle: SeasonPlan['bundle'] = null;
  if (best) {
    const cheap = best[1].map((p) => p.price).sort((a, b) => a - b).slice(0, 3);
    const usual = cheap.reduce((s, x) => s + x, 0);
    const bcode = freeCode(`${o.name.en.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'SEASON'}BOX${o.start.slice(2, 4)}`, [...taken, code]);
    bundle = { code: bcode, category: best[0], categoryName: best[1][0].category, qty: 3, price: Math.min(round5(usual * 0.85), usual - 100), usual };
  }
  const prep = addDays(o.start, -o.prepDays);
  return {
    coupon: { code, pct: 10, starts: o.start < today ? today : o.start, ends: o.end },
    bundle,
    reminder: { day: prep < today ? today : prep, text: { ar: `ابدأ تجهيز ${o.name.ar}: راجع المسودات وفعّلها`, en: `Start preparing ${o.name.en}: review the drafts and activate them` } },
  };
}

/** The draft offers a plan creates. Both are drafts: nothing reaches the checkout until the merchant activates them. */
export function planCoupons(p: SeasonPlan): Coupon[] {
  const c: Coupon = { code: p.coupon.code, type: 'percent', value: p.coupon.pct, minSpend: 0, limitTotal: null, limitPerCustomer: 1, used: 0, starts: p.coupon.starts, ends: p.coupon.ends, status: 'draft' };
  if (!p.bundle) return [c];
  return [c, {
    code: p.bundle.code, type: 'bundle', value: 0, minSpend: 0, limitTotal: null, limitPerCustomer: null, used: 0, starts: p.coupon.starts, ends: p.coupon.ends,
    status: 'draft', auto: true, scope: { kind: 'category', ids: [p.bundle.category] }, bundle: { qty: p.bundle.qty, price: p.bundle.price },
  }];
}

export type PlanIssue = 'pct' | 'price' | 'code';
/** A plan the merchant edited: percent 1–90, bundle price above zero and below the usual price, a free Latin code. */
export function planIssues(p: SeasonPlan, taken: string[]): PlanIssue[] {
  const out: PlanIssue[] = [];
  if (!Number.isInteger(p.coupon.pct) || p.coupon.pct < 1 || p.coupon.pct > 90) out.push('pct');
  if (p.bundle && (!(p.bundle.price > 0) || p.bundle.price >= p.bundle.usual)) out.push('price');
  if (!/^[A-Z0-9]{4,16}$/.test(p.coupon.code) || taken.includes(p.coupon.code)) out.push('code');
  return out;
}

/* ---------- The four groups that replace the eleven tabs ---------- */

export type MTab = 'coupons' | 'carts' | 'reminders' | 'campaigns' | 'loyalty' | 'gift-cards' | 'reviews' | 'wallet' | 'cashback' | 'affiliates' | 'influencers';
export type MGroup = 'offers' | 'messages' | 'loyalty' | 'partners';
export const GROUPS: { id: MGroup; tabs: MTab[] }[] = [
  { id: 'offers', tabs: ['coupons'] },
  { id: 'messages', tabs: ['carts', 'reminders', 'campaigns', 'reviews'] },
  { id: 'loyalty', tabs: ['loyalty', 'wallet', 'cashback', 'gift-cards'] },
  { id: 'partners', tabs: ['affiliates', 'influencers'] },
];
export const groupOf = (t: MTab): MGroup => GROUPS.find((g) => g.tabs.includes(t))!.id;

/**
 * Old addresses keep working. The coupons list used to live at the bare `/dashboard/marketing` (with `view`, `q`,
 * `type`, `how`) and `/dashboard/marketing/coupons`; both now go to `/dashboard/marketing/offers` with the same query.
 * Returns the address to replace with, or null when the address is current.
 */
export function legacyRedirect(path: string[], query: URLSearchParams): string | null {
  const listKeys = ['view', 'q', 'type', 'how'];
  if (path.length === 0 && !query.get('tab') && listKeys.some((k) => query.has(k))) return `/dashboard/marketing/offers${query.toString() ? `?${query}` : ''}`;
  if (path.length === 1 && path[0] === 'coupons') return `/dashboard/marketing/offers${query.toString() ? `?${query}` : ''}`;
  if (path.length === 0 && query.get('tab') === 'coupons') { const q = new URLSearchParams(query); q.delete('tab'); return `/dashboard/marketing/offers${q.toString() ? `?${q}` : ''}`; }
  return null;
}

/* ---------- Goal numbers from real data ---------- */

/** Discounts given on paid orders in the last `days` (order book), and how many orders carried one. */
export function discountsGiven(orders: Order[], days = 30) {
  const mine = orders.filter((o) => o.pay !== 'failed' && (o.discount ?? 0) > 0 && o.hoursAgo <= days * 24);
  return { orders: mine.length, amount: mine.reduce((s, o) => s + (o.discount ?? 0), 0) };
}
/** Offers by state, for the goal cards: live (active and started), drafts, and of which kinds. */
export function offerCounts(coupons: Coupon[], kinds: Coupon['type'][], today: string, auto?: boolean) {
  const mine = coupons.filter((c) => !c.origin && kinds.includes(c.type) && (auto === undefined || !!c.auto === auto));
  const live = mine.filter((c) => c.status === 'active' && c.starts <= today && (!c.ends || c.ends >= today));
  return { live: live.length, drafts: mine.filter((c) => c.status === 'draft').length, total: mine.length };
}
