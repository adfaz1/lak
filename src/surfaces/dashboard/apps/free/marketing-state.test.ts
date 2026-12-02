import { describe, expect, it } from 'vitest';
import { attributeMarketingOrder, mkOrdersStore, mkTouchStore, recordTouch } from './marketing-state';

describe('marketing attribution', () => {
  it('credits an order to the last newsletter or link-in-bio visit within its window, once', () => {
    mkOrdersStore.set({}); mkTouchStore.set(null);
    attributeMarketingOrder('A', 1000);
    expect(mkOrdersStore.get()).toEqual({});
    recordTouch('nl', 'NL-201', 1000);
    attributeMarketingOrder('B', 1000 + 6 * 86_400_000);
    recordTouch('lb', 'L2', 2000);
    attributeMarketingOrder('B', 3000);
    attributeMarketingOrder('C', 3000);
    attributeMarketingOrder('D', 2000 + 8 * 86_400_000);
    expect(mkOrdersStore.get()).toEqual({ B: { src: 'nl', id: 'NL-201' }, C: { src: 'lb', id: 'L2' } });
  });
});
