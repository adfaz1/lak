// Shared rule of the after-delivery free apps (review requests, satisfaction survey): which delivered orders are due a
// message now, which are not and why, and a link token per order. Pure; dates are Riyadh days (YYYY-MM-DD).
import type { Order } from '../../../merchant/domain';
import type { Customer } from '../../../merchant/workspace';
import { addDays, customerOf, orderDay } from '../../../merchant/wallet';
import { hashOf } from '../../../merchant/growth';

export type AfterBlock = 'notDelivered' | 'cancelled' | 'noCustomer' | 'done' | 'early' | 'tooOld';
/** Messages go out for orders delivered at most this many days ago (older ones are not worth asking about). */
export const AFTER_MAX_DAYS = 60;
export const AFTER_DELAYS = [1, 3, 5, 7, 14];

/** Day the order counts as delivered: its order day (the book keeps no delivery date for older orders). */
export const deliveredDay = (o: Order, today: string) => orderDay(o, today);
export const isDelivered = (o: Order) => o.ship === 'delivered' || (o.items.length > 0 && o.items.every((i) => !!i.noShip) && o.ful === 'done');

/** Why an order gets no message now; null = due. `sent` = order refs already messaged by this app. */
export function afterBlock(o: Order, customers: Customer[], sent: ReadonlySet<string>, delayDays: number, today: string): AfterBlock | null {
  if (sent.has(o.ref)) return 'done';
  if (o.cancelled || o.pay === 'failed') return 'cancelled';
  if (!isDelivered(o)) return 'notDelivered';
  if (!customerOf(o, customers)) return 'noCustomer';
  const day = deliveredDay(o, today);
  if (addDays(day, delayDays) > today) return 'early';
  if (addDays(day, AFTER_MAX_DAYS) < today) return 'tooOld';
  return null;
}

export interface AfterPlan { due: Order[]; blocked: Partial<Record<AfterBlock, number>> }
/** Delivered orders split into due now and blocked (counted by reason). Undelivered orders are not counted. */
export function afterPlan(orders: Order[], customers: Customer[], sent: ReadonlySet<string>, delayDays: number, today: string): AfterPlan {
  const due: Order[] = [];
  const blocked: Partial<Record<AfterBlock, number>> = {};
  for (const o of orders) {
    const b = afterBlock(o, customers, sent, delayDays, today);
    if (b === 'notDelivered') continue;
    if (b) blocked[b] = (blocked[b] ?? 0) + 1; else due.push(o);
  }
  return { due, blocked };
}

/** A link token for one order and app: hard to guess, stable for tests. */
export const afterToken = (app: string, ref: string, seed: number) => `${app.slice(0, 2).toUpperCase()}${ref}${(hashOf(`${app}:${ref}:${seed}`) % 1_679_616).toString(36).toUpperCase().padStart(4, '0')}`;
/** Simulated delivery: about 1 in 14 messages is rejected by the provider (deterministic per token). */
export const simRejected = (token: string) => hashOf(`fail:${token}`) % 14 === 0;

export interface AfterRecord { token: string; orderRef: string; customerId: string; channel: 'email' | 'sms'; at: number; status: 'sent' | 'failed' | 'skipped'; reason?: 'noContact' }
/** Send one message per due order (simulated): skipped without an address on the channel, else sent or rejected. */
export function afterSend(app: string, due: Order[], customers: Customer[], channel: 'email' | 'sms', now: number): AfterRecord[] {
  return due.map((o) => {
    const c = customerOf(o, customers)!;
    const token = afterToken(app, o.ref, now);
    const to = channel === 'email' ? o.contact?.email ?? c.email : o.contact?.phone ?? c.phone;
    const status = !to ? 'skipped' : simRejected(token) ? 'failed' : 'sent';
    return { token, orderRef: o.ref, customerId: c.id, channel, at: now, status, ...(status === 'skipped' ? { reason: 'noContact' as const } : {}) };
  });
}
