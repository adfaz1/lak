import { describe, expect, it } from 'vitest';
import { WISH_DEFAULTS, alertState, cancelAlerts, guestMode, markSent, maskContact, mergeWish, mostWished, parseContact, subscribe, toggleIn, wishProblems, type WishAlert } from './wishlist-model';

const base: WishAlert = { id: 'a1', productId: 'p1', channel: 'email', contact: 'sara@mail.com', consentAt: 1, basePrice: 29000, baseInStock: true };

describe('guest wishlist: lists', () => {
  it('uses the guest list only when the app is on and nobody is signed in', () => {
    expect(guestMode(true, false)).toBe(true);
    expect(guestMode(true, true)).toBe(false);
    expect(guestMode(false, false)).toBe(false);
  });
  it('toggles', () => {
    expect(toggleIn(['p1'], 'p2')).toEqual({ list: ['p1', 'p2'], added: true });
    expect(toggleIn(['p1', 'p2'], 'p1')).toEqual({ list: ['p2'], added: false });
  });
  it('merges the guest list into the account list on sign-in, account first, no repeats', () => {
    expect(mergeWish(['p4'], ['p1', 'p4', 'p7', 'p1'])).toEqual(['p4', 'p1', 'p7']);
    expect(mergeWish([], ['p2'])).toEqual(['p2']);
    expect(mergeWish(['p2'], [])).toEqual(['p2']);
  });
  it('validates settings', () => {
    expect(wishProblems(WISH_DEFAULTS)).toEqual([]);
    expect(wishProblems({ ...WISH_DEFAULTS, minDropPct: 0 })).toEqual(['pct']);
    expect(wishProblems({ ...WISH_DEFAULTS, price: false, stock: false })).toEqual(['kinds']);
    expect(wishProblems({ ...WISH_DEFAULTS, alerts: false, price: false, stock: false })).toEqual([]);
  });
});

describe('guest wishlist: contacts', () => {
  it('accepts an email or a Saudi mobile (Arabic digits too)', () => {
    expect(parseContact(' Sara@Mail.com ')).toEqual({ channel: 'email', value: 'sara@mail.com' });
    expect(parseContact('0551234567')).toEqual({ channel: 'sms', value: '966551234567' });
    expect(parseContact('+966 55 123 4567')).toEqual({ channel: 'sms', value: '966551234567' });
    expect(parseContact('٠٥٥١٢٣٤٥٦٧')).toEqual({ channel: 'sms', value: '966551234567' });
    expect(parseContact('0451234567')).toBeNull();
    expect(parseContact('sara@')).toBeNull();
  });
  it('masks contacts for the merchant', () => {
    expect(maskContact({ channel: 'email', value: 'sara@mail.com' })).toBe('s***@mail.com');
    expect(maskContact({ channel: 'sms', value: '966551234567' })).toBe('+9665******67');
  });
});

describe('guest wishlist: alerts', () => {
  it('waits while nothing changed', () => {
    expect(alertState(base, { id: 'p1', price: 29000, inStock: true }, WISH_DEFAULTS).kind).toBe('waiting');
  });
  it('is ready when the merchant lowers the price by at least the minimum', () => {
    expect(alertState(base, { id: 'p1', price: 25000, inStock: true }, WISH_DEFAULTS)).toEqual({ kind: 'ready', reason: 'price', from: 29000, to: 25000 });
    // 1% drop is under the 5% minimum.
    expect(alertState(base, { id: 'p1', price: 28710, inStock: true }, WISH_DEFAULTS).kind).toBe('waiting');
    // Exactly 5%.
    expect(alertState(base, { id: 'p1', price: 27550, inStock: true }, WISH_DEFAULTS).kind).toBe('ready');
    // Price alerts off.
    expect(alertState(base, { id: 'p1', price: 20000, inStock: true }, { ...WISH_DEFAULTS, price: false }).kind).toBe('waiting');
  });
  it('doesn’t announce a lower price on a product that can’t be bought', () => {
    expect(alertState(base, { id: 'p1', price: 20000, inStock: false }, WISH_DEFAULTS).kind).toBe('waiting');
  });
  it('is ready when a product sold out at opt-in is back in stock', () => {
    const out = { ...base, baseInStock: false };
    expect(alertState(out, { id: 'p1', price: 29000, inStock: false }, WISH_DEFAULTS).kind).toBe('waiting');
    expect(alertState(out, { id: 'p1', price: 29000, inStock: true }, WISH_DEFAULTS)).toEqual({ kind: 'ready', reason: 'stock' });
    expect(alertState(out, { id: 'p1', price: 29000, inStock: true }, { ...WISH_DEFAULTS, stock: false }).kind).toBe('waiting');
  });
  it('goes back to waiting when the merchant undoes the drop before sending', () => {
    expect(alertState(base, { id: 'p1', price: 29000, inStock: true }, WISH_DEFAULTS).kind).toBe('waiting');
  });
  it('is gone, sent or cancelled when it should be', () => {
    expect(alertState(base, undefined, WISH_DEFAULTS).kind).toBe('gone');
    expect(alertState({ ...base, sentAt: 5 }, { id: 'p1', price: 1, inStock: true }, WISH_DEFAULTS).kind).toBe('sent');
    expect(alertState({ ...base, cancelledAt: 5 }, { id: 'p1', price: 1, inStock: true }, WISH_DEFAULTS).kind).toBe('cancelled');
  });
  it('subscribes once per contact and product, cancels and marks sent', () => {
    const { id: _id, ...rest } = base;
    let l = subscribe([], rest, 'a1');
    l = subscribe(l, rest, 'a2');
    expect(l).toHaveLength(1);
    l = subscribe(l, { ...rest, productId: 'p2' }, 'a3');
    expect(l).toHaveLength(2);
    l = markSent(l, [{ id: 'a1', reason: 'price' }], 9);
    expect(l[0]).toMatchObject({ sentAt: 9, sentReason: 'price' });
    l = cancelAlerts(l, 'sara@mail.com', 10, 'p2');
    expect(l[1].cancelledAt).toBe(10);
    expect(l[0].cancelledAt).toBeUndefined();
    // A sent alert isn't sent again.
    expect(markSent(l, [{ id: 'a1', reason: 'stock' }], 11)[0].sentAt).toBe(9);
  });
  it('ranks most-wished products from the real lists', () => {
    const rows = mostWished(['p4', 'p1'], ['p1', 'p7'], [base, { ...base, id: 'a2', productId: 'p9', contact: 'x@y.com' }]);
    expect(rows[0]).toEqual({ productId: 'p1', account: true, guest: true, alerts: 1, total: 2 });
    expect(rows.map((r) => r.productId)).toEqual(['p1', 'p9', 'p4', 'p7']);
  });
});
