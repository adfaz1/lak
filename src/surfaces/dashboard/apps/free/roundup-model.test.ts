import { describe, expect, it } from 'vitest';
import { donationStats, roundProblems, roundUp } from './roundup-model';
import { applyAddOns, computeTotals, stripAddOns, vatIn } from '../../../storefront/domain';

describe('round up for charity', () => {
  it('needs a charity name', () => {
    expect(roundProblems({ charity: '  ', step: 5 })).toEqual(['charity']);
    expect(roundProblems({ charity: 'x'.repeat(61), step: 5 })).toEqual(['long']);
    expect(roundProblems({ charity: 'جمعية البر', step: 5 })).toEqual([]);
  });
  it('rounds up to the next step; a round total goes up one step', () => {
    expect(roundUp(28750, 5)).toBe(250);
    expect(roundUp(28750, 1)).toBe(50);
    expect(roundUp(28750, 10)).toBe(250);
    expect(roundUp(28150, 10)).toBe(850);
    expect(roundUp(30000, 10)).toBe(1000);
    expect(roundUp(0, 5)).toBe(0);
  });
  it('keeps the donation outside VAT but inside the amount paid', () => {
    const t = computeTotals([{ amount: 28750 }], { addOns: { donation: 250, donationTo: 'جمعية' } });
    expect(t.total).toBe(29000);
    expect(t.vat).toBe(vatIn(28750));
    expect(t.donationTo).toBe('جمعية');
    expect(stripAddOns(t)).toEqual(computeTotals([{ amount: 28750 }]));
    // Changing the payment method recomputes totals without dropping the donation.
    expect(applyAddOns(computeTotals([{ amount: 28750 }], { cod: true, codFee: 1000 }), t).total).toBe(30000);
  });
  it('totals donations of standing orders per charity', () => {
    const recs = [{ ref: 'A', amount: 250, charity: 'X', at: 1 }, { ref: 'B', amount: 500, charity: 'X ', at: 2 }, { ref: 'C', amount: 100, charity: 'Y', at: 3 }, { ref: 'D', amount: 900, charity: 'Y', at: 4 }];
    const r = donationStats(recs, (ref) => ref !== 'D');
    expect(r.total).toBe(850);
    expect(r.count).toBe(3);
    expect(r.byCharity).toEqual([{ charity: 'X', count: 2, total: 750 }, { charity: 'Y', count: 1, total: 100 }]);
  });
});
