// Buy more, save more in the online store (free app «volume», only when installed and on): the «more for less» table
// on product pages and a note in the bag. The discount itself is applied by storefront/bridge.ts (appDeals) in the bag,
// checkout and the order total.
import { useEffect } from 'react';
import { Layers } from 'lucide-react';
import { Money, cn, useTx } from '../../../../ds/ui';
import { couponsStore, levelsStore, productsStore } from '../../../merchant/stores';
import { bagDeals } from '../../../storefront/state';
import { useCart, useCatalog } from '../../../storefront/data';
import { PANEL, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { VOLUME_DEFAULTS, appliesTo, nextTier, tierFor, tierTable, type VolumeSettings } from './volume-model';
import { countShown, settingsOf } from './store-runtime';

export function useVolume(): VolumeSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'volume') ? settingsOf(apps, 'volume', VOLUME_DEFAULTS) : null;
}

/** The bag with deals applied, re-read whenever the bag, coupons, stock or apps change. */
export function useDeals() {
  const cart = useCart();
  const products = useCatalog();
  freeAppsStore.use(); couponsStore.use(); levelsStore.use(); productsStore.use();
  return bagDeals(cart, products);
}

/** The tiers as a small table; the row the shopper reaches with `qty` (plus what is in the bag) is highlighted. */
export function VolumeTable({ s, unit, qty, preview }: { s: Pick<VolumeSettings, 'tiers'>; unit: number; qty: number; preview?: boolean }) {
  const tx = useTx();
  const rows = tierTable(s.tiers, unit);
  const hit = tierFor(s.tiers, qty);
  const next = nextTier(s.tiers, qty);
  return (
    <section aria-labelledby={preview ? undefined : 'sf-vol-h'} aria-label={preview ? tx('كلما زادت الكمية قلّ السعر', 'More for less') : undefined} className={cn(PANEL, 'space-y-3 p-4')} data-free-app="volume">
      <h2 id={preview ? undefined : 'sf-vol-h'} className="flex items-center gap-2 text-sm font-semibold"><Layers className="size-4 text-muted" aria-hidden="true" />{tx('كلما زادت الكمية قلّ السعر', 'More for less')}</h2>
      <table className="w-full text-[13px]">
        <thead className="sr-only"><tr><th scope="col">{tx('الكمية', 'Quantity')}</th><th scope="col">{tx('سعر القطعة', 'Price each')}</th><th scope="col">{tx('التوفير', 'Saving')}</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const on = hit ? r.qty === hit.qty : r.qty === 1;
            return (
              <tr key={r.qty} className={cn('border-b border-border last:border-0', on && 'font-semibold')}>
                <td className={cn('py-1.5 pe-2', on && 'text-fg')}>{r.qty === 1 ? tx('قطعة واحدة', '1 piece') : tx(`${r.qty} قطع أو أكثر`, `${r.qty}+ pieces`)}</td>
                <td className="py-1.5 pe-2 text-end"><Money v={r.unit} /> <span className="text-xs font-normal text-muted">{tx('للقطعة', 'each')}</span></td>
                <td className="w-16 py-1.5 text-end text-emerald-700 dark:text-emerald-400">{r.pct ? <bdi>−{r.pct}%</bdi> : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {next && <p className="text-[13px] text-muted">{tx(`${next.more === 1 ? 'أضف قطعة أخرى' : next.more === 2 ? 'أضف قطعتين' : `أضف ${next.more} قطع`} وتوفّر ${next.pct}٪ على هذا المنتج`, `Add ${next.more} more to save ${next.pct}% on this product`)}</p>}
    </section>
  );
}

/** Product page: the table, counting the quantity chosen plus pieces of this product already in the bag. */
export function StoreVolumeTable({ productId, unit, qty, className }: { productId: string; unit: number; qty: number; className?: string }) {
  const s = useVolume();
  const inBag = useCart().lines.filter((l) => l.vid.startsWith(`${productId}~`)).reduce((a, l) => a + l.qty, 0);
  const show = !!s && s.table && appliesTo(s, productId);
  useEffect(() => { if (show) countShown('volume', `vol:p:${productId}`); }, [show, productId]);
  if (!show) return null;
  return <div className={className}><VolumeTable s={s!} unit={unit} qty={qty + inBag} /></div>;
}

/** Bag: what the quantity discount saved, and when it replaced a smaller coupon. */
export function StoreVolumeNote() {
  const tx = useTx();
  const { m } = useS();
  const s = useVolume();
  const d = useDeals();
  if (!s || d.volume <= 0) return null;
  const beat = d.coupon?.status === 'valid' && !d.couponCode && d.coupon.discount > 0;
  return (
    <p className="flex items-start gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-900 dark:text-emerald-200" data-free-app="volume">
      <Layers className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{tx(`وفّرت ${m(d.volume)} بخصم الكمية`, `You save ${m(d.volume)} with the quantity discount`)}{beat ? tx('، وطُبّق بدل الكوبون لأنه أكبر', ', applied instead of the coupon because it is larger') : ''}.</span>
    </p>
  );
}
