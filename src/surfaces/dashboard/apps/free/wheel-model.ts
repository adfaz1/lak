// Prize wheel (free app «wheel»): rules only. 4–12 slices, each a prize (percent off, riyals off, free shipping) or
// «better luck next time», with a weight that sets its stated odds and an optional quantity cap; an exhausted prize
// drops out and the odds of the rest update. One spin per email or Saudi mobile (normalised), only with an explicit
// consent tick; each win is a unique single-use coupon in the store's coupons (growth.ts, origin 'wheel'), so the code
// works at checkout like any other. The pick is weighted random from a number in [0, 1) — seedable in tests.
import type { L, Order } from '../../../merchant/domain';
import { total } from '../../../merchant/domain';
import { hashOf, type Coupon } from '../../../merchant/growth';
import type { Customer } from '../../../merchant/workspace';
import { mobileKey, validEmail } from './livechat-model';
import { plusDays, upsertConsent, findByContact } from './popup-model';
import { RULES_DEFAULTS, rulesProblems, type DisplayRules, type RulesError } from './overlay-model';

export type PrizeKind = 'percent' | 'fixed' | 'freeShip' | 'none';
export const PRIZE_KINDS: PrizeKind[] = ['percent', 'fixed', 'freeShip', 'none'];
export interface Slice {
  id: string;
  kind: PrizeKind;
  /** Percent (1–90) or halalas for a fixed discount; ignored for free shipping and «none». */
  value: number;
  /** Relative chance (1–1000). */
  weight: number;
  /** How many of this prize can be won in total (null = no limit). */
  cap: number | null;
}
export interface WheelSettings {
  slices: Slice[];
  validDays: number;
  /** Minimum order for the prize codes, halalas (0 = none). */
  minSpend: number;
  channel: 'email' | 'mobile';
  headline: L;
  rules: DisplayRules;
}
export const WHEEL_DEFAULTS: WheelSettings = {
  slices: [
    { id: 's1', kind: 'percent', value: 5, weight: 30, cap: null },
    { id: 's2', kind: 'none', value: 0, weight: 30, cap: null },
    { id: 's3', kind: 'percent', value: 10, weight: 15, cap: null },
    { id: 's4', kind: 'freeShip', value: 0, weight: 15, cap: null },
    { id: 's5', kind: 'fixed', value: 2000, weight: 8, cap: 50 },
    { id: 's6', kind: 'percent', value: 20, weight: 2, cap: 10 },
  ],
  validDays: 7, minSpend: 15000, channel: 'email',
  headline: { ar: 'لف العجلة واربح خصمًا', en: 'Spin the wheel to win a discount' },
  rules: { ...RULES_DEFAULTS, delaySec: 10, capDays: 3 },
};

export type WheelError = 'count' | 'weight' | 'prize' | 'percent' | 'fixed' | 'cap' | 'valid' | 'minSpend' | 'fixedOverMin' | 'headline' | RulesError;
const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
/** Highest fixed prize: SAR 1,000. */
export const MAX_FIXED = 100_000;

export function wheelProblems(s: WheelSettings): WheelError[] {
  const out = new Set<WheelError>();
  if (s.slices.length < 4 || s.slices.length > 12) out.add('count');
  for (const x of s.slices) {
    if (!int(x.weight, 1, 1000)) out.add('weight');
    if (x.kind === 'percent' && !int(x.value, 1, 90)) out.add('percent');
    if (x.kind === 'fixed' && !int(x.value, 100, MAX_FIXED)) out.add('fixed');
    if (x.cap !== null && !int(x.cap, 1, 100_000)) out.add('cap');
  }
  if (!s.slices.some((x) => x.kind !== 'none')) out.add('prize');
  if (!int(s.validDays, 1, 90)) out.add('valid');
  if (!int(s.minSpend, 0, 10_000_000)) out.add('minSpend');
  // A fixed prize must be smaller than the minimum order, or it could make an order free.
  const topFixed = Math.max(0, ...s.slices.filter((x) => x.kind === 'fixed').map((x) => x.value));
  if (topFixed > 0 && !out.has('minSpend') && s.minSpend <= topFixed) out.add('fixedOverMin');
  if (!s.headline.ar.trim() || !s.headline.en.trim() || s.headline.ar.length > 80 || s.headline.en.length > 80) out.add('headline');
  for (const e of rulesProblems(s.rules)) out.add(e);
  return [...out];
}

/** Wins so far per slice id. */
export type Won = Record<string, number>;
export const available = (x: Slice, won: Won) => x.cap === null || (won[x.id] ?? 0) < x.cap;

/** The real odds now, in percent (one decimal), after exhausted prizes drop out. */
export function odds(slices: Slice[], won: Won): { id: string; pct: number; left: number | null; out: boolean }[] {
  const sum = slices.filter((x) => available(x, won)).reduce((a, x) => a + x.weight, 0);
  return slices.map((x) => {
    const on = available(x, won);
    return { id: x.id, pct: on && sum ? Math.round((x.weight / sum) * 1000) / 10 : 0, left: x.cap === null ? null : Math.max(0, x.cap - (won[x.id] ?? 0)), out: !on };
  });
}
/** The wheel only runs while at least one real prize is left (never a wheel of «better luck» only). */
export const prizeLeft = (slices: Slice[], won: Won) => slices.some((x) => x.kind !== 'none' && available(x, won));

/** Weighted pick among available slices; `r` in [0, 1). Returns the slice index. */
export function pickSlice(slices: Slice[], won: Won, r: number): number {
  const live = slices.map((x, i) => ({ x, i })).filter(({ x }) => available(x, won));
  const sum = live.reduce((a, { x }) => a + x.weight, 0);
  let t = Math.min(Math.max(r, 0), 0.999999999) * sum;
  for (const { x, i } of live) { if (t < x.weight) return i; t -= x.weight; }
  return live[live.length - 1].i;
}

/** Small seedable generator (mulberry32) for tests and reproducible picks. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Final rotation (degrees, clockwise) so the pointer at the top lands inside slice `index`. Slice i spans
 * [i·seg, (i+1)·seg) clockwise from the top; `jitter` in [0, 1) moves the stop within the middle 70% of the slice.
 */
export function landingAngle(index: number, n: number, turns: number, jitter: number): number {
  const seg = 360 / n;
  const inSlice = seg * (0.15 + 0.7 * jitter);
  return turns * 360 + (360 - (index * seg + inSlice));
}
/** Which slice is under the top pointer after rotating by `deg` clockwise. */
export const sliceAt = (deg: number, n: number) => Math.floor((((360 - (deg % 360)) % 360) / (360 / n))) % n;

export type SpinError = 'contact' | 'consent';
export function spinProblems(channel: WheelSettings['channel'], contact: string, consent: boolean): SpinError[] {
  const out: SpinError[] = [];
  if (channel === 'email' ? !validEmail(contact) : !mobileKey(contact)) out.push('contact');
  if (!consent) out.push('consent');
  return out;
}
/** One spin per person: lower-cased email, or the last nine digits of a Saudi mobile. */
export const contactKey = (channel: 'email' | 'mobile', contact: string) => (channel === 'email' ? `e:${contact.trim().toLowerCase()}` : `m:${mobileKey(contact) ?? ''}`);

export interface Spin { id: string; at: number; key: string; customerId: string; slice: string; kind: PrizeKind; value: number; code?: string; created: boolean }

/** Single-use code: "WIN" + 6 letters/digits (no 0/O/1/I), unique among the store's coupons. */
export function wheelCode(seed: string, taken: Set<string>): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let n = 0; ; n++) {
    let h = hashOf(`${seed}#${n}`), out = 'WIN';
    for (let i = 0; i < 6; i++) { out += A[h % A.length]; h = Math.floor(h / A.length) || hashOf(out); }
    if (!taken.has(out)) return out;
  }
}

export const wonCounts = (spins: Spin[]): Won => spins.reduce<Won>((m, x) => (x.kind === 'none' ? m : { ...m, [x.slice]: (m[x.slice] ?? 0) + 1 }), {});

export type SpinResult =
  | { ok: true; repeat: false; spin: Spin; customers: Customer[]; coupons: Coupon[] }
  | { ok: true; repeat: true; spin: Spin }
  | { ok: false; reason: 'noPrize' };

/** A visitor spins. The same email/mobile gets its earlier result back, never a second spin. */
export function spin(state: { customers: Customer[]; coupons: Coupon[]; spins: Spin[] }, s: WheelSettings, contact: string, now: number, today: string, r: number): SpinResult {
  const key = contactKey(s.channel, contact);
  const prior = state.spins.find((x) => x.key === key);
  if (prior) return { ok: true, repeat: true, spin: prior };
  // The same customer by another spelling of the contact (e.g. an existing customer's mobile with spaces) also counts.
  const known = findByContact(state.customers, s.channel, contact);
  const byCustomer = known && state.spins.find((x) => x.customerId === known.id && x.key.startsWith(key.slice(0, 2)));
  if (byCustomer) return { ok: true, repeat: true, spin: byCustomer };
  const won = wonCounts(state.spins);
  if (!prizeLeft(s.slices, won)) return { ok: false, reason: 'noPrize' };
  const slice = s.slices[pickSlice(s.slices, won, r)];
  const u = upsertConsent(state.customers, s.channel, contact, today);
  const base: Spin = { id: `SP-${state.spins.length + 1}-${now.toString(36)}`, at: now, key, customerId: u.customer.id, slice: slice.id, kind: slice.kind, value: slice.value, created: u.created };
  if (slice.kind === 'none') return { ok: true, repeat: false, spin: base, customers: u.customers, coupons: state.coupons };
  const code = wheelCode(`${key}:${now}`, new Set(state.coupons.map((c) => c.code)));
  const coupon: Coupon = {
    code, type: slice.kind === 'percent' ? 'percent' : slice.kind === 'fixed' ? 'fixed' : 'freeShip', value: slice.kind === 'freeShip' ? 0 : slice.value,
    minSpend: s.minSpend, limitTotal: 1, limitPerCustomer: 1, used: 0, starts: today, ends: plusDays(today, s.validDays), status: 'active', origin: 'wheel',
  };
  return { ok: true, repeat: false, spin: { ...base, code }, customers: u.customers, coupons: [...state.coupons, coupon] };
}

export interface WheelStats { spins: number; wins: number; issued: number; used: number; orders: number; revenue: number; perSlice: Record<string, number>; newCustomers: number }
/** Spins, wins per prize, codes used (coupon use count) and the paid orders that used a wheel code. */
export function wheelStats(spins: Spin[], coupons: Coupon[], orders: Order[]): WheelStats {
  const codes = new Set(spins.map((x) => x.code).filter((c): c is string => !!c));
  const paid = orders.filter((o) => o.coupon && codes.has(o.coupon) && (o.pay === 'paid' || o.pay === 'partially_refunded') && !o.cancelled);
  return {
    spins: spins.length, wins: codes.size, issued: codes.size, used: coupons.filter((c) => codes.has(c.code) && c.used > 0).length,
    orders: paid.length, revenue: paid.reduce((a, o) => a + total(o), 0), perSlice: wonCounts(spins), newCustomers: spins.filter((x) => x.created).length,
  };
}

/** Slice text, e.g. «خصم ١٠٪», «خصم ٢٠ ر.س», «شحن مجاني», «حظ أوفر». */
export function sliceLabel(x: Pick<Slice, 'kind' | 'value'>, lang: 'ar' | 'en'): string {
  if (x.kind === 'percent') return lang === 'ar' ? `خصم ${x.value}٪` : `${x.value}% off`;
  if (x.kind === 'fixed') return lang === 'ar' ? `خصم ${x.value / 100} ر.س` : `SAR ${x.value / 100} off`;
  if (x.kind === 'freeShip') return lang === 'ar' ? 'شحن مجاني' : 'Free shipping';
  return lang === 'ar' ? 'حظ أوفر' : 'Better luck';
}
