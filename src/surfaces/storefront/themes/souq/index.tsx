// «سوق»: a dense, marketplace-style store. Wide search, a category row under the header, compact cards with a
// direct «Add» button, five products per row on large screens, and categories as a quick strip on the homepage.
import { ShoppingBag } from 'lucide-react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps, type SectionProps } from '../contract';
import meta from './meta';

function SouqHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 bg-surface shadow-[0_1px_0_var(--border)]" data-theme-header="souq">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 md:gap-4')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className="shrink-0 text-xl font-bold text-fg sm:text-2xl">{parts.logo}</a>
        <div className="hidden min-w-0 flex-1 md:block [&_form]:w-full [&_input]:h-11 [&_input]:w-full [&_input]:rounded-[var(--sf-radius-input)] [&_input]:bg-surface-2">{parts.search}</div>
        <div className="ms-auto flex items-center gap-0.5 md:ms-0">
          <span className="md:hidden">{parts.searchLink}</span>
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      <nav aria-label={kit.t.cats} className="bg-brand-700 text-white">
        <ul className={cn(wrap, 'scrollbar-thin flex h-11 items-center gap-1 overflow-x-auto')}>
          {parts.nav.map((n) => (
            <li key={n.id} className="shrink-0">
              <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                className={cn('inline-flex h-8 items-center whitespace-nowrap rounded-[var(--sf-radius-btn)] px-3 text-[13px] font-semibold transition-colors', n.current ? 'bg-white text-brand-800' : 'text-white/90 hover:bg-white/15')}>{n.label}</a>
            </li>
          ))}
        </ul>
      </nav>
      {parts.drawer}
    </header>
  );
}

function SouqCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const pct = kit.discountPct(p);
  const name = kit.l(p.name);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const list = layout === 'list';
  return (
    <article className={cn('group relative flex h-full rounded-[var(--sf-radius-card)] bg-surface p-2 shadow-[var(--sf-shadow-card)] transition-shadow hover:shadow-[0_0_0_1px_var(--color-brand-600)]', list ? 'flex-row gap-3' : 'flex-col')} data-card="souq">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 focus-visible:outline-none', list && 'flex flex-1 gap-3')}>
        <span className={cn('relative block', list && 'w-28 shrink-0')}>
          <Photo p={p} eager={eager} className={cn('aspect-square rounded-[var(--sf-radius-image)]', out && 'opacity-70')} />
          {!out && pct ? <span className="absolute top-2 start-2 rounded-[4px] bg-red-700 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums" aria-label={kit.tx(`خصم ${pct}%`, `${pct}% off`)}>−{pct}%</span>
            : <Badge p={p} className="absolute top-2 start-2" />}
        </span>
        <span className={cn('block min-w-0', !list && 'mt-2')}>
          <span className="line-clamp-2 block min-h-[2.7em] text-[13px] font-semibold leading-snug text-fg group-hover:text-brand-700 dark:group-hover:text-brand-300">{name}</span>
          <Stars productId={p.id} className="mt-1" />
        </span>
      </a>
      <div className={cn('mt-auto flex flex-col gap-2 pt-2', list && 'w-36 shrink-0 justify-end')}>
        <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[15px]" />
        {quick ? (
          <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--sf-radius-btn)] bg-brand-600 text-[13px] font-semibold text-white transition-colors hover:bg-brand-700">
            <ShoppingBag className="size-4" aria-hidden="true" />{kit.t.add}
          </button>
        ) : (
          <a href={kit.href.product(p.id)} aria-label={`${out ? kit.t.soldOut : kit.tx('اختر الخيارات', 'Choose options')}: ${name}`}
            className={cn('inline-flex h-9 items-center justify-center rounded-[var(--sf-radius-btn)] border text-[13px] font-semibold transition-colors', out ? 'border-border text-muted' : 'border-brand-600 text-brand-700 hover:bg-brand-600 hover:text-white dark:text-brand-300')}>
            {out ? kit.t.soldOut : kit.tx('اختر الخيارات', 'Choose options')}
          </a>
        )}
      </div>
      <WishButton p={p} className="absolute top-3 end-3 size-9" />
      <CardApps p={p} />
    </article>
  );
}

/** Categories as a quick strip of round tiles with real counts. */
function SouqCategories({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section,2.5rem)] sm:pt-[var(--sf-section-sm,3rem)]')} data-theme-section="souq-categories">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 id={headingId} className="text-[length:var(--sf-h2-sm,20px)] font-bold text-fg sm:text-[length:var(--sf-h2,24px)]">{title}</h2>
        <a href={kit.href.all()} className="shrink-0 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}</a>
      </div>
      <ul className="scrollbar-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 lg:grid-cols-6">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="w-28 shrink-0 sm:w-auto">
              <a href={kit.href.category(c.id)} className="group flex flex-col items-center gap-2 rounded-[var(--sf-radius-card)] bg-surface p-3 text-center shadow-[var(--sf-shadow-card)] hover:shadow-[0_0_0_1px_var(--color-brand-600)]">
                {p ? <Photo p={p} variant="thumb" className="size-20 !rounded-full" /> : <span className="size-20 rounded-full bg-surface-2" aria-hidden="true" />}
                <span className="line-clamp-1 text-[13px] font-semibold text-fg">{kit.l(c.name)}</span>
                <span className="text-xs text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default defineTheme(meta, {
  Header: SouqHeader,
  ProductCard: SouqCard,
  sections: { categories: SouqCategories },
});
