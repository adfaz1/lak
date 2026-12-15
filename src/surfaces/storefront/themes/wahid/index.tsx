// «واحد»: a long-scroll landing for the merchant's lead product (stage → why → benefits → steps → real reviews → FAQ →
// policies), a buy bar that slides in under the header once the stage is passed, and wide cards for the rest of the
// store. Every word is the merchant's (or the product's own data); nothing is invented.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BadgeCheck, ChevronDown, Quote, Receipt, RotateCcw, Star, Truck } from 'lucide-react';
import { defineTheme, type HeaderSlotProps, type HomeData, type ProductCardProps, type SectionProps, type ThemeKit } from '../contract';
import { firstColor, fitColumns, lines, parseFaq, pickVariant, shopperFacts, sizesFor } from './logic';
import meta from './meta';

type P = SectionProps['products'][number];
const SEC = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';
const H2 = 'text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]';
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';
const BTN = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--sf-radius-btn)] px-6 text-sm font-semibold transition-colors ${FOCUS}`;
const PRIMARY = `${BTN} bg-brand-600 text-white hover:bg-brand-700`;
const GHOST = `${BTN} border border-border bg-surface text-fg hover:border-fg/40`;

/** The lead product: the section's picture product, else the first featured product, else the first product. */
const leadOf = (home: HomeData, products: P[], ref?: string): P | undefined => home.image(ref).product ?? home.featured(1)[0] ?? products[0];
const arrowOf = (kit: ThemeKit) => (kit.dir === 'rtl' ? ArrowLeft : ArrowRight);

/* ───────────── Header ───────────── */

function WahidHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur" data-theme-header="wahid">
      <div className={cn(wrap, 'flex h-14 items-center gap-2 sm:h-16')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} dir="auto" className={cn('min-w-0 max-w-[46vw] truncate font-[family-name:var(--sf-font-heading)] text-lg font-bold text-fg sm:text-xl lg:max-w-[22vw]', FOCUS)}>{parts.logo}</a>
        <nav aria-label={kit.t.cats} className="mx-auto hidden min-w-0 lg:block">
          <ul className="flex items-center gap-1 rounded-full border border-border bg-surface p-1">
            {parts.nav.slice(0, 7).map((n) => (
              <li key={n.id}><a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                className={cn('inline-flex h-9 items-center whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors', FOCUS, n.current ? 'bg-fg text-bg' : 'text-muted hover:bg-surface-2 hover:text-fg')}>{n.label}</a></li>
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

/* ───────────── Buy action (shared by the stage and the bar) ───────────── */

function BuyAction({ kit, p, color, size, compact }: { kit: ThemeKit; p: P; color?: string; size?: string; compact?: boolean }) {
  const { cn } = kit.ui;
  const name = kit.l(p.name);
  const v = pickVariant(p, color, size);
  const out = kit.soldOut(p) || (!!v && v.stock <= 0);
  const cls = cn(compact ? 'min-h-10 px-4 text-[13px]' : 'min-h-12 px-7');
  if (out || !kit.canOrder) {
    return <a href={kit.href.product(p.id)} className={cn(GHOST, cls)} aria-label={`${out ? kit.t.soldOut : kit.tx('التفاصيل', 'Details')}: ${name}`}>{out ? kit.t.soldOut : kit.tx('التفاصيل', 'Details')}</a>;
  }
  if (kit.quickAdd(p)) return <button type="button" onClick={() => kit.addToBag(p)} className={cn(PRIMARY, cls)} aria-label={`${kit.t.add}: ${name}`}>{kit.t.add}</button>;
  const label = v ? kit.tx('تابع للشراء', 'Continue to buy') : kit.tx('اختر الخيارات', 'Choose options');
  return <a href={kit.href.product(p.id, { color, size })} className={cn(PRIMARY, cls)} aria-label={`${label}: ${name}`}>{label}</a>;
}

/** Real price of the current choice (its own compare-at when the merchant set one). */
function ChoicePrice({ kit, p, color, size, className }: { kit: ThemeKit; p: P; color?: string; size?: string; className?: string }) {
  const v = pickVariant(p, color, size);
  const price = v?.price ?? kit.fromPrice(p);
  const was = v?.compareAt ?? p.compareAt;
  return <kit.ui.Price v={price} compareAt={was && was > price ? was : undefined} from={!v && kit.hasRange(p)} className={className} />;
}

/* ───────────── Stage (hero) + buy bar ───────────── */

function Stage({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Stars } = kit.ui;
  const p = leadOf(home, products, section.image);
  const upload = home.image(section.image).src;
  const cta = useRef<HTMLDivElement>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = cta.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  if (!p) return null;
  const colors = kit.colors(p);
  const Arrow = arrowOf(kit);
  return (
    <section aria-labelledby={headingId} className="relative" data-theme-section="wahid-stage">
      <div className={cn(wrap, 'grid items-center gap-6 pt-6 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:pt-14')}>
        <div className="order-2 min-w-0 lg:order-1">
          <p className="inline-flex max-w-full items-center gap-2 truncate rounded-full border border-border bg-surface px-3 py-1 text-[12px] font-semibold text-muted">
            <span className="size-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />{kit.l(p.catName)}
          </p>
          <h1 id={headingId} className="mt-4 line-clamp-3 text-[32px] leading-[1.12] text-fg sm:text-[length:var(--sf-h1)]" dir="auto">{title}</h1>
          <p className="mt-4 line-clamp-4 max-w-xl text-[16px] leading-relaxed text-muted sm:text-lg" dir="auto">{section.body?.trim() || kit.l(p.blurb)}</p>
          <div className="mt-6 rounded-[var(--sf-radius-card)] border border-border bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <a href={kit.href.product(p.id)} className={cn('line-clamp-2 min-w-0 font-semibold text-fg hover:underline', FOCUS)} dir="auto">{kit.l(p.name)}</a>
              <ChoicePrice kit={kit} p={p} className="text-xl" />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Stars productId={p.id} />
              {colors.length > 0 && (
                <ul className="flex flex-wrap items-center gap-1.5" aria-label={kit.t.color}>
                  {colors.slice(0, 8).map((c) => <li key={c.id} title={c.name}><kit.ui.Swatch c={c.id} size={16} /><span className="sr-only">{c.name}</span></li>)}
                </ul>
              )}
            </div>
            <div ref={cta} className="mt-4 flex flex-wrap gap-3">
              <BuyAction kit={kit} p={p} color={p.variants.length === 1 ? p.variants[0].color : undefined} />
              <a href={kit.href.product(p.id)} className={GHOST}>{kit.tx('كل التفاصيل', 'All the details')}<Arrow className="size-4" aria-hidden="true" /></a>
            </div>
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <a href={kit.href.product(p.id)} aria-label={kit.l(p.name)} className={cn('group relative mx-auto block aspect-square w-full max-w-[300px] sm:max-w-[520px]', FOCUS, 'rounded-full')}>
            <span aria-hidden="true" className="absolute inset-0 rounded-full border border-dashed border-brand-600/40" />
            <span aria-hidden="true" className="absolute inset-[5%] rounded-full bg-gradient-to-b from-brand-100 to-surface-2 dark:from-brand-900 dark:to-surface-2" />
            {upload ? <img src={upload} alt="" className="absolute inset-[9%] size-[82%] rounded-full object-cover" />
              : <Photo p={p} eager variant="hero" className="!absolute inset-[9%] !aspect-auto size-[82%] !rounded-full" />}
          </a>
        </div>
      </div>
      <BuyBar kit={kit} p={p} show={past} />
    </section>
  );
}

function BuyBar({ kit, p, show }: { kit: ThemeKit; p: P; show: boolean }) {
  const { cn, wrap, Photo } = kit.ui;
  const [color, setColor] = useState<string | undefined>(() => firstColor(p));
  const [size, setSize] = useState<string | undefined>(p.sizes.length === 1 ? p.sizes[0] : undefined);
  const colors = kit.colors(p);
  const free = !!p.options?.length;
  const sizes = sizesFor(p, color);
  return (
    <div data-wahid-bar="" aria-hidden={!show}
      className={cn('fixed inset-x-0 top-14 z-20 border-b border-border bg-surface/95 shadow-[0_12px_24px_-18px_rgb(0_0_0/0.4)] backdrop-blur sm:top-16 motion-safe:transition-[transform,opacity,visibility] motion-safe:duration-300',
        show ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-full opacity-0')}>
      <div className={cn(wrap, 'flex h-16 items-center gap-3')}>
        <Photo p={p} color={color as never} variant="thumb" className="size-11 shrink-0 !rounded-full" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-fg" dir="auto">{kit.l(p.name)}</p>
          <ChoicePrice kit={kit} p={p} color={color} size={size} className="text-[13px]" />
        </div>
        {!free && colors.length > 1 && (
          <div role="group" aria-label={kit.t.chooseColor} className="hidden items-center gap-1 md:flex">
            {colors.slice(0, 6).map((c) => (
              <button key={c.id} type="button" aria-pressed={color === c.id} aria-label={c.name} title={c.name} onClick={() => setColor(c.id)} tabIndex={show ? 0 : -1}
                className={cn('grid size-10 place-items-center rounded-full', FOCUS, color === c.id ? 'ring-2 ring-fg' : 'ring-1 ring-border')}>
                <kit.ui.Swatch c={c.id} size={22} />
              </button>
            ))}
          </div>
        )}
        {!free && p.sizes.length > 1 && (
          <label className="hidden sm:block">
            <span className="sr-only">{kit.t.chooseSize}</span>
            <select value={size ?? ''} onChange={(e) => setSize(e.target.value || undefined)} tabIndex={show ? 0 : -1}
              className={cn('h-10 max-w-40 rounded-[var(--sf-radius-input)] border border-border bg-surface px-3 text-[13px] text-fg', FOCUS)}>
              <option value="">{kit.t.size}</option>
              {sizes.map((s) => <option key={s.size} value={s.size} disabled={s.out}>{s.out ? `${s.size} · ${kit.t.soldOut}` : s.size}</option>)}
            </select>
          </label>
        )}
        <span className={cn(!show && '[&_*]:pointer-events-none')}><BuyAction kit={kit} p={p} color={color} size={size} compact /></span>
      </div>
    </div>
  );
}

/* ───────────── Landing sections ───────────── */

function Why({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const pic = home.image(section.image);
  const p = pic.product ?? leadOf(home, products);
  const words = section.body?.trim() || home.about;
  if (!words) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="wahid-why">
      <div className="grid items-center gap-8 overflow-hidden rounded-[calc(var(--sf-radius-card)+8px)] bg-fg p-6 text-bg sm:p-12 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:gap-14">
        <div className="min-w-0">
          <h2 id={headingId} className="text-[13px] font-semibold tracking-[0.12em] text-bg/80" dir="auto">{title}</h2>
          <p className={cn('mt-4 font-[family-name:var(--sf-font-heading)] font-semibold leading-snug', words.length > 140 ? 'text-[19px] sm:text-[24px]' : 'text-[22px] sm:text-[32px]')} dir="auto">{words}</p>
        </div>
        {pic.src ? <img src={pic.src} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-[var(--sf-radius-image)] object-cover" />
          : p ? <Photo p={p} className="!aspect-[4/3]" /> : null}
      </div>
    </section>
  );
}

/** Numbered benefits from the merchant's lines, else the product's own detail lines ("Label: value" become spec tiles). */
function Benefits({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const p = home.image(section.image).product ?? leadOf(home, products);
  const own = lines(section.body);
  const facts = p ? shopperFacts(p.details.map(kit.l), (p.x?.attrs ?? []).map((a) => ({ label: kit.l(a.label), value: kit.l(a.value), kind: a.kind }))) : [];
  const items = (own.length ? own : facts).filter((x) => x.trim()).slice(0, 8);
  if (!own.length && items.length < 2) return null;
  if (!items.length) return null;
  const split = (x: string) => { const i = x.search(/[:：]/); return i > 0 && i < 28 ? { k: x.slice(0, i).trim(), v: x.slice(i + 1).trim() } : null; };
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="wahid-benefits">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={headingId} className={H2} dir="auto">{title}</h2>
        {p && !own.length && <a href={kit.href.product(p.id)} className={cn('max-w-full truncate text-sm font-semibold text-brand-700 underline-offset-4 hover:underline sm:max-w-md dark:text-brand-300', FOCUS)} dir="auto">{kit.l(p.name)}</a>}
      </div>
      <ol className={cn('mt-6 grid gap-3 sm:grid-cols-2', items.length >= 3 && 'lg:grid-cols-3', items.length === 4 || items.length >= 7 ? 'xl:grid-cols-4' : '')}>
        {items.map((x, i) => {
          const kv = split(x);
          return (
            <li key={i} className="flex min-h-32 flex-col justify-between gap-4 rounded-[var(--sf-radius-card)] border border-border bg-surface p-5 sm:p-6">
              <span aria-hidden="true" className="font-[family-name:var(--sf-font-heading)] text-sm font-bold tabular-nums text-brand-700 dark:text-brand-300">{String(i + 1).padStart(2, '0')}</span>
              {kv ? (
                <p className="min-w-0" dir="auto"><span className="block text-[13px] font-medium text-muted">{kv.k}</span><span className="mt-1 block break-words font-[family-name:var(--sf-font-heading)] text-2xl font-bold text-fg">{kv.v}</span></p>
              ) : <p className="min-w-0 text-lg font-medium leading-snug text-fg" dir="auto">{x}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Steps({ kit, section, title, headingId }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const items = lines(section.body).slice(0, 5);
  if (!items.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="wahid-steps">
      <h2 id={headingId} className={cn(H2, 'text-center')} dir="auto">{title}</h2>
      <ol className={cn('relative mt-10 grid gap-8 sm:gap-6', items.length > 2 && 'md:grid-cols-3', items.length === 2 && 'md:grid-cols-2', items.length > 3 && 'lg:grid-cols-4', items.length > 4 && 'lg:grid-cols-5')}>
        {items.map((x, i) => (
          <li key={i} className="relative flex gap-4 md:flex-col md:items-center md:text-center">
            {i < items.length - 1 && <span aria-hidden="true" className="absolute start-5 top-12 h-[calc(100%-1rem)] border-s-2 border-dashed border-border md:start-[calc(50%+2rem)] md:top-5 md:h-0 md:w-[calc(100%-4rem+var(--sf-gap-x,24px))] md:border-s-0 md:border-t-2" />}
            <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white tabular-nums" aria-hidden="true">{i + 1}</span>
            <p className="min-w-0 pt-2 text-[15px] leading-relaxed text-fg md:max-w-60 md:pt-0" dir="auto"><span className="sr-only">{i + 1}. </span>{x}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Faq({ kit, section, title, headingId }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const qa = parseFaq(section.body);
  if (!qa.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="wahid-faq">
      <div className="mx-auto max-w-3xl">
        <h2 id={headingId} className={H2} dir="auto">{title}</h2>
        <div className="mt-6 space-y-3">
          {qa.map((x, i) => (
            <details key={i} className="group rounded-[var(--sf-radius-card)] border border-border bg-surface open:border-fg/30" {...(i === 0 ? { open: true } : {})}>
              <summary className={cn('flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--sf-radius-card)] px-5 py-3 font-semibold text-fg [&::-webkit-details-marker]:hidden', FOCUS)}>
                <span dir="auto">{x.q}</span>
                <ChevronDown className="size-5 shrink-0 text-muted motion-safe:transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="px-5 pb-5 leading-relaxed text-muted" dir="auto">{x.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Assurance({ kit, section, title, headingId }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const Arrow = arrowOf(kit);
  const rows = [
    { icon: RotateCcw, h: kit.t.pReturns, d: kit.tx('شروط الاسترجاع كما نشرها المتجر.', 'The return terms as the store publishes them.'), href: kit.href.page('returns') },
    { icon: Truck, h: kit.t.pShipping, d: kit.t.vDeliveryD, href: kit.href.page('shipping') },
    { icon: Receipt, h: kit.t.pTerms, d: kit.t.vVatD, href: kit.href.page('terms') },
  ];
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="wahid-promise">
      <div className="grid gap-8 rounded-[calc(var(--sf-radius-card)+8px)] border border-border bg-surface-2 p-6 sm:p-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
        <div>
          <h2 id={headingId} className={H2} dir="auto">{title}</h2>
          {section.body?.trim() && <p className="mt-4 text-lg leading-relaxed text-fg" dir="auto">{section.body}</p>}
          <p className="mt-3 text-sm text-muted">{kit.t.vatNote}</p>
        </div>
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.h}>
              <a href={r.href} className={cn('group flex min-h-16 items-center gap-4 rounded-[var(--sf-radius-card)] border border-border bg-surface px-5 py-4 transition-colors hover:border-fg/40', FOCUS)}>
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-300"><r.icon className="size-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold text-fg">{r.h}</span><span className="block text-sm text-muted">{r.d}</span></span>
                <Arrow className="size-4 shrink-0 text-muted motion-safe:transition-transform group-hover:-translate-x-0.5 ltr:group-hover:translate-x-0.5" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Real published reviews only: one large quote, the rest beside it. Nothing at all when there are none. */
function Voices({ kit, title, headingId, home, products }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const list = home.reviews;
  if (!list.length) return null;
  const stars = (n: number) => (
    <span className="flex gap-0.5" role="img" aria-label={kit.tx(`${n} من 5`, `${n} out of 5`)}>
      {Array.from({ length: 5 }, (_, i) => <Star key={i} className={cn('size-4', i < n ? 'fill-current text-amber-500' : 'text-border')} aria-hidden="true" />)}
    </span>
  );
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="wahid-voices">
      <h2 id={headingId} className={H2} dir="auto">{title}</h2>
      <ul className={cn('mt-6 grid gap-4', list.length > 1 && 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]')}>
        {list.map((r, i) => {
          const p = products.find((x) => x.id === r.productId);
          return (
            <li key={r.id} className={cn(i === 0 && list.length > 2 && 'lg:row-span-2')}>
              <figure className="flex h-full flex-col gap-4 rounded-[var(--sf-radius-card)] border border-border bg-surface p-6 sm:p-8">
                <Quote className="size-6 text-brand-700 dark:text-brand-300" aria-hidden="true" />
                {stars(r.rating)}
                <blockquote className={cn('flex-1 leading-relaxed text-fg', i === 0 ? 'text-xl sm:text-2xl' : 'text-base')} dir="auto">{r.text}</blockquote>
                <figcaption className="text-sm text-muted">
                  <span className="font-semibold text-fg">{kit.l(r.author)}</span>
                  {r.verified && <span className="ms-2 inline-flex items-center gap-1 text-xs"><BadgeCheck className="size-3.5" aria-hidden="true" />{kit.tx('مشترٍ موثّق', 'Verified buyer')}</span>}
                  {p && <a href={kit.href.product(p.id)} className="mt-1 block truncate text-xs underline-offset-2 hover:underline">{kit.l(p.name)}</a>}
                </figcaption>
              </figure>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Categories as photo tiles; the column count fits the real number of categories, so no tile sits alone. */
function Shelves({ kit, title, headingId, categories, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const cats = categories.filter((c) => c.count > 0);
  if (!cats.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  const lg = fitColumns(cats.length, 6, 3);
  const md = fitColumns(cats.length, 3, 2);
  const Arrow = arrowOf(kit);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="wahid-categories">
      <div className="flex items-end justify-between gap-4">
        <h2 id={headingId} className={H2} dir="auto">{title}</h2>
        <a href={kit.href.all()} className={cn('inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-fg underline-offset-4 hover:underline', FOCUS)}>{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>
      </div>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:[grid-template-columns:repeat(var(--md),minmax(0,1fr))] lg:[grid-template-columns:repeat(var(--lg),minmax(0,1fr))]" style={{ '--md': md, '--lg': lg } as never}>
        {cats.map((c, i) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className={cn(cats.length % 2 === 1 && i === cats.length - 1 && 'max-md:col-span-2')}>
              <a href={kit.href.category(c.id)} className={cn('group flex h-full items-center gap-3 rounded-[var(--sf-radius-card)] border border-border bg-surface p-2.5 pe-4 transition-colors hover:border-fg/30', FOCUS)}>
                {p ? <Photo p={p} variant="thumb" className="size-14 shrink-0 !rounded-full sm:size-16" /> : <span className="size-14 shrink-0 rounded-full bg-surface-2 sm:size-16" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-fg" dir="auto">{kit.l(c.name)}</span>
                  <span className="block text-xs text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Card ───────────── */

/** Wide card on a phone row (photo beside the words), upright card in narrow columns; the product's own blurb. */
function WahidCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const list = layout === 'list';
  const Arrow = arrowOf(kit);
  return (
    <article className="group relative @container h-full" data-card="wahid">
      <div className={cn('flex h-full gap-4 rounded-[var(--sf-radius-card)] border border-border bg-surface p-3 shadow-[var(--sf-shadow-card)] transition-colors hover:border-fg/30', list ? 'flex-row' : 'flex-col @[21rem]:flex-row')}>
        <a href={kit.href.product(p.id)} tabIndex={-1} aria-hidden="true" className={cn('relative block shrink-0 self-start', list ? 'w-32' : 'w-full @[21rem]:w-[42%]')}>
          <Photo p={p} eager={eager} className={cn('!aspect-square', out && 'opacity-60 grayscale')} />
          <Badge p={p} className="absolute bottom-2 start-2" />
        </a>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-1 @[21rem]:py-1">
          <span className="truncate text-[11px] font-semibold tracking-wide text-muted">{kit.l(p.catName)}</span>
          <a href={kit.href.product(p.id)} className="line-clamp-2 font-[family-name:var(--sf-font-heading)] text-[16px] font-semibold leading-snug text-fg after:absolute after:inset-0 after:rounded-[var(--sf-radius-card)] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand-600" dir="auto">{kit.l(p.name)}</a>
          <p className="line-clamp-2 text-[13px] leading-relaxed text-muted" dir="auto">{kit.l(p.blurb)}</p>
          <Stars productId={p.id} />
          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
            <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[15px]" />
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-fg transition-colors group-hover:bg-brand-600 group-hover:text-white"><Arrow className="size-4" /></span>
          </div>
        </div>
      </div>
      <WishButton p={p} className="absolute top-4 start-4 z-10" />
      <div className="relative z-10"><CardApps p={p} /></div>
    </article>
  );
}

export default defineTheme(meta, {
  Header: WahidHeader,
  Hero: Stage,
  ProductCard: WahidCard,
  sections: { why: Why, benefits: Benefits, steps: Steps, faq: Faq, promise: Assurance, testimonials: Voices, categories: Shelves },
});
