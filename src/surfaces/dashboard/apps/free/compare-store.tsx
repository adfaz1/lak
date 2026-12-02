// Compare products in the online store (free app «compare», only when installed and on): a «Compare» button on product
// cards and pages, a small tray while products are picked, and the side-by-side page at /store/compare. The shopper's
// list is kept for this browsing session only; ids no longer in the store are dropped.
import { useEffect } from 'react';
import { Check, Columns3, Plus, X } from 'lucide-react';
import { Button, EmptyState, LinkButton, Money, cn, useTx } from '../../../../ds/ui';
import { useToast } from '../../../../ds/kit';
import { createStore } from '../../../../core/store';
import { useCatalog } from '../../../storefront/data';
import { H1, ProductPhoto, WRAP, sizeLabel, to, useS } from '../../../storefront/kit';
import { colorInfo, type Product } from '../../../storefront/domain';
import { freeAppsStore, isOn } from './registry';
import { COMPARE_DEFAULTS, compareTable, liveIds, toggleCompare, type Cell, type CompareSettings } from './compare-model';
import { countShown, settingsOf } from './store-runtime';
import { bump } from './product-runtime';

/** The shopper's picks (product ids), this browsing session. */
export const compareStore = createStore.key('storefront.compare')<string[]>(() => []);

export function useCompare(): CompareSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'compare') ? settingsOf(apps, 'compare', COMPARE_DEFAULTS) : null;
}
function usePicks(): Product[] {
  const products = useCatalog();
  const ids = compareStore.use();
  const live = liveIds(ids, new Set(products.map((p) => p.id)));
  return live.map((id) => products.find((p) => p.id === id)!);
}

/** «Compare» toggle. `card` = small icon button over a product card; otherwise a full button on the product page. */
export function CompareToggle({ p, card }: { p: Product; card?: boolean }) {
  const tx = useTx();
  const { l } = useS();
  const toast = useToast();
  const s = useCompare();
  const ids = compareStore.use();
  if (!s || (card && !s.cards)) return null;
  const on = ids.includes(p.id);
  const click = () => {
    const r = toggleCompare(liveIds(compareStore.get(), new Set(ids)), p.id, s.max);
    if (r.full) { bump('compare', 'full'); toast({ tone: 'info', text: tx(`يمكنك مقارنة ${s.max} منتجات كحد أقصى. أزل منتجًا أولًا.`, `You can compare up to ${s.max} products. Remove one first.`) }); return; }
    compareStore.set(r.list);
    if (!on) bump('compare', 'add');
  };
  const label = on ? tx(`أزل ${l(p.name)} من المقارنة`, `Remove ${l(p.name)} from compare`) : tx(`أضف ${l(p.name)} للمقارنة`, `Add ${l(p.name)} to compare`);
  if (card) {
    return (
      <button type="button" aria-pressed={on} aria-label={label} title={label} onClick={click} data-free-app="compare"
        className={cn('absolute top-14 end-2 grid size-10 place-items-center rounded-full backdrop-blur transition-colors', on ? 'bg-fg text-bg' : 'bg-surface/85 text-fg hover:bg-surface')}>
        <Columns3 className="size-[18px]" aria-hidden="true" />
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1" data-free-app="compare">
      <button type="button" aria-pressed={on} onClick={click} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-2">
        {on ? <Check className="size-4" aria-hidden="true" /> : <Columns3 className="size-4" aria-hidden="true" />}{on ? tx('في المقارنة', 'In compare') : tx('قارن', 'Compare')}
      </button>
      {ids.length > 0 && <a href={to('/compare')} className="text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{tx(`اعرض المقارنة (${ids.length})`, `View compare (${ids.length})`)}</a>}
    </div>
  );
}

/** A pill at the bottom while products are picked (not on the compare page itself, the product page or checkout). */
export function StoreCompareTray({ page }: { page?: string }) {
  const tx = useTx();
  const s = useCompare();
  const picks = usePicks();
  if (!s || !picks.length || page === 'compare' || page === 'p' || page === 'checkout') return null;
  return (
    <div className="fixed bottom-4 start-1/2 z-30 flex max-w-[calc(100vw-10rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-surface py-1.5 ps-3 pe-1.5 shadow-lg rtl:translate-x-1/2" data-free-app="compare" role="region" aria-label={tx('المقارنة', 'Compare')}>
      <Columns3 className="size-4 shrink-0 text-muted" aria-hidden="true" />
      <span className="truncate text-[13px] font-medium tabular-nums">{tx(`${picks.length} من ${s.max}`, `${picks.length} of ${s.max}`)}</span>
      <LinkButton href={to('/compare')} size="sm" className="shrink-0 rounded-full">{tx('قارن', 'Compare')}</LinkButton>
    </div>
  );
}

function CellView({ c }: { c: Cell }) {
  const tx = useTx();
  const { l, lang } = useS();
  if (c.kind === 'price') return <span className="inline-flex flex-wrap items-baseline gap-1"><Money v={c.from} className="font-semibold" />{c.to > c.from && <>– <Money v={c.to} /></>}{c.compareAt && <s className="text-xs text-muted"><Money v={c.compareAt} /></s>}</span>;
  if (c.kind === 'stock') return <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cn('size-2 rounded-full', c.state === 'in' ? 'bg-emerald-500' : c.state === 'low' ? 'bg-amber-500' : 'bg-red-500')} />{c.state === 'in' ? tx('متوفر', 'In stock') : c.state === 'low' ? tx('كمية محدودة', 'Few left') : tx('نفد', 'Sold out')}</span>;
  if (c.kind === 'bool') return <span>{c.value === null ? '—' : c.value ? tx('نعم', 'Yes') : tx('لا', 'No')}</span>;
  if (c.kind === 'list') return <span>{c.values.length ? c.values.map((v) => (c.of === 'colors' ? l(colorInfo(v).name) : sizeLabel(v, lang))).join(lang === 'ar' ? '، ' : ', ') : '—'}</span>;
  return <span>{c.value ? l(c.value) : '—'}</span>;
}

/** /store/compare */
export function ComparePage() {
  const tx = useTx();
  const { l } = useS();
  const s = useCompare();
  const picks = usePicks();
  useEffect(() => { if (s && picks.length) countShown('compare', `cmp:page:${picks.map((p) => p.id).join(',')}`); }, [s, picks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <div className={cn(WRAP, 'py-16')}><EmptyState as="h1" title={tx('المقارنة غير متاحة في هذا المتجر', 'Compare isn’t available in this store')} action={<LinkButton href={to('/c/all')}>{tx('تصفّح المنتجات', 'Browse products')}</LinkButton>} /></div>;
  if (!picks.length) return <div className={cn(WRAP, 'py-16')}><EmptyState as="h1" icon={<Columns3 className="size-6" aria-hidden="true" />} title={tx('لم تختر منتجات للمقارنة', 'No products to compare yet')} action={<LinkButton href={to('/c/all')}>{tx('تصفّح المنتجات', 'Browse products')}</LinkButton>}>{tx(`اضغط «قارن» على حتى ${s.max} منتجات.`, `Tap “Compare” on up to ${s.max} products.`)}</EmptyState></div>;
  const rows = compareTable(picks, s);
  const remove = (id: string) => compareStore.set((x) => x.filter((y) => y !== id));
  return (
    <div className={cn(WRAP, 'py-6 sm:py-10')} data-free-app="compare">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className={H1}>{tx('مقارنة المنتجات', 'Compare products')}</h1>
        <div className="flex items-center gap-3">
          {picks.length < s.max && <a href={to('/c/all')} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300"><Plus className="size-4" aria-hidden="true" />{tx('أضف منتجًا', 'Add a product')}</a>}
          <Button size="sm" variant="ghost" onClick={() => { compareStore.set([]); bump('compare', 'clear'); }}>{tx('امسح الكل', 'Clear all')}</Button>
        </div>
      </header>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[480px] table-fixed border-separate border-spacing-0 text-sm">
          <caption className="sr-only">{tx('مقارنة المنتجات المختارة', 'The chosen products side by side')}</caption>
          <colgroup><col className="w-28 sm:w-40" />{picks.map((p) => <col key={p.id} />)}</colgroup>
          <thead>
            <tr>
              <td />
              {picks.map((p) => (
                <th key={p.id} scope="col" className="px-2 pb-4 align-top text-start font-normal">
                  <div className="relative">
                    <a href={to(`/p/${p.id}`)} className="block"><ProductPhoto p={p} variant="thumb" className="rounded-xl" /></a>
                    <button type="button" onClick={() => remove(p.id)} aria-label={tx(`أزل ${l(p.name)}`, `Remove ${l(p.name)}`)} className="absolute top-1.5 end-1.5 grid size-8 place-items-center rounded-full bg-surface/90 text-fg hover:bg-surface"><X className="size-4" aria-hidden="true" /></button>
                  </div>
                  <a href={to(`/p/${p.id}`)} className="mt-2 line-clamp-2 block font-medium hover:underline">{l(p.name)}</a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="border-t border-border py-3 pe-3 text-start align-top text-[13px] font-semibold text-muted">{l(r.label)}</th>
                {r.cells.map((c, i) => <td key={picks[i].id} className={cn('border-t border-border px-2 py-3 align-top', !r.same && 'text-fg')}><CellView c={c} /></td>)}
              </tr>
            ))}
            <tr>
              <td />
              {picks.map((p) => <td key={p.id} className="border-t border-border px-2 pt-4"><LinkButton href={to(`/p/${p.id}`)} size="sm" variant="secondary" className="w-full">{tx('اعرض المنتج', 'View product')}</LinkButton></td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
