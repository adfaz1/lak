// «شاحن»: phone accessories and gadgets, bought fast. Compact horizontal tiles with «Add» under the photo, a
// «For device…» picker read from the products' own options and compatibility field (it filters listings and marks
// what fits), the chosen device in the header, and «Build your kit» to add several real products at once.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus, Smartphone, X, Zap } from 'lucide-react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps, type ProductGridProps, type SectionProps, type ThemeKit } from '../contract';
import meta from './meta';
import { bundleOf, compatIndex, devicesOf, fits, type Device, type Product } from './compat';
import { setDevice, useDevice } from './device-state';

const H2 = 'font-[family-name:var(--sf-font-heading)] text-[length:var(--sf-h2-sm)] font-bold text-fg sm:text-[length:var(--sf-h2)]';

/* ───────────── Header ───────────── */

function DevicePill({ kit, className }: { kit: ThemeKit; className?: string }) {
  const d = useDevice();
  if (!d) return null;
  return (
    <span className={kit.ui.cn('inline-flex h-9 min-w-0 items-center gap-1 rounded-full border border-brand-600/40 bg-brand-600/10 ps-3 text-[13px] font-semibold text-brand-800 dark:text-brand-200', className)} data-sh-device>
      <Smartphone className="size-4 shrink-0" aria-hidden="true" />
      <a href={kit.href.all()} className="truncate hover:underline">{kit.tx('لجهاز', 'For')} <bdi>{kit.l(d.label)}</bdi></a>
      <button type="button" onClick={() => setDevice(null)} aria-label={kit.tx('امسح الجهاز المختار', 'Clear the chosen device')} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-brand-600/15"><X className="size-4" aria-hidden="true" /></button>
    </span>
  );
}

function ChargeHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface" data-theme-header="shahin">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 md:gap-4')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className="flex min-w-0 shrink items-center gap-2 font-[family-name:var(--sf-font-heading)] text-xl font-bold text-fg sm:text-2xl">
          {!parts.logoSrc && <span aria-hidden="true" className="grid size-8 shrink-0 -skew-x-6 place-items-center rounded-lg bg-brand-600 text-white"><Zap className="size-[18px] fill-current" /></span>}
          <span className="truncate">{parts.logo}</span>
        </a>
        <div className="hidden min-w-0 max-w-lg flex-1 md:block [&_form]:w-full [&_input]:h-11 [&_input]:w-full [&_input]:border-2 [&_input]:bg-surface-2">{parts.search}</div>
        <span className="hidden min-w-0 lg:block"><DevicePill kit={kit} className="max-w-[220px]" /></span>
        <div className="ms-auto flex items-center gap-0.5">
          <span className="md:hidden">{parts.searchLink}</span>
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          <span className="rounded-xl bg-brand-600/10">{parts.bag}</span>
        </div>
      </div>
      <nav aria-label={kit.t.cats} className="border-t border-border">
        <ul className={cn(wrap, 'scrollbar-thin flex h-12 items-center gap-2 overflow-x-auto')}>
          <li className="shrink-0 lg:hidden empty:hidden"><DevicePill kit={kit} className="max-w-[200px]" /></li>
          {parts.nav.map((n) => (
            <li key={n.id} className="shrink-0">
              <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                className={cn('inline-flex h-8 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors', n.current ? 'border-fg bg-fg text-bg' : 'border-border text-muted hover:border-fg/40 hover:text-fg')}>{n.label}</a>
            </li>
          ))}
        </ul>
      </nav>
      {parts.drawer}
    </header>
  );
}

/* ───────────── Card: a compact horizontal tile ───────────── */

function AddButton({ kit, p, className }: { kit: ThemeKit; p: Product; className?: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = window.setTimeout(() => setDone(false), 1600); return () => window.clearTimeout(t); }, [done]);
  const { cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const btn = 'inline-flex h-10 w-full items-center justify-center gap-1 rounded-[var(--sf-radius-btn)] text-[13px] font-bold transition-colors';
  if (out) return <span className={cn(btn, 'border border-dashed border-border text-muted', className)}>{kit.t.soldOut}</span>;
  if (!kit.canOrder) return <a href={kit.href.product(p.id)} className={cn(btn, 'border border-border text-fg hover:bg-surface-2', className)} aria-label={`${kit.t.viewAll}: ${name}`}>{kit.tx('التفاصيل', 'Details')}</a>;
  if (!kit.quickAdd(p)) return <a href={kit.href.product(p.id)} aria-label={`${kit.tx('اختر الخيارات', 'Choose options')}: ${name}`} className={cn(btn, 'border-2 border-brand-600 text-brand-700 hover:bg-brand-600 hover:text-white dark:text-brand-300', className)}>{kit.tx('اختر', 'Choose')}</a>;
  return (
    <button type="button" aria-label={`${kit.t.add}: ${name}`} onClick={() => { if (kit.addToBag(p) === 'added') setDone(true); }}
      className={cn(btn, 'bg-brand-600 text-white hover:bg-brand-700', className)}>
      {done ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}<span aria-live="polite">{done ? kit.tx('أُضيف', 'Added') : kit.tx('أضف', 'Add')}</span>
    </button>
  );
}

function FitLine({ kit, p }: { kit: ThemeKit; p: Product }) {
  const d = useDevice();
  const list = devicesOf(p);
  if (d && list.some((x) => x.key === d.key)) return <span className="mt-1 flex items-center gap-1 text-[12px] font-bold text-emerald-700 dark:text-emerald-300"><Check className="size-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{kit.tx('يناسب', 'Fits')} <bdi>{kit.l(d.label)}</bdi></span></span>;
  if (!list.length) return null;
  return <span className="mt-1 block truncate text-[12px] text-muted">{kit.tx('متوافق مع: ', 'Works with: ')}<bdi>{list.slice(0, 3).map((x) => kit.l(x.label)).join(kit.lang === 'ar' ? '، ' : ', ')}</bdi></span>;
}

function TileCard({ kit, product: p, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const pct = kit.discountPct(p);
  return (
    <article data-card="shahin" className="group relative flex h-full gap-3 rounded-[var(--sf-radius-card)] border border-border bg-surface p-2.5 motion-safe:transition-shadow hover:shadow-[0_0_0_1.5px_var(--color-brand-600)]">
      <div className="flex w-[104px] shrink-0 flex-col gap-2 sm:w-[112px]">
        <a href={kit.href.product(p.id)} className="relative block" tabIndex={-1} aria-hidden="true">
          <Photo p={p} eager={eager} className={cn('aspect-square', out && 'opacity-60 grayscale')} />
          {!out && pct ? <span className="absolute top-1.5 start-1.5 rounded-md bg-red-700 px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">−{pct}%</span>
            : <Badge p={p} className="absolute top-1.5 start-1.5 !px-2 !py-0.5 !text-[10px]" />}
        </a>
        <AddButton kit={kit} p={p} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col pe-10 pt-0.5">
        <span className="truncate text-[11px] font-semibold text-muted">{p.x?.brand ? kit.l(p.x.brand.name) : kit.l(p.catName)}</span>
        <a href={kit.href.product(p.id)} className="mt-0.5 line-clamp-2 text-[14px] font-semibold leading-snug text-fg hover:text-brand-700 dark:hover:text-brand-300">{kit.l(p.name)}</a>
        <FitLine kit={kit} p={p} />
        <Stars productId={p.id} className="mt-1" />
        <div className="mt-auto pt-2">
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="flex-wrap text-[16px] font-bold" />
        </div>
      </div>
      <WishButton p={p} className="absolute top-1.5 end-1.5 size-10" />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Grid with the «For device…» filter (listings) ───────────── */

function DeviceChips({ kit, devices, total, onPick, activeKey }: { kit: ThemeKit; devices: Device[]; total?: number; onPick?: (d: Device | null) => void; activeKey?: string }) {
  const picked = useDevice();
  const cur = activeKey ? { key: activeKey } : picked;
  const { cn } = kit.ui;
  const chip = (on: boolean) => cn('inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition-colors',
    on ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg hover:border-brand-600/60');
  const choose = (d: Device | null) => { setDevice(d && { key: d.key, label: d.label }); onPick?.(d); };
  return (
    <div role="group" aria-label={kit.tx('لجهاز', 'For device')} className="scrollbar-thin -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
      {total !== undefined && <button type="button" aria-pressed={!cur} onClick={() => choose(null)} className={chip(!cur)}>{kit.tx('كل الأجهزة', 'All devices')}</button>}
      {devices.map((d) => {
        const on = cur?.key === d.key;
        return (
          <button key={d.key} type="button" aria-pressed={on} onClick={() => choose(on && total !== undefined ? null : d)} className={chip(on)}>
            <Smartphone className="size-4" aria-hidden="true" /><bdi>{kit.l(d.label)}</bdi><span className={cn('text-[11px] tabular-nums', on ? 'text-white/85' : 'text-muted')}>{d.ids.length}</span>
          </button>
        );
      })}
    </div>
  );
}

function FitGrid({ kit, products, listing, Card, context }: ProductGridProps) {
  const cur = useDevice();
  const devices = useMemo(() => (context === 'listing' ? compatIndex(products) : []), [products, context]);
  const active = context === 'listing' && cur && devices.some((d) => d.key === cur.key) ? cur : null;
  const shown = active ? products.filter((p) => fits(p, active.key)) : products;
  const layout = listing.layout;
  const fit = (n?: number) => (n && context !== 'listing' ? Math.min(n, Math.max(shown.length, 1)) : n);
  const c = listing.columns;
  const c0 = c.base, c1 = fit(c.sm) ?? c0, c2 = fit(c.md) ?? c1, c3 = fit(c.lg) ?? c2, c4 = fit(c.xl) ?? c3;
  return (
    <>
      {devices.length > 0 && (
        <div className="mb-5 rounded-[var(--sf-radius-card)] border border-border bg-surface p-3 sm:p-4" data-sh-fit>
          <p className="mb-2.5 flex items-center gap-2 text-[13px] font-bold text-fg"><Smartphone className="size-4 text-brand-700 dark:text-brand-300" aria-hidden="true" />{kit.tx('لجهاز…', 'For device…')}</p>
          <DeviceChips kit={kit} devices={devices} total={products.length} />
          {active && <p role="status" className="mt-2.5 text-[13px] text-muted">{kit.tx(`يعرض ${shown.length} من ${products.length} يناسب ${active.label.ar}`, `Showing ${shown.length} of ${products.length} that fit ${active.label.en}`)}</p>}
        </div>
      )}
      <ul data-sf-grid={layout === 'masonry' ? 'grid' : layout} style={{ '--c0': c0, '--c1': c1, '--c2': c2, '--c3': c3, '--c4': c4 } as never}>
        {shown.map((p, i) => <li key={p.id} className="min-w-0"><Card kit={kit} product={p} layout={layout} index={i} eager={i < 2 && context === 'home'} /></li>)}
      </ul>
    </>
  );
}

/* ───────────── Hero ───────────── */

function QuickHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const feat = home.featured(4);
  const tiles = feat.length ? feat : products.slice(0, 4);
  const devices = compatIndex(products).slice(0, 6);
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const go = () => { window.location.hash = kit.href.all().replace(/^#/, ''); };
  return (
    <section aria-labelledby={headingId} className="relative overflow-hidden border-b border-border bg-surface-2" data-theme-section="shahin-hero">
      <span aria-hidden="true" className="sh-bolt pointer-events-none absolute inset-y-0 end-0 w-1/2" />
      <div className={cn(wrap, 'relative grid items-center gap-6 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12')}>
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[13px] font-bold text-brand-700 dark:text-brand-300"><Zap className="size-4 fill-current" aria-hidden="true" />{home.storeName}</p>
          <h1 id={headingId} dir="auto" className="mt-2 line-clamp-3 font-[family-name:var(--sf-font-heading)] text-[30px] font-bold leading-[1.15] text-fg sm:text-[44px]">{title}</h1>
          <p dir="auto" className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted max-sm:line-clamp-3">{section.body || home.about}</p>
          <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="mt-5 inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-sm font-bold text-white hover:bg-brand-700">
            {kit.tx('تسوّق الآن', 'Shop now')}<Arrow className="size-4" aria-hidden="true" />
          </a>
          {devices.length > 0 && (
            <div className="mt-6">
              <p className="mb-2 text-[13px] font-bold text-fg">{kit.tx('اختر جهازك:', 'Pick your device:')}</p>
              <DeviceChips kit={kit} devices={devices} onPick={go} />
            </div>
          )}
        </div>
        {tiles.length > 0 && (
          <ul className={cn('grid gap-2.5 sm:gap-3', tiles.length > 1 ? 'grid-cols-2' : 'grid-cols-1 max-w-sm')}>
            {tiles.map((p, i) => (
              <li key={p.id} className="min-w-0">
                <a href={kit.href.product(p.id)} className="group block rounded-[var(--sf-radius-card)] border border-border bg-surface p-2 hover:border-brand-600/60">
                  <Photo p={p} eager={i < 2} className="aspect-[4/3] sm:aspect-[5/4]" />
                  <span className="mt-2 flex items-center justify-between gap-2 px-1">
                    <span className="truncate text-[13px] font-semibold text-fg">{kit.l(p.name)}</span>
                    <Price v={kit.fromPrice(p)} from={kit.hasRange(p)} className="shrink-0 text-[13px] font-bold" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ───────────── «For device…» section ───────────── */

function Compat({ kit, title, headingId, products }: SectionProps) {
  const devices = useMemo(() => compatIndex(products), [products]);
  const cur = useDevice();
  if (!devices.length) return null;
  const active = devices.find((d) => d.key === cur?.key) ?? devices[0];
  const list = products.filter((p) => active.ids.includes(p.id)).slice(0, 8);
  const { cn, wrap } = kit.ui;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="shahin-compat">
      <div className="rounded-[calc(var(--sf-radius-card)+4px)] border border-border bg-surface p-4 sm:p-6">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 id={headingId} className={H2}>{title}</h2>
          <a href={kit.href.all()} className="shrink-0 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}</a>
        </div>
        <DeviceChips kit={kit} devices={devices} activeKey={active.key} />
        <p className="mt-4 mb-3 text-[13px] text-muted" role="status">{kit.tx(`${active.ids.length} منتج يناسب ${active.label.ar}`, `${active.ids.length} product${active.ids.length === 1 ? '' : 's'} fit ${active.label.en}`)}</p>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {list.map((p, i) => <li key={p.id} className="min-w-0"><TileCard kit={kit} product={p} layout="grid" index={i} /></li>)}
        </ul>
      </div>
    </section>
  );
}

/* ───────────── «Build your kit» ───────────── */

function Bundle({ kit, section, title, headingId, home }: SectionProps) {
  const pool = (section.source ? home.productsFor(section.source) : home.featured(12)).filter((p) => !kit.soldOut(p)).slice(0, 6);
  const [picked, setPicked] = useState<string[]>([]);
  const [addedN, setAddedN] = useState(0);
  const { cn, wrap, Photo, Price } = kit.ui;
  const can = (p: Product) => kit.quickAdd(p) && kit.canOrder;
  const { items, total } = bundleOf(pool, picked, can, kit.fromPrice);
  if (pool.filter((p) => kit.quickAdd(p)).length < 2) return null;
  const toggle = (id: string) => { setAddedN(0); setPicked((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id])); };
  const addAll = () => { let n = 0; for (const p of items) if (kit.addToBag(p) === 'added') n++; setAddedN(n); setPicked([]); };
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="shahin-bundle">
      <h2 id={headingId} className={cn(H2, 'mb-1')}>{title}</h2>
      <p className="mb-4 text-[14px] text-muted">{kit.tx('اختر ما تحتاجه وأضفه للسلة مرة وحدة.', 'Tick what you need and add it all at once.')}</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {pool.map((p) => {
            const ok = kit.quickAdd(p);
            const on = picked.includes(p.id);
            const name = kit.l(p.name);
            return (
              <li key={p.id} className="min-w-0">
                {ok ? (
                  <label className={cn('flex h-full cursor-pointer flex-col gap-2 rounded-[var(--sf-radius-card)] border-2 bg-surface p-2 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500', on ? 'border-brand-600' : 'border-border hover:border-brand-600/50')}>
                    <span className="relative block">
                      <Photo p={p} className="aspect-square" />
                      <span aria-hidden="true" className={cn('absolute top-1.5 end-1.5 grid size-7 place-items-center rounded-md border-2', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface')}>{on && <Check className="size-4" />}</span>
                    </span>
                    <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(p.id)} aria-label={name} />
                    <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-fg">{name}</span>
                    <Price v={kit.fromPrice(p)} compareAt={p.compareAt} className="mt-auto text-[14px] font-bold" />
                  </label>
                ) : (
                  <a href={kit.href.product(p.id)} className="flex h-full flex-col gap-2 rounded-[var(--sf-radius-card)] border-2 border-dashed border-border bg-surface p-2 hover:border-brand-600/50">
                    <Photo p={p} className="aspect-square" />
                    <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-fg">{name}</span>
                    <span className="mt-auto text-[12px] font-semibold text-brand-700 dark:text-brand-300">{kit.tx('له خيارات، اختر من صفحته', 'Has options, choose on its page')}</span>
                  </a>
                )}
              </li>
            );
          })}
        </ul>
        <div className="h-fit rounded-[var(--sf-radius-card)] border border-border bg-surface p-4 lg:sticky lg:top-32">
          <p className="text-[13px] font-semibold text-muted">{kit.tx('طقمك', 'Your kit')}</p>
          <p className="mt-1 font-[family-name:var(--sf-font-heading)] text-2xl font-bold text-fg tabular-nums">{kit.money(total)}</p>
          <p className="text-[12px] text-muted">{kit.tx(`${items.length} منتج · المجموع بأسعارها الحالية`, `${items.length} item${items.length === 1 ? '' : 's'} · total at current prices`)}</p>
          <button type="button" onClick={addAll} disabled={!items.length || !kit.canOrder}
            className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 text-sm font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted">
            <Plus className="size-4" aria-hidden="true" />{items.length ? kit.tx(`أضف ${items.length} للسلة`, `Add ${items.length} to bag`) : kit.tx('اختر منتجين أو أكثر', 'Pick two or more')}
          </button>
          {!kit.canOrder && <p className="mt-2 text-[12px] text-muted">{kit.tx('الطلب متوقف مؤقتًا في المتجر.', 'Ordering is paused in this store.')}</p>}
          {addedN > 0 && <p role="status" className="mt-2 flex items-center gap-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-300"><Check className="size-4" aria-hidden="true" />{kit.tx(`أُضيف ${addedN} للسلة`, `${addedN} added to bag`)} · <a href={kit.href.cart()} className="underline underline-offset-4">{kit.t.viewBag}</a></p>}
        </div>
      </div>
    </section>
  );
}

/** Categories as a quick row of pills with a small photo and the real count. */
function CategoryPills({ kit, title, headingId, categories, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="shahin-categories">
      <h2 id={headingId} className={cn(H2, 'mb-4')}>{title}</h2>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="min-w-0">
              <a href={kit.href.category(c.id)} className="group flex h-16 items-center gap-2.5 rounded-full border border-border bg-surface p-1.5 pe-4 hover:border-brand-600/60">
                {p ? <Photo p={p} variant="thumb" className="!size-12 shrink-0 !rounded-full" /> : <span aria-hidden="true" className="size-12 shrink-0 rounded-full bg-surface-2" />}
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-bold text-fg group-hover:text-brand-700 dark:group-hover:text-brand-300">{kit.l(c.name)}</span>
                  <span className="block text-[12px] text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default defineTheme(meta, {
  Header: ChargeHeader,
  Hero: QuickHero,
  ProductCard: TileCard,
  ProductGrid: FitGrid,
  sections: { compat: Compat, bundle: Bundle, categories: CategoryPills },
  css: (S) => [
    `${S} .sh-bolt{background:repeating-linear-gradient(115deg,transparent 0 22px,color-mix(in oklab,var(--color-brand-600) 7%,transparent) 22px 30px);mask-image:linear-gradient(to left,#000,transparent);-webkit-mask-image:linear-gradient(to left,#000,transparent)}`,
    `${S}[dir=rtl] .sh-bolt{mask-image:linear-gradient(to right,#000,transparent);-webkit-mask-image:linear-gradient(to right,#000,transparent)}`,
    `${S} [data-card=shahin] a:focus-visible,${S} [data-card=shahin] button:focus-visible,${S} [data-sh-device] :focus-visible{outline:2px solid var(--color-brand-500);outline-offset:2px}`,
    `${S} [data-sf-grid]>li>[data-card=shahin]{min-height:100%}`,
  ].join(''),
});
