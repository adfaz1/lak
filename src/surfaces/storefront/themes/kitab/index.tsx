// «كتاب»: a bookstore. Search-first header, compact cover-first cards on the homepage, category pages as a library
// index (cover, author, publisher, pages from the merchant's product fields), categories as spines on a shelf, a
// reading-sample section and series shelves. Pure logic lives in book.ts.
import { Fragment, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ShoppingBag } from 'lucide-react';
import {
  defineTheme, type HeaderSlotProps, type ProductCardProps, type ProductGridProps, type ProductPageProps, type SectionProps, type ThemeKit,
} from '../contract';
import meta from './meta';
import { bookFacts, byline, groupSeries, imprint, pagesText, paragraphs, spineOf, volumeOf, type Attr, type BookKey } from './book';

type P = ProductCardProps['product'];
const attrsOf = (p: P): Attr[] | undefined => p.x?.attrs;
const num = (n: number, kit: ThemeKit) => n.toLocaleString(kit.lang === 'ar' ? 'ar-SA' : 'en-US', { maximumFractionDigits: 1 });
const volText = (n: number, kit: ThemeKit) => kit.tx(`الجزء ${num(n, kit)}`, `Vol. ${num(n, kit)}`);

/* ───────────── Header: search first ───────────── */

function CatalogueHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  const searchCls = '[&_form]:w-full [&_input]:h-11 [&_input]:w-full [&_input]:rounded-[var(--sf-radius-input)] [&_input]:border-border [&_input]:bg-surface';
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur" data-theme-header="kitab">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 md:gap-6')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className="inline-flex min-w-0 items-center gap-2 font-[family-name:var(--sf-font-heading)] text-xl font-bold text-fg sm:text-2xl">
          {!parts.logoSrc && <BookOpen className="size-5 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />}
          <span className="truncate">{parts.logo}</span>
        </a>
        <div className={cn('hidden min-w-0 max-w-xl flex-1 md:block', searchCls)}>{parts.search}</div>
        <div className="ms-auto flex items-center gap-0.5">
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      <div className={cn(wrap, 'pb-2.5 md:hidden', searchCls)}>{parts.search}</div>
      <nav aria-label={kit.t.cats} className="hidden border-t border-border lg:block">
        <ul className={cn(wrap, 'scrollbar-thin flex h-11 items-stretch overflow-x-auto')}>
          {parts.nav.map((n) => (
            <li key={n.id} className="flex shrink-0 items-stretch border-e border-border first:border-s">
              <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                className={cn('kb-focus inline-flex items-center whitespace-nowrap px-4 text-[14px] font-semibold transition-colors', n.current ? 'bg-surface text-brand-700 shadow-[inset_0_-2px_0_var(--color-brand-600)] dark:text-brand-300' : 'text-muted hover:bg-surface hover:text-fg')}>{n.label}</a>
            </li>
          ))}
        </ul>
      </nav>
      {parts.drawer}
    </header>
  );
}

/* ───────────── Cover: the photo as a book, with a binding shadow on the spine side ───────────── */

function Cover({ kit, p, eager, className }: { kit: ThemeKit; p: P; eager?: boolean; className?: string }) {
  const { Photo, Badge, cn } = kit.ui;
  return (
    <span className={cn('kb-cover relative block', className)}>
      <Photo p={p} eager={eager} className={cn('aspect-[2/3] shadow-[0_10px_22px_-14px_rgb(0_0_0/0.55)]', kit.soldOut(p) && 'opacity-60')} />
      <span aria-hidden="true" className={cn('pointer-events-none absolute inset-y-0 start-0 w-[9%] from-black/25 via-white/10 to-transparent', kit.dir === 'rtl' ? 'bg-gradient-to-l' : 'bg-gradient-to-r')} />
      <Badge p={p} className="absolute bottom-2 start-2 max-w-[calc(100%-1rem)] truncate" />
    </span>
  );
}

function BuyButton({ kit, p, compact }: { kit: ThemeKit; p: P; compact?: boolean }) {
  const { cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const cls = cn('kb-focus inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[var(--sf-radius-btn)] px-4 text-[13px] font-semibold transition-colors', compact && 'w-full');
  if (quick) return (
    <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`} className={cn(cls, 'bg-brand-600 text-white hover:bg-brand-700')}>
      <ShoppingBag className="size-4" aria-hidden="true" />{kit.t.add}
    </button>
  );
  const label = out ? kit.t.soldOut : kit.canOrder ? kit.tx('اختر الخيارات', 'Choose options') : kit.tx('التفاصيل', 'Details');
  return (
    <a href={kit.href.product(p.id)} aria-label={`${label}: ${name}`} className={cn(cls, out ? 'border border-border text-muted' : 'border border-brand-600 text-brand-700 hover:bg-brand-600 hover:text-white dark:text-brand-300')}>{label}</a>
  );
}

/** Compact cover-first card (homepage, related) or a library-index row (category pages). */
function BookCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Price, WishButton, CardApps, Stars } = kit.ui;
  const f = bookFacts(attrsOf(p));
  const by = byline(f, kit.lang);
  const name = kit.l(p.name);
  if (layout === 'list') {
    const line = imprint(f, kit.lang);
    const vol = volumeOf(f);
    return (
      <article className="group relative flex h-full gap-4 border-b border-border py-5 sm:gap-5" data-card="kitab-row">
        <a href={kit.href.product(p.id)} className="kb-focus block w-[88px] shrink-0 rounded-[var(--sf-radius-image)] sm:w-[112px]" tabIndex={-1} aria-hidden="true">
          <Cover kit={kit} p={p} eager={eager} />
        </a>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate pe-11 text-[12px] font-semibold text-brand-700 dark:text-brand-300">{f.series ? `${kit.l(f.series.value)}${vol !== null ? ` · ${volText(vol, kit)}` : ''}` : kit.l(p.catName)}</p>
          <h3 className="m-0 pe-11 text-[17px] leading-snug sm:text-[19px]">
            <a href={kit.href.product(p.id)} className="kb-focus line-clamp-2 rounded-sm text-fg [overflow-wrap:anywhere] hover:text-brand-700 dark:hover:text-brand-300">{name}</a>
          </h3>
          {by && <p className="truncate text-[14px] text-fg/85">{by}</p>}
          {line && <p className="truncate text-[13px] text-muted">{line}</p>}
          <p className="line-clamp-2 text-[13px] leading-relaxed text-muted max-sm:hidden">{kit.l(p.blurb)}</p>
          <Stars productId={p.id} />
          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2">
            <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[16px]" />
            <BuyButton kit={kit} p={p} />
          </div>
        </div>
        <WishButton p={p} className="absolute top-4 end-0 size-10 border border-border" />
        <CardApps p={p} />
      </article>
    );
  }
  return (
    <article className="group relative flex h-full flex-col" data-card="kitab">
      <a href={kit.href.product(p.id)} className="kb-focus block rounded-[var(--sf-radius-image)]">
        <Cover kit={kit} p={p} eager={eager} className="transition-transform duration-300 motion-safe:group-hover:-translate-y-1" />
        <span className="mt-2.5 line-clamp-2 text-[13px] font-bold leading-snug text-fg [overflow-wrap:anywhere] sm:text-[14px]">{name}</span>
      </a>
      <span className="mt-0.5 line-clamp-1 text-[12px] text-muted">{by || kit.l(p.catName)}</span>
      <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="mt-1 text-[13px] sm:text-[14px]" />
      <WishButton p={p} className="absolute top-1.5 end-1.5 size-10" />
      <CardApps p={p} />
    </article>
  );
}

/** Category pages: an index of rows. Homepage and related: compact covers, three to six per row. */
function Shelves({ kit, products, listing, Card, context }: ProductGridProps) {
  const { cn } = kit.ui;
  if (context === 'listing' && listing.layout === 'list') return (
    <ul className="grid grid-cols-1 gap-x-10 border-t border-border xl:grid-cols-2">
      {products.map((p, i) => <li key={p.id} className="min-w-0"><Card kit={kit} product={p} layout="list" index={i} eager={i < 3} /></li>)}
    </ul>
  );
  return (
    <ul className={cn('grid grid-cols-3 gap-x-3 gap-y-7 sm:grid-cols-4 sm:gap-x-5 lg:grid-cols-6')}>
      {products.map((p, i) => <li key={p.id} className="min-w-0"><Card kit={kit} product={p} layout="grid" index={i} eager={i < 3 && context === 'home'} /></li>)}
    </ul>
  );
}

/* ───────────── Homepage ───────────── */

const SEC = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';

function Head({ kit, id, title, href, children }: { kit: ThemeKit; id: string; title: string; href?: string; children?: ReactNode }) {
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <div className="mb-6 flex items-end justify-between gap-4 border-b border-border pb-3">
      <div className="min-w-0">
        <h2 id={id} className="text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
        {children}
      </div>
      {href && <a href={href} className="kb-focus inline-flex h-10 shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>}
    </div>
  );
}

/** Hero: the headline beside a fanned stack of real covers. */
function ShelfHero({ kit, section, title, headingId, home }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const pic = home.image(section.image);
  const front = pic.product;
  const covers = [front, ...home.featured(4).filter((p) => p.id !== front?.id)].filter((p): p is P => !!p).slice(0, 3);
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const tilt = ['-rotate-6', 'rotate-0', 'rotate-6'];
  return (
    <section aria-labelledby={headingId} className="border-b border-border bg-surface-2/60" data-theme-section="kitab-hero">
      <div className={cn(wrap, 'grid items-center gap-8 py-8 sm:py-12 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:py-16')}>
        <div className="order-2 md:order-1">
          <p className="text-[13px] font-semibold text-brand-700 dark:text-brand-300">{kit.t.heroEyebrow}</p>
          <h1 id={headingId} className="mt-2 text-[length:var(--sf-h1-sm)] leading-[1.25] text-fg sm:text-[length:var(--sf-h1)] [overflow-wrap:anywhere]" dir="auto">{title}</h1>
          <p className="mt-3 max-w-lg leading-relaxed text-muted" dir={section.body ? 'auto' : undefined}>{section.body || kit.t.heroSub}</p>
          <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="kb-focus mt-6 inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-sm font-semibold text-white hover:bg-brand-700">
            {kit.t.heroCta}<Arrow className="size-4" aria-hidden="true" />
          </a>
        </div>
        <div className="order-1 md:order-2">
          {pic.src ? <img src={pic.src} alt="" className="mx-auto max-h-[380px] w-auto rounded-[var(--sf-radius-image)] object-cover shadow-xl" />
            : covers.length > 0 && (
              <div className="flex items-end justify-center pb-2">
                {covers.map((p, i) => (
                  <a key={p.id} href={kit.href.product(p.id)} aria-label={kit.l(p.name)}
                    className={cn('kb-focus relative block w-[30%] max-w-[170px] rounded-[var(--sf-radius-image)] transition-transform motion-safe:hover:-translate-y-2',
                      covers.length === 3 && tilt[i], covers.length === 3 && i === 1 && 'z-10 w-[36%] max-w-[200px]', i > 0 && '-ms-4 sm:-ms-6')}>
                    <Photo p={p} eager variant="card" className="aspect-[2/3] shadow-[0_18px_30px_-16px_rgb(0_0_0/0.6)]" />
                  </a>
                ))}
              </div>
            )}
        </div>
      </div>
    </section>
  );
}

/** Featured: more covers than the base row, since covers are compact. */
function CoverShelf({ kit, title, headingId, home }: SectionProps) {
  const all = home.featured(12);
  // Whole rows only: six covers per row on large screens, three on phones.
  const list = all.length >= 6 ? all.slice(0, all.length - (all.length % 6)) : all;
  if (!list.length) return null;
  return (
    <section aria-labelledby={headingId} className={kit.ui.cn(kit.ui.wrap, 'pt-8 sm:pt-14')} data-theme-section="kitab-featured">
      <Head kit={kit} id={headingId} title={title} href={kit.href.all()} />
      <ul className="grid grid-cols-3 gap-x-3 gap-y-7 sm:grid-cols-4 sm:gap-x-5 lg:grid-cols-6">
        {list.map((p, i) => <li key={p.id} className="min-w-0"><BookCard kit={kit} product={p} layout="grid" index={i} eager={i < 3} /></li>)}
      </ul>
    </section>
  );
}

const SPINE_TONE = ['bg-brand-700 text-white', 'bg-brand-900 text-white', 'bg-fg text-bg', 'bg-brand-800 text-white'];
const SPINE_H = ['h-44 sm:h-56', 'h-48 sm:h-60', 'h-52 sm:h-64', 'h-40 sm:h-52'];

/** Categories: spines on a shelf, the name read along the spine. */
function SpineShelf({ kit, title, headingId, categories }: SectionProps) {
  const { cn, wrap } = kit.ui;
  if (!categories.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="kitab-categories">
      <Head kit={kit} id={headingId} title={title} href={kit.href.all()} />
      <div className="kb-shelf">
        <ul className="scrollbar-thin flex items-end gap-2 overflow-x-auto px-1 pt-2 sm:gap-3">
          {categories.map((c) => {
            const s = spineOf(c.id);
            return (
              <li key={c.id} className="shrink-0">
                <a href={kit.href.category(c.id)} className={cn('kb-focus kb-spine flex w-[58px] flex-col sm:w-[76px] items-center justify-between rounded-t-[3px] px-1 py-3 transition-transform motion-safe:hover:-translate-y-1.5', SPINE_TONE[s.tone], SPINE_H[s.step])}>
                  <span aria-hidden="true" className="h-px w-8 bg-current opacity-50" />
                  <span className="kb-vertical line-clamp-1 max-h-[calc(100%-3.5rem)] overflow-hidden font-[family-name:var(--sf-font-heading)] text-[17px] font-bold leading-none sm:text-[20px]">{kit.l(c.name)}</span>
                  <span className="text-[11px] tabular-nums opacity-90">{num(c.count, kit)}</span>
                  <span className="sr-only">{kit.t.resultN(String(c.count))}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** Reading sample: the merchant's excerpt set like a book page, beside the cover. Nothing without an excerpt. */
function ReadingSample({ kit, section, title, headingId, home }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const paras = paragraphs(section.body);
  if (!paras.length) return null;
  const pic = home.image(section.image);
  const book = pic.product;
  const href = section.link ? kit.href.resolve(section.link) : book ? kit.href.product(book.id) : undefined;
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="kitab-sample">
      <div className="grid items-start gap-8 rounded-[var(--sf-radius-card)] bg-surface-2/70 p-5 sm:p-10 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)] md:gap-12">
        <div className="mx-auto w-[46%] max-w-[220px] md:w-full">
          {pic.src ? <img src={pic.src} alt="" loading="lazy" className="aspect-[2/3] w-full rounded-[var(--sf-radius-image)] object-cover shadow-lg" />
            : book ? <Cover kit={kit} p={book} /> : <span aria-hidden="true" className="grid aspect-[2/3] place-items-center rounded-[var(--sf-radius-image)] bg-surface text-muted"><BookOpen className="size-10" strokeWidth={1} /></span>}
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-brand-700 dark:text-brand-300">{title}</p>
          {book ? <h2 id={headingId} className="mt-1 text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)] [overflow-wrap:anywhere]">{kit.l(book.name)}</h2>
            : <h2 id={headingId} className="sr-only">{title}</h2>}
          {book && byline(bookFacts(attrsOf(book)), kit.lang) && <p className="mt-1 text-muted">{byline(bookFacts(attrsOf(book)), kit.lang)}</p>}
          <blockquote className="kb-page mt-6 rounded-[var(--sf-radius-card)] border border-border bg-surface px-5 py-6 sm:px-9 sm:py-8">
            {paras.map((t, i) => <p key={i} className={cn('font-[family-name:var(--sf-font-heading)] text-[18px] leading-[2] text-fg [overflow-wrap:anywhere] sm:text-[20px]', i > 0 && 'mt-4 indent-6')} dir="auto">{t}</p>)}
          </blockquote>
          {href && <a href={href} className="kb-focus mt-5 inline-flex h-11 items-center gap-2 rounded-[var(--sf-radius-btn)] border border-brand-600 px-5 text-sm font-semibold text-brand-700 hover:bg-brand-600 hover:text-white dark:text-brand-300">
            {kit.tx('إلى الكتاب', 'Go to the book')}<Arrow className="size-4" aria-hidden="true" /></a>}
        </div>
      </div>
    </section>
  );
}

/** Series: the books of a chosen collection or category, grouped by a real «series» field and in volume order. */
function SeriesShelf({ kit, section, title, headingId, home }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const books = home.productsFor(section.source);
  if (!section.source || !books.length) return null;
  const groups = groupSeries(books, attrsOf);
  const more = section.source.startsWith('cat:') ? kit.href.category(section.source.slice(4)) : undefined;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="kitab-series">
      <Head kit={kit} id={headingId} title={title} href={more}>
        {section.body && <p className="mt-1 max-w-2xl text-sm text-muted" dir="auto">{section.body}</p>}
      </Head>
      <div className="space-y-8">
        {groups.map((g, gi) => (
          <div key={gi}>
            {g.name && groups.length > 1 && <h3 className="mb-3 text-[length:var(--sf-h3)] text-fg">{kit.l(g.name)}</h3>}
            <ol className="kb-shelf scrollbar-thin flex gap-4 overflow-x-auto px-1 pb-0 sm:gap-6">
              {g.items.map(({ item, volume }, i) => (
                <li key={item.id} className="w-[30%] max-w-[150px] shrink-0 pb-3 sm:w-36">
                  {volume !== null && <span className="mb-1.5 inline-block rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">{volText(volume, kit)}</span>}
                  <BookCard kit={kit} product={item} layout="grid" index={i} />
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ───────────── Product page: «about this book» right under the title ───────────── */

const ABOUT: BookKey[] = ['author', 'translator', 'illustrator', 'publisher', 'edition', 'year', 'pages', 'format', 'language', 'series', 'volume', 'age', 'isbn'];

function AboutBook({ kit, p }: { kit: ThemeKit; p: P }) {
  const f = bookFacts(attrsOf(p));
  const rows = ABOUT.map((k) => f[k]).filter((x): x is NonNullable<typeof x> => !!x);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="kb-about-h" className="rounded-[var(--sf-radius-card)] border border-border bg-surface p-5">
      <h2 id="kb-about-h" className="flex items-center gap-2 text-[16px] text-fg"><BookOpen className="size-4 text-brand-700 dark:text-brand-300" aria-hidden="true" />{kit.tx('عن الكتاب', 'About this book')}</h2>
      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
        {rows.map((r) => (
          <div key={r.key} className="contents">
            <dt className="text-muted">{kit.l(r.label)}</dt>
            <dd className="min-w-0 font-semibold text-fg [overflow-wrap:anywhere]">{r.key === 'pages' ? pagesText(r.value, kit.lang) : r.key === 'isbn' ? <bdi dir="ltr">{kit.l(r.value)}</bdi> : kit.l(r.value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function BookPage({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="kitab">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
        <div className={cn('kb-gallery min-w-0', layout.sticky === 'gallery' && 'md:sticky md:top-32 md:self-start', layout.gallery === 'end' && 'md:order-2')}>{gallery}</div>
        <div className={cn('min-w-0 space-y-6', layout.sticky === 'info' && 'md:sticky md:top-32 md:self-start')}>
          {layout.order.map((k) => (
            <Fragment key={k}>
              {parts[k]}
              {k === 'header' && <AboutBook kit={kit} p={p} />}
            </Fragment>
          ))}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

export default defineTheme(meta, {
  Header: CatalogueHeader,
  Hero: ShelfHero,
  ProductCard: BookCard,
  ProductGrid: Shelves,
  ProductPage: BookPage,
  sections: { featured: CoverShelf, categories: SpineShelf, sample: ReadingSample, series: SeriesShelf },
  css: (S) => [
    `${S} .kb-focus:focus-visible{outline:2px solid var(--color-brand-600);outline-offset:3px}`,
    // A shelf plank under spines and series rows.
    `${S} .kb-shelf{border-bottom:6px solid var(--border);box-shadow:0 8px 12px -10px rgb(0 0 0/.35)}`,
    `${S} .kb-vertical{writing-mode:vertical-rl;text-orientation:mixed}`,
    `${S} .kb-spine{box-shadow:inset 3px 0 0 rgb(255 255 255/.12),inset -3px 0 0 rgb(0 0 0/.18)}`,
    // Product page: the cover at book proportions, never wider than a real book on a desk.
    `${S} .kb-gallery{max-width:min(300px,80%);width:100%;margin-inline:auto}`,
    `@media (min-width:768px){${S} .kb-gallery{max-width:460px}}`,
    `${S} .kb-gallery [data-sf-photo]{aspect-ratio:2/3}`,
  ].join(''),
});
