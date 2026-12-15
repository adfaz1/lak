// «حملة»: a sale-season store. A billboard with the highest real discount, a campaign band whose countdown exists only
// when the merchant set an end date, the live coupon as a ticket, a deal grid ranked by real discount with band
// chips, and cards that state the discount and the amount saved. No invented urgency, stock or counts.
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Plus, Ticket } from 'lucide-react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps, type SectionProps, type ThemeKit } from '../contract';
import { bands, fitColumns, pctOff, phaseOf, rankDeals, savings, split, topDiscount } from './logic';
import meta from './meta';

const SEC = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';
const H2 = 'font-[family-name:var(--sf-font-heading)] text-[28px] leading-tight text-fg sm:text-[length:var(--sf-h2)]';
const arrowOf = (kit: ThemeKit) => (kit.dir === 'rtl' ? ArrowLeft : ArrowRight);

/* ───────────── Header ───────────── */

function HamlaHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b-4 border-brand-600 bg-surface" data-theme-header="hamla">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 md:gap-5')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} dir="auto" className={cn('min-w-0 max-w-[44vw] shrink-0 truncate font-[family-name:var(--sf-font-heading)] text-2xl leading-none text-fg sm:text-[28px] md:max-w-[26vw]', FOCUS)}>{parts.logo}</a>
        <div className="hidden min-w-0 flex-1 md:block [&_form]:w-full [&_input]:h-11 [&_input]:w-full [&_input]:bg-surface-2">{parts.search}</div>
        <div className="ms-auto flex items-center gap-0.5 md:ms-0">
          <span className="md:hidden">{parts.searchLink}</span>
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      <nav aria-label={kit.t.cats} className="hidden border-t border-border lg:block">
        <ul className={cn(wrap, 'flex h-11 items-center gap-6')}>
          {parts.nav.map((n) => (
            <li key={n.id} className="shrink-0"><a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
              className={cn('inline-flex h-11 items-center border-b-2 text-[14px] font-bold transition-colors', FOCUS, n.current ? 'border-brand-600 text-fg' : 'border-transparent text-muted hover:text-fg')}>{n.label}</a></li>
          ))}
        </ul>
      </nav>
      {parts.drawer}
    </header>
  );
}

/* ───────────── Billboard (hero) ───────────── */

function Billboard({ kit, section, title, headingId, products, home }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const top = topDiscount(products);
  const deals = rankDeals(products.filter((p) => !kit.soldOut(p)));
  const withPhoto = [...deals.filter((p) => kit.hasPhoto(p.id)), ...deals.filter((p) => !kit.hasPhoto(p.id))];
  const fallback = home.featured(3).length ? home.featured(3) : products.filter((p) => !kit.soldOut(p));
  const picks = (withPhoto.length ? withPhoto : fallback).slice(0, 3);
  const Arrow = arrowOf(kit);
  const tilt = ['lg:-rotate-3', 'lg:translate-y-6', 'lg:rotate-3'];
  return (
    <section aria-labelledby={headingId} className="relative overflow-hidden bg-brand-700 text-white" data-theme-section="hamla-billboard">
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(135deg,#fff 0 2px,transparent 2px 22px)' }} />
      <div className={cn(wrap, 'relative grid items-center gap-8 py-9 sm:py-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12')}>
        <div className="min-w-0">
          {top !== null && (
            <p className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-[15px] font-bold text-brand-800">
              {kit.tx('خصم يصل إلى', 'Up to')}<span className="font-[family-name:var(--sf-font-heading)] text-[22px] leading-none tabular-nums" dir="ltr">{top}%</span>{kit.lang === 'en' && 'off'}
            </p>
          )}
          <h1 id={headingId} className="mt-4 line-clamp-3 font-[family-name:var(--sf-font-heading)] text-[40px] leading-[1.1] text-white sm:text-[64px] lg:text-[76px]" dir="auto">{title}</h1>
          {(section.body?.trim() || home.offer) && <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-white sm:text-lg" dir="auto">{section.body?.trim() || home.offer?.text}{!section.body?.trim() && home.offer && <> <bdi dir="ltr" className="rounded border border-dashed border-white/70 px-1.5 font-bold">{home.offer.code}</bdi></>}</p>}
          <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className={cn('mt-6 inline-flex min-h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-white px-7 text-[15px] font-bold text-brand-800 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white')}>
            {kit.tx('تسوّق العروض', 'Shop the deals')}<Arrow className="size-4" aria-hidden="true" />
          </a>
        </div>
        {picks.length > 0 && (
          <ul className="grid grid-cols-3 gap-3 sm:gap-5 lg:pb-6" aria-label={kit.tx('من العروض', 'From the deals')}>
            {picks.map((p, i) => {
              const pct = kit.discountPct(p);
              return (
                <li key={p.id} className={cn('min-w-0 motion-safe:transition-transform', picks.length === 3 && tilt[i])}>
                  <a href={kit.href.product(p.id)} className="group relative block rounded-[var(--sf-radius-card)] bg-white p-1.5 shadow-[0_18px_40px_-20px_rgb(0_0_0/0.6)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                    <Photo p={p} eager={i < 3} className="!aspect-[3/4] !rounded-[calc(var(--sf-radius-card)-6px)]" />
                    {pct !== null && <span className="absolute -top-2 -end-2 grid size-12 place-items-center rounded-full bg-fg font-[family-name:var(--sf-font-heading)] text-[15px] text-bg sm:size-14 sm:text-lg"><bdi dir="ltr">−{pct}%</bdi></span>}
                    <span className="sr-only">{kit.l(p.name)}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ───────────── Campaign band: honest dates + the live coupon ───────────── */

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function Season({ kit, section, title, headingId, home }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const first = phaseOf(section, Date.now()).phase;
  const now = useNow(first === 'live' || first === 'soon' || first === 'upcoming');
  const { phase, target } = phaseOf(section, now);
  const [copied, setCopied] = useState(false);
  const offer = home.offer;
  const body = section.body?.trim();
  if (phase === 'none' && !offer && !body) return null;
  const day = (ms: number) => new Intl.DateTimeFormat(kit.lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }).format(ms);
  const left = target !== null ? split(target - now) : null;
  const counting = (phase === 'live' || phase === 'soon' || phase === 'upcoming') && left;
  const units: [number, string][] = left ? [[left.d, kit.tx('يوم', 'days')], [left.h, kit.tx('ساعة', 'hours')], [left.m, kit.tx('دقيقة', 'min')], [left.s, kit.tx('ثانية', 'sec')]] : [];
  const status = target === null ? null
    : phase === 'upcoming' ? kit.tx(`تبدأ ${day(target)}`, `Starts ${day(target)}`)
    : phase === 'ended' ? kit.tx(`انتهت الحملة في ${day(target)}`, `This campaign ended on ${day(target)}`)
    : kit.tx(`تنتهي ${day(target)} (آخر اليوم بتوقيت الرياض)`, `Ends ${day(target)} (end of day, Riyadh time)`);
  const copy = () => {
    if (!offer) return;
    navigator.clipboard?.writeText(offer.code).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2500); }, () => {});
  };
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="hamla-season" data-phase={phase}>
      <div className={cn('grid gap-6 rounded-[calc(var(--sf-radius-card)+6px)] bg-fg p-5 text-bg sm:p-8', offer && 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center')}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id={headingId} className="font-[family-name:var(--sf-font-heading)] text-[28px] leading-tight sm:text-[36px]" dir="auto">{title}</h2>
            {phase === 'soon' && <span className="rounded-full bg-brand-600 px-3 py-1 text-[13px] font-bold text-white">{kit.tx('ينتهي قريبًا', 'Ends soon')}</span>}
          </div>
          {body && <p className="mt-2 max-w-2xl leading-relaxed opacity-90" dir="auto">{body}</p>}
          {status && <p className="mt-2 text-sm font-semibold opacity-90">{status}</p>}
          {counting && (
            <div role="timer" aria-label={status ?? undefined} className="mt-5 flex flex-wrap gap-2 sm:gap-3">
              {units.map(([n, u], i) => (
                <span key={i} aria-hidden="true" className="flex min-w-[68px] flex-col items-center rounded-[var(--sf-radius-card)] bg-bg/10 px-3 py-2 ring-1 ring-bg/20 sm:min-w-[84px]">
                  <span className="font-[family-name:var(--sf-font-heading)] text-[32px] leading-none tabular-nums sm:text-[44px]" dir="ltr">{String(n).padStart(2, '0')}</span>
                  <span className="mt-1 text-[12px] opacity-85">{u}</span>
                </span>
              ))}
            </div>
          )}
          {section.link && phase !== 'ended' && (
            <a href={kit.href.resolve(section.link)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-sm font-bold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bg">{kit.t.viewAll}</a>
          )}
        </div>
        {offer && (
          <div className="relative rounded-[var(--sf-radius-card)] bg-bg p-5 text-fg">
            <span aria-hidden="true" className="absolute -start-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-fg" />
            <span aria-hidden="true" className="absolute -end-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-fg" />
            <p className="flex items-center gap-2 text-[13px] font-bold text-brand-700 dark:text-brand-300"><Ticket className="size-4" aria-hidden="true" />{kit.t.offerTitle}</p>
            <p className="mt-2 font-semibold" dir="auto">{offer.text}</p>
            <div className="mt-4 flex items-stretch gap-2 border-t-2 border-dashed border-border pt-4">
              <bdi dir="ltr" className="flex min-h-11 flex-1 items-center justify-center rounded-[var(--sf-radius-input)] bg-surface-2 px-3 font-mono text-lg font-bold tracking-widest">{offer.code}</bdi>
              <button type="button" onClick={copy} className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-[var(--sf-radius-btn)] bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700', FOCUS)}
                aria-label={kit.tx(`انسخ الكود ${offer.code}`, `Copy code ${offer.code}`)}>
                {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}{copied ? kit.tx('نُسخ', 'Copied') : kit.tx('انسخ', 'Copy')}
              </button>
            </div>
            <p className="mt-3 text-xs text-muted" aria-live="polite">{offer.terms}</p>
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────────── Deals ranked by real discount ───────────── */

const PAGE = 10;

function Deals({ kit, section, title, headingId, products, home }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const pool = section.source ? home.productsFor(section.source) : products;
  const deals = rankDeals(pool);
  const [min, setMin] = useState(0);
  const [more, setMore] = useState(false);
  if (!deals.length) return null;
  const chips = bands(deals);
  const shown = deals.filter((p) => (pctOff(p) ?? 0) >= min);
  const vis = more ? shown : shown.slice(0, PAGE);
  const chip = (on: boolean) => cn('inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-bold transition-colors', FOCUS, on ? 'border-fg bg-fg text-bg' : 'border-border bg-surface text-fg hover:border-fg/50');
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="hamla-deals">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={headingId} className={H2} dir="auto">{title}</h2>
        <p className="text-sm text-muted">{kit.t.resultN(String(shown.length))}</p>
      </div>
      {chips.length > 0 && (
        <div role="group" aria-label={kit.tx('حسب نسبة الخصم', 'By discount')} className="scrollbar-thin -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <button type="button" aria-pressed={min === 0} onClick={() => { setMin(0); setMore(false); }} className={chip(min === 0)}>{kit.tx('الكل', 'All')} <span className="tabular-nums opacity-80">{deals.length}</span></button>
          {chips.map((b) => (
            <button key={b.min} type="button" aria-pressed={min === b.min} onClick={() => { setMin(b.min); setMore(false); }} className={chip(min === b.min)}>
              <span dir="ltr">{b.min}%+</span> <span className="tabular-nums opacity-80">{b.count}</span>
            </button>
          ))}
        </div>
      )}
      <ul className={cn('mt-5 grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4', vis.length >= 3 && 'md:grid-cols-3', vis.length === 4 && 'lg:grid-cols-4', vis.length >= 5 && 'lg:grid-cols-5')}>
        {vis.map((p, i) => <li key={p.id} className="min-w-0"><HamlaCard kit={kit} product={p} layout="grid" index={i} eager={i < 2} /></li>)}
      </ul>
      {shown.length > PAGE && !more && (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => setMore(true)} className={cn('inline-flex min-h-11 items-center gap-2 rounded-[var(--sf-radius-btn)] border-2 border-fg px-6 text-sm font-bold text-fg hover:bg-fg hover:text-bg', FOCUS)}>
            {kit.tx(`اعرض ${shown.length - PAGE} عرضًا آخر`, `Show ${shown.length - PAGE} more deals`)}
          </button>
        </div>
      )}
    </section>
  );
}

/* ───────────── Categories: aisles with their real deal counts ───────────── */

function Aisles({ kit, title, headingId, categories, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const cats = categories.filter((c) => c.count > 0);
  if (!cats.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  const deals = (id: string) => products.filter((p) => p.cat === id && !kit.soldOut(p) && kit.discountPct(p) !== null).length;
  const lg = fitColumns(cats.length, 6, 3);
  const md = fitColumns(cats.length, 4, 2);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="hamla-aisles">
      <h2 id={headingId} className={H2} dir="auto">{title}</h2>
      <ul className="mt-5 grid grid-cols-2 gap-3 md:[grid-template-columns:repeat(var(--md),minmax(0,1fr))] lg:[grid-template-columns:repeat(var(--lg),minmax(0,1fr))]" style={{ '--md': md, '--lg': lg } as never}>
        {cats.map((c, i) => {
          const p = cover(c.id);
          const n = deals(c.id);
          const wide = cats.length % 2 === 1 && i === cats.length - 1;
          return (
            <li key={c.id} className={cn(wide && 'max-md:col-span-2')}>
              <a href={kit.href.category(c.id)} className={cn('group relative flex h-full overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface transition-colors hover:border-brand-600', wide ? 'max-md:flex-row' : '', 'flex-col', FOCUS)}>
                {p ? <Photo p={p} variant="thumb" className={cn('!aspect-[4/3] w-full !rounded-none', wide && 'max-md:!aspect-square max-md:w-28 max-md:shrink-0')} />
                  : <span className={cn('block aspect-[4/3] w-full bg-surface-2', wide && 'max-md:aspect-square max-md:w-28 max-md:shrink-0')} aria-hidden="true" />}
                <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 p-3">
                  <span className="truncate font-[family-name:var(--sf-font-heading)] text-lg leading-tight text-fg" dir="auto">{kit.l(c.name)}</span>
                  <span className="text-xs text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
                  {n > 0 && <span className="text-xs font-bold text-brand-700 dark:text-brand-300">{kit.tx(`${n} بتخفيض`, `${n} on sale`)}</span>}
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

function HamlaCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const pct = kit.discountPct(p);
  const sv = savings(p);
  const name = kit.l(p.name);
  const list = layout === 'list';
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  return (
    <article className={cn('group relative flex h-full overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface transition-colors hover:border-brand-600', list ? 'flex-row' : 'flex-col')} data-card="hamla">
      <a href={kit.href.product(p.id)} className={cn('relative block shrink-0', list && 'w-32 sm:w-40', FOCUS)} tabIndex={-1} aria-hidden="true">
        <Photo p={p} eager={eager} className={cn('!aspect-square !rounded-none', out && 'opacity-60 grayscale')} />
        {pct !== null && !out
          ? <span className="absolute top-0 start-0 rounded-ee-[var(--sf-radius-card)] bg-brand-600 px-2.5 pb-1 pt-1.5 font-[family-name:var(--sf-font-heading)] text-[20px] leading-none text-white"><bdi dir="ltr">−{pct}%</bdi></span>
          : <Badge p={p} className="absolute top-2 start-2" />}
      </a>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3">
        <a href={kit.href.product(p.id)} className={cn('line-clamp-2 min-h-[2.6em] text-[14px] font-bold leading-snug text-fg hover:underline', FOCUS)} dir="auto">{name}</a>
        <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[16px]" />
        {sv && !out && <p className="text-[12px] font-bold text-brand-700 dark:text-brand-300">{sv.upTo ? kit.tx('توفير حتى', 'Save up to') : kit.tx('توفير', 'Save')} {kit.money(sv.amount)}</p>}
        {pct !== null && !out && <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, pct)}%` }} /></span>}
        <Stars productId={p.id} />
        <div className="mt-auto pt-1.5">
          {quick ? (
            <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
              className={cn('inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[var(--sf-radius-btn)] bg-fg text-[13px] font-bold text-bg transition-colors hover:bg-brand-600 hover:text-white', FOCUS)}>
              <Plus className="size-4" aria-hidden="true" />{kit.tx('أضف', 'Add')}
            </button>
          ) : (
            <a href={kit.href.product(p.id)} aria-label={`${out ? kit.t.soldOut : kit.canOrder ? kit.tx('اختر الخيارات', 'Choose options') : kit.tx('التفاصيل', 'Details')}: ${name}`}
              className={cn('inline-flex h-10 w-full items-center justify-center rounded-[var(--sf-radius-btn)] border text-[13px] font-bold transition-colors', FOCUS, out ? 'border-border text-muted' : 'border-fg text-fg hover:bg-fg hover:text-bg')}>
              {out ? kit.t.soldOut : kit.canOrder ? kit.tx('اختر الخيارات', 'Choose options') : kit.tx('التفاصيل', 'Details')}
            </a>
          )}
        </div>
      </div>
      <WishButton p={p} className="absolute top-1.5 end-1.5" />
      <CardApps p={p} />
    </article>
  );
}

export default defineTheme(meta, {
  Header: HamlaHeader,
  Hero: Billboard,
  ProductCard: HamlaCard,
  sections: { season: Season, deals: Deals, categories: Aisles },
});
