// SMS free app: pure rules. It adds SMS as a channel of the customer notifications engine (merchant/ops.ts): while the
// app is not installed, on and its sender name approved, no SMS is composed (gate 'off'), like the WhatsApp app.
// Sender-name approval and delivery are simulated. Marketing texts to a segment go to SMS-consenting customers only.
// Type-only imports from the merchant layer plus pure helpers: merchant/stores.ts imports this file.
import type { CustomerMessage, NoticeEvent, SkipReason } from '../../../merchant/ops';
import type { Customer } from '../../../merchant/workspace';
import type { FreeAppId, Installed } from './registry';

export type SenderStatus = 'none' | 'pending' | 'approved' | 'rejected';
export interface SmsQuiet { on: boolean; from: number; to: number }
export interface SmsSettings extends Record<string, unknown> {
  /** Sender name (alphanumeric sender ID) shown instead of a number. */
  sender: string;
  status: SenderStatus;
  rejectReason?: 'generic' | 'brand';
  requestedAt?: string;
  quiet: SmsQuiet;
  /** Quiet hours also hold order updates (marketing texts always respect them). */
  quietOrders: boolean;
}
export const SMS_DEFAULTS: SmsSettings = { sender: '', status: 'none', quiet: { on: true, from: 22, to: 9 }, quietOrders: false };

/** Sender IDs: 3–11 Latin letters, digits, spaces, dots or hyphens, with at least one letter. */
export type SenderError = 'empty' | 'chars' | 'length' | 'letter';
export function senderError(s: string): SenderError | null {
  const v = s.trim();
  if (!v) return 'empty';
  if (!/^[A-Za-z0-9 .-]+$/.test(v)) return 'chars';
  if (v.length < 3 || v.length > 11) return 'length';
  if (!/[A-Za-z]/.test(v)) return 'letter';
  return null;
}
export const normSender = (s: string) => s.trim().replace(/\s+/g, ' ');

const GENERIC = ['SMS', 'INFO', 'ALERT', 'ALERTS', 'NOTICE', 'TEST', 'OTP', 'VERIFY', 'BANK', 'GOV', 'SUPPORT', 'OFFER', 'OFFERS', 'PROMO', 'STORE', 'SHOP'];
const BRANDS = /stc|mobily|zain|absher|apple|google|amazon|noon|salla|zid|lak\b/i;
/**
 * Simulated provider review of the sender name: generic words (INFO, OTP, BANK…) and names of other brands are
 * rejected, as telecom regulators require a name that identifies your business; anything else is approved.
 */
export function reviewSender(name: string): { status: 'approved' } | { status: 'rejected'; reason: 'generic' | 'brand' } {
  const n = normSender(name).toUpperCase();
  if (GENERIC.includes(n.replace(/[ .-]/g, ''))) return { status: 'rejected', reason: 'generic' };
  if (BRANDS.test(n)) return { status: 'rejected', reason: 'brand' };
  return { status: 'approved' };
}

export const inQuiet = (q: SmsQuiet, hour: number) => q.on && q.from !== q.to && (q.from < q.to ? hour >= q.from && hour < q.to : hour >= q.from || hour < q.to);
export const riyadhHour = (now: number) => (new Date(now).getUTCHours() + 3) % 24;

export const smsSettingsOf = (apps: Partial<Record<FreeAppId, Installed>>): SmsSettings => {
  const s = (apps.sms?.settings ?? {}) as Partial<SmsSettings>;
  return { ...SMS_DEFAULTS, ...s, quiet: { ...SMS_DEFAULTS.quiet, ...s.quiet } };
};
/** Texts go out only when the app is installed, on, and the sender name is approved. */
export const smsLive = (apps: Partial<Record<FreeAppId, Installed>>) => !!apps.sms?.on && smsSettingsOf(apps).status === 'approved';

/**
 * Gate for the SMS channel of customer order messages: 'off' while the app is not live (nothing is composed), 'quiet'
 * in quiet hours when they hold order updates; null = send. Order updates are service messages about the customer's
 * own order, so they need a mobile number, not marketing consent.
 */
export function smsGate(apps: Partial<Record<FreeAppId, Installed>>, now: number): 'off' | SkipReason | null {
  if (!smsLive(apps)) return 'off';
  const s = smsSettingsOf(apps);
  if (s.quietOrders && inQuiet(s.quiet, riyadhHour(now))) return 'quiet';
  return null;
}

/* ---------- Results from the order book ---------- */

export interface SmsEventStats { event: NoticeEvent; sent: number; failed: number; skipped: number }
/** SMS per order event, from the messages recorded on orders. */
export function smsStats(orders: { messages?: CustomerMessage[] }[]): SmsEventStats[] {
  const map = new Map<NoticeEvent, SmsEventStats>();
  for (const o of orders) for (const m of o.messages ?? []) {
    if (m.channel !== 'sms') continue;
    const r = map.get(m.event) ?? { event: m.event, sent: 0, failed: 0, skipped: 0 };
    r[m.status] += 1;
    map.set(m.event, r);
  }
  return [...map.values()].sort((a, b) => b.sent + b.failed + b.skipped - (a.sent + a.failed + a.skipped));
}

/* ---------- Texts to a segment ---------- */

/** Who a marketing text reaches: customers in the audience with SMS consent and a mobile; the rest counted by reason. */
export function smsAudience(customers: Customer[], inAudience: (c: Customer) => boolean) {
  const all = customers.filter((c) => !c.blocked && inAudience(c));
  const reach = all.filter((c) => c.consent.sms && /\d{9}/.test(c.phone.replace(/\D/g, '')));
  return { all: all.length, reach, noConsent: all.filter((c) => !c.consent.sms).length, noPhone: all.filter((c) => c.consent.sms && !/\d{9}/.test(c.phone.replace(/\D/g, ''))).length };
}

/** The opt-out line every marketing text ends with (required for promotional SMS). */
export const optOutLine = (lang: 'ar' | 'en') => (lang === 'ar' ? 'لإلغاء الاشتراك أرسل STOP' : 'Reply STOP to opt out');
export const withOptOut = (text: string, lang: 'ar' | 'en') => `${text.trim()}\n${optOutLine(lang)}`;
/** Cost per SMS part (halalas): the provider's indicative price shown before sending; nothing is charged here. */
export const SMS_PART_PRICE = 9;
export const smsCost = (recipients: number, parts: number) => recipients * parts * SMS_PART_PRICE;
export const SMS_MAX_PARTS = 4;

export type BroadcastError = 'empty' | 'long' | 'nobody' | 'notLive' | 'quiet' | 'when';
export function broadcastErrors(d: { text: string; parts: number; reach: number; live: boolean; quietNow: boolean; at: number | null; now: number }): BroadcastError[] {
  const out: BroadcastError[] = [];
  if (!d.live) out.push('notLive');
  if (!d.text.trim()) out.push('empty');
  else if (d.parts > SMS_MAX_PARTS) out.push('long');
  if (!d.reach) out.push('nobody');
  if (d.at === null && d.quietNow) out.push('quiet');
  if (d.at !== null && d.at <= d.now) out.push('when');
  return out;
}

export interface Broadcast {
  id: string; text: string; lang: 'ar' | 'en'; audience: string; recipients: string[]; parts: number; cost: number;
  status: 'scheduled' | 'sent' | 'cancelled'; at: number; by: string; sent?: number; failed?: number;
}
const hash = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
/** Simulated provider result per recipient: about 1 in 20 numbers is rejected (deterministic). */
export const simSmsFails = (id: string, customerId: string) => hash(`sms:${id}:${customerId}`) % 20 === 0;
/** Deliver a broadcast (simulated): counts sent and failed. */
export function deliver(b: Broadcast): Broadcast {
  const failed = b.recipients.filter((c) => simSmsFails(b.id, c)).length;
  return { ...b, status: 'sent', sent: b.recipients.length - failed, failed };
}
/** Scheduled broadcasts whose time has come, delivered; the rest unchanged. Same array when nothing is due. */
export function runDue(list: Broadcast[], now: number): { list: Broadcast[]; done: Broadcast[] } {
  const done: Broadcast[] = [];
  const next = list.map((b) => (b.status === 'scheduled' && b.at <= now ? (done.push(deliver(b)), done[done.length - 1]) : b));
  return done.length ? { list: next, done } : { list, done };
}
export const nextBroadcastId = (list: Broadcast[]) => `SMS-${list.reduce((m, b) => Math.max(m, Number(b.id.replace(/\D/g, '')) || 0), 100) + 1}`;

