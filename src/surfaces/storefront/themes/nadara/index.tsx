// «نضارة»: skincare and make-up. A floating capsule header, a pastel hero with the product in a circle, skin-type
// chips that filter in place, a routine the merchant writes step by step, «shelf» cards on pastel tiles with shade
// dots, and ingredients / how to use on the product page. Every fact comes from the merchant's data.
import { ArrowLeft, ArrowRight, Plus, Search } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import meta from './meta';
import { hasSkin, howToUse, ingredients, matchStep, routineSteps, shades, skinChips, skinTypes } from './beauty';

type P = ProductCardProps['product'];
const H2 = 'text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]';
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500';
const TINT = 'bg-brand-100/60 dark:bg-surface-2';
const SEC = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';

function CapsuleHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 bg-bg pb-2 pt-2 sm:pt-3" data-theme-header="nadara">
      <div className={wrap}>
        <div className="flex h-14 items-center gap-1 rounded-full bg-surface/95 px-1.5 shadow-[0_8px_30px_-18px_rgb(0_0_0/0.35)] ring-1 ring-border backdrop-blur sm:h-16 sm:px-3">
          <span className="lg:hidden">{parts.menuButton}</span>
          <a href={kit.href.home()} dir="auto" className={cn('ms-1 min-w-0 max-w-[46vw] truncate rounded-full font-[family-name:var(--sf-font-heading)] text-lg font-medium tracking-tight text-fg sm:max-w-[30vw] sm:text-xl', focus)}>{parts.logo}</a>
          <div className="mx-auto hidden min-w-0 max-w-md flex-1 px-4 md:block [&_form]:w-full [&_input]:h-10 [&_input]:w-full [&_input]:rounded-full [&_input]:bg-surface-2">{parts.search}</div>
          <div className="ms-auto flex items-center gap-0.5 md:ms-0">
            <span className="md:hidden">{parts.searchLink}</span>
            {parts.currency}
            <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
            <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
            <span className="grid place-items-center rounded-full bg-brand-50 dark:bg-surface-2">{parts.bag}</span>
          </div>
        </div>
        {parts.nav.length > 0 && (
          <nav aria-label={kit.t.cats} className="hidden lg:block">
            <ul className="flex h-12 items-center justify-center gap-1.5">
              {parts.nav.map((n) => (
                <li key={n.id}><a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-8 items-center rounded-full px-3.5 text-[13px] font-medium transition-colors', n.current ? 'bg-brand-600 text-white' : 'text-muted hover:bg-surface-2 hover:text-fg', focus)}>{n.label}</a></li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      {parts.drawer}
    </header>
  );
}

/** Pastel hero: the merchant's headline beside one product in a circle, with the real categories as pills. */
function GlowHero({ kit, section, title, headingId, home, products, categories }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const pic = home.image(section.image);
  const p = pic.product ?? home.featured(1)[0] ?? products[0];
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const words = section.body?.trim() || home.about;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-2')} data-theme-section="nadara-hero">
      <div className={cn(TINT, 'grid items-center gap-6 overflow-hidden rounded-[36px] px-5 py-8 sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12 lg:px-16 lg:py-16')}>
        <div className="order-2 lg:order-1">
          <h1 id={headingId} className="line-clamp-3 text-[30px] leading-[1.2] text-fg sm:text-[length:var(--sf-h1)]" dir="auto">{title}</h1>
          {words && <p className="mt-4 line-clamp-3 max-w-lg leading-relaxed text-muted" dir="auto">{words}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className={cn('inline-flex h-12 items-center gap-2 rounded-full bg-brand-600 px-7 text-sm font-semibold text-white transition-colors hover:bg-brand-700', focus)}>
              {kit.tx('تسوّق الآن', 'Shop now')}<Arrow className="size-4" aria-hidden="true" />
            </a>
          </div>
          {categories.length > 0 && (
            <ul className="mt-7 flex flex-wrap gap-2" aria-label={kit.t.cats}>
              {categories.slice(0, 5).map((c) => (
                <li key={c.id}><a href={kit.href.category(c.id)} className={cn('inline-flex h-10 items-center rounded-full bg-surface px-4 text-[13px] font-medium text-fg ring-1 ring-border transition-colors hover:ring-brand-600', focus)}>{kit.l(c.name)}</a></li>
              ))}
            </ul>
          )}
        </div>
        {p && (
          <div className="relative order-1 mx-auto w-full max-w-[230px] sm:max-w-[340px] lg:order-2 lg:max-w-[420px]">
            <a href={kit.href.product(p.id)} aria-label={kit.l(p.name)} className={cn('block rounded-full bg-surface p-2.5 ring-1 ring-border sm:p-4', focus)}>
              {pic.src ? <img src={pic.src} alt="" className="aspect-square w-full rounded-full object-cover" />
                : <Photo p={p} eager variant="hero" className="!aspect-square !rounded-full" />}
            </a>
            <div className="absolute -bottom-2 start-1/2 w-max max-w-[92%] -translate-x-1/2 rounded-2xl bg-surface px-4 py-2 text-center shadow-[0_10px_30px_-16px_rgb(0_0_0/0.4)] ring-1 ring-border rtl:translate-x-1/2">
              <span className="line-clamp-1 text-[13px] font-semibold text-fg" dir="auto">{kit.l(p.name)}</span>
              <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="justify-center text-[13px]" />
              {kit.soldOut(p) && <span className="block text-[11px] font-semibold text-muted">{kit.t.soldOut}</span>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** Shade dots from a swatch option or the product's colours (display only; the product page picks). */
function Shades({ kit, p }: { kit: ThemeKit; p: P }) {
  const list = shades(p, kit.lang, kit.colors(p));
  if (list.length < 2) return null;
  const shown = list.slice(0, 5);
  return (
    <ul className="flex items-center gap-1" aria-label={kit.tx(`${list.length} درجات`, `${list.length} shades`)}>
      {shown.map((s) => <li key={s.key} title={s.name}><span aria-hidden="true" className="block size-3.5 rounded-full ring-1 ring-black/15 dark:ring-white/25" style={{ background: s.hex }} /><span className="sr-only">{s.name}</span></li>)}
      {list.length > shown.length && <li className="ps-0.5 text-[11px] text-muted tabular-nums">+{list.length - shown.length}</li>}
    </ul>
  );
}

function AddPill({ kit, p }: { kit: ThemeKit; p: P }) {
  const { cn } = kit.ui;
  const name = kit.l(p.name);
  if (kit.soldOut(p)) return <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted">{kit.t.soldOut}</span>;
  if (kit.quickAdd(p) && kit.canOrder) return (
    <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
      className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700', focus)}><Plus className="size-5" aria-hidden="true" /></button>
  );
  return <a href={kit.href.product(p.id)} className={cn('inline-flex h-10 shrink-0 items-center rounded-full px-3 text-xs font-semibold text-brand-700 ring-1 ring-brand-600/40 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-surface-2', focus)} aria-label={`${kit.tx('اختر', 'Choose')}: ${name}`}>{kit.tx('اختر', 'Choose')}</a>;
}

/** Shelf card: the photo on a pastel tile and an info panel that overlaps its lower edge. */
function ShelfCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const list = layout === 'list';
  const skin = skinTypes(p, kit.lang);
  return (
    <article className={cn('group relative flex h-full', list ? 'flex-row items-stretch gap-3' : 'flex-col')} data-card="nadara">
      <a href={kit.href.product(p.id)} tabIndex={-1} aria-hidden="true" className={cn('block rounded-[var(--sf-radius-card)] p-2.5', TINT, list ? 'w-28 shrink-0 sm:w-36' : 'pb-9')}>
        <Photo p={p} eager={eager} className={cn('aspect-square transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.02]', out && 'opacity-60')} />
      </a>
      <div className={cn('relative flex min-w-0 flex-1 flex-col rounded-[18px] bg-surface p-3 shadow-[var(--sf-shadow-card)] ring-1 ring-border', !list && '-mt-7 mx-2')}>
        <span className="line-clamp-1 text-[11px] font-semibold text-brand-700 dark:text-brand-300">{skin.length ? skin.join(' · ') : kit.l(p.catName)}</span>
        <a href={kit.href.product(p.id)} className={cn('mt-0.5 line-clamp-2 min-h-[2.6em] rounded text-[14px] font-medium leading-snug text-fg hover:text-brand-700 dark:hover:text-brand-300', focus)} dir="auto">{kit.l(p.name)}</a>
        <div className="mt-1.5 flex min-h-4 items-center gap-2"><Shades kit={kit} p={p} /><Stars productId={p.id} /></div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0 flex-wrap text-[14px]" />
          <AddPill kit={kit} p={p} />
        </div>
      </div>
      <Badge p={p} className="absolute top-4 start-4" />
      <WishButton p={p} className="absolute top-3 end-3 size-10" />
      <CardApps p={p} />
    </article>
  );
}

/** Skin-type chips (from the products' «Skin type» field, else the categories) that filter the row in place. */
function SkinSection({ kit, section, title, headingId, home, products, categories }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const [on, setOn] = useState<string | null>(null);
  const pool = section.source ? home.productsFor(section.source) : products;
  if (!pool.length) return null;
  const chips = skinChips(pool, kit.lang);
  const byCat = chips.length === 0;
  const opts = byCat ? categories.filter((c) => pool.some((p) => p.cat === c.id)).map((c) => ({ key: c.id, label: kit.l(c.name) })) : chips.map((c) => ({ key: c.label, label: c.label }));
  const match = (p: P) => !on || (byCat ? p.cat === on : hasSkin(p, kit.lang, on));
  const hits = pool.filter(match);
  // Newest first (the «featured» row already shows the merchant's ranking), in-stock before sold out.
  const fresh = [...hits].sort((a, b) => b.added - a.added);
  const shown = [...fresh.filter((p) => !kit.soldOut(p)), ...fresh.filter((p) => kit.soldOut(p))].slice(0, 4);
  const more = on ? (byCat ? kit.href.category(on) : kit.href.search(on)) : kit.href.all();
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const chip = (key: string | null, label: string) => (
    <li key={key ?? '*'} className="shrink-0">
      <button type="button" aria-pressed={on === key} onClick={() => setOn(key)}
        className={cn('inline-flex h-10 items-center rounded-full px-4 text-[13px] font-medium ring-1 transition-colors', on === key ? 'bg-fg text-bg ring-fg' : 'bg-surface text-fg ring-border hover:ring-brand-600', focus)}>{label}</button>
    </li>
  );
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="nadara-skin">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className={H2}>{title}</h2>
          {section.body && <p className="mt-2 max-w-xl text-muted" dir="auto">{section.body}</p>}
        </div>
        <a href={more} className={cn('inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300', focus)}>{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>
      </div>
      {opts.length > 1 && (
        <ul className="scrollbar-thin -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={byCat ? kit.t.cats : kit.tx('نوع البشرة', 'Skin type')}>
          {chip(null, kit.tx('الكل', 'All'))}
          {opts.map((o) => chip(o.key, o.label))}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">{kit.t.resultN(String(hits.length))}</p>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 md:grid-cols-4">
        {shown.map((p, i) => <li key={p.id}><ShelfCard kit={kit} product={p} layout="grid" index={i} /></li>)}
      </ul>
    </section>
  );
}

/** The merchant's routine: one numbered step per line, each with the first product that names it (or a search). */
function RoutineSection({ kit, section, title, headingId, products }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const steps = routineSteps(section.body);
  if (!steps.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="nadara-routine">
      <div className={cn(TINT, 'rounded-[36px] px-5 py-8 sm:px-10 sm:py-12')}>
        <h2 id={headingId} className={cn(H2, 'text-center')}>{title}</h2>
        <ol className={cn('relative mt-8 grid gap-4', steps.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2', steps.length >= 4 && 'lg:grid-cols-4', steps.length === 5 && 'xl:grid-cols-5')}>
          {steps.map((s, i) => {
            const p = matchStep(s, products, kit.soldOut);
            return (
              <li key={`${i}-${s}`} className="flex flex-col rounded-[24px] bg-surface p-4 ring-1 ring-border">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-semibold text-white tabular-nums" aria-hidden="true">{i + 1}</span>
                  <h3 className="min-w-0 text-[length:var(--sf-h3)] font-medium leading-snug text-fg" dir="auto"><span className="sr-only">{kit.tx(`الخطوة ${i + 1}: `, `Step ${i + 1}: `)}</span>{s}</h3>
                </div>
                {p ? (
                  <a href={kit.href.product(p.id)} className={cn('mt-4 flex items-center gap-3 rounded-2xl bg-surface-2 p-2 transition-colors hover:bg-brand-50 dark:hover:bg-bg', focus)}>
                    <Photo p={p} variant="thumb" className="!aspect-square size-16 shrink-0 !rounded-xl" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-[13px] font-medium text-fg" dir="auto">{kit.l(p.name)}</span>
                      <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[13px]" />
                    </span>
                  </a>
                ) : (
                  <a href={kit.href.search(s)} className={cn('mt-4 inline-flex min-h-10 items-center gap-2 self-start rounded-full px-3 text-[13px] font-semibold text-brand-700 ring-1 ring-brand-600/40 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-bg', focus)}>
                    <Search className="size-4" aria-hidden="true" />{kit.tx(`ابحث عن «${s}»`, `Search «${s}»`)}
                  </a>
                )}
              </li>
            );
          })}
        </ol>
        {section.link && <p className="mt-6 text-center"><a href={kit.href.resolve(section.link)} className={cn('inline-flex min-h-10 items-center rounded-full text-sm font-semibold text-brand-700 underline underline-offset-4 dark:text-brand-300', focus)}>{kit.t.viewAll}</a></p>}
      </div>
    </section>
  );
}

/** Categories as round pastel tiles with the first product photo of each and the real count. */
function RoundCategories({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="nadara-categories">
      <h2 id={headingId} className={cn(H2, 'mb-6')}>{title}</h2>
      <ul className="scrollbar-thin -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 lg:grid-cols-6">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="w-24 shrink-0 sm:w-auto">
              <a href={kit.href.category(c.id)} className={cn('group flex flex-col items-center gap-2 rounded-3xl p-1 text-center', focus)}>
                <span className={cn(TINT, 'block w-full rounded-full p-1.5 ring-1 ring-transparent transition-shadow group-hover:ring-brand-600')}>
                  {p ? <Photo p={p} variant="thumb" className="!aspect-square !rounded-full" /> : <span className="block aspect-square rounded-full bg-surface" aria-hidden="true" />}
                </span>
                <span className="line-clamp-1 text-[13px] font-medium text-fg">{kit.l(c.name)}</span>
                <span className="-mt-1.5 text-xs text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Ingredients as chips and how-to-use as numbered steps, only when the merchant wrote them. */
function CareBlocks({ kit, p }: { kit: ThemeKit; p: P }) {
  const ing = ingredients(p, kit.lang);
  const use = howToUse(p, kit.lang);
  if (!ing.length && !use.length) return null;
  return (
    <div className="grid gap-3" data-nadara-care="">
      {ing.length > 0 && (
        <section aria-labelledby="nd-ing-h" className={`rounded-[24px] p-4 ${TINT}`}>
          <h2 id="nd-ing-h" className="text-[15px] font-semibold text-fg">{kit.tx('المكونات', 'Ingredients')}</h2>
          <ul className="mt-3 flex flex-wrap gap-1.5">{ing.map((x) => <li key={x} className="rounded-full bg-surface px-3 py-1 text-[13px] text-fg ring-1 ring-border" dir="auto">{x}</li>)}</ul>
        </section>
      )}
      {use.length > 0 && (
        <section aria-labelledby="nd-use-h" className="rounded-[24px] p-4 ring-1 ring-border">
          <h2 id="nd-use-h" className="text-[15px] font-semibold text-fg">{kit.tx('طريقة الاستخدام', 'How to use')}</h2>
          <ol className="mt-3 space-y-2">{use.map((x, i) => (
            <li key={`${i}-${x}`} className="flex gap-3 text-sm text-fg"><span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700 tabular-nums dark:bg-surface-2 dark:text-brand-300">{i + 1}</span><span dir="auto">{x}</span></li>
          ))}</ol>
        </section>
      )}
    </div>
  );
}

function CarePage({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const skin = skinTypes(p, kit.lang);
  const info: ReactNode[] = [];
  for (const k of layout.order) {
    info.push(<Fragment key={k}>{parts[k]}</Fragment>);
    if (k === 'header' && skin.length) info.push(
      <p key="skin" className="flex flex-wrap items-center gap-1.5 text-[13px]"><span className="font-semibold text-fg">{kit.tx('يناسب:', 'Suits:')}</span>{skin.map((s) => <span key={s} className="rounded-full bg-brand-50 px-3 py-1 text-brand-700 dark:bg-surface-2 dark:text-brand-300" dir="auto">{s}</span>)}</p>,
    );
    if (k === 'buy') info.push(<CareBlocks key="care" kit={kit} p={p} />);
  }
  return (
    <div className={cn(wrap, 'py-4 sm:py-8')} data-product-layout="nadara">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14">
        <div className={cn(layout.sticky === 'gallery' && 'md:sticky md:top-32 md:self-start', layout.gallery === 'end' && 'md:order-2')}>
          <div className={cn(TINT, 'rounded-[32px] p-3 sm:p-6')}>{gallery}</div>
        </div>
        <div className={cn('min-w-0 space-y-6', layout.sticky === 'info' && 'md:sticky md:top-32 md:self-start')}>{info}</div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

function SoftFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = cn('inline-block rounded py-1 text-muted transition-colors hover:text-fg', focus);
  const col = (label: string, body: ReactNode) => <nav aria-label={label}><h2 className="text-sm font-semibold text-fg">{label}</h2><ul className="mt-3 space-y-1 text-sm">{body}</ul></nav>;
  return (
    <footer className={cn(TINT, 'mt-24 rounded-t-[40px]')} data-theme-footer="nadara">
      <div className={cn(wrap, 'grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]')}>
        <div>
          <p className="line-clamp-2 font-[family-name:var(--sf-font-heading)] text-2xl font-medium text-fg">{parts.storeName}</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{parts.about}</p>
          <div className="mt-4">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        {col(parts.headings.shop, parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
        {col(parts.headings.care, <>{parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}{parts.careExtras(a)}</>)}
        {col(parts.headings.policies, parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
      </div>
      <p className={cn(wrap, 'pb-8 text-xs text-muted')}>{parts.careHours} · {parts.vatNote}</p>
      {parts.legal}
    </footer>
  );
}

export default defineTheme(meta, {
  Header: CapsuleHeader,
  Footer: SoftFooter,
  Hero: GlowHero,
  ProductCard: ShelfCard,
  ProductPage: CarePage,
  sections: { skin: SkinSection, routine: RoutineSection, categories: RoundCategories },
});
