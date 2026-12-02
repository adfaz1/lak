// Round up for charity (free app «roundup»): rules only. The shopper may round the order total up to the next step the
// merchant chose (1, 5 or 10 riyals); the difference is a donation to the charity the merchant names. The donation is
// collected with the order but sits outside VAT (storefront/domain.ts applyAddOns) and outside the store's revenue: it
// is never an order line, so sales, VAT and accounting reports leave it out; this app keeps the donations total.
export type RoundStep = 1 | 5 | 10;
export interface RoundSettings {
  /** The charity as the merchant types it (shown to shoppers and on receipts). */
  charity: string;
  step: RoundStep;
}
export const ROUND_DEFAULTS: RoundSettings = { charity: '', step: 5 };
export const ROUND_STEPS: RoundStep[] = [1, 5, 10];

export type RoundError = 'charity' | 'long';
export function roundProblems(s: RoundSettings): RoundError[] {
  const name = s.charity.trim();
  if (!name) return ['charity'];
  if (name.length > 60) return ['long'];
  return [];
}

/** Halalas needed to reach the next whole step above the total; a total already on a step goes up one full step. */
export function roundUp(totalHalalas: number, step: RoundStep): number {
  const unit = step * 100;
  if (totalHalalas <= 0) return 0;
  const next = (Math.floor(totalHalalas / unit) + 1) * unit;
  return next - totalHalalas;
}

export interface DonationRec { ref: string; amount: number; charity: string; at: number }
/**
 * Donations on orders that stand (placed and not cancelled), per charity name as it was at checkout.
 * `isLive(ref)` says whether the order exists in the order book and is not cancelled.
 */
export function donationStats(recs: DonationRec[], isLive: (ref: string) => boolean): { count: number; total: number; byCharity: { charity: string; count: number; total: number }[] } {
  const live = recs.filter((r) => r.amount > 0 && isLive(r.ref));
  const map = new Map<string, { charity: string; count: number; total: number }>();
  for (const r of live) {
    const k = r.charity.trim();
    const e = map.get(k) ?? { charity: k, count: 0, total: 0 };
    e.count++; e.total += r.amount;
    map.set(k, e);
  }
  return { count: live.length, total: live.reduce((s, r) => s + r.amount, 0), byCharity: [...map.values()].sort((a, b) => b.total - a.total) };
}
