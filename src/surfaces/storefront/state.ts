/* Storefront session state and actions. The catalogue, stock, coupons, settings, customers and the order book are the
   merchant's stores (merchant/stores.ts); this file keeps only what belongs to the shopper's session: the bag, the
   checkout form, the account (saved addresses, wishlist) and the checkout record of each order placed here (payment
   attempts, address, returns). Simulated state for the tab session; "Reset data" clears it. */
import { createStore } from '../../core/store';
import { catalogXStore, couponsStore, customersStore, financeStore, levelsStore, locationsStore, ordersStore as merchantOrders, productsStore, segmentsStore, settingsStore, wishEventsStore } from '../merchant/stores';
import { assignCodes, bagNeeds, bookSlots, campaignTake, type OrderExtras } from '../merchant/catalog-extras';
import { addWish } from '../merchant/demand';
import { CUSTOMER as CUSTOMER_ACTOR, cancelBlock, cancelOrder, requestCancel } from '../merchant/ops';
import { applyStockEffects } from '../merchant/inventory';
import { refundTx } from '../merchant/finance';
import { canSelfCancel } from '../dashboard/settings/model';
import { customerFixtures, customerStats, matchesRules } from '../merchant/workspace';
import { checkoutStore as checkoutSettingsStore } from '../dashboard/settings/stores';
import {
  applyPayment, computeTotals, isSettled, pricedLines, submitOrder,
  type Address, type Cart, type CityId, type Draft, type Order, type Outcome, type PayEvent, type PayMethod, type Product, type ShipId,
} from './domain';
import {
  appliedOffers, checkoutOffers, matchCustomer, nextStoreRef, phoneKey, shipFrom, shipOptions, storeConfig, syncOrder, toStoreProducts, type OfferSet,
  mirrorReturns, withMerchant, riyadhDate, type StoreConfig,
} from './bridge';

import { attributeOrder } from '../dashboard/storefront/state';
import { creditPartnerOrder } from '../dashboard/marketing/affiliates-store';
import { attributeLinkOrder } from '../dashboard/apps/free/integrations-state';
import { addOnsFor, noteCheckoutApps, screenPlaced } from '../dashboard/apps/free/checkout-apps';
import { attributeMarketingOrder } from '../dashboard/apps/free/marketing-state';
import { appSettings, freeAppsStore, isOn } from '../dashboard/apps/free/registry';
import { afterWishToggle, guestNow, guestWishStore, mergeGuestInto, toggleGuest } from '../dashboard/apps/free/wishlist-state';
import { VOLUME_DEFAULTS, type VolumeSettings } from '../dashboard/apps/free/volume-model';
import { GIFT_DEFAULTS, type GiftSettings } from '../dashboard/apps/free/freegift-model';
import { recordSubscriptions, withSubscribe } from '../dashboard/apps/free/subscribe-run';
import { appDeals, type Deals } from './bridge';

const sid = () => Math.random().toString(36).slice(2, 10);

/* ───────────── Live reads of the merchant's data ───────────── */

export const liveCatalog = (): Product[] => toStoreProducts(productsStore.get(), levelsStore.get(), catalogXStore.get());
export const liveConfig = (): StoreConfig => storeConfig(settingsStore.get(), checkoutSettingsStore.get());

export const cartStore = createStore.key('storefront.cartStore')<Cart>(() => ({ lines: [] }));

export interface SavedAddress extends Address { id: string; label: string }
/** The test shopper is an existing customer of the store (C-1005), so signed-in orders land on her profile. */
const me = customerFixtures().find((c) => c.id === 'C-1005')!;
export const CUSTOMER = { id: me.id, name: me.name, phone: phoneKey(me.phone), email: me.email };

export interface Account { signedIn: boolean; addresses: SavedAddress[]; defaultId?: string; wishlist: string[] }
export const accountStore = createStore.key('storefront.accountStore')<Account>(() => ({
  signedIn: false,
  wishlist: ['p4'],
  defaultId: 'a1',
  addresses: [
    { id: 'a1', label: 'home', name: me.name.en, phone: CUSTOMER.phone, city: 'riyadh', district: 'Al Malqa', street: 'Anas Ibn Malik Rd', building: '8132', nationalCode: 'RMLA8132' },
    { id: 'a2', label: 'work', name: me.name.en, phone: CUSTOMER.phone, city: 'riyadh', district: 'Al Olaya', street: 'Olaya St', building: '7421' },
  ],
}));

export interface CheckoutState {
  sessionId: string;
  mode: 'guest' | 'account';
  email: string;
  addr: Partial<Address>;
  savedId?: string;
  ship: ShipId;
  method: PayMethod;
  gift: boolean;
  giftMsg: string;
  /** Last payment problem shown on the checkout, kept until the next attempt. */
  notice?: { kind: 'declined' | 'challenge' | 'verify_failed'; ref: string };
  /** Answers to the store's checkout questions (order custom fields, appointment dates), by question id. */
  answers?: Record<string, string>;
  /** The shopper confirmed the minimum age a restricted product asks for. */
  ageOk?: boolean;
}
const freshCheckout = (): CheckoutState => ({ sessionId: sid(), mode: 'guest', email: '', addr: {}, ship: 'standard', method: 'card', gift: false, giftMsg: '' });
export const checkoutStore = createStore.key('storefront.checkoutStore')<CheckoutState>(freshCheckout);

export interface TestState { open: boolean; applePay: boolean; outcome: Outcome; verify: 'paid' | 'failed' | 'unknown' }
export const testStore = createStore.key('storefront.testStore')<TestState>(() => ({ open: false, applePay: false, outcome: 'success', verify: 'paid' }));

/**
 * Checkout records of orders placed in this session: payment attempts, address and return requests. The order itself
 * lives in the merchant's book under the same reference; fulfilment and shipment are read from there.
 */
export const ordersStore = createStore.key('storefront.checkouts')<Order[]>(() => []);

/* ───────────── Actions ───────────── */

/** The customer this checkout belongs to: the signed-in shopper, or an existing customer matching the typed mobile/email. */
export function checkoutCustomerId(): string | undefined {
  const co = checkoutStore.get();
  if (co.mode === 'account' && accountStore.get().signedIn) return CUSTOMER.id;
  const phone = co.addr.phone ? phoneKey(co.addr.phone) : '';
  if (phone.length !== 9 && !co.email.trim()) return undefined;
  const m = matchCustomer(customersStore.get(), { name: '', phone, email: co.email, city: { ar: '', en: '' } }, '');
  return m.created ? undefined : m.customer.id;
}

/**
 * The merchant's offers on this bag (bridge.ts checkoutOffers): the typed code, the best automatic items offer, free
 * shipping and the COD-fee waiver, under the offers' conditions — online store channel, the customer's saved
 * segments (a guest is in none), uses per customer, and the payment method picked at checkout.
 */
export function offerSet(cart: Cart, products: Product[]): OfferSet {
  const customerId = checkoutCustomerId();
  const orders = merchantOrders.get();
  const c = customerId ? customersStore.get().find((x) => x.id === customerId) : undefined;
  const segments = c ? segmentsStore.get().filter((s) => matchesRules(c, customerStats(c, orders), s.rules)).map((s) => s.id) : [];
  return checkoutOffers(couponsStore.get(), pricedLines(cart, products), productsStore.get(), {
    now: Date.now(), typed: cart.coupon, customerId, segments, cod: checkoutStore.get().method === 'cod', codFee: liveConfig().codFee, channel: 'store', orders,
  });
}

/** The typed code's result, or (no code) the automatic offer the bag gets. */
export function couponResult(cart: Cart, products: Product[]) {
  const s = offerSet(cart, products);
  return cart.coupon ? s.typed : s.items ?? s.shipping ?? s.cod;
}

/** The bag with the merchant's free apps applied (quantity discount with the coupon, free gift): bridge.ts appDeals. */
export function bagDeals(cart: Cart, products: Product[]): Deals {
  const apps = freeAppsStore.get();
  const volume = isOn(apps, 'volume') ? appSettings(apps, 'volume', VOLUME_DEFAULTS as unknown as Record<string, unknown>) as unknown as VolumeSettings : null;
  const gift = isOn(apps, 'freegift') ? appSettings(apps, 'freegift', GIFT_DEFAULTS as unknown as Record<string, unknown>) as unknown as GiftSettings : null;
  // Subscribe & save (free app «subscribe»): the subscribe discount on subscribed lines is part of the order discount.
  const set = offerSet(cart, products);
  const deals = withSubscribe(appDeals(pricedLines(cart, products), set.items, { volume, gift }, productsStore.get(), levelsStore.get()), pricedLines(cart, products));
  // Fee waivers combine with the items offer (stacking rule 3): free shipping, and the COD fee when paying on delivery.
  const shipCode = set.shipping?.status === 'valid' ? set.shipping.code : undefined;
  const codCode = set.cod?.status === 'valid' ? set.cod.code : undefined;
  return { ...deals, freeShip: deals.freeShip || !!shipCode, couponCode: deals.couponCode ?? shipCode ?? codCode, shipCode, codCode, offerSet: set };
}

export function buildDraft(): Draft {
  const cart = cartStore.get();
  const products = liveCatalog();
  const cfg = liveConfig();
  const co = checkoutStore.get();
  const acc = accountStore.get();
  // Quantity discount and free gift (free apps) are part of the order: the gift is a 0-priced line.
  const deals = bagDeals(cart, products);
  const lines = [...pricedLines(cart, products), ...(deals.gift ? [deals.gift] : [])];
  const signed = co.mode === 'account' && acc.signedIn;
  // Nothing ships (downloads, codes, services, bookings): no address and no city, only contact details.
  const needs = bagNeeds(lines);
  const city = needs.address ? (co.addr.city as CityId | undefined) : undefined;
  // The delivery method the shopper picked among those the merchant's shipping setup offers for this city and bag.
  const discount = deals.discount;
  const opts = shipOptions(cfg, city, lines, { now: Date.now(), goods: lines.reduce((s, l) => s + l.amount, 0) - discount, cod: co.method === 'cod', locations: locationsStore.get() });
  const chosen = opts.find((x) => x.id === co.ship) ?? opts[0];
  // A COD-fee waiver applies only when paying on delivery; the order records what each offer took off.
  const codWaived = !!deals.codCode && co.method === 'cod';
  const codFee = codWaived ? 0 : cfg.codFee;
  const shipWaived = deals.shipCode && chosen ? computeTotals(lines, { discount, ship: chosen }).shipping : 0;
  const offers = deals.offerSet ? appliedOffers(deals.offerSet, couponsStore.get(), { items: deals.discount - deals.volume, shipping: shipWaived, codFee: codWaived ? cfg.codFee : 0 }, cart.coupon) : [];
  return {
    sessionId: co.sessionId, lines, coupon: deals.couponCode, discount,
    freeShip: deals.freeShip, ship: chosen?.id ?? co.ship, city, method: co.method,
    address: needs.address ? (co.addr as Address) : undefined,
    contact: { phone: co.addr.phone ?? '', email: co.email || undefined, ...(needs.address ? {} : { name: co.addr.name?.trim() || undefined }) },
    customerId: signed ? CUSTOMER.id : undefined, codFee, ...(offers.length ? { offers } : {}),
    shipMethod: chosen,
    ref: nextStoreRef(merchantOrders.get(), ordersStore.get()),
    // Gift wrap and round-up donation (free apps), on the totals of this bag, delivery and payment method.
    addOns: addOnsFor(computeTotals(lines, { discount, ship: chosen, freeShip: deals.freeShip, cod: co.method === 'cod', codFee }), { gift: co.gift, sid: co.sessionId, ships: needs.address, cod: co.method === 'cod' }),
  };
}

/** What the checkout adds to each order (answers, pre-order terms, bookings…), by order reference. Catalogue extras. */
export const extrasStore = createStore.key('storefront.orderExtras')<Record<string, OrderExtras>>(() => ({}));

/** Idempotent: the same draft returns the same order. `extras` (answers, pre-order…) are kept for that order. */
export function submit(draft: Draft, extras?: OrderExtras): { order: Order; created: boolean } {
  let res!: ReturnType<typeof submitOrder>;
  ordersStore.set((all) => { res = submitOrder(all, draft, Date.now()); return res.orders; });
  if (res.created) attributeOrder(res.order.ref);
  if (res.created) creditPartnerOrder(res.order);
  if (res.created) attributeLinkOrder(res.order.ref);
  noteCheckoutApps(res.order, { sid: checkoutStore.get().sessionId, ships: !!res.order.address });
  if (res.created) attributeMarketingOrder(res.order.ref);
  if (extras && !isSettled(res.order.pay.state)) extrasStore.set((m) => ({ ...m, [res.order.ref]: extras }));
  return { order: res.order, created: res.created };
}

/** A checkout record seen with the merchant's progress (fulfilment, shipment, refunds). */
export function getOrder(ref: string): Order | undefined {
  const o = ordersStore.get().find((x) => x.ref === ref);
  return o && withMerchant(o, merchantOrders.get().find((m) => m.ref === ref), Date.now());
}

/**
 * Change the shopper's record of an order (received, return request). An order from the merchant's history has no
 * record yet: `seed` (the order as the shopper sees it) starts one.
 */
export function updateOrder(ref: string, fn: (o: Order) => Order, seed?: Order): void {
  ordersStore.set((all) => (all.some((o) => o.ref === ref) ? all.map((o) => (o.ref === ref ? fn(o) : o)) : seed ? [...all, fn(seed)] : all));
  // A return request reaches the merchant's order as a return to handle (same RMA id).
  const o = ordersStore.get().find((x) => x.ref === ref);
  const m = merchantOrders.get().find((x) => x.ref === ref);
  if (o && m && o.returns.length) {
    const next = mirrorReturns(m, o);
    if (next !== m) merchantOrders.set((list) => list.map((x) => (x.ref === ref ? next : x)));
  }
}

/**
 * The shopper cancels: inside the merchant's self-cancel window and before anything ships, the order is cancelled at
 * once (refund requested, stock released); after it, the merchant receives a cancel request to approve or decline.
 */
export function cancelFromStore(ref: string, reason: string): 'cancelled' | 'requested' | 'blocked' {
  const m = merchantOrders.get().find((x) => x.ref === ref);
  if (!m || cancelBlock(m) || m.cancelRequest?.state === 'open') return 'blocked';
  const now = Date.now();
  const mins = (now - (m.placedAt ?? now - m.hoursAgo * 3_600_000)) / 60_000;
  const why = reason.trim() || 'إلغاء من العميل · Cancelled by the customer';
  if (canSelfCancel(checkoutSettingsStore.get(), mins, m.ful !== 'none' || m.ship !== 'none')) {
    const r = cancelOrder(m, why, CUSTOMER_ACTOR, now);
    if (r.order === m) return 'blocked';
    merchantOrders.set((list) => list.map((x) => (x.ref === ref ? r.order : x)));
    if (r.effects.length) levelsStore.set((ls) => applyStockEffects(ls, r.effects, 'customer', ref, `CX-${ref}`).levels);
    const rf = r.order.refunds.length > m.refunds.length ? r.order.refunds[r.order.refunds.length - 1] : undefined;
    if (rf) financeStore.set((f) => ({ ...f, txs: [...f.txs, refundTx(r.order, rf, `TX-${rf.id}`, undefined, false)] }));
    return 'cancelled';
  }
  merchantOrders.set((list) => list.map((x) => (x.ref === ref ? requestCancel(x, reason, now) : x)));
  return 'requested';
}

/** Whether the shopper can still cancel by themself (window open, nothing shipped or fulfilled). */
export function selfCancelOpen(ref: string, now = Date.now()): boolean {
  const m = merchantOrders.get().find((x) => x.ref === ref);
  if (!m || cancelBlock(m)) return false;
  return canSelfCancel(checkoutSettingsStore.get(), (now - (m.placedAt ?? now - m.hoursAgo * 3_600_000)) / 60_000, m.ful !== 'none' || m.ship !== 'none');
}

/**
 * Apply a payment event to the checkout record and mirror it into the merchant's order book: the order appears there
 * with its payment state, and once paid (or COD confirmed) stock is reserved and the coupon use counted.
 */
export function payEvent(ref: string, e: PayEvent, method: PayMethod): Order | undefined {
  const before = ordersStore.get().find((o) => o.ref === ref);
  if (!before) return undefined;
  const { order, applied } = applyPayment(before, e, method, Date.now(), liveConfig().codFee);
  if (!applied) return before;
  updateOrder(ref, () => order);
  let extras = extrasStore.get()[ref];
  if (extras && !isSettled(before.pay.state) && isSettled(order.pay.state)) {
    // Paid: deliver codes from the pool, take booking places and count the pre-order — once, on this transition.
    const products = liveCatalog();
    const lines = order.lines.map((l) => ({ productId: l.productId, sku: l.sku ?? '', qty: l.qty }));
    const given = assignCodes(productsStore.get(), lines, ref);
    const booked = bookSlots(given.products, order.lines.flatMap((l) => {
      const size = products.find((p) => p.id === l.productId && p.x?.type === 'booking')?.variants.find((v) => v.id === l.vid)?.size;
      const [date, time] = (size ?? '').split(' ');
      return date && time ? [{ productId: l.productId, date, time, qty: l.qty }] : [];
    }));
    if (booked !== productsStore.get()) productsStore.set(booked);
    catalogXStore.set((x) => ({ ...x, campaigns: campaignTake(x.campaigns, lines, extras) }));
    extras = { ...extras, ...(given.codes.length ? { codes: given.codes } : {}) };
    extrasStore.set((m) => ({ ...m, [ref]: extras! }));
  }
  const book = syncOrder(
    { orders: merchantOrders.get(), levels: levelsStore.get(), customers: customersStore.get(), coupons: couponsStore.get() },
    before, order, { products: liveCatalog(), now: Date.now(), prefer: shipFrom(liveConfig(), order.address?.city, locationsStore.get()), extras, gift: order.key.startsWith(checkoutStore.get().sessionId) && checkoutStore.get().gift ? { message: checkoutStore.get().giftMsg.trim() || undefined } : undefined },
  );
  if (book.customers !== customersStore.get()) customersStore.set(book.customers);
  if (book.levels !== levelsStore.get()) levelsStore.set(book.levels);
  if (book.coupons !== couponsStore.get()) couponsStore.set(book.coupons);
  if (book.orders !== merchantOrders.get()) merchantOrders.set(book.orders);
  screenPlaced(ref);
  recordSubscriptions(order); // free app «subscribe»: once placed, subscribed lines become subscriptions
  if (!isSettled(before.pay.state) && isSettled(order.pay.state)) settle(order);
  return order;
}

function settle(order: Order): void {
  // The bag is emptied only if it is still the basket this order was made from.
  if (order.key.startsWith(checkoutStore.get().sessionId)) {
    cartStore.set({ lines: [] });
    checkoutStore.set((c) => ({ ...c, sessionId: sid(), notice: undefined, gift: false, giftMsg: '', answers: {}, ageOk: false }));
  }
}

/** An order of this checkout session whose payment is being verified blocks a new charge. */
export function pendingForSession(): Order | undefined {
  const s = checkoutStore.get().sessionId;
  return ordersStore.get().find((o) => o.key.startsWith(`${s}|`) && (o.pay.state === 'verifying' || o.pay.state === 'challenge'));
}

/** Unpaid cash-on-delivery orders of the signed-in shopper (the merchant's per-customer COD limit counts these). */
export function openCodCount(): number {
  if (!accountStore.get().signedIn || checkoutStore.get().mode !== 'account') return 0;
  const book = merchantOrders.get();
  return book.filter((m) => m.customerId === CUSTOMER.id && m.payment?.method === 'cod' && m.pay === 'paid' && m.ship !== 'delivered').length;
}

export function toggleWish(id: string): void {
  // Guest wishlist (free app «wishlist», on): a visitor who isn't signed in saves to their own list, merged at sign-in.
  const guest = guestNow(accountStore.get().signedIn);
  const had = guest ? guestWishStore.get().includes(id) : accountStore.get().wishlist.includes(id);
  if (guest) toggleGuest(id);
  else accountStore.set((a) => ({ ...a, wishlist: had ? a.wishlist.filter((x) => x !== id) : [...a.wishlist, id] }));
  // Wishlist demand for the merchant's reports (product id only, no shopper details).
  wishEventsStore.set((l) => addWish(l, id, had ? 'remove' : 'add', riyadhDate(Date.now())));
  // Price-drop / back-in-stock alert for shoppers who opted in (no-op otherwise).
  afterWishToggle(id, !had, () => { const p = liveCatalog().find((x) => x.id === id); return p && { price: Math.min(...p.variants.map((v) => v.price)), inStock: p.variants.some((v) => v.stock > 0) }; });
}

export function signIn(): void {
  const acc = accountStore.get();
  const def = acc.addresses.find((a) => a.id === acc.defaultId) ?? acc.addresses[0];
  accountStore.set((a) => ({ ...a, signedIn: true, wishlist: mergeGuestInto(a.wishlist) }));
  checkoutStore.set((c) => ({
    ...c, mode: 'account', email: c.email || CUSTOMER.email,
    ...(def && !c.addr.street ? { savedId: def.id, addr: stripSaved(def) } : {}),
  }));
}

export function signOut(): void {
  accountStore.set((a) => ({ ...a, signedIn: false }));
  checkoutStore.set((c) => ({ ...c, mode: 'guest', savedId: undefined }));
}

export function stripSaved(a: SavedAddress): Partial<Address> {
  const { id: _id, label: _label, ...rest } = a;
  return rest;
}

/** Ask the (simulated) provider for the result of a payment that timed out. */
export function checkStatus(ref: string, result: TestState['verify'] = testStore.get().verify): Order | undefined {
  const o = ordersStore.get().find((x) => x.ref === ref);
  if (!o || o.pay.state !== 'verifying') return o;
  const next = payEvent(ref, { type: 'verify', result }, o.pay.method);
  if (next?.pay.state === 'declined') checkoutStore.set((c) => ({ ...c, notice: { kind: 'verify_failed', ref } }));
  return next;
}

/** Review tool: the first item in the bag sells out in the merchant's inventory (available = 0 everywhere). */
export function sellOutFirstInBag(): string | undefined {
  const first = cartStore.get().lines[0];
  if (!first) return undefined;
  const sku = first.vid.split('~')[1];
  levelsStore.set((ls) => ls.map((l) => (l.sku === sku ? { ...l, onHand: l.reserved, version: l.version + 1 } : l)));
  return first.vid;
}

/** Newsletter sign-ups in this preview (no email is sent). */
export const newsletterStore = createStore.key('storefront.newsletter')<string[]>(() => []);
