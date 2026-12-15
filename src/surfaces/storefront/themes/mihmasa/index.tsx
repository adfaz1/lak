// «محمصة»: a roastery store. Cards read like the label on a coffee bag (weights as buttons, grinds below), the
// product page groups weight and grind in one label, and two sections of the roaster's own words: origin & roast
// (with a roast scale) and a brew guide.
import { ArrowLeft, ArrowRight, Coffee, Plus } from 'lucide-react';
import { Fragment } from 'react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps } from '../contract';
import { brewSteps, cardOptions, labelOf, roastOf } from './coffee';
import meta from './meta';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';

function RoasterHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur" data-theme-header="mihmasa">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 sm:h-[72px]')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className={cn('flex min-w-0 items-center gap-2.5 rounded-lg', focus)}>
          {!parts.logoSrc && (
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-brand-600 text-brand-700 dark:border-brand-300 dark:text-brand-300">
              <Coffee className="size-5" strokeWidth={1.75} />
            </span>
          )}
          <span className="truncate font-[family-name:var(--sf-font-heading)] text-xl font-semibold text-fg sm:text-2xl">{parts.logo}</span>
        </a>
        <nav aria-label={kit.t.cats} className="mx-auto hidden min-w-0 lg:block">
          <ul className="flex items-center gap-1">
            {parts.nav.map((n) => (
              <li key={n.id}>
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-10 items-center whitespace-nowrap rounded-full px-3.5 text-[14px] font-medium transition-colors', focus,
                    n.current ? 'bg-fg text-bg' : 'text-muted hover:bg-surface-2 hover:text-fg')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-0.5 lg:ms-0">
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

/** Hero: the merchant's words beside a picture in an arched frame, on a kraft band. */
function RoastHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const pic = home.image(section.image);
  const product = [pic.product, ...products].find((p) => p && kit.hasPhoto(p.id));
  const picture = !!(pic.src || product);
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className="border-b border-border bg-surface-2" data-theme-section="mihmasa-hero">
      <div className={cn(wrap, 'grid items-center gap-8 py-10 md:gap-14 md:py-16', picture ? 'md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]' : 'max-w-3xl')}>
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-brand-700 dark:text-brand-300">
            <span aria-hidden="true" className="h-px w-8 bg-current" />{home.storeName}
          </p>
          <h1 id={headingId} className="mt-4 text-[34px] leading-[1.25] text-fg sm:text-[52px]" dir="auto">{title}</h1>
          {section.body && <p className="mt-4 max-w-xl text-[16px] leading-relaxed text-muted sm:text-[17px]" dir="auto">{section.body}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className={cn('inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700', focus)}>
              {kit.t.all}<Arrow className="size-4" aria-hidden="true" />
            </a>
          </div>
          {home.offer && <p className="mt-5 text-sm text-muted">{home.offer.text} <bdi dir="ltr" className="rounded-md border border-dashed border-fg/40 px-1.5 py-0.5 font-semibold text-fg">{home.offer.code}</bdi></p>}
        </div>
        {picture && <div className="mx-auto w-full max-w-[280px] sm:max-w-[400px]">
          <div className="rounded-t-[999px] rounded-b-[var(--sf-radius-card)] border border-border bg-surface p-2.5 sm:p-3">
            <div className="overflow-hidden rounded-t-[999px] rounded-b-[var(--sf-radius-image)] [&_[data-sf-photo]]:!rounded-none">
              {pic.src ? <img src={pic.src} alt="" className="aspect-[4/5] w-full object-cover" />
                : product && <Photo p={product} eager variant="hero" className="!aspect-[4/5] !rounded-none" />}
            </div>
          </div>
        </div>}
      </div>
    </section>
  );
}

/** Bag-label card: picture, the name in the label face, weights as buttons, grinds as words, price and quick add. */
function LabelCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const list = layout === 'list';
  const { chips, rest } = cardOptions(p);
  const shown = chips?.values.slice(0, 3) ?? [];
  const more = (chips?.values.length ?? 0) - shown.length;
  const choose = kit.tx('اختر', 'Choose');
  return (
    <article className={cn('group relative flex h-full rounded-[var(--sf-radius-card)] border border-border bg-surface', list ? 'flex-row gap-3 p-3' : 'flex-col')} data-card="mihmasa">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 rounded-[var(--sf-radius-card)]', focus, list ? 'flex flex-1 gap-3' : '')}>
        <span className={cn('relative block', list ? 'w-24 shrink-0 sm:w-28' : 'p-2 pb-0 sm:p-2.5 sm:pb-0')}>
          <Photo p={p} eager={eager} className={cn('aspect-square', out && 'opacity-60 grayscale-[35%]')} />
          <Badge p={p} className={cn('absolute', list ? 'top-1.5 start-1.5' : 'top-4 start-4')} />
        </span>
        <span className={cn('block min-w-0', list ? 'py-1' : 'px-3 pt-3 sm:px-4')}>
          <span className="line-clamp-1 text-[11px] font-semibold tracking-[0.08em] text-muted">{kit.l(p.catName)}</span>
          <span className="mt-1 line-clamp-2 text-[15px] font-semibold leading-snug text-fg">{name}</span>
          <Stars productId={p.id} className="mt-1" />
        </span>
      </a>
      <div className={cn('flex min-w-0 flex-col', list ? 'w-[44%] shrink-0 justify-between gap-2 sm:w-56' : 'flex-1 px-3 pb-3 sm:px-4 sm:pb-4')}>
        {chips && (
          <ul aria-label={`${kit.l(chips.name)}: ${name}`} className={cn('flex flex-wrap gap-1.5', !list && 'mt-3')} data-mh-chips="">
            {shown.map((x) => (
              <li key={x.v}>
                <a href={kit.href.product(p.id, { [chips.key]: x.v })} aria-label={`${name}: ${kit.l(x.label)}${x.out ? ` – ${kit.t.soldOut}` : ''}`}
                  className={cn('inline-flex h-10 min-w-10 items-center justify-center rounded-[var(--sf-radius-btn)] border px-2.5 text-[12px] font-semibold tabular-nums transition-colors', focus,
                    x.out ? 'border-border text-subtle line-through' : 'border-fg/25 text-fg hover:border-brand-600 hover:bg-brand-600 hover:text-white')}>
                  <bdi className="max-w-[7rem] truncate">{kit.l(x.label)}</bdi>
                </a>
              </li>
            ))}
            {more > 0 && <li><a href={kit.href.product(p.id)} aria-label={`${choose}: ${name}`} className={cn('inline-flex h-10 items-center rounded-[var(--sf-radius-btn)] px-2 text-[12px] font-semibold text-brand-700 dark:text-brand-300', focus)}>+{more}</a></li>}
          </ul>
        )}
        {rest.map((r) => (
          <p key={r.name.en || r.name.ar} className="mt-2 line-clamp-1 text-[12px] text-muted">
            <span className="font-semibold text-fg">{kit.l(r.name)}:</span> {r.values.map((v) => kit.l(v)).join(' · ')}
          </p>
        ))}
        <span aria-hidden="true" className="min-h-3 flex-1" />
        <div className="flex items-center justify-between gap-2 border-t border-dashed border-border pt-3">
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0 text-[15px]" />
          {quick ? (
            <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
              className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700', focus)}><Plus className="size-5" aria-hidden="true" /></button>
          ) : out ? (
            <span className="shrink-0 text-[12px] font-semibold text-muted">{kit.t.soldOut}</span>
          ) : (
            <a href={kit.href.product(p.id)} aria-label={`${choose}: ${name}`}
              className={cn('inline-flex h-10 shrink-0 items-center rounded-full border border-fg/25 px-3.5 text-[13px] font-semibold text-fg transition-colors hover:bg-surface-2', focus)}>{choose}</a>
          )}
        </div>
      </div>
      <WishButton p={p} className={cn('absolute size-10', list ? 'top-1 end-1' : 'top-4 end-4')} />
      <CardApps p={p} />
    </article>
  );
}

/** Product page: picture, then a single «label» holding the weight/grind choices and stock, then buying. */
function RoastProduct({ kit, crumbs, gallery, parts, after, sticky, layout }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const rest = layout.order.filter((k) => k !== 'header' && k !== 'options' && k !== 'stock' && k !== 'buy');
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-theme-product="mihmasa">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
        <div className="md:sticky md:top-24 md:self-start">{gallery}</div>
        <div className="min-w-0 space-y-6">
          {parts.header}
          <div className="mh-label space-y-5 rounded-[var(--sf-radius-card)] border border-border bg-surface p-4 empty:hidden sm:p-5">{parts.options}{parts.stock}</div>
          <div className="mh-buy space-y-4">{parts.buy}</div>
          {rest.map((k) => <Fragment key={k}>{parts[k]}</Fragment>)}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

/** Origin & roast: a picture, the story, and «Key: value» lines as a bag label with a roast scale. */
function Origin({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const pic = home.image(section.image);
  const product = [pic.product, ...products].find((p) => p && kit.hasPhoto(p.id));
  const picture = !!(pic.src || product);
  const label = labelOf(section.body);
  const prose = label.prose.length || label.facts.length ? label.prose : [home.about];
  const roast = roastOf(label);
  const steps = [kit.tx('فاتح', 'Light'), kit.tx('متوسط فاتح', 'Medium-light'), kit.tx('متوسط', 'Medium'), kit.tx('متوسط داكن', 'Medium-dark'), kit.tx('داكن', 'Dark')];
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="mihmasa-origin">
      <div className={cn('grid items-center gap-8 md:gap-14', picture && 'md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]')}>
        {picture && <div className="mx-auto w-full max-w-[240px] sm:max-w-[360px] [&_[data-sf-photo]]:!rounded-full">
          {pic.src ? <img src={pic.src} alt="" loading="lazy" className="aspect-square w-full rounded-full object-cover" />
            : product && <Photo p={product} className="!aspect-square !rounded-full" />}
        </div>}
        <div className="min-w-0">
          <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] leading-snug text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          {prose.map((x, i) => <p key={i} className="mt-4 max-w-2xl text-[16px] leading-relaxed text-muted" dir="auto">{x}</p>)}
          {label.facts.length > 0 && (
            <dl className="mt-6 grid max-w-2xl grid-cols-1 rounded-[var(--sf-radius-card)] border border-border bg-surface sm:grid-cols-2">
              {label.facts.map((f, i) => (
                <div key={i} className="border-b border-dashed border-border px-4 py-3 last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
                  <dt className="text-[12px] font-semibold text-muted" dir="auto">{f.k}</dt>
                  <dd className="mt-0.5 font-[family-name:var(--sf-font-heading)] text-[17px] font-semibold text-fg" dir="auto">{f.v}</dd>
                </div>
              ))}
            </dl>
          )}
          {roast && (
            <div className="mt-6 max-w-md">
              <p className="text-[13px] font-semibold text-fg" id={`${headingId}-roast`}>{roast.k}: {roast.v}</p>
              <ol className="mt-2 grid grid-cols-5 gap-1.5" aria-labelledby={`${headingId}-roast`}>
                {steps.map((s, i) => (
                  <li key={i} aria-current={i + 1 === roast.level ? 'step' : undefined} className="text-center">
                    <span aria-hidden="true" className={cn('block h-3 rounded-full', i + 1 <= roast.level ? 'bg-brand-600' : 'bg-surface-2 ring-1 ring-inset ring-border')} style={i + 1 <= roast.level ? { opacity: 0.45 + i * 0.14 } : undefined} />
                    <span className={cn('mt-1.5 block text-[11px] leading-tight', i + 1 === roast.level ? 'font-semibold text-fg' : 'text-muted')}>{s}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {section.link && <a href={kit.href.resolve(section.link)} className={cn('mt-6 inline-flex h-10 items-center text-sm font-semibold text-brand-700 underline underline-offset-4 dark:text-brand-300', focus)}>{kit.t.viewAll}</a>}
        </div>
      </div>
    </section>
  );
}

/** Brew guide: the merchant's lines as numbered steps. Nothing written = nothing shown. */
function Brew({ kit, section, title, headingId }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const steps = brewSteps(section.body);
  if (!steps.length) return null;
  const num = (i: number) => (kit.lang === 'ar' ? (i + 1).toLocaleString('ar-SA') : String(i + 1).padStart(2, '0'));
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="mihmasa-brew">
      <div className="rounded-[calc(var(--sf-radius-card)+6px)] bg-fg px-5 py-8 text-bg dark:bg-surface-2 dark:text-fg sm:px-10 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id={headingId} className="flex items-center gap-3 text-[length:var(--sf-h2-sm)] leading-snug sm:text-[length:var(--sf-h2)]" dir="auto">
            <Coffee className="size-7 shrink-0 opacity-80" strokeWidth={1.5} aria-hidden="true" />{title}
          </h2>
          {section.link && <a href={kit.href.resolve(section.link)} className="inline-flex h-10 items-center text-sm font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">{kit.t.viewAll}</a>}
        </div>
        <ol className={cn('mt-8 grid grid-cols-2 gap-x-5 gap-y-6 sm:gap-x-8', steps.length >= 4 && 'lg:grid-cols-4', steps.length === 3 && 'lg:grid-cols-3')}>
          {steps.map((s, i) => (
            <li key={i} className="border-t pt-4" style={{ borderColor: 'color-mix(in oklab, currentColor 28%, transparent)' }}>
              <span aria-hidden="true" className="block font-[family-name:var(--sf-font-heading)] text-2xl font-semibold tabular-nums opacity-90 sm:text-3xl">{num(i)}</span>
              {s.title && <h3 className="mt-2 !font-[family-name:var(--font-sans)] text-[16px] !font-semibold" dir="auto">{s.title}</h3>}
              <p className="mt-1.5 text-[15px] leading-relaxed opacity-90" dir="auto">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Categories as a shelf of round stamps (picture + name + real count), wrapping on every width. */
function Shelf({ kit, title, headingId, categories, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  if (!categories.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="mihmasa-shelf">
      <h2 id={headingId} className="text-center text-[length:var(--sf-h2-sm)] text-fg sm:text-[length:var(--sf-h2)]">{title}</h2>
      <ul className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-6 sm:gap-x-8">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="w-[96px] sm:w-[128px]">
              <a href={kit.href.category(c.id)} className={cn('group flex flex-col items-center gap-2 rounded-2xl p-1 text-center', focus)}>
                <span className="block w-full rounded-full border-2 border-dashed border-border p-1.5 transition-colors group-hover:border-brand-600">
                  {p ? <Photo p={p} variant="thumb" className="!rounded-full" /> : <span className="block aspect-square rounded-full bg-surface-2" aria-hidden="true" />}
                </span>
                <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-fg">{kit.l(c.name)}</span>
                <span className="text-[12px] text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default defineTheme(meta, {
  Header: RoasterHeader,
  Hero: RoastHero,
  ProductCard: LabelCard,
  ProductPage: RoastProduct,
  sections: { origin: Origin, brew: Brew, categories: Shelf },
  // «Subscribe & save» (free app) stands out: the subscribe choice gets the brand edge and a tinted panel.
  css: (S) => `${S} [data-theme-product=mihmasa] fieldset[data-free-app=subscribe]{border:2px solid var(--color-brand-600);background:color-mix(in oklab,var(--color-brand-600) 7%,var(--surface))}`
    + `${S} [data-theme-product=mihmasa] fieldset[data-free-app=subscribe]>label:nth-of-type(2){border-color:var(--color-brand-600);background:var(--surface)}`
    + `${S} [data-theme-product=mihmasa] .mh-label:not(:has(*)){display:none}`,
});
