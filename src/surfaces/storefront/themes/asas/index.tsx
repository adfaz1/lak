// «أساس»: quiet and light. A compact header, rounded cards with a «+» quick add, filters in a drawer everywhere.
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps } from '../contract';
import meta from './meta';

function CompactHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur" data-theme-header="asas">
      <div className={cn(wrap, 'flex h-14 items-center gap-1 sm:h-16')}>
        <span className="-ms-2">{parts.menuButton}</span>
        <a href={kit.href.home()} className="ms-1 truncate text-lg font-bold tracking-tight text-fg sm:text-xl">{parts.logo}</a>
        <div className="ms-auto flex items-center gap-0.5">
          {parts.searchLink}
          {parts.currency}
          <span className="hidden items-center md:flex">{parts.darkToggle}{parts.account}</span>
          <span className="grid place-items-center rounded-full bg-surface-2">{parts.bag}</span>
        </div>
      </div>
      {parts.drawer}
    </header>
  );
}

function RoundCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const Go = kit.dir === 'rtl' ? ChevronLeft : ChevronRight;
  const list = layout === 'list';
  return (
    <article className={cn('group relative flex h-full gap-3 rounded-[var(--sf-radius-card)] bg-surface p-[var(--sf-pad)] shadow-[var(--sf-shadow-card)]', list ? 'flex-row' : 'flex-col')} data-card="asas">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 focus-visible:outline-none', list && 'flex flex-1 gap-3')}>
        <span className={cn('relative block', list && 'w-24 shrink-0')}>
          <Photo p={p} eager={eager} className={cn('aspect-square', out && 'opacity-70')} />
          <Badge p={p} className="absolute bottom-2 start-2" />
        </span>
        <span className={cn('block min-w-0', !list && 'mt-3')}>
          <span className="line-clamp-2 block text-[14px] font-semibold leading-snug text-fg">{name}</span>
          <Stars productId={p.id} className="mt-1" />
        </span>
      </a>
      <div className="mt-auto flex items-center justify-between gap-2">
        <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0 text-[15px]" />
        {quick ? (
          <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700"><Plus className="size-5" aria-hidden="true" /></button>
        ) : (
          <a href={kit.href.product(p.id)} aria-label={`${out ? kit.t.soldOut : kit.tx('اختر الخيارات', 'Choose options')}: ${name}`}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-border text-fg hover:bg-surface-2"><Go className="size-5" aria-hidden="true" /></a>
        )}
      </div>
      <WishButton p={p} className="absolute top-[calc(var(--sf-pad)+8px)] end-[calc(var(--sf-pad)+8px)] size-9" />
      <CardApps p={p} />
    </article>
  );
}

export default defineTheme(meta, { Header: CompactHeader, ProductCard: RoundCard });
