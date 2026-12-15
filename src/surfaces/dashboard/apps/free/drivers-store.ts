// Own delivery drivers at work (free app «drivers»): the session data (drivers, deliveries, settlements) and the
// actions that change REAL orders. Picking up marks the order shipped, delivering marks it delivered (cash on
// delivery is then collected by the orders domain), a failed attempt tags it and notes the reason, and a parcel
// brought back makes it ready again. Everything is written on the order's timeline with the driver as the actor.
// The code message to the customer is simulated: the code is written on the order's timeline for testing.
import { createStore } from '../../../../core/store';
import { logAction, ordersStore, currentActor } from '../../../merchant/stores';
import { total, type Order } from '../../../merchant/domain';
import { addNote, addTag, mainState, markDelivered, markShipped, orderShip, payView, removeTag, type Actor } from '../../../merchant/ops';
import { freeAppsStore, isOn, type FreeAppId, type Installed } from './registry';
import { settingsOf } from './store-runtime';
import { holdOf, orderAppsStore } from './checkout-apps';
import {
  DRIVER_DEFAULTS, FAIL_TEXT, MAX_WRONG, assignBlock, canMove, cashOnHand, checkOtp, currentOf, driverProblems, makeOtp, moveProblem, nextDeliveryId, nextDriverId,
  nextSettlementId, normPhone, planBulk, readToken, settleMath, settleProblems, signToken, unsettled,
  type AssignBlock, type DState, type Delivery, type Driver, type DriverError, type DriverSettings, type FailReason, type MoveError, type OrderFacts,
  type SettleError, type Settlement,
} from './drivers-model';

type Apps = Partial<Record<FreeAppId, Installed>>;
export interface DriversData { secret: string; drivers: Driver[]; deliveries: Delivery[]; settlements: Settlement[] }
export const driversStore = createStore.key('dashboard.freeApps.drivers')<DriversData>(() => ({
  secret: Math.random().toString(36).slice(2) + Date.now().toString(36), drivers: [], deliveries: [], settlements: [],
}));
export const driverSettingsOf = (a: Apps = freeAppsStore.get()) => settingsOf<DriverSettings>(a, 'drivers', DRIVER_DEFAULTS);
export const driversOn = (a: Apps = freeAppsStore.get()) => isOn(a, 'drivers');

export const OWN_TAG = 'توصيل بمناديبي';
export const FAILED_TAG = 'تعذر التسليم';

/** The order as the delivery rules read it: state, city, holds from other apps, something to carry. */
export function factsOf(o: Order, apps: Apps = freeAppsStore.get(), recs = orderAppsStore.get()): OrderFacts {
  return {
    ref: o.ref, city: o.address?.city ?? o.city, cancelled: !!o.cancelled, held: !!holdOf(recs[o.ref], apps), main: mainState(o),
    ships: o.items.some((it) => !it.noShip),
  };
}
/** Halalas to collect at the door: the order total while cash on delivery is still due. */
export const codDue = (o: Order) => (payView(o) === 'cod_due' ? total(o) : 0);
export const linkFor = (d: Driver, data: DriversData = driversStore.get()) => `#/store/driver/${signToken(d, data.secret)}`;

const saveOrder = (next: Order) => ordersStore.set((list) => list.map((o) => (o.ref === next.ref ? next : o)));
const merchant = (): Actor => { const a = currentActor(); return { name: a.name, role: a.role }; };

/* ---------- Drivers ---------- */

export function saveDriver(d: { id?: string; name: string; phone: string; cities: string[]; active: boolean }, now = Date.now()): { errors: DriverError[]; id?: string } {
  const data = driversStore.get();
  const errors = driverProblems(d, data.drivers);
  if (errors.length) return { errors };
  const phone = normPhone(d.phone)!;
  const name = d.name.trim();
  if (d.id && data.drivers.some((x) => x.id === d.id)) {
    driversStore.set((x) => ({ ...x, drivers: x.drivers.map((r) => (r.id === d.id ? { ...r, name, phone, cities: d.cities, active: d.active } : r)) }));
    logAction('apps', { ar: `عدّل بيانات المندوب «${name}»`, en: `Edited driver “${name}”` }, { target: 'drivers' });
    return { errors: [], id: d.id };
  }
  const id = nextDriverId(data.drivers);
  driversStore.set((x) => ({ ...x, drivers: [...x.drivers, { id, name, phone, cities: d.cities, active: d.active, key: 1, at: now }] }));
  logAction('apps', { ar: `أضاف المندوب «${name}»`, en: `Added driver “${name}”` }, { target: 'drivers' });
  return { errors: [], id };
}
export function setDriverActive(id: string, active: boolean): void {
  const d = driversStore.get().drivers.find((x) => x.id === id);
  if (!d || d.active === active) return;
  driversStore.set((x) => ({ ...x, drivers: x.drivers.map((r) => (r.id === id ? { ...r, active } : r)) }));
  logAction('apps', { ar: `${active ? 'فعّل' : 'أوقف'} المندوب «${d.name}»`, en: `${active ? 'Activated' : 'Paused'} driver “${d.name}”` }, { target: 'drivers' });
}
/** A new link: the old one stops working at once (lost phone, driver left). */
export function resetDriverLink(id: string): void {
  const d = driversStore.get().drivers.find((x) => x.id === id);
  if (!d) return;
  driversStore.set((x) => ({ ...x, drivers: x.drivers.map((r) => (r.id === id ? { ...r, key: r.key + 1 } : r)) }));
  logAction('apps', { ar: `أصدر رابطًا جديدًا للمندوب «${d.name}» وأوقف القديم`, en: `Issued a new link for driver “${d.name}”; the old one stopped` }, { target: 'drivers' });
}

/* ---------- Assigning ---------- */

export interface AssignResult { done: string[]; skipped: { ref: string; why: AssignBlock | 'noDriver' }[] }
/**
 * Hand orders to a driver (or to each order's suggested driver with 'suggest'). Each order gets a delivery code
 * (simulated message to the customer), the «own delivery» tag and a timeline note. Blocked orders are skipped.
 */
export function assignOrders(refs: string[], target: string | 'suggest', now = Date.now(), rnd: () => number = Math.random): AssignResult {
  const apps = freeAppsStore.get();
  const out: AssignResult = { done: [], skipped: [] };
  if (!driversOn(apps)) return { done: [], skipped: refs.map((ref) => ({ ref, why: 'noDriver' as const })) };
  const data = driversStore.get();
  const orders = ordersStore.get();
  const s = driverSettingsOf(apps);
  const ok: Order[] = [];
  for (const ref of refs) {
    const o = orders.find((x) => x.ref === ref);
    if (!o) continue;
    const why = assignBlock(factsOf(o, apps), currentOf(data.deliveries, ref));
    if (why) out.skipped.push({ ref, why }); else ok.push(o);
  }
  const plan = target === 'suggest' ? planBulk(ok.map((o) => ({ ref: o.ref, city: o.address?.city ?? o.city })), data.drivers, data.deliveries, s.maxLoad) : {};
  const who = merchant();
  let deliveries = data.deliveries;
  for (const o of ok) {
    const driverId = target === 'suggest' ? plan[o.ref]?.driverId : target;
    const driver = data.drivers.find((d) => d.id === driverId && d.active);
    if (!driver) { out.skipped.push({ ref: o.ref, why: 'noDriver' }); continue; }
    const otp = makeOtp(rnd);
    const d: Delivery = { id: nextDeliveryId(deliveries), ref: o.ref, driverId: driver.id, state: 'assigned', otp, cod: codDue(o), at: now, wrong: 0, events: [{ state: 'assigned', at: now, by: who.name }] };
    deliveries = [...deliveries, d];
    let next = addTag(o, OWN_TAG, who, now);
    next = addNote(next, `أُسند للمندوب «${driver.name}» للتوصيل${d.cod ? ` مع تحصيل ${(d.cod / 100).toFixed(2)} ر.س عند الاستلام` : ''}. أُرسل للعميل رمز التسليم ${otp} (محاكاة: لا تُرسل رسالة فعلية).`, who, now);
    saveOrder(next);
    out.done.push(o.ref);
  }
  if (out.done.length) {
    driversStore.set((x) => ({ ...x, deliveries }));
    logAction('apps', { ar: `أسند ${out.done.length} طلبًا لمناديب التوصيل (${out.done.map((r) => `#${r}`).join('، ')})`, en: `Assigned ${out.done.length} orders to drivers (${out.done.map((r) => `#${r}`).join(', ')})` }, { target: 'drivers' });
  }
  return out;
}

/** Take an order back from a driver before pickup. */
export function unassign(ref: string, now = Date.now()): boolean {
  const data = driversStore.get();
  const d = currentOf(data.deliveries, ref);
  if (!d || d.state !== 'assigned') return false;
  const who = merchant();
  const driver = data.drivers.find((x) => x.id === d.driverId);
  driversStore.set((x) => ({ ...x, deliveries: x.deliveries.map((r) => (r.id === d.id ? { ...r, state: 'returned' as DState, events: [...r.events, { state: 'unassigned' as const, at: now, by: who.name }] } : r)) }));
  const o = ordersStore.get().find((x) => x.ref === ref);
  if (o) saveOrder(addNote(removeTag(o, OWN_TAG, who, now), `أُلغي إسناد الطلب للمندوب «${driver?.name ?? d.driverId}» قبل الاستلام. رمز التسليم السابق لم يعد صالحًا.`, who, now));
  logAction('apps', { ar: `ألغى إسناد الطلب #${ref} للمندوب`, en: `Unassigned order #${ref} from its driver` }, { target: 'drivers' });
  return true;
}

/* ---------- The driver's actions (from the signed link) ---------- */

export type DriverActError = MoveError | 'link' | 'inactive' | 'paused' | 'notYours' | 'otpWrong' | 'otpLocked' | 'otpFormat';
export interface DriverAct { to: DState; reason?: FailReason; note?: string; otp?: string; photo?: { name: string; thumb?: string } }

/** One step by the driver. Checks the link, the order's live state and the proof, then updates the real order. */
export function driverMove(token: string, deliveryId: string, act: DriverAct, now = Date.now()): { ok: true } | { ok: false; error: DriverActError; left?: number } {
  const apps = freeAppsStore.get();
  if (!driversOn(apps)) return { ok: false, error: 'paused' };
  const data = driversStore.get();
  const r = readToken(token, data.drivers, data.secret);
  if ('error' in r) return { ok: false, error: r.error === 'inactive' ? 'inactive' : 'link' };
  const driver = r.driver;
  const d = data.deliveries.find((x) => x.id === deliveryId);
  if (!d || d.driverId !== driver.id || currentOf(data.deliveries, d.ref)?.id !== d.id) return { ok: false, error: 'notYours' };
  const o = ordersStore.get().find((x) => x.ref === d.ref);
  if (!o) return { ok: false, error: 'orderClosed' };
  const facts = factsOf(o, apps);
  const s = driverSettingsOf(apps);
  const who: Actor = { name: driver.name, role: 'driver' };
  if (!canMove(d, act.to)) return { ok: false, error: 'notAllowed' };
  // Proof: the customer's code, or a photo when the merchant allows it.
  let proof: Delivery['proof'];
  if (act.to === 'delivered') {
    if (act.photo && s.proof === 'otpOrPhoto') proof = { kind: 'photo', name: act.photo.name, thumb: act.photo.thumb };
    else if (act.otp !== undefined) {
      const res = checkOtp(d, act.otp);
      if (res === 'format') return { ok: false, error: 'otpFormat' };
      if (res !== 'ok') {
        const wrong = d.wrong + 1;
        if (d.wrong < MAX_WRONG) {
          driversStore.set((x) => ({ ...x, deliveries: x.deliveries.map((y) => (y.id === d.id ? { ...y, wrong, events: [...y.events, { state: 'otpWrong' as const, at: now, by: who.name }] } : y)) }));
          saveOrder(addNote(o, `أدخل المندوب «${driver.name}» رمز تسليم غير صحيح (المحاولة ${wrong} من ${MAX_WRONG}).`, who, now));
        }
        return { ok: false, error: res === 'locked' ? 'otpLocked' : 'otpWrong', left: Math.max(0, MAX_WRONG - wrong) };
      }
      proof = { kind: 'otp' };
    }
  }
  const err = moveProblem(d, act.to, facts, { reason: act.reason, proof: !!proof });
  if (err) return { ok: false, error: err };

  let next = o;
  let collected: number | undefined;
  const reasonText = act.reason ? `${FAIL_TEXT[act.reason].ar}${act.note?.trim() ? ` — ${act.note.trim()}` : ''}` : '';
  switch (act.to) {
    case 'picked':
      next = markShipped(o, 'all', who, now, `DRV-${o.ref}`);
      next = addNote(next, `استلم المندوب «${driver.name}» الطلب من المتجر.`, who, now);
      break;
    case 'onway':
      next = addNote(removeTag(o, FAILED_TAG, who, now), d.state === 'failed' ? `المندوب «${driver.name}» في الطريق لمحاولة تسليم جديدة.` : `المندوب «${driver.name}» في الطريق إلى العميل.`, who, now);
      break;
    case 'delivered': {
      const cash = payView(o) === 'cod_due';
      next = markDelivered(removeTag(o, FAILED_TAG, who, now), 'all', who, now);
      collected = cash && next.payment?.state === 'cod_collected' ? total(o) : 0;
      next = addNote(next, `سلّم المندوب «${driver.name}» الطلب ${proof!.kind === 'otp' ? 'بعد التحقق من رمز العميل' : `بصورة إثبات (${proof!.name})`}${collected ? ` وحصّل ${(collected / 100).toFixed(2)} ر.س نقدًا` : ''}.`, who, now);
      break;
    }
    case 'failed':
      next = addNote(addTag(o, FAILED_TAG, who, now), `تعذر التسليم: ${reasonText}. الطلب مع المندوب «${driver.name}».`, who, now);
      break;
    case 'returned':
      next = addNote(removeTag(removeTag(backToReady(o), FAILED_TAG, who, now), OWN_TAG, who, now), `أعاد المندوب «${driver.name}» الطلب إلى المتجر بعد تعذر التسليم. الطلب جاهز لإسناد جديد.`, who, now);
      break;
  }
  if (next !== o) saveOrder(next);
  driversStore.set((x) => ({
    ...x,
    deliveries: x.deliveries.map((y) => (y.id !== d.id ? y : {
      ...y, state: act.to,
      events: [...y.events, { state: act.to, at: now, by: who.name, note: act.to === 'failed' ? reasonText : undefined }],
      ...(act.to === 'failed' ? { reason: act.reason, reasonNote: act.note?.trim() || undefined } : {}),
      ...(proof ? { proof } : {}),
      ...(collected !== undefined ? { collected } : {}),
    })),
  }));
  return { ok: true };
}

/** A parcel the driver brought back: shipped parcels return to «ready» so the order can be handed out again. */
export function backToReady(o: Order): Order {
  if (!o.fulfilments.length) return o.ship === 'transit' ? { ...o, ship: 'label' } : o;
  const fulfilments = o.fulfilments.map((f) => ((f.ship ?? o.ship) === 'transit' ? { ...f, ship: 'label' as const } : f));
  const next = { ...o, fulfilments };
  return { ...next, ship: orderShip(next) };
}

/* ---------- Cash settlement ---------- */

export function settleDriver(driverId: string, received: number, note: string, now = Date.now()): { errors: SettleError[]; id?: string } {
  const data = driversStore.get();
  const driver = data.drivers.find((d) => d.id === driverId);
  const list = unsettled(data.deliveries, driverId);
  const expected = cashOnHand(data.deliveries, driverId);
  const errors = driver ? settleProblems(expected, received, note) : (['nothing'] as SettleError[]);
  if (errors.length) return { errors };
  const who = merchant();
  const { diff, flag } = settleMath(expected, received);
  const id = nextSettlementId(data.settlements);
  const st: Settlement = { id, driverId, at: now, by: who.name, refs: list.map((d) => d.ref), expected, received, diff, note: note.trim() };
  driversStore.set((x) => ({ ...x, settlements: [st, ...x.settlements], deliveries: x.deliveries.map((d) => (list.some((y) => y.id === d.id) ? { ...d, settledIn: id } : d)) }));
  const orders = ordersStore.get();
  ordersStore.set(orders.map((o) => (st.refs.includes(o.ref) ? addNote(o, `سلّم المندوب «${driver!.name}» نقد هذا الطلب للمتجر ضمن التسوية ${id}.`, who, now) : o)));
  const m = (v: number) => (v / 100).toFixed(2);
  logAction('apps', {
    ar: `سوّى نقد المندوب «${driver!.name}»: المتوقع ${m(expected)} ر.س، المستلم ${m(received)} ر.س${flag === 'ok' ? '' : flag === 'short' ? ` (عجز ${m(-diff)})` : ` (زيادة ${m(diff)})`}`,
    en: `Settled driver “${driver!.name}” cash: expected SAR ${m(expected)}, received SAR ${m(received)}${flag === 'ok' ? '' : flag === 'short' ? ` (short ${m(-diff)})` : ` (over ${m(diff)})`}`,
  }, { target: 'drivers' });
  return { errors: [], id };
}
