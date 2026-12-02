// Webhooks free app: pure rules. Endpoints (https only, public hosts), the events each one receives and its signing
// secret; the JSON body for each event built from the store's real records; which events a change in the order book,
// catalogue or customer list produces; and the signature header (HMAC-SHA256 over "timestamp.body", hex).
// Delivery is simulated in this preview: nothing leaves the browser.
import type { L, Order } from '../../../merchant/domain';
import { total } from '../../../merchant/domain';
import type { Product } from '../../../merchant/catalog';
import type { Customer } from '../../../merchant/workspace';
import { payView } from '../../../merchant/ops';

export type EventType = 'order.created' | 'order.paid' | 'order.fulfilled' | 'order.cancelled' | 'refund.created' | 'product.updated' | 'customer.created';
export const EVENTS: EventType[] = ['order.created', 'order.paid', 'order.fulfilled', 'order.cancelled', 'refund.created', 'product.updated', 'customer.created'];
export const EVENT_LABEL: Record<EventType, L> = {
  'order.created': { ar: 'طلب جديد', en: 'Order created' },
  'order.paid': { ar: 'تأكيد دفع طلب', en: 'Order paid' },
  'order.fulfilled': { ar: 'تجهيز طلب بالكامل', en: 'Order fulfilled' },
  'order.cancelled': { ar: 'إلغاء طلب', en: 'Order cancelled' },
  'refund.created': { ar: 'استرداد مبلغ', en: 'Refund created' },
  'product.updated': { ar: 'تعديل منتج', en: 'Product updated' },
  'customer.created': { ar: 'عميل جديد', en: 'Customer created' },
};

export interface Endpoint { id: string; url: string; events: EventType[]; secret: string; active: boolean; createdAt: string; by: string; note: string }
export interface WebhookSettings extends Record<string, unknown> { endpoints: Endpoint[] }
export const WEBHOOK_DEFAULTS: WebhookSettings = { endpoints: [] };
export const MAX_ENDPOINTS = 10;

export type UrlError = 'empty' | 'format' | 'https' | 'private' | 'long' | 'taken';
/** https only, a public host name (no localhost, IPs in private ranges or .local), at most 300 characters. */
export function urlError(raw: string, all: Endpoint[], selfId?: string): UrlError | null {
  const s = raw.trim();
  if (!s) return 'empty';
  if (s.length > 300) return 'long';
  let u: URL;
  try { u = new URL(s); } catch { return 'format'; }
  if (u.protocol !== 'https:') return 'https';
  if (u.username || u.password) return 'format';
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || !h.includes('.')) return 'private';
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return 'private';
  }
  if (h.startsWith('[')) return 'private';
  if (all.some((e) => e.id !== selfId && e.url.trim().toLowerCase() === s.toLowerCase())) return 'taken';
  return null;
}
export const newSecret = (rand: () => number = Math.random) => `whsec_${Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16)).join('')}`;
export const nextEndpointId = (all: Endpoint[]) => `WH-${Math.max(0, ...all.map((e) => Number(e.id.slice(3)) || 0)) + 1}`;
export const maskSecret = (s: string) => `${s.slice(0, 10)}${'•'.repeat(8)}${s.slice(-4)}`;

const sar = (h: number) => Math.round(h) / 100;
export function orderData(o: Order) {
  return {
    ref: o.ref, channel: o.channel, created_hours_ago: o.hoursAgo, payment_status: payView(o), fulfilment_status: o.ful, shipping_status: o.ship,
    currency: 'SAR', total: sar(total(o)), shipping_fee: sar(o.fee), discount: sar(o.discount ?? 0), coupon: o.coupon ?? null,
    customer: { id: o.customerId ?? null, name: o.customer.ar || o.customer.en, city: o.city.en },
    items: o.items.map((i) => ({ sku: i.sku, name: i.name.ar || i.name.en, qty: i.qty, unit_price: sar(i.unit) })),
    cancelled: o.cancelled ? { reason: o.cancelled.reason } : null,
  };
}
export const productData = (p: Pick<Product, 'id' | 'name' | 'status' | 'sku' | 'price' | 'compareAt' | 'version' | 'variants'>) => ({
  id: p.id, name: p.name, status: p.status, sku: p.sku, price: sar(p.price), compare_at: p.compareAt === null ? null : sar(p.compareAt), version: p.version,
  variants: p.variants.map((v) => ({ sku: v.sku, color: v.color, size: v.size, price: sar(v.price) })),
});
export const customerData = (c: Customer) => ({ id: c.id, name: c.name, city: c.city.en, email: c.email, phone: c.phone, consent: c.consent });

export interface WebhookEvent { id: string; type: EventType; created_at: string; data: unknown }
export const eventBody = (store: string, e: WebhookEvent) => JSON.stringify({ id: e.id, type: e.type, created_at: e.created_at, store, data: e.data }, null, 2);

/** Events produced by a change in the order book: new orders, payment confirmed, fully fulfilled, cancelled, refunds. */
export function orderEvents(before: Order[], after: Order[]): { type: EventType; data: unknown; key: string }[] {
  const prev = new Map(before.map((o) => [o.ref, o]));
  const out: { type: EventType; data: unknown; key: string }[] = [];
  for (const a of after) {
    const b = prev.get(a.ref);
    if (b === a) continue;
    if (!b) { out.push({ type: 'order.created', data: orderData(a), key: a.ref }); if (payView(a) === 'paid') out.push({ type: 'order.paid', data: orderData(a), key: a.ref }); continue; }
    if (payView(b) !== 'paid' && payView(a) === 'paid') out.push({ type: 'order.paid', data: orderData(a), key: a.ref });
    if (b.ful !== 'done' && a.ful === 'done') out.push({ type: 'order.fulfilled', data: orderData(a), key: a.ref });
    if (!b.cancelled && a.cancelled) out.push({ type: 'order.cancelled', data: orderData(a), key: a.ref });
    if (a.refunds.length > b.refunds.length) for (const r of a.refunds.slice(b.refunds.length)) out.push({ type: 'refund.created', data: { order: a.ref, refund_id: r.id, amount: sar(r.amount), status: r.status, reason: r.reason }, key: `${a.ref}:${r.id}` });
  }
  return out;
}
export function productEvents(before: Product[], after: Product[]): { type: EventType; data: unknown; key: string }[] {
  const prev = new Map(before.map((p) => [p.id, p]));
  return after.filter((p) => { const b = prev.get(p.id); return b && b !== p && b.version !== p.version; }).map((p) => ({ type: 'product.updated' as const, data: productData(p), key: p.id }));
}
export function customerEvents(before: Customer[], after: Customer[]): { type: EventType; data: unknown; key: string }[] {
  const ids = new Set(before.map((c) => c.id));
  return after.filter((c) => !ids.has(c.id)).map((c) => ({ type: 'customer.created' as const, data: customerData(c), key: c.id }));
}

/** Sample for the preview: the newest real record of the right kind, or null when the store has none. */
export function sampleEvent(type: EventType, orders: Order[], products: Product[], customers: Customer[], now: number): WebhookEvent | null {
  const at = new Date(now).toISOString();
  const id = `evt_sample_${type.replace('.', '_')}`;
  if (type === 'product.updated') { const p = products.find((x) => x.status === 'active'); return p ? { id, type, created_at: at, data: productData(p) } : null; }
  if (type === 'customer.created') { const c = customers[customers.length - 1]; return c ? { id, type, created_at: at, data: customerData(c) } : null; }
  const pick = [...orders].sort((a, b) => a.hoursAgo - b.hoursAgo).find((o) => (type === 'order.cancelled' ? !!o.cancelled : type === 'refund.created' ? o.refunds.length > 0 : type === 'order.fulfilled' ? o.ful === 'done' : type === 'order.paid' ? payView(o) === 'paid' : true));
  if (!pick) return null;
  if (type === 'refund.created') { const r = pick.refunds[0]; return { id, type, created_at: at, data: { order: pick.ref, refund_id: r.id, amount: sar(r.amount), status: r.status, reason: r.reason } }; }
  return { id, type, created_at: at, data: orderData(pick) };
}

export const signingString = (timestamp: number, body: string) => `${timestamp}.${body}`;
/** HMAC-SHA256 hex of `timestamp.body` with the endpoint secret (Web Crypto). */
export async function hmacHex(secret: string, text: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const sign = (secret: string, timestamp: number, body: string) => hmacHex(secret, signingString(timestamp, body));
export const signatureHeader = (timestamp: number, hex: string) => `t=${timestamp},v1=${hex}`;

export interface Attempt { at: string; code: number; ms: number; by: 'auto' | string }
export interface Delivery { id: string; endpoint: string; eventId: string; type: EventType; at: string; body: string; status: 'delivered' | 'failed'; attempts: Attempt[]; test?: boolean; signature?: string }
/** Backoff after a failed attempt (minutes), shown as the next automatic retry. Three automatic retries at most. */
export const RETRY_MINUTES = [1, 5, 30];
export function nextRetry(d: Delivery): number | null {
  if (d.status !== 'failed') return null;
  const n = d.attempts.length;
  if (n > RETRY_MINUTES.length) return null;
  return Date.parse(d.attempts[n - 1].at) + RETRY_MINUTES[n - 1] * 60_000;
}
export function withAttempt(d: Delivery, a: Attempt): Delivery {
  return { ...d, attempts: [...d.attempts, a], status: a.code >= 200 && a.code < 300 ? 'delivered' : 'failed' };
}
