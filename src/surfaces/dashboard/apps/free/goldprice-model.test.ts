import { describe, expect, it } from 'vitest';
import { GOLD_DEFAULTS, applyPrices, derive, deriveSilver, goldProblems, gramPrice, guard, isStale, newPiece, parseDec, planApply, quote, roundPrice, toHalalas, toMg, type PriceEntry } from './goldprice-model';

const E: PriceEntry = { at: 0, by: 'x', k24: 24000 }; // 240 SAR / g
const R0 = { step: 0 as const, mode: 'up' as const };

describe('karats', () => {
  it('derives lower karats by purity', () => {
    expect([derive(24000, 22), derive(24000, 21), derive(24000, 18)]).toEqual([22000, 21000, 18000]);
    expect(derive(25537, 21)).toBe(22345); // 22344.875
  });
  it('uses a karat typed by hand over the derived one', () => {
    expect(gramPrice({ ...E, own: { 21: 21500 } }, 21)).toBe(21500);
    expect(gramPrice({ ...E, own: { 21: 21500 } }, 18)).toBe(18000);
  });
  it('derives sterling silver from fine silver', () => {
    expect(deriveSilver(400, 999)).toBe(400);
    expect(deriveSilver(400, 925)).toBe(370);
  });
});

describe('what the merchant types', () => {
  it('accepts Arabic digits and decimal marks', () => {
    expect(parseDec('٢٤٥٫٥')).toBe(245.5);
    expect(toHalalas('245,75')).toBe(24575);
    expect(toHalalas('245.755')).toBeNaN();
    expect(toMg('٥٫٢٥')).toBe(5250);
    expect(toMg('-3')).toBeNaN();
  });
});

describe('piece price', () => {
  const p = { ...newPiece('g1'), mg: 5250, karat: 21 as const, making: 2500, margin: 10 };
  it('metal + making per gram + extras, margin, VAT when taxable', () => {
    const q = quote({ ...p, extra: 1000 }, E, true, R0)!;
    expect(q.metal).toBe(110250); // 5.25 g × 210
    expect(q.making).toBe(13125); // 5.25 g × 25
    expect(q.margin).toBe(Math.round((110250 + 13125 + 1000) * 0.1));
    expect(q.beforeVat).toBe(124375 + 12438);
    expect(q.vat).toBe(Math.round(136813 * 0.15));
    expect(q.total).toBe(136813 + 20522);
  });
  it('fixed making, no VAT on a zero-rated product', () => {
    const q = quote({ ...p, makingKind: 'fixed', making: 5000, margin: 0 }, E, false, R0)!;
    expect([q.making, q.vat, q.total]).toEqual([5000, 0, 115250]);
  });
  it('silver without a price has no quote', () => {
    expect(quote({ ...p, metal: 'silver' }, E, true, R0)).toBeNull();
    expect(quote({ ...p, metal: 'silver', purity: 925, margin: 0, making: 0 }, { ...E, silver: 400 }, false, R0)!.total).toBe(Math.round(5250 * 370 / 1000));
  });
});

describe('rounding', () => {
  it('rounds up or to the nearest step', () => {
    expect(roundPrice(157335, { step: 100, mode: 'up' })).toBe(157400);
    expect(roundPrice(157335, { step: 500, mode: 'nearest' })).toBe(157500);
    expect(roundPrice(157200, { step: 1000, mode: 'nearest' })).toBe(157000);
    expect(roundPrice(157000, { step: 1000, mode: 'up' })).toBe(157000);
    expect(roundPrice(157335, R0)).toBe(157335);
  });
});

describe('guard and freshness', () => {
  it('asks for confirmation beyond the limit only', () => {
    expect(guard(undefined, 25000, 5)).toEqual({ confirm: false, pct: 0 });
    expect(guard(24000, 25000, 5)).toEqual({ confirm: false, pct: 4.2 });
    expect(guard(24000, 22000, 5)).toEqual({ confirm: true, pct: 8.3 });
  });
  it('flags a price older than the limit, or none', () => {
    expect(isStale(undefined, 0, 12)).toBe(true);
    expect(isStale({ at: 0 }, 12 * 3_600_000, 12)).toBe(false);
    expect(isStale({ at: 0 }, 13 * 3_600_000, 12)).toBe(true);
  });
  it('validates settings', () => {
    expect(goldProblems(GOLD_DEFAULTS)).toEqual([]);
    expect(goldProblems({ ...GOLD_DEFAULTS, pieces: [newPiece('x')], staleHours: 0, guardPct: 80 })).toEqual(['weight', 'stale', 'guard']);
  });
});

describe('applying to the catalogue', () => {
  const products = [
    { id: 'g1', name: { ar: 'خاتم', en: 'Ring' }, status: 'active', price: 100000, compareAt: 120000, taxable: true, variants: [{ price: 100000 }, { price: 100000 }], version: 2 },
    { id: 'g2', name: { ar: 'سوار', en: 'Bangle' }, status: 'archived', price: 50000, compareAt: null, variants: [], version: 1 },
    { id: 'g3', name: { ar: 'فضة', en: 'Silver' }, status: 'active', price: 9000, compareAt: null, variants: [], version: 1 },
  ];
  const pieces = [{ ...newPiece('g1'), mg: 4000 }, { ...newPiece('g2'), mg: 1000 }, { ...newPiece('g3'), mg: 1000, metal: 'silver' as const }, { ...newPiece('gone'), mg: 1000 }];
  it('previews before/after and skips what cannot be priced', () => {
    const rows = planApply(pieces, products, E, { step: 100, mode: 'up' });
    expect(rows.map((r) => [r.productId, r.before, r.after, r.skip])).toEqual([
      ['g1', 100000, 96600, undefined], ['g2', 50000, 50000, 'archived'], ['g3', 9000, 9000, 'noSilver'], ['gone', 0, 0, 'missing'],
    ]);
  });
  it('writes the price to the product and every option, drops the old “was” price, bumps the version', () => {
    const rows = planApply(pieces, products, E, { step: 100, mode: 'up' });
    const r = applyPrices(products, rows);
    expect(r.changed).toBe(1);
    expect(r.products[0]).toMatchObject({ price: 96600, compareAt: null, version: 3, variants: [{ price: 96600 }, { price: 96600 }] });
    expect(r.products[1]).toBe(products[1]);
    expect(applyPrices(r.products, rows).changed).toBe(0);
  });
});
