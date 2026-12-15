// «عود»: luxury perfume and oud. The header, the hero «stage», the product photo and the footer are islands of night
// with a gold hairline (also in light mode); the rest of the page is ivory by day and deep brown-black by night.
// Products sit in arch frames. Scent notes, concentration, sizes and set contents come only from the product data.
import { ArrowLeft, ArrowRight, Gift, ShoppingBag } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import meta from './meta';
import { concentration, giftRank, isGiftSet, scentNotes, setSaving, volumes, type NoteTier, type Tier } from './notes';

type P = ProductCardProps['product'];
/** An island that always wears the night palette (`dark` turns on the dark: variants of every piece inside). */
const NIGHT = 'dark oud-night';
const H2 = 'text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]';
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500';

/** A small gold diamond between two hairlines: the theme's signature ornament. */
function Ornament({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`flex items-center justify-center gap-2 ${className ?? ''}`}>
      <span className="h-px w-8 bg-brand-400/70" /><span className="size-1.5 rotate-45 bg-brand-400" /><span className="h-px w-8 bg-brand-400/70" />
    </span>
  );
}
const Spot = () => <span aria-hidden="true" className="oud-spot pointer-events-none absolute inset-0" />;

function NightHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30" data-theme-header="oud">
      <div className={cn(NIGHT, 'border-b border-brand-600/50')}>
        <div className={cn(wrap, 'grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-2 sm:h-[76px]')}>
          <div className="flex min-w-0 items-center gap-0.5">
            <span className="-ms-2">{parts.menuButton}</span>
            <span className="hidden md:block">{parts.searchLink}</span>
          </div>
          <a href={kit.href.home()} dir="auto" className={cn('block max-w-[44vw] truncate text-center font-[family-name:var(--sf-font-heading)] text-xl font-medium text-brand-300 sm:max-w-[36vw] sm:text-[28px]', focus)}>{parts.logo}</a>
          <div className="flex items-center justify-end gap-0.5">
            <span className="md:hidden">{parts.searchLink}</span>
            {parts.currency}
            <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
            <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
            {parts.bag}
          </div>
        </div>
        {parts.nav.length > 0 && (
          <nav aria-label={kit.t.cats} className="hidden border-t border-border lg:block">
            <ul className={cn(wrap, 'flex h-11 items-center justify-center gap-9')}>
              {parts.nav.map((n) => (
                <li key={n.id}><a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-10 items-center border-b text-[13px] tracking-wide transition-colors', n.current ? 'border-brand-400 text-brand-300' : 'border-transparent text-muted hover:text-fg', focus)}>{n.label}</a></li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      {parts.drawer}
    </header>
  );
}

const TIER_NAME: Record<Tier, { ar: string; en: string }> = { top: { ar: 'المقدمة', en: 'Top' }, heart: { ar: 'القلب', en: 'Heart' }, base: { ar: 'القاعدة', en: 'Base' } };

/** The hero as a stage: one product in a lit arch, its real notes on one line, the merchant's headline beside it. */
function Stage({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const pic = home.image(section.image);
  const p = pic.product ?? home.featured(1)[0] ?? products.find((x) => kit.hasPhoto(x.id)) ?? products[0];
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const notes = p ? scentNotes(p, kit.lang) : [];
  const words = section.body?.trim() || (p ? kit.l(p.blurb) : home.about);
  const cta = section.link ? kit.href.resolve(section.link) : p ? kit.href.product(p.id) : kit.href.all();
  return (
    <section aria-labelledby={headingId} className={cn(NIGHT, 'relative overflow-hidden')} data-theme-section="oud-stage">
      <Spot />
      <div className={cn(wrap, 'relative grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-16 lg:py-20')}>
        <div className="order-2 text-center lg:order-1 lg:text-start">
          <p className="text-[12px] font-medium tracking-[0.24em] text-brand-300">{p ? kit.l(p.catName) : home.storeName}</p>
          <h1 id={headingId} className="mt-3 line-clamp-3 text-[30px] leading-[1.25] text-fg sm:text-[length:var(--sf-h1)] lg:text-[52px]" dir="auto">{title}</h1>
          {words && <p className="mx-auto mt-4 line-clamp-3 max-w-xl leading-relaxed text-muted lg:mx-0" dir="auto">{words}</p>}
          {notes.length > 0 && (
            <dl className="mx-auto mt-6 flex max-w-xl flex-wrap justify-center gap-x-6 gap-y-2 text-sm lg:mx-0 lg:justify-start">
              {notes.map((n) => <div key={n.tier} className="flex gap-1.5"><dt className="text-brand-300">{kit.l(TIER_NAME[n.tier])}</dt><dd className="text-fg">{n.notes.slice(0, 2).join(kit.lang === 'ar' ? '، ' : ', ')}</dd></div>)}
            </dl>
          )}
          <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
            <a href={cta} className={cn('inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-7 text-sm font-semibold text-white transition-colors hover:bg-brand-700', focus)}>
              {section.link ? kit.tx('تسوّق الآن', 'Shop now') : kit.tx('اكتشف القطعة', 'Discover it')}<Arrow className="size-4" aria-hidden="true" />
            </a>
            <a href={kit.href.all()} className={cn('inline-flex h-12 items-center rounded-[var(--sf-radius-btn)] border border-brand-400/60 px-6 text-sm font-semibold text-fg transition-colors hover:border-brand-300', focus)}>{kit.t.viewAll}</a>
          </div>
        </div>
        {p && (
          <figure className="order-1 mx-auto w-full max-w-[220px] sm:max-w-[340px] lg:order-2 lg:max-w-[420px]">
            <a href={kit.href.product(p.id)} className={cn('block rounded-t-full p-2 ring-1 ring-brand-400/50', focus)} aria-label={kit.l(p.name)}>
              {pic.src ? <img src={pic.src} alt="" className="aspect-[4/5] w-full rounded-t-full object-cover" />
                : <Photo p={p} eager variant="hero" className="!aspect-[4/5] !rounded-b-[var(--sf-radius-image)] !rounded-t-full" />}
            </a>
            <figcaption className="mt-4 text-center">
              <span className="line-clamp-1 font-[family-name:var(--sf-font-heading)] text-lg text-fg" dir="auto">{kit.l(p.name)}</span>
              <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="mt-1 justify-center text-sm text-muted" />
              {kit.soldOut(p) && <span className="mt-1 block text-xs font-semibold tracking-wide text-brand-300">{kit.t.soldOut}</span>}
            </figcaption>
          </figure>
        )}
      </div>
    </section>
  );
}

/** Add straight to the bag when nothing needs choosing; otherwise a link to the product (or a quiet sold-out line). */
function BuyLink({ kit, p, className }: { kit: ThemeKit; p: P; className?: string }) {
  const { cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const base = cn('inline-flex min-h-10 items-center justify-center gap-1.5 border-b text-[13px] font-semibold tracking-wide transition-colors', focus, className);
  if (out) return <span className={cn(base, 'border-transparent text-muted')}>{kit.t.soldOut}</span>;
  if (kit.quickAdd(p) && kit.canOrder) return (
    <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`} className={cn(base, 'border-brand-600 text-fg hover:text-brand-700 dark:border-brand-400 dark:hover:text-brand-300')}>
      <ShoppingBag className="size-4" aria-hidden="true" />{kit.t.add}
    </button>
  );
  return <a href={kit.href.product(p.id)} aria-label={`${kit.tx('اختر الخيارات', 'Choose options')}: ${name}`} className={cn(base, 'border-border text-fg hover:border-brand-600')}>{kit.tx('اختر الخيارات', 'Choose options')}</a>;
}

/** Vitrine card: the photo in an arch with a gold hairline, the name centred in the heading face, real facts only. */
function ArchCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const list = layout === 'list';
  const conc = concentration(p, kit.lang);
  const vols = volumes(p, kit.lang);
  return (
    <article className={cn('group relative flex h-full', list ? 'flex-row items-center gap-4 border-b border-border pb-4' : 'flex-col')} data-card="oud">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 rounded-t-full', focus, list ? 'flex flex-1 items-center gap-4' : 'flex flex-1 flex-col')}>
        <span className={cn('relative block shrink-0 rounded-t-full p-1.5 ring-1 ring-brand-600/35 transition-[box-shadow] group-hover:ring-brand-600 dark:ring-brand-400/40 dark:group-hover:ring-brand-300', list && 'w-24 sm:w-28')}>
          <Photo p={p} eager={eager} className={cn('!aspect-[3/4] !rounded-b-[var(--sf-radius-image)] !rounded-t-full bg-surface-2', out && 'opacity-60 grayscale-[35%]')} />
        </span>
        <span className={cn('block min-w-0', list ? 'text-start' : 'mt-4 text-center')}>
          <span className="block text-[11px] font-medium tracking-[0.18em] text-brand-700 dark:text-brand-300">{conc ?? kit.l(p.catName)}</span>
          <span className="mt-1 line-clamp-2 font-[family-name:var(--sf-font-heading)] text-[17px] leading-snug text-fg" dir="auto">{kit.l(p.name)}</span>
          {vols.length > 1 && <span className="mt-1 block truncate text-xs text-muted tabular-nums" dir="auto">{vols.join(' · ')}</span>}
          <span className={cn('flex', !list && 'justify-center')}><Stars productId={p.id} className="mt-1" /></span>
          <span className={cn('mt-1.5 flex', !list && 'justify-center')}><Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[15px]" /></span>
        </span>
      </a>
      <div className={cn(list ? 'shrink-0' : 'mt-2 flex justify-center')}><BuyLink kit={kit} p={p} /></div>
      <Badge p={p} className={cn('absolute', list ? 'top-1 start-1' : 'top-[42%] start-3')} />
      <WishButton p={p} className={cn('absolute size-10', list ? 'top-1 end-1' : 'top-[42%] end-3')} />
      <CardApps p={p} />
    </article>
  );
}

/** Sets & gifts: bundles first (with what they hold and the real saving), then gift products. */
function GiftSets({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Price, Badge } = kit.ui;
  const pool = section.source ? home.productsFor(section.source) : products.filter(isGiftSet).map((p, i) => ({ p, i })).sort((a, b) => giftRank(a.p) - giftRank(b.p) || a.i - b.i).map((x) => x.p);
  const list = pool.slice(0, 4);
  if (!list.length) return null;
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="oud-gifts">
      <div className="mb-8 text-center">
        <Ornament />
        <h2 id={headingId} className={cn(H2, 'mt-3')}>{title}</h2>
        {section.body && <p className="mx-auto mt-3 max-w-xl text-muted" dir="auto">{section.body}</p>}
      </div>
      <ul className="grid gap-5 md:grid-cols-2">
        {list.map((p) => {
          const parts = p.x?.bundle ?? [];
          const save = setSaving(p.x?.partsSum, kit.fromPrice(p));
          return (
            <li key={p.id} className="relative flex gap-4 rounded-[var(--sf-radius-card)] border border-border bg-surface p-3 sm:gap-6 sm:p-5">
              <a href={kit.href.product(p.id)} className={cn('relative block w-28 shrink-0 self-start sm:w-40', focus)} aria-label={kit.l(p.name)}>
                <Photo p={p} className={cn('!aspect-[4/5]', kit.soldOut(p) && 'opacity-60')} />
                <Badge p={p} className="absolute top-2 start-2" />
              </a>
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.16em] text-brand-700 dark:text-brand-300"><Gift className="size-3.5" aria-hidden="true" />{kit.l(p.catName)}</p>
                <h3 className="mt-1 line-clamp-2 font-[family-name:var(--sf-font-heading)] text-lg leading-snug text-fg" dir="auto"><a href={kit.href.product(p.id)} className="hover:underline">{kit.l(p.name)}</a></h3>
                {parts.length > 0 ? (
                  <div className="mt-2">
                    <p className="text-xs font-semibold text-fg">{kit.tx('في الطقم', 'In the set')}</p>
                    <ul className="mt-1 space-y-0.5 text-[13px] text-muted">
                      {parts.slice(0, 4).map((x) => <li key={x.sku} className="flex gap-1.5"><span className="tabular-nums">{x.qty}×</span><span className="line-clamp-1" dir="auto">{x.name ? kit.l(x.name) : x.sku}</span></li>)}
                      {parts.length > 4 && <li className="tabular-nums">+{parts.length - 4}</li>}
                    </ul>
                  </div>
                ) : <p className="mt-2 line-clamp-2 text-[13px] text-muted" dir="auto">{kit.l(p.blurb)}</p>}
                <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-1 pt-3">
                  <div>
                    <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[15px]" />
                    {save !== null && <p className="text-xs font-medium text-brand-700 dark:text-brand-300">{kit.tx(`أقل بـ ${kit.money(save)} من شراء القطع منفصلة`, `${kit.money(save)} less than the pieces apart`)}</p>}
                  </div>
                  <BuyLink kit={kit} p={p} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {section.link && (
        <p className="mt-6 text-center"><a href={kit.href.resolve(section.link)} className={cn('inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300', focus)}>{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a></p>
      )}
    </section>
  );
}

/** Categories as a row of arches (the first product photo of each, real counts). */
function ArchCategories({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="oud-categories">
      <div className="mb-8 text-center"><Ornament /><h2 id={headingId} className={cn(H2, 'mt-3')}>{title}</h2></div>
      <ul className="scrollbar-thin -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="w-28 shrink-0 sm:w-36">
              <a href={kit.href.category(c.id)} className={cn('group block rounded-t-full text-center', focus)}>
                <span className="block rounded-t-full p-1 ring-1 ring-brand-600/35 group-hover:ring-brand-600 dark:ring-brand-400/40">
                  {p ? <Photo p={p} variant="thumb" className="!aspect-[3/4] !rounded-b-sm !rounded-t-full" /> : <span className="block aspect-[3/4] rounded-t-full bg-surface-2" aria-hidden="true" />}
                </span>
                <span className="mt-2 line-clamp-1 font-[family-name:var(--sf-font-heading)] text-[15px] text-fg">{kit.l(c.name)}</span>
                <span className="block text-xs text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Top, heart and base as a stepped pyramid: narrow at the top, widest at the base. */
function ScentPyramid({ kit, tiers }: { kit: ThemeKit; tiers: NoteTier[] }) {
  const { cn } = kit.ui;
  const width: Record<Tier, string> = { top: 'sm:w-[66%]', heart: 'sm:w-[83%]', base: 'sm:w-full' };
  return (
    <section aria-labelledby="oud-notes-h" className="rounded-[var(--sf-radius-card)] border border-border bg-surface p-4 sm:p-5" data-oud-notes="">
      <h2 id="oud-notes-h" className="text-center font-[family-name:var(--sf-font-heading)] text-lg text-fg">{kit.tx('هرم النفحات', 'Scent pyramid')}</h2>
      <Ornament className="mt-2" />
      <ol className="mt-4 flex flex-col items-center gap-2">
        {tiers.map((t) => (
          <li key={t.tier} className={cn('w-full rounded-sm border border-border bg-surface-2 px-3 py-2.5 text-center', width[t.tier])}>
            <span className="block text-[11px] font-semibold tracking-[0.2em] text-brand-700 dark:text-brand-300">{kit.l(TIER_NAME[t.tier])}</span>
            <span className="mt-1 block text-sm text-fg" dir="auto">{t.notes.join(kit.lang === 'ar' ? ' · ' : ' · ')}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The product page: the photos on a night stage (sticky on wide screens), the info beside, the notes under the title. */
function StagePage({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const tiers = scentNotes(p, kit.lang);
  const info: ReactNode[] = [];
  for (const k of layout.order) {
    info.push(<Fragment key={k}>{parts[k]}</Fragment>);
    if (k === 'header' && tiers.length) info.push(<ScentPyramid key="notes" kit={kit} tiers={tiers} />);
  }
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="oud-stage">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-14">
        <div className={cn(layout.sticky === 'gallery' && 'md:sticky md:top-28 md:self-start', layout.gallery === 'end' && 'md:order-2')}>
          <div className={cn(NIGHT, 'relative overflow-hidden rounded-[var(--sf-radius-card)] p-4 max-sm:-mx-4 max-sm:rounded-none sm:p-8')}>
            <Spot />
            <div className="relative">{gallery}</div>
          </div>
        </div>
        <div className={cn('min-w-0 space-y-6', layout.sticky === 'info' && 'md:sticky md:top-28 md:self-start')}>{info}</div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

function NightFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = cn('inline-block py-1 text-muted transition-colors hover:text-brand-300', focus);
  const col = (label: string, body: ReactNode) => (
    <nav aria-label={label}><h2 className="text-[12px] font-semibold tracking-[0.2em] text-brand-300">{label}</h2><ul className="mt-3 space-y-1 text-sm">{body}</ul></nav>
  );
  return (
    <footer className={cn(NIGHT, 'mt-24 border-t border-brand-600/50')} data-theme-footer="oud">
      <div className={cn(wrap, 'py-14')}>
        <div className="text-center">
          <p className="line-clamp-2 font-[family-name:var(--sf-font-heading)] text-3xl text-brand-300">{parts.storeName}</p>
          <Ornament className="mt-3" />
          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-muted">{parts.about}</p>
          <div className="mt-4 flex justify-center">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap justify-center gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        <div className="mt-12 grid gap-8 border-t border-border pt-10 sm:grid-cols-3">
          {col(parts.headings.shop, parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
          {col(parts.headings.care, <>{parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}{parts.careExtras(a)}</>)}
          {col(parts.headings.policies, parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
        </div>
        <p className="mt-10 text-center text-xs text-muted">{parts.careHours} · {parts.vatNote}</p>
      </div>
      {parts.legal}
    </footer>
  );
}

const NIGHT_VARS = '--bg:#0e0b09;--surface:#17120e;--surface-2:#211a14;--border:#3a2e22;--fg:#f4ece0;--muted:#c4b49e;--subtle:#9a8a75';

export default defineTheme(meta, {
  Header: NightHeader,
  Footer: NightFooter,
  Hero: Stage,
  ProductCard: ArchCard,
  ProductPage: StagePage,
  sections: { gifts: GiftSets, categories: ArchCategories },
  css: (S) => `${S} .oud-night{${NIGHT_VARS};background-color:var(--bg);color:var(--fg);color-scheme:dark}`
    + `${S} .oud-spot{background:radial-gradient(55% 60% at 50% 35%,color-mix(in srgb,var(--color-brand-400) 30%,transparent),transparent 72%)}`
    + `${S} [data-theme-section=oud-stage] .oud-spot{background:radial-gradient(40% 70% at ${'var(--oud-x,70%)'} 40%,color-mix(in srgb,var(--color-brand-400) 32%,transparent),transparent 72%)}`
    + `${S}[dir=rtl] [data-theme-section=oud-stage],${S} [dir=rtl] [data-theme-section=oud-stage]{--oud-x:30%}`
    + `@media (max-width:1023px){${S} [data-theme-section=oud-stage]{--oud-x:50%}}`,
});
