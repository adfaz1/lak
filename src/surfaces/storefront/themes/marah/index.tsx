// «مرح»: a playful kids & toy store. Rounded colour windows on every card (four tones taking turns), categories as
// toy blocks, a bubble-shaped hero, wavy edges, and age/safety facts shown only when the merchant wrote them.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Cake, ChevronLeft, ChevronRight, Plus, ShieldCheck } from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type SectionProps, type ThemeKit } from '../contract';
import { ageGroups, ageOf, safetyOf, toneAt } from './logic';
import meta from './meta';

/** A wavy edge (decorative). `flip` puts the crests on the bottom (for an edge that hangs under a block). */
function Wave({ className, flip }: { className?: string; flip?: boolean }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 1440 24" preserveAspectRatio="none" className={className} style={flip ? { transform: 'scaleY(-1)' } : undefined}>
      <path fill="currentColor" d="M0 24V12C60 2 120 2 180 12s120 10 180 0 120-10 180 0 120 10 180 0 120-10 180 0 120 10 180 0 120-10 180 0 120 10 180 0V24Z" />
    </svg>
  );
}

const focus = 'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

/* ───────────── Header ───────────── */

function PlayHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30" data-theme-header="marah">
      <div className="bg-surface">
        <div className={cn(wrap, 'flex h-16 items-center gap-2 sm:h-[72px] md:gap-4')}>
          <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
          <a href={kit.href.home()} className={cn('min-w-0 shrink truncate font-[family-name:var(--sf-font-heading)] text-2xl leading-none text-brand-700 sm:text-[28px] dark:text-brand-300', focus, 'rounded-xl')}>{parts.logo}</a>
          <div className="mr-search hidden min-w-0 flex-1 md:block [&_form]:w-full [&_input]:h-11 [&_input]:w-full [&_input]:rounded-full [&_input]:border-2 [&_input]:border-border [&_input]:bg-bg">{parts.search}</div>
          <div className="ms-auto flex shrink-0 items-center gap-0.5 md:ms-0">
            <span className="md:hidden">{parts.searchLink}</span>
            {parts.currency}
            <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
            <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
            <span className="mr-bag grid place-items-center rounded-full">{parts.bag}</span>
          </div>
        </div>
        {parts.nav.length > 0 && (
          <nav aria-label={kit.t.cats} className="hidden lg:block">
            <ul className={cn(wrap, 'flex flex-wrap items-center gap-2 pb-3')}>
              {parts.nav.map((n, i) => (
                <li key={n.id}>
                  <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined} data-tone={toneAt(i)}
                    className={cn('mr-chip inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium text-fg transition-transform motion-safe:hover:-translate-y-0.5', focus, n.current && 'mr-chip-on')}>
                    <span className="mr-dot size-2.5 rounded-full" aria-hidden="true" />{n.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      <Wave className="pointer-events-none block h-3 w-full text-surface" flip />
      {parts.drawer}
    </header>
  );
}

/* ───────────── Hero ───────────── */

function BubbleHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const pic = home.image(section.image);
  const product = pic.product ?? home.featured(1)[0] ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className="mr-hero relative -mt-3 overflow-hidden pt-3" data-theme-section="marah-hero">
      <span aria-hidden="true" className="mr-confetti absolute inset-x-0 top-0 bottom-6" />
      <div className={cn(wrap, 'relative grid items-center gap-8 py-8 sm:py-12 md:grid-cols-[1.05fr_1fr] md:gap-12 lg:py-16')}>
        <div className="relative z-[1] max-md:text-center">
          <p className="inline-flex h-9 max-w-full items-center rounded-full bg-surface px-4 text-sm font-medium text-fg shadow-[0_3px_0_var(--border)]"><span className="truncate">{home.storeName}</span></p>
          <h1 id={headingId} className="mt-4 text-[clamp(34px,8vw,64px)] leading-[1.15] text-fg [overflow-wrap:anywhere]" dir="auto">{title}</h1>
          {section.body && <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-muted max-md:mx-auto max-sm:line-clamp-3" dir="auto">{section.body}</p>}
          <div className="mt-6 flex flex-wrap gap-3 max-md:justify-center">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()}
              className={cn('mr-press inline-flex h-12 items-center gap-2 rounded-full bg-brand-600 px-7 text-[16px] font-semibold text-white hover:bg-brand-700', focus)}>
              {kit.tx('ابدأ التسوّق', 'Start shopping')}<Arrow className="size-5" aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-[280px] sm:max-w-[400px] md:max-w-[460px]">
          <span aria-hidden="true" className="mr-blob-back absolute inset-0" />
          <span className="mr-blob relative block overflow-hidden">
            {pic.src ? <img src={pic.src} alt="" className="aspect-square w-full object-cover" />
              : product ? <Photo p={product} eager variant="hero" className="!aspect-square !rounded-none" /> : <span className="block aspect-square bg-surface" />}
          </span>
          <span aria-hidden="true" className="mr-star absolute -top-2 end-6 size-10" />
          <span aria-hidden="true" className="mr-ring absolute bottom-4 -start-3 size-14 rounded-full" />
        </div>
      </div>
      <Wave className="block h-4 w-full text-bg sm:h-6" />
    </section>
  );
}

/* ───────────── Product card ───────────── */

function ToyCard({ kit, product: p, layout, index, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const age = ageOf(p);
  const safety = safetyOf(p);
  const list = layout === 'list';
  const Go = kit.dir === 'rtl' ? ChevronLeft : ChevronRight;
  const choose = out ? kit.t.soldOut : kit.canOrder ? kit.tx('اختر الخيارات', 'Choose options') : kit.tx('عرض المنتج', 'View product');
  return (
    <article data-card="marah" data-tone={toneAt(index)}
      className={cn('mr-card group relative flex h-full rounded-[var(--sf-radius-card)] border-2 border-border bg-surface p-2 transition-[border-color,transform] hover:border-brand-500 motion-safe:hover:-translate-y-1 sm:p-2.5', list ? 'flex-row gap-3' : 'flex-col')}>
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 rounded-[22px]', focus, list && 'flex flex-1 gap-3')}>
        <span className={cn('mr-window relative block rounded-[var(--sf-radius-image)] p-2 sm:p-2.5', list && 'w-28 shrink-0 sm:w-36')}>
          <Photo p={p} eager={eager} className={cn('aspect-square !rounded-[16px]', out && 'opacity-60 grayscale-[35%]')} />
          <Badge p={p} className="absolute top-3.5 start-3.5" />
          {age && (
            <span className="absolute bottom-3.5 start-3.5 inline-flex max-w-[calc(100%-1.75rem)] items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[12px] font-semibold text-fg shadow-[0_2px_0_var(--border)]">
              <Cake className="size-3.5 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />
              <span className="sr-only">{kit.tx('العمر:', 'Age:')} </span><span className="truncate" dir="auto">{kit.l(age.value)}</span>
            </span>
          )}
        </span>
        <span className={cn('block min-w-0 px-1', !list && 'mt-3')}>
          <span className="line-clamp-2 min-h-[2.6em] text-[15px] font-semibold leading-snug text-fg [overflow-wrap:anywhere]">{name}</span>
          <Stars productId={p.id} className="mt-1" />
          {safety && (
            <span className="mt-1.5 flex items-start gap-1 text-[12px] leading-snug text-muted">
              <ShieldCheck className="mt-px size-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span className="line-clamp-2"><span className="sr-only">{kit.l(safety.label)}: </span>{kit.l(safety.value)}</span>
            </span>
          )}
        </span>
      </a>
      <div className={cn('mt-auto flex items-center justify-between gap-2 px-1 pt-3', list && 'w-auto shrink-0 flex-col items-end justify-end pt-0')}>
        <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0 text-[16px]" />
        {quick ? (
          <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
            className={cn('mr-press grid size-12 shrink-0 place-items-center rounded-full bg-brand-600 text-white hover:bg-brand-700', focus)}>
            <Plus className="size-6" strokeWidth={2.5} aria-hidden="true" />
          </button>
        ) : (
          <a href={kit.href.product(p.id)} aria-label={`${choose}: ${name}`}
            className={cn('grid size-12 shrink-0 place-items-center rounded-full border-2 border-border bg-surface text-fg hover:border-brand-500', focus)}>
            <Go className="size-6" aria-hidden="true" />
          </a>
        )}
      </div>
      <WishButton p={p} className="absolute top-4 end-4 size-10 sm:top-[18px] sm:end-[18px]" />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Categories as toy blocks ───────────── */

function ToyBlocks({ kit, title, headingId, categories, products, section }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="marah-categories">
      <Head kit={kit} id={headingId} title={title} body={section.body} href={kit.href.all()} />
      <ul className={cn('grid gap-3 sm:gap-4', categories.length === 1 ? 'grid-cols-1 sm:max-w-sm' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6')}>
        {categories.map((c, i) => {
          const p = cover(c.id);
          return (
            <li key={c.id}>
              <a href={kit.href.category(c.id)} data-tone={toneAt(i)}
                className={cn('mr-block group flex h-full flex-col items-center gap-2 rounded-[var(--sf-radius-card)] px-3 pt-4 pb-4 text-center transition-transform motion-safe:hover:-translate-y-1', i % 2 ? 'motion-safe:hover:rotate-1' : 'motion-safe:hover:-rotate-1', focus)}>
                <span className="block size-24 overflow-hidden rounded-full border-4 border-surface bg-surface sm:size-28">
                  {p ? <Photo p={p} variant="thumb" className="!aspect-square size-full !rounded-full" /> : null}
                </span>
                <span className="line-clamp-2 font-[family-name:var(--sf-font-heading)] text-[19px] leading-tight text-fg [overflow-wrap:anywhere]">{kit.l(c.name)}</span>
                <span className="mt-auto inline-flex h-7 items-center rounded-full bg-surface px-3 text-[13px] font-medium text-fg tabular-nums">{kit.t.resultN(String(c.count))}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Head({ kit, id, title, body, href }: { kit: ThemeKit; id: string; title: string; body?: string; href?: string }) {
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 sm:mb-7">
      <div className="min-w-0">
        <h2 id={id} className="mr-h2 text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
        {body && <p className="mt-2 max-w-2xl text-muted" dir="auto">{body}</p>}
      </div>
      {href && (
        <a href={href} className={cn2('inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-border bg-surface px-4 text-sm font-semibold text-fg hover:border-brand-500', focus)}>
          {kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
const cn2 = (...v: (string | false | undefined)[]) => v.filter(Boolean).join(' ');

/* ───────────── Shop by age ───────────── */

function Ages({ kit, title, headingId, products, section }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const groups = ageGroups(products);
  const [pick, setPick] = useState(0);
  if (!groups.length) return null;
  const g = groups[Math.min(pick, groups.length - 1)];
  const shown = g.ids.map((id) => products.find((p) => p.id === id)).filter((p): p is ProductCardProps['product'] => !!p)
    .sort((a, b) => 2 * (Number(kit.soldOut(a)) - Number(kit.soldOut(b))) + Number(!kit.hasPhoto(a.id)) - Number(!kit.hasPhoto(b.id))).slice(0, 8);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="marah-ages">
      <Head kit={kit} id={headingId} title={title} body={section.body} />
      <div role="group" aria-label={title} className="scrollbar-thin -mx-4 flex gap-3 overflow-x-auto px-4 pt-2 pb-3 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-1">
        {groups.map((x, i) => (
          <button key={x.key} type="button" aria-pressed={x === g} onClick={() => setPick(i)} data-tone={toneAt(i)}
            className={cn('mr-age flex h-[88px] min-w-[88px] shrink-0 flex-col items-center justify-center rounded-[30px] px-4 text-fg transition-transform motion-safe:hover:-translate-y-0.5', focus)}>
            <span className="max-w-[9rem] truncate font-[family-name:var(--sf-font-heading)] text-[22px] leading-tight" dir="auto">{kit.l(x.label)}</span>
            <span className="text-[12px] font-medium tabular-nums">{kit.t.resultN(String(x.ids.length))}</span>
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{`${kit.l(g.label)}: ${kit.t.resultN(String(g.ids.length))}`}</p>
      <ul className="mt-4 grid grid-cols-2 gap-x-[var(--sf-gap-x)] gap-y-[var(--sf-gap-y)] md:grid-cols-3 xl:grid-cols-4">
        {shown.map((p, i) => <li key={p.id}><ToyCard kit={kit} product={p} layout="grid" index={i} /></li>)}
      </ul>
    </section>
  );
}

/* ───────────── Featured: the toy shelf ───────────── */

function Shelf({ kit, title, headingId, home, section, products }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const list = home.featured(4);
  // A one-product store: the shelf shows that product as a wide card instead of hiding the row.
  if (!list.length && products.length === 1) {
    return (
      <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="marah-featured">
        <Head kit={kit} id={headingId} title={title} body={section.body} />
        <div className="max-w-2xl"><ToyCard kit={kit} product={products[0]} layout="list" index={0} eager /></div>
      </section>
    );
  }
  if (!list.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="marah-featured">
      <Head kit={kit} id={headingId} title={title} body={section.body} href={kit.href.all()} />
      <ul className="grid grid-cols-2 gap-x-[var(--sf-gap-x)] gap-y-[var(--sf-gap-y)] lg:grid-cols-4">
        {list.map((p, i) => <li key={p.id}><ToyCard kit={kit} product={p} layout="grid" index={i} eager={i < 2} /></li>)}
      </ul>
    </section>
  );
}

/* ───────────── Footer ───────────── */

function PlayFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = cn('inline-flex min-h-10 items-center rounded-lg text-muted hover:text-fg', focus);
  const col = (label: string, links: { id: string; label: string; href: string; external?: boolean }[], extra?: ReactNode) => (
    <nav aria-label={label}>
      <h2 className="font-[family-name:var(--sf-font-heading)] text-lg text-fg">{label}</h2>
      <ul className="mt-2 text-[15px]">
        {links.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}
        {extra}
      </ul>
    </nav>
  );
  return (
    <footer className="mt-20" data-theme-footer="marah">
      <Wave className="block h-4 w-full text-surface-2 sm:h-6" />
      <div className="bg-surface-2">
        <div className={cn(wrap, 'grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]')}>
          <div className="min-w-0">
            <p className="truncate font-[family-name:var(--sf-font-heading)] text-3xl text-brand-700 dark:text-brand-300">{parts.storeName}</p>
            <p className="mt-2 max-w-sm text-[15px] text-muted">{parts.about}</p>
            <div className="mt-4">{parts.follow}</div>
            {parts.social.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2" aria-label={parts.headings.follow}>
                {parts.social.map((x, i) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" data-tone={toneAt(i)} className={cn('mr-chip inline-flex h-10 items-center rounded-full px-4 text-sm font-medium text-fg', focus)}>{x.label}</a></li>)}
              </ul>
            )}
          </div>
          {col(parts.headings.shop, parts.shop)}
          {col(parts.headings.care, parts.care, parts.careExtras(a))}
          {col(parts.headings.policies, parts.policies)}
        </div>
        <p className={cn(wrap, 'pb-6 text-[13px] text-muted')}>{parts.careHours} · {parts.vatNote}</p>
        {parts.legal}
      </div>
    </footer>
  );
}

/* ───────────── Scoped CSS: tones, shapes, motion ───────────── */

const css = (S: string) => `
${S}{--mr-hero:#ffe27a;--mr-sun:#ffe27a;--mr-sun-d:#e9b829;--mr-sky:#c4e4ff;--mr-sky-d:#7fb6ec;--mr-mint:#c3f0d6;--mr-mint-d:#6fcf9a;--mr-berry:#ffd0e1;--mr-berry-d:#f08db0}
${S}.dark{--mr-hero:#262058;--mr-sun:#55300f;--mr-sun-d:#9a5a1c;--mr-sky:#173a66;--mr-sky-d:#2f69a8;--mr-mint:#0f4434;--mr-mint-d:#23805a;--mr-berry:#561a3b;--mr-berry-d:#a0336b}
${S} [data-tone=sun]{--mr-t:var(--mr-sun);--mr-td:var(--mr-sun-d)}
${S} [data-tone=sky]{--mr-t:var(--mr-sky);--mr-td:var(--mr-sky-d)}
${S} [data-tone=mint]{--mr-t:var(--mr-mint);--mr-td:var(--mr-mint-d)}
${S} [data-tone=berry]{--mr-t:var(--mr-berry);--mr-td:var(--mr-berry-d)}
${S} .mr-window,${S} .mr-block,${S} .mr-age,${S} .mr-chip{background:var(--mr-t)}
${S} .mr-block,${S} .mr-age{box-shadow:0 5px 0 var(--mr-td)}
${S} .mr-age[aria-pressed=true]{outline:3px solid var(--fg);outline-offset:3px}
${S} .mr-chip-on{box-shadow:inset 0 0 0 2px var(--fg)}
${S} .mr-dot{background:var(--mr-td)}
${S} .mr-card{box-shadow:0 5px 0 var(--border)}
${S} .mr-press{box-shadow:0 4px 0 var(--color-brand-800)}
${S} .mr-bag{background:var(--mr-sun)}
${S} .mr-hero{background:var(--mr-hero)}
${S} .mr-blob{border-radius:58% 42% 46% 54%/52% 46% 54% 48%;border:6px solid var(--surface);box-shadow:0 8px 0 var(--mr-td,var(--mr-sun-d))}
${S} .mr-blob-back{border-radius:44% 56% 52% 48%/48% 56% 44% 52%;background:var(--mr-sky);transform:rotate(-8deg) scale(1.06)}
${S} .mr-star{background:var(--mr-berry-d);clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)}
${S} .mr-ring{border:8px solid var(--mr-mint-d)}
${S} .mr-confetti{pointer-events:none;opacity:.55;background-image:radial-gradient(circle,var(--mr-berry-d) 0 5px,transparent 6px),radial-gradient(circle,var(--mr-sky-d) 0 4px,transparent 5px),radial-gradient(circle,var(--mr-mint-d) 0 6px,transparent 7px);background-size:220px 180px,170px 210px,260px 240px;background-position:20px 30px,120px 90px,60px 150px}
${S} .mr-h2::after{content:"";display:block;width:56px;height:8px;margin-top:6px;border-radius:99px;background:radial-gradient(circle at 4px 4px,var(--color-brand-500) 3.5px,transparent 4px) 0 0/16px 8px repeat-x}
@media (prefers-reduced-motion:no-preference){
${S} .mr-blob{transition:border-radius .8s ease}
${S} .mr-hero:hover .mr-blob{border-radius:44% 56% 58% 42%/46% 58% 42% 54%}
${S} .mr-star{transition:transform .8s ease}
${S} .mr-hero:hover .mr-star{transform:rotate(72deg)}
${S} .mr-press{transition:transform .12s,box-shadow .12s}
${S} .mr-press:active{transform:translateY(3px);box-shadow:0 1px 0 var(--color-brand-800)}
}
`;

export default defineTheme(meta, {
  Header: PlayHeader,
  Footer: PlayFooter,
  Hero: BubbleHero,
  ProductCard: ToyCard,
  sections: { categories: ToyBlocks, featured: Shelf, ages: Ages },
  css,
});
