// «جوهرة»: a jewellery and watch store. Pearl and velvet grounds, arched showcase frames, cards that present the whole
// piece on a quiet ground, a large product picture with a full-screen view, and a «piece details» card from the
// product's own fields and the gold price app. Pure logic lives in piece.ts.
import { useEffect, useRef, useState, Fragment, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Diamond, Maximize2, X } from 'lucide-react';
import {
  defineTheme, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit,
} from '../contract';
import meta from './meta';
import { factPhrase, guideSteps, pieceFacts, pieceLine, type Attr } from './piece';

const attrsOf = (p: { x?: { attrs: Attr[] } }) => p.x?.attrs;
const num = (n: number, kit: ThemeKit) => n.toLocaleString(kit.lang === 'ar' ? 'ar-SA' : 'en-US');

/* ───────────── Header: a hairline of the accent above a quiet bar ───────────── */

function ShowcaseHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-t-2 border-t-brand-600 border-b border-b-border bg-bg/95 backdrop-blur" data-theme-header="jawhara">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 sm:h-[72px] lg:gap-8')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className="inline-flex min-w-0 items-center gap-2 font-[family-name:var(--sf-font-heading)] text-xl text-fg sm:text-2xl">
          {!parts.logoSrc && <Diamond className="size-4 shrink-0 text-brand-700 dark:text-brand-300" strokeWidth={1.5} aria-hidden="true" />}
          <span className="truncate">{parts.logo}</span>
        </a>
        <nav aria-label={kit.t.cats} className="hidden min-w-0 flex-1 lg:block">
          <ul className="flex items-center justify-center gap-7">
            {parts.nav.slice(0, 7).map((n) => (
              <li key={n.id} className="min-w-0">
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('jw-nav relative inline-flex h-10 items-center whitespace-nowrap text-[13px] font-medium tracking-wide', n.current ? 'text-fg' : 'text-muted hover:text-fg')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-0.5 lg:ms-0">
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

/* ───────────── Hero: the piece in an arched frame ───────────── */

function ArchHero({ kit, section, title, headingId, home, products, categories }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const pic = home.image(section.image);
  const product = pic.product ?? products.find((p) => kit.hasPhoto(p.id) && !kit.soldOut(p)) ?? products[0];
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const second = categories[0];
  return (
    <section aria-labelledby={headingId} className="overflow-hidden border-b border-border bg-surface-2/50" data-theme-section="jawhara-hero">
      <div className={cn(wrap, 'grid items-center gap-8 py-8 sm:py-14 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:gap-16 lg:py-20')}>
        <div className="order-2 text-center md:order-1 md:text-start">
          <p className="inline-flex items-center gap-2 text-[12px] font-semibold tracking-[0.18em] text-brand-700 dark:text-brand-300">
            <span aria-hidden="true" className="h-px w-8 bg-current" />{kit.t.heroEyebrow}
          </p>
          <h1 id={headingId} className="mt-4 text-[length:var(--sf-h1-sm)] leading-[1.2] text-fg sm:text-[length:var(--sf-h1)] [overflow-wrap:anywhere]" dir="auto">{title}</h1>
          <p className="mx-auto mt-4 max-w-md leading-relaxed text-muted md:mx-0" dir={section.body ? 'auto' : undefined}>{section.body || kit.t.heroSub}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3 md:justify-start">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="jw-btn inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-7 text-sm font-semibold text-white transition-colors hover:bg-brand-700">
              {kit.t.heroCta}<Arrow className="size-4" aria-hidden="true" />
            </a>
            {second && <a href={kit.href.category(second.id)} className="inline-flex h-12 items-center rounded-[var(--sf-radius-btn)] border border-fg/25 px-6 text-sm font-semibold text-fg transition-colors hover:border-fg">{kit.l(second.name)}</a>}
          </div>
        </div>
        <div className="order-1 md:order-2">
          <div className="relative mx-auto w-[min(60%,300px)] md:w-[min(100%,440px)]">
            <span aria-hidden="true" className="absolute -inset-3 rounded-t-full border border-brand-600/40 sm:-inset-4" />
            {pic.src ? <img src={pic.src} alt="" className="relative aspect-[4/5] w-full rounded-t-full object-cover" />
              : product ? (
                <a href={kit.href.product(product.id)} className="group relative block" aria-label={kit.l(product.name)}>
                  <Photo p={product} eager variant="card" className="!rounded-t-full !rounded-b-none" />
                </a>
              ) : <span className="relative block aspect-[4/5] rounded-t-full bg-surface-2" />}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────── Card: the piece on a quiet ground ───────────── */

function ShowcaseCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const name = kit.l(p.name);
  const caption = pieceLine(attrsOf(p), kit.lang) || kit.l(p.catName);
  const list = layout === 'list';
  return (
    <article className={cn('group relative flex h-full', list ? 'flex-row items-center gap-4' : 'flex-col')} data-card="jawhara">
      <a href={kit.href.product(p.id)} className={cn('jw-link block min-w-0 rounded-[var(--sf-radius-card)]', list ? 'flex flex-1 items-center gap-4' : 'flex flex-1 flex-col')}>
        <span className={cn('jw-case relative block border border-border bg-surface-2 p-[7%] transition-colors group-hover:border-brand-600/50', list && 'w-28 shrink-0 sm:w-36')}>
          <Photo p={p} eager={eager} className={cn('aspect-square', out && 'opacity-60 grayscale-[35%]')} />
          <Badge p={p} className="absolute top-2.5 start-2.5" />
        </span>
        <span className={cn('flex min-w-0 flex-1 flex-col', list ? 'items-start text-start' : 'mt-4 items-center px-1 text-center')}>
          <span className="line-clamp-1 max-w-full text-[11px] font-semibold tracking-[0.14em] text-muted">{caption}</span>
          <span className="mt-1.5 line-clamp-2 max-w-full font-[family-name:var(--sf-font-heading)] text-[17px] leading-snug text-fg [overflow-wrap:anywhere] group-hover:text-brand-700 dark:group-hover:text-brand-300">{name}</span>
          <span aria-hidden="true" className={cn('my-2.5 h-px w-6 bg-brand-600/60', list && 'hidden')} />
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className={cn('text-[15px] tabular-nums', !list && 'justify-center', list && 'mt-1.5')} />
          <Stars productId={p.id} className="mt-1.5" />
        </span>
      </a>
      <WishButton p={p} className={cn('absolute size-10', list ? 'top-0 end-0' : 'top-2 end-2')} />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Categories: a row of arches ───────────── */

function ArchCategories({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="jawhara-categories">
      <div className="mb-8 text-center">
        <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] text-fg sm:text-[length:var(--sf-h2)]">{title}</h2>
        <span aria-hidden="true" className="mx-auto mt-3 block h-px w-10 bg-brand-600/60" />
      </div>
      <ul className="jw-arches scrollbar-thin -mx-4 flex snap-x gap-5 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:gap-8 sm:overflow-visible sm:px-0"
        style={{ '--jw-sm': Math.min(categories.length, 3), '--jw-lg': Math.min(categories.length, 6) } as never}>
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="w-[42%] shrink-0 snap-start sm:w-auto">
              <a href={kit.href.category(c.id)} className="jw-link group block rounded-t-full text-center">
                <span className="block overflow-hidden rounded-t-full border border-border bg-surface-2 p-2 transition-colors group-hover:border-brand-600/50">
                  {p ? <Photo p={p} className="aspect-[3/4] !rounded-t-full !rounded-b-none" /> : <span aria-hidden="true" className="block aspect-[3/4] rounded-t-full bg-surface" />}
                </span>
                <span className="mt-3 line-clamp-1 font-[family-name:var(--sf-font-heading)] text-[17px] text-fg">{kit.l(c.name)}</span>
                <span className="block text-xs text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Size guide: the merchant's text, a numbered step per line ───────────── */

function SizeGuide({ kit, section, title, headingId }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const steps = guideSteps(section.body);
  if (!steps.length) return null;
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="jawhara-sizes">
      <div className="grid gap-8 border-y border-border py-10 sm:py-14 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-16">
        <div>
          <span aria-hidden="true" className="grid size-14 place-items-center rounded-full border border-brand-600/50 text-brand-700 dark:text-brand-300">
            <span className="size-7 rounded-full border-[3px] border-current" />
          </span>
          <h2 id={headingId} className="mt-5 text-[length:var(--sf-h2-sm)] text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          {section.link && (
            <a href={kit.href.resolve(section.link)} className="mt-5 inline-flex h-10 items-center gap-2 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">
              {kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" />
            </a>
          )}
        </div>
        <ol className="space-y-5">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-4">
              <span aria-hidden="true" className="w-8 shrink-0 font-[family-name:var(--sf-font-heading)] text-2xl leading-none text-brand-700 tabular-nums dark:text-brand-300">{num(i + 1, kit)}</span>
              <p className="min-w-0 border-b border-border pb-5 leading-relaxed text-fg [overflow-wrap:anywhere]" dir="auto">{s}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ───────────── Product page ───────────── */

/** Full-screen view of the product photo (the «Image zoom» app has its own; this one steps aside when it is on). */
function Enlarge({ kit, p }: { kit: ThemeKit; p: ProductPageProps['product'] }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; btn.current?.focus(); };
  }, [open]);
  if (!kit.hasPhoto(p.id)) return null;
  const name = kit.l(p.name);
  const label = kit.tx(`تكبير صورة ${name}`, `Enlarge the photo of ${name}`);
  return (
    <>
      <button ref={btn} type="button" onClick={() => setOpen(true)} aria-label={label} title={label} data-jw-enlarge=""
        className="absolute top-3 end-3 z-10 grid size-11 place-items-center rounded-full bg-surface/90 text-fg shadow-sm backdrop-blur transition-colors hover:bg-surface">
        <Maximize2 className="size-[18px]" aria-hidden="true" />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[75] flex flex-col bg-[#0b0a09]" onClick={() => setOpen(false)}>
          <div className="flex h-16 shrink-0 items-center justify-between gap-4 px-4 text-white">
            <p className="min-w-0 truncate text-sm" dir="auto">{name}</p>
            <button ref={close} type="button" onClick={() => setOpen(false)} aria-label={kit.tx('إغلاق', 'Close')}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white">
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 p-4 pt-0" onClick={(e) => e.stopPropagation()}>
            <kit.ui.Photo p={p} variant="hero" eager className="!aspect-auto mx-auto h-full max-w-[min(100%,1100px)] !rounded-none !bg-transparent [&_img]:object-contain" />
          </div>
        </div>
      )}
    </>
  );
}

/** «Piece details»: the product's own jewellery fields, beside the gold price app's facts (in parts.facts). */
function PieceCard({ kit, p, facts }: { kit: ThemeKit; p: ProductPageProps['product']; facts: ReactNode }) {
  const list = pieceFacts(attrsOf(p));
  return (
    <div className="space-y-3" data-jw-facts="">
      {list.length > 0 && (
        <section aria-labelledby="jw-piece-h" className="border border-border bg-surface p-5">
          <h2 id="jw-piece-h" className="flex items-center gap-2 text-[15px] text-fg"><Diamond className="size-4 text-brand-700 dark:text-brand-300" strokeWidth={1.5} aria-hidden="true" />{kit.tx('تفاصيل القطعة', 'Piece details')}</h2>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            {list.map((f) => (
              <div key={f.key} className="min-w-0 border-s border-brand-600/40 ps-3">
                <dt className="text-[11px] font-semibold tracking-[0.12em] text-muted">{kit.l(f.label)}</dt>
                <dd className="mt-1 font-[family-name:var(--sf-font-heading)] text-lg leading-snug text-fg [overflow-wrap:anywhere]">{factPhrase(f, kit.lang)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {facts}
    </div>
  );
}

function ShowcaseProduct({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="jawhara">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-16">
        <div className={cn('jw-stage relative min-w-0', layout.sticky === 'gallery' && 'md:sticky md:top-24 md:self-start', layout.gallery === 'end' && 'md:order-2')}>
          {gallery}
          <Enlarge kit={kit} p={p} />
        </div>
        <div className={cn('min-w-0 space-y-7', layout.sticky === 'info' && 'md:sticky md:top-24 md:self-start')}>
          {layout.order.map((k) => <Fragment key={k}>{k === 'facts' ? <PieceCard kit={kit} p={p} facts={parts.facts} /> : parts[k]}</Fragment>)}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

export default defineTheme(meta, {
  Header: ShowcaseHeader,
  Hero: ArchHero,
  ProductCard: ShowcaseCard,
  ProductPage: ShowcaseProduct,
  sections: { categories: ArchCategories, sizes: SizeGuide },
  css: (S) => [
    // Nav: a short accent rule under the current / hovered link.
    `${S} .jw-nav::after{content:"";position:absolute;inset-inline:0;bottom:6px;height:1px;background:var(--color-brand-600);transform:scaleX(0);transition:transform .25s ease}`,
    `${S} .jw-nav[aria-current="page"]::after,${S} .jw-nav:hover::after{transform:scaleX(1)}`,
    `@media (prefers-reduced-motion:reduce){${S} .jw-nav::after{transition:none}}`,
    `@media (min-width:640px){${S} .jw-arches{grid-template-columns:repeat(var(--jw-sm),minmax(0,1fr))}}`,
    `@media (min-width:1024px){${S} .jw-arches{grid-template-columns:repeat(var(--jw-lg),minmax(0,1fr))}}`,
    `${S} .jw-link:focus-visible{outline:2px solid var(--color-brand-600);outline-offset:4px}`,
    // Product page: the heading in the display face, and the gold price app's facts as a framed certificate.
    `${S} [data-product-layout="jawhara"] h1{font-weight:400;line-height:1.25}`,
    `${S} [data-jw-facts] [data-free-app="goldprice"]{border-radius:var(--sf-radius-card);border-top:2px solid var(--color-brand-600);background:var(--surface)}`,
    `${S} [data-jw-facts]:empty{display:none}`,
    // The «Image zoom» app has its own full-screen view: our enlarge button steps aside.
    `${S} .jw-stage:has([data-free-app-zoom="on"]) [data-jw-enlarge]{display:none}`,
  ].join(''),
});
