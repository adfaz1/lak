// «حجز»: a store for services and appointments. A ruled «appointment book» header, the nearest real openings on the
// homepage, a service menu (length, place, price, next opening) and products as menu lines with a dotted leader. On a
// booking page a month calendar shows the open days, then the times and places left for the chosen day; picking a time
// selects that slot through the product link (the store's own slot field stays the source of truth for the bag).
import { Fragment, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Clock, MapPin, Plus } from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import { byDay, durationText, isBooking, isService, menuGroups, monthCells, monthsOf, nextOpen, sizeFromHash, slotsOf, upcoming, weekOrder, whereText, type OpenSlot } from './logic';
import meta from './meta';

type P = ProductCardProps['product'];

/* ───────────── Dates in the shopper's language (Gregorian, Latin digits like the rest of the store) ───────────── */

/** Short Arabic weekday names for narrow calendars (Sunday first). */
const AR_WD = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const loc = (kit: ThemeKit) => (kit.lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB');
const at = (d: string) => Date.parse(`${d}T12:00:00Z`);
const fmt = (kit: ThemeKit, d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(loc(kit), { ...o, timeZone: 'UTC' }).format(at(d));
const dayShort = (kit: ThemeKit, d: string) => fmt(kit, d, { weekday: 'short', day: 'numeric', month: 'short' });
const placesLeft = (kit: ThemeKit, n: number) => (n <= 0 ? kit.tx('مكتمل', 'Full')
  : kit.tx(n === 1 ? 'مكان واحد' : n === 2 ? 'مكانان' : n <= 10 ? `${n} أماكن` : `${n} مكانًا`, `${n} place${n === 1 ? '' : 's'} left`));

/** Length · place, for a service or booking. */
function ServiceMeta({ kit, p, className }: { kit: ThemeKit; p: P; className?: string }) {
  const dur = durationText(p.x?.minutes, kit.lang);
  const where = whereText(p.x?.where, kit.lang);
  if (!dur && !where) return null;
  return (
    <span className={kit.ui.cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted', className)}>
      {dur && <span className="inline-flex items-center gap-1"><Clock className="size-3.5 shrink-0" aria-hidden="true" />{dur}</span>}
      {where && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5 shrink-0" aria-hidden="true" />{where}</span>}
    </span>
  );
}
/** The next real opening of a booking (nothing for other products). */
function NextOpening({ kit, p, className }: { kit: ThemeKit; p: P; className?: string }) {
  if (!isBooking(p)) return null;
  const s = nextOpen(p);
  return (
    <span className={kit.ui.cn('inline-flex items-center gap-1 text-[13px] font-medium', s ? 'text-brand-700 dark:text-brand-300' : 'text-muted', className)}>
      <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
      {s ? <>{kit.tx('أقرب موعد:', 'Next:')} {dayShort(kit, s.date)} · <bdi dir="ltr" className="tabular-nums">{s.time}</bdi></> : kit.tx('لا مواعيد متاحة الآن', 'No open times right now')}
    </span>
  );
}

/* ───────────── Header ───────────── */

function LedgerHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b-[3px] border-double border-border bg-bg/95 backdrop-blur" data-theme-header="hajz">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 sm:h-[72px] lg:gap-8')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className="min-w-0 max-w-[52vw] truncate font-[family-name:var(--sf-font-heading)] text-xl font-semibold text-fg sm:text-2xl lg:max-w-[24vw]">{parts.logo}</a>
        <nav aria-label={kit.t.cats} className="hidden min-w-0 flex-1 lg:block">
          <ul className="flex items-center gap-1 overflow-x-auto">
            {parts.nav.map((n) => (
              <li key={n.id} className="shrink-0">
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-10 items-center rounded-full px-3.5 text-[14px] font-medium transition-colors', n.current ? 'bg-brand-600 text-white' : 'text-muted hover:bg-surface-2 hover:text-fg')}>{n.label}</a>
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

/* ───────────── Cards: menu lines ───────────── */

function MenuLine({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const svc = isService(p);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const grid = layout !== 'list';
  const Go = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const cta = isBooking(p) ? kit.tx('اختر موعدًا', 'Pick a time') : svc ? kit.tx('احجز', 'Book') : kit.tx('اختر', 'Choose');
  return (
    <article className={cn('group relative flex h-full gap-4 rounded-[var(--sf-radius-card)] border border-border bg-surface p-3 transition-colors hover:border-brand-600 sm:p-4', grid ? 'flex-col' : 'flex-row items-start')} data-card="hajz">
      <a href={kit.href.product(p.id)} className={cn('relative block shrink-0 focus-visible:outline-none', grid ? 'w-full' : 'w-20 sm:w-24')} tabIndex={-1} aria-hidden="true">
        <Photo p={p} eager={eager} variant={grid ? 'card' : 'thumb'} className={cn(grid ? '!aspect-[4/3] rounded-[var(--sf-radius-image)]' : 'size-20 !rounded-[var(--sf-radius-image)] sm:size-24', out && 'opacity-60')} />
      </a>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:flex-nowrap">
          <a href={kit.href.product(p.id)} className="line-clamp-2 min-w-0 basis-full font-[family-name:var(--sf-font-heading)] text-[17px] font-semibold leading-snug text-fg hover:underline hover:underline-offset-4 sm:basis-auto sm:text-lg">{name}</a>
          <span aria-hidden="true" className="hajz-leader mb-1 hidden min-w-6 flex-1 self-end sm:block" />
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="shrink-0 text-[15px] font-semibold" />
        </div>
        {svc ? <ServiceMeta kit={kit} p={p} /> : <span className="text-[13px] text-muted">{kit.l(p.catName)}</span>}
        <NextOpening kit={kit} p={p} />
        <Stars productId={p.id} />
        <div className="mt-1 flex flex-wrap items-center gap-2 pe-11">
          <Badge p={p} />
          {quick && !svc ? (
            <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-[var(--sf-radius-btn)] bg-brand-600 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-brand-700"><Plus className="size-4" aria-hidden="true" />{kit.t.add}</button>
          ) : (
            <a href={kit.href.product(p.id)} aria-label={`${out ? kit.t.soldOut : cta}: ${name}`}
              className={cn('inline-flex h-10 items-center gap-1.5 rounded-[var(--sf-radius-btn)] px-4 text-[13px] font-semibold transition-colors', out ? 'border border-border text-muted' : svc ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-border text-fg hover:bg-surface-2')}>
              {out ? kit.t.soldOut : cta}{!out && <Go className="size-4" aria-hidden="true" />}
            </a>
          )}
        </div>
      </div>
      <WishButton p={p} className={cn('absolute size-10', grid ? 'top-5 end-5' : 'bottom-3 end-3 sm:bottom-4 sm:end-4')} />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Hero: the nearest openings ───────────── */

function OpeningsHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const next = upcoming(products, 5);
  const pic = home.image(section.image);
  const cover = pic.product ?? products.find((p) => isService(p) && kit.hasPhoto(p.id)) ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const firstService = products.find((p) => isService(p) && !kit.soldOut(p));
  return (
    <section aria-labelledby={headingId} className="border-b border-border bg-surface-2/50" data-theme-section="hajz-hero">
      <div className={cn(wrap, 'grid items-center gap-8 py-10 sm:py-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16')}>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold tracking-wide text-brand-700 dark:text-brand-300">{home.storeName}</p>
          <h1 id={headingId} className="mt-3 font-[family-name:var(--sf-font-heading)] text-[32px] font-semibold leading-[1.25] text-fg sm:text-[48px] lg:text-[56px]" dir="auto">{title}</h1>
          <p className="mt-4 max-w-xl text-[16px] leading-relaxed text-muted" dir="auto">{section.body?.trim() || home.about}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={section.link ? kit.href.resolve(section.link) : firstService ? kit.href.product(firstService.id) : kit.href.all()}
              className="inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-7 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700">
              {firstService && !section.link ? kit.tx('احجز موعدك', 'Book a time') : kit.t.heroCta}<Arrow className="size-4" aria-hidden="true" />
            </a>
            <a href={kit.href.all()} className="inline-flex h-12 items-center rounded-[var(--sf-radius-btn)] border border-border bg-surface px-6 text-[15px] font-semibold text-fg hover:bg-surface-2">{kit.t.all}</a>
          </div>
        </div>
        {next.length ? (
          <div className="rounded-[var(--sf-radius-card)] border border-border bg-surface p-4 sm:p-6">
            <p className="flex items-center gap-2 font-[family-name:var(--sf-font-heading)] text-lg font-semibold text-fg"><CalendarDays className="size-5 text-brand-700 dark:text-brand-300" aria-hidden="true" />{kit.tx('أقرب المواعيد المتاحة', 'Nearest open times')}</p>
            <ul className="mt-3 divide-y divide-border">
              {next.map(({ p, s }) => (
                <li key={s.id}>
                  <a href={kit.href.product(p.id, { size: s.size })} className="flex items-center gap-3 py-3 hover:bg-surface-2/60 sm:gap-4">
                    <span className="grid w-14 shrink-0 place-items-center rounded-2xl bg-brand-600 py-1.5 text-white">
                      <span className="text-[11px] leading-tight">{fmt(kit, s.date, { weekday: 'short' })}</span>
                      <span className="text-xl font-bold leading-tight tabular-nums">{fmt(kit, s.date, { day: 'numeric' })}</span>
                      <span className="text-[11px] leading-tight">{fmt(kit, s.date, { month: 'short' })}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 font-semibold text-fg">{kit.l(p.name)}</span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-muted"><bdi dir="ltr" className="font-semibold tabular-nums text-fg">{s.time}</bdi>{durationText(p.x?.minutes, kit.lang) && <span>{durationText(p.x?.minutes, kit.lang)}</span>}<span>{placesLeft(kit, s.left)}</span></span>
                    </span>
                    <Arrow className="size-4 shrink-0 text-muted" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : cover ? (
          <a href={kit.href.product(cover.id)} aria-label={kit.l(cover.name)} className="mx-auto block w-full max-w-md">
            <Photo p={cover} eager variant="hero" className="!aspect-[4/5] !rounded-t-[999px] !rounded-b-[var(--sf-radius-card)]" />
          </a>
        ) : null}
      </div>
    </section>
  );
}

/* ───────────── Service menu ───────────── */

function ServiceMenu({ kit, section, title, headingId, products }: SectionProps) {
  const { Price, cn, wrap } = kit.ui;
  const groups = menuGroups(products);
  if (!groups.length) return null;
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="hajz-menu">
      <div className="rounded-[var(--sf-radius-card)] border border-border bg-surface px-4 py-8 sm:px-10 sm:py-12">
        <div className="mx-auto max-w-3xl text-center">
          <h2 id={headingId} className="font-[family-name:var(--sf-font-heading)] text-[length:var(--sf-h2-sm)] font-semibold text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          {section.body && <p className="mt-2 text-muted" dir="auto">{section.body}</p>}
          <span aria-hidden="true" className="mx-auto mt-4 block h-px w-24 bg-brand-600" />
        </div>
        <div className={cn('mx-auto mt-8 grid max-w-5xl gap-x-14 gap-y-10', groups.length > 1 && 'lg:grid-cols-2')}>
          {groups.map((g) => (
            <div key={g.cat} className="min-w-0">
              <h3 className="mb-3 text-[13px] font-bold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">{kit.l(g.name)}</h3>
              <ul className="divide-y divide-dashed divide-border">
                {g.items.map((p) => {
                  const out = kit.soldOut(p);
                  return (
                    <li key={p.id} className="py-4">
                      <a href={kit.href.product(p.id)} className="group block">
                        <span className="flex items-baseline gap-2">
                          <span className="line-clamp-2 min-w-0 text-[17px] font-semibold text-fg group-hover:underline group-hover:underline-offset-4">{kit.l(p.name)}</span>
                          <span aria-hidden="true" className="hajz-leader mb-1 min-w-6 flex-1 self-end" />
                          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="shrink-0 font-semibold" />
                        </span>
                        <span className="mt-1 line-clamp-2 text-[14px] text-muted">{kit.l(p.blurb)}</span>
                        <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                          <ServiceMeta kit={kit} p={p} />
                          <NextOpening kit={kit} p={p} />
                          {out && <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-muted">{kit.t.soldOut}</span>}
                          {!out && <span className="ms-auto inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 dark:text-brand-300">{isBooking(p) ? kit.tx('اختر موعدًا', 'Pick a time') : kit.tx('احجز', 'Book')}<Arrow className="size-3.5" aria-hidden="true" /></span>}
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────────── Categories as an index ───────────── */

function CategoryIndex({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id));
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="hajz-categories">
      <h2 id={headingId} className="mb-5 font-[family-name:var(--sf-font-heading)] text-[length:var(--sf-h2-sm)] font-semibold text-fg sm:text-[length:var(--sf-h2)]">{title}</h2>
      <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="border-b border-border">
              <a href={kit.href.category(c.id)} className="group flex min-h-16 items-center gap-3 py-3">
                {p ? <Photo p={p} variant="thumb" className="size-11 shrink-0 !rounded-full" /> : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2" aria-hidden="true" />}
                <span className="min-w-0 truncate text-[16px] font-semibold text-fg group-hover:underline group-hover:underline-offset-4">{kit.l(c.name)}</span>
                <span aria-hidden="true" className="hajz-leader mb-1 min-w-6 flex-1 self-end" />
                <span className="shrink-0 text-[13px] text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Booking calendar ───────────── */

function useHashSize() {
  const read = () => (typeof window === 'undefined' ? undefined : sizeFromHash(window.location.hash));
  const [size, setSize] = useState(read);
  useEffect(() => {
    const on = () => setSize(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return size;
}

function BookingCalendar({ kit, p }: { kit: ThemeKit; p: P }) {
  const { cn } = kit.ui;
  const slots = useMemo(() => slotsOf(p), [p]);
  const days = useMemo(() => byDay(slots), [slots]);
  const months = useMemo(() => monthsOf(slots), [slots]);
  const chosen = useHashSize();
  const picked = slots.find((s) => s.size === chosen);
  const firstOpen = slots.find((s) => s.left > 0) ?? slots[0];
  const [day, setDay] = useState<string | undefined>(picked?.date ?? firstOpen?.date);
  const [month, setMonth] = useState<string | undefined>((picked?.date ?? firstOpen?.date)?.slice(0, 7));
  useEffect(() => { if (picked) { setDay(picked.date); setMonth(picked.date.slice(0, 7)); } }, [picked?.size]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!slots.length || !month) {
    return <p className="rounded-[var(--sf-radius-card)] border border-dashed border-border p-4 text-sm text-muted">{kit.tx('لا مواعيد متاحة الآن.', 'No times available right now.')}</p>;
  }
  const mi = months.indexOf(month);
  const Prev = kit.dir === 'rtl' ? ChevronRight : ChevronLeft;
  const Next = kit.dir === 'rtl' ? ChevronLeft : ChevronRight;
  const times = (day && days.get(day)) || [];
  const go = (s: OpenSlot) => (e: MouseEvent) => { e.preventDefault(); window.location.replace(kit.href.product(p.id, { size: s.size })); };
  const wk = weekOrder(0);
  // 4 Jan 2026 is a Sunday: weekday names come from Intl in the shopper's language.
  const wdName = (i: number) => fmt(kit, `2026-01-${String(4 + i).padStart(2, '0')}`, { weekday: kit.lang === 'ar' ? 'long' : 'short' });
  return (
    <section aria-labelledby="hajz-cal-h" className="rounded-[var(--sf-radius-card)] border border-border bg-surface p-4 sm:p-5" data-hajz-calendar="">
      <div className="flex items-center justify-between gap-2">
        <h2 id="hajz-cal-h" className="flex items-center gap-2 font-[family-name:var(--sf-font-heading)] text-lg font-semibold text-fg"><CalendarDays className="size-5 text-brand-700 dark:text-brand-300" aria-hidden="true" />{kit.tx('اختر اليوم ثم الوقت', 'Pick a day, then a time')}</h2>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" onClick={() => setMonth(months[mi - 1])} disabled={mi <= 0} aria-label={kit.tx('الشهر السابق', 'Previous month')}
          className="grid size-10 place-items-center rounded-full border border-border text-fg hover:bg-surface-2 disabled:opacity-35"><Prev className="size-5" aria-hidden="true" /></button>
        <p className="font-semibold text-fg" aria-live="polite">{fmt(kit, `${month}-01`, { month: 'long', year: 'numeric' })}</p>
        <button type="button" onClick={() => setMonth(months[mi + 1])} disabled={mi >= months.length - 1} aria-label={kit.tx('الشهر التالي', 'Next month')}
          className="grid size-10 place-items-center rounded-full border border-border text-fg hover:bg-surface-2 disabled:opacity-35"><Next className="size-5" aria-hidden="true" /></button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center" role="presentation">
        {wk.map((i) => <span key={i} className="py-1 text-[12px] font-medium text-muted" aria-hidden="true"><span className="sm:hidden">{kit.lang === 'ar' ? AR_WD[i] : wdName(i)}</span><span className="max-sm:hidden">{wdName(i)}</span></span>)}
        {monthCells(month, 0).map((d, i) => {
          if (!d) return <span key={`b${i}`} aria-hidden="true" />;
          const list = days.get(d);
          const open = list?.filter((s) => s.left > 0).length ?? 0;
          const on = d === day;
          const num = fmt(kit, d, { day: 'numeric' });
          if (!list) return <span key={d} className="grid h-11 place-items-center rounded-xl text-[14px] text-subtle tabular-nums" aria-hidden="true">{num}</span>;
          return (
            <button key={d} type="button" onClick={() => setDay(d)} aria-pressed={on}
              aria-label={`${fmt(kit, d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${open ? kit.tx(`${open} وقت متاح`, `${open} open time${open === 1 ? '' : 's'}`) : kit.tx('مكتمل', 'full')}`}
              className={cn('relative grid h-11 place-items-center rounded-xl text-[14px] font-semibold tabular-nums transition-colors', on ? 'bg-brand-600 text-white' : open ? 'bg-surface-2 text-fg hover:ring-1 hover:ring-brand-600' : 'text-muted line-through')}>
              {num}
              {open > 0 && <span aria-hidden="true" className={cn('absolute bottom-1.5 size-1 rounded-full', on ? 'bg-white' : 'bg-brand-600')} />}
            </button>
          );
        })}
      </div>
      {day && (
        <div className="mt-4 border-t border-dashed border-border pt-4">
          <p className="text-[13px] font-medium text-muted">{fmt(kit, day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {times.map((s) => {
              const sel = s.size === chosen;
              return (
                <li key={s.id}>
                  {s.left > 0 ? (
                    <a href={kit.href.product(p.id, { size: s.size })} onClick={go(s)} aria-current={sel ? 'true' : undefined}
                      className={cn('inline-flex h-12 min-w-24 flex-col items-center justify-center rounded-xl border px-3 transition-colors', sel ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg hover:border-brand-600')}>
                      <bdi dir="ltr" className="text-[15px] font-semibold tabular-nums">{s.time}</bdi>
                      <span className={cn('text-[11px] leading-none', sel ? 'text-white/90' : 'text-muted')}>{placesLeft(kit, s.left)}</span>
                    </a>
                  ) : (
                    <span className="inline-flex h-12 min-w-24 flex-col items-center justify-center rounded-xl border border-dashed border-border px-3 text-muted">
                      <bdi dir="ltr" className="text-[15px] tabular-nums line-through">{s.time}</bdi><span className="text-[11px] leading-none">{placesLeft(kit, 0)}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="mt-4 rounded-xl bg-surface-2 px-3 py-2.5 text-[13px] text-fg" aria-live="polite">
        {picked
          ? <>{kit.tx('موعدك:', 'Your time:')} <b>{fmt(kit, picked.date, { weekday: 'long', day: 'numeric', month: 'long' })} · <bdi dir="ltr">{picked.time}</bdi></b>{durationText(p.x?.minutes, kit.lang) ? ` · ${durationText(p.x?.minutes, kit.lang)}` : ''}{whereText(p.x?.where, kit.lang) ? ` · ${whereText(p.x?.where, kit.lang)}` : ''}</>
          : kit.tx('لم تختر وقتًا بعد.', 'No time chosen yet.')}
      </p>
    </section>
  );
}

/* ───────────── Product page ───────────── */

function BookingPage({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const booking = isBooking(p);
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="hajz">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.8fr)] lg:gap-14">
        <div className="min-w-0 md:order-2 md:sticky md:top-24 md:self-start">
          <div className="hajz-gallery overflow-hidden rounded-[var(--sf-radius-card)]">{gallery}</div>
          {isService(p) && <ServiceMeta kit={kit} p={p} className="mt-4 justify-center text-[14px]" />}
        </div>
        <div className={cn('min-w-0 space-y-6', booking && 'hajz-booking')}>
          {layout.order.map((k) => (
            <Fragment key={k}>
              {parts[k]}
              {k === 'facts' && booking && <BookingCalendar kit={kit} p={p} />}
            </Fragment>
          ))}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

/* ───────────── Footer ───────────── */

function CareFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = 'inline-flex min-h-8 items-center text-muted hover:text-fg';
  return (
    <footer className="mt-24 border-t-[3px] border-double border-border bg-surface-2/50" data-theme-footer="hajz">
      <div className={cn(wrap, 'grid gap-10 py-12 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]')}>
        <div className="min-w-0 rounded-[var(--sf-radius-card)] border border-border bg-surface p-5">
          <p className="truncate font-[family-name:var(--sf-font-heading)] text-2xl font-semibold text-fg">{parts.storeName}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">{parts.about}</p>
          <p className="mt-4 flex items-start gap-2 text-sm text-fg"><Clock className="mt-0.5 size-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" /><span><b className="block">{parts.headings.care}</b><span className="text-muted">{parts.careHours}</span></span></p>
          <div className="mt-4">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        <nav aria-label={parts.headings.shop}><p className="mb-3 text-sm font-bold text-fg">{parts.headings.shop}</p><ul className="space-y-1 text-sm">{parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>)}</ul></nav>
        <nav aria-label={parts.headings.care}><p className="mb-3 text-sm font-bold text-fg">{parts.headings.care}</p><ul className="space-y-1 text-sm">
          {parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}
          {parts.careExtras(a)}
        </ul></nav>
        <nav aria-label={parts.headings.policies}><p className="mb-3 text-sm font-bold text-fg">{parts.headings.policies}</p><ul className="space-y-1 text-sm">{parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>)}</ul>
          <p className="mt-4 text-xs text-muted">{parts.vatNote}</p></nav>
      </div>
      {parts.legal}
    </footer>
  );
}

const css = (s: string) => [
  `${s} .hajz-leader{border-bottom:2px dotted var(--border)}`,
  `@media (max-width:767px){${s} .hajz-gallery [data-sf-photo]{aspect-ratio:4/3}}`,
  // The calendar picks the slot; the store's own slot list stays in the page (its «choose a time» alert still shows).
  `${s} .hajz-booking fieldset:has(input[name="sf-slot"])>:not([role="alert"]){display:none}`,
].join('');

export default defineTheme(meta, {
  Header: LedgerHeader,
  Footer: CareFooter,
  Hero: OpeningsHero,
  ProductCard: MenuLine,
  ProductPage: BookingPage,
  sections: { menu: ServiceMenu, categories: CategoryIndex },
  css,
});
