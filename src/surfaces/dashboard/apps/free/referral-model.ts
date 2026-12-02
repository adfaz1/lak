// Refer-a-friend free app: pure rules. Each customer has one code and link; the friend's code is a single-use-per-
// customer percent coupon (origin 'referral'). The referrer is credited to the wallet once the friend's order is
// delivered and its return window has passed. Self-referral (same customer, mobile or email) earns nothing and the
// store page refuses to apply one's own code. Money is integer halalas; days are YYYY-MM-DD.
import type { Order } from '../../../merchant/domain';
import type { Coupon } from '../../../merchant/growth';
import type { Customer } from '../../../merchant/workspace';
import type { WalletTxn } from '../../../merchant/wallet';
import { addDays, customerOf, orderDay } from '../../../merchant/wallet';
import { hashOf } from '../../../merchant/growth';
import { total } from '../../../merchant/domain';

export interface ReferralSettings extends Record<string, unknown> {
  friendPct: number;
  /** Smallest friend's order the code works on (halalas). */
  minSpend: number;
  /** Wallet credit to the referrer per qualifying friend (halalas). */
  reward: number;
  /** Days the reward stays usable (null = never expires). */
  expiryDays: number | null;
  /** Most rewards one customer can earn. */
  maxRewards: number;
}
export const REF_DEFAULTS: ReferralSettings = { friendPct: 10, minSpend: 10_000, reward: 2_000, expiryDays: 90, maxRewards: 10 };

export type RefError = 'pct' | 'min' | 'reward' | 'expiry' | 'max' | 'walletOff';
export function refErrors(s: ReferralSettings, walletOn: boolean): RefError[] {
  const out: RefError[] = [];
  if (!Number.isInteger(s.friendPct) || s.friendPct < 1 || s.friendPct > 50) out.push('pct');
  if (!Number.isInteger(s.minSpend) || s.minSpend < 0 || s.minSpend > 1_000_000) out.push('min');
  if (!Number.isInteger(s.reward) || s.reward < 100 || s.reward > 50_000) out.push('reward');
  if (s.expiryDays !== null && (!Number.isInteger(s.expiryDays) || s.expiryDays < 7 || s.expiryDays > 730)) out.push('expiry');
  if (!Number.isInteger(s.maxRewards) || s.maxRewards < 1 || s.maxRewards > 100) out.push('max');
  if (!walletOn) out.push('walletOff');
  return out;
}

export interface Referrer { customerId: string; code: string; at: string }
/** A customer's code: "F" and five letters/digits from their id, never one already used. */
export function codeFor(customerId: string, taken: string[]): string {
  for (let i = 0; ; i++) {
    const code = `F${(hashOf(`ref:${customerId}:${i}`) % 60_466_176).toString(36).toUpperCase().padStart(5, '0')}`;
    if (!taken.includes(code)) return code;
  }
}
/** The friend's coupon for a code: percent off, once per customer, made by this app. */
export const friendCoupon = (code: string, s: ReferralSettings, today: string): Coupon =>
  ({ code, type: 'percent', value: s.friendPct, minSpend: s.minSpend, limitTotal: null, limitPerCustomer: 1, used: 0, starts: today, ends: null, status: 'active', origin: 'referral' });

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '').slice(-9);
/** The friend is the referrer: same customer record, mobile or email. */
export function isSelf(referrer: Customer | undefined, friend: { customerId?: string; phone?: string; email?: string }): boolean {
  if (!referrer) return false;
  if (friend.customerId && friend.customerId === referrer.id) return true;
  if (friend.phone && digits(friend.phone).length === 9 && digits(friend.phone) === digits(referrer.phone)) return true;
  return !!friend.email && friend.email.trim().toLowerCase() === referrer.email.trim().toLowerCase();
}

export type RefState = 'self' | 'void' | 'waiting' | 'window' | 'due' | 'credited' | 'capped';
export interface RefRow { orderRef: string; code: string; referrerId: string; friendId?: string; friend: string; amount: number; state: RefState; dueOn: string | null; credited: number }
export const rewardTxnId = (orderRef: string) => `WF-${orderRef}`;

/** One row per order placed with a referral code, newest first. */
export function referralRows(referrers: Referrer[], orders: Order[], customers: Customer[], ledger: WalletTxn[], s: ReferralSettings, returnDays: number, today: string): RefRow[] {
  const byCode = new Map(referrers.map((r) => [r.code, r]));
  const earned = new Map<string, number>();
  for (const t of ledger) if (t.id.startsWith('WF-') && t.kind === 'credit') earned.set(t.customerId, (earned.get(t.customerId) ?? 0) + 1);
  const rows: RefRow[] = [];
  const list = orders.filter((o) => o.coupon && byCode.has(o.coupon)).sort((a, b) => b.hoursAgo - a.hoursAgo);
  for (const o of list) {
    const r = byCode.get(o.coupon!)!;
    const ref = customers.find((c) => c.id === r.customerId);
    const friend = customerOf(o, customers);
    const credited = ledger.find((t) => t.id === rewardTxnId(o.ref))?.amount ?? 0;
    const day = orderDay(o, today);
    const delivered = o.ship === 'delivered';
    const refunded = o.refunds.some((x) => x.status === 'confirmed');
    const dueOn = delivered ? addDays(day, returnDays) : null;
    let state: RefState;
    if (credited > 0) state = 'credited';
    else if (isSelf(ref, { customerId: friend?.id ?? o.customerId, phone: o.contact?.phone ?? friend?.phone, email: o.contact?.email ?? friend?.email })) state = 'self';
    else if (o.cancelled || o.pay === 'failed' || refunded) state = 'void';
    else if (!delivered) state = 'waiting';
    else if (dueOn! > today) state = 'window';
    else if ((earned.get(r.customerId) ?? 0) >= s.maxRewards) state = 'capped';
    else state = 'due';
    rows.push({ orderRef: o.ref, code: r.code, referrerId: r.customerId, friendId: friend?.id, friend: friend?.name.ar ?? o.customer.ar, amount: total(o), state, dueOn, credited });
  }
  return rows.reverse();
}

/** Credit every due reward (once per order). Same ledger when nothing is due. */
export function syncReferrals(ledger: WalletTxn[], rows: RefRow[], s: ReferralSettings, today: string, reason: string): { ledger: WalletTxn[]; credited: RefRow[] } {
  const due = rows.filter((r) => r.state === 'due' && !ledger.some((t) => t.id === rewardTxnId(r.orderRef)));
  if (!due.length) return { ledger, credited: [] };
  const counts = new Map<string, number>();
  for (const t of ledger) if (t.id.startsWith('WF-') && t.kind === 'credit') counts.set(t.customerId, (counts.get(t.customerId) ?? 0) + 1);
  const add: WalletTxn[] = [];
  const credited: RefRow[] = [];
  for (const r of due) {
    const n = counts.get(r.referrerId) ?? 0;
    if (n >= s.maxRewards) continue;
    counts.set(r.referrerId, n + 1);
    add.push({ id: rewardTxnId(r.orderRef), customerId: r.referrerId, kind: 'credit', amount: s.reward, reason: `${reason} #${r.orderRef}`, by: 'system', at: today, expires: s.expiryDays === null ? null : addDays(today, s.expiryDays), orderRef: r.orderRef });
    credited.push(r);
  }
  return { ledger: add.length ? [...add, ...ledger] : ledger, credited };
}

export function refResults(rows: RefRow[], ledger: WalletTxn[]) {
  const live = rows.filter((r) => r.state !== 'self' && r.state !== 'void');
  return {
    orders: live.length, sales: live.reduce((s, r) => s + r.amount, 0),
    pending: rows.filter((r) => r.state === 'waiting' || r.state === 'window' || r.state === 'due').length,
    rewards: ledger.filter((t) => t.id.startsWith('WF-') && t.kind === 'credit').reduce((s, t) => s + t.amount, 0),
    blocked: rows.filter((r) => r.state === 'self').length,
  };
}
