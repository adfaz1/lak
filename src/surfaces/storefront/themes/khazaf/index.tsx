// «خزف»: a crafts and handmade store on warm paper. A stamped name in the header, arched "niche" pictures, the maker's
// own words, an article from the journal, and an honest note when only a few real pieces are left.
import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type SectionProps, type ThemeKit } from '../contract';
import { excerpt, stockNote, stockText } from './logic';
import meta from './meta';

const H2 = 'text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]';
const SECTION = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';
const ARCH = '!rounded-t-full !rounded-b-[var(--sf-radius-image)]';
const arrow = (kit: ThemeKit) => (kit.dir === 'rtl' ? ArrowLeft : ArrowRight);
const link = 'inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-700 underline decoration-dashed underline-offset-[6px] hover:decoration-solid dark:text-brand-300';

/* ───────────── Header: the store name as a stamp ───────────── */

function StampHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-dashed border-border bg-bg/95 backdrop-blur" data-theme-header="khazaf">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 lg:h-20 lg:gap-6')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className={cn('min-w-0 max-w-[52vw] truncate font-[family-name:var(--sf-font-heading)] text-xl font-bold text-fg sm:text-2xl lg:max-w-[280px]',
          !parts.logoSrc && 'rounded-[4px] border-[3px] border-double border-fg/70 px-3 py-0.5')}>{parts.logo}</a>
        <nav aria-label={kit.t.cats} className="hidden min-w-0 flex-1 justify-center lg:flex">
          <ul className="flex items-center gap-1 overflow-hidden">
            {parts.nav.map((n, i) => (
              <li key={n.id} className="flex shrink-0 items-center">
                {i > 0 && <span className="px-1.5 text-subtle" aria-hidden="true">·</span>}
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-10 items-center px-1 font-[family-name:var(--sf-font-heading)] text-[16px] underline-offset-[7px] hover:underline', n.current ? 'text-brand-700 underline decoration-dashed dark:text-brand-300' : 'text-fg')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-0.5 lg:ms-0">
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

/* ───────────── Hero: words beside an arched picture ───────────── */

function ArchHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const pic = home.image(section.image);
  const product = pic.product ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const Arrow = arrow(kit);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-8 sm:pt-14')} data-theme-section="khazaf-hero">
      <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] md:gap-16">
        <div className="order-2 md:order-1">
          <p className="font-[family-name:var(--sf-font-heading)] text-lg text-brand-700 dark:text-brand-300">{home.storeName}</p>
          <h1 id={headingId} className="mt-2 text-[length:var(--sf-h1-sm)] leading-[1.25] text-fg sm:text-[length:var(--sf-h1)]" dir="auto">{title}</h1>
          {section.body && <p className="mt-4 max-w-xl text-[16px] leading-relaxed text-muted" dir="auto">{section.body}</p>}
          <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()}
            className="mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-brand-600 px-7 text-sm font-semibold text-white transition-colors hover:bg-brand-700">
            {kit.t.all}<Arrow className="size-4" aria-hidden="true" />
          </a>
        </div>
        <div className="relative order-1 mx-auto w-full max-w-[300px] sm:max-w-[400px] md:order-2">
          <span className="absolute -inset-2.5 rounded-t-full rounded-b-[14px] border border-dashed border-brand-600/50 sm:-inset-3.5" aria-hidden="true" />
          {pic.src ? <img src={pic.src} alt="" className="aspect-[4/5] w-full rounded-t-full rounded-b-[var(--sf-radius-image)] object-cover" />
            : product ? <Photo p={product} eager variant="hero" className={cn('!aspect-[4/5]', ARCH)} />
            : <span className="block aspect-[4/5] rounded-t-full bg-surface-2" />}
        </div>
      </div>
    </section>
  );
}

/* ───────────── The maker ───────────── */

/** A section picture, dropping a product reference that has no real photo (no empty frames). */
const realPic = (kit: ThemeKit, home: SectionProps['home'], ref?: string) => {
  const pic = home.image(ref);
  return pic.src || (pic.product && kit.hasPhoto(pic.product.id)) ? pic : {};
};

function Maker({ kit, section, title, headingId, home }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const pic = realPic(kit, home, section.image);
  const words = section.body?.trim() || home.about;
  if (!words && !pic.src && !pic.product) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SECTION)} data-theme-section="khazaf-maker">
      <div className="grid items-center gap-8 rounded-[var(--sf-radius-card)] border border-border bg-surface p-5 shadow-[var(--sf-shadow-card)] sm:p-10 md:grid-cols-[minmax(0,0.75fr)_minmax(0,1fr)] md:gap-14">
        {(pic.src || pic.product) && (
          <div className="mx-auto w-full max-w-[260px] sm:max-w-[340px]">
            {pic.src ? <img src={pic.src} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-t-full rounded-b-[var(--sf-radius-image)] object-cover" />
              : <Photo p={pic.product!} className={cn('!aspect-[3/4]', ARCH)} />}
          </div>
        )}
        <div className="min-w-0">
          <h2 id={headingId} className={H2} dir="auto">{title}</h2>
          {words && <p className="mt-5 whitespace-pre-line font-[family-name:var(--sf-font-heading)] text-[20px] leading-[1.9] text-fg sm:text-[23px]" dir="auto">{words}</p>}
          <p className="mt-5 flex items-center gap-3 text-sm text-muted">
            <span className="h-px w-10 border-t border-dashed border-brand-600" aria-hidden="true" />
            <span className="font-[family-name:var(--sf-font-heading)] text-lg text-brand-700 dark:text-brand-300">{home.storeName}</span>
          </p>
          {section.link && <a href={kit.href.resolve(section.link)} className={cn(link, 'mt-4')}>{kit.t.viewAll}</a>}
        </div>
      </div>
    </section>
  );
}

/* ───────────── From the journal: an article as an open notebook ───────────── */

function Journal({ kit, section, title, headingId, home }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const pic = realPic(kit, home, section.image);
  const text = excerpt(section.body, 260);
  const href = kit.href.resolve(section.link || '/blog');
  const toArticle = !!section.link && /\/blog\/./.test(section.link);
  const Arrow = arrow(kit);
  const hasPic = !!(pic.src || pic.product);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SECTION)} data-theme-section="khazaf-journal">
      <div className={cn('grid overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface shadow-[var(--sf-shadow-card)]', hasPic && 'md:grid-cols-2')}>
        {hasPic && (
          <div className="relative min-h-[220px] md:border-e md:border-dashed md:border-border">
            {pic.src ? <img src={pic.src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
              : <Photo p={pic.product!} className="!absolute inset-0 !aspect-auto size-full !rounded-none" />}
          </div>
        )}
        <div className="kz-ruled flex flex-col justify-center bg-surface p-6 sm:p-10">
          <p className="text-[12px] font-semibold tracking-wide text-brand-700 dark:text-brand-300">{kit.tx('المدونة', 'Journal')}</p>
          <h2 id={headingId} className={cn(H2, 'mt-2')} dir="auto">{title}</h2>
          {text && <p className="mt-4 text-[16px] leading-[2] text-muted" dir="auto">{text}</p>}
          <a href={href} className={cn(link, 'mt-5 self-start')}>
            {toArticle ? kit.tx('اقرأ المقال', 'Read the article') : kit.tx('كل المقالات', 'All articles')}<Arrow className="size-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

/* ───────────── Card: arched niche in a paper mount, honest stock note ───────────── */

function NicheCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const note = stockNote(p);
  const noteText = note && note.kind !== 'out' ? stockText(note) : null;
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const list = layout === 'list';
  return (
    <article className={cn('group relative flex h-full rounded-[var(--sf-radius-card)] border border-border bg-surface p-2.5 shadow-[var(--sf-shadow-card)] sm:p-3', list ? 'flex-row gap-3' : 'flex-col')} data-card="khazaf">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 focus-visible:outline-none', list && 'flex flex-1 items-center gap-3')}>
        <span className={cn('relative block', list && 'w-24 shrink-0 sm:w-28')}>
          <Photo p={p} eager={eager} className={cn('!aspect-[3/4]', ARCH, out && 'opacity-60 sepia-[.35]')} />
          <Badge p={p} className="absolute bottom-2.5 start-2.5" />
        </span>
        <span className={cn('block min-w-0', list ? 'text-start' : 'mt-3 text-center')}>
          <span className="line-clamp-2 font-[family-name:var(--sf-font-heading)] text-[17px] font-bold leading-snug text-fg group-hover:text-brand-700 sm:text-[19px] dark:group-hover:text-brand-300">{name}</span>
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className={cn('mt-1 text-[14px]', !list && 'justify-center')} />
          <Stars productId={p.id} className={cn('mt-1', !list && 'justify-center')} />
        </span>
      </a>
      <div className={cn('mt-auto flex flex-col items-center gap-2 pt-2.5', list && 'w-28 shrink-0 justify-center')}>
        {noteText && <p className="rounded-full border border-dashed border-brand-600 px-2.5 py-0.5 text-center text-[12px] font-semibold text-brand-700 dark:border-brand-300 dark:text-brand-300">{kit.l(noteText)}</p>}
        {quick ? (
          <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-fg/25 text-[13px] font-semibold text-fg transition-colors hover:border-brand-600 hover:bg-brand-600 hover:text-white">
            <Plus className="size-4" aria-hidden="true" />{kit.t.add}
          </button>
        ) : (
          <a href={kit.href.product(p.id)} aria-label={`${out ? kit.t.soldOut : kit.tx('اختر الخيارات', 'Choose options')}: ${name}`}
            className={cn('inline-flex h-10 w-full items-center justify-center rounded-full text-[13px] font-semibold underline-offset-4 hover:underline', out ? 'text-muted' : 'text-fg')}>
            {out ? kit.t.soldOut : kit.tx('اختر الخيارات', 'Choose options')}
          </a>
        )}
      </div>
      <WishButton p={p} className="absolute top-4 end-4 size-10" />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Footer ───────────── */

function PaperFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = 'inline-flex min-h-8 items-center text-muted hover:text-fg hover:underline underline-offset-4';
  const col = (h: string, items: { id: string; label: string; href: string; external?: boolean }[], extra?: ReactNode) => (
    <nav aria-label={h} className="min-w-0">
      <h2 className="font-[family-name:var(--sf-font-heading)] text-lg font-bold text-fg">{h}</h2>
      <ul className="mt-3 space-y-1 text-sm">
        {items.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}
        {extra}
      </ul>
    </nav>
  );
  return (
    <footer className="mt-24 border-t border-dashed border-border bg-surface-2" data-theme-footer="khazaf">
      <div className={cn(wrap, 'grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]')}>
        <div className="min-w-0">
          <p className="inline-block max-w-full truncate rounded-[4px] border-[3px] border-double border-fg/70 px-3 py-0.5 font-[family-name:var(--sf-font-heading)] text-2xl font-bold text-fg">{parts.storeName}</p>
          {parts.about && <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">{parts.about}</p>}
          <div className="mt-4">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        {col(parts.headings.shop, parts.shop)}
        {col(parts.headings.care, parts.care, parts.careExtras(a))}
        {col(parts.headings.policies, parts.policies)}
      </div>
      <p className={cn(wrap, 'pb-8 text-xs text-muted')}>{parts.careHours} · {parts.vatNote}</p>
      {parts.legal}
    </footer>
  );
}

/* ───────────── Paper, drawn in CSS ───────────── */

const css = (S: string) => {
  const paper = (ink: string, fibre: string) => `background-image:radial-gradient(${ink} 0.7px,transparent 1.1px),radial-gradient(${ink} 0.6px,transparent 1px),repeating-linear-gradient(97deg,transparent 0 9px,${fibre} 9px 10px,transparent 10px 23px);background-size:9px 9px,15px 13px,100% 100%;background-position:0 0,4px 7px,0 0`;
  return `${S} .min-h-screen.bg-bg{${paper('rgb(120 84 40 / .08)', 'rgb(120 84 40 / .025)')}}`
    + `${S}.dark .min-h-screen.bg-bg{${paper('rgb(255 236 205 / .04)', 'rgb(255 236 205 / .015)')}}`
    + `${S} .kz-ruled{background-image:repeating-linear-gradient(to bottom,transparent 0 35px,color-mix(in oklab,var(--border) 75%,transparent) 35px 36px)}`
    + `@media (prefers-reduced-motion:no-preference){${S} [data-card=khazaf]{transition:transform .35s ease,box-shadow .35s ease}${S} [data-card=khazaf]:hover{transform:translateY(-3px)}}`;
};

export default defineTheme(meta, {
  Header: StampHeader,
  Footer: PaperFooter,
  Hero: ArchHero,
  ProductCard: NicheCard,
  sections: { maker: Maker, journal: Journal },
  css,
});
