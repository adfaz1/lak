// Runtime shared by the checkout & orders free apps (giftwrap, roundup, slots, minorder, codconfirm, fraud): what each
// order got from them, recorded once by the storefront (state.ts submit → noteCheckoutApps; payEvent → screenPlaced),
// the shopper's checkout picks, holds on fulfilment and the actions that lift them. No React here, and nothing from
// storefront/state.ts (it imports this file). Session data; messages to shoppers are simulated.
import { createStore } from '../../../../core/store';
import { customersStore, financeStore, levelsStore, logAction, ordersStore } from '../../../merchant/stores';
import { total, type L, type Order } from '../../../merchant/domain';
import { CUSTOMER, SYSTEM, addNote, addTag, cancelBlock, cancelOrder, removeTag, type Actor } from '../../../merchant/ops';
import { applyStockEffects } from '../../../merchant/inventory';
import { refundTx } from '../../../merchant/finance';
import { stripAddOns, type AddOns, type Order as StoreOrder, type Totals } from '../../../storefront/domain';
import type { WorkItem } from '../../work/model';
import { freeAppsStore, isOn, type FreeAppId, type Installed } from './registry';
import { settingsOf } from './store-runtime';
import { WRAP_DEFAULTS, type WrapSettings } from './giftwrap-model';
import { ROUND_DEFAULTS, roundProblems, roundUp, type RoundSettings } from './roundup-model';
import { SLOT_DEFAULTS, parseKey, type SlotSettings } from './slots-model';
import { MIN_DEFAULTS, type MinSettings } from './minorder-model';
import { COD_DEFAULTS, answer, isDue, needsConfirm, startCod, type CodRec, type CodSettings } from './codconfirm-model';
import { FRAUD_DEFAULTS, screen, type FraudReason, type FraudRec, type FraudSettings } from './fraud-model';

type Apps = Partial<Record<FreeAppId, Installed>>;
export const wrapOf = (a: Apps = freeAppsStore.get()) => settingsOf<WrapSettings>(a, 'giftwrap', WRAP_DEFAULTS);
export const roundOf = (a: Apps = freeAppsStore.get()) => settingsOf<RoundSettings>(a, 'roundup', ROUND_DEFAULTS);
export const slotsOf = (a: Apps = freeAppsStore.get()) => settingsOf<SlotSettings>(a, 'slots', SLOT_DEFAULTS);
export const minOf = (a: Apps = freeAppsStore.get()) => settingsOf<MinSettings>(a, 'minorder', MIN_DEFAULTS);
export const codOf = (a: Apps = freeAppsStore.get()) => settingsOf<CodSettings>(a, 'codconfirm', COD_DEFAULTS);
export const fraudOf = (a: Apps = freeAppsStore.get()) => settingsOf<FraudSettings>(a, 'fraud', FRAUD_DEFAULTS);

/** Round-up only works once the merchant named a charity. */
export const roundOn = (a: Apps = freeAppsStore.get()) => isOn(a, 'roundup') && !roundProblems(roundOf(a)).length;

export const COD_TAG = 'بانتظار تأكيد العميل';
export const FRAUD_TAG = 'مشبوه: معلّق';

/** What the apps added to one order. */
export interface OrderAppRec {
  ref: string;
  at: number;
  /** Gift-wrap fee paid (the line itself is on the order as GIFT-WRAP). */
  wrap?: number;
  donation?: { amount: number; charity: string };
  /** Chosen delivery slot, with the window's times as they were when booked. */
  slot?: { key: string; from: string; to: string };
  cod?: CodRec;
  fraud?: FraudRec;
  /** Fraud and COD checks ran (once, when the order reached the order book). */
  screened?: boolean;
}
export const orderAppsStore = createStore.key('dashboard.freeApps.orders')<Record<string, OrderAppRec>>(() => ({}));

/** The shopper's picks in this checkout session (round-up, slot). Stale picks from another session are ignored. */
export interface CheckoutPick { sid: string; roundup: boolean; slot?: string }
export const checkoutPickStore = createStore.key('storefront.freeApps.checkout')<CheckoutPick>(() => ({ sid: '', roundup: false }));
export const pickFor = (sid: string, p: CheckoutPick = checkoutPickStore.get()): CheckoutPick => (p.sid === sid ? p : { sid, roundup: false });
export const setPick = (sid: string, patch: Partial<CheckoutPick>) => checkoutPickStore.set((p) => ({ ...pickFor(sid, p), ...patch, sid }));

/**
 * Gift wrap and donation for a checkout: wrap needs the shopper's gift tick and something that ships. The donation is
 * offered only with online payment: a courier collecting cash would collect the order total, which leaves it out.
 */
export function addOnsFor(base: Totals, ctx: { gift: boolean; sid: string; ships: boolean; cod?: boolean }, apps: Apps = freeAppsStore.get(), pick: CheckoutPick = checkoutPickStore.get()): AddOns {
  const wrap = isOn(apps, 'giftwrap') && ctx.gift && ctx.ships ? wrapOf(apps).fee : 0;
  const donation = roundOn(apps) && !ctx.cod && pickFor(ctx.sid, pick).roundup ? roundUp(stripAddOns(base).total + wrap, roundOf(apps).step) : 0;
  return { ...(wrap ? { wrap } : {}), ...(donation ? { donation, donationTo: roundOf(apps).charity.trim() } : {}) };
}

/** A slot is asked for when the app is on and the order is delivered (not picked up, not digital only). */
export const slotsAsked = (ships: boolean, shipId: string | undefined, apps: Apps = freeAppsStore.get()) => isOn(apps, 'slots') && ships && shipId !== 'pickup';

/** Order placed (or re-submitted after a failed payment): keep what the apps added. Idempotent. */
export function noteCheckoutApps(o: StoreOrder, ctx: { sid: string; ships: boolean }): void {
  const apps = freeAppsStore.get();
  const pick = pickFor(ctx.sid);
  const p = slotsAsked(ctx.ships, o.ship, apps) && pick.slot ? parseKey(pick.slot) : null;
  const w = p ? slotsOf(apps).windows.find((x) => x.id === p.win) : undefined;
  orderAppsStore.set((m) => ({
    ...m,
    [o.ref]: {
      ...m[o.ref], ref: o.ref, at: m[o.ref]?.at ?? o.at,
      wrap: o.totals.wrap || undefined,
      donation: o.totals.donation ? { amount: o.totals.donation, charity: o.totals.donationTo ?? '' } : undefined,
      slot: p && w ? { key: pick.slot!, from: w.from, to: w.to } : undefined,
    },
  }));
}

const isMine = (ref: string) => ordersStore.get().find((o) => o.ref === ref);
/** An order that stands: placed (paid, cash on delivery or a bank transfer awaited) and not cancelled. */
export const stands = (o: Order | undefined) => !!o && !o.cancelled && (o.pay !== 'failed' || (o.payment?.method === 'bank' && o.payment.state === 'verifying'));
export const isLive = (ref: string, orders: Order[] = ordersStore.get()) => stands(orders.find((x) => x.ref === ref));
const saveM = (o: Order) => ordersStore.set((list) => list.map((x) => (x.ref === o.ref ? o : x)));
const patchRec = (ref: string, patch: Partial<OrderAppRec>) => orderAppsStore.set((m) => ({ ...m, [ref]: { ...(m[ref] ?? { ref, at: Date.now() }), ...patch } }));

export const REASON_TEXT: Record<FraudReason, L> = {
  repeat: { ar: 'طلبات متكررة من الجوال نفسه', en: 'Repeat orders from the same mobile' },
  cod: { ar: 'دفع عند الاستلام فوق الحد', en: 'Cash on delivery above the limit' },
  phone: { ar: 'جوال محظور', en: 'Blocked mobile' },
  email: { ar: 'بريد محظور', en: 'Blocked email' },
  city: { ar: 'مدينة التوصيل تختلف عن مدينة العميل', en: 'Delivery city differs from the customer’s city' },
};

/**
 * The order reached the order book (paid, cash on delivery, or a bank transfer awaited): run the fraud rules and ask
 * for COD confirmation, once. A match tags the order, writes a note on its timeline and holds fulfilment.
 */
export function screenPlaced(ref: string, now = Date.now()): void {
  const m = isMine(ref);
  if (!m || orderAppsStore.get()[ref]?.screened) return;
  if (!stands(m)) return;
  const apps = freeAppsStore.get();
  const patch: Partial<OrderAppRec> = { screened: true };
  let o = m;
  if (isOn(apps, 'fraud')) {
    const reasons = screen(m, fraudOf(apps), { orders: ordersStore.get(), customers: customersStore.get(), now });
    if (reasons.length) {
      patch.fraud = { reasons, state: 'held', at: now };
      o = addTag(o, FRAUD_TAG, SYSTEM, now);
      o = addNote(o, `فلتر الطلبات المشبوهة: ${reasons.map((r) => REASON_TEXT[r].ar).join('، ')}. التجهيز معلّق حتى المراجعة.`, SYSTEM, now);
    }
  }
  const cs = codOf(apps);
  if (isOn(apps, 'codconfirm') && needsConfirm(cs, m.payment?.method, total(m))) {
    patch.cod = startCod(cs, now, Math.random().toString(36).slice(2, 10));
    o = addTag(o, COD_TAG, SYSTEM, now);
    o = addNote(o, `أُرسل للعميل رابط تأكيد الطلب (محاكاة). التجهيز معلّق حتى يؤكد${cs.autoCancel ? `، ويُلغى تلقائيًا بعد ${cs.hours} ساعة دون تأكيد` : ''}.`, SYSTEM, now);
  }
  if (o !== m) saveM(o);
  patchRec(ref, patch);
}

/** Why an order may not be fulfilled now (only while the app that holds it is on). */
export function holdOf(rec: OrderAppRec | undefined, apps: Apps = freeAppsStore.get()): 'fraud' | 'cod' | null {
  if (rec?.fraud?.state === 'held' && isOn(apps, 'fraud')) return 'fraud';
  if (rec?.cod?.state === 'pending' && isOn(apps, 'codconfirm')) return 'cod';
  return null;
}

/** Cancel a merchant order: stock released, a paid amount becomes a refund request, the timeline says why. */
function cancelM(m: Order, reason: string, who: Actor, now: number): Order | null {
  if (cancelBlock(m)) return null;
  const r = cancelOrder(m, reason, who, now);
  if (r.order === m) return null;
  if (r.effects.length) levelsStore.set((ls) => applyStockEffects(ls, r.effects, who.name, m.ref, `CX-${m.ref}`).levels);
  const rf = r.order.refunds.length > m.refunds.length ? r.order.refunds[r.order.refunds.length - 1] : undefined;
  if (rf) financeStore.set((f) => ({ ...f, txs: [...f.txs, refundTx(r.order, rf, `TX-${rf.id}`, undefined, false)] }));
  return r.order;
}
const untag = (o: Order, tag: string, who: Actor, now: number) => removeTag(o, tag, who, now);

/** The shopper answers from the confirmation link. */
export function codAnswer(ref: string, token: string, yes: boolean, now = Date.now()): 'confirmed' | 'declined' | 'invalid' {
  const rec = orderAppsStore.get()[ref];
  const m = isMine(ref);
  const a = rec?.cod && answer(rec.cod, token, yes, now);
  if (!a || !m) return 'invalid';
  if (yes) {
    saveM(addNote(untag(m, COD_TAG, CUSTOMER, now), 'أكّد العميل طلبه من رابط التأكيد. يمكن تجهيزه الآن.', CUSTOMER, now));
  } else {
    const c = cancelM(untag(m, COD_TAG, CUSTOMER, now), 'رفض العميل تأكيد الطلب · The customer declined to confirm', CUSTOMER, now);
    if (c) saveM(c);
  }
  patchRec(ref, { cod: a });
  logAction('apps', { ar: `${yes ? 'أكّد' : 'رفض'} العميل الطلب #${ref} (تأكيد الدفع عند الاستلام)`, en: `Customer ${yes ? 'confirmed' : 'declined'} order #${ref} (COD confirmation)` }, { target: ref });
  return yes ? 'confirmed' : 'declined';
}

/** Staff confirm on the customer's behalf (e.g. by phone) or cancel the unconfirmed order. */
export function codByStaff(ref: string, yes: boolean, who: Actor, now = Date.now()): boolean {
  const rec = orderAppsStore.get()[ref];
  const m = isMine(ref);
  if (!rec?.cod || rec.cod.state !== 'pending' || !m) return false;
  if (yes) saveM(addNote(untag(m, COD_TAG, who, now), 'أُكّد الطلب نيابة عن العميل (تواصل مباشر).', who, now));
  else { const c = cancelM(untag(m, COD_TAG, who, now), 'لم يؤكد العميل الطلب · Not confirmed by the customer', who, now); if (c) saveM(c); }
  patchRec(ref, { cod: { ...rec.cod, state: yes ? 'confirmed' : 'declined', at: now, by: who.name } });
  logAction('apps', { ar: `${yes ? 'أكّد' : 'ألغى'} الطلب #${ref} نيابة عن العميل (تأكيد الدفع عند الاستلام)`, en: `${yes ? 'Confirmed' : 'Cancelled'} order #${ref} for the customer (COD confirmation)` }, { target: ref });
  return true;
}

/** Cancel unconfirmed COD orders past their deadline (only while the app is on). Returns the refs cancelled. */
export function sweepCod(now = Date.now()): string[] {
  if (!isOn(freeAppsStore.get(), 'codconfirm')) return [];
  const due = Object.values(orderAppsStore.get()).filter((r) => isDue(r.cod, now));
  const done: string[] = [];
  for (const r of due) {
    const m = isMine(r.ref);
    if (m && !m.cancelled) {
      const c = cancelM(untag(m, COD_TAG, SYSTEM, now), `أُلغي تلقائيًا: لم يؤكد العميل خلال المهلة · Auto-cancelled: not confirmed in time`, SYSTEM, now);
      if (c) saveM(c);
    }
    patchRec(r.ref, { cod: { ...r.cod!, state: 'expired', at: now, by: 'system' } });
    logAction('apps', { ar: `إلغاء تلقائي للطلب #${r.ref}: لم يؤكد العميل خلال المهلة`, en: `Auto-cancelled order #${r.ref}: not confirmed in time` }, { target: r.ref });
    done.push(r.ref);
  }
  return done;
}

export function releaseFraud(ref: string, who: Actor, note: string, now = Date.now()): boolean {
  const rec = orderAppsStore.get()[ref];
  const m = isMine(ref);
  if (rec?.fraud?.state !== 'held' || !m) return false;
  saveM(addNote(untag(m, FRAUD_TAG, who, now), `رُوجع وأُفرج عنه للتجهيز${note.trim() ? `: ${note.trim()}` : '.'}`, who, now));
  patchRec(ref, { fraud: { ...rec.fraud, state: 'released', by: who.name, doneAt: now } });
  logAction('apps', { ar: `أفرج عن الطلب المعلّق #${ref} (فلتر الطلبات المشبوهة)`, en: `Released held order #${ref} (suspicious order filter)` }, { target: ref });
  return true;
}

export function cancelFraud(ref: string, who: Actor, reason: string, now = Date.now()): boolean {
  const rec = orderAppsStore.get()[ref];
  const m = isMine(ref);
  if (rec?.fraud?.state !== 'held' || !m) return false;
  const c = cancelM(untag(m, FRAUD_TAG, who, now), reason.trim() || 'طلب مشبوه · Suspicious order', who, now);
  if (!c) return false;
  saveM(c);
  patchRec(ref, { fraud: { ...rec.fraud, state: 'cancelled', by: who.name, doneAt: now } });
  logAction('apps', { ar: `ألغى الطلب المشبوه #${ref}`, en: `Cancelled suspicious order #${ref}` }, { target: ref });
  return true;
}

export type HeldWorkItem = Omit<WorkItem, 'kind'> & { kind: 'held'; hold: 'fraud' | 'cod' };
/**
 * Orders held by these apps, for the daily work centre (dashboard/work). Pure: one item per hold kind with the money
 * at stake, the oldest wait and a link to the app's list. The work centre adds them to its queue (its own files).
 */
export function heldWork(orders: Order[], recs: Record<string, OrderAppRec>, apps: Apps, now: number): HeldWorkItem[] {
  const out: HeldWorkItem[] = [];
  for (const hold of ['fraud', 'cod'] as const) {
    const list = orders.filter((o) => !o.cancelled && holdOf(recs[o.ref], apps) === hold);
    if (!list.length) continue;
    const since = list.map((o) => (hold === 'fraud' ? recs[o.ref].fraud!.at : recs[o.ref].cod!.sentAt));
    out.push({
      id: `held-${hold}`, kind: 'held', hold, severity: hold === 'fraud' ? 3 : 2, money: list.reduce((s, o) => s + total(o), 0), moneyKind: 'orders',
      orders: list.length, customers: new Set(list.map((o) => o.customerId ?? o.customer.en)).size, skus: [],
      oldestHours: Math.max(...since.map((t) => Math.floor((now - t) / 3_600_000))),
      facts: { refs: list.map((o) => o.ref).slice(0, 5).join(', '), ...(hold === 'cod' ? { overdue: list.filter((o) => isDue(recs[o.ref].cod, now)).length } : {}) },
      subject: hold === 'fraud' ? { ar: 'طلبات مشبوهة معلّقة', en: 'Suspicious orders on hold' } : { ar: 'طلبات بانتظار تأكيد العميل', en: 'Orders awaiting customer confirmation' },
      action: { section: 'apps', path: `free/${hold === 'fraud' ? 'fraud' : 'codconfirm'}` },
      page: 'orders', need: ['order.fulfil'],
      fingerprint: `held-${hold}:${list.map((o) => o.ref).sort().join(',')}`,
    });
  }
  return out;
}
