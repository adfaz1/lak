import { beforeEach, describe, expect, it } from 'vitest';
import { auditStore, productsStore } from '../../../merchant/stores';
import { GOLD_DEFAULTS, newPiece } from './goldprice-model';
import { applyGold, goldStore, savePrice } from './goldprice-run';

describe('gold runtime', () => {
  beforeEach(() => { [productsStore, goldStore, auditStore].forEach((s) => s.reset()); });

  it('records the price and writes piece prices to the real catalogue with a log line', () => {
    const e = savePrice({ k24: 25000 });
    expect(goldStore.get().prices[0].k24).toBe(25000);
    const s = { ...GOLD_DEFAULTS, pieces: [{ ...newPiece('p1'), mg: 3000, karat: 18 as const, makingKind: 'fixed' as const, making: 10000 }] };
    const r = applyGold(s, e);
    // 3 g × 187.50 = 562.50 + 100 making = 662.50, + 15% VAT = 761.875 → 761.88 → rounded up to 762.00
    const p1 = productsStore.get().find((p) => p.id === 'p1')!;
    expect(r).toEqual({ changed: 1, skipped: 0 });
    expect(p1.price).toBe(76200);
    expect(p1.variants.every((v) => v.price === 76200)).toBe(true);
    expect(p1.compareAt).toBeNull();
    expect(goldStore.get().applies[0]).toMatchObject({ pieces: 1, k24: 25000 });
    expect(auditStore.get()[0]).toMatchObject({ area: 'products', target: 'goldprice' });
  });
});
