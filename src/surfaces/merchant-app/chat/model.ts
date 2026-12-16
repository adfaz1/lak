// Chats in the merchant app: pure helpers on top of the dashboard inbox rules (dashboard/inbox/model.ts and
// merchant/inbox.ts). Nothing here decides SLA, status or replies differently from the dashboard: the buckets are
// views over the same case statuses, the order is the dashboard's «due soonest» sort.
import type { NoticeChannel } from '../../merchant/ops';
import { sla, type Case } from '../../merchant/inbox';
import { sortCases } from '../../dashboard/inbox/model';

/** Phone filters: what needs a reply from us, what waits on someone else, what is closed. */
export type Bucket = 'reply' | 'waiting' | 'resolved';
export const BUCKETS: Bucket[] = ['reply', 'waiting', 'resolved'];
export const readBucket = (v: string | null): Bucket => (v === 'waiting' || v === 'resolved' ? v : 'reply');

export function bucketOf(c: Case): Bucket {
  if (c.status === 'resolved') return 'resolved';
  if (c.status === 'customer' || c.status === 'carrier') return 'waiting';
  return 'reply';
}

/**
 * Cases in a bucket, waiting-on-us first by time left (breached first), then the rest; resolved newest first.
 * Uses the dashboard's `sortCases(…, 'due')` so both screens list the same case at the top.
 */
export function bucketCases(all: Case[], b: Bucket, now: number): Case[] {
  const rows = all.filter((c) => bucketOf(c) === b);
  return b === 'resolved' ? [...rows].sort((a, z) => (z.resolvedAt ?? z.updatedAt) - (a.resolvedAt ?? a.updatedAt)) : sortCases(rows, 'due', now);
}
export const bucketCounts = (all: Case[]): Record<Bucket, number> =>
  ({ reply: all.filter((c) => bucketOf(c) === 'reply').length, waiting: all.filter((c) => bucketOf(c) === 'waiting').length, resolved: all.filter((c) => bucketOf(c) === 'resolved').length });
/** Cases past their reply time among those waiting on us. */
export const breachedCount = (all: Case[], now: number) => all.filter((c) => bucketOf(c) === 'reply' && sla(c, now).state === 'breached').length;

/**
 * Channel a reply goes out on. Same rule as the dashboard composer (dashboard/inbox/case.tsx channelOf):
 * questions without an order are answered on the product page; otherwise the merchant's pick, else the channel the
 * customer last used, else SMS.
 */
export function replyChannel(c: Case, picked?: string): NoticeChannel | 'store' {
  if (c.type === 'question' && !c.orderRef) return 'store';
  if (picked) return picked as NoticeChannel | 'store';
  if (c.type === 'question') return 'store';
  const last = [...c.messages].reverse().find((m) => m.from !== 'system' && m.channel && m.channel !== 'store');
  return (last?.channel as NoticeChannel | undefined) ?? 'sms';
}
/** Channels the merchant can pick for this case (same list as the dashboard). */
export const channelsFor = (c: Case): (NoticeChannel | 'store')[] => (c.type === 'question' ? (c.orderRef ? ['store', 'email', 'sms'] : ['store']) : ['email', 'sms', 'whatsapp']);

/* Contact helpers: identical to dashboard/inbox/modals.tsx (kept here so the phone bundle does not load the dashboard dialogs). */
export interface Contact { email?: string; phone?: string }
export const addressFor = (c: Contact, ch: NoticeChannel) => (ch === 'email' ? c.email : c.phone);
export const maskAddr = (v: string) => (v.includes('@') ? v.replace(/^(.).*(@.*)$/, '$1•••$2') : `•••• ${v.replace(/\D/g, '').slice(-4)}`);

/** Last message of the thread for the list preview (customer, store or carrier). */
export function lastMessage(c: Case) {
  return [...c.messages].reverse().find((m) => m.from !== 'system') ?? c.messages.at(-1);
}
