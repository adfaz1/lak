// Own delivery drivers (free app «drivers»): rules only, no React and no stores. The merchant keeps a list of drivers
// (Saudi mobile, cities they cover, active or not), hands ready orders to them, and each driver works from a private
// signed link. A delivery moves assigned → picked up → on the way → delivered (customer code or photo) or failed
// (with a reason) → retried or returned to the store. Cash collected on delivery is counted per driver until the
// merchant settles it; a settlement that does not match what was collected is flagged. Money is integer halalas.
import { CITIES, type L } from '../../../merchant/domain';
import { mobileKey } from './livechat-model';

/* ---------- Settings ---------- */

export type ProofMode = 'otp' | 'otpOrPhoto';
export interface DriverSettings {
  /** How a driver proves a delivery: the customer's code only, or the code or a photo. */
  proof: ProofMode;
  /** Most open deliveries a driver may hold; suggestions skip drivers at this load. */
  maxLoad: number;
}
export const DRIVER_DEFAULTS: DriverSettings = { proof: 'otpOrPhoto', maxLoad: 12 };
export type SettingsError = 'maxLoad';
export function settingsProblems(s: DriverSettings): SettingsError[] {
  return Number.isInteger(s.maxLoad) && s.maxLoad >= 1 && s.maxLoad <= 50 ? [] : ['maxLoad'];
}

/* ---------- Drivers ---------- */

export interface Driver {
  id: string;
  name: string;
  /** Saudi mobile as its last 9 digits (5XXXXXXXX). */
  phone: string;
  /** City names (Arabic, from the store's city list) the driver covers. */
  cities: string[];
  active: boolean;
  /** Link version: resetting the link bumps it, so an old link stops working. */
  key: number;
  at: number;
}

export const DRIVER_CITIES: L[] = CITIES;
export const NAME_MAX = 40;
export type DriverError = 'name' | 'phone' | 'phoneTaken' | 'cities';
export function driverProblems(d: { id?: string; name: string; phone: string; cities: string[] }, list: Driver[]): DriverError[] {
  const out: DriverError[] = [];
  const n = d.name.trim();
  if (n.length < 2 || n.length > NAME_MAX) out.push('name');
  const k = mobileKey(d.phone);
  if (!k) out.push('phone');
  else if (list.some((x) => x.id !== d.id && x.phone === k)) out.push('phoneTaken');
  if (!d.cities.length) out.push('cities');
  return out;
}
export const normPhone = (s: string) => mobileKey(s);
export const showPhone = (k: string) => `+966 ${k.slice(0, 2)} ${k.slice(2, 5)} ${k.slice(5)}`;
export const telHref = (k: string) => `tel:+966${k}`;
export const waHref = (k: string, text = '') => `https://wa.me/966${k}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const mapHref = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
export const nextDriverId = (list: Driver[]) => `DR-${list.reduce((m, d) => Math.max(m, Number(d.id.replace(/\D/g, '')) || 0), 0) + 1}`;

/* ---------- Signed links ---------- */

/** FNV-1a, 32 bits: enough to make a link unguessable inside this preview (not a security boundary). */
export function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
export const signToken = (d: Pick<Driver, 'id' | 'key'>, secret: string) => `${d.id}.${d.key}.${fnv(`${d.id}|${d.key}|${secret}`)}`;
/** The driver a link belongs to, or why it does not open: unknown/forged/old link, or the driver is paused. */
export function readToken(token: string, drivers: Driver[], secret: string): { driver: Driver } | { error: 'invalid' | 'inactive' } {
  const [id, key, sig] = token.split('.');
  const d = drivers.find((x) => x.id === id);
  if (!d || String(d.key) !== key || fnv(`${d.id}|${d.key}|${secret}`) !== sig) return { error: 'invalid' };
  if (!d.active) return { error: 'inactive' };
  return { driver: d };
}

/* ---------- Deliveries ---------- */

export type DState = 'assigned' | 'picked' | 'onway' | 'delivered' | 'failed' | 'returned';
export const OPEN_STATES: DState[] = ['assigned', 'picked', 'onway', 'failed'];
export type FailReason = 'noAnswer' | 'notHome' | 'wrongAddress' | 'refused' | 'noCash' | 'other';
export const FAIL_REASONS: FailReason[] = ['noAnswer', 'notHome', 'wrongAddress', 'refused', 'noCash', 'other'];
export const FAIL_TEXT: Record<FailReason, L> = {
  noAnswer: { ar: 'العميل لا يرد', en: 'Customer not answering' },
  notHome: { ar: 'لا أحد في العنوان', en: 'Nobody at the address' },
  wrongAddress: { ar: 'العنوان غير صحيح', en: 'Wrong address' },
  refused: { ar: 'رفض العميل الاستلام', en: 'Customer refused' },
  noCash: { ar: 'لم يتوفر المبلغ لدى العميل', en: 'Customer had no cash' },
  other: { ar: 'سبب آخر', en: 'Other reason' },
};
export interface DEvent { state: DState | 'otpWrong' | 'unassigned'; at: number; by: string; note?: string }
export interface Delivery {
  id: string;
  ref: string;
  driverId: string;
  state: DState;
  /** Code the customer receives (simulated message) and gives the driver at the door. */
  otp: string;
  /** Cash to collect at the door (halalas); 0 when paid in advance. */
  cod: number;
  at: number;
  events: DEvent[];
  /** Wrong codes entered so far. */
  wrong: number;
  reason?: FailReason;
  reasonNote?: string;
  proof?: { kind: 'otp' | 'photo'; name?: string; thumb?: string };
  /** Cash taken at the door (halalas). */
  collected?: number;
  /** Settlement that handed this cash to the store. */
  settledIn?: string;
}
export const MAX_WRONG = 5;
export const isOpen = (d: Delivery) => OPEN_STATES.includes(d.state);
export const nextDeliveryId = (list: Delivery[]) => `DL-${list.reduce((m, d) => Math.max(m, Number(d.id.replace(/\D/g, '')) || 0), 0) + 1}`;
/** The latest delivery of an order (older ones were returned or reassigned). */
export const currentOf = (list: Delivery[], ref: string) => list.reduce<Delivery | undefined>((cur, d) => (d.ref === ref ? d : cur), undefined);
export const loadOf = (list: Delivery[], driverId: string) => list.filter((d) => d.driverId === driverId && isOpen(d)).length;

/** A 4-digit code; `rnd` returns [0, 1). */
export const makeOtp = (rnd: () => number = Math.random) => String(Math.floor(rnd() * 10000)).padStart(4, '0');

/* ---------- Which orders can go to a driver ---------- */

/** What the delivery rules need to know about an order (read from the real order by the caller). */
export interface OrderFacts {
  ref: string;
  city: L;
  cancelled: boolean;
  /** Held by another app (suspicious order, COD awaiting the customer's confirmation). */
  held: boolean;
  /** Main state as the orders section shows it. */
  main: 'awaitingPay' | 'processing' | 'ready' | 'shipped' | 'delivered' | 'cancelled';
  /** Something to carry (not only downloads, codes or services). */
  ships: boolean;
}
export type AssignBlock = 'cancelled' | 'held' | 'unpaid' | 'noShip' | 'shipped' | 'delivered' | 'taken';
/** Why an order cannot be handed to a driver now; null = it can (ready, or still being packed). */
export function assignBlock(o: OrderFacts, current: Delivery | undefined): AssignBlock | null {
  if (o.cancelled || o.main === 'cancelled') return 'cancelled';
  if (o.held) return 'held';
  if (!o.ships) return 'noShip';
  if (o.main === 'awaitingPay') return 'unpaid';
  if (current && isOpen(current)) return 'taken';
  if (o.main === 'delivered') return 'delivered';
  if (o.main === 'shipped') return 'shipped';
  return null;
}

/** A driver covers a city when the order's city starts with one of theirs (e.g. «الرياض، حي الملقا»). */
export function covers(d: Pick<Driver, 'cities'>, city: L): boolean {
  return d.cities.some((c) => {
    const known = DRIVER_CITIES.find((x) => x.ar === c);
    return city.ar.trim().startsWith(c) || (!!known && city.en.trim().toLowerCase().startsWith(known.en.toLowerCase()));
  });
}

export interface Suggestion { driverId: string; why: 'zone' | 'other' }
/**
 * The best driver for an order: an active driver below the load limit who covers the city, the least loaded first
 * (ties by name). When nobody covers the city, the least loaded active driver is offered and marked «outside zone».
 */
export function suggest(city: L, drivers: Driver[], loads: Record<string, number>, maxLoad: number): Suggestion | null {
  const free = drivers.filter((d) => d.active && (loads[d.id] ?? 0) < maxLoad);
  const rank = (list: Driver[]) => [...list].sort((a, b) => (loads[a.id] ?? 0) - (loads[b.id] ?? 0) || a.name.localeCompare(b.name, 'ar'))[0];
  const zone = rank(free.filter((d) => covers(d, city)));
  if (zone) return { driverId: zone.id, why: 'zone' };
  const any = rank(free);
  return any ? { driverId: any.id, why: 'other' } : null;
}
/** Suggestions for several orders at once: each pick counts towards the next, so the work is spread. */
export function planBulk(orders: { ref: string; city: L }[], drivers: Driver[], deliveries: Delivery[], maxLoad: number): Record<string, Suggestion | null> {
  const loads: Record<string, number> = Object.fromEntries(drivers.map((d) => [d.id, loadOf(deliveries, d.id)]));
  const out: Record<string, Suggestion | null> = {};
  for (const o of orders) {
    const s = suggest(o.city, drivers, loads, maxLoad);
    out[o.ref] = s;
    if (s) loads[s.driverId] = (loads[s.driverId] ?? 0) + 1;
  }
  return out;
}

/* ---------- Status changes ---------- */

const NEXT: Record<DState, DState[]> = {
  assigned: ['picked'],
  picked: ['onway', 'delivered', 'failed'],
  onway: ['delivered', 'failed'],
  failed: ['onway', 'returned'],
  delivered: [],
  returned: [],
};
export type MoveError = 'notAllowed' | 'notReady' | 'orderClosed' | 'held' | 'reason' | 'proof';
/**
 * Whether a delivery may move to `to`. Picking up needs a packed order (label issued); a failed attempt needs a
 * reason; delivering needs proof. `order` is the live order's facts.
 */
export function moveProblem(d: Delivery, to: DState, order: { main: OrderFacts['main']; cancelled: boolean; held: boolean }, extra: { reason?: FailReason; proof?: boolean } = {}): MoveError | null {
  if (!NEXT[d.state].includes(to)) return 'notAllowed';
  if (order.cancelled || order.main === 'cancelled') return 'orderClosed';
  if (to === 'picked' && order.held) return 'held';
  if (to === 'picked' && order.main !== 'ready') return 'notReady';
  if (to !== 'picked' && to !== 'returned' && order.main !== 'shipped') return 'orderClosed';
  if (to === 'failed' && !extra.reason) return 'reason';
  if (to === 'delivered' && !extra.proof) return 'proof';
  return null;
}
export const canMove = (d: Delivery, to: DState) => NEXT[d.state].includes(to);

const latin = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
export type OtpResult = 'ok' | 'wrong' | 'locked' | 'format';
/** Check the customer's code (Arabic digits accepted). Five wrong tries lock the code; the photo can still prove it. */
export function checkOtp(d: Pick<Delivery, 'otp' | 'wrong'>, input: string): OtpResult {
  if (d.wrong >= MAX_WRONG) return 'locked';
  const v = latin(input).replace(/\s/g, '');
  if (!/^\d{4}$/.test(v)) return 'format';
  return v === d.otp ? 'ok' : d.wrong + 1 >= MAX_WRONG ? 'locked' : 'wrong';
}

/* ---------- Cash and settlement ---------- */

export interface Settlement {
  id: string;
  driverId: string;
  at: number;
  by: string;
  refs: string[];
  /** What the driver collected on those orders (halalas). */
  expected: number;
  /** What the driver handed over (halalas). */
  received: number;
  /** received − expected: negative = short, positive = over. */
  diff: number;
  note: string;
}
/** Delivered orders whose cash the driver still holds. */
export const unsettled = (list: Delivery[], driverId: string) => list.filter((d) => d.driverId === driverId && d.state === 'delivered' && (d.collected ?? 0) > 0 && !d.settledIn);
export const cashOnHand = (list: Delivery[], driverId: string) => unsettled(list, driverId).reduce((s, d) => s + (d.collected ?? 0), 0);
export type SettleFlag = 'ok' | 'short' | 'over';
export function settleMath(expected: number, received: number): { diff: number; flag: SettleFlag } {
  const diff = received - expected;
  return { diff, flag: diff === 0 ? 'ok' : diff < 0 ? 'short' : 'over' };
}
export type SettleError = 'nothing' | 'amount' | 'note';
/** A settlement needs cash to settle, a valid amount, and a note when the amount differs. */
export function settleProblems(expected: number, received: number, note: string): SettleError[] {
  if (expected <= 0) return ['nothing'];
  if (!Number.isInteger(received) || received < 0 || received > 100_000_000) return ['amount'];
  return received !== expected && note.trim().length < 3 ? ['note'] : [];
}
/** Parse riyals typed by the merchant («1,250.50», Arabic digits) to halalas; NaN when invalid. */
export function riyals(s: string): number {
  const t = latin(s).replace(/[,،\s]/g, '').replace('٫', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return Number.NaN;
  return Math.round(Number(t) * 100);
}
export const nextSettlementId = (list: Settlement[]) => `ST-${list.reduce((m, s) => Math.max(m, Number(s.id.replace(/\D/g, '')) || 0), 0) + 1}`;

/* ---------- The board ---------- */

export interface DriverDay { open: number; delivered: number; failed: number; cash: number; codToCollect: number }
/** One driver's day: open deliveries, delivered and failed since `since`, cash on hand and COD still to collect. */
export function driverDay(list: Delivery[], driverId: string, since: number): DriverDay {
  const mine = list.filter((d) => d.driverId === driverId);
  const lastAt = (d: Delivery, s: DState) => d.events.filter((e) => e.state === s).at(-1)?.at ?? 0;
  return {
    open: mine.filter(isOpen).length,
    delivered: mine.filter((d) => d.state === 'delivered' && lastAt(d, 'delivered') >= since).length,
    failed: mine.filter((d) => d.events.some((e) => e.state === 'failed' && e.at >= since)).length,
    cash: cashOnHand(list, driverId),
    codToCollect: mine.filter((d) => isOpen(d)).reduce((s, d) => s + d.cod, 0),
  };
}
/** Start of the Riyadh day (UTC+3) containing `now`. */
export const riyadhDayStart = (now: number) => { const h = 3 * 3_600_000; return Math.floor((now + h) / 86_400_000) * 86_400_000 - h; };
