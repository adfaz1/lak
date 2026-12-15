// Wave 1 (Zid audit, marketing): new offer types, conditions, stacking, unique-code batches, the checkout that applies
// them, honest coupon results, the season plan and the old marketing addresses.
import { describe, expect, it } from 'vitest';
import { productFixtures } from '../../merchant/catalog';
import { allOrders, type Order } from '../../merchant/domain';
import {
  applyOffer, batchCodes, batchCsv, batchOwner, couponFromDraft, offerGroup, pickOffers, useOffers, validateCoupon,
  type Coupon, type CouponDraft, type OfferLine,
} from '../../merchant/growth';
import { parseMoney } from '../../merchant/catalog';
import { appliedOffers, checkoutOffers, type OfferCheckout } from '../../storefront/bridge';
import { computeTotals, type PricedLine } from '../../storefront/domain';
import { emptyDraft, previewOffer, SAMPLES, usageLink, buildCoupon, draftFromCoupon } from './model';
import { GROUPS, discountsGiven, legacyRedirect, nextSeason, planCoupons, planIssues, seasonPlan } from './home-model';
import { OCCASIONS } from '../calendar/model';

const base = (p: Partial<Coupon>): Coupon => ({ code: 'X', type: 'percent', value: 10, minSpend: 0, limitTotal: null, limitPerCustomer: null, used: 0, starts: '2026-01-01', ends: null, status: 'active', ...p });
const L = (category: string, ...units: number[]): OfferLine[] => units.map((u, i) => ({ productId: `${category}${i}`, category, qty: 1, unit: u }));
const ctx = { shipping: 2500, customerUses: 0 };
const T = '2026-11-24';

describe('fixed-price bundle', () => {
  const b = base({ code: 'BOX3', type: 'bundle', auto: true, bundle: { qty: 3, price: 30000 }, scope: { kind: 'category', ids: ['Fragrance'] } });
  it('groups the dearest units first and takes the excess over the bundle price', () => {
    const r = applyOffer(b, L('Fragrance', 34500, 6500, 6500, 12900), ctx, T);
    // dearest three: 34500 + 12900 + 6500 = 53900 → 30000; the fourth unit pays full price.
    expect(r.discount).toBe(23900);
    expect(r.bundles).toBe(1);
  });
  it('needs the full count of items in scope', () => {
    expect(applyOffer(b, L('Fragrance', 34500, 6500), ctx, T).block).toBe('qty');
    expect(applyOffer(b, L('Fashion', 1, 2, 3), ctx, T).block).toBe('scope');
  });
  it('gives nothing when the items already cost less than the bundle', () => {
    expect(applyOffer(b, L('Fragrance', 6500, 6500, 6500), ctx, T).discount).toBe(0);
  });
});

describe('tiered cart discount', () => {
  const t = base({ code: 'TIER', type: 'tiered', tiers: [{ min: 30000, pct: 5 }, { min: 50000, pct: 10 }, { min: 80000, pct: 15 }] });
  it('applies the highest tier reached to the whole subtotal in scope', () => {
    expect(applyOffer(t, L('A', 40000), ctx, T)).toMatchObject({ tier: 0, discount: 2000 });
    expect(applyOffer(t, L('A', 50000, 10000), ctx, T)).toMatchObject({ tier: 1, discount: 6000 });
    expect(applyOffer(t, L('A', 90000), ctx, T)).toMatchObject({ tier: 2, discount: 13500 });
  });
  it('below the first tier it does not apply (minimum)', () => {
    expect(applyOffer(t, L('A', 29999), ctx, T).block).toBe('minSpend');
  });
  it('validation: 2–3 tiers, rising minimums and percents', () => {
    const d = (mins: string[], pcts: string[]): CouponDraft => ({ ...emptyDraft(), code: 'TIER1', type: 'tiered', tierMins: mins, tierPcts: pcts });
    expect(validateCoupon(d(['300', '500'], ['5', '10']), [], parseMoney).value).toBeUndefined();
    expect(validateCoupon(d(['300'], ['5']), [], parseMoney).value).toBe('tiers');
    expect(validateCoupon(d(['500', '300'], ['5', '10']), [], parseMoney).value).toBe('tiers');
    expect(validateCoupon(d(['300', '500'], ['10', '10']), [], parseMoney).value).toBe('tiers');
    expect(validateCoupon(d(['٣٠٠', '٥٠٠', '٨٠٠'], ['٥', '١٠', '١٥']), [], parseMoney).value).toBeUndefined();
  });
});

describe('COD fee waiver, maximum discount, channels, segments', () => {
  it('waives the COD fee only when paying on delivery', () => {
    const w = base({ code: 'NOCOD', type: 'codWaive' });
    const yes = applyOffer(w, L('A', 20000), { ...ctx, cod: true, codFee: 1500 }, T);
    expect(yes).toMatchObject({ codOff: 1500, discount: 0, block: null });
    expect(yes.total).toBe(20000 + 2500);
    expect(applyOffer(w, L('A', 20000), { ...ctx, cod: false, codFee: 1500 }, T).block).toBe('cod');
  });
  it('caps an offer at its maximum discount and says so', () => {
    const r = applyOffer(base({ value: 50, maxDiscount: 5000 }), L('A', 40000), ctx, T);
    expect(r.discount).toBe(5000);
    expect(r.capped).toBe(true);
    expect(applyOffer(base({ value: 10, maxDiscount: 5000 }), L('A', 40000), ctx, T).capped).toBe(false);
  });
  it('a POS-only offer is refused online and accepted at the POS', () => {
    const pos = base({ channels: ['pos'] });
    expect(applyOffer(pos, L('A', 10000), { ...ctx, channel: 'store' }, T).block).toBe('channel');
    expect(applyOffer(pos, L('A', 10000), { ...ctx, channel: 'pos' }, T).block).toBeNull();
  });
  it('a segment offer needs the customer in the segment (a guest is in none)', () => {
    const s = base({ segment: 'SG-1' });
    expect(applyOffer(s, L('A', 10000), { ...ctx, segments: [] }, T).block).toBe('segment');
    expect(applyOffer(s, L('A', 10000), { ...ctx, segments: ['SG-1'] }, T).block).toBeNull();
  });
  it('the editor keeps conditions and the staff note through save and reload', () => {
    const d: CouponDraft = { ...emptyDraft(), code: 'VIP20', value: '20', channels: ['pos'], segment: 'SG-1', maxDiscount: '75', note: 'Ask for ID' };
    const c = couponFromDraft(d, parseMoney);
    expect(c).toMatchObject({ channels: ['pos'], segment: 'SG-1', maxDiscount: 7500, note: 'Ask for ID' });
    expect(draftFromCoupon(c)).toMatchObject({ channels: ['pos'], segment: 'SG-1', maxDiscount: '75', note: 'Ask for ID' });
    expect(validateCoupon({ ...d, channels: [] }, [], parseMoney).channels).toBe('channels');
    expect(validateCoupon({ ...d, note: 'x'.repeat(141) }, [], parseMoney).note).toBe('note');
  });
});

describe('stacking rules', () => {
  const pct = base({ code: 'AUTO10', auto: true, value: 10 });
  const pct20 = base({ code: 'AUTO20', auto: true, value: 20 });
  const ship = base({ code: 'SHIPAUTO', auto: true, type: 'freeShip' });
  const cod = base({ code: 'CODAUTO', auto: true, type: 'codWaive' });
  it('places each offer: items, shipping or COD fee', () => {
    expect([offerGroup(pct), offerGroup(ship), offerGroup(cod)]).toEqual(['items', 'shipping', 'cod']);
  });
  it('the largest automatic items offer wins; fee waivers combine with it', () => {
    const p = pickOffers([pct, pct20, ship, cod], L('A', 10000), { ...ctx, cod: true, codFee: 1000 }, undefined, T);
    expect(p.items?.coupon.code).toBe('AUTO20');
    expect(p.shipping?.coupon.code).toBe('SHIPAUTO');
    expect(p.cod?.coupon.code).toBe('CODAUTO');
  });
  it('a typed items code replaces automatic items offers but keeps the fee waivers', () => {
    const typed = base({ code: 'TYPED5', value: 5 });
    const p = pickOffers([pct20, ship], L('A', 10000), ctx, typed, T);
    expect(p.items).toBeNull();
    expect(p.typed?.coupon.code).toBe('TYPED5');
    expect(p.shipping?.coupon.code).toBe('SHIPAUTO');
  });
});

describe('unique single-use code batches', () => {
  it('generates N distinct codes with the prefix, the same for the same batch', () => {
    const a = batchCodes('RMD', 200, 'RAMADANVIP');
    expect(new Set(a).size).toBe(200);
    expect(a.every((x) => /^RMD-[A-Z2-9]{6}$/.test(x))).toBe(true);
    expect(batchCodes('RMD', 200, 'RAMADANVIP')).toEqual(a);
  });
  it('a saved batch: limit = codes, one use per code, spent codes recorded, CSV export', () => {
    const c = couponFromDraft({ ...emptyDraft(), code: 'RAMADANVIP', batch: true, batchCount: '5', batchPrefix: 'RMD' }, parseMoney);
    expect(c.batch!.codes).toHaveLength(5);
    expect(c.limitTotal).toBe(5);
    expect(batchOwner([c], c.batch!.codes[2].toLowerCase())?.code).toBe('RAMADANVIP');
    const after = useOffers([c], [{ code: c.batch!.codes[2], batch: 'RAMADANVIP', kind: 'items', amount: 100, typed: true }]);
    expect(after[0].used).toBe(1);
    expect(after[0].batch!.used).toEqual([c.batch!.codes[2]]);
    expect(batchCsv(after[0]).split('\n')).toHaveLength(6);
    expect(batchCsv(after[0])).toContain(`${c.batch!.codes[2]},used`);
    // Editing keeps the codes.
    expect(buildCoupon({ ...draftFromCoupon(after[0]), value: '15' }, parseMoney, after[0]).batch).toEqual(after[0].batch);
  });
  it('validation: count 1–1000, prefix 2–8, prefix not used by another batch', () => {
    const d = { ...emptyDraft(), code: 'BATCHONE', batch: true, batchCount: '1001', batchPrefix: 'RMD' };
    expect(validateCoupon(d, [], parseMoney).batch).toBe('batch');
    expect(validateCoupon({ ...d, batchCount: '10' }, ['RMD-AAAAAA'], parseMoney).batch).toBe('batchTaken');
  });
});

describe('storefront checkout applies the offers', () => {
  const products = productFixtures();
  const line = (id: string, qty = 1): PricedLine => { const p = products.find((x) => x.id === id)!; return { vid: `${id}~${p.sku}`, productId: id, cat: p.category.en.toLowerCase(), qty, unit: p.price, amount: p.price * qty }; };
  const x: OfferCheckout = { now: Date.parse('2026-12-15T09:00:00Z'), segments: [], cod: false, codFee: 1500, channel: 'store', orders: [] };
  const live = (p: Partial<Coupon>) => base({ starts: '2026-11-01', ...p });
  it('POS-only code is not accepted online', () => {
    const r = checkoutOffers([live({ code: 'POSONLY', channels: ['pos'] })], [line('p1')], products, { ...x, typed: 'posonly' });
    expect(r.typed).toMatchObject({ status: 'not_eligible', reason: 'channel' });
    expect(r.items).toBeUndefined();
  });
  it('fixed-price bundle as a code: discount and total with VAT inside', () => {
    const lines = [line('p13'), line('p14', 2)];
    const r = checkoutOffers([live({ code: 'OUD3', type: 'bundle', bundle: { qty: 3, price: 40000 }, scope: { kind: 'category', ids: ['Fragrance'] } })], lines, products, { ...x, typed: 'OUD3' });
    expect(r.typed).toMatchObject({ status: 'valid', discount: 34500 + 6500 * 2 - 40000 });
    const t = computeTotals(lines, { discount: 7500, shipping: 2500 });
    expect(t.total).toBe(47500 - 7500 + 2500);
    expect(t.vat).toBe(Math.round((t.total * 15) / 115));
  });
  it('a batch code works once; a spent one is refused; the batch name itself is not a code', () => {
    const c = couponFromDraft({ ...emptyDraft(), code: 'GIFTCODES', type: 'fixed', value: '50', batch: true, batchCount: '3', batchPrefix: 'GC' }, parseMoney);
    const batch = { ...c, status: 'active' as const, starts: '2026-11-01' };
    const code = batch.batch!.codes[0];
    expect(checkoutOffers([batch], [line('p1')], products, { ...x, typed: code }).typed).toMatchObject({ status: 'valid', discount: 5000, code });
    const spent = { ...batch, batch: { ...batch.batch!, used: [code] }, used: 1 };
    expect(checkoutOffers([spent], [line('p1')], products, { ...x, typed: code }).typed?.status).toBe('limit_reached');
    expect(checkoutOffers([batch], [line('p1')], products, { ...x, typed: 'GIFTCODES' }).typed?.status).toBe('not_found');
  });
  it('segment code: a guest is refused, a member gets it', () => {
    const c = live({ code: 'VIP15', value: 15, segment: 'SG-1' });
    expect(checkoutOffers([c], [line('p1')], products, { ...x, typed: 'VIP15' }).typed).toMatchObject({ status: 'not_eligible', reason: 'segment' });
    expect(checkoutOffers([c], [line('p1')], products, { ...x, typed: 'VIP15', segments: ['SG-1'], customerId: 'C-1' }).typed).toMatchObject({ status: 'valid', discount: 4350 });
  });
  it('tiered automatic offer + automatic COD waiver combine; the order records both with the staff note', () => {
    const coupons = [
      live({ code: 'TIERS', type: 'tiered', auto: true, tiers: [{ min: 30000, pct: 5 }, { min: 50000, pct: 10 }], note: 'Season tiers' }),
      live({ code: 'CODFREE', type: 'codWaive', auto: true }),
    ];
    const lines = [line('p1'), line('p4')];
    const r = checkoutOffers(coupons, lines, products, { ...x, cod: true });
    expect(r.items).toMatchObject({ status: 'valid', code: 'TIERS', discount: 7100 });
    expect(r.cod).toMatchObject({ status: 'valid', code: 'CODFREE', codWaive: true });
    const offers = appliedOffers(r, coupons, { items: 7100, shipping: 0, codFee: 1500 });
    expect(offers).toEqual([
      { code: 'TIERS', kind: 'items', amount: 7100, typed: false, note: 'Season tiers' },
      { code: 'CODFREE', kind: 'cod', amount: 1500, typed: false },
    ]);
    // Not paying on delivery: no waiver.
    expect(checkoutOffers(coupons, lines, products, { ...x, cod: false }).cod).toBeUndefined();
  });
  it('maximum discount caps a typed code at checkout', () => {
    const r = checkoutOffers([live({ code: 'HALF', value: 50, maxDiscount: 5000 })], [line('p4')], products, { ...x, typed: 'HALF' });
    expect(r.typed).toMatchObject({ status: 'valid', discount: 5000 });
  });
});

describe('coupon list result (fix: «no recorded orders» next to N uses)', () => {
  it('links uses to orders, and counts the rest as not linked', () => {
    const orders = allOrders();
    expect(usageLink({ code: 'WELCOME10', used: 214 }, orders)).toMatchObject({ orders: 0, unlinked: 214 });
    const o: Order = { ...orders[0], ref: '99001', pay: 'paid', discount: 2000, coupon: 'WELCOME10', offers: [{ code: 'WELCOME10', kind: 'items', amount: 2000, typed: true }] };
    expect(usageLink({ code: 'WELCOME10', used: 215 }, [o, ...orders])).toMatchObject({ orders: 1, unlinked: 214, discount: 2000 });
    const b: Order = { ...orders[0], ref: '99002', pay: 'paid', coupon: 'GC-ABCDEF', offers: [{ code: 'GC-ABCDEF', batch: 'GIFTCODES', kind: 'items', amount: 5000, typed: true }] };
    expect(usageLink({ code: 'GIFTCODES', used: 1 }, [b])).toMatchObject({ orders: 1, unlinked: 0, discount: 5000 });
  });
});

describe('marketing home', () => {
  it('next season from the real date: Ramadan in 55 days, prepare from 18 January', () => {
    const s = nextSeason('2026-12-15')!;
    expect(s.o.id).toBe('ramadan-2027');
    expect(s.inDays).toBe(55);
    expect(s.prepFrom).toBe('2027-01-18');
    expect(s.prepNow).toBe(false);
  });
  it('the plan prefills a coupon, a bundle on the largest category and a reminder, all drafts', () => {
    const o = OCCASIONS.find((x) => x.id === 'ramadan-2027')!;
    const p = seasonPlan(o, '2026-12-15', productFixtures(), [base({ code: 'RAMADAN27' })]);
    expect(p.coupon).toMatchObject({ code: 'RAMADAN27B', pct: 10, starts: '2027-02-08', ends: '2027-03-09' });
    expect(p.bundle).toMatchObject({ category: 'Fashion', qty: 3, usual: 9800 + 15900 + 18500, price: 37500 });
    expect(p.reminder.day).toBe('2027-01-18');
    const made = planCoupons(p);
    expect(made.map((c) => c.status)).toEqual(['draft', 'draft']);
    expect(made[1]).toMatchObject({ type: 'bundle', auto: true, scope: { kind: 'category', ids: ['Fashion'] } });
    expect(planIssues({ ...p, coupon: { ...p.coupon, pct: 0 } }, [])).toContain('pct');
    expect(planIssues({ ...p, bundle: { ...p.bundle!, price: p.bundle!.usual } }, [])).toContain('price');
  });
  it('four groups hold all eleven pages once', () => {
    const all = GROUPS.flatMap((g) => g.tabs);
    expect(GROUPS).toHaveLength(4);
    expect(new Set(all).size).toBe(11);
  });
  it('old coupon-list addresses redirect to /offers with their filters; other pages keep their address', () => {
    expect(legacyRedirect([], new URLSearchParams('view=drafts&q=NOV'))).toBe('/dashboard/marketing/offers?view=drafts&q=NOV');
    expect(legacyRedirect(['coupons'], new URLSearchParams())).toBe('/dashboard/marketing/offers');
    expect(legacyRedirect([], new URLSearchParams('tab=carts'))).toBeNull();
    expect(legacyRedirect([], new URLSearchParams())).toBeNull();
    expect(legacyRedirect(['coupons', 'NOV50'], new URLSearchParams())).toBeNull();
    expect(legacyRedirect(['loyalty'], new URLSearchParams())).toBeNull();
  });
  it('discounts given in the last 30 days come from paid orders only', () => {
    const orders = allOrders();
    const o: Order = { ...orders[0], hoursAgo: 10, pay: 'paid', discount: 1234 };
    const f: Order = { ...orders[0], hoursAgo: 10, pay: 'failed', discount: 999 };
    const old: Order = { ...orders[0], hoursAgo: 31 * 24, pay: 'paid', discount: 777 };
    expect(discountsGiven([o, f, old])).toEqual({ orders: 1, amount: 1234 });
  });
  it('the editor preview shows VAT inside what the customer pays', () => {
    const r = previewOffer(base({ value: 10 }), SAMPLES[0], productFixtures());
    expect(r.vat).toBe(Math.round((r.total * 15) / 115));
  });
});
