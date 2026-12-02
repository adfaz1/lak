// Suspicious order filter (free app «fraud»): rules only. Each new online order is checked once against the merchant's
// rules; a match tags the order and holds its fulfilment until someone releases or cancels it. Rules: the same mobile
// placing N orders within X hours, cash on delivery above an amount, blocked mobiles or emails, and a delivery city that
// differs from the city on the customer's record.
import { total, type L, type Order } from '../../../merchant/domain';
import type { Customer } from '../../../merchant/workspace';

export interface FraudSettings {
  repeat: boolean; repeatN: number; repeatHours: number;
  codOver: boolean; codAmount: number;
  /** One per line; mobiles in any common Saudi form, emails as typed. */
  blockedPhones: string; blockedEmails: string;
  city: boolean;
}
export const FRAUD_DEFAULTS: FraudSettings = { repeat: true, repeatN: 3, repeatHours: 24, codOver: true, codAmount: 150_000, blockedPhones: '', blockedEmails: '', city: true };
export type FraudReason = 'repeat' | 'cod' | 'phone' | 'email' | 'city';
export const FRAUD_REASONS: FraudReason[] = ['repeat', 'cod', 'phone', 'email', 'city'];

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
/** The last 9 digits of a Saudi mobile (5XXXXXXXX), or null when it is not one. */
export function mobileKey(s: string): string | null {
  const d = digits(s).replace(/\D/g, '');
  const k = d.slice(-9);
  return /^5\d{8}$/.test(k) && (d.length === 9 || d.length === 10 && d.startsWith('0') || d.length === 12 && d.startsWith('966') || d.length === 14 && d.startsWith('00966')) ? k : null;
}
const lines = (t: string) => t.split(/[\n,،]/).map((x) => x.trim()).filter(Boolean);
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function parseBlocked(s: Pick<FraudSettings, 'blockedPhones' | 'blockedEmails'>): { phones: string[]; emails: string[]; badPhones: string[]; badEmails: string[] } {
  const p = lines(s.blockedPhones), e = lines(s.blockedEmails);
  return {
    phones: p.map(mobileKey).filter((x): x is string => !!x), badPhones: p.filter((x) => !mobileKey(x)),
    emails: e.filter((x) => EMAIL.test(x)).map((x) => x.toLowerCase()), badEmails: e.filter((x) => !EMAIL.test(x)),
  };
}

export type FraudError = 'repeatN' | 'repeatHours' | 'codAmount' | 'phones' | 'emails' | 'nothing';
export function fraudProblems(s: FraudSettings): FraudError[] {
  const out: FraudError[] = [];
  if (s.repeat && (!Number.isInteger(s.repeatN) || s.repeatN < 2 || s.repeatN > 20)) out.push('repeatN');
  if (s.repeat && (!Number.isInteger(s.repeatHours) || s.repeatHours < 1 || s.repeatHours > 168)) out.push('repeatHours');
  if (s.codOver && (!Number.isInteger(s.codAmount) || s.codAmount < 100)) out.push('codAmount');
  const b = parseBlocked(s);
  if (b.badPhones.length) out.push('phones');
  if (b.badEmails.length) out.push('emails');
  if (!s.repeat && !s.codOver && !s.city && !b.phones.length && !b.emails.length) out.push('nothing');
  return out;
}

const placed = (o: Order, now: number) => o.placedAt ?? now - o.hoursAgo * 3_600_000;
const firstCity = (c: L) => ({ ar: c.ar.split('،')[0].trim(), en: c.en.split(',')[0].trim().toLowerCase() });
const sameCity = (a: L, b: L) => { const x = firstCity(a), y = firstCity(b); return (!!x.en && x.en === y.en) || (!!x.ar && x.ar === y.ar); };
const known = (c?: L) => !!c && !!(c.ar.trim() || c.en.trim());

/** Which rules an order matches. `orders` is the order book (the order itself may be in it). */
export function screen(o: Order, s: FraudSettings, ctx: { orders: Order[]; customers: Customer[]; now: number }): FraudReason[] {
  const out: FraudReason[] = [];
  const key = o.contact?.phone ? mobileKey(o.contact.phone) : null;
  if (s.repeat && key) {
    const t = placed(o, ctx.now);
    const n = ctx.orders.filter((x) => x.ref !== o.ref && x.contact?.phone && mobileKey(x.contact.phone) === key && Math.abs(t - placed(x, ctx.now)) <= s.repeatHours * 3_600_000).length + 1;
    if (n >= s.repeatN) out.push('repeat');
  }
  if (s.codOver && o.payment?.method === 'cod' && total(o) > s.codAmount) out.push('cod');
  const b = parseBlocked(s);
  if (key && b.phones.includes(key)) out.push('phone');
  if (o.contact?.email && b.emails.includes(o.contact.email.trim().toLowerCase())) out.push('email');
  if (s.city) {
    const c = ctx.customers.find((x) => x.id === o.customerId);
    const ship = o.address?.city ?? o.city;
    if (c && known(c.city) && known(ship) && !sameCity(c.city, ship)) out.push('city');
  }
  return out;
}

export type FraudState = 'held' | 'released' | 'cancelled';
export interface FraudRec { reasons: FraudReason[]; state: FraudState; at: number; by?: string; doneAt?: number }

export function fraudStats(recs: FraudRec[]): { flagged: number; held: number; released: number; cancelled: number; byReason: Record<FraudReason, number> } {
  const byReason = Object.fromEntries(FRAUD_REASONS.map((r) => [r, recs.filter((x) => x.reasons.includes(r)).length])) as Record<FraudReason, number>;
  return { flagged: recs.length, held: recs.filter((r) => r.state === 'held').length, released: recs.filter((r) => r.state === 'released').length, cancelled: recs.filter((r) => r.state === 'cancelled').length, byReason };
}
