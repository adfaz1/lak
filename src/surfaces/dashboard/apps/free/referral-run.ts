// Refer-a-friend wiring over the merchant's stores: one code (and its friend coupon) per customer, and crediting
// rewards that became due to the wallet. Used by the dashboard screen and the store's refer page.
import { couponsStore, customersStore, logAction, ordersStore, settingsStore } from '../../../merchant/stores';
import { WALLET_TODAY, walletEvent, walletSettingsStore, walletStore } from '../../../merchant/wallet-store';
import { returnDaysFrom } from '../../../storefront/bridge';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { REF_DEFAULTS, codeFor, friendCoupon, referralRows, syncReferrals, type ReferralSettings, type Referrer } from './referral-model';
import { referrersStore } from './marketing-state';

export const refSettings = (): ReferralSettings => settingsOf(freeAppsStore.get(), 'referral', REF_DEFAULTS);
export const returnDays = () => returnDaysFrom(settingsStore.get().policies);

/** The customer's code, created with its friend coupon the first time. Null while the app is off or the wallet is off. */
export function ensureReferrer(customerId: string): Referrer | null {
  if (!isOn(freeAppsStore.get(), 'referral') || !walletSettingsStore.get().enabled) return null;
  const have = referrersStore.get().find((r) => r.customerId === customerId);
  if (have) return have;
  const taken = [...referrersStore.get().map((r) => r.code), ...couponsStore.get().map((c) => c.code)];
  const r: Referrer = { customerId, code: codeFor(customerId, taken), at: WALLET_TODAY };
  referrersStore.set((l) => [...l, r]);
  couponsStore.set((l) => [...l, friendCoupon(r.code, refSettings(), WALLET_TODAY)]);
  return r;
}

/** Friend coupons follow the current offer (percent and minimum) so a saved change applies to every code. */
export function applyOfferToCodes(s: ReferralSettings): void {
  const codes = new Set(referrersStore.get().map((r) => r.code));
  couponsStore.set((l) => l.map((c) => (codes.has(c.code) && c.origin === 'referral' ? { ...c, value: s.friendPct, minSpend: s.minSpend } : c)));
}
/** Pausing the app pauses the friend coupons; resuming re-activates them. */
export function setCodesActive(on: boolean): void {
  const codes = new Set(referrersStore.get().map((r) => r.code));
  couponsStore.set((l) => l.map((c) => (codes.has(c.code) && c.origin === 'referral' ? { ...c, status: on ? 'active' : 'paused' } : c)));
}

export const currentRows = () => referralRows(referrersStore.get(), ordersStore.get(), customersStore.get(), walletStore.get(), refSettings(), returnDays(), WALLET_TODAY);

/** Credit rewards that are due (once per order). Returns how many were credited. */
export function syncReferralRewards(): number {
  if (!isOn(freeAppsStore.get(), 'referral')) return 0;
  const r = syncReferrals(walletStore.get(), currentRows(), refSettings(), WALLET_TODAY, 'مكافأة دعوة صديق · Referral reward');
  if (!r.credited.length) return 0;
  walletStore.set(r.ledger);
  for (const x of r.credited) walletEvent(x.referrerId, `+${(refSettings().reward / 100).toFixed(2)} SAR · ${x.orderRef}`, 'system');
  logAction('apps', { ar: `أضيفت ${r.credited.length} مكافأة دعوة صديق للمحفظة`, en: `Credited ${r.credited.length} referral reward(s) to wallets` }, { target: 'referral' });
  return r.credited.length;
}
