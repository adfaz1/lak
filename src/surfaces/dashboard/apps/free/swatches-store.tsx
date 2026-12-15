// Linked colour swatches in the online store (free app «swatches», only when installed and on). The product page shows
// the product's group as colour (or photo) swatches that link to the sibling products, the current one selected and
// sold-out ones crossed out; product cards can show small linked dots. Products no longer on sale drop out; a group
// with fewer than two left shows nothing. Swatch opens are counted for the merchant (this session).
import { useMemo } from 'react';
import { createStore } from '../../../../core/store';
import { cn } from '../../../../ds/ui';
import { inStock, type Product } from '../../../storefront/domain';
import { useCatalog } from '../../../storefront/data';
import { ProductPhoto, to, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { SWATCHES_DEFAULTS, parseHex, swatchesFor, type ShownSwatch, type SwatchSettings } from './swatches-model';

/** Swatch opens in this session: from → to product, where. */
export interface SwatchClick { from: string; to: string; where: 'product' | 'card'; at: number }
export const swatchClicksStore = createStore.key('dashboard.freeApps.swatches.clicks')<SwatchClick[]>(() => []);
const record = (c: Omit<SwatchClick, 'at'>) => swatchClicksStore.set((l) => [...l, { ...c, at: Date.now() }].slice(-1000));

export function useSwatchSettings(): SwatchSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'swatches') ? settingsOf(apps, 'swatches', SWATCHES_DEFAULTS) : null;
}

function useLive() {
  const products = useCatalog();
  return useMemo(() => ({ byId: new Map(products.map((p) => [p.id, p])), stock: new Map(products.map((p) => [p.id, { inStock: inStock(p) }])) }), [products]);
}

/** One swatch: a colour dot or the product's photo, crossed out when sold out. */
export function SwatchDot({ it, p, size }: { it: Pick<ShownSwatch, 'kind' | 'hex' | 'soldOut'>; p?: Product; size: number }) {
  return (
    <span className="relative grid place-items-center overflow-hidden rounded-full ring-1 ring-black/10 dark:ring-white/20" style={{ width: size, height: size }} aria-hidden="true">
      {it.kind === 'image' && p ? <ProductPhoto p={p} variant="thumb" className="absolute inset-0 size-full rounded-full" />
        : <span className="absolute inset-0" style={{ background: parseHex(it.hex) ?? '#b8b0a4' }} />}
      {it.soldOut && <span className="absolute h-[1.5px] w-[140%] -rotate-45 bg-fg/80 shadow-[0_0_0_1px_var(--surface)]" />}
    </span>
  );
}

/** Product page: the group's swatches as links (current selected). */
export function StoreLinkedSwatches({ p }: { p: Product }) {
  const s = useSwatchSettings();
  const { l, t, lang } = useS();
  const live = useLive();
  if (!s) return null;
  const g = swatchesFor(s, p.id, live.stock);
  if (!g) return null;
  const cur = g.items.find((x) => x.current)!;
  const name = (it: ShownSwatch) => (it.kind === 'color' ? (lang === 'en' && it.name.en.trim() ? it.name.en : it.name.ar) : l(live.byId.get(it.pid)!.name));
  return (
    <nav aria-labelledby={`sw-${g.group.id}`} data-free-app="swatches">
      <p id={`sw-${g.group.id}`} className="mb-3 text-sm font-semibold">{l(s.title)}<span className="font-normal text-muted"> · {name(cur)}</span></p>
      <ul className="flex flex-wrap gap-2.5">
        {g.items.map((it) => (
          <li key={it.pid}>
            <a href={to(`/p/${it.pid}`)} aria-current={it.current ? 'page' : undefined} title={name(it)}
              onClick={() => { if (!it.current) record({ from: p.id, to: it.pid, where: 'product' }); }}
              className={cn('grid size-11 place-items-center rounded-full transition-shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
                it.current ? 'ring-2 ring-fg' : 'ring-1 ring-border hover:ring-fg/50')}>
              <SwatchDot it={it} p={live.byId.get(it.pid)} size={32} />
              <span className="sr-only">{name(it)}{it.soldOut ? ` – ${t.soldOut}` : ''}{it.current ? (lang === 'ar' ? ' (المعروض الآن)' : ' (shown now)') : ''}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Product card: small linked dots under the card (outside its main link). */
export function StoreCardSwatches({ p }: { p: Product }) {
  const s = useSwatchSettings();
  const { l, lang, t } = useS();
  const live = useLive();
  if (!s?.onCards) return null;
  const g = swatchesFor(s, p.id, live.stock);
  if (!g) return null;
  const shown = g.items.slice(0, 5);
  const more = g.items.length - shown.length;
  const name = (it: ShownSwatch) => (it.kind === 'color' ? (lang === 'en' && it.name.en.trim() ? it.name.en : it.name.ar) : l(live.byId.get(it.pid)!.name));
  return (
    <ul className="mt-1 flex flex-wrap items-center gap-0.5 px-0.5" aria-label={l(s.title)} data-free-app="swatches">
      {shown.map((it) => (
        <li key={it.pid}>
          <a href={to(`/p/${it.pid}`)} aria-current={it.current ? 'page' : undefined} title={name(it)}
            onClick={() => { if (!it.current) record({ from: p.id, to: it.pid, where: 'card' }); }}
            className={cn('grid size-7 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500', it.current && 'ring-1 ring-fg')}>
            <SwatchDot it={it} p={live.byId.get(it.pid)} size={16} />
            <span className="sr-only">{name(it)}{it.soldOut ? ` – ${t.soldOut}` : ''}</span>
          </a>
        </li>
      ))}
      {more > 0 && <li className="ps-1 text-xs text-muted tabular-nums">+{more}</li>}
    </ul>
  );
}
