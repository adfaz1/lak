// Product subscriptions (free app «subscribe»): pure rules. Which products can be subscribed to, the periods offered,
// the subscribe discount, the minimum number of deliveries, renewal dates (month ends kept honest), what the shopper
// can change, which renewals are due, the renewal order itself, reminders and results. Dates are Riyadh calendar
// days as YYYY-MM-DD; money is integer halalas.
import type { L, Order as MOrder } from '../../../merchant/domain';

export type IntervalId = 'w1' | 'w2' | 'm1' | 'm2' | 'm3';
export interface IntervalDef { id: IntervalId; days?: number; months?: number; /** Deliveries in an average month. */ perMonth: number; label: L; every: L }
export const INTERVALS: IntervalDef[] = [
  { id: 'w1', days: 7, perMonth: 52 / 12, label: { ar: 'كل أسبوع', en: 'Every week' }, every: { ar: 'أسبوعيًا', en: 'weekly' } },
  { id: 'w2', days: 14, perMonth: 26 / 12, label: { ar: 'كل أسبوعين', en: 'Every 2 weeks' }, every: { ar: 'كل أسبوعين', en: 'every 2 weeks' } },
  { id: 'm1', months: 1, perMonth: 1, label: { ar: 'كل شهر', en: 'Every month' }, every: { ar: 'شهريًا', en: 'monthly' } },
  { id: 'm2', months: 2, perMonth: 1 / 2, label: { ar: 'كل شهرين', en: 'Every 2 months' }, every: { ar: 'كل شهرين', en: 'every 2 months' } },
  { id: 'm3', months: 3, perMonth: 1 / 3, label: { ar: 'كل ٣ أشهر', en: 'Every 3 months' }, every: { ar: 'كل ٣ أشهر', en: 'every 3 months' } },
];
export const intervalOf = (id: IntervalId) => INTERVALS.find((i) => i.id === id) ?? INTERVALS[2];

export const MAX_PCT = 50;
export const MAX_MIN_CYCLES = 24;
export const MAX_REMIND = 14;

export interface SubscribeSettings {
  /** Products shoppers can subscribe to (only products that ship are offered). */
  productIds: string[];
  intervals: IntervalId[];
  /** Subscribe discount on every delivery, %. 0 = no discount. */
  pct: number;
  /** Deliveries the shopper commits to before cancelling (0 = cancel any time). Pausing and skipping stay allowed. */
  minCycles: number;
  /** Days before each renewal to remind the shopper (0 = no reminder). */
  remindDays: number;
}
export const SUBSCRIBE_DEFAULTS: SubscribeSettings = { productIds: [], intervals: ['w2', 'm1', 'm2'], pct: 10, minCycles: 0, remindDays: 3 };

export type SubscribeError = 'products' | 'intervals' | 'pct' | 'min' | 'remind';
const whole = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
export function subscribeProblems(s: SubscribeSettings): SubscribeError[] {
  const e: SubscribeError[] = [];
  if (!s.productIds.length) e.push('products');
  if (!s.intervals.length) e.push('intervals');
  if (!whole(s.pct, 0, MAX_PCT)) e.push('pct');
  if (!whole(s.minCycles, 0, MAX_MIN_CYCLES)) e.push('min');
  if (!whole(s.remindDays, 0, MAX_REMIND)) e.push('remind');
  return e;
}

/* ───────────── Dates ───────────── */

const parse = (d: string) => { const [y, m, day] = d.split('-').map(Number); return { y, m, day }; };
const fmt = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export function addDays(date: string, n: number): string {
  const { y, m, day } = parse(date);
  return new Date(Date.UTC(y, m - 1, day + n)).toISOString().slice(0, 10);
}
/** Add months keeping the anchor day (the day the subscription started); a short month uses its last day. */
export function addMonths(date: string, n: number, anchor?: number): string {
  const { y, m, day } = parse(date);
  const idx = y * 12 + (m - 1) + n;
  const ny = Math.floor(idx / 12), nm = (idx % 12) + 1;
  return fmt(ny, nm, Math.min(anchor ?? day, daysIn(ny, nm)));
}
export function addInterval(date: string, iv: IntervalId, anchor?: number): string {
  const d = intervalOf(iv);
  return d.months ? addMonths(date, d.months, anchor) : addDays(date, d.days!);
}
export const daysBetween = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);

/* ───────────── Price ───────────── */

/** Unit price with the subscribe discount (whole halalas, rounded once per unit). */
export const subUnit = (unit: number, pct: number) => unit - Math.round((unit * pct) / 100);
/** The discount a subscribed bag line gets. */
export const lineOff = (unit: number, qty: number, pct: number) => (unit - subUnit(unit, pct)) * qty;

export interface BagLine { productId: string; vid: string; qty: number; unit: number; gift?: boolean }
/** The shopper's choice per product: the period they subscribe at. */
export type Choices = Record<string, IntervalId>;
/** Lines that will become a subscription (product offered, period offered) and the discount they get in the bag. */
export function subscribedLines<T extends BagLine>(lines: T[], choices: Choices, s: SubscribeSettings): { lines: (T & { interval: IntervalId })[]; off: number } {
  const out = lines.flatMap((l) => {
    const iv = choices[l.productId];
    return !l.gift && iv && s.productIds.includes(l.productId) && s.intervals.includes(iv) ? [{ ...l, interval: iv }] : [];
  });
  return { lines: out, off: out.reduce((a, l) => a + lineOff(l.unit, l.qty, s.pct), 0) };
}

/* ───────────── The subscription record ───────────── */

export type SubStatus = 'active' | 'paused' | 'cancelled';
export type SubEvent = 'created' | 'renewed' | 'skipped' | 'interval' | 'paused' | 'resumed' | 'cancelled' | 'reminded' | 'renewSkipped';
export interface SubItem { productId: string; sku: string; name: L; variant?: L; qty: number; /** Price before the subscribe discount when subscribed. */ base: number; /** Stored price per unit for every delivery. */ unit: number }
export interface SubLog { at: number; who: 'customer' | 'merchant' | 'system'; what: SubEvent; note?: string }
export interface Subscription {
  id: string;
  customerId?: string;
  customer: L;
  phone?: string;
  city: L;
  address?: MOrder['address'];
  firstRef: string;
  items: SubItem[];
  interval: IntervalId;
  pct: number;
  /** Terms the shopper accepted at checkout (kept even if the merchant changes the setting later). */
  minCycles: number;
  /** Delivery fee per renewal, as charged on the first order. */
  ship: number;
  /** Day of month the subscription started on (monthly periods keep it). */
  anchor: number;
  start: string;
  /** Date of the last delivery ordered (first order or renewal). */
  last: string;
  next: string;
  status: SubStatus;
  /** Deliveries ordered so far (the first order counts). */
  cycles: number;
  orders: string[];
  log: SubLog[];
  /** The renewal date a reminder was already sent for. */
  remindedFor?: string;
  /** Why the last due renewal was not created (stock, product off sale). */
  blocked?: { date: string; reason: 'stock' | 'inactive' };
  cancelledAt?: number;
}

export const cyclePrice = (s: Pick<Subscription, 'items'>) => s.items.reduce((a, i) => a + i.unit * i.qty, 0);

/** Make the subscription records for one placed order: one per period chosen. */
export function newSubscriptions(o: {
  ref: string; at: number; today: string; customerId?: string; customer: L; phone?: string; city: L; address?: MOrder['address']; ship: number;
  lines: { productId: string; sku: string; name: L; variant?: L; qty: number; unit: number; interval: IntervalId }[];
}, s: SubscribeSettings, idFor: (i: number) => string): Subscription[] {
  const groups = [...new Set(o.lines.map((l) => l.interval))];
  const anchor = Number(o.today.slice(8, 10));
  return groups.map((iv, i) => ({
    id: idFor(i), customerId: o.customerId, customer: o.customer, phone: o.phone, city: o.city, address: o.address, firstRef: o.ref,
    items: o.lines.filter((l) => l.interval === iv).map((l) => ({ productId: l.productId, sku: l.sku, name: l.name, variant: l.variant, qty: l.qty, base: l.unit, unit: subUnit(l.unit, s.pct) })),
    interval: iv, pct: s.pct, minCycles: s.minCycles, ship: i === 0 ? o.ship : 0, anchor, start: o.today, last: o.today, next: addInterval(o.today, iv, anchor),
    status: 'active', cycles: 1, orders: [o.ref], log: [{ at: o.at, who: 'customer', what: 'created' }],
  }));
}

/* ───────────── What the shopper (or merchant) can change ───────────── */

const push = (s: Subscription, who: SubLog['who'], what: SubEvent, at: number, note?: string): Subscription => ({ ...s, log: [...s.log, { at, who, what, ...(note ? { note } : {}) }] });

/** Deliveries still owed before cancelling is allowed (0 = may cancel). */
export const cyclesLeft = (s: Pick<Subscription, 'minCycles' | 'cycles'>) => Math.max(0, s.minCycles - s.cycles);
export const canCancel = (s: Subscription) => s.status !== 'cancelled' && cyclesLeft(s) === 0;

/** Skip the next delivery: the date moves one period on; nothing is ordered and it does not count as a delivery. */
export function skipNext(s: Subscription, who: SubLog['who'], at: number): Subscription {
  if (s.status !== 'active') return s;
  const from = s.next;
  return push({ ...s, next: addInterval(s.next, s.interval, s.anchor), remindedFor: undefined, blocked: undefined }, who, 'skipped', at, from);
}

/** A new period: the next date is one new period after the last delivery, never earlier than tomorrow. */
export function changeInterval(s: Subscription, iv: IntervalId, today: string, who: SubLog['who'], at: number): Subscription {
  if (s.status === 'cancelled' || iv === s.interval) return s;
  let next = addInterval(s.last, iv, s.anchor);
  if (next <= today) next = addDays(today, 1);
  return push({ ...s, interval: iv, next, remindedFor: undefined }, who, 'interval', at, iv);
}

export const pause = (s: Subscription, who: SubLog['who'], at: number): Subscription => (s.status === 'active' ? push({ ...s, status: 'paused' }, who, 'paused', at) : s);

/** Resume: a date that passed while paused moves to tomorrow, so nothing is ordered behind the shopper's back. */
export function resume(s: Subscription, today: string, who: SubLog['who'], at: number): Subscription {
  if (s.status !== 'paused') return s;
  return push({ ...s, status: 'active', next: s.next <= today ? addDays(today, 1) : s.next, remindedFor: undefined }, who, 'resumed', at);
}

/** The shopper may cancel once the minimum is met; the merchant may always cancel (`force`). */
export function cancel(s: Subscription, who: SubLog['who'], at: number, force = false): { sub: Subscription; ok: boolean; left: number } {
  const left = cyclesLeft(s);
  if (s.status === 'cancelled') return { sub: s, ok: false, left };
  if (left > 0 && !force) return { sub: s, ok: false, left };
  return { sub: push({ ...s, status: 'cancelled', cancelledAt: at }, who, 'cancelled', at), ok: true, left };
}

/* ───────────── Renewals ───────────── */

export const isDue = (s: Subscription, today: string) => s.status === 'active' && s.next <= today;

export interface RenewalPlan { sub: Subscription; ok: boolean; reason?: 'stock' | 'inactive'; amount: number }
/**
 * Due renewals and whether each can be created now: every product still on sale and enough sellable stock for the
 * quantity (re-checked at creation, never assumed from the first order).
 */
export function planRenewals(subs: Subscription[], today: string, check: { active: (productId: string) => boolean; sellable: (sku: string) => number }): RenewalPlan[] {
  return subs.filter((s) => isDue(s, today)).map((s) => {
    const amount = cyclePrice(s) + s.ship;
    if (s.items.some((i) => !check.active(i.productId))) return { sub: s, ok: false, reason: 'inactive' as const, amount };
    if (s.items.some((i) => check.sellable(i.sku) < i.qty)) return { sub: s, ok: false, reason: 'stock' as const, amount };
    return { sub: s, ok: true, amount };
  });
}

export const RENEWAL_TAG = 'تجديد اشتراك';
/**
 * The renewal order in the merchant's order book: the stored price per unit, the first order's delivery fee, waiting
 * for payment through a payment link (collection is simulated: no card is charged). Stock is held once it is paid.
 */
export function renewalOrder(s: Subscription, ref: string, now: number, payDays = 3): MOrder {
  const items = s.items.map((i) => ({ name: i.name, qty: i.qty, unit: i.unit, sku: i.sku, ...(i.variant ? { variant: i.variant } : {}) }));
  return {
    ref, customer: s.customer, city: s.city, hoursAgo: 0, pay: 'failed', ful: 'none', ship: 'none', fee: s.ship, items,
    log: [{ when: 'now', who: 'system', kind: 'created', actor: 'system', role: 'system', at: now }],
    confirmed: true, channel: 'online', fulfilments: [], refunds: [], slips: 0, settled: false, customerId: s.customerId, placedAt: now,
    manual: { pay: 'link' }, payDue: now + payDays * 86_400_000, tags: [RENEWAL_TAG],
    contact: { phone: s.phone },
    ...(s.address ? { address: s.address } : {}),
    customerNote: `تجديد الاشتراك ${s.id} · Subscription ${s.id} renewal`,
    activity: [{ kind: 'manualCreated', at: now, actor: 'system', role: 'system', text: 'link' }],
  };
}

/** After the renewal order exists: one more delivery, the next date one period on. */
export function renewed(s: Subscription, ref: string, at: number, today: string): Subscription {
  return push({ ...s, last: today, cycles: s.cycles + 1, orders: [...s.orders, ref], next: addInterval(s.next, s.interval, s.anchor), remindedFor: undefined, blocked: undefined }, 'system', 'renewed', at, ref);
}
export const renewBlocked = (s: Subscription, reason: 'stock' | 'inactive', at: number): Subscription =>
  s.blocked?.date === s.next && s.blocked.reason === reason ? s : push({ ...s, blocked: { date: s.next, reason } }, 'system', 'renewSkipped', at, reason);

/* ───────────── Reminders ───────────── */

/** Active subscriptions whose reminder day has come and that were not reminded for this renewal date yet. */
export function remindersDue(subs: Subscription[], today: string, days: number): Subscription[] {
  if (days <= 0) return [];
  return subs.filter((s) => s.status === 'active' && s.remindedFor !== s.next && daysBetween(today, s.next) <= days && daysBetween(today, s.next) >= 0);
}
export const reminded = (s: Subscription, at: number) => push({ ...s, remindedFor: s.next }, 'system', 'reminded', at, s.next);

/* ───────────── Results ───────────── */

export function subMetrics(subs: Subscription[]) {
  const active = subs.filter((s) => s.status === 'active');
  const cancelled = subs.filter((s) => s.status === 'cancelled').length;
  const subscribers = new Set(active.map((s) => s.customerId ?? s.phone ?? s.id)).size;
  // Monthly recurring value: each active subscription's stored price per delivery × deliveries in an average month.
  const monthly = Math.round(active.reduce((a, s) => a + cyclePrice(s) * intervalOf(s.interval).perMonth, 0));
  return { subscribers, active: active.length, paused: subs.filter((s) => s.status === 'paused').length, cancelled, total: subs.length, churn: subs.length ? Math.round((cancelled / subs.length) * 100) : 0, monthly };
}
