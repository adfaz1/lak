// «مدار»: streetwear and limited drops. A black header and cover with huge type, a moving strip, a drop section whose
// countdown comes only from the merchant's own dates, hard-edged cards with a quick add, a product page whose «Add to
// bag» bar stays at the top once the real button scrolls away, and a footer with the store name in giant type.
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Asterisk, Plus, ShoppingBag } from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import { dropState, stripWords, timeLeft } from './drop';
import meta from './meta';

const HEAD = 'font-[family-name:var(--sf-font-heading)] uppercase';
const arrowOf = (kit: ThemeKit) => (kit.dir === 'rtl' ? ArrowLeft : ArrowRight);
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ───────────── Header: a black band, the logo loud, the menu as blocks ───────────── */

function MadarHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="dark sticky top-0 z-30 border-b border-white/15 bg-[#0a0a0b] text-fg" data-madar-ink="" data-theme-header="madar">
      <div className={cn(wrap, 'flex h-14 items-center gap-2 sm:h-16 lg:gap-6')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className={cn(HEAD, 'min-w-0 max-w-[48vw] truncate text-[26px] leading-none text-fg sm:text-[32px] lg:max-w-[20rem]')}>{parts.logo}</a>
        <nav aria-label={kit.t.cats} className="hidden min-w-0 flex-1 lg:block">
          <ul className="flex items-center gap-1 overflow-hidden">
            {parts.nav.map((n) => (
              <li key={n.id} className="shrink-0">
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-10 items-center px-3 text-[13px] font-bold uppercase tracking-wider transition-colors', n.current ? 'bg-brand-600 text-white' : 'text-fg hover:bg-fg hover:text-bg')}>{n.label}</a>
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

/* ───────────── Cover: the headline as big as the page allows, one product beside it ───────────── */

function Cover({ kit, section, title, headingId, home, products }: SectionProps) {
  const { Photo, Price, cn, wrap } = kit.ui;
  const pic = home.image(section.image);
  const p = pic.product ?? home.featured(4).find((x) => kit.hasPhoto(x.id)) ?? products[0];
  const Arrow = arrowOf(kit);
  return (
    <section aria-labelledby={headingId} className="dark border-b-2 border-brand-600 bg-[#0a0a0b] text-fg" data-madar-ink="" data-theme-section="madar-cover">
      <div className={cn(wrap, 'grid gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-end lg:gap-12')}>
        <div className="min-w-0">
          <p className="inline-block bg-brand-600 px-2.5 py-1 text-xs font-bold uppercase tracking-[0.2em] text-white">{home.storeName}</p>
          <h1 id={headingId} className={cn(HEAD, 'mt-5 text-[clamp(46px,11vw,136px)] leading-[0.98] text-fg [overflow-wrap:anywhere]')} dir="auto">{title}</h1>
          {section.body && <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted" dir="auto">{section.body}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="inline-flex h-12 items-center gap-3 bg-fg px-7 text-sm font-bold uppercase tracking-wider text-bg transition-colors hover:bg-brand-600 hover:text-white">
              {kit.t.heroCta}<Arrow className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
        {(pic.src || p) && (
          <a href={p && !pic.src ? kit.href.product(p.id) : section.link ? kit.href.resolve(section.link) : kit.href.all()} className="group relative block border-2 border-fg">
            {pic.src ? <img src={pic.src} alt="" className="aspect-[4/5] w-full object-cover" />
              : p && <Photo p={p} eager variant="hero" className="!rounded-none" />}
            {p && !pic.src && (
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-[#0a0a0b] px-4 py-3">
                <span className={cn(HEAD, 'line-clamp-1 text-lg text-fg')}>{kit.l(p.name)}</span>
                <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="shrink-0 text-sm text-fg" />
              </span>
            )}
          </a>
        )}
      </div>
    </section>
  );
}

/* ───────────── Moving strip ───────────── */

function Strip({ kit, section, title, headingId, categories, home }: SectionProps) {
  const words = stripWords(section.body, [home.storeName, ...categories.map((c) => kit.l(c.name))]);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = track.current;
    if (!el || reduced() || !el.animate) return;
    const to = kit.dir === 'rtl' ? '50%' : '-50%';
    const a = el.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${to})` }], { duration: Math.max(16, words.join('').length) * 450, iterations: Infinity });
    return () => a.cancel();
  }, [kit.dir, words.join('|')]);
  const run = (k: number) => (
    <span key={k} className="flex shrink-0 items-center">
      {words.map((w, i) => (
        <span key={i} className="flex items-center">
          <span className={`${HEAD} whitespace-nowrap px-5 text-[28px] leading-none sm:px-8 sm:text-[44px]`}>{w}</span>
          <Asterisk className="size-6 shrink-0 sm:size-8" aria-hidden="true" />
        </span>
      ))}
    </span>
  );
  const body = (
    <div className="overflow-hidden py-4 sm:py-5">
      <div ref={track} aria-hidden="true" className="flex w-max">{run(0)}{run(1)}</div>
    </div>
  );
  return (
    <section aria-labelledby={headingId} className="border-y-2 border-fg bg-brand-600 text-white" data-theme-section="madar-strip">
      <h2 id={headingId} className="sr-only">{title}</h2>
      <p className="sr-only">{words.join(' · ')}</p>
      {section.link ? <a href={kit.href.resolve(section.link)} className="block focus-visible:outline-offset-[-4px]"><span className="sr-only">{kit.t.viewAll}</span>{body}</a> : body}
    </section>
  );
}

/** Newest first (the date the merchant added them), in-stock and photographed first. */
const newest = (ps: ProductCardProps['product'][], kit: ThemeKit) =>
  [...ps].sort((a, b) => Number(kit.soldOut(a)) - Number(kit.soldOut(b)) || Number(!kit.hasPhoto(a.id)) - Number(!kit.hasPhoto(b.id)) || b.added - a.added);

/* ───────────── Drop: products and a countdown from the merchant's own dates ───────────── */

function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on]);
  return now;
}

function Countdown({ kit, at, soon }: { kit: ThemeKit; at: number; soon: boolean }) {
  const now = useNow(true);
  const left = timeLeft(at, now);
  const date = new Date(at).toLocaleDateString(kit.lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-GB', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', year: 'numeric' });
  const units: [number, string][] = [[left.d, kit.tx('يوم', 'Days')], [left.h, kit.tx('ساعة', 'Hrs')], [left.m, kit.tx('دقيقة', 'Min')], [left.s, kit.tx('ثانية', 'Sec')]];
  const label = soon ? kit.tx(`يبدأ ${date}`, `Drops ${date}`) : kit.tx(`ينتهي ${date}`, `Ends ${date}`);
  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">{soon ? kit.tx('يبدأ خلال', 'Drops in') : kit.tx('ينتهي خلال', 'Ends in')} · <span className="text-fg">{label}</span></p>
      <div role="timer" aria-live="off" aria-label={`${label}: ${units.map(([n, u]) => `${n} ${u}`).join(', ')}`} className="mt-3 flex gap-2" dir="ltr">
        {units.map(([n, u]) => (
          <span key={u} className="flex min-w-[4.25rem] flex-col items-center border-2 border-fg bg-surface px-2 py-2 sm:min-w-[5.5rem]">
            <span className={`${HEAD} text-[34px] leading-none tabular-nums text-fg sm:text-[52px]`}>{String(n).padStart(2, '0')}</span>
            <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-muted">{u}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Drop({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const now = useNow(false);
  const st = dropState(section.start, section.end, now);
  const items = (section.source ? home.productsFor(section.source) : newest(products, kit)).slice(0, 8);
  const timed = st.phase === 'soon' || st.phase === 'live';
  if (!items.length && !timed) return null;
  const Arrow = arrowOf(kit);
  // «Next drop» is a claim: only with a real future start date, and only when the merchant kept the default title.
  const d = meta.sections!.drop.defaults.heading;
  // Drafts tried before this fix may still hold the old «Next drop» default text: treat it as the default too.
  const isDefault = [d.ar, d.en, 'الإصدار القادم', 'Next drop'].includes(title.trim());
  const heading = !isDefault ? title : st.phase === 'soon' ? kit.tx('الإصدار القادم', 'Next drop') : kit.l(d);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="madar-drop">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-fg pb-6">
        <div className="min-w-0">
          <h2 id={headingId} className={cn(HEAD, 'text-[clamp(40px,8vw,88px)] leading-[0.95] text-fg [overflow-wrap:anywhere]')} dir="auto">{heading}</h2>
          {section.body && <p className="mt-3 max-w-lg text-muted" dir="auto">{section.body}</p>}
        </div>
        {timed && <Countdown kit={kit} at={st.at} soon={st.phase === 'soon'} />}
      </div>
      {items.length > 0 && (
        <ul className="scrollbar-thin -mx-4 mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
          {items.map((p, i) => <li key={p.id} className="w-[68%] shrink-0 snap-start sm:w-[42%] md:w-[31%] lg:w-[23.5%]"><MadarCard kit={kit} product={p} layout="rail" index={i} /></li>)}
        </ul>
      )}
      {section.link && (
        <a href={kit.href.resolve(section.link)} className="mt-4 inline-flex h-11 items-center gap-2 text-sm font-bold uppercase tracking-wider text-fg underline decoration-2 underline-offset-8 hover:text-brand-700 dark:hover:text-brand-300">
          {kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" />
        </a>
      )}
    </section>
  );
}

/* ───────────── Featured and categories, re-drawn loud ───────────── */

function BigHead({ kit, id, title, href }: { kit: ThemeKit; id: string; title: string; href?: string }) {
  const Arrow = arrowOf(kit);
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b-2 border-fg pb-4">
      <h2 id={id} className={`${HEAD} min-w-0 text-[clamp(34px,6vw,64px)] leading-[0.95] text-fg [overflow-wrap:anywhere]`} dir="auto">{title}</h2>
      {href && <a href={href} className="inline-flex h-11 shrink-0 items-center gap-2 text-sm font-bold uppercase tracking-wider text-fg underline decoration-2 underline-offset-8 hover:text-brand-700 dark:hover:text-brand-300">{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>}
    </div>
  );
}

function Featured({ kit, section, title, headingId, home }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const list = (section.source ? home.productsFor(section.source) : home.featured(8)).slice(0, 8);
  if (!list.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="madar-featured">
      <BigHead kit={kit} id={headingId} title={title} href={kit.href.all()} />
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {list.map((p, i) => <li key={p.id}><MadarCard kit={kit} product={p} layout="grid" index={i} eager={false} /></li>)}
      </ul>
    </section>
  );
}

function Categories({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id));
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="madar-categories">
      <BigHead kit={kit} id={headingId} title={title} />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id}>
              <a href={kit.href.category(c.id)} className="group flex h-full items-center gap-4 border-2 border-fg bg-surface p-3 transition-colors hover:bg-fg">
                <span className="min-w-0 flex-1">
                  <span className={`${HEAD} line-clamp-1 text-[clamp(28px,4vw,44px)] leading-none text-fg group-hover:text-bg`}>{kit.l(c.name)}</span>
                  <span className="mt-2 block text-xs font-bold uppercase tracking-widest text-muted tabular-nums group-hover:text-bg">{kit.t.resultN(String(c.count))}</span>
                </span>
                {p ? <Photo p={p} variant="thumb" className="!aspect-square w-20 shrink-0 !rounded-none" /> : <span aria-hidden="true" className="size-20 shrink-0 bg-surface-2" />}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Card: hard edges, an index number, a quick add ───────────── */

function MadarCard({ kit, product: p, layout, index, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, cn } = kit.ui;
  const out = kit.soldOut(p);
  const name = kit.l(p.name);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const list = layout === 'list';
  return (
    <article className={cn('group relative flex h-full border-2 border-fg bg-surface motion-safe:transition-shadow hover:shadow-[0_6px_0_var(--color-brand-600)]', list ? 'flex-row' : 'flex-col')} data-card="madar">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 focus-visible:outline-none', list && 'flex flex-1')}>
        <span className={cn('relative block overflow-hidden', list ? 'w-28 shrink-0 border-e-2 border-fg sm:w-36' : 'border-b-2 border-fg')}>
          <Photo p={p} eager={eager} className={cn('aspect-square !rounded-none', out && 'grayscale')} />
          <span aria-hidden="true" className={cn(HEAD, 'absolute top-0 start-0 bg-fg px-2 py-1 text-sm leading-none text-bg tabular-nums')}>{String(index + 1).padStart(2, '0')}</span>
          {out ? <span className="absolute inset-0 grid place-items-center bg-black/40"><Badge p={p} className="-rotate-6 !rounded-none !bg-[#0a0a0b] !px-4 !py-2 !text-sm font-bold uppercase tracking-widest !text-white" /></span>
            : <Badge p={p} className="absolute bottom-2 start-2 !rounded-none font-bold uppercase tracking-wider" />}
        </span>
        <span className={cn('block min-w-0 p-3', list && 'flex-1')}>
          <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-muted">{kit.l(p.catName)}</span>
          <span className={cn(HEAD, 'mt-1 line-clamp-2 text-[19px] leading-[1.1] text-fg')} dir="auto">{name}</span>
        </span>
      </a>
      <div className={cn('mt-auto flex items-center justify-between gap-2 px-3 pb-3', list && 'flex-col items-end justify-end pt-3')}>
        <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0 text-[15px] font-bold tabular-nums" />
        {quick ? (
          <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
            className="grid size-10 shrink-0 place-items-center bg-fg text-bg transition-colors hover:bg-brand-600 hover:text-white">
            <Plus className="size-5" strokeWidth={2.5} aria-hidden="true" />
          </button>
        ) : !out && (
          <a href={kit.href.product(p.id)} aria-label={`${kit.tx('اختر المقاس', 'Pick a size')}: ${name}`} className="grid size-10 shrink-0 place-items-center border-2 border-fg text-fg transition-colors hover:bg-fg hover:text-bg">
            {(() => { const A = arrowOf(kit); return <A className="size-4" aria-hidden="true" />; })()}
          </a>
        )}
      </div>
      <WishButton p={p} className="absolute top-1.5 end-1.5 !rounded-none" />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Product page: gallery on the end side, a bar that keeps «Add to bag» in reach ───────────── */

function MadarProduct({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { Price, cn, wrap } = kit.ui;
  const buyRef = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const [, bump] = useState(0);
  useEffect(() => {
    // «Away» = the real buy row has scrolled up past the header; below the screen it has not been reached yet.
    let raf = 0;
    const check = () => { raf = 0; const el = buyRef.current; setAway(!!el && el.getBoundingClientRect().bottom < 64); };
    const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) window.cancelAnimationFrame(raf); };
  }, []);
  // The real button (the page's own add action, with its option checks); the bar only presses it.
  const real = () => buyRef.current?.querySelector<HTMLButtonElement>('[data-sf-add]') ?? null;
  const btn = away ? real() : null;
  const live = !!btn && !btn.disabled;
  const press = () => {
    const b = real();
    if (b && !b.disabled) { b.click(); window.setTimeout(() => bump((n) => n + 1), 50); }
    else buyRef.current?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
  };
  const out = kit.soldOut(p);
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="madar">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-2 lg:gap-12">
        <div className="min-w-0 md:order-2 md:sticky md:top-24 md:self-start">{gallery}</div>
        <div className="min-w-0 space-y-6">
          {layout.order.map((k) => k === 'buy'
            ? <div key={k} ref={buyRef} className="space-y-4">{parts.buy}</div>
            : <Fragment key={k}>{parts[k]}</Fragment>)}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {away && (
        <div className="fixed inset-x-0 top-14 z-20 border-b-2 border-fg bg-surface sm:top-16" data-madar-bar="">
          <div className={cn(wrap, 'flex h-14 items-center gap-3')}>
            <span className="min-w-0 flex-1">
              <span className={cn(HEAD, 'block truncate text-base leading-tight text-fg')}>{kit.l(p.name)}</span>
              <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[13px]" />
            </span>
            <button type="button" onClick={press}
              className={cn('inline-flex h-10 shrink-0 items-center gap-2 px-5 text-[13px] font-bold uppercase tracking-wider transition-colors', live ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border-2 border-fg text-fg')}>
              <ShoppingBag className="size-4" aria-hidden="true" />
              {out ? kit.t.notifyMe : !kit.canOrder ? kit.tx('عرض التفاصيل', 'See details') : kit.t.add}
            </button>
          </div>
        </div>
      )}
      {sticky}
    </div>
  );
}

/* ───────────── Footer: the store name, huge ───────────── */

function MadarFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = 'text-muted hover:text-fg hover:underline underline-offset-4';
  const col = (h: string, children: ReactNode) => (
    <nav aria-label={h} className="min-w-0">
      <h2 className={cn(HEAD, 'text-xl text-fg')}>{h}</h2>
      <ul className="mt-3 space-y-2 text-sm">{children}</ul>
    </nav>
  );
  return (
    <footer className="dark mt-20 bg-[#0a0a0b] text-fg" data-madar-ink="" data-theme-footer="madar">
      <div className={cn(wrap, 'grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]')}>
        <div className="min-w-0">
          <p className={cn(HEAD, 'line-clamp-2 text-3xl text-fg')}>{parts.storeName}</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{parts.about}</p>
          <div className="mt-5">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-4 flex flex-wrap gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        {col(parts.headings.shop, parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
        {col(parts.headings.care, <>{parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}{parts.careExtras(a)}</>)}
        {col(parts.headings.policies, parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
      </div>
      <div className={cn(wrap, 'border-t border-white/15 py-4 text-xs text-muted')}>{parts.careHours} · {parts.vatNote}</div>
      <p aria-hidden="true" className={cn(HEAD, 'select-none overflow-hidden whitespace-nowrap px-2 text-center text-[clamp(64px,17vw,240px)] leading-[0.85] text-transparent [-webkit-text-stroke:1.5px_#f4f4f0]')}>{parts.storeName}</p>
      {parts.legal}
    </footer>
  );
}

export default defineTheme(meta, {
  Header: MadarHeader,
  Footer: MadarFooter,
  Hero: Cover,
  ProductCard: MadarCard,
  ProductPage: MadarProduct,
  sections: { strip: Strip, drop: Drop, featured: Featured, categories: Categories },
  css: (S) => [
    `${S} [data-madar-ink]{--bg:#0a0a0b;--surface:#141416;--surface-2:#1e1e21;--border:#34343a;--fg:#f4f4f0;--muted:#b9b9bd;--subtle:#8c8c92;color:var(--fg)}`,
    `${S} [data-product-layout=madar] h1{font-size:clamp(38px,5.4vw,68px);line-height:1;text-transform:uppercase;overflow-wrap:anywhere}`,
    `${S} main :is(.rounded-xl,.rounded-2xl,.rounded-3xl){border-radius:0}`,
    `${S} [data-product-layout=madar] [data-sf-add]{text-transform:uppercase;letter-spacing:.06em;font-weight:700}`,
  ].join(''),
});
