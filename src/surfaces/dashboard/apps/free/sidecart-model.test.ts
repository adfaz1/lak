import { describe, expect, it } from 'vitest';
import { MAX_QTY, addToCart, setQty } from '../../../storefront/domain';
import type { Order } from '../../../merchant/domain';
import type { Product as MProduct } from '../../../merchant/catalog';
import type { Product } from '../../../storefront/domain';
import { SIDECART_DEFAULTS, addedLines, drawerPage, freeShipState, lineMax, opensOnAdd, shownTrust, sidecartProblems, sidecartStats, stepQty, userClaim } from './sidecart-model';
import { UPSELL_DEFAULTS, bagSuggestion, bagSuggestions, coPurchases } from './upsell-model';
import { canOpen } from './overlay-model';

describe('quantity limits', () => {
  it('a line holds at most its stock and never more than the store maximum', () => {
    expect(lineMax(3)).toBe(3);
    expect(lineMax(40)).toBe(MAX_QTY);
    expect(lineMax(0)).toBe(0);
    expect(lineMax(-2)).toBe(0);
  });
  it('+ stops at stock and says it was capped; − below 1 removes', () => {
    expect(stepQty(2, 1, 5)).toEqual({ qty: 3, removed: false, capped: false });
    expect(stepQty(3, 1, 3)).toEqual({ qty: 3, removed: false, capped: true });
    expect(stepQty(10, 1, 50)).toEqual({ qty: 10, removed: false, capped: true });
    expect(stepQty(1, -1, 5)).toEqual({ qty: 0, removed: true, capped: false });
    expect(stepQty(4, 1, 0)).toEqual({ qty: 0, removed: true, capped: false }); // sold out since it was added
  });
  it('agrees with the store’s own bag rules', () => {
    const c = addToCart({ lines: [] }, 'p1~a', 9, 4);
    expect(c.lines[0].qty).toBe(4);
    expect(setQty(c, 'p1~a', stepQty(4, 1, 4).qty, 4).lines[0].qty).toBe(4);
  });
});

describe('when the drawer opens', () => {
  it('finds what an add put in the bag', () => {
    expect(addedLines({ lines: [{ vid: 'a', qty: 1 }] }, { lines: [{ vid: 'a', qty: 3 }, { vid: 'b', qty: 1 }] })).toEqual([{ vid: 'a', qty: 2 }, { vid: 'b', qty: 1 }]);
    expect(addedLines({ lines: [{ vid: 'a', qty: 3 }] }, { lines: [{ vid: 'a', qty: 2 }] })).toEqual([]);
  });
  it('opens on add only in «add» mode, on browsing pages, when nothing else is open', () => {
    const ctx = { added: 1, page: 'p', open: false, otherOverlay: false };
    expect(opensOnAdd({ open: 'add' }, ctx)).toBe(true);
    expect(opensOnAdd({ open: 'icon' }, ctx)).toBe(false);
    expect(opensOnAdd({ open: 'add' }, { ...ctx, page: 'checkout' })).toBe(false);
    expect(opensOnAdd({ open: 'add' }, { ...ctx, page: 'cart' })).toBe(false);
    expect(opensOnAdd({ open: 'add' }, { ...ctx, otherOverlay: true })).toBe(false);
    expect(opensOnAdd({ open: 'add' }, { ...ctx, open: true })).toBe(false);
    expect(opensOnAdd({ open: 'add' }, { ...ctx, added: 0 })).toBe(false);
    expect(drawerPage(undefined)).toBe(true);
    expect(drawerPage('order')).toBe(false);
  });
  it('shares the one-overlay guard: never over a pop-up, and pop-ups wait while it is open', () => {
    expect(userClaim({ open: 'popup:1', closedAt: 0 }, 'sidecart')).toBeNull();
    const g = userClaim({ open: null, closedAt: Date.now() }, 'sidecart')!; // no cool-off for a shopper's own action
    expect(g.open).toBe('sidecart');
    expect(canOpen(g, 'popup:1', Date.now() + 120_000)).toBe(false);
  });
});

describe('free-delivery progress', () => {
  it('counts goods after discounts against the threshold', () => {
    expect(freeShipState(15_000, { from: 30_000 }, false)).toEqual({ kind: 'progress', left: 15_000, pct: 50, reached: false, from: 30_000 });
    expect(freeShipState(31_000, { from: 30_000 }, false)).toMatchObject({ left: 0, pct: 100, reached: true });
    expect(freeShipState(0, { from: 30_000 }, false)).toMatchObject({ pct: 0, left: 30_000 });
    expect(freeShipState(5_000, undefined, false)).toEqual({ kind: 'none' });
    expect(freeShipState(5_000, { from: 30_000 }, true)).toEqual({ kind: 'coupon' });
  });
});

describe('settings and results', () => {
  it('validates trust lines', () => {
    expect(sidecartProblems(SIDECART_DEFAULTS)).toEqual([]);
    expect(sidecartProblems({ ...SIDECART_DEFAULTS, trust: [' '] })).toEqual(['trustEmpty']);
    expect(sidecartProblems({ ...SIDECART_DEFAULTS, trust: ['x'.repeat(81)] })).toEqual(['trustLong']);
    expect(sidecartProblems({ ...SIDECART_DEFAULTS, trust: ['a', 'b', 'c', 'd', 'e'] })).toEqual(['trustMany']);
    expect(shownTrust([' استرجاع خلال ١٤ يومًا ', '', 'دفع آمن'])).toEqual(['استرجاع خلال ١٤ يومًا', 'دفع آمن']);
  });
  it('counts opens, checkout clicks and suggestions from real events', () => {
    expect(sidecartStats([])).toMatchObject({ opens: 0, checkoutRate: null });
    const s = sidecartStats([{ kind: 'open', at: 1, how: 'add' }, { kind: 'open', at: 2, how: 'icon' }, { kind: 'checkout', at: 3 }, { kind: 'suggest', at: 4, productId: 'p2' }]);
    expect(s).toEqual({ opens: 2, byAdd: 1, byIcon: 1, checkouts: 1, suggested: 1, checkoutRate: 0.5 });
  });
});

describe('bag suggestions come from the recommendations model', () => {
  const mp = (id: string, sku: string) => ({ id, sku, variants: [] }) as unknown as MProduct;
  const products = [mp('a', 'A'), mp('b', 'B'), mp('c', 'C'), mp('d', 'D'), mp('e', 'E')];
  const ord = (skus: string[]) => ({ items: skus.map((sku) => ({ sku, qty: 1, unit: 1000 })), pay: 'paid' }) as unknown as Order;
  const co = coPurchases([ord(['A', 'B']), ord(['A', 'B']), ord(['A', 'C']), ord(['A', 'C']), ord(['A', 'C']), ord(['A', 'D']), ord(['A', 'D']), ord(['A', 'E'])], products);
  const sp = (id: string, stock = 5) => ({ id, variants: [{ id: `${id}~x`, sku: id.toUpperCase(), price: 1000, stock }] }) as unknown as Product;
  const store = [sp('a'), sp('b'), sp('c'), sp('d'), sp('e')];
  const s = { ...UPSELL_DEFAULTS, minSupport: 2 };
  it('up to three, most bought-with first; the single bag suggestion is the first of them', () => {
    expect(bagSuggestions(['a'], co, s, store).map((x) => x.id)).toEqual(['c', 'b', 'd']);
    expect(bagSuggestion(['a'], co, s, store)?.id).toBe('c');
    expect(bagSuggestions(['a'], co, s, store, 2)).toHaveLength(2);
  });
  it('never suggests sold-out, excluded or bagged products; manual picks first', () => {
    expect(bagSuggestions(['a'], co, s, [sp('a'), sp('b'), sp('c', 0), sp('d'), sp('e')]).map((x) => x.id)).toEqual(['b', 'd']);
    expect(bagSuggestions(['a', 'c'], co, s, store).map((x) => x.id)).toEqual(['b', 'd']);
    expect(bagSuggestions(['a'], co, { ...s, exclude: ['c'] }, store).map((x) => x.id)).toEqual(['b', 'd']);
    expect(bagSuggestions(['a'], co, { ...s, manual: { a: ['e'] } }, store).map((x) => [x.id, x.manual])).toEqual([['e', true], ['c', false], ['b', false]]);
    expect(bagSuggestions([], co, s, store)).toEqual([]);
  });
});
