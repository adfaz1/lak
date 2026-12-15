// «مائدة»: a sweets, dates and home-kitchen store laid out like a menu. Rows with the name and price on one line and a
// − / + quantity with «Add» in the row, «All products» under category headings, delivery times in the header and at the
// top of the product page, occasion boxes and the merchant's own delivery words on the homepage.
import { ArrowLeft, ArrowRight, Clock, Minus, Plus, ShoppingBag, Truck } from 'lucide-react';
import { useState } from 'react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps, type ProductGridProps, type SectionProps, type ThemeKit } from '../contract';
import { boxProducts, clampQty, maxQty, menuGroups, minQty, shouldGroup } from './menu';
import meta from './meta';

type Product = ProductCardProps['product'];
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';

/** The delivery-times link (the store's shipping policy page). */
function DeliveryLink({ kit, compact }: { kit: ThemeKit; compact?: boolean }) {
  const label = kit.tx('مواعيد التوصيل', 'Delivery times');
  return (
    <a href={kit.href.page('shipping')} aria-label={compact ? label : undefined}
      className={kit.ui.cn('inline-flex h-10 shrink-0 items-center gap-2 rounded-full text-[13px] font-semibold text-brand-800 transition-colors hover:bg-brand-600 hover:text-white dark:text-brand-200', focus,
        compact ? 'w-10 justify-center' : 'bg-brand-600/10 px-3.5 dark:bg-brand-300/10')}>
      <Clock className="size-[18px]" aria-hidden="true" />{!compact && label}
    </a>
  );
}

function TableHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur" data-theme-header="maida">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 sm:h-[76px]')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className={cn('min-w-0 truncate rounded-lg font-[family-name:var(--sf-font-heading)] text-[22px] font-bold text-fg sm:text-[28px]', focus)}>{parts.logo}</a>
        <nav aria-label={kit.t.cats} className="ms-6 hidden min-w-0 lg:block">
          <ul className="flex items-center gap-5">
            {parts.nav.map((n) => (
              <li key={n.id}>
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-10 items-center whitespace-nowrap border-b-2 text-[14px] font-semibold transition-colors', focus, n.current ? 'border-brand-600 text-fg' : 'border-transparent text-muted hover:text-fg')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-0.5">
          <span className="hidden sm:block"><DeliveryLink kit={kit} /></span>
          <span className="sm:hidden"><DeliveryLink kit={kit} compact /></span>
          {parts.searchLink}
          {parts.currency}
          <span className="hidden items-center md:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      {parts.drawer}
    </header>
  );
}

/** Menu cover: the title between ornament rules, then up to three product photos as round plates. */
function MenuCover({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const pic = home.image(section.image);
  const plates = [...(pic.product ? [pic.product] : []), ...home.featured(6), ...products].filter((p, i, a) => kit.hasPhoto(p.id) && a.findIndex((x) => x.id === p.id) === i).slice(0, 3);
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className="overflow-hidden bg-surface-2" data-theme-section="maida-cover">
      <div className={cn(wrap, 'py-12 text-center sm:py-16')}>
        <p className="flex items-center justify-center gap-3 text-[13px] font-semibold text-brand-800 dark:text-brand-200" aria-hidden="true">
          <span className="h-px w-10 bg-current opacity-60" /><span className="size-1.5 rotate-45 bg-current" /><span className="h-px w-10 bg-current opacity-60" />
        </p>
        <h1 id={headingId} className="mx-auto mt-4 max-w-3xl text-[36px] leading-[1.3] text-fg sm:text-[56px]" dir="auto">{title}</h1>
        {section.body && <p className="mx-auto mt-4 max-w-xl text-[16px] leading-relaxed text-muted" dir="auto">{section.body}</p>}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className={cn('inline-flex h-12 items-center gap-2 rounded-full bg-brand-600 px-7 text-[15px] font-bold text-white transition-colors hover:bg-brand-700', focus)}>
            {kit.t.all}<Arrow className="size-4" aria-hidden="true" />
          </a>
          <a href={kit.href.page('shipping')} className={cn('inline-flex h-12 items-center gap-2 rounded-full border border-fg/25 bg-surface px-6 text-[15px] font-semibold text-fg hover:border-fg/50', focus)}>
            <Truck className="size-4" aria-hidden="true" />{kit.tx('مواعيد التوصيل', 'Delivery times')}
          </a>
        </div>
        {pic.src ? (
          <img src={pic.src} alt="" className="mx-auto mt-10 aspect-[16/7] w-full max-w-4xl rounded-[var(--sf-radius-card)] object-cover" />
        ) : plates.length > 0 && (
          <ul className="mt-10 flex items-end justify-center gap-3 sm:gap-8">
            {plates.map((p, i) => (
              <li key={p.id} className={cn('min-w-0', plates.length === 3 && i === 1 ? 'w-[38%] max-w-[260px]' : 'w-[28%] max-w-[190px]')}>
                <a href={kit.href.product(p.id)} className={cn('group block rounded-full', focus)}>
                  <span className="block rounded-full bg-surface p-2 shadow-[var(--sf-shadow-card)] ring-1 ring-border sm:p-3">
                    <Photo p={p} variant="thumb" eager={i < 2} className="!rounded-full" />
                  </span>
                  <span className="mt-3 line-clamp-2 text-[13px] font-semibold leading-snug text-fg group-hover:underline sm:text-[14px]">{kit.l(p.name)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** − n + and «Add», for products that need no choice. */
function QtyAdd({ kit, p, name, wide, icon }: { kit: ThemeKit; p: Product; name: string; wide?: boolean; icon?: boolean }) {
  const { cn } = kit.ui;
  const min = minQty(p), max = Math.max(min, maxQty(p));
  const [n, setN] = useState(min);
  const btn = cn('grid size-10 place-items-center rounded-full text-fg transition-colors hover:bg-surface-2 disabled:opacity-40 disabled:hover:bg-transparent', focus);
  return (
    <div className={cn('flex items-center gap-2', wide && 'w-full justify-between')}>
      <div className="flex items-center rounded-full border border-border bg-surface" role="group" aria-label={kit.t.qtyFor(name)}>
        <button type="button" className={btn} aria-label={kit.t.dec} disabled={n <= min} onClick={() => setN((x) => clampQty(x - 1, min, max))}><Minus className="size-4" aria-hidden="true" /></button>
        <output className="w-6 text-center text-[15px] font-bold tabular-nums text-fg" aria-live="polite">{n}</output>
        <button type="button" className={btn} aria-label={kit.t.inc} disabled={n >= max} onClick={() => setN((x) => clampQty(x + 1, min, max))}><Plus className="size-4" aria-hidden="true" /></button>
      </div>
      <button type="button" aria-label={`${kit.t.add}: ${name}`} onClick={() => { if (kit.addToBag(p, n) === 'added') setN(min); }}
        className={cn('inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-brand-600 text-[13px] font-bold text-white transition-colors hover:bg-brand-700', focus, icon ? 'w-10 sm:w-auto sm:px-4' : 'px-4')}>
        <ShoppingBag className="size-4" aria-hidden="true" /><span className={icon ? 'max-sm:sr-only' : undefined}>{kit.tx('أضف', 'Add')}</span>
      </button>
    </div>
  );
}

/** What a row offers instead of − / +: choose options, sold out, or browse-only. */
function RowAction({ kit, p, name, wide, icon, quietOut }: { kit: ThemeKit; p: Product; name: string; wide?: boolean; icon?: boolean; quietOut?: boolean }) {
  const { cn } = kit.ui;
  const out = kit.soldOut(p);
  if (!out && kit.canOrder && kit.quickAdd(p)) return <QtyAdd kit={kit} p={p} name={name} wide={wide} icon={icon} />;
  if (out && quietOut) return null;
  if (out) return <span className="inline-flex h-10 items-center rounded-full bg-surface-2 px-4 text-[13px] font-semibold text-muted">{kit.t.soldOut}</span>;
  const choose = kit.tx('اختر الخيارات', 'Choose options');
  return (
    <a href={kit.href.product(p.id)} aria-label={`${choose}: ${name}`}
      className={cn('inline-flex h-10 items-center rounded-full border border-brand-600 px-4 text-[13px] font-bold text-brand-800 transition-colors hover:bg-brand-600 hover:text-white dark:text-brand-200', focus)}>{choose}</a>
  );
}

/** Menu row (list), or a small plate card (grid/masonry/rail, e.g. the wishlist). */
function MenuRow({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const blurb = kit.l(p.blurb);
  const opts = (p.options ?? []).map((o) => kit.l(o.name)).join(' · ');
  if (layout !== 'list') return (
    <article className="group relative flex h-full flex-col rounded-[var(--sf-radius-card)] bg-surface p-3 shadow-[var(--sf-shadow-card)] ring-1 ring-border" data-card="maida">
      <a href={kit.href.product(p.id)} className={cn('block rounded-[var(--sf-radius-image)]', focus)}>
        <span className="relative block">
          <Photo p={p} eager={eager} className={cn('aspect-square', out && 'opacity-60')} />
          <Badge p={p} className="absolute top-2 start-2" />
        </span>
        <span className="mt-3 line-clamp-2 font-[family-name:var(--sf-font-heading)] text-[16px] font-bold leading-snug text-fg">{name}</span>
      </a>
      <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="mt-1 text-[15px]" />
      <span className="min-h-3 flex-1" aria-hidden="true" />
      <RowAction kit={kit} p={p} name={name} wide />
      <WishButton p={p} className="absolute top-5 end-5 size-10" />
      <CardApps p={p} />
    </article>
  );
  return (
    <article className="group relative flex gap-3 border-b border-dashed border-border py-4 sm:gap-4" data-card="maida">
      <a href={kit.href.product(p.id)} tabIndex={-1} aria-hidden="true" className="relative block w-[84px] shrink-0 self-start sm:w-[104px]">
        <Photo p={p} eager={eager} variant="thumb" className={cn('!rounded-[var(--sf-radius-image)]', out && 'opacity-60')} />
      </a>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start gap-2">
          <a href={kit.href.product(p.id)} className={cn('line-clamp-2 min-w-0 rounded font-[family-name:var(--sf-font-heading)] text-[17px] font-bold leading-snug text-fg hover:underline hover:underline-offset-4', focus)}>{name}</a>
          <span aria-hidden="true" className="mt-[0.95em] hidden min-w-6 flex-1 border-b-2 border-dotted border-fg/25 sm:block" />
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="ms-auto shrink-0 flex-col !items-end !gap-0 text-end text-[15px] sm:ms-0" />
        </div>
        {blurb && <p className="line-clamp-2 text-[13px] leading-relaxed text-muted sm:line-clamp-1">{blurb}</p>}
        <div className="flex flex-wrap items-center gap-2 empty:hidden"><Badge p={p} /><Stars productId={p.id} />{opts && <span className="text-[12px] text-muted">{opts}</span>}</div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <RowAction kit={kit} p={p} name={name} quietOut />
          <WishButton p={p} className="ms-auto size-10 !bg-transparent hover:!bg-surface-2" />
        </div>
      </div>
      <CardApps p={p} />
    </article>
  );
}

/** «All products» as a menu: category headings when there are several, two columns of rows on wide screens. */
function MenuGrid({ kit, products, Card, context }: ProductGridProps) {
  const groups = menuGroups(products);
  const list = (ps: Product[], start: number) => (
    <ul className="grid gap-x-10 lg:grid-cols-2" data-maida-menu="">
      {ps.map((p, i) => <li key={p.id} className="min-w-0"><Card kit={kit} product={p} layout="list" index={start + i} eager={start + i < 2 && context === 'home'} /></li>)}
    </ul>
  );
  if (context !== 'listing' || !shouldGroup(groups, products.length)) return list(products, 0);
  let at = 0;
  return (
    <div className="space-y-10">
      {groups.map((g) => {
        const start = at; at += g.products.length;
        const id = `maida-g-${g.cat}`;
        return (
          <section key={g.cat} aria-labelledby={id}>
            <h2 id={id} className="flex items-center gap-3 font-[family-name:var(--sf-font-heading)] text-[22px] font-bold text-fg">
              <span className="shrink-0">{kit.l(g.name)}</span>
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
              <span className="shrink-0 text-[13px] font-normal text-muted tabular-nums">{kit.t.resultN(String(g.products.length))}</span>
            </h2>
            {list(g.products, start)}
          </section>
        );
      })}
    </div>
  );
}

/** Occasion boxes: products of the chosen category/collection as lidded gift boxes. */
function Boxes({ kit, section, title, headingId, home }: SectionProps) {
  const { cn, wrap, Photo, Price, Badge } = kit.ui;
  const items = boxProducts(home.productsFor(section.source), home.featured(4), 4);
  if (!items.length) return null;
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="maida-boxes">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] leading-snug text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          {section.body && <p className="mt-2 max-w-2xl text-[15px] text-muted" dir="auto">{section.body}</p>}
        </div>
        {section.link && <a href={kit.href.resolve(section.link)} className={cn('inline-flex h-10 items-center gap-1.5 text-sm font-bold text-brand-800 underline-offset-4 hover:underline dark:text-brand-200', focus)}>{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>}
      </div>
      <ul className={cn('grid grid-cols-2 gap-3 sm:gap-6', items.length >= 3 ? 'lg:grid-cols-4' : 'max-w-3xl')}>
        {items.map((p, i) => {
          const name = kit.l(p.name);
          return (
            <li key={p.id} className="min-w-0">
              <article className="relative flex h-full flex-col overflow-hidden rounded-[var(--sf-radius-card)] bg-surface shadow-[var(--sf-shadow-card)] ring-1 ring-border" data-maida-box="">
                <span aria-hidden="true" className="relative block h-3 bg-brand-600"><span className="absolute inset-y-0 inset-x-0 mx-auto w-6 bg-brand-800" /></span>
                <a href={kit.href.product(p.id)} className={cn('block p-2.5 pb-0 sm:p-3 sm:pb-0', focus)}>
                  <span className="relative block">
                    <Photo p={p} eager={i < 2} className={cn('aspect-square', kit.soldOut(p) && 'opacity-60')} />
                    <Badge p={p} className="absolute top-2 start-2" />
                  </span>
                  <span className="mt-3 line-clamp-2 font-[family-name:var(--sf-font-heading)] text-[16px] font-bold leading-snug text-fg">{name}</span>
                </a>
                <div className="flex flex-1 flex-col gap-2 p-2.5 pt-1 sm:p-3 sm:pt-1">
                  <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[15px]" />
                  <span className="flex-1" aria-hidden="true" />
                  <RowAction kit={kit} p={p} name={name} icon />
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Delivery: the merchant's own words (or the store's standard line) and a link to the shipping policy. */
function Delivery({ kit, section, title, headingId }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const lines = (section.body?.trim() || kit.t.vDeliveryD).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="maida-delivery">
      <div className="flex flex-col gap-5 rounded-[var(--sf-radius-card)] border-2 border-dashed border-brand-600/50 bg-surface p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-600 text-white"><Clock className="size-7" strokeWidth={1.75} /></span>
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] leading-snug text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          <ul className="mt-2 space-y-1">
            {lines.map((x, i) => <li key={i} className="text-[15px] leading-relaxed text-muted" dir="auto">{x}</li>)}
          </ul>
        </div>
        <a href={section.link ? kit.href.resolve(section.link) : kit.href.page('shipping')}
          className={cn('inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full border border-fg/25 px-5 text-[14px] font-bold text-fg hover:border-fg/50 sm:self-center', focus)}>
          <Truck className="size-4" aria-hidden="true" />{kit.t.pShipping}
        </a>
      </div>
    </section>
  );
}

/** Categories as menu tabs: a small round photo, the name and the real count, wrapping. */
function MenuTabs({ kit, title, headingId, categories, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  if (!categories.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="maida-tabs">
      <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] leading-snug text-fg sm:text-[length:var(--sf-h2)]">{title}</h2>
      <ul className="mt-5 flex flex-wrap gap-2.5 sm:gap-3">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="min-w-0 max-w-full">
              <a href={kit.href.category(c.id)} className={cn('flex h-14 min-w-0 items-center gap-3 rounded-full bg-surface pe-5 ps-1.5 shadow-[var(--sf-shadow-card)] ring-1 ring-border transition-colors hover:ring-brand-600', focus)}>
                <span className="block size-11 shrink-0">{p ? <Photo p={p} variant="thumb" className="!rounded-full" /> : <span className="block size-11 rounded-full bg-surface-2" aria-hidden="true" />}</span>
                <span className="truncate text-[15px] font-bold text-fg">{kit.l(c.name)}</span>
                <span className="shrink-0 text-[12px] text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default defineTheme(meta, {
  Header: TableHeader,
  Hero: MenuCover,
  ProductCard: MenuRow,
  ProductGrid: MenuGrid,
  sections: { boxes: Boxes, delivery: Delivery, categories: MenuTabs },
  // The delivery estimate on the product page (moved to the top by meta.product.order) gets the brand edge.
  css: (S) => `${S} section[aria-labelledby=sf-eta-h]{border:2px solid var(--color-brand-600);background:color-mix(in oklab,var(--color-brand-600) 6%,var(--surface))}`
    + `${S} [data-maida-menu]>li:last-child>article{border-bottom-color:transparent}@media (min-width:1024px){${S} [data-maida-menu]>li:nth-last-child(2):nth-child(odd)>article{border-bottom-color:transparent}}`,
});
