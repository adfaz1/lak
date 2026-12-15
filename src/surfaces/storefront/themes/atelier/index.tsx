// «أتيليه»: abayas and modest fashion as a season lookbook. A logo-first header with a quiet letter-spaced menu, a
// full-bleed cover of three product panels, tall cards with a closer second look and colour dots, a product page
// with the size chart next to the size picker, and «complete the look» from real products in other categories.
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Ruler, ZoomIn, ZoomOut } from 'lucide-react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import { dots, lookPieces, sameSize, sizeFromHash } from './look';
import meta from './meta';

const HEAD = 'font-[family-name:var(--sf-font-heading)]';
const EYEBROW = 'text-[11px] font-medium uppercase tracking-[0.28em] text-muted';
const arrowOf = (kit: ThemeKit) => (kit.dir === 'rtl' ? ArrowLeft : ArrowRight);

/* ───────────── Header: logo first, the menu as quiet letter-spaced words ───────────── */

function AtelierHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur" data-theme-header="atelier">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 lg:h-[76px] lg:gap-6')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className={cn(HEAD, 'min-w-0 max-w-[52vw] truncate text-[26px] font-semibold leading-tight text-fg lg:max-w-[22rem] lg:text-[32px]')}>{parts.logo}</a>
        <nav aria-label={kit.t.cats} className="hidden min-w-0 flex-1 lg:block">
          <ul className="flex items-center gap-x-7 overflow-hidden">
            {parts.nav.map((n) => (
              <li key={n.id} className="shrink-0">
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('at-nav inline-flex h-10 items-center text-[13px] font-medium tracking-[0.12em]', n.current ? 'text-fg' : 'text-muted hover:text-fg')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-0.5">
          {parts.searchLink}
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      {parts.drawer}
    </header>
  );
}

/* ───────────── Cover: three product panels edge to edge, the headline in a band beneath ───────────── */

function Triptych({ kit, section, title, headingId, home, products }: SectionProps) {
  const { Photo, Price, cn, wrap } = kit.ui;
  const pic = home.image(section.image);
  const withPhoto = home.featured(8).filter((p) => kit.hasPhoto(p.id));
  const lead = pic.product ?? withPhoto[0] ?? products[0];
  const rest = withPhoto.filter((p) => p.id !== lead?.id).slice(0, 2);
  const panels = pic.src ? rest : [lead, ...rest].filter(Boolean);
  const count = panels.length + (pic.src ? 1 : 0);
  const Arrow = arrowOf(kit);
  const tall = 'h-[min(62svh,520px)] sm:h-[min(80vh,760px)]';
  return (
    <section aria-labelledby={headingId} data-theme-section="atelier-cover">
      <div className={cn('grid gap-[3px]', count >= 3 ? 'grid-cols-2 sm:grid-cols-3' : count === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
        {pic.src && <img src={pic.src} alt="" className={cn('w-full object-cover', count >= 3 && 'col-span-2 sm:col-span-1', tall)} />}
        {panels.map((p, i) => p && (
          <a key={p.id} href={kit.href.product(p.id)} className={cn('group relative block overflow-hidden focus-visible:outline-offset-[-4px]', count >= 3 && i === 0 && !pic.src && 'col-span-2 sm:col-span-1')}>
            <Photo p={p} eager variant="hero" className={cn('!aspect-auto w-full !rounded-none', count >= 3 && (i > 0 || pic.src) ? 'h-[min(34svh,300px)] sm:h-[min(80vh,760px)]' : tall)} />
            <span className={cn('absolute inset-x-0 bottom-0 items-end justify-between gap-3 bg-gradient-to-t from-black/70 to-transparent p-4 pt-16 text-white', count >= 3 && (i > 0 || pic.src) ? 'hidden sm:flex' : 'flex')}>
              <span className="line-clamp-1 text-[13px] font-medium tracking-wide">{kit.l(p.name)}</span>
              <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="shrink-0 text-[13px] [&_*]:!text-white" />
            </span>
          </a>
        ))}
      </div>
      <div className={cn(wrap, 'grid gap-6 pt-8 sm:py-14 md:grid-cols-[minmax(0,1fr)_auto] md:items-end')}>
        <div className="min-w-0">
          <p className={EYEBROW}>{home.storeName}</p>
          <h1 id={headingId} className="mt-3 max-w-4xl text-[clamp(34px,5.2vw,76px)] leading-[1.1] text-fg [overflow-wrap:anywhere]" dir="auto">{title}</h1>
          {section.body && <p className="mt-4 max-w-xl leading-relaxed text-muted" dir="auto">{section.body}</p>}
        </div>
        <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="inline-flex h-12 items-center justify-center gap-3 border border-fg px-8 text-sm font-medium tracking-[0.14em] text-fg transition-colors hover:bg-fg hover:text-bg">
          {kit.t.heroCta}<Arrow className="size-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

/* ───────────── Card: tall picture, a closer second look, colour dots ───────────── */

function AtelierCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, cn } = kit.ui;
  const [armed, setArmed] = useState(false);
  const [peek, setPeek] = useState(false);
  const out = kit.soldOut(p);
  const photo = kit.hasPhoto(p.id);
  const name = kit.l(p.name);
  const colors = kit.colors(p);
  const { shown, more } = dots(colors, 4);
  const list = layout === 'list';
  return (
    <article className={cn('group relative', list && 'flex items-start gap-4')} data-card="atelier" onPointerEnter={() => setArmed(true)}>
      <div className={cn('relative', list ? 'w-32 shrink-0 sm:w-40' : 'w-full')}>
        <a href={kit.href.product(p.id)} onFocus={() => setArmed(true)} className="block focus-visible:outline-none">
          <span className="relative block overflow-hidden bg-surface-2">
            <Photo p={p} eager={eager} className={cn('!aspect-[2/3] !rounded-none', out && 'opacity-70 grayscale-[.5]')} />
            {photo && armed && (
              <span aria-hidden="true" data-at-detail="" className={cn('pointer-events-none absolute inset-0 opacity-0 motion-safe:transition-opacity motion-safe:duration-500 [@media(hover:hover)]:group-hover:opacity-100', peek && '!opacity-100')}>
                <Photo p={p} className="!aspect-auto size-full !rounded-none" />
              </span>
            )}
            <Badge p={p} className="absolute top-3 start-3 !rounded-none uppercase tracking-wider" />
          </span>
        </a>
        {photo && !list && (
          <button type="button" aria-pressed={peek} onClick={() => { setArmed(true); setPeek((v) => !v); }}
            aria-label={kit.tx(`نظرة عن قرب: ${name}`, `Close-up: ${name}`)}
            className="absolute bottom-2 end-2 grid size-10 place-items-center rounded-full bg-surface/90 text-fg backdrop-blur transition-opacity hover:bg-surface focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100">
            {peek ? <ZoomOut className="size-[18px]" aria-hidden="true" /> : <ZoomIn className="size-[18px]" aria-hidden="true" />}
          </button>
        )}
      </div>
      <div className={cn('min-w-0', list ? 'flex-1 pt-1' : 'mt-4')}>
        <a href={kit.href.product(p.id)} tabIndex={-1} className="block">
          <span className={cn(HEAD, 'line-clamp-2 text-[19px] font-semibold leading-snug text-fg underline-offset-4 group-hover:underline')} dir="auto">{name}</span>
        </a>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[14px] text-fg" />
          {shown.length > 1 && (
            <span className="flex items-center gap-1.5" role="img" aria-label={`${kit.t.color}: ${colors.map((c) => c.name).join(kit.t.listSep)}`}>
              {shown.map((c) => <span key={c.id} className="size-3 rounded-full ring-1 ring-fg/45 ring-offset-1 ring-offset-bg" style={{ background: c.hex }} />)}
              {more > 0 && <span className="text-[11px] text-muted tabular-nums">+{more}</span>}
            </span>
          )}
        </div>
      </div>
      <WishButton p={p} className="absolute top-2 end-2" />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── «Complete the look»: a large picture and real pieces from other categories ───────────── */

function Look({ kit, section, title, headingId, home, products }: SectionProps) {
  const { Photo, Price, cn } = kit.ui;
  const pic = home.image(section.image);
  const anchor = pic.product ?? (pic.src ? undefined : home.featured(1)[0]);
  const pool = section.source ? home.productsFor(section.source) : products;
  const pieces = lookPieces(anchor, pool, 3, { hasPhoto: kit.hasPhoto, soldOut: kit.soldOut });
  if (!pic.src && (!anchor || !pieces.length)) return null;
  const Arrow = arrowOf(kit);
  return (
    <section aria-labelledby={headingId} className="pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]" data-theme-section="atelier-look">
      <div className="grid bg-surface-2 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {pic.src ? <img src={pic.src} alt="" loading="lazy" className="h-[min(56svh,460px)] w-full object-cover md:h-[min(88vh,820px)]" />
          : anchor && <a href={kit.href.product(anchor.id)} className="block"><Photo p={anchor} variant="hero" className="!aspect-auto h-[min(56svh,460px)] w-full !rounded-none md:h-[min(88vh,820px)]" /></a>}
        <div className={cn('flex flex-col justify-center px-4 py-10 sm:px-10 lg:px-16')}>
          <p className={EYEBROW}>{kit.tx('الإطلالة', 'The look')}</p>
          <h2 id={headingId} className="mt-3 text-[length:var(--sf-h2-sm)] text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          {section.body && <p className="mt-3 max-w-md leading-relaxed text-muted" dir="auto">{section.body}</p>}
          <ol className="mt-8 divide-y divide-border border-y border-border">
            {[...(anchor ? [anchor] : []), ...pieces].map((p, i) => (
              <li key={p.id}>
                <a href={kit.href.product(p.id)} className="group flex items-center gap-4 py-3">
                  <span className={cn(HEAD, 'w-7 shrink-0 text-lg text-muted tabular-nums')} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <Photo p={p} variant="thumb" className="!aspect-[3/4] w-14 shrink-0 !rounded-none" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[15px] font-medium text-fg underline-offset-4 group-hover:underline" dir="auto">{kit.l(p.name)}</span>
                    <span className="mt-0.5 block text-xs text-muted">{kit.l(p.catName)}</span>
                  </span>
                  <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="shrink-0 text-sm text-fg" />
                </a>
              </li>
            ))}
          </ol>
          <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="mt-8 inline-flex h-11 items-center gap-2 self-start text-sm font-medium tracking-[0.14em] text-fg underline underline-offset-8 hover:text-brand-700 dark:hover:text-brand-300">
            {kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

/* ───────────── Product page: wide gallery, size chart beside the sizes, complete the look ───────────── */

type Chart = NonNullable<NonNullable<ProductPageProps['product']['x']>['chart']>;

function SizeGuide({ kit, chart, size }: { kit: ThemeKit; chart: Chart; size?: string }) {
  const { cn } = kit.ui;
  const unit = chart.unit === 'cm' ? kit.tx('سم', 'cm') : kit.tx('إنش', 'in');
  return (
    <section aria-labelledby="at-size-h" className="border border-border bg-surface p-4 sm:p-5" data-at-size="">
      <h2 id="at-size-h" className="flex flex-wrap items-baseline gap-x-2 text-lg text-fg">
        <Ruler className="size-4 self-center text-muted" aria-hidden="true" />{kit.tx('دليل المقاسات', 'Size guide')}
        <span className="font-[family-name:var(--font-sans)] text-xs font-normal text-muted">{kit.l(chart.name)} · {unit}</span>
      </h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[16rem] text-[13px]">
          <caption className="sr-only">{kit.l(chart.name)} ({unit}){size ? ` · ${kit.tx(`المقاس المختار ${size}`, `chosen size ${size}`)}` : ''}</caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="py-2 pe-3 text-start font-medium text-muted">{kit.tx('القياس', 'Measure')}</th>
              {chart.sizes.map((s) => <th key={s} scope="col" className={cn('px-2 py-2 text-center font-semibold', sameSize(size, s) ? 'bg-fg text-bg' : 'text-fg')}><bdi>{s}</bdi></th>)}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((r, i) => (
              <tr key={i} className="border-b border-border last:border-0">
                <th scope="row" className="py-2 pe-3 text-start font-normal text-muted">{kit.l(r.label)}</th>
                {chart.sizes.map((s, j) => <td key={s} className={cn('px-2 py-2 text-center tabular-nums text-fg', sameSize(size, s) && 'bg-surface-2 font-semibold')}><bdi dir="ltr">{r.values[j] || '—'}</bdi></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {kit.l(chart.note) && <p className="mt-3 text-xs leading-relaxed text-muted">{kit.l(chart.note)}</p>}
    </section>
  );
}

/** The chosen size, from the product URL (the page writes the selection there). */
function useChosenSize(): [string | undefined, () => void] {
  const read = () => (typeof window === 'undefined' ? undefined : sizeFromHash(window.location.hash));
  const [size, setSize] = useState(read);
  useEffect(() => {
    const f = () => setSize(read());
    window.addEventListener('hashchange', f);
    window.addEventListener('popstate', f);
    return () => { window.removeEventListener('hashchange', f); window.removeEventListener('popstate', f); };
  }, []);
  // The page replaces the URL without a hashchange event, so re-read just after any option changes.
  return [size, () => window.setTimeout(() => setSize(read()), 0)];
}

function AtelierProduct({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const [size, reread] = useChosenSize();
  const chart = p.x?.chart && p.sizes.length > 1 ? p.x.chart : undefined;
  const look: ReactNode = after.related ? (
    <div className="mt-20 border-t border-border pt-10 sm:mt-28" data-at-complete="">
      <p className={EYEBROW}>{kit.tx('أكمل الإطلالة', 'Complete the look')}</p>
      {after.related}
    </div>
  ) : null;
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="atelier" {...(chart ? { 'data-at-chart': '' } : {})}>
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-16">
        <div className="min-w-0 md:sticky md:top-24 md:self-start">{gallery}</div>
        <div className="min-w-0 space-y-7" onChange={reread}>
          {layout.order.map((k) => (
            <Fragment key={k}>
              {parts[k]}
              {k === 'options' && chart && <SizeGuide kit={kit} chart={chart} size={size} />}
            </Fragment>
          ))}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{k === 'related' ? look : after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

/* ───────────── Featured: a lookbook rail of tall cards ───────────── */

function Rail({ kit, section, title, headingId, home }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const list = (section.source ? home.productsFor(section.source) : home.featured(8)).slice(0, 8);
  const ref = useRef<HTMLUListElement>(null);
  if (!list.length) return null;
  const Arrow = arrowOf(kit);
  const Back = kit.dir === 'rtl' ? ArrowRight : ArrowLeft;
  const step = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const sign = kit.dir === 'rtl' ? -1 : 1;
    el.scrollBy({ left: dir * sign * el.clientWidth * 0.8, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const btn = 'grid size-11 place-items-center border border-border text-fg transition-colors hover:border-fg';
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="atelier-rail">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className={EYEBROW}>{home.storeName}</p>
          <h2 id={headingId} className="mt-2 text-[length:var(--sf-h2-sm)] text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {list.length > 2 && <>
            <button type="button" className={cn(btn, 'hidden sm:grid')} onClick={() => step(-1)} aria-label={kit.tx('السابق', 'Previous')}><Back className="size-4" aria-hidden="true" /></button>
            <button type="button" className={cn(btn, 'hidden sm:grid')} onClick={() => step(1)} aria-label={kit.tx('التالي', 'Next')}><Arrow className="size-4" aria-hidden="true" /></button>
          </>}
          <a href={kit.href.all()} className="inline-flex h-11 items-center gap-2 ps-2 text-sm font-medium tracking-[0.12em] text-fg underline underline-offset-8">{kit.t.viewAll}</a>
        </div>
      </div>
      <ul ref={ref} className="scrollbar-thin -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:gap-8 sm:px-0">
        {list.map((p, i) => <li key={p.id} className="w-[72%] shrink-0 snap-start sm:w-[42%] lg:w-[calc((100%-4rem)/3.25)]"><AtelierCard kit={kit} product={p} layout="rail" index={i} eager={false} /></li>)}
      </ul>
    </section>
  );
}

/* ───────────── Categories: an index of names in the heading face ───────────── */

function Index({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  if (!categories.length) return null;
  const Arrow = arrowOf(kit);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="atelier-index">
      <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] text-fg sm:text-[length:var(--sf-h2)]">{title}</h2>
      <ul className="mt-6 grid border-t border-border sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="border-b border-border">
              <a href={kit.href.category(c.id)} className="group flex items-center gap-4 py-4">
                {p ? <Photo p={p} variant="thumb" className="!aspect-[3/4] w-14 shrink-0 !rounded-none" /> : <span className="aspect-[3/4] w-14 shrink-0 bg-surface-2" aria-hidden="true" />}
                <span className="min-w-0 flex-1">
                  <span className={cn(HEAD, 'line-clamp-1 text-2xl font-semibold text-fg underline-offset-4 group-hover:underline')}>{kit.l(c.name)}</span>
                  <span className="text-xs text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
                </span>
                <Arrow className="size-4 shrink-0 text-muted transition-colors group-hover:text-fg" aria-hidden="true" />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default defineTheme(meta, {
  Header: AtelierHeader,
  Hero: Triptych,
  ProductCard: AtelierCard,
  ProductPage: AtelierProduct,
  sections: { look: Look, featured: Rail, categories: Index },
  css: (S) => [
    `${S} [data-at-detail] img{transform:scale(1.8);transform-origin:50% 30%}`,
    `${S} [data-product-layout=atelier][data-at-chart] details:has(> summary .lucide-ruler){display:none}`,
    `${S} [data-product-layout=atelier] h1{font-weight:600;line-height:1.2}`,
    `${S} [data-at-complete] > section{padding-top:.75rem}`,
    `${S} main :is(.rounded-xl,.rounded-2xl,.rounded-3xl){border-radius:0}`,
    `${S} .at-nav{background:linear-gradient(currentColor,currentColor) no-repeat 50% 100%/0 1px}`,
    `${S} .at-nav[aria-current=page],${S} .at-nav:hover{background-size:100% 1px}`,
    `@media (prefers-reduced-motion:no-preference){${S} .at-nav{transition:background-size .3s ease,color .2s}}`,
  ].join(''),
});
