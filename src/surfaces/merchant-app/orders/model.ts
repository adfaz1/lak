// Orders in the merchant app: rules only (no React), unit-tested in model.test.ts. Everything composes the same
// domain the dashboard uses (merchant/domain.ts, merchant/ops.ts, dashboard/orders/model.ts); nothing here forks a
// business rule. What this file adds is what a phone needs: search by any detail, the COD confirmation queue with
// the customer's history, the scan-to-pack counter and the order code printed on paper.
import { VIEWS, refundedQty, total, type Item, type L, type Order } from '../../merchant/domain';
import { addNote, payView, removeTag, type Actor } from '../../merchant/ops';
import { methodOf, nextAction } from '../../dashboard/orders/model';
import type { Customer } from '../../merchant/workspace';
import type { Product } from '../../merchant/catalog';

/* ---------- Views (chips) ---------- */

/** `ontime`: to fulfil and still inside the 24-hour window (the home card «ready to fulfil»). `carrier`: label printed, not collected yet. */
export type MView = 'needs' | 'ontime' | 'cod' | 'late' | 'payfail' | 'carrier' | 'shipped' | 'returns' | 'all';
export const M_VIEWS: MView[] = ['needs', 'ontime', 'cod', 'late', 'payfail', 'carrier', 'shipped', 'returns', 'all'];
export const readView = (v: string | null): MView => (M_VIEWS as string[]).includes(v ?? '') ? (v as MView) : 'needs';

/* ---------- Cash on delivery: confirmation state ---------- */

/** The free app's record for an order (dashboard/apps/free/codconfirm-model.ts), reduced to what is read here. */
export interface CodInfo { state?: 'pending' | 'confirmed' | 'declined' | 'expired'; held?: boolean }

/**
 * Where a cash-on-delivery order stands with its customer.
 * - `held`: the COD-confirmation app holds fulfilment until the customer (or staff for them) confirms.
 * - `pending`: COD, not yet confirmed by anyone, nothing shipped (the app is off or never screened it).
 * - `confirmed`: the customer confirmed (app) or staff confirmed for them — an order-log «confirmed» line.
 * - `done`: already moving (label/shipped) or cancelled: nothing to confirm.
 * null: not a cash-on-delivery order.
 */
export type CodState = 'held' | 'pending' | 'confirmed' | 'done';
export function codState(o: Order, rec: CodInfo = {}): CodState | null {
  if (methodOf(o) !== 'cod' || o.pay === 'failed') return null;
  if (o.cancelled || rec.state === 'declined' || rec.state === 'expired') return 'done';
  if (rec.state === 'confirmed' || o.log.some((e) => e.kind === 'confirmed')) return 'confirmed';
  if (o.ship !== 'none' || o.ful !== 'none') return 'done';
  if (rec.state === 'pending' && rec.held) return 'held';
  return 'pending';
}
export const codOpen = (s: CodState | null) => s === 'held' || s === 'pending';

/** Marker note text, the same words the dashboard's COD app writes when staff confirm for the customer. */
export const COD_CONFIRM_NOTE = 'أُكّد الطلب نيابة عن العميل (تواصل مباشر).';

/**
 * Staff confirm a COD order that no app holds: the domain's own «confirmed» log line (as the dashboard's bulk
 * «confirm» writes it), a note saying how, and the app's waiting tag removed if present. Idempotent.
 */
export function confirmCod(o: Order, who: Actor, now: number, codTag: string, how = ''): Order {
  if (codState(o) !== 'pending') return o;
  let next: Order = { ...o, confirmed: true, log: [...o.log, { when: 'now', who: 'you', kind: 'confirmed', actor: who.name, role: who.role, at: now }] };
  next = removeTag(next, codTag, who, now);
  return addNote(next, how.trim() ? `${COD_CONFIRM_NOTE} ${how.trim()}` : COD_CONFIRM_NOTE, who, now);
}

/* ---------- Views ---------- */

export function inMView(v: MView, o: Order, cod: (o: Order) => CodState | null): boolean {
  if (v === 'cod') return codOpen(cod(o));
  if (v === 'ontime') return VIEWS.needs(o) && !VIEWS.late(o);
  if (v === 'carrier') return o.ship === 'label' && !o.cancelled;
  return VIEWS[v](o);
}

/* ---------- Customer history and COD risk ---------- */

export interface History {
  /** Other orders by the same customer (this one excluded). */
  orders: number; delivered: number; cancelled: number;
  /** Cash-on-delivery orders the customer refused or never confirmed (cancelled COD orders). */
  refused: number;
  /** Orders with a refund or a return. */
  returns: number;
  /** Paid and not cancelled, minus confirmed refunds (halalas). */
  spent: number;
  /** Most recent other order (hours ago) or null. */
  lastHours: number | null;
  /** The refs of the other orders, newest first. */
  refs: string[];
}

/** The customer record an order belongs to: by id, then by name (older fixtures have no id). */
export const customerOfOrder = (o: Order, customers: Customer[]) => customers.find((c) => c.id === o.customerId) ?? customers.find((c) => c.name.en === o.customer.en);

/** Same customer: by id when both orders carry one, else by name (how the customers list counts them). */
export function sameCustomer(a: Order, b: Order, c?: Customer): boolean {
  if (c) return b.customerId ? b.customerId === c.id : b.customer.en === c.name.en;
  return a.customerId && b.customerId ? a.customerId === b.customerId : a.customer.en === b.customer.en;
}

export function customerHistory(all: Order[], o: Order, customers: Customer[], cod: (o: Order) => CodInfo = () => ({})): History {
  const c = customerOfOrder(o, customers);
  const mine = all.filter((x) => x.ref !== o.ref && sameCustomer(o, x, c)).sort((a, b) => a.hoursAgo - b.hoursAgo);
  const refusedCod = (x: Order) => {
    const r = cod(x).state;
    return r === 'declined' || r === 'expired' || (!!x.cancelled && methodOf(x) === 'cod');
  };
  return {
    orders: mine.length,
    delivered: mine.filter((x) => !x.cancelled && x.ship === 'delivered').length,
    cancelled: mine.filter((x) => !!x.cancelled).length,
    refused: mine.filter(refusedCod).length,
    returns: mine.filter((x) => x.refunds.length > 0 || (x.returns?.length ?? 0) > 0).length,
    spent: mine.filter((x) => x.pay !== 'failed' && !x.cancelled).reduce((s, x) => s + total(x) - x.refunds.filter((r) => r.status === 'confirmed').reduce((a, r) => a + r.amount, 0), 0),
    lastHours: mine[0]?.hoursAgo ?? null,
    refs: mine.map((x) => x.ref),
  };
}

export type Risk = 'new' | 'low' | 'watch' | 'high';
export type RiskReason = 'firstOrder' | 'refusedBefore' | 'manyCancelled' | 'cancelledBefore' | 'returnsBefore' | 'deliveredBefore' | 'highValue';
/**
 * A hint, computed only from this store's own data, for whether to call before shipping a COD order. Not a score of
 * the person: it says which facts it read. A refused COD order is the strongest sign; a first order is unknown.
 */
export function codRisk(h: History, orderTotal: number): { risk: Risk; reasons: RiskReason[] } {
  const reasons: RiskReason[] = [];
  if (h.refused > 0) reasons.push('refusedBefore');
  if (h.orders >= 2 && h.cancelled / h.orders >= 0.3) reasons.push('manyCancelled');
  else if (h.cancelled > 0) reasons.push('cancelledBefore');
  if (h.returns > 0) reasons.push('returnsBefore');
  if (h.orders === 0) reasons.push('firstOrder');
  if (h.delivered > 0) reasons.push('deliveredBefore');
  // Above twice what the customer usually spends per order (only when there is history to compare with).
  const avg = h.delivered ? h.spent / Math.max(1, h.orders - h.cancelled) : 0;
  if (avg > 0 && orderTotal > avg * 2) reasons.push('highValue');
  const risk: Risk = reasons.includes('refusedBefore') || reasons.includes('manyCancelled') ? 'high'
    : h.orders === 0 ? 'new'
      : reasons.includes('cancelledBefore') || reasons.includes('returnsBefore') || reasons.includes('highValue') ? 'watch' : 'low';
  return { risk, reasons };
}

/* ---------- Search by any detail ---------- */

const AR_DIGITS = /[٠-٩]/g;
export const latinDigits = (s: string) => s.replace(AR_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
/** Lower case, Latin digits, Arabic letter variants folded (أ/إ/آ → ا, ة → ه, ى → ي), marks and tatweel removed. */
export const norm = (s: string) => latinDigits(s).toLowerCase().replace(/[إأآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ً-ْـ]/g, '').replace(/\s+/g, ' ').trim();
/** A Saudi mobile as digits with the 966 country code: «050 000 1001», «+966500001001» and «500001001» are equal. */
export function phoneDigits(s: string): string {
  let d = latinDigits(s).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `966${d.slice(1)}`;
  else if (d.length === 9 && d.startsWith('5')) d = `966${d}`;
  return d;
}

export type MatchField = 'ref' | 'customer' | 'phone' | 'city' | 'product' | 'sku' | 'email' | 'tag';
interface Hay { ref: string; customer: string; phone: string; city: string; product: string; sku: string; email: string; tag: string }
const hayCache = new WeakMap<Order, { c: Customer | undefined; h: Hay }>();
function hayOf(o: Order, byId: Map<string, Customer>, byName: Map<string, Customer>): Hay {
  const c = (o.customerId ? byId.get(o.customerId) : undefined) ?? byName.get(o.customer.en);
  const hit = hayCache.get(o);
  if (hit && hit.c === c) return hit.h;
  const L2 = (l?: L) => (l ? `${l.ar} ${l.en}` : '');
  const h: Hay = {
    ref: o.ref,
    customer: norm(`${L2(o.customer)} ${o.address?.name ?? ''} ${o.gift?.to ?? ''}`),
    phone: [o.contact?.phone, c?.phone].filter(Boolean).map((p) => phoneDigits(p!)).join(' '),
    city: norm(`${L2(o.city)} ${L2(o.address?.city)} ${o.address?.line ?? ''}`),
    product: norm(o.items.map((it) => `${L2(it.name)} ${L2(it.variant)}`).join(' ')),
    sku: norm(o.items.map((it) => it.sku).join(' ')),
    email: norm([o.contact?.email, c?.email].filter(Boolean).join(' ')),
    tag: norm((o.tags ?? []).join(' ')),
  };
  hayCache.set(o, { c, h });
  return h;
}

/** Which detail a query matches on one order, or null. Every word must match somewhere; digits also try the phone. */
export function matchOrder(o: Order, q: string, byId: Map<string, Customer>, byName: Map<string, Customer>): MatchField[] | null {
  const raw = latinDigits(q).trim();
  if (!raw) return [];
  const h = hayOf(o, byId, byName);
  // A number typed with spaces or a + is one phone/order number, not several words.
  const compact = raw.replace(/[\s\-+()#]/g, '');
  if (/^\d{4,}$/.test(compact)) {
    const out: MatchField[] = [];
    if (h.ref.includes(compact)) out.push('ref');
    const p = phoneDigits(compact);
    if (h.phone && (h.phone.includes(compact) || (p.length >= 9 && h.phone.includes(p)))) out.push('phone');
    if (h.sku.includes(compact)) out.push('sku');
    return out.length ? out : null;
  }
  const fields: MatchField[] = ['ref', 'customer', 'phone', 'city', 'product', 'sku', 'email', 'tag'];
  const hits = new Set<MatchField>();
  for (const w of norm(raw.replace(/^#/, '')).split(' ')) {
    const f = fields.find((k) => (k === 'phone' ? /^\d{3,}$/.test(w) && h.phone.includes(w) : h[k].includes(w)));
    if (!f) return null;
    hits.add(f);
  }
  return [...hits];
}

export function searchOrders(all: Order[], q: string, customers: Customer[]): { orders: Order[]; why: Map<string, MatchField[]> } {
  const why = new Map<string, MatchField[]>();
  if (!q.trim()) return { orders: all, why };
  const byId = new Map(customers.map((c) => [c.id, c]));
  const byName = new Map(customers.map((c) => [c.name.en, c]));
  const orders = all.filter((o) => {
    const m = matchOrder(o, q, byId, byName);
    if (m) why.set(o.ref, m);
    return !!m;
  });
  return { orders, why };
}

/** Newest first, then by reference (same order as the dashboard's default sort). */
export const byNewest = (a: Order, b: Order) => a.hoursAgo - b.hoursAgo || Number(b.ref) - Number(a.ref);

/* ---------- WhatsApp confirmation message (prepared; sending is simulated) ---------- */

export function codMessage(o: Order, lang: 'ar' | 'en', store: string, money: (h: number) => string): string {
  const name = o.customer[lang].split(' ')[0];
  const lines = o.items.filter((it) => it.sku !== 'GIFT-WRAP').map((it) => `• ${it.name[lang]}${it.variant ? ` (${it.variant[lang]})` : ''} × ${it.qty}`);
  const city = (o.address?.city ?? o.city)[lang];
  return lang === 'ar'
    ? [`مرحبًا ${name}،`, `معك ${store}. وصلنا طلبك رقم #${o.ref}:`, ...lines, `الإجمالي ${money(total(o))} ر.س، يُدفع نقدًا عند الاستلام.`, `التوصيل إلى: ${city}.`, 'فضلًا أكّد الطلب بالرد «نعم»، أو اكتب «إلغاء» إن غيّرت رأيك. شكرًا لك.'].join('\n')
    : [`Hello ${name},`, `This is ${store}. We received your order #${o.ref}:`, ...lines, `Total SAR ${money(total(o))}, paid in cash on delivery.`, `Delivering to: ${city}.`, 'Please confirm by replying “Yes”, or “Cancel” if you changed your mind. Thank you.'].join('\n');
}

/* ---------- Pack by scanning ---------- */

export const normCode = (s: string) => latinDigits(s).trim().toUpperCase().replace(/\s+/g, '');

/** Codes that identify an order line on the shelf: its SKU and the product's/variant's barcode when one is recorded. */
export function codesFor(it: Item, products: Pick<Product, 'sku' | 'barcode' | 'variants'>[]): string[] {
  const out = [it.sku];
  for (const p of products) {
    if (p.sku === it.sku) out.push(p.barcode);
    const v = p.variants.find((x) => x.sku === it.sku);
    if (v) out.push(v.barcode ?? '', p.barcode);
  }
  return [...new Set(out.filter(Boolean).map(normCode))];
}

export interface PackLine { idx: number; need: number; packed: number; codes: string[] }
export type ScanOutcome =
  | { kind: 'ok'; idx: number; packed: number; need: number; complete: boolean }
  | { kind: 'over'; idx: number; need: number }
  | { kind: 'wrong'; code: string }
  | { kind: 'empty' };

/** One scan: a code of a line still short adds one; a complete line blocks the extra unit; anything else is wrong. */
export function scanInto(lines: PackLine[], code: string): { lines: PackLine[]; out: ScanOutcome } {
  const c = normCode(code);
  if (!c) return { lines, out: { kind: 'empty' } };
  const mine = lines.filter((l) => l.codes.includes(c));
  if (!mine.length) return { lines, out: { kind: 'wrong', code: c } };
  const open = mine.find((l) => l.packed < l.need);
  if (!open) return { lines, out: { kind: 'over', idx: mine[0].idx, need: mine[0].need } };
  const next = lines.map((l) => (l === open ? { ...l, packed: l.packed + 1 } : l));
  const packed = open.packed + 1;
  return { lines: next, out: { kind: 'ok', idx: open.idx, packed, need: open.need, complete: next.every((l) => l.packed >= l.need) } };
}
/** Tap to count (no barcode on the item): same limits as scanning. */
export function tapLine(lines: PackLine[], idx: number, delta: 1 | -1): PackLine[] {
  return lines.map((l) => (l.idx === idx ? { ...l, packed: Math.max(0, Math.min(l.need, l.packed + delta)) } : l));
}
export const packedUnits = (lines: PackLine[]) => lines.reduce((s, l) => s + l.packed, 0);
export const neededUnits = (lines: PackLine[]) => lines.reduce((s, l) => s + l.need, 0);

/* ---------- The order code on paper (read back by the «امسح» tab) ---------- */

/** What the order QR on the detail screen encodes: the bare order reference (e.g. «10482»). */
export const orderCode = (o: Pick<Order, 'ref'>) => o.ref;

/**
 * The order a scanned or typed code points to, or null: the bare reference («10482»), with a hash («#10482»), the
 * shipment reference printed on labels and slips («SIM-10482-1»), or an app link («…#/m/orders/10482»).
 */
export function orderRefFromCode(code: string, refs: ReadonlySet<string> | ((ref: string) => boolean)): string | null {
  const has = typeof refs === 'function' ? refs : (r: string) => refs.has(r);
  const c = latinDigits(code).trim();
  const m = c.match(/\/orders\/(\d+)/) ?? c.match(/^SIM-(\d+)-\d+$/i) ?? c.match(/^#?\s*(\d{4,})$/);
  return m && has(m[1]) ? m[1] : null;
}

/* ---------- The one next step on the phone ---------- */

export type MNext = 'codConfirm' | 'held' | 'pack' | 'packRest' | 'ship' | 'deliver' | 'contact' | 'transfer' | 'cancelRequest' | 'returns' | 'none';
/** The dashboard's next action, with confirming a COD order first and app holds respected. */
export function mNext(o: Order, cod: CodState | null, hold: 'fraud' | 'cod' | null): MNext {
  if (o.cancelled) return 'none';
  if (hold === 'fraud') return 'held';
  if (codOpen(cod)) return 'codConfirm';
  const n = nextAction(o);
  return ({ fulfil: 'pack', fulfilRest: 'packRest', ship: 'ship', deliver: 'deliver', contact: 'contact', transfer: 'transfer', cancelRequest: 'cancelRequest', returns: 'returns', none: 'none' } as const)[n.kind];
}

/** Money is shown to roles that see finance or refund orders; others see quantities only. */
export const seesMoney = (canFinance: boolean, canRefund: boolean) => canFinance || canRefund;

export { payView };

/* ---------- Refunds inside a parcel ---------- */

/**
 * Items with a refund (requested or confirmed) that sit in the parcels about to leave: they were packed before the
 * refund, so someone must take them out before the carrier collects. `parcels` = fulfilment indexes, or 'all'.
 */
export function refundedInParcels(o: Order, parcels: number[] | 'all'): { idx: number; units: number }[] {
  const chosen = o.fulfilments.filter((_, i) => parcels === 'all' || parcels.includes(i));
  return o.items.map((_, idx) => {
    const inParcels = chosen.reduce((s, f) => s + (f.qty[idx] ?? 0), 0);
    return { idx, units: Math.min(inParcels, refundedQty(o, idx)) };
  }).filter((x) => x.units > 0);
}
