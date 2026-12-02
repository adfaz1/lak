// Free gift in the online store (free app «freegift», only when installed and on): the gift line in the bag and the
// checkout summary when earned, and «X more for a gift» when the bag is on its way. Whether it is earned comes from
// storefront/bridge.ts (appDeals), the same rule that adds the 0-priced line to the order.
import { useEffect } from 'react';
import { Gift } from 'lucide-react';
import { cn, useTx } from '../../../../ds/ui';
import { productsStore } from '../../../merchant/stores';
import { useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { GIFT_DEFAULTS, type GiftSettings } from './freegift-model';
import { useDeals } from './volume-store';
import { countShown, settingsOf } from './store-runtime';

export function useGift(): GiftSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'freegift') ? settingsOf(apps, 'freegift', GIFT_DEFAULTS) : null;
}

/** The gift as a line (bag, checkout) or the progress nudge; nothing when out of stock or not applicable. */
export function GiftView({ name, state, compact }: { name: string; state: { kind: 'earned' } | { kind: 'progress'; left: number }; compact?: boolean }) {
  const tx = useTx();
  const { m } = useS();
  return (
    <p className={cn('flex items-start gap-2 rounded-xl px-3 py-2 text-[13px]', state.kind === 'earned' ? 'bg-brand-500/10 text-fg' : 'bg-surface-2 text-fg', compact && 'px-0 py-0 bg-transparent')} data-free-app="freegift">
      <Gift className="mt-0.5 size-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />
      {state.kind === 'earned'
        ? <span className="flex-1"><span className="font-semibold">{tx('هدية مجانية مع طلبك', 'A free gift with your order')}</span> · {name} <span className="whitespace-nowrap font-semibold text-emerald-700 dark:text-emerald-400">{tx('مجانًا', 'Free')}</span></span>
        : <span className="flex-1">{tx(`أضف ${m(state.left)} وتحصل على هدية: ${name}`, `Add ${m(state.left)} to get a free gift: ${name}`)}</span>}
    </p>
  );
}

function useGiftView() {
  const s = useGift();
  const d = useDeals();
  const products = productsStore.use();
  const p = s ? products.find((x) => x.id === s.productId) : undefined;
  const st = d.giftState;
  if (!s || !p || !st || (st.kind !== 'earned' && !(st.kind === 'progress' && s.nudge))) return null;
  return { p, st: st as { kind: 'earned' } | { kind: 'progress'; left: number } };
}

/** Bag and checkout summary. */
export function StoreGiftBag({ compact }: { compact?: boolean }) {
  const { l } = useS();
  const v = useGiftView();
  useEffect(() => { if (v) countShown('freegift', `gift:${v.st.kind}:${location.hash.split('?')[0]}`); }, [v?.st.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return null;
  return <GiftView name={l(v.p.name)} state={v.st} compact={compact} />;
}

/** Product page: the nudge only (the bag shows the gift once earned). */
export function StoreGiftProduct() {
  const { l } = useS();
  const v = useGiftView();
  if (!v || v.st.kind !== 'progress') return null;
  return <GiftView name={l(v.p.name)} state={v.st} compact />;
}
