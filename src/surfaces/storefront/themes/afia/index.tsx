// «عافية»: a calm, clinical store for pharmacies, health and supplements. Search comes first on every screen, the
// categories become «shop by need» tiles, products read as rows, and the product page adds a leaflet panel (usage,
// warnings, storage) built only from the merchant's own product fields. The theme adds no health wording of its own.
import { Fragment, type ReactNode } from 'react';
import {
  Apple, Archive, ArrowLeft, ArrowRight, Baby, BookOpen, Droplets, Dumbbell, Eye, Gift, House, Leaf,
  Pill, Plus, Scissors, ShoppingBag, Smile, SprayCan, Thermometer, TriangleAlert, type LucideIcon,
} from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps } from '../contract';
import { choiceCount, leafletOf, needIcon, type LeafletKey, type NeedIcon } from './logic';
import meta from './meta';

const ICONS: Record<NeedIcon, LucideIcon> = {
  pill: Pill, skin: Droplets, baby: Baby, sport: Dumbbell, hair: Scissors, tooth: Smile, eye: Eye, device: Thermometer, leaf: Leaf,
  scent: SprayCan, gift: Gift, home: House, bag: ShoppingBag, food: Apple, plus: Plus,
};
const SEC = 'pt-[var(--sf-section,3.5rem)] sm:pt-[var(--sf-section-sm,3.5rem)]';
const H2 = 'text-[length:var(--sf-h2-sm,22px)] leading-snug text-fg sm:text-[length:var(--sf-h2,26px)]';
const CHIP_ICON = 'grid shrink-0 place-items-center rounded-[10px] bg-brand-600/10 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300';

function Mark({ className }: { className?: string }) {
  return <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-[9px] bg-brand-600 text-white ${className ?? ''}`}><Plus className="size-5" strokeWidth={3} /></span>;
}

/** Search-first header: the search box is the widest thing in the header on every screen; needs run beneath it. */
function AfiaHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface" data-theme-header="afia">
      <div className={cn(wrap, 'flex flex-wrap items-center gap-x-2 gap-y-0 lg:flex-nowrap lg:gap-6')}>
        <div className="flex h-14 min-w-0 items-center gap-1 sm:h-[68px]">
          <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
          <a href={kit.href.home()} className="flex min-w-0 items-center gap-2 font-[family-name:var(--sf-font-heading)] text-lg font-semibold text-fg sm:text-xl">
            {!parts.logoSrc && <Mark />}<span className="truncate max-sm:max-w-[46vw]">{parts.logo}</span>
          </a>
        </div>
        <div className="order-last w-full pb-3 lg:order-none lg:max-w-2xl lg:flex-1 lg:pb-0 [&_form]:w-full [&_input]:h-12 [&_input]:w-full [&_input]:rounded-[var(--sf-radius-input)] [&_input]:border-border [&_input]:bg-surface-2 [&_input]:ps-10 [&_input]:text-[15px]" data-afia-search="">
          {parts.search}
        </div>
        <div className="ms-auto flex items-center gap-0.5">
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      {parts.nav.length > 0 && (
        <nav aria-label={kit.t.cats} className="border-t border-border bg-bg">
          <ul className={cn(wrap, 'scrollbar-thin flex h-11 items-center gap-1 overflow-x-auto')}>
            {parts.nav.map((n) => (
              <li key={n.id} className="shrink-0">
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-8 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors', n.current ? 'bg-brand-600 text-white' : 'text-muted hover:bg-surface-2 hover:text-fg')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {parts.drawer}
    </header>
  );
}

/** A calm opening panel: the merchant's headline and text beside a picture, with the first needs as shortcuts. */
function CalmHero({ kit, section, title, headingId, home, products, categories }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const pic = home.image(section.image);
  const product = pic.product ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-5 sm:pt-8')} data-theme-section="afia-hero">
      <div className="grid overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:p-14">
          <p className="inline-flex w-fit max-w-full items-center gap-2 rounded-full bg-surface-2 px-3 py-1 text-[13px] font-medium text-muted"><span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand-600" /><span className="truncate">{home.storeName}</span></p>
          <h1 id={headingId} className="mt-4 text-[30px] leading-[1.25] text-fg [overflow-wrap:anywhere] sm:text-[length:var(--sf-h1,44px)]" dir="auto">{title}</h1>
          {section.body && <p className="mt-3 max-w-lg leading-relaxed text-muted" dir="auto">{section.body}</p>}
          <div className="mt-6">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700">
              {kit.t.heroCta}<Arrow className="size-4" aria-hidden="true" />
            </a>
          </div>
          {categories.length > 1 && (
            <ul className="mt-6 flex flex-wrap gap-2 max-sm:hidden" aria-label={kit.t.cats}>
              {categories.slice(0, 4).map((c) => {
                const I = ICONS[needIcon(c.name)];
                return <li key={c.id}><a href={kit.href.category(c.id)} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-3.5 text-[13px] font-medium text-fg hover:border-brand-600"><I className="size-4 text-brand-700 dark:text-brand-300" aria-hidden="true" />{kit.l(c.name)}</a></li>;
              })}
            </ul>
          )}
        </div>
        <div className="relative bg-surface-2 max-md:aspect-[16/10] md:min-h-[360px]">
          {pic.src ? <img src={pic.src} alt="" className="absolute inset-0 size-full object-cover" />
            : product ? <Photo p={product} eager variant="hero" className="!absolute inset-0 !aspect-auto size-full !rounded-none" /> : null}
        </div>
      </div>
    </section>
  );
}

/** Shop by need: each category as a tile with a neutral icon, its name and its real product count. */
function ShopByNeed({ kit, title, headingId, categories }: SectionProps) {
  const { cn, wrap } = kit.ui;
  if (!categories.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="afia-needs">
      <div className="mb-4 flex items-end justify-between gap-4 sm:mb-5">
        <h2 id={headingId} className={H2}>{title}</h2>
        <a href={kit.href.all()} className="shrink-0 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}</a>
      </div>
      <ul className={cn('grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3', categories.length >= 6 ? 'lg:grid-cols-6' : categories.length >= 4 ? 'lg:grid-cols-4' : '')}>
        {categories.map((c) => {
          const I = ICONS[needIcon(c.name)];
          return (
            <li key={c.id}>
              <a href={kit.href.category(c.id)} className="group flex h-full flex-col items-start gap-3 rounded-[var(--sf-radius-card)] border border-border bg-surface p-3.5 transition-colors hover:border-brand-600 sm:p-4">
                <span className={cn(CHIP_ICON, 'size-11')}><I className="size-5" aria-hidden="true" /></span>
                <span className="w-full min-w-0">
                  <span className="line-clamp-2 text-[15px] [overflow-wrap:anywhere] font-semibold leading-snug text-fg">{kit.l(c.name)}</span>
                  <span className="mt-0.5 block text-[13px] text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const LEAF_ICON: Record<LeafletKey, LucideIcon> = { usage: BookOpen, warnings: TriangleAlert, storage: Archive };

/** Row card: thumbnail, brand or category, name, real facts (choices, leaflet fields), price and a clear add button. */
function RowCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const name = kit.l(p.name);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const row = layout === 'list';
  const n = choiceCount(p);
  const leaf = leafletOf(p.x?.attrs);
  const has = (['usage', 'warnings', 'storage'] as const).filter((k) => leaf[k]);
  const by = p.x?.brand ? kit.l(p.x.brand.name) : kit.l(p.catName);
  const choose = kit.tx('اختر', 'Choose');
  return (
    <article className={cn('group relative flex h-full rounded-[var(--sf-radius-card)] border border-border bg-surface p-3 transition-colors hover:border-brand-600/60', row ? 'flex-row gap-3 sm:gap-4' : 'flex-col gap-3')} data-card="afia">
      <a href={kit.href.product(p.id)} tabIndex={-1} aria-hidden="true" className={cn('relative block shrink-0', row ? 'w-24 sm:w-28' : 'w-full')}>
        <Photo p={p} eager={eager} className={cn('aspect-square rounded-[var(--sf-radius-image)]', out && 'opacity-60')} />
      </a>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="block truncate pe-10 text-[12px] font-semibold text-brand-700 dark:text-brand-300">{by}</span>
        <a href={kit.href.product(p.id)} className="mt-0.5 line-clamp-2 pe-8 text-[15px] font-semibold leading-snug text-fg [overflow-wrap:anywhere] hover:underline hover:underline-offset-4">{name}</a>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted empty:hidden">
          <Badge p={p} />
          {n && <span className="rounded-full bg-surface-2 px-2 py-0.5 tabular-nums">{kit.tx(`${n} خيارات`, `${n} options`)}</span>}
          {has.map((k) => {
            const I = LEAF_ICON[k];
            return <span key={k} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5"><I className="size-3.5" aria-hidden="true" />{kit.l(leaf[k]!.label)}</span>;
          })}
        </div>
        <Stars productId={p.id} className="mt-1" />
        <div className="mt-auto flex items-end justify-between gap-2 pt-2.5">
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0 text-[16px] font-semibold" />
          {quick ? (
            <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[var(--sf-radius-btn)] bg-brand-600 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-700">
              <Plus className="size-4" aria-hidden="true" />{kit.tx('أضف', 'Add')}
            </button>
          ) : !out ? (
            <a href={kit.href.product(p.id)} aria-label={`${choose}: ${name}`} className="inline-flex h-10 shrink-0 items-center rounded-[var(--sf-radius-btn)] border border-brand-600 px-3.5 text-[13px] font-semibold text-brand-700 hover:bg-brand-600 hover:text-white dark:text-brand-300">{choose}</a>
          ) : null}
        </div>
      </div>
      <WishButton p={p} className="absolute top-2 end-2 size-9" />
      <CardApps p={p} />
    </article>
  );
}

/** The usage, warnings and storage fields the merchant filled, as a panel; nothing at all when none is filled. */
function Leaflet({ kit, product }: { kit: ProductPageProps['kit']; product: ProductPageProps['product'] }) {
  const { cn } = kit.ui;
  const leaf = leafletOf(product.x?.attrs);
  const keys = (['usage', 'warnings', 'storage'] as const).filter((k) => leaf[k]);
  if (!keys.length) return null;
  return (
    <section aria-labelledby="afia-leaf-h" className="rounded-[var(--sf-radius-card)] border border-border bg-surface p-5" data-afia-leaflet="">
      <h2 id="afia-leaf-h" className="text-[15px] font-semibold text-fg">{kit.tx('معلومات الاستخدام', 'Usage information')}</h2>
      <p className="mt-0.5 text-[12px] text-muted">{kit.tx('من بيانات المنتج كما أدخلها المتجر.', 'From the product details as the store entered them.')}</p>
      <dl className="mt-4 space-y-3">
        {keys.map((k) => {
          const I = LEAF_ICON[k];
          const warn = k === 'warnings';
          return (
            <div key={k} className={cn('flex gap-3 rounded-[10px] p-3', warn ? 'border border-amber-300 bg-amber-50 dark:border-amber-700/60 dark:bg-amber-950/40' : 'bg-surface-2')}>
              <I className={cn('mt-0.5 size-5 shrink-0', warn ? 'text-amber-800 dark:text-amber-300' : 'text-brand-700 dark:text-brand-300')} aria-hidden="true" />
              <div className="min-w-0">
                <dt className={cn('text-[13px] font-semibold', warn ? 'text-amber-950 dark:text-amber-100' : 'text-fg')}>{kit.l(leaf[k]!.label)}</dt>
                <dd className={cn('mt-0.5 whitespace-pre-line text-[14px] leading-relaxed [overflow-wrap:anywhere]', warn ? 'text-amber-950 dark:text-amber-100' : 'text-muted')} dir="auto">{kit.l(leaf[k]!.value)}</dd>
              </div>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/** Product page: a narrow sticky gallery, the info column in the theme's order, and the leaflet panel after buying. */
function AfiaProduct({ kit, product, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout={layout.gallery}>
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:gap-14">
        <div className="md:sticky md:top-36 md:self-start">{gallery}</div>
        <div className="min-w-0 space-y-6">
          {layout.order.map((k) => (
            <Fragment key={k}>
              {parts[k]}
              {k === 'buy' && <Leaflet kit={kit} product={product} />}
            </Fragment>
          ))}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

function AfiaFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = 'inline-flex min-h-8 items-center text-muted hover:text-fg';
  const col = (heading: string, children: ReactNode) => (
    <nav aria-label={heading}>
      <h2 className="text-[13px] font-semibold text-fg">{heading}</h2>
      <ul className="mt-2 space-y-0.5 text-sm">{children}</ul>
    </nav>
  );
  return (
    <footer className="mt-20 border-t border-border bg-surface" data-theme-footer="afia">
      <div className={cn(wrap, 'grid gap-10 py-12 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]')}>
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-[family-name:var(--sf-font-heading)] text-xl font-semibold text-fg"><Mark /><span className="min-w-0 [overflow-wrap:anywhere]">{parts.storeName}</span></p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{parts.about}</p>
          <p className="mt-3 text-[13px] text-muted">{parts.careHours}</p>
          <div className="mt-4">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap gap-x-5 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        {col(parts.headings.shop, parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
        {col(parts.headings.care, <>{parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}{parts.careExtras(a)}</>)}
        {col(parts.headings.policies, parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
      </div>
      <p className={cn(wrap, 'border-t border-border py-4 text-xs text-muted')}>{parts.vatNote}</p>
      {parts.legal}
    </footer>
  );
}

const css = (S: string) => [
  `${S} [data-afia-search] input:focus{border-color:var(--color-brand-600);box-shadow:0 0 0 4px color-mix(in oklab,var(--color-brand-500) 18%,transparent);background:var(--surface)}`,
  `${S} [data-card=afia] a:focus-visible,${S} [data-card=afia] button:focus-visible,${S} [data-theme-section^=afia] a:focus-visible{outline:2px solid var(--color-brand-600);outline-offset:2px}`,
].join('\n');

export default defineTheme(meta, {
  Header: AfiaHeader,
  Footer: AfiaFooter,
  Hero: CalmHero,
  ProductCard: RowCard,
  ProductPage: AfiaProduct,
  sections: { categories: ShopByNeed },
  css,
});
